"""Provider health for the Org Admin banner (API-255, REQ-094, BL-047). It is kept on the workspace's settings row and moved by the calls
the workspace really makes (`note_call`, from `service.record`) and by its connection test:

* a call that was answered by the first provider clears the state (`ok`);
* a call that fell back to the second provider, or failed for a passing reason (a timeout, a busy provider), sets `degraded`;
* a call that failed with a permanent reason (a bad key, a retired model, a blocked address) sets `failing`;
* a call that returned an invalid answer says nothing about the provider and changes nothing.

No provider is called here. The text never holds a key, a URL or an answer: only the provider name, a safe code and a fixed fix."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.ai.domain.rules import PERMANENT_REASONS
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import AIUsage, WorkspaceAiSettings

_OWN = {
    "http_401": "The key was refused. Replace it in Settings, AI, then press Test connection.",
    "http_403": "The key was refused. Check that it may use this model, replace it in Settings, AI, then press Test connection.",
    "http_404": "The model was not found or has been retired. Choose a current model in Settings, AI, then press Test connection.",
    "http_410": "The model has been retired. Choose a current model in Settings, AI, then press Test connection.",
    "http_400": "The provider refused the request. Check the model name in Settings, AI, then press Test connection.",
    "http_402": "The provider account has no credit left. Add credit with the provider, then press Test connection.",
    "key_unusable": "The saved key cannot be read. Save the key again in Settings, AI.",
    "blocked_url": "The base URL is not allowed. Check it in Settings, AI.",
}
_DEFAULT_PERMANENT = ("QA Pilot's default AI is not accepting requests. This is not caused by your settings. Your AI tools use the "
                      "manual fallback until it recovers, or you can add your own key in Settings, AI.")
_PASSING = "The provider did not answer in time or was busy. Nothing needs to change unless this continues."
_FELL_BACK = "The first provider did not answer, so a second one did. Nothing needs to change unless this continues."


@dataclass(frozen=True)
class HealthView:
    status: str  # ok, degraded, failing, unknown
    provider: str | None
    detail_code: str | None
    fix: str | None
    last_call_at: datetime | None
    last_test_at: datetime | None


def is_permanent(code: str | None) -> bool:
    return bool(code) and code in PERMANENT_REASONS


def fix_for(status: str, code: str | None, *, own_key: bool, fell_back: bool = False) -> str | None:
    """The one fixed sentence that says what to do (never built from a response)."""
    if status in ("ok", "unknown"):
        return None
    if is_permanent(code):
        return _OWN.get(code or "") if own_key else _DEFAULT_PERMANENT
    return _FELL_BACK if fell_back else _PASSING


def set_state(row: WorkspaceAiSettings, status: str, provider: str | None, code: str | None) -> None:
    """Move the state; `health_changed_at` is the time it last changed."""
    if (row.health_status, row.health_detail_code, row.health_provider) != (status, code, provider):
        row.health_changed_at = utcnow()
    row.health_status, row.health_provider, row.health_detail_code = status, provider, (code or None) and code[:24]


def note_call(db: Session, org_id: uuid.UUID, *, status: str, primary: str, answered_by: str, fallback_reason: str | None) -> None:
    """Update the state from one finished call (called by `service.record` before it commits). `primary` is the provider asked first."""
    if status == "ok" and not fallback_reason:
        row = repo.get_settings_row(db, org_id)
        if row is not None and row.health_status not in (None, "ok"):
            set_state(row, "ok", answered_by, None)  # cleared by a successful call (REQ-094); no row is made for a healthy workspace
        return
    if status not in ("ok", "error"):
        return  # invalid output or a local fallback says nothing about the provider
    code = (fallback_reason or "").split(">")[0] or None  # the first provider's reason; the call either fell back or failed outright
    set_state(repo.get_or_create_settings_row(db, org_id), "failing" if is_permanent(code) else "degraded", primary, code)


def view(db: Session, org_id: uuid.UUID) -> HealthView:
    row = repo.get_settings_row(db, org_id)
    last_call = db.scalar(select(func.max(AIUsage.created_at)).where(
        AIUsage.org_id == org_id, AIUsage.status.in_(("ok", "error", "invalid_output")), AIUsage.provider != "local"))
    status = row.health_status if row is not None and row.health_status else "unknown"
    code = row.health_detail_code if row is not None else None
    own = row is not None and row.mode == "own_key"
    return HealthView(status=status, provider=row.health_provider if row is not None and status != "unknown" else None,
                      detail_code=code if status in ("degraded", "failing") else None,
                      fix=fix_for(status, code, own_key=own, fell_back=status == "degraded" and not is_permanent(code)),
                      last_call_at=last_call, last_test_at=row.last_test_at if row is not None else None)
