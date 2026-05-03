from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DocumentRequirementCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=50_000)
    is_required: bool = Field(default=True)
    sort_order: int | None = Field(default=None, ge=0, le=10_000)


class DocumentRequirementUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=50_000)
    is_required: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=10_000)


class DocumentRequirementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    compliance_item_id: uuid.UUID
    name: str
    description: str | None
    is_required: bool
    sort_order: int | None
    created_at: datetime
    updated_at: datetime

