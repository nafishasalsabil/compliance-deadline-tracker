from __future__ import annotations

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.schemas.firm import (
    FirmCreate,
    FirmRead,
    FirmAppliedComplianceItemRead,
    FirmPortfolioItemRead,
    FirmStaffMemberRead,
    FirmTemplateCreate,
    FirmTemplateRead,
    FirmTemplateApplyRequest,
)
from app.services.firm_service import FirmService


router = APIRouter()


@router.post("", response_model=FirmRead, status_code=status.HTTP_201_CREATED)
def create_firm(
    payload: FirmCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FirmRead:
    firm = FirmService(db).create_firm(actor_user_id=user.id, name=payload.name)
    return FirmRead.model_validate(firm)


@router.get("/{firm_id}/portfolio", response_model=list[FirmPortfolioItemRead])
def get_firm_portfolio(
    firm_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    due_before: date | None = Query(None, description="UTC date filter (inclusive)"),
    due_after: date | None = Query(None, description="UTC date filter (inclusive)"),
    status_value: str | None = Query(None, alias="status", description="Filter by instance status"),
    assigned_user_id: uuid.UUID | None = Query(None),
) -> list[FirmPortfolioItemRead]:
    return FirmService(db).portfolio_feed(
        firm_id=firm_id,
        actor_user_id=user.id,
        due_before=due_before,
        due_after=due_after,
        status_value=status_value,
        assigned_user_id=assigned_user_id,
    )


@router.post(
    "/{firm_id}/templates/{template_id}/apply",
    response_model=FirmAppliedComplianceItemRead,
    status_code=status.HTTP_201_CREATED,
)
def apply_firm_template(
    firm_id: uuid.UUID,
    template_id: uuid.UUID,
    payload: FirmTemplateApplyRequest,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FirmAppliedComplianceItemRead:
    return FirmService(db).apply_template_to_company(
        firm_id=firm_id,
        template_id=template_id,
        actor_user_id=user.id,
        company_id=payload.company_id,
        assigned_user_id=payload.assigned_user_id,
    )


@router.get("/{firm_id}/templates", response_model=list[FirmTemplateRead])
def get_firm_templates(
    firm_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[FirmTemplateRead]:
    return FirmService(db).list_firm_templates(firm_id=firm_id, actor_user_id=user.id)


@router.post(
    "/{firm_id}/templates",
    response_model=FirmTemplateRead,
    status_code=status.HTTP_201_CREATED,
)
def post_firm_template(
    firm_id: uuid.UUID,
    payload: FirmTemplateCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FirmTemplateRead:
    return FirmService(db).create_firm_template(firm_id=firm_id, actor_user_id=user.id, payload=payload)


@router.get("/{firm_id}/staff", response_model=list[FirmStaffMemberRead])
def get_firm_staff(
    firm_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[FirmStaffMemberRead]:
    return FirmService(db).list_firm_staff(firm_id=firm_id, actor_user_id=user.id)

