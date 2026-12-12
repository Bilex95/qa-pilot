"""API-179, API-181, API-182: create, change and delete custom roles, the creator limit (403 `role_exceeds_creator`) and the rules
behind them (REQ-100, REQ-101, D-161). Happy, invalid, unauthorized, forbidden and cross tenant for each endpoint."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.db import utcnow
from app.core.permissions import RESERVED, Role, builtin_keys
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.orgs.infrastructure.models import Invitation, Membership, OrgRole
from conftest import add_custom_member, auth, make_user

KEEPER = {"role.manage", "member.list", "org.read"}


def url(tenant, path: str = "/roles") -> str:  # type: ignore[no-untyped-def]
    return f"/api/v1/orgs/{tenant.org.id}{path}"


def make_role(client, world, name: str = "Release helper", keys: list[str] | None = None, who: str = "org_admin", **extra):  # type: ignore[no-untyped-def]
    r = client.post(url(world.a), json={"name": name, "permission_keys": keys if keys is not None else ["org.read", "bug.read"], **extra},
                    headers=world.a.h(who))
    assert r.status_code == 201, r.text
    return r.json()


def give(db, world, role_id: str, user=None):  # type: ignore[no-untyped-def]
    """A new member of workspace A who holds the role with this id."""
    user = user or make_user(db)
    db.add(Membership(org_id=world.a.org.id, user_id=user.id, role="custom", role_id=uuid.UUID(role_id), status="active"))
    db.flush()
    return user


def lead_with_role_manage(db, world):  # type: ignore[no-untyped-def]
    """A QA Lead's keys plus `role.manage`: the person of the REQ-101 test."""
    user = make_user(db)
    add_custom_member(db, world.a.org, user, set(builtin_keys(Role.QA_LEAD)) | {"role.manage"})
    return auth(user)


def events(db, world, action: str):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AuditEvent).where(AuditEvent.org_id == world.a.org.id, AuditEvent.action == action)))


# API-179 create ------------------------------------------------------------------------------------------------------------------

def test_an_org_admin_creates_a_role_and_it_is_audited(db, client, world) -> None:
    body = make_role(client, world, name="  Release helper ", keys=["bug.read", "org.read", "bug.read"], description="Ships releases")
    assert body["name"] == "Release helper" and body["description"] == "Ships releases" and body["is_builtin"] is False
    assert body["permission_keys"] == ["bug.read", "org.read"] and body["permission_count"] == 2 and body["member_count"] == 0
    assert body["key"].startswith("custom-") and body["copied_from_key"] is None
    [event] = events(db, world, "role.created")
    assert event.entity_type == "role" and str(event.entity_id) == body["id"] and event.data["permission_keys"] == ["bug.read", "org.read"]
    listed = client.get(url(world.a), headers=world.a.h("org_admin")).json()
    assert [r["name"] for r in listed][-1] == "Release helper"
    again = client.get(url(world.a, f"/roles/{body['id']}"), headers=world.a.h("qa_lead")).json()
    assert again["permission_keys"] == ["bug.read", "org.read"]


def test_a_role_can_start_from_a_built_in_role(client, world) -> None:
    r = client.post(url(world.a), json={"name": "Dev plus", "copied_from_key": "developer"}, headers=world.a.h("org_admin"))
    assert r.status_code == 201, r.text
    assert set(r.json()["permission_keys"]) == builtin_keys(Role.DEVELOPER) and r.json()["copied_from_key"] == "developer"
    sent = client.post(url(world.a), json={"name": "Dev small", "copied_from_key": "developer", "permission_keys": ["bug.read"]},
                       headers=world.a.h("org_admin")).json()
    assert sent["permission_keys"] == ["bug.read"] and sent["copied_from_key"] == "developer"


def test_a_role_with_no_keys_is_allowed(client, world) -> None:
    assert make_role(client, world, keys=[])["permission_count"] == 0


