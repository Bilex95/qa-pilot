"""The built in roles equal the matrix of PERSONAS_AND_ROLES.md (sections 3 and 7), in the catalogue and in the database, and the
parametrised settings harness that I-56 completes (REQ-098, REQ-099)."""

import importlib.util
import uuid
from pathlib import Path

import pytest
from sqlalchemy import select

from app.core.permissions import CATALOGUE, PERMISSIONS, RESERVED, Role
from app.modules.orgs.infrastructure.models import OrgRole, RolePermission
from conftest import add_custom_member, auth, make_user

# One line per row of the documented matrix: Org Admin, QA Lead, QA Engineer, Developer, Viewer
ALL, NOT_VIEWER, QA_UP, LEADS, ADMIN = "YYYYY", "YYYYN", "YYYNN", "YYNNN", "YNNNN"


def _keys(text: str) -> list[str]:
    return text.split()


MATRIX: dict[str, str] = {
    **dict.fromkeys(_keys("""org.read member.list_basic project.read bug.read comment.create comment.update comment.delete
        attachment.download saved_view.manage test.read release.read dashboard.read report.read report.export plan.read
        exploratory.read ai.ask_read
        ai.home.read ai.setup.read profile.manage_own mfa.manage_own session.manage_own appearance.manage_own notification.read_own
        notification.configure_own guide.read"""), ALL),
    **dict.fromkeys(_keys("""bug.create bug.update_fields bug.assign bug.transition attachment.upload attachment.delete attachment.annotate
        capture.create ci.import mcp.use ai.ask ai.proposal.create ai.proposal.confirm ai.bug_writer ai.explain_log ai.duplicates
        ai.instructions.personal"""), NOT_VIEWER),
    **dict.fromkeys(_keys("""bug.set_severity_priority suite.manage case.manage run.create run.execute run.complete run.bug_from_failure
        exploratory.manage requirement.link report.create_run report.edit_draft ai.triage ai.test_cases ai.report_draft
        case.flaky_mark bug.update_any bug.assign_any bug.transition_any bug.transition_qa"""), QA_UP),
    **dict.fromkeys(_keys("bug.transition_work"), "YYNYN"),
    **dict.fromkeys(_keys("""member.list invitation.list label.manage project.create project.update project.archive component.manage
        environment.manage bug.delete release.manage ai.release_summary ai.usage_read ai.instructions.workspace ai.data_sent.read
        settings.workflow.manage settings.fields.manage settings.sla.manage integration.read data.import report.create_release
        report.approve report.share report.schedule plan.manage milestone.manage requirement.manage sample.create
        case.flaky_clear bug.transition_lead attachment.delete_any"""), LEADS),
    **dict.fromkeys(_keys("""org.update_settings member.update_role member.remove member.reset_password invitation.create invitation.revoke
        audit.read ai.configure ai.provider.manage settings.general.update settings.security.manage settings.plan.read role.manage
        member.deactivate member.reset_mfa member.revoke_sessions system.health.read org.transfer_ownership audit.export
        integration.manage apikey.manage data.export data.delete_workspace smtp.manage comment.delete_any"""), ADMIN),
}


def _expected(role: Role) -> set[str]:
    column = list(Role).index(role)
    return {key for key, row in MATRIX.items() if row[column] == "Y"}


def test_catalogue_equals_the_documented_matrix() -> None:
    assert set(MATRIX) == set(PERMISSIONS)
    for role in Role:
        assert {k for k, roles in PERMISSIONS.items() if role in roles} == _expected(role), role
    assert all(k.description and k.area and "—" not in k.description for k in CATALOGUE.values())
    assert {"member.remove", "org.transfer_ownership", "data.delete_workspace"} == RESERVED


