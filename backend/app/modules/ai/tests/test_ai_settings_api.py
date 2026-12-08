"""API-248 and API-249 (AI settings: the workspace switch and limit, one switch and limit per feature, tone and language), API-254 (data
sent), the daily counter (REQ-093, REQ-095, I-34). Runs on the mock or on a scripted provider; nothing leaves the machine."""

import json
from datetime import UTC, datetime, timedelta

import pytest
from pydantic import BaseModel
from sqlalchemy import select

from app.core.errors import RateLimited
from app.core.permissions import Role
from app.modules.ai.application import service
from app.modules.ai.domain.data_sent import DATA_SENT, INSTRUCTIONS, fields_for
from app.modules.ai.domain.prompt import INSTRUCTION_RULE
from app.modules.ai.domain.rules import FEATURES, LANGUAGES, SWITCHABLE_FEATURES, SlidingWindow
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.mock import MockProvider
from app.modules.ai.infrastructure.models import AiDailyCounter, AiFeatureSetting, AIUsage
from app.modules.ai.tests.injection.harness import Recorder
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.bugs.tests.test_bugs_api import make_bug, make_project
from app.modules.releases.tests.test_releases_api import make_release

O = "/api/v1/orgs"
OTHERS = [r.value for r in Role if r is not Role.ORG_ADMIN]
NOTES = "Checkout total goes up after changing the address in prod"
LOG = "INFO start\nKeyError: 'order_id'\nERROR request failed"


def code(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["code"]


def url(tenant, path: str) -> str:
    return f"{O}/{tenant.org.id}/ai/{path}"


def settings(client, tenant, role="org_admin"):  # type: ignore[no-untyped-def]
    return client.get(url(tenant, "settings"), headers=tenant.h(role))


def patch(client, tenant, body, role="org_admin"):  # type: ignore[no-untyped-def]
    return client.patch(url(tenant, "settings"), json=body, headers=tenant.h(role))


def audit(db, tenant, action):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AuditEvent).where(AuditEvent.org_id == tenant.org.id, AuditEvent.action == action)
                           .order_by(AuditEvent.created_at)))


@pytest.fixture(autouse=True)
def window(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1_000_000))


@pytest.fixture()
def project(client, world):  # type: ignore[no-untyped-def]
    p = make_project(client, world.a)
    for name in ("Checkout", "Accounts"):
        assert client.post(f"{O}/{world.a.org.id}/projects/{p['id']}/components", json={"name": name}, headers=world.a.h("qa_lead")).status_code == 201
    return p


# API-248 and API-249: the settings -----------------------------------------------------------------------------------------------------------

def test_the_settings_of_a_new_workspace_are_the_defaults(client, world) -> None:
    r = settings(client, world.a)
    assert r.status_code == 200, r.text
    got = r.json()
    assert set(got) == {"ai_enabled", "ai_daily_limit", "tone", "output_language", "features"}
    assert got["ai_enabled"] is True and got["ai_daily_limit"] == world.a.org.ai_daily_limit
    assert (got["tone"], got["output_language"]) == ("neutral", "English")
    assert [f["feature"] for f in got["features"]] == list(SWITCHABLE_FEATURES) and len(got["features"]) == 8
    assert all(f["enabled"] is True and f["daily_limit"] is None for f in got["features"])


def test_patching_saves_every_field_and_audits_what_changed(client, db, world) -> None:
    r = patch(client, world.a, {"ai_enabled": True, "ai_daily_limit": 120, "tone": "friendly", "output_language": "Spanish",
                                "features": [{"feature": "triage", "enabled": False}, {"feature": "ask", "enabled": True, "daily_limit": 30}]})
    assert r.status_code == 200, r.text
    got = r.json()
    assert (got["ai_daily_limit"], got["tone"], got["output_language"]) == (120, "friendly", "Spanish")
    by = {f["feature"]: f for f in got["features"]}
    assert by["triage"] == {"feature": "triage", "enabled": False, "daily_limit": None}
    assert by["ask"] == {"feature": "ask", "enabled": True, "daily_limit": 30} and by["bug_writer"]["enabled"] is True
    assert settings(client, world.a).json() == got  # saved, not only echoed
    (event,) = audit(db, world.a, "ai.settings_updated")
    assert set(event.data) == {"tone", "output_language", "feature.triage", "feature.ask"} and event.actor_id == world.a.users["org_admin"].id
    assert len(audit(db, world.a, "ai.limit_changed")) == 1
    assert world.b.org.ai_daily_limit != 120 and settings(client, world.b).json()["tone"] == "neutral"  # the other workspace is untouched