@pytest.mark.parametrize("body", [
    {}, {"name": "x"}, {"name": "x" * 41}, {"name": "   "}, {"name": "Fine name", "description": "d" * 201},
    {"name": "Fine name", "copied_from_key": "custom"}, {"name": "Fine name", "permission_keys": "bug.read"},
    {"name": "Fine name", "surprise": 1}, {"name": "Fine name", "permission_keys": ["bug.read"] * 301},
])
def test_create_validates_the_body(client, world, body) -> None:
    r = client.post(url(world.a), json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_unknown_keys_are_422_and_nothing_is_created(db, client, world) -> None:
    r = client.post(url(world.a), json={"name": "Odd", "permission_keys": ["bug.read", "nope.nothing"]}, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["details"][0]["loc"] == ["body", "permission_keys"]
    assert not events(db, world, "role.created")


@pytest.mark.parametrize("key", sorted(RESERVED))
def test_even_an_org_admin_cannot_put_a_reserved_key_in_a_role(client, world, key: str) -> None:
    r = client.post(url(world.a), json={"name": "Too much", "permission_keys": [key]}, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and key in r.json()["error"]["details"][0]["msg"]


@pytest.mark.parametrize("second", ["release helper", "RELEASE HELPER", "Viewer", "org admin", "QA Lead"])
def test_a_name_clash_is_422_whatever_the_case(client, world, second: str) -> None:
    make_role(client, world, name="Release helper")
    r = client.post(url(world.a), json={"name": second, "permission_keys": []}, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["details"][0]["loc"] == ["body", "name"]  # built in names count as taken too


def test_the_same_name_is_fine_in_another_workspace(client, world) -> None:
    make_role(client, world, name="Shared name")
    r = client.post(url(world.b), json={"name": "Shared name", "permission_keys": []}, headers=world.b.h("org_admin"))
    assert r.status_code == 201, r.text


def test_a_qa_lead_holder_of_role_manage_cannot_add_member_remove(db, client, world) -> None:
    """The test of REQ-101: the keys a person does not hold are refused, `member.remove` among them."""
    keeper = lead_with_role_manage(db, world)
    r = client.post(url(world.a), json={"name": "Sneaky", "permission_keys": ["bug.read", "member.remove"]}, headers=keeper)
    assert r.status_code == 403 and r.json()["error"]["code"] == "role_exceeds_creator"
    assert r.json()["error"]["details"]["keys"] == ["member.remove"]
    assert client.get(url(world.a), headers=keeper).json()[-1]["name"] != "Sneaky"
    assert not events(db, world, "role.created")


def test_a_creator_can_give_what_they_hold_and_not_more(db, client, world) -> None:
    user = make_user(db)
    add_custom_member(db, world.a.org, user, {"role.manage", "bug.read", "bug.create"})
    h = auth(user)
    ok = client.post(url(world.a), json={"name": "Reader", "permission_keys": ["bug.read", "bug.create", "role.manage"]}, headers=h)
    assert ok.status_code == 201, ok.text  # `role.manage` itself may be given by a holder
    no = client.post(url(world.a), json={"name": "Wider", "permission_keys": ["bug.read", "bug.delete", "audit.export"]}, headers=h)
    assert no.status_code == 403 and no.json()["error"]["details"]["keys"] == ["audit.export", "bug.delete"]


def test_role_manage_is_only_given_by_a_holder(db, client, world) -> None:
    lead = world.a.h("qa_lead")  # holds no `role.manage`: refused before any key is looked at
    assert client.post(url(world.a), json={"name": "Boss", "permission_keys": ["role.manage"]}, headers=lead).status_code == 403
    keeper = lead_with_role_manage(db, world)
    assert client.post(url(world.a), json={"name": "Boss", "permission_keys": ["role.manage"]}, headers=keeper).status_code == 201


def test_an_org_admin_may_grant_any_key_but_the_reserved_ones(client, world) -> None:
    every = sorted(k for k in builtin_keys(Role.ORG_ADMIN) if k not in RESERVED)
    body = make_role(client, world, name="Nearly admin", keys=every)
    assert body["permission_count"] == len(every)


# API-181 change ------------------------------------------------------------------------------------------------------------------

def test_changes_apply_on_the_next_request_and_are_audited(db, client, world) -> None:
    role = make_role(client, world, keys=["org.read", "bug.read"])
    member = auth(give(db, world, role["id"]))
    assert client.get(f"/api/v1/orgs/{world.a.org.id}/bugs", headers=member).status_code == 200
    assert client.get(url(world.a, "/roles"), headers=member).status_code == 403
    r = client.patch(url(world.a, f"/roles/{role['id']}"), json={"permission_keys": ["org.read", "member.list"], "name": "Role lister",
                                                                  "description": "Lists roles"}, headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["name"] == "Role lister" and body["description"] == "Lists roles" and body["permission_keys"] == ["member.list", "org.read"]
    assert body["member_count"] == 1
    assert client.get(f"/api/v1/orgs/{world.a.org.id}/bugs", headers=member).status_code == 403
    assert client.get(url(world.a, "/roles"), headers=member).status_code == 200
    [event] = events(db, world, "role.updated")
    assert event.data["added"] == ["member.list"] and event.data["removed"] == ["bug.read"]
    assert event.data["name"] == {"from": "Release helper", "to": "Role lister"}


def test_a_change_that_changes_nothing_writes_no_event(db, client, world) -> None:
    role = make_role(client, world)
    r = client.patch(url(world.a, f"/roles/{role['id']}"), json={"name": role["name"], "permission_keys": ["bug.read", "org.read"]},
                     headers=world.a.h("org_admin"))
    assert r.status_code == 200 and not events(db, world, "role.updated")


@pytest.mark.parametrize("body", [
    {}, {"name": "x"}, {"name": "y" * 41}, {"permission_keys": ["nope.nothing"]}, {"permission_keys": ["member.remove"]}, {"surprise": 1}])
def test_update_validates_the_body(client, world, body) -> None:
    role = make_role(client, world)
    r = client.patch(url(world.a, f"/roles/{role['id']}"), json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_renaming_into_another_roles_name_is_422_but_the_own_name_is_fine(client, world) -> None:
    first, second = make_role(client, world, name="First role"), make_role(client, world, name="Second role")
    h = world.a.h("org_admin")
    assert client.patch(url(world.a, f"/roles/{second['id']}"), json={"name": "first ROLE"}, headers=h).status_code == 422
    assert client.patch(url(world.a, f"/roles/{second['id']}"), json={"name": "SECOND role"}, headers=h).status_code == 200
    assert client.patch(url(world.a, f"/roles/{first['id']}"), json={"name": "Viewer"}, headers=h).status_code == 422


def test_the_creator_limit_applies_to_edits_too(db, client, world) -> None:
    keeper = lead_with_role_manage(db, world)
    wide = make_role(client, world, name="Wide role", keys=["org.read", "bug.read", "audit.export"])
    path = url(world.a, f"/roles/{wide['id']}")
    # adding a key the editor lacks, and taking away a key the editor lacks, are both refused
    add = client.patch(path, json={"permission_keys": ["org.read", "bug.read", "audit.export", "data.export"]}, headers=keeper)
    assert add.status_code == 403 and add.json()["error"]["code"] == "role_exceeds_creator"
    assert add.json()["error"]["details"]["keys"] == ["data.export"]
    drop = client.patch(path, json={"permission_keys": ["org.read", "bug.read"]}, headers=keeper)
    assert drop.status_code == 403 and drop.json()["error"]["details"]["keys"] == ["audit.export"]
    # a rename, and a change that leaves the keys the editor lacks as they are, are fine
    assert client.patch(path, json={"name": "Renamed wide"}, headers=keeper).status_code == 200
    keep = client.patch(path, json={"permission_keys": ["org.read", "bug.read", "audit.export", "bug.create"]}, headers=keeper)
    assert keep.status_code == 200 and "bug.create" in keep.json()["permission_keys"] and "audit.export" in keep.json()["permission_keys"]


def test_an_editor_cannot_widen_the_role_they_hold_themselves(db, client, world) -> None:
    user = make_user(db)
    add_custom_member(db, world.a.org, user, {"role.manage", "bug.read"})
    mine = db.scalar(select(Membership).where(Membership.user_id == user.id)).role_id
    wider = {"permission_keys": ["role.manage", "bug.read", "bug.delete"]}
    r = client.patch(url(world.a, f"/roles/{mine}"), json=wider, headers=auth(user))
    assert r.status_code == 403 and r.json()["error"]["code"] == "role_exceeds_creator"


@pytest.mark.parametrize("key", ["org_admin", "qa_lead", "qa_engineer", "developer", "viewer"])
def test_built_in_roles_cannot_be_changed_or_deleted(db, client, world, key: str) -> None:
    built = db.scalar(select(OrgRole).where(OrgRole.org_id == world.a.org.id, OrgRole.key == key))
    h = world.a.h("org_admin")
    patched = client.patch(url(world.a, f"/roles/{built.id}"), json={"name": "Renamed"}, headers=h)
    deleted = client.delete(url(world.a, f"/roles/{built.id}"), headers=h)
    for r in (patched, deleted):
        assert r.status_code == 409 and r.json()["error"]["code"] == "builtin_role_immutable"


# API-182 delete ------------------------------------------------------------------------------------------------------------------

def test_an_unused_role_is_deleted_and_audited(db, client, world) -> None:
    role = make_role(client, world)
    r = client.delete(url(world.a, f"/roles/{role['id']}"), headers=world.a.h("org_admin"))
    assert r.status_code == 204
    assert client.get(url(world.a, f"/roles/{role['id']}"), headers=world.a.h("org_admin")).status_code == 404
    [event] = events(db, world, "role.deleted")
    assert event.data["name"] == "Release helper" and event.data["permission_keys"] == ["bug.read", "org.read"]


def test_a_role_in_use_cannot_be_deleted_until_its_members_move(db, client, world) -> None:
    role = make_role(client, world)
    user = give(db, world, role["id"])
    path, h = url(world.a, f"/roles/{role['id']}"), world.a.h("org_admin")
    r = client.delete(path, headers=h)
    assert r.status_code == 409 and r.json()["error"]["code"] == "role_in_use" and r.json()["error"]["details"]["member_count"] == 1
    assert client.get(path, headers=h).status_code == 200
    member = db.scalar(select(Membership).where(Membership.user_id == user.id, Membership.org_id == world.a.org.id))
    assert client.patch(url(world.a, f"/members/{member.id}"), json={"role": "developer"}, headers=h).status_code == 200
    assert client.delete(path, headers=h).status_code == 204


def test_a_pending_invitation_holds_the_role_and_a_dead_one_does_not(db, client, world) -> None:
    role = make_role(client, world)
    inv = Invitation(org_id=world.a.org.id, email="later@example.test", role="custom", role_id=uuid.UUID(role["id"]),
                     token_hash=uuid.uuid4().hex + uuid.uuid4().hex[:32], expires_at=utcnow() + timedelta(days=3))
    db.add(inv)
    db.flush()
    path, h = url(world.a, f"/roles/{role['id']}"), world.a.h("org_admin")
    r = client.delete(path, headers=h)
    assert r.status_code == 409 and r.json()["error"]["details"] == {"member_count": 0, "invitation_count": 1}
    inv.revoked_at = utcnow()
    db.flush()
    assert client.delete(path, headers=h).status_code == 204
    db.refresh(inv)
    assert inv.role == "viewer"  # the dead invitation no longer points at a role that is gone


def test_a_removed_member_does_not_keep_a_role_alive(db, client, world) -> None:
    role = make_role(client, world)
    user = give(db, world, role["id"])
    member = db.scalar(select(Membership).where(Membership.user_id == user.id, Membership.org_id == world.a.org.id))
    member.status = "removed"
    db.flush()
    assert client.delete(url(world.a, f"/roles/{role['id']}"), headers=world.a.h("org_admin")).status_code == 204
    db.refresh(member)
    assert member.role == "viewer"


def test_a_custom_role_with_two_keys_does_exactly_those_two_things(db, client, world) -> None:
    role = make_role(client, world, keys=["org.read", "bug.read"])
    member = auth(give(db, world, role["id"]))
    base = f"/api/v1/orgs/{world.a.org.id}"
    assert client.get(base, headers=member).status_code == 200
    assert client.get(f"{base}/bugs", headers=member).status_code == 200
    refused = [("GET", "/projects", None), ("GET", "/members", None), ("POST", "/labels", {"name": "x", "color": "#336699"}),
               ("POST", "/projects", {"name": "P", "key": "PP"}), ("GET", "/audit-events", None), ("GET", "/roles", None)]
    for method, path, body in refused:
        r = client.request(method, f"{base}{path}", json=body, headers=member)
        assert r.status_code == 403, (method, path, r.text)


# Every endpoint: unauthorized, forbidden, cross tenant ---------------------------------------------------------------------------

def _calls(role_id: str) -> list[tuple[str, str, dict | None]]:
    return [("POST", "/roles", {"name": "Probe role", "permission_keys": []}), ("PATCH", f"/roles/{role_id}", {"name": "Probe renamed"}),
            ("DELETE", f"/roles/{role_id}", None)]


@pytest.mark.parametrize("index", [0, 1, 2])
def test_role_writes_need_a_token(client, world, index: int) -> None:
    method, path, body = _calls(str(uuid.uuid4()))[index]
    r = client.request(method, url(world.a, path), json=body)
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize("index", [0, 1, 2])
@pytest.mark.parametrize("who", ["qa_lead", "qa_engineer", "developer", "viewer", "custom_without_keys", "custom_with_other_keys"])
def test_role_writes_are_forbidden_without_role_manage(db, client, world, index: int, who: str) -> None:
    role = make_role(client, world)
    method, path, body = _calls(role["id"])[index]
    if who.startswith("custom"):
        user = make_user(db)
        add_custom_member(db, world.a.org, user, {"custom_without_keys": (), "custom_with_other_keys": ("member.list", "org.read")}[who])
        headers = auth(user)
    else:
        headers = world.a.h(who)
    r = client.request(method, url(world.a, path), json=body, headers=headers)
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden" and r.json()["error"]["details"]["action"] == "role.manage"
    assert client.get(url(world.a, f"/roles/{role['id']}"), headers=world.a.h("org_admin")).json()["name"] == role["name"]


@pytest.mark.parametrize("index", [0, 1, 2])
def test_role_writes_hide_other_workspaces(db, client, world, index: int) -> None:
    theirs = client.post(url(world.b), json={"name": "Their role", "permission_keys": []}, headers=world.b.h("org_admin")).json()
    method, path, body = _calls(theirs["id"])[index]
    # the workspace is not the caller's
    r = client.request(method, url(world.b, path), json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "org_not_found"
    # the role is not this workspace's
    if index:
        r = client.request(method, url(world.a, path), json=body, headers=world.a.h("org_admin"))
        assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"
        assert client.get(url(world.b, f"/roles/{theirs['id']}"), headers=world.b.h("org_admin")).json()["name"] == "Their role"


def test_a_role_id_that_is_not_an_id_is_422(client, world) -> None:
    for method, body in (("PATCH", {"name": "Fine name"}), ("DELETE", None)):
        r = client.request(method, url(world.a, "/roles/nope"), json=body, headers=world.a.h("org_admin"))
        assert r.status_code == 422
