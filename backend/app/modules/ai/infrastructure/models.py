import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, LargeBinary, String, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IdMixin, TimestampMixin
from app.modules.ai.domain.proposals import ACTION_TYPES, CONFIDENCES, PROPOSAL_FEATURES
from app.modules.ai.domain.proposals import STATUSES as PROPOSAL_STATUSES
from app.modules.ai.domain.rules import FEATURES, MODES, OUTCOMES, OWN_PROVIDERS, SOURCES, STATUSES


def _in(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class AIUsage(IdMixin, TimestampMixin, Base):
    """DOMAIN_MODEL 1.7: one row per AI call, with its status, tokens and latency. **No prompt and no answer text is stored** (D-018).
    `outcome` is set once by the person who asked (API-148). `created_at` is the time of the call."""

    __tablename__ = "ai_usage"
    __table_args__ = (
        CheckConstraint(_in("feature", FEATURES), name="feature"),
        CheckConstraint(_in("status", STATUSES), name="status"),
        CheckConstraint("outcome IS NULL OR " + _in("outcome", OUTCOMES), name="outcome"),
        CheckConstraint(_in("source", SOURCES), name="source"),
        Index("ix_ai_usage_org_created", "org_id", "created_at"),
        Index("ix_ai_usage_org_feature", "org_id", "feature"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    feature: Mapped[str] = mapped_column(String(20))
    provider: Mapped[str] = mapped_column(String(20))
    model: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(16))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0)
    outcome: Mapped[str | None] = mapped_column(String(10))
    attempts: Mapped[int] = mapped_column(Integer, nullable=True, default=1, server_default="1")  # calls made to providers (D-085)
    fallback_reason: Mapped[str | None] = mapped_column(String(24))  # why the primary was not used, for example http_503
    source: Mapped[str] = mapped_column(String(10), default="default", server_default="default")  # default AI or the workspace's own_key


class AiProposal(IdMixin, TimestampMixin, Base):
    """DOMAIN_MODEL 11.2 and 1.7: one proposed write, with its exact fields (`payload`), for the person who will confirm it (`user_id`).
    Nothing the payload describes has happened while the status is not `confirmed`. The payload is what the person sees and edits; it
    holds workspace data, so it is purged 24 hours after creation (REQ-213). `result_entity_*` names what the confirmed action made."""

    __tablename__ = "ai_proposals"
    __table_args__ = (
        CheckConstraint(_in("action_type", ACTION_TYPES), name="action_type"),
        CheckConstraint(_in("feature", PROPOSAL_FEATURES), name="feature"),
        CheckConstraint(_in("status", PROPOSAL_STATUSES), name="status"),
        CheckConstraint(_in("confidence", CONFIDENCES), name="confidence"),
        Index("ix_ai_proposals_user_status_expires", "org_id", "user_id", "status", "expires_at"),
        Index("ix_ai_proposals_created", "created_at"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    feature: Mapped[str] = mapped_column(String(12))
    action_type: Mapped[str] = mapped_column(String(24))
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    why: Mapped[str] = mapped_column(String(240), default="", server_default="")
    inputs_used: Mapped[list[str]] = mapped_column(JSONB, default=list)
    confidence: Mapped[str] = mapped_column(String(6), default="low", server_default="low")
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    result_entity_type: Mapped[str | None] = mapped_column(String(20))
    result_entity_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    ai_usage_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("ai_usage.id", ondelete="SET NULL"))
    failure_code: Mapped[str | None] = mapped_column(String(40))


class WorkspaceAiSettings(IdMixin, TimestampMixin, Base):
    """DOMAIN_MODEL 1.7: the AI settings of one workspace, one row at most. In this issue: where the AI comes from (`mode`), the
    workspace's own provider, model, base URL and key, and the last connection test. The key is stored only as ciphertext
    (`app.core.crypto`, D-095) with its last 4 characters; no response, log or audit event carries it (REQ-090)."""

    __tablename__ = "workspace_ai_settings"
    __table_args__ = (
        CheckConstraint(_in("mode", MODES), name="mode"),
        CheckConstraint("provider IS NULL OR " + _in("provider", OWN_PROVIDERS), name="provider"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), unique=True)
    mode: Mapped[str] = mapped_column(String(10), default="default", server_default="default")
    provider: Mapped[str | None] = mapped_column(String(20))
    model: Mapped[str | None] = mapped_column(String(80))
    base_url: Mapped[str | None] = mapped_column(String(300))
    key_enc: Mapped[bytes | None] = mapped_column(LargeBinary)
    key_last4: Mapped[str | None] = mapped_column(String(4))
    last_test_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_test_status: Mapped[str | None] = mapped_column(String(16))  # ok, http_401, http_404, timeout, error, ...
    health_status: Mapped[str | None] = mapped_column(String(10))  # ok, degraded, failing
    health_detail_code: Mapped[str | None] = mapped_column(String(24))
    health_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
