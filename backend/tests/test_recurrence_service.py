from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from app.models.enums import ComplianceFrequency
from app.services.recurrence_service import (
    RecurrenceParams,
    RecurrenceService,
    next_due_strictly_after,
)


def dt(y: int, m: int, d: int, hh: int = 0, mm: int = 0, ss: int = 0) -> datetime:
    return datetime(y, m, d, hh, mm, ss, tzinfo=timezone.utc)


def eod(y: int, m: int, d: int) -> datetime:
    return dt(y, m, d, 23, 59, 59)


def test_monthly_next_due_date() -> None:
    p = RecurrenceParams(
        frequency=ComplianceFrequency.monthly,
        day_of_month=15,
        month_of_year=None,
        custom_interval_days=None,
    )
    assert next_due_strictly_after(p, dt(2026, 1, 10)) == eod(2026, 1, 15)

    # strictly-after semantics: if "after" is already at the due instant,
    # the next due is the next month.
    assert next_due_strictly_after(p, eod(2026, 1, 15)) == eod(2026, 2, 15)


def test_quarterly_next_due_date() -> None:
    # Quarterly uses "end month of the quarter" (Mar/Jun/Sep/Dec) at configured day-of-month.
    p = RecurrenceParams(
        frequency=ComplianceFrequency.quarterly,
        day_of_month=10,
        month_of_year=None,
        custom_interval_days=None,
    )
    assert next_due_strictly_after(p, dt(2026, 2, 1)) == eod(2026, 3, 10)
    assert next_due_strictly_after(p, eod(2026, 3, 10)) == eod(2026, 6, 10)


def test_yearly_next_due_date() -> None:
    p = RecurrenceParams(
        frequency=ComplianceFrequency.yearly,
        day_of_month=31,
        month_of_year=12,
        custom_interval_days=None,
    )
    assert next_due_strictly_after(p, dt(2026, 1, 1)) == eod(2026, 12, 31)
    assert next_due_strictly_after(p, eod(2026, 12, 31)) == eod(2027, 12, 31)


def test_custom_interval_next_due_date() -> None:
    p = RecurrenceParams(
        frequency=ComplianceFrequency.custom,
        day_of_month=None,
        month_of_year=None,
        custom_interval_days=30,
    )
    anchor = dt(2026, 1, 1)  # anchor is required for custom schedules

    assert next_due_strictly_after(p, dt(2026, 1, 15), anchor=anchor) == eod(2026, 1, 31)
    assert next_due_strictly_after(p, eod(2026, 1, 31), anchor=anchor) == eod(2026, 3, 2)


def test_duplicate_prevention_scenario_logically() -> None:
    """
    Logical duplicate prevention:
    - first call inserts one pending instance
    - second call with same (item_id, due_date) returns False and does not add another row
    """

    @dataclass
    class FakeDB:
        added: list[tuple[uuid.UUID, datetime]]

        def add(self, obj) -> None:  # noqa: ANN001
            self.added.append((obj.compliance_item_id, obj.due_date))

    class TestableRecurrenceService(RecurrenceService):
        def __init__(self, db: FakeDB):
            super().__init__(db)  # type: ignore[arg-type]
            self._seen: set[tuple[uuid.UUID, datetime]] = set()

        def instance_exists_for_due(self, *, compliance_item_id: uuid.UUID, due_date: datetime) -> bool:
            return (compliance_item_id, due_date) in self._seen

        def create_instance_if_absent(self, *, compliance_item_id: uuid.UUID, due_date: datetime) -> bool:
            created = super().create_instance_if_absent(compliance_item_id=compliance_item_id, due_date=due_date)
            if created:
                self._seen.add((compliance_item_id, due_date.replace(tzinfo=timezone.utc) if due_date.tzinfo is None else due_date))
            return created

    fake_db = FakeDB(added=[])
    svc = TestableRecurrenceService(fake_db)

    item_id = uuid.uuid4()
    due = eod(2026, 5, 15)

    assert svc.create_instance_if_absent(compliance_item_id=item_id, due_date=due) is True
    assert svc.create_instance_if_absent(compliance_item_id=item_id, due_date=due) is False

    assert len(fake_db.added) == 1
    assert fake_db.added[0][0] == item_id
    assert fake_db.added[0][1] == due

