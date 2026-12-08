import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IdMixin, TimestampMixin


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Set by a password change or a password reset. Access tokens issued before it are refused (D-055)
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserPreference(IdMixin, TimestampMixin, Base):
    """Appearance choices of one person, across every workspace (platform data, REQ-064 to REQ-066). `theme` null means the
    workspace default (indigo until the organisation settings arrive in Stage 9). No row means all defaults."""

    __tablename__ = "user_preferences"
    __table_args__ = (
        CheckConstraint("theme IS NULL OR theme IN ('indigo', 'teal', 'coral')", name="theme"),
        CheckConstraint("color_mode IN ('light', 'dark', 'system')", name="color_mode"),
        CheckConstraint("density IN ('comfortable', 'compact')", name="density"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    theme: Mapped[str | None] = mapped_column(String(16))
    color_mode: Mapped[str] = mapped_column(String(8), default="system", server_default="system")
    density: Mapped[str] = mapped_column(String(12), default="comfortable", server_default="comfortable")


class PasswordReset(IdMixin, TimestampMixin, Base):
    """A reset link an Org Admin issued for a member (D-045). The token is stored as a SHA-256 hash and shown once. It is
    single use (`used_at`), expires (`expires_at`) and is replaced by a newer link for the same person (`revoked_at`)."""

    __tablename__ = "password_resets"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RefreshToken(IdMixin, TimestampMixin, Base):
    __tablename__ = "refresh_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replaced_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("refresh_tokens.id", ondelete="SET NULL"))
    user_agent: Mapped[str | None] = mapped_column(String(255))
