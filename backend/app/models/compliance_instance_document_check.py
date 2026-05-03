from __future__ import annotations

import uuid

from sqlalchemy import Enum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampUpdateMixin, UUIDPrimaryKeyMixin
from app.models.enums import DocumentCheckStatus


class ComplianceInstanceDocumentCheck(Base, UUIDPrimaryKeyMixin, TimestampUpdateMixin):
    __tablename__ = "compliance_instance_document_checks"
    __table_args__ = (
        UniqueConstraint(
            "compliance_instance_id",
            "requirement_id",
            name="uq_instance_doc_checks_instance_requirement",
        ),
    )

    compliance_instance_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("compliance_instances.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    requirement_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("compliance_item_document_requirements.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    status: Mapped[DocumentCheckStatus] = mapped_column(
        Enum(DocumentCheckStatus, name="document_check_status", native_enum=True),
        nullable=False,
        default=DocumentCheckStatus.missing,
        server_default=DocumentCheckStatus.missing.value,
    )

    provided_document_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    compliance_instance: Mapped["ComplianceInstance"] = relationship(back_populates="document_checks")
    requirement: Mapped["ComplianceItemDocumentRequirement"] = relationship(back_populates="instance_checks")
    provided_document: Mapped["Document | None"] = relationship(foreign_keys=[provided_document_id])
    updated_by: Mapped["User | None"] = relationship(foreign_keys=[updated_by_user_id])

