"""The `audit_50k` fixture (I-45, REQ-111): a large synthetic audit log for the Audit log latency check (p95 under 300 ms at 50,000 events).

    python -m app.seed --scenario baseline --audit-events 50000

Local and test only (the CLI refuses APP_ENV=production before it gets here). The events are written straight into `audit_events` for the
Lumen workspace, spread over 90 days across its members, with a mix of sources, AI marks and record types. They carry the request id
`seed-audit-bulk`, so running it again replaces them instead of adding more. `--reset --yes` removes them with the workspace.
"""

import uuid
from datetime import timedelta

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.orgs.infrastructure.models import Membership, Organization

MARK = "seed-audit-bulk"
_ACTIONS = (("bug.created", "bug"), ("bug.updated", "bug"), ("bug.status_changed", "bug"), ("comment.created", "comment"),
            ("label.created", "label"), ("project.updated", "project"), ("member.role_changed", "membership"),
            ("case.updated", "test_case"))
_SOURCES = ("ui", "ui", "ui", "ui", "api_key", "mcp", "ui", "integration")


def add_audit_events(db: Session, slug: str, count: int) -> int:
    org = db.scalar(select(Organization).where(Organization.slug == slug))
    if org is None:
        raise ValueError(f"No workspace {slug!r}: seed a scenario first")
    people = list(db.scalars(select(Membership.user_id).where(Membership.org_id == org.id, Membership.status == "active")))
    if not people:
        raise ValueError(f"The workspace {slug!r} has no members")
    db.execute(delete(AuditEvent).where(AuditEvent.org_id == org.id, AuditEvent.request_id == MARK))
    now = utcnow()
    step = timedelta(days=90).total_seconds() / max(count, 1)
    for start in range(0, count, 5000):
        db.execute(insert(AuditEvent), [{
            "id": uuid.uuid4(), "created_at": now - timedelta(seconds=i * step), "org_id": org.id, "actor_id": people[i % len(people)],
            "action": _ACTIONS[i % len(_ACTIONS)][0], "entity_type": _ACTIONS[i % len(_ACTIONS)][1], "entity_id": f"SEED-{i}",
            "data": {"key": f"SEED-{i}", "title": f"Generated event {i}"}, "request_id": MARK, "source": _SOURCES[i % len(_SOURCES)],
            "ai_assisted": i % 11 == 0, "tool_name": "create_bug" if _SOURCES[i % len(_SOURCES)] == "mcp" else None,
            "api_key_prefix": "qap_seed" if _SOURCES[i % len(_SOURCES)] in ("mcp", "api_key") else None,
        } for i in range(start, min(start + 5000, count))])
    db.commit()
    return count
