# I-55 Stage 9: Integrations and API keys screens with their tables, not yet working

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Show the Integrations and API keys areas with a card per connector marked Not connected and Coming soon, and create the tables so Stage 11A only adds behaviour (REQ-122).

Requirements closed by this issue (1): REQ-122

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-122 | Integrations and API keys areas exist with their data model, marked as arriving in Stage 11. | Should | E2E, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-122:** Both screens render for Org Admins with a card per connector (GitHub, Slack, CI results, Jira, webhooks) showing "Not connected" and "Coming soon"; the tables for integrations and API keys exist with `org_id` and secrets encrypted; no connector works yet.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-208, REQ-209

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-091

## Scope and exclusions

* API-324, API-325 and API-353: integration list and detail (status always not connected, `coming_soon: true`), API key list (empty).
* Tables with `org_id`, encrypted secret columns (I-25), hashed key secret and prefix; deactivation (I-41) now revokes the member's keys (extend its service and test).
* Integrations screen (SCR-40) and API keys list shell (SCR-44): empty states with the guide link; QL sees integrations read only.

* Not in this issue: Any working connector, key creation or enforcement (Stage 11A).

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations` (new, read endpoints returning not connected for every provider), `backend/app/modules/auth` (ApiKey model; deactivation revokes keys)
* Frontend: `frontend/src/modules/settings/integrations` (cards), `frontend/src/modules/settings/apikeys` (empty list shell)
* E2E and scripts: `e2e/scripts/check-integrations-flow.mjs`, parity captures
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database, [I-41](I-41-members-lifecycle-deactivate-reactivate-transfer-o.md) Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell
* Migration: `v2_integration_apikey_tables` (IntegrationConnection with encrypted fields, IntegrationMapping, IntegrationLog, ApiKey with hash and scopes, WebhookEndpoint tables are created in I-83)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-324 | GET | `{O}/integrations` | `integration.read` (OA, QL) | T, S9 returns not connected for every provider |
| API-325 | GET | `{O}/integrations/{provider}` | `integration.read` (OA, QL) | T, +canary |
| API-353 | GET | `{O}/api-keys` | `apikey.manage` (OA) | T, +canary |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-40 | Integrations | `/o/{org}/settings/integrations` | OA (`integration.manage`); QL read only (`integration.read`) | default (card per connector: GitHub, Slack, CI results, Jira, webhooks), not connected, coming soon (S9), connected, error (with safe reason), loading, error page state, denied | ``integrations`` |
| SCR-44 | API keys (list, create dialog) | `/o/{org}/settings/api-keys` | OA (`apikey.manage`) | default (prefix, scopes, owner, last used, expiry), empty, create dialog (name, scopes, projects, expiry), secret shown once (copy button, warning), rotate (keep old up to 24 hours), revoke confirm, expired, revoked, loading, error, denied | ``api-keys`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``integrations``, ``api-keys``.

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
* Role matrix: OA full, QL read only integrations, others hidden and 403; canary column test on the tables.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Keep the table design final: Stage 11A must not need a destructive migration.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-55 (Integrations and API keys screens with their tables, not yet working). Issue file: docs/issues/I-55-integrations-and-api-keys-screens-with-their-table.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-091 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-122; API-324, API-325, API-353; SCR-40, SCR-44.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
