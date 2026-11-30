# I-79 Stage 11A: CI results import: JUnit XML and Playwright JSON, automated runs, unmatched tests, GitHub Actions step and CI skip for docs

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Accept CI results with a `ci:write` key, create completed automated runs that sit next to manual runs, list unmatched tests, ship the ready GitHub Actions step, and make heavy CI jobs skip on docs only changes (REQ-171, REQ-172, REQ-174, REQ-182).

Requirements closed by this issue (4): REQ-171, REQ-172, REQ-174, REQ-182

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-171 | An authenticated CI results endpoint accepts JUnit XML and Playwright JSON. | Must | API, UNIT | feature |
| REQ-172 | Automated runs show next to manual runs. | Must | API, E2E | feature |
| REQ-174 | A ready GitHub Actions step and docs. | Should | UNIT, MAN | process or design requirement, evidence from this issue |
| REQ-182 | Heavy CI jobs skip on docs only changes (BL-040). | Should | MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-171:** `POST /ci/results` with an API key scoped `ci:write` accepts JUnit XML or Playwright JSON up to 10 MB with project, run name, commit and branch; XML is parsed with external entities and DTDs disabled; malformed input returns 422 `ci_payload_invalid` with the first problem; other keys, scopes or orgs are refused (401, 403 `api_key_scope_denied`, 404); idempotent on a client given run id.
* **REQ-172:** An import creates a completed run marked `automated` linked to suites and cases by case id or by name (unmatched tests are listed and optionally created as cases by an Org Admin or QA Lead action); automated and manual runs share lists, filters, dashboards and reports with a type badge in text; results keep duration and error message text; failed automated results can raise a bug prefilled like REQ-034.
* **REQ-174:** The repo ships a copyable workflow snippet or composite action that uploads JUnit or Playwright output with the key from a secret; the guide article (REQ-160) explains it; a test posts the example payload to the endpoint and passes; no secret in the snippet.
* **REQ-182:** Changed files check in the workflow with job level `if` conditions: layout shards, flow jobs, parity and Newman skip when only `docs/` or `*.md` changed, while backend, frontend, OpenAPI and secret scan always run and skipped jobs still report as skipped so branch protection is not blocked; a test pull request with a docs only change and one with a code change proves both.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-082, BL-040

## Scope and exclusions

* API-319: JUnit XML or Playwright JSON up to 10 MB with project, run name, commit, branch and run id; 422 `ci_payload_invalid` with the first problem; other keys, scopes or orgs refused (401, 403 `api_key_scope_denied`, 404); 2,000 results in 5 seconds (REQ-211).
* Automated runs share lists, filters, dashboards and reports with a text badge; results keep duration and error text; failed automated results can raise a bug prefilled like REQ-034 (API-106 works for them); API-320 and API-321 list unmatched tests and create cases (OA, QL).
* REQ-174: a copyable workflow snippet or composite action and the guide article text; a test posts the example payload and passes; no secret in the snippet.
* REQ-182 (BL-040): workflow `if` conditions skip layout shards, flow jobs, parity and Newman when only `docs/` or `*.md` changed, while backend, frontend, OpenAPI and secret scan always run; skipped jobs still report so branch protection does not block; prove it with one docs only and one code change pull request.

## Module ownership and dependencies

* Backend: `backend/app/modules/testing/ci` (parsers with XML external entities and DTDs disabled, matching by case id then name, idempotent on `external_run_id`)
* Frontend: runs list type badge in text, commit and branch (SCR-14), unmatched tests panel (SCR-70), CI card with the workflow snippet and copy button (SCR-41)
* E2E and scripts: `postman/fixtures/ci/` (JUnit, Playwright, malicious XML), `e2e/scripts/check-ci-flow.mjs`, `examples/github-actions/qa-pilot-upload.yml` (snippet, no secret), `.github/workflows/ci.yml` (BL-040)
* Depends on: [I-73](I-73-scoped-api-keys-create-rotate-revoke-scope-enforce.md) Scoped API keys: create, rotate, revoke, scope enforcement and last used
* Migration: `v2_automated_runs` (TestRun.run_type, commit_sha, branch, AutomatedRunMeta, TestRunResult duration_ms, error_message, matched_by, CiUnmatchedTest)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-319 | POST | `{O}/ci/results` | `ci.import` (OA, QL, QE, DEV), key (`ci:write`) | T, +seed:ci_fixtures (JUnit and Playwright samples), XML entity and DTD attack fixtures, +perf (2,000 results in 5 s), +rate |
| API-320 | GET | `{O}/test-runs/{run_id}/unmatched` | `test.read` (all) | T |
| API-321 | POST | `{O}/test-runs/{run_id}/unmatched/create-cases` | `data.import` (OA, QL) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-70 | Unmatched tests | panel on `/o/{org}/runs/{id}` for an automated run | read all; create cases OA, QL (`data.import`) | default (name, class, status, error), none unmatched (empty), choose suite and create, created, loading, error | ``unmatched-tests`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``unmatched-tests``.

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
* XML bomb and entity fixtures refused; idempotent repeat returns 200 with the same run; unmatched tests listed; CI skip proven on two pull requests (recorded in the review).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `ci_fixtures`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The CI skip change affects the pipeline itself: keep required checks reporting (skipped is acceptable), and test on a branch before main.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-79 (CI results import: JUnit XML and Playwright JSON, automated runs, unmatched tests, GitHub Actions step and CI skip for docs). Issue file: docs/issues/I-79-ci-results-import-junit-xml-and-playwright-json-au.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-082, BL-040 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-171, REQ-172, REQ-174, REQ-182; API-319, API-320, API-321; SCR-70.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
