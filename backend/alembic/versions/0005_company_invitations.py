"""Add company invitations (pending members by email).

Revision ID: 0005_company_invitations
Revises: 0004_platform_admin
Create Date: 2026-04-26

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005_company_invitations"
down_revision = "0004_platform_admin"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "company_invitations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "company_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("role", sa.String(length=40), nullable=False, server_default=sa.text("'member'")),
        sa.Column(
            "invited_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "accepted_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("company_id", "email", name="uq_company_invitations_company_email"),
    )
    op.create_index("ix_company_invitations_company_id", "company_invitations", ["company_id"], unique=False)
    op.create_index("ix_company_invitations_email", "company_invitations", ["email"], unique=False)
    op.create_index("ix_company_invitations_invited_by_user_id", "company_invitations", ["invited_by_user_id"], unique=False)
    op.create_index("ix_company_invitations_accepted_user_id", "company_invitations", ["accepted_user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_company_invitations_accepted_user_id", table_name="company_invitations")
    op.drop_index("ix_company_invitations_invited_by_user_id", table_name="company_invitations")
    op.drop_index("ix_company_invitations_email", table_name="company_invitations")
    op.drop_index("ix_company_invitations_company_id", table_name="company_invitations")
    op.drop_table("company_invitations")

