from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.activity_log import ActivityLog
from app.models.company import Company
from app.models.company_membership import CompanyMembership
from app.models.compliance_instance import ComplianceInstance
from app.models.compliance_item import ComplianceItem
from app.models.document import Document
from app.models.enums import ComplianceFrequency, ComplianceInstanceStatus
from app.models.user import User
from app.services.notification_service import NotificationService
from app.services.recurrence_service import RecurrenceService, to_utc


@dataclass(frozen=True)
class DemoSeedResult:
    company_id: uuid.UUID
    templates_created: int
    instances_touched: int
    documents_created: int
    activity_rows_created: int


def _get_or_create_user(db: Session, *, email: str, full_name: str | None, is_platform_admin: bool = False) -> User:
    user = db.query(User).filter(User.email == email).first()
    if user is not None:
        changed = False
        if full_name is not None and user.full_name != full_name:
            user.full_name = full_name
            changed = True
        if bool(user.is_platform_admin) != bool(is_platform_admin):
            user.is_platform_admin = bool(is_platform_admin)
            changed = True
        if changed:
            db.commit()
        return user
    user = User(id=uuid.uuid4(), email=email, full_name=full_name, is_platform_admin=is_platform_admin)
    db.add(user)
    db.commit()
    return user


def _get_or_create_company(db: Session, *, name: str, created_by_user_id: uuid.UUID) -> Company:
    company = db.query(Company).filter(Company.name == name).first()
    if company is not None:
        return company
    company = Company(name=name, created_by_user_id=created_by_user_id)
    db.add(company)
    db.commit()
    return company


def _ensure_membership(db: Session, *, user_id: uuid.UUID, company_id: uuid.UUID, role: str) -> None:
    row = (
        db.query(CompanyMembership)
        .filter(CompanyMembership.user_id == user_id, CompanyMembership.company_id == company_id)
        .first()
    )
    if row is not None:
        if row.role != role:
            row.role = role
            db.commit()
        return
    db.add(CompanyMembership(user_id=user_id, company_id=company_id, role=role))
    db.commit()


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
    item = db.query(ComplianceItem).filter(ComplianceItem.company_id == company_id, ComplianceItem.title == title).first()
    if item is not None:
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


def _ensure_instance(
    db: Session, *, item_id: uuid.UUID, due_date: datetime, status: ComplianceInstanceStatus
) -> ComplianceInstance:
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


def _append_activity(
    db: Session,
    *,
    created_at: datetime,
    company_id: uuid.UUID,
    user_id: uuid.UUID | None,
    action: str,
    entity_type: str | None = None,
    entity_id: uuid.UUID | None = None,
    compliance_item_id: uuid.UUID | None = None,
    compliance_instance_id: uuid.UUID | None = None,
    metadata_json: dict[str, object] | None = None,
) -> None:
    db.add(
        ActivityLog(
            company_id=company_id,
            user_id=user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            compliance_item_id=compliance_item_id,
            compliance_instance_id=compliance_instance_id,
            metadata_json=metadata_json,
            created_at=created_at,
        )
    )


