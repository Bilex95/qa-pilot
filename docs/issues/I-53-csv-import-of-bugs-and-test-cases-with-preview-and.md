# I-53 Stage 9: CSV import of bugs and test cases with preview and column mapping

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

QA Leads import bugs or test cases from a CSV with auto matched columns, a 20 row preview, a row level error list and a dry run, committing in one transaction (REQ-124).

Requirements closed by this issue (1): REQ-124

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-124 | CSV import of bugs and test cases with a preview and column mapping. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-124:** Upload a CSV (UTF 8, at most 5 MB and 5,000 rows) to a project; step 1 maps columns to fields (auto matched by header, including TestRail, Qase and Jira export headers); step 2 previews the first 20 rows and lists every row error (`import_invalid` with row numbers); a dry run writes nothing; the commit is one transaction, creates records with the importer as reporter, tags them `imported`, and is audited with counts; QA Lead and Org Admin only; formula and script content is stored as text.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-009

## Scope and exclusions

* API-223 to API-229: upload (UTF 8, at most 5 MB and 5,000 rows), mapping, validate (dry run writes nothing), commit (importer as reporter, tagged `imported`, audited with counts), cancel; wrong state 409 `import_state_invalid`; 422 `import_invalid` with row numbers.
* Cells starting with formula characters are stored as text; scripts and HTML stored as text; custom fields map when I-48 exists; requirement links by key are added in I-57 (the mapping accepts the column and ignores it until then).
* Import wizard (SCR-30): stepper, preview table scrolling in its own container at 390 px, invalid and expired file states.

## Module ownership and dependencies

* Backend: `backend/app/modules/data` (new: parsers, presets for TestRail, Qase and Jira export headers, validation, one transaction commit)
* Frontend: `frontend/src/modules/settings/data/import` (three step wizard)
* E2E and scripts: `postman/fixtures/` (CSV samples per preset and a hostile file), `e2e/scripts/check-import-flow.mjs`, parity capture
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen, [I-48](I-48-custom-fields-on-bugs-and-test-cases.md) Custom fields on bugs and test cases
* Migration: `v2_import_jobs` (ImportJob with state machine of `DOMAIN_MODEL.md` section 11.4; uploaded file stored in the upload volume)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-223 | POST | `{O}/imports` | `data.import` (OA, QL) | T, fixtures for generic, TestRail, Qase, Jira headers in `postman/fixtures/` |
| API-224 | GET | `{O}/imports` | `data.import` (OA, QL) | T |
| API-225 | GET | `{O}/imports/{import_id}` | `data.import` (OA, QL) | T |
| API-226 | PUT | `{O}/imports/{import_id}/mapping` | `data.import` (OA, QL) | T |
| API-227 | POST | `{O}/imports/{import_id}/validate` | `data.import` (OA, QL) | T, a test proves nothing was written |
| API-228 | POST | `{O}/imports/{import_id}/commit` | `data.import` (OA, QL) | T, formula text stored as text, round trip with API-230 |
| API-229 | DELETE | `{O}/imports/{import_id}` | `data.import` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-30 | Import wizard | `/o/{org}/settings/data/import` | OA, QL (`data.import`) | step 1 upload and project, step 2 column mapping (auto matched, presets shown), step 3 preview of 20 rows and error list, committing, done (counts), invalid file, expired, loading, error, denied | ``import-wizard`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``import-wizard``.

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
* Fixtures for the generic, TestRail, Qase and Jira presets; nothing written by a dry run (row counts before and after); round trip with the export in I-54.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Encoding and delimiter guessing: accept UTF 8 only and say so; a clear error beats a wrong guess.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-53 (CSV import of bugs and test cases with preview and column mapping). Issue file: docs/issues/I-53-csv-import-of-bugs-and-test-cases-with-preview-and.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-009 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-124; API-223, API-224, API-225, API-226, API-227, API-228, API-229; SCR-30.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
