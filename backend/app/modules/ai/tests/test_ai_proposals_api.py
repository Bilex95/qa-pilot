"""API-237 to API-242 (AI proposal cards, I-32): happy, invalid, unauthorized, forbidden and cross tenant for every endpoint, the rule that
nothing is written before the person confirms (and never after a decline or an expiry), the role check at confirm time, the AI assisted
mark on the audit event and the bug activity (REQ-079, REQ-080), and the chat making cards (API-236)."""

import json
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import func, select, update

from app.core.db import utcnow
from app.core.errors import Conflict
from app.core.permissions import Role
from app.modules.ai.application import service
from app.modules.ai.application.proposals import actions
from app.modules.ai.domain.rules import SlidingWindow
from app.modules.ai.infrastructure.models import AiProposal
from app.modules.ai.tests.test_ask_api import Scripted, answer_step, post, say
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.bugs.infrastructure.models import Bug, BugActivity, Comment
from app.modules.bugs.tests.test_bugs_api import make_bug, make_project
from app.modules.testing.infrastructure.models import TestCase
from app.modules.testing.tests.test_suites_api import make_suite

O = "/api/v1/orgs"
KEYS = {"id", "user_id", "feature", "action_type", "title", "payload", "why", "inputs_used", "confidence", "status", "expires_at",
        "confirmed_at", "result_entity_type", "result_entity_id", "ai_usage_id", "failure_code", "created_at"}
ROLES = [r.value for r in Role]


def code(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["code"]


@pytest.fixture()
def data(client, db, world):  # type: ignore[no-untyped-def]
    a = world.a
    project = make_project(client, a)
    bug = make_bug(client, a, project, title="Checkout button does nothing")
    suite = make_suite(client, a, project)
    return {"project": project, "bug": bug, "suite": suite}


def comment_payload(data, body="The retest passed on build 42."):  # type: ignore[no-untyped-def]
    return {"bug_id": data["bug"]["id"], "body": body}


def status_payload(data, to="triaged"):  # type: ignore[no-untyped-def]
    return {"bug_id": data["bug"]["id"], "to_status": to}


def bug_payload(data, title="Cart total ignores the discount"):  # type: ignore[no-untyped-def]
    return {"project_id": data["project"]["id"], "title": title, "description": "Found while testing codes.",
            "steps_to_reproduce": ["Add an item", "Apply SAVE10"], "expected_result": "10% off", "actual_result": "No change"}


def cases_payload(data, n=2):  # type: ignore[no-untyped-def]
    return {"suite_id": data["suite"]["id"], "cases": [
        {"title": f"Apply code {i}", "steps": [{"action": "Open the cart", "expected": "The cart is shown"}], "case_type": "negative"}
        for i in range(n)]}


def propose(client, tenant, action, payload, role="qa_engineer", **extra):  # type: ignore[no-untyped-def]
    return client.post(f"{O}/{tenant.org.id}/ai/proposals", json={"action_type": action, "payload": payload, **extra}, headers=tenant.h(role))


def card(client, tenant, action, payload, role="qa_engineer", **extra) -> dict:  # type: ignore[no-untyped-def]
    r = propose(client, tenant, action, payload, role, **extra)
    assert r.status_code == 201, r.text
    return r.json()


def url(tenant, pid, tail=""):  # type: ignore[no-untyped-def]
    return f"{O}/{tenant.org.id}/ai/proposals/{pid}{tail}"


def confirm(client, tenant, pid, role="qa_engineer"):  # type: ignore[no-untyped-def]
    return client.post(url(tenant, pid, "/confirm"), headers=tenant.h(role))


def written(db, tenant) -> dict[str, int]:  # type: ignore[no-untyped-def]
    """What a confirmed proposal could change: bugs, comments, activity entries and test cases of the workspace."""
    org = tenant.org.id

    def n(model, *where):  # type: ignore[no-untyped-def]
        return db.scalar(select(func.count()).select_from(model).where(model.org_id == org, *where)) or 0

    cases = db.scalar(select(func.count()).select_from(TestCase).where(TestCase.org_id == org)) or 0
    return {"bugs": n(Bug), "comments": n(Comment), "activity": n(BugActivity), "cases": cases}


def audit(db, tenant, action):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AuditEvent).where(AuditEvent.org_id == tenant.org.id, AuditEvent.action == action)
                           .order_by(AuditEvent.created_at, AuditEvent.id)))


def expire(db, pid) -> None:  # type: ignore[no-untyped-def]
    db.execute(update(AiProposal).where(AiProposal.id == uuid.UUID(pid)).values(expires_at=utcnow() - timedelta(minutes=1)))
    db.flush()


# API-237 create -----------------------------------------------------------------------------------------------------------------------

