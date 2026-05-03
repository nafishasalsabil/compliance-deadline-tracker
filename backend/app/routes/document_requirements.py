from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.schemas.document_requirement import (
    DocumentRequirementCreate,
    DocumentRequirementRead,
    DocumentRequirementUpdate,
)
from app.services.document_requirement_service import DocumentRequirementService


router = APIRouter()


@router.get(
    "/{item_id}/document-requirements",
    response_model=list[DocumentRequirementRead],
)
def list_document_requirements(
    item_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    rows = DocumentRequirementService(db).list_for_item(user_id=user.id, item_id=item_id)
    return [DocumentRequirementRead.model_validate(r) for r in rows]


@router.post(
    "/{item_id}/document-requirements",
    response_model=DocumentRequirementRead,
    status_code=status.HTTP_201_CREATED,
)
def create_document_requirement(
    item_id: uuid.UUID,
    payload: DocumentRequirementCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    row = DocumentRequirementService(db).create(actor_user_id=user.id, item_id=item_id, payload=payload)
    return DocumentRequirementRead.model_validate(row)


@router.put(
    "/{item_id}/document-requirements/{requirement_id}",
    response_model=DocumentRequirementRead,
)
def update_document_requirement(
    item_id: uuid.UUID,
    requirement_id: uuid.UUID,
    payload: DocumentRequirementUpdate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    row = DocumentRequirementService(db).update(
        actor_user_id=user.id,
        item_id=item_id,
        requirement_id=requirement_id,
        payload=payload,
    )
    return DocumentRequirementRead.model_validate(row)


@router.delete(
    "/{item_id}/document-requirements/{requirement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_model=None,
)
def delete_document_requirement(
    item_id: uuid.UUID,
    requirement_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    DocumentRequirementService(db).delete(actor_user_id=user.id, item_id=item_id, requirement_id=requirement_id)
    return None

