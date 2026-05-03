from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.company_invitation import CompanyInvitation
from app.models.company_membership import CompanyMembership
from app.models.user import User


class UserService:
    def __init__(self, db: Session):
        self.db = db

    def _claim_invitations(self, *, user: User) -> None:
        email = (user.email or "").strip().lower()
        if not email:
            return

        invites = (
            self.db.query(CompanyInvitation)
            .filter(CompanyInvitation.email == email, CompanyInvitation.accepted_user_id.is_(None))
            .all()
        )
        if not invites:
            return

        for inv in invites:
            existing = (
                self.db.query(CompanyMembership.id)
                .filter(
                    CompanyMembership.company_id == inv.company_id,
                    CompanyMembership.user_id == user.id,
                )
                .first()
            )
            if existing is None:
                self.db.add(
                    CompanyMembership(
                        user_id=user.id,
                        company_id=inv.company_id,
                        role=inv.role or "member",
                    )
                )
            inv.accepted_user_id = user.id
            inv.accepted_at = datetime.now(timezone.utc)

    def ensure_user(self, user_id: uuid.UUID, email: str | None) -> User:
        user = self.db.get(User, user_id)
        if user is None:
            user = User(id=user_id, email=(email or "").strip().lower())
            self.db.add(user)
            # Flush first so any membership inserts cannot violate FK constraints.
            self.db.flush()
            self._claim_invitations(user=user)
            self.db.commit()
            self.db.refresh(user)
            return user

        normalized = (email or "").strip().lower() if email else None
        if normalized and user.email != normalized:
            user.email = normalized

        self._claim_invitations(user=user)
        self.db.commit()
        self.db.refresh(user)

        return user

