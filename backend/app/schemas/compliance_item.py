from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import ComplianceFrequency
from app.schemas.common import CompanyNested, UserNested


def _validate_schedule_for_frequency(
    *,
    frequency: ComplianceFrequency,
    day_of_month: int | None,
    month_of_year: int | None,
    custom_interval_days: int | None,
) -> None:
    if frequency in (ComplianceFrequency.monthly, ComplianceFrequency.quarterly):
        if day_of_month is None:
            raise ValueError("day_of_month is required for monthly/quarterly frequency")
        if month_of_year is not None:
            raise ValueError("month_of_year must be null for monthly/quarterly frequency")
        if custom_interval_days is not None:
            raise ValueError("custom_interval_days must be null unless frequency is custom")
    elif frequency == ComplianceFrequency.yearly:
        if day_of_month is None or month_of_year is None:
            raise ValueError("day_of_month and month_of_year are required for yearly frequency")
        if custom_interval_days is not None:
            raise ValueError("custom_interval_days must be null unless frequency is custom")
    elif frequency == ComplianceFrequency.custom:
        if custom_interval_days is None:
            raise ValueError("custom_interval_days is required for custom frequency")


class ComplianceItemCreate(BaseModel):
    company_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=50_000)

    # Compliance register fields (optional)
    regulation_area: str | None = Field(default=None, max_length=80)
    authority_name: str | None = Field(default=None, max_length=200)
    legal_basis: str | None = Field(default=None, max_length=50_000)
    submission_channel: str | None = Field(default=None, max_length=120)
    internal_owner_role: str | None = Field(default=None, max_length=120)

    # Risk metadata (optional)
    risk_rating: str | None = Field(default=None, max_length=40)
    risk_notes: str | None = Field(default=None, max_length=50_000)
    penalty_notes: str | None = Field(default=None, max_length=50_000)
    lead_time_days: int | None = Field(default=None, ge=0, le=3650)

    frequency: ComplianceFrequency
    day_of_month: int | None = Field(default=None, ge=1, le=31)
    month_of_year: int | None = Field(default=None, ge=1, le=12)
    custom_interval_days: int | None = Field(default=None, ge=1, le=3660)
    assigned_user_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def validate_schedule(self) -> ComplianceItemCreate:
        _validate_schedule_for_frequency(
            frequency=self.frequency,
            day_of_month=self.day_of_month,
            month_of_year=self.month_of_year,
            custom_interval_days=self.custom_interval_days,
        )
        return self


class ComplianceItemUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=50_000)

    regulation_area: str | None = Field(default=None, max_length=80)
    authority_name: str | None = Field(default=None, max_length=200)
    legal_basis: str | None = Field(default=None, max_length=50_000)
    submission_channel: str | None = Field(default=None, max_length=120)
    internal_owner_role: str | None = Field(default=None, max_length=120)

    risk_rating: str | None = Field(default=None, max_length=40)
    risk_notes: str | None = Field(default=None, max_length=50_000)
    penalty_notes: str | None = Field(default=None, max_length=50_000)
    lead_time_days: int | None = Field(default=None, ge=0, le=3650)

    frequency: ComplianceFrequency | None = None
    day_of_month: int | None = Field(default=None, ge=1, le=31)
    month_of_year: int | None = Field(default=None, ge=1, le=12)
    custom_interval_days: int | None = Field(default=None, ge=1, le=3660)
    assigned_user_id: uuid.UUID | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def validate_schedule_when_frequency_set(self) -> ComplianceItemUpdate:
        if self.frequency is None:
            return self
        _validate_schedule_for_frequency(
            frequency=self.frequency,
            day_of_month=self.day_of_month,
            month_of_year=self.month_of_year,
            custom_interval_days=self.custom_interval_days,
        )
        return self


class ComplianceItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    company_id: uuid.UUID
    title: str
    description: str | None

    regulation_area: str | None
    authority_name: str | None
    legal_basis: str | None
    submission_channel: str | None
    internal_owner_role: str | None

    risk_rating: str | None
    risk_notes: str | None
    penalty_notes: str | None
    lead_time_days: int | None

    frequency: ComplianceFrequency
    day_of_month: int | None
    month_of_year: int | None
    custom_interval_days: int | None
    assigned_user_id: uuid.UUID | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    company: CompanyNested = Field(description="Owning company")
    assigned_user: UserNested | None = Field(default=None, description="Assignee, if any")
