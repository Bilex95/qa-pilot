# I-33 Stage 8: Bring your own AI key: provider per workspace, test connection, no cross fallback

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built (1 Dec 2026), CI pending

## Goal and requirement IDs

Let an Org Admin use their own provider key (Anthropic, OpenAI, Gemini or an OpenAI compatible base URL), keep the key encrypted and never returned, test it, and make sure a workspace on its own key never sends content to a provider it did not choose (BL-047 rule, D-085).

Requirements closed by this issue (5): REQ-088, REQ-089, REQ-090, REQ-091, REQ-092

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-088 | QA Pilot's default AI runs on the server's free provider. | Must | API, UNIT | feature |
| REQ-089 | An Org Admin can bring an own API key. | Must | API, E2E | feature |
| REQ-090 | Provider keys are encrypted at rest, shown only as the last 4 characters, never returned and deletable. | Must | API, UNIT | feature |
| REQ-091 | A Test connection button checks the provider, model and key. | Must | API, E2E | feature |
| REQ-092 | A workspace with its own key only uses providers that workspace configured. | Must | UNIT, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-088:** With no workspace key, calls use the server chain: Gemini first, Groq fallback (D-087), recorded per call (`provider`, `attempts`, `fallback_reason`); the Setup tab and AI settings label it "QA Pilot default AI", state that Google may use free tier data and that only demo or non sensitive data should be used on it, and show the daily limit; offline CI stays on the mock provider (D-086).
* **REQ-089:** Settings, AI offers provider (Anthropic, OpenAI, Gemini, OpenAI compatible with a required base URL), model (free text with the provider's default suggested) and key; saving needs `ai.provider.manage`; QA Lead and below get 403 `forbidden`; base URL must be `https` (or `http` only for localhost in dev) and is checked against a block list of private and metadata addresses to prevent server side request forgery (422 `validation_error`).
* **REQ-090:** Stored encrypted with a server secret (D-095); `GET` returns `key_last4` and never the key, and no response, log line, audit entry, error message or export contains it (a test greps responses and logs for a canary key); `DELETE` removes the ciphertext and the workspace falls back to the default AI; replacing a key is a new write; the key is used only for calls of that workspace (a test with two orgs proves org B cannot use org A's key).
* **REQ-091:** `POST /ai/provider/test` makes one tiny call with a 10 s timeout and returns `ok` or an error code `provider_test_failed` with a safe reason (`http_401`, `http_404`, `timeout`; never the key, URL or body); the result is shown on the card and written to the audit log (without secrets); it does not count against the daily limit.
* **REQ-092:** When a workspace uses its own key, retry and fallback may only go to providers that same workspace saved; with one provider and a failure, the call fails to the manual fallback instead of using the server's Gemini or Groq; its content is never sent to a provider it did not choose; the server wide free providers are a fallback only for workspaces on the default AI; unit tests with a recording fake provider prove no request leaves to an unconfigured provider.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-208

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-083, D-085, D-086, D-087, D-095

## Scope and exclusions

* Provider resolver: default AI (server chain Gemini then Groq, D-087) when no workspace key; otherwise only providers the workspace saved. Retry and fallback stay inside that set; with one provider and a failure the call ends in the manual fallback (REQ-092).
* API-250 to API-253: read (never the key, only `key_last4`), save (encrypted with the I-25 module), delete (back to the default AI), test connection (one tiny call, 10 s timeout, `provider_test_failed` with a safe reason `http_401`, `http_404` or `timeout`, does not count against the daily limit, audited without secrets).
* Base URL guard: `https` only (`http` for localhost in dev), block list of private, loopback, link local and metadata addresses, checked at save, at test and at call time (SSRF, 422 `validation_error`).
* The default AI labelling data: `source` on every AiUsage row and the data note that Google may use free tier data (REQ-088); offline CI stays on the mock (D-086).
* Canary test: a planted key string never appears in any response, log, audit event, error or export (REQ-090).

* Not in this issue: The settings screen (I-37). Per feature switches (I-34).

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/infrastructure` (provider resolver per org, URL guard), `application`, `api`, `schemas`
* Frontend: none
* E2E and scripts: `postman/build_collection.py`; recorded provider fixtures
* Depends on: [I-25](I-25-foundations-secret-encryption-free-services-regist.md) Foundations: secret encryption, free services register, backup and restore
* Migration: `v2_workspace_ai_settings` (WorkspaceAiSettings: mode, provider, model, base_url, key_enc, key_last4, health fields, last_test_at, last_test_status; AiUsage `source`)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-250 | GET | `{O}/ai/provider` | `ai.provider.manage` (OA) | T, +canary |
| API-251 | PUT | `{O}/ai/provider` | `ai.provider.manage` (OA) | T, +canary, +ssrf, +two (org B cannot use org A's key) |
| API-252 | DELETE | `{O}/ai/provider` | `ai.provider.manage` (OA) | T, +canary |
| API-253 | POST | `{O}/ai/provider/test` | `ai.provider.manage` (OA) | T, +canary, +ssrf, recorded provider fixtures, does not count against the daily limit |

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
* Two org test: org B cannot use org A's key; a recording fake provider proves no request leaves to an unconfigured provider when the workspace key fails (REQ-092).
* SSRF cases: private IPv4 and IPv6, localhost, metadata address, DNS name that resolves to a private address, redirect to a private address.
* Fixtures for the four provider types, timeouts, invalid JSON and 429 using the fake HTTP server from Prompt 0.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* DNS rebinding: resolve the host once and connect to that address, or re check after resolution.
* Provider SDK error messages can echo the key; wrap and redact every provider exception.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 1 Dec 2026, D-132)

| Requirement | Evidence |
|---|---|
| REQ-088 | `source` on every `ai_usage` row (migration 0018) and in API-147 and API-244; `test_a_workspace_without_a_key_uses_the_default_ai_and_the_row_says_so`, `test_setup_names_the_source_and_the_last_four`. The default chain (Gemini then Groq, D-087) is unchanged and still tested in `test_ai_fallback.py`; offline CI stays on the mock (D-086). The labelling text and the daily limit display are the settings screen, I-37. |
| REQ-089 | `test_saving_a_key_stores_it_encrypted_and_shows_only_the_last_four` (four providers), `test_only_the_org_admin_may_use_the_provider_endpoints` (four roles, 403 `forbidden`), `test_invalid_input_is_a_422_and_nothing_is_saved` (11 cases), `test_a_bad_or_blocked_base_url_is_422_on_save_and_nothing_is_stored` (14 cases), `test_loopback_is_allowed_in_development_and_refused_in_production`; `test_url_guard.py` for the address rules. |
| REQ-090 | `key_enc` is AES 256 GCM ciphertext (`test_saving_a_key...`, `test_the_canary_key_is_in_no_response_log_audit_event_or_usage_row`: responses of save, read, test, chat, setup, usage, audit events, errors and delete, the captured logs, every audit row and the usage rows), delete clears the ciphertext (`test_delete_removes_the_ciphertext_and_returns_to_the_default_ai`), replace is a new write, `test_org_b_can_not_use_org_a_s_key`. |
| REQ-091 | `test_the_saved_key_is_tested_and_the_result_is_kept_and_audited`, `test_a_failed_test_is_422_with_a_safe_reason_and_no_secret` (`http_401`, `http_404`, `timeout`, `http_429`), `test_recorded_provider_answers_become_safe_reasons` (401, 403, 404, 429, 500, 503, 302 against a fake server), `test_a_provider_that_echoes_the_key_never_puts_it_in_the_answer`, `test_the_test_makes_one_call_with_a_ten_second_limit_and_costs_nothing` (no usage row), `test_a_slow_provider_is_a_timeout_reason`. |
| REQ-092 | `test_a_failing_own_key_ends_in_the_manual_fallback_and_never_reaches_the_default_ai` (recording fake), `test_real_http_failure_of_the_own_key_sends_nothing_to_the_default_providers` (two fake servers: the default server gets no request after a 401 and after two 503s), `test_the_server_chain_is_never_behind_a_workspace_key_even_when_it_is_fully_configured`, `test_a_key_that_cannot_be_decrypted_fails_to_the_manual_fallback_not_to_the_default_ai`, `test_after_the_key_is_deleted_the_workspace_is_served_by_the_default_ai_again`. |
| SSRF | `test_url_guard.py`: private, loopback, link local, metadata and shared IPv4, IPv6 and IPv4 mapped, names, a DNS answer that is private (also mixed), http, userinfo, a name that moves after the check (`test_a_call_goes_to_the_address_that_was_checked...`), a redirect is not followed, `test_a_call_to_a_base_url_that_became_private_is_refused_at_call_time`. |
| API-250 to API-253 | Contract tests (`test_contract.py`: 401 and cross tenant 404 for all four, permission matrix `ai.provider.manage`), the T set in `test_ai_provider_api.py`, 33 Postman requests with happy, invalid, unauthorized, forbidden and cross tenant cases. |

Checks: ruff and mypy clean (187 files), pytest 2291 passed, Newman 682 requests and 1189 assertions with 0 failures (after `--scenario baseline --reset --yes`), frontend lint, typecheck and build pass (only the generated contract changed), conventions guard checked 9, skipped 203 of 212.

Migration 0018 (table `workspace_ai_settings`, `ai_usage.source`) round trips on the development database (downgrade to 0017, upgrade to head, `alembic check` finds no drift). Not done here by design: the settings screen (I-37), per feature switches (I-34). Local test runs use the scripted stand in of test mode for the own provider (D-132), the real HTTP path is covered with fake servers on 127.0.0.1.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-33 (Bring your own AI key: provider per workspace, test connection, no cross fallback). Issue file: docs/issues/I-33-bring-your-own-ai-key-provider-per-workspace-test.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-083, D-085, D-086, D-087, D-095 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-088, REQ-089, REQ-090, REQ-091, REQ-092; API-250, API-251, API-252, API-253.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
