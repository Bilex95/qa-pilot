# I-54 Stage 9: Data area: workspace export, retention and delete workspace with restore

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Org Admins export the whole workspace (JSON or CSV zip, never keys, tokens or password hashes), set retention periods, and the owner deletes the workspace with a 30 day restore window; a purge command enforces every retention rule of the register (REQ-125, REQ-126, REQ-213).

Requirements closed by this issue (3): REQ-125, REQ-126, REQ-213

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-125 | A full workspace export in JSON and CSV. | Must | API, E2E | feature |
| REQ-126 | Retention period and delete workspace. | Could | API, E2E | feature |
| REQ-213 | Retention for the new data is defined and enforced. | Should | UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-125:** `POST /export` queues an export of projects, bugs with comments and history, cases, suites, runs and results, releases, labels, custom fields and settings (never keys, tokens or password hashes); JSON is one file per entity inside a zip, CSV one per table; a download link valid 24 hours is shown to the requester only; limited to one export per hour; Org Admin only; audited; a round trip test imports the CSV bugs back with the same counts.
* **REQ-126:** An Org Admin sets retention for AI usage (up to 90 days default, D-018) and audit events (up to 365 days default); deleting a workspace needs the slug typed, the owner's password, soft deletes it for 30 days (restorable by the owner through a link in the confirmation) and then purges data and files; audited.
* **REQ-213:** Webhook deliveries 30 days, notifications 90 days (read ones), expired share links 30 days after expiry, proposals 24 hours, export files 24 hours, waitlist until deletion on request, MCP and API audit entries 1 year; a purge command exists and is tested; the retention table is in `NFR_AND_RISKS.md`.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-016, D-018, D-100

## Scope and exclusions

* API-230 to API-233 export: queued job, one per hour (429 `rate_limited`), download link valid 24 hours shown to the requester only (410 `export_expired`).
* API-171, API-172 retention (AI usage at most 90 days, audit 30 to 365); API-189 delete (type the slug, password, code), soft delete and a restore token in the confirmation; API-190 restore (single use) and SCR-75.
* Purge command (REQ-213): webhook deliveries 30 days, read notifications 90 days, expired share links 30 days after expiry, proposals 24 hours, export files 24 hours, MCP and API audit entries 1 year; tables that do not exist yet are registered by later issues; tested.
* Data screen (SCR-29): export history, retention fields, danger zone last, delete confirm dialog as a full screen sheet at 390 px, deletion pending countdown.

## Module ownership and dependencies

* Backend: `backend/app/modules/data` (export builder as zip of JSON or CSV per table, purge command), `backend/app/modules/orgs` (delete, restore), `backend/app/maintenance.py` (purge)
* Frontend: `frontend/src/modules/settings/data` (SCR-29), restore workspace page (SCR-75)
* E2E and scripts: `e2e/scripts/check-data-flow.mjs`, parity captures
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen, [I-41](I-41-members-lifecycle-deactivate-reactivate-transfer-o.md) Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell
* Migration: `v2_data_lifecycle` (ExportJob, WorkspaceDeletion, OrgSettings retention fields, ScheduledJobRun purge entries)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-230 | POST | `{O}/exports` | `data.export` (OA) | T, +canary (no secrets in the archive), round trip |
| API-231 | GET | `{O}/exports` | `data.export` (OA) | T |
| API-232 | GET | `{O}/exports/{export_id}` | `data.export` (OA) | T |
| API-233 | GET | `{O}/exports/{export_id}/download` | `data.export` (OA, the requester only) | T (another admin gets 404) |
| API-171 | GET | `{O}/settings/retention` | `data.delete_workspace` (OA, owner) | T |
| API-172 | PUT | `{O}/settings/retention` | `data.delete_workspace` (OA, owner) | T |
| API-189 | POST | `{O}/workspace/delete` | `data.delete_workspace` (OA, owner) | T, soft delete hides the org from every member |
| API-190 | POST | `/orgs/restore` | Signed in (owner, with the restore token from the confirmation) | T (no org id in the path), single use |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-29 | Data: export, retention, delete workspace | `/o/{org}/settings/data` | OA (`data.export`, `data.delete_workspace` for owner) | default (export history, retention fields, danger zone), export queued, export ready (download link, 24 hour expiry shown), export rate limited, delete confirm dialog (type the slug, password, code), deletion pending (30 day countdown), loading, error, denied | ``settings-data`` |
| SCR-75 | Restore workspace | `/restore-workspace` | the owner, signed in, with the token | default (name, purge date, Restore), restored, link invalid or used, error | ``restore-workspace`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-data``, ``restore-workspace``.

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
* Archive contains no secret (canary); counts equal the database; round trip of CSV bugs through the import of I-53; delete hides the org from every member; restore token replay fails.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Destructive: the purge after 30 days must be a separate command that tests cover with time travel; never run it in the demo or on the dev data by default.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-54 (Data area: workspace export, retention and delete workspace with restore). Issue file: docs/issues/I-54-data-area-workspace-export-retention-and-delete-wo.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-016, D-018, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-125, REQ-126, REQ-213; API-230, API-231, API-232, API-233, API-171, API-172, API-189, API-190; SCR-29, SCR-75.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
