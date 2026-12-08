"""API-234 `GET /auth/me/preferences` and API-235 `PUT /auth/me/preferences` (I-27, REQ-064 to REQ-066, REQ-123).

The endpoints act on the caller's own row and have no organisation in the path, so the standard set reads: happy, defaults, partial
update, invalid 422, unauthorized 401, every built in role allowed (no 403 exists: the key is held by all five roles), only own data
(another person, in the same or another workspace, never sees or changes it) and the audit event."""

import pytest
from sqlalchemy import select

from app.core.permissions import PERMISSIONS, Role, can
from app.modules.audit.infrastructure.models import AuditEvent

URL = "/api/v1/auth/me/preferences"
DEFAULT = {"theme": None, "color_mode": "system", "density": "comfortable"}
ROLES = [r.value for r in Role]


def test_defaults_when_nothing_was_saved(client, world) -> None:
    r = client.get(URL, headers=world.a.h("qa_engineer"))
    assert r.status_code == 200 and r.json() == DEFAULT


def test_put_saves_and_get_restores(client, world) -> None:
    h = world.a.h("qa_lead")
    r = client.put(URL, json={"theme": "coral", "color_mode": "dark", "density": "compact"}, headers=h)
    assert r.status_code == 200 and r.json() == {"theme": "coral", "color_mode": "dark", "density": "compact"}
    assert client.get(URL, headers=h).json() == r.json()  # restored on the next sign in


def test_put_changes_only_the_fields_sent(client, world) -> None:
    h = world.a.h("developer")
    client.put(URL, json={"theme": "teal", "color_mode": "light"}, headers=h)
    r = client.put(URL, json={"density": "compact"}, headers=h)
    assert r.json() == {"theme": "teal", "color_mode": "light", "density": "compact"}
    assert client.put(URL, json={}, headers=h).json() == r.json()


def test_null_theme_returns_to_the_workspace_default(client, world) -> None:
    h = world.a.h("viewer")
    client.put(URL, json={"theme": "teal"}, headers=h)
    assert client.put(URL, json={"theme": None}, headers=h).json()["theme"] is None


@pytest.mark.parametrize("body", [
    {"theme": "purple"}, {"color_mode": "auto"}, {"density": "tight"}, {"color_mode": None}, {"density": None},
    {"theme": 5}, {"unknown": "x"},
])
def test_invalid_input_is_422_with_the_envelope(client, world, body) -> None:
    r = client.put(URL, json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"
    assert client.get(URL, headers=world.a.h("org_admin")).json() == DEFAULT  # nothing was saved


def test_no_token_is_401(client) -> None:
    assert client.get(URL).status_code == 401
    assert client.put(URL, json={"theme": "teal"}).status_code == 401


@pytest.mark.parametrize("role", ROLES)
def test_every_built_in_role_may_read_and_write(client, world, role) -> None:
    h = world.a.h(role)
    assert client.put(URL, json={"color_mode": "dark"}, headers=h).status_code == 200
    assert client.get(URL, headers=h).json()["color_mode"] == "dark"


def test_the_key_is_held_by_every_role() -> None:
    assert PERMISSIONS["appearance.manage_own"] == frozenset(Role)
    assert all(can(r, "appearance.manage_own") for r in Role)


def test_only_own_data_across_people_and_workspaces(client, world) -> None:
    mine, same_org, other_org = world.a.h("qa_lead"), world.a.h("viewer"), world.b.h("qa_lead")
    client.put(URL, json={"theme": "coral", "color_mode": "dark", "density": "compact"}, headers=mine)
    assert client.get(URL, headers=same_org).json() == DEFAULT
    assert client.get(URL, headers=other_org).json() == DEFAULT
    client.put(URL, json={"theme": "teal"}, headers=other_org)
    assert client.get(URL, headers=mine).json()["theme"] == "coral"  # the other person's write never touched mine


def test_the_choice_follows_the_person_into_every_workspace(client, db, world) -> None:
    """Platform data (D-105 style): one row per person, not per workspace."""
    from app.modules.auth.infrastructure.models import UserPreference

    client.put(URL, json={"theme": "teal"}, headers=world.a.h("qa_lead"))
    rows = db.scalars(select(UserPreference).where(UserPreference.user_id == world.a.users[Role.QA_LEAD].id)).all()
    assert len(rows) == 1


def test_a_change_is_audited_and_an_unchanged_save_is_not(client, db, world) -> None:
    h = world.a.h("qa_engineer")
    client.put(URL, json={"theme": "teal", "density": "compact"}, headers=h)
    events = db.scalars(select(AuditEvent).where(AuditEvent.action == "auth.preferences_updated",
                                                 AuditEvent.actor_id == world.a.users[Role.QA_ENGINEER].id)).all()
    assert len(events) == 1 and events[0].org_id == world.a.org.id
    assert events[0].data == {"theme": {"from": None, "to": "teal"}, "density": {"from": "comfortable", "to": "compact"}}
    client.put(URL, json={"theme": "teal"}, headers=h)  # same value again
    again = db.scalars(select(AuditEvent).where(AuditEvent.action == "auth.preferences_updated",
                                                AuditEvent.actor_id == world.a.users[Role.QA_ENGINEER].id)).all()
    assert len(again) == 1


def test_the_response_has_exactly_three_fields(client, world) -> None:
    assert set(client.get(URL, headers=world.a.h("org_admin")).json()) == {"theme", "color_mode", "density"}
