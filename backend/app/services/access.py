from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.compliance_item import ComplianceItem
from app.models.company import Company


def accessible_company_ids(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """
    MVP access rule shared by multiple services:
    - user created the company, OR
    - user is assigned to at least one compliance item in the company
    """
    created = db.query(Company.id).filter(Company.created_by_user_id == user_id).all()
    ids = {row[0] for row in created}
    assigned_rows = (
        db.query(ComplianceItem.company_id)
        .filter(ComplianceItem.assigned_user_id == user_id)
        .distinct()
        .all()
    )
    ids.update(row[0] for row in assigned_rows)
    return ids

