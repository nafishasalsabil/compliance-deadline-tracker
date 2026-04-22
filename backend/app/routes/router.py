"""Aggregates all HTTP routers served under the `/api` prefix (see `app.main`)."""

from fastapi import APIRouter

from app.routes.companies import router as companies_router
from app.routes.compliance_instances import router as compliance_instances_router
from app.routes.compliance_items import router as compliance_items_router
from app.routes.dashboard import router as dashboard_router
from app.routes.dashboard_summary import router as dashboard_summary_router
from app.routes.documents import router as documents_router
from app.routes.health import router as health_router

api_router = APIRouter()

api_router.include_router(health_router, tags=["health"])
api_router.include_router(companies_router, prefix="/companies", tags=["companies"])
api_router.include_router(compliance_items_router, prefix="/compliance-items", tags=["compliance-items"])
api_router.include_router(
    compliance_instances_router,
    prefix="/compliance-instances",
    tags=["compliance-instances"],
)
api_router.include_router(documents_router, prefix="/documents", tags=["documents"])
api_router.include_router(dashboard_summary_router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(dashboard_router, prefix="/companies/{company_id}", tags=["dashboard"])
