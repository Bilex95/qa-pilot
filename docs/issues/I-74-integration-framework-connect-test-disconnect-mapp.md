# I-74 Stage 11A: Integration framework: connect, test, disconnect, mappings, log and the integration detail screen

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Build the shared connector machinery once: status, a test button, disconnect and mappings behind Settings, Integrations, so each provider issue only adds its own client (REQ-164).

Requirements closed by this issue (1): REQ-164

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-164 | Each integration shows connection status, a test button and disconnect. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-164:** Cards show connected, error or not connected with the last check time; Test runs a safe read call and shows ok or a safe reason; Disconnect deletes stored tokens (no recovery) and stops events; secrets are encrypted (REQ-208) and never returned; only Org Admins (key `integration.manage`) change anything, others get 403 `forbidden`; calling a feature of a disconnected integration returns 409 `integration_not_connected`; audited.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-208

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-095, D-100

## Scope and exclusions

* API-326 connect (github and slack return an install URL with a signed state; ci links to API keys; jira is deferred to a later stage after the demo, D-113, so the provider is rejected with 422 for now), API-327 callback (signed state, expires in 10 minutes, single use, bound to org and user, 400 `state_invalid`), API-328 test, API-329 disconnect (deletes stored tokens, no recovery; later calls 409 `integration_not_connected`), API-330 and API-331 mappings, API-333 log.
* Only `integration.manage` (Org Admin) changes anything; QL reads (`integration.read`); secrets are encrypted and never returned; audited.
* Integration detail screen (SCR-41) states: connecting, connected with mappings, rule toggles, disconnect confirm, test ok and failed, conflict and error log, CI setup (key link and workflow snippet with copy button, filled in I-79). Provider sections that are not built yet stay Coming soon.

* Not in this issue: Any provider specific behaviour (I-75 onward).

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations` (connector interface from D-099, signed state, callback, mapping store, safe test call, disconnect deleting tokens, per provider fixtures)
* Frontend: `frontend/src/modules/settings/integrations` (cards working, detail screen SCR-41 with status, last check, Test, Disconnect, mappings, error log)
* E2E and scripts: `e2e/scripts/check-integrations-flow.mjs`, recorded fixtures in `backend/app/modules/integrations/tests/fixtures`, parity captures
* Depends on: the Stage 10 review gate only
* Migration: `v2_integration_state` (IntegrationEvent for dedupe and IntegrationLog fields if not complete in I-55; no destructive change)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-326 | POST | `{O}/integrations/{provider}/connect` | `integration.manage` (OA) | T, +canary, +ssrf (Jira site), recorded fixtures |
| API-327 | GET | `/public/integrations/{provider}/callback` | Public (signed `state`, expires in 10 minutes) | +sig, state replay and cross org tests, +rate |
| API-328 | POST | `{O}/integrations/{provider}/test` | `integration.manage` (OA) | T, fixtures |
| API-329 | DELETE | `{O}/integrations/{provider}` | `integration.manage` (OA) | T, +canary, a later call is 409 `integration_not_connected` |
| API-330 | GET | `{O}/integrations/{provider}/mappings` | `integration.read` (OA, QL) | T |
| API-331 | PUT | `{O}/integrations/{provider}/mappings` | `integration.manage` (OA) | T |
| API-333 | GET | `{O}/integrations/{provider}/log` | `integration.read` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-41 | Integration detail (GitHub, Slack, CI; the Jira parts are deferred, D-113) | `/o/{org}/settings/integrations/{provider}` | OA; QL read only | default (status, last check, Test, Disconnect), connecting, connected with mappings (repository to project, event to channel; Jira statuses deferred), rule toggles (merged PR moves the bug), disconnect confirm, test ok, test failed, error log (Slack; the Jira conflict log is deferred), CI setup (key link and the workflow snippet with copy button), loading, error, denied | ``integration-detail`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``integration-detail``.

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
* State replay, cross org state, expired state; disconnect removes ciphertext (database assertion) and the next call is 409; canary tests on every response.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* No live third party call in CI: every provider client sits behind an interface with a recorded fixture implementation; build that seam here.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-74 (Integration framework: connect, test, disconnect, mappings, log and the integration detail screen). Issue file: docs/issues/I-74-integration-framework-connect-test-disconnect-mapp.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-095, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-164; API-326, API-327, API-328, API-329, API-330, API-331, API-333; SCR-41.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
