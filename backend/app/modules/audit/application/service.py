"""Public audit contract used by every module. Events are written in the caller's transaction."""

import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Select, Text, and_, cast, func, or_, select
from sqlalchemy.orm import Session

from app.core import ai_context
from app.core.db import utcnow
from app.core.pagination import PageParams, paginate
from app.core.request_context import current as request_info
from app.modules.audit.domain import csv_export
from app.modules.audit.infrastructure.models import AuditEvent

MAX_ROWS: int = csv_export.MAX_ROWS  # the export cap (tests lower it)

_SECRET_KEYS = {"password", "token", "refresh_token", "access_token", "secret", "password_hash"}


def record(
    db: Session,
    action: str,
    *,
    actor_id: uuid.UUID | None,
    org_id: uuid.UUID | None = None,
    entity_type: str | None = None,
    entity_id: Any = None,
    data: dict[str, Any] | None = None,
) -> AuditEvent:
    clean = {k: v for k, v in (data or {}).items() if k.lower() not in _SECRET_KEYS}
    ai = ai_context.current()  # set while a confirmed AI proposal runs the normal service (REQ-080, D-134)
    if ai is not None:
        clean = {**clean, "proposal_id": str(ai.proposal_id), "feature": ai.feature}
    event = AuditEvent(
        action=action, actor_id=actor_id, org_id=org_id, entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None, data=clean,
        ip=request_info().client_ip, request_id=request_info().request_id, ai_assisted=ai is not None,
    )
    db.add(event)
    return event


def count_recent(db: Session, action: str, *, email: str, minutes: int) -> int:
    since = utcnow() - timedelta(minutes=minutes)
    stmt = select(func.count()).select_from(AuditEvent).where(
        and_(AuditEvent.action == action, AuditEvent.created_at >= since, AuditEvent.data["email"].astext == email)
    )
    return int(db.scalar(stmt) or 0)


def count_recent_by_ip(db: Session, action: str, *, ip: str, minutes: int) -> int:
    """Events of one kind from one client address, for throttling endpoints that have no account to count against."""
    since = utcnow() - timedelta(minutes=minutes)
    stmt = select(func.count()).select_from(AuditEvent).where(
        and_(AuditEvent.action == action, AuditEvent.created_at >= since, AuditEvent.ip == ip))
    return int(db.scalar(stmt) or 0)


def target_user_id(event: AuditEvent) -> uuid.UUID | None:
    """The person an event is about, when it is about a person: `data.user_id` (member role changes and removals) or the
    entity of a user event (reset links). Returns None for anything else, including a value that is not a user id."""
    raw = (event.data or {}).get("user_id") or (event.entity_id if event.entity_type == "user" else None)
    try:
        return uuid.UUID(str(raw)) if raw else None
    except ValueError:
        return None


def actor_ids(db: Session, org_id: uuid.UUID) -> list[uuid.UUID]:
    """Everyone who has at least one event in this workspace, including people removed since (for the Audit log filter)."""
    stmt = select(AuditEvent.actor_id).where(AuditEvent.org_id == org_id, AuditEvent.actor_id.is_not(None)).distinct()
    return list(db.scalars(stmt))


@dataclass(frozen=True)
class AuditFilters:
    """The filters of API-150 and API-191. They combine (all must hold). `source` is one of `ui`, `api_key`, `mcp`, `integration`,
    `system`; `q` matches the action, the entity, the tool and the event data, case blind."""

    action: str | None = None
    actor_id: uuid.UUID | None = None
    entity_type: str | None = None
    date_from: datetime | None = None
    date_to: datetime | None = None
    ai_assisted: bool | None = None
    source: str | None = None
    q: str | None = None

    def as_data(self) -> dict[str, Any]:
        """The filters that are set, as plain values for the `audit.exported` event."""
        raw = {"action": self.action, "actor_id": self.actor_id, "entity_type": self.entity_type, "from": self.date_from,
               "to": self.date_to, "ai_assisted": self.ai_assisted, "source": self.source, "q": self.q}
        return {k: (v.isoformat() if isinstance(v, datetime) else str(v) if isinstance(v, uuid.UUID) else v)
                for k, v in raw.items() if v not in (None, "")}


