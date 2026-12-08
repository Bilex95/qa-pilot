"""The AI home (API-243, I-37): what AI did in the range, what waits for the caller and what it saved. No prompt or answer text."""

import uuid
from datetime import datetime
from typing import Literal

from app.core.schemas import ApiModel
from app.modules.ai.schemas.proposals import ActionType, Confidence
from app.modules.ai.schemas.settings import HealthOut
from app.modules.ai.schemas.usage import Feature


class HomeFeatureOut(ApiModel):
    feature: Feature
    calls: int
    accepted: int
    edited: int
    discarded: int


class WaitingOut(ApiModel):
    proposal_id: uuid.UUID
    kind: ActionType
    title: str  # one line that says what confirming will do
    entity_type: Literal["bug", "project"]
    entity_ref: str | None  # the bug key or project key to open; null when the record is gone
    confidence: Confidence
    expires_at: datetime


class HomeUsageOut(ApiModel):
    used_today: int
    daily_limit: int


class MinutesOut(ApiModel):
    feature: str
    minutes: int


class HomeOut(ApiModel):
    range: Literal["7d", "30d"]
    ai_enabled: bool
    by_feature: list[HomeFeatureOut]
    waiting: list[WaitingOut]  # the caller's own pending cards, soonest to expire first
    acceptance_rate: int | None  # percent accepted or edited; duplicate checks and chat are not counted
    est_minutes_saved: int
    estimate_note: str
    minutes_per_feature: list[MinutesOut]  # the table behind the estimate
    usage: HomeUsageOut
    health: HealthOut | None  # Org Admin only (REQ-094)
