"""Permission keys and the built in roles (docs/requirements/PERSONAS_AND_ROLES.md sections 3, 7 and 8, D-090, D-157).

What a request may do is data: `orgs` stores the keys of every role in `role_permissions` and the request context reads them once
(`app.core.deps`). This module is the catalogue those rows come from: the keys, which built in role holds each one, and the line the
grid shows for it. A custom role is any set of these keys, never one of the reserved ones.

Record level rules (own records only, assignee only, self assign, the moves of the workflow) are decided by keys too (D-160): a key
that widens the rule (`bug.update_any`, `bug.assign_any`, `bug.transition_any`, `comment.delete_any`, `attachment.delete_any`) or
names a family of workflow moves (`bug.transition_work`, `_qa`, `_lead`). No service tests a built in role name."""

from collections.abc import Collection
from dataclasses import dataclass
from enum import StrEnum


class Role(StrEnum):
    """The five built in roles."""

    ORG_ADMIN = "org_admin"
    QA_LEAD = "qa_lead"
    QA_ENGINEER = "qa_engineer"
    DEVELOPER = "developer"
    VIEWER = "viewer"


class CustomRole(StrEnum):
    """The `role` value of a membership that holds a custom role: its rights are only the keys of its role row."""

    CUSTOM = "custom"


RoleKey = Role | CustomRole

ADMIN, LEAD, QA, DEV, VIEW = Role.ORG_ADMIN, Role.QA_LEAD, Role.QA_ENGINEER, Role.DEVELOPER, Role.VIEWER
ALL = frozenset(Role)
NOT_VIEWER = frozenset({ADMIN, LEAD, QA, DEV})
QA_ROLES = frozenset({ADMIN, LEAD, QA})
LEADS = frozenset({ADMIN, LEAD})
WORKERS = frozenset({ADMIN, LEAD, DEV})
ADMIN_ONLY = frozenset({ADMIN})

ROLE_NAMES: dict[Role, str] = {ADMIN: "Org Admin", LEAD: "QA Lead", QA: "QA Engineer", DEV: "Developer", VIEW: "Viewer"}

# Keys a custom role can never hold (D-090)
RESERVED = frozenset({"member.remove", "org.transfer_ownership", "data.delete_workspace"})


@dataclass(frozen=True)
class Key:
    key: str
    area: str
    description: str  # one line, shown in the permission grid (API-178)
    roles: frozenset[Role]  # the built in roles that hold it


def _area(area: str, *rows: tuple[str, frozenset[Role], str]) -> list[Key]:
    return [Key(key, area, description, roles) for key, roles, description in rows]


