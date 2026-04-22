from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, require_company_access
from app.schemas.dashboard import DashboardOut, DashboardSummary
from app.services.dashboard_service import DashboardService
from app.services.recurrence_service import RecurrenceService


router = APIRouter()


@router.post("/generate-instances")
def generate_instances(
    company_id: uuid.UUID,
    _user: Annotated[CurrentUser, Depends(require_company_access)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, int]:
    created = RecurrenceService(db).generate_instances_for_company(company_id=company_id, horizon_months=12)
    return {"created": created}


@router.get("/dashboard", response_model=DashboardOut)
def get_dashboard(
    company_id: uuid.UUID,
    _user: Annotated[CurrentUser, Depends(require_company_access)],
    db: Annotated[Session, Depends(get_db)],
):
    data = DashboardService(db).get_dashboard(company_id=company_id)
    summary = DashboardSummary(
        now=data["now"],
        overdue_count=len(data["overdue"]),
        due_soon_count=len(data["due_soon"]),
        upcoming_count=len(data["upcoming"]),
    )
    return DashboardOut(summary=summary, overdue=data["overdue"], due_soon=data["due_soon"], upcoming=data["upcoming"])
