# I-46 Stage 9: Workflow: bug statuses and allowed transitions as data

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Org Admins and QA Leads define statuses inside the five fixed categories and the allowed transitions; the default seed equals the v1 workflow (D-005) and every existing bug keeps its status (REQ-114).

Requirements closed by this issue (1): REQ-114

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-114 | Org Admin and QA Lead define bug statuses and allowed transitions. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-114:** Statuses can be added, renamed, reordered and archived inside five fixed categories (open, in progress, resolved, closed, rejected) so reports and SLAs keep working; transitions are a table of from, to; the default seed equals the v1 workflow (D-005) and every existing bug keeps its status; a status in use cannot be archived (409 `status_in_use`); a bug cannot move by an unlisted transition (409 `invalid_transition`, the v1 code kept, D-105).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-005, D-006, D-105

## Scope and exclusions

* API-192 to API-197: read the workflow, add, rename, reorder and archive statuses (409 `status_in_use`), replace the transitions table (warning when a status has no way out); API-065 to API-068 read the data (`invalid_transition` 409 is kept, with `details.allowed` and `details.reason`); API-068 board columns follow the order.
* Backfill the nine default statuses and transitions per org and map every bug (`DOMAIN_MODEL.md` section 14); reports, SLAs and readiness keep working through the five categories.
* Workflow screen (SCR-36): editing, status in use, warning states; 390 px status list then detail.

* Not in this issue: Per transition roles and required fields (I-47).

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs` (workflow service replaces the hard coded state machine; board columns from statuses)
* Frontend: `frontend/src/modules/settings/workflow` (statuses by category, transitions table), `frontend/src/modules/board` (columns follow the statuses)
* E2E and scripts: `e2e/scripts/check-board-flow.mjs` (must pass unchanged on the default workflow), `check-workflow-flow.mjs`, parity capture
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database
* Migration: `v2_workflow` (WorkflowStatus, WorkflowTransition, workflow_status_id on Bug backfilled from the v1 status values; v1 `Bug.status` stays)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-192 | GET | `{O}/workflow` | `bug.read` (all) | T, default equals D-005 |
| API-193 | POST | `{O}/workflow/statuses` | `settings.workflow.manage` (OA, QL) | T |
| API-194 | PATCH | `{O}/workflow/statuses/{status_id}` | `settings.workflow.manage` (OA, QL) | T |
| API-195 | DELETE | `{O}/workflow/statuses/{status_id}` | `settings.workflow.manage` (OA, QL) | T |
| API-196 | PUT | `{O}/workflow/statuses/order` | `settings.workflow.manage` (OA, QL) | T |
| API-197 | PUT | `{O}/workflow/transitions` | `settings.workflow.manage` (OA, QL) | T, a bug cannot move by an unlisted transition (409 `invalid_transition`) |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-36 | Workflow | `/o/{org}/settings/workflow` | OA, QL (`settings.workflow.manage`) | default (statuses by category, transitions table, who may move, required fields), editing, status in use (archive blocked), warning (a status with no exit), saving, error, loading, denied | ``settings-workflow`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-workflow``.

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
* Every v1 transition test passes unchanged on the default workflow; a custom status flows through board, list, dashboard and readiness; archive blocked when in use.
* Migration: all bugs on `large-20k` keep their status after upgrade and after downgrade.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Dashboard, readiness and SLA code that compares status strings must switch to categories; grep every use and add a test per use.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-46 (Workflow: bug statuses and allowed transitions as data). Issue file: docs/issues/I-46-workflow-bug-statuses-and-allowed-transitions-as-d.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-005, D-006, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-114; API-192, API-193, API-194, API-195, API-196, API-197; SCR-36.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