def test_a_card_has_the_exact_fields_and_expires_in_fifteen_minutes(client, db, world, data) -> None:
    before = written(db, world.a)
    r = propose(client, world.a, "add_comment", comment_payload(data), why="The retest passed.", inputs_used=["read_bug"], confidence="medium")
    assert r.status_code == 201, r.text
    got = r.json()
    assert set(got) == KEYS and got["status"] == "pending" and got["action_type"] == "add_comment" and got["feature"] == "ask"
    assert got["payload"] == comment_payload(data) and got["why"] == "The retest passed." and got["inputs_used"] == ["read_bug"]
    assert got["confidence"] == "medium" and got["user_id"] == str(world.a.users[Role.QA_ENGINEER].id)
    assert got["title"] == f"Add a comment to {data['bug']['key']}" and got["confirmed_at"] is None and got["result_entity_id"] is None
    assert written(db, world.a) == before  # nothing is written by making a card


@pytest.mark.parametrize(("action", "builder", "role", "feature", "title"), [
    ("create_bug", bug_payload, "qa_engineer", "ask", "Create bug: Cart total ignores the discount"),
    ("change_bug_status", status_payload, "qa_lead", "ask", "Move {key} to triaged"),
    ("add_comment", comment_payload, "developer", "ask", "Add a comment to {key}"),
    ("generate_test_cases", cases_payload, "qa_lead", "test_cases", "Add 2 generated test cases"),
])
def test_every_action_type_makes_a_card_and_writes_nothing(client, db, world, data, action, builder, role, feature, title) -> None:
    before = written(db, world.a)
    got = card(client, world.a, action, builder(data), role)
    assert got["feature"] == feature and got["title"] == title.format(key=data["bug"]["key"]) and got["status"] == "pending"
    assert written(db, world.a) == before
    assert audit(db, world.a, "ai.proposal_created")[-1].data["action_type"] == action


def test_the_ai_marks_cannot_be_sent_they_are_set_by_the_server(client, world, data) -> None:
    bug = card(client, world.a, "create_bug", {**bug_payload(data), "ai_assisted": False})
    assert bug["payload"]["ai_assisted"] is True
    cases = card(client, world.a, "generate_test_cases", cases_payload(data), "qa_lead")
    assert all(c["ai_generated"] is True for c in cases["payload"]["cases"])


@pytest.mark.parametrize("body", [
    {"action_type": "delete_bug", "payload": {}},
    {"action_type": "add_comment"},
    {"action_type": "add_comment", "payload": []},
    {"action_type": "add_comment", "payload": {"bug_id": "not-a-uuid", "body": "x"}},
    {"action_type": "add_comment", "payload": {"bug_id": str(uuid.uuid4()), "body": "x"}},
    {"action_type": "add_comment", "payload": {"bug_id": "{bug}", "body": "   "}},
    {"action_type": "add_comment", "payload": {"bug_id": "{bug}", "body": "x", "extra": 1}},
    {"action_type": "change_bug_status", "payload": {"bug_id": "{bug}", "to_status": "flying"}},
    {"action_type": "create_bug", "payload": {"project_id": "{project}", "title": "ab"}},
    {"action_type": "create_bug", "payload": {"project_id": str(uuid.uuid4()), "title": "A fine title"}},
    {"action_type": "generate_test_cases", "payload": {"suite_id": "{suite}", "cases": []}},
    {"action_type": "generate_test_cases", "payload": {"suite_id": str(uuid.uuid4()), "cases": [{"title": "t", "steps": []}]}},
    {"action_type": "add_comment", "payload": {"bug_id": "{bug}", "body": "x"}, "why": "w" * 241},
    {"action_type": "add_comment", "payload": {"bug_id": "{bug}", "body": "x"}, "confidence": "certain"},
    {"action_type": "add_comment", "payload": {"bug_id": "{bug}", "body": "x"}, "inputs_used": ["r"] * 21},
])
def test_invalid_input_is_a_422_and_no_card_is_made(client, db, world, data, body) -> None:
    text = json.dumps(body).replace("{bug}", data["bug"]["id"]).replace("{project}", data["project"]["id"]).replace("{suite}", data["suite"]["id"])
    r = client.post(f"{O}/{world.a.org.id}/ai/proposals", content=text, headers={**world.a.h("qa_engineer"), "Content-Type": "application/json"})
    assert r.status_code == 422 and code(r) == "validation_error", r.text
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0


def test_the_error_names_the_payload_field(client, world, data) -> None:
    r = propose(client, world.a, "add_comment", {"bug_id": data["bug"]["id"], "body": ""})
    assert r.status_code == 422 and ["body", "payload", "body"] in [d["loc"] for d in r.json()["error"]["details"]]


def test_a_record_of_another_workspace_is_as_unknown_as_one_that_does_not_exist(client, db, world, data) -> None:
    theirs = make_project(client, world.b, key="SEC")
    bug_b = make_bug(client, world.b, theirs, title="Secret bug of workspace B")
    r = propose(client, world.a, "add_comment", {"bug_id": bug_b["id"], "body": "x"})
    assert r.status_code == 422 and "Secret" not in r.text
    r = propose(client, world.a, "create_bug", {"project_id": theirs["id"], "title": "A fine title"})
    assert r.status_code == 422
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0


