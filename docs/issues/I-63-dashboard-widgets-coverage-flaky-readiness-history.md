# I-63 Stage 10: Dashboard widgets: coverage, flaky, readiness history, milestones, My work, click through

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Finish the dashboard: coverage by requirement, flaky tests, readiness history, a milestone widget, the personal My work view, and the rule that every chart and metric opens the matching filtered list (REQ-145 to REQ-148, REQ-150).

Requirements closed by this issue (5): REQ-145, REQ-146, REQ-147, REQ-148, REQ-150

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-145 | Dashboard: test coverage by requirement. | Should | API, E2E | feature |
| REQ-146 | Dashboard: flaky tests. | Should | API | feature |
| REQ-147 | Dashboard: release readiness history. | Should | API, UNIT | feature |
| REQ-148 | Dashboard: a personal My work view. | Must | API, E2E | feature |
| REQ-150 | Every chart and metric opens the matching filtered list. | Must | E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-145:** Per requirement (REQ-156): linked case count, share with a passing latest result, and a list of requirements with no cases; a requirement with no linked case is flagged "not covered"; tested on a fixed seed.
* **REQ-146:** Lists cases with alternating results over their last 10 runs (definition in REQ-173), with the flip count and a link to the case; hidden with an explanation when there are fewer than 3 completed runs; before CI import (Stage 11A) it works on manual runs.
* **REQ-147:** A snapshot of each release's readiness is stored daily and on every readiness change; the chart shows readiness over time per release; snapshots are immutable; the first snapshot is created on migration for open releases.
* **REQ-148:** Shows my open assigned bugs (by SLA due first), runs assigned to me or started by me, my pending AI suggestions, and mentions; each item opens its record; works for every role (a Viewer sees mentions and read items only); data is scoped to the caller and org.
* **REQ-150:** Clicking or pressing Enter on a chart segment, bar or metric opens the bug, case or run list with the same filters in the URL (component, severity, week, status); the count on the list equals the number in the chart; tested for each dashboard widget.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-080, D-089

## Scope and exclusions

* API-281 coverage, API-282 flaky (manual runs only here; the same commit pass and fail rule arrives with CI import in I-80), API-283 readiness history, API-284 My work (assigned bugs by SLA due, my runs, my pending AI suggestions, mentions; a Viewer sees mentions and read items only).
* Click through: the API-060 and API-101 filters (`opened_from`, `component_id`, severity, week, status) are used by every widget, and the count on the list equals the number in the chart; one test per widget.
* My work screen (SCR-58) with four stacked sections at 390 px and an empty state that links to the guide.

## Module ownership and dependencies

* Backend: `backend/app/modules/dashboard`, `backend/app/modules/releases` (snapshot on readiness change), flaky read on manual runs (alternating results over the last 10 runs, hidden under 3 completed runs)
* Frontend: `frontend/src/modules/dashboard` (widgets), My work screen (SCR-58)
* E2E and scripts: `e2e/scripts/check-dashboard-flow.mjs`, `check-mywork-flow.mjs`, parity captures
* Depends on: [I-57](I-57-requirement-records-and-links-on-test-cases.md) Requirement records and links on test cases, [I-58](I-58-test-plans-and-milestones.md) Test plans and milestones, [I-61](I-61-dashboard-aggregates-and-hero-metrics-with-sparkli.md) Dashboard aggregates and hero metrics with sparklines (BL-036), [I-62](I-62-dashboard-widgets-defect-trends-by-component-mean.md) Dashboard widgets: defect trends by component, mean time to fix, reopen rate
* Migration: `v2_readiness_snapshots` (ReadinessSnapshot, immutable; first snapshot per open release at migration, daily and on change)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-281 | GET | `{O}/dashboard/coverage` | `dashboard.read` (all) | T, fixed seed |
| API-282 | GET | `{O}/dashboard/flaky` | `dashboard.read` (all) | T |
| API-283 | GET | `{O}/dashboard/readiness-history` | `dashboard.read` (all) | T, snapshots immutable |
| API-284 | GET | `{O}/dashboard/my-work` | `dashboard.read` (all; VW sees mentions and read items) | T, scoped to caller and org |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-58 | My work | `/o/{org}/my-work` | all (`dashboard.read`; VW mentions and read items) | default (assigned bugs by SLA due, my runs, my pending AI suggestions, mentions), empty (explains and links to the guide), loading, error | ``my-work`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``my-work``.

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
* Fixed seed equality tests; snapshots immutable; Viewer scope; the click through count equality for each widget.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `reopen_events`; requirements and plans created by the seed CLI for the coverage and milestone widgets
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Snapshots written on every readiness change can be chatty; coalesce changes within a minute.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-63 (Dashboard widgets: coverage, flaky, readiness history, milestones, My work, click through). Issue file: docs/issues/I-63-dashboard-widgets-coverage-flaky-readiness-history.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-080, D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-145, REQ-146, REQ-147, REQ-148, REQ-150; API-281, API-282, API-283, API-284; SCR-58.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
