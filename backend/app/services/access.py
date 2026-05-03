from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.company_membership import CompanyMembership
from app.models.company import Company
from app.models.firm_membership import FirmMembership
from app.models.user import User


def get_user_company_ids(db: Session, user_id: uuid.UUID) -> list[uuid.UUID]:
    """Company IDs the user can access (direct or firm-based)."""
    user = db.get(User, user_id)
    if user is not None and user.is_platform_admin:
        return [row[0] for row in db.query(Company.id).order_by(Company.created_at.desc()).all()]

    # Direct access via explicit company memberships.
    direct_rows = db.query(CompanyMembership.company_id).filter(CompanyMembership.user_id == user_id).all()
    direct_company_ids = [row[0] for row in direct_rows]

    # Firm-based access: any company whose firm_id matches one of the user's firm memberships.
    firm_rows = db.query(FirmMembership.firm_id).filter(FirmMembership.user_id == user_id).all()
    firm_ids = [row[0] for row in firm_rows]
    if not firm_ids:
        return direct_company_ids

    firm_company_rows = db.query(Company.id).filter(Company.firm_id.in_(firm_ids)).all()
    firm_company_ids = [row[0] for row in firm_company_rows]

    # Union (do not replace): keep direct memberships working for client portal users.
    seen: set[uuid.UUID] = set()
    out: list[uuid.UUID] = []
    for cid in direct_company_ids + firm_company_ids:
        if cid not in seen:
            seen.add(cid)
            out.append(cid)
    return out


def accessible_company_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """Set wrapper used by existing services."""
    return set(get_user_company_ids(db, user_id))

