from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, ensure_company_access, get_current_user
from app.schemas.dashboard import DashboardSummaryResponse, DashboardTrendPoint
from app.services.dashboard_service import DashboardService


router = APIRouter()


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    company_id: uuid.UUID | None = Query(None, description="Limit metrics to one company"),
):
    if company_id is not None:
        ensure_company_access(db, user, company_id)
    return DashboardService(db).get_summary(user.id, company_id=company_id)


@router.get("/trends", response_model=list[DashboardTrendPoint])
def get_dashboard_trends(
    user: Annotated[CurrentUser, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    company_id: uuid.UUID | None = Query(None, description="Limit metrics to one company"),
    days: int = Query(30, ge=1, le=365, description="Number of days to include (UTC, ending today)"),
) -> list[DashboardTrendPoint]:
    if company_id is not None:
        ensure_company_access(db, user, company_id)
    return DashboardService(db).get_trends(user.id, company_id=company_id, days=days)
