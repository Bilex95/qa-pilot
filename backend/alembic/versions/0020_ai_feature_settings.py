"""AI feature switches and limits, instructions, tone and language, provider health and the daily counter (I-34, REQ-082, REQ-093 to REQ-095)

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-01 21:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0020'
down_revision: str | None = '0019'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FEATURES = "'bug_writer', 'explain_log', 'triage', 'duplicates', 'test_cases', 'release_summary', 'ask'"


def upgrade() -> None:
    op.create_table('ai_feature_settings',
    sa.Column('org_id', sa.Uuid(), nullable=False),
    sa.Column('feature', sa.String(length=20), nullable=False),
    sa.Column('enabled', sa.Boolean(), server_default='true', nullable=False),
    sa.Column('daily_limit', sa.Integer(), nullable=True),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint(f"feature IN ({FEATURES}, 'report')", name=op.f('ck_ai_feature_settings_feature')),
    sa.CheckConstraint('daily_limit IS NULL OR daily_limit >= 0', name=op.f('ck_ai_feature_settings_daily_limit')),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_ai_feature_settings_org_id_organizations'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_ai_feature_settings')),
    sa.UniqueConstraint('org_id', 'feature', name='uq_ai_feature_settings_org_feature')
    )
    op.create_table('user_ai_instructions',
    sa.Column('org_id', sa.Uuid(), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('text', sa.String(length=1000), nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_user_ai_instructions_org_id_organizations'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_ai_instructions_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_user_ai_instructions')),
    sa.UniqueConstraint('org_id', 'user_id', name='uq_user_ai_instructions_org_user')
    )
    op.create_table('ai_daily_counters',
    sa.Column('org_id', sa.Uuid(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('feature', sa.String(length=20), nullable=False),
    sa.Column('calls', sa.Integer(), server_default='0', nullable=False),
    sa.Column('ok_calls', sa.Integer(), server_default='0', nullable=False),
    sa.Column('input_tokens', sa.Integer(), server_default='0', nullable=False),
    sa.Column('output_tokens', sa.Integer(), server_default='0', nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint(f"feature IN ({FEATURES})", name=op.f('ck_ai_daily_counters_feature')),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_ai_daily_counters_org_id_organizations'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_ai_daily_counters')),
    sa.UniqueConstraint('org_id', 'day', 'feature', name='uq_ai_daily_counters_org_day_feature')
    )
    op.add_column('workspace_ai_settings', sa.Column('health_provider', sa.String(length=20), nullable=True))
    op.add_column('workspace_ai_settings', sa.Column('workspace_instruction', sa.String(length=1000), nullable=True))
    op.add_column('workspace_ai_settings', sa.Column('instruction_by', sa.Uuid(), nullable=True))
    op.add_column('workspace_ai_settings', sa.Column('instruction_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('workspace_ai_settings', sa.Column('tone', sa.String(length=10), server_default='neutral', nullable=False))
    op.add_column('workspace_ai_settings', sa.Column('output_language', sa.String(length=20), server_default='English', nullable=False))
    op.create_foreign_key(op.f('fk_workspace_ai_settings_instruction_by_users'), 'workspace_ai_settings', 'users', ['instruction_by'], ['id'],
                          ondelete='SET NULL')


def downgrade() -> None:
    op.drop_constraint(op.f('fk_workspace_ai_settings_instruction_by_users'), 'workspace_ai_settings', type_='foreignkey')
    for column in ('output_language', 'tone', 'instruction_at', 'instruction_by', 'workspace_instruction', 'health_provider'):
        op.drop_column('workspace_ai_settings', column)
    op.drop_table('ai_daily_counters')
    op.drop_table('user_ai_instructions')
    op.drop_table('ai_feature_settings')
