# I-60 Stage 10: Exploratory sessions with charter, timer, notes and bugs raised

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

QA roles run time boxed exploratory sessions with a charter, a timer that survives a reload, timestamped notes with screenshots and bugs raised from the session (REQ-155).

Requirements closed by this issue (1): REQ-155

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-155 | Exploratory sessions with charter, timer, notes, screenshots and bugs raised. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-155:** A session has a charter (goal, area, time box), a start, pause and stop timer that survives a reload (server stored times), timestamped notes, screenshots with annotation (REQ-157) and bugs raised from the session (linked, prefilled with the charter and notes); ends with a summary a QA Lead can read; QA roles create and run sessions, all roles read; session data is included in release reports.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-003

## Scope and exclusions

* API-295 to API-302 and API-309 (note attachments): create, read with `elapsed_seconds`, edit charter, timer actions start, pause, resume and stop (409 `timer_state_invalid`, 409 `session_completed`), notes, complete with a summary, bug draft prefilled with the charter and notes (the bug is linked when API-061 saves it with `source_session_id`).
* Server stored times: elapsed is computed on read; the runner shows an over time box warning as text.
* Screens SCR-63 (list) and SCR-64 (runner: planned, running, paused, over time box, completed).

## Module ownership and dependencies

* Backend: `backend/app/modules/testing/exploratory` (session, timer state machine, notes, bug draft)
* Frontend: `frontend/src/modules/testing/exploratory` (list and runner)
* E2E and scripts: `e2e/scripts/check-exploratory-flow.mjs`, `capture-exploratory-parity.mjs`
* Depends on: [I-59](I-59-screenshot-annotation-editor-arrow-box-text-and-bl.md) Screenshot annotation editor: arrow, box, text and blur on bugs and comments
* Migration: `v2_exploratory` (ExploratorySession with server stored timer segments, ExploratoryNote, ExploratorySessionBug)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-295 | GET | `{O}/exploratory-sessions` | `exploratory.read` (all) | T |
| API-296 | POST | `{O}/exploratory-sessions` | `exploratory.manage` (OA, QL, QE) | T |
| API-297 | GET | `{O}/exploratory-sessions/{session_id}` | `exploratory.read` (all) | T |
| API-298 | PATCH | `{O}/exploratory-sessions/{session_id}` | `exploratory.manage` (OA, QL, QE) | T |
| API-299 | POST | `{O}/exploratory-sessions/{session_id}/timer` | `exploratory.manage` (OA, QL, QE) | T, survives a reload |
| API-300 | POST | `{O}/exploratory-sessions/{session_id}/notes` | `exploratory.manage` (OA, QL, QE) | T |
| API-301 | POST | `{O}/exploratory-sessions/{session_id}/complete` | `exploratory.manage` (OA, QL, QE) | T |
| API-302 | GET | `{O}/exploratory-sessions/{session_id}/bug-draft` | `bug.create` (OA, QL, QE, DEV) and `exploratory.read` | T |
| API-309 | POST | `{O}/exploratory-sessions/{session_id}/notes/{note_id}/attachments` | `attachment.upload` and `exploratory.manage` | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-63 | Exploratory sessions | `/o/{org}/exploratory` | all read (`exploratory.read`); create OA, QL, QE | default (charter, status, elapsed, bugs raised), empty, create dialog (goal, area, time box), loading, error | ``exploratory`` |
| SCR-64 | Exploratory session runner | `/o/{org}/exploratory/{id}` | read all; run OA, QL, QE | planned, running (timer, notes box, add screenshot, raise bug), paused, over time box (text warning), completed with summary (read only), loading, error, reload keeps the timer (server times) | ``exploratory-session`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``exploratory``, ``exploratory-session``.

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
* Timer survives a reload (flow); timer state machine boundaries; a Viewer reads but cannot run; bug raised from the session carries the link.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Never trust the browser clock: all durations come from server timestamps.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-60 (Exploratory sessions with charter, timer, notes and bugs raised). Issue file: docs/issues/I-60-exploratory-sessions-with-charter-timer-notes-and.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-003 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-155; API-295, API-296, API-297, API-298, API-299, API-300, API-301, API-302, API-309; SCR-63, SCR-64.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
