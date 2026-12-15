import uuid
from datetime import datetime
from typing import Any

from app.core.schemas import ApiModel


class AuditActorOut(ApiModel):
    id: uuid.UUID
    full_name: str


class AuditEventOut(ApiModel):
    id: uuid.UUID
    created_at: datetime
    actor_id: uuid.UUID | None
    actor_name: str | None = None  # the person's name, also after they were removed from the workspace (the user record stays)
    target_name: str | None = None  # the person the event was about (role change, removal, reset link), named like the actor
    action: str
    entity_type: str | None
    entity_id: str | None
    data: dict[str, Any]
    request_id: str | None
    source: str = "ui"  # where the action came from (REQ-111); `ui` for everything built so far
    ai_assisted: bool = False  # confirmed from an AI proposal (REQ-080)
    api_key_prefix: str | None = None  # the visible start of the key that did it, when source is api_key or mcp (never the key)
    tool_name: str | None = None  # the MCP tool that did it, when source is mcp
