from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class HealthRead(BaseModel):
    """`GET /api/health` response."""

    status: Literal["ok"] = Field(default="ok", description="Liveness indicator")
