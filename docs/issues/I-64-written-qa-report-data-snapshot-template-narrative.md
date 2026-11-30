# I-64 Stage 10: Written QA report: data snapshot, template narrative, verdict, list and create

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Create a written QA report for a release or a test run from a typed data snapshot of real figures with seven sections in order, and a default verdict from the readiness rules (REQ-131 to REQ-134).

Requirements closed by this issue (4): REQ-131, REQ-132, REQ-133, REQ-134

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-131 | A written QA report for a release. | Must | API, E2E | feature |
| REQ-132 | A written QA report for a test run. | Must | API, E2E | feature |
| REQ-133 | The verdict is ship, ship with risks or do not ship, with a two sentence reason. | Must | UNIT, E2E | feature |
| REQ-134 | Every figure in a report comes from the database. | Must | UNIT, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-131:** One action on a release creates a report with seven sections in this order: verdict, scope tested, results, every issue found, risks and gaps, recommendations, evidence appendix; scope lists suites, cases, environments, browsers and devices (from run environments), who tested and when; results show pass, fail, blocked, skipped counts and pass rate against the previous release; issues list every linked bug with severity, status, steps, first screenshot and owner, open ones first; risks list untested areas, flaky tests, SLA breaches and reopened bugs; the appendix links every run, case and bug. QA Lead and Org Admin create; all roles read approved reports.
* **REQ-132:** The same sections adapted to one run (scope is the run's suites, environment and tester; issues are bugs raised from its results; comparison is against the previous completed run of the same suites); roles that can complete a run can create it.
* **REQ-133:** The default verdict comes from the deterministic readiness rules (REQ-120): any rule failed means do not ship, only warnings means ship with risks, none means ship; AI may phrase the reason but cannot change the default; the QA Lead may override with a written reason, shown as "overridden by <name>"; the verdict word and reason are in the first lines of the page and the PDF.
* **REQ-134:** The report is assembled from a typed data snapshot built by queries; the AI receives that snapshot and may only write narrative around it; after generation a validator extracts every number and record reference from the narrative and rejects the draft when one is not in the snapshot (falls back to a template narrative); tests compare every count, rate and listed bug id in the output against fresh database queries for the baseline and a release blocked seed.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-098, D-105, D-016

## Scope and exclusions

* Snapshot builder: scope tested (suites, cases, environments, browsers and devices from run environments, who and when, plans and exploratory sessions), results with pass rate against the previous release or previous run of the same suites, every issue found (open first, with severity, status, steps, first screenshot, owner), risks and gaps (untested areas, flaky tests, SLA breaches, reopened bugs), recommendations placeholders, evidence appendix links (REQ-131, REQ-132).
* Verdict (REQ-133): default from the deterministic readiness rules (rule failed means do not ship, warnings ship with risks, none ship), reason of two sentences, QA Lead override with a written reason shown as overridden by name (API-261).
* API-256 create (kind release, run or weekly; template narrative; `draft_with_ai` accepted but the AI draft is built in I-65), API-257 list (a Viewer sees approved only), API-258 read; the path prefix `qa-reports` keeps these apart from the v1 reports (D-105).
* Number integrity (REQ-134): every count, rate and bug id in the output equals a fresh database query for the baseline and a `release_blocked` seed; this issue builds the test and the snapshot type the AI validator in I-65 reuses.
* Screens: reports list (SCR-51, empty state role aware), New report dialog (SCR-52); the verdict word and reason are the first lines of the page.

* Not in this issue: AI narrative, editing, approval and versions (I-65). PDF (I-66). Share (I-67).

## Module ownership and dependencies

* Backend: `backend/app/modules/qareports` (new: snapshot builder, section assembly, verdict rule from the quality rules of I-50, number validator interface)
* Frontend: `frontend/src/modules/qareports` (list SCR-51, New report dialog SCR-52), Create report buttons on release detail (SCR-17) and run execution (SCR-15)
* E2E and scripts: `e2e/scripts/check-qa-reports-flow.mjs`, `capture-qa-reports-parity.mjs`
* Depends on: [I-57](I-57-requirement-records-and-links-on-test-cases.md) Requirement records and links on test cases, [I-58](I-58-test-plans-and-milestones.md) Test plans and milestones, [I-60](I-60-exploratory-sessions-with-charter-timer-notes-and.md) Exploratory sessions with charter, timer, notes and bugs raised
* Migration: `v2_reports` (Report with working snapshot and narrative fields, ReportVersion)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-256 | POST | `{O}/qa-reports` | `report.create_release` (OA, QL) for `kind=release` or `weekly`; `report.create_run` (OA, QL, QE) for `kind=run` | T, +seed:release_blocked, every figure equals a fresh query, +inj, +perf (800 ms excluding the model) |
| API-257 | GET | `{O}/qa-reports` | `report.read` (all) | T |
| API-258 | GET | `{O}/qa-reports/{report_id}` | `report.read` (all; drafts only for `report.edit_draft` holders and the creator) | T |
| API-261 | POST | `{O}/qa-reports/{report_id}/verdict` | `report.approve` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-51 | Written reports list | `/o/{org}/qa-reports` | all (VW approved only; `report.read`) | default (kind, project, verdict word, status, approver), empty (role aware), loading, error | ``qa-reports`` |
| SCR-52 | New report dialog | opens from SCR-51, SCR-17 and SCR-15 | OA, QL (release); OA, QL, QE (run) | default (kind, release or run, AI draft toggle), creating (loading), AI off (template narrative, says so), error (422 run not completed), denied (button hidden) | ``report-new`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``qa-reports``, ``report-new``.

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
* Integrity test: figures equal fresh queries on two seeds; run report only after the run is completed (422 otherwise); role matrix for kinds; report create p95 800 ms excluding the model (REQ-211).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `release_blocked`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Two sources of truth for counts would break trust; the snapshot must call the same services the dashboard and readiness use.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-64 (Written QA report: data snapshot, template narrative, verdict, list and create). Issue file: docs/issues/I-64-written-qa-report-data-snapshot-template-narrative.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-098, D-105, D-016 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-131, REQ-132, REQ-133, REQ-134; API-256, API-257, API-258, API-261; SCR-51, SCR-52.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
