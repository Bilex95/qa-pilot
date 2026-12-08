"""System health detail (API-366, REQ-094, REQ-212). Reads only: provider state comes from the AI module's public contract, the scheduler
and the queues are empty until I-56 and I-68 fill them."""

import uuid

from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.modules.ai.application import service as ai
from app.modules.system.schemas.health import ProviderHealthOut, SystemHealthOut


def health_detail(db: Session, org_id: uuid.UUID) -> SystemHealthOut:
    providers = [ProviderHealthOut.model_validate(p) for p in ai.provider_health(db, org_id)]
    return SystemHealthOut(checked_at=utcnow(), providers=providers, scheduler=None, queue_depth=None, webhook_backlog=None)
