"""AI settings, standing instructions, data sent and health (API-245 to API-249, API-254, API-255, I-34). Nothing here carries a key."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, field_validator

from app.core.schemas import ApiModel
from app.modules.ai.domain.rules import FEATURE_LIMIT_MAX, INSTRUCTION_MAX, LANGUAGES

SwitchableFeature = Literal["bug_writer", "explain_log", "triage", "duplicates", "test_cases", "release_summary", "ask", "report"]
Tone = Literal["concise", "neutral", "friendly"]
HealthStatus = Literal["ok", "degraded", "failing", "unknown"]


# Instructions (REQ-082) -------------------------------------------------------------------------------------------------------------------

class InstructionIn(ApiModel):
    text: str = Field(max_length=INSTRUCTION_MAX)  # an empty text clears the instruction

    @field_validator("text", mode="before")
    @classmethod
    def _strip(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class InstructionOut(ApiModel):
    text: str
    set_by: str | None  # the name of the person who last saved it
    set_at: datetime | None


class InstructionsOut(ApiModel):
    workspace: InstructionOut
    personal: InstructionOut


# Settings (REQ-093, REQ-095) --------------------------------------------------------------------------------------------------------------

class FeatureSettingOut(ApiModel):
    feature: SwitchableFeature
    enabled: bool
    daily_limit: int | None  # null: no limit of its own (the workspace limit still applies)


class FeatureSettingIn(ApiModel):
    feature: SwitchableFeature
    enabled: bool
    daily_limit: Annotated[int, Field(ge=1, le=FEATURE_LIMIT_MAX)] | None = None


class SettingsOut(ApiModel):
    ai_enabled: bool
    ai_daily_limit: int
    tone: Tone
    output_language: str
    features: list[FeatureSettingOut]


class SettingsPatch(ApiModel):
    ai_enabled: bool | None = None
    ai_daily_limit: Annotated[int, Field(ge=1, le=100_000)] | None = None
    tone: Tone | None = None
    output_language: str | None = Field(default=None, max_length=20)
    features: list[FeatureSettingIn] | None = Field(default=None, max_length=16)

    @field_validator("output_language")
    @classmethod
    def _language(cls, value: str | None) -> str | None:
        if value is not None and value not in LANGUAGES:
            raise ValueError(f"Choose one of: {', '.join(LANGUAGES)}.")
        return value


# Data sent (REQ-095) and health (REQ-094) -------------------------------------------------------------------------------------------------

class DataSentOut(ApiModel):
    feature: SwitchableFeature
    fields: list[str]  # plain words, generated from the same table the prompt builders are tested against
    sent_to_model: bool  # false for the duplicate finder (no model) and for features that are not built yet


class HealthOut(ApiModel):
    status: HealthStatus
    provider: str | None
    detail_code: str | None  # a safe code such as http_401 or timeout, never an answer
    fix: str | None  # one fixed sentence that says what to do
    last_call_at: datetime | None
    last_test_at: datetime | None
