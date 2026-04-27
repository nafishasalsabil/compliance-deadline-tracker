"""Create notification_logs table.

Revision ID: 0007_notification_logs_real
Revises: 0006_activity_log_entities
Create Date: 2026-04-27
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

revision = "0007_notification_logs_real"
down_revision = "0006_activity_log_entities"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = inspect(bind)
    if insp.has_table("notification_logs"):
        # Existing environments already have a legacy notification_logs table.
        # Upgrade it in-place to support "real" logging + access scoping.
        cols = {c["name"] for c in insp.get_columns("notification_logs")}
        if "company_id" not in cols:
            op.add_column("notification_logs", sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=True))
            op.create_index(op.f("ix_notification_logs_company_id"), "notification_logs", ["company_id"])
            op.create_foreign_key(
                "notification_logs_company_id_fkey",
                "notification_logs",
                "companies",
                ["company_id"],
                ["id"],
                ondelete="CASCADE",
            )
        if "recipient_user_id" not in cols:
            op.add_column(
                "notification_logs",
                sa.Column("recipient_user_id", postgresql.UUID(as_uuid=True), nullable=True),
            )
            op.create_index(op.f("ix_notification_logs_recipient_user_id"), "notification_logs", ["recipient_user_id"])
            op.create_foreign_key(
                "notification_logs_recipient_user_id_fkey",
                "notification_logs",
                "users",
                ["recipient_user_id"],
                ["id"],
                ondelete="SET NULL",
            )
        if "status" not in cols:
            op.add_column("notification_logs", sa.Column("status", sa.String(length=20), nullable=True))
            op.create_index(op.f("ix_notification_logs_status"), "notification_logs", ["status"])
        if "metadata_json" not in cols:
            op.add_column(
                "notification_logs",
                sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
            )
        if "error_message" not in cols:
            op.add_column("notification_logs", sa.Column("error_message", sa.String(length=2000), nullable=True))

        # Backfill company_id from instance -> item -> company
        if "company_id" not in cols:
            op.execute(
                """
                UPDATE notification_logs nl
                SET company_id = ci.company_id
                FROM compliance_instances inst
                JOIN compliance_items ci ON ci.id = inst.compliance_item_id
                WHERE nl.compliance_instance_id = inst.id
                """
            )

        # Backfill recipient_user_id from recipient_email when possible
        if "recipient_user_id" not in cols:
            op.execute(
                """
                UPDATE notification_logs nl
                SET recipient_user_id = u.id
                FROM users u
                WHERE lower(u.email) = lower(nl.recipient_email)
                """
            )

        # Backfill status for legacy rows
        if "status" not in cols:
            op.execute(
                """
                UPDATE notification_logs
                SET status = CASE WHEN sent_at IS NOT NULL THEN 'sent' ELSE NULL END
                """
            )
        return

    # Fresh install: create a legacy-compatible table (keeps the original unique constraint).
    op.create_table(
        "notification_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("compliance_instance_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("recipient_email", sa.String(length=320), nullable=False),
        sa.Column("notification_type", sa.String(length=40), nullable=False),
        sa.Column("provider", sa.String(length=60), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("recipient_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=True),
        sa.Column("error_message", sa.String(length=2000), nullable=True),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.ForeignKeyConstraint(["compliance_instance_id"], ["compliance_instances.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.UniqueConstraint(
            "compliance_instance_id",
            "recipient_email",
            "notification_type",
            name="uq_notification_logs_instance_recipient_type",
        ),
    )
    op.create_index(op.f("ix_notification_logs_compliance_instance_id"), "notification_logs", ["compliance_instance_id"])
    op.create_index(op.f("ix_notification_logs_recipient_email"), "notification_logs", ["recipient_email"])
    op.create_index(op.f("ix_notification_logs_notification_type"), "notification_logs", ["notification_type"])
    op.create_index(op.f("ix_notification_logs_company_id"), "notification_logs", ["company_id"])
    op.create_index(op.f("ix_notification_logs_recipient_user_id"), "notification_logs", ["recipient_user_id"])
    op.create_index(op.f("ix_notification_logs_status"), "notification_logs", ["status"])


def downgrade() -> None:
    # Best-effort rollback: drop added columns if the legacy table existed.
    bind = op.get_bind()
    insp = inspect(bind)
    if not insp.has_table("notification_logs"):
        return
    cols = {c["name"] for c in insp.get_columns("notification_logs")}
    if "status" in cols:
        try:
            op.drop_index(op.f("ix_notification_logs_status"), table_name="notification_logs")
        except Exception:
            pass
        op.drop_column("notification_logs", "status")
    if "recipient_user_id" in cols:
        try:
            op.drop_index(op.f("ix_notification_logs_recipient_user_id"), table_name="notification_logs")
        except Exception:
            pass
        op.drop_column("notification_logs", "recipient_user_id")
    if "company_id" in cols:
        try:
            op.drop_index(op.f("ix_notification_logs_company_id"), table_name="notification_logs")
        except Exception:
            pass
        op.drop_column("notification_logs", "company_id")
    if "metadata_json" in cols:
        op.drop_column("notification_logs", "metadata_json")
    if "error_message" in cols:
        op.drop_column("notification_logs", "error_message")