def test_the_workspace_switch_still_works_and_keeps_its_audit_event(client, db, world) -> None:
    assert patch(client, world.a, {"ai_enabled": False}).json()["ai_enabled"] is False
    assert len(audit(db, world.a, "ai.disabled")) == 1
    assert patch(client, world.a, {"ai_enabled": True}).json()["ai_enabled"] is True and len(audit(db, world.a, "ai.enabled")) == 1


def test_a_second_patch_with_the_same_values_audits_nothing_new(client, db, world) -> None:
    body = {"tone": "concise", "features": [{"feature": "ask", "enabled": False}]}
    assert patch(client, world.a, body).status_code == 200 and patch(client, world.a, body).status_code == 200
    assert len(audit(db, world.a, "ai.settings_updated")) == 1


def test_a_limit_can_be_cleared_with_null(client, world) -> None:
    patch(client, world.a, {"features": [{"feature": "triage", "enabled": True, "daily_limit": 5}]})
    r = patch(client, world.a, {"features": [{"feature": "triage", "enabled": True, "daily_limit": None}]})
    assert {f["feature"]: f for f in r.json()["features"]}["triage"]["daily_limit"] is None


@pytest.mark.parametrize("body", [
    {"tone": "angry"}, {"output_language": "Klingon"}, {"output_language": ""}, {"ai_daily_limit": 0}, {"ai_daily_limit": 100_001},
    {"features": [{"feature": "nope", "enabled": True}]}, {"features": [{"feature": "triage"}]},
    {"features": [{"feature": "triage", "enabled": True, "daily_limit": 0}]},
    {"features": [{"feature": "triage", "enabled": True}, {"feature": "triage", "enabled": False}]},
    {"features": [{"feature": "triage", "enabled": True, "extra": 1}]}, {"unknown": 1}, {"ai_enabled": "maybe"},
])
def test_invalid_settings_are_422_and_nothing_is_saved(client, db, world, body) -> None:
    r = patch(client, world.a, body)
    assert r.status_code == 422 and code(r) == "validation_error", r.text
    assert repo.get_settings_row(db, world.a.org.id) is None and list(db.scalars(select(AiFeatureSetting))) == []
    assert audit(db, world.a, "ai.settings_updated") == []


def test_every_allowed_language_is_accepted(client, world) -> None:
    for language in LANGUAGES:
        assert patch(client, world.a, {"output_language": language}).json()["output_language"] == language


@pytest.mark.parametrize("role", OTHERS)
def test_only_the_org_admin_reads_and_changes_the_ai_settings(client, db, world, role) -> None:
    a = world.a
    r = settings(client, a, role)
    assert r.status_code == 403 and code(r) == "forbidden"
    assert patch(client, a, {"tone": "friendly"}, role).status_code == 403
    assert client.get(url(a, "health"), headers=a.h(role)).status_code == 403
    assert repo.get_settings_row(db, a.org.id) is None and audit(db, a, "ai.settings_updated") == []


def test_without_a_token_the_settings_endpoints_are_401(client, world) -> None:
    for method, path in (("GET", "settings"), ("PATCH", "settings"), ("GET", "data-sent"), ("GET", "health")):
        r = client.request(method, url(world.a, path), json={} if method == "PATCH" else None)
        assert r.status_code == 401 and code(r) == "unauthorized", (method, path)


def test_another_workspace_is_404_for_the_settings_endpoints(client, db, world) -> None:
    h = world.a.h("org_admin")
    for method, path in (("GET", "settings"), ("PATCH", "settings"), ("GET", "data-sent"), ("GET", "health")):
        r = client.request(method, url(world.b, path), json={"tone": "friendly"} if method == "PATCH" else None, headers=h)
        assert r.status_code == 404 and code(r) == "org_not_found", (method, path)
    assert repo.get_settings_row(db, world.b.org.id) is None


# REQ-093: a feature that is switched off ------------------------------------------------------------------------------------------------------

