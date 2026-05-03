from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routes.deps import CurrentUser, require_platform_admin
from app.services.firm_service import FirmService, backfill_bd_templates_for_all_firms

router = APIRouter()


class AdminFirmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    owner_email: str = Field(min_length=3, max_length=320)


class AdminFirmOwnerRead(BaseModel):
    id: str
    email: str
    full_name: str | None


class AdminFirmRead(BaseModel):
    id: str
    name: str
    owner: AdminFirmOwnerRead


class AdminFirmListItem(BaseModel):
    id: str
    name: str
    created_at: str
    owner: AdminFirmOwnerRead | None
    total_client_company_count: int
    total_staff_count: int


@router.post("/firms", response_model=AdminFirmRead, status_code=status.HTTP_201_CREATED)
def admin_create_firm(
    payload: AdminFirmCreate,
    _user: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminFirmRead:
    if "@" not in payload.owner_email:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid owner_email")
    firm, owner = FirmService(db).admin_create_firm_with_owner(name=payload.name, owner_email=str(payload.owner_email))
    return AdminFirmRead(
        id=str(firm.id),
        name=firm.name,
        owner=AdminFirmOwnerRead(id=str(owner.id), email=owner.email, full_name=owner.full_name),
    )


@router.get("/firms", response_model=list[AdminFirmListItem])
def admin_list_firms(
    _user: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> list[AdminFirmListItem]:
    rows = FirmService(db).admin_list_firms()
    out: list[AdminFirmListItem] = []
    for r in rows:
        owner = r.get("owner")
        out.append(
            AdminFirmListItem(
                id=str(r["id"]),
                name=r["name"],
                created_at=r["created_at"].isoformat() if hasattr(r["created_at"], "isoformat") else str(r["created_at"]),
                owner=AdminFirmOwnerRead(
                    id=str(owner["id"]),
                    email=owner["email"],
                    full_name=owner["full_name"],
                )
                if owner
                else None,
                total_client_company_count=int(r["total_client_company_count"]),
                total_staff_count=int(r["total_staff_count"]),
            )
        )
    return out


@router.post("/backfill-templates", status_code=status.HTTP_200_OK)
def admin_backfill_templates(
    _user: Annotated[CurrentUser, Depends(require_platform_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    return backfill_bd_templates_for_all_firms(db)

