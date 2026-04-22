"""
Recurrence helpers and service for compliance instance generation.

Pure functions are module-level for easy unit testing. DB-facing helpers live on
`RecurrenceService`.
"""

from __future__ import annotations

import calendar
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.enums import ComplianceFrequency, ComplianceInstanceStatus

# ---------------------------------------------------------------------------
# Time primitives (pure)
# ---------------------------------------------------------------------------


def to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def end_of_day(dt: datetime) -> datetime:
    """End of the local calendar day in UTC (23:59:59)."""
    dt = to_utc(dt)
    return dt.replace(hour=23, minute=59, second=59, microsecond=0)


def clamp_day_of_month(year: int, month: int, day_of_month: int) -> int:
    last = calendar.monthrange(year, month)[1]
    return min(max(day_of_month, 1), last)


def add_months(year: int, month: int, delta: int) -> tuple[int, int]:
    """Return (year, month) after adding delta months (delta may be negative)."""
    idx = year * 12 + (month - 1) + delta
    return idx // 12, idx % 12 + 1


# ---------------------------------------------------------------------------
# Recurrence parameter bundle (pure)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class RecurrenceParams:
    frequency: ComplianceFrequency
    day_of_month: int | None
    month_of_year: int | None
    custom_interval_days: int | None

    @staticmethod
    def from_item(item: ComplianceItem) -> RecurrenceParams:
        return RecurrenceParams(
            frequency=item.frequency,
            day_of_month=item.day_of_month,
            month_of_year=item.month_of_year,
            custom_interval_days=item.custom_interval_days,
        )


def is_valid_recurrence_params(p: RecurrenceParams) -> bool:
    """Return False for configurations that cannot produce a schedule."""
    try:
        if p.frequency in (ComplianceFrequency.monthly, ComplianceFrequency.quarterly):
            if p.day_of_month is None or not (1 <= p.day_of_month <= 31):
                return False
            if p.month_of_year is not None:
                return False
            if p.custom_interval_days is not None:
                return False
        elif p.frequency == ComplianceFrequency.yearly:
            if p.day_of_month is None or p.month_of_year is None:
                return False
            if not (1 <= p.day_of_month <= 31) or not (1 <= p.month_of_year <= 12):
                return False
            if p.custom_interval_days is not None:
                return False
        elif p.frequency == ComplianceFrequency.custom:
            if p.custom_interval_days is None or p.custom_interval_days < 1:
                return False
        else:
            return False
    except (TypeError, ValueError):
        return False
    return True


# ---------------------------------------------------------------------------
# Next / first due date (pure)
# ---------------------------------------------------------------------------


def next_due_monthly_strictly_after(day_of_month: int, after: datetime) -> datetime | None:
    if day_of_month is None or not (1 <= day_of_month <= 31):
        return None
    after = to_utc(after)
    y, m = after.year, after.month
    for _ in range(0, 36):
        dom = clamp_day_of_month(y, m, day_of_month)
        due = end_of_day(datetime(y, m, dom, tzinfo=timezone.utc))
        if due > after:
            return due
        y, m = add_months(y, m, 1)
    return None


def first_due_monthly_on_or_after(day_of_month: int, start: datetime) -> datetime | None:
    """Smallest monthly EOD deadline >= `start` (instant comparison)."""
    if day_of_month is None or not (1 <= day_of_month <= 31):
        return None
    start = to_utc(start)
    y, m = start.year, start.month
    for _ in range(0, 36):
        dom = clamp_day_of_month(y, m, day_of_month)
        due = end_of_day(datetime(y, m, dom, tzinfo=timezone.utc))
        if due >= start:
            return due
        y, m = add_months(y, m, 1)
    return None


def _quarter_end_due(year: int, quarter_start_month: int, day_of_month: int) -> datetime | None:
    """quarter_start_month in (1,4,7,10). Due on EOD of third month of quarter."""
    if quarter_start_month not in (1, 4, 7, 10):
        return None
    end_month = quarter_start_month + 2
    end_year = year
    if end_month > 12:
        end_month -= 12
        end_year += 1
    dom = clamp_day_of_month(end_year, end_month, day_of_month)
    return end_of_day(datetime(end_year, end_month, dom, tzinfo=timezone.utc))


def next_due_quarterly_strictly_after(day_of_month: int, after: datetime) -> datetime | None:
    if day_of_month is None or not (1 <= day_of_month <= 31):
        return None
    after = to_utc(after)
    y = after.year
    for _ in range(0, 20):
        for qsm in (1, 4, 7, 10):
            due = _quarter_end_due(y, qsm, day_of_month)
            if due is None:
                continue
            if due > after:
                return due
        y += 1
    return None


