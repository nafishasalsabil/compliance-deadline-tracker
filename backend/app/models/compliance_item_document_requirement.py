from __future__ import annotations

import uuid

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampUpdateMixin, UUIDPrimaryKeyMixin


class ComplianceItemDocumentRequirement(Base, UUIDPrimaryKeyMixin, TimestampUpdateMixin):
    __tablename__ = "compliance_item_document_requirements"
    __table_args__ = (
        UniqueConstraint(
            "compliance_item_id",
            "name",
            name="uq_item_doc_requirements_item_name",
        ),
    )

    compliance_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("compliance_items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    sort_order: Mapped[int | None] = mapped_column(Integer, nullable=True)

    compliance_item: Mapped["ComplianceItem"] = relationship(back_populates="document_requirements")
    instance_checks: Mapped[list["ComplianceInstanceDocumentCheck"]] = relationship(
        back_populates="requirement",
        cascade="all,delete-orphan",
    )

