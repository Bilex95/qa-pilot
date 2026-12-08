"""API-243 (the AI home, REQ-084, I-37): the figures equal the usage rows (a known seed), the waiting cards are the caller's own and name
their record, every role reads, health is for the Org Admin only, and happy, invalid, unauthorized, cross tenant, empty and speed."""

import time
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.core.db import utcnow
from app.core.permissions import Role
from app.modules.ai.domain.rules import MINUTES_SAVED, minutes_saved
from app.modules.ai.infrastructure.models import AiProposal, AIUsage
from app.modules.ai.tests.test_ai_proposals_api import bug_payload, card, cases_payload, comment_payload, data  # noqa: F401
from app.modules.orgs.infrastructure.models import Organization
from app.seed.__main__ import seed
from app.seed.tests.test_seed import PW

O = "/api/v1/orgs"
KEYS = {"range", "ai_enabled", "by_feature", "waiting", "acceptance_rate", "est_minutes_saved", "estimate_note", "minutes_per_feature",
        "usage", "health"}
ROLES = [r.value for r in Role]


def home(client, tenant, role="org_admin", query=""):  # type: ignore[no-untyped-def]
    return client.get(f"{O}/{tenant.org.id}/ai/home{query}", headers=tenant.h(role))


def add_usage(db, tenant, feature, outcome=None, status="ok", days=0) -> None:  # type: ignore[no-untyped-def]
    db.add(AIUsage(org_id=tenant.org.id, feature=feature, provider="mock", model="mock", status=status, outcome=outcome,
                   created_at=utcnow() - timedelta(days=days)))
    db.flush()


def test_the_figures_equal_the_known_seeded_rows(client, db) -> None:
    seed(db, "ai-usage", PW)
    seed(db, "ai-usage", PW)  # idempotent
    org = db.scalars(select(Organization).where(Organization.slug == "lumen")).one()
    login = client.post("/api/v1/auth/login", json={"email": "amara@lumenfreight.test", "password": PW})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    week = client.get(f"{O}/{org.id}/ai/home", headers=headers).json()
    assert {f["feature"]: f["calls"] for f in week["by_feature"]} == {
        "ask": 5, "bug_writer": 6, "duplicates": 3, "test_cases": 2, "triage": 4}  # the refused call is not counted
    bug_writer = next(f for f in week["by_feature"] if f["feature"] == "bug_writer")
    assert (bug_writer["accepted"], bug_writer["edited"], bug_writer["discarded"]) == (3, 1, 1)
    assert week["acceptance_rate"] == 89  # 8 of 9 decided, duplicate checks and chat left out
    assert week["est_minutes_saved"] == 4 * 5 + 2 * 2 + 2 * 10 + 1 * 3
    assert "estimate" in week["estimate_note"].lower()
    assert week["usage"]["used_today"] == 11

    month = client.get(f"{O}/{org.id}/ai/home?range=30d", headers=headers).json()
    assert sum(f["calls"] for f in month["by_feature"]) == 21
    assert (month["acceptance_rate"], month["est_minutes_saved"]) == (90, 62)

    # the same rows as the usage screen
    summary = client.get(f"{O}/{org.id}/ai/usage/summary?from={(utcnow() - timedelta(days=6)).date()}", headers=headers).json()
    assert {t["feature"]: t["calls"] for t in summary["totals_by_feature"]} == {f["feature"]: f["calls"] for f in week["by_feature"]}
    assert summary["used_today"] == week["usage"]["used_today"]


def test_the_minutes_table_is_the_documented_one() -> None:
    assert MINUTES_SAVED == {"bug_writer": 5, "triage": 2, "duplicates": 3, "test_cases": 10, "release_summary": 15, "explain_log": 5,
                             "report": 20}
    assert minutes_saved({"bug_writer": 2, "ask": 9}) == 10  # chat has no accept step


@pytest.mark.parametrize("role", ROLES)
def test_every_role_reads_it_and_only_the_org_admin_sees_health(client, world, role) -> None:
    r = home(client, world.a, role)
    assert r.status_code == 200, r.text
    assert set(r.json()) == KEYS
    assert (r.json()["health"] is not None) == (role == "org_admin")


def test_an_empty_workspace_has_zeros_and_no_rate(client, world) -> None:
    got = home(client, world.a).json()
    assert (got["by_feature"], got["waiting"], got["acceptance_rate"], got["est_minutes_saved"]) == ([], [], None, 0)
    assert got["usage"] == {"used_today": 0, "daily_limit": world.a.org.ai_daily_limit}
    assert got["range"] == "7d" and got["ai_enabled"] is True


def test_another_workspace_rows_never_count(client, db, world) -> None:
    add_usage(db, world.b, "bug_writer", "accepted")
    assert home(client, world.a).json()["by_feature"] == []
    assert home(client, world.b).json()["est_minutes_saved"] == 5


def test_invalid_range_unauthorized_and_cross_tenant(client, world) -> None:
    assert home(client, world.a, query="?range=1y").status_code == 422
    assert client.get(f"{O}/{world.a.org.id}/ai/home").status_code == 401
    r = client.get(f"{O}/{world.a.org.id}/ai/home", headers=world.b.h("org_admin"))
    assert r.status_code == 404
    assert client.get(f"{O}/{uuid.uuid4()}/ai/home", headers=world.a.h("org_admin")).status_code == 404


def test_waiting_cards_are_mine_pending_and_name_their_record(client, db, world, data) -> None:  # noqa: F811
    a = world.a
    comment = card(client, a, "add_comment", comment_payload(data))
    created = card(client, a, "create_bug", bug_payload(data))
    cases = card(client, a, "generate_test_cases", cases_payload(data))
    other = card(client, a, "add_comment", comment_payload(data), role="developer")
    gone = card(client, a, "add_comment", comment_payload(data))
    db.execute(update(AiProposal).where(AiProposal.id == uuid.UUID(gone["id"])).values(expires_at=utcnow() - timedelta(minutes=1)))

    waiting = home(client, a, "qa_engineer").json()["waiting"]
    by_id = {w["proposal_id"]: w for w in waiting}
    assert set(by_id) == {comment["id"], created["id"], cases["id"]} and other["id"] not in by_id
    assert (by_id[comment["id"]]["entity_type"], by_id[comment["id"]]["entity_ref"]) == ("bug", data["bug"]["key"])
    assert (by_id[created["id"]]["entity_type"], by_id[created["id"]]["entity_ref"]) == ("project", data["project"]["key"])
    assert by_id[cases["id"]]["entity_ref"] == data["project"]["key"]
    assert by_id[comment["id"]]["title"] == f"Add a comment to {data['bug']['key']}"
    assert home(client, a, "viewer").json()["waiting"] == []


def test_a_failing_provider_shows_in_the_health_block(client, db, world) -> None:
    from app.modules.ai.application import health

    health.note_call(db, world.a.org.id, status="error", primary="anthropic", answered_by="anthropic", fallback_reason="http_401")
    db.commit()
    got = home(client, world.a).json()["health"]
    assert (got["status"], got["detail_code"]) == ("failing", "http_401")


def test_it_answers_fast_with_a_busy_week(client, db, world) -> None:
    db.add_all([AIUsage(org_id=world.a.org.id, feature="bug_writer", provider="mock", model="mock", status="ok", outcome="accepted",
                        created_at=utcnow() - timedelta(minutes=i)) for i in range(5000)])
    db.flush()
    times = []
    for _ in range(20):
        started = time.perf_counter()
        assert home(client, world.a).status_code == 200
        times.append(time.perf_counter() - started)
    assert sorted(times)[18] < 0.3, times  # p95 (REQ-211)
