"""The AI service (AI_SPEC section 1): the one place every AI feature goes through. It checks the switch and the limits, builds nothing
itself (the feature gives it a task and tagged blocks), asks the provider, validates the answer with Pydantic, retries once, falls back,
and writes one usage row per call. AI only suggests (REQ-049): nothing here saves anything for the caller."""

import logging
import time
import uuid
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Protocol

from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session

from app.core import crypto
from app.core.config import Settings, get_settings
from app.core.db import utcnow
from app.core.errors import Conflict, Forbidden, NotFound, RateLimited
from app.core.logging import log_event
from app.core.pagination import PageParams, paginate
from app.modules.ai.application import health, instructions
from app.modules.ai.domain.prompt import Block, system_prompt
from app.modules.ai.domain.provider import AIProvider, ProviderError, ProviderResult
from app.modules.ai.domain.rules import FEATURES, OUTCOMES, SlidingWindow, acceptance_rate
from app.modules.ai.infrastructure import factory
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.factory import get_provider
from app.modules.ai.infrastructure.models import AiFeatureSetting, AIUsage


class Organization(Protocol):
    """The three things of a workspace that the AI service reads (the request context's organization has them): the AI module never
    imports the organizations module."""

    id: uuid.UUID
    ai_enabled: bool
    ai_daily_limit: int

log = logging.getLogger("app.ai")
_limiter: SlidingWindow | None = None


def limiter() -> SlidingWindow:
    """One window per process (documented limit for several backend processes, D-012)."""
    global _limiter
    if _limiter is None:
        _limiter = SlidingWindow(get_settings().ai_user_rate_per_minute)
    return _limiter


@dataclass(frozen=True)
class AIResult[T: BaseModel]:
    value: T  # the validated answer, or the feature's fallback
    fallback: bool  # True when `value` is the fallback ("AI could not produce a suggestion. You can continue manually.")
    usage_id: uuid.UUID  # for the outcome call (API-148) and for `ai_usage_id` when the suggestion is saved
    status: str


def _start_of_today(now: datetime) -> datetime:
    return now.astimezone(UTC).replace(hour=0, minute=0, second=0, microsecond=0)


def usage_counts(db: Session, org_id: uuid.UUID) -> tuple[int, int]:
    """Public contract for Plan and usage: calls that count against the daily limit today (UTC) and in the last 30 days."""
    now = utcnow()
    return repo.calls_since(db, org_id, _start_of_today(now)), repo.calls_since(db, org_id, now - timedelta(days=30))


def _refuse(db: Session, org: Organization, user_id: uuid.UUID, feature: str, provider: AIProvider, message: str, code: str,
            retry_after: int, details: dict[str, object] | None = None) -> RateLimited:
    repo.add(db, org_id=org.id, user_id=user_id, feature=feature, provider=provider.name, model=provider.model, status="rate_limited",
             input_tokens=0, output_tokens=0, latency_ms=0, source=source_of(provider))
    db.commit()
    log_event(log, "ai_call", feature=feature, provider=provider.name, model=provider.model, status="rate_limited", reason=code)
    return RateLimited(message, retry_after=retry_after, code=code, details=details)


def current_provider(settings: Settings | None = None) -> AIProvider:
    """The server's default provider chain. Features of a workspace go through `resolve_provider`; `get_provider` of this module is the
    one patch point for tests (D-086)."""
    return get_provider(settings)


def source_of(provider: AIProvider) -> str:
    """`own_key` for a workspace's own provider, else `default` (REQ-088); read from the provider the call really used."""
    return str(getattr(provider, "source", "default"))


