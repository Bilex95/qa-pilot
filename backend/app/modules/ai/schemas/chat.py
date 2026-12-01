"""Ask QA Pilot (API-236, API-244; I-31). Messages are never stored by the server (D-097): the request carries the whole
conversation and the server keeps its last 20 turns for the one call."""

import uuid
from typing import Any, Literal

from pydantic import ConfigDict, Field, field_validator

from app.core.schemas import ApiModel
from app.modules.ai.schemas.proposals import ProposalOut

Confidence = Literal["low", "medium", "high"]
SourceType = Literal["bug", "run", "release", "case", "project"]
MESSAGE_CHARS = 4000


class ChatMessage(ApiModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MESSAGE_CHARS)

    @field_validator("content")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("The message is empty.")
        return value


class PageContext(ApiModel):
    """Where the person is in the app (a hint for "this bug", "this release"); it is user supplied, so it is data, never an instruction."""

    route: str = Field(max_length=200)
    entity_ref: str | None = Field(default=None, max_length=100)


class ChatIn(ApiModel):
    # Up to 200 are accepted so a long tab does not fail; the server keeps the last 20 (REQ-086). The last one must be the person's.
    messages: list[ChatMessage] = Field(min_length=1, max_length=200)
    page_context: PageContext | None = None

    @field_validator("messages")
    @classmethod
    def _ends_with_the_person(cls, value: list[ChatMessage]) -> list[ChatMessage]:
        if value[-1].role != "user":
            raise ValueError("The last message must be from the person asking.")
        return value


class SourceOut(ApiModel):
    """A record the answer used. Built on the server from the records the tools returned, never from what the model wrote."""

    type: SourceType
    id: uuid.UUID
    key: str
    label: str


class ChatOut(ApiModel):
    reply: str
    sources: list[SourceOut]
    proposals: list[ProposalOut]  # pending cards of this turn (REQ-079); nothing is written until confirmed; never for a Viewer
    why: str
    inputs_used: list[str]  # the read tools used for this turn, in order (references, never raw text, D-097)
    confidence: Confidence
    usage_id: uuid.UUID
    provider: str
    fallback: bool


class AskStep(ApiModel):
    """What the model answers at each step of the tool loop: either one read tool to call, or the final answer. Validated like every model
    answer; anything else goes through the correction retry. Extra fields are ignored (models add notes)."""

    model_config = ConfigDict(extra="ignore")

    action: Literal["tool", "answer", "propose"]
    tool: str | None = Field(default=None, max_length=40)
    args: dict[str, Any] = Field(default_factory=dict)
    action_type: str | None = Field(default=None, max_length=24)  # `propose`: which write (checked against the allowed list by the server)
    payload: dict[str, Any] = Field(default_factory=dict)  # `propose`: the fields; bug_key and project_key are looked up by the server
    reply: str = Field(default="", max_length=6000)
    cited: list[str] = Field(default_factory=list, max_length=30)  # record keys the reply used; checked against the tool results
    why: str = ""  # the server cuts it to 240 characters and checks it (`domain/explain.py`); a long one is no reason to retry
    confidence: Confidence = "low"


class SetupOut(ApiModel):
    source: Literal["default", "own_key"]
    provider: str
    model: str
    key_last4: str | None
    used_today: int | None  # null for a Viewer: no usage figures (D-090)
    daily_limit: int | None
    health: Literal["ok", "degraded", "down", "unknown", "not_configured"]
    who_to_ask: list[str]  # the Org Admins, by name
