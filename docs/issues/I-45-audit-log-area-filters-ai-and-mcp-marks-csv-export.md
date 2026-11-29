# I-45 Stage 9: Audit log area: filters, AI and MCP marks, CSV export

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Org Admins filter the audit log by actor, action, entity type, AI assisted, via MCP or API key and a date range (all in the URL), and export the filtered rows to CSV (REQ-111, REQ-112).

Requirements closed by this issue (2): REQ-111, REQ-112

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-111 | The audit log has filters. | Must | API, E2E | feature |
| REQ-112 | The audit log exports to CSV. | Should | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-111:** Filter by actor, action, entity type, AI assisted, via MCP or API key, and a date range; filters combine and are in the URL; `GET /audit` accepts them and stays paged; other roles get 403; an empty result shows a helpful state; p95 under 300 ms on 50,000 events.
* **REQ-112:** `GET /audit/export` returns the filtered rows as CSV (UTF 8, header row, ISO 8601 times, no secrets), capped at 50,000 rows with a "truncated" header when cut; cells starting with `=`, `+`, `-` or `@` are prefixed with `'` against formula injection; other roles get 403; the export itself is audited.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-018

## Scope and exclusions

* API-150 change: filters `ai_assisted`, `source`, `from`, `to`, `q`; event fields `source`, `ai_assisted`, `api_key_prefix`, `tool_name`; p95 300 ms at 50,000 events (add an index and measure at `large-20k` plus a 50,000 event fixture).
* API-191 export: UTF 8 CSV, header, ISO 8601, at most 50,000 rows with `X-Truncated: true`, cells starting with `=`, `+`, `-` or `@` prefixed with `'`; the export is itself audited.
* Audit screen (SCR-34) with the empty and truncated states; the old Audit tab redirects here.

## Module ownership and dependencies

* Backend: `backend/app/modules/audit` (filters, export stream, formula prefix helper)
* Frontend: `frontend/src/modules/settings/audit` (filter bar, table, sheet filters at 390 px)
* E2E and scripts: `e2e/scripts/check-settings-flow.mjs`, `measure-api-latency.mjs`, parity capture
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen
* Migration: `v2_audit_indexes` (indexes for the new filter columns; the columns exist from I-32)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-191 | GET | `{O}/audit-events/export` | `audit.export` (OA) | T, +perf, formula injection cases, the export is itself audited |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-34 | Audit log | `/o/{org}/settings/audit` | OA (`audit.read`, `audit.export`) | default (filters actor, action, entity, AI assisted, via MCP or API key, dates, all in the URL), empty (helpful), exporting, truncated notice, loading, error, denied | ``settings-audit`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-audit``.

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
* Formula injection cases; filters combine; other roles 403; performance target met.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `audit_50k` fixture generated in the seed CLI
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* CSV for large ranges must stream, not build in memory.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-45 (Audit log area: filters, AI and MCP marks, CSV export). Issue file: docs/issues/I-45-audit-log-area-filters-ai-and-mcp-marks-csv-export.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-018 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-111, REQ-112; API-191; SCR-34.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