def resolve_provider(db: Session, org_id: uuid.UUID, settings: Settings | None = None) -> AIProvider:
    """The provider of ONE workspace (REQ-088, REQ-092). A workspace on its own key gets exactly the provider it saved: retry on the
    same provider is allowed, a second provider never, and nothing of the server's Gemini or Groq is behind it. A workspace without
    a key gets the server's default chain. A saved key that cannot be read (the server key changed) never falls back to the default
    AI either: the call fails to the feature's manual fallback."""
    row = repo.get_settings_row(db, org_id)
    if row is None or row.mode != "own_key" or not row.provider or not row.model:
        return get_provider(settings)
    try:
        key = crypto.decrypt(row.key_enc) if row.key_enc else ""
    except crypto.CryptoError:
        key = ""
    if not key:
        return BrokenOwnKey(row.provider, row.model)
    try:
        return factory.own_provider(row.provider, row.model, key, row.base_url, settings)
    except ValueError:
        return BrokenOwnKey(row.provider, row.model)


class BrokenOwnKey:
    """A workspace's own key that cannot be used. Every call fails at once with a safe reason, so the feature serves its manual fallback;
    the server's default AI is never used in its place (REQ-092)."""

    source = "own_key"

    def __init__(self, name: str, model: str) -> None:
        self.name = name
        self.model = model

    def complete_json(self, **_: object) -> ProviderResult:
        raise ProviderError("The workspace's own AI key cannot be used.", reason="key_unusable")


def admit(db: Session, org: Organization, user_id: uuid.UUID, *, feature: str, provider: AIProvider, window: SlidingWindow | None = None,
          daily_code: str = "daily_limit") -> None:
    """The checks before any model call: the switches of the workspace and of the feature (403 `ai_disabled`), the per minute window (429
    `rate_limited`), the workspace's daily limit and the feature's own limit (429 `daily_limit`, or the `daily_code` the feature names,
    with the reset time in the details and the message). A refusal writes a usage row; a pass takes one slot of the day (committed here)."""
    window = window or limiter()
    setting = check_feature(db, org, feature)
    key = f"{org.id}:{user_id}"
    if not window.allow(key):
        raise _refuse(db, org, user_id, feature, provider, "Too many AI requests. Wait a moment and try again.", "rate_limited",
                      window.retry_after(key))
    now = utcnow()
    reset = _start_of_today(now) + timedelta(days=1)
    reset_at = reset.isoformat().replace("+00:00", "Z")
    # The limits are checked and the slot is taken under one lock per workspace, then committed at once (REQ-093): two parallel calls
    # cannot both see "one call left". The lock ends with the commit, before the model is asked.
    repo.lock_org_day(db, org.id)
    day = _start_of_today(now).date()
    if repo.counted_on(db, org.id, day) >= org.ai_daily_limit:
        raise _refuse(db, org, user_id, feature, provider,
                      f"This workspace reached its daily limit of {org.ai_daily_limit} AI calls. It resets at {reset:%H:%M} UTC.",
                      daily_code, int((reset - now).total_seconds()) + 1, {"reset_at": reset_at, "daily_limit": org.ai_daily_limit})
    own_limit = setting.daily_limit if setting is not None else None
    if own_limit is not None and repo.counted_on(db, org.id, day, feature) >= own_limit:
        raise _refuse(db, org, user_id, feature, provider,
                      f"{FEATURE_LABELS.get(feature, feature)} reached its daily limit of {own_limit} calls. "
                      f"It resets at {reset:%H:%M} UTC.",
                      daily_code, int((reset - now).total_seconds()) + 1,
                      {"reset_at": reset_at, "daily_limit": own_limit, "feature": feature})
    repo.add_call(db, org.id, day, feature, calls=1)
    db.commit()


FEATURE_LABELS = {"bug_writer": "Bug Writer", "explain_log": "Explain log", "triage": "Triage", "duplicates": "Duplicate finder",
                  "test_cases": "Test case generator", "release_summary": "Release summary", "ask": "Ask QA Pilot", "report": "Reports"}


