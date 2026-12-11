"""AI: the bug writer, explain this log and the duplicate detector (API-140, API-141, API-143; I-15), triage (API-142; I-16), the test case
generator (API-144; I-17), the release summary (API-145; I-18) and the usage log (API-146 to API-148; I-14). All but the duplicate
detector go through `application/service.run`."""

import uuid
from dataclasses import asdict
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, status

from app.core.deps import DB, OrgContext, require
from app.core.pagination import Page, PageParams, page_params
from app.core.schemas import errors
from app.modules.ai.application import chat as chat_service
from app.modules.ai.application import features, health, home, instructions, integration, provider_settings, service, setup
from app.modules.ai.application import settings as ai_settings
from app.modules.ai.application.proposals import service as proposals
from app.modules.ai.schemas.chat import ChatIn, ChatOut, SetupOut
from app.modules.ai.schemas.features import (
    BugWriterIn,
    BugWriterOut,
    DuplicatesIn,
    DuplicatesOut,
    ExplainLogIn,
    GenerateCasesIn,
    GenerateCasesOut,
    LogExplanationOut,
    ReleaseSummaryIn,
    ReleaseSummarySuggestion,
    TriageIn,
    TriageOut,
)
from app.modules.ai.schemas.home import HomeOut
from app.modules.ai.schemas.proposals import ConfirmOut, ProposalIn, ProposalOut, ProposalStatus, ProposalUpdateIn
from app.modules.ai.schemas.provider import ProviderIn, ProviderOut, ProviderTestIn, ProviderTestOut
from app.modules.ai.schemas.settings import (
    DataSentOut,
    HealthOut,
    InstructionIn,
    InstructionOut,
    InstructionsOut,
    SettingsOut,
    SettingsPatch,
)
from app.modules.ai.schemas.usage import Feature, FeatureTotalsOut, OutcomeIn, UsageOut, UsagePageOut, UsageSummaryOut
from app.modules.auth.application import service as auth

integration.register()
router = APIRouter(tags=["ai"])
UsageRead = Annotated[OrgContext, Depends(require("ai.usage_read"))]
Member = Annotated[OrgContext, Depends(require("org.read"))]


BugWriter = Annotated[OrgContext, Depends(require("ai.bug_writer"))]
LogReader = Annotated[OrgContext, Depends(require("ai.explain_log"))]
Triager = Annotated[OrgContext, Depends(require("ai.triage"))]
CaseWriter = Annotated[OrgContext, Depends(require("ai.test_cases"))]
SummaryWriter = Annotated[OrgContext, Depends(require("ai.release_summary"))]
Duplicates = Annotated[OrgContext, Depends(require("ai.duplicates"))]
Asker = Annotated[OrgContext, Depends(require("ai.ask_read"))]  # every role; the Viewer's chat has read tools only (REQ-087, D-090)
SetupReader = Annotated[OrgContext, Depends(require("ai.setup.read"))]
ProviderManager = Annotated[OrgContext, Depends(require("ai.provider.manage"))]
Configurer = Annotated[OrgContext, Depends(require("ai.configure"))]  # Org Admin: settings and health (REQ-093, REQ-094)
DataSentReader = Annotated[OrgContext, Depends(require("ai.data_sent.read"))]  # Org Admin and QA Lead (REQ-095)
InstructionsReader = Annotated[OrgContext, Depends(require("ai.instructions.personal"))]
WorkspaceInstructor = Annotated[OrgContext, Depends(require("ai.instructions.workspace"))]
PersonalInstructor = Annotated[OrgContext, Depends(require("ai.instructions.personal"))]
ProposalCreator = Annotated[OrgContext, Depends(require("ai.proposal.create"))]
ProposalReader = Annotated[OrgContext, Depends(require("ai.proposal.confirm"))]  # list, read, edit, confirm, decline: mine only
HomeReader = Annotated[OrgContext, Depends(require("ai.home.read"))]  # every role (REQ-084)
FEATURE_ERR = errors(401, 403, 404, 422, 429)