def seed_demo_company(db: Session, *, actor_user_id: uuid.UUID) -> DemoSeedResult:
    now = datetime.now(timezone.utc)

    actor = db.get(User, actor_user_id)
    if actor is None:
        actor = User(id=actor_user_id, email=f"user-{str(actor_user_id)[:8]}@example.com", full_name=None)
        db.add(actor)
        db.commit()

    # Demo people (show up as actors/assignees)
    demo_admin = _get_or_create_user(db, email="admin@abclogistics.demo", full_name="Amina Rahman")
    demo_ops = _get_or_create_user(db, email="ops@abclogistics.demo", full_name="Samir Chowdhury")
    demo_member = _get_or_create_user(db, email="member@abclogistics.demo", full_name="Nadia Islam")

    company = _get_or_create_company(db, name="ABC Org", created_by_user_id=actor.id)

    # Ensure the current logged-in user can see the demo org.
    _ensure_membership(db, user_id=actor.id, company_id=company.id, role="admin")
    _ensure_membership(db, user_id=demo_admin.id, company_id=company.id, role="admin")
    _ensure_membership(db, user_id=demo_ops.id, company_id=company.id, role="member")
    _ensure_membership(db, user_id=demo_member.id, company_id=company.id, role="member")

    # Templates
    templates = [
        _get_or_create_item(
            db,
            company_id=company.id,
            title="Quarterly VAT filing",
            description="Prepare VAT return and submit to the tax authority.",
            frequency=ComplianceFrequency.quarterly,
            day_of_month=10,
            month_of_year=None,
            custom_interval_days=None,
            assigned_user_id=demo_admin.id,
        ),
        _get_or_create_item(
            db,
            company_id=company.id,
            title="Monthly bank reconciliation",
            description="Reconcile accounts and upload statement PDFs.",
            frequency=ComplianceFrequency.monthly,
            day_of_month=5,
            month_of_year=None,
            custom_interval_days=None,
            assigned_user_id=demo_ops.id,
        ),
        _get_or_create_item(
            db,
            company_id=company.id,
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
            company_id=company.id,
            title="Vendor risk review (custom)",
            description="Review vendor attestations and SOC reports.",
            frequency=ComplianceFrequency.custom,
            day_of_month=None,
            month_of_year=None,
            custom_interval_days=45,
            assigned_user_id=demo_member.id,
        ),
    ]

    # Generate a horizon of instances so calendar + dashboard are populated.
    RecurrenceService(db).generate_instances_for_company(company_id=company.id, horizon_months=9)

    # Ensure some specific due dates for notifications + dashboard urgency.
    due_yesterday = now - timedelta(days=1)
    due_tomorrow = now + timedelta(days=1)
    due_in_3 = now + timedelta(days=3)
    due_today = now
    verified_last_week = now - timedelta(days=6)

    inst_overdue_today = _ensure_instance(
        db,
        item_id=templates[1].id,
        due_date=due_yesterday.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.in_progress,
    )
    inst_due_tomorrow = _ensure_instance(
        db,
        item_id=templates[0].id,
        due_date=due_tomorrow.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.pending,
    )
    inst_due_in_3 = _ensure_instance(
        db,
        item_id=templates[3].id,
        due_date=due_in_3.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.pending,
    )
    inst_due_today = _ensure_instance(
        db,
        item_id=templates[2].id,
        due_date=due_today.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.pending,
    )
    inst_verified = _ensure_instance(
        db,
        item_id=templates[1].id,
        due_date=verified_last_week.replace(hour=23, minute=59, second=59, microsecond=0),
        status=ComplianceInstanceStatus.verified,
    )

    # Documents (metadata only)
    docs = [
        _get_or_create_document(
            db,
            compliance_instance_id=inst_overdue_today.id,
            file_name="bank-statement-mar.pdf",
            file_url="https://example.com/dev/bank-statement-mar.pdf",
            uploaded_by_user_id=demo_ops.id,
        ),
        _get_or_create_document(
            db,
            compliance_instance_id=inst_due_tomorrow.id,
            file_name="vat-working-papers-q2.pdf",
            file_url="https://example.com/dev/vat-working-papers-q2.pdf",
            uploaded_by_user_id=demo_admin.id,
        ),
    ]

    # Activity timeline (keep idempotent-ish: only add if very few rows exist for this company)
    existing_activity = db.query(ActivityLog.id).filter(ActivityLog.company_id == company.id).limit(1).all()
    activity_created = 0
    if not existing_activity:
        t0 = now - timedelta(days=3, hours=2)
        _append_activity(
            db,
            created_at=t0,
            company_id=company.id,
            user_id=demo_admin.id,
            action="member.added",
            entity_type="member",
            entity_id=demo_member.id,
            metadata_json={"email": demo_member.email, "role": "member"},
        )
        _append_activity(
            db,
            created_at=now - timedelta(days=2, hours=5),
            company_id=company.id,
            user_id=demo_admin.id,
            action="compliance_item.created",
            entity_type="item",
            entity_id=templates[0].id,
            compliance_item_id=templates[0].id,
            metadata_json={"title": templates[0].title},
        )
        _append_activity(
            db,
            created_at=now - timedelta(days=1, hours=6),
            company_id=company.id,
            user_id=demo_ops.id,
            action="document.created",
            entity_type="document",
            entity_id=docs[0].id,
            compliance_instance_id=inst_overdue_today.id,
            metadata_json={"file_name": docs[0].file_name},
        )
        _append_activity(
            db,
            created_at=now - timedelta(hours=4),
            company_id=company.id,
            user_id=demo_admin.id,
            action="compliance_instance.status_changed",
            entity_type="instance",
            entity_id=inst_overdue_today.id,
            compliance_instance_id=inst_overdue_today.id,
            metadata_json={"from": "pending", "to": "in_progress"},
        )
        db.commit()
        activity_created = 4

    # Trigger notifications once so the notifications table isn't empty in demos.
    NotificationService(db).run_deadline_notifications(actor_user_id=actor.id, now_utc=now)

    instances_touched = len({inst_overdue_today.id, inst_due_tomorrow.id, inst_due_in_3.id, inst_due_today.id, inst_verified.id})
    return DemoSeedResult(
        company_id=company.id,
        templates_created=len(templates),
        instances_touched=instances_touched,
        documents_created=len(docs),
        activity_rows_created=activity_created,
    )

