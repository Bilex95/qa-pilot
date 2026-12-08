"""System health detail, API-366 (REQ-094, REQ-212)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.deps import DB, OrgContext, require
from app.core.schemas import errors
from app.modules.system.application import service
from app.modules.system.schemas.health import SystemHealthOut

router = APIRouter(tags=["system"])


@router.get("/orgs/{org_id}/system/health", response_model=SystemHealthOut, responses=errors(401, 403, 404, 422))
def system_health(db: DB, ctx: Annotated[OrgContext, Depends(require("system.health.read"))]) -> SystemHealthOut:
    """Provider health (from this workspace's AI calls of the last 24 hours, no live call), the scheduler's last run and the queue depth.
    `scheduler`, `queue_depth` and `webhook_backlog` are null until those parts exist. Org Admin only."""
    return service.health_detail(db, ctx.org_id)
