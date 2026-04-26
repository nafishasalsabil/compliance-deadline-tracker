from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, require_company_admin
from app.schemas.company_member import CompanyMemberInviteCreate, CompanyMemberRead
from app.services.company_member_service import CompanyMemberService

router = APIRouter()


@router.get("/{company_id}/members", response_model=list[CompanyMemberRead])
def list_company_members(
    company_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(require_company_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> list[CompanyMemberRead]:
    rows = CompanyMemberService(db).list_members(
        company_id=company_id,
        actor_user_id=user.id,
        actor_is_platform_admin=user.is_platform_admin,
    )
    return [CompanyMemberRead(**r) for r in rows]


@router.post("/{company_id}/members", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def add_company_member(
    company_id: uuid.UUID,
    payload: CompanyMemberInviteCreate,
    user: Annotated[CurrentUser, Depends(require_company_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    CompanyMemberService(db).add_member_or_invite(
        company_id=company_id,
        email=payload.email,
        role=payload.role,
        invited_by_user_id=user.id,
        actor_is_platform_admin=user.is_platform_admin,
        send_invite_email=payload.send_invite_email,
    )
    return None


@router.delete("/{company_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def remove_company_member(
    company_id: uuid.UUID,
    user_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(require_company_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    CompanyMemberService(db).remove_member_or_invite(
        company_id=company_id,
        target_id=user_id,
        actor_user_id=user.id,
        actor_is_platform_admin=user.is_platform_admin,
    )
    return None

