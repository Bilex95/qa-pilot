"""The AI settings of a workspace (API-248, API-249, API-254, REQ-093, REQ-095): the workspace switch and limit (kept from version 1, they
live on the organization), the switch and optional daily limit of each feature, the tone and the output language, and the read only table of
the data each feature sends to a model. Org Admin only, except the data table, which a QA Lead may read too."""

import uuid

from sqlalchemy.orm import Session

from app.core.errors import Unprocessable
from app.modules.ai.application import service
from app.modules.ai.domain.data_sent import NO_MODEL, fields_for
from app.modules.ai.domain.rules import SWITCHABLE_FEATURES
from app.modules.ai.infrastructure import repository as repo
from app.modules.ai.infrastructure.models import AiFeatureSetting
from app.modules.ai.schemas.settings import DataSentOut, FeatureSettingOut, SettingsOut, SettingsPatch
from app.modules.audit.application import service as audit
from app.modules.orgs.application import service as orgs

Organization = service.Organization  # the three things of a workspace the AI module reads; the request context's organization has them


def view(db: Session, org: Organization) -> SettingsOut:
    row = repo.get_settings_row(db, org.id)
    own = repo.feature_settings(db, org.id)
    return SettingsOut(
        ai_enabled=org.ai_enabled, ai_daily_limit=org.ai_daily_limit, tone=row.tone if row else "neutral",  # type: ignore[arg-type]
        output_language=row.output_language if row else "English",
        features=[FeatureSettingOut(feature=f, enabled=own[f].enabled if f in own else True,  # type: ignore[arg-type]
                                    daily_limit=own[f].daily_limit if f in own else None) for f in SWITCHABLE_FEATURES])


def update(db: Session, org: Organization, actor_id: uuid.UUID, body: SettingsPatch) -> SettingsOut:
    """Apply the fields that are sent. The workspace switch and limit go through the organization update (same audit events as before);
    the rest is audited as `ai.settings_updated` with what changed. Nothing is partly applied: all checks come first."""
    if body.features is not None:
        names = [f.feature for f in body.features]
        if len(set(names)) != len(names):
            raise Unprocessable("Some fields are not valid.", details=[{"loc": ["body", "features"], "msg": "A feature is listed twice."}])
    org_changes = {k: v for k, v in (("ai_enabled", body.ai_enabled), ("ai_daily_limit", body.ai_daily_limit)) if v is not None}
    if org_changes:
        orgs.update_org(db, org, actor_id=actor_id, changes=org_changes)  # type: ignore[arg-type]
    changed: dict[str, object] = {}
    if body.tone is not None or body.output_language is not None:
        row = repo.get_or_create_settings_row(db, org.id)
        if body.tone is not None and body.tone != row.tone:
            changed["tone"] = {"from": row.tone, "to": body.tone}
            row.tone = body.tone
        if body.output_language is not None and body.output_language != row.output_language:
            changed["output_language"] = {"from": row.output_language, "to": body.output_language}
            row.output_language = body.output_language
    for item in body.features or []:
        existing = repo.get_feature_setting(db, org.id, item.feature)
        before = {"enabled": existing.enabled if existing else True, "daily_limit": existing.daily_limit if existing else None}
        after = {"enabled": item.enabled, "daily_limit": item.daily_limit}
        if before == after:
            continue
        if existing is None:
            existing = AiFeatureSetting(org_id=org.id, feature=item.feature)
            db.add(existing)
        existing.enabled, existing.daily_limit = item.enabled, item.daily_limit
        changed[f"feature.{item.feature}"] = {"from": before, "to": after}
    if changed:
        db.flush()
        audit.record(db, "ai.settings_updated", actor_id=actor_id, org_id=org.id, entity_type="org", entity_id=org.id, data=changed)
    db.commit()
    return view(db, org)


def data_sent() -> list[DataSentOut]:
    """One entry per feature: the plain words of what is sent to a model, from `domain/data_sent.py`, the table the prompt builders are
    tested against."""
    return [DataSentOut(feature=f, fields=[s.label for s in fields_for(f)], sent_to_model=f not in NO_MODEL)  # type: ignore[arg-type]
            for f in SWITCHABLE_FEATURES]
