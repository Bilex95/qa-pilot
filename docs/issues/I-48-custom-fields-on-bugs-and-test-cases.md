# I-48 Stage 9: Custom fields on bugs and test cases

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

QA Leads define up to 20 fields per entity (text, number, select, date, user) that appear in forms, detail, list columns, filters and CSV (REQ-116).

Requirements closed by this issue (1): REQ-116

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-116 | Custom fields on bugs and test cases: text, number, select, date and user. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-116:** Up to 20 fields per entity, defined per org (and optionally per project), with name, type, required flag and for select a list of options; values are validated by type (422 `custom_field_invalid`); a user field must be an active member of the same org (NFR-TEN-03); fields appear in forms, detail, list columns, filters and CSV; archiving a field keeps stored values; the list stays under the performance target with fields filtered.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-003, D-091

## Scope and exclusions

* API-199 to API-202; values validated by type (422 `custom_field_invalid`); a user field must be an active member of the same org; archiving keeps values; limit 409 `custom_field_limit`.
* Changes to API-060 (`cf[<key>]=` filters, `custom_fields` columns), API-061, API-063, API-062, API-096 to API-098 and API-133 (CSV columns).
* Fields and templates screen (SCR-37) shell with the Custom fields tab; the Labels tab of v1 moves in; Templates and Scales tabs arrive in I-49.

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs`, `backend/app/modules/testing` (values on create, edit, list, filter, CSV), `backend/app/modules/orgs` (definitions)
* Frontend: `frontend/src/modules/settings/fields` (custom fields tab), bug and case forms, detail, list columns and filters
* E2E and scripts: `e2e/scripts/check-fields-flow.mjs`, `capture-fields-parity.mjs`
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen
* Migration: `v2_custom_fields` (CustomFieldDefinition, CustomFieldValue)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-199 | GET | `{O}/custom-fields` | `org.read` (all) | T |
| API-200 | POST | `{O}/custom-fields` | `settings.fields.manage` (OA, QL) | T |
| API-201 | PATCH | `{O}/custom-fields/{field_id}` | `settings.fields.manage` (OA, QL) | T |
| API-202 | DELETE | `{O}/custom-fields/{field_id}` | `settings.fields.manage` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-37 | Fields and templates | `/o/{org}/settings/fields` | OA, QL (`settings.fields.manage`) | tabs Custom fields, Templates, Severity and priority scales, Labels (v1 list); default per tab, empty per tab, field limit reached (20), contrast failure on a scale colour, saving, error, loading, denied | ``settings-fields`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-fields``.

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
* Each type valid and invalid; per project field hidden in other projects; bug list stays under its performance target with a custom field filter at `large-20k` (add an index if needed).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Filtering on key value rows can be slow; decide the storage (a typed value table with an index) before building and measure.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-48 (Custom fields on bugs and test cases). Issue file: docs/issues/I-48-custom-fields-on-bugs-and-test-cases.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-003, D-091 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-116; API-199, API-200, API-201, API-202; SCR-37.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
