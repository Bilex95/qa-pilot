"""Org, member and invitation endpoints API-020 to API-031, the reset link endpoint API-151 and the role endpoints API-177 to API-182."""

import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query, Request, UploadFile, status
from fastapi.responses import FileResponse

from app.core.deps import DB, CurrentUser, OrgContext, require
from app.core.errors import AppError, Unprocessable
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Role
from app.core.schemas import errors
from app.modules.orgs.application import general, roles, service
from app.modules.orgs.domain import general as general_rules
from app.modules.orgs.infrastructure.models import Invitation
from app.modules.orgs.schemas.orgs import (
    AcceptOut,
    GeneralOut,
    GeneralUpdateIn,
    InvitationCreatedOut,
    InvitationIn,
    InvitationOut,
    InvitationPreviewOut,
    InvitationTokenIn,
    LogoOut,
    MemberOut,
    MembershipOut,
    MembershipStateOut,
    MemberUser,
    MyOrgOut,
    OrgCreatedOut,
    OrgCreateIn,
    OrgOut,
    OrgOwnerOut,
    OrgUpdateIn,
    OrgWithRoleOut,
    OwnershipTransferIn,
    PasswordResetLinkOut,
    PermissionOut,
    PlanOut,
    RoleCreateIn,
    RoleDetailOut,
    RoleIn,
    RoleOut,
    RoleUpdateIn,
)

router = APIRouter(tags=["orgs"])
ORG_ERR = errors(401, 403, 404, 422)


def _inv_out[T: InvitationOut](inv: Invitation, cls: type[T] = InvitationOut, **extra: Any) -> T:  # type: ignore[assignment]
    return cls(id=inv.id, email=inv.email, role=inv.role, status=service.invitation_status(inv),
               expires_at=inv.expires_at, created_at=inv.created_at, **extra)


@router.post("/orgs", status_code=status.HTTP_201_CREATED, response_model=OrgCreatedOut, responses=errors(401, 409, 422))
def create_org(body: OrgCreateIn, db: DB, user: CurrentUser) -> OrgCreatedOut:
    org, m = service.create_org(db, user_id=user.id, name=body.name, slug=body.slug)
    return OrgCreatedOut(org=OrgOut.model_validate(org), membership=MembershipOut.model_validate(m))


@router.get("/orgs", response_model=list[MyOrgOut], responses=errors(401))
def my_orgs(db: DB, user: CurrentUser) -> list[MyOrgOut]:
    return [MyOrgOut(org=OrgOut.model_validate(o), role=m.role) for o, m in service.memberships_for_user(db, user.id)]


@router.get("/orgs/{org_id}", response_model=OrgWithRoleOut, responses=ORG_ERR)
def get_org(ctx: Annotated[OrgContext, Depends(require("org.read"))]) -> OrgWithRoleOut:
    return OrgWithRoleOut(**OrgOut.model_validate(ctx.org).model_dump(), my_role=ctx.role)


@router.patch("/orgs/{org_id}", response_model=OrgOut, responses=ORG_ERR)
def update_org(body: OrgUpdateIn, db: DB, ctx: Annotated[OrgContext, Depends(require("org.update_settings"))]) -> OrgOut:
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise Unprocessable("Nothing to change.", details=[{"loc": ["body"], "msg": "Send at least one field."}])
    return OrgOut.model_validate(service.update_org(db, ctx.org, actor_id=ctx.user.id, changes=changes))


@router.patch("/orgs/{org_id}/settings/general", response_model=GeneralOut, responses=ORG_ERR)
def update_general(body: GeneralUpdateIn, db: DB,
                   ctx: Annotated[OrgContext, Depends(require("settings.general.update"))]) -> GeneralOut:
    """Name, accent, time zone, date format and language (API-164). Only the fields sent change."""
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise Unprocessable("Nothing to change.", details=[{"loc": ["body"], "msg": "Send at least one field."}])
    return GeneralOut.model_validate(general.update_general(db, ctx.org, actor_id=ctx.user.id, changes=changes))


