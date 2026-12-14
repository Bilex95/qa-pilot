import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from app.core.permissions import Role, RoleKey
from app.core.schemas import ApiModel, Email

OrgName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
Slug = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=2, max_length=40)]


class OrgCreateIn(ApiModel):
    name: OrgName
    slug: Slug = Field(description="Workspace address, lowercase letters, numbers and hyphens")


class OrgUpdateIn(ApiModel):
    name: OrgName | None = None
    ai_enabled: bool | None = None
    ai_daily_limit: Annotated[int, Field(ge=1, le=100_000)] | None = None


AccentTheme = Literal["indigo", "teal", "coral"]
DateFormat = Literal["dmy", "mdy", "iso"]
Language = Literal["en", "de", "es"]


class OrgOut(ApiModel):
    id: uuid.UUID
    name: str
    slug: str
    ai_enabled: bool
    ai_daily_limit: int
    logo_url: str | None = Field(description="Authenticated logo address (API-167), null when there is no logo")
    accent_theme: AccentTheme
    time_zone: str
    date_format: DateFormat
    language: Language
    plan: str


class GeneralUpdateIn(ApiModel):
    """Only the fields sent change (API-164). The logo has its own endpoints."""

    name: OrgName | None = None
    accent_theme: AccentTheme | None = None
    time_zone: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)] | None = None
    date_format: DateFormat | None = None
    language: Language | None = None


class GeneralOut(ApiModel):
    name: str
    slug: str
    logo_url: str | None
    accent_theme: AccentTheme
    time_zone: str
    date_format: DateFormat
    language: Language


class LogoOut(ApiModel):
    logo_url: str


class PlanMembers(ApiModel):
    count: int
    suggested_limit: int


class PlanAi(ApiModel):
    today: int
    last_30_days: int
    daily_limit: int


class PlanDisplay(ApiModel):
    id: str
    name: str
    price: str
    summary: str
    includes: list[str]


class PlanOut(ApiModel):
    plan: str
    plan_display: PlanDisplay
    members: PlanMembers
    ai: PlanAi
    storage_mb: float = Field(description="Attachment bytes in MB, one decimal")
    storage_guide_mb: int = Field(description="The suggested size, not a limit")
    invoices: Literal["not_available"]


class OrgWithRoleOut(OrgOut):
    my_role: RoleKey


class MembershipOut(ApiModel):
    id: uuid.UUID
    org_id: uuid.UUID
    user_id: uuid.UUID
    role: RoleKey


class MembershipStateOut(MembershipOut):
    status: Literal["active", "deactivated"]
    deactivated_at: datetime | None = None


class OrgCreatedOut(ApiModel):
    org: OrgOut
    membership: MembershipOut


class MyOrgOut(ApiModel):
    org: OrgOut
    role: RoleKey


class MemberUser(ApiModel):
    id: uuid.UUID
    full_name: str
    email: str | None = Field(default=None, description="Only for roles with member.list")


class MemberOut(ApiModel):
    membership_id: uuid.UUID
    user: MemberUser
    role: RoleKey
    role_id: uuid.UUID
    role_name: str = Field(description="The name of the role, also for a custom role")
    joined_at: datetime
    status: Literal["active", "deactivated"]
    is_owner: bool = Field(description="True for the one owner of the workspace")
    deactivated_at: datetime | None = None


class RoleIn(ApiModel):
    role: Role | None = Field(default=None, description="A built in role. Send this or `role_id`.")
    role_id: uuid.UUID | None = Field(default=None, description="A built in or custom role of this workspace. Send this or `role`.")

    @model_validator(mode="after")
    def _one_of(self) -> "RoleIn":
        if (self.role is None) == (self.role_id is None):
            raise ValueError("Send either role or role_id.")
        return self


class OrgOwnerOut(OrgOut):
    owner_id: uuid.UUID = Field(description="The user who owns the workspace after the transfer")


class OwnershipTransferIn(ApiModel):
    target_membership_id: uuid.UUID
    password: str = Field(min_length=1, max_length=200, description="The owner's password, asked again for this action")
    code: str | None = Field(default=None, max_length=12, description="The owner's two factor code, when they use one (I-43)")


class InvitationIn(ApiModel):
    email: Email
    role: Role


class InvitationOut(ApiModel):
    id: uuid.UUID
    email: str
    role: Role
    status: Literal["pending", "accepted", "revoked", "expired"]
    expires_at: datetime
    created_at: datetime


class InvitationCreatedOut(InvitationOut):
    invite_url: str = Field(description="Shown once. Send it yourself; no email is sent (D-011). The token is in the "
                                        "URL fragment (`/invite#<token>`), which browsers never send to a server.")


class InvitationTokenIn(ApiModel):
    """The token goes in the body, never in the path or the query (BL-014, D-055)."""

    token: Annotated[str, StringConstraints(min_length=10, max_length=200)]


class PasswordResetLinkOut(ApiModel):
    reset_url: str = Field(description="Shown once. Send it to the person yourself; no email is sent (D-045). The token is "
                                       "in the URL fragment (`/reset-password#<token>`).")
    expires_at: datetime


class InvitationPreviewOut(ApiModel):
    org_name: str
    role: Role
    email_masked: str
    expires_at: datetime


class AcceptOut(ApiModel):
    org: OrgOut
    membership: MembershipOut


class RoleOut(ApiModel):
    id: uuid.UUID
    key: str = Field(description="The built in role key, or the custom role's own key")
    name: str
    description: str
    copied_from_key: str | None = Field(description="The built in role a custom role was started from")
    is_builtin: bool
    member_count: int = Field(description="Active members holding the role")
    permission_count: int


class RoleDetailOut(RoleOut):
    permission_keys: list[str]


RoleName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=40)]
RoleDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
PermissionKeys = Annotated[list[str], Field(max_length=300, description="Permission keys from API-178; none of the reserved ones")]


class RoleCreateIn(ApiModel):
    name: RoleName = Field(description="2 to 40 characters, unique in the workspace (not case sensitive)")
    description: RoleDescription = ""
    copied_from_key: Role | None = Field(
        default=None, description="A built in role to start from; its keys are used when `permission_keys` is not sent")
    permission_keys: PermissionKeys | None = None


class RoleUpdateIn(ApiModel):
    name: RoleName | None = None
    description: RoleDescription | None = None
    permission_keys: PermissionKeys | None = Field(default=None, description="The full set the role holds after the change")


class PermissionOut(ApiModel):
    key: str
    area: str
    description: str
    reserved: bool = Field(description="A custom role can never hold it")
    held_by_me: bool
