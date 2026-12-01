"""AI usage persistence. Every query takes org_id (NFR-TEN-02)."""

import uuid
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from sqlalchemy import Select, case, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.ai.domain.rules import COUNTED, FEATURES
from app.modules.ai.infrastructure.models import AiDailyCounter, AiFeatureSetting, AIUsage, UserAiInstruction, WorkspaceAiSettings


def add(db: Session, *, org_id: uuid.UUID, user_id: uuid.UUID | None, feature: str, provider: str, model: str, status: str,
        input_tokens: int, output_tokens: int, latency_ms: int, attempts: int = 1, fallback_reason: str | None = None,
        source: str = "default") -> AIUsage:
    row = AIUsage(org_id=org_id, user_id=user_id, feature=feature, provider=provider, model=model, status=status,
                  input_tokens=input_tokens, output_tokens=output_tokens, latency_ms=latency_ms, attempts=attempts,
                  fallback_reason=fallback_reason[:24] if fallback_reason else None, source=source)
    db.add(row)
    db.flush()
    return row


def get_settings_row(db: Session, org_id: uuid.UUID) -> WorkspaceAiSettings | None:
    return db.scalar(select(WorkspaceAiSettings).where(WorkspaceAiSettings.org_id == org_id))


def get_or_create_settings_row(db: Session, org_id: uuid.UUID) -> WorkspaceAiSettings:
    """The one settings row of a workspace, made on first use (a workspace on the default AI has one too, for its style, its
    instruction and its health)."""
    row = get_settings_row(db, org_id)
    if row is None:
        row = WorkspaceAiSettings(org_id=org_id, mode="default", tone="neutral", output_language="English")
        db.add(row)
        db.flush()
    return row


def feature_settings(db: Session, org_id: uuid.UUID) -> dict[str, AiFeatureSetting]:
    rows = db.scalars(select(AiFeatureSetting).where(AiFeatureSetting.org_id == org_id))
    return {r.feature: r for r in rows}


def get_feature_setting(db: Session, org_id: uuid.UUID, feature: str) -> AiFeatureSetting | None:
    return db.scalar(select(AiFeatureSetting).where(AiFeatureSetting.org_id == org_id, AiFeatureSetting.feature == feature))


def get_user_instruction(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> UserAiInstruction | None:
    return db.scalar(select(UserAiInstruction).where(UserAiInstruction.org_id == org_id, UserAiInstruction.user_id == user_id))


# Daily counters (REQ-093): derived from the usage log, reserved before a call so a limit cannot be overshot ---------------------------

def lock_org_day(db: Session, org_id: uuid.UUID) -> None:
    """Serialise the limit checks of one workspace until the transaction ends (`pg_advisory_xact_lock`): two parallel calls cannot both
    read "one call left". The lock is held only while the caller reserves its slot and commits."""
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(str(org_id), 0))))


def counted_on(db: Session, org_id: uuid.UUID, day: date, feature: str | None = None) -> int:
    stmt = select(func.coalesce(func.sum(AiDailyCounter.calls), 0)).where(AiDailyCounter.org_id == org_id, AiDailyCounter.day == day)
    if feature:
        stmt = stmt.where(AiDailyCounter.feature == feature)
    return int(db.scalar(stmt) or 0)


def add_call(db: Session, org_id: uuid.UUID, day: date, feature: str, *, calls: int = 0, ok_calls: int = 0, input_tokens: int = 0,
             output_tokens: int = 0) -> None:
    """Add to the counter of (workspace, day, feature) in one atomic statement."""
    now = utcnow()
    stmt = pg_insert(AiDailyCounter).values(id=uuid.uuid4(), org_id=org_id, day=day, feature=feature, calls=calls, ok_calls=ok_calls,
                                            input_tokens=input_tokens, output_tokens=output_tokens, created_at=now, updated_at=now)
    db.execute(stmt.on_conflict_do_update(
        constraint="uq_ai_daily_counters_org_day_feature",
        set_={"calls": AiDailyCounter.calls + calls, "ok_calls": AiDailyCounter.ok_calls + ok_calls,
              "input_tokens": AiDailyCounter.input_tokens + input_tokens, "output_tokens": AiDailyCounter.output_tokens + output_tokens,
              "updated_at": utcnow()}))


def rebuild_counters(db: Session, org_id: uuid.UUID, since: datetime, until: datetime) -> dict[tuple[date, str], tuple[int, int, int, int]]:
    """What the counters of the range should hold, computed from the usage log alone: (day, feature) to (calls, ok calls, input tokens,
    output tokens). The duplicate detector and refused calls are not counted. Used by a test and by a repair."""
    day = func.date(func.timezone("UTC", AIUsage.created_at))
    rows = db.execute(select(day, AIUsage.feature, func.count(), func.sum(case((AIUsage.status == "ok", 1), else_=0)),
                             func.coalesce(func.sum(AIUsage.input_tokens), 0), func.coalesce(func.sum(AIUsage.output_tokens), 0))
                      .where(AIUsage.org_id == org_id, AIUsage.created_at >= since, AIUsage.created_at < until,
                             AIUsage.status.in_(COUNTED), AIUsage.feature.in_([f for f in FEATURES if f != "duplicates"]))
                      .group_by(day, AIUsage.feature))
    return {(d, f): (int(c), int(ok or 0), int(i), int(o)) for d, f, c, ok, i, o in rows}


