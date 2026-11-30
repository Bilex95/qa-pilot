# I-61 Stage 10: Dashboard aggregates and hero metrics with sparklines (BL-036)

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Fix the dashboard query growth (BL-036) with EXPLAIN ANALYZE evidence and a pre aggregated table, and ship the hero metrics with 14 day sparklines and trend arrows with text (REQ-149, REQ-151).

Requirements closed by this issue (2): REQ-149, REQ-151

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-149 | Hero metrics with sparklines and trend arrows. | Should | E2E, AXE | feature |
| REQ-151 | Dashboard queries stay fast at 20,000 bugs (BL-036). | Must | API, MAN | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-149:** The dashboard top shows 4 to 5 metrics (open bugs, critical open, pass rate, mean time to fix, readiness) each with a 14 day sparkline, trend arrow with text ("up 3 since last week") and colour coded readiness cards that also show the word; sparklines have a text alternative; data from one aggregated call.
* **REQ-151:** EXPLAIN ANALYZE of the dashboard, trend and summary queries at the `large-20k` scenario is recorded in the stage review; an index or pre aggregated table brings the dashboard p95 well under the 500 ms target (aim 150 ms) with the new widgets; `measure-api-latency.mjs` enforces it; counts are unchanged.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-064, D-080, BL-036

## Scope and exclusions

* Record EXPLAIN ANALYZE of the dashboard, trend and summary queries at `large-20k` before and after; add an index or the BugDailyStat table; counts must be unchanged (a test compares old and new queries on the baseline).
* API-277 hero: four to five metrics (open bugs, critical open, pass rate, mean time to fix, readiness) each with value, `delta_text` ("up 3 since last week"), trend and 14 points, in one aggregated call.
* Hero tiles on the dashboard (SCR-05): colour coded readiness cards that also show the word, sparklines with a text alternative, skeletons.
* Dashboard p95 well under 500 ms at 20,000 bugs (aim 150 ms), enforced by `measure-api-latency.mjs`.

## Module ownership and dependencies

* Backend: `backend/app/modules/dashboard` (aggregates, hero endpoint, API-130 change reads BugDailyStat and adds `mttr_hours`)
* Frontend: `frontend/src/modules/dashboard` (hero tiles, sparklines with text alternatives)
* E2E and scripts: `e2e/scripts/check-dashboard-flow.mjs`, `measure-api-latency.mjs`, `capture-dashboard-parity.mjs`
* Depends on: the Stage 9 review gate only
* Migration: `v2_bug_daily_stat` (BugDailyStat pre aggregation with a backfill job, plus a nightly refresh in the scheduler)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-277 | GET | `{O}/dashboard/hero` | `dashboard.read` (all) | T, +perf, equals direct counts |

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
* Counts equal direct queries; migration backfill on `large-20k`; latency check in the stage review with the before and after plan.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline and `large-20k`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Aggregates drift from the source; add a nightly consistency check job and a test that updating a bug updates the aggregate within the request or marks it stale.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-61 (Dashboard aggregates and hero metrics with sparklines (BL-036)). Issue file: docs/issues/I-61-dashboard-aggregates-and-hero-metrics-with-sparkli.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-064, D-080, BL-036 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-149, REQ-151; API-277.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