def first_due_quarterly_on_or_after(day_of_month: int, start: datetime) -> datetime | None:
    if day_of_month is None or not (1 <= day_of_month <= 31):
        return None
    start = to_utc(start)
    y = start.year
    for _ in range(0, 20):
        for qsm in (1, 4, 7, 10):
            due = _quarter_end_due(y, qsm, day_of_month)
            if due is None:
                continue
            if due >= start:
                return due
        y += 1
    return None


def next_due_yearly_strictly_after(day_of_month: int, month_of_year: int, after: datetime) -> datetime | None:
    if day_of_month is None or month_of_year is None:
        return None
    if not (1 <= month_of_year <= 12) or not (1 <= day_of_month <= 31):
        return None
    after = to_utc(after)
    y = after.year
    for _ in range(0, 32):
        dom = clamp_day_of_month(y, month_of_year, day_of_month)
        due = end_of_day(datetime(y, month_of_year, dom, tzinfo=timezone.utc))
        if due > after:
            return due
        y += 1
    return None


def first_due_yearly_on_or_after(day_of_month: int, month_of_year: int, start: datetime) -> datetime | None:
    if day_of_month is None or month_of_year is None:
        return None
    if not (1 <= month_of_year <= 12) or not (1 <= day_of_month <= 31):
        return None
    start = to_utc(start)
    y = start.year
    for _ in range(0, 32):
        dom = clamp_day_of_month(y, month_of_year, day_of_month)
        due = end_of_day(datetime(y, month_of_year, dom, tzinfo=timezone.utc))
        if due >= start:
            return due
        y += 1
    return None


def next_due_custom_strictly_after(
    interval_days: int,
    anchor: datetime,
    after: datetime,
) -> datetime | None:
    if interval_days is None or interval_days < 1:
        return None
    anchor = end_of_day(to_utc(anchor))
    after = to_utc(after)
    step = timedelta(days=interval_days)
    due = anchor
    for _ in range(5000):
        if due > after:
            return due
        nxt = due + step
        due = end_of_day(nxt)
    return None


def first_due_custom_on_or_after(interval_days: int, anchor: datetime, start: datetime) -> datetime | None:
    if interval_days is None or interval_days < 1:
        return None
    anchor = end_of_day(to_utc(anchor))
    start = to_utc(start)
    step = timedelta(days=interval_days)
    due = anchor
    for _ in range(5000):
        if due >= start:
            return due
        due = end_of_day(due + step)
    return None


def next_due_strictly_after(
    p: RecurrenceParams,
    after: datetime,
    *,
    anchor: datetime | None = None,
) -> datetime | None:
    """Smallest scheduled due strictly after `after`. `anchor` is required for custom."""
    if not is_valid_recurrence_params(p):
        return None
    after = to_utc(after)
    if p.frequency == ComplianceFrequency.monthly:
        return next_due_monthly_strictly_after(p.day_of_month or 0, after)
    if p.frequency == ComplianceFrequency.quarterly:
        return next_due_quarterly_strictly_after(p.day_of_month or 0, after)
    if p.frequency == ComplianceFrequency.yearly:
        return next_due_yearly_strictly_after(p.day_of_month or 0, p.month_of_year or 0, after)
    if p.frequency == ComplianceFrequency.custom:
        if anchor is None:
            return None
        return next_due_custom_strictly_after(p.custom_interval_days or 0, anchor, after)
    return None


def first_due_on_or_after(
    p: RecurrenceParams,
    start: datetime,
    *,
    anchor: datetime | None = None,
) -> datetime | None:
    """Smallest scheduled due on or after `start` (instant comparison)."""
    if not is_valid_recurrence_params(p):
        return None
    start = to_utc(start)
    if p.frequency == ComplianceFrequency.monthly:
        return first_due_monthly_on_or_after(p.day_of_month or 0, start)
    if p.frequency == ComplianceFrequency.quarterly:
        return first_due_quarterly_on_or_after(p.day_of_month or 0, start)
    if p.frequency == ComplianceFrequency.yearly:
        return first_due_yearly_on_or_after(p.day_of_month or 0, p.month_of_year or 0, start)
    if p.frequency == ComplianceFrequency.custom:
        if anchor is None:
            return None
        return first_due_custom_on_or_after(p.custom_interval_days or 0, anchor, start)
    return None


def due_dates_in_half_open_range(
    p: RecurrenceParams,
    range_start: datetime,
    range_end_exclusive: datetime,
    *,
    anchor: datetime | None = None,
) -> list[datetime]:
    """Enumerate due instants in [range_start, range_end_exclusive) when config is valid."""
    if not is_valid_recurrence_params(p) or range_end_exclusive <= range_start:
        return []
    out: list[datetime] = []
    cursor = first_due_on_or_after(p, range_start, anchor=anchor)
    if cursor is None:
        return []
    guard = 0
    while cursor < range_end_exclusive and guard < 5000:
        out.append(cursor)
        nxt = next_due_strictly_after(p, cursor, anchor=anchor)
        if nxt is None or nxt <= cursor:
            break
        cursor = nxt
        guard += 1
    return out