@router.post("/orgs/{org_id}/ai/bug-writer", response_model=BugWriterOut, responses=FEATURE_ERR)
def bug_writer(body: BugWriterIn, db: DB, ctx: BugWriter) -> BugWriterOut:
    """Turn rough notes (and a log) into a structured bug report. A suggestion only: nothing is saved. `environment_id` and `component_id`
    are ids of the project, never invented; `fallback` is true when the model could not help."""
    return features.bug_writer(db, ctx.org, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/triage", response_model=TriageOut, responses=FEATURE_ERR)
def triage(body: TriageIn, db: DB, ctx: Triager) -> TriageOut:
    """Suggest severity, priority and component for a bug (`bug_id`) or for the fields of a bug not saved yet, with a reason. A suggestion
    only: accepting it is the normal bug update. `fallback` is true (and the suggestion empty) when the model could not help."""
    return features.triage(db, ctx.org, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/test-cases", response_model=GenerateCasesOut, responses=FEATURE_ERR)
def generate_test_cases(body: GenerateCasesIn, db: DB, ctx: CaseWriter) -> GenerateCasesOut:
    """Positive, negative and edge test cases for a story (3 to 15, at least one of each type when 3 or more). Nothing is saved: the person
    picks cases and saves them with the bulk endpoint, sending `usage_id` as `ai_usage_id`. `fallback` is true (no cases) when the model
    could not help."""
    return features.generate_test_cases(db, ctx.org, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/release-summary", response_model=ReleaseSummarySuggestion, responses=FEATURE_ERR)
def release_summary(body: ReleaseSummaryIn, db: DB, ctx: SummaryWriter) -> ReleaseSummarySuggestion:
    """A plain English risk summary of a release, written from numbers the server builds (readiness, open bugs, runs). Nothing is saved:
    the person accepts it with the release update, sending `usage_id` as `ai_usage_id`. A release of another workspace is a 404."""
    return features.release_readiness_summary(db, ctx.org, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/explain-log", response_model=LogExplanationOut, responses=FEATURE_ERR)
def explain_log(body: ExplainLogIn, db: DB, ctx: LogReader) -> LogExplanationOut:
    """Explain what a log shows: the error, the likely cause and the key lines (the last 300 lines, 12,000 characters, are used)."""
    return features.explain_log(db, ctx.org, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/duplicates", response_model=DuplicatesOut, responses=FEATURE_ERR)
def find_duplicates(body: DuplicatesIn, db: DB, ctx: Duplicates) -> DuplicatesOut:
    """Open bugs of the project that look like this one (TF-IDF, up to five with a score of at least 0.25). No model is called."""
    return features.duplicates(db, ctx.org, ctx.user.id, body)


def _admin_health(db: DB, ctx: OrgContext) -> HealthOut | None:
    """The provider health block of API-146 and API-147: for an Org Admin only (REQ-094), never for a QA Lead."""
    return HealthOut(**asdict(health.view(db, ctx.org_id))) if ctx.can("system.health.read") else None


@router.get("/orgs/{org_id}/ai/home", response_model=HomeOut, responses=errors(401, 403, 404, 422))
def get_ai_home(db: DB, ctx: HomeReader, range_: Annotated[Literal["7d", "30d"], Query(alias="range")] = "7d") -> HomeOut:
    """What AI did in the last 7 or 30 days (UTC days): calls and outcomes by feature, the caller's cards waiting for approval, the
    acceptance rate, the estimated minutes saved (an estimate from a fixed table), today's use against the limit and, for an Org Admin,
    the provider health."""
    return home.view(db, ctx.org, ctx.user.id, range_, show_health=ctx.can("system.health.read"))


@router.get("/orgs/{org_id}/ai/usage", response_model=UsagePageOut, responses=errors(401, 403, 404, 422))
def list_usage(db: DB, ctx: UsageRead, params: Annotated[PageParams, Depends(page_params)], feature: Feature | None = None,
               user_id: uuid.UUID | None = None, from_: Annotated[date | None, Query(alias="from")] = None,
               to: date | None = None) -> UsagePageOut:
    """The log of AI calls, newest first: who asked, which feature, which provider answered (`provider`, `attempts`, `fallback_reason`,
    `source`), the status, tokens, latency and the outcome. Never the text. `health` is the provider health block for an Org Admin."""
    rows, total = service.list_usage(db, ctx.org_id, params, feature=feature, user_id=user_id, start=from_, end=to)
    people = auth.get_users_by_ids(db, list({r.user_id for r in rows if r.user_id}))
    items = [UsageOut.model_validate(r).model_copy(update={"user_name": people[r.user_id].full_name if r.user_id in people else None})
             for r in rows]
    return UsagePageOut(items=items, page=params.page, page_size=params.page_size, total=total, health=_admin_health(db, ctx))


@router.get("/orgs/{org_id}/ai/usage/summary", response_model=UsageSummaryOut, responses=errors(401, 403, 404, 422))
def get_summary(db: DB, ctx: UsageRead, from_: Annotated[date | None, Query(alias="from")] = None,
                to: date | None = None) -> UsageSummaryOut:
    """Totals by feature (calls, tokens, average latency, acceptance rate), the provider and model in use, and today's calls against the
    daily limit."""
    got = service.summary(db, ctx.org, from_, to)
    return UsageSummaryOut(
        provider=got.provider, model=got.model, ai_enabled=got.ai_enabled, daily_limit=got.daily_limit, used_today=got.used_today,
        totals_by_feature=[FeatureTotalsOut(**t.__dict__) for t in got.totals_by_feature],  # type: ignore[arg-type]
        health=_admin_health(db, ctx))


@router.get("/orgs/{org_id}/ai/instructions", response_model=InstructionsOut, responses=errors(401, 403, 404, 422))
def get_instructions(db: DB, ctx: InstructionsReader) -> InstructionsOut:
    """The workspace instruction (with who set it and when) and my own personal instruction. Not for a Viewer."""
    return instructions.view(db, ctx.org_id, ctx.user.id)


@router.put("/orgs/{org_id}/ai/instructions/workspace", response_model=InstructionOut, responses=errors(401, 403, 404, 422))
def put_workspace_instruction(body: InstructionIn, db: DB, ctx: WorkspaceInstructor) -> InstructionOut:
    """Save the workspace instruction (Org Admin, QA Lead), at most 1,000 characters; an empty text clears it. It reaches the model as data
    that shapes wording only: it cannot widen a permission or switch off confirmation. The change is audited."""
    return instructions.save_workspace(db, ctx.org_id, ctx.user.id, body.text)


@router.put("/orgs/{org_id}/ai/instructions/personal", response_model=InstructionOut, responses=errors(401, 403, 404, 422))
def put_personal_instruction(body: InstructionIn, db: DB, ctx: PersonalInstructor) -> InstructionOut:
    """Save my own instruction in this workspace, at most 1,000 characters; an empty text clears it. Same rules as the workspace one."""
    return instructions.save_personal(db, ctx.org_id, ctx.user.id, body.text)


@router.get("/orgs/{org_id}/ai/settings", response_model=SettingsOut, responses=errors(401, 403, 404, 422))
def get_ai_settings(ctx: Configurer, db: DB) -> SettingsOut:
    """The workspace switch and daily limit, the tone and output language, and the switch and optional daily limit of each AI feature."""
    return ai_settings.view(db, ctx.org)


@router.patch("/orgs/{org_id}/ai/settings", response_model=SettingsOut, responses=errors(401, 403, 404, 422))
def patch_ai_settings(body: SettingsPatch, ctx: Configurer, db: DB) -> SettingsOut:
    """Change the fields that are sent: `ai_enabled`, `ai_daily_limit`, `tone`, `output_language` and `features` (a list of
    `feature`, `enabled`, `daily_limit`). A feature that is off answers 403 `ai_disabled`; a used limit answers 429 with `reset_at`."""
    return ai_settings.update(db, ctx.org, ctx.user.id, body)


@router.get("/orgs/{org_id}/ai/data-sent", response_model=list[DataSentOut], responses=errors(401, 403, 404, 422))
def get_data_sent(ctx: DataSentReader) -> list[DataSentOut]:
    """For each AI feature, the fields sent to the model, from the table the prompt builders are tested against. Org Admin and QA Lead."""
    return ai_settings.data_sent()


@router.get("/orgs/{org_id}/ai/health", response_model=HealthOut, responses=errors(401, 403, 404, 422))
def get_ai_health(db: DB, ctx: Configurer) -> HealthOut:
    """The provider health the banner shows: `ok`, `degraded` (fell back or failed for a passing reason) or `failing` (a bad key or a
    retired model) with the provider, a safe code and one sentence that says what to do. A successful call clears it."""
    return HealthOut(**asdict(health.view(db, ctx.org_id)))


@router.post("/orgs/{org_id}/ai/chat", response_model=ChatOut, responses=errors(401, 403, 404, 422, 429))
def chat(body: ChatIn, db: DB, ctx: Asker) -> ChatOut:
    """One turn of Ask QA Pilot. The body is the whole conversation (the server keeps its last 20 messages and stores none of them). The
    model may read the workspace through read tools that run as the caller; the answer lists the records it used in `sources`.
    `fallback` is true (with a manual message) when the model could not answer. Counts as one AI call against the daily limit; 403
    `ai_disabled` when AI is off, 429 `ai_limit_reached` (with `reset_at`) when the day's calls are used."""
    return chat_service.ask(db, ctx.org, ctx.user.id, ctx.grant, body)


@router.get("/orgs/{org_id}/ai/setup", response_model=SetupOut, responses=errors(401, 403, 404, 422))
def get_setup(db: DB, ctx: SetupReader) -> SetupOut:
    """Where this workspace's AI comes from: source, provider, model, health, today's use and who to ask. Never a key or a URL. A Viewer
    sees no usage figures."""
    return setup.get_setup(db, ctx.org, show_usage=ctx.can("ai.ask"))


@router.get("/orgs/{org_id}/ai/provider", response_model=ProviderOut, responses=errors(401, 403, 404, 422))
def get_provider_settings(db: DB, ctx: ProviderManager) -> ProviderOut:
    """The workspace's own AI provider: mode (`default` or `own_key`), provider, model, base URL, the last 4 characters of the key and the
    last connection test. Never the key. Org Admin only."""
    return provider_settings.view(db, ctx.org_id)


@router.put("/orgs/{org_id}/ai/provider", response_model=ProviderOut, responses=errors(401, 403, 404, 422))
def put_provider_settings(body: ProviderIn, db: DB, ctx: ProviderManager) -> ProviderOut:
    """Save the workspace's own provider, model and key (anthropic, openai, gemini or openai_compatible with a base URL). The key is
    stored encrypted and never returned. From now on the workspace's AI calls go only to this provider (no fallback to the default
    AI). 422 `validation_error` for a base URL that is not https or points to a private or metadata address."""
    return provider_settings.save(db, ctx.org_id, ctx.user.id, body)


@router.delete("/orgs/{org_id}/ai/provider", status_code=status.HTTP_204_NO_CONTENT, responses=errors(401, 403, 404, 422))
def delete_provider_settings(db: DB, ctx: ProviderManager) -> None:
    """Remove the saved key (the ciphertext is deleted). The workspace goes back to QA Pilot's default AI."""
    provider_settings.delete(db, ctx.org_id, ctx.user.id)


@router.post("/orgs/{org_id}/ai/provider/test", response_model=ProviderTestOut, responses=errors(401, 403, 404, 422))
def test_provider_settings(body: ProviderTestIn, db: DB, ctx: ProviderManager) -> ProviderTestOut:
    """One tiny call with a 10 second timeout to the saved provider, or to the values sent (an unsaved key is tested without saving).
    It does not count against the daily limit. 422 `provider_test_failed` with `details.reason` (`http_401`, `http_404`, `timeout`...)
    when the call fails; the key, the URL and the answer are never part of it."""
    return provider_settings.test_connection(db, ctx.org_id, ctx.user.id, body)


@router.post("/orgs/{org_id}/ai/proposals", status_code=status.HTTP_201_CREATED, response_model=ProposalOut,
             responses=errors(401, 403, 404, 422))
def create_proposal(body: ProposalIn, db: DB, ctx: ProposalCreator) -> ProposalOut:
    """Make a proposal card for a write: create a bug, change a bug's status, add a comment or add generated test cases. `payload` holds
    the exact fields of the normal endpoint. Nothing is written until the same person confirms (API-241); the card expires after 15
    minutes. 403 `forbidden` when the role may not make the card or may not run the action (a Viewer never can)."""
    # a card of a switched off feature is not made (REQ-093); the default feature is the one `proposals.create` would choose
    service.check_feature(db, ctx.org, body.feature or ("test_cases" if body.action_type == "generate_test_cases" else "ask"))
    return proposals.to_out(db, proposals.create(db, ctx.org_id, ctx.user.id, ctx.grant, body))


@router.get("/orgs/{org_id}/ai/proposals", response_model=Page[ProposalOut], responses=errors(401, 403, 404, 422))
def list_proposals(db: DB, ctx: ProposalReader, params: Annotated[PageParams, Depends(page_params)],
                   status: ProposalStatus | None = None) -> Page[ProposalOut]:
    """My proposals, newest first (never another person's). Cards past their 15 minutes show as `expired`; all are purged after 24 hours."""
    rows, total = proposals.list_mine(db, ctx.org_id, ctx.user.id, params, status)
    return Page(items=[proposals.to_out(db, p) for p in rows], page=params.page, page_size=params.page_size, total=total)


@router.get("/orgs/{org_id}/ai/proposals/{proposal_id}", response_model=ProposalOut, responses=errors(401, 403, 404, 422))
def get_proposal(proposal_id: uuid.UUID, db: DB, ctx: ProposalReader) -> ProposalOut:
    return proposals.to_out(db, proposals.get(db, ctx.org_id, ctx.user.id, proposal_id))


@router.patch("/orgs/{org_id}/ai/proposals/{proposal_id}", response_model=ProposalOut,
              responses=errors(401, 403, 404, 409, 410, 422))
def edit_proposal(proposal_id: uuid.UUID, body: ProposalUpdateIn, db: DB, ctx: ProposalReader) -> ProposalOut:
    """Change the fields of a pending card before confirming it. The whole payload is sent and checked again. 410 `proposal_expired`,
    409 `proposal_not_pending`."""
    return proposals.to_out(db, proposals.edit(db, ctx.org_id, ctx.user.id, ctx.grant, proposal_id, body.payload))


@router.post("/orgs/{org_id}/ai/proposals/{proposal_id}/confirm", response_model=ConfirmOut,
             responses=errors(401, 403, 404, 409, 410, 422))
def confirm_proposal(proposal_id: uuid.UUID, db: DB, ctx: ProposalReader) -> ConfirmOut:
    """Confirm the card: the normal endpoint runs now, as you, with your role at this moment, and the audit event and the bug activity
    are marked AI assisted. 403 `forbidden` when your role may not do it, 410 `proposal_expired`, 409 `proposal_not_pending`, and the
    normal endpoint's own 409 or 422 (the card is then `failed` and nothing was written)."""
    return proposals.confirm(db, ctx.org_id, ctx.user.id, ctx.grant, proposal_id)


@router.post("/orgs/{org_id}/ai/proposals/{proposal_id}/decline", status_code=status.HTTP_204_NO_CONTENT,
             responses=errors(401, 403, 404, 409, 422))
def decline_proposal(proposal_id: uuid.UUID, db: DB, ctx: ProposalReader) -> None:
    """Decline the card: nothing is written. 409 `proposal_not_pending` when it is no longer pending."""
    proposals.decline(db, ctx.org_id, ctx.user.id, proposal_id)


@router.post("/orgs/{org_id}/ai/usage/{usage_id}/outcome", status_code=status.HTTP_204_NO_CONTENT,
             responses=errors(401, 403, 404, 409, 422))
def set_outcome(usage_id: uuid.UUID, body: OutcomeIn, db: DB, ctx: Member) -> None:
    """What the person who asked did with the suggestion: accepted, edited or discarded. Once; only the caller of the original request."""
    service.set_outcome(db, ctx.org_id, ctx.user.id, usage_id, body.outcome)
