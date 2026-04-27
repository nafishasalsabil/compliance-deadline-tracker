from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, get_current_user
from app.services.demo_seed_service import seed_demo_company
from app.models.user import User


router = APIRouter()


@router.post("/seed-demo")
def seed_demo(
    db: Annotated[Session, Depends(get_db)],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, object]:
    # Convenience for local demos: if Authorization is missing, seed as a platform admin user.
    # This remains under /api/dev/* and should not be exposed in production deployments.
    if authorization:
        user = get_current_user(authorization=authorization, db=db)
        actor_user_id = user.id
    else:
        actor = db.query(User).filter(User.is_platform_admin == True).order_by(User.created_at.desc()).first()  # noqa: E712
        if actor is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing Authorization header (or create a platform admin user first)",
            )
        actor_user_id = actor.id

    res = seed_demo_company(db, actor_user_id=actor_user_id)
    return {
        "company_id": str(res.company_id),
        "templates_created": res.templates_created,
        "instances_touched": res.instances_touched,
        "documents_created": res.documents_created,
        "activity_rows_created": res.activity_rows_created,
    }

