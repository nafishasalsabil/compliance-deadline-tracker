from __future__ import annotations

import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampMixin, UUIDPrimaryKeyMixin


class Company(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "companies"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    firm_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("firms.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        deferred=True,
    )

    created_by: Mapped["User"] = relationship(back_populates="created_companies", foreign_keys=[created_by_user_id])
    compliance_items: Mapped[list["ComplianceItem"]] = relationship(back_populates="company", cascade="all,delete-orphan")
    firm: Mapped["Firm | None"] = relationship(back_populates="companies", foreign_keys=[firm_id])

