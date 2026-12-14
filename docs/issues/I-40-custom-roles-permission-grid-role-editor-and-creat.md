# I-40 Stage 9: Custom roles: permission grid, role editor and creator limit

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Let Org Admins create, edit and delete custom roles with a permission grid, and make sure a role never grants more than its creator holds.

Requirements closed by this issue (2): REQ-100, REQ-101

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-100 | Org Admins can create custom roles with a permission grid. | Should (Must for Mission Control) | API, E2E | feature |
| REQ-101 | A custom role never grants more than its creator has. | Should (Must for Mission Control) | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-100:** Create, rename, edit and delete a role (name 2 to 40 characters, unique per org, 422 on a clash); the grid lists every permission key grouped by area with a short description; the role can be assigned in Members; a role in use cannot be deleted (409 `role_in_use`) until members are moved; changes apply on the next request; audited.
* **REQ-101:** When saving a role the server rejects any permission key the acting user does not hold with 403 `role_exceeds_creator`; the grid disables keys the editor lacks; a role can never hold `role.manage` unless the editor does; an Org Admin may grant any key; a test creates a role as a QA Lead holder of `role.manage` and tries to add `member.remove`.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-090, D-091

## Scope and exclusions

* API-179, API-181, API-182: create (name 2 to 40 characters, unique per org, optional copy from a built in role), edit, delete (409 `role_in_use` until members are moved, 409 `builtin_role_immutable`); changes apply on the next request; audited.
* `role_exceeds_creator` (403): any key the acting user does not hold is rejected; `role.manage` can only be granted by a holder; an Org Admin may grant any key (REQ-101).
* Roles screen (SCR-31): built in roles locked, custom roles listed; QL read only; role editor dialog (SCR-32): grid grouped by area, keys the editor lacks disabled with a tooltip, error states; at 390 px a full screen sheet with area level select all.
* Members role select in the invite and members screens lists custom roles (finished in I-41).

## Module ownership and dependencies

* Backend: `backend/app/modules/orgs` (role service, `role_exceeds_creator` rule)
* Frontend: `frontend/src/modules/settings/roles` (list, grid, editor dialog)
* E2E and scripts: `e2e/scripts/check-roles-flow.mjs`, `capture-roles-parity.mjs`, layout states
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database, [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen
* Migration: None (tables from I-38)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-179 | POST | `{O}/roles` | `role.manage` (OA) | T, +seed:roles, a QL holder of `role.manage` cannot add `member.remove` |
| API-181 | PATCH | `{O}/roles/{role_id}` | `role.manage` (OA) | T |
| API-182 | DELETE | `{O}/roles/{role_id}` | `role.manage` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-31 | Roles and permission grid | `/o/{org}/settings/roles` | OA (`role.manage`); QL read only (`member.list`) | default (built in roles marked locked, custom roles), empty custom roles, loading, error, denied | ``roles`` |
| SCR-32 | Role editor dialog | opens from SCR-31 | OA (`role.manage`) | new, editing, key disabled (the editor lacks it, with a tooltip), saving, error (name clash, `role_exceeds_creator`), role in use (delete blocked), built in (read only) | ``role-editor`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``roles``, ``role-editor``.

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
* A QA Lead holder of `role.manage` creates a role and tries to add `member.remove`: 403 `role_exceeds_creator`.
* A custom role with two keys can do exactly those two things through the API and sees only the matching menus.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Permission escalation through editing an existing role that members already hold: the same creator limit applies to edits.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-40 (Custom roles: permission grid, role editor and creator limit). Issue file: docs/issues/I-40-custom-roles-permission-grid-role-editor-and-creat.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-090, D-091 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-100, REQ-101; API-179, API-181, API-182; SCR-31, SCR-32.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```

## Review (I-40, 12 Dec 2026)
* **Step 1 (BL-091, D-160):** every record rule is now decided by keys (`bug.update_any`, `bug.assign_any`, `bug.transition_any`, `bug.transition_qa`, `bug.transition_work`, `bug.transition_lead`, `comment.delete_any`, `attachment.delete_any`), migration 0024, catalogue, frontend and workflow API (`key` per move). A probe test runs the same actions as each built in role and as a custom role with exactly its keys and requires equal results.
* **REQ-100 (custom roles from a grid):** API-179 create, API-181 change, API-182 delete (`backend/app/modules/orgs/tests/test_roles_write_api.py`); SCR-31 list and compare grid, SCR-32 editor with select all per area and a full screen sheet under 768 px; flow `e2e/scripts/check-roles-flow.mjs`.
* **REQ-101 (creator limit):** a QA Lead holding `role.manage` who adds `member.remove` gets 403 `role_exceeds_creator` (pytest and the flow); the grid disables keys the editor lacks and says why.
* **Existing tests changed:** `test_workflow_rules.py` (roles replaced by `builtin_keys(role)`), `test_roles_matrix.py` (new keys in the matrix; snapshot test now 0022 plus 0024 equals the catalogue), `test_roles_migration.py` (adds the per role key set assertion), Postman workflow keys assertion gained `key`, `check-settings-flow.mjs` and `check-app-layout.mjs` (the QA Lead now also sees Roles).
* **Layout (local, production build):** the first full run found 13 problems: grid checkboxes 37 to 43 px wide at 320 and 360 (the 44 px input shrank in the flex row) and the QA Lead key dialog touching the screen edge below 768 px (an override of the modal max height). Fixed in `app.css` (`flex: none` and a 44 px minimum width on the grid inputs; the override removed). Reruns of 320, 360, 390, 430 and 1280-zoom200 pass. CI still judges the full set.
* **Decisions:** D-160, D-161. **Follow ups:** BL-093.
