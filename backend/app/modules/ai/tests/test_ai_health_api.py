"""API-255 (provider health) and the `health` block of API-146 and API-147 (REQ-094, BL-047, I-34): a bad key or a retired model sets the
banner state, a fallback sets a passing state, a later success clears it; Org Admin only; no secret anywhere."""

import json

import pytest
from sqlalchemy import select

from app.core.canary import assert_no_canary, make_canary
from app.core.permissions import Role
from app.modules.ai.application import health, service
from app.modules.ai.domain.provider import ProviderError, ProviderResult
from app.modules.ai.domain.rules import PERMANENT_REASONS, SlidingWindow
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import AIUsage

O = "/api/v1/orgs"
OTHERS = [r.value for r in Role if r is not Role.ORG_ADMIN]
GOOD = '{"summary": "s"}'


def code(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["code"]


def get_health(client, tenant, role="org_admin"):  # type: ignore[no-untyped-def]
    return client.get(f"{O}/{tenant.org.id}/ai/health", headers=tenant.h(role))


def explain(client, tenant, role="qa_engineer"):  # type: ignore[no-untyped-def]
    return client.post(f"{O}/{tenant.org.id}/ai/explain-log", json={"log": "ERROR x"}, headers=tenant.h(role))


class Script:
    """Answers from a list: a string is a valid answer, a ProviderError is raised, a ProviderResult is returned as it is."""

    name, model = "gemini", "gemini-test"

    def __init__(self, *steps):  # type: ignore[no-untyped-def]
        self.steps = list(steps)

    def complete_json(self, **_):  # type: ignore[no-untyped-def]
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        if isinstance(step, ProviderResult):
            return step
        return ProviderResult(raw_text=step, input_tokens=5, output_tokens=2, model=self.model)


@pytest.fixture()
def use(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1_000_000))

    def install(*steps):  # type: ignore[no-untyped-def]
        provider = Script(*steps)
        monkeypatch.setattr(service, "get_provider", lambda settings=None: provider)
        return provider
    return install


def test_a_workspace_that_has_made_no_call_is_unknown(client, world) -> None:
    r = get_health(client, world.a)
    assert r.status_code == 200, r.text
    assert r.json() == {"status": "unknown", "provider": None, "detail_code": None, "fix": None, "last_call_at": None, "last_test_at": None}


def test_a_healthy_call_leaves_no_banner_and_makes_no_row(client, db, world, use) -> None:
    use(GOOD)
    assert explain(client, world.a).status_code == 200
    got = get_health(client, world.a).json()
    assert got["status"] == "unknown" and got["last_call_at"] is not None  # nothing was wrong, so nothing is recorded
    assert repo.get_settings_row(db, world.a.org.id) is None


