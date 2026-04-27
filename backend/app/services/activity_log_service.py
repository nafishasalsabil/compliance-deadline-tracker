from __future__ import annotations

from datetime import datetime
import uuid

from fastapi import HTTPException, status
from sqlalchemy import Text, cast, or_
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.services.access import accessible_company_ids


class ActivityLogService:
    def __init__(self, db: Session):
        self.db = db

    def list_for_user(
        self,
        *,
        user_id: uuid.UUID,
        company_id: uuid.UUID | None,
        limit: int = 100,
        cursor_before: datetime | None = None,
        actor_user_id: uuid.UUID | None = None,
        action: str | None = None,
        entity_type: str | None = None,
        entity_id: uuid.UUID | None = None,
        search: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> list[ActivityLog]:
        accessible = accessible_company_ids(self.db, user_id)
        if company_id is not None and company_id not in accessible:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")

        lim = max(1, min(int(limit or 100), 250))
        q = (
            self.db.query(ActivityLog)
            .options(joinedload(ActivityLog.user), joinedload(ActivityLog.company))
            .filter(ActivityLog.company_id.in_(accessible))
            .order_by(ActivityLog.created_at.desc())
        )
        if company_id is not None:
            q = q.filter(ActivityLog.company_id == company_id)
        if cursor_before is not None:
            q = q.filter(ActivityLog.created_at < cursor_before)
        if actor_user_id is not None:
            q = q.filter(ActivityLog.user_id == actor_user_id)
        if action:
            q = q.filter(ActivityLog.action == action)
        if entity_type:
            q = q.filter(ActivityLog.entity_type == entity_type)
        if entity_id is not None:
            q = q.filter(ActivityLog.entity_id == entity_id)
        if date_from is not None:
            q = q.filter(ActivityLog.created_at >= date_from)
        if date_to is not None:
            q = q.filter(ActivityLog.created_at <= date_to)
        if search:
            s = search.strip()
            if s:
                like = f"%{s}%"
                q = q.filter(
                    or_(
                        ActivityLog.action.ilike(like),
                        cast(ActivityLog.metadata_json, Text).ilike(like),
                        cast(ActivityLog.entity_type, Text).ilike(like),
                    )
                )
        q = q.limit(lim)
        return list(q.all())

