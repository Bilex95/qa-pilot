# I-57 Stage 10: Requirement records and links on test cases

**Stage:** 10 | **Size:** M (medium, about 3 hours) | **Batch:** 10.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Lightweight requirement records (key, title, optional link) linked many to many with test cases, so coverage by requirement can be measured (REQ-156).

Requirements closed by this issue (1): REQ-156

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-156 | Requirement records and links on test cases give coverage. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-156:** Lightweight requirement records (key, title, optional external link, project) are created by QA Lead and Org Admin and linked many to many with cases (QA roles); coverage by requirement (REQ-145) reads them; unlinking is audited; cross project and cross org links are rejected (422, 404); CSV import (REQ-124) can create links by requirement key.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-003

## Scope and exclusions

* API-303 to API-307: list, create (409 `key_taken`), edit, archive, set the requirement links of a case (QE may link; unlinking audited); cross project and cross org links rejected (422, 404).
* Requirements screen (SCR-59): key, title, linked cases, passing share and the "not covered" flag (values from I-63), empty state, create dialog, link cases picker.
* The CSV import (I-53) mapping now creates links by requirement key; extend its mapping step and test.

## Module ownership and dependencies

* Backend: `backend/app/modules/testing` (requirement service, link service, case responses carry `requirements`)
* Frontend: `frontend/src/modules/testing/requirements` (SCR-59), requirement picker on the case editor (SCR-13)
* E2E and scripts: `e2e/scripts/check-requirements-flow.mjs`, `capture-requirements-parity.mjs`
* Depends on: the Stage 9 review gate only
* Migration: `v2_requirements` (Requirement, RequirementCaseLink)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-303 | GET | `{O}/requirements` | `test.read` (all) | T |
| API-304 | POST | `{O}/requirements` | `requirement.manage` (OA, QL) | T |
| API-305 | PATCH | `{O}/requirements/{requirement_id}` | `requirement.manage` (OA, QL) | T |
| API-306 | DELETE | `{O}/requirements/{requirement_id}` | `requirement.manage` (OA, QL) | T |
| API-307 | PUT | `{O}/test-cases/{case_id}/requirements` | `requirement.link` (OA, QL, QE) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-59 | Requirements and coverage | `/o/{org}/requirements` | all read (`test.read`); manage OA, QL (`requirement.manage`) | default (key, title, linked cases, passing share, "not covered" flag), empty, create dialog, link cases picker (QE too), loading, error | ``requirements`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``requirements``.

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
* Role matrix: OA and QL manage, QE links, DEV and VW read; foreign project 422; unlink audited.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The requirement here is a record inside QA Pilot, not an integration with a requirements tool; the docs must not promise more.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-57 (Requirement records and links on test cases). Issue file: docs/issues/I-57-requirement-records-and-links-on-test-cases.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-003 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-156; API-303, API-304, API-305, API-306, API-307; SCR-59.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
