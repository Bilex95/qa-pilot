"""Ask QA Pilot: one chat turn (API-236, REQ-077, REQ-078, REQ-081, REQ-086, REQ-087). The turn is a small loop: the model either asks
for one read tool or answers; the server runs the tool under the caller's organization and role and shows the model what it
returned, inside a data tag. At most four tools run per turn. The whole turn is one call against the daily limit and writes one
usage row of metadata, and no message text is kept (D-097, D-018). Nothing here writes workspace data: the tools only read, and a
`propose` step only makes a pending proposal card (I-32, D-134) that the person must confirm through API-241."""

import json
import time
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.errors import AppError, NotFound
from app.core.pagination import PageParams
from app.core.permissions import Grant
from app.modules.ai.application import instructions, service, tools
from app.modules.ai.application.proposals import service as proposals
from app.modules.ai.application.tools import Record, ToolContext
from app.modules.ai.application.tools.base import serialise
from app.modules.ai.domain import chat as rules
from app.modules.ai.domain import explain
from app.modules.ai.domain.prompt import Block, block, system_prompt
from app.modules.ai.domain.proposals import MAX_PER_TURN
from app.modules.ai.domain.provider import AIProvider
from app.modules.ai.domain.rules import CHAT_MAX_TOOL_STEPS, SlidingWindow, max_tokens_for
from app.modules.ai.infrastructure import mock_chat  # noqa: F401  (registers the mock answers)
from app.modules.ai.infrastructure.models import AiProposal
from app.modules.ai.schemas.chat import AskStep, ChatIn, ChatOut, SourceOut
from app.modules.ai.schemas.proposals import ProposalIn
from app.modules.bugs.application import service as bugs
from app.modules.projects.application import service as projects

FEATURE = "ask"
ARGS_CHARS = 300


def _sources(seen: dict[tuple[str, str], Record], cited: Sequence[str]) -> list[SourceOut]:
    """The records the answer links to: the cited keys that a tool really returned in this turn, in the order cited. A key the model made
    up is dropped, so a link can never point at something no tool read."""
    by_key = {r.key.upper(): r for r in seen.values()}
    out: list[SourceOut] = []
    for key in cited:
        rec = by_key.get(key.strip().upper())
        if rec is not None and all(s.id != rec.id for s in out):
            out.append(SourceOut(type=rec.type, id=rec.id, key=rec.key, label=rec.label))  # type: ignore[arg-type]
    return out


def ask(db: Session, org: service.Organization, user_id: uuid.UUID, grant: Grant, body: ChatIn, *, provider: AIProvider | None = None,
        window: SlidingWindow | None = None) -> ChatOut:
    """Answer one question. Raises 403 `ai_disabled` and 429 (`rate_limited`, `ai_limit_reached`) before any model call. A model that
    fails or keeps answering with something invalid gives the manual fallback message (status 200, `fallback` true), never an error."""
    provider = provider or service.resolve_provider(db, org.id)  # the workspace's own key or the default chain (D-086, REQ-092)
    service.admit(db, org, user_id, feature=FEATURE, provider=provider, window=window, daily_code="ai_limit_reached")
    started = time.perf_counter()
    tally = service.Tally(provider=provider.name, model=provider.model, source=service.source_of(provider), primary=provider.name)
    style = instructions.context(db, org.id, user_id)  # tone, language and standing instructions: data under the same rules (REQ-082)

    kept = rules.keep_last_turns(body.messages)
    question = block("question", rules.protect(kept[-1].content))
    earlier = rules.history_block([(m.role, m.content) for m in kept[:-1]])
    background: list[Block] = ([earlier] if earlier else []) + (
        [rules.page_block(body.page_context.route, body.page_context.entity_ref)] if body.page_context else [])
    usable = tools.available(grant)
    may_propose = grant.can("ai.proposal.create")  # a Viewer reads only: no card, whatever the model answers (REQ-087)
    system = system_prompt(rules.task_for([(t.name, t.description) for t in usable], may_propose), style=style.style,
                           instructions=bool(style.blocks))
    ctx = ToolContext(db=db, org_id=org.id, user_id=user_id, role=grant.role, permissions=grant.permissions)

    steps: list[tuple[str, str, str]] = []  # (tool, arguments, result) of this turn
    used: list[str] = []
    seen: dict[tuple[str, str], Record] = {}
    drafts: list[Draft] = []  # cards of this turn; made after the usage row exists, and only when the turn ends in an answer
    answer: AskStep | None = None
    for _ in range(CHAT_MAX_TOOL_STEPS + 1):
        left = CHAT_MAX_TOOL_STEPS - len(steps)
        blocks = [question, *background, *([rules.results_block(steps)] if steps else []), Block("tool_budget", str(left)),
                  Block("can_propose", "yes" if may_propose else "no"), *style.blocks]

        def check(step: AskStep, left: int = left) -> str | None:
            if step.action == "tool" and left <= 0:
                return "no tools are left: answer now with action answer"
            if step.action == "propose" and left <= 0:
                return "no steps are left: answer now with action answer"
            if step.action == "propose" and not step.action_type:
                return "action_type: name the action to propose"
            if step.action == "tool" and not step.tool:
                return "tool: name the tool to call"
            if step.action == "answer" and not step.reply.strip():
                return "reply: write the answer"
            return None

        step = service.complete(provider, tally, feature=FEATURE, system=system, blocks=blocks, output_model=AskStep,
                                max_tokens=max_tokens_for(FEATURE), check=check)
        if step is None:
            break
        if step.action == "answer":
            answer = step
            break
        if step.action == "propose":
            text = _draft(db, org.id, grant, step, drafts, may_propose)
            steps.append(("propose", json.dumps({"action_type": step.action_type}, ensure_ascii=False)[:ARGS_CHARS], text))
            continue
        result = tools.dispatch(ctx, step.tool, step.args)
        for rec in result.records:
            seen.setdefault((rec.type, rec.key), rec)
        steps.append((result.tool or "unknown", json.dumps(step.args, ensure_ascii=False, default=str)[:ARGS_CHARS], result.text))
        if result.ok and result.tool not in used:
            used.append(result.tool)

    row = service.record(db, org, user_id, FEATURE, tally, started)
    if answer is None:
        service.note_confidence(db, org.id, row.id, "low")
        return ChatOut(reply=rules.FALLBACK_REPLY, sources=[], proposals=[], why="", inputs_used=used, confidence="low", usage_id=row.id,
                       provider=tally.provider, fallback=True)
    cards = [_card(db, org.id, user_id, grant, d, used, row.id) for d in drafts]
    # The why is the model's own sentence, cut to 240 characters and dropped when it repeats the question or a tool result word for
    # word (REQ-085): a model that quotes a private record cannot leak it through this field.
    why = explain.clean_why(answer.why, "Answered from the workspace data the tools returned.", [question.text, *(s[2] for s in steps)])
    service.note_confidence(db, org.id, row.id, answer.confidence)
    return ChatOut(reply=answer.reply.strip()[:rules.REPLY_CHARS], sources=_sources(seen, answer.cited),
                   proposals=[proposals.to_out(db, c) for c in cards], why=why, inputs_used=used,
                   confidence=answer.confidence, usage_id=row.id, provider=tally.provider, fallback=False)


