"""how sure the assistant said it was, per AI call (I-35, REQ-085); why and inputs used are returned, never stored

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-02 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0021'
down_revision: str | None = '0020'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('ai_usage', sa.Column('confidence', sa.String(length=6), nullable=True))
    op.create_check_constraint(op.f('ck_ai_usage_confidence'), 'ai_usage', "confidence IS NULL OR confidence IN ('low', 'medium', 'high')")


def downgrade() -> None:
    op.drop_constraint(op.f('ck_ai_usage_confidence'), 'ai_usage', type_='check')
    op.drop_column('ai_usage', 'confidence')