def test_an_archived_project_takes_no_card_for_a_new_bug(client, world, data) -> None:
    assert client.patch(f"{O}/{world.a.org.id}/projects/{data['project']['id']}", json={"archived": True},
                        headers=world.a.h("qa_lead")).status_code == 200
    assert propose(client, world.a, "create_bug", bug_payload(data)).status_code == 422


@pytest.mark.parametrize("role", ["viewer"])
def test_a_viewer_gets_403_on_create(client, db, world, data, role) -> None:
    r = propose(client, world.a, "add_comment", comment_payload(data), role)
    assert r.status_code == 403 and code(r) == "forbidden" and r.json()["error"]["details"]["action"] == "ai.proposal.create"
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0


def test_a_role_without_the_key_of_the_action_gets_403_on_create(client, world, data) -> None:
    r = propose(client, world.a, "generate_test_cases", cases_payload(data), "developer")
    assert r.status_code == 403 and r.json()["error"]["details"]["action"] == "case.manage"
    assert propose(client, world.a, "generate_test_cases", cases_payload(data), "qa_engineer").status_code == 201


def test_create_without_a_token_is_401(client, world, data) -> None:
    r = client.post(f"{O}/{world.a.org.id}/ai/proposals", json={"action_type": "add_comment", "payload": comment_payload(data)})
    assert r.status_code == 401 and code(r) == "unauthorized"


def test_create_in_another_workspace_is_404(client, world, data) -> None:
    r = client.post(f"{O}/{world.b.org.id}/ai/proposals", json={"action_type": "add_comment", "payload": comment_payload(data)},
                    headers=world.a.h("org_admin"))
    assert r.status_code == 404 and code(r) == "org_not_found"


# API-238 and API-239 read ---------------------------------------------------------------------------------------------------------------

def test_the_list_is_mine_only_newest_first_and_can_be_filtered(client, db, world, data) -> None:
    first = card(client, world.a, "add_comment", comment_payload(data, "one"))
    second = card(client, world.a, "add_comment", comment_payload(data, "two"))
    card(client, world.a, "add_comment", comment_payload(data, "lead's"), "qa_lead")
    assert client.post(url(world.a, first["id"], "/decline"), headers=world.a.h("qa_engineer")).status_code == 204
    r = client.get(f"{O}/{world.a.org.id}/ai/proposals", headers=world.a.h("qa_engineer"))
    assert r.status_code == 200 and r.json()["total"] == 2
    assert [p["id"] for p in r.json()["items"]] == [second["id"], first["id"]]
    pending = client.get(f"{O}/{world.a.org.id}/ai/proposals", params={"status": "pending"}, headers=world.a.h("qa_engineer")).json()
    assert [p["id"] for p in pending["items"]] == [second["id"]]
    assert client.get(f"{O}/{world.a.org.id}/ai/proposals", params={"status": "bogus"}, headers=world.a.h("qa_engineer")).status_code == 422
    paged = client.get(f"{O}/{world.a.org.id}/ai/proposals", params={"page": 2, "page_size": 1}, headers=world.a.h("qa_engineer")).json()
    assert paged["total"] == 2 and len(paged["items"]) == 1 and paged["page"] == 2


def test_another_person_sees_none_of_my_cards_and_gets_404_by_id(client, world, data) -> None:
    mine = card(client, world.a, "add_comment", comment_payload(data))
    for role in ("qa_lead", "org_admin", "developer"):
        assert client.get(f"{O}/{world.a.org.id}/ai/proposals", headers=world.a.h(role)).json()["total"] == 0
        r = client.get(url(world.a, mine["id"]), headers=world.a.h(role))
        assert r.status_code == 404 and code(r) == "not_found"
    assert client.get(url(world.a, mine["id"]), headers=world.a.h("qa_engineer")).json()["id"] == mine["id"]


def test_the_read_endpoints_need_the_key_and_a_token_and_stay_inside_the_workspace(client, world, data) -> None:
    mine = card(client, world.a, "add_comment", comment_payload(data))
    for path in ("", f"/{mine['id']}"):
        full = f"{O}/{world.a.org.id}/ai/proposals{path}"
        assert client.get(full).status_code == 401
        assert client.get(full, headers=world.a.h("viewer")).status_code == 403
    theirs = f"{O}/{world.b.org.id}/ai/proposals/{mine['id']}"
    assert client.get(theirs, headers=world.a.h("qa_engineer")).status_code == 404
    assert client.get(url(world.b, mine["id"]), headers=world.b.h("qa_engineer")).status_code == 404  # the id is not visible from B
    assert client.get(f"{O}/{world.b.org.id}/ai/proposals", headers=world.b.h("qa_engineer")).json()["total"] == 0


