from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.company import Company
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.document import Document
from app.models.enums import ComplianceFrequency, ComplianceInstanceStatus
from app.models.user import User
from app.services.recurrence_service import RecurrenceService, to_utc


def _get_or_create_user(db: Session, *, email: str, full_name: str | None) -> User:
    user = db.query(User).filter(User.email == email).first()
    if user is not None:
        if full_name is not None and user.full_name != full_name:
            user.full_name = full_name
            db.commit()
        return user
    user = User(id=uuid.uuid4(), email=email, full_name=full_name)
    db.add(user)
    db.commit()
    return user


def _get_or_create_company(db: Session, *, name: str, created_by_user_id: uuid.UUID) -> Company:
    company = (
        db.query(Company)
        .filter(Company.name == name, Company.created_by_user_id == created_by_user_id)
        .first()
    )
    if company is not None:
        return company
    company = Company(name=name, created_by_user_id=created_by_user_id)
    db.add(company)
    db.commit()
    return company


def _get_or_create_item(
    db: Session,
    *,
    company_id: uuid.UUID,
    title: str,
    description: str | None,
    frequency: ComplianceFrequency,
    day_of_month: int | None,
    month_of_year: int | None,
    custom_interval_days: int | None,
    assigned_user_id: uuid.UUID | None,
    is_active: bool = True,
) -> ComplianceItem:
    item = (
        db.query(ComplianceItem)
        .filter(ComplianceItem.company_id == company_id, ComplianceItem.title == title)
        .first()
    )
    if item is not None:
        # Keep it idempotent but allow updating schedule fields for local dev changes.
        item.description = description
        item.frequency = frequency
        item.day_of_month = day_of_month
        item.month_of_year = month_of_year
        item.custom_interval_days = custom_interval_days
        item.assigned_user_id = assigned_user_id
        item.is_active = is_active
        db.commit()
        return item

    item = ComplianceItem(
        company_id=company_id,
        title=title,
        description=description,
        frequency=frequency,
        day_of_month=day_of_month,
        month_of_year=month_of_year,
        custom_interval_days=custom_interval_days,
        assigned_user_id=assigned_user_id,
        is_active=is_active,
    )
    db.add(item)
    db.commit()
    return item


def _ensure_instance(db: Session, *, item_id: uuid.UUID, due_date: datetime, status: ComplianceInstanceStatus) -> ComplianceInstance:
    due = to_utc(due_date)
    inst = (
        db.query(ComplianceInstance)
        .filter(ComplianceInstance.compliance_item_id == item_id, ComplianceInstance.due_date == due)
        .first()
    )
    if inst is not None:
        if inst.status != status:
            inst.status = status
            db.commit()
        return inst
    inst = ComplianceInstance(
        compliance_item_id=item_id,
        due_date=due,
        status=status,
        submitted_at=None,
        verified_at=None,
        notes=None,
    )
    db.add(inst)
    db.commit()
    return inst


def _get_or_create_document(
    db: Session,
    *,
    compliance_instance_id: uuid.UUID,
    file_name: str,
    file_url: str,
    uploaded_by_user_id: uuid.UUID | None,
) -> Document:
    doc = (
        db.query(Document)
        .filter(Document.compliance_instance_id == compliance_instance_id, Document.file_name == file_name)
        .first()
    )
    if doc is not None:
        # Keep URL up to date if it changes between runs.
        if doc.file_url != file_url or doc.uploaded_by_user_id != uploaded_by_user_id:
            doc.file_url = file_url
            doc.uploaded_by_user_id = uploaded_by_user_id
            db.commit()
        return doc
    doc = Document(
        compliance_instance_id=compliance_instance_id,
        file_name=file_name,
        file_url=file_url,
        uploaded_by_user_id=uploaded_by_user_id,
    )
    db.add(doc)
    db.commit()
    return doc


def seed(db: Session) -> None:
    # Users
    u1 = _get_or_create_user(db, email="admin@example.com", full_name="Admin User")
    u2 = _get_or_create_user(db, email="ops@example.com", full_name="Ops User")

    # Companies
    c1 = _get_or_create_company(db, name="Acme Corp", created_by_user_id=u1.id)
    c2 = _get_or_create_company(db, name="Globex LLC", created_by_user_id=u2.id)

    # Compliance items (5, mixed frequencies)
    items: list[ComplianceItem] = [
        _get_or_create_item(
            db,
            company_id=c1.id,
            title="Monthly bank reconciliation",
            description="Reconcile accounts and upload statement PDFs.",
            frequency=ComplianceFrequency.monthly,
            day_of_month=5,
            month_of_year=None,
            custom_interval_days=None,
            assigned_user_id=u2.id,
        ),
        _get_or_create_item(
            db,
            company_id=c1.id,
            title="Quarterly VAT filing",
            description="Prepare VAT return and submit to tax authority.",
            frequency=ComplianceFrequency.quarterly,
            day_of_month=10,
            month_of_year=None,
            custom_interval_days=None,
            assigned_user_id=u1.id,
        ),
        _get_or_create_item(
            db,
            company_id=c1.id,
            title="Annual financial statements",
            description="Finalize annual accounts and file statutory reports.",
            frequency=ComplianceFrequency.yearly,
            day_of_month=31,
            month_of_year=12,
            custom_interval_days=None,
            assigned_user_id=None,
        ),
        _get_or_create_item(
            db,
            company_id=c2.id,
            title="Weekly security review (custom)",
            description="Rotate access keys and review audit logs.",
            frequency=ComplianceFrequency.custom,
            day_of_month=None,
            month_of_year=None,
            custom_interval_days=7,
            assigned_user_id=u2.id,
        ),
        _get_or_create_item(
            db,
            company_id=c2.id,
            title="Quarterly vendor risk review",
            description="Review vendor attestations and SOC reports.",
            frequency=ComplianceFrequency.quarterly,
            day_of_month=20,
            month_of_year=None,
            custom_interval_days=None,
            assigned_user_id=u2.id,
        ),
    ]

    # Generate a bunch of upcoming instances
    RecurrenceService(db).generate_instances_for_company(company_id=c1.id, horizon_months=6)
    RecurrenceService(db).generate_instances_for_company(company_id=c2.id, horizon_months=6)

    # Ensure a few past-due instances so the UI shows effective overdue.
    now = datetime.now(timezone.utc)
    past_due_1 = now - timedelta(days=10)
    past_due_2 = now - timedelta(days=2)
    overdue_inst = _ensure_instance(
        db,
        item_id=items[0].id,
        due_date=past_due_1.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.pending,
    )
    in_progress_past = _ensure_instance(
        db,
        item_id=items[1].id,
        due_date=past_due_2.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.in_progress,
    )

    # A couple documents (metadata only)
    _get_or_create_document(
        db,
        compliance_instance_id=overdue_inst.id,
        file_name="bank-statement.pdf",
        file_url="https://example.com/dev/bank-statement.pdf",
        uploaded_by_user_id=u2.id,
    )
    _get_or_create_document(
        db,
        compliance_instance_id=in_progress_past.id,
        file_name="vat-working-papers.pdf",
        file_url="https://example.com/dev/vat-working-papers.pdf",
        uploaded_by_user_id=u1.id,
    )


def main() -> None:
    db = SessionLocal()
    try:
        seed(db)
        print("Seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    main()