def get(db: Session, org_id: uuid.UUID, usage_id: uuid.UUID) -> AIUsage | None:
    return db.scalar(select(AIUsage).where(AIUsage.org_id == org_id, AIUsage.id == usage_id))


def exists(db: Session, org_id: uuid.UUID, usage_id: uuid.UUID) -> bool:
    """Public contract for the features that save something an AI suggested (`ai_usage_id`): the row exists in this workspace and the
    model was actually asked (a refused call has no suggestion)."""
    row = get(db, org_id, usage_id)
    return row is not None and row.status != "rate_limited"


def release_summary_exists(db: Session, org_id: uuid.UUID, usage_id: uuid.UUID) -> bool:
    """Public contract for the releases module: the usage row is a release summary call of this workspace that asked the model."""
    row = get(db, org_id, usage_id)
    return row is not None and row.status != "rate_limited" and row.feature == "release_summary"


def set_outcome(db: Session, org_id: uuid.UUID, usage_id: uuid.UUID, outcome: str) -> bool:
    """Set the outcome once: False when it was already set (the UPDATE only touches a row without an outcome, so races are safe)."""
    result = db.execute(update(AIUsage).where(AIUsage.org_id == org_id, AIUsage.id == usage_id, AIUsage.outcome.is_(None))
                        .values(outcome=outcome))
    return bool(result.rowcount)  # type: ignore[attr-defined]


def calls_since(db: Session, org_id: uuid.UUID, since: datetime) -> int:
    """Calls that count against the daily limit since `since`: the model was asked, or a fallback was served (not the refused ones)."""
    return int(db.scalar(select(func.count()).select_from(AIUsage).where(
        AIUsage.org_id == org_id, AIUsage.created_at >= since, AIUsage.status.in_(COUNTED),
        AIUsage.feature != "duplicates")) or 0)  # the duplicate detector costs nothing (D-070)


@dataclass(frozen=True)
class ProviderActivity:
    provider: str
    calls: int
    errors: int
    last_call_at: datetime
    last_status: str
    recent_errors: int  # errors among the last three calls


def provider_activity(db: Session, org_id: uuid.UUID, since: datetime) -> dict[str, ProviderActivity]:
    """Per provider, what this workspace's calls since `since` say about its health. Only calls that reached a provider count (not
    refused, fallback or local ones). Newest first, capped, so the query stays cheap."""
    rows = db.execute(select(AIUsage.provider, AIUsage.status, AIUsage.created_at).where(
        AIUsage.org_id == org_id, AIUsage.created_at >= since, AIUsage.status.in_(("ok", "error", "invalid_output")),
        AIUsage.provider != "local").order_by(AIUsage.created_at.desc()).limit(2000)).all()
    grouped: dict[str, list[tuple[str, datetime]]] = {}
    for provider, status, created in rows:
        grouped.setdefault(provider, []).append((status, created))
    return {p: ProviderActivity(p, len(items), sum(1 for s, _ in items if s == "error"), items[0][1], items[0][0],
                                sum(1 for s, _ in items[:3] if s == "error")) for p, items in grouped.items()}


def usage_query(org_id: uuid.UUID, *, feature: str | None, user_id: uuid.UUID | None, since: datetime | None,
                until: datetime | None) -> Select[Any]:
    stmt = select(AIUsage).where(AIUsage.org_id == org_id)
    if feature:
        stmt = stmt.where(AIUsage.feature == feature)
    if user_id:
        stmt = stmt.where(AIUsage.user_id == user_id)
    if since:
        stmt = stmt.where(AIUsage.created_at >= since)
    if until:
        stmt = stmt.where(AIUsage.created_at < until)
    return stmt.order_by(AIUsage.created_at.desc(), AIUsage.id)


@dataclass(frozen=True)
class FeatureTotals:
    feature: str
    calls: int
    input_tokens: int
    output_tokens: int
    avg_latency_ms: int
    accepted: int
    edited: int
    discarded: int


def totals_by_feature(db: Session, org_id: uuid.UUID, since: datetime | None, until: datetime | None) -> list[FeatureTotals]:
    """One row per feature that has calls in the range (refused calls are not calls): counts, tokens, average latency and outcomes."""
    def outcome(name: str) -> Any:
        return func.coalesce(func.sum(case((AIUsage.outcome == name, 1), else_=0)), 0)

    stmt = (select(AIUsage.feature, func.count(), func.coalesce(func.sum(AIUsage.input_tokens), 0),
                   func.coalesce(func.sum(AIUsage.output_tokens), 0), func.coalesce(func.avg(AIUsage.latency_ms), 0),
                   outcome("accepted"), outcome("edited"), outcome("discarded"))
            .where(AIUsage.org_id == org_id, AIUsage.status != "rate_limited").group_by(AIUsage.feature).order_by(AIUsage.feature))
    if since:
        stmt = stmt.where(AIUsage.created_at >= since)
    if until:
        stmt = stmt.where(AIUsage.created_at < until)
    return [FeatureTotals(f, int(c), int(i), int(o), round(float(lat)), int(a), int(e), int(d))
            for f, c, i, o, lat, a, e, d in db.execute(stmt)]