def check_feature(db: Session, org: Organization, feature: str) -> AiFeatureSetting | None:
    """The switches of one feature (REQ-093): 403 `ai_disabled` when the workspace's AI is off or this feature is switched off. Returns the
    feature's own setting row, if there is one (its optional daily limit)."""
    if not org.ai_enabled:
        raise Forbidden("AI is turned off for this workspace.", code="ai_disabled", details={"action": f"ai.{feature}"})
    setting = repo.get_feature_setting(db, org.id, feature)
    if setting is not None and not setting.enabled:
        raise Forbidden(f"{FEATURE_LABELS.get(feature, feature)} is turned off for this workspace.", code="ai_disabled",
                        details={"action": f"ai.{feature}", "feature": feature})
    return setting


@dataclass
class Tally:
    """What the calls of one request to the providers cost and who answered; one usage row is written from it."""

    provider: str
    model: str
    status: str = "ok"
    input_tokens: int = 0
    output_tokens: int = 0
    attempts: int = 0
    fallback_reason: str | None = None  # why the primary provider was not used, when the secondary answered (D-085)
    source: str = "default"  # `own_key` when the workspace's own provider was used (REQ-088)
    primary: str = ""  # the provider asked first (the one a health state is about)


def complete[T: BaseModel](provider: AIProvider, tally: Tally, *, feature: str, system: str, blocks: Sequence[Block],
                           output_model: type[T], max_tokens: int, check: Callable[[T], str | None] | None = None) -> T | None:
    """Ask the provider for one validated answer: at most two tries (the second carries the validation error). Adds the cost to `tally`
    and sets its status to `error` (the provider failed) or `invalid_output` (two invalid answers). Returns None when there is no answer."""
    value: T | None = None
    correction: str | None = None
    for attempt in (1, 2):
        try:
            result: ProviderResult = provider.complete_json(feature=feature, system=system, blocks=blocks, output_model=output_model,
                                                            max_tokens=max_tokens, correction=correction)
        except ProviderError as exc:
            tally.status = "error"
            tally.attempts += exc.attempts
            tally.fallback_reason = exc.reasons or exc.reason
            tally.provider = provider.name  # every provider failed: the row names the primary
            break
        tally.attempts += result.attempts
        tally.provider = result.provider or provider.name
        tally.fallback_reason = result.fallback_reason or tally.fallback_reason
        tally.input_tokens += result.input_tokens
        tally.output_tokens += result.output_tokens
        tally.model = result.model
        try:
            value = output_model.model_validate_json(result.raw_text)
            problem = check(value) if check else None  # a rule the schema cannot state (for example "one case of each type")
            if problem:
                value = None
                correction = problem
            else:
                break
        except ValidationError as exc:
            correction = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()[:5])
        if attempt == 2:
            tally.status = "invalid_output"
    return value


def record(db: Session, org: Organization, user_id: uuid.UUID, feature: str, tally: Tally, started: float) -> AIUsage:
    """The one usage row of a request (metadata only, D-018) and its log line."""
    row = repo.add(db, org_id=org.id, user_id=user_id, feature=feature, provider=tally.provider, model=tally.model, status=tally.status,
                   input_tokens=tally.input_tokens, output_tokens=tally.output_tokens,
                   latency_ms=int((time.perf_counter() - started) * 1000), attempts=max(tally.attempts, 1),
                   fallback_reason=tally.fallback_reason, source=tally.source)
    repo.add_call(db, org.id, _start_of_today(utcnow()).date(), feature, ok_calls=1 if tally.status == "ok" else 0,
                  input_tokens=tally.input_tokens, output_tokens=tally.output_tokens)
    health.note_call(db, org.id, status=tally.status, primary=tally.primary or tally.provider, answered_by=tally.provider,
                     fallback_reason=tally.fallback_reason)
    db.commit()
    log_event(log, "ai_call", feature=feature, provider=tally.provider, model=tally.model, status=tally.status,
              attempts=max(tally.attempts, 1), input_tokens=tally.input_tokens, output_tokens=tally.output_tokens,
              latency_ms=row.latency_ms, source=tally.source)
    return row


