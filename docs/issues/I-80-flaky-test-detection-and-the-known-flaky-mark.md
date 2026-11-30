# I-80 Stage 11A: Flaky test detection and the known flaky mark

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Detect flaky tests from automated and manual runs, show the history, and let people mark a case known flaky so it is excluded from readiness failures but still listed in report risks (REQ-173).

Requirements closed by this issue (1): REQ-173

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-173 | Flaky tests are detected. | Should | UNIT, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-173:** A case is flaky when it both passes and fails on the same commit, or alternates results at least 3 times over its last 10 runs; the case page and the dashboard (REQ-146) show the flag and history; a person can mark a case "known flaky" (audited) and it is excluded from readiness failures but listed in report risks; tested with fixtures of both patterns.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099

## Scope and exclusions

* API-322 (flag, flip count, last 10 results as text, known flaky) and API-323 (known flaky with a reason of at least 10 characters, audited, recording who marked it and when). QA Engineers, QA Leads and Org Admins may mark a case known flaky; only QA Leads and Org Admins may clear the mark (403 for a QA Engineer), D-111 and D-113.
* SCR-71 shows "Marked flaky by <name>" with the reason and a Clear button visible to QA Leads and Org Admins only.
* Readiness (I-50 rules) ignores known flaky failures; the report risks (I-64) list them.
* Screen SCR-71: hidden state under 3 completed runs with the reason, mark dialog, empty state.

## Module ownership and dependencies

* Backend: `backend/app/modules/testing/flaky` (detector: pass and fail on the same commit, or at least 3 alternations over the last 10 runs; re evaluation on run completion, API-104 change), dashboard flaky widget extended to automated results
* Frontend: Flaky tests screen (SCR-71), flag and history on the case page (SCR-13)
* E2E and scripts: `e2e/scripts/check-flaky-flow.mjs`, parity capture
* Depends on: [I-79](I-79-ci-results-import-junit-xml-and-playwright-json-au.md) CI results import: JUnit XML and Playwright JSON, automated runs, unmatched tests, GitHub Actions step and CI skip for docs
* Migration: `v2_flaky_state` (CaseFlakyState)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-322 | GET | `{O}/test-cases/{case_id}/flaky` | `test.read` (all) | T, fixtures of both flaky patterns |
| API-323 | PUT | `{O}/test-cases/{case_id}/known-flaky` | `case.manage` (OA, QL, QE); clearing the mark (`known_flaky: false`) needs OA or QL (403 for QE) | T (QE can mark and cannot clear; QL and OA can both; marker recorded), excluded from readiness failures, listed in report risks |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-71 | Flaky tests | `/o/{org}/tests/flaky` | all (`dashboard.read`) | default (case, flip count, last 10 results as text and marks, known flaky), hidden (fewer than 3 completed runs, with the reason), empty, mark known flaky dialog (reason; OA, QL and QE can mark, API-323), "Marked flaky by <name>" with the reason and a Clear button for QL and OA only (D-111, D-113), loading, error | ``flaky`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``flaky``.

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
* Fixtures of both patterns (same commit pass and fail, alternating); known flaky excluded from the readiness failure count and present in the report risk list; a QA Engineer marks (200) and cannot clear (403), a QA Lead and an Org Admin can clear, a Developer and a Viewer cannot mark; the marker name and time are returned and audited; cross tenant 404.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* False positives annoy users: keep the definition exactly as REQ-173 and show the evidence next to the flag.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-80 (Flaky test detection and the known flaky mark). Issue file: docs/issues/I-80-flaky-test-detection-and-the-known-flaky-mark.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-173; API-322, API-323; SCR-71.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
