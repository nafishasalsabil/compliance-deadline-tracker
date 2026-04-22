from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UserNested


class DocumentMetadataCreate(BaseModel):
    """POST /api/documents — metadata only (no file bytes)."""

    compliance_instance_id: uuid.UUID
    file_name: str = Field(min_length=1, max_length=255, description="Original file name")
    file_url: str = Field(
        min_length=1,
        max_length=2000,
        description="URL or locator for the stored file (e.g. public or signed URL)",
    )
    uploaded_by_user_id: uuid.UUID | None = Field(
        default=None,
        description="Defaults to the authenticated user; may only be set to that user",
    )


class DocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    compliance_instance_id: uuid.UUID
    file_name: str
    file_url: str = Field(max_length=2000)
    uploaded_by_user_id: uuid.UUID | None
    uploaded_at: datetime
    uploaded_by: UserNested | None = Field(default=None, description="Uploader, if recorded")
