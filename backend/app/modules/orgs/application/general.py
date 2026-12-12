"""General settings, the logo and Plan and usage (I-39, REQ-104, REQ-113)."""

import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, NotFound, Unprocessable
from app.modules.ai.application import service as ai
from app.modules.audit.application import service as audit
from app.modules.bugs.application import detail as bugs
from app.modules.orgs.domain import general as rules
from app.modules.orgs.infrastructure import logo_storage
from app.modules.orgs.infrastructure.models import Membership, Organization

STORAGE_GUIDE_MB = 2048


def update_general(db: Session, org: Organization, *, actor_id: uuid.UUID, changes: dict[str, Any]) -> Organization:
    if "time_zone" in changes and not rules.valid_time_zone(changes["time_zone"]):
        raise Unprocessable("Some fields are not valid.",
                            details=[{"loc": ["body", "time_zone"], "msg": "Use an IANA time zone name such as Europe/Berlin."}])
    before = {k: getattr(org, k) for k in changes}
    for key, value in changes.items():
        setattr(org, key, value.strip() if isinstance(value, str) else value)
    diff = {k: {"from": before[k], "to": getattr(org, k)} for k in changes if before[k] != getattr(org, k)}
    if diff:
        audit.record(db, "org.general_updated", actor_id=actor_id, org_id=org.id, entity_type="org", entity_id=org.id, data=diff)
    db.commit()
    return org


def set_logo(db: Session, org: Organization, *, actor_id: uuid.UUID, data: bytes) -> str:
    if len(data) > rules.MAX_LOGO_BYTES:
        raise AppError("A logo can be at most 512 KB.", code="file_too_large", status_code=413,
                       details={"max_bytes": rules.MAX_LOGO_BYTES})
    if not data:
        raise Unprocessable("Some fields are not valid.", details=[{"loc": ["body", "file"], "msg": "The file is empty."}])
    sniffed = rules.sniff_logo(data)
    if sniffed is None:
        raise AppError("The logo must be a PNG, JPEG or WebP image. SVG is not accepted.", code="unsupported_type",
                       status_code=415, details={"allowed": ["image/png", "image/jpeg", "image/webp"]})
    old = org.logo_key
    key = logo_storage.save(org.id, data)
    try:
        org.logo_key, org.logo_content_type = key, sniffed.content_type
        audit.record(db, "org.logo_updated", actor_id=actor_id, org_id=org.id, entity_type="org", entity_id=org.id,
                     data={"size_bytes": len(data), "content_type": sniffed.content_type})
        db.commit()
    except Exception:
        db.rollback()
        logo_storage.remove(org.id, key)
        raise
    if old:
        logo_storage.remove(org.id, old)
    return org.logo_url or ""


def remove_logo(db: Session, org: Organization, *, actor_id: uuid.UUID) -> None:
    old = org.logo_key
    if not old:
        return
    org.logo_key = org.logo_content_type = None
    audit.record(db, "org.logo_updated", actor_id=actor_id, org_id=org.id, entity_type="org", entity_id=org.id, data={"removed": True})
    db.commit()
    logo_storage.remove(org.id, old)


def open_logo(org: Organization) -> tuple[Path, str]:
    if not org.logo_key or not org.logo_content_type:
        raise NotFound("This workspace has no logo.")
    path = logo_storage.path_for(org.id, org.logo_key)
    if not path.is_file():
        raise NotFound("This workspace has no logo.")
    return path, org.logo_content_type


def plan_usage(db: Session, org: Organization) -> dict[str, Any]:
    members = int(db.scalar(select(func.count()).select_from(Membership).where(
        Membership.org_id == org.id, Membership.status == "active")) or 0)
    today, last_30 = ai.usage_counts(db, org.id)
    stored = bugs.attachment_bytes(db, org.id)
    return {
        "plan": org.plan,
        "plan_display": rules.PLAN_DISPLAY,
        "members": {"count": members, "suggested_limit": rules.SUGGESTED_MEMBERS},
        "ai": {"today": today, "last_30_days": last_30, "daily_limit": org.ai_daily_limit},
        "storage_mb": round(stored / (1024 * 1024), 1),
        "storage_guide_mb": STORAGE_GUIDE_MB,
        "invoices": "not_available",
    }
