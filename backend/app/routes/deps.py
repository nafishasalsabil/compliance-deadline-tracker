from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

import uuid

from fastapi import Depends, Header, HTTPException, Path, status
from sqlalchemy.orm import Session

from app.core.security import AuthError, verify_supabase_jwt
from app.db.session import get_db


@dataclass(frozen=True)
class CurrentUser:
    id: uuid.UUID
    email: str | None


def _bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing Authorization header")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Authorization header")
    return parts[1].strip()


def get_current_user(
    authorization: Annotated[str | None, Header()] = None,
) -> CurrentUser:
    token = _bearer_token(authorization)
    try:
        claims = verify_supabase_jwt(token)
    except AuthError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=f"Invalid token: {e.reason}")

    user_id = claims.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user id")

    try:
        user_uuid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user id")

    email = claims.get("email")
    if email is not None and not isinstance(email, str):
        email = None

    return CurrentUser(id=user_uuid, email=email)


def ensure_company_access(db: Session, user: CurrentUser, company_id: uuid.UUID) -> None:
    """
    Raises if the user cannot access `company_id`.

    MVP rule (no memberships table):
    - company creator, OR
    - assigned on at least one compliance item in the company
    """
    from app.models.company import Company
    from app.models.compliance_item import ComplianceItem

    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")

    if company.created_by_user_id == user.id:
        return

    assigned = (
        db.query(ComplianceItem.id)
        .filter(ComplianceItem.company_id == company_id, ComplianceItem.assigned_user_id == user.id)
        .first()
    )
    if assigned is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for this company")


def require_company_access(
    company_id: Annotated[uuid.UUID, Path()],
    user: Annotated[CurrentUser, Depends(get_current_user)] = None,  # type: ignore[assignment]
    db: Annotated[Session, Depends(get_db)] = None,  # type: ignore[assignment]
) -> CurrentUser:
    ensure_company_access(db, user, company_id)
    return user
