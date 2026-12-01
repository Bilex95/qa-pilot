"""A workspace's own AI provider (API-250 to API-253, I-33). The key is accepted on PUT and on a test, and is never part of any response:
the view shows only `key_last4` (REQ-090). A validation message never repeats a value."""

from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator

from app.core.schemas import ApiModel

ProviderName = Literal["anthropic", "openai", "gemini", "openai_compatible"]
Health = Literal["ok", "degraded", "failing", "unknown"]


def _strip(value: str | None) -> str | None:
    return value.strip() if isinstance(value, str) else value


class ProviderIn(ApiModel):
    provider: ProviderName
    model: str = Field(min_length=1, max_length=80)
    base_url: str | None = Field(default=None, max_length=300)  # required for openai_compatible, https, checked against private addresses
    api_key: str = Field(min_length=8, max_length=500, repr=False)

    _clean = field_validator("provider", "model", "base_url", "api_key", mode="before")(_strip)


class ProviderTestIn(ApiModel):
    """Every field is optional: what is missing is taken from the saved settings (test the saved key, or an unsaved one)."""

    provider: ProviderName | None = None
    model: str | None = Field(default=None, min_length=1, max_length=80)
    base_url: str | None = Field(default=None, max_length=300)
    api_key: str | None = Field(default=None, min_length=8, max_length=500, repr=False)

    _clean = field_validator("model", "base_url", "api_key", mode="before")(_strip)


class ProviderOut(ApiModel):
    mode: Literal["default", "own_key"]
    provider: ProviderName | None
    model: str | None
    base_url: str | None
    key_last4: str | None  # the last 4 characters of the saved key, never the key
    last_test_at: datetime | None
    last_test_status: str | None  # ok, http_401, http_404, timeout, error...
    health: Health


class PingOut(ApiModel):
    """The shape asked of the provider by the connection test; the answer is not used, only that the call worked."""

    ok: bool = True


class ProviderTestOut(ApiModel):
    ok: bool
    reason: str | None = None  # null when ok
