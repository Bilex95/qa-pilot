import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Connection,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    PrimaryKeyConstraint,
    String,
    UniqueConstraint,
    event,
    func,
    insert,
    select,
)
from sqlalchemy.orm import Mapped, Mapper, mapped_column
from sqlalchemy.orm.attributes import get_history

from app.core.db import Base, IdMixin, TimestampMixin, utcnow
from app.core.permissions import ROLE_NAMES, CustomRole, Role, builtin_keys

ROLE_CHECK = "role in ('org_admin','qa_lead','qa_engineer','developer','viewer','custom')"


class Organization(IdMixin, TimestampMixin, Base):
    __tablename__ = "organizations"

    name: Mapped[str] = mapped_column(String(80))
    slug: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    ai_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    ai_daily_limit: Mapped[int] = mapped_column(Integer, default=500)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    # The one owner: set when the workspace is created, changed only by an ownership transfer (REQ-103). Null only for rows made
    # before the owner existed whose workspace has no active Org Admin; such a workspace has no owner rules.
    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    # General settings (I-39, REQ-104). The logo file sits on the upload volume under `logo_key` (never a public path).
    logo_key: Mapped[str | None] = mapped_column(String(64))
    logo_content_type: Mapped[str | None] = mapped_column(String(20))
    accent_theme: Mapped[str] = mapped_column(String(16), default="indigo", server_default="indigo")
    time_zone: Mapped[str] = mapped_column(String(64), default="UTC", server_default="UTC")
    date_format: Mapped[str] = mapped_column(String(20), default="dmy", server_default="dmy")
    language: Mapped[str] = mapped_column(String(8), default="en", server_default="en")
    plan: Mapped[str] = mapped_column(String(20), default="solo_flight", server_default="solo_flight")

    @property
    def effective_owner_id(self) -> uuid.UUID | None:
        """The owner; a row made before owners existed (no `owner_id`) falls back to its creator."""
        return self.owner_id or self.created_by_id

    @property
    def logo_url(self) -> str | None:
        """The authenticated logo endpoint (API-167); the version in the query changes with the file so caches refresh."""
        return f"/api/v1/orgs/{self.id}/logo?v={self.logo_key[:8]}" if self.logo_key else None


class OrgRole(IdMixin, TimestampMixin, Base):
    """A role of one workspace: the five built in ones (seeded with the workspace, never edited) and custom ones (REQ-099)."""

    __tablename__ = "roles"
    __table_args__ = (
        UniqueConstraint("org_id", "key", name="uq_roles_org_key"),
        UniqueConstraint("org_id", "id", name="uq_roles_org_id"),  # the target of the same workspace foreign keys
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(String(200), default="", server_default="")
    is_builtin: Mapped[bool] = mapped_column(Boolean, default=False)
    copied_from_key: Mapped[str | None] = mapped_column(String(20))
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


Index("uq_roles_org_lower_name", OrgRole.org_id, func.lower(OrgRole.name), unique=True)


class RolePermission(Base):
    __tablename__ = "role_permissions"
    __table_args__ = (
        PrimaryKeyConstraint("role_id", "permission_key", name="pk_role_permissions"),
        ForeignKeyConstraint(["org_id", "role_id"], ["roles.org_id", "roles.id"], ondelete="CASCADE",
                             name="fk_role_permissions_org_role"),
        Index("ix_role_permissions_org_role", "org_id", "role_id"),
    )

    role_id: Mapped[uuid.UUID] = mapped_column()
    org_id: Mapped[uuid.UUID] = mapped_column()
    permission_key: Mapped[str] = mapped_column(String(60))


class Membership(IdMixin, TimestampMixin, Base):
    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("org_id", "user_id", name="uq_memberships_org_user"),
        Index("ix_memberships_user_status", "user_id", "status"),
        Index("ix_memberships_org_role", "org_id", "role_id"),
        ForeignKeyConstraint(["org_id", "role_id"], ["roles.org_id", "roles.id"], name="fk_memberships_org_role"),
        CheckConstraint(ROLE_CHECK, name="role_valid"),
        CheckConstraint("status in ('active','removed','deactivated')", name="status_valid"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(20))  # the built in role key, or `custom` (kept in step with role_id, D-102)
    role_id: Mapped[uuid.UUID] = mapped_column()
    status: Mapped[str] = mapped_column(String(12), default="active")  # active | removed | deactivated (REQ-102)
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Invitation(IdMixin, TimestampMixin, Base):
    __tablename__ = "invitations"
    __table_args__ = (
        Index("ix_invitations_org_email", "org_id", "email"),
        ForeignKeyConstraint(["org_id", "role_id"], ["roles.org_id", "roles.id"], name="fk_invitations_org_role"),
        CheckConstraint(ROLE_CHECK, name="role_valid"),
    )

    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    email: Mapped[str] = mapped_column(String(254))
    role: Mapped[str] = mapped_column(String(20))
    role_id: Mapped[uuid.UUID] = mapped_column()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    accepted_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# Two rules that hold for every way a row is written through the ORM (services, seed, test factories), so they cannot be forgotten
# (D-158). 1: a new workspace gets its five built in roles. 2: `role_id` follows `role` for a built in role.


@event.listens_for(Organization, "after_insert")
def _seed_builtin_roles(_mapper: Mapper[Any], connection: Connection, org: Organization) -> None:
    now = utcnow()
    roles = [{"id": uuid.uuid4(), "org_id": org.id, "key": str(role), "name": ROLE_NAMES[role], "description": "",
              "is_builtin": True, "created_at": now, "updated_at": now} for role in Role]
    connection.execute(insert(OrgRole), roles)
    connection.execute(insert(RolePermission), [{"role_id": r["id"], "org_id": org.id, "permission_key": key}
                                                for r in roles for key in sorted(builtin_keys(str(r["key"])))])


@event.listens_for(Membership, "before_insert")
@event.listens_for(Membership, "before_update")
@event.listens_for(Invitation, "before_insert")
@event.listens_for(Invitation, "before_update")
def _follow_role(_mapper: Mapper[Any], connection: Connection, row: Membership | Invitation) -> None:
    if row.role == CustomRole.CUSTOM:  # a custom role is chosen by id, the writer sets it
        return
    if row.role_id is not None and not get_history(row, "role").has_changes():
        return
    row.role_id = connection.execute(select(OrgRole.id).where(
        OrgRole.org_id == row.org_id, OrgRole.key == str(row.role), OrgRole.is_builtin)).scalar_one()
