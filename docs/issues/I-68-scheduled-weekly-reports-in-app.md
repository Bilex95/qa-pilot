# I-68 Stage 10: Scheduled weekly reports in app

**Stage:** 10 | **Size:** M (medium, about 3 hours) | **Batch:** 10.5 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

A weekly schedule per project creates a draft weekly summary report and a notification for the QA Lead and never approves, shares or publishes by itself (REQ-141).

Requirements closed by this issue (1): REQ-141

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-141 | Scheduled weekly reports are created in app. | Should | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-141:** A schedule per project (weekday and time in the org time zone, default Monday 08:00) creates a draft weekly summary report and a notification for the QA Lead; it never publishes, shares or approves by itself; a missed schedule runs once on the next start; delivery to Slack arrives in REQ-183; an Org Admin or QA Lead can pause it.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089

## Scope and exclusions

* API-273 to API-276: weekday and time in the org time zone (default Monday 08:00), one schedule per project (409 `schedule_exists`), pause, delete.
* The job runs in the I-51 scheduler, a missed run executes once on the next start, never twice; Slack delivery is added in I-77 (the screen shows the note when Slack is connected).

## Module ownership and dependencies

* Backend: `backend/app/modules/qareports` (schedule CRUD, the weekly job, missed run catch up)
* Frontend: `frontend/src/modules/qareports/schedules` (SCR-56)
* E2E and scripts: `e2e/scripts/check-qa-reports-flow.mjs`
* Depends on: [I-65](I-65-written-qa-report-ai-draft-with-number-check-editi.md) Written QA report: AI draft with number check, editing, approval and versions, [I-51](I-51-notifications-engine-and-optional-email-through-sm.md) Notifications engine and optional email through SMTP
* Migration: `v2_report_schedules` (ReportSchedule; uses ScheduledJobRun from I-51)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-273 | GET | `{O}/report-schedules` | `report.schedule` (OA, QL) | T |
| API-274 | POST | `{O}/report-schedules` | `report.schedule` (OA, QL) | T |
| API-275 | PATCH | `{O}/report-schedules/{schedule_id}` | `report.schedule` (OA, QL) | T, a missed run executes once on start |
| API-276 | DELETE | `{O}/report-schedules/{schedule_id}` | `report.schedule` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-56 | Report schedules | `/o/{org}/qa-reports/schedules` | OA, QL (`report.schedule`) | default (project, weekday, time in the org zone, paused, next run), empty, create dialog, paused, Slack delivery note (shown when connected), loading, error, denied | ``report-schedules`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``report-schedules``.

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
* Time travel tests for weekday and zone boundaries; a missed run executes once; two processes do not double create.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Time zones and daylight saving: test the two transition weeks.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-68 (Scheduled weekly reports in app). Issue file: docs/issues/I-68-scheduled-weekly-reports-in-app.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-141; API-273, API-274, API-275, API-276; SCR-56.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
