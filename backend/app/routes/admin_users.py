from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.company_membership import CompanyMembership
from app.routes.deps import CurrentUser, require_platform_admin
from app.schemas.admin_user import AdminUserCreate, AdminUserRead
from app.services.admin_user_service import AdminUserService

router = APIRouter()


@router.post("/users", response_model=AdminUserRead, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    payload: AdminUserCreate,
    _user: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminUserRead:
    user = AdminUserService(db).create_user(
        email=payload.email,
        role=payload.role,
        company_id=payload.company_id,
    )
    membership = None
    if payload.company_id is not None:
        membership = (
            db.query(CompanyMembership.role)
            .filter(CompanyMembership.user_id == user.id, CompanyMembership.company_id == payload.company_id)
            .first()
        )
    return AdminUserRead(
        id=user.id,
        email=user.email,
        is_platform_admin=user.is_platform_admin,
        company_id=payload.company_id,
        company_role=membership[0] if membership else None,
    )
