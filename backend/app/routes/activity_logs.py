from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.schemas.activity_log import ActivityLogRead
from app.services.activity_log_service import ActivityLogService

router = APIRouter()


@router.get("", response_model=list[ActivityLogRead])
def list_activity_logs(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    company_id: uuid.UUID | None = Query(None, description="Company scope for the activity stream"),
    limit: int = Query(100, ge=1, le=250),
    cursor_before: datetime | None = Query(None, description="Pagination cursor: return rows created before this UTC timestamp"),
    user_id: uuid.UUID | None = Query(None, description="Filter by actor user id"),
    action: str | None = Query(None, description="Filter by exact action"),
    entity_type: str | None = Query(None, description="Filter by entity type"),
    entity_id: uuid.UUID | None = Query(None, description="Filter by entity id"),
    date_from: datetime | None = Query(None, description="Start datetime (UTC)"),
    date_to: datetime | None = Query(None, description="End datetime (UTC)"),
    q: str | None = Query(None, description="Search text (matches action/entity/metadata)"),
) -> list[ActivityLogRead]:
    def to_utc(dt: datetime | None) -> datetime | None:
        if dt is None:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    rows = ActivityLogService(db).list_for_user(
        user_id=user.id,
        company_id=company_id,
        limit=limit,
        cursor_before=to_utc(cursor_before),
        actor_user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        search=q,
        date_from=to_utc(date_from),
        date_to=to_utc(date_to),
    )
    return [ActivityLogRead.model_validate(r) for r in rows]

