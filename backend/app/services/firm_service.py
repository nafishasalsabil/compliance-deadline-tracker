from __future__ import annotations

import uuid
from datetime import date, datetime, time, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.company import Company
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.enums import ComplianceFrequency, ComplianceInstanceStatus
from app.models.firm import Firm
from app.models.firm_membership import FirmMembership
from app.models.firm_template import FirmTemplate
from app.models.user import User
from app.schemas.firm import (
    FirmAppliedComplianceItemRead,
    FirmPortfolioItemRead,
    FirmStaffMemberRead,
    FirmTemplateCreate,
    FirmTemplateRead,
)
from app.services.compliance_item_service import ComplianceItemService
from sqlalchemy import func


def seed_bd_templates(firm_id: uuid.UUID, db: Session) -> int:
    """
    Insert the 7 standard Bangladesh templates into firm_templates for `firm_id`.

    Idempotent: de-duplicates by template_key (within the firm).
    Returns number of rows inserted.
    """
    templates: list[tuple[str, str, str, str]] = [
        (
            "Monthly VAT return — Mushak 9.1",
            "monthly",
            "bd.vat.mushak_9_1.monthly",
            "Submit via NBR VAT online portal by the 15th of each month",
        ),
        (
            "Advance income tax — quarterly",
            "quarterly",
            "bd.ait.quarterly",
            "Due last day of March, June, September, and December",
        ),
        (
            "Annual income tax return",
            "yearly",
            "bd.itr.annual",
            "Due November 30 each year — form IT-11GA",
        ),
        (
            "RJSC annual return",
            "yearly",
            "bd.rjsc.annual",
            "Due within 30 days of AGM under the Companies Act",
        ),
        (
            "Withholding tax certificate — Mushak 6.6",
            "monthly",
            "bd.vat.mushak_6_6.monthly",
            "Submit by 15th of the following month",
        ),
        (
            "Trade license renewal",
            "yearly",
            "bd.trade.license.yearly",
            "City corporation renewal — Dhaka North / South or relevant authority",
        ),
        (
            "VAT deduction at source — Mushak 6.3",
            "monthly",
            "bd.vat.mushak_6_3.monthly",
            "Submit alongside monthly VAT return",
        ),
    ]

    existing_rows = (
        db.query(FirmTemplate.template_key)
        .filter(FirmTemplate.firm_id == firm_id, FirmTemplate.template_key.isnot(None))
        .all()
    )
    existing = {r[0] for r in existing_rows if r and r[0]}

    to_create: list[FirmTemplate] = []
    for title, frequency, key, desc in templates:
        if key in existing:
            continue
        to_create.append(
            FirmTemplate(
                firm_id=firm_id,
                title=title,
                description=desc,
                frequency=frequency,
                template_key=key,
            )
        )

    if not to_create:
        return 0
    db.add_all(to_create)
    db.commit()
    return len(to_create)


def backfill_bd_templates_for_all_firms(db: Session) -> dict:
    """
    One-time helper for operators:
    Seed BD standard templates for firms that currently have zero templates at all.
    """
    firm_rows = db.query(Firm.id).all()
    inserted_total = 0
    seeded_firm_count = 0
    for row in firm_rows:
        firm_id = row[0]
        templates_count = db.query(func.count(FirmTemplate.id)).filter(FirmTemplate.firm_id == firm_id).scalar()
        if templates_count and templates_count > 0:
            continue
        inserted = seed_bd_templates(firm_id, db)
        if inserted > 0:
            seeded_firm_count += 1
            inserted_total += inserted

    return {"seeded_firm_count": seeded_firm_count, "inserted_templates": inserted_total}


