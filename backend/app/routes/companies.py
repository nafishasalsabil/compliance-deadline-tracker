from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user, require_company_access, require_company_admin
from app.schemas.company import CompanyCreate, CompanyRead, CompanyUpdate
from app.services.company_service import CompanyService
from app.services.user_service import UserService


router = APIRouter()


@router.post("", response_model=CompanyRead, status_code=status.HTTP_201_CREATED)
def create_company(
    payload: CompanyCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CompanyRead:
    UserService(db).ensure_user(user.id, user.email)
    if not user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only platform admins can create companies")
    return CompanyService(db).create_company(
        name=payload.name,
        created_by_user_id=user.id,
        initial_admin_email=payload.admin_email,
    )


@router.get("", response_model=list[CompanyRead])
def list_companies(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[CompanyRead]:
    UserService(db).ensure_user(user.id, user.email)
    return CompanyService(db).list_companies_for_user(user.id)


@router.get("/{company_id}", response_model=CompanyRead)
def get_company(
    company_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(require_company_access)],
    db: Annotated[Session, Depends(get_db)],
) -> CompanyRead:
    UserService(db).ensure_user(user.id, user.email)
    return CompanyService(db).get_company_or_404(company_id, viewer_user_id=user.id)


@router.put("/{company_id}", response_model=CompanyRead)
def update_company(
    company_id: uuid.UUID,
    payload: CompanyUpdate,
    user: Annotated[CurrentUser, Depends(require_company_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> CompanyRead:
    UserService(db).ensure_user(user.id, user.email)
    return CompanyService(db).update_company_by_id(company_id=company_id, name=payload.name, actor_user_id=user.id)


@router.delete(
    "/{company_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None
)
def delete_company(
    company_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    UserService(db).ensure_user(user.id, user.email)
    if not user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only platform admins can delete companies")
    CompanyService(db).delete_company(company_id=company_id, actor_user_id=user.id)
    return None