# ---------------------------------------------------------------------------
# Service (DB)
# ---------------------------------------------------------------------------


class RecurrenceService:
    def __init__(self, db: Session):
        self.db = db

    def instance_exists_for_due(self, *, compliance_item_id: uuid.UUID, due_date: datetime) -> bool:
        due = to_utc(due_date)
        return (
            self.db.query(ComplianceInstance.id)
            .filter(ComplianceInstance.compliance_item_id == compliance_item_id, ComplianceInstance.due_date == due)
            .first()
            is not None
        )

    def create_instance_if_absent(
        self,
        *,
        compliance_item_id: uuid.UUID,
        due_date: datetime,
    ) -> bool:
        """Insert a pending instance if (item_id, due_date) does not exist. Returns True if created."""
        due = to_utc(due_date)
        if self.instance_exists_for_due(compliance_item_id=compliance_item_id, due_date=due):
            return False
        inst = ComplianceInstance(
            compliance_item_id=compliance_item_id,
            due_date=due,
            status=ComplianceInstanceStatus.pending,
            submitted_at=None,
            verified_at=None,
            notes=None,
        )
        self.db.add(inst)
        return True

    def ensure_first_instance_for_item(self, item: ComplianceItem, *, auto_commit: bool = True) -> ComplianceInstance | None:
        """
        When a compliance item is created, create the first upcoming instance if schedule is valid
        and no instance already exists for that due date.
        """
        p = RecurrenceParams.from_item(item)
        if not is_valid_recurrence_params(p):
            return None
        anchor = to_utc(item.created_at)
        first = first_due_on_or_after(p, anchor, anchor=anchor)
        if first is None:
            return None
        if not self.create_instance_if_absent(compliance_item_id=item.id, due_date=first):
            return (
                self.db.query(ComplianceInstance)
                .filter(ComplianceInstance.compliance_item_id == item.id, ComplianceInstance.due_date == first)
                .first()
            )
        if auto_commit:
            self.db.commit()
        else:
            self.db.flush()
        return (
            self.db.query(ComplianceInstance)
            .filter(ComplianceInstance.compliance_item_id == item.id, ComplianceInstance.due_date == first)
            .one()
        )

    def ensure_next_instance_after_completion(
        self,
        *,
        item: ComplianceItem,
        completed_instance: ComplianceInstance,
        auto_commit: bool = True,
    ) -> ComplianceInstance | None:
        """
        After an instance is marked submitted or verified, create the next future instance
        (strictly after the completed instance's due date) if valid and not duplicate.
        """
        if completed_instance.status not in (
            ComplianceInstanceStatus.submitted,
            ComplianceInstanceStatus.verified,
        ):
            return None
        p = RecurrenceParams.from_item(item)
        if not is_valid_recurrence_params(p) or not item.is_active:
            return None
        anchor = to_utc(item.created_at)
        after = to_utc(completed_instance.due_date)
        nxt = next_due_strictly_after(p, after, anchor=anchor)
        if nxt is None:
            return None
        if not self.create_instance_if_absent(compliance_item_id=item.id, due_date=nxt):
            return (
                self.db.query(ComplianceInstance)
                .filter(ComplianceInstance.compliance_item_id == item.id, ComplianceInstance.due_date == nxt)
                .first()
            )
        if auto_commit:
            self.db.commit()
        else:
            self.db.flush()
        return (
            self.db.query(ComplianceInstance)
            .filter(ComplianceInstance.compliance_item_id == item.id, ComplianceInstance.due_date == nxt)
            .one()
        )

    def generate_instances_for_company(self, *, company_id: uuid.UUID, horizon_months: int = 12) -> int:
        """Backfill instances in a forward window (used by dashboard)."""
        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        horizon_end = month_start + timedelta(days=32 * max(horizon_months, 1))

        items: list[ComplianceItem] = (
            self.db.query(ComplianceItem)
            .filter(ComplianceItem.company_id == company_id, ComplianceItem.is_active.is_(True))
            .order_by(ComplianceItem.created_at.asc())
            .all()
        )

        created = 0
        for item in items:
            p = RecurrenceParams.from_item(item)
            if not is_valid_recurrence_params(p):
                continue
            anchor = to_utc(item.created_at)
            dues = due_dates_in_half_open_range(p, month_start, horizon_end, anchor=anchor)
            for due in dues:
                if self.create_instance_if_absent(compliance_item_id=item.id, due_date=due):
                    created += 1
        self.db.commit()
        return created
