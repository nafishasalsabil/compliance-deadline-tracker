from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.schemas.document_checklist import ChecklistPatch, ChecklistRowRead
from app.services.document_checklist_service import DocumentChecklistService


router = APIRouter()


@router.get(
    "/{instance_id}/checklist",
    response_model=list[ChecklistRowRead],
)
def list_instance_checklist(
    instance_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return DocumentChecklistService(db).list_rows(user_id=user.id, instance_id=instance_id)


@router.patch(
    "/{instance_id}/checklist/{requirement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
)
def patch_instance_checklist_requirement(
    instance_id: uuid.UUID,
    requirement_id: uuid.UUID,
    payload: ChecklistPatch,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    DocumentChecklistService(db).patch_requirement(
        actor_user_id=user.id,
        instance_id=instance_id,
        requirement_id=requirement_id,
        payload=payload,
    )
    return None

