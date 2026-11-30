# I-62 Stage 10: Dashboard widgets: defect trends by component, mean time to fix, reopen rate

**Stage:** 10 | **Size:** M (medium, about 3 hours) | **Batch:** 10.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Add the three analytic widgets with numbers that equal direct queries (REQ-142, REQ-143, REQ-144).

Requirements closed by this issue (3): REQ-142, REQ-143, REQ-144

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-142 | Dashboard: defect trends by component. | Must | API, E2E | feature |
| REQ-143 | Dashboard: mean time to fix. | Must | API | feature |
| REQ-144 | Dashboard: reopen rate. | Should | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-142:** A chart of bugs opened and closed per week by component for 4, 12 or 26 weeks, with a text table alternative; numbers equal a direct count query in a test; components with no bugs are omitted.
* **REQ-143:** Mean and median hours from created to resolved, per severity and overall, for the chosen range, ignoring bugs never resolved; shown with sample size; a test seeds known timestamps and checks results; `null` shown as "n/a" when no sample.
* **REQ-144:** Percentage of resolved bugs reopened within 30 days, per week and overall, from the activity history; definition shown in a tooltip; tested on a seed with known reopen events.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-080

## Scope and exclusions

* API-278 trends (4, 12 or 26 weeks, opened and closed per component per week, empty components omitted), API-279 mean and median hours to fix per severity with the sample size and `null` as "n/a", API-280 reopen rate within 30 days with the definition in a tooltip.
* Widgets with a text table alternative, an explicit empty state and the click through to the filtered list (the click through test is closed in I-63).

## Module ownership and dependencies

* Backend: `backend/app/modules/dashboard` (three read endpoints)
* Frontend: `frontend/src/modules/dashboard` (three widgets with text table alternatives)
* E2E and scripts: `e2e/scripts/check-dashboard-flow.mjs`, layout states for the widgets
* Depends on: [I-61](I-61-dashboard-aggregates-and-hero-metrics-with-sparkli.md) Dashboard aggregates and hero metrics with sparklines (BL-036)
* Migration: None (BugDailyStat from I-61; reopen rate reads BugActivity)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-278 | GET | `{O}/dashboard/defect-trends` | `dashboard.read` (all) | T, +perf, equals a direct count query |
| API-279 | GET | `{O}/dashboard/mean-time-to-fix` | `dashboard.read` (all) | T, seed with known timestamps |
| API-280 | GET | `{O}/dashboard/reopen-rate` | `dashboard.read` (all) | T, seed with known reopen events |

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
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Seeds with known timestamps and known reopen events (`reopen_events`); equality tests against direct count queries; performance within the dashboard target.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `reopen_events`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Time zone of week boundaries: use the org time zone from I-39 in one helper.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-62 (Dashboard widgets: defect trends by component, mean time to fix, reopen rate). Issue file: docs/issues/I-62-dashboard-widgets-defect-trends-by-component-mean.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-080 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-142, REQ-143, REQ-144; API-278, API-279, API-280.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