@router.post("/orgs/{org_id}/settings/general/logo", response_model=LogoOut, responses=errors(401, 403, 404, 413, 415, 422))
def upload_logo(request: Request, file: UploadFile, db: DB,
                ctx: Annotated[OrgContext, Depends(require("settings.general.update"))]) -> LogoOut:
    """Multipart form with one `file`: PNG, JPEG or WebP, at most 512 KB, checked by its first bytes (API-165)."""
    limit = general_rules.MAX_LOGO_BYTES
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit + 1024 * 1024:
        raise AppError("A logo can be at most 512 KB.", code="file_too_large", status_code=413, details={"max_bytes": limit})
    data = file.file.read(limit + 1)
    return LogoOut(logo_url=general.set_logo(db, ctx.org, actor_id=ctx.user.id, data=data))


@router.delete("/orgs/{org_id}/settings/general/logo", status_code=status.HTTP_204_NO_CONTENT, responses=ORG_ERR)
def delete_logo(db: DB, ctx: Annotated[OrgContext, Depends(require("settings.general.update"))]) -> None:
    general.remove_logo(db, ctx.org, actor_id=ctx.user.id)


LOGO_OK = {"description": "The logo image", "content": {"image/png": {}, "image/jpeg": {}, "image/webp": {}}}


@router.get("/orgs/{org_id}/logo", response_model=None, responses={**ORG_ERR, 200: LOGO_OK})
def get_logo(ctx: Annotated[OrgContext, Depends(require("org.read"))]) -> FileResponse:
    """The logo of the workspace for every member (API-167); `nosniff` and a private cache."""
    path, content_type = general.open_logo(ctx.org)
    headers = {"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300"}
    return FileResponse(path, media_type=content_type, headers=headers)


@router.get("/orgs/{org_id}/plan", response_model=PlanOut, responses=ORG_ERR)
def get_plan(db: DB, ctx: Annotated[OrgContext, Depends(require("settings.plan.read"))]) -> PlanOut:
    """The plan with its listed limits (information only) and the usage of the workspace (API-170)."""
    return PlanOut.model_validate(general.plan_usage(db, ctx.org))


@router.get("/orgs/{org_id}/members", response_model=Page[MemberOut], responses=ORG_ERR)
def list_members(
    db: DB,
    ctx: Annotated[OrgContext, Depends(require("member.list_basic"))],
    params: Annotated[PageParams, Depends(page_params)],
    q: Annotated[str | None, Query(max_length=100)] = None,
    role: Role | None = None,
    status_filter: Annotated[Literal["active", "deactivated", "all"], Query(alias="status", description="Only people who may read "
                             "the full list (`member.list`) see deactivated members; everyone else always gets active ones.")] = "active",
) -> Page[MemberOut]:
    show_email = ctx.can("member.list")
    rows, total = service.list_members(db, ctx.org_id, params, q=q, role=role,
                                       status=status_filter if show_email else "active")
    items = [MemberOut(membership_id=r.membership.id, role=r.membership.role, role_id=r.membership.role_id, role_name=r.role_name,
                       joined_at=r.membership.created_at, status=r.membership.status,  # type: ignore[arg-type]
                       is_owner=r.is_owner, deactivated_at=r.membership.deactivated_at,
                       user=MemberUser(id=r.membership.user_id, full_name=r.full_name,
                                       email=r.email if show_email else None)) for r in rows]
    return Page(items=items, page=params.page, page_size=params.page_size, total=total)


MemberId = Annotated[uuid.UUID, Path(description="Membership id")]


@router.patch("/orgs/{org_id}/members/{membership_id}", response_model=MembershipOut, responses=errors(401, 403, 404, 409, 422))
def change_role(membership_id: MemberId, body: RoleIn, db: DB,
                ctx: Annotated[OrgContext, Depends(require("member.update_role"))]) -> MembershipOut:
    """Give a person a built in role (`role`) or any role of the workspace, a custom one included (`role_id`)."""
    m = service.change_role(db, ctx.org_id, membership_id, role=body.role, role_id=body.role_id, actor_id=ctx.user.id)
    return MembershipOut.model_validate(m)


@router.post("/orgs/{org_id}/members/{membership_id}/deactivate", response_model=MembershipStateOut,
             responses=errors(401, 403, 404, 409, 422))
def deactivate_member(membership_id: MemberId, db: DB,
                      ctx: Annotated[OrgContext, Depends(require("member.deactivate"))]) -> MembershipStateOut:
    """Turn a person's access off (API-183): refresh tokens revoked, 403 `member_deactivated` on their next request in this
    workspace, history kept. 409 `last_admin`, 409 `own_account`, 403 `owner_required` for the owner."""
    return MembershipStateOut.model_validate(service.deactivate_member(db, ctx.org_id, membership_id, actor_id=ctx.user.id))


