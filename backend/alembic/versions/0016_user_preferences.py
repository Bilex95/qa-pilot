"""user preferences: theme, colour mode and density per person (I-27, REQ-064 to REQ-066)

Revision ID: 0016
Revises: 0015
Create Date: 2026-11-30 10:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0016'
down_revision: str | None = '0015'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('user_preferences',
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('theme', sa.String(length=16), nullable=True),
    sa.Column('color_mode', sa.String(length=8), server_default='system', nullable=False),
    sa.Column('density', sa.String(length=12), server_default='comfortable', nullable=False),
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("theme IS NULL OR theme IN ('indigo', 'teal', 'coral')", name=op.f('ck_user_preferences_theme')),
    sa.CheckConstraint("color_mode IN ('light', 'dark', 'system')", name=op.f('ck_user_preferences_color_mode')),
    sa.CheckConstraint("density IN ('comfortable', 'compact')", name=op.f('ck_user_preferences_density')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_preferences_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_user_preferences')),
    sa.UniqueConstraint('user_id', name=op.f('uq_user_preferences_user_id'))
    )


def downgrade() -> None:
    op.drop_table('user_preferences')
