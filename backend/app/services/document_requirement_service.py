from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog
from app.models.compliance_item import ComplianceItem
from app.models.compliance_item_document_requirement import ComplianceItemDocumentRequirement
from app.schemas.document_requirement import DocumentRequirementCreate, DocumentRequirementUpdate
from app.services.access import accessible_company_ids


class DocumentRequirementService:
    def __init__(self, db: Session):
        self.db = db

    def _get_item_for_access(self, *, user_id: uuid.UUID, item_id: uuid.UUID) -> ComplianceItem:
        item = self.db.get(ComplianceItem, item_id)
        if item is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
        if item.company_id not in accessible_company_ids(self.db, user_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
        return item

    def list_for_item(self, *, user_id: uuid.UUID, item_id: uuid.UUID) -> list[ComplianceItemDocumentRequirement]:
        _ = self._get_item_for_access(user_id=user_id, item_id=item_id)
        return (
            self.db.query(ComplianceItemDocumentRequirement)
            .filter(ComplianceItemDocumentRequirement.compliance_item_id == item_id)
            .order_by(
                ComplianceItemDocumentRequirement.sort_order.asc().nulls_last(),
                ComplianceItemDocumentRequirement.created_at.asc(),
            )
            .all()
        )

    def create(
        self,
        *,
        actor_user_id: uuid.UUID,
        item_id: uuid.UUID,
        payload: DocumentRequirementCreate,
    ) -> ComplianceItemDocumentRequirement:
        item = self._get_item_for_access(user_id=actor_user_id, item_id=item_id)
        req = ComplianceItemDocumentRequirement(
            compliance_item_id=item_id,
            name=payload.name.strip(),
            description=payload.description,
            is_required=bool(payload.is_required),
            sort_order=payload.sort_order,
        )
        self.db.add(req)
        self.db.flush()
        self.db.add(
            ActivityLog(
                company_id=item.company_id,
                entity_type="doc_requirement",
                entity_id=req.id,
                compliance_item_id=item.id,
                user_id=actor_user_id,
                action="document_requirement.created",
                metadata_json={
                    "compliance_item_id": str(item.id),
                    "requirement_id": str(req.id),
                    "name": req.name,
                    "is_required": req.is_required,
                },
            )
        )
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A requirement with that name already exists for this compliance item",
            )
        self.db.refresh(req)
        return req

    def update(
        self,
        *,
        actor_user_id: uuid.UUID,
        item_id: uuid.UUID,
        requirement_id: uuid.UUID,
        payload: DocumentRequirementUpdate,
    ) -> ComplianceItemDocumentRequirement:
        item = self._get_item_for_access(user_id=actor_user_id, item_id=item_id)
        req = self.db.get(ComplianceItemDocumentRequirement, requirement_id)
        if req is None or req.compliance_item_id != item_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found")

        data = payload.model_dump(exclude_unset=True)
        if not data:
            return req

        if "name" in data and data["name"] is not None:
            req.name = str(data["name"]).strip()
        if "description" in data:
            req.description = data["description"]
        if "is_required" in data and data["is_required"] is not None:
            req.is_required = bool(data["is_required"])
        if "sort_order" in data:
            req.sort_order = data["sort_order"]

        self.db.add(
            ActivityLog(
                company_id=item.company_id,
                entity_type="doc_requirement",
                entity_id=req.id,
                compliance_item_id=item.id,
                user_id=actor_user_id,
                action="document_requirement.updated",
                metadata_json={"changes": payload.model_dump(exclude_unset=True, mode="json")},
            )
        )
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A requirement with that name already exists for this compliance item",
            )
        self.db.refresh(req)
        return req

    def delete(
        self,
        *,
        actor_user_id: uuid.UUID,
        item_id: uuid.UUID,
        requirement_id: uuid.UUID,
    ) -> None:
        item = self._get_item_for_access(user_id=actor_user_id, item_id=item_id)
        req = self.db.get(ComplianceItemDocumentRequirement, requirement_id)
        if req is None or req.compliance_item_id != item_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found")

        self.db.add(
            ActivityLog(
                company_id=item.company_id,
                entity_type="doc_requirement",
                entity_id=req.id,
                compliance_item_id=item.id,
                user_id=actor_user_id,
                action="document_requirement.deleted",
                metadata_json={"name": req.name, "requirement_id": str(req.id)},
            )
        )
        self.db.delete(req)
        self.db.commit()

