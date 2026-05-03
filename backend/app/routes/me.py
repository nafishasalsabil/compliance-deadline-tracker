from __future__ import annotations

from typing import Annotated

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.firm import Firm
from app.models.firm_membership import FirmMembership
from app.routes.deps import CurrentUser, get_current_user

router = APIRouter()


class MeRead(BaseModel):
    id: str
    email: str | None
    is_platform_admin: bool


@router.get("/me", response_model=MeRead)
def get_me(user: Annotated[CurrentUser, Depends(get_current_user)]) -> MeRead:
    return MeRead(id=str(user.id), email=user.email, is_platform_admin=user.is_platform_admin)


class MeFirmRow(BaseModel):
    firm_id: uuid.UUID | None
    firm_name: str | None
    role: str | None
    is_platform_admin: bool


@router.get("/me/firm", response_model=MeFirmRow | list[MeFirmRow])
def get_my_firm(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MeFirmRow | list[MeFirmRow]:
    rows = (
        db.query(FirmMembership.firm_id, Firm.name, FirmMembership.role)
        .join(Firm, Firm.id == FirmMembership.firm_id)
        .filter(FirmMembership.user_id == user.id)
        .order_by(Firm.created_at.desc())
        .all()
    )
    if rows:
        out = [
            MeFirmRow(
                firm_id=fid,
                firm_name=fname,
                role=role,
                is_platform_admin=user.is_platform_admin,
            )
            for fid, fname, role in rows
        ]
        return out[0] if len(out) == 1 else out

    if user.is_platform_admin:
        return MeFirmRow(firm_id=None, firm_name=None, role=None, is_platform_admin=True)

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No firm membership found for this user",
    )

