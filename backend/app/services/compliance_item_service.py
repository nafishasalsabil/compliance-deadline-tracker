from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.compliance_item import ComplianceItem
from app.models.enums import ComplianceFrequency
from app.schemas.compliance_item import ComplianceItemUpdate
from app.services.access import accessible_company_ids
from app.services.recurrence_service import RecurrenceService


class ComplianceItemService:
    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return self.db.query(ComplianceItem).options(
            joinedload(ComplianceItem.company),
            joinedload(ComplianceItem.assigned_user),
        )

    def _append_activity(
        self,
        *,
        actor_user_id: uuid.UUID,
        company_id: uuid.UUID,
        compliance_item_id: uuid.UUID,
        action: str,
        metadata: dict[str, Any] | None,
    ) -> None:
        self.db.add(
            ActivityLog(
                company_id=company_id,
                entity_type="item",
                entity_id=compliance_item_id,
                compliance_item_id=compliance_item_id,
                user_id=actor_user_id,
                action=action,
                metadata_json=metadata,
            )
        )

    def list_for_user(
        self,
        user_id: uuid.UUID,
        *,
        company_id: uuid.UUID | None = None,
        is_active: bool | None = None,
    ) -> list[ComplianceItem]:
        accessible = accessible_company_ids(self.db, user_id)
        if not accessible:
            return []
        if company_id is not None and company_id not in accessible:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
        q = self._base_query().filter(ComplianceItem.company_id.in_(accessible))
        if company_id is not None:
            q = q.filter(ComplianceItem.company_id == company_id)
        if is_active is not None:
            q = q.filter(ComplianceItem.is_active == is_active)
        return q.order_by(ComplianceItem.created_at.desc()).all()

    def get_by_id(self, item_id: uuid.UUID) -> ComplianceItem | None:
        return self._base_query().filter(ComplianceItem.id == item_id).first()

    def create(
        self,
        *,
        actor_user_id: uuid.UUID,
        company_id: uuid.UUID,
        title: str,
        description: str | None,
        regulation_area: str | None = None,
        authority_name: str | None = None,
        legal_basis: str | None = None,
        submission_channel: str | None = None,
        internal_owner_role: str | None = None,
        risk_rating: str | None = None,
        risk_notes: str | None = None,
        penalty_notes: str | None = None,
        lead_time_days: int | None = None,
        frequency: ComplianceFrequency,
        day_of_month: int | None,
        month_of_year: int | None,
        custom_interval_days: int | None,
        assigned_user_id: uuid.UUID | None,
    ) -> ComplianceItem:
        item = ComplianceItem(
            company_id=company_id,
            title=title,
            description=description,
            regulation_area=regulation_area,
            authority_name=authority_name,
            legal_basis=legal_basis,
            submission_channel=submission_channel,
            internal_owner_role=internal_owner_role,
            risk_rating=risk_rating,
            risk_notes=risk_notes,
            penalty_notes=penalty_notes,
            lead_time_days=lead_time_days,
            frequency=frequency,
            day_of_month=day_of_month,
            month_of_year=month_of_year,
            custom_interval_days=custom_interval_days,
            assigned_user_id=assigned_user_id,
            is_active=True,
        )
        self.db.add(item)
        self.db.flush()
        self._append_activity(
            actor_user_id=actor_user_id,
            company_id=company_id,
            compliance_item_id=item.id,
            action="compliance_item.created",
            metadata={
                "company_id": str(company_id),
                "title": title,
                "frequency": frequency.value,
            },
        )
        RecurrenceService(self.db).ensure_first_instance_for_item(item, auto_commit=False)
        self.db.commit()
        reloaded = self.get_by_id(item.id)
        if reloaded is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to reload compliance item after create",
            )
        return reloaded

    def update(
        self,
        item: ComplianceItem,
        *,
        actor_user_id: uuid.UUID,
        payload: ComplianceItemUpdate,
    ) -> ComplianceItem:
        data = payload.model_dump(exclude_unset=True)
        if not data:
            reloaded = self.get_by_id(item.id)
            if reloaded is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
            return reloaded
        for k, v in data.items():
            setattr(item, k, v)
        self._append_activity(
            actor_user_id=actor_user_id,
            company_id=item.company_id,
            compliance_item_id=item.id,
            action="compliance_item.updated",
            metadata={"changes": payload.model_dump(exclude_unset=True, mode="json")},
        )
        self.db.commit()
        reloaded = self.get_by_id(item.id)
        if reloaded is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Compliance item not found")
        return reloaded

    def delete(self, item: ComplianceItem, *, actor_user_id: uuid.UUID) -> None:
        self._append_activity(
            actor_user_id=actor_user_id,
            company_id=item.company_id,
            compliance_item_id=item.id,
            action="compliance_item.deleted",
            metadata={"title": item.title},
        )
        self.db.delete(item)
        self.db.commit()
