# I-86 Stage 11A: MCP server core: streamable HTTP, key auth, audit and the read tools

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Expose QA Pilot as an MCP server with the read tools, authenticated by a `mcp` scoped key, running as the key's member through the same application services as the REST API (REQ-184, REQ-186, REQ-188).

Requirements closed by this issue (3): REQ-184, REQ-186, REQ-188

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-184 | QA Pilot is an MCP server with ten tools. | Must | API, UNIT | feature |
| REQ-186 | MCP calls authenticate with a scoped API key and respect role and organization. | Must | API | feature |
| REQ-188 | Every MCP action is audited as "via MCP". | Must | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-184:** Tools: `search_bugs`, `get_bug`, `create_bug`, `update_bug_status`, `add_comment`, `list_test_runs`, `get_run_results`, `generate_test_cases` (returns drafts, saves nothing), `get_release_report`, `get_dashboard`; each has a typed input schema, a description and a structured output; a contract test lists them and validates a call to each; unknown tools and bad input return a protocol error, not a stack trace.
* **REQ-186:** The key needs scope `mcp`; every tool runs as the key's member, in the key's org, through the same permission checks as the REST API (a QA Engineer key cannot call a tool that needs Org Admin); read tools need `read`, write tools `write`; cross tenant ids return not found; calls over the key's scope return `api_key_scope_denied`; OAuth is out of scope for v2 (BL).
* **REQ-188:** Audit events from MCP calls carry `source: "mcp"`, the key prefix, the tool name and the member as actor; bug activity shows "via MCP"; the audit log filter (REQ-111) lists MCP events; read calls are logged as metadata with no results.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-093, D-099, D-105

## Scope and exclusions

* API-357 and API-358: one URL with the key in `Authorization`; org taken from the key; protocol errors without stack traces for unknown tools and bad input.
* Read tools of `API_INVENTORY.md` section 8: `search_bugs`, `get_bug`, `list_test_runs`, `get_run_results`, `generate_test_cases` (drafts only, saves nothing, counts against the AI limit, 403 `ai_disabled` when off), `get_release_report` (latest approved version, or the readiness result with a note when none is approved), `get_dashboard`; no attachment bytes, keys or hashes.
* Every call audited with `source = mcp`, key prefix, tool name and the member as actor; reads log metadata only; bug activity shows via MCP for writes (I-87).
* Per key rate limit (default 120 a minute) through the limiter seam; the shared store arrives in I-92.

* Not in this issue: Write tools and their annotations (I-87); stdio bridge, client tests, Settings card and docs (I-88).

## Module ownership and dependencies

* Backend: `backend/app/modules/mcp` (new: JSON RPC over streamable HTTP, tool registry with typed input and output schemas, key scope and role checks, audit as `source = mcp`)
* Frontend: none (the Settings card is I-88)
* E2E and scripts: `postman/build_collection.py` (MCP requests), contract tests
* Depends on: [I-73](I-73-scoped-api-keys-create-rotate-revoke-scope-enforce.md) Scoped API keys: create, rotate, revoke, scope enforcement and last used
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-357 | POST | `/api/v1/mcp` | Public path, key (`mcp` scope plus `read` or `write`); org taken from the key | see section 8, +inj, +rate, +two |
| API-358 | GET | `/api/v1/mcp` | Public path, key (`mcp`) | MCP client library test over both transports |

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
* Contract test lists the tools and validates a call to each; cross tenant ids return not found; a QA Engineer key cannot call a tool needing a higher role; scope `read` only reaches read tools; MCP read tools p95 300 ms (REQ-211).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The MCP protocol and client expectations move; pin the protocol version, and keep transport code thin over the tool registry.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-86 (MCP server core: streamable HTTP, key auth, audit and the read tools). Issue file: docs/issues/I-86-mcp-server-core-streamable-http-key-auth-audit-and.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-093, D-099, D-105 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-184, REQ-186, REQ-188; API-357, API-358.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
