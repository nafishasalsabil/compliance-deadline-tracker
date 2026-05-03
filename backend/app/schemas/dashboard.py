from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.activity_log import ActivityLogRead
from app.schemas.compliance_instance import ComplianceInstanceRead


class DashboardSummaryResponse(BaseModel):
    """Aggregated metrics for the dashboard home (GET /dashboard/summary)."""

    overdue_count: int = Field(
        ge=0,
        description="Past due (UTC) with raw status pending, in_progress, or overdue",
    )
    due_today_count: int = Field(ge=0, description="Due later today (UTC), not verified")
    due_this_week_count: int = Field(
        ge=0,
        description="Due after today through end of current ISO week (UTC), not verified",
    )
    upcoming_count: int = Field(
        ge=0,
        description="Due in the next 30 days after the current ISO week ends, not verified",
    )
    submitted_pending_review_count: int = Field(
        default=0,
        ge=0,
        description="Submitted instances awaiting reviewer verification",
    )
    submitted_missing_receipt_count: int = Field(
        default=0,
        ge=0,
        description="Submitted instances missing both receipt_document_id and submission_reference",
    )
    recent_instances: list[ComplianceInstanceRead] = Field(
        default_factory=list,
        description="Ten most recently updated instances in scope",
    )
    urgent_instances: list[ComplianceInstanceRead] = Field(
        default_factory=list,
        description="Non-verified instances that are overdue or due through end of ISO week, prioritized for action",
    )
    recent_activity: list[ActivityLogRead] = Field(
        default_factory=list,
        description="Recent audit-style events in scope (newest first)",
    )


class DashboardTrendPoint(BaseModel):
    date: str = Field(description="UTC date bucket (YYYY-MM-DD)")
    due_count: int = Field(ge=0)
    completed_count: int = Field(ge=0)
    overdue_count: int = Field(ge=0)


class DashboardSummary(BaseModel):
    now: datetime
    overdue_count: int
    due_soon_count: int
    upcoming_count: int


class DashboardOut(BaseModel):
    summary: DashboardSummary
    overdue: list[ComplianceInstanceRead]
    due_soon: list[ComplianceInstanceRead]
    upcoming: list[ComplianceInstanceRead]

