from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.document import Document
from app.models.enums import ComplianceInstanceStatus
from app.models.user import User
from app.schemas.compliance_instance import ComplianceInstanceStatusPatch
from app.services.access import accessible_company_ids
from app.services.recurrence_service import RecurrenceService


class ComplianceInstanceService:
    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return self.db.query(ComplianceInstance).options(
            joinedload(ComplianceInstance.compliance_item).joinedload(ComplianceItem.company),
        )

    def _append_activity(
        self,
        *,
        actor_user_id: uuid.UUID,
        instance: ComplianceInstance,
        action: str,
        metadata: dict[str, Any] | None,
    ) -> None:
        company_id = None
        try:
            company_id = instance.compliance_item.company_id  # type: ignore[union-attr]
        except Exception:
            company_id = None
        self.db.add(
            ActivityLog(
                company_id=company_id,
                entity_type="instance",
                entity_id=instance.id,
                compliance_instance_id=instance.id,
                compliance_item_id=instance.compliance_item_id,
                user_id=actor_user_id,
                action=action,
                metadata_json=metadata,
            )
        )

    def _apply_status_filter(self, q, status_value: ComplianceInstanceStatus | None, *, today_start: datetime):
        if status_value is None:
            return q
        if status_value == ComplianceInstanceStatus.overdue:
            # Effective overdue is computed; tolerate legacy stored "overdue" too.
            return q.filter(
                or_(
                    ComplianceInstance.status == ComplianceInstanceStatus.overdue,
                    and_(
                        ComplianceInstance.due_date < today_start,
                        ComplianceInstance.status.in_(
                            (ComplianceInstanceStatus.pending, ComplianceInstanceStatus.in_progress)
                        ),
                    ),
                )
            )
        if status_value == ComplianceInstanceStatus.pending:
            return q.filter(
                ComplianceInstance.status == ComplianceInstanceStatus.pending,
                ComplianceInstance.due_date >= today_start,
            )
        if status_value == ComplianceInstanceStatus.in_progress:
            return q.filter(
                ComplianceInstance.status == ComplianceInstanceStatus.in_progress,
                ComplianceInstance.due_date >= today_start,
            )
        return q.filter(ComplianceInstance.status == status_value)

    def list_for_user(
        self,
        user_id: uuid.UUID,
        *,
        company_id: uuid.UUID | None = None,
        status: ComplianceInstanceStatus | None = None,
        assigned_user_id: uuid.UUID | None = None,
        due_before: datetime | None = None,
        due_after: datetime | None = None,
    ) -> list[ComplianceInstance]:
        accessible = accessible_company_ids(self.db, user_id)
        if not accessible:
            return []
        if company_id is not None and company_id not in accessible:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
        now = datetime.now(timezone.utc)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        q = (
            self._base_query()
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .filter(ComplianceItem.company_id.in_(accessible))
        )
        if company_id is not None:
            q = q.filter(ComplianceItem.company_id == company_id)
        if assigned_user_id is not None:
            q = q.filter(ComplianceItem.assigned_user_id == assigned_user_id)
        if due_before is not None:
            q = q.filter(ComplianceInstance.due_date <= due_before)
        if due_after is not None:
            q = q.filter(ComplianceInstance.due_date >= due_after)
        q = self._apply_status_filter(q, status, today_start=today_start)
        return q.order_by(ComplianceInstance.due_date.asc()).all()

    def get_by_id(self, instance_id: uuid.UUID) -> ComplianceInstance | None:
        return self._base_query().filter(ComplianceInstance.id == instance_id).first()

    def patch_status(
        self,
        instance: ComplianceInstance,
        *,
        actor_user_id: uuid.UUID,
        actor_can_verify: bool = False,
        payload: ComplianceInstanceStatusPatch,
    ) -> ComplianceInstance:
        data = payload.model_dump(exclude_unset=True)
        if not data:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update")

        old_status = instance.status
        if "notes" in data:
            instance.notes = data["notes"]

        if "review_notes" in data:
            instance.review_notes = data["review_notes"]

        if "submission_method" in data:
            instance.submission_method = data["submission_method"]
        if "submission_reference" in data:
            instance.submission_reference = data["submission_reference"]
        if "receipt_document_id" in data:
            rid = data.get("receipt_document_id")
            if rid is not None:
                doc = self.db.get(Document, rid)
                if doc is None or doc.compliance_instance_id != instance.id:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Receipt document not found for this instance",
                    )
            instance.receipt_document_id = rid

        if "assigned_user_id" in data:
            next_assignee = data.get("assigned_user_id")
            if next_assignee is not None and self.db.get(User, next_assignee) is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned user not found")
            instance.assigned_user_id = next_assignee

        new_status = data.get("status")
        if new_status is not None and new_status != instance.status:
            if new_status == ComplianceInstanceStatus.submitted:
                has_receipt = instance.receipt_document_id is not None
                has_ref = bool((instance.submission_reference or "").strip())
                if not (has_receipt or has_ref):
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail="Submitting requires a receipt document or a submission reference",
                    )
            if new_status == ComplianceInstanceStatus.verified and not actor_can_verify:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Reviewer approval required")

            self._apply_status_transition(instance, new_status, actor_user_id=actor_user_id)
            self._append_activity(
                actor_user_id=actor_user_id,
                instance=instance,
                action="compliance_instance.status_changed",
                metadata={
                    "from": old_status.value,
                    "to": new_status.value,
                },
            )

        self.db.commit()
        self.db.refresh(instance)

        item = instance.compliance_item
        if (
            item is not None
            and new_status is not None
            and new_status != old_status
            and new_status in (ComplianceInstanceStatus.submitted, ComplianceInstanceStatus.verified)
        ):
            RecurrenceService(self.db).ensure_next_instance_after_completion(
                item=item,
                completed_instance=instance,
            )

        if item is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Compliance item not loaded for instance",
            )
        reloaded = self.get_by_id(instance.id)
        if reloaded is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to reload compliance instance",
            )
        return reloaded

    def _apply_status_transition(
        self,
        instance: ComplianceInstance,
        next_status: ComplianceInstanceStatus,
        *,
        actor_user_id: uuid.UUID,
    ) -> None:
        allowed: dict[ComplianceInstanceStatus, set[ComplianceInstanceStatus]] = {
            ComplianceInstanceStatus.pending: {
                ComplianceInstanceStatus.in_progress,
                ComplianceInstanceStatus.submitted,
                ComplianceInstanceStatus.overdue,
            },
            ComplianceInstanceStatus.in_progress: {ComplianceInstanceStatus.submitted, ComplianceInstanceStatus.overdue},
            ComplianceInstanceStatus.submitted: {
                ComplianceInstanceStatus.verified,
                ComplianceInstanceStatus.in_progress,
                ComplianceInstanceStatus.overdue,
            },
            ComplianceInstanceStatus.verified: set(),
            ComplianceInstanceStatus.overdue: {
                ComplianceInstanceStatus.in_progress,
                ComplianceInstanceStatus.submitted,
                ComplianceInstanceStatus.verified,
            },
        }
        if next_status not in allowed.get(instance.status, set()):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid status transition")

        now = datetime.now(timezone.utc)
        instance.status = next_status
        if next_status == ComplianceInstanceStatus.submitted:
            instance.submitted_at = now
            instance.submitted_by_user_id = actor_user_id
        if next_status == ComplianceInstanceStatus.verified:
            instance.verified_at = now
            instance.verified_by_user_id = actor_user_id
