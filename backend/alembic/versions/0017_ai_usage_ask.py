"""ai usage: the feature `ask` (Ask QA Pilot, I-31)

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-01 10:00:00.000000
"""
from collections.abc import Sequence

from alembic import op

revision: str = '0017'
down_revision: str | None = '0016'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD = "feature IN ('bug_writer', 'explain_log', 'triage', 'duplicates', 'test_cases', 'release_summary')"
NEW = "feature IN ('bug_writer', 'explain_log', 'triage', 'duplicates', 'test_cases', 'release_summary', 'ask')"


def upgrade() -> None:
    op.drop_constraint(op.f('ck_ai_usage_feature'), 'ai_usage', type_='check')
    op.create_check_constraint(op.f('ck_ai_usage_feature'), 'ai_usage', NEW)


def downgrade() -> None:
    op.execute("DELETE FROM ai_usage WHERE feature = 'ask'")  # the older constraint cannot hold these rows (metadata only, D-018)
    op.drop_constraint(op.f('ck_ai_usage_feature'), 'ai_usage', type_='check')
    op.create_check_constraint(op.f('ck_ai_usage_feature'), 'ai_usage', OLD)
