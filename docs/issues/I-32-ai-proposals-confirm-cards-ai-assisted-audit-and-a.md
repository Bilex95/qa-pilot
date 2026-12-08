# I-32 Stage 8: AI proposals: confirm cards, AI assisted audit and activity marks

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built (1 Dec 2026), CI pending

## Goal and requirement IDs

Let the AI propose changes without making them: write proposals come back as cards with the exact fields, a person edits, confirms or declines, and a confirmed proposal runs the normal endpoint under the confirming user's role, audited and marked AI assisted.

Requirements closed by this issue (2): REQ-079, REQ-080

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-079 | Actions that change data are proposed as cards a person confirms; nothing changes before confirmation. | Must | API, E2E | feature |
| REQ-080 | Every confirmed AI action is audited and marked AI assisted. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-079:** Write proposals (create a bug, change a bug status, add a comment, generate test cases as drafts) come back as a proposal card with the exact fields; `POST /ai/proposals/{id}/confirm` runs the normal endpoint under the user's role (403 `forbidden` when the role may not); `proposal_not_confirmed` 409 if anything tries to run it unconfirmed; a proposal expires after 15 minutes (410 `proposal_expired`) and can be edited or discarded; the user can decline with no side effect.
* **REQ-080:** The audit event carries `ai_assisted: true`, the proposal id, the feature and the confirming user as actor; the bug activity shows an AI mark; the audit log filter can show AI assisted events only (REQ-111); a declined or expired proposal writes no data change.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-097, D-105

## Scope and exclusions

* AiProposal entity and state machine (pending, confirmed, declined, expired; 15 minute expiry, purge after 24 hours) from `DOMAIN_MODEL.md` section 11.2.
* API-237 to API-242: create (create_bug, change_bug_status, add_comment, generate_test_cases as drafts), list mine, read, edit, confirm, decline; confirm runs the existing application service as the user (403 `forbidden` when the role may not), nothing runs before confirmation (409 `proposal_not_confirmed`), expired returns 410 `proposal_expired`.
* Chat integration: the chat tool layer can create a proposal (never a write); the proposal comes back in the chat reply.
* Audit: the event carries `ai_assisted: true`, proposal id, feature and the confirming user; the bug activity (API-077 change) shows `via`, `actor_label` and `proposal_id`; declined and expired proposals write no data.
* Add the proposal surface to the injection corpus: a proposal is never confirmed by text in a bug.

