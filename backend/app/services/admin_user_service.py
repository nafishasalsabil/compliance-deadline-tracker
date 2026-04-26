from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.company import Company
from app.models.company_membership import CompanyMembership
from app.models.user import User
from app.services.supabase_auth_admin import admin_create_user_with_email, find_auth_user_id_by_email


class AdminUserService:
    def __init__(self, db: Session):
        self.db = db

    def create_user(
        self,
        *,
        email: str,
        role: str,
        company_id: uuid.UUID | None,
    ) -> User:
        email_n = email.strip().lower()
        if not email_n or "@" not in email_n:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid email address.")

        if company_id is None:
            if role != "platform_admin":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="company_id is required unless role is platform_admin.",
                )
            want_platform_admin = True
            membership: tuple[uuid.UUID, str] | None = None
        else:
            company = self.db.get(Company, company_id)
            if company is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found.")
            want_platform_admin = role == "platform_admin"
            company_role = "admin" if role in ("platform_admin", "admin") else "member"
            membership = (company_id, company_role)

        other_email = self.db.query(User).filter(User.email == email_n).first()
        auth_id = find_auth_user_id_by_email(email_n)
        if auth_id is None:
            auth_id = admin_create_user_with_email(email=email_n)

        if other_email is not None and other_email.id != auth_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already linked to a different user record in the application database.",
            )

        user = self.db.get(User, auth_id)
        if user is None:
            user = User(
                id=auth_id,
                email=email_n,
                is_platform_admin=want_platform_admin,
            )
            self.db.add(user)
            self.db.flush()
        else:
            user.email = email_n
            if want_platform_admin:
                user.is_platform_admin = True

        if membership is not None:
            cid, mrole = membership
            has = (
                self.db.query(CompanyMembership.id)
                .filter(CompanyMembership.company_id == cid, CompanyMembership.user_id == auth_id)
                .first()
            )
            if has is None:
                self.db.add(
                    CompanyMembership(
                        user_id=auth_id,
                        company_id=cid,
                        role=mrole,
                    )
                )

        self.db.commit()
        self.db.refresh(user)
        return user
