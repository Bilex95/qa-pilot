"""Ask QA Pilot: one chat turn (API-236, REQ-077, REQ-078, REQ-081, REQ-086, REQ-087). The turn is a small loop: the model either asks
for one read tool or answers; the server runs the tool under the caller's organization and role and shows the model what it
returned, inside a data tag. At most four tools run per turn. The whole turn is one call against the daily limit and writes one
usage row of metadata, and no message text is kept (D-097, D-018). Nothing here writes workspace data: the tools only read, and
proposal cards arrive with I-32."""

import json
import time
import uuid
from collections.abc import Sequence

from sqlalchemy.orm import Session

from app.core.permissions import Role
from app.modules.ai.application import service, tools
from app.modules.ai.application.tools import Record, ToolContext
from app.modules.ai.domain import chat as rules
from app.modules.ai.domain.prompt import Block, block, system_prompt
from app.modules.ai.domain.provider import AIProvider
from app.modules.ai.domain.rules import CHAT_MAX_TOOL_STEPS, SlidingWindow, max_tokens_for
from app.modules.ai.infrastructure import mock_chat  # noqa: F401  (registers the mock answers)
from app.modules.ai.schemas.chat import AskStep, ChatIn, ChatOut, SourceOut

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


def ask(db: Session, org: service.Organization, user_id: uuid.UUID, role: Role, body: ChatIn, *, provider: AIProvider | None = None,
        window: SlidingWindow | None = None) -> ChatOut:
    """Answer one question. Raises 403 `ai_disabled` and 429 (`rate_limited`, `ai_limit_reached`) before any model call. A model that
    fails or keeps answering with something invalid gives the manual fallback message (status 200, `fallback` true), never an error."""
    provider = provider or service.resolve_provider(db, org.id)  # the workspace's own key or the default chain (D-086, REQ-092)
    service.admit(db, org, user_id, feature=FEATURE, provider=provider, window=window, daily_code="ai_limit_reached")
    started = time.perf_counter()
    tally = service.Tally(provider=provider.name, model=provider.model, source=service.source_of(provider))

    kept = rules.keep_last_turns(body.messages)
    question = block("question", rules.protect(kept[-1].content))
    earlier = rules.history_block([(m.role, m.content) for m in kept[:-1]])
    background: list[Block] = ([earlier] if earlier else []) + (
        [rules.page_block(body.page_context.route, body.page_context.entity_ref)] if body.page_context else [])
    usable = tools.available(role)
    system = system_prompt(rules.task_for([(t.name, t.description) for t in usable]))
    ctx = ToolContext(db=db, org_id=org.id, user_id=user_id, role=role)

    steps: list[tuple[str, str, str]] = []  # (tool, arguments, result) of this turn
    used: list[str] = []
    seen: dict[tuple[str, str], Record] = {}
    answer: AskStep | None = None
    for _ in range(CHAT_MAX_TOOL_STEPS + 1):
        left = CHAT_MAX_TOOL_STEPS - len(steps)
        blocks = [question, *background, *([rules.results_block(steps)] if steps else []), Block("tool_budget", str(left))]

        def check(step: AskStep, left: int = left) -> str | None:
            if step.action == "tool" and left <= 0:
                return "no tools are left: answer now with action answer"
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
        result = tools.dispatch(ctx, step.tool, step.args)
        for rec in result.records:
            seen.setdefault((rec.type, rec.key), rec)
        steps.append((result.tool or "unknown", json.dumps(step.args, ensure_ascii=False, default=str)[:ARGS_CHARS], result.text))
        if result.ok and result.tool not in used:
            used.append(result.tool)

    row = service.record(db, org, user_id, FEATURE, tally, started)
    if answer is None:
        return ChatOut(reply=rules.FALLBACK_REPLY, sources=[], proposals=[], why="", inputs_used=used, confidence="low", usage_id=row.id,
                       provider=tally.provider, fallback=True)
    return ChatOut(reply=answer.reply.strip()[:rules.REPLY_CHARS], sources=_sources(seen, answer.cited), proposals=[],
                   why=answer.why.strip(), inputs_used=used, confidence=answer.confidence, usage_id=row.id, provider=tally.provider,
                   fallback=False)
