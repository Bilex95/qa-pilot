"""API-183, API-184, API-188 and the owner rules: deactivate, reactivate and transfer ownership (REQ-102, REQ-103, D-162).
Happy, invalid, unauthorized, forbidden and cross tenant for each endpoint, plus the rules behind them."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.db import utcnow
from app.core.permissions import Role
from app.core.security import new_opaque_token, token_hash
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.orgs.infrastructure.models import Invitation, Membership
from conftest import PASSWORD, add_custom_member, add_member, auth, make_org, make_user

ALL_BUT_ADMIN = [r for r in Role if r != Role.ORG_ADMIN]


def url(tenant, path: str = "") -> str:  # type: ignore[no-untyped-def]
    return f"/api/v1/orgs/{tenant.org.id}{path}"


def code(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["code"]


def own(db, world):  # type: ignore[no-untyped-def]
    """The Org Admin of workspace A is its owner, and a second Org Admin exists. Returns (owner, second admin, second membership)."""
    owner = world.a.users[Role.ORG_ADMIN]
    world.a.org.owner_id = owner.id
    second = make_user(db, name="Second Admin")
    second_m = add_member(db, world.a.org, second, Role.ORG_ADMIN)
    db.flush()
    return owner, second, second_m


def events(db, world, action: str):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AuditEvent).where(AuditEvent.org_id == world.a.org.id, AuditEvent.action == action)))


def deactivate(client, world, role: Role = Role.DEVELOPER, who: str = "org_admin"):  # type: ignore[no-untyped-def]
    return client.post(url(world.a, f"/members/{world.a.memberships[role].id}/deactivate"), headers=world.a.h(who))


# API-183 deactivate ------------------------------------------------------------------------------------------------------------------

def test_deactivating_ends_access_on_the_next_request_and_is_audited(db, client, world) -> None:
    person = world.a.users[Role.DEVELOPER]
    token_headers = auth(person)  # an access token that is still valid for 15 minutes
    assert client.get(url(world.a), headers=token_headers).status_code == 200
    r = deactivate(client, world)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "deactivated" and r.json()["role"] == "developer" and r.json()["deactivated_at"]
    for path in ("", "/members", "/projects", "/roles"):
        again = client.get(url(world.a, path), headers=token_headers)
        assert again.status_code == 403 and code(again) == "member_deactivated", path
    [event] = events(db, world, "member.deactivated")
    assert event.entity_type == "membership" and event.data == {"user_id": str(person.id), "role": "developer"}


def test_deactivating_revokes_the_refresh_tokens(db, client, world) -> None:
    person = world.a.users[Role.QA_ENGINEER]
    login = client.post("/api/v1/auth/login", json={"email": person.email, "password": PASSWORD})
    assert login.status_code == 200, login.text
    refresh = login.json()["refresh_token"]
    assert deactivate(client, world, Role.QA_ENGINEER).status_code == 200
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert r.status_code == 401 and code(r) == "invalid_refresh_token"
    # The account itself still works: the person can sign in again (other workspaces may be open to them)
    assert client.post("/api/v1/auth/login", json={"email": person.email, "password": PASSWORD}).status_code == 200


def test_a_deactivated_person_is_listed_but_not_offered_and_keeps_their_name(db, client, world) -> None:
    person = world.a.users[Role.QA_LEAD]
    assert deactivate(client, world, Role.QA_LEAD).status_code == 200
    h = world.a.h("org_admin")
    active = client.get(url(world.a, "/members?page_size=100"), headers=h).json()
    assert str(person.id) not in {i["user"]["id"] for i in active["items"]}
    shown = client.get(url(world.a, "/members?page_size=100&status=all"), headers=h).json()["items"]
    [row] = [i for i in shown if i["user"]["id"] == str(person.id)]
    assert row["status"] == "deactivated" and row["user"]["full_name"] == person.full_name and row["role"] == "qa_lead"
    only = client.get(url(world.a, "/members?page_size=100&status=deactivated"), headers=h).json()
    assert [i["user"]["id"] for i in only["items"]] == [str(person.id)]
    # Not an assignee option for anyone: the people everyone may list (member.list_basic) are the active ones
    basic = client.get(url(world.a, "/members?page_size=100&status=all"), headers=world.a.h("developer")).json()
    assert str(person.id) not in {i["user"]["id"] for i in basic["items"]}


def test_only_people_who_read_the_full_list_see_deactivated_rows(db, client, world) -> None:
    assert deactivate(client, world, Role.VIEWER).status_code == 200
    mine = client.get(url(world.a, "/members?page_size=100&status=deactivated"), headers=world.a.h("developer"))
    # Without member.list the status filter is ignored: the answer is the active people, never the deactivated one
    assert mine.status_code == 200 and mine.json()["items"]
    assert all(i["status"] == "active" for i in mine.json()["items"])


def test_the_last_active_org_admin_cannot_be_deactivated(db, client, world) -> None:
    helper = make_user(db)
    add_custom_member(db, world.a.org, helper, ["org.read", "member.deactivate"])  # may deactivate, is not an Org Admin
    r = client.post(url(world.a, f"/members/{world.a.memberships[Role.ORG_ADMIN].id}/deactivate"), headers=auth(helper))
    assert r.status_code == 409 and code(r) == "last_admin"
    assert db.get(Membership, world.a.memberships[Role.ORG_ADMIN].id).status == "active"


def test_a_deactivated_admin_does_not_count_as_an_admin(db, client, world) -> None:
    _owner, _second, second_m = own(db, world)
    helper = make_user(db)
    add_custom_member(db, world.a.org, helper, ["org.read", "member.deactivate"])
    world.a.org.owner_id = None  # no owner rule here, only the admin count
    world.a.org.created_by_id = None
    assert client.post(url(world.a, f"/members/{second_m.id}/deactivate"), headers=auth(helper)).status_code == 200
    r = client.post(url(world.a, f"/members/{world.a.memberships[Role.ORG_ADMIN].id}/deactivate"), headers=auth(helper))
    assert r.status_code == 409 and code(r) == "last_admin"


def test_you_cannot_deactivate_yourself(db, client, world) -> None:
    _owner, second, second_m = own(db, world)
    r = client.post(url(world.a, f"/members/{second_m.id}/deactivate"), headers=auth(second))
    assert r.status_code == 409 and code(r) == "own_account"


def test_deactivating_twice_is_a_conflict(client, world) -> None:
    assert deactivate(client, world).status_code == 200
    r = deactivate(client, world)
    assert r.status_code == 409 and code(r) == "already_deactivated"


def test_the_owner_cannot_be_deactivated_demoted_or_removed(db, client, world) -> None:
    owner, second, second_m = own(db, world)
    owner_m = world.a.memberships[Role.ORG_ADMIN]
    h = auth(second)
    r = client.post(url(world.a, f"/members/{owner_m.id}/deactivate"), headers=h)
    assert r.status_code == 403 and code(r) == "owner_required"
    r = client.patch(url(world.a, f"/members/{owner_m.id}"), json={"role": "qa_lead"}, headers=h)
    assert r.status_code == 403 and code(r) == "owner_required"
    r = client.delete(url(world.a, f"/members/{owner_m.id}"), headers=h)
    assert r.status_code == 403 and code(r) == "owner_required"
    assert db.get(Membership, owner_m.id).status == "active" and db.get(Membership, owner_m.id).role == "org_admin"
    # An Org Admin who is not the owner can be handled as before
    assert client.patch(url(world.a, f"/members/{second_m.id}"), json={"role": "qa_lead"}, headers=auth(owner)).status_code == 200


def test_the_last_admin_rule_still_answers_first_for_a_sole_owner(client, world) -> None:
    world.a.org.owner_id = world.a.users[Role.ORG_ADMIN].id
    r = client.patch(url(world.a, f"/members/{world.a.memberships[Role.ORG_ADMIN].id}"), json={"role": "viewer"},
                     headers=world.a.h("org_admin"))
    assert r.status_code == 409 and code(r) == "last_admin"


def test_deactivate_invalid_unauthorized_and_cross_tenant(client, world) -> None:
    h = world.a.h("org_admin")
    assert client.post(url(world.a, "/members/not-an-id/deactivate"), headers=h).status_code == 422
    assert client.post(url(world.a, f"/members/{world.a.memberships[Role.VIEWER].id}/deactivate")).status_code == 401
    unknown = client.post(url(world.a, f"/members/{uuid.uuid4()}/deactivate"), headers=h)
    assert unknown.status_code == 404 and code(unknown) == "not_found"
    foreign = client.post(url(world.a, f"/members/{world.b.memberships[Role.VIEWER].id}/deactivate"), headers=h)
    assert foreign.status_code == 404  # a membership of another workspace looks like one that does not exist
    other_org = client.post(url(world.b, f"/members/{world.b.memberships[Role.VIEWER].id}/deactivate"), headers=h)
    assert other_org.status_code == 404 and code(other_org) == "org_not_found"
    assert world.b.memberships[Role.VIEWER].status == "active"


@pytest.mark.parametrize("who", ALL_BUT_ADMIN)
def test_every_other_built_in_role_is_forbidden_to_deactivate_and_reactivate(client, world, who) -> None:
    mid = world.a.memberships[Role.VIEWER].id
    for action in ("deactivate", "reactivate"):
        r = client.post(url(world.a, f"/members/{mid}/{action}"), headers=world.a.h(who))
        assert r.status_code == 403 and code(r) == "forbidden", (who, action)


def test_a_custom_role_without_the_key_is_forbidden(db, client, world) -> None:
    user = make_user(db)
    add_custom_member(db, world.a.org, user, ["org.read", "member.list"])
    for action in ("deactivate", "reactivate"):
        r = client.post(url(world.a, f"/members/{world.a.memberships[Role.VIEWER].id}/{action}"), headers=auth(user))
        assert r.status_code == 403, action


# API-184 reactivate ------------------------------------------------------------------------------------------------------------------

def test_reactivating_restores_the_same_role_and_access(db, client, world) -> None:
    person = world.a.users[Role.QA_ENGINEER]
    assert deactivate(client, world, Role.QA_ENGINEER).status_code == 200
    r = client.post(url(world.a, f"/members/{world.a.memberships[Role.QA_ENGINEER].id}/reactivate"), headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "active" and r.json()["role"] == "qa_engineer" and r.json()["deactivated_at"] is None
    assert client.get(url(world.a, "/projects"), headers=auth(person)).status_code == 200
    [event] = events(db, world, "member.reactivated")
    assert event.data == {"user_id": str(person.id), "role": "qa_engineer"}


def test_reactivating_a_custom_role_member_keeps_the_custom_role(db, client, world) -> None:
    user = make_user(db)
    m = add_custom_member(db, world.a.org, user, ["org.read", "bug.read"])
    role_id = m.role_id
    assert client.post(url(world.a, f"/members/{m.id}/deactivate"), headers=world.a.h("org_admin")).status_code == 200
    assert client.post(url(world.a, f"/members/{m.id}/reactivate"), headers=world.a.h("org_admin")).status_code == 200
    db.refresh(m)
    assert m.role == "custom" and m.role_id == role_id
    assert client.get(url(world.a), headers=auth(user)).status_code == 200


def test_reactivating_someone_who_is_active_is_a_conflict(client, world) -> None:
    r = client.post(url(world.a, f"/members/{world.a.memberships[Role.VIEWER].id}/reactivate"), headers=world.a.h("org_admin"))
    assert r.status_code == 409 and code(r) == "not_deactivated"


def test_reactivate_invalid_unauthorized_and_cross_tenant(client, world) -> None:
    h = world.a.h("org_admin")
    assert client.post(url(world.a, "/members/nope/reactivate"), headers=h).status_code == 422
    assert client.post(url(world.a, f"/members/{world.a.memberships[Role.VIEWER].id}/reactivate")).status_code == 401
    assert client.post(url(world.a, f"/members/{world.b.memberships[Role.VIEWER].id}/reactivate"), headers=h).status_code == 404
    other = client.post(url(world.b, f"/members/{world.b.memberships[Role.VIEWER].id}/reactivate"), headers=h)
    assert other.status_code == 404 and code(other) == "org_not_found"


def test_a_removed_person_is_gone_for_both_endpoints(client, world) -> None:
    mid = world.a.memberships[Role.VIEWER].id
    assert client.delete(url(world.a, f"/members/{mid}"), headers=world.a.h("org_admin")).status_code == 204
    for action in ("deactivate", "reactivate"):
        assert client.post(url(world.a, f"/members/{mid}/{action}"), headers=world.a.h("org_admin")).status_code == 404


def test_a_deactivated_person_can_be_removed(db, client, world) -> None:
    assert deactivate(client, world, Role.VIEWER).status_code == 200
    r = client.delete(url(world.a, f"/members/{world.a.memberships[Role.VIEWER].id}"), headers=world.a.h("org_admin"))
    assert r.status_code == 204
    assert db.get(Membership, world.a.memberships[Role.VIEWER].id).status == "removed"


def test_a_deactivated_person_cannot_come_back_through_an_invitation(db, client, world) -> None:
    person = world.a.users[Role.DEVELOPER]
    inv = client.post(url(world.a, "/invitations"), json={"email": "someone.else@example.test", "role": "viewer"},
                      headers=world.a.h("org_admin"))
    assert inv.status_code == 201
    assert deactivate(client, world).status_code == 200
    again = client.post(url(world.a, "/invitations"), json={"email": person.email, "role": "viewer"}, headers=world.a.h("org_admin"))
    assert again.status_code == 409 and code(again) == "member_deactivated"
    # A link made earlier for the same address does not reactivate them either
    raw = new_opaque_token()
    db.add(Invitation(org_id=world.a.org.id, email=person.email, role="viewer", token_hash=token_hash(raw),
                      expires_at=utcnow() + timedelta(days=1)))
    db.flush()
    r = client.post("/api/v1/invitations/accept", json={"token": raw}, headers=auth(person))
    assert r.status_code == 403 and code(r) == "member_deactivated"
    assert db.get(Membership, world.a.memberships[Role.DEVELOPER].id).status == "deactivated"


def test_me_lists_a_deactivated_workspace_without_permissions(db, client, world) -> None:
    person = world.a.users[Role.DEVELOPER]
    other = make_org(db, owner=person, name="Zed Second")
    assert deactivate(client, world).status_code == 200
    memberships = client.get("/api/v1/auth/me", headers=auth(person)).json()["memberships"]
    assert [m["status"] for m in memberships] == ["active", "deactivated"]  # active workspaces first
    assert memberships[0]["org"]["id"] == str(other.id)
    gone = memberships[1]
    assert gone["permissions"] == [] and gone["is_owner"] is False and gone["org"]["id"] == str(world.a.org.id)


def test_a_custom_role_held_by_a_deactivated_person_is_still_in_use(db, client, world) -> None:
    user = make_user(db)
    m = add_custom_member(db, world.a.org, user, ["org.read"])
    h = world.a.h("org_admin")
    assert client.post(url(world.a, f"/members/{m.id}/deactivate"), headers=h).status_code == 200
    r = client.delete(url(world.a, f"/roles/{m.role_id}"), headers=h)
    assert r.status_code == 409 and code(r) == "role_in_use"


# Roles by id (custom roles in the member list) -----------------------------------------------------------------------------------

def test_a_member_can_be_given_a_custom_role_by_id(db, client, world) -> None:
    h = world.a.h("org_admin")
    made = client.post(url(world.a, "/roles"), json={"name": "Release helper", "permission_keys": ["org.read", "bug.read"]}, headers=h)
    assert made.status_code == 201
    mid = world.a.memberships[Role.VIEWER].id
    r = client.patch(url(world.a, f"/members/{mid}"), json={"role_id": made.json()["id"]}, headers=h)
    assert r.status_code == 200 and r.json()["role"] == "custom"
    listed = client.get(url(world.a, "/members?page_size=100"), headers=h).json()["items"]
    row = next(i for i in listed if i["membership_id"] == str(mid))
    assert row["role"] == "custom" and row["role_id"] == made.json()["id"] and row["role_name"] == "Release helper"
    [event] = events(db, world, "member.role_changed")
    assert event.data["to"] == "custom" and event.data["to_role_id"] == made.json()["id"]
    back = client.patch(url(world.a, f"/members/{mid}"), json={"role": "viewer"}, headers=h)
    assert back.status_code == 200 and back.json()["role"] == "viewer"
    builtin = client.get(url(world.a, "/roles"), headers=h).json()
    developer_id = next(r_["id"] for r_ in builtin if r_["key"] == "developer")
    assert client.patch(url(world.a, f"/members/{mid}"), json={"role_id": developer_id}, headers=h).json()["role"] == "developer"


def test_role_or_role_id_not_both_and_not_neither_and_not_another_workspace(client, world) -> None:
    h = world.a.h("org_admin")
    mid = world.a.memberships[Role.VIEWER].id
    foreign = client.post(url(world.b, "/roles"), json={"name": "Theirs", "permission_keys": ["org.read"]}, headers=world.b.h("org_admin"))
    assert foreign.status_code == 201
    assert client.patch(url(world.a, f"/members/{mid}"), json={}, headers=h).status_code == 422
    both = {"role": "viewer", "role_id": str(uuid.uuid4())}
    assert client.patch(url(world.a, f"/members/{mid}"), json=both, headers=h).status_code == 422
    r = client.patch(url(world.a, f"/members/{mid}"), json={"role_id": foreign.json()["id"]}, headers=h)
    assert r.status_code == 422 and code(r) == "validation_error"


def test_demoting_an_admin_through_role_id_obeys_the_same_rules(client, db, world) -> None:
    owner, second, _second_m = own(db, world)
    builtin = client.get(url(world.a, "/roles"), headers=auth(owner)).json()
    viewer_id = next(r["id"] for r in builtin if r["key"] == "viewer")
    admin_url = url(world.a, f"/members/{world.a.memberships[Role.ORG_ADMIN].id}")
    r = client.patch(admin_url, json={"role_id": viewer_id}, headers=auth(second))
    assert r.status_code == 403 and code(r) == "owner_required"


# API-188 ownership transfer --------------------------------------------------------------------------------------------------------

def test_the_owner_transfers_the_workspace_and_stays_an_org_admin(db, client, world) -> None:
    owner, second, second_m = own(db, world)
    r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), "password": PASSWORD},
                    headers=auth(owner))
    assert r.status_code == 200, r.text
    assert r.json()["owner_id"] == str(second.id) and r.json()["id"] == str(world.a.org.id)
    db.refresh(world.a.org)
    assert world.a.org.owner_id == second.id
    assert world.a.memberships[Role.ORG_ADMIN].role == "org_admin" and world.a.memberships[Role.ORG_ADMIN].status == "active"
    [event] = events(db, world, "org.ownership_transferred")
    assert event.data == {"from_user_id": str(owner.id), "to_user_id": str(second.id)}
    assert PASSWORD not in str(event.data) and PASSWORD not in r.text
    me_new = client.get("/api/v1/auth/me", headers=auth(second)).json()["memberships"][0]
    me_old = client.get("/api/v1/auth/me", headers=auth(owner)).json()["memberships"][0]
    assert me_new["is_owner"] is True and me_old["is_owner"] is False
    # The old owner is an ordinary Org Admin now: the new owner is the protected one
    old_owner = url(world.a, f"/members/{world.a.memberships[Role.ORG_ADMIN].id}/deactivate")
    assert client.post(old_owner, headers=auth(second)).status_code == 200
    again = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), "password": PASSWORD},
                        headers=auth(owner))
    assert again.status_code in (403, 401)


def test_a_wrong_password_is_400_and_changes_nothing(db, client, world) -> None:
    owner, _second, second_m = own(db, world)
    r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), "password": "nope-nope-1"},
                    headers=auth(owner))
    assert r.status_code == 400 and code(r) == "wrong_password"
    assert world.a.org.owner_id == owner.id and not events(db, world, "org.ownership_transferred")
    assert "nope-nope-1" not in r.text


def test_the_target_must_be_an_active_org_admin_other_than_the_owner(db, client, world) -> None:
    owner, _second, second_m = own(db, world)
    h = auth(owner)
    body = {"password": PASSWORD}
    for target in (world.a.memberships[Role.QA_LEAD], world.a.memberships[Role.ORG_ADMIN]):
        r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(target.id), **body}, headers=h)
        assert r.status_code == 422 and code(r) == "validation_error", target.role
    assert client.post(url(world.a, f"/members/{second_m.id}/deactivate"), headers=h).status_code == 200
    r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), **body}, headers=h)
    assert r.status_code == 404  # a deactivated person is not an active member to hand the workspace to
    assert world.a.org.owner_id == owner.id


def test_an_admin_who_is_not_the_owner_cannot_transfer(db, client, world) -> None:
    owner, second, _second_m = own(db, world)
    r = client.post(url(world.a, "/ownership-transfer"),
                    json={"target_membership_id": str(world.a.memberships[Role.ORG_ADMIN].id), "password": PASSWORD}, headers=auth(second))
    assert r.status_code == 403 and code(r) == "owner_required"
    assert world.a.org.owner_id == owner.id


def test_a_workspace_without_an_owner_has_no_one_who_can_transfer(db, client, world) -> None:
    world.a.org.owner_id = None
    second = make_user(db)
    second_m = add_member(db, world.a.org, second, Role.ORG_ADMIN)
    r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), "password": PASSWORD},
                    headers=world.a.h("org_admin"))
    assert r.status_code == 403 and code(r) == "owner_required"


def test_transfer_invalid_unauthorized_and_cross_tenant(db, client, world) -> None:
    owner, _second, second_m = own(db, world)
    h = auth(owner)
    url_ = url(world.a, "/ownership-transfer")
    assert client.post(url_, json={"target_membership_id": str(second_m.id)}, headers=h).status_code == 422  # no password
    assert client.post(url_, json={"password": PASSWORD}, headers=h).status_code == 422
    assert client.post(url_, json={"target_membership_id": "nope", "password": PASSWORD}, headers=h).status_code == 422
    assert client.post(url_, json={"target_membership_id": str(second_m.id), "password": PASSWORD}).status_code == 401
    their_admin = str(world.b.memberships[Role.ORG_ADMIN].id)
    foreign = client.post(url_, json={"target_membership_id": their_admin, "password": PASSWORD}, headers=h)
    assert foreign.status_code == 404
    other = client.post(url(world.b, "/ownership-transfer"),
                        json={"target_membership_id": str(world.b.memberships[Role.ORG_ADMIN].id), "password": PASSWORD}, headers=h)
    assert other.status_code == 404 and code(other) == "org_not_found"
    assert world.b.org.owner_id is None


def test_the_second_factor_code_is_accepted_while_two_factor_does_not_exist(db, client, world) -> None:
    owner, _second, second_m = own(db, world)
    r = client.post(url(world.a, "/ownership-transfer"),
                    json={"target_membership_id": str(second_m.id), "password": PASSWORD, "code": "123456"}, headers=auth(owner))
    assert r.status_code == 200


@pytest.mark.parametrize("who", ALL_BUT_ADMIN)
def test_every_other_built_in_role_is_forbidden_to_transfer(db, client, world, who) -> None:
    _owner, _second, second_m = own(db, world)
    r = client.post(url(world.a, "/ownership-transfer"), json={"target_membership_id": str(second_m.id), "password": PASSWORD},
                    headers=world.a.h(who))
    assert r.status_code == 403 and code(r) == "forbidden"


def test_a_custom_role_cannot_hold_the_transfer_key(client, world) -> None:
    r = client.post(url(world.a, "/roles"), json={"name": "Greedy", "permission_keys": ["org.transfer_ownership"]},
                    headers=world.a.h("org_admin"))
    assert r.status_code == 422  # reserved key (D-161)
