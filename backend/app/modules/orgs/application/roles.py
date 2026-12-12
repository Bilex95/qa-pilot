"""Roles and permission keys of a workspace (API-177, API-178, API-180, REQ-099).

`grant_for` is the policy lookup: the request context calls it once and every check of that request reads the answer."""

import uuid
from collections.abc import Collection
from dataclasses import dataclass
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.core.errors import Conflict, Forbidden, NotFound, Unprocessable
from app.core.permissions import CATALOGUE, KEYS, RESERVED, Grant, Role, builtin_keys, role_of
from app.modules.audit.application import service as audit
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
    """The one gate every change or delete of a role goes through (API-181, API-182)."""
    if role.is_builtin:
        raise Conflict("Built in roles cannot be changed or deleted.", code="builtin_role_immutable")


# Create, change, delete (API-179, API-181, API-182; REQ-100, REQ-101, D-161) ---------------------------------------------------

def _invalid(field: str, message: str) -> Unprocessable:
    return Unprocessable("Some fields are not valid.", details=[{"loc": ["body", field], "msg": message}])


def _check_keys(requested: Collection[str], changed: Collection[str], held: frozenset[str]) -> None:
    """The creator limit. Every key that is added or taken away must be one the person holds (403 `role_exceeds_creator`), so a
    role never grows past its editor and an editor cannot strip keys they could not give. Keys nobody may put in a custom role (the
    reserved ones) are 422 for everyone, an Org Admin included. The checks run in this order so a QA Lead who tries `member.remove`
    gets the 403 of REQ-101 and an Org Admin who tries it gets the 422."""
    unknown = sorted(k for k in requested if k not in CATALOGUE)
    if unknown:
        raise _invalid("permission_keys", f"Unknown permission: {', '.join(unknown)}.")
    changed_set = set(changed)
    lacking = sorted(changed_set - held)
    if lacking:
        raise Forbidden("You cannot give permissions you do not hold.", code="role_exceeds_creator", details={"keys": lacking})
    reserved = sorted(changed_set & RESERVED)
    if reserved:
        raise _invalid("permission_keys", f"{', '.join(reserved)} is reserved to Org Admin and can never be in a custom role.")


def _name_clash(name: str) -> Unprocessable:
    return _invalid("name", f"A role named {name} already exists. Names must be unique, 2 to 40 characters.")


def _detail(db: Session, org_id: uuid.UUID, role: OrgRole) -> tuple[RoleRow, list[str]]:
    return get_role(db, org_id, role.id)


def create_role(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, held: frozenset[str], *, name: str, description: str,
                copied_from_key: Role | None, permission_keys: list[str] | None) -> tuple[RoleRow, list[str]]:
    keys = set(permission_keys) if permission_keys is not None else (builtin_keys(copied_from_key) - RESERVED if copied_from_key else set())
    _check_keys(keys, keys, held)
    if repo.role_name_taken(db, org_id, name):
        raise _name_clash(name)
    role = OrgRole(org_id=org_id, key=f"custom-{uuid.uuid4().hex[:8]}", name=name, description=description, is_builtin=False,
                   copied_from_key=str(copied_from_key) if copied_from_key else None, created_by_id=actor_id)
    db.add(role)
    try:
        db.flush()
    except IntegrityError:  # two people saved the same name at once
        db.rollback()
        raise _name_clash(name) from None
    repo.replace_role_permissions(db, org_id, role.id, keys)
    audit.record(db, "role.created", actor_id=actor_id, org_id=org_id, entity_type="role", entity_id=role.id,
                 data={"name": name, "copied_from_key": role.copied_from_key, "permission_keys": sorted(keys)})
    db.commit()
    return _detail(db, org_id, role)


def update_role(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, held: frozenset[str], role_id: uuid.UUID, *,
                changes: dict[str, Any]) -> tuple[RoleRow, list[str]]:
    role = repo.get_role(db, org_id, role_id)
    if role is None:
        raise NotFound("Role not found.")
    ensure_mutable(role)
    data: dict[str, Any] = {}
    if "permission_keys" in changes:
        before, after = set(repo.role_permission_keys(db, org_id, role.id)), set(changes["permission_keys"])
        _check_keys(after, before ^ after, held)
        if before != after:
            repo.replace_role_permissions(db, org_id, role.id, after)
            data["added"], data["removed"] = sorted(after - before), sorted(before - after)
    if "name" in changes and changes["name"] != role.name:
        if repo.role_name_taken(db, org_id, changes["name"], except_id=role.id):
            raise _name_clash(changes["name"])
        data["name"] = {"from": role.name, "to": changes["name"]}
        role.name = changes["name"]
    if "description" in changes and changes["description"] != role.description:
        data["description_changed"] = True
        role.description = changes["description"]
    if data:
        role.updated_at = utcnow()
        audit.record(db, "role.updated", actor_id=actor_id, org_id=org_id, entity_type="role", entity_id=role.id,
                     data={"role_name": role.name, **data})
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise _name_clash(str(changes.get("name"))) from None
    return _detail(db, org_id, role)


def delete_role(db: Session, org_id: uuid.UUID, actor_id: uuid.UUID, role_id: uuid.UUID) -> None:
    role = repo.get_role(db, org_id, role_id)
    if role is None:
        raise NotFound("Role not found.")
    ensure_mutable(role)
    members = repo.member_counts_by_role(db, org_id).get(role.id, 0)
    invitations = repo.open_invitation_count(db, org_id, role.id, utcnow())
    if members or invitations:
        raise Conflict("This role is in use. Move its members to another role first.", code="role_in_use",
                       details={"member_count": members, "invitation_count": invitations})
    viewer = repo.get_builtin_role(db, org_id, str(Role.VIEWER))
    repo.release_role_history(db, org_id, role.id, viewer.id)
    keys = sorted(repo.role_permission_keys(db, org_id, role.id))
    audit.record(db, "role.deleted", actor_id=actor_id, org_id=org_id, entity_type="role", entity_id=role.id,
                 data={"name": role.name, "permission_keys": keys})
    db.delete(role)
    db.commit()
