"""Minimal nested DTOs for API responses (ORM-friendly via from_attributes)."""

from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ComplianceFrequency


class UserNested(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str = Field(max_length=320)
    full_name: str | None = Field(default=None, max_length=200)


class CompanyNested(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str = Field(max_length=200)


class ComplianceItemNested(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    company_id: uuid.UUID
    title: str = Field(max_length=200)
    frequency: ComplianceFrequency
    company: CompanyNested | None = Field(
        default=None,
        description="Owning company when the relationship is loaded",
    )
