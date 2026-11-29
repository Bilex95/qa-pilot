# I-32 Stage 8: AI proposals: confirm cards, AI assisted audit and activity marks

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned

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
* Risk: Confirm must re check the role at confirm time, not at proposal time; add a test that changes the role between the two.

## Tests

* pytest: the `T` set for every endpoint above, plus the extras named in the obligations column; unit tests for the rules in the scope.
* Newman: edit `postman/build_collection.py`, run `python postman/build_collection.py`, run Newman on the seeded stack (reseed first); a request for each endpoint with happy, invalid, unauthorized, forbidden and cross tenant cases.
* OpenAPI regenerated with `scripts/api-types`; the CI contract job is green.
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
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

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-32 (AI proposals: confirm cards, AI assisted audit and activity marks). Issue file: docs/issues/I-32-ai-proposals-confirm-cards-ai-assisted-audit-and-a.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-097, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: 79,80; API 237-242.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
