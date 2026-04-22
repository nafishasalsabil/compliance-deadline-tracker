from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampUpdateMixin, UUIDPrimaryKeyMixin
from app.models.enums import ComplianceInstanceStatus


class ComplianceInstance(Base, UUIDPrimaryKeyMixin, TimestampUpdateMixin):
    __tablename__ = "compliance_instances"

    compliance_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("compliance_items.id", ondelete="CASCADE"), nullable=False, index=True
    )

    due_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)

    status: Mapped[ComplianceInstanceStatus] = mapped_column(
        Enum(ComplianceInstanceStatus, name="compliance_instance_status", native_enum=True),
        nullable=False,
        default=ComplianceInstanceStatus.pending,
    )

    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    compliance_item: Mapped["ComplianceItem"] = relationship(back_populates="instances")
    documents: Mapped[list["Document"]] = relationship(back_populates="compliance_instance", cascade="all,delete-orphan")
    activity_logs: Mapped[list["ActivityLog"]] = relationship(
        back_populates="compliance_instance",
        foreign_keys="ActivityLog.compliance_instance_id",
    )

