from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import ComplianceInstanceStatus
from app.schemas.common import ComplianceItemNested


class ComplianceInstanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    compliance_item_id: uuid.UUID
    assigned_user_id: uuid.UUID | None = None
    assigned_user_full_name: str | None = None
    due_date: datetime
    status: ComplianceInstanceStatus
    is_overdue: bool = Field(
        default=False,
        description="Computed: due before start of today (UTC) and status is not submitted/verified",
    )
    submitted_at: datetime | None
    submitted_by_user_id: uuid.UUID | None = None
    submission_method: str | None = None
    submission_reference: str | None = None
    receipt_document_id: uuid.UUID | None = None
    verified_at: datetime | None
    verified_by_user_id: uuid.UUID | None = None
    review_notes: str | None = Field(default=None, max_length=50_000)
    notes: str | None = Field(default=None, max_length=50_000)
    created_at: datetime
    updated_at: datetime
    compliance_item: ComplianceItemNested = Field(description="Template this instance belongs to")

    @model_validator(mode="after")
    def _compute_is_overdue(self) -> Self:
        """
        Overdue is not persisted; compute it dynamically for API responses.

        Rules:
        - is_overdue = due_date < start_of_today_utc AND raw status in {pending, in_progress}
        - effective status = overdue if is_overdue else raw status
        - submitted/verified never become overdue
        """
        raw = self.status
        if raw in (ComplianceInstanceStatus.submitted, ComplianceInstanceStatus.verified):
            return self.model_copy(update={"is_overdue": False, "status": raw})

        due = self.due_date

        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)

        now = datetime.now(timezone.utc)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        is_overdue = (due < today_start) and raw in (
            ComplianceInstanceStatus.pending,
            ComplianceInstanceStatus.in_progress,
        )
        effective = ComplianceInstanceStatus.overdue if is_overdue else raw
        return self.model_copy(update={"is_overdue": is_overdue, "status": effective})


class ComplianceInstanceStatusPatch(BaseModel):
    """PATCH /status: at least one field must be provided (use exclude_unset in the route/service)."""

    status: ComplianceInstanceStatus | None = Field(
        default=None,
        description="When set, transition instance to this status (subject to server rules)",
    )
    assigned_user_id: uuid.UUID | None = Field(
        default=None,
        description="Assign instance to a staff member (or null to unassign) when provided",
    )
    notes: str | None = Field(default=None, max_length=50_000, description="Replace notes when provided")

    submission_method: str | None = Field(default=None, max_length=80)
    submission_reference: str | None = Field(default=None, max_length=200)
    receipt_document_id: uuid.UUID | None = None
    review_notes: str | None = Field(default=None, max_length=50_000)
