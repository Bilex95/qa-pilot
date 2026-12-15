"""v2_audit_indexes: an index for the entity type filter of the audit log (I-45, REQ-111)

The source, AI and actor filters have their indexes since 0019; the entity type filter gets one now so a filtered, newest first page
stays under 300 ms at 50,000 events.

Revision ID: 0026
Revises: 0025
Create Date: 2026-12-15 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0026'
down_revision: str | None = '0025'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index('ix_audit_events_org_entity_created', 'audit_events', ['org_id', 'entity_type', sa.literal_column('created_at DESC')],
                    unique=False)


def downgrade() -> None:
    op.drop_index('ix_audit_events_org_entity_created', table_name='audit_events')
