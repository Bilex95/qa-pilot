"""workspace AI settings (own provider key) and the source of each AI call (I-33, REQ-088 to REQ-092)

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-01 14:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0018'
down_revision: str | None = '0017'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('workspace_ai_settings',
    sa.Column('org_id', sa.Uuid(), nullable=False),
    sa.Column('mode', sa.String(length=10), server_default='default', nullable=False),
    sa.Column('provider', sa.String(length=20), nullable=True),
    sa.Column('model', sa.String(length=80), nullable=True),
    sa.Column('base_url', sa.String(length=300), nullable=True),
    sa.Column('key_enc', sa.LargeBinary(), nullable=True),
    sa.Column('key_last4', sa.String(length=4), nullable=True),
    sa.Column('last_test_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('last_test_status', sa.String(length=16), nullable=True),
    sa.Column('health_status', sa.String(length=10), nullable=True),
    sa.Column('health_detail_code', sa.String(length=24), nullable=True),
    sa.Column('health_changed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("mode IN ('default', 'own_key')", name=op.f('ck_workspace_ai_settings_mode')),
    sa.CheckConstraint("provider IS NULL OR provider IN ('anthropic', 'openai', 'gemini', 'openai_compatible')",
                       name=op.f('ck_workspace_ai_settings_provider')),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_workspace_ai_settings_org_id_organizations'),
                            ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_workspace_ai_settings')),
    sa.UniqueConstraint('org_id', name=op.f('uq_workspace_ai_settings_org_id'))
    )
    op.add_column('ai_usage', sa.Column('source', sa.String(length=10), server_default='default', nullable=False))
    op.create_check_constraint(op.f('ck_ai_usage_source'), 'ai_usage', "source IN ('default', 'own_key')")


def downgrade() -> None:
    op.drop_constraint(op.f('ck_ai_usage_source'), 'ai_usage', type_='check')
    op.drop_column('ai_usage', 'source')
    op.drop_table('workspace_ai_settings')
