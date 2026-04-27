from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import CompanyNested, UserNested


class ActivityLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    action: str = Field(max_length=120)
    metadata_json: dict[str, Any] | None = None
    created_at: datetime
    user_id: uuid.UUID | None = None
    company_id: uuid.UUID | None = None
    company: CompanyNested | None = Field(default=None, description="Company when loaded")
    entity_type: str | None = Field(default=None, description="company | member | item | instance | document")
    entity_id: uuid.UUID | None = None
    compliance_instance_id: uuid.UUID | None = None
    compliance_item_id: uuid.UUID | None = None
    user: UserNested | None = Field(default=None, description="Actor, when loaded")
