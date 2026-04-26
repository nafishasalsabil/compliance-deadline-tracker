from __future__ import annotations

import uuid

from sqlalchemy import Boolean, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320), nullable=False, unique=True, index=True)
    full_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    is_platform_admin: Mapped[bool] = mapped_column(Boolean(), nullable=False, default=False, server_default="false", index=True)

    created_companies: Mapped[list["Company"]] = relationship(
        back_populates="created_by",
        foreign_keys="Company.created_by_user_id",
    )
    assigned_items: Mapped[list["ComplianceItem"]] = relationship(
        back_populates="assigned_user",
        foreign_keys="ComplianceItem.assigned_user_id",
    )
    uploaded_documents: Mapped[list["Document"]] = relationship(back_populates="uploaded_by")
    activity_logs: Mapped[list["ActivityLog"]] = relationship(back_populates="user")

