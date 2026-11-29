# I-83 Stage 11A: Outgoing webhooks: endpoints, signing, secret rotation and the event catalogue

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Org Admins register HTTPS endpoints for bug, run and release events; every delivery is signed and the target is checked against private address blocks at save and at send (REQ-177).

Requirements closed by this issue (1): REQ-177

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-177 | Signed outgoing webhooks for bug, run and release events. | Should | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-177:** An Org Admin registers an HTTPS endpoint and selects events (bug created, updated, status changed, run completed, release status changed); each delivery is signed with HMAC SHA 256 over timestamp and body in a header with the secret shown once; the target URL is checked against private address blocks (SSRF) at save and at send; payloads carry ids and keys, not attachments; secret rotation keeps the old one valid for 24 hours.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-100

## Scope and exclusions

* API-343 to API-349: list, create (secret shown once), read (no secret), edit, delete, rotate secret (old valid for 24 hours), test (`webhook.test` event).
* Event catalogue of `API_INVENTORY.md` section 8: `bug.created`, `bug.updated`, `bug.status_changed`, `run.completed`, `release.status_changed`; payloads carry ids and keys, never descriptions or attachments; emitters sit in services so every route (UI, API key, MCP, import, integration) fires them once.

* Not in this issue: Delivery attempts, retries and the log (I-84); this issue sends a single attempt.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/webhooks` (HMAC SHA 256 over timestamp and body in `X-QAPilot-Signature`, SSRF check at save and at send, event emitters in the bug, run and release services)
* Frontend: Webhooks list and create dialog (SCR-42): secret shown once with copy button, rotate confirm, blocked URL error, disabled state
* E2E and scripts: `e2e/scripts/check-webhooks-flow.mjs`, parity capture
* Depends on: [I-74](I-74-integration-framework-connect-test-disconnect-mapp.md) Integration framework: connect, test, disconnect, mappings, log and the integration detail screen
* Migration: `v2_webhooks` (WebhookEndpoint with encrypted secret and previous secret valid 24 hours, event subscriptions)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-343 | GET | `{O}/webhooks` | `integration.manage` (OA) | T |
| API-344 | POST | `{O}/webhooks` | `integration.manage` (OA) | T, +ssrf, +canary |
| API-345 | GET | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | T, +canary |
| API-346 | PATCH | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | T, +ssrf |
| API-347 | DELETE | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | T |
| API-348 | POST | `{O}/webhooks/{webhook_id}/rotate-secret` | `integration.manage` (OA) | T, +canary |
| API-349 | POST | `{O}/webhooks/{webhook_id}/test` | `integration.manage` (OA) | T, +sig |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-42 | Webhooks (list and create dialog) | `/o/{org}/settings/integrations/webhooks` | OA (`integration.manage`) | default (endpoint, events, status), empty, create dialog (URL, events), secret shown once (copy button), URL blocked error, rotate confirm, disabled (7 days of failures, with reason), loading, error, denied | ``webhooks`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``webhooks``.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* Every new write is audited (REQ-216) with the events of `DOMAIN_MODEL.md` version 2 section 12; secrets never appear in responses, logs, audit events, errors or exports (canary tests where the endpoint obligations say `+canary`).
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest: the `T` set for every endpoint above, plus the extras named in the obligations column; unit tests for the rules in the scope.
* Newman: edit `postman/build_collection.py`, run `python postman/build_collection.py`, run Newman on the seeded stack (reseed first); a request for each endpoint with happy, invalid, unauthorized, forbidden and cross tenant cases.
* OpenAPI regenerated with `scripts/api-types`; the CI contract job is green.
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Signature verification fixtures; private, metadata and DNS rebinding targets refused; rotation grace; each event fires exactly once for each of the routes that change a bug.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Firing from services must not double fire when one action causes two writes; add a dedupe key per event.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-83 (Outgoing webhooks: endpoints, signing, secret rotation and the event catalogue). Issue file: docs/issues/I-83-outgoing-webhooks-endpoints-signing-secret-rotatio.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-177; API-343, API-344, API-345, API-346, API-347, API-348, API-349; SCR-42.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
