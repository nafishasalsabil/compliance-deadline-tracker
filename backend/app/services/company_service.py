from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.company import Company
from app.models.compliance_item import ComplianceItem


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

    def create_company(self, *, name: str, created_by_user_id: uuid.UUID) -> Company:
        name = self.normalize_name(name)
        company = Company(name=name, created_by_user_id=created_by_user_id)
        self.db.add(company)
        self.db.commit()
        self.db.refresh(company)
        loaded = self.get_company(company.id)
        if loaded is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to load company after create",
            )
        return loaded

    def get_company(self, company_id: uuid.UUID) -> Company | None:
        return (
            self.db.query(Company)
            .options(joinedload(Company.created_by))
            .filter(Company.id == company_id)
            .first()
        )

    def get_company_or_404(self, company_id: uuid.UUID) -> Company:
        company = self.get_company(company_id)
        if company is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
        return company

    def list_companies_for_user(self, user_id: uuid.UUID) -> list[Company]:
        created_ids = {row[0] for row in self.db.query(Company.id).filter(Company.created_by_user_id == user_id).all()}
        assigned_ids = {
            row[0]
            for row in self.db.query(ComplianceItem.company_id)
            .filter(ComplianceItem.assigned_user_id == user_id)
            .distinct()
            .all()
        }

        ids = list(created_ids | assigned_ids)
        if not ids:
            return []

        return (
            self.db.query(Company)
            .options(joinedload(Company.created_by))
            .filter(Company.id.in_(ids))
            .order_by(Company.created_at.desc())
            .all()
        )

    def update_company_by_id(self, *, company_id: uuid.UUID, name: str) -> Company:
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
        return loaded

    def delete_company(self, *, company_id: uuid.UUID, actor_user_id: uuid.UUID) -> None:
        company = self.get_company_or_404(company_id)
        if company.created_by_user_id != actor_user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the company creator can delete this company",
            )
        self.db.delete(company)
        self.db.commit()
