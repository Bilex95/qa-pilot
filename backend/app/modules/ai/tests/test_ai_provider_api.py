"""API-250 to API-253 (a workspace's own AI key, I-33) and the rule that makes it safe (REQ-092): a workspace on its own key never sends
content to a provider it did not choose. Local runs never leave the machine: the provider is the scripted stand in of test mode, a
recording fake, or a fake HTTP server on 127.0.0.1."""

import json
import logging

import pytest
from sqlalchemy import select

from app.core import crypto
from app.core.canary import assert_no_canary, make_canary
from app.core.config import Settings
from app.core.permissions import Role
from app.modules.ai.application import provider_settings, service
from app.modules.ai.domain.provider import ProviderError, ProviderResult
from app.modules.ai.domain.rules import SlidingWindow
from app.modules.ai.infrastructure import factory, url_guard
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import AIUsage, WorkspaceAiSettings
from app.modules.ai.tests.test_ai_rest_providers import Fake, openai_body
from app.modules.audit.infrastructure.models import AuditEvent

O = "/api/v1/orgs"
PUBLIC = "93.184.216.34"
URL = "https://llm.example.test/v1"
NON_ADMINS = [r.value for r in Role if r is not Role.ORG_ADMIN]
PROVIDERS = [("anthropic", "claude-test", None), ("openai", "gpt-test", None), ("gemini", "gemini-test", None),
             ("openai_compatible", "model-test", URL)]
ANSWER = json.dumps({"action": "answer", "reply": "Hello from the model.", "cited": [], "why": "", "confidence": "medium"})


def code(r) -> str:  # type: ignore[no-untyped-def]
    return r.json()["error"]["code"]


def body(provider="anthropic", model="claude-test", base_url=None, key="sk-live-0123456789ABCD"):  # type: ignore[no-untyped-def]
    out = {"provider": provider, "model": model, "api_key": key}
    if base_url:
        out["base_url"] = base_url
    return out


def put(client, tenant, role="org_admin", **kw):  # type: ignore[no-untyped-def]
    return client.put(f"{O}/{tenant.org.id}/ai/provider", json=body(**kw), headers=tenant.h(role))


def get(client, tenant, role="org_admin"):  # type: ignore[no-untyped-def]
    return client.get(f"{O}/{tenant.org.id}/ai/provider", headers=tenant.h(role))


def probe(client, tenant, payload=None, role="org_admin"):  # type: ignore[no-untyped-def]
    """API-253, the connection test."""
    return client.post(f"{O}/{tenant.org.id}/ai/provider/test", json=payload or {}, headers=tenant.h(role))


def chat(client, tenant, role="qa_engineer"):  # type: ignore[no-untyped-def]
    return client.post(f"{O}/{tenant.org.id}/ai/chat", json={"messages": [{"role": "user", "content": "Hello there"}]},
                       headers=tenant.h(role))


def audit_rows(db, tenant, action=None):  # type: ignore[no-untyped-def]
    q = select(AuditEvent).where(AuditEvent.org_id == tenant.org.id)
    if action:
        q = q.where(AuditEvent.action == action)
    return list(db.scalars(q.order_by(AuditEvent.created_at)))


def audit_text(db, tenant):  # type: ignore[no-untyped-def]
    """Everything an audit row holds, as plain data (an ORM row prints as an object, which would hide a leak from the canary check)."""
    return [(e.action, e.entity_type, e.entity_id, e.data) for e in audit_rows(db, tenant)]


def usage_rows(db, tenant):  # type: ignore[no-untyped-def]
    return list(db.scalars(select(AIUsage).where(AIUsage.org_id == tenant.org.id).order_by(AIUsage.created_at, AIUsage.id)))


@pytest.fixture(autouse=True)
def dns(monkeypatch):  # type: ignore[no-untyped-def]
    """No test needs a real DNS answer; llm.example.test is public, evil.example.test points inside."""
    names = {"llm.example.test": [PUBLIC], "evil.example.test": ["10.1.2.3"], "meta.example.test": ["169.254.169.254"],
             "localhost": ["127.0.0.1"]}

    def resolve(host: str, port: int) -> list[str]:
        if host not in names:
            raise url_guard.UrlRejected("The base URL host could not be resolved.")
        return names[host]

    monkeypatch.setattr(url_guard, "resolve", resolve)
    return names


