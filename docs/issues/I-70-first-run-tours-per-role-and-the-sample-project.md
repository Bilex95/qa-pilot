# I-70 Stage 10: First run tours per role and the sample project

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

A three to six step tour starts on first sign in for each built in role, and a sample project teaches by doing with a checklist (REQ-161, REQ-162).

Requirements closed by this issue (2): REQ-161, REQ-162

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-161 | A first run tour per role. | Should | E2E, AXE | feature |
| REQ-162 | A sample project teaches by doing. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-161:** A short tour (3 to 6 steps) starts on first sign in for each built in role, highlights only controls that role has, can be skipped, replayed from Guide, and never blocks keyboard users; completion is stored per user; custom roles get the tour of the built in role they were copied from or the Viewer tour.
* **REQ-162:** "Create sample project" (QA Lead, Org Admin) creates one demo project with bugs, a suite, cases, a run and a release inside the caller's org, tagged `sample`; guided steps ("file your first bug", "run a test") check completion; the project can be deleted in one action and never counts toward plan limits; creating it twice returns the existing one (409 `sample_exists`).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089

## Scope and exclusions

* API-314, API-315 progress (completed or skipped per user), tours highlight only controls the role has, skippable with Esc, replay from the Guide, never trap keyboard users, reduced motion respected; custom roles use the tour of the role they were copied from or the Viewer tour.
* API-316 to API-318 sample project: one demo project with bugs, a suite, cases, a run and a release inside the caller's org tagged `sample`, never counted toward plan limits, deleted in one action, a second create returns 409 `sample_exists`; API-043 keeps `is_sample` read only.
* Sample checklist (SCR-69): file your first bug, run a test, with step completion detected from real data. The panel shows on the project overview and on the dashboard of a workspace that has no real project yet (D-113); every person can dismiss it with a Dismiss button (44 px target, reachable by keyboard, focus moves to the dashboard heading afterwards), the choice is remembered per person, and the panel can be brought back from the Guide.

## Module ownership and dependencies

* Backend: `backend/app/modules/projects` (sample project builder through the services), `backend/app/modules/orgs` (guide progress)
* Frontend: `frontend/src/modules/guide/tour` (coach marks, bottom sheet at 390 px), sample checklist panel on the project overview and dashboard
* E2E and scripts: `e2e/scripts/check-tour-flow.mjs`, parity captures
* Depends on: [I-69](I-69-guide-centre-and-the-required-articles.md) Guide centre and the required articles
* Migration: `v2_guide_progress` (GuideProgress; Project.is_sample)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-314 | GET | `{O}/guide/progress` | `guide.read` (all) | T |
| API-315 | PUT | `{O}/guide/progress/{key}` | `guide.read` (all) | T |
| API-316 | GET | `{O}/sample-project` | `guide.read` (all) | T |
| API-317 | POST | `{O}/sample-project` | `sample.create` (OA, QL) | T |
| API-318 | DELETE | `{O}/sample-project` | `sample.create` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-68 | First run tour | overlay on the first screen after sign in (per built in role) | all (tour of their role, custom roles inherit) | step N of N (highlight only controls the role has), skipped, completed, replay from Guide, reduced motion (no animation), keyboard (Esc skips, never blocks) | ``tour`` |
| SCR-69 | Sample project checklist | panel on the project overview and on the dashboard of a workspace with no real project yet (D-113); every person can dismiss it (Dismiss button, remembered per person) | OA, QL create (`sample.create`); all see the checklist | not created (offer, role aware), created (steps file your first bug, run a test), step done, delete confirm, exists (409 message), dismissed, loading, error | ``sample-project`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``tour``, ``sample-project``.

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
* Tour per role flow; sample project built through the services (not raw SQL) so it passes every rule; deletion leaves no orphan rows (row counts).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The sample project must be recognisable and removable in any later schema; build it only through public services.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-70 (First run tours per role and the sample project). Issue file: docs/issues/I-70-first-run-tours-per-role-and-the-sample-project.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-161, REQ-162; API-314, API-315, API-316, API-317, API-318; SCR-68, SCR-69.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
