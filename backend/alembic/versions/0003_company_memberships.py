"""Add company memberships for tenant isolation.

Revision ID: 0003_company_memberships
Revises: 0002_notification_logs
Create Date: 2026-04-26

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0003_company_memberships"
down_revision = "0002_notification_logs"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "company_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "company_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=40), nullable=False, server_default=sa.text("'admin'")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("user_id", "company_id", name="uq_company_memberships_user_company"),
    )
    op.create_index("ix_company_memberships_user_id", "company_memberships", ["user_id"], unique=False)
    op.create_index("ix_company_memberships_company_id", "company_memberships", ["company_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_company_memberships_company_id", table_name="company_memberships")
    op.drop_index("ix_company_memberships_user_id", table_name="company_memberships")
    op.drop_table("company_memberships")