def _calls(client, world, project, db):  # type: ignore[no-untyped-def]
    """One request per feature: (feature, callable that returns the response)."""
    bug = make_bug(client, world.a, project)
    release = make_release(client, world.a, project)
    a = world.a
    post = lambda path, body, role="qa_lead": client.post(url(a, path), json=body, headers=a.h(role))  # noqa: E731
    return {
        "bug_writer": lambda: post("bug-writer", {"project_id": project["id"], "notes": NOTES}),
        "explain_log": lambda: post("explain-log", {"log": LOG}),
        "triage": lambda: post("triage", {"bug_id": bug["id"]}),
        "duplicates": lambda: post("duplicates", {"project_id": project["id"], "title": "Checkout total is wrong"}),
        "test_cases": lambda: post("test-cases", {"project_id": project["id"], "story": "As a user I pay by card", "count": 3}),
        "release_summary": lambda: post("release-summary", {"release_id": release["id"]}),
        "ask": lambda: post("chat", {"messages": [{"role": "user", "content": "How many bugs are open?"}]}),
    }


@pytest.mark.parametrize("feature", FEATURES)
def test_a_feature_switched_off_is_403_ai_disabled_and_the_same_call_works_when_on(client, db, world, project, feature) -> None:
    calls = _calls(client, world, project, db)
    call = calls[feature]
    assert patch(client, world.a, {"features": [{"feature": feature, "enabled": False}]}).status_code == 200
    r = call()
    assert r.status_code == 403 and code(r) == "ai_disabled", r.text
    assert r.json()["error"]["details"]["feature"] == feature and "turned off" in r.json()["error"]["message"]
    assert list(db.scalars(select(AIUsage).where(AIUsage.org_id == world.a.org.id, AIUsage.feature == feature))) == []
    other = next(f for f in ("explain_log", "bug_writer") if f != feature)
    assert calls[other]().status_code == 200  # the other features keep working
    assert patch(client, world.a, {"features": [{"feature": feature, "enabled": True}]}).status_code == 200
    assert call().status_code == 200


def test_a_feature_switched_off_in_one_workspace_does_not_change_another(client, db, world, project) -> None:
    patch(client, world.a, {"features": [{"feature": "explain_log", "enabled": False}]})
    r = client.post(url(world.b, "explain-log"), json={"log": LOG}, headers=world.b.h("qa_lead"))
    assert r.status_code == 200


def test_the_workspace_switch_wins_over_an_enabled_feature(client, world, project) -> None:
    patch(client, world.a, {"ai_enabled": False})
    r = client.post(url(world.a, "explain-log"), json={"log": LOG}, headers=world.a.h("qa_lead"))
    assert r.status_code == 403 and code(r) == "ai_disabled" and r.json()["error"]["message"] == "AI is turned off for this workspace."


def test_a_proposal_of_a_feature_switched_off_is_not_made(client, db, world, project) -> None:
    bug = make_bug(client, world.a, project)
    body = {"action_type": "add_comment", "payload": {"bug_id": bug["id"], "body": "Retest passed"}, "feature": "ask", "why": "", "inputs_used": [],
            "confidence": "low"}
    patch(client, world.a, {"features": [{"feature": "ask", "enabled": False}]})
    r = client.post(url(world.a, "proposals"), json=body, headers=world.a.h("qa_engineer"))
    assert r.status_code == 403 and code(r) == "ai_disabled"
    patch(client, world.a, {"features": [{"feature": "ask", "enabled": True}]})
    assert client.post(url(world.a, "proposals"), json=body, headers=world.a.h("qa_engineer")).status_code == 201


# REQ-093: daily limits, per workspace, per feature, reset time, atomic ----------------------------------------------------------------------------

def test_a_feature_limit_stops_that_feature_only_and_names_the_reset_time(client, db, world, project) -> None:
    calls = _calls(client, world, project, db)
    patch(client, world.a, {"features": [{"feature": "explain_log", "enabled": True, "daily_limit": 2}]})
    assert calls["explain_log"]().status_code == 200 and calls["explain_log"]().status_code == 200
    r = calls["explain_log"]()
    assert r.status_code == 429 and code(r) == "daily_limit"
    err = r.json()["error"]
    assert err["details"]["daily_limit"] == 2 and err["details"]["feature"] == "explain_log" and err["details"]["reset_at"].endswith("Z")
    assert "daily limit of 2" in err["message"] and "resets at 00:00 UTC" in err["message"] and int(r.headers["Retry-After"]) >= 1
    assert calls["bug_writer"]().status_code == 200  # another feature has no limit of its own
    assert [u.status for u in db.scalars(select(AIUsage).where(AIUsage.feature == "explain_log").order_by(AIUsage.created_at))].count("rate_limited") == 1