KEYS: tuple[Key, ...] = (
    *_area("Workspace and members",
           ("org.read", ALL, "See the workspace"),
           ("org.update_settings", ADMIN_ONLY, "Change workspace settings"),
           ("settings.general.update", ADMIN_ONLY, "Change the general settings"),
           ("settings.security.manage", ADMIN_ONLY, "Set two factor, password, domain and session rules"),
           ("settings.plan.read", ADMIN_ONLY, "See the plan and usage"),
           ("role.manage", ADMIN_ONLY, "Create and change custom roles"),
           ("member.list", LEADS, "Open the members screen"),
           ("member.list_basic", ALL, "See member names for assignee pickers"),
           ("member.update_role", ADMIN_ONLY, "Change a member's role"),
           ("member.remove", ADMIN_ONLY, "Remove a member"),
           ("member.deactivate", ADMIN_ONLY, "Deactivate and reactivate members"),
           ("member.reset_password", ADMIN_ONLY, "Create a password reset link for a member"),
           ("member.reset_mfa", ADMIN_ONLY, "Reset a member's two factor sign in"),
           ("member.revoke_sessions", ADMIN_ONLY, "End a member's sessions"),
           ("invitation.create", ADMIN_ONLY, "Invite people"),
           ("invitation.revoke", ADMIN_ONLY, "Revoke invitations"),
           ("invitation.list", LEADS, "See invitations"),
           ("org.transfer_ownership", ADMIN_ONLY, "Transfer ownership of the workspace (owner only)"),
           ("audit.read", ADMIN_ONLY, "Read the audit log"),
           ("audit.export", ADMIN_ONLY, "Export the audit log"),
           ("system.health.read", ADMIN_ONLY, "See provider and system health")),
    *_area("Workflow and quality settings",
           ("label.manage", LEADS, "Create and change labels"),
           ("settings.workflow.manage", LEADS, "Configure the bug workflow"),
           ("settings.fields.manage", LEADS, "Configure custom fields, templates and scales"),
           ("settings.sla.manage", LEADS, "Configure SLAs, readiness and auto reopen rules")),
    *_area("Data",
           ("data.import", LEADS, "Import data from CSV"),
           ("data.export", ADMIN_ONLY, "Export the whole workspace"),
           ("data.delete_workspace", ADMIN_ONLY, "Delete the workspace and set retention (owner only)"),
           ("smtp.manage", ADMIN_ONLY, "Configure outgoing email")),
    *_area("Connections",
           ("integration.read", LEADS, "See integration status"),
           ("integration.manage", ADMIN_ONLY, "Connect integrations and webhooks"),
           ("apikey.manage", ADMIN_ONLY, "Create and revoke API keys"),
           ("mcp.use", NOT_VIEWER, "Use the MCP server with a key"),
           ("ci.import", NOT_VIEWER, "Import CI test results with a key"),
           ("capture.create", NOT_VIEWER, "Send drafts from the capture extension")),
    *_area("Projects",
           ("project.read", ALL, "See projects"),
           ("project.create", LEADS, "Create projects"),
           ("project.update", LEADS, "Edit projects"),
           ("project.archive", LEADS, "Archive projects"),
           ("component.manage", LEADS, "Manage components"),
           ("environment.manage", LEADS, "Manage environments")),
    *_area("Bugs",
           ("bug.read", ALL, "See bugs, the board and their history"),
           ("bug.create", NOT_VIEWER, "Report bugs"),
           ("bug.update_fields", NOT_VIEWER, "Edit bug details"),
           ("bug.set_severity_priority", QA_ROLES, "Set severity and priority"),
           ("bug.assign", NOT_VIEWER, "Assign bugs"),
           ("bug.transition", NOT_VIEWER, "Move bugs through the workflow"),
           ("bug.update_any", QA_ROLES, "Edit bugs other people reported (without it, only your own)"),
           ("bug.assign_any", QA_ROLES, "Assign bugs to anyone (without it, only yourself, on an unassigned bug)"),
           ("bug.transition_any", QA_ROLES, "Move bugs assigned to others (without it, only your own or unassigned)"),
           ("bug.transition_work", WORKERS, "Workflow moves of the fixing side: start, fix, hand back, deploy to test"),
           ("bug.transition_qa", QA_ROLES, "Workflow moves of the testing side: triage, retest, verify, close, reopen"),
           ("bug.transition_lead", LEADS, "Workflow moves of the leads: reject at triage, decide won't fix, back to triage"),
           ("bug.delete", LEADS, "Delete bugs"),
           ("comment.create", ALL, "Comment on bugs"),
           ("comment.update", ALL, "Edit own comments"),
           ("comment.delete", ALL, "Delete own comments"),
           ("comment.delete_any", ADMIN_ONLY, "Delete anyone's comments"),
           ("attachment.upload", NOT_VIEWER, "Upload files"),
           ("attachment.delete", NOT_VIEWER, "Delete own files"),
           ("attachment.delete_any", LEADS, "Delete anyone's files"),
           ("attachment.download", ALL, "Download files"),
           ("attachment.annotate", NOT_VIEWER, "Annotate images"),
           ("saved_view.manage", ALL, "Save bug list views")),
    *_area("Testing",
           ("test.read", ALL, "See suites, cases and runs"),
           ("suite.manage", QA_ROLES, "Create and change suites"),
           ("case.manage", QA_ROLES, "Write and change test cases"),
           ("case.flaky_mark", QA_ROLES, "Mark a case as known flaky"),
           ("case.flaky_clear", LEADS, "Clear the known flaky mark"),
           ("run.create", QA_ROLES, "Create test runs"),
           ("run.execute", QA_ROLES, "Record run results"),
           ("run.complete", QA_ROLES, "Complete test runs"),
           ("run.bug_from_failure", QA_ROLES, "Report a bug from a failed step"),
           ("plan.read", ALL, "See test plans and milestones"),
           ("plan.manage", LEADS, "Manage test plans"),
           ("milestone.manage", LEADS, "Manage milestones"),
           ("exploratory.read", ALL, "See exploratory sessions"),
           ("exploratory.manage", QA_ROLES, "Run exploratory sessions"),
           ("requirement.manage", LEADS, "Create and change requirement records"),
           ("requirement.link", QA_ROLES, "Link test cases to requirements")),
    *_area("Releases and reports",
           ("release.read", ALL, "See releases and readiness"),
           ("release.manage", LEADS, "Manage releases"),
           ("dashboard.read", ALL, "See the dashboard and My work"),
           ("report.read", ALL, "Read reports"),
           ("report.export", ALL, "Export reports"),
           ("report.create_release", LEADS, "Create release reports"),
           ("report.create_run", QA_ROLES, "Create run reports"),
           ("report.edit_draft", QA_ROLES, "Edit report drafts"),
           ("report.approve", LEADS, "Approve reports"),
           ("report.share", LEADS, "Create and revoke share links"),
           ("report.schedule", LEADS, "Schedule reports")),
    *_area("AI",
           ("ai.ask", NOT_VIEWER, "Ask QA Pilot"),
           ("ai.ask_read", ALL, "Ask QA Pilot, reading only"),
           ("ai.proposal.create", NOT_VIEWER, "Prepare changes with AI"),
           ("ai.proposal.confirm", NOT_VIEWER, "Confirm changes prepared by AI"),
           ("ai.home.read", ALL, "Open the AI home"),
           ("ai.bug_writer", NOT_VIEWER, "Draft bugs with AI"),
           ("ai.explain_log", NOT_VIEWER, "Explain logs with AI"),
           ("ai.duplicates", NOT_VIEWER, "Check duplicates with AI"),
           ("ai.triage", QA_ROLES, "Get triage suggestions"),
           ("ai.test_cases", QA_ROLES, "Generate test cases with AI"),
           ("ai.release_summary", LEADS, "Summarise releases with AI"),
           ("ai.report_draft", QA_ROLES, "Draft reports with AI"),
           ("ai.instructions.workspace", LEADS, "Edit the workspace AI instructions"),
           ("ai.instructions.personal", NOT_VIEWER, "Edit your own AI instructions"),
           ("ai.setup.read", ALL, "See the AI setup"),
           ("ai.data_sent.read", LEADS, "See what is sent to the AI"),
           ("ai.usage_read", LEADS, "See AI usage"),
           ("ai.configure", ADMIN_ONLY, "Turn AI features on and set limits"),
           ("ai.provider.manage", ADMIN_ONLY, "Add and remove the workspace AI key")),
    *_area("Personal and guidance",
           ("profile.manage_own", ALL, "Edit your own profile"),
           ("mfa.manage_own", ALL, "Set up your own two factor sign in"),
           ("session.manage_own", ALL, "Manage your own sessions"),
           ("appearance.manage_own", ALL, "Choose your own appearance"),
           ("notification.read_own", ALL, "Read your notifications"),
           ("notification.configure_own", ALL, "Choose your notifications"),
           ("guide.read", ALL, "Read the guide"),
           ("sample.create", LEADS, "Create the sample project")),
)

