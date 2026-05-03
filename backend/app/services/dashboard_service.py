from __future__ import annotations

import uuid
from datetime import datetime, time, timedelta, timezone

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session, aliased, joinedload

from app.models.activity_log import ActivityLog
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.enums import ComplianceInstanceStatus
from app.schemas.dashboard import DashboardSummaryResponse, DashboardTrendPoint
from app.services.access import accessible_company_ids


class DashboardService:
    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def _utc_day_start(dt: datetime) -> datetime:
        dt = dt.astimezone(timezone.utc)
        return datetime.combine(dt.date(), time.min, tzinfo=timezone.utc)

    @staticmethod
    def _utc_start_of_iso_week(dt: datetime) -> datetime:
        dt = dt.astimezone(timezone.utc)
        d = dt.date()
        monday = d - timedelta(days=d.isoweekday() - 1)
        return datetime.combine(monday, time.min, tzinfo=timezone.utc)

    @staticmethod
    def _to_utc(dt: datetime) -> datetime:
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    @staticmethod
    def _instance_load_options():
        return joinedload(ComplianceInstance.compliance_item).joinedload(ComplianceItem.company)

    def _summary_scope_query(self, user_id: uuid.UUID, company_id: uuid.UUID | None):
        accessible = accessible_company_ids(self.db, user_id)
        if not accessible:
            return None
        if company_id is not None and company_id not in accessible:
            return None
        q = (
            self.db.query(ComplianceInstance)
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
        )
        if company_id is not None:
            q = q.filter(ComplianceItem.company_id == company_id)
        return q

    def _not_verified(self):
        return ComplianceInstance.status != ComplianceInstanceStatus.verified

    def _count_in_scope(
        self,
        user_id: uuid.UUID,
        company_id: uuid.UUID | None,
        *criteria,
    ) -> int:
        q = self._summary_scope_query(user_id, company_id)
        if q is None:
            return 0
        # Count by id only to avoid selecting optional/deferred columns.
        row = q.with_entities(func.count(ComplianceInstance.id)).filter(*criteria).scalar()
        return int(row or 0)

    def _urgent_instances(
        self,
        user_id: uuid.UUID,
        company_id: uuid.UUID | None,
        *,
        today_start: datetime,
        tomorrow_start: datetime,
        week_end: datetime,
    ) -> list[ComplianceInstance]:
        accessible = accessible_company_ids(self.db, user_id)
        if not accessible:
            return []

        q = (
            self.db.query(ComplianceInstance)
            .options(self._instance_load_options())
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
            .filter(ComplianceInstance.status != ComplianceInstanceStatus.verified)
            .filter(
                or_(
                    ComplianceInstance.due_date < today_start,
                    and_(
                        ComplianceInstance.due_date >= today_start,
                        ComplianceInstance.due_date < week_end,
                    ),
                )
            )
        )
        if company_id is not None:
            q = q.filter(ComplianceItem.company_id == company_id)

        rows: list[ComplianceInstance] = q.limit(80).all()

        def sort_key(inst: ComplianceInstance) -> tuple[int, datetime]:
            due = self._to_utc(inst.due_date)
            raw = inst.status
            if raw == ComplianceInstanceStatus.verified:
                return (9, due)
            past = due < today_start
            if past and raw in (
                ComplianceInstanceStatus.pending,
                ComplianceInstanceStatus.in_progress,
                ComplianceInstanceStatus.overdue,
            ):
                return (0, due)
            if past and raw == ComplianceInstanceStatus.submitted:
                return (1, due)
            if today_start <= due < tomorrow_start:
                return (2, due)
            return (3, due)

        rows.sort(key=sort_key)
        return rows[:40]

    def _recent_activity(
        self,
        user_id: uuid.UUID,
        company_id: uuid.UUID | None,
        *,
        limit: int = 20,
    ) -> list[ActivityLog]:
        accessible = accessible_company_ids(self.db, user_id)
        if not accessible:
            return []

        ci_direct = aliased(ComplianceItem)
        ci_via = aliased(ComplianceItem)

        q = (
            self.db.query(ActivityLog)
            .options(
                joinedload(ActivityLog.user),
                joinedload(ActivityLog.compliance_item).joinedload(ComplianceItem.company),
                joinedload(ActivityLog.compliance_instance)
                .joinedload(ComplianceInstance.compliance_item)
                .joinedload(ComplianceItem.company),
            )
            .outerjoin(ci_direct, ActivityLog.compliance_item_id == ci_direct.id)
            .outerjoin(ComplianceInstance, ActivityLog.compliance_instance_id == ComplianceInstance.id)
            .outerjoin(ci_via, ComplianceInstance.compliance_item_id == ci_via.id)
            .filter(
                or_(
                    ci_direct.company_id.in_(accessible),
                    ci_via.company_id.in_(accessible),
                )
            )
        )
        if company_id is not None:
            q = q.filter(or_(ci_direct.company_id == company_id, ci_via.company_id == company_id))

        return q.order_by(ActivityLog.created_at.desc()).limit(limit).all()

    def get_summary(
        self,
        user_id: uuid.UUID,
        *,
        company_id: uuid.UUID | None = None,
    ) -> DashboardSummaryResponse:
        now = datetime.now(timezone.utc)
        today_start = self._utc_day_start(now)
        tomorrow_start = today_start + timedelta(days=1)
        week_after_this_one = self._utc_start_of_iso_week(now) + timedelta(days=7)
        upcoming_horizon_end = now + timedelta(days=30)

        if self._summary_scope_query(user_id, company_id) is None:
            return DashboardSummaryResponse(
                overdue_count=0,
                due_today_count=0,
                due_this_week_count=0,
                upcoming_count=0,
                recent_instances=[],
                urgent_instances=[],
                recent_activity=[],
            )

        nv = self._not_verified()

        overdue_count = self._count_in_scope(
            user_id,
            company_id,
            ComplianceInstance.due_date < today_start,
            ComplianceInstance.status.in_([
                ComplianceInstanceStatus.pending,
                ComplianceInstanceStatus.in_progress,
                ComplianceInstanceStatus.overdue,
            ]),
        )
        due_today_count = self._count_in_scope(
            user_id,
            company_id,
            nv,
            ComplianceInstance.due_date >= today_start,
            ComplianceInstance.due_date < tomorrow_start,
        )
        due_this_week_count = self._count_in_scope(
            user_id,
            company_id,
            nv,
            ComplianceInstance.due_date >= tomorrow_start,
            ComplianceInstance.due_date < week_after_this_one,
        )
        upcoming_count = self._count_in_scope(
            user_id,
            company_id,
            nv,
            ComplianceInstance.due_date >= week_after_this_one,
            ComplianceInstance.due_date <= upcoming_horizon_end,
        )

        submitted_pending_review_count = self._count_in_scope(
            user_id,
            company_id,
            ComplianceInstance.status == ComplianceInstanceStatus.submitted,
        )
        submitted_missing_receipt_count = self._count_in_scope(
            user_id,
            company_id,
            ComplianceInstance.status == ComplianceInstanceStatus.submitted,
            ComplianceInstance.receipt_document_id.is_(None),
            or_(
                ComplianceInstance.submission_reference.is_(None),
                ComplianceInstance.submission_reference == "",
            ),
        )

        recent = (
            self.db.query(ComplianceInstance)
            .options(self._instance_load_options())
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible_company_ids(self.db, user_id)))
        )
        if company_id is not None:
            recent = recent.filter(ComplianceItem.company_id == company_id)
        recent = recent.order_by(ComplianceInstance.updated_at.desc()).limit(10).all()

        urgent_instances = self._urgent_instances(
            user_id,
            company_id,
            today_start=today_start,
            tomorrow_start=tomorrow_start,
            week_end=week_after_this_one,
        )
        recent_activity = self._recent_activity(user_id, company_id)

        return DashboardSummaryResponse(
            overdue_count=overdue_count,
            due_today_count=due_today_count,
            due_this_week_count=due_this_week_count,
            upcoming_count=upcoming_count,
            submitted_pending_review_count=submitted_pending_review_count,
            submitted_missing_receipt_count=submitted_missing_receipt_count,
            recent_instances=recent,
            urgent_instances=urgent_instances,
            recent_activity=recent_activity,
        )

    def get_trends(
        self,
        user_id: uuid.UUID,
        *,
        company_id: uuid.UUID | None,
        days: int = 30,
    ) -> list[DashboardTrendPoint]:
        days = int(days or 30)
        if days < 1:
            days = 1
        if days > 365:
            days = 365

        now = datetime.now(timezone.utc)
        today_start = self._utc_day_start(now)
        start_day = today_start - timedelta(days=days - 1)
        end_day = today_start + timedelta(days=1)

        q = self._summary_scope_query(user_id, company_id)
        if q is None:
            return [
                DashboardTrendPoint(
                    date=(start_day.date() + timedelta(days=i)).isoformat(),
                    due_count=0,
                    completed_count=0,
                    overdue_count=0,
                )
                for i in range(days)
            ]

        # Normalize timestamps into UTC day buckets regardless of DB/session timezone.
        due_utc = ComplianceInstance.due_date.op("AT TIME ZONE")("UTC")
        due_day = func.date_trunc("day", due_utc).label("day")

        done_ts = func.coalesce(ComplianceInstance.verified_at, ComplianceInstance.submitted_at)
        done_utc = done_ts.op("AT TIME ZONE")("UTC")
        done_day = func.date_trunc("day", done_utc).label("day")

        base = (
            self.db.query(ComplianceInstance)
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
        )
        accessible = accessible_company_ids(self.db, user_id)
        base = base.filter(ComplianceItem.company_id.in_(accessible))
        if company_id is not None:
            base = base.filter(ComplianceItem.company_id == company_id)

        due_rows = (
            self.db.query(due_day, func.count(ComplianceInstance.id))
            .select_from(ComplianceInstance)
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
            .filter(ComplianceInstance.due_date >= start_day, ComplianceInstance.due_date < end_day)
        )
        if company_id is not None:
            due_rows = due_rows.filter(ComplianceItem.company_id == company_id)
        due_rows = due_rows.group_by(due_day).all()

        completed_rows = (
            self.db.query(done_day, func.count(ComplianceInstance.id))
            .select_from(ComplianceInstance)
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
            .filter(done_ts.isnot(None))
            .filter(done_ts >= start_day, done_ts < end_day)
            .filter(ComplianceInstance.status.in_([ComplianceInstanceStatus.submitted, ComplianceInstanceStatus.verified]))
        )
        if company_id is not None:
            completed_rows = completed_rows.filter(ComplianceItem.company_id == company_id)
        completed_rows = completed_rows.group_by(done_day).all()

        overdue_rows = (
            self.db.query(due_day, func.count(ComplianceInstance.id))
            .select_from(ComplianceInstance)
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
            .filter(ComplianceInstance.due_date >= start_day, ComplianceInstance.due_date < end_day)
            .filter(ComplianceInstance.due_date < today_start)
            .filter(ComplianceInstance.status.in_([ComplianceInstanceStatus.pending, ComplianceInstanceStatus.in_progress]))
        )
        if company_id is not None:
            overdue_rows = overdue_rows.filter(ComplianceItem.company_id == company_id)
        overdue_rows = overdue_rows.group_by(due_day).all()

        due_map = {d.astimezone(timezone.utc).date().isoformat(): int(c) for d, c in due_rows if d is not None}
        comp_map = {d.astimezone(timezone.utc).date().isoformat(): int(c) for d, c in completed_rows if d is not None}
        ov_map = {d.astimezone(timezone.utc).date().isoformat(): int(c) for d, c in overdue_rows if d is not None}

        out: list[DashboardTrendPoint] = []
        for i in range(days):
            day = (start_day.date() + timedelta(days=i)).isoformat()
            out.append(
                DashboardTrendPoint(
                    date=day,
                    due_count=due_map.get(day, 0),
                    completed_count=comp_map.get(day, 0),
                    overdue_count=ov_map.get(day, 0),
                )
            )
        return out

    def get_dashboard(self, *, company_id: uuid.UUID):
        now = datetime.now(timezone.utc)
        due_soon_end = now + timedelta(days=7)
        upcoming_end = now + timedelta(days=30)

        base = (
            self.db.query(ComplianceInstance)
            .options(joinedload(ComplianceInstance.compliance_item))
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id == company_id)
        )

        overdue = (
            base.filter(
                ComplianceInstance.due_date < now,
                ComplianceInstance.status != ComplianceInstanceStatus.verified,
            )
            .order_by(ComplianceInstance.due_date.asc())
            .limit(50)
            .all()
        )

        due_soon = (
            base.filter(
                ComplianceInstance.due_date >= now,
                ComplianceInstance.due_date <= due_soon_end,
                ComplianceInstance.status != ComplianceInstanceStatus.verified,
            )
            .order_by(ComplianceInstance.due_date.asc())
            .limit(50)
            .all()
        )

        upcoming = (
            base.filter(
                ComplianceInstance.due_date > due_soon_end,
                ComplianceInstance.due_date <= upcoming_end,
                ComplianceInstance.status != ComplianceInstanceStatus.verified,
            )
            .order_by(ComplianceInstance.due_date.asc())
            .limit(50)
            .all()
        )

        return {
            "now": now,
            "overdue": overdue,
            "due_soon": due_soon,
            "upcoming": upcoming,
        }