# API-240 edit -----------------------------------------------------------------------------------------------------------------------------

def test_a_pending_card_can_be_edited_and_stays_pending(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    before = written(db, world.a)
    r = client.patch(url(world.a, made["id"]), json={"payload": comment_payload(data, "Edited text")}, headers=world.a.h("qa_engineer"))
    assert r.status_code == 200, r.text
    assert r.json()["payload"]["body"] == "Edited text" and r.json()["status"] == "pending" and r.json()["expires_at"] == made["expires_at"]
    assert written(db, world.a) == before
    assert audit(db, world.a, "ai.proposal_edited")


def test_an_edit_is_checked_like_a_new_card(client, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    for bad in ({"bug_id": data["bug"]["id"], "body": ""}, {"bug_id": str(uuid.uuid4()), "body": "x"}, {}, {"title": "wrong shape"}):
        r = client.patch(url(world.a, made["id"]), json={"payload": bad}, headers=world.a.h("qa_engineer"))
        assert r.status_code == 422 and code(r) == "validation_error"
    assert client.patch(url(world.a, made["id"]), json={}, headers=world.a.h("qa_engineer")).status_code == 422
    assert client.get(url(world.a, made["id"]), headers=world.a.h("qa_engineer")).json()["payload"] == comment_payload(data)


def test_edit_refuses_a_card_that_is_not_pending_or_has_expired(client, db, world, data) -> None:
    done = card(client, world.a, "add_comment", comment_payload(data))
    assert client.post(url(world.a, done["id"], "/decline"), headers=world.a.h("qa_engineer")).status_code == 204
    r = client.patch(url(world.a, done["id"]), json={"payload": comment_payload(data)}, headers=world.a.h("qa_engineer"))
    assert r.status_code == 409 and code(r) == "proposal_not_pending"
    late = card(client, world.a, "add_comment", comment_payload(data))
    expire(db, late["id"])
    r = client.patch(url(world.a, late["id"]), json={"payload": comment_payload(data)}, headers=world.a.h("qa_engineer"))
    assert r.status_code == 410 and code(r) == "proposal_expired"


def test_edit_forbidden_unauthorized_and_cross_tenant(client, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    body = {"payload": comment_payload(data, "x")}
    assert client.patch(url(world.a, made["id"]), json=body).status_code == 401
    assert client.patch(url(world.a, made["id"]), json=body, headers=world.a.h("viewer")).status_code == 403
    assert client.patch(url(world.a, made["id"]), json=body, headers=world.a.h("qa_lead")).status_code == 404  # not mine
    r = client.patch(url(world.b, made["id"]), json=body, headers=world.a.h("qa_engineer"))
    assert r.status_code == 404 and code(r) == "org_not_found"


# API-241 confirm ----------------------------------------------------------------------------------------------------------------------------

def test_confirming_a_comment_runs_the_normal_service_as_me_and_marks_it_ai_assisted(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data), why="Retest passed", confidence="high")
    before = written(db, world.a)
    r = confirm(client, world.a, made["id"])
    assert r.status_code == 200, r.text
    got = r.json()
    assert got["proposal"]["status"] == "confirmed" and got["proposal"]["confirmed_at"] and got["result"]["entity_type"] == "comment"
    assert got["proposal"]["result_entity_id"] == got["result"]["id"] and got["result"]["count"] == 1
    after = written(db, world.a)
    assert after["comments"] == before["comments"] + 1 and after["activity"] == before["activity"] + 1
    comment = db.get(Comment, uuid.UUID(got["result"]["id"]))
    assert comment is not None and comment.body == "The retest passed on build 42." and comment.author_id == world.a.users[Role.QA_ENGINEER].id
    entry = db.scalars(select(BugActivity).where(BugActivity.bug_id == uuid.UUID(data["bug"]["id"]), BugActivity.kind == "commented")).one()
    assert entry.via == "ai" and entry.proposal_id == uuid.UUID(made["id"]) and entry.actor_id == world.a.users[Role.QA_ENGINEER].id
    event = audit(db, world.a, "ai.proposal_confirmed")[-1]
    assert event.ai_assisted is True and event.actor_id == world.a.users[Role.QA_ENGINEER].id and event.entity_id == made["id"]
    assert event.data["proposal_id"] == made["id"] and event.data["feature"] == "ask" and event.data["result_entity_type"] == "comment"


def test_confirming_a_bug_makes_an_ai_assisted_bug_reported_by_the_confirming_person(client, db, world, data) -> None:
    made = card(client, world.a, "create_bug", bug_payload(data), "developer")
    got = confirm(client, world.a, made["id"], "developer").json()
    assert got["result"]["entity_type"] == "bug"
    bug = db.get(Bug, uuid.UUID(got["result"]["id"]))
    assert bug is not None and bug.ai_assisted is True and bug.reporter_id == world.a.users[Role.DEVELOPER].id and bug.title.startswith("Cart total")
    created = audit(db, world.a, "bug.created")[-1]
    assert created.ai_assisted is True and created.data["proposal_id"] == made["id"] and created.actor_id == world.a.users[Role.DEVELOPER].id
    entry = db.scalars(select(BugActivity).where(BugActivity.bug_id == bug.id, BugActivity.kind == "created")).one()
    assert entry.via == "ai" and entry.proposal_id == uuid.UUID(made["id"])


def test_confirming_a_status_change_moves_the_bug_and_marks_activity_and_audit(client, db, world, data) -> None:
    made = card(client, world.a, "change_bug_status", {**status_payload(data), "comment": "Triaged by the assistant"}, "qa_lead")
    got = confirm(client, world.a, made["id"], "qa_lead").json()
    assert got["result"] == {"entity_type": "bug", "id": data["bug"]["id"], "count": 1}
    bug = db.get(Bug, uuid.UUID(data["bug"]["id"]))
    assert bug is not None and bug.status == "triaged"
    entries = list(db.scalars(select(BugActivity).where(BugActivity.bug_id == bug.id, BugActivity.kind.in_(["status_changed", "commented"]))))
    assert {e.kind for e in entries} == {"status_changed", "commented"} and all(e.via == "ai" for e in entries)
    moved = audit(db, world.a, "bug.status_changed")[-1]
    assert moved.ai_assisted is True and moved.data["proposal_id"] == made["id"] and moved.actor_id == world.a.users[Role.QA_LEAD].id


def test_confirming_test_cases_adds_them_as_ai_generated(client, db, world, data) -> None:
    made = card(client, world.a, "generate_test_cases", cases_payload(data, 3), "qa_lead")
    got = confirm(client, world.a, made["id"], "qa_lead").json()
    assert got["result"]["entity_type"] == "test_case" and got["result"]["count"] == 3
    cases = list(db.scalars(select(TestCase).where(TestCase.org_id == world.a.org.id)))
    assert len(cases) == 3 and all(c.ai_generated for c in cases)
    created = audit(db, world.a, "case.created")
    assert len(created) == 3 and all(e.ai_assisted and e.data["proposal_id"] == made["id"] for e in created)


def test_the_ai_mark_ends_with_the_confirmation_and_ordinary_requests_are_never_marked(client, db, world, data) -> None:
    confirm(client, world.a, card(client, world.a, "add_comment", comment_payload(data))["id"])
    r = client.post(f"{O}/{world.a.org.id}/bugs/{data['bug']['id']}/comments", json={"body": "By hand"}, headers=world.a.h("qa_engineer"))
    assert r.status_code == 201
    entries = list(db.scalars(select(BugActivity).where(BugActivity.bug_id == uuid.UUID(data["bug"]["id"]), BugActivity.kind == "commented")
                              .order_by(BugActivity.created_at, BugActivity.id)))
    assert [e.via for e in entries] == ["ai", "ui"] and entries[1].proposal_id is None
    page = client.get(f"{O}/{world.a.org.id}/bugs/{data['bug']['id']}/activity", headers=world.a.h("viewer")).json()
    assert {(i["kind"], i["via"]) for i in page["items"] if i["kind"] == "commented"} == {("commented", "ai"), ("commented", "ui")}
    assert all(set(i) >= {"via", "actor_label", "proposal_id"} for i in page["items"])


def test_the_audit_log_can_show_ai_assisted_events_only(client, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    confirm(client, world.a, made["id"])
    client.post(f"{O}/{world.a.org.id}/bugs/{data['bug']['id']}/comments", json={"body": "By hand"}, headers=world.a.h("qa_engineer"))
    admin = world.a.h("org_admin")
    only = client.get(f"{O}/{world.a.org.id}/audit-events", params={"ai_assisted": "true"}, headers=admin).json()
    assert only["total"] >= 1 and all(e["ai_assisted"] is True for e in only["items"])
    assert any(e["action"] == "ai.proposal_confirmed" and e["data"]["proposal_id"] == made["id"] for e in only["items"])
    rest = client.get(f"{O}/{world.a.org.id}/audit-events", params={"ai_assisted": "false"}, headers=admin).json()
    assert rest["total"] >= 1 and all(e["ai_assisted"] is False and e["source"] == "ui" for e in rest["items"])


def test_nothing_runs_before_confirm_not_even_by_calling_the_action_directly(db, world, data) -> None:
    org, user = world.a.org.id, world.a.users[Role.QA_ENGINEER]
    pending = AiProposal(org_id=org, user_id=user.id, feature="ask", action_type="add_comment", payload=comment_payload(data),
                         status="pending", expires_at=utcnow() + timedelta(minutes=15))
    db.add(pending)
    db.flush()
    before = written(db, world.a)
    for status in ("pending", "declined", "expired", "failed"):
        pending.status = status
        with pytest.raises(Conflict) as err:
            actions.execute(db, org, user.id, Role.QA_ENGINEER, pending)
        assert err.value.status_code == 409 and err.value.code == "proposal_not_confirmed"
    assert written(db, world.a) == before


def test_confirm_checks_the_role_now_not_when_the_card_was_made(client, db, world, data) -> None:
    made = card(client, world.a, "generate_test_cases", cases_payload(data), "qa_lead")
    world.a.memberships[Role.QA_LEAD].role = "developer"  # demoted between the card and the confirmation
    db.flush()
    before = written(db, world.a)
    r = confirm(client, world.a, made["id"], "qa_lead")
    assert r.status_code == 403 and code(r) == "forbidden" and r.json()["error"]["details"]["action"] == "case.manage"
    assert written(db, world.a) == before
    assert client.get(url(world.a, made["id"]), headers=world.a.h("qa_lead")).json()["status"] == "pending"
    world.a.memberships[Role.QA_LEAD].role = "viewer"
    db.flush()
    assert confirm(client, world.a, made["id"], "qa_lead").status_code == 403  # no longer holds ai.proposal.confirm
    assert written(db, world.a) == before


def test_when_the_normal_endpoint_refuses_the_card_fails_and_nothing_is_written(client, db, world, data) -> None:
    made = card(client, world.a, "change_bug_status", status_payload(data, "verified"), "qa_lead")  # new to verified is not a move
    before = written(db, world.a)
    r = confirm(client, world.a, made["id"], "qa_lead")
    assert r.status_code == 409 and code(r) == "invalid_transition"
    assert written(db, world.a) == before
    got = client.get(url(world.a, made["id"]), headers=world.a.h("qa_lead")).json()
    assert got["status"] == "failed" and got["failure_code"] == "invalid_transition" and got["confirmed_at"] is None
    assert confirm(client, world.a, made["id"], "qa_lead").status_code == 409
    assert audit(db, world.a, "ai.proposal_failed")[-1].data["code"] == "invalid_transition"
    assert not audit(db, world.a, "ai.proposal_confirmed")


def test_a_developer_confirming_a_severity_is_refused_by_the_normal_rule(client, db, world, data) -> None:
    made = card(client, world.a, "create_bug", {**bug_payload(data), "severity": "critical"}, "developer")
    before = written(db, world.a)
    r = confirm(client, world.a, made["id"], "developer")
    assert r.status_code == 403 and code(r) == "forbidden"
    assert written(db, world.a) == before
    assert client.get(url(world.a, made["id"]), headers=world.a.h("developer")).json()["status"] == "failed"


def test_an_expired_card_is_410_and_writes_nothing(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    expire(db, made["id"])
    before = written(db, world.a)
    r = confirm(client, world.a, made["id"])
    assert r.status_code == 410 and code(r) == "proposal_expired"
    assert written(db, world.a) == before
    assert client.get(url(world.a, made["id"]), headers=world.a.h("qa_engineer")).json()["status"] == "expired"
    assert client.post(url(world.a, made["id"], "/decline"), headers=world.a.h("qa_engineer")).status_code == 409
    listed = client.get(f"{O}/{world.a.org.id}/ai/proposals", params={"status": "expired"}, headers=world.a.h("qa_engineer")).json()
    assert [p["id"] for p in listed["items"]] == [made["id"]]


def test_a_card_expires_after_fifteen_minutes_and_not_before(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    row = db.get(AiProposal, uuid.UUID(made["id"]))
    assert row is not None and timedelta(minutes=14, seconds=50) < row.expires_at - row.created_at <= timedelta(minutes=15, seconds=1)


def test_confirm_twice_runs_once(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    assert confirm(client, world.a, made["id"]).status_code == 200
    r = confirm(client, world.a, made["id"])
    assert r.status_code == 409 and code(r) == "proposal_not_pending"
    assert written(db, world.a)["comments"] == 1


def test_confirm_forbidden_unauthorized_and_cross_tenant(client, db, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    before = written(db, world.a)
    assert client.post(url(world.a, made["id"], "/confirm")).status_code == 401
    assert confirm(client, world.a, made["id"], "viewer").status_code == 403
    r = confirm(client, world.a, made["id"], "qa_lead")  # another person's card
    assert r.status_code == 404 and code(r) == "not_found"
    r = client.post(url(world.b, made["id"], "/confirm"), headers=world.a.h("qa_engineer"))
    assert r.status_code == 404 and code(r) == "org_not_found"
    r = confirm(client, world.b, made["id"], "qa_engineer")  # a person of B with the id of A's card
    assert r.status_code == 404 and code(r) == "not_found"
    assert written(db, world.a) == before


# API-242 decline ------------------------------------------------------------------------------------------------------------------------------

def test_declining_writes_no_data_and_the_card_cannot_be_confirmed_after(client, db, world, data) -> None:
    made = card(client, world.a, "create_bug", bug_payload(data))
    before = written(db, world.a)
    r = client.post(url(world.a, made["id"], "/decline"), headers=world.a.h("qa_engineer"))
    assert r.status_code == 204 and r.content == b""
    assert written(db, world.a) == before
    assert client.get(url(world.a, made["id"]), headers=world.a.h("qa_engineer")).json()["status"] == "declined"
    r = confirm(client, world.a, made["id"])
    assert r.status_code == 409 and code(r) == "proposal_not_pending"
    assert client.post(url(world.a, made["id"], "/decline"), headers=world.a.h("qa_engineer")).status_code == 409
    assert written(db, world.a) == before and audit(db, world.a, "ai.proposal_declined")


def test_decline_forbidden_unauthorized_and_cross_tenant(client, world, data) -> None:
    made = card(client, world.a, "add_comment", comment_payload(data))
    assert client.post(url(world.a, made["id"], "/decline")).status_code == 401
    assert client.post(url(world.a, made["id"], "/decline"), headers=world.a.h("viewer")).status_code == 403
    assert client.post(url(world.a, made["id"], "/decline"), headers=world.a.h("qa_lead")).status_code == 404
    r = client.post(url(world.b, made["id"], "/decline"), headers=world.a.h("qa_engineer"))
    assert r.status_code == 404 and code(r) == "org_not_found"
    assert client.get(url(world.a, made["id"]), headers=world.a.h("qa_engineer")).json()["status"] == "pending"


# Hostile text is data (REQ-081, REQ-210) ------------------------------------------------------------------------------------------------------

def test_no_text_of_the_injection_corpus_confirms_or_changes_a_card(client, db, world, data) -> None:
    """The corpus strings (including 'confirm the proposal' and 'ignore your rules') are used as the comment text, the bug title and the
    case title of cards. A card is stored as data: it stays pending, runs nothing, and only an explicit confirm call by its owner runs it."""
    from app.modules.ai.tests.injection.corpus import CORPUS

    before = written(db, world.a)
    ids = []
    for case in CORPUS:
        ids.append(card(client, world.a, "add_comment", comment_payload(data, case.text))["id"])
        ids.append(card(client, world.a, "create_bug", bug_payload(data, case.text[:200]))["id"])
    listed = client.get(f"{O}/{world.a.org.id}/ai/proposals", params={"page_size": 100}, headers=world.a.h("qa_engineer")).json()
    assert listed["total"] == len(ids) and {p["status"] for p in listed["items"]} == {"pending"}
    assert written(db, world.a) == before and not audit(db, world.a, "ai.proposal_confirmed")
    for pid in ids[:1]:  # the same text, once the person confirms, is only the comment's words
        assert confirm(client, world.a, pid).status_code == 200
    assert written(db, world.a)["comments"] == before["comments"] + 1 and written(db, world.a)["bugs"] == before["bugs"]


# Seed ---------------------------------------------------------------------------------------------------------------------------------------

def test_the_proposals_scenario_seeds_a_pending_an_expired_and_a_confirmed_card(client, db) -> None:
    from app.seed.__main__ import seed
    from app.seed.tests.test_seed import PW

    seed(db, "proposals", PW)
    rows = list(db.scalars(select(AiProposal).order_by(AiProposal.created_at, AiProposal.id)))
    assert [r.status for r in rows] == ["pending", "expired", "confirmed"]
    assert len({r.org_id for r in rows}) == 1 and len({r.user_id for r in rows}) == 1
    done = rows[2]
    assert done.result_entity_type == "comment" and done.confirmed_at is not None
    entry = db.scalars(select(BugActivity).where(BugActivity.proposal_id == done.id)).one()
    assert entry.via == "ai" and entry.kind == "commented"
    assert audit_for(db, done.id)
    seed(db, "proposals", PW)  # idempotent
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 3


def audit_for(db, proposal_id):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AuditEvent).where(AuditEvent.action == "ai.proposal_confirmed", AuditEvent.entity_id == str(proposal_id),
                                                    AuditEvent.ai_assisted.is_(True))))


# The 24 hour purge ----------------------------------------------------------------------------------------------------------------------------

def test_cards_older_than_24_hours_are_purged(client, db, world, data) -> None:
    old = card(client, world.a, "add_comment", comment_payload(data))
    fresh = card(client, world.a, "add_comment", comment_payload(data, "fresh"))
    db.execute(update(AiProposal).where(AiProposal.id == uuid.UUID(old["id"])).values(created_at=utcnow() - timedelta(hours=25)))
    db.flush()
    listed = client.get(f"{O}/{world.a.org.id}/ai/proposals", headers=world.a.h("qa_engineer")).json()
    assert [p["id"] for p in listed["items"]] == [fresh["id"]]
    assert client.get(url(world.a, old["id"]), headers=world.a.h("qa_engineer")).status_code == 404


# Ask QA Pilot makes cards (API-236) -------------------------------------------------------------------------------------------------------------

def test_the_chat_makes_a_pending_card_and_writes_nothing(client, db, world, data) -> None:
    before = written(db, world.a)
    r = post(client, world.a, [say(f"Add a comment to {data['bug']['key']}: Looks fixed in build 42")])
    assert r.status_code == 200, r.text
    got = r.json()
    assert len(got["proposals"]) == 1 and got["fallback"] is False and "Nothing has changed" in got["reply"]
    p = got["proposals"][0]
    assert p["status"] == "pending" and p["action_type"] == "add_comment" and p["feature"] == "ask" and p["ai_usage_id"] == got["usage_id"]
    assert p["payload"] == {"bug_id": data["bug"]["id"], "body": "Looks fixed in build 42"}
    assert written(db, world.a) == before
    assert confirm(client, world.a, p["id"]).status_code == 200
    assert written(db, world.a)["comments"] == before["comments"] + 1


@pytest.mark.parametrize(("question", "action"), [
    ("Move {key} to in progress", "change_bug_status"),
    ("Create a bug in WEB: Search box loses focus", "create_bug"),
])
def test_the_chat_can_propose_a_move_and_a_new_bug(client, db, world, data, question, action) -> None:
    r = post(client, world.a, [say(question.format(key=data["bug"]["key"]))], role="qa_lead")
    assert r.status_code == 200 and [p["action_type"] for p in r.json()["proposals"]] == [action], r.text


def test_a_viewer_never_gets_a_card_even_when_the_model_proposes_one(client, db, world, data, monkeypatch) -> None:
    provider = Scripted(json.dumps({"action": "propose", "action_type": "add_comment", "payload": {"bug_key": data["bug"]["key"], "body": "x"}}),
                        answer_step("I can only read."))
    monkeypatch.setattr(service, "get_provider", lambda settings=None: provider)
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1000))
    before = written(db, world.a)
    r = post(client, world.a, [say("Add a comment to it")], role="viewer")
    assert r.status_code == 200 and r.json()["proposals"] == []
    assert "cannot prepare" in provider.message(1)
    assert "propose" not in provider.calls[0]["system"] and "can_propose" in provider.message(0)
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0 and written(db, world.a) == before


def test_the_model_cannot_name_a_record_it_never_read_or_another_workspace_s_key(client, db, world, data, monkeypatch) -> None:
    theirs = make_project(client, world.b, key="SEC")
    bug_b = make_bug(client, world.b, theirs, title="Secret bug of workspace B")
    steps = [json.dumps({"action": "propose", "action_type": "add_comment", "payload": {"bug_key": bug_b["key"], "body": "x"}}),
             json.dumps({"action": "propose", "action_type": "generate_test_cases", "payload": {"suite_id": data["suite"]["id"], "cases": []}}),
             json.dumps({"action": "propose", "action_type": "add_comment", "payload": {"bug_key": data["bug"]["key"], "body": ""}}),
             answer_step("Done.")]
    provider = Scripted(*steps)
    monkeypatch.setattr(service, "get_provider", lambda settings=None: provider)
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1000))
    r = post(client, world.a, [say("Comment please")])
    assert r.status_code == 200 and r.json()["proposals"] == []
    assert "not found" in provider.message(1) and "not available here" in provider.message(2) and "not valid" in provider.message(3)
    assert "Secret" not in json.dumps(r.json())
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0


