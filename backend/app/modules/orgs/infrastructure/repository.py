"""Org persistence. Every query on tenant data takes org_id (NFR-TEN-02)."""

import uuid
from collections.abc import Collection
from datetime import datetime
from typing import Any

from sqlalchemy import Select, delete, func, select, update
from sqlalchemy.orm import Session

from app.core.readviews import users_view as u
from app.modules.orgs.infrastructure.models import Invitation, Membership, Organization, OrgRole, RolePermission


def get_org(db: Session, org_id: uuid.UUID) -> Organization | None:
    return db.get(Organization, org_id)


def get_org_by_slug(db: Session, slug: str) -> Organization | None:
    return db.scalar(select(Organization).where(Organization.slug == slug))


def get_active_membership(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> Membership | None:
    return db.scalar(select(Membership).where(Membership.org_id == org_id, Membership.user_id == user_id,
                                              Membership.status == "active"))


def get_membership_any_status(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> Membership | None:
    return db.scalar(select(Membership).where(Membership.org_id == org_id, Membership.user_id == user_id))


def get_membership_by_id(db: Session, org_id: uuid.UUID, membership_id: uuid.UUID, *, lock: bool = False,
                         status: str | None = "active") -> Membership | None:
    """`status=None` finds a membership in any state (removed people are never listed, the caller decides what to do)."""
    stmt = select(Membership).where(Membership.org_id == org_id, Membership.id == membership_id)
    if status is not None:
        stmt = stmt.where(Membership.status == status)
    return db.scalar(stmt.with_for_update() if lock else stmt)


def memberships_for_user(db: Session, user_id: uuid.UUID, *, include_deactivated: bool = False) -> list[tuple[Organization, Membership]]:
    states = ["active", "deactivated"] if include_deactivated else ["active"]
    stmt = (select(Organization, Membership).join(Membership, Membership.org_id == Organization.id)
            .where(Membership.user_id == user_id, Membership.status.in_(states))
            .order_by((Membership.status != "active"), Organization.name))
    return [(o, m) for o, m in db.execute(stmt).all()]


def lock_org(db: Session, org_id: uuid.UUID) -> Organization | None:
    """The workspace row, locked, so two ownership changes or admin changes in one workspace run one after the other."""
    return db.scalar(select(Organization).where(Organization.id == org_id).with_for_update())


def count_active_admins(db: Session, org_id: uuid.UUID) -> int:
    return int(db.scalar(select(func.count()).select_from(Membership).where(
        Membership.org_id == org_id, Membership.status == "active", Membership.role == "org_admin")) or 0)


def role_permission_keys(db: Session, org_id: uuid.UUID, role_id: uuid.UUID) -> frozenset[str]:
    return frozenset(db.scalars(select(RolePermission.permission_key).where(RolePermission.org_id == org_id,
                                                                           RolePermission.role_id == role_id)))


def list_roles(db: Session, org_id: uuid.UUID) -> list[OrgRole]:
    return list(db.scalars(select(OrgRole).where(OrgRole.org_id == org_id).order_by(OrgRole.name)))


def get_role(db: Session, org_id: uuid.UUID, role_id: uuid.UUID) -> OrgRole | None:
    return db.scalar(select(OrgRole).where(OrgRole.org_id == org_id, OrgRole.id == role_id))


def get_builtin_role(db: Session, org_id: uuid.UUID, key: str) -> OrgRole:
    return db.scalars(select(OrgRole).where(OrgRole.org_id == org_id, OrgRole.key == key, OrgRole.is_builtin)).one()


def role_name_taken(db: Session, org_id: uuid.UUID, name: str, *, except_id: uuid.UUID | None = None) -> bool:
    stmt = select(func.count()).select_from(OrgRole).where(OrgRole.org_id == org_id, func.lower(OrgRole.name) == name.lower())
    if except_id is not None:
        stmt = stmt.where(OrgRole.id != except_id)
    return bool(db.scalar(stmt))


def replace_role_permissions(db: Session, org_id: uuid.UUID, role_id: uuid.UUID, keys: Collection[str]) -> None:
    db.execute(delete(RolePermission).where(RolePermission.org_id == org_id, RolePermission.role_id == role_id))
    db.add_all([RolePermission(org_id=org_id, role_id=role_id, permission_key=k) for k in sorted(keys)])


def open_invitation_count(db: Session, org_id: uuid.UUID, role_id: uuid.UUID, now: datetime) -> int:
    """Invitations that can still be accepted with this role."""
    return int(db.scalar(select(func.count()).select_from(Invitation).where(
        Invitation.org_id == org_id, Invitation.role_id == role_id, Invitation.accepted_at.is_(None),
        Invitation.revoked_at.is_(None), Invitation.expires_at > now)) or 0)


def release_role_history(db: Session, org_id: uuid.UUID, role_id: uuid.UUID, viewer_id: uuid.UUID) -> None:
    """Rows of removed members and of invitations that can no longer be used still point at the role: they move to Viewer so the role
    can go (both columns are written, a bulk update does not run the mapper rule of D-158)."""
    for table in (Membership, Invitation):
        db.execute(update(table).where(table.org_id == org_id, table.role_id == role_id).values(role="viewer", role_id=viewer_id))


def member_counts_by_role(db: Session, org_id: uuid.UUID) -> dict[uuid.UUID, int]:
    # A deactivated person keeps their role for reactivation, so the role is still held (a role they hold cannot be deleted)
    stmt = (select(Membership.role_id, func.count()).where(Membership.org_id == org_id,
                                                           Membership.status.in_(("active", "deactivated")))
            .group_by(Membership.role_id))
    return {role_id: int(n) for role_id, n in db.execute(stmt).all()}


def permission_counts_by_role(db: Session, org_id: uuid.UUID) -> dict[uuid.UUID, int]:
    stmt = (select(RolePermission.role_id, func.count()).where(RolePermission.org_id == org_id)
            .group_by(RolePermission.role_id))
    return {role_id: int(n) for role_id, n in db.execute(stmt).all()}


def members_query(org_id: uuid.UUID, *, q: str | None, role: str | None, states: tuple[str, ...] = ("active",)) -> Select[Any]:
    """Memberships with user name and email, for search and sort by name."""
    stmt = (select(Membership, u.c.full_name, u.c.email).join(u, u.c.id == Membership.user_id)
            .where(Membership.org_id == org_id, Membership.status.in_(states)))
    if role:
        stmt = stmt.where(Membership.role == role)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(u.c.full_name).like(like) | func.lower(u.c.email).like(like))
    return stmt.order_by(u.c.full_name, Membership.id)


def get_invitation(db: Session, org_id: uuid.UUID, invitation_id: uuid.UUID) -> Invitation | None:
    return db.scalar(select(Invitation).where(Invitation.org_id == org_id, Invitation.id == invitation_id))


def get_invitation_by_hash(db: Session, token_hash: str, *, lock: bool = False) -> Invitation | None:
    stmt = select(Invitation).where(Invitation.token_hash == token_hash)
    return db.scalar(stmt.with_for_update() if lock else stmt)


def pending_invitations(db: Session, org_id: uuid.UUID, email: str | None = None) -> list[Invitation]:
    stmt = select(Invitation).where(Invitation.org_id == org_id, Invitation.accepted_at.is_(None),
                                    Invitation.revoked_at.is_(None))
    if email:
        stmt = stmt.where(Invitation.email == email)
    return list(db.scalars(stmt))


def list_invitations(db: Session, org_id: uuid.UUID) -> list[Invitation]:
    return list(db.scalars(select(Invitation).where(Invitation.org_id == org_id)
                           .order_by(Invitation.created_at.desc())))


def pending_invitations_for_email(db: Session, email: str) -> list[tuple[Invitation, Organization]]:
    stmt = (select(Invitation, Organization).join(Organization, Organization.id == Invitation.org_id)
            .where(Invitation.email == email, Invitation.accepted_at.is_(None), Invitation.revoked_at.is_(None)))
    return [(i, o) for i, o in db.execute(stmt).all()]