@router.post("/orgs/{org_id}/members/{membership_id}/reactivate", response_model=MembershipStateOut,
             responses=errors(401, 403, 404, 409, 422))
def reactivate_member(membership_id: MemberId, db: DB,
                      ctx: Annotated[OrgContext, Depends(require("member.deactivate"))]) -> MembershipStateOut:
    """Turn a deactivated person's access on again, with the role they had (API-184). 409 `not_deactivated` otherwise."""
    return MembershipStateOut.model_validate(service.reactivate_member(db, ctx.org_id, membership_id, actor_id=ctx.user.id))


@router.post("/orgs/{org_id}/ownership-transfer", response_model=OrgOwnerOut, responses=errors(400, 401, 403, 404, 422))
def transfer_ownership(body: OwnershipTransferIn, db: DB,
                       ctx: Annotated[OrgContext, Depends(require("org.transfer_ownership"))]) -> OrgOwnerOut:
    """The owner hands the workspace to another active Org Admin (API-188). Needs the owner's password again: 400
    `wrong_password`; 403 `owner_required` for anyone but the owner; 422 when the target is not an active Org Admin. The previous
    owner stays an Org Admin."""
    org = service.transfer_ownership(db, ctx.org_id, actor=ctx.user, target_membership_id=body.target_membership_id,
                                     password=body.password, code=body.code)
    return OrgOwnerOut(**OrgOut.model_validate(org).model_dump(), owner_id=org.owner_id)  # type: ignore[arg-type]


@router.delete("/orgs/{org_id}/members/{membership_id}", status_code=status.HTTP_204_NO_CONTENT,
               responses=errors(401, 403, 404, 409))
def remove_member(membership_id: MemberId, db: DB,
                  ctx: Annotated[OrgContext, Depends(require("member.remove"))]) -> None:
    service.remove_member(db, ctx.org_id, membership_id, actor_id=ctx.user.id)


@router.post("/orgs/{org_id}/invitations", status_code=status.HTTP_201_CREATED, response_model=InvitationCreatedOut,
             responses=errors(401, 403, 404, 409, 422))
def create_invitation(body: InvitationIn, db: DB,
                      ctx: Annotated[OrgContext, Depends(require("invitation.create"))]) -> InvitationCreatedOut:
    inv, url = service.create_invitation(db, ctx.org, email=body.email, role=body.role, actor_id=ctx.user.id)
    return _inv_out(inv, InvitationCreatedOut, invite_url=url)


@router.get("/orgs/{org_id}/invitations", response_model=list[InvitationOut], responses=ORG_ERR)
def list_invitations(
    db: DB, ctx: Annotated[OrgContext, Depends(require("invitation.list"))],
    status_filter: Annotated[Literal["pending", "accepted", "revoked", "expired"] | None, Query(alias="status")] = None,
) -> list[InvitationOut]:
    return [_inv_out(i) for i in service.list_invitations(db, ctx.org_id, status=status_filter)]


