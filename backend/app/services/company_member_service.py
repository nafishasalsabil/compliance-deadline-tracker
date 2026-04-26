from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.company_invitation import CompanyInvitation
from app.models.company_membership import CompanyMembership
from app.models.user import User
from app.services.supabase_auth_admin import admin_create_user_with_email, admin_invite_user_by_email, find_auth_user_id_by_email


def _norm_email(email: str) -> str:
    return email.strip().lower()


def _clear_pending_invites_for_email(db: Session, *, company_id: uuid.UUID, email_n: str) -> None:
    db.query(CompanyInvitation).filter(
        CompanyInvitation.company_id == company_id,
        CompanyInvitation.email == email_n,
        CompanyInvitation.accepted_user_id.is_(None),
    ).delete(synchronize_session=False)

def _ensure_local_user(db: Session, *, user_id: uuid.UUID, email_n: str) -> None:
    """
    Ensure a local `users` row exists for `user_id` and `email_n`.

    Important: flushes so a subsequent CompanyMembership insert cannot fail FK checks.
    """
    by_id = db.get(User, user_id)
    if by_id is not None:
        if (by_id.email or "").strip().lower() != email_n:
            # Keep local email aligned with Supabase Auth claims/invite email.
            by_id.email = email_n
            db.flush()
        return

    by_email = db.query(User.id).filter(User.email == email_n).first()
    if by_email is not None and by_email[0] != user_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That email is already registered to a different user account.",
        )

    db.add(User(id=user_id, email=email_n, is_platform_admin=False))
    db.flush()


class CompanyMemberService:
    def __init__(self, db: Session):
        self.db = db

    def list_members(
        self,
        *,
        company_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        actor_is_platform_admin: bool,
    ) -> list[dict]:
        members = (
            self.db.query(
                User.id,
                User.email,
                CompanyMembership.role,
                CompanyMembership.created_at,
                User.is_platform_admin,
            )
            .join(CompanyMembership, CompanyMembership.user_id == User.id)
            .filter(CompanyMembership.company_id == company_id)
            .order_by(User.email.asc())
            .all()
        )

        invites = (
            self.db.query(CompanyInvitation.id, CompanyInvitation.email, CompanyInvitation.role, CompanyInvitation.created_at)
            .filter(
                CompanyInvitation.company_id == company_id,
                CompanyInvitation.accepted_user_id.is_(None),
            )
            .order_by(CompanyInvitation.email.asc())
            .all()
        )

        admin_count = (
            self.db.query(CompanyMembership.id)
            .filter(CompanyMembership.company_id == company_id, CompanyMembership.role == "admin")
            .count()
        )

        out: list[dict] = []
        for mid, email, role, created_at, is_platform_admin in members:
            can_remove = True
            if mid == actor_user_id:
                can_remove = False
            elif (not actor_is_platform_admin) and is_platform_admin:
                can_remove = False
            elif role == "admin" and admin_count <= 1:
                can_remove = False

            out.append(
                {
                    "id": mid,
                    "email": email,
                    "role": role,
                    "status": "active",
                    "created_at": created_at,
                    "can_remove": can_remove,
                }
            )
        for iid, email, role, created_at in invites:
            out.append(
                {
                    "id": iid,
                    "email": email,
                    "role": role,
                    "status": "invited",
                    "created_at": created_at,
                    "can_remove": True,
                }
            )
        return out

    def add_member_or_invite(
        self,
        *,
        company_id: uuid.UUID,
        email: str,
        role: str,
        invited_by_user_id: uuid.UUID,
        actor_is_platform_admin: bool,
        send_invite_email: bool = False,
    ) -> None:
        _ = invited_by_user_id  # reserved for audit / future invitation metadata
        email_n = _norm_email(email)
        if not email_n or "@" not in email_n:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid email address.")
        role = (role or "member").strip() or "member"
        if role not in ("admin", "member"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role must be admin or member.")

        if not actor_is_platform_admin and role == "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a platform administrator can assign the organization admin role.",
            )

        stale_inv = (
            self.db.query(CompanyInvitation)
            .filter(
                CompanyInvitation.company_id == company_id,
                CompanyInvitation.email == email_n,
                CompanyInvitation.accepted_user_id.isnot(None),
            )
            .first()
        )
        if stale_inv is not None:
            self.db.delete(stale_inv)
            self.db.flush()

        existing_user = self.db.query(User).filter(User.email == email_n).first()
        if existing_user is not None:
            existing = (
                self.db.query(CompanyMembership.id)
                .filter(
                    CompanyMembership.company_id == company_id,
                    CompanyMembership.user_id == existing_user.id,
                )
                .first()
            )
            if existing is not None:
                _clear_pending_invites_for_email(self.db, company_id=company_id, email_n=email_n)
                self.db.commit()
                return
            self.db.add(
                CompanyMembership(
                    company_id=company_id,
                    user_id=existing_user.id,
                    role=role,
                )
            )
            _clear_pending_invites_for_email(self.db, company_id=company_id, email_n=email_n)
            self.db.commit()
            return

        _clear_pending_invites_for_email(self.db, company_id=company_id, email_n=email_n)
        self.db.flush()

        auth_user_id = find_auth_user_id_by_email(email_n)
        if auth_user_id is None:
            if send_invite_email:
                auth_user_id = admin_invite_user_by_email(email=email_n)
            else:
                auth_user_id = admin_create_user_with_email(email=email_n)

        # Ensure the local `users` row exists before inserting membership (prevents FK violations).
        _ensure_local_user(self.db, user_id=auth_user_id, email_n=email_n)

        dup = (
            self.db.query(CompanyMembership.id)
            .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == auth_user_id)
            .first()
        )
        if dup is not None:
            self.db.commit()
            return

        self.db.add(
            CompanyMembership(
                company_id=company_id,
                user_id=auth_user_id,
                role=role,
            )
        )
        self.db.commit()

    def remove_member_or_invite(
        self,
        *,
        company_id: uuid.UUID,
        target_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        actor_is_platform_admin: bool,
    ) -> None:
        # Try removing active membership by user_id.
        mem = (
            self.db.query(CompanyMembership.role, User.is_platform_admin)
            .join(User, User.id == CompanyMembership.user_id)
            .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == target_id)
            .first()
        )
        if mem is not None:
            target_role, target_is_platform_admin = mem
            if target_id == actor_user_id:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot remove yourself")
            if (not actor_is_platform_admin) and target_is_platform_admin:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not allowed to remove a platform owner",
                )
            if target_role == "admin":
                admin_count = (
                    self.db.query(CompanyMembership.id)
                    .filter(CompanyMembership.company_id == company_id, CompanyMembership.role == "admin")
                    .count()
                )
                if admin_count <= 1:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Cannot remove the last organization admin",
                    )

        # Try removing active membership by user_id.
        deleted = (
            self.db.query(CompanyMembership)
            .filter(CompanyMembership.company_id == company_id, CompanyMembership.user_id == target_id)
            .delete(synchronize_session=False)
        )
        if deleted:
            self.db.commit()
            return

        # Fall back to invitation id removal (MVP convenience for UI).
        inv_deleted = (
            self.db.query(CompanyInvitation)
            .filter(
                CompanyInvitation.company_id == company_id,
                CompanyInvitation.id == target_id,
                CompanyInvitation.accepted_user_id.is_(None),
            )
            .delete(synchronize_session=False)
        )
        if inv_deleted:
            self.db.commit()
            return

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
