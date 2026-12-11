"""AI proposals: the state machine and its rules (API-237 to API-242, REQ-079, REQ-080, DOMAIN_MODEL 11.2, D-097, D-134).

Nothing here changes workspace data except `confirm`, and `confirm` only runs the normal application service after the person's own
confirmation, with their role and their organization, inside the AI assisted mark (`app.core.ai_context`). Every query is scoped by the
organization and by the person: another person's proposal is a 404 like one that does not exist."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.core import ai_context
from app.core.db import utcnow
from app.core.errors import AppError, Conflict, Forbidden, Gone, NotFound
from app.core.pagination import PageParams, paginate
from app.core.permissions import Grant
from app.modules.ai.application.proposals import actions
from app.modules.ai.domain import proposals as rules
from app.modules.ai.infrastructure.models import AiProposal
from app.modules.ai.schemas.proposals import ConfirmOut, ProposalIn, ProposalOut, ResultOut
from app.modules.audit.application import service as audit


def check_may_propose(grant: Grant, action_type: str) -> None:
    """403 `forbidden` unless the role may make a card AND may run the action it proposes (a Developer may propose a bug or a comment, not
    test cases)."""
    key = rules.ACTION_KEYS[action_type]
    for needed in ("ai.proposal.create", key):
        if not grant.can(needed):
            raise Forbidden("Your role cannot propose this action.", details={"action": needed, "role": grant.role.value})


def prepare(db: Session, org_id: uuid.UUID, grant: Grant, action_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Permission, then the exact fields (422 names the field). Nothing is written."""
    check_may_propose(grant, action_type)
    return actions.validate(db, org_id, action_type, payload)


def to_out(db: Session, proposal: AiProposal) -> ProposalOut:
    return ProposalOut.model_validate(proposal).model_copy(
        update={"title": actions.title_of(db, proposal.org_id, proposal.action_type, proposal.payload)})


def _now() -> datetime:
    return utcnow()


def purge(db: Session, *, org_id: uuid.UUID | None = None, now: datetime | None = None) -> int:
    """Delete proposals older than 24 hours (REQ-213). `org_id` limits it to one workspace (the requests do); a scheduler passes none."""
    cutoff = (now or _now()) - rules.PURGE_AFTER
    stmt = delete(AiProposal).where(AiProposal.created_at < cutoff)
    if org_id is not None:
        stmt = stmt.where(AiProposal.org_id == org_id)
    removed = int(getattr(db.execute(stmt), "rowcount", 0) or 0)
    db.commit()
    return removed


def _expire_due(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, now: datetime) -> None:
    """Pending cards past their time become `expired`; no data changes."""
    db.execute(update(AiProposal).where(AiProposal.org_id == org_id, AiProposal.user_id == user_id, AiProposal.status == "pending",
                                        AiProposal.expires_at <= now).values(status="expired"))
    db.commit()


def _get(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, proposal_id: uuid.UUID, *, lock: bool = False) -> AiProposal:
    stmt = select(AiProposal).where(AiProposal.id == proposal_id, AiProposal.org_id == org_id, AiProposal.user_id == user_id)
    proposal = db.scalars(stmt.with_for_update() if lock else stmt).first()
    if proposal is None:
        raise NotFound("Proposal not found.")
    if rules.is_expired(proposal.status, proposal.expires_at, _now()):
        proposal.status = "expired"
        db.commit()
    return proposal


def create(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, grant: Grant, body: ProposalIn, *,
           ai_usage_id: uuid.UUID | None = None, payload: dict[str, Any] | None = None) -> AiProposal:
    """A pending card with the exact fields. `payload` is the already validated payload (the chat validates while the model is still
    answering); otherwise it is validated here."""
    fields = payload if payload is not None else prepare(db, org_id, grant, body.action_type, body.payload)
    now = _now()
    purge(db, org_id=org_id, now=now)
    proposal = AiProposal(
        org_id=org_id, user_id=user_id, feature=body.feature or rules.DEFAULT_FEATURE.get(body.action_type, "ask"),
        action_type=body.action_type, payload=fields, why=body.why, inputs_used=list(body.inputs_used), confidence=body.confidence,
        status="pending", expires_at=rules.expires_at(now), ai_usage_id=ai_usage_id)
    db.add(proposal)
    db.flush()
    audit.record(db, "ai.proposal_created", actor_id=user_id, org_id=org_id, entity_type="ai_proposal", entity_id=proposal.id,
                 data={"action_type": proposal.action_type, "feature": proposal.feature})
    db.commit()
    return proposal