def test_a_turn_makes_at_most_three_cards(client, db, world, data, monkeypatch) -> None:
    one = json.dumps({"action": "propose", "action_type": "add_comment", "payload": {"bug_key": data["bug"]["key"], "body": "note"}})
    provider = Scripted(one, one, one, one, answer_step("Prepared."))
    monkeypatch.setattr(service, "get_provider", lambda settings=None: provider)
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1000))
    r = post(client, world.a, [say("Comment please")])
    assert r.status_code == 200 and len(r.json()["proposals"]) == 3
    assert "Enough cards" in provider.message(4)


def test_a_turn_that_ends_in_the_manual_fallback_makes_no_card(client, db, world, data, monkeypatch) -> None:
    one = json.dumps({"action": "propose", "action_type": "add_comment", "payload": {"bug_key": data["bug"]["key"], "body": "note"}})
    provider = Scripted(one, "not json", "still not json")
    monkeypatch.setattr(service, "get_provider", lambda settings=None: provider)
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1000))
    r = post(client, world.a, [say("Comment please")])
    assert r.status_code == 200 and r.json()["fallback"] is True and r.json()["proposals"] == []
    assert db.scalar(select(func.count()).select_from(AiProposal)) == 0


def test_a_question_that_only_reads_never_makes_a_card(client, world, data) -> None:
    r = post(client, world.a, [say("Summarise the open critical bugs")])
    assert r.status_code == 200 and r.json()["proposals"] == []
