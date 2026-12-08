"""The AI home (API-243, REQ-084): an aggregation of the usage rows, their outcomes and the caller's pending proposals. It writes nothing.
Every figure comes from the same queries as the usage log, so the two screens agree. Time saved is an estimate from a fixed table."""

import uuid
from dataclasses import asdict
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.core.errors import NotFound
from app.core.permissions import Role
from app.modules.ai.application import health, service
from app.modules.ai.application.proposals import actions
from app.modules.ai.domain.rules import ESTIMATE_NOTE, MINUTES_SAVED, UNRATED_FEATURES, acceptance_rate, minutes_saved
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import AiProposal
from app.modules.ai.schemas.home import HomeFeatureOut, HomeOut, HomeUsageOut, MinutesOut, WaitingOut
from app.modules.ai.schemas.settings import HealthOut
from app.modules.bugs.application import service as bugs
from app.modules.projects.application import service as projects
from app.modules.testing.application import service as testing

RANGE_DAYS = {"7d": 7, "30d": 30}
WAITING_MAX = 20


def _record_of(db: Session, org_id: uuid.UUID, proposal: AiProposal) -> tuple[str, str | None]:
    """The record a card is about: the bug it changes, or the project it adds to."""
    payload = proposal.payload
    kind = "bug" if proposal.action_type in ("change_bug_status", "add_comment") else "project"
    try:
        if kind == "bug":
            return kind, bugs.get_bug(db, org_id, uuid.UUID(str(payload.get("bug_id")))).key
        if proposal.action_type == "create_bug":
            project_id = uuid.UUID(str(payload.get("project_id")))
        else:
            project_id = testing.get_suite(db, org_id, uuid.UUID(str(payload.get("suite_id")))).project_id
        return kind, projects.get_project(db, org_id, project_id).key
    except (NotFound, ValueError):
        return kind, None


def _waiting(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> list[WaitingOut]:
    stmt = (select(AiProposal).where(AiProposal.org_id == org_id, AiProposal.user_id == user_id, AiProposal.status == "pending",
                                     AiProposal.expires_at > utcnow())
            .order_by(AiProposal.expires_at, AiProposal.id).limit(WAITING_MAX))
    out = []
    for p in db.scalars(stmt):
        entity_type, ref = _record_of(db, org_id, p)
        out.append(WaitingOut(proposal_id=p.id, kind=p.action_type, title=actions.title_of(db, org_id, p.action_type, p.payload),  # type: ignore[arg-type]
                              entity_type=entity_type, entity_ref=ref, confidence=p.confidence, expires_at=p.expires_at))  # type: ignore[arg-type]
    return out


def view(db: Session, org: service.Organization, user_id: uuid.UUID, role: Role, range_: str) -> HomeOut:
    """The range is today and the days before it, in UTC (the same days the AI usage screen asks for)."""
    now = utcnow()
    since = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=RANGE_DAYS[range_] - 1)
    totals = repo.totals_by_feature(db, org.id, since, None)
    rated = [t for t in totals if t.feature not in UNRATED_FEATURES]
    return HomeOut(
        range=range_,  # type: ignore[arg-type]
        ai_enabled=org.ai_enabled,
        by_feature=[HomeFeatureOut(feature=t.feature, calls=t.calls, accepted=t.accepted, edited=t.edited,  # type: ignore[arg-type]
                                   discarded=t.discarded) for t in totals],
        waiting=_waiting(db, org.id, user_id),
        acceptance_rate=acceptance_rate(sum(t.accepted for t in rated), sum(t.edited for t in rated), sum(t.discarded for t in rated)),
        est_minutes_saved=minutes_saved({t.feature: t.accepted + t.edited for t in totals}),
        estimate_note=ESTIMATE_NOTE,
        minutes_per_feature=[MinutesOut(feature=f, minutes=m) for f, m in MINUTES_SAVED.items()],
        usage=HomeUsageOut(used_today=repo.calls_since(db, org.id, now.replace(hour=0, minute=0, second=0, microsecond=0)),
                           daily_limit=org.ai_daily_limit),
        health=HealthOut(**asdict(health.view(db, org.id))) if role == Role.ORG_ADMIN else None)