def list_mine(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, params: PageParams, status: str | None) -> tuple[list[AiProposal], int]:
    now = _now()
    purge(db, org_id=org_id, now=now)
    _expire_due(db, org_id, user_id, now)
    stmt = select(AiProposal).where(AiProposal.org_id == org_id, AiProposal.user_id == user_id)
    if status:
        stmt = stmt.where(AiProposal.status == status)
    return paginate(db, stmt.order_by(AiProposal.created_at.desc(), AiProposal.id.desc()), params)


def get(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, proposal_id: uuid.UUID) -> AiProposal:
    return _get(db, org_id, user_id, proposal_id)


def _open(proposal: AiProposal) -> None:
    """Only a pending card can be edited, confirmed or declined: 410 for an expired one, 409 `proposal_not_pending` for any other."""
    if proposal.status == "expired":
        raise Gone("This proposal expired after 15 minutes. Ask again to get a new one.", code="proposal_expired")
    if proposal.status != "pending":
        raise Conflict(f"This proposal is already {proposal.status}.", code="proposal_not_pending", details={"status": proposal.status})


def edit(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, grant: Grant, proposal_id: uuid.UUID,
         payload: dict[str, Any]) -> AiProposal:
    proposal = _get(db, org_id, user_id, proposal_id, lock=True)
    _open(proposal)
    proposal.payload = prepare(db, org_id, grant, proposal.action_type, payload)
    audit.record(db, "ai.proposal_edited", actor_id=user_id, org_id=org_id, entity_type="ai_proposal", entity_id=proposal.id,
                 data={"action_type": proposal.action_type})
    db.commit()
    return proposal


def decline(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, proposal_id: uuid.UUID) -> None:
    proposal = _get(db, org_id, user_id, proposal_id, lock=True)
    if proposal.status == "expired":
        raise Conflict("This proposal already expired.", code="proposal_not_pending", details={"status": "expired"})
    _open(proposal)
    proposal.status = "declined"
    audit.record(db, "ai.proposal_declined", actor_id=user_id, org_id=org_id, entity_type="ai_proposal", entity_id=proposal.id,
                 data={"action_type": proposal.action_type})
    db.commit()


def confirm(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, grant: Grant, proposal_id: uuid.UUID) -> ConfirmOut:
    """Run the proposal as the confirming person. The role is checked now, not when the card was made. If the normal service refuses (a
    403, 409 or 422 of its own), the proposal becomes `failed`, nothing was written, and the service's error is returned unchanged."""
    proposal = _get(db, org_id, user_id, proposal_id, lock=True)
    _open(proposal)
    needed = rules.ACTION_KEYS[proposal.action_type]
    if not grant.can("ai.proposal.confirm") or not grant.can(needed):
        # nothing was changed: the card stays pending
        raise Forbidden("Your role cannot do this action.", details={"action": needed, "role": grant.role.value})
    feature, action_type, pid = proposal.feature, proposal.action_type, proposal.id
    proposal.status = "confirmed"
    proposal.confirmed_at = _now()
    db.flush()
    try:
        with ai_context.ai_action(pid, feature):
            entity_type, entity_id, count = actions.execute(db, org_id, user_id, grant, proposal)
            proposal.result_entity_type, proposal.result_entity_id = entity_type, entity_id
            audit.record(db, "ai.proposal_confirmed", actor_id=user_id, org_id=org_id, entity_type="ai_proposal", entity_id=pid,
                         data={"action_type": action_type, "result_entity_type": entity_type, "result_entity_id": str(entity_id),
                               "count": count})
            db.commit()
    except AppError as exc:
        db.rollback()  # nothing the action started is kept
        failed = _get(db, org_id, user_id, proposal_id, lock=True)
        failed.status, failed.failure_code, failed.confirmed_at = "failed", exc.code, None
        audit.record(db, "ai.proposal_failed", actor_id=user_id, org_id=org_id, entity_type="ai_proposal", entity_id=pid,
                     data={"action_type": action_type, "code": exc.code})
        db.commit()
        raise
    except Exception:
        db.rollback()  # an unexpected error leaves the card pending, so the person can try again
        raise
    return ConfirmOut(proposal=to_out(db, proposal), result=ResultOut(entity_type=entity_type, id=entity_id, count=count))
