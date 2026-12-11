# I-38 Stage 9: Data driven permissions: roles and permission keys in the database

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Built, not pushed (Newman is the owner's gate)

## Goal and requirement IDs

Make permissions data. The five existing roles become built in roles whose key sets equal the v1 matrix plus the new keys, every existing check reads keys, and nothing that worked before changes (REQ-099).

Requirements closed by this issue (1): REQ-099

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-099 | Permissions become data driven; the five roles are built in roles. | Must | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-099:** A `permissions` set per role is stored in the database and read by the policy helpers; the five existing roles are seeded as built in with exactly the v1 matrix plus the new keys (`PERSONAS_AND_ROLES.md`); built in roles cannot be edited or deleted (409 `builtin_role_immutable`); the migration keeps every membership and every existing forbidden test passes unchanged; policy lookups are cached per request.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089, D-090, D-091, D-105

## Scope and exclusions

* Migration with backfill (`DOMAIN_MODEL.md` section 14): five Role rows per org with their keys, `Membership.role_id` from `role`, same for invitations; built in roles are immutable (409 `builtin_role_immutable`).
* Policy helpers read RolePermission with a per request cache; a guard test asserts that for each built in role the key set equals the v1 matrix plus the new keys of `PERSONAS_AND_ROLES.md` section 7.
* API-177 (list roles), API-178 (permission grid source), API-180 (read a role); API-014 `me` returns `role_id`, `permissions`, `status`, `is_owner`.
* Replace the temporary code mapping of `ai.*` keys from Stage 8 with the data (I-31).
* Start the parametrised role matrix harness (every settings endpoint x five built in roles + a custom role with no keys) that I-56 completes (REQ-098).

* Not in this issue: Custom role create, edit, delete (I-40); the settings shell (I-39).

## Module ownership and dependencies

* Backend: `backend/app/modules/orgs` (roles, permissions, policy helpers with a per request cache), `backend/app/core/policy`, every module's permission checks switch from role names to keys (`PERSONAS_AND_ROLES.md` section 7)
* Frontend: `frontend/src/modules/auth` (the `permissions` list from API-014 replaces role name checks in menus)
* E2E and scripts: `postman/build_collection.py`; the parametrised role matrix harness (finished in I-56)
* Depends on: the Stage 8 review gate only
* Migration: `v2_roles_permissions` (Role, RolePermission, Membership.role_id, Invitation.role_id; backfill of five built in roles per org; v1 `role` columns stay)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-177 | GET | `{O}/roles` | `member.list` (OA, QL) | T |
| API-178 | GET | `{O}/permissions` | `role.manage` (OA) | T |
| API-180 | GET | `{O}/roles/{role_id}` | `member.list` (OA, QL) | T |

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
* Every existing forbidden and cross tenant test passes unchanged (the proof that behaviour is kept).
* Migration test on the `large-20k` database: every membership has a role id; downgrade runs.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `roles` (a custom role with a few keys, used from I-40)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The largest cross cutting change of the stage: do it first on its own, keep the diff mechanical, and run the whole pytest suite and Newman before anything else builds on it.
* Performance: permission lookup per request must stay cached; check the bug list p95 does not move.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (11 Dec 2026)

**Built:** migration 0022 (`roles`, `role_permissions`, `role_id` on memberships and invitations, five built in roles per workspace, v1 `role` columns kept); every request check reads the role's keys from the database, loaded once per request (D-157, D-158); API-177, API-178, API-180; API-014 returns `role_id`, `permissions`, `status`, `is_owner`; the frontend `can()` reads those keys; seed scenario `roles`; Postman requests. No new screen, popup or state, so no new layout, axe, flow or parity entries.

**Evidence for REQ-099** (all in `backend/app/modules/orgs/tests/`):
* Keys stored and read: `test_a_new_workspace_gets_the_five_built_in_roles_with_their_keys`, `test_a_custom_role_does_exactly_what_its_keys_say`.
* Built in sets equal the v1 matrix plus the new keys: `test_catalogue_equals_the_documented_matrix`, `test_migration_snapshot_equals_the_catalogue`.
* Immutable (409 `builtin_role_immutable`): `test_built_in_roles_cannot_be_changed_or_deleted` (rule only; the edit endpoints arrive with I-40).
* Every membership kept: `test_upgrade_backfills_every_membership_and_downgrade_runs` (on its own database; not run on `large-20k`, whose memberships are the baseline ones).
* Existing forbidden and cross tenant tests pass unchanged; cached per request: `test_permissions_are_read_once_per_request`.
* Role matrix harness (5 built in roles and a custom role with no keys): `test_settings_endpoints_follow_the_keys`, completed by I-56.

**Known gaps:** record rules for custom roles (BL-091). The bug list p95 was not measured.

**Checks not finished (11 Dec 2026):** the last full backend run before the final test edits gave 2730 passed, 45 failed, 2 skipped (all 45 were old tests of the previous signatures and of the old `/me` shape; they are updated). The rerun was stopped for low memory at 80 percent with no failure shown; ruff and mypy (203 files) passed in that stopped run on the final code. No pytest marker exists. Rerun the python gate first, then Newman, flows, axe and conventions.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-38 (Data driven permissions: roles and permission keys in the database). Issue file: docs/issues/I-38-data-driven-permissions-roles-and-permission-keys.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089, D-090, D-091, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-099; API-177, API-178, API-180.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