@pytest.mark.parametrize("reason", ["http_401", "http_403", "http_404", "http_410", "key_unusable"])
def test_a_permanent_error_sets_failing_with_the_provider_and_a_fix(client, db, world, use, reason) -> None:
    use(ProviderError("down", reason=reason))
    r = explain(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is True  # the feature still answers with its manual fallback
    got = get_health(client, world.a).json()
    assert got["status"] == "failing" and got["provider"] == "gemini" and got["detail_code"] == reason and got["fix"]
    assert set(got) == {"status", "provider", "detail_code", "fix", "last_call_at", "last_test_at"}
    assert "default AI" in got["fix"]  # the server's own AI failed: this is not the workspace's key, so the text says so


def test_a_retired_model_names_the_model_fix_and_a_later_success_clears_it(client, db, world, use) -> None:
    use(ProviderError("gone", reason="http_404"), GOOD)
    explain(client, world.a)
    assert get_health(client, world.a).json()["status"] == "failing"
    assert explain(client, world.a).status_code == 200
    got = get_health(client, world.a).json()
    assert got["status"] == "ok" and got["detail_code"] is None and got["fix"] is None  # cleared by a successful call (REQ-094)


def test_a_call_that_fell_back_sets_degraded_and_a_success_clears_it(client, db, world, use) -> None:
    fell_back = ProviderResult(raw_text=GOOD, input_tokens=5, output_tokens=2, model="groq-test", provider="groq", attempts=2,
                               fallback_reason="http_503")
    use(fell_back, GOOD)
    assert explain(client, world.a).status_code == 200
    got = get_health(client, world.a).json()
    assert got["status"] == "degraded" and got["provider"] == "gemini" and got["detail_code"] == "http_503" and "second one" in got["fix"]
    explain(client, world.a)
    assert get_health(client, world.a).json()["status"] == "ok"


def test_a_passing_failure_is_degraded_not_failing(client, world, use) -> None:
    use(ProviderError("slow", reason="timeout"))
    explain(client, world.a)
    got = get_health(client, world.a).json()
    assert got["status"] == "degraded" and got["detail_code"] == "timeout" and "Nothing needs to change" in got["fix"]


def test_a_bad_answer_says_nothing_about_the_provider(client, db, world, use) -> None:
    use(ProviderError("gone", reason="http_401"), "not json", "not json")
    explain(client, world.a)
    explain(client, world.a)  # two invalid answers: the status is invalid_output
    assert get_health(client, world.a).json()["status"] == "failing"  # still the earlier state
    assert [u.status for u in db.scalars(select(AIUsage).order_by(AIUsage.created_at))] == ["error", "invalid_output"]


def test_the_permanent_reasons_are_the_ones_an_admin_must_fix() -> None:
    assert all(health.is_permanent(r) for r in PERMANENT_REASONS) and not health.is_permanent("timeout") and not health.is_permanent("http_503")
    assert not health.is_permanent(None)


def test_one_workspace_banner_does_not_show_in_another(client, world, use) -> None:
    use(ProviderError("gone", reason="http_401"))
    explain(client, world.a)
    assert get_health(client, world.a).json()["status"] == "failing" and get_health(client, world.b).json()["status"] == "unknown"


def test_the_health_never_carries_a_key_or_an_error_text(client, db, world, use) -> None:
    canary = make_canary("health")
    use(ProviderError(f"Bad key {canary}", reason="http_401"))
    explain(client, world.a)
    r = get_health(client, world.a)
    assert_no_canary(canary, r, json.dumps(r.json()))
    assert_no_canary(canary, [(row.provider, row.model, row.status, row.fallback_reason) for row in db.scalars(select(AIUsage))])


# The own key and the test connection ---------------------------------------------------------------------------------------------------------

def test_a_failed_connection_test_of_the_saved_key_is_the_health_and_a_good_one_clears_it(client, db, world) -> None:
    a = world.a
    h = a.h("org_admin")
    put = client.put(f"{O}/{a.org.id}/ai/provider", json={"provider": "anthropic", "model": "claude-test", "api_key": "fail401-0123456789"}, headers=h)
    assert put.status_code == 200
    assert client.post(f"{O}/{a.org.id}/ai/provider/test", json={}, headers=h).status_code == 422
    got = get_health(client, a).json()
    assert got["status"] == "failing" and got["detail_code"] == "http_401" and got["provider"] == "anthropic" and got["last_test_at"] is not None
    assert "key was refused" in got["fix"]
    client.put(f"{O}/{a.org.id}/ai/provider", json={"provider": "anthropic", "model": "claude-test", "api_key": "sk-good-0123456789"}, headers=h)
    assert get_health(client, a).json()["status"] == "unknown"  # a new key is untested
    assert client.post(f"{O}/{a.org.id}/ai/provider/test", json={}, headers=h).status_code == 200
    got = get_health(client, a).json()
    assert got["status"] == "ok" and got["last_test_at"] is not None and client.get(f"{O}/{a.org.id}/ai/provider", headers=h).json()["health"] == "ok"


def test_a_live_call_with_a_refused_own_key_sets_failing_and_names_the_key_fix(client, db, world, use) -> None:
    a = world.a
    h = a.h("org_admin")
    client.put(f"{O}/{a.org.id}/ai/provider", json={"provider": "anthropic", "model": "claude-test", "api_key": "fail401-0123456789"}, headers=h)
    assert explain(client, a).status_code == 200  # the feature falls back to its manual answer, it does not error
    got = get_health(client, a).json()
    assert got["status"] == "failing" and got["provider"] == "anthropic" and got["detail_code"] == "http_401"
    assert "Replace it in Settings, AI" in got["fix"]
    assert client.get(f"{O}/{a.org.id}/ai/provider", headers=h).json()["health"] == "failing"


# Permissions, unauthorized, cross tenant, and the blocks of API-146 and API-147 -----------------------------------------------------------------

@pytest.mark.parametrize("role", OTHERS)
def test_only_the_org_admin_reads_the_health_endpoint(client, world, role) -> None:
    r = get_health(client, world.a, role)
    assert r.status_code == 403 and code(r) == "forbidden"


def test_the_health_endpoint_is_401_without_a_token_and_404_for_another_workspace(client, world) -> None:
    assert client.get(f"{O}/{world.a.org.id}/ai/health").status_code == 401
    r = client.get(f"{O}/{world.b.org.id}/ai/health", headers=world.a.h("org_admin"))
    assert r.status_code == 404 and code(r) == "org_not_found"


def test_the_usage_screens_carry_the_health_block_for_an_org_admin_only(client, world, use) -> None:
    use(ProviderError("gone", reason="http_404"))
    explain(client, world.a)
    a = world.a
    for path in ("usage", "usage/summary"):
        admin = client.get(f"{O}/{a.org.id}/ai/{path}", headers=a.h("org_admin"))
        lead = client.get(f"{O}/{a.org.id}/ai/{path}", headers=a.h("qa_lead"))
        assert admin.status_code == 200 and lead.status_code == 200
        assert admin.json()["health"]["status"] == "failing" and admin.json()["health"]["detail_code"] == "http_404"
        assert lead.json()["health"] is None, path
    row = client.get(f"{O}/{a.org.id}/ai/usage", headers=a.h("org_admin")).json()["items"][0]
    assert {"provider", "attempts", "fallback_reason", "source"} <= set(row) and row["status"] == "error" and row["fallback_reason"] == "http_404"
