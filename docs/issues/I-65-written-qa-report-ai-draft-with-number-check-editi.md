# I-65 Stage 10: Written QA report: AI draft with number check, editing, approval and versions

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

AI drafts the narrative around the snapshot, a person edits and approves it, and every approval keeps an immutable version (REQ-135, REQ-136, REQ-137).

Requirements closed by this issue (3): REQ-135, REQ-136, REQ-137

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-135 | AI drafts the narrative and degrades gracefully. | Must | UNIT, API | feature |
| REQ-136 | A person edits and approves the report. | Must | API, E2E | feature |
| REQ-137 | Report versions are kept. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-135:** The draft uses feature `report` (switch and limit in REQ-093) and returns why, inputs used and confidence (REQ-085); on provider failure, invalid output or AI off, the report is still created with the template sections, real data and an empty narrative the person can write; the usage row records the result.
* **REQ-136:** Narrative fields are editable text; "Approve" (QA Lead, Org Admin) moves draft to approved and stamps approver and time; the PDF, share link and scheduled delivery work only for approved reports (409 `report_not_approved`); editing an approved report creates a new draft version; audited.
* **REQ-137:** Each approval stores an immutable version (full snapshot and narrative); a version list shows number, approver and time and opens any version read only; a share link points at a chosen version; versions are never edited or deleted except with the report's project (soft delete, D-016).

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-085

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-097, D-098, D-105

## Scope and exclusions

* API-260 draft narrative (feature `report`, switch and limit from I-34): the model receives the snapshot as data and writes narrative only; a validator extracts every number and record reference from the narrative and rejects the draft when one is not in the snapshot, falling back to the template narrative; why, inputs used and confidence shown (I-35 component).
* On provider failure, invalid output or AI off the report still exists with template sections and an empty narrative to write.
* API-259 edit (409 `report_approved`), API-262 approve (new immutable ReportVersion, approver and time), API-263 new draft from an approved report, API-264 soft delete of drafts, API-265 and API-266 versions read only.
* Screens: report view and editor (SCR-53: draft with seven sections editable and the verdict override, approved read only, number rejected state, AI draft failed state) and versions (SCR-54).
* Add the report text surface to the injection corpus (REQ-210).

## Module ownership and dependencies

* Backend: `backend/app/modules/qareports` (narrative drafting, validator, approval, versions, new draft), `backend/app/modules/ai` (feature `report`)
* Frontend: `frontend/src/modules/qareports` (viewer and editor SCR-53, versions SCR-54)
* E2E and scripts: `e2e/scripts/check-qa-reports-flow.mjs` (extend), parity captures
* Depends on: [I-64](I-64-written-qa-report-data-snapshot-template-narrative.md) Written QA report: data snapshot, template narrative, verdict, list and create
* Migration: None (tables from I-64; ReportVersion rows written at approval)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-259 | PATCH | `{O}/qa-reports/{report_id}` | `report.edit_draft` (OA, QL, QE own run reports) | T, +inj |
| API-260 | POST | `{O}/qa-reports/{report_id}/draft-narrative` | `ai.report_draft` (OA, QL, QE run reports) | T, +inj, number validator tests, mock fallback |
| API-262 | POST | `{O}/qa-reports/{report_id}/approve` | `report.approve` (OA, QL) | T |
| API-263 | POST | `{O}/qa-reports/{report_id}/new-draft` | `report.edit_draft` (OA, QL, QE own run reports) | T |
| API-264 | DELETE | `{O}/qa-reports/{report_id}` | `report.edit_draft` (OA, QL, QE own run reports) | T |
| API-265 | GET | `{O}/qa-reports/{report_id}/versions` | `report.read` (all) | T |
| API-266 | GET | `{O}/qa-reports/{report_id}/versions/{version_no}` | `report.read` (all) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-53 | Written report view and editor | `/o/{org}/qa-reports/{id}` | all read approved; edit for `report.edit_draft` | draft (seven sections editable, verdict with reason and override, AI suggestion with why and confidence), approved (read only, Approve done, PDF, Share, New draft), shared (link count), AI draft failed (template narrative), number rejected (validator fell back), loading, error, denied (a draft for a role that cannot see it) | ``qa-report`` |
| SCR-54 | Report versions | `/o/{org}/qa-reports/{id}/versions` | all (`report.read`) | default (number, approver, time, verdict), version read only, loading, error | ``report-versions`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``qa-report``, ``report-versions``.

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
* Validator rejects an invented number, an invented bug id and a number in words only if it differs from the snapshot; mock model fixtures for each failure; versions are immutable; only approved reports reach PDF and share (409 `report_not_approved`).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Numbers written as words or with units are easy to miss; keep the validator strict and fall back to the template rather than guess.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-65 (Written QA report: AI draft with number check, editing, approval and versions). Issue file: docs/issues/I-65-written-qa-report-ai-draft-with-number-check-editi.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-097, D-098, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-135, REQ-136, REQ-137; API-259, API-260, API-262, API-263, API-264, API-265, API-266; SCR-53, SCR-54.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
