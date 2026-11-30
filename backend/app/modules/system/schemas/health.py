from datetime import datetime
from typing import Literal

from app.core.schemas import ApiModel


class ProviderHealthOut(ApiModel):
    name: str  # mock, anthropic, gemini or openai_compatible
    role: Literal["primary", "fallback"]
    model: str
    configured: bool  # a key (and where needed a URL) is set; the key itself is never returned
    status: Literal["ok", "degraded", "down", "unknown", "not_configured"]
    last_call_at: datetime | None
    calls_24h: int
    errors_24h: int


class SchedulerOut(ApiModel):
    job: str | None
    last_run_at: datetime | None
    status: str | None


class SystemHealthOut(ApiModel):
    """API-366. `scheduler`, `queue_depth` and `webhook_backlog` are null until the scheduler and the webhook queue exist (I-56, I-68)."""

    checked_at: datetime
    providers: list[ProviderHealthOut]
    scheduler: SchedulerOut | None
    queue_depth: int | None
    webhook_backlog: int | None
