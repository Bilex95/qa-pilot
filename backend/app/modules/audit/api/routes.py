"""Audit log endpoint API-150 (REQ-012)."""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from app.core.deps import DB, OrgContext, require
from app.core.pagination import Page, PageParams, page_params
from app.core.schemas import errors
from app.modules.audit.application import service
from app.modules.audit.schemas.audit import AuditActorOut, AuditEventOut
from app.modules.auth.application import service as auth

router = APIRouter(tags=["audit"])


@router.get("/orgs/{org_id}/audit-events/actors", response_model=list[AuditActorOut], responses=errors(401, 403, 404))
def list_audit_actors(db: DB, ctx: Annotated[OrgContext, Depends(require("audit.read"))]) -> list[AuditActorOut]:
    """People with at least one event in this workspace, by name, for the actor filter. Removed members stay listed."""
    users = auth.get_users_by_ids(db, service.actor_ids(db, ctx.org_id))
    return sorted((AuditActorOut(id=uid, full_name=u.full_name) for uid, u in users.items()),
                  key=lambda a: (a.full_name.lower(), str(a.id)))


def audit_filters(
    action: Annotated[str | None, Query(max_length=60, description="Exact action, or a prefix such as 'member'")] = None,
    actor_id: uuid.UUID | None = None,
    entity_type: Annotated[str | None, Query(max_length=40)] = None,
    date_from: Annotated[datetime | None, Query(alias="from")] = None,
    date_to: Annotated[datetime | None, Query(alias="to")] = None,
    ai_assisted: Annotated[bool | None, Query(description="true: only actions a person confirmed from an AI proposal")] = None,
    source: Annotated[Literal["ui", "api_key", "mcp", "integration", "system"] | None,
                      Query(description="Where the action came from; api_key and mcp are the actions of an API key or an MCP tool")] = None,
    q: Annotated[str | None, Query(max_length=100, description="Words in the action, entity, tool or event data")] = None,
) -> service.AuditFilters:
    return service.AuditFilters(action=action, actor_id=actor_id, entity_type=entity_type, date_from=date_from, date_to=date_to,
                                ai_assisted=ai_assisted, source=source, q=q)


Filters = Annotated[service.AuditFilters, Depends(audit_filters)]


@router.get("/orgs/{org_id}/audit-events/export", response_model=None,
            responses={**errors(401, 403, 404, 422), 200: {"description": "The filtered events as CSV (UTF 8, header row, ISO 8601 times)",
                                                          "content": {"text/csv": {}}}})
def export_audit_events(db: DB, ctx: Annotated[OrgContext, Depends(require("audit.export"))], filters: Filters) -> StreamingResponse:
    """API-191. The events the filters of API-150 select as CSV, newest first, at most 50,000 rows (`X-Truncated: true` when cut).
    The export is itself an event (`audit.exported`), written before the first row is sent. Rows are streamed, not built in memory."""
    total = service.count_for_export(db, ctx.org_id, filters)
    truncated = total > service.MAX_ROWS
    event = service.record(db, "audit.exported", actor_id=ctx.user.id, org_id=ctx.org_id, entity_type="audit",
                           data={"filters": filters.as_data(), "rows": min(total, service.MAX_ROWS), "truncated": truncated})
    db.commit()
    event_id = event.id
    headers = {"Content-Disposition": 'attachment; filename="audit-log.csv"', "Cache-Control": "private, no-store",
               "X-Truncated": "true" if truncated else "false", "Access-Control-Expose-Headers": "Content-Disposition, X-Truncated"}
    return StreamingResponse(service.export_csv(db, ctx.org_id, filters, event_id), media_type="text/csv; charset=utf-8", headers=headers)


@router.get("/orgs/{org_id}/audit-events", response_model=Page[AuditEventOut], responses=errors(401, 403, 404, 422))
def list_audit_events(
    db: DB,
    ctx: Annotated[OrgContext, Depends(require("audit.read"))],
    params: Annotated[PageParams, Depends(page_params)],
    filters: Filters,
) -> Page[AuditEventOut]:
    rows, total = service.list_events(db, ctx.org_id, params, filters)
    targets = {r.id: service.target_user_id(r) for r in rows}
    wanted = {r.actor_id for r in rows if r.actor_id} | {t for t in targets.values() if t}
    names = {uid: u.full_name for uid, u in auth.get_users_by_ids(db, list(wanted)).items()}  # users stay after removal
    items = [AuditEventOut.model_validate(r).model_copy(update={
        "actor_name": names.get(r.actor_id) if r.actor_id else None,
        "target_name": names.get(t) if (t := targets[r.id]) and t != r.actor_id else None,  # an event about oneself names no target
    }) for r in rows]
    return Page(items=items, page=params.page,
                page_size=params.page_size, total=total)
