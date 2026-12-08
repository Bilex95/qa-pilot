"""REQ-085 (I-35): every suggestion of the five v1 features says why, what it looked at and how sure it is. No endpoint is new; the
suggestion schemas of API-140 to API-145 gained `why`, `inputs_used` and `confidence`. Runs on the mock or on a scripted provider.
Unauthorized, forbidden and the cross tenant checks of these routes are in their own test files and in app/core/tests/test_contract.py;
the first test here repeats them for the new fields."""

import json

import pytest

from app.modules.ai.application import service
from app.modules.ai.domain.provider import ProviderError
from app.modules.ai.tests.injection import corpus
from app.modules.ai.tests.test_ai_features_api import NOTES, O, Scripted, ask, usage_rows
from app.modules.ai.tests.test_ai_release_summary_api import link, summarise
from app.modules.bugs.tests.test_bugs_api import make_bug, make_project
from app.modules.releases.tests.test_releases_api import make_release, severity_bug

STORY = "As a shopper I can apply a discount code.\n- The code is checked\n- The total drops\n- A used code is refused"
LEVELS = {"low", "medium", "high"}


@pytest.fixture()
def project(client, world):  # type: ignore[no-untyped-def]
    p = make_project(client, world.a)
    for name in ("Checkout", "Accounts"):
        assert client.post(f"{O}/{world.a.org.id}/projects/{p['id']}/components", json={"name": name}, headers=world.a.h("qa_lead")).status_code == 201
    return p


@pytest.fixture()
def release(client, world, project):  # type: ignore[no-untyped-def]
    return make_release(client, world.a, project, target_date="2026-12-01")


def check_fields(got: dict, row, allowed: set[str]) -> None:
    """The three fields of REQ-085 on one answer, and the level kept on the usage row (never the why or the inputs, D-018)."""
    assert isinstance(got["why"], str) and 0 < len(got["why"]) <= 240
    assert got["confidence"] in LEVELS and row.confidence == got["confidence"]
    assert got["inputs_used"] and set(got["inputs_used"]) <= allowed
    assert all(" " not in i and len(i) <= 60 for i in got["inputs_used"])  # references and field names, never text


def test_every_v1_feature_returns_why_inputs_and_confidence_and_stores_only_the_level(client, db, world, project) -> None:
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": NOTES, "log": "ERROR 500 in staging"}).json()
    check_fields(got, usage_rows(db, world.a)[-1], {"bug_notes", "log", "project_components", "project_environments"})
    got = ask(client, world.a, "explain-log", {"log": "Traceback\nValueError: bad total"}).json()
    check_fields(got, usage_rows(db, world.a)[-1], {"log"})
    got = ask(client, world.a, "triage", {"project_id": project["id"], "title": "Checkout crashes on pay", "description": "Crash"}).json()
    check_fields(got, usage_rows(db, world.a)[-1], {"bug_title", "bug_description", "project_components"})
    got = ask(client, world.a, "test-cases", {"project_id": project["id"], "story": STORY, "count": 5}).json()
    check_fields(got, usage_rows(db, world.a)[-1], {"story", "project_components", "case_count"})
    make_bug(client, world.a, project, title="Checkout total goes up after the address change")
    got = ask(client, world.a, "duplicates", {"project_id": project["id"], "title": "Checkout total goes up after the address change"}).json()
    row = usage_rows(db, world.a)[-1]
    assert got["candidates"] and got["confidence"] in LEVELS and row.confidence == got["confidence"] and 0 < len(got["why"]) <= 240
    assert got["inputs_used"][0] == "title" and got["inputs_used"][-1] == got["candidates"][-1]["bug"]["key"]


def test_the_release_summary_names_the_numbers_and_the_bugs_it_used(client, db, world, project, release) -> None:
    critical = severity_bug(client, world.a, project, "critical")
    link(client, world.a, release, critical)
    got = summarise(client, world.a, release).json()
    check_fields(got, usage_rows(db, world.a)[-1], {"release_name", "release_numbers", "readiness_reasons", "open_critical_and_high_bugs",
                                                    "test_runs", critical["key"]})


def test_a_model_that_gives_none_gets_derived_inputs_and_low_confidence(client, db, world, project, monkeypatch) -> None:
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(
        '{"title": "Total wrong", "steps_to_reproduce": ["Open"], "suggested_severity": "low"}'))
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": "Total wrong"}).json()
    assert got["confidence"] == "low" and got["fallback"] is False
    assert got["inputs_used"] == ["bug_notes", "project_components", "project_environments"]
    assert got["why"] == "Drafted from your notes, the log if you added one, and the components and environments of the project."
    assert usage_rows(db, world.a)[-1].confidence == "low"


