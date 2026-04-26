from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.company import Company
from app.models.company_membership import CompanyMembership
from app.services.access import get_user_company_ids
from app.models.user import User


class CompanyService:
    """Business logic and persistence for companies."""

    def __init__(self, db: Session):
        self.db = db

    @staticmethod
    def normalize_name(name: str) -> str:
        cleaned = name.strip()
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Company name cannot be empty",
            )
        return cleaned

    def create_company(
        self,
        *,
        name: str,
        created_by_user_id: uuid.UUID,
        initial_admin_email: str | None = None,
    ) -> Company:
        name = self.normalize_name(name)
        company = Company(name=name, created_by_user_id=created_by_user_id)
        self.db.add(company)
        self.db.flush()
        creator = self.db.get(User, created_by_user_id)
        is_platform_admin = bool(creator.is_platform_admin) if creator is not None else False
        if not is_platform_admin:
            self.db.add(
                CompanyMembership(
                    user_id=created_by_user_id,
                    company_id=company.id,
                    role="admin",
                )
            )
        self.db.commit()
        self.db.refresh(company)

        if is_platform_admin and initial_admin_email:
            # Allow platform admin to assign an initial company admin by email.
            from app.services.company_member_service import CompanyMemberService

            CompanyMemberService(self.db).add_member_or_invite(
                company_id=company.id,
                email=initial_admin_email,
                role="admin",
                invited_by_user_id=created_by_user_id,
                actor_is_platform_admin=True,
                send_invite_email=False,
            )

        loaded = self.get_company(company.id)
        if loaded is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to load company after create",
            )
        return self._with_role(loaded, viewer_user_id=created_by_user_id)

    def _with_role(self, company: Company, *, viewer_user_id: uuid.UUID) -> Company:
        viewer = self.db.get(User, viewer_user_id)
        if viewer is not None and viewer.is_platform_admin:
            setattr(company, "current_user_role", "platform_admin")
            return company

        role_row = (
            self.db.query(CompanyMembership.role)
            .filter(CompanyMembership.company_id == company.id, CompanyMembership.user_id == viewer_user_id)
            .first()
        )
        setattr(company, "current_user_role", role_row[0] if role_row else "member")
        return company

    def get_company(self, company_id: uuid.UUID) -> Company | None:
        return (
            self.db.query(Company)
            .options(joinedload(Company.created_by))
            .filter(Company.id == company_id)
            .first()
        )

    def get_company_or_404(self, company_id: uuid.UUID, *, viewer_user_id: uuid.UUID | None = None) -> Company:
        company = self.get_company(company_id)
        if company is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
        if viewer_user_id is None:
            return company
        return self._with_role(company, viewer_user_id=viewer_user_id)

    def list_companies_for_user(self, user_id: uuid.UUID) -> list[Company]:
        ids = get_user_company_ids(self.db, user_id)
        if not ids:
            return []
        rows = (
            self.db.query(Company)
            .options(joinedload(Company.created_by))
            .filter(Company.id.in_(ids))
            .order_by(Company.created_at.desc())
            .all()
        )
        return [self._with_role(c, viewer_user_id=user_id) for c in rows]

    def update_company_by_id(self, *, company_id: uuid.UUID, name: str, actor_user_id: uuid.UUID) -> Company:
        company = self.get_company_or_404(company_id)
        company.name = self.normalize_name(name)
        self.db.commit()
        self.db.refresh(company)
        loaded = self.get_company(company.id)
        if loaded is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to load company after update",
            )
        return self._with_role(loaded, viewer_user_id=actor_user_id)

    def delete_company(self, *, company_id: uuid.UUID, actor_user_id: uuid.UUID) -> None:
        company = self.get_company_or_404(company_id)
        actor = self.db.get(User, actor_user_id)
        is_platform_admin = bool(actor.is_platform_admin) if actor is not None else False
        if not is_platform_admin and company_id not in set(get_user_company_ids(self.db, actor_user_id)):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
        if not is_platform_admin and company.created_by_user_id != actor_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the company creator can delete this company",
            )
        self.db.delete(company)
        self.db.commit()