def test_the_workspace_limit_still_counts_all_features_and_a_refusal_is_not_counted(client, db, world, project) -> None:
    calls = _calls(client, world, project, db)
    patch(client, world.a, {"ai_daily_limit": 3})
    for feature in ("bug_writer", "explain_log", "triage"):
        assert calls[feature]().status_code == 200
    r = calls["test_cases"]()
    assert r.status_code == 429 and code(r) == "daily_limit" and "reset_at" in r.json()["error"]["details"]
    assert calls["test_cases"]().status_code == 429 and calls["duplicates"]().status_code == 200  # the detector is free (D-070)
    today = datetime.now(UTC).date()
    assert repo.counted_on(db, world.a.org.id, today) == 3


def test_the_slot_is_taken_before_the_model_is_asked_so_calls_in_flight_cannot_overshoot(client, db, world) -> None:
    """Two requests that both passed the check before either finished would both have been served by a count of finished calls. The
    counter is raised at admission (under a lock per workspace, committed at once), so the second request sees the first."""
    org, user = world.a.org, world.a.users["qa_engineer"]
    org.ai_daily_limit = 2
    provider = MockProvider()
    window = SlidingWindow(1000)
    today = datetime.now(UTC).date()
    service.admit(db, org, user.id, feature="triage", provider=provider, window=window)  # call 1 admitted, not finished
    service.admit(db, org, user.id, feature="triage", provider=provider, window=window)  # call 2 admitted, not finished
    assert repo.counted_on(db, org.id, today) == 2 and list(db.scalars(select(AIUsage).where(AIUsage.org_id == org.id))) == []
    with pytest.raises(RateLimited) as err:
        service.admit(db, org, user.id, feature="triage", provider=provider, window=window)  # call 3 must be refused
    assert err.value.code == "daily_limit" and repo.counted_on(db, org.id, today) == 2
    assert [u.status for u in db.scalars(select(AIUsage).where(AIUsage.org_id == org.id))] == ["rate_limited"]  # only the refusal has a row
    service.admit(db, world.b.org, world.b.users["qa_engineer"].id, feature="triage", provider=provider, window=window)
    assert repo.counted_on(db, world.b.org.id, today) == 1  # the other workspace has its own count


class _Any(BaseModel):
    pass


def test_the_counter_is_derived_from_the_usage_log_and_can_be_rebuilt_from_it(client, db, world, project) -> None:
    calls = _calls(client, world, project, db)
    for feature in ("bug_writer", "bug_writer", "explain_log", "triage", "duplicates"):
        assert calls[feature]().status_code == 200
    service.fallback_only(db, world.a.org, world.a.users["qa_engineer"].id, feature="triage", value=_Any(), provider=MockProvider())
    since = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    rebuilt = repo.rebuild_counters(db, world.a.org.id, since, since + timedelta(days=1))
    stored = {(c.day, c.feature): (c.calls, c.ok_calls, c.input_tokens, c.output_tokens)
              for c in db.scalars(select(AiDailyCounter).where(AiDailyCounter.org_id == world.a.org.id))}
    assert stored == rebuilt and ("bug_writer" in {f for _, f in stored}) and "duplicates" not in {f for _, f in stored}
    assert stored[(since.date(), "bug_writer")][0] == 2 and stored[(since.date(), "triage")][0] == 2


# REQ-095: tone, language and the data sent -----------------------------------------------------------------------------------------------------

def _record(monkeypatch):  # type: ignore[no-untyped-def]
    recorder = Recorder(MockProvider())
    monkeypatch.setattr(service, "get_provider", lambda settings=None: recorder)
    return recorder


def test_the_defaults_send_the_same_system_prompt_as_before_and_no_instruction_block(client, world, project, monkeypatch) -> None:
    recorder = _record(monkeypatch)
    assert client.post(url(world.a, "explain-log"), json={"log": LOG}, headers=world.a.h("qa_lead")).status_code == 200
    (call,) = recorder.calls
    assert INSTRUCTION_RULE not in call.system and "Write every free text field" not in call.system and "warm" not in call.system
    assert {b.tag for b in call.blocks} == {"log"}