def _migration(name: str, file: str):  # type: ignore[no-untyped-def]
    spec = importlib.util.spec_from_file_location(name, Path(__file__).parents[4] / "alembic" / "versions" / file)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_migration_snapshot_equals_the_catalogue() -> None:
    """The frozen key sets of 0022 plus the keys 0024 added for the record rules (D-160) are the catalogue."""
    first, added = _migration("migration_0022", "0022_roles_permissions.py"), _migration("migration_0024", "0024_record_rule_keys.py")
    assert all(len(keys) == len(set(keys)) for keys in first.BUILTIN.values())
    assert all(not set(first.BUILTIN[r]) & set(added.ADDED[r]) for r in first.BUILTIN)
    assert {r: set(first.BUILTIN[r]) | set(added.ADDED[r]) for r in first.BUILTIN} == {str(r): _expected(r) for r in Role}


def test_a_new_workspace_gets_the_five_built_in_roles_with_their_keys(db, world) -> None:
    roles = db.scalars(select(OrgRole).where(OrgRole.org_id == world.a.org.id)).all()
    assert {r.key for r in roles} == {str(r) for r in Role} and all(r.is_builtin for r in roles)
    for row in roles:
        keys = set(db.scalars(select(RolePermission.permission_key).where(RolePermission.role_id == row.id)))
        assert keys == _expected(Role(row.key)), row.key


# Role matrix harness --------------------------------------------------------

ANY = str(uuid.uuid4())
# (method, path under the workspace, permission key, body)
SETTINGS_ENDPOINTS: list[tuple[str, str, str, dict | None]] = [
    ("GET", "", "org.read", None),
    ("PATCH", "", "org.update_settings", {"ai_daily_limit": 400}),
    ("GET", "/members", "member.list_basic", None),
    ("PATCH", f"/members/{ANY}", "member.update_role", {"role": "viewer"}),
    ("DELETE", f"/members/{ANY}", "member.remove", None),
    ("POST", f"/members/{ANY}/password-reset", "member.reset_password", None),
    ("POST", "/invitations", "invitation.create", {"email": "matrix@example.test", "role": "viewer"}),
    ("GET", "/invitations", "invitation.list", None),
    ("DELETE", f"/invitations/{ANY}", "invitation.revoke", None),
    ("GET", "/roles", "member.list", None),
    ("GET", f"/roles/{ANY}", "member.list", None),
    ("GET", "/permissions", "role.manage", None),
    ("GET", "/audit-events", "audit.read", None),
    ("GET", "/audit-events/actors", "audit.read", None),
    ("GET", "/audit-events/export", "audit.export", None),
    ("POST", "/labels", "label.manage", {"name": "matrix", "color": "#336699"}),
    ("DELETE", f"/labels/{ANY}", "label.manage", None),
    ("GET", "/ai/settings", "ai.configure", None),
    ("PATCH", "/ai/settings", "ai.configure", {}),
    ("GET", "/ai/health", "ai.configure", None),
    ("GET", "/ai/provider", "ai.provider.manage", None),
    ("DELETE", "/ai/provider", "ai.provider.manage", None),
    ("GET", "/ai/usage", "ai.usage_read", None),
    ("GET", "/ai/data-sent", "ai.data_sent.read", None),
    ("PUT", "/ai/instructions/workspace", "ai.instructions.workspace", {"text": "Be brief."}),
    ("GET", "/system/health", "system.health.read", None),
]


@pytest.mark.parametrize("who", [*[str(r) for r in Role], "custom_without_keys"])
@pytest.mark.parametrize(("method", "path", "key", "body"), SETTINGS_ENDPOINTS, ids=[f"{m} {p}" for m, p, _, _ in SETTINGS_ENDPOINTS])
def test_settings_endpoints_follow_the_keys(db, client, world, method: str, path: str, key: str, body, who: str) -> None:  # type: ignore[no-untyped-def]
    if who == "custom_without_keys":
        user = make_user(db)
        add_custom_member(db, world.a.org, user)
        headers, allowed = auth(user), False
    else:
        headers, allowed = world.a.h(who), Role(who) in PERMISSIONS[key]
    r = client.request(method, f"/api/v1/orgs/{world.a.org.id}{path}", json=body, headers=headers)
    if allowed:
        assert r.status_code not in (401, 403), r.text
    else:
        assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden", r.text
        assert r.json()["error"]["details"]["action"] == key
