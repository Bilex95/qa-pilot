"""AI proposals, the source and AI mark of audit events and the via of bug activity (I-32, REQ-079, REQ-080)

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-01 18:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0019'
down_revision: str | None = '0018'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('ai_proposals',
    sa.Column('org_id', sa.Uuid(), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('feature', sa.String(length=12), nullable=False),
    sa.Column('action_type', sa.String(length=24), nullable=False),
    sa.Column('payload', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('why', sa.String(length=240), server_default='', nullable=False),
    sa.Column('inputs_used', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('confidence', sa.String(length=6), server_default='low', nullable=False),
    sa.Column('status', sa.String(length=10), server_default='pending', nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('confirmed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('result_entity_type', sa.String(length=20), nullable=True),
    sa.Column('result_entity_id', sa.Uuid(), nullable=True),
    sa.Column('ai_usage_id', sa.Uuid(), nullable=True),
    sa.Column('failure_code', sa.String(length=40), nullable=True),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("action_type IN ('create_bug', 'change_bug_status', 'add_comment', 'generate_test_cases')",
                       name=op.f('ck_ai_proposals_action_type')),
    sa.CheckConstraint("feature IN ('ask', 'report', 'test_cases')", name=op.f('ck_ai_proposals_feature')),
    sa.CheckConstraint("status IN ('pending', 'confirmed', 'declined', 'expired', 'failed')", name=op.f('ck_ai_proposals_status')),
    sa.CheckConstraint("confidence IN ('low', 'medium', 'high')", name=op.f('ck_ai_proposals_confidence')),
    sa.ForeignKeyConstraint(['ai_usage_id'], ['ai_usage.id'], name=op.f('fk_ai_proposals_ai_usage_id_ai_usage'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_ai_proposals_org_id_organizations'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_ai_proposals_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_ai_proposals'))
    )
    op.create_index('ix_ai_proposals_user_status_expires', 'ai_proposals', ['org_id', 'user_id', 'status', 'expires_at'], unique=False)
    op.create_index('ix_ai_proposals_created', 'ai_proposals', ['created_at'], unique=False)

    op.add_column('audit_events', sa.Column('source', sa.String(length=12), server_default='ui', nullable=False))
    op.add_column('audit_events', sa.Column('ai_assisted', sa.Boolean(), server_default='false', nullable=False))
    op.add_column('audit_events', sa.Column('api_key_prefix', sa.String(length=12), nullable=True))
    op.add_column('audit_events', sa.Column('tool_name', sa.String(length=60), nullable=True))
    op.create_check_constraint(op.f('ck_audit_events_source'), 'audit_events',
                               "source IN ('ui', 'api_key', 'mcp', 'integration', 'system')")
    op.create_index('ix_audit_events_org_source_created', 'audit_events', ['org_id', 'source', sa.literal_column('created_at DESC')],
                    unique=False)
    op.create_index('ix_audit_events_org_ai_created', 'audit_events', ['org_id', 'ai_assisted', sa.literal_column('created_at DESC')],
                    unique=False)
    op.create_index('ix_audit_events_org_actor_created', 'audit_events', ['org_id', 'actor_id', sa.literal_column('created_at DESC')],
                    unique=False)

    op.add_column('bug_activity', sa.Column('via', sa.String(length=12), server_default='ui', nullable=False))
    op.add_column('bug_activity', sa.Column('actor_label', sa.String(length=60), nullable=True))
    op.add_column('bug_activity', sa.Column('proposal_id', sa.Uuid(), nullable=True))
    op.create_check_constraint(op.f('ck_bug_activity_via'), 'bug_activity',
                               "via IN ('ui', 'ai', 'mcp', 'api_key', 'integration', 'system')")


def downgrade() -> None:
    op.drop_constraint(op.f('ck_bug_activity_via'), 'bug_activity', type_='check')
    op.drop_column('bug_activity', 'proposal_id')
    op.drop_column('bug_activity', 'actor_label')
    op.drop_column('bug_activity', 'via')
    op.drop_index('ix_audit_events_org_actor_created', table_name='audit_events')
    op.drop_index('ix_audit_events_org_ai_created', table_name='audit_events')
    op.drop_index('ix_audit_events_org_source_created', table_name='audit_events')
    op.drop_constraint(op.f('ck_audit_events_source'), 'audit_events', type_='check')
    op.drop_column('audit_events', 'tool_name')
    op.drop_column('audit_events', 'api_key_prefix')
    op.drop_column('audit_events', 'ai_assisted')
    op.drop_column('audit_events', 'source')
    op.drop_index('ix_ai_proposals_created', table_name='ai_proposals')
    op.drop_index('ix_ai_proposals_user_status_expires', table_name='ai_proposals')
    op.drop_table('ai_proposals')
