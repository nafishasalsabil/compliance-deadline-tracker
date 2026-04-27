from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.services.notification_service import NotificationService


router = APIRouter()


@router.post("/run-notifications")
def run_notifications(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, int]:
    summary = NotificationService(db).run_deadline_notifications(actor_user_id=user.id)
    return {
        "instances_checked": summary.instances_checked,
        "notifications_sent": summary.notifications_sent,
        "notifications_skipped": summary.notifications_skipped,
        "notifications_failed": summary.notifications_failed,
    }