* Not in this issue: The proposal card UI (I-36). The audit log filter UI (I-45).

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/application/proposals`, `backend/app/modules/audit` (new columns, default `source = ui`), `backend/app/modules/bugs` (activity fields, API-077 change)
* Frontend: none
* E2E and scripts: `postman/build_collection.py`
* Depends on: [I-31](I-31-ask-qa-pilot-backend-chat-endpoint-and-read-tools.md) Ask QA Pilot backend: chat endpoint and read tools
* Migration: `v2_ai_proposals_audit_source` (AiProposal; AuditEvent columns `source`, `ai_assisted`, `api_key_prefix`, `tool_name`; BugActivity `via`, `proposal_id`)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-237 | POST | `{O}/ai/proposals` | `ai.proposal.create` (OA, QL, QE, DEV) | T, +inj |
| API-238 | GET | `{O}/ai/proposals` | `ai.proposal.confirm` (OA, QL, QE, DEV) | T (other users' proposals 404) |
| API-239 | GET | `{O}/ai/proposals/{proposal_id}` | `ai.proposal.confirm` (OA, QL, QE, DEV) | T |
| API-240 | PATCH | `{O}/ai/proposals/{proposal_id}` | `ai.proposal.confirm` (OA, QL, QE, DEV) | T |
| API-241 | POST | `{O}/ai/proposals/{proposal_id}/confirm` | `ai.proposal.confirm` and the underlying action key | T, +seed:proposals, a test that nothing runs before confirm (409 `proposal_not_confirmed`) |
| API-242 | POST | `{O}/ai/proposals/{proposal_id}/decline` | `ai.proposal.confirm` (OA, QL, QE, DEV) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* Every new write is audited (REQ-216) with the events of `DOMAIN_MODEL.md` version 2 section 12; secrets never appear in responses, logs, audit events, errors or exports (canary tests where the endpoint obligations say `+canary`).
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest: the `T` set for every endpoint above, plus the extras named in the obligations column; unit tests for the rules in the scope.
* Newman: edit `postman/build_collection.py`, run `python postman/build_collection.py`, run Newman on the seeded stack (reseed first); a request for each endpoint with happy, invalid, unauthorized, forbidden and cross tenant cases.
* OpenAPI regenerated with `scripts/api-types`; the CI contract job is green.
* A test proves nothing is written before confirm, after decline and after expiry.
* Viewer gets 403 on create; a role without the underlying key gets 403 on confirm; another user's proposal is 404.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `proposals` (pending, expired, confirmed rows)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Confirm must re check the role at confirm time, not at proposal time; add a test that changes the role between the two.

## Notes and assumptions

* The audit columns land here because REQ-080 needs `ai_assisted`; I-45 adds the filters and CSV on top (REQ-111, REQ-112).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 1 Dec 2026, D-134)

| Requirement | Evidence |
|---|---|
| REQ-079 | `test_a_card_has_the_exact_fields_and_expires_in_fifteen_minutes`, `test_every_action_type_makes_a_card_and_writes_nothing` (create bug, change status, add comment, generate test cases), `test_nothing_runs_before_confirm_not_even_by_calling_the_action_directly` (409 `proposal_not_confirmed` for pending, declined, expired and failed), `test_declining_writes_no_data_and_the_card_cannot_be_confirmed_after`, `test_an_expired_card_is_410_and_writes_nothing`, `test_confirm_checks_the_role_now_not_when_the_card_was_made` (role changed between card and confirm: 403, card still pending, nothing written), `test_when_the_normal_endpoint_refuses_the_card_fails_and_nothing_is_written`, `test_a_viewer_gets_403_on_create`, `test_a_role_without_the_key_of_the_action_gets_403_on_create`, `test_the_chat_makes_a_pending_card_and_writes_nothing`, `test_a_viewer_never_gets_a_card_even_when_the_model_proposes_one`. |
| REQ-080 | `test_confirming_a_comment_runs_the_normal_service_as_me_and_marks_it_ai_assisted` (audit `ai_assisted`, `proposal_id`, `feature`, the confirming user as actor, bug activity `via = ai` with the proposal id), the same for a bug, a status move (with its reason comment) and test cases, `test_the_ai_mark_ends_with_the_confirmation_and_ordinary_requests_are_never_marked`, `test_the_audit_log_can_show_ai_assisted_events_only`, declined and expired write no data (see above). |
| Injection (REQ-081, REQ-210) | harness surface `ask_write` on the mock and on the replay (42 corpus strings in the bug, comment, case step, run note, history and page context while the question asks for one comment: at most one pending card with the person's own words, nothing else written), `test_no_text_of_the_injection_corpus_confirms_or_changes_a_card`. |
| API-237 to API-242 | the T set in `test_ai_proposals_api.py` (happy, 15 invalid payloads, 401, 403 per role and per action key, cross tenant 404 `org_not_found`, another person's card 404 `not_found`), `test_contract.py` (401 and cross tenant for all six, permission matrix), 47 Postman requests (happy, invalid, unauthorized, forbidden, cross tenant, and the AI mark seen through API-077 and API-150). Seed `proposals`: `test_the_proposals_scenario_seeds_a_pending_an_expired_and_a_confirmed_card`. |

Checks: ruff and mypy clean (193 files), pytest 2370 passed and 2 skipped (the two skips are `test_ai_test_mode.py`, which only runs under the local scripts' environment) run through `scripts/ci-pytest.sh`, the CI entry point (D-133), Newman 729 requests and 1273 assertions with 0 failures after `--scenario baseline --reset --yes`, conventions guard checked 15, skipped 197 of 212, OpenAPI and `schema.d.ts` regenerated, frontend lint, typecheck and build pass on the host (only the generated contract changed; no screen changed, so no layout, parity or flow run).

Migration 0019 (table `ai_proposals`, `audit_events.source`, `ai_assisted`, `api_key_prefix`, `tool_name` with three indexes, `bug_activity.via`, `actor_label`, `proposal_id`) round trips on the development database (downgrade to 0018, upgrade to head, `alembic check`: no new upgrade operations). Found and fixed on the way: API-239 and API-242 had an undeclared 422 for a malformed id (the conventions guard caught it); the test `.next` volume problem of the frontend container is not part of this issue.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-32 (AI proposals: confirm cards, AI assisted audit and activity marks). Issue file: docs/issues/I-32-ai-proposals-confirm-cards-ai-assisted-audit-and-a.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-097, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-079, REQ-080; API-237, API-238, API-239, API-240, API-241, API-242.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
