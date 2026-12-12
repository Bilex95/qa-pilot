"""permission keys for the record level rules, so no service tests a built in role name (I-40, BL-091, D-160)

A Developer's own bugs only, self assignment, the moves of the workflow and "delete anyone's comment or file" were decided by the
built in role name. Each is now a key, granted to the built in roles that had the behaviour, so they behave exactly as before and a
custom role with the same keys behaves the same. The key lists are a frozen copy (a test compares them with the catalogue).

Revision ID: 0024
Revises: 0023
Create Date: 2026-12-12 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0024'
down_revision: str | None = '0023'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ADDED: dict[str, list[str]] = {
    "org_admin": ["bug.update_any", "bug.assign_any", "bug.transition_any", "bug.transition_work", "bug.transition_qa",
                  "bug.transition_lead", "comment.delete_any", "attachment.delete_any"],
    "qa_lead": ["bug.update_any", "bug.assign_any", "bug.transition_any", "bug.transition_work", "bug.transition_qa",
                "bug.transition_lead", "attachment.delete_any"],
    "qa_engineer": ["bug.update_any", "bug.assign_any", "bug.transition_any", "bug.transition_qa"],
    "developer": ["bug.transition_work"],
    "viewer": [],
}


def upgrade() -> None:
    grant = sa.text("INSERT INTO role_permissions (role_id, org_id, permission_key) "
                    "SELECT r.id, r.org_id, k FROM roles r CROSS JOIN unnest(CAST(:keys AS text[])) AS k "
                    "WHERE r.key = :key AND r.is_builtin ON CONFLICT DO NOTHING")
    for key, keys in ADDED.items():
        if keys:
            op.execute(grant.bindparams(key=key, keys=sorted(keys)))


def downgrade() -> None:
    every = sorted({k for keys in ADDED.values() for k in keys})
    op.execute(sa.text("DELETE FROM role_permissions WHERE permission_key = ANY(CAST(:keys AS text[]))").bindparams(keys=every))