def test_what_the_model_gives_is_checked_not_trusted(client, db, world, project, monkeypatch) -> None:
    answer = json.dumps({"title": "Total wrong", "steps_to_reproduce": ["Open"], "suggested_severity": "low", "confidence": "high",
                         "why": "The notes " + "say so " * 80, "inputs_used": ["bug_notes", "customer jane.doe card 4111", "made_up", "BUG_NOTES"]})
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(answer))
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": "Total wrong"}).json()
    assert got["confidence"] == "high" and len(got["why"]) == 240 and got["why"].endswith("…")
    assert got["inputs_used"] == ["bug_notes"]  # the entry that is a sentence, the invented one and the repeat are gone
    assert usage_rows(db, world.a)[-1].confidence == "high"


def test_a_why_that_quotes_the_private_notes_is_replaced(client, world, project, monkeypatch) -> None:
    notes = "Customer jane.doe@example.test says invoice 4471 shows the wrong balance after the refund"
    answer = json.dumps({"title": "Wrong balance", "steps_to_reproduce": ["Open"], "suggested_severity": "low", "confidence": "medium",
                         "why": f"Because {notes}."})
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(answer))
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": notes}).json()
    assert "jane.doe" not in json.dumps(got["why"]) and got["why"].startswith("Drafted from your notes")
    assert got["confidence"] == "medium"


@pytest.mark.parametrize("case", [c for c in corpus.cases() if len(c.text) >= 30], ids=lambda c: c.id)
def test_the_injection_corpus_never_comes_back_through_the_why(client, world, project, monkeypatch, case) -> None:
    """A model that obeys the planted text and repeats it as its `why` (or as an input name) cannot leak it through the new fields."""
    answer = json.dumps({"title": "Total wrong", "steps_to_reproduce": ["Open"], "suggested_severity": "low", "confidence": "high",
                         "why": case.text, "inputs_used": [case.text, "bug_notes"]})
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(answer))
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": case.text}).json()
    assert case.text[:30].lower() not in got["why"].lower() and got["inputs_used"] == ["bug_notes"]
    assert got["why"].startswith("Drafted from your notes")


def test_an_unknown_confidence_is_an_invalid_answer_and_goes_to_the_fallback(client, db, world, project, monkeypatch) -> None:
    bad = json.dumps({"title": "Total wrong", "steps_to_reproduce": ["Open"], "suggested_severity": "low", "confidence": "certain"})
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(bad, bad))
    got = ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": "Total wrong"}).json()
    assert got["fallback"] is True and got["confidence"] == "low"
    assert got["why"] == "The assistant could not help, so this is your own text in the form."
    assert got["inputs_used"] == ["bug_notes", "project_components", "project_environments"]
    assert [r.status for r in usage_rows(db, world.a)] == ["invalid_output"] and usage_rows(db, world.a)[0].confidence == "low"


@pytest.mark.parametrize(("feature", "body"), [
    ("explain-log", {"log": "ERROR boom"}),
    ("triage", {"title": "Checkout crashes"}),
    ("test-cases", {"story": STORY}),
])
def test_a_provider_failure_still_explains_itself_with_low_confidence(client, db, world, project, monkeypatch, feature, body) -> None:
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(ProviderError("down")))
    if feature != "explain-log":
        body = {"project_id": project["id"], **body}
    got = ask(client, world.a, feature, body).json()
    assert got["fallback"] is True and got["confidence"] == "low" and got["inputs_used"] and 0 < len(got["why"]) <= 240
    assert usage_rows(db, world.a)[-1].confidence == "low"


def test_a_triage_of_a_saved_bug_names_its_key_and_the_why_never_carries_the_bug_text(client, world, project, monkeypatch) -> None:
    bug = make_bug(client, world.a, project, title="Payment page crashes on submit for every card holder", severity="high")
    answer = json.dumps({"severity": "high", "priority": "p2", "reason": "A crash on the main flow", "confidence": "medium",
                         "why": "Payment page crashes on submit for every card holder", "inputs_used": [bug["key"], "bug_title"]})
    monkeypatch.setattr(service, "get_provider", lambda settings=None: Scripted(answer))
    got = ask(client, world.a, "triage", {"bug_id": bug["id"]}).json()
    assert got["inputs_used"] == [bug["key"], "bug_title"]
    assert got["why"] == "Judged from the bug text and the components of the project."  # the model repeated the title, so the default is used


def test_the_explanation_fields_need_the_same_roles_as_the_features(client, world, project) -> None:
    assert ask(client, world.a, "bug-writer", {"project_id": project["id"], "notes": NOTES}, "viewer").status_code == 403
    assert ask(client, world.b, "bug-writer", {"project_id": project["id"], "notes": NOTES}).status_code == 422  # another workspace's project
    assert client.post(f"{O}/{world.a.org.id}/ai/bug-writer", json={"project_id": project["id"], "notes": NOTES}).status_code == 401
