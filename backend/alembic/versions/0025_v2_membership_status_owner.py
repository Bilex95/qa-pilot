"""v2_membership_status_owner: deactivated members and the workspace owner (I-41, REQ-102, REQ-103)

A membership can be `deactivated` (kept, with the same role, turned off) and a workspace has one owner. The owner is backfilled with
the person who created the workspace while they are an active Org Admin, otherwise the longest standing active Org Admin.

Revision ID: 0025
Revises: 0024
Create Date: 2026-12-14 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0025'
down_revision: str | None = '0024'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_STATUS = "status in ('active','removed','deactivated')"
OLD_STATUS = "status in ('active','removed')"

BACKFILL = """
UPDATE organizations o SET owner_id = COALESCE(
  (SELECT m.user_id FROM memberships m WHERE m.org_id = o.id AND m.user_id = o.created_by_id
     AND m.status = 'active' AND m.role = 'org_admin'),
  (SELECT m.user_id FROM memberships m WHERE m.org_id = o.id AND m.status = 'active' AND m.role = 'org_admin'
     ORDER BY m.created_at, m.id LIMIT 1))
"""


def upgrade() -> None:
    op.add_column("memberships", sa.Column("deactivated_at", sa.DateTime(timezone=True), nullable=True))
    op.alter_column("memberships", "status", existing_type=sa.String(10), type_=sa.String(12), existing_nullable=False)
    op.drop_constraint(op.f('ck_memberships_status_valid'), 'memberships', type_='check')
    op.create_check_constraint(op.f('ck_memberships_status_valid'), 'memberships', NEW_STATUS)
    op.add_column("organizations", sa.Column("owner_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(op.f('fk_organizations_owner_id_users'), 'organizations', 'users', ['owner_id'], ['id'],
                          ondelete='SET NULL')
    op.execute(BACKFILL)


def downgrade() -> None:
    op.drop_constraint(op.f('fk_organizations_owner_id_users'), 'organizations', type_='foreignkey')
    op.drop_column("organizations", "owner_id")
    op.execute("UPDATE memberships SET status = 'removed' WHERE status = 'deactivated'")  # the old check has no such state
    op.drop_constraint(op.f('ck_memberships_status_valid'), 'memberships', type_='check')
    op.create_check_constraint(op.f('ck_memberships_status_valid'), 'memberships', OLD_STATUS)
    op.alter_column("memberships", "status", existing_type=sa.String(12), type_=sa.String(10), existing_nullable=False)
    op.drop_column("memberships", "deactivated_at")
