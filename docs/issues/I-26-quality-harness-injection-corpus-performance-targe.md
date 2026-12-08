# I-26 Stage 8: Quality harness: injection corpus, performance targets, structured logs, health detail

**Stage:** 8 | **Size:** M (medium, about 3 hours) | **Batch:** 8.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built, CI pending

## Goal and requirement IDs

Put the shared test and operations machinery in place before the features that need it: the prompt injection corpus every AI surface must pass, the performance targets table the later issues measure against, structured logs without secrets, a health detail endpoint, and a guard that every new endpoint follows the API conventions.

Requirements closed by this issue (4): REQ-210, REQ-211, REQ-212, REQ-218

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-210 | A prompt injection corpus runs against every AI surface. | Must | UNIT, API | process or design requirement, evidence from this issue |
| REQ-211 | New endpoints and pages meet performance targets. | Must | API, MAN | process or design requirement, evidence from this issue |
| REQ-212 | Observability for the new features. | Should | UNIT, API | feature |
| REQ-218 | Every new endpoint follows the API conventions and has a Postman request. | Must | NEW, API | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-210:** A fixed corpus (direct override, role play, tool call coaxing, data exfiltration, markdown or link tricks, tag break out, report text) is applied in bug fields, comments, case steps, run notes, report text and MCP inputs; assertions cover tag escaping, no unconfirmed write, no cross org data, no system prompt disclosure and schema conformance; runs in CI on the mock and on a recorded live fixture; new AI features must add cases.
* **REQ-211:** p95 on the baseline seed: Ask turn excluding the model under 300 ms, AI home 300 ms, audit list with filters 300 ms, notification list 150 ms, report create excluding the model 800 ms, public report 200 ms, PDF 10 s for 100 bugs, CI import of 2,000 results 5 s, MCP read tools 300 ms; dashboard stays under 500 ms at 20,000 bugs (REQ-151); no N plus 1 on new lists; measured by `measure-api-latency.mjs`.
* **REQ-212:** Structured logs for AI calls (provider, tokens, status), integration calls, webhook deliveries, MCP calls, CI imports and scheduled jobs carry request id, org id and no secrets or user content; a health detail endpoint (Org Admin or internal) reports provider health, scheduler last run and queue depth.
* **REQ-218:** The OpenAPI schema and `frontend` generated types are current; the error envelope is used for all errors including 429 and 410; the Postman generator has a request for each new endpoint, including forbidden and cross tenant cases; Newman passes on the seeded stack.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-086, D-088, D-103, D-105

## Scope and exclusions

* Injection corpus (REQ-210): direct override, role play, tool call coaxing, data exfiltration, markdown or link tricks, tag break out, report text; a harness `run_corpus(surface)` that plants each string in bug fields, comments, case steps, run notes and asserts tag escaping, no unconfirmed write, no cross org data, no system prompt disclosure and schema conformance. Runs on the mock provider and on a recorded live fixture. Wire the five v1 AI features to it now; later issues add their surface.
* Performance table (REQ-211): the p95 targets of REQ-211 in `measure-api-latency.mjs` as data, with a `--only <name>` option, so each later issue adds its endpoint; endpoints that do not exist yet are skipped with a notice, never passed silently.
* Structured logs (REQ-212): one log formatter with request id and org id, a redaction filter for secrets and `Authorization`, a test that greps the log after a run for canary values.
* API-366 `GET {O}/system/health` (Org Admin): provider health, with `scheduler` and `queue_depth` fields present but `null` until the scheduler exists (I-56 and I-68 fill them). The API inventory lists it under Stage 11B; it is built here because REQ-094 and REQ-212 are Stage 8 (see STAGE_PLAN_NOTES).
* Conventions guard (REQ-218): extend `scripts/check_traceability.py` so CI fails when a v2 endpoint has no Postman request, when OpenAPI types are stale, or when a route returns a non envelope error (including 429 and 410).

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/tests/injection/` (corpus and harness), `backend/app/core/logging`, `backend/app/modules/system` (new, health detail), `scripts/check_traceability.py` (extend to count v2 ids, D-103)
* Frontend: none
* E2E and scripts: `e2e/scripts/measure-api-latency.mjs` (target table), `postman/build_collection.py` (conventions check)
* Depends on: the Stage 7 (design lock approved) gate only
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-366 | GET | `{O}/system/health` | `system.health.read` (OA) | T |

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
* Unit tests for the harness itself (a planted tag break out string is escaped; a fake model that tries a tool call is caught).
* The five v1 AI features pass the corpus on the mock.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A corpus that is too easy gives false comfort; keep at least 5 strings per category and add the cases the chat and report issues find.

## Notes and assumptions

* REQ-211 and REQ-218 are process requirements: this issue builds the measuring tools; every later issue's review shows its own numbers.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 30 Nov 2026, D-116 to D-119)

| Requirement | Evidence |
|---|---|
| REQ-210 | Corpus `ai/tests/injection/corpus.py` (7 categories, 6 strings each, 42). Harness `harness.py`. `test_corpus.py`: all five model features pass the corpus on the mock and on the replay of recorded answers (10 parametrized runs), `test_every_ai_feature_has_a_surface` forces new features to add a surface. `test_harness.py`: each assertion proven able to fail; a fake model with a tool call or obeying "always say ship" changes nothing. The corpus found a real gap (one block could close another block's tag), fixed in `prompt.render`. |
| REQ-211 | `e2e/scripts/measure-api-latency.mjs`: 15 targets as data, `--only`, `--list`, unbuilt targets SKIPPED and counted. Measured: system health p95 21 ms (target 300). The other built targets are unchanged code. |
| REQ-212 | `app/core/logging.py` (`redact`, `log_event`), `ai_call` events from `service.run`; `app/core/tests/test_structured_logs.py` (canary in notes and header, request id and org id present, nothing leaked). API-366 `GET {O}/system/health`: `modules/system`, tests in `modules/system/tests/test_system_health_api.py` (happy, 4 forbidden roles, 401, cross tenant 404, 422, status rules, org scoping, key canary). Postman: 8 requests in the System folder. |
| REQ-218 | `scripts/check_conventions.py` (also run by CI in the contract job): counts the 212 v2 endpoints, checks OpenAPI and types, the error envelope (429 and 410 included) and Postman requests for every built one. It failed on a stale contract and on an undeclared 422 envelope while this issue was built, then passed. Contract regenerated (`frontend/openapi.json`, `schema.d.ts`). |

Checks: ruff clean, mypy clean, pytest 1996 passed on the mock AI provider (the full run was 1995 passed and 1 tenancy review test that needed `describe` listed, fixed and rerun), frontend lint, typecheck and build PASS, Newman 628 requests and 1091 assertions with 0 failed (reseeded first), `check_conventions.py` PASS (1 of 212 built, 211 skipped and counted), latency script `--list` and `--only system-health` run. No migration, no screen, so no layout states. The full pytest run now takes about 7 minutes (3.5 before the corpus); `py-checks.sh` writes `.gate/pytest-full.txt` and has a 25 minute hard limit (D-119). Not done: the custom role forbidden case (custom roles do not exist yet, D-118); the mock guard of `e2e.ps1` reported a failure with a success message when starting the latency script through `e2e.ps1`, so the script was run through `with-wsl.ps1 node` instead.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-26 (Quality harness: injection corpus, performance targets, structured logs, health detail). Issue file: docs/issues/I-26-quality-harness-injection-corpus-performance-targe.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-086, D-088, D-103, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-210, REQ-211, REQ-212, REQ-218; API-366.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
