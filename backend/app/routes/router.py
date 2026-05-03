"""Aggregates all HTTP routers served under the `/api` prefix (see `app.main`)."""

from fastapi import APIRouter

from app.routes.admin import router as admin_router
from app.routes.admin_users import router as admin_users_router
from app.routes.company_members import router as company_members_router
from app.routes.companies import router as companies_router
from app.routes.compliance_instances import router as compliance_instances_router
from app.routes.compliance_items import router as compliance_items_router
from app.routes.document_checklist import router as document_checklist_router
from app.routes.document_requirements import router as document_requirements_router
from app.routes.firms import router as firms_router
from app.routes.dashboard import router as dashboard_router
from app.routes.dashboard_summary import router as dashboard_summary_router
from app.routes.documents import router as documents_router
from app.routes.health import router as health_router
from app.routes.me import router as me_router
from app.routes.activity_logs import router as activity_logs_router
from app.routes.dev_notifications import router as dev_notifications_router
from app.routes.dev_seed import router as dev_seed_router

api_router = APIRouter()

api_router.include_router(health_router, tags=["health"])
api_router.include_router(me_router, tags=["me"])
api_router.include_router(admin_users_router, prefix="/admin", tags=["admin"])
api_router.include_router(admin_router, prefix="/admin", tags=["admin"])
api_router.include_router(companies_router, prefix="/companies", tags=["companies"])
api_router.include_router(company_members_router, prefix="/companies", tags=["company-members"])
api_router.include_router(compliance_items_router, prefix="/compliance-items", tags=["compliance-items"])
api_router.include_router(document_requirements_router, prefix="/compliance-items", tags=["compliance-items"])
api_router.include_router(
    compliance_instances_router,
    prefix="/compliance-instances",
    tags=["compliance-instances"],
)
api_router.include_router(document_checklist_router, prefix="/compliance-instances", tags=["compliance-instances"])
api_router.include_router(firms_router, prefix="/firms", tags=["firms"])
api_router.include_router(documents_router, prefix="/documents", tags=["documents"])
api_router.include_router(activity_logs_router, prefix="/activity-logs", tags=["activity-logs"])
api_router.include_router(dev_notifications_router, prefix="/dev", tags=["dev"])
api_router.include_router(dev_seed_router, prefix="/dev", tags=["dev"])
api_router.include_router(dashboard_summary_router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(dashboard_router, prefix="/companies/{company_id}", tags=["dashboard"])