@dataclass(frozen=True)
class Draft:
    """A card the model asked for, already checked: the role may make it and the fields are valid (nothing is stored yet)."""

    action_type: str
    payload: dict[str, Any]
    why: str
    confidence: str


def _card(db: Session, org_id: uuid.UUID, user_id: uuid.UUID, grant: Grant, draft: Draft, used: list[str],
          usage_id: uuid.UUID) -> AiProposal:
    """The pending card of a checked draft, linked to the usage row of the turn. `inputs_used` is the list of read tools, never text."""
    body = ProposalIn.model_validate({"action_type": draft.action_type, "payload": draft.payload, "feature": "ask", "why": draft.why,
                                      "inputs_used": used, "confidence": draft.confidence})
    return proposals.create(db, org_id, user_id, grant, body, ai_usage_id=usage_id, payload=draft.payload)


# The write actions the chat may propose. Test cases come from the generator (it knows the suite); the chat has no way to name one.
CHAT_ACTIONS = ("create_bug", "change_bug_status", "add_comment")


def _lookup(db: Session, org_id: uuid.UUID, payload: dict[str, Any]) -> dict[str, Any]:
    """The model names records by key (WEB-12, WEB); the server turns them into the ids of THIS workspace. A key that is not here fails the
    same way an invented one does."""
    fields = dict(payload)
    if "bug_key" in fields and "bug_id" not in fields:
        fields["bug_id"] = str(bugs.get_bug_by_ref(db, org_id, str(fields.pop("bug_key"))).id)
    if "project_key" in fields and "project_id" not in fields:
        wanted = str(fields.pop("project_key")).strip().upper()
        found, _ = projects.list_projects(db, org_id, PageParams(page=1, page_size=100), include_archived=False)
        match = next((p for p in found if p.key.upper() == wanted), None)
        if match is None:
            raise NotFound("Project not found.")
        fields["project_id"] = str(match.id)
    return fields


def _draft(db: Session, org_id: uuid.UUID, grant: Grant, step: AskStep, drafts: list[Draft], may_propose: bool) -> str:
    """Check one `propose` step and keep it. The answer for the model is one line of JSON that says a card was prepared or why it was not;
    it never contains the person's text. Nothing is written here."""
    def refuse(message: str) -> str:
        return serialise({"error": message})

    if not may_propose:
        return refuse("You cannot prepare changes for this person. Answer in words only.")
    if step.action_type not in CHAT_ACTIONS:
        return refuse("That action is not available here. Use create_bug, change_bug_status or add_comment.")
    if len(drafts) >= MAX_PER_TURN:
        return refuse("Enough cards for one answer. Answer now.")
    try:
        fields = proposals.prepare(db, org_id, grant, str(step.action_type), _lookup(db, org_id, step.payload))
    except NotFound:
        return refuse("That bug or project was not found.")
    except AppError as exc:
        first = (exc.details[0] if isinstance(exc.details, list) and exc.details else {})
        return refuse(f"The fields are not valid: {'.'.join(first.get('loc', [])[2:])}. Check them and try once more.")
    drafts.append(Draft(str(step.action_type), fields, explain.clean_why(step.why, "Prepared because you asked for this change."),
                        step.confidence))
    return serialise({"prepared": step.action_type, "note": "A card was made for the person to review. Nothing has changed yet."})
