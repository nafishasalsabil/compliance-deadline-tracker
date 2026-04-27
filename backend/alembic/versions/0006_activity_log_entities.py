"""Add company/entity fields to activity logs.

Revision ID: 0006_activity_log_entities
Revises: 0005_company_invitations
Create Date: 2026-04-27
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0006_activity_log_entities"
down_revision = "0005_company_invitations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "activity_logs",
        sa.Column("company_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("companies.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column("activity_logs", sa.Column("entity_type", sa.String(length=40), nullable=True))
    op.add_column("activity_logs", sa.Column("entity_id", postgresql.UUID(as_uuid=True), nullable=True))

    op.create_index("ix_activity_logs_company_id", "activity_logs", ["company_id"], unique=False)
    op.create_index("ix_activity_logs_entity_type", "activity_logs", ["entity_type"], unique=False)
    op.create_index("ix_activity_logs_entity_id", "activity_logs", ["entity_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_activity_logs_entity_id", table_name="activity_logs")
    op.drop_index("ix_activity_logs_entity_type", table_name="activity_logs")
    op.drop_index("ix_activity_logs_company_id", table_name="activity_logs")

    op.drop_column("activity_logs", "entity_id")
    op.drop_column("activity_logs", "entity_type")
    op.drop_column("activity_logs", "company_id")

