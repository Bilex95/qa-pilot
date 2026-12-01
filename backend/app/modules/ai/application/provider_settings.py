"""A workspace's own AI provider (API-250 to API-253, REQ-089 to REQ-092): read, save, delete and test the connection.

The key is encrypted with the one secret mechanism (`app.core.crypto`, D-095) and only its last 4 characters are kept in clear. It is
decrypted for one provider call at a time and never leaves this module in a response, a log line, an audit event or an error. The
base URL is checked against private and metadata addresses (`url_guard`) at save, at test and at every call. A workspace on its own
key never reaches the server's default providers (`service.resolve_provider`)."""

import re
import uuid

from sqlalchemy.orm import Session

from app.core import crypto
from app.core.config import Settings, get_settings
from app.core.db import utcnow
from app.core.errors import Unprocessable
from app.modules.ai.application import health, service
from app.modules.ai.domain.prompt import block
from app.modules.ai.domain.provider import ProviderError, ProviderTimeout
from app.modules.ai.domain.rules import CONNECTION_TEST_SECONDS
from app.modules.ai.infrastructure import factory, url_guard
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import WorkspaceAiSettings
from app.modules.ai.schemas.provider import PingOut, ProviderIn, ProviderOut, ProviderTestIn, ProviderTestOut
from app.modules.audit.application import service as audit

_SAFE_REASON = re.compile(r"^(http_\d{3}|timeout|connection|blocked_url|key_unusable)$")
COMPATIBLE = "openai_compatible"


def _field_error(field: str, message: str) -> Unprocessable:
    return Unprocessable("Some fields are not valid.", details=[{"loc": ["body", field], "msg": message}])


def _forget_test(row: WorkspaceAiSettings) -> None:
    row.last_test_at = row.last_test_status = row.health_status = row.health_detail_code = row.health_changed_at = None
    row.health_provider = None


def _health(db: Session, org_id: uuid.UUID, row: WorkspaceAiSettings | None, settings: Settings) -> str:
    if row is not None and row.mode == "own_key":
        if row.health_status in ("ok", "degraded", "failing"):
            return row.health_status  # moved by the test and by the workspace's own calls (REQ-094)
        return "unknown" if row.last_test_status is None else ("ok" if row.last_test_status == "ok" else "failing")
    status = service.provider_health(db, org_id, settings)[0].status
    return {"ok": "ok", "degraded": "degraded", "down": "failing"}.get(status, "unknown")


def view(db: Session, org_id: uuid.UUID, settings: Settings | None = None) -> ProviderOut:
    s = settings or get_settings()
    row = repo.get_settings_row(db, org_id)
    own = row is not None and row.mode == "own_key"
    return ProviderOut(
        mode="own_key" if own else "default",
        provider=row.provider if own and row else None,  # type: ignore[arg-type]
        model=row.model if own and row else None, base_url=row.base_url if own and row else None,
        key_last4=row.key_last4 if own and row else None,
        last_test_at=row.last_test_at if own and row else None, last_test_status=row.last_test_status if own and row else None,
        health=_health(db, org_id, row, s))  # type: ignore[arg-type]


def checked_base_url(provider: str, base_url: str | None, settings: Settings) -> str | None:
    """The base URL a provider may use: required and checked for `openai_compatible`, not allowed for the others (their address is
    fixed). 422 `validation_error` on `base_url` for a bad or blocked URL."""
    if provider != COMPATIBLE:
        if base_url:
            raise _field_error("base_url", "A base URL is only used with an OpenAI compatible provider.")
        return None
    if not base_url:
        raise _field_error("base_url", "A base URL is required for an OpenAI compatible provider.")
    try:
        url_guard.check(base_url, allow_local=not settings.is_production)
    except url_guard.UrlRejected as exc:
        raise _field_error("base_url", str(exc)) from None
    return base_url.rstrip("/")