def run[T: BaseModel](db: Session, org: Organization, user_id: uuid.UUID, *, feature: str, task: str, blocks: Sequence[Block],
                      output_model: type[T], fallback: T, max_tokens: int = 1024, provider: AIProvider | None = None,
                      window: SlidingWindow | None = None, settings: Settings | None = None,
                      check: Callable[[T], str | None] | None = None) -> AIResult[T]:
    """Run one AI feature for one person. Raises 403 `ai_disabled`, or 429 `rate_limited` (per user per minute) and 429 `daily_limit`
    (the organization's limit); every refusal and every call writes a usage row. Never raises for a provider problem: the fallback is
    returned instead, with the status `error` or `invalid_output`."""
    if feature not in FEATURES:
        raise ValueError(f"unknown AI feature {feature!r}")
    provider = provider or resolve_provider(db, org.id, settings)
    admit(db, org, user_id, feature=feature, provider=provider, window=window)
    started = time.perf_counter()
    # who answered, calls made, why the primary was skipped (D-085), and whether it was the workspace's own key (REQ-088)
    tally = Tally(provider=provider.name, model=provider.model, source=source_of(provider), primary=provider.name)
    ctx = instructions.context(db, org.id, user_id)  # standing instructions, tone and language, as data under the same rules (REQ-082)
    value = complete(provider, tally, feature=feature, system=system_prompt(task, style=ctx.style, instructions=bool(ctx.blocks)),
                     blocks=[*blocks, *ctx.blocks], output_model=output_model, max_tokens=max_tokens, check=check)
    row = record(db, org, user_id, feature, tally, started)
    return AIResult(value=fallback if value is None else value, fallback=value is None, usage_id=row.id, status=tally.status)


def fallback_only[T: BaseModel](db: Session, org: Organization, user_id: uuid.UUID, *, feature: str, value: T,
                                provider: AIProvider | None = None) -> AIResult[T]:
    """A feature that decides not to ask the model (nothing to analyse, or the duplicate detector, D-013): one `fallback` row with no
    tokens, still subject to the switch."""
    provider = provider or resolve_provider(db, org.id)
    check_feature(db, org, feature)
    row = repo.add(db, org_id=org.id, user_id=user_id, feature=feature, provider=provider.name, model=provider.model, status="fallback",
                   input_tokens=0, output_tokens=0, latency_ms=0, source=source_of(provider))
    if feature != "duplicates":
        repo.add_call(db, org.id, _start_of_today(utcnow()).date(), feature, calls=1)  # a served fallback counts like any call
    db.commit()
    return AIResult(value=value, fallback=True, usage_id=row.id, status="fallback")


def log_local(db: Session, org: Organization, user_id: uuid.UUID, feature: str) -> uuid.UUID:
    """The usage row of a feature that never asks a model and costs nothing (the duplicate detector, D-013, D-070): status `ok`, no tokens.
    It is subject to the switch but not to the per minute window (the screen calls it while the person types, debounced) and does not
    count against the daily limit of model calls."""
    check_feature(db, org, feature)
    row = repo.add(db, org_id=org.id, user_id=user_id, feature=feature, provider="local", model="tf-idf", status="ok", input_tokens=0,
                   output_tokens=0, latency_ms=0)
    db.commit()
    return row.id


@dataclass(frozen=True)
class ProviderHealth:
    name: str
    role: str  # "primary" or "fallback"
    model: str
    configured: bool
    status: str  # ok, degraded, down, unknown, not_configured
    last_call_at: datetime | None
    calls_24h: int
    errors_24h: int


def _health_status(configured: bool, act: repo.ProviderActivity | None) -> str:
    if not configured:
        return "not_configured"
    if act is None:
        return "unknown"  # nothing was asked of it in the last day: we do not call a provider just to check (free only, REQ-215)
    if act.recent_errors >= 3:
        return "down"
    if act.last_status == "error" or act.errors * 4 > act.calls:  # more than a quarter failed
        return "degraded"
    return "ok"


