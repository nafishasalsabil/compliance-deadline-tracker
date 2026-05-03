"""Add firms + firm-scoped templates and assignments.

Revision ID: 0009_firms_multi_company_support
Revises: 0008_notification_logs_upgrade
Create Date: 2026-04-28

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0009_firms_multi_company_support"
down_revision = "0008_notification_logs_upgrade"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1) firms
    op.create_table(
        "firms",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
    )

    # 2) firm_memberships
    op.create_table(
        "firm_memberships",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "firm_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("firms.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=40), nullable=False, server_default=sa.text("'staff'")),
        sa.CheckConstraint(
            "role in ('owner','manager','staff')",
            name="ck_firm_memberships_role",
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("firm_id", "user_id", name="uq_firm_memberships_firm_user"),
    )
    op.create_index("ix_firm_memberships_firm_id", "firm_memberships", ["firm_id"], unique=False)
    op.create_index("ix_firm_memberships_user_id", "firm_memberships", ["user_id"], unique=False)

    # 3) companies.firm_id (nullable)
    op.add_column(
        "companies",
        sa.Column(
            "firm_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("firms.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("ix_companies_firm_id", "companies", ["firm_id"], unique=False)

    # 4) compliance_instances.assigned_user_id (nullable)
    op.add_column(
        "compliance_instances",
        sa.Column(
            "assigned_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("ix_compliance_instances_assigned_user_id", "compliance_instances", ["assigned_user_id"], unique=False)

    # 5) firm_templates
    op.create_table(
        "firm_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "firm_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("firms.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("frequency", sa.String(length=40), nullable=False),
        sa.Column("template_key", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_firm_templates_firm_id", "firm_templates", ["firm_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_firm_templates_firm_id", table_name="firm_templates")
    op.drop_table("firm_templates")

    op.drop_index("ix_compliance_instances_assigned_user_id", table_name="compliance_instances")
    op.drop_column("compliance_instances", "assigned_user_id")

    op.drop_index("ix_companies_firm_id", table_name="companies")
    op.drop_column("companies", "firm_id")

    op.drop_index("ix_firm_memberships_user_id", table_name="firm_memberships")
    op.drop_index("ix_firm_memberships_firm_id", table_name="firm_memberships")
    op.drop_table("firm_memberships")

    op.drop_table("firms")

