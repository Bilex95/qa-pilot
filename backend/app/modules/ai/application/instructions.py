"""Standing instructions, tone and output language (REQ-082, REQ-095, API-245 to API-247).

The workspace instruction (Org Admin, QA Lead) and a personal one (every role that may use AI) are saved as text of at most 1,000
characters and reach the model only as DATA: each is a labelled block of the user message, under the same data rule as every other user
text, and the system prompt gets one fixed sentence that says they shape wording only (`prompt.INSTRUCTION_RULE`). They cannot change the
task, the output format, the tools or the confirmation a person gives. Tone and language are two fixed lists, so their sentence is
chosen from the code. Every change is audited (length only, never the text)."""

import uuid
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.ai.domain.prompt import PERSONAL_INSTRUCTION_TAG, WORKSPACE_INSTRUCTION_TAG, Block, block
from app.modules.ai.domain.style import style_text
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import UserAiInstruction
from app.modules.ai.schemas.settings import InstructionOut, InstructionsOut
from app.modules.audit.application import service as audit
from app.modules.auth.application import service as auth


@dataclass(frozen=True)
class Context:
    """What a model call adds for this person: the fixed style sentence and the instruction blocks that are set."""

    style: str = ""
    blocks: list[Block] = field(default_factory=list)


def context(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> Context:
    row = repo.get_settings_row(db, org_id)
    blocks: list[Block] = []
    if row is not None and row.workspace_instruction and row.workspace_instruction.strip():
        blocks.append(block(WORKSPACE_INSTRUCTION_TAG, row.workspace_instruction))
    mine = repo.get_user_instruction(db, org_id, user_id)
    if mine is not None and mine.text.strip():
        blocks.append(block(PERSONAL_INSTRUCTION_TAG, mine.text))
    return Context(style=style_text(row.tone, row.output_language) if row is not None else "", blocks=blocks)


def _name(db: Session, user_id: uuid.UUID | None) -> str | None:
    if user_id is None:
        return None
    person = auth.get_users_by_ids(db, [user_id]).get(user_id)
    return person.full_name if person is not None else None


def _workspace(db: Session, org_id: uuid.UUID) -> InstructionOut:
    row = repo.get_settings_row(db, org_id)
    if row is None or not row.workspace_instruction:
        return InstructionOut(text="", set_by=None, set_at=None)
    return InstructionOut(text=row.workspace_instruction, set_by=_name(db, row.instruction_by), set_at=row.instruction_at)


def _personal(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> InstructionOut:
    mine = repo.get_user_instruction(db, org_id, user_id)
    if mine is None or not mine.text:
        return InstructionOut(text="", set_by=None, set_at=None)
    return InstructionOut(text=mine.text, set_by=_name(db, user_id), set_at=mine.updated_at)


def view(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> InstructionsOut:
    """The workspace instruction (with who set it) and my own."""
    return InstructionsOut(workspace=_workspace(db, org_id), personal=_personal(db, org_id, user_id))


def save_workspace(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, text: str) -> InstructionOut:
    row = repo.get_or_create_settings_row(db, org_id)
    before = row.workspace_instruction or ""
    row.workspace_instruction = text or None
    row.instruction_by, row.instruction_at = (actor_id, utcnow()) if text else (None, None)
    audit.record(db, "ai.instruction_updated", actor_id=actor_id, org_id=org_id, entity_type="workspace_ai_settings", entity_id=row.id,
                 data={"scope": "workspace", "length": len(text), "was_length": len(before), "cleared": not text})
    db.commit()
    return _workspace(db, org_id)


def save_personal(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, text: str) -> InstructionOut:
    mine = repo.get_user_instruction(db, org_id, actor_id)
    before = mine.text if mine is not None else ""
    if mine is None:
        mine = UserAiInstruction(org_id=org_id, user_id=actor_id, text=text)
        db.add(mine)
    mine.text = text
    mine.updated_at = utcnow()
    db.flush()
    audit.record(db, "ai.instruction_updated", actor_id=actor_id, org_id=org_id, entity_type="user_ai_instruction", entity_id=mine.id,
                 data={"scope": "personal", "length": len(text), "was_length": len(before), "cleared": not text})
    db.commit()
    return _personal(db, org_id, actor_id)
