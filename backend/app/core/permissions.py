"""Role based permission matrix (docs/requirements/PERSONAS_AND_ROLES.md section 3).

Each action key maps to the roles allowed to perform it at all. Record level rules
(own records only, assignee only, developer self assign) are enforced in the module
services on top of this table.
"""

from enum import StrEnum


class Role(StrEnum):
    ORG_ADMIN = "org_admin"
    QA_LEAD = "qa_lead"
    QA_ENGINEER = "qa_engineer"
    DEVELOPER = "developer"
    VIEWER = "viewer"


ADMIN, LEAD, QA, DEV, VIEW = Role.ORG_ADMIN, Role.QA_LEAD, Role.QA_ENGINEER, Role.DEVELOPER, Role.VIEWER
ALL = frozenset(Role)
NOT_VIEWER = frozenset({ADMIN, LEAD, QA, DEV})
QA_ROLES = frozenset({ADMIN, LEAD, QA})
LEADS = frozenset({ADMIN, LEAD})
ADMIN_ONLY = frozenset({ADMIN})

PERMISSIONS: dict[str, frozenset[Role]] = {
    # 3.1 Org, members, settings
    "org.read": ALL,
    "org.update_settings": ADMIN_ONLY,
    "member.list": LEADS,
    "member.list_basic": ALL,
    "member.update_role": ADMIN_ONLY,
    "member.remove": ADMIN_ONLY,
    "member.reset_password": ADMIN_ONLY,  # issue a password reset link for a member (D-045, D-055)
    "invitation.create": ADMIN_ONLY,
    "invitation.revoke": ADMIN_ONLY,
    "invitation.list": LEADS,
    "audit.read": ADMIN_ONLY,
    "label.manage": LEADS,
    # 3.2 Projects
    "project.read": ALL,
    "project.create": LEADS,
    "project.update": LEADS,
    "project.archive": LEADS,
    "component.manage": LEADS,
    "environment.manage": LEADS,
    # 3.3 Bugs (record level rules in the bugs service)
    "bug.read": ALL,
    "bug.create": NOT_VIEWER,
    "bug.update_fields": NOT_VIEWER,  # developer: reported by me
    "bug.set_severity_priority": QA_ROLES,
    "bug.assign": NOT_VIEWER,  # developer: self, only when unassigned (D-006)
    "bug.transition": NOT_VIEWER,  # per workflow table and assignee rule
    "bug.delete": LEADS,
    "comment.create": ALL,  # viewers may comment (D-007)
    "comment.update": ALL,  # own comments
    "comment.delete": ALL,  # own comments; admin any
    "attachment.upload": NOT_VIEWER,
    "attachment.delete": NOT_VIEWER,  # QA engineer and developer: own uploads
    "attachment.download": ALL,
    "saved_view.manage": ALL,
    # 3.4 Test management
    "test.read": ALL,
    "suite.manage": QA_ROLES,
    "case.manage": QA_ROLES,
    "run.create": QA_ROLES,
    "run.execute": QA_ROLES,
    "run.complete": QA_ROLES,
    "run.bug_from_failure": QA_ROLES,
    # 3.5 Releases, dashboard, reports
    "release.read": ALL,
    "release.manage": LEADS,
    "dashboard.read": ALL,
    "report.read": ALL,
    "report.export": ALL,
    # 3.6 AI (D-028)
    "ai.bug_writer": NOT_VIEWER,
    "ai.explain_log": NOT_VIEWER,
    "ai.duplicates": NOT_VIEWER,
    "ai.triage": QA_ROLES,
    "ai.test_cases": QA_ROLES,
    "ai.release_summary": LEADS,
    "ai.usage_read": LEADS,
    "ai.configure": ADMIN_ONLY,
    "ai.provider.manage": ADMIN_ONLY,  # own key, test connection, delete (REQ-089 to REQ-091)
    # Ask QA Pilot (D-090, D-130): `ai.ask` is the full chat (proposal cards arrive with I-32), `ai.ask_read` is the chat with read
    # tools only and is also held by Viewers. `ai.setup.read` shows the AI source; a Viewer sees the source only, never usage.
    "ai.ask": NOT_VIEWER,
    "ai.ask_read": ALL,
    # Proposal cards (D-097, D-134): creating one needs the key of the action it proposes as well, and confirming checks that key again
    # at confirm time. A Viewer holds neither, so a Viewer never has a card.
    "ai.proposal.create": NOT_VIEWER,
    "ai.proposal.confirm": NOT_VIEWER,
    "ai.setup.read": ALL,
    "ai.home.read": ALL,  # the AI home (REQ-084); the waiting cards in it are the caller's own, so a Viewer has none
    # Standing instructions (REQ-082, D-136): the workspace one is edited by Org Admin and QA Lead, a personal one by every role that
    # may use AI (not a Viewer). `ai.data_sent.read` shows the table of fields sent to the model: Org Admin and QA Lead.
    "ai.instructions.workspace": LEADS,
    "ai.instructions.personal": NOT_VIEWER,
    "ai.data_sent.read": LEADS,
    # 3.7 System (REQ-212, D-105): provider health, scheduler and queue state
    "system.health.read": ADMIN_ONLY,
    # 3.8 Personal (every role; the endpoints act on the caller's own row only, REQ-123)
    "appearance.manage_own": ALL,
}


def can(role: Role | str, action: str) -> bool:
    if action not in PERMISSIONS:
        raise KeyError(f"Unknown action {action!r}")
    return Role(role) in PERMISSIONS[action]
