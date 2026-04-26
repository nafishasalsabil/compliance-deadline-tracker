from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UserNested


class CompanyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200, description="Display name of the company")
    admin_email: str | None = Field(
        default=None,
        description="Optional initial company admin email (platform admin only).",
    )


class CompanyUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=200, description="New display name")


class CompanyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str = Field(max_length=200)
    created_by_user_id: uuid.UUID
    created_at: datetime
    created_by: UserNested = Field(description="User who created the company record")
    current_user_role: str = Field(description="platform_admin | admin | member")
