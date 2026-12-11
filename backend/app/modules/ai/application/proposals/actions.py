"""What each proposal action is: its payload (the exact fields of the normal endpoint), the references it must point to, the sentence the
card shows, and the one call that runs it through the application service of the module that owns the data (REQ-079). `execute` is the
only place a proposal can change anything, and it refuses a proposal that is not confirmed (409 `proposal_not_confirmed`)."""

import uuid
from typing import Any

from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound, Unprocessable
from app.core.permissions import Grant
from app.modules.ai.infrastructure.models import AiProposal
from app.modules.bugs.application import detail as bug_detail
from app.modules.bugs.application import service as bugs
from app.modules.bugs.schemas.bugs import BugCreateIn
from app.modules.bugs.schemas.detail import CommentIn
from app.modules.bugs.schemas.workflow import TransitionIn
from app.modules.projects.application import service as projects
from app.modules.testing.application import service as testing
from app.modules.testing.schemas.testing import BulkCasesIn

TITLE_CHARS = 120


class ChangeStatusPayload(TransitionIn):
    bug_id: uuid.UUID


class AddCommentPayload(CommentIn):
    bug_id: uuid.UUID


class GenerateCasesPayload(BulkCasesIn):
    suite_id: uuid.UUID


PAYLOADS: dict[str, type[BaseModel]] = {
    "create_bug": BugCreateIn,
    "change_bug_status": ChangeStatusPayload,
    "add_comment": AddCommentPayload,
    "generate_test_cases": GenerateCasesPayload,
}


def _invalid(field: str, message: str) -> Unprocessable:
    return Unprocessable("Some fields are not valid.", details=[{"loc": ["body", "payload", field], "msg": message}])


def validate(db: Session, org_id: uuid.UUID, action_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """The payload as the normal endpoint will get it, or a 422 that names the field. References are looked up in this workspace only, so
    an id of another workspace is as unknown as one that never existed. AI marks are set here and cannot be sent: a created bug is
    `ai_assisted`, generated cases are `ai_generated`."""
    model: Any
    try:
        model = PAYLOADS[action_type].model_validate(payload)
    except ValidationError as exc:
        raise Unprocessable("Some fields are not valid.", details=[
            {"loc": ["body", "payload", *[str(p) for p in err["loc"]]], "msg": str(err["msg"])} for err in exc.errors()]) from None
    try:
        if action_type == "create_bug":
            model.ai_assisted = True
            if projects.get_project(db, org_id, model.project_id).archived_at is not None:
                raise _invalid("project_id", "This project is archived and takes no new bugs.")
        elif action_type in ("change_bug_status", "add_comment"):
            bugs.get_bug(db, org_id, model.bug_id)
        else:
            testing.get_suite(db, org_id, model.suite_id)
            for case in model.cases:
                case.ai_generated = True
    except NotFound:
        field = {"create_bug": "project_id", "generate_test_cases": "suite_id"}.get(action_type, "bug_id")
        raise _invalid(field, "This record does not exist in this workspace.") from None
    return dict(model.model_dump(mode="json"))


def title_of(db: Session, org_id: uuid.UUID, action_type: str, payload: dict[str, Any]) -> str:
    """One line for the card that says what confirming will do. Built from the payload; the bug key is looked up while the bug exists."""
    def key_of(bug_id: Any) -> str:
        try:
            return bugs.get_bug(db, org_id, uuid.UUID(str(bug_id))).key
        except (NotFound, ValueError):
            return "a bug"

    if action_type == "create_bug":
        text = f"Create bug: {payload.get('title', '')}"
    elif action_type == "change_bug_status":
        text = f"Move {key_of(payload.get('bug_id'))} to {str(payload.get('to_status', '')).replace('_', ' ')}"
    elif action_type == "add_comment":
        text = f"Add a comment to {key_of(payload.get('bug_id'))}"
    else:
        count = len(payload.get("cases") or [])
        text = f"Add {count} generated test case{'s' if count != 1 else ''}"
    return text if len(text) <= TITLE_CHARS else text[:TITLE_CHARS - 3] + "..."


def execute(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, grant: Grant, proposal: AiProposal) -> tuple[str, uuid.UUID, int]:
    """Run the proposal's action as the confirming person and return (entity type, entity id, how many were made). The services commit.
    Refuses anything that is not confirmed."""
    if proposal.status != "confirmed":
        raise Conflict("This proposal has not been confirmed, so nothing was run.", code="proposal_not_confirmed",
                       details={"status": proposal.status})
    payload = proposal.payload
    actor = bugs.Actor(user_id=user_id, role=grant.role, permissions=grant.permissions)
    if proposal.action_type == "create_bug":
        bug = bugs.create_bug(db, org_id, actor, BugCreateIn.model_validate(payload))
        return "bug", bug.id, 1
    if proposal.action_type == "change_bug_status":
        moved = ChangeStatusPayload.model_validate(payload)
        bug = bugs.transition_bug(db, org_id, actor, moved.bug_id, moved.to_status, moved.comment)
        return "bug", bug.id, 1
    if proposal.action_type == "add_comment":
        said = AddCommentPayload.model_validate(payload)
        comment = bug_detail.add_comment(db, org_id, actor, said.bug_id, said.body)
        return "comment", comment.id, 1
    made = GenerateCasesPayload.model_validate(payload)
    cases = testing.create_cases(db, org_id, user_id, made.suite_id, made.cases, ai_usage_id=made.ai_usage_id)
    return "test_case", cases[0].id, len(cases)
