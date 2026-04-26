"""Add platform admin support on users.

Revision ID: 0004_platform_admin
Revises: 0003_company_memberships
Create Date: 2026-04-26

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0004_platform_admin"
down_revision = "0003_company_memberships"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "is_platform_admin",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.create_index("ix_users_is_platform_admin", "users", ["is_platform_admin"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_users_is_platform_admin", table_name="users")
    op.drop_column("users", "is_platform_admin")

