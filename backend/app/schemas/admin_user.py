from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, Field


class AdminUserCreate(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    role: Literal["platform_admin", "admin", "member"]
    company_id: uuid.UUID | None = None


class AdminUserRead(BaseModel):
    id: uuid.UUID
    email: str
    is_platform_admin: bool
    company_id: uuid.UUID | None = None
    company_role: str | None = None
