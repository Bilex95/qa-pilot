"""Roles and permission keys: API-177, API-178, API-180, the API-014 fields and the rules behind them (REQ-099)."""

import uuid

import pytest
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError

from app.core.errors import Conflict
from app.core.permissions import PERMISSIONS, RESERVED, Role
from app.modules.orgs.application import roles
from app.modules.orgs.infrastructure.models import Invitation, Membership, OrgRole
from conftest import PASSWORD, add_custom_member, auth, make_user

BUILTIN_ORDER = [str(r) for r in Role]


def url(tenant, path: str = "/roles") -> str:  # type: ignore[no-untyped-def]
    return f"/api/v1/orgs/{tenant.org.id}{path}"


def role_row(db, tenant, key: str) -> OrgRole:  # type: ignore[no-untyped-def]
    return db.scalar(select(OrgRole).where(OrgRole.org_id == tenant.org.id, OrgRole.key == key))


@pytest.mark.parametrize("who", ["org_admin", "qa_lead"])
def test_list_roles(db, client, world, who: str) -> None:
    user = make_user(db)
    custom = add_custom_member(db, world.a.org, user, ["org.read", "bug.read"])
    r = client.get(url(world.a), headers=world.a.h(who))
    assert r.status_code == 200, r.text
    items = r.json()
    assert [i["key"] for i in items[:5]] == BUILTIN_ORDER and len(items) == 6
    assert all(i["is_builtin"] and i["member_count"] == 1 for i in items[:5])
    assert items[0]["name"] == "Org Admin"
    assert items[0]["permission_count"] == sum(Role.ORG_ADMIN in held for held in PERMISSIONS.values())
    assert items[5]["id"] == str(custom.role_id) and items[5]["permission_count"] == 2 and not items[5]["is_builtin"]


