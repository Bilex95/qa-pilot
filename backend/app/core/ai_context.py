"""The AI assisted mark (REQ-080, D-134). While a confirmed AI proposal runs the normal application service, this context says so, and the
two places that write history read it: `audit.record` (sets `ai_assisted` and adds the proposal id and the feature to the event) and the
bug activity writer (sets `via = ai` and the proposal id). The service itself does not know it was started by a proposal, so no module
needs a second code path for AI actions.

A ContextVar is per thread of execution, so a request that does not use `ai_action` is never marked, and the mark ends with the block."""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass(frozen=True)
class AiAction:
    proposal_id: uuid.UUID
    feature: str


_current: ContextVar[AiAction | None] = ContextVar("ai_action", default=None)


def current() -> AiAction | None:
    return _current.get()


@contextmanager
def ai_action(proposal_id: uuid.UUID, feature: str) -> Iterator[AiAction]:
    action = AiAction(proposal_id, feature)
    token = _current.set(action)
    try:
        yield action
    finally:
        _current.reset(token)