@pytest.fixture(autouse=True)
def window(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(service, "_limiter", SlidingWindow(1000))


class Recorder:
    """A provider that records every call and either answers or raises. `source` is set like the real own key chain does."""

    def __init__(self, name: str, answer: str | Exception = ANSWER, source: str | None = None) -> None:
        self.name, self.model, self.answer, self.calls = name, f"{name}-model", answer, []
        if source:
            self.source = source

    def complete_json(self, **kw):  # type: ignore[no-untyped-def]
        self.calls.append(kw)
        if isinstance(self.answer, Exception):
            raise self.answer
        return ProviderResult(raw_text=self.answer, input_tokens=5, output_tokens=3, model=self.model)


# Read, forbidden, unauthorized, cross tenant -----------------------------------------------------------------------------------------

def test_a_workspace_without_a_key_reads_the_default_mode(client, world) -> None:
    r = get(client, world.a)
    assert r.status_code == 200, r.text
    assert set(r.json()) == {"mode", "provider", "model", "base_url", "key_last4", "last_test_at", "last_test_status", "health"}
    got = r.json()
    assert got["mode"] == "default" and got["provider"] is None and got["key_last4"] is None and got["last_test_at"] is None


@pytest.mark.parametrize("role", NON_ADMINS)
def test_only_the_org_admin_may_use_the_provider_endpoints(client, db, world, role) -> None:
    a = world.a
    assert get(client, a, role).status_code == 403 and code(get(client, a, role)) == "forbidden"
    assert put(client, a, role).status_code == 403
    assert client.delete(f"{O}/{a.org.id}/ai/provider", headers=a.h(role)).status_code == 403
    assert probe(client, a, {"provider": "anthropic", "model": "m", "api_key": "sk-0123456789"}, role).status_code == 403
    assert repo.get_settings_row(db, a.org.id) is None and audit_rows(db, a, "ai.provider_saved") == []  # nothing was written


def test_without_a_token_every_provider_endpoint_is_401(client, world) -> None:
    base = f"{O}/{world.a.org.id}/ai/provider"
    for method, url in (("GET", base), ("PUT", base), ("DELETE", base), ("POST", base + "/test")):
        r = client.request(method, url, json=body() if method in ("PUT", "POST") else None)
        assert r.status_code == 401 and code(r) == "unauthorized", (method, url)


def test_another_workspace_is_404_for_every_provider_endpoint(client, db, world) -> None:
    h = world.a.h("org_admin")
    base = f"{O}/{world.b.org.id}/ai/provider"
    for method, url in (("GET", base), ("PUT", base), ("DELETE", base), ("POST", base + "/test")):
        r = client.request(method, url, json=body() if method in ("PUT", "POST") else None, headers=h)
        assert r.status_code == 404 and code(r) == "org_not_found", (method, url)
    assert repo.get_settings_row(db, world.b.org.id) is None


# Save, replace, read -----------------------------------------------------------------------------------------------------------------

@pytest.mark.parametrize(("provider", "model", "base_url"), PROVIDERS)
def test_saving_a_key_stores_it_encrypted_and_shows_only_the_last_four(client, db, world, provider, model, base_url, caplog) -> None:
    canary = make_canary(f"save-{provider}")
    with caplog.at_level(logging.DEBUG):
        r = put(client, world.a, provider=provider, model=model, base_url=base_url, key=canary)
        g = get(client, world.a)
    assert r.status_code == 200, r.text
    got = r.json()
    assert got["mode"] == "own_key" and got["provider"] == provider and got["model"] == model and got["base_url"] == base_url
    assert got["key_last4"] == canary[-4:] and got["last_test_at"] is None and got["last_test_status"] is None and got["health"] == "unknown"
    assert g.json() == got
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None and row.key_enc is not None and canary.encode() not in row.key_enc and row.key_last4 == canary[-4:]
    assert crypto.decrypt(row.key_enc) == canary
    (event,) = audit_rows(db, world.a, "ai.provider_saved")
    assert event.data == {"provider": provider, "model": model} and event.actor_id == world.a.users[Role.ORG_ADMIN].id
    assert_no_canary(canary, r, caplog.text, audit_text(db, world.a), g)


def test_replacing_the_key_is_a_new_write(client, db, world) -> None:
    put(client, world.a, key="sk-first-key-AAAA1111")
    first = repo.get_settings_row(db, world.a.org.id).key_enc  # type: ignore[union-attr]
    r = put(client, world.a, provider="gemini", model="gemini-test", key="sk-second-key-BBBB2222")
    assert r.status_code == 200 and r.json()["key_last4"] == "2222" and r.json()["provider"] == "gemini"
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None and row.key_enc != first and crypto.decrypt(row.key_enc) == "sk-second-key-BBBB2222"  # type: ignore[arg-type]
    assert len(list(db.scalars(select(WorkspaceAiSettings).where(WorkspaceAiSettings.org_id == world.a.org.id)))) == 1
    assert len(audit_rows(db, world.a, "ai.provider_saved")) == 2


def test_a_new_key_clears_the_old_test_result(client, db, world) -> None:
    put(client, world.a, key="sk-first-key-AAAA1111")
    assert probe(client, world.a).status_code == 200 and get(client, world.a).json()["last_test_status"] == "ok"
    put(client, world.a, key="sk-second-key-BBBB2222")
    assert get(client, world.a).json()["last_test_status"] is None


@pytest.mark.parametrize("payload", [
    {}, {"provider": "anthropic", "model": "m"}, {"provider": "anthropic", "api_key": "sk-0123456789"},
    {"provider": "mistral", "model": "m", "api_key": "sk-0123456789"}, {"provider": "anthropic", "model": "", "api_key": "sk-0123456789"},
    {"provider": "anthropic", "model": "m" * 81, "api_key": "sk-0123456789"}, {"provider": "anthropic", "model": "m", "api_key": "short"},
    {"provider": "anthropic", "model": "m", "api_key": "k" * 501}, {"provider": "anthropic", "model": "m", "api_key": "        "},
    {"provider": "openai_compatible", "model": "m", "api_key": "sk-0123456789"},
    {"provider": "anthropic", "model": "m", "api_key": "sk-0123456789", "base_url": URL},
])
def test_invalid_input_is_a_422_and_nothing_is_saved(client, db, world, payload) -> None:
    r = client.put(f"{O}/{world.a.org.id}/ai/provider", json=payload, headers=world.a.h("org_admin"))
    assert r.status_code == 422 and code(r) == "validation_error", r.text
    assert "sk-0123456789" not in r.text
    assert repo.get_settings_row(db, world.a.org.id) is None and audit_rows(db, world.a, "ai.provider_saved") == []


@pytest.mark.parametrize("url", [
    "http://llm.example.test/v1", "ftp://llm.example.test/v1", "llm.example.test/v1", "https://", "https://user:pw@llm.example.test/v1",
    "https://10.0.0.1/v1", "https://192.168.1.10/v1", "https://172.16.5.5/v1", "https://169.254.169.254/latest/meta-data",
    "https://[fd00::1]/v1", "https://[::ffff:10.0.0.1]/v1", "https://metadata.google.internal/v1",
    "https://evil.example.test/v1", "https://meta.example.test/v1", "https://unknown.example.test/v1",
])
def test_a_bad_or_blocked_base_url_is_422_on_save_and_nothing_is_stored(client, db, world, url) -> None:
    """Refused in every environment (loopback is the one address that development allows, tested below)."""
    r = put(client, world.a, provider="openai_compatible", base_url=url)
    assert r.status_code == 422 and code(r) == "validation_error", r.text
    assert r.json()["error"]["details"][0]["loc"] == ["body", "base_url"]
    for echoed in ("10.0.0.1", "192.168", "172.16", "169.254", "fd00", "evil.example", "meta.example", "unknown.example", "metadata.google", "pw@"):
        assert echoed not in r.text  # the address and the host are not repeated
    assert repo.get_settings_row(db, world.a.org.id) is None and audit_rows(db, world.a, "ai.provider_saved") == []


def test_loopback_is_allowed_in_development_and_refused_in_production(client, db, world) -> None:
    from app.core.errors import Unprocessable
    assert put(client, world.a, provider="openai_compatible", base_url="http://localhost:11434/v1").status_code == 200
    assert put(client, world.a, provider="openai_compatible", base_url="https://localhost/v1").status_code == 200
    production = Settings(app_env="production", jwt_secret="x" * 40)
    for url in ("https://localhost/v1", "http://localhost:11434/v1", "http://127.0.0.1:8080/v1", "https://[::1]/v1"):
        with pytest.raises(Unprocessable):
            provider_settings.checked_base_url("openai_compatible", url, production)
    assert provider_settings.checked_base_url("openai_compatible", URL + "/", production) == URL


# Delete ------------------------------------------------------------------------------------------------------------------------------

def test_delete_removes_the_ciphertext_and_returns_to_the_default_ai(client, db, world, caplog) -> None:
    canary = make_canary("delete")
    put(client, world.a, key=canary)
    with caplog.at_level(logging.DEBUG):
        r = client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin"))
    assert r.status_code == 204 and r.content == b""
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None and row.key_enc is None and row.key_last4 is None and row.mode == "default" and row.provider is None
    got = get(client, world.a).json()
    assert got["mode"] == "default" and got["key_last4"] is None and got["provider"] is None
    assert len(audit_rows(db, world.a, "ai.provider_deleted")) == 1
    assert_no_canary(canary, r, caplog.text, audit_text(db, world.a), got)
    assert client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin")).status_code == 204  # nothing left: still 204
    assert len(audit_rows(db, world.a, "ai.provider_deleted")) == 1


def test_delete_of_a_workspace_without_a_key_changes_nothing(client, db, world) -> None:
    assert client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin")).status_code == 204
    assert repo.get_settings_row(db, world.a.org.id) is None and audit_rows(db, world.a, "ai.provider_deleted") == []


def test_deleting_one_workspace_key_leaves_the_other_workspace_alone(client, db, world) -> None:
    put(client, world.a, key="sk-org-a-key-AAAA1111")
    put(client, world.b, key="sk-org-b-key-BBBB2222")
    client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin"))
    assert get(client, world.b).json()["key_last4"] == "2222" and get(client, world.a).json()["mode"] == "default"


# Test connection ---------------------------------------------------------------------------------------------------------------------

def test_the_saved_key_is_tested_and_the_result_is_kept_and_audited(client, db, world) -> None:
    put(client, world.a)
    r = probe(client, world.a)
    assert r.status_code == 200 and r.json() == {"ok": True, "reason": None}
    got = get(client, world.a).json()
    assert got["last_test_status"] == "ok" and got["last_test_at"] and got["health"] == "ok"
    (event,) = audit_rows(db, world.a, "ai.provider_tested")
    assert event.data == {"provider": "anthropic", "model": "claude-test", "ok": True, "reason": None, "saved": True}


@pytest.mark.parametrize(("key", "reason"), [("sk-fail401-0123456789", "http_401"), ("sk-fail404-0123456789", "http_404"),
                                             ("sk-failslow-0123456789", "timeout"), ("sk-fail429-0123456789", "http_429")])
def test_a_failed_test_is_422_with_a_safe_reason_and_no_secret(client, db, world, caplog, key, reason) -> None:
    put(client, world.a, key=key)
    with caplog.at_level(logging.DEBUG):
        r = probe(client, world.a)
    assert r.status_code == 422 and code(r) == "provider_test_failed", r.text
    assert r.json()["error"]["details"] == {"reason": reason} and reason in r.json()["error"]["message"]
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None and row.last_test_status == reason and row.last_test_at is not None
    assert get(client, world.a).json()["health"] == "failing"
    (event,) = audit_rows(db, world.a, "ai.provider_tested")
    assert event.data["ok"] is False and event.data["reason"] == reason
    assert_no_canary(key, r, caplog.text, audit_text(db, world.a), get(client, world.a))
    assert "llm.example.test" not in r.text


def test_an_unsaved_key_can_be_tested_without_saving_it(client, db, world) -> None:
    r = probe(client, world.a, {"provider": "gemini", "model": "gemini-test", "api_key": "sk-fail401-0123456789"})
    assert r.status_code == 422 and r.json()["error"]["details"] == {"reason": "http_401"}
    assert repo.get_settings_row(db, world.a.org.id) is None  # nothing saved, nothing kept
    assert probe(client, world.a, {"provider": "gemini", "model": "gemini-test", "api_key": "sk-0123456789"}).status_code == 200
    assert repo.get_settings_row(db, world.a.org.id) is None
    (a, b) = audit_rows(db, world.a, "ai.provider_tested")
    assert a.data["saved"] is False and b.data["saved"] is False


def test_testing_new_values_does_not_overwrite_the_card_of_the_saved_key(client, db, world) -> None:
    put(client, world.a, key="sk-saved-key-AAAA1111")
    probe(client, world.a)
    assert probe(client, world.a, {"api_key": "sk-fail401-0123456789"}).status_code == 422
    assert get(client, world.a).json()["last_test_status"] == "ok"  # the saved key was not the one that failed


def test_a_test_needs_a_provider_a_model_and_a_key(client, world) -> None:
    for payload in ({}, {"provider": "anthropic"}, {"provider": "anthropic", "model": "m"}, {"api_key": "sk-0123456789"},
                    {"provider": "openai_compatible", "model": "m", "api_key": "sk-0123456789"},
                    {"provider": "anthropic", "model": "m", "api_key": "short"}, {"provider": "nope"}):
        r = probe(client, world.a, payload)
        assert r.status_code == 422 and code(r) == "validation_error", payload


def test_a_key_saved_for_one_provider_is_not_sent_to_another(client, world) -> None:
    put(client, world.a, provider="anthropic", key="sk-anthropic-key-0001")
    r = probe(client, world.a, {"provider": "openai", "model": "gpt-test"})
    assert r.status_code == 422 and code(r) == "validation_error"  # the saved key belongs to anthropic: never reused for openai


@pytest.mark.parametrize("url", ["https://10.0.0.1/v1", "https://169.254.169.254/v1", "https://evil.example.test/v1",
                                 "http://llm.example.test/v1", "https://metadata.google.internal/v1"])
def test_the_test_refuses_a_blocked_base_url_before_any_call(client, world, url, monkeypatch) -> None:
    called: list[str] = []
    monkeypatch.setattr(factory, "build_own", lambda *a, **k: called.append("built"))
    r = probe(client, world.a, {"provider": "openai_compatible", "model": "m", "base_url": url, "api_key": "sk-0123456789"})
    assert r.status_code == 422 and code(r) == "validation_error" and called == []


def test_the_test_makes_one_call_with_a_ten_second_limit_and_costs_nothing(client, db, world, monkeypatch) -> None:
    seen = {}

    def build(provider, model, key, base_url, *, settings=None, timeout=30):  # type: ignore[no-untyped-def]
        seen.update(provider=provider, model=model, key=key, timeout=timeout)
        seen["rec"] = Recorder(provider, "{}")
        return seen["rec"]

    monkeypatch.setattr(factory, "build_own", build)
    put(client, world.a, key="sk-ten-seconds-0123")
    assert probe(client, world.a).status_code == 200
    assert seen["timeout"] == 10 and seen["key"] == "sk-ten-seconds-0123" and len(seen["rec"].calls) == 1
    assert usage_rows(db, world.a) == []  # no usage row: not counted against the daily limit
    assert repo.calls_since(db, world.a.org.id, service._start_of_today(service.utcnow())) == 0


def test_a_test_does_not_use_a_day_of_calls_when_the_limit_is_reached(client, db, world) -> None:
    world.a.org.ai_daily_limit = 0
    db.flush()
    put(client, world.a)
    assert probe(client, world.a).status_code == 200


def test_a_provider_that_echoes_the_key_never_puts_it_in_the_answer(client, db, world, monkeypatch, caplog) -> None:
    """Real HTTP path against a fake server whose 401 body repeats the key; the reason is only `http_401`."""
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    fake = Fake()
    canary = make_canary("echo")
    try:
        fake.script = [(401, json.dumps({"error": f"Incorrect API key provided: {canary} at {fake.url}"}).encode(), 0)]
        with caplog.at_level(logging.DEBUG):
            r = probe(client, world.a, {"provider": "openai_compatible", "model": "m", "base_url": f"{fake.url}/v1", "api_key": canary})
        assert r.status_code == 422 and r.json()["error"]["details"] == {"reason": "http_401"}
        assert fake.requests[0]["headers"]["authorization"] == f"Bearer {canary}" and fake.requests[0]["path"] == "/v1/chat/completions"
        assert_no_canary(canary, r, caplog.text, audit_text(db, world.a))
        assert fake.url not in r.text and fake.url not in json.dumps([e.data for e in audit_rows(db, world.a)])
    finally:
        fake.close()


@pytest.mark.parametrize(("status", "reason"), [(401, "http_401"), (404, "http_404"), (403, "http_403"), (429, "http_429"),
                                                (500, "http_500"), (503, "http_503"), (302, "http_302")])
def test_recorded_provider_answers_become_safe_reasons(client, world, monkeypatch, status, reason) -> None:
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    fake = Fake()
    try:
        fake.script = [(status, b'{"error": "x"}', 0)]
        r = probe(client, world.a, {"provider": "openai_compatible", "model": "m", "base_url": f"{fake.url}/v1", "api_key": "sk-0123456789"})
        assert r.status_code == 422 and r.json()["error"]["details"] == {"reason": reason}
        assert len(fake.requests) == 1  # the test never retries
    finally:
        fake.close()


def test_a_recorded_good_answer_passes_and_an_unusable_one_still_proves_the_connection(client, world, monkeypatch) -> None:
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    fake = Fake()
    try:
        fake.script = [(200, openai_body('{"ok": true}'), 0), (200, b"not json at all", 0)]
        payload = {"provider": "openai_compatible", "model": "m", "base_url": f"{fake.url}/v1", "api_key": "sk-0123456789"}
        assert probe(client, world.a, payload).status_code == 200
        assert probe(client, world.a, payload).status_code == 200  # the key and model work; the content is not what is being tested
        assert fake.requests[0]["body"]["model"] == "m"
    finally:
        fake.close()


def test_a_slow_provider_is_a_timeout_reason(client, world, monkeypatch) -> None:
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    fake = Fake()
    real = factory.OpenAICompatibleProvider
    try:
        fake.script = [(200, b"{}", 2.0)]
        monkeypatch.setattr(factory, "OpenAICompatibleProvider",
                            lambda key, model, url, timeout, guard_local=None: real(key, model, url, 0.3, guard_local))
        r = probe(client, world.a, {"provider": "openai_compatible", "model": "m", "base_url": f"{fake.url}/v1", "api_key": "sk-0123456789"})
        assert r.status_code == 422 and r.json()["error"]["details"] == {"reason": "timeout"}
    finally:
        fake.close()


# The default AI, own keys, and no cross fallback (REQ-088, REQ-092) -------------------------------------------------------------------------

@pytest.fixture()
def default_ai(monkeypatch):  # type: ignore[no-untyped-def]
    """The server's default chain, as a recorder. Any call to it from a workspace on its own key is a failure."""
    rec = Recorder("gemini")
    monkeypatch.setattr(service, "get_provider", lambda settings=None: rec)
    return rec


@pytest.fixture()
def own_ai(monkeypatch):  # type: ignore[no-untyped-def]
    """What `build_own` makes, as recorders per key, wrapped like the real chain (one provider, retry only on the same provider)."""
    made: dict[str, Recorder] = {}

    def build(provider, model, key, base_url, *, settings=None, timeout=30):  # type: ignore[no-untyped-def]
        made.setdefault(key, Recorder(provider))
        made[key].model = model
        return made[key]

    monkeypatch.setattr(factory, "build_own", build)
    return made


def test_a_workspace_without_a_key_uses_the_default_ai_and_the_row_says_so(client, db, world, default_ai, own_ai) -> None:
    r = chat(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is False and len(default_ai.calls) == 1 and own_ai == {}
    (row,) = usage_rows(db, world.a)
    assert (row.source, row.provider) == ("default", "gemini")
    listed = client.get(f"{O}/{world.a.org.id}/ai/usage", headers=world.a.h("qa_lead")).json()
    assert listed["items"][0]["source"] == "default"


def test_a_workspace_on_its_own_key_calls_only_its_own_provider(client, db, world, default_ai, own_ai) -> None:
    put(client, world.a, provider="openai", model="gpt-test", key="sk-org-a-0123456789")
    r = chat(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is False and r.json()["provider"] == "openai"
    assert default_ai.calls == [] and len(own_ai["sk-org-a-0123456789"].calls) == 1
    (row,) = usage_rows(db, world.a)
    assert (row.source, row.provider, row.model, row.status) == ("own_key", "openai", "gpt-test", "ok")
    assert client.get(f"{O}/{world.a.org.id}/ai/usage", headers=world.a.h("qa_lead")).json()["items"][0]["source"] == "own_key"


def test_org_b_can_not_use_org_a_s_key(client, db, world, default_ai, own_ai) -> None:
    put(client, world.a, provider="openai", model="gpt-test", key="sk-org-a-0123456789")
    r = chat(client, world.b)  # org B has no key of its own
    assert r.status_code == 200
    assert "sk-org-a-0123456789" not in own_ai and len(default_ai.calls) == 1  # B was served by the default AI, never with A's key
    assert [u.source for u in usage_rows(db, world.b)] == ["default"]
    # and B saving its own key does not touch A
    put(client, world.b, provider="gemini", model="g", key="sk-org-b-0123456789")
    chat(client, world.a)
    chat(client, world.b)
    assert len(own_ai["sk-org-a-0123456789"].calls) == 1 and len(own_ai["sk-org-b-0123456789"].calls) == 1  # each only its own key
    assert len(default_ai.calls) == 1  # still only the one call of org B before it had a key


def test_a_failing_own_key_ends_in_the_manual_fallback_and_never_reaches_the_default_ai(client, db, world, default_ai, own_ai) -> None:
    own = Recorder("anthropic", ProviderError("The AI provider failed (HTTP 401).", reason="http_401"))
    own_ai["sk-org-a-0123456789"] = own  # what the workspace's own provider will be
    put(client, world.a, provider="anthropic", key="sk-org-a-0123456789")
    r = chat(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is True
    assert len(own.calls) == 1 and default_ai.calls == []  # the content went nowhere else
    row = usage_rows(db, world.a)[-1]
    assert (row.source, row.provider, row.status) == ("own_key", "anthropic", "error")


def test_the_server_chain_is_never_behind_a_workspace_key_even_when_it_is_fully_configured(client, db, world, monkeypatch) -> None:
    """The real factory, not a recorder: with Gemini and Groq configured on the server and a workspace on its own key, the provider the
    workspace gets has exactly one provider inside and says so."""
    put(client, world.a, provider="openai", model="gpt-test", key="sk-org-a-0123456789")
    server = Settings(ai_provider="gemini", ai_fallback_provider="openai_compatible", gemini_api_key="g" * 20, openai_compat_api_key="o" * 20,
                      openai_compat_base_url="https://api.example.test/v1", openai_compat_model="m", jwt_secret="x" * 40)
    own = service.resolve_provider(db, world.a.org.id, server)
    assert own.name == "openai" and own._secondary is None and own.source == "own_key"  # type: ignore[attr-defined]
    other = service.resolve_provider(db, world.b.org.id, server)
    assert other.name == "gemini" and other._secondary is not None and other.source == "default"  # type: ignore[attr-defined]


def test_real_http_failure_of_the_own_key_sends_nothing_to_the_default_providers(client, db, world, monkeypatch) -> None:
    """Two fake servers. The server's Gemini is one, the workspace's own provider the other. The own one answers 401; the default one
    must receive no request at all (REQ-092)."""
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    default_server, own_server = Fake(), Fake()
    settings = Settings(ai_provider="gemini", ai_fallback_provider="", gemini_api_key="g" * 20, gemini_base_url=default_server.url,
                        jwt_secret="x" * 40)
    monkeypatch.setattr(service, "get_provider", lambda s=None: factory.get_provider(settings))
    try:
        put(client, world.a, provider="openai_compatible", model="m", base_url=own_server.url + "/v1", key="sk-org-a-0123456789")
        own_server.script = [(401, b"{}", 0)]
        r = chat(client, world.a)
        assert r.status_code == 200 and r.json()["fallback"] is True
        assert len(own_server.requests) == 1 and default_server.requests == []
        assert (usage_rows(db, world.a)[-1].source, usage_rows(db, world.a)[-1].status) == ("own_key", "error")
        # a 503 is retried on the same provider only (the retry wait is shortened for the test)
        monkeypatch.setattr("app.modules.ai.infrastructure.chain.BACKOFF_BASE_SECONDS", 0.0)
        monkeypatch.setattr("app.modules.ai.infrastructure.chain.BACKOFF_JITTER_SECONDS", 0.0)
        own_server.script = [(503, b"{}", 0), (503, b"{}", 0)]
        assert chat(client, world.a).json()["fallback"] is True
        assert len(own_server.requests) == 3 and default_server.requests == []
        # and the default workspace does use the default server
        default_server.script = [(200, json.dumps({"candidates": [{"content": {"parts": [{"text": ANSWER}]}}]}).encode(), 0)]
        assert chat(client, world.b).json()["fallback"] is False and len(default_server.requests) == 1 and len(own_server.requests) == 3
    finally:
        default_server.close()
        own_server.close()


def test_a_call_to_a_base_url_that_became_private_is_refused_at_call_time(client, db, world, default_ai, monkeypatch, dns) -> None:
    monkeypatch.setattr(factory, "stub_enabled", lambda settings=None: False)
    put(client, world.a, provider="openai_compatible", model="m", base_url=URL, key="sk-org-a-0123456789")
    dns["llm.example.test"] = ["10.0.0.5"]  # the name moved after the save
    import httpx
    monkeypatch.setattr(httpx.Client, "post", lambda *a, **k: pytest.fail("a request left for a private address"))
    r = chat(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is True and default_ai.calls == []
    row = usage_rows(db, world.a)[-1]
    assert row.status == "error" and row.fallback_reason == "blocked_url" and row.source == "own_key"


def test_a_key_that_cannot_be_decrypted_fails_to_the_manual_fallback_not_to_the_default_ai(client, db, world, default_ai) -> None:
    put(client, world.a)
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None
    row.key_enc = b"\x01\x02xx" + b"\x00" * 40  # a value no key can open (the server key changed)
    db.flush()
    r = chat(client, world.a)
    assert r.status_code == 200 and r.json()["fallback"] is True and default_ai.calls == []
    assert usage_rows(db, world.a)[-1].source == "own_key"


def test_after_the_key_is_deleted_the_workspace_is_served_by_the_default_ai_again(client, db, world, default_ai, own_ai) -> None:
    put(client, world.a, key="sk-org-a-0123456789")
    chat(client, world.a)
    client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin"))
    chat(client, world.a)
    assert len(own_ai["sk-org-a-0123456789"].calls) == 1 and len(default_ai.calls) == 1
    assert [u.source for u in usage_rows(db, world.a)] == ["own_key", "default"]


def test_setup_names_the_source_and_the_last_four(client, world, own_ai) -> None:
    before = client.get(f"{O}/{world.a.org.id}/ai/setup", headers=world.a.h("viewer")).json()
    assert before["source"] == "default" and before["key_last4"] is None
    put(client, world.a, provider="openai", model="gpt-test", key="sk-org-a-0123456789")
    got = client.get(f"{O}/{world.a.org.id}/ai/setup", headers=world.a.h("viewer")).json()
    assert got["source"] == "own_key" and got["provider"] == "openai" and got["model"] == "gpt-test" and got["key_last4"] == "6789"
    assert "sk-org-a" not in json.dumps(got)


def test_the_own_key_features_still_count_against_the_daily_limit_and_the_switch(client, db, world, own_ai) -> None:
    put(client, world.a, key="sk-org-a-0123456789")
    world.a.org.ai_daily_limit = 1
    db.flush()
    assert chat(client, world.a).status_code == 200
    assert chat(client, world.a).status_code == 429
    world.a.org.ai_enabled = False
    db.flush()
    assert chat(client, world.a).status_code == 403


# The key is nowhere ------------------------------------------------------------------------------------------------------------------

def test_the_canary_key_is_in_no_response_log_audit_event_or_usage_row(client, db, world, caplog, monkeypatch) -> None:
    canary = make_canary("everywhere")
    seen: list[object] = []
    with caplog.at_level(logging.DEBUG):
        seen.append(put(client, world.a, key=canary))
        seen.append(get(client, world.a))
        seen.append(probe(client, world.a))
        seen.append(chat(client, world.a))
        seen.append(client.get(f"{O}/{world.a.org.id}/ai/setup", headers=world.a.h("org_admin")))
        seen.append(client.get(f"{O}/{world.a.org.id}/ai/usage", headers=world.a.h("org_admin")))
        seen.append(client.get(f"{O}/{world.a.org.id}/ai/usage/summary", headers=world.a.h("org_admin")))
        seen.append(client.get(f"{O}/{world.a.org.id}/audit-events", headers=world.a.h("org_admin")))
        seen.append(put(client, world.a, provider="openai_compatible", base_url="https://10.0.0.1/v1", key=canary))  # an error response
        seen.append(client.put(f"{O}/{world.a.org.id}/ai/provider", json={"provider": "anthropic", "model": "m", "api_key": canary + "x" * 500},
                               headers=world.a.h("org_admin")))  # too long: a validation error
        seen.append(client.delete(f"{O}/{world.a.org.id}/ai/provider", headers=world.a.h("org_admin")))
    for response in seen:
        assert_no_canary(canary, response)
    assert_no_canary(canary, None, caplog.text, audit_text(db, world.a),
                     [(u.provider, u.model, u.fallback_reason) for u in usage_rows(db, world.a)])
    # the database holds only ciphertext while the key is saved
    put(client, world.a, key=canary)
    row = repo.get_settings_row(db, world.a.org.id)
    assert row is not None and row.key_enc is not None and canary.encode() not in row.key_enc and row.key_last4 == canary[-4:]


def test_the_view_is_built_without_any_key_field() -> None:
    from app.modules.ai.schemas.provider import ProviderOut
    assert not {"api_key", "key", "key_enc"} & set(ProviderOut.model_fields)


def test_failure_reason_only_ever_returns_a_safe_word() -> None:
    from app.modules.ai.domain.provider import ProviderTimeout
    assert provider_settings.failure_reason(ProviderTimeout("x")) == "timeout"
    assert provider_settings.failure_reason(ProviderError("sk-secret", reason="http_401")) == "http_401"
    assert provider_settings.failure_reason(ProviderError("m", reason="sk-secret-key")) == "error"
    assert provider_settings.failure_reason(ProviderError("m", reason="connection")) == "connection"
    assert provider_settings.failure_reason(RuntimeError("sk-secret")) == "error"
