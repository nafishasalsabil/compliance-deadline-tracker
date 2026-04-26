from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.company_membership import CompanyMembership
from app.models.company import Company
from app.models.user import User


def get_user_company_ids(db: Session, user_id: uuid.UUID) -> list[uuid.UUID]:
    """Company IDs the user belongs to (via memberships)."""
    user = db.get(User, user_id)
    if user is not None and user.is_platform_admin:
        return [row[0] for row in db.query(Company.id).order_by(Company.created_at.desc()).all()]
    rows = db.query(CompanyMembership.company_id).filter(CompanyMembership.user_id == user_id).all()
    return [row[0] for row in rows]


def accessible_company_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """Set wrapper used by existing services."""
    return set(get_user_company_ids(db, user_id))

