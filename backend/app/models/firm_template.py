from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.common import UUIDPrimaryKeyMixin, TimestampMixin


class FirmTemplate(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "firm_templates"

    firm_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("firms.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    frequency: Mapped[str] = mapped_column(String(40), nullable=False)
    template_key: Mapped[str | None] = mapped_column(String(255), nullable=True)

    firm: Mapped["Firm"] = relationship(back_populates="templates")

