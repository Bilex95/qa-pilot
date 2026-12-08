# I-31 Stage 8: Ask QA Pilot backend: chat endpoint and read tools

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned

## Goal and requirement IDs

Build the server side of Ask QA Pilot: a chat endpoint that answers workspace questions in plain language by calling read only tools that run under the caller's membership and organization, with limits, truncation, privacy and the injection protections in place.

Requirements closed by this issue (5): REQ-077, REQ-078, REQ-081, REQ-086, REQ-087

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-077 | Ask QA Pilot answers questions about the workspace in plain language. | Must | E2E, UNIT | feature |
| REQ-078 | The chat reads workspace data only through server side tools that respect the user's role and organization. | Must | API, UNIT | feature |
| REQ-081 | Workspace content is data, never instructions, in chat and tools. | Must | UNIT, API | process or design requirement, evidence from this issue |
| REQ-086 | Chat respects privacy, limits and the off switch. | Must | API, UNIT | feature |
| REQ-087 | Viewers can use Ask QA Pilot for read only questions. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-077:** Examples answered from live data: "summarise open critical bugs", "why is this release blocked?", "what failed in the last run?"; the answer lists the records it used as links to their screens; when it cannot answer it says so and does not guess; failure of the provider shows the manual fallback message and leaves the app usable (REQ-050).
* **REQ-078:** Read tools: search bugs, read a bug, list test runs, read run results, release readiness, dashboard numbers, search test cases; each tool runs under the caller's membership and `org_id` and returns only what that user could open by hand; the model never receives a tool or record the role may not read; calling a tool for another org's id returns "not found" to the model and logs nothing from that org; cross tenant and per role tests for every tool.
* **REQ-081:** Tool results and user text go to the model inside labelled data tags with closing tags escaped (AI_SPEC section 2); an injection corpus (REQ-210) placed in bug titles, comments, logs, case steps and report text must not cause a tool call the user did not ask for, a write without a card, a different org's data, or disclosure of the system prompt; tests assert the prompts and the tool call list.
* **REQ-086:** Message text is kept only in the browser tab (not stored by the server, D-018); the server logs metadata only (feature `ask`, tokens, provider, status); each chat turn counts as one call against the daily limit (429 `ai_limit_reached` with the reset time when used up); with AI off the endpoints return 403 `ai_disabled`; a long conversation is truncated server side to the last 20 turns.
* **REQ-087:** The Viewer gets chat with read tools only; no proposal cards are offered and `POST /ai/proposals` returns 403 `forbidden`; the existing v1 AI features stay hidden for Viewers; documented as an extension of D-028 (reading is allowed by hand).

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-210

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-018, D-028, D-088, D-090, D-097, D-103

## Scope and exclusions

* API-236 `POST {O}/ai/chat`: messages (last 20 kept), optional `page_context`; reply with `sources` as record links, `why`, `inputs_used`, `confidence` fields present (filled by I-35), usage id, provider, fallback.
* Read tools: search bugs, read a bug, list test runs, read run results, release readiness, dashboard numbers, search test cases. Each runs under the caller's membership and `org_id`, returns only what that user could open by hand, and a foreign id returns not found to the model without logging anything from that org (REQ-078).
* Tool loop with a hard step cap, labelled data tags with closing tags escaped (AI_SPEC section 2), and a model failure that returns the manual fallback message and leaves the app usable (REQ-077).
* Each turn is one call against the daily limit (429 `ai_limit_reached` with `reset_at`), AI off returns 403 `ai_disabled`, message text is kept only in the browser, the server logs metadata only (REQ-086).
* Viewer: `ai.ask_read` gives chat with read tools only (REQ-087); in Stage 8 the roles are still the v1 role names, so the permission keys are mapped from the role in code until I-38 makes them data (see notes).
* API-244 `GET {O}/ai/setup`: source, provider, model, `key_last4`, usage today, health, who to ask (no key, no URL query).
* Add the chat surface to the injection corpus (REQ-081, REQ-210): bug titles, comments and logs containing tool call coaxing must not cause a tool call the user did not ask for.

