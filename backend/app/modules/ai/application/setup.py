"""Where the AI of this workspace comes from (API-244, REQ-075, REQ-083, REQ-088): the source, the provider and model, the health, today's
use against the limit, and who to ask. It reads settings and the usage log only: no provider is called, no key or URL is returned."""

import uuid

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import utcnow
from app.core.pagination import PageParams
from app.core.permissions import Role
from app.modules.ai.application import service
from app.modules.ai.infrastructure import factory
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.schemas.chat import SetupOut
from app.modules.orgs.application import service as orgs


def _admins(db: Session, org_id: uuid.UUID) -> list[str]:
    rows, _ = orgs.list_members(db, org_id, PageParams(1, 5), q=None, role=Role.ORG_ADMIN.value)
    return [r.full_name for r in rows]


def get_setup(db: Session, org: service.Organization, role: Role, settings: Settings | None = None) -> SetupOut:
    """`source` is `default` until a workspace can add its own key (Stage 9, REQ-083); `key_last4` is then null. A Viewer sees the
    source and the health only, no usage figures (D-090)."""
    s = settings or get_settings()
    row = repo.get_settings_row(db, org.id)
    own = row is not None and row.mode == "own_key" and bool(row.provider)
    if own and row is not None:
        source, provider, model, last4 = "own_key", str(row.provider), row.model or "", row.key_last4
        status = {"ok": "ok", None: "unknown"}.get(row.last_test_status, "down")
    else:
        source, provider, last4 = "default", s.ai_provider, None
        _, model = factory.describe(s.ai_provider, s)
        status = service.provider_health(db, org.id, s)[0].status
    show_usage = role != Role.VIEWER
    today = utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    return SetupOut(source=source, provider=provider, model=model, key_last4=last4,  # type: ignore[arg-type]
                    used_today=repo.calls_since(db, org.id, today) if show_usage else None,
                    daily_limit=org.ai_daily_limit if show_usage else None,
                    health=status,  # type: ignore[arg-type]
                    who_to_ask=_admins(db, org.id))
