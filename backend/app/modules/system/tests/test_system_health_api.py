"""API-366 `GET {O}/system/health` (I-26, REQ-094, REQ-212): happy, forbidden for every role but Org Admin, cross tenant, the provider
states and that no key reaches the answer. Unauthorized (401) and the generic cross tenant check are also covered for every route by
app/core/tests/test_contract.py. A custom role with no keys cannot be tested yet: custom roles arrive with the roles issue (D-116)."""

import uuid
from datetime import timedelta

import pytest

from app.core.canary import assert_no_canary, make_canary
from app.core.config import Settings
from app.core.db import utcnow
from app.modules.ai.application import service as ai_service
from app.modules.ai.infrastructure import repository as repo

O = "/api/v1/orgs"
NOT_ADMIN = ["qa_lead", "qa_engineer", "developer", "viewer"]
KEYS = {"checked_at", "providers", "scheduler", "queue_depth", "webhook_backlog"}
PROVIDER_KEYS = {"name", "role", "model", "configured", "status", "last_call_at", "calls_24h", "errors_24h"}


def health(client, tenant, role="org_admin", org_id=None):  # type: ignore[no-untyped-def]
    return client.get(f"{O}/{org_id or tenant.org.id}/system/health", headers=tenant.h(role))


def call(db, tenant, status, provider="mock", minutes_ago=1):  # type: ignore[no-untyped-def]
    row = repo.add(db, org_id=tenant.org.id, user_id=None, feature="triage", provider=provider, model="m", status=status, input_tokens=1,
                   output_tokens=1, latency_ms=1)
    row.created_at = utcnow() - timedelta(minutes=minutes_ago)
    db.flush()


def settings(**kw):  # type: ignore[no-untyped-def]
    kw.setdefault("ai_fallback_provider", "")
    return Settings(jwt_secret="x" * 40, **kw)


def only(monkeypatch, **kw):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(ai_service, "get_settings", lambda: settings(**kw))


def test_org_admin_reads_the_health_detail_with_empty_scheduler_and_queue(client, world) -> None:
    r = health(client, world.a)
    assert r.status_code == 200, r.text
    got = r.json()
    assert set(got) == KEYS
    assert got["scheduler"] is None and got["queue_depth"] is None and got["webhook_backlog"] is None
    (provider,) = got["providers"]
    assert set(provider) == PROVIDER_KEYS
    assert (provider["name"], provider["role"], provider["configured"]) == ("mock", "primary", True)
    assert provider["status"] == "unknown" and provider["calls_24h"] == 0 and provider["last_call_at"] is None


@pytest.mark.parametrize("role", NOT_ADMIN)
def test_every_other_role_is_forbidden(client, world, role) -> None:
    r = health(client, world.a, role)
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


def test_no_token_is_401_and_a_foreign_org_is_404(client, world) -> None:
    assert client.get(f"{O}/{world.a.org.id}/system/health").status_code == 401
    r = health(client, world.a, org_id=world.b.org.id)  # an admin of A asks for B
    assert r.status_code == 404 and r.json()["error"]["code"] == "org_not_found"
    assert health(client, world.a, org_id=uuid.uuid4()).status_code == 404


def test_a_malformed_org_id_is_422(client, world) -> None:
    r = client.get(f"{O}/not-a-uuid/system/health", headers=world.a.h("org_admin"))
    assert r.status_code == 422 and "error" in r.json()


def test_the_state_comes_from_this_workspaces_calls_only(client, db, world) -> None:
    for _ in range(3):
        call(db, world.b, "error")  # trouble in B must not show in A
    call(db, world.a, "ok")
    (p,) = health(client, world.a).json()["providers"]
    assert p["status"] == "ok" and p["calls_24h"] == 1 and p["errors_24h"] == 0 and p["last_call_at"] is not None
    (q,) = health(client, world.b).json()["providers"]
    assert q["status"] == "down" and q["calls_24h"] == 3 and q["errors_24h"] == 3


@pytest.mark.parametrize(("statuses", "expected"), [
    (["ok", "ok", "ok", "ok"], "ok"),
    (["error", "ok", "ok", "ok"], "degraded"),  # the newest call failed
    (["ok", "error", "ok", "ok"], "ok"),  # one error in four is not more than a quarter
    (["ok", "error", "error", "ok"], "degraded"),  # half of them failed
    (["error", "error", "error", "ok"], "down"),  # the last three failed
])
def test_ok_degraded_and_down(client, db, world, statuses, expected) -> None:
    for i, status in enumerate(statuses):  # the first of the list is the newest
        call(db, world.a, status, minutes_ago=i + 1)
    assert health(client, world.a).json()["providers"][0]["status"] == expected


def test_old_calls_and_refused_calls_do_not_count(client, db, world) -> None:
    call(db, world.a, "error", minutes_ago=60 * 30)  # older than a day
    call(db, world.a, "rate_limited")
    call(db, world.a, "fallback")
    assert health(client, world.a).json()["providers"][0]["status"] == "unknown"


def test_a_primary_without_a_key_is_not_configured_and_the_fallback_is_listed(client, world, monkeypatch) -> None:
    only(monkeypatch, ai_provider="anthropic", anthropic_api_key="", ai_fallback_provider="gemini", gemini_api_key="g")
    primary, fallback = health(client, world.a).json()["providers"]
    assert (primary["name"], primary["role"], primary["configured"], primary["status"]) == ("anthropic", "primary", False, "not_configured")
    assert (fallback["name"], fallback["role"], fallback["configured"], fallback["status"]) == ("gemini", "fallback", True, "unknown")


def test_no_key_reaches_the_answer_or_the_log(client, world, monkeypatch, caplog) -> None:
    canary = make_canary("providerkey")
    only(monkeypatch, ai_provider="anthropic", anthropic_api_key=canary, ai_fallback_provider="gemini", gemini_api_key=canary + "2")
    r = health(client, world.a)
    assert r.status_code == 200
    assert [p["configured"] for p in r.json()["providers"]] == [True, True]
    assert_no_canary(canary, r, caplog.text)
    assert_no_canary(canary + "2", r, caplog.text)
