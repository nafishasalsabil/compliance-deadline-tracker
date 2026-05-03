from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_instance_document_check import ComplianceInstanceDocumentCheck
from app.models.compliance_item_document_requirement import ComplianceItemDocumentRequirement
from app.models.document import Document
from app.models.enums import DocumentCheckStatus
from app.schemas.document_checklist import ChecklistPatch, ChecklistRowRead
from app.schemas.document_requirement import DocumentRequirementRead
from app.schemas.document import DocumentRead
from app.schemas.common import UserNested
from app.services.access import accessible_company_ids


class DocumentChecklistService:
    def __init__(self, db: Session):
        self.db = db

    def _instance_for_access(self, *, user_id: uuid.UUID, instance_id: uuid.UUID) -> ComplianceInstance:
        inst = (
            self.db.query(ComplianceInstance)
            .options(joinedload(ComplianceInstance.compliance_item))
            .filter(ComplianceInstance.id == instance_id)
            .first()
        )
        if inst is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")
        company_id = inst.compliance_item.company_id
        if company_id not in accessible_company_ids(self.db, user_id):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance instance not found")
        return inst

    def list_rows(self, *, user_id: uuid.UUID, instance_id: uuid.UUID) -> list[ChecklistRowRead]:
        inst = self._instance_for_access(user_id=user_id, instance_id=instance_id)
        item_id = inst.compliance_item_id

        reqs = (
            self.db.query(ComplianceItemDocumentRequirement)
            .filter(ComplianceItemDocumentRequirement.compliance_item_id == item_id)
            .order_by(
                ComplianceItemDocumentRequirement.sort_order.asc().nulls_last(),
                ComplianceItemDocumentRequirement.created_at.asc(),
            )
            .all()
        )

        checks = (
            self.db.query(ComplianceInstanceDocumentCheck)
            .options(
                joinedload(ComplianceInstanceDocumentCheck.provided_document).joinedload(Document.uploaded_by),
                joinedload(ComplianceInstanceDocumentCheck.updated_by),
                joinedload(ComplianceInstanceDocumentCheck.requirement),
            )
            .filter(ComplianceInstanceDocumentCheck.compliance_instance_id == instance_id)
            .all()
        )
        by_req: dict[uuid.UUID, ComplianceInstanceDocumentCheck] = {c.requirement_id: c for c in checks}

        out: list[ChecklistRowRead] = []
        for r in reqs:
            c = by_req.get(r.id)
            if c is None:
                out.append(
                    ChecklistRowRead(
                        requirement=DocumentRequirementRead.model_validate(r),
                        status=DocumentCheckStatus.missing,
                        notes=None,
                        provided_document=None,
                        updated_by_user_id=None,
                        updated_by=None,
                        updated_at=None,
                    )
                )
                continue
            out.append(
                ChecklistRowRead(
                    requirement=DocumentRequirementRead.model_validate(r),
                    status=c.status,
                    notes=c.notes,
                    provided_document=DocumentRead.model_validate(c.provided_document) if c.provided_document else None,
                    updated_by_user_id=c.updated_by_user_id,
                    updated_by=UserNested.model_validate(c.updated_by) if c.updated_by else None,
                    updated_at=c.updated_at,
                )
            )
        return out

    def patch_requirement(
        self,
        *,
        actor_user_id: uuid.UUID,
        instance_id: uuid.UUID,
        requirement_id: uuid.UUID,
        payload: ChecklistPatch,
    ) -> None:
        inst = self._instance_for_access(user_id=actor_user_id, instance_id=instance_id)
        req = self.db.get(ComplianceItemDocumentRequirement, requirement_id)
        if req is None or req.compliance_item_id != inst.compliance_item_id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found")

        data = payload.model_dump(exclude_unset=True)
        if not data:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update")

        check = (
            self.db.query(ComplianceInstanceDocumentCheck)
            .filter(
                ComplianceInstanceDocumentCheck.compliance_instance_id == instance_id,
                ComplianceInstanceDocumentCheck.requirement_id == requirement_id,
            )
            .first()
        )
        created = False
        if check is None:
            check = ComplianceInstanceDocumentCheck(
                compliance_instance_id=instance_id,
                requirement_id=requirement_id,
                status=DocumentCheckStatus.missing,
            )
            self.db.add(check)
            created = True
            self.db.flush()

        next_status = data.get("status", check.status)
        next_doc_id = data.get("provided_document_id", check.provided_document_id)
        next_notes = data.get("notes", check.notes)

        if next_status == DocumentCheckStatus.provided:
            if next_doc_id is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="provided_document_id is required when status is provided",
                )
            doc = self.db.get(Document, next_doc_id)
            if doc is None or doc.compliance_instance_id != instance_id:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found for this instance")

        if next_status == DocumentCheckStatus.waived:
            if not (next_notes or "").strip():
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="notes is required when status is waived",
                )
            # Waived implies no provided document.
            next_doc_id = None

        if next_status == DocumentCheckStatus.missing:
            next_doc_id = None

        old = {"status": check.status.value, "provided_document_id": str(check.provided_document_id) if check.provided_document_id else None}
        check.status = next_status
        check.provided_document_id = next_doc_id
        if "notes" in data:
            check.notes = next_notes
        check.updated_by_user_id = actor_user_id
        check.updated_at = datetime.now(timezone.utc)

        self.db.add(
            ActivityLog(
                company_id=inst.compliance_item.company_id,
                entity_type="doc_check",
                entity_id=check.id,
                compliance_instance_id=inst.id,
                compliance_item_id=inst.compliance_item_id,
                user_id=actor_user_id,
                action="document_check.updated" if not created else "document_check.created",
                metadata_json={
                    "requirement_id": str(requirement_id),
                    "requirement_name": req.name,
                    "from": old,
                    "to": {
                        "status": check.status.value,
                        "provided_document_id": str(check.provided_document_id) if check.provided_document_id else None,
                    },
                },
            )
        )
        self.db.commit()