def _like(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def _filtered(org_id: uuid.UUID, f: AuditFilters) -> Select[Any]:
    stmt = select(AuditEvent).where(AuditEvent.org_id == org_id)
    if f.ai_assisted is not None:
        stmt = stmt.where(AuditEvent.ai_assisted == f.ai_assisted)
    if f.source:
        stmt = stmt.where(AuditEvent.source == f.source)
    if f.action:
        stmt = stmt.where(AuditEvent.action == f.action) if "." in f.action else stmt.where(
            AuditEvent.action.startswith(f.action + "."))
    if f.actor_id:
        stmt = stmt.where(AuditEvent.actor_id == f.actor_id)
    if f.entity_type:
        stmt = stmt.where(AuditEvent.entity_type == f.entity_type)
    if f.date_from:
        stmt = stmt.where(AuditEvent.created_at >= f.date_from)
    if f.date_to:
        stmt = stmt.where(AuditEvent.created_at <= f.date_to)
    if f.q and f.q.strip():
        pattern = _like(f.q.strip())
        stmt = stmt.where(or_(
            AuditEvent.action.ilike(pattern, escape="\\"), AuditEvent.entity_type.ilike(pattern, escape="\\"),
            AuditEvent.entity_id.ilike(pattern, escape="\\"), AuditEvent.tool_name.ilike(pattern, escape="\\"),
            cast(AuditEvent.data, Text).ilike(pattern, escape="\\")))
    return stmt


def _newest_first(stmt: Select[Any]) -> Select[Any]:
    return stmt.order_by(AuditEvent.created_at.desc(), AuditEvent.id)


def list_events(db: Session, org_id: uuid.UUID, params: PageParams, f: AuditFilters) -> tuple[list[AuditEvent], int]:
    return paginate(db, _newest_first(_filtered(org_id, f)), params)


def count_for_export(db: Session, org_id: uuid.UUID, f: AuditFilters) -> int:
    """How many rows the export holds, counted up to one past the cap (so "cut" is known before the first byte is sent)."""
    capped = _filtered(org_id, f).with_only_columns(AuditEvent.id).limit(MAX_ROWS + 1).subquery()
    return int(db.scalar(select(func.count()).select_from(capped)) or 0)


def export_csv(db: Session, org_id: uuid.UUID, f: AuditFilters, exclude_id: uuid.UUID | None = None) -> Iterator[str]:
    """The filtered events newest first as CSV text, header first, streamed in batches of 1,000 (never all rows in memory), at most
    MAX_ROWS rows. Names come from the user record, which stays after a person is removed. `exclude_id` is the `audit.exported` event
    of this very export, so the file holds the rows the page showed and the event's `rows` count is true (I-45)."""
    from app.modules.auth.application import service as auth  # names come through the auth contract (auth imports this module)
    yield csv_export.line(csv_export.COLUMNS)
    base = _filtered(org_id, f)
    if exclude_id is not None:
        base = base.where(AuditEvent.id != exclude_id)
    stmt = _newest_first(base).limit(MAX_ROWS).execution_options(yield_per=1000)
    for batch in db.scalars(stmt).partitions(1000):
        names = {uid: u.full_name for uid, u in auth.get_users_by_ids(db, list({e.actor_id for e in batch if e.actor_id})).items()}
        yield "".join(csv_export.line([
            e.created_at.astimezone(UTC).isoformat().replace("+00:00", "Z"), names.get(e.actor_id, "") if e.actor_id else "",
            e.actor_id or "", e.action, e.entity_type or "", e.entity_id or "", e.source, "true" if e.ai_assisted else "false",
            e.api_key_prefix or "", e.tool_name or "", e.request_id or "", csv_export.details(e.data)]) for e in batch)
