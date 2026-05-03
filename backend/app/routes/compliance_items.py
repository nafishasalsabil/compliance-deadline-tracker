from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, ensure_company_access, get_current_user
from app.schemas.compliance_item import ComplianceItemCreate, ComplianceItemRead, ComplianceItemUpdate
from app.services.compliance_item_service import ComplianceItemService


router = APIRouter()


@router.get("", response_model=list[ComplianceItemRead])
def list_items(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    company_id: uuid.UUID | None = Query(None, description="Filter to a single company"),
    is_active: bool | None = Query(None, description="Filter by active flag"),
):
    if company_id is not None:
        ensure_company_access(db, user, company_id)
    return ComplianceItemService(db).list_for_user(
        user.id,
        company_id=company_id,
        is_active=is_active,
    )


@router.post("", response_model=ComplianceItemRead, status_code=status.HTTP_201_CREATED)
def create_item(
    payload: ComplianceItemCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    ensure_company_access(db, user, payload.company_id)
    return ComplianceItemService(db).create(
        actor_user_id=user.id,
        company_id=payload.company_id,
        title=payload.title,
        description=payload.description,
        regulation_area=payload.regulation_area,
        authority_name=payload.authority_name,
        legal_basis=payload.legal_basis,
        submission_channel=payload.submission_channel,
        internal_owner_role=payload.internal_owner_role,
        risk_rating=payload.risk_rating,
        risk_notes=payload.risk_notes,
        penalty_notes=payload.penalty_notes,
        lead_time_days=payload.lead_time_days,
        frequency=payload.frequency,
        day_of_month=payload.day_of_month,
        month_of_year=payload.month_of_year,
        custom_interval_days=payload.custom_interval_days,
        assigned_user_id=payload.assigned_user_id,
    )


@router.get("/{item_id}", response_model=ComplianceItemRead)
def get_item(
    item_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    item = ComplianceItemService(db).get_by_id(item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
    ensure_company_access(db, user, item.company_id)
    return item


@router.put("/{item_id}", response_model=ComplianceItemRead)
def update_item(
    item_id: uuid.UUID,
    payload: ComplianceItemUpdate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    service = ComplianceItemService(db)
    item = service.get_by_id(item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
    ensure_company_access(db, user, item.company_id)
    return service.update(item, actor_user_id=user.id, payload=payload)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    service = ComplianceItemService(db)
    item = service.get_by_id(item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
    ensure_company_access(db, user, item.company_id)
    service.delete(item, actor_user_id=user.id)
    return None
