from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.document import Document
from app.schemas.document import DocumentMetadataCreate
from app.services.access import accessible_company_ids


class DocumentService:
    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return self.db.query(Document).options(joinedload(Document.uploaded_by))

    def _instance_for_access(self, instance_id: uuid.UUID) -> ComplianceInstance | None:
        return (
            self.db.query(ComplianceInstance)
            .options(joinedload(ComplianceInstance.compliance_item))
            .filter(ComplianceInstance.id == instance_id)
            .first()
        )

    def _ensure_instance_access(self, user_id: uuid.UUID, instance: ComplianceInstance) -> None:
        company_id = instance.compliance_item.company_id
        if company_id not in accessible_company_ids(self.db, user_id):
            # Prefer 404 to avoid leaking cross-company data.
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")

    def list_by_instance(self, *, user_id: uuid.UUID, compliance_instance_id: uuid.UUID) -> list[Document]:
        instance = self._instance_for_access(compliance_instance_id)
        if instance is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")
        self._ensure_instance_access(user_id, instance)
        return (
            self._base_query()
            .filter(Document.compliance_instance_id == compliance_instance_id)
            .order_by(Document.uploaded_at.desc())
            .all()
        )

    def create_metadata(
        self,
        *,
        actor_user_id: uuid.UUID,
        payload: DocumentMetadataCreate,
    ) -> Document:
        instance = self._instance_for_access(payload.compliance_instance_id)
        if instance is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")
        self._ensure_instance_access(actor_user_id, instance)

        uploader = payload.uploaded_by_user_id if payload.uploaded_by_user_id is not None else actor_user_id
        if uploader != actor_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="uploaded_by_user_id may only be set to the authenticated user",
            )

        doc = Document(
            compliance_instance_id=payload.compliance_instance_id,
            file_name=payload.file_name,
            file_url=payload.file_url,
            uploaded_by_user_id=uploader,
        )
        self.db.add(doc)
        self.db.flush()
        self.db.add(
            ActivityLog(
                company_id=instance.compliance_item.company_id,
                entity_type="document",
                entity_id=doc.id,
                compliance_instance_id=instance.id,
                compliance_item_id=instance.compliance_item_id,
                user_id=actor_user_id,
                action="document.created",
                metadata_json={
                    "document_id": str(doc.id),
                    "file_name": doc.file_name,
                    "compliance_instance_id": str(instance.id),
                },
            )
        )
        self.db.commit()
        return self._base_query().filter(Document.id == doc.id).one()

    def delete(
        self,
        *,
        actor_user_id: uuid.UUID,
        document_id: uuid.UUID,
    ) -> None:
        doc = self._base_query().filter(Document.id == document_id).first()
        if doc is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
        inst = self._instance_for_access(doc.compliance_instance_id)
        if inst is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")
        self._ensure_instance_access(actor_user_id, inst)

        self.db.add(
            ActivityLog(
                company_id=inst.compliance_item.company_id,
                entity_type="document",
                entity_id=doc.id,
                compliance_instance_id=inst.id,
                compliance_item_id=inst.compliance_item_id,
                user_id=actor_user_id,
                action="document.deleted",
                metadata_json={
                    "document_id": str(doc.id),
                    "file_name": doc.file_name,
                    "compliance_instance_id": str(inst.id),
                },
            )
        )
        self.db.delete(doc)
        self.db.commit()
