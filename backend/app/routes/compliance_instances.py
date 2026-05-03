from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.enums import ComplianceInstanceStatus
from app.routes.deps import CurrentUser, ensure_company_access, ensure_company_reviewer, get_current_user
from app.schemas.compliance_instance import ComplianceInstanceRead, ComplianceInstanceStatusPatch
from app.schemas.document import DocumentRead
from app.services.compliance_instance_service import ComplianceInstanceService
from app.services.document_service import DocumentService
from app.services.user_service import UserService


router = APIRouter()


@router.get("", response_model=list[ComplianceInstanceRead])
def list_instances(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    company_id: uuid.UUID | None = Query(None),
    status: ComplianceInstanceStatus | None = Query(None),
    assigned_user_id: uuid.UUID | None = Query(None),
    due_before: datetime | None = Query(None),
    due_after: datetime | None = Query(None),
):
    if company_id is not None:
        ensure_company_access(db, user, company_id)
    return ComplianceInstanceService(db).list_for_user(
        user.id,
        company_id=company_id,
        status=status,
        assigned_user_id=assigned_user_id,
        due_before=due_before,
        due_after=due_after,
    )


@router.get("/{instance_id}/documents", response_model=list[DocumentRead])
def list_instance_documents(
    instance_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    UserService(db).ensure_user(user.id, user.email)
    return DocumentService(db).list_by_instance(user_id=user.id, compliance_instance_id=instance_id)


@router.get("/{instance_id}", response_model=ComplianceInstanceRead)
def get_instance(
    instance_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    instance = ComplianceInstanceService(db).get_by_id(instance_id)
    if instance is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instance not found")
    ensure_company_access(db, user, instance.compliance_item.company_id)
    return instance


@router.patch("/{instance_id}/status", response_model=ComplianceInstanceRead)
def patch_instance_status(
    instance_id: uuid.UUID,
    payload: ComplianceInstanceStatusPatch,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    service = ComplianceInstanceService(db)
    instance = service.get_by_id(instance_id)
    if instance is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instance not found")
    company_id = instance.compliance_item.company_id
    ensure_company_access(db, user, company_id)

    data = payload.model_dump(exclude_unset=True)
    next_status = data.get("status")
    actor_can_verify = False
    if next_status == ComplianceInstanceStatus.verified:
        ensure_company_reviewer(db, user, company_id)
        actor_can_verify = True

    return service.patch_status(instance, actor_user_id=user.id, actor_can_verify=actor_can_verify, payload=payload)
