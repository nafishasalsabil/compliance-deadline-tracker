from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.routes.deps import CurrentUser, get_current_user

router = APIRouter()


class MeRead(BaseModel):
    id: str
    email: str | None
    is_platform_admin: bool


@router.get("/me", response_model=MeRead)
def get_me(user: Annotated[CurrentUser, Depends(get_current_user)]) -> MeRead:
    return MeRead(id=str(user.id), email=user.email, is_platform_admin=user.is_platform_admin)