def test_tone_and_language_become_one_fixed_sentence_and_never_user_text(client, world, project, monkeypatch) -> None:
    recorder = _record(monkeypatch)
    patch(client, world.a, {"tone": "concise", "output_language": "German"})
    assert client.post(url(world.a, "explain-log"), json={"log": LOG}, headers=world.a.h("qa_lead")).status_code == 200
    (call,) = recorder.calls
    assert "Keep the wording short and direct." in call.system and "in German" in call.system
    assert INSTRUCTION_RULE not in call.system  # no instruction is set: no instruction rule either
    assert {b.tag for b in call.blocks} == {"log"}


def _tags(recorder) -> set[str]:  # type: ignore[no-untyped-def]
    return {b.tag for call in recorder.calls for b in call.blocks}


def test_the_data_sent_table_matches_what_every_prompt_builder_really_sends(client, db, world, project, monkeypatch) -> None:
    """REQ-095: the table of the settings screen is generated from the same table the prompt builders are tested against. A new tag in a
    builder fails this test until `domain/data_sent.py` lists it (and the other way round)."""
    a = world.a
    assert client.put(url(a, "instructions/workspace"), json={"text": "Prefer short sentences."}, headers=a.h("qa_lead")).status_code == 200
    assert client.put(url(a, "instructions/personal"), json={"text": "I am on the checkout team."}, headers=a.h("qa_lead")).status_code == 200
    bug = make_bug(client, a, project)
    release = make_release(client, a, project)
    bodies = {
        "bug_writer": ("bug-writer", {"project_id": project["id"], "notes": NOTES, "log": LOG}),
        "explain_log": ("explain-log", {"log": LOG}),
        "triage": ("triage", {"bug_id": bug["id"]}),
        "test_cases": ("test-cases", {"project_id": project["id"], "story": "As a user I pay by card", "count": 3}),
        "release_summary": ("release-summary", {"release_id": release["id"]}),
        "ask": ("chat", {"messages": [{"role": "user", "content": "Hello there"}, {"role": "assistant", "content": "Hi"},
                                       {"role": "user", "content": "Summarise the open critical bugs"}],
                         "page_context": {"route": "/o/acme/bugs", "entity_ref": bug["key"]}}),
    }
    for feature, (path, body) in bodies.items():
        recorder = _record(monkeypatch)
        r = client.post(url(a, path), json=body, headers=a.h("qa_lead"))  # the person who holds both instructions
        assert r.status_code == 200, (feature, r.text)
        sent = _tags(recorder)
        assert sent == {s.tag for s in fields_for(feature)}, (feature, sorted(sent ^ {s.tag for s in fields_for(feature)}))
    recorder = _record(monkeypatch)
    assert client.post(url(a, "duplicates"), json={"project_id": project["id"], "title": "Checkout total is wrong"}, headers=a.h("qa_lead")).status_code == 200
    assert recorder.calls == [] and fields_for("duplicates") == () and fields_for("report") == ()  # no model, nothing sent


def test_the_data_sent_endpoint_lists_every_feature_from_the_same_table(client, world) -> None:
    r = client.get(url(world.a, "data-sent"), headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    got = r.json()
    assert [g["feature"] for g in got] == list(SWITCHABLE_FEATURES) and all(set(g) == {"feature", "fields", "sent_to_model"} for g in got)
    by = {g["feature"]: g for g in got}
    assert by["bug_writer"]["fields"] == [s.label for s in fields_for("bug_writer")] and by["bug_writer"]["sent_to_model"] is True
    assert by["duplicates"] == {"feature": "duplicates", "fields": [], "sent_to_model": False}
    assert by["report"]["sent_to_model"] is False and "Workspace instruction, when one is set" in by["triage"]["fields"]
    assert {s.label for s in INSTRUCTIONS} <= set(by["ask"]["fields"]) and set(DATA_SENT) == set(SWITCHABLE_FEATURES)
    assert json.dumps(got).count("sk-") == 0


def test_a_qa_lead_reads_the_data_sent_but_nobody_else(client, world) -> None:
    a = world.a
    assert client.get(url(a, "data-sent"), headers=a.h("qa_lead")).status_code == 200
    for role in ("qa_engineer", "developer", "viewer"):
        r = client.get(url(a, "data-sent"), headers=a.h(role))
        assert r.status_code == 403 and code(r) == "forbidden", role