CATALOGUE: dict[str, Key] = {k.key: k for k in KEYS}
PERMISSIONS: dict[str, frozenset[Role]] = {k.key: k.roles for k in KEYS}


def role_of(value: str) -> RoleKey:
    return CustomRole.CUSTOM if value == CustomRole.CUSTOM else Role(value)


def builtin_keys(role: RoleKey | str) -> frozenset[str]:
    """The keys of a built in role; a custom role has none here (its keys are in its own rows)."""
    return frozenset(k.key for k in KEYS if role in k.roles)


def known(action: str) -> str:
    if action not in PERMISSIONS:
        raise KeyError(f"Unknown action {action!r}")
    return action


def can(role: Role | str, action: str) -> bool:
    """The catalogue answer for a built in role (used where there is no request, such as the seed and unit tests)."""
    roles = PERMISSIONS[known(action)]
    return role_of(role) in roles


@dataclass(frozen=True)
class Grant:
    """What one membership may do: its role and the keys read from the database for this request."""

    role: RoleKey
    permissions: frozenset[str]

    def can(self, action: str) -> bool:
        return known(action) in self.permissions

    @classmethod
    def builtin(cls, role: RoleKey | str) -> "Grant":
        return cls(role_of(role), builtin_keys(role))


def allows(permissions: Collection[str] | None, role: RoleKey, action: str) -> bool:
    """For the objects that carry a role and, in a request, the keys read from the database (`bugs.Actor`, `ToolContext`). Without
    keys the catalogue answers for a built in role and a custom role gets nothing."""
    if permissions is None:
        return can(role, action)
    return known(action) in permissions