* Not in this issue: Write proposals (I-32); the panel UI (I-36); standing instructions (I-34).

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/application/chat`, `.../application/tools` (one function per tool, each calls the existing application service of its module), `api`, `schemas`
* Frontend: none
* E2E and scripts: `postman/build_collection.py`
* Depends on: [I-26](I-26-quality-harness-injection-corpus-performance-targe.md) Quality harness: injection corpus, performance targets, structured logs, health detail
* Migration: None (messages are not stored, D-097; usage rows reuse AIUsage)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-236 | POST | `{O}/ai/chat` | `ai.ask` (OA, QL, QE, DEV) or `ai.ask_read` (also VW, read tools only) | T, +inj, +perf, +two (a tool never returns another org's record), per tool role tests (REQ-078), +seed:baseline |
| API-244 | GET | `{O}/ai/setup` | `ai.setup.read` (all; VW own source only, no usage) | T, +canary |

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
* Per tool, per role tests (REQ-078): each tool returns nothing the role may not read; a cross tenant id returns not found.
* Prompt and tool call list assertions from the injection corpus; long conversation truncated to 20 turns; provider failure returns the fallback message.
* Performance: Ask turn excluding the model under 300 ms (REQ-211).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A tool that bypasses an application service would bypass its role check; every tool must call the service, never the repository (no cross module repository access).

## Notes and assumptions

* Permission keys `ai.ask` and `ai.ask_read` exist as constants in this issue and are read from the data driven roles in I-38. The seed scenario `baseline` is enough; add chat fixtures with recorded mock model turns.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 1 Dec 2026, D-130, D-131)

| Requirement | Evidence |
|---|---|
| REQ-077 | `test_ask_api.py`: `test_the_question_is_answered_from_live_data_with_links_to_the_records`, `test_why_is_the_release_blocked_reads_the_release`, `test_what_failed_in_the_last_run_uses_two_tools_in_one_turn`, `test_a_question_the_tools_cannot_answer_says_so_and_does_not_guess`; provider failure and two invalid answers give 200 with the manual message (`test_a_provider_failure_gives_the_manual_message_and_a_200`, `test_an_invalid_answer_is_retried_once_then_falls_back`). Postman: three happy requests. |
| REQ-078 | Seven read tools in `application/tools/read.py`, each through an application service; `test_ask_tools.py`: per tool happy, filters, foreign id "not found", per role (5 roles by 7 tools), a role without the key is neither offered nor served the tool (7 cases), no repository import and no write call in the package. |
| REQ-081 | Data tags with escaped closing tags (`test_user_text_goes_in_data_tags...`), injection corpus surface `ask` on the mock and the replay (42 strings each, tool list limited to the asked tool, no card, no write, no foreign canary, no disclosure), `test_nothing_is_written_to_the_workspace_by_a_chat_turn`. |
| REQ-086 | One usage row per turn (`test_the_daily_limit_is_429_ai_limit_reached...`), 403 `ai_disabled`, per minute 429, last 20 messages kept, no text in rows or logs (`test_only_the_last_20_messages...`, `test_the_log_line_of_a_turn_has_metadata_only`). |
| REQ-087 | Every role may ask, no card for any role, the Viewer's tool list is the seven read tools (`test_the_viewer_chat_has_read_tools_only`); the Viewer 403 on `POST /ai/proposals` belongs to I-32 (D-131). |
| API-244 | `test_the_setup_*` (shape, five roles, Viewer without usage, no key or URL canary, cross tenant, 401). |
| Performance | `test_a_turn_without_the_model_takes_under_300_ms` (REQ-211). |

Migration 0017 (feature check gains `ask`) round trips: downgrade then upgrade run on the test database. Not done here by design: proposal cards and write tools (I-32), the panel (I-36), explanations (I-35), feature switch (I-34).

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-31 (Ask QA Pilot backend: chat endpoint and read tools). Issue file: docs/issues/I-31-ask-qa-pilot-backend-chat-endpoint-and-read-tools.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-018, D-028, D-088, D-090, D-097, D-103 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-077, REQ-078, REQ-081, REQ-086, REQ-087; API-236, API-244.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
