"""Shim migration: preserve existing DB revision.

This project previously ran with a `0002_notification_logs` revision in the database.
If the migration file is missing, Alembic cannot locate the current revision and will
refuse to upgrade/downgrade.

This file is intentionally a no-op so environments that already have this revision
can continue to migrate forward.

Revision ID: 0002_notification_logs
Revises: 0001_initial
Create Date: 2026-04-26
"""

from __future__ import annotations

revision = "0002_notification_logs"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # No-op shim.
    pass


def downgrade() -> None:
    # No-op shim.
    pass

