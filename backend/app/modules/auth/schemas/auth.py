import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from app.core.permissions import Role, RoleKey
from app.core.schemas import ApiModel, Email, Name

Password = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class RegisterIn(ApiModel):
    full_name: Name
    email: Email
    password: Password = Field(description="At least 10 characters with a letter and a number")


class LoginIn(ApiModel):
    email: Email
    password: Password


class RefreshIn(ApiModel):
    refresh_token: Annotated[str, StringConstraints(min_length=10, max_length=200)]


class UserOut(ApiModel):
    id: uuid.UUID
    email: str
    full_name: str
    created_at: datetime


class TokensOut(ApiModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"  # noqa: S105 (OAuth token type, not a secret)
    expires_in: int


class AuthOut(TokensOut):
    user: UserOut


class MeOrg(ApiModel):
    id: uuid.UUID
    name: str
    slug: str
    ai_enabled: bool
    logo_url: str | None = None
    accent_theme: Literal["indigo", "teal", "coral"] = "indigo"
    time_zone: str = "UTC"
    date_format: Literal["dmy", "mdy", "iso"] = "dmy"


class MeMembership(ApiModel):
    org: MeOrg
    role: RoleKey
    role_id: uuid.UUID
    permissions: list[str] = Field(description="The permission keys of the role, sorted. Menus follow them; the API checks again.")
    status: Literal["active", "deactivated"] = Field(
        description="Active workspaces first, then the ones where the person is deactivated (no permissions; every request there "
                    "answers 403 `member_deactivated`)")
    is_owner: bool = Field(description="True for the one owner of the workspace, while an active Org Admin")


class MeInvitation(ApiModel):
    id: uuid.UUID
    org_name: str
    role: Role
    expires_at: datetime


class MeOut(ApiModel):
    user: UserOut
    memberships: list[MeMembership]
    pending_invitations: list[MeInvitation]


class ProfileIn(ApiModel):
    full_name: Name


Theme = Literal["indigo", "teal", "coral"]
ColorMode = Literal["light", "dark", "system"]
Density = Literal["comfortable", "compact"]


class PreferencesOut(ApiModel):
    theme: Theme | None = Field(description="null means the workspace default (indigo)")
    color_mode: ColorMode
    density: Density


class PreferencesIn(ApiModel):
    """Only the fields sent change. `theme: null` goes back to the workspace default."""

    theme: Theme | None = None
    color_mode: ColorMode | None = Field(default=None, description="Omit to keep; null is not a mode")
    density: Density | None = Field(default=None, description="Omit to keep; null is not a density")

    @model_validator(mode="after")
    def _no_null_mode_or_density(self) -> "PreferencesIn":
        for name in ("color_mode", "density"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self

    def changes(self) -> dict[str, str | None]:
        return {k: getattr(self, k) for k in self.model_fields_set}


class PasswordChangeIn(ApiModel):
    current_password: Password
    new_password: Password


ResetToken = Annotated[str, StringConstraints(min_length=10, max_length=200)]


class ResetPreviewIn(ApiModel):
    token: ResetToken


class ResetPreviewOut(ApiModel):
    email_masked: str
    expires_at: datetime


class ResetConfirmIn(ApiModel):
    token: ResetToken
    new_password: Password = Field(description="At least 10 characters with a letter and a number")
