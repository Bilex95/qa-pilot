"""AI proposal cards (API-237 to API-242, I-32). The payload is the exact set of fields the normal endpoint will receive."""

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import Field, StringConstraints

from app.core.schemas import ApiModel

ActionType = Literal["create_bug", "change_bug_status", "add_comment", "generate_test_cases"]
ProposalFeature = Literal["ask", "report", "test_cases"]
ProposalStatus = Literal["pending", "confirmed", "declined", "expired", "failed"]
Confidence = Literal["low", "medium", "high"]
Why = Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)]
Reference = Annotated[str, StringConstraints(max_length=60)]


class ProposalIn(ApiModel):
    action_type: ActionType
    payload: dict[str, Any]
    feature: ProposalFeature | None = None  # default: `test_cases` for generate_test_cases, else `ask`
    why: Why = ""
    inputs_used: list[Reference] = Field(default_factory=list, max_length=20)
    confidence: Confidence = "low"


class ProposalUpdateIn(ApiModel):
    payload: dict[str, Any]


class ProposalOut(ApiModel):
    id: uuid.UUID
    user_id: uuid.UUID
    feature: ProposalFeature
    action_type: ActionType
    title: str = ""  # one line that says what confirming will do, built by the server from the payload (`service.to_out`)
    payload: dict[str, Any]
    why: str
    inputs_used: list[str]
    confidence: Confidence
    status: ProposalStatus
    expires_at: datetime
    confirmed_at: datetime | None
    result_entity_type: str | None
    result_entity_id: uuid.UUID | None
    ai_usage_id: uuid.UUID | None
    failure_code: str | None
    created_at: datetime


class ResultOut(ApiModel):
    entity_type: str
    id: uuid.UUID
    count: int = 1  # more than 1 for generated test cases (`id` is the first)


class ConfirmOut(ApiModel):
    proposal: ProposalOut
    result: ResultOut
