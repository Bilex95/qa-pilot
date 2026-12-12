"""The bug state machine (DOMAIN_MODEL section 4, D-005, D-006, D-160). Pure rules, no database.

One table says which move exists and which permission key a role needs to make it. Three keys name the families of moves: the
fixing side (`bug.transition_work`), the testing side (`bug.transition_qa`) and the leads (`bug.transition_lead`). Org Admin and
QA Lead hold all three; QA Engineer and Developer hold one each. A role without `bug.transition_any` (the built in Developer) may
only make a move on a bug assigned to them or on a bug nobody is assigned to (the move to In progress then assigns it to them,
D-006). Without `bug.transition` (the Viewer) a role makes no move. A custom role gets exactly the moves of the keys it holds.
"""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime

from app.core.permissions import PERMISSIONS, Role

WORK, QA_SIDE, LEAD_SIDE = "bug.transition_work", "bug.transition_qa", "bug.transition_lead"


@dataclass(frozen=True)
class Transition:
    from_status: str
    to_status: str
    key: str
    meaning: str

    @property
    def roles(self) -> frozenset[Role]:
        """The built in roles that hold the key (what the workflow endpoint shows)."""
        return PERMISSIONS[self.key]


TRANSITIONS: tuple[Transition, ...] = (
    Transition("new", "triaged", QA_SIDE, "Severity and priority confirmed"),
    Transition("new", "wont_fix", LEAD_SIDE, "Rejected at triage"),
    Transition("triaged", "in_progress", WORK, "Work started"),
    Transition("triaged", "wont_fix", LEAD_SIDE, "Decided not to fix"),
    Transition("in_progress", "fixed", WORK, "Code fix done"),
    Transition("in_progress", "triaged", WORK, "Handed back to backlog"),
    Transition("fixed", "ready_for_retest", WORK, "Fix deployed to a test environment"),
    Transition("fixed", "reopened", QA_SIDE, "Fix found not to work before deploy"),
    Transition("ready_for_retest", "verified", QA_SIDE, "Retest passed"),
    Transition("ready_for_retest", "reopened", QA_SIDE, "Retest failed"),
    Transition("verified", "closed", QA_SIDE, "Done"),
    Transition("verified", "reopened", QA_SIDE, "Regression found"),
    Transition("closed", "reopened", QA_SIDE, "Came back"),
    Transition("wont_fix", "reopened", LEAD_SIDE, "Decision reversed"),
    Transition("reopened", "triaged", LEAD_SIDE, "Back to triage"),
    Transition("reopened", "in_progress", WORK, "Work restarted"),
)

# Statuses that stop the SLA clock when they are entered (`resolved_at`), and the one that records `closed_at`
RESOLVING = ("fixed", "wont_fix")


def find(from_status: str, to_status: str) -> Transition | None:
    return next((t for t in TRANSITIONS if t.from_status == from_status and t.to_status == to_status), None)


def targets_from(status: str) -> list[str]:
    """Every status a bug can move to from `status`, whoever asks (the order of the table)."""
    return [t.to_status for t in TRANSITIONS if t.from_status == status]


def can_move_this_bug(keys: Collection[str], *, assignee_is_me: bool, unassigned: bool) -> bool:
    """The record rule on top of the table: no move without `bug.transition`; without `bug.transition_any` only a bug assigned to
    the person or to nobody (D-006, D-160)."""
    if "bug.transition" not in keys:
        return False
    if "bug.transition_any" not in keys:
        return assignee_is_me or unassigned
    return True


def allowed_targets(status: str, keys: Collection[str], *, assignee_is_me: bool, unassigned: bool) -> list[str]:
    """What this person may do with a bug in `status`: the moves whose key they hold, none when the record rule refuses."""
    if not can_move_this_bug(keys, assignee_is_me=assignee_is_me, unassigned=unassigned):
        return []
    return [t.to_status for t in TRANSITIONS if t.from_status == status and t.key in keys]


def effects_of(to_status: str, now: datetime) -> dict[str, datetime | None]:
    """The columns a move changes besides `status` and `status_changed_at`, as {column: new value}; a column that is not in
    the result keeps its value. resolved_at is set on entering Fixed or Won't fix and cleared on Reopened; closed_at is set on
    Closed and cleared on Reopened (DOMAIN_MODEL section 4)."""
    if to_status in RESOLVING:
        return {"resolved_at": now}
    if to_status == "closed":
        return {"closed_at": now}
    if to_status == "reopened":
        return {"resolved_at": None, "closed_at": None}
    return {}
