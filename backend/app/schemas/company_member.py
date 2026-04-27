from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CompanyMemberInviteCreate(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    role: str = Field(default="member", max_length=40)
    send_invite_email: bool = Field(
        default=True,
        description="If true, Supabase sends a password set/reset email (requires Auth mailer). Otherwise a user is provisioned without emailing.",
    )


class CompanyMemberRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(description="User ID for active members; invitation ID for invited members.")
    email: str = Field(max_length=320)
    role: str = Field(max_length=40)
    status: str = Field(description="active or invited")
    created_at: datetime
    can_remove: bool = Field(description="Whether the current caller can remove this entry.")