def provider_health(db: Session, org_id: uuid.UUID, settings: Settings | None = None) -> list[ProviderHealth]:
    """Public contract for the system health view (API-366, REQ-094, REQ-212): the primary provider and the fallback, if any, with their
    state from this workspace's calls of the last 24 hours. It never calls a provider and never returns a key."""
    s = settings or get_settings()
    activity = repo.provider_activity(db, org_id, utcnow() - timedelta(hours=24))
    names = [("primary", s.ai_provider)]
    if s.ai_fallback_provider and s.ai_fallback_provider != s.ai_provider:
        names.append(("fallback", s.ai_fallback_provider))
    out = []
    for role, name in names:
        configured, model = factory.describe(name, s)
        act = activity.get(name)
        out.append(ProviderHealth(name=name, role=role, model=model, configured=configured, status=_health_status(configured, act),
                                  last_call_at=act.last_call_at if act else None, calls_24h=act.calls if act else 0,
                                  errors_24h=act.errors if act else 0))
    return out


# Usage log and outcome (API-146 to API-148) ---------------------------------------------------------------------------------------------

def _range(start: date | None, end: date | None) -> tuple[datetime | None, datetime | None]:
    """A date range as UTC instants: the end day is included."""
    since = datetime(start.year, start.month, start.day, tzinfo=UTC) if start else None
    until = datetime(end.year, end.month, end.day, tzinfo=UTC) + timedelta(days=1) if end else None
    return since, until


def list_usage(db: Session, org_id: uuid.UUID, params: PageParams, *, feature: str | None, user_id: uuid.UUID | None,
               start: date | None, end: date | None) -> tuple[list[AIUsage], int]:
    since, until = _range(start, end)
    return paginate(db, repo.usage_query(org_id, feature=feature, user_id=user_id, since=since, until=until), params)


@dataclass(frozen=True)
class FeatureSummary:
    feature: str
    calls: int
    input_tokens: int
    output_tokens: int
    avg_latency_ms: int
    acceptance_rate: int | None


@dataclass(frozen=True)
class Summary:
    provider: str
    model: str
    ai_enabled: bool
    totals_by_feature: list[FeatureSummary]
    daily_limit: int
    used_today: int


def summary(db: Session, org: Organization, start: date | None, end: date | None, settings: Settings | None = None) -> Summary:
    since, until = _range(start, end)
    provider = resolve_provider(db, org.id, settings)
    rows = [FeatureSummary(t.feature, t.calls, t.input_tokens, t.output_tokens, t.avg_latency_ms,
                           acceptance_rate(t.accepted, t.edited, t.discarded))
            for t in repo.totals_by_feature(db, org.id, since, until)]
    return Summary(provider=provider.name, model=provider.model, ai_enabled=org.ai_enabled, totals_by_feature=rows,
                   daily_limit=org.ai_daily_limit, used_today=repo.calls_since(db, org.id, _start_of_today(utcnow())))


def note_confidence(db: Session, org_id: uuid.UUID, usage_id: uuid.UUID, confidence: str) -> None:
    """Keep how sure a suggestion said it was on its usage row (REQ-085). Only the level is stored, never the why or the inputs (D-018)."""
    row = repo.get(db, org_id, usage_id)
    if row is not None:
        row.confidence = confidence
        db.commit()


def set_outcome(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, usage_id: uuid.UUID, outcome: str) -> None:
    """Only the person who asked records what they did with the suggestion, once. Another person's id, a refused call and an unknown id
    are all 404 (no suggestion of theirs exists); a second outcome is 409 `outcome_set`."""
    if outcome not in OUTCOMES:
        raise ValueError(f"unknown outcome {outcome!r}")
    row = repo.get(db, org_id, usage_id)
    if row is None or row.user_id != user_id or row.status == "rate_limited":
        raise NotFound("AI suggestion not found.")
    if not repo.set_outcome(db, org_id, usage_id, outcome):
        raise Conflict("The outcome of this suggestion is already recorded.", code="outcome_set", details={"outcome": row.outcome})
    db.commit()
