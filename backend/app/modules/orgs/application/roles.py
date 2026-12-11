"""Roles and permission keys of a workspace (API-177, API-178, API-180, REQ-099).

`grant_for` is the policy lookup: the request context calls it once and every check of that request reads the answer."""

import uuid
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.core.permissions import KEYS, RESERVED, Grant, Role, role_of
from app.modules.orgs.infrastructure import repository as repo
from app.modules.orgs.infrastructure.models import Membership, OrgRole

_BUILTIN_ORDER = {str(role): n for n, role in enumerate(Role)}


@dataclass(frozen=True)
class RoleRow:
    role: OrgRole
    member_count: int
    permission_count: int


@dataclass(frozen=True)
class GridRow:
    key: str
    area: str
    description: str
    reserved: bool
    held_by_me: bool


def grant_for(db: Session, membership: Membership) -> Grant:
    return Grant(role_of(membership.role), repo.role_permission_keys(db, membership.org_id, membership.role_id))


def list_roles(db: Session, org_id: uuid.UUID) -> list[RoleRow]:
    """Built in roles first, in their usual order, then custom roles by name."""
    members, permissions = repo.member_counts_by_role(db, org_id), repo.permission_counts_by_role(db, org_id)
    roles = sorted(repo.list_roles(db, org_id), key=lambda r: (not r.is_builtin, _BUILTIN_ORDER.get(r.key, 0)))
    return [RoleRow(r, members.get(r.id, 0), permissions.get(r.id, 0)) for r in roles]


def get_role(db: Session, org_id: uuid.UUID, role_id: uuid.UUID) -> tuple[RoleRow, list[str]]:
    role = repo.get_role(db, org_id, role_id)
    if role is None:  # another workspace's role looks exactly like one that does not exist (D-003)
        raise NotFound("Role not found.")
    keys = sorted(repo.role_permission_keys(db, org_id, role.id))
    return RoleRow(role, repo.member_counts_by_role(db, org_id).get(role.id, 0), len(keys)), keys


def permission_grid(held: frozenset[str]) -> list[GridRow]:
    return [GridRow(k.key, k.area, k.description, k.key in RESERVED, k.key in held) for k in KEYS]


def ensure_mutable(role: OrgRole) -> None:
    """The one gate every change or delete of a role goes through (the editing endpoints arrive with custom roles, I-40)."""
    if role.is_builtin:
        raise Conflict("Built in roles cannot be changed or deleted.", code="builtin_role_immutable")
