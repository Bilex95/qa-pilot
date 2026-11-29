# I-50 Stage 9: SLA hours, readiness thresholds and auto reopen rules

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

QA Leads set hours to fix per severity, the release readiness thresholds, and the optional auto reopen rule per project (REQ-119, REQ-120, REQ-121).

Requirements closed by this issue (3): REQ-119, REQ-120, REQ-121

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-119 | SLA hours per severity. | Should | API, UNIT | feature |
| REQ-120 | Release readiness thresholds are configurable. | Should | API, UNIT | feature |
| REQ-121 | Auto reopen rules. | Could | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-119:** The SLA table (hours to fix per severity) is stored per org with the v1 values as defaults; changing it recalculates breach flags on read, not in history; values 1 to 2,000 hours, 422 otherwise; the dashboard, list, bug page and notifications use it; audited.
* **REQ-120:** The readiness rules (open critical and high counts, minimum pass rate, blocking statuses) are stored per org with the D-014 values as defaults; the readiness endpoint and the report verdict (REQ-133) use them; a test changes a threshold and sees the verdict change.
* **REQ-121:** A rule "reopen a Resolved bug when a linked test fails in a completed run" can be switched on per project; when it fires, the bug moves by the allowed transition, a comment records the run result link, and the activity shows "reopened automatically"; the actor is the system and audited; off by default.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-014, D-019, D-105

## Scope and exclusions

* API-209 to API-212 with the v1 values as defaults; breach flags recalculate on read, not in history; readiness (API-112, API-115 changes) returns `rules_used` and `verdict_hint`; a test changes a threshold and sees the verdict change.
* API-213, API-214: per project auto reopen, off by default; a completed run with a failed linked case reopens a Resolved bug by the allowed transition, writes a comment with the run link, activity "reopened automatically", actor system, audited.
* SLAs and quality rules screen (SCR-38) with range errors.

## Module ownership and dependencies

* Backend: `backend/app/modules/dashboard` and `releases` (read the rules), `backend/app/modules/bugs` (SLA calculation on read), `backend/app/modules/testing` (auto reopen on run completion, API-104 change)
* Frontend: `frontend/src/modules/settings/quality`
* E2E and scripts: `e2e/scripts/check-quality-flow.mjs`, `capture-quality-parity.mjs`
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen, [I-46](I-46-workflow-bug-statuses-and-allowed-transitions-as-d.md) Workflow: bug statuses and allowed transitions as data
* Migration: `v2_sla_quality_rules` (SlaRule, QualityRules, AutoReopenRule; BugActivity kind `auto_reopened`)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-209 | GET | `{O}/sla-rules` | `bug.read` (all) | T |
| API-210 | PUT | `{O}/sla-rules` | `settings.sla.manage` (OA, QL) | T, breach flags recalculated on read |
| API-211 | GET | `{O}/quality-rules` | `release.read` (all) | T |
| API-212 | PUT | `{O}/quality-rules` | `settings.sla.manage` (OA, QL) | T, a changed threshold changes the verdict |
| API-213 | GET | `{O}/projects/{project_id}/auto-reopen` | `settings.sla.manage` (OA, QL) | T |
| API-214 | PUT | `{O}/projects/{project_id}/auto-reopen` | `settings.sla.manage` (OA, QL) | T, fires on a completed run with a failed linked case |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-38 | SLAs and quality rules | `/o/{org}/settings/quality` | OA, QL (`settings.sla.manage`) | default (hours per severity, readiness thresholds, auto reopen per project), saving, error (range), loading, denied | ``settings-quality`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-quality``.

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
* Threshold boundary tests; auto reopen fires once and respects the workflow (a bug whose transition is not allowed is left alone with a note).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Readiness numbers feed the report verdict (I-64); keep the rules in one module both call.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-50 (SLA hours, readiness thresholds and auto reopen rules). Issue file: docs/issues/I-50-sla-hours-readiness-thresholds-and-auto-reopen-rul.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-014, D-019, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-119, REQ-120, REQ-121; API-209, API-210, API-211, API-212, API-213, API-214; SCR-38.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
