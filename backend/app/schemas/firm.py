from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ComplianceInstanceStatus


class FirmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200, description="Firm display name")


class FirmRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    created_at: datetime
    updated_at: datetime | None


class FirmTemplateRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    firm_id: uuid.UUID
    title: str
    description: str | None
    frequency: str
    template_key: str | None
    created_at: datetime


class FirmTemplateCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200, description="Template display title")
    description: str | None = Field(default=None, description="Optional template description")
    frequency: Literal["monthly", "quarterly", "yearly"] = Field(description="Recurrence frequency")
    template_key: str | None = Field(default=None, description="Optional template key (e.g. bd.vat....)")


class FirmStaffMemberRead(BaseModel):
    user_id: uuid.UUID
    full_name: str | None
    email: str
    role: str


class FirmPortfolioItemRead(BaseModel):
    """Flat portfolio row across all firm companies."""

    model_config = ConfigDict(from_attributes=False)

    instance_id: uuid.UUID
    status: ComplianceInstanceStatus
    due_date: datetime
    title: str
    company_id: uuid.UUID
    company_name: str
    assigned_user_id: uuid.UUID | None
    assigned_user_full_name: str | None
    submission_reference: str | None = None
    receipt_document_id: uuid.UUID | None = None


class FirmTemplateApplyRequest(BaseModel):
    company_id: uuid.UUID = Field(description="Client company to apply the template to")
    assigned_user_id: uuid.UUID | None = Field(default=None, description="Optional assignee for the created compliance item")


class FirmAppliedInstanceNested(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    due_date: datetime
    status: ComplianceInstanceStatus


class FirmAppliedComplianceItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    company_id: uuid.UUID
    title: str
    description: str | None
    frequency: str
    day_of_month: int | None
    month_of_year: int | None
    custom_interval_days: int | None
    assigned_user_id: uuid.UUID | None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    instances: list[FirmAppliedInstanceNested] = Field(default_factory=list)

