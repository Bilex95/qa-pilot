"""v2_org_settings: logo, accent, time zone, date format, language and plan on the workspace (I-39, REQ-104, REQ-113)

Revision ID: 0023
Revises: 0022
Create Date: 2026-12-12 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0023'
down_revision: str | None = '0022'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("organizations", sa.Column("logo_key", sa.String(64), nullable=True))
    op.add_column("organizations", sa.Column("logo_content_type", sa.String(20), nullable=True))
    op.add_column("organizations", sa.Column("accent_theme", sa.String(16), nullable=False, server_default="indigo"))
    op.add_column("organizations", sa.Column("time_zone", sa.String(64), nullable=False, server_default="UTC"))
    op.add_column("organizations", sa.Column("date_format", sa.String(20), nullable=False, server_default="dmy"))
    op.add_column("organizations", sa.Column("language", sa.String(8), nullable=False, server_default="en"))
    op.add_column("organizations", sa.Column("plan", sa.String(20), nullable=False, server_default="solo_flight"))


def downgrade() -> None:
    for column in ("plan", "language", "date_format", "time_zone", "accent_theme", "logo_content_type", "logo_key"):
        op.drop_column("organizations", column)
