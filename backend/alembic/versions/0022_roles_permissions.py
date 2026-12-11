"""data driven permissions: roles and permission keys in the database, role_id on memberships and invitations (I-38, REQ-099)

Every workspace gets its five built in roles; every membership and invitation points at the one named by its v1 `role` text, which
stays and is kept in step (D-102). The key sets below are a frozen copy of the catalogue as it was when this migration was written
(a test compares them); a key added later needs its own data migration.

Revision ID: 0022
Revises: 0021
Create Date: 2026-12-11 09:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = '0022'
down_revision: str | None = '0021'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NAMES = {"org_admin": "Org Admin", "qa_lead": "QA Lead", "qa_engineer": "QA Engineer", "developer": "Developer", "viewer": "Viewer"}

# keys by the roles that hold them
EVERY_ROLE = """org.read member.list_basic project.read bug.read comment.create comment.update comment.delete attachment.download
saved_view.manage test.read plan.read exploratory.read release.read dashboard.read report.read report.export ai.ask_read ai.home.read
ai.setup.read profile.manage_own mfa.manage_own session.manage_own appearance.manage_own notification.read_own
notification.configure_own guide.read"""
ALL_BUT_VIEWER = """mcp.use ci.import capture.create bug.create bug.update_fields bug.assign bug.transition attachment.upload
attachment.delete attachment.annotate ai.ask ai.proposal.create ai.proposal.confirm ai.bug_writer ai.explain_log ai.duplicates
ai.instructions.personal"""
ADMIN_LEAD_QA = """bug.set_severity_priority suite.manage case.manage case.flaky_mark run.create run.execute run.complete
run.bug_from_failure exploratory.manage requirement.link report.create_run report.edit_draft ai.triage ai.test_cases
ai.report_draft"""
ADMIN_LEAD = """member.list invitation.list label.manage settings.workflow.manage settings.fields.manage settings.sla.manage
data.import integration.read project.create project.update project.archive component.manage environment.manage bug.delete
case.flaky_clear plan.manage milestone.manage requirement.manage release.manage report.create_release report.approve report.share
report.schedule ai.release_summary ai.instructions.workspace ai.data_sent.read ai.usage_read sample.create"""
ADMIN = """org.update_settings settings.general.update settings.security.manage settings.plan.read role.manage member.update_role
member.remove member.deactivate member.reset_password member.reset_mfa member.revoke_sessions invitation.create invitation.revoke
org.transfer_ownership audit.read audit.export system.health.read data.export data.delete_workspace smtp.manage integration.manage
apikey.manage ai.configure ai.provider.manage"""

BUILTIN: dict[str, list[str]] = {
    "org_admin": (EVERY_ROLE + " " + ALL_BUT_VIEWER + " " + ADMIN_LEAD_QA + " " + ADMIN_LEAD + " " + ADMIN).split(),
    "qa_lead": (EVERY_ROLE + " " + ALL_BUT_VIEWER + " " + ADMIN_LEAD_QA + " " + ADMIN_LEAD).split(),
    "qa_engineer": (EVERY_ROLE + " " + ALL_BUT_VIEWER + " " + ADMIN_LEAD_QA).split(),
    "developer": (EVERY_ROLE + " " + ALL_BUT_VIEWER).split(),
    "viewer": EVERY_ROLE.split(),
}

OLD_ROLES = "role in ('org_admin','qa_lead','qa_engineer','developer','viewer')"
NEW_ROLES = "role in ('org_admin','qa_lead','qa_engineer','developer','viewer','custom')"
HOLDERS = ("memberships", "invitations")


def upgrade() -> None:
    op.create_table(
        'roles',
        sa.Column('org_id', sa.Uuid(), nullable=False),
        sa.Column('key', sa.String(length=40), nullable=False),
        sa.Column('name', sa.String(length=40), nullable=False),
        sa.Column('description', sa.String(length=200), server_default='', nullable=False),
        sa.Column('is_builtin', sa.Boolean(), nullable=False),
        sa.Column('copied_from_key', sa.String(length=20), nullable=True),
        sa.Column('created_by_id', sa.Uuid(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['org_id'], ['organizations.id'], name=op.f('fk_roles_org_id_organizations'), ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], name=op.f('fk_roles_created_by_id_users'), ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_roles')),
        sa.UniqueConstraint('org_id', 'key', name='uq_roles_org_key'),
        sa.UniqueConstraint('org_id', 'id', name='uq_roles_org_id'),
    )
    op.create_index('uq_roles_org_lower_name', 'roles', ['org_id', sa.text('lower(name)')], unique=True)
    op.create_table(
        'role_permissions',
        sa.Column('role_id', sa.Uuid(), nullable=False),
        sa.Column('org_id', sa.Uuid(), nullable=False),
        sa.Column('permission_key', sa.String(length=60), nullable=False),
        sa.PrimaryKeyConstraint('role_id', 'permission_key', name='pk_role_permissions'),
        sa.ForeignKeyConstraint(['org_id', 'role_id'], ['roles.org_id', 'roles.id'], name='fk_role_permissions_org_role',
                                ondelete='CASCADE'),
    )
    op.create_index('ix_role_permissions_org_role', 'role_permissions', ['org_id', 'role_id'])

    # Backfill: five built in roles per existing workspace, then their keys
    seed = sa.text("INSERT INTO roles (id, org_id, key, name, description, is_builtin, created_at, updated_at) "
                   "SELECT gen_random_uuid(), o.id, :key, :name, '', true, now(), now() FROM organizations o")
    grant = sa.text("INSERT INTO role_permissions (role_id, org_id, permission_key) "
                    "SELECT r.id, r.org_id, k FROM roles r CROSS JOIN unnest(CAST(:keys AS text[])) AS k "
                    "WHERE r.key = :key AND r.is_builtin")
    for key, name in NAMES.items():
        op.execute(seed.bindparams(key=key, name=name))
        op.execute(grant.bindparams(key=key, keys=sorted(BUILTIN[key])))

    for table in HOLDERS:
        op.add_column(table, sa.Column('role_id', sa.Uuid(), nullable=True))
        op.execute(f"UPDATE {table} t SET role_id = r.id FROM roles r WHERE r.org_id = t.org_id AND r.key = t.role AND r.is_builtin")
        op.alter_column(table, 'role_id', nullable=False)
        op.create_foreign_key(f'fk_{table}_org_role', table, 'roles', ['org_id', 'role_id'], ['org_id', 'id'])
        op.drop_constraint(op.f(f'ck_{table}_role_valid'), table, type_='check')
        op.create_check_constraint(op.f(f'ck_{table}_role_valid'), table, NEW_ROLES)
    op.create_index('ix_memberships_org_role', 'memberships', ['org_id', 'role_id'])


def downgrade() -> None:
    op.drop_index('ix_memberships_org_role', table_name='memberships')
    for table in HOLDERS:
        # a custom role does not exist before this revision: its holders get the least role, never a wider one
        op.execute(f"UPDATE {table} SET role = 'viewer' WHERE role = 'custom'")
        op.drop_constraint(op.f(f'ck_{table}_role_valid'), table, type_='check')
        op.create_check_constraint(op.f(f'ck_{table}_role_valid'), table, OLD_ROLES)
        op.drop_constraint(f'fk_{table}_org_role', table, type_='foreignkey')
        op.drop_column(table, 'role_id')
    op.drop_index('ix_role_permissions_org_role', table_name='role_permissions')
    op.drop_table('role_permissions')
    op.drop_index('uq_roles_org_lower_name', table_name='roles')
    op.drop_table('roles')
