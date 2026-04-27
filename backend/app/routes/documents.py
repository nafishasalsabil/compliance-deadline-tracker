from __future__ import annotations

from typing import Annotated

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.schemas.document import DocumentMetadataCreate, DocumentRead
from app.services.document_service import DocumentService
from app.services.user_service import UserService


router = APIRouter()


@router.post("", response_model=DocumentRead, status_code=status.HTTP_201_CREATED)
def create_document_metadata(
    payload: DocumentMetadataCreate,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    UserService(db).ensure_user(user.id, user.email)
    return DocumentService(db).create_metadata(actor_user_id=user.id, payload=payload)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: uuid.UUID,
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    UserService(db).ensure_user(user.id, user.email)
    DocumentService(db).delete(actor_user_id=user.id, document_id=document_id)
    return None
