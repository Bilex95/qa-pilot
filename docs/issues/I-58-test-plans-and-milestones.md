# I-58 Stage 10: Test plans and milestones

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Group runs toward a release in test plans with progress and a pass rate, and track milestones with computed status shown as text (REQ-153, REQ-154).

Requirements closed by this issue (2): REQ-153, REQ-154

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-153 | Test plans group runs toward a release. | Should | API, E2E | feature |
| REQ-154 | Milestones with dates and progress. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-153:** A plan has name, project, optional release, scope (suites), planned runs and an owner; progress shows runs completed over planned and the pass rate; create, edit and archive by QA Lead and Org Admin (403 for others); a plan of another project or org is rejected (422 and 404); appears in the release report scope.
* **REQ-154:** A milestone has name, due date and linked plans and releases; status (on track, at risk, late) is computed from due date and progress, shown with text; listed on the plan page and dashboard; QA Lead and Org Admin manage it.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-003

## Scope and exclusions

* API-285 to API-294: plans (name, project, optional release and milestone, scope suites, planned runs, owner, archive) and milestones (due date, status on track, at risk or late computed from due date and progress); QL and OA manage, others read; cross project and cross org references rejected.
* Plans screens (SCR-60, SCR-61): progress as completed over planned and pass rate in text, link runs picker, empty states; milestones screen (SCR-62).
* Runs list (SCR-14) gets the plan filter; the release report scope (I-64) reads plans; the dashboard milestone widget is built in I-63; releases list shows the milestone column (SCR-16).

## Module ownership and dependencies

* Backend: `backend/app/modules/testing` (plans, milestones; run list filters `test_plan_id` and `run_type` on API-101)
* Frontend: `frontend/src/modules/testing/plans` (list, detail, milestones)
* E2E and scripts: `e2e/scripts/check-plans-flow.mjs`, `capture-plans-parity.mjs`
* Depends on: the Stage 9 review gate only
* Migration: `v2_plans_milestones` (TestPlan, TestPlanSuite, TestPlanRun, Milestone and links)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-285 | GET | `{O}/test-plans` | `plan.read` (all) | T |
| API-286 | POST | `{O}/test-plans` | `plan.manage` (OA, QL) | T |
| API-287 | GET | `{O}/test-plans/{plan_id}` | `plan.read` (all) | T |
| API-288 | PATCH | `{O}/test-plans/{plan_id}` | `plan.manage` (OA, QL) | T |
| API-289 | DELETE | `{O}/test-plans/{plan_id}` | `plan.manage` (OA, QL) | T |
| API-290 | PUT | `{O}/test-plans/{plan_id}/runs` | `plan.manage` (OA, QL) | T |
| API-291 | GET | `{O}/milestones` | `plan.read` (all) | T |
| API-292 | POST | `{O}/milestones` | `milestone.manage` (OA, QL) | T |
| API-293 | PATCH | `{O}/milestones/{milestone_id}` | `milestone.manage` (OA, QL) | T |
| API-294 | DELETE | `{O}/milestones/{milestone_id}` | `milestone.manage` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-60 | Test plans | `/o/{org}/plans` | all (`plan.read`); manage OA, QL | default (name, release, progress and pass rate, owner), empty, create dialog, archived filter, loading, error | ``test-plans`` |
| SCR-61 | Test plan detail | `/o/{org}/plans/{id}` | all; manage OA, QL | default (suites, linked runs, milestone, progress), no runs yet (empty), link runs picker, loading, error | ``test-plan`` |
| SCR-62 | Milestones | `/o/{org}/plans/milestones` | all read; manage OA, QL (`milestone.manage`) | default (due date, status on track, at risk or late as text, linked plans and releases), empty, create dialog, loading, error | ``milestones`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``test-plans``, ``test-plan``, ``milestones``.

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
* Status computation boundaries (due today, past due with 100 percent, past due with less); a plan of another project is 422.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Define progress once (completed runs over planned runs) so the plan page, dashboard and report show the same number.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-58 (Test plans and milestones). Issue file: docs/issues/I-58-test-plans-and-milestones.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-003 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-153, REQ-154; API-285, API-286, API-287, API-288, API-289, API-290, API-291, API-292, API-293, API-294; SCR-60, SCR-61, SCR-62.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
