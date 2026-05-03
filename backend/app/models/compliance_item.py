from __future__ import annotations

import uuid

from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampUpdateMixin, UUIDPrimaryKeyMixin
from app.models.enums import ComplianceFrequency


class ComplianceItem(Base, UUIDPrimaryKeyMixin, TimestampUpdateMixin):
    __tablename__ = "compliance_items"

    company_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Compliance register fields (optional; MVP-friendly)
    regulation_area: Mapped[str | None] = mapped_column(String(80), nullable=True)
    authority_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    legal_basis: Mapped[str | None] = mapped_column(Text, nullable=True)
    submission_channel: Mapped[str | None] = mapped_column(String(120), nullable=True)
    internal_owner_role: Mapped[str | None] = mapped_column(String(120), nullable=True)

    # Risk + control metadata (optional)
    risk_rating: Mapped[str | None] = mapped_column(String(40), nullable=True)
    risk_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    penalty_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    lead_time_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    frequency: Mapped[ComplianceFrequency] = mapped_column(
        Enum(ComplianceFrequency, name="compliance_frequency", native_enum=True),
        nullable=False,
    )
    day_of_month: Mapped[int | None] = mapped_column(Integer, nullable=True)
    month_of_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    custom_interval_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    assigned_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    company: Mapped["Company"] = relationship(back_populates="compliance_items")
    assigned_user: Mapped["User | None"] = relationship(back_populates="assigned_items", foreign_keys=[assigned_user_id])
    instances: Mapped[list["ComplianceInstance"]] = relationship(
        back_populates="compliance_item", cascade="all,delete-orphan"
    )
    document_requirements: Mapped[list["ComplianceItemDocumentRequirement"]] = relationship(
        back_populates="compliance_item",
        cascade="all,delete-orphan",
        order_by="ComplianceItemDocumentRequirement.sort_order.asc(), ComplianceItemDocumentRequirement.created_at.asc()",
    )
    activity_logs: Mapped[list["ActivityLog"]] = relationship(
        back_populates="compliance_item",
        foreign_keys="ActivityLog.compliance_item_id",
    )

