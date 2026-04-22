"""Initial schema: users, companies, compliance items/instances, documents, activity logs (PostgreSQL).

Revision ID: 0001_initial
Revises:
Create Date: 2026-04-21

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

compliance_frequency_enum = postgresql.ENUM(
    "monthly",
    "quarterly",
    "yearly",
    "custom",
    name="compliance_frequency",
    create_type=False,
)

compliance_instance_status_enum = postgresql.ENUM(
    "pending",
    "in_progress",
    "submitted",
    "verified",
    "overdue",
    name="compliance_instance_status",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    compliance_frequency_enum.create(bind, checkfirst=True)
    compliance_instance_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "companies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_companies_created_by_user_id", "companies", ["created_by_user_id"], unique=False)

    op.create_table(
        "compliance_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "company_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("frequency", compliance_frequency_enum, nullable=False),
        sa.Column("day_of_month", sa.Integer(), nullable=True),
        sa.Column("month_of_year", sa.Integer(), nullable=True),
        sa.Column("custom_interval_days", sa.Integer(), nullable=True),
        sa.Column(
            "assigned_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_compliance_items_company_id", "compliance_items", ["company_id"], unique=False)
    op.create_index("ix_compliance_items_assigned_user_id", "compliance_items", ["assigned_user_id"], unique=False)

    op.create_table(
        "compliance_instances",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "compliance_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("compliance_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("due_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", compliance_instance_status_enum, nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(
        "ix_compliance_instances_compliance_item_id",
        "compliance_instances",
        ["compliance_item_id"],
        unique=False,
    )
    op.create_index("ix_compliance_instances_due_date", "compliance_instances", ["due_date"], unique=False)

    op.create_table(
        "documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "compliance_instance_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("compliance_instances.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("file_url", sa.String(length=2000), nullable=False),
        sa.Column(
            "uploaded_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("uploaded_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_documents_compliance_instance_id", "documents", ["compliance_instance_id"], unique=False)
    op.create_index("ix_documents_uploaded_by_user_id", "documents", ["uploaded_by_user_id"], unique=False)

    op.create_table(
        "activity_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "compliance_instance_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("compliance_instances.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "compliance_item_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("compliance_items.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(
        "ix_activity_logs_compliance_instance_id",
        "activity_logs",
        ["compliance_instance_id"],
        unique=False,
    )
    op.create_index(
        "ix_activity_logs_compliance_item_id",
        "activity_logs",
        ["compliance_item_id"],
        unique=False,
    )
    op.create_index("ix_activity_logs_user_id", "activity_logs", ["user_id"], unique=False)
    op.create_index("ix_activity_logs_action", "activity_logs", ["action"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()

    op.drop_index("ix_activity_logs_action", table_name="activity_logs")
    op.drop_index("ix_activity_logs_user_id", table_name="activity_logs")
    op.drop_index("ix_activity_logs_compliance_item_id", table_name="activity_logs")
    op.drop_index("ix_activity_logs_compliance_instance_id", table_name="activity_logs")
    op.drop_table("activity_logs")

    op.drop_index("ix_documents_uploaded_by_user_id", table_name="documents")
    op.drop_index("ix_documents_compliance_instance_id", table_name="documents")
    op.drop_table("documents")

    op.drop_index("ix_compliance_instances_due_date", table_name="compliance_instances")
    op.drop_index("ix_compliance_instances_compliance_item_id", table_name="compliance_instances")
    op.drop_table("compliance_instances")

    op.drop_index("ix_compliance_items_assigned_user_id", table_name="compliance_items")
    op.drop_index("ix_compliance_items_company_id", table_name="compliance_items")
    op.drop_table("compliance_items")

    op.drop_index("ix_companies_created_by_user_id", table_name="companies")
    op.drop_table("companies")

    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")

    compliance_instance_status_enum.drop(bind, checkfirst=True)
    compliance_frequency_enum.drop(bind, checkfirst=True)
