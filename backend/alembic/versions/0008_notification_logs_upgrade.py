"""Upgrade legacy notification_logs for real notifications.

Revision ID: 0008_notification_logs_upgrade
Revises: 0007_notification_logs_real
Create Date: 2026-04-27
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect
from sqlalchemy.dialects import postgresql

revision = "0008_notification_logs_upgrade"
down_revision = "0007_notification_logs_real"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = inspect(bind)
    if not insp.has_table("notification_logs"):
        return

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
        op.execute(
            """
            UPDATE notification_logs nl
            SET company_id = ci.company_id
            FROM compliance_instances inst
            JOIN compliance_items ci ON ci.id = inst.compliance_item_id
            WHERE nl.compliance_instance_id = inst.id
            """
        )

    if "recipient_user_id" not in cols:
        op.add_column("notification_logs", sa.Column("recipient_user_id", postgresql.UUID(as_uuid=True), nullable=True))
        op.create_index(op.f("ix_notification_logs_recipient_user_id"), "notification_logs", ["recipient_user_id"])
        op.create_foreign_key(
            "notification_logs_recipient_user_id_fkey",
            "notification_logs",
            "users",
            ["recipient_user_id"],
            ["id"],
            ondelete="SET NULL",
        )
        op.execute(
            """
            UPDATE notification_logs nl
            SET recipient_user_id = u.id
            FROM users u
            WHERE lower(u.email) = lower(nl.recipient_email)
            """
        )

    if "status" not in cols:
        op.add_column("notification_logs", sa.Column("status", sa.String(length=20), nullable=True))
        op.create_index(op.f("ix_notification_logs_status"), "notification_logs", ["status"])
        op.execute(
            """
            UPDATE notification_logs
            SET status = CASE WHEN sent_at IS NOT NULL THEN 'sent' ELSE NULL END
            """
        )

    if "metadata_json" not in cols:
        op.add_column("notification_logs", sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), nullable=True))

    if "error_message" not in cols:
        op.add_column("notification_logs", sa.Column("error_message", sa.String(length=2000), nullable=True))


def downgrade() -> None:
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

