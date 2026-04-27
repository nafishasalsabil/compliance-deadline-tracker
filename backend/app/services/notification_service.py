from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.sql import func

from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.company_membership import CompanyMembership
from app.models.notification_log import NotificationLog
from app.models.user import User
from app.services.email_service import EmailService
from app.services.access import accessible_company_ids


@dataclass(frozen=True)
class NotificationRunSummary:
    instances_checked: int
    notifications_sent: int
    notifications_skipped: int
    notifications_failed: int


class NotificationService:
    def __init__(self, db: Session, *, email: EmailService | None = None):
        self.db = db
        self.email = email or EmailService()

    def _admin_company_ids(self, user_id: uuid.UUID) -> set[uuid.UUID]:
        rows = (
            self.db.query(CompanyMembership.company_id)
            .filter(CompanyMembership.user_id == user_id, CompanyMembership.role == "admin")
            .all()
        )
        return {r[0] for r in rows}

    def _scope_company_ids_for_actor(self, *, actor_user_id: uuid.UUID) -> set[uuid.UUID]:
        # Platform admin: can run across all companies.
        u = self.db.get(User, actor_user_id)
        if u is not None and u.is_platform_admin:
            return accessible_company_ids(self.db, actor_user_id)

        # Company admin: only for companies where they are an admin.
        admin_ids = self._admin_company_ids(actor_user_id)
        if not admin_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to run notifications")
        return admin_ids

    def run_deadline_notifications(self, *, actor_user_id: uuid.UUID, now_utc: datetime | None = None) -> NotificationRunSummary:
        now = now_utc or datetime.now(timezone.utc)
        today = now.date()

        scope_company_ids = self._scope_company_ids_for_actor(actor_user_id=actor_user_id)
        if not scope_company_ids:
            return NotificationRunSummary(0, 0, 0, 0)

        # Notification windows (UTC-date based).
        due_in_3 = today + timedelta(days=3)
        due_tomorrow = today + timedelta(days=1)
        overdue_today = today - timedelta(days=1)  # becomes overdue "today" if it was due yesterday

        eligible_statuses = ("pending", "in_progress")

        # Preload compliance item for company scope and title/assigned_user.
        base_q = (
            self.db.query(ComplianceInstance)
            .join(ComplianceItem, ComplianceInstance.compliance_item_id == ComplianceItem.id)
            .options(joinedload(ComplianceInstance.compliance_item).joinedload(ComplianceItem.assigned_user))
            .filter(ComplianceItem.company_id.in_(scope_company_ids))
            .filter(ComplianceInstance.status.in_(eligible_statuses))
        )

        instances_due_in_3 = base_q.filter(func.date(ComplianceInstance.due_date) == due_in_3).all()
        instances_due_tomorrow = base_q.filter(func.date(ComplianceInstance.due_date) == due_tomorrow).all()
        instances_overdue_today = base_q.filter(func.date(ComplianceInstance.due_date) == overdue_today).all()

        def recipients_for(instance: ComplianceInstance) -> list[User]:
            item = instance.compliance_item
            if item.assigned_user is not None:
                return [item.assigned_user]
            # Unassigned: notify company admins.
            rows = (
                self.db.query(User)
                .join(CompanyMembership, CompanyMembership.user_id == User.id)
                .filter(CompanyMembership.company_id == item.company_id, CompanyMembership.role == "admin")
                .all()
            )
            return list(rows)

        def send_one(*, instance: ComplianceInstance, recipient: User, company_id: uuid.UUID, notification_type: str) -> str:
            recipient_email = recipient.email
            # Deduplicate.
            existing = (
                self.db.query(NotificationLog.id)
                .filter(
                    NotificationLog.compliance_instance_id == instance.id,
                    func.lower(NotificationLog.recipient_email) == func.lower(recipient_email),
                    NotificationLog.notification_type == notification_type,
                )
                .first()
            )
            if existing is not None:
                return "skipped"

            item = instance.compliance_item
            title = item.title
            due_day = instance.due_date.date().isoformat()
            subject = f"Compliance deadline: {title}"
            body = f"{title} is due on {due_day}."
            if notification_type == "due_in_3_days":
                body = f"{title} is due in 3 days (due {due_day})."
            elif notification_type == "due_tomorrow":
                body = f"{title} is due tomorrow (due {due_day})."
            elif notification_type == "overdue_today":
                body = f"{title} is overdue (was due {due_day})."

            row = NotificationLog(
                company_id=company_id,
                compliance_instance_id=instance.id,
                recipient_user_id=recipient.id,
                recipient_email=recipient_email,
                notification_type=notification_type,
                provider="stub",
                status="sent",
                sent_at=now,
                error_message=None,
                metadata_json={
                    "to_email": recipient_email,
                    "item_title": title,
                    "due_date": instance.due_date.isoformat(),
                },
            )
            self.db.add(row)
            try:
                # Ensure we reserve the unique key before sending.
                self.db.flush()
            except IntegrityError:
                self.db.rollback()
                return "skipped"

            try:
                self.email.send(to_email=recipient.email, subject=subject, body_text=body)
                self.db.commit()
                return "sent"
            except Exception as e:  # noqa: BLE001
                # Persist failure for debugging.
                row.status = "failed"
                row.error_message = str(e)[:2000]
                row.sent_at = None
                try:
                    self.db.commit()
                except Exception:
                    self.db.rollback()
                return "failed"

        instances_checked = 0
        sent = 0
        skipped = 0
        failed = 0

        batches: list[tuple[str, list[ComplianceInstance]]] = [
            ("due_in_3_days", instances_due_in_3),
            ("due_tomorrow", instances_due_tomorrow),
            ("overdue_today", instances_overdue_today),
        ]

        seen_instance_ids: set[uuid.UUID] = set()
        for _, batch in batches:
            for inst in batch:
                seen_instance_ids.add(inst.id)
        instances_checked = len(seen_instance_ids)

        for notification_type, batch in batches:
            for inst in batch:
                item = inst.compliance_item
                recips = recipients_for(inst)
                if not recips:
                    skipped += 1
                    continue
                for r in recips:
                    res = send_one(instance=inst, recipient=r, company_id=item.company_id, notification_type=notification_type)
                    if res == "sent":
                        sent += 1
                    elif res == "failed":
                        failed += 1
                    else:
                        skipped += 1

        return NotificationRunSummary(
            instances_checked=instances_checked,
            notifications_sent=sent,
            notifications_skipped=skipped,
            notifications_failed=failed,
        )

