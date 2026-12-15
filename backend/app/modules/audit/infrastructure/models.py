import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IdMixin, utcnow

SOURCES = ("ui", "api_key", "mcp", "integration", "system")


class AuditEvent(IdMixin, Base):
    """Append only (DOMAIN_MODEL section 6). org_id is null for identity events outside an org. `source` says where the action came from
    (default `ui`) and `ai_assisted` marks an action a person confirmed from an AI proposal (REQ-080, D-134); `api_key_prefix` and
    `tool_name` are filled by the API key and MCP issues later."""

    __tablename__ = "audit_events"
    __table_args__ = (
        CheckConstraint("source IN (" + ", ".join(repr(s) for s in SOURCES) + ")", name="source"),
        Index("ix_audit_events_org_created", "org_id", "created_at"),
        Index("ix_audit_events_action_created", "action", "created_at"),
        Index("ix_audit_events_org_source_created", "org_id", "source", text("created_at DESC")),
        Index("ix_audit_events_org_ai_created", "org_id", "ai_assisted", text("created_at DESC")),
        Index("ix_audit_events_org_actor_created", "org_id", "actor_id", text("created_at DESC")),
        Index("ix_audit_events_org_entity_created", "org_id", "entity_type", text("created_at DESC")),
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    org_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(60))
    entity_type: Mapped[str | None] = mapped_column(String(40))
    entity_id: Mapped[str | None] = mapped_column(String(64))
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    ip: Mapped[str | None] = mapped_column(String(64))
    request_id: Mapped[str | None] = mapped_column(String(64))
    source: Mapped[str] = mapped_column(String(12), default="ui", server_default="ui")
    ai_assisted: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    api_key_prefix: Mapped[str | None] = mapped_column(String(12))
    tool_name: Mapped[str | None] = mapped_column(String(60))