def test_get_role(db, client, world) -> None:
    viewer = role_row(db, world.a, "viewer")
    r = client.get(url(world.a, f"/roles/{viewer.id}"), headers=world.a.h("qa_lead"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["key"] == "viewer" and body["permission_keys"] == sorted(k for k, held in PERMISSIONS.items() if Role.VIEWER in held)
    assert body["permission_count"] == len(body["permission_keys"])


def test_permission_grid(client, world) -> None:
    r = client.get(url(world.a, "/permissions"), headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    rows = {row["key"]: row for row in r.json()}
    assert set(rows) == set(PERMISSIONS)
    assert {k for k, row in rows.items() if row["reserved"]} == RESERVED
    assert all(row["held_by_me"] for row in rows.values())  # an Org Admin holds every key
    assert rows["bug.create"]["area"] == "Bugs" and rows["bug.create"]["description"] == "Report bugs"


ROUTES = ["/roles", "/permissions", f"/roles/{uuid.uuid4()}"]


@pytest.mark.parametrize("path", ROUTES)
def test_role_routes_need_a_token(client, world, path: str) -> None:
    r = client.get(url(world.a, path))
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(("path", "who"), [
    *[("/roles", w) for w in ("qa_engineer", "developer", "viewer")],
    *[("/permissions", w) for w in ("qa_lead", "qa_engineer", "developer", "viewer")],
    *[(f"/roles/{uuid.uuid4()}", w) for w in ("qa_engineer", "developer", "viewer")],
])
def test_role_routes_are_forbidden_without_the_key(client, world, path: str, who: str) -> None:
    r = client.get(url(world.a, path), headers=world.a.h(who))
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


@pytest.mark.parametrize("path", ROUTES)
def test_role_routes_are_forbidden_for_a_custom_role_without_keys(db, client, world, path: str) -> None:
    user = make_user(db)
    add_custom_member(db, world.a.org, user)
    r = client.get(url(world.a, path), headers=auth(user))
    assert r.status_code == 403 and r.json()["error"]["details"]["role"] == "custom"


@pytest.mark.parametrize("path", ["/roles", "/permissions"])
def test_role_routes_hide_other_workspaces(client, world, path: str) -> None:
    r = client.get(url(world.b, path), headers=world.a.h("org_admin"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "org_not_found"


def test_a_role_of_another_workspace_is_not_found(db, client, world) -> None:
    foreign = role_row(db, world.b, "viewer")
    assert client.get(url(world.b, f"/roles/{foreign.id}"), headers=world.a.h("org_admin")).status_code == 404
    for role_id in (foreign.id, uuid.uuid4()):
        r = client.get(url(world.a, f"/roles/{role_id}"), headers=world.a.h("org_admin"))
        assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"


def test_a_role_id_that_is_not_an_id_is_invalid(client, world) -> None:
    r = client.get(url(world.a, "/roles/nope"), headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_me_returns_role_id_permissions_status_and_owner(db, client, world) -> None:
    world.a.org.created_by_id = world.a.users[Role.ORG_ADMIN].id
    db.flush()
    seen = {}
    for who in (Role.ORG_ADMIN, Role.VIEWER):
        r = client.get("/api/v1/auth/me", headers=world.a.h(who))
        assert r.status_code == 200, r.text
        [m] = r.json()["memberships"]
        assert m["role_id"] == str(world.a.memberships[who].role_id) and m["status"] == "active"
        assert m["permissions"] == sorted(k for k, held in PERMISSIONS.items() if who in held)
        seen[who] = m["is_owner"]
    assert seen == {Role.ORG_ADMIN: True, Role.VIEWER: False}


def test_a_custom_role_does_exactly_what_its_keys_say(db, client, world) -> None:
    user = make_user(db)
    add_custom_member(db, world.a.org, user, ["org.read", "member.list"])
    h = auth(user)
    assert client.get(url(world.a, ""), headers=h).json()["my_role"] == "custom"
    assert client.get(url(world.a, "/roles"), headers=h).status_code == 200
    assert client.get(url(world.a, "/permissions"), headers=h).status_code == 403
    [me] = client.get("/api/v1/auth/me", headers=h).json()["memberships"]
    assert me["role"] == "custom" and me["permissions"] == ["member.list", "org.read"] and me["is_owner"] is False
    members = client.get(url(world.a, "/members?page_size=100"), headers=world.a.h("org_admin"))
    assert members.status_code == 403 or "custom" in {i["role"] for i in members.json()["items"]}


def test_role_id_follows_the_role_everywhere(db, client, world) -> None:
    member = world.a.memberships[Role.VIEWER]
    r = client.patch(url(world.a, f"/members/{member.id}"), json={"role": "qa_engineer"}, headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    assert member.role_id == role_row(db, world.a, "qa_engineer").id
    made = client.post(url(world.a, "/invitations"), json={"email": "new@example.test", "role": "developer"},
                       headers=world.a.h("org_admin")).json()
    invite = db.get(Invitation, uuid.UUID(made["id"]))
    assert invite.role_id == role_row(db, world.a, "developer").id
    joiner = make_user(db, "new@example.test")
    login = client.post("/api/v1/auth/login", json={"email": joiner.email, "password": PASSWORD}).json()
    r = client.post("/api/v1/invitations/accept", json={"token": made["invite_url"].split("#")[1]},
                    headers={"Authorization": f"Bearer {login['access_token']}"})
    assert r.status_code == 200, r.text
    joined = db.scalar(select(Membership).where(Membership.org_id == world.a.org.id, Membership.user_id == joiner.id))
    assert joined.role_id == invite.role_id


def test_a_membership_cannot_point_at_another_workspaces_role(db, world) -> None:
    foreign = role_row(db, world.b, "org_admin")
    user = make_user(db)
    db.add(Membership(org_id=world.a.org.id, user_id=user.id, role="custom", role_id=foreign.id, status="active"))
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


def test_built_in_roles_cannot_be_changed_or_deleted(db, world) -> None:
    with pytest.raises(Conflict) as raised:
        roles.ensure_mutable(role_row(db, world.a, "qa_lead"))
    assert raised.value.code == "builtin_role_immutable" and raised.value.status_code == 409
    roles.ensure_mutable(OrgRole(org_id=world.a.org.id, key="x", name="x", is_builtin=False))


def test_permissions_are_read_once_per_request(db, client, world) -> None:
    statements: list[str] = []

    def spy(_conn, _cursor, statement, *_args) -> None:  # type: ignore[no-untyped-def]
        if "FROM role_permissions" in statement:
            statements.append(statement)

    bind = db.get_bind()
    event.listen(bind, "before_cursor_execute", spy)
    try:
        r = client.get(url(world.a, "/members"), headers=world.a.h("org_admin"))
    finally:
        event.remove(bind, "before_cursor_execute", spy)
    assert r.status_code == 200 and len(statements) == 1
