# I-47 Stage 9: Workflow: who may move what and required fields per status

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Each transition lists the roles or keys that may use it and each status can require fields (resolution note, fix version, assignee); the API and the UI follow one rule set (REQ-115).

Requirements closed by this issue (1): REQ-115

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-115 | The workflow says who may move what, and which fields each status requires. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-115:** Each transition lists the roles or permission keys that may use it (default equals D-005); a move by a role not on the list is 403 `forbidden`; each status can require fields (for example resolution note, fix version, assignee) and a move without them is 422 `required_field_missing` with the field names; the board and the bug page show the requirement before the move; API and UI follow one rule set.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-005, D-105

## Scope and exclusions

* API-198 and the API-062 `workflow_hints`; a move by a role not on the list is 403 `forbidden`; missing fields give 422 `required_field_missing` with the field names; defaults equal D-005.
* Board and bug page show the requirement before the move and a clear message after a refused drop (SCR-09, SCR-10 changes).
* Required fields can include custom fields once I-48 exists (the field reference column accepts them).

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs` (transition guard with role or key list, required field check)
* Frontend: `frontend/src/modules/settings/workflow` (role pickers, required field pickers), `frontend/src/modules/board` and `bugs` (requirement shown before the move)
* E2E and scripts: `e2e/scripts/check-board-flow.mjs`, `check-workflow-flow.mjs`
* Depends on: [I-46](I-46-workflow-bug-statuses-and-allowed-transitions-as-d.md) Workflow: bug statuses and allowed transitions as data
* Migration: `v2_workflow_roles_required_fields` (WorkflowTransitionRole, WorkflowRequiredField)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-198 | PUT | `{O}/workflow/required-fields` | `settings.workflow.manage` (OA, QL) | T, a move without them is 422 `required_field_missing` |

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
* Each default transition still works for its v1 roles; a custom rule refuses another role; the board shows the hint before the drop.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The optimistic board move with rollback must handle the new 422; extend its flow test.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-47 (Workflow: who may move what and required fields per status). Issue file: docs/issues/I-47-workflow-who-may-move-what-and-required-fields-per.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-005, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-115; API-198.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
