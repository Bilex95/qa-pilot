"""AI proposal rules without a database (REQ-079, REQ-080, D-097, D-134). Pure.

A proposal is the exact fields of one write, stored for 15 minutes so a person can read, edit, confirm or decline it. Nothing runs before
the person confirms (DOMAIN_MODEL 11.2). Statuses: pending, then confirmed (and failed when the normal endpoint refuses), declined or
expired. Rows are purged 24 hours after creation (REQ-213)."""

from datetime import datetime, timedelta

ACTION_TYPES = ("create_bug", "change_bug_status", "add_comment", "generate_test_cases")
PROPOSAL_FEATURES = ("ask", "report", "test_cases")
STATUSES = ("pending", "confirmed", "declined", "expired", "failed")
CONFIDENCES = ("low", "medium", "high")
EXPIRY = timedelta(minutes=15)
PURGE_AFTER = timedelta(hours=24)
WHY_CHARS = 240
MAX_PER_TURN = 3  # cards one chat turn may add

# The key of the normal endpoint each action runs. The person must hold it when the card is made and again when it is confirmed.
ACTION_KEYS: dict[str, str] = {
    "create_bug": "bug.create",
    "change_bug_status": "bug.transition",
    "add_comment": "comment.create",
    "generate_test_cases": "case.manage",
}
DEFAULT_FEATURE = {"generate_test_cases": "test_cases"}  # every other action comes from the chat


def expires_at(created: datetime) -> datetime:
    return created + EXPIRY


def is_expired(status: str, expires: datetime, now: datetime) -> bool:
    """A card still `pending` after its expiry time is expired, whether or not anything has marked it yet."""
    return status == "pending" and expires <= now