class FirmService:
    def __init__(self, db: Session):
        self.db = db

    def _membership_role(self, *, firm_id: uuid.UUID, user_id: uuid.UUID) -> str | None:
        row = (
            self.db.query(FirmMembership.role)
            .filter(FirmMembership.firm_id == firm_id, FirmMembership.user_id == user_id)
            .first()
        )
        return row[0] if row else None

    def ensure_firm_member(self, *, firm_id: uuid.UUID, user_id: uuid.UUID) -> str:
        role = self._membership_role(firm_id=firm_id, user_id=user_id)
        if role is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to access this firm")
        return role

    def ensure_firm_manager_or_owner(self, *, firm_id: uuid.UUID, user_id: uuid.UUID) -> str:
        role = self.ensure_firm_member(firm_id=firm_id, user_id=user_id)
        if role not in ("owner", "manager"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to apply templates")
        return role

    @staticmethod
    def _date_start_utc(d: date) -> datetime:
        return datetime.combine(d, time.min, tzinfo=timezone.utc)

    @staticmethod
    def _date_end_utc(d: date) -> datetime:
        # Inclusive end-of-day in UTC.
        return datetime.combine(d, time.max, tzinfo=timezone.utc).replace(microsecond=0)

    def portfolio_feed(
        self,
        *,
        firm_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        due_before: date | None,
        due_after: date | None,
        status_value: str | None,
        assigned_user_id: uuid.UUID | None,
    ) -> list[FirmPortfolioItemRead]:
        self.ensure_firm_member(firm_id=firm_id, user_id=actor_user_id)

        q = (
            self.db.query(
                ComplianceInstance.id.label("instance_id"),
                ComplianceInstance.status.label("status"),
                ComplianceInstance.due_date.label("due_date"),
                ComplianceItem.title.label("title"),
                Company.id.label("company_id"),
                Company.name.label("company_name"),
                ComplianceInstance.assigned_user_id.label("assigned_user_id"),
                User.full_name.label("assigned_user_full_name"),
                ComplianceInstance.submission_reference.label("submission_reference"),
                ComplianceInstance.receipt_document_id.label("receipt_document_id"),
            )
            .join(ComplianceItem, ComplianceItem.id == ComplianceInstance.compliance_item_id)
            .join(Company, Company.id == ComplianceItem.company_id)
            .outerjoin(User, User.id == ComplianceInstance.assigned_user_id)
            .filter(Company.firm_id == firm_id)
        )

        if assigned_user_id is not None:
            q = q.filter(ComplianceInstance.assigned_user_id == assigned_user_id)

        if due_after is not None:
            q = q.filter(ComplianceInstance.due_date >= self._date_start_utc(due_after))
        if due_before is not None:
            q = q.filter(ComplianceInstance.due_date <= self._date_end_utc(due_before))

        if status_value:
            try:
                st = ComplianceInstanceStatus(status_value)
            except Exception:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid status")
            q = q.filter(ComplianceInstance.status == st)

        rows = q.order_by(ComplianceInstance.due_date.asc()).all()
        return [
            FirmPortfolioItemRead(
                instance_id=r.instance_id,
                status=r.status,
                due_date=r.due_date,
                title=r.title,
                company_id=r.company_id,
                company_name=r.company_name,
                assigned_user_id=r.assigned_user_id,
                assigned_user_full_name=r.assigned_user_full_name,
                submission_reference=getattr(r, "submission_reference", None),
                receipt_document_id=getattr(r, "receipt_document_id", None),
            )
            for r in rows
        ]

    def apply_template_to_company(
        self,
        *,
        firm_id: uuid.UUID,
        template_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        company_id: uuid.UUID,
        assigned_user_id: uuid.UUID | None,
    ) -> FirmAppliedComplianceItemRead:
        self.ensure_firm_manager_or_owner(firm_id=firm_id, user_id=actor_user_id)

        company = self.db.get(Company, company_id)
        if company is None or company.firm_id != firm_id:
            # Prefer 404 to avoid leaking cross-firm company ids.
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")

        tmpl = (
            self.db.query(FirmTemplate)
            .filter(FirmTemplate.id == template_id, FirmTemplate.firm_id == firm_id)
            .first()
        )
        if tmpl is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")

        # Normalize frequency into the existing ComplianceFrequency enum.
        freq_raw = getattr(tmpl, "frequency", None)
        try:
            freq = ComplianceFrequency(freq_raw)
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid template frequency")

        # Schedule fields may exist on the template depending on schema version.
        day_of_month = getattr(tmpl, "day_of_month", None)
        month_of_year = getattr(tmpl, "month_of_year", None)
        custom_interval_days = getattr(tmpl, "custom_interval_days", None)

        item = ComplianceItemService(self.db).create(
            actor_user_id=actor_user_id,
            company_id=company_id,
            title=tmpl.title,
            description=getattr(tmpl, "description", None),
            frequency=freq,
            day_of_month=day_of_month,
            month_of_year=month_of_year,
            custom_interval_days=custom_interval_days,
            assigned_user_id=assigned_user_id,
        )

        # Reload with generated instances included.
        loaded = (
            self.db.query(ComplianceItem)
            .options(joinedload(ComplianceItem.instances))
            .filter(ComplianceItem.id == item.id)
            .first()
        )
        if loaded is None:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to reload item")

        # FirmAppliedComplianceItemRead expects frequency as string for stable API output.
        data = FirmAppliedComplianceItemRead.model_validate(loaded)
        data.frequency = loaded.frequency.value  # type: ignore[assignment]
        data.instances = sorted(data.instances, key=lambda i: i.due_date)
        return data

    def list_firm_templates(self, *, firm_id: uuid.UUID, actor_user_id: uuid.UUID) -> list[FirmTemplateRead]:
        self.ensure_firm_member(firm_id=firm_id, user_id=actor_user_id)
        rows = (
            self.db.query(FirmTemplate)
            .filter(FirmTemplate.firm_id == firm_id)
            .order_by(FirmTemplate.created_at.asc())
            .all()
        )
        return [FirmTemplateRead.model_validate(r) for r in rows]

    def create_firm_template(
        self,
        *,
        firm_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        payload: FirmTemplateCreate,
    ) -> FirmTemplateRead:
        self.ensure_firm_manager_or_owner(firm_id=firm_id, user_id=actor_user_id)
        title = (payload.title or "").strip()
        if not title:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Template title cannot be empty")

        tpl = FirmTemplate(
            firm_id=firm_id,
            title=title,
            description=payload.description,
            frequency=payload.frequency,
            template_key=payload.template_key,
        )
        self.db.add(tpl)
        self.db.commit()
        self.db.refresh(tpl)
        return FirmTemplateRead.model_validate(tpl)

    def list_firm_staff(self, *, firm_id: uuid.UUID, actor_user_id: uuid.UUID) -> list[FirmStaffMemberRead]:
        self.ensure_firm_member(firm_id=firm_id, user_id=actor_user_id)
        rows = (
            self.db.query(FirmMembership.user_id, User.full_name, User.email, FirmMembership.role)
            .join(User, User.id == FirmMembership.user_id)
            .filter(FirmMembership.firm_id == firm_id)
            .order_by(User.full_name.asc(), User.email.asc())
            .all()
        )
        return [
            FirmStaffMemberRead(user_id=r[0], full_name=r[1], email=r[2], role=r[3])  # type: ignore[misc]
            for r in rows
        ]

    def create_firm(self, *, actor_user_id: uuid.UUID, name: str) -> Firm:
        cleaned = (name or "").strip()
        if not cleaned:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Firm name cannot be empty")

        firm = Firm(name=cleaned)
        self.db.add(firm)
        self.db.flush()
        self.db.add(FirmMembership(firm_id=firm.id, user_id=actor_user_id, role="owner"))
        self.db.commit()
        self.db.refresh(firm)

        # Must run after commit so the firm FK definitely exists.
        seed_bd_templates(firm.id, self.db)

        return firm

    def admin_create_firm_with_owner(self, *, name: str, owner_email: str) -> tuple[Firm, User]:
        cleaned = (name or "").strip()
        if not cleaned:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Firm name cannot be empty")
        email = (owner_email or "").strip().lower()
        if not email:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Owner email cannot be empty")

        owner = self.db.query(User).filter(func.lower(User.email) == email).first()
        if owner is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No user found with that email. Ask them to sign up first, then create the firm.",
            )

        firm = Firm(name=cleaned)
        self.db.add(firm)
        self.db.flush()
        self.db.add(FirmMembership(firm_id=firm.id, user_id=owner.id, role="owner"))
        self.db.commit()
        self.db.refresh(firm)

        seed_bd_templates(firm.id, self.db)
        self.db.refresh(owner)
        return firm, owner

    def admin_list_firms(self) -> list[dict]:
        """
        Admin summary list of firms with owner, client count, staff count.

        Owner: earliest 'owner' membership per firm (if multiple).
        """
        owner_min = (
            self.db.query(
                FirmMembership.firm_id.label("firm_id"),
                func.min(FirmMembership.created_at).label("min_created_at"),
            )
            .filter(FirmMembership.role == "owner")
            .group_by(FirmMembership.firm_id)
            .subquery()
        )

        owner_rows = (
            self.db.query(
                FirmMembership.firm_id.label("firm_id"),
                User.id.label("owner_id"),
                User.email.label("owner_email"),
                User.full_name.label("owner_full_name"),
            )
            .join(owner_min, owner_min.c.firm_id == FirmMembership.firm_id)
            .join(
                User,
                User.id == FirmMembership.user_id,
            )
            .filter(FirmMembership.role == "owner", FirmMembership.created_at == owner_min.c.min_created_at)
            .subquery()
        )

        company_counts = (
            self.db.query(Company.firm_id.label("firm_id"), func.count(Company.id).label("company_count"))
            .filter(Company.firm_id.isnot(None))
            .group_by(Company.firm_id)
            .subquery()
        )

        staff_counts = (
            self.db.query(FirmMembership.firm_id.label("firm_id"), func.count(FirmMembership.id).label("staff_count"))
            .group_by(FirmMembership.firm_id)
            .subquery()
        )

        rows = (
            self.db.query(
                Firm.id,
                Firm.name,
                Firm.created_at,
                owner_rows.c.owner_id,
                owner_rows.c.owner_email,
                owner_rows.c.owner_full_name,
                func.coalesce(company_counts.c.company_count, 0).label("company_count"),
                func.coalesce(staff_counts.c.staff_count, 0).label("staff_count"),
            )
            .outerjoin(owner_rows, owner_rows.c.firm_id == Firm.id)
            .outerjoin(company_counts, company_counts.c.firm_id == Firm.id)
            .outerjoin(staff_counts, staff_counts.c.firm_id == Firm.id)
            .order_by(Firm.created_at.desc())
            .all()
        )

        out: list[dict] = []
        for r in rows:
            out.append(
                {
                    "id": r.id,
                    "name": r.name,
                    "created_at": r.created_at,
                    "owner": {
                        "id": r.owner_id,
                        "email": r.owner_email,
                        "full_name": r.owner_full_name,
                    }
                    if r.owner_id is not None
                    else None,
                    "total_client_company_count": int(r.company_count or 0),
                    "total_staff_count": int(r.staff_count or 0),
                }
            )
        return out

