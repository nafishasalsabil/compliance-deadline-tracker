from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import DocumentCheckStatus
from app.schemas.document import DocumentRead
from app.schemas.document_requirement import DocumentRequirementRead
from app.schemas.common import UserNested


class ChecklistPatch(BaseModel):
    status: DocumentCheckStatus | None = None
    provided_document_id: uuid.UUID | None = None
    notes: str | None = Field(default=None, max_length=50_000)


class ChecklistRowRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    requirement: DocumentRequirementRead
    status: DocumentCheckStatus
    notes: str | None
    provided_document: DocumentRead | None = None
    updated_by_user_id: uuid.UUID | None = None
    updated_by: UserNested | None = None
    updated_at: datetime | None = None

