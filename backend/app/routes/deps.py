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
    is_platform_admin: bool


def _bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing Authorization header")
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Authorization header")
    return parts[1].strip()


def get_current_user(
    authorization: Annotated[str | None, Header()] = None,
    db: Annotated[Session, Depends(get_db)] = None,  # type: ignore[assignment]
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

    # Ensure a corresponding DB user exists and load platform role.
    from app.services.user_service import UserService

    u = UserService(db).ensure_user(user_uuid, email)
    return CurrentUser(id=user_uuid, email=email, is_platform_admin=bool(u.is_platform_admin))


def ensure_company_access(db: Session, user: CurrentUser, company_id: uuid.UUID) -> None:
    """
    Raises if the user cannot access `company_id`.

    Membership rule:
    - user must have a row in company_memberships for the company_id
    """
    from app.models.company import Company
    from app.models.company_membership import CompanyMembership

    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")

    if user.is_platform_admin:
        return

    membership = (
        db.query(CompanyMembership.id)
        .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == user.id)
        .first()
    )
    if membership is None:
        # Prefer 404 to avoid leaking whether a company exists to other tenants.
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")


def require_company_access(
    company_id: Annotated[uuid.UUID, Path()],
    user: Annotated[CurrentUser, Depends(get_current_user)] = None,  # type: ignore[assignment]
    db: Annotated[Session, Depends(get_db)] = None,  # type: ignore[assignment]
) -> CurrentUser:
    ensure_company_access(db, user, company_id)
    return user


def ensure_company_admin(db: Session, user: CurrentUser, company_id: uuid.UUID) -> None:
    """Admin-only actions within a company (platform admins bypass)."""
    ensure_company_access(db, user, company_id)
    if user.is_platform_admin:
        return

    from app.models.company_membership import CompanyMembership

    membership = (
        db.query(CompanyMembership.role)
        .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == user.id)
        .first()
    )
    role = membership[0] if membership else None
    if role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to manage members")


def require_company_admin(
    company_id: Annotated[uuid.UUID, Path()],
    user: Annotated[CurrentUser, Depends(get_current_user)] = None,  # type: ignore[assignment]
    db: Annotated[Session, Depends(get_db)] = None,  # type: ignore[assignment]
) -> CurrentUser:
    ensure_company_admin(db, user, company_id)
    return user


def require_platform_admin(
    user: Annotated[CurrentUser, Depends(get_current_user)],
) -> CurrentUser:
    if not user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Platform administrator access required")
    return user