def save(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, body: ProviderIn, settings: Settings | None = None) -> ProviderOut:
    """Save the workspace's own provider and key (a replacement is a new write). The workspace moves to its own key at once."""
    s = settings or get_settings()
    base_url = checked_base_url(body.provider, body.base_url, s)
    row = repo.get_settings_row(db, org_id)
    if row is None:
        row = WorkspaceAiSettings(org_id=org_id)
        db.add(row)
    row.mode, row.provider, row.model, row.base_url = "own_key", body.provider, body.model, base_url
    row.key_enc = crypto.encrypt(body.api_key)
    row.key_last4 = body.api_key[-4:]
    _forget_test(row)  # a new key is untested
    db.flush()
    audit.record(db, "ai.provider_saved", actor_id=actor_id, org_id=org_id, entity_type="workspace_ai_settings", entity_id=row.id,
                 data={"provider": body.provider, "model": body.model})
    db.commit()
    return view(db, org_id, s)


def delete(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID) -> None:
    """Remove the ciphertext: the workspace is back on the default AI. Without a saved key there is nothing to remove (still 204)."""
    row = repo.get_settings_row(db, org_id)
    if row is None or (row.mode != "own_key" and row.key_enc is None):
        return
    provider = row.provider
    row.mode, row.provider, row.model, row.base_url, row.key_enc, row.key_last4 = "default", None, None, None, None, None
    _forget_test(row)
    audit.record(db, "ai.provider_deleted", actor_id=actor_id, org_id=org_id, entity_type="workspace_ai_settings", entity_id=row.id,
                 data={"provider": provider})
    db.commit()


def failure_reason(exc: Exception) -> str:
    """A safe reason for a failed call: a status such as `http_401`, `timeout` or `connection`, else `error`. Never text of the answer."""
    if isinstance(exc, ProviderTimeout):
        return "timeout"
    reason = exc.reason if isinstance(exc, ProviderError) else "error"
    return reason if _SAFE_REASON.match(reason) else "error"


def test_connection(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, body: ProviderTestIn,
                    settings: Settings | None = None) -> ProviderTestOut:
    """One tiny call with a 10 second timeout (REQ-091) to the provider, model and key given, or the saved ones. It writes no usage row
    and so does not count against the daily limit. The result is audited without secrets; when the saved settings were tested it is also
    kept on the card (`last_test_at`, `last_test_status`). A failure is 422 `provider_test_failed` with a safe `reason`."""
    s = settings or get_settings()
    row = repo.get_settings_row(db, org_id)
    saved = row if row is not None and row.mode == "own_key" and row.provider else None
    provider = body.provider or (saved.provider if saved else None)
    if provider is None:
        raise _field_error("provider", "Choose a provider to test.")
    same = saved is not None and provider == saved.provider
    model = body.model or (saved.model if same and saved else None)
    if not model:
        raise _field_error("model", "Enter a model to test.")
    base_url = checked_base_url(provider, body.base_url if body.base_url is not None else (saved.base_url if same and saved else None), s)
    key = body.api_key
    if key is None and same and saved is not None and saved.key_enc:
        try:
            key = crypto.decrypt(saved.key_enc)
        except crypto.CryptoError:
            key = None
    if not key:
        raise _field_error("api_key", "Enter an API key to test.")
    tests_saved = bool(saved and same and body.api_key is None and model == saved.model and base_url == saved.base_url)

    reason: str | None = None
    try:
        provider_obj = factory.build_own(provider, model, key, base_url, settings=s, timeout=CONNECTION_TEST_SECONDS)
        provider_obj.complete_json(feature="connection_test", system="You answer with one small JSON object.",
                                   blocks=[block("task", 'Reply with the JSON object {"ok": true} and nothing else.')],
                                   output_model=PingOut, max_tokens=24)
    except Exception as exc:  # every failure becomes a safe reason; the exception text is never kept (it may echo the key)
        reason = failure_reason(exc)
    status = reason or "ok"
    if tests_saved and row is not None:
        row.last_test_at, row.last_test_status = utcnow(), status[:16]
        # the test result is the newest word on the provider's health, and it is linked from the banner (REQ-094)
        health.set_state(row, "ok" if reason is None else "failing", provider, reason)
    audit.record(db, "ai.provider_tested", actor_id=actor_id, org_id=org_id, entity_type="workspace_ai_settings",
                 entity_id=row.id if row is not None else None,
                 data={"provider": provider, "model": model, "ok": reason is None, "reason": reason, "saved": tests_saved})
    db.commit()
    if reason is not None:
        raise Unprocessable(f"The connection test failed ({reason}).", code="provider_test_failed", details={"reason": reason})
    return ProviderTestOut(ok=True)