@router.delete("/orgs/{org_id}/invitations/{invitation_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ORG_ERR)
def revoke_invitation(invitation_id: uuid.UUID, db: DB,
                      ctx: Annotated[OrgContext, Depends(require("invitation.revoke"))]) -> None:
    service.revoke_invitation(db, ctx.org_id, invitation_id, actor_id=ctx.user.id)


# The token travels in the body, never in the path or the query, so it stays out of logs, history and Referer (BL-014, D-055)
@router.post("/invitations/preview", response_model=InvitationPreviewOut, responses=errors(410, 422))
def preview_invitation(body: InvitationTokenIn, db: DB) -> InvitationPreviewOut:
    inv, org, masked = service.preview_invitation(db, body.token)
    return InvitationPreviewOut(org_name=org.name, role=inv.role, email_masked=masked, expires_at=inv.expires_at)


@router.post("/invitations/accept", response_model=AcceptOut, responses=errors(401, 403, 409, 410, 422))
def accept_invitation(body: InvitationTokenIn, db: DB, user: CurrentUser) -> AcceptOut:
    org, m = service.accept_invitation(db, body.token, user_id=user.id, user_email=user.email)
    return AcceptOut(org=OrgOut.model_validate(org), membership=MembershipOut.model_validate(m))


def _role_out[T: RoleOut](row: roles.RoleRow, cls: type[T] = RoleOut, **extra: Any) -> T:  # type: ignore[assignment]
    return cls(id=row.role.id, key=row.role.key, name=row.role.name, description=row.role.description,
               copied_from_key=row.role.copied_from_key, is_builtin=row.role.is_builtin,
               member_count=row.member_count, permission_count=row.permission_count, **extra)


@router.get("/orgs/{org_id}/roles", response_model=list[RoleOut], responses=ORG_ERR)
def list_roles(db: DB, ctx: Annotated[OrgContext, Depends(require("member.list"))]) -> list[RoleOut]:
    """The built in roles and the custom roles of the workspace, with how many people hold each (API-177)."""
    return [_role_out(r) for r in roles.list_roles(db, ctx.org_id)]


@router.get("/orgs/{org_id}/permissions", response_model=list[PermissionOut], responses=ORG_ERR)
def list_permissions(ctx: Annotated[OrgContext, Depends(require("role.manage"))]) -> list[PermissionOut]:
    """Every permission key with its area and description: the grid of the role editor (API-178)."""
    return [PermissionOut.model_validate(row) for row in roles.permission_grid(ctx.permissions)]


@router.get("/orgs/{org_id}/roles/{role_id}", response_model=RoleDetailOut, responses=ORG_ERR)
def get_role(role_id: uuid.UUID, db: DB,
             ctx: Annotated[OrgContext, Depends(require("member.list"))]) -> RoleDetailOut:
    """One role with its permission keys (API-180). A role of another workspace is 404."""
    row, keys = roles.get_role(db, ctx.org_id, role_id)
    return _role_out(row, RoleDetailOut, permission_keys=keys)


ROLE_WRITE_ERR = errors(401, 403, 404, 409, 422)


@router.post("/orgs/{org_id}/roles", status_code=status.HTTP_201_CREATED, response_model=RoleDetailOut, responses=ROLE_WRITE_ERR)
def create_role(body: RoleCreateIn, db: DB, ctx: Annotated[OrgContext, Depends(require("role.manage"))]) -> RoleDetailOut:
    """A custom role (API-179). It never holds a key the caller does not hold (403 `role_exceeds_creator`); the keys reserved to Org
    Admin are 422; the name is unique in the workspace (422)."""
    row, keys = roles.create_role(db, ctx.org_id, ctx.user.id, ctx.permissions, name=body.name, description=body.description,
                                  copied_from_key=body.copied_from_key, permission_keys=body.permission_keys)
    return _role_out(row, RoleDetailOut, permission_keys=keys)


@router.patch("/orgs/{org_id}/roles/{role_id}", response_model=RoleDetailOut, responses=ROLE_WRITE_ERR)
def update_role(role_id: uuid.UUID, body: RoleUpdateIn, db: DB,
                ctx: Annotated[OrgContext, Depends(require("role.manage"))]) -> RoleDetailOut:
    """Rename, describe or change the keys of a custom role (API-181). The same creator limit applies to every key added or taken
    away; the change applies on the next request of every member who holds the role. Built in roles are 409."""
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise Unprocessable("Nothing to change.", details=[{"loc": ["body"], "msg": "Send at least one field."}])
    row, keys = roles.update_role(db, ctx.org_id, ctx.user.id, ctx.permissions, role_id, changes=changes)
    return _role_out(row, RoleDetailOut, permission_keys=keys)


@router.delete("/orgs/{org_id}/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ROLE_WRITE_ERR)
def delete_role(role_id: uuid.UUID, db: DB, ctx: Annotated[OrgContext, Depends(require("role.manage"))]) -> None:
    """Delete a custom role nobody holds (API-182): 409 `role_in_use` while a member holds it or an invitation can still use it."""
    roles.delete_role(db, ctx.org_id, ctx.user.id, role_id)


@router.post("/orgs/{org_id}/members/{membership_id}/password-reset", status_code=status.HTTP_201_CREATED,
             response_model=PasswordResetLinkOut, responses=errors(401, 403, 404, 409))
def create_password_reset_link(membership_id: uuid.UUID, db: DB,
                               ctx: Annotated[OrgContext, Depends(require("member.reset_password"))]) -> PasswordResetLinkOut:
    url, expires = service.create_password_reset_link(db, ctx.org, membership_id, actor_id=ctx.user.id)
    return PasswordResetLinkOut(reset_url=url, expires_at=expires)
