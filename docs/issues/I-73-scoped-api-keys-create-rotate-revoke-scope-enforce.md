# I-73 Stage 11A: Scoped API keys: create, rotate, revoke, scope enforcement and last used

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Org Admins create scoped keys (`read`, `write`, `ci:write`, `capture`, `mcp`, optional project list and expiry), and the server enforces the scopes on every key authenticated call (REQ-179, REQ-180). This issue comes first in the stage because CI import, capture and MCP need it.

Requirements closed by this issue (2): REQ-179, REQ-180

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-179 | Scoped API keys: create, rotate, revoke, with last used time. | Must | API, E2E | feature |
| REQ-180 | API key scopes are enforced on the server. | Must | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-179:** An Org Admin (key `apikey.manage`) creates a key with name, scope (`read`, `write`, optional `ci:write`, `capture`, `mcp`), optional project list and optional expiry; the secret is shown once and stored as a hash with a short prefix for identification; list shows prefix, scopes, created by, last used and expiry; rotate returns a new secret and keeps the old valid for up to 24 hours when chosen; revoke is immediate; all audited; keys of one org never work in another.
* **REQ-180:** A `read` key can only call GET endpoints; `write` can call write endpoints that the key's owner role may call; a per project key returns 404 for other projects; a key never exceeds the permissions of the member who created it and is limited again if that member loses a role or is deactivated (REQ-102); a refused call returns 403 `api_key_scope_denied`; every API call by a key is audited with the key prefix; tests cover each scope against a sample of endpoints.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-209

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-093, D-095, D-099

## Scope and exclusions

* API-354 to API-356 (list is API-353 from I-55): the secret is at least 32 random bytes shown once, stored as a hash with a short public prefix, never in logs (the access log redacts `Authorization`; reuse the I-67 test helper); rotate with an optional grace of up to 24 hours; revoke is immediate and the next call is 401.
* Enforcement: a `read` key reaches GET routes only, `write` the write routes its owner's role may call, `ci:write` only API-319, `capture` only API-359 and API-360, `mcp` only API-357 and API-358; a per project key gets 404 for other projects; a key never exceeds the permissions of its creator and is limited again when the creator loses a role or is deactivated (403 `api_key_scope_denied`).
* Every call by a key is audited with the prefix and `source = api_key`; the audit filter of I-45 lists them.
* Create dialog and secret shown once (SCR-44 working parts: scopes as text chips, expiry, rotate and revoke confirms, expired and revoked states).

## Module ownership and dependencies

* Backend: `backend/app/modules/auth/apikeys` (create, rotate, revoke, hash with constant time compare, key authentication dependency used by every route), `backend/app/modules/audit` (key calls audited with the prefix)
* Frontend: `frontend/src/modules/settings/apikeys` (create dialog, secret shown once with copy button, rotate, revoke confirm) building on the list shell of I-55 (SCR-44)
* E2E and scripts: `e2e/scripts/check-apikeys-flow.mjs`, `capture-apikeys-parity.mjs`; `postman/build_collection.py` gains an API key environment
* Depends on: the Stage 10 review gate only
* Migration: `v2_api_key_usage` (ApiKey last_used, rotation grace fields; audit `api_key_prefix` use)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-354 | POST | `{O}/api-keys` | `apikey.manage` (OA) | T, +canary, hashed storage, key of org A fails in org B (+two) |
| API-355 | POST | `{O}/api-keys/{key_id}/rotate` | `apikey.manage` (OA) | T, +canary |
| API-356 | DELETE | `{O}/api-keys/{key_id}` | `apikey.manage` (OA) | T, the next call with it is 401 |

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
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Each scope against a sample of endpoints (allowed and refused); key of org A fails in org B (`+two`); grep of logs after a run finds no secret; creator loses a role and the key narrows.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A key authentication path that skips the membership check would be a bypass; route it through the same policy helpers as user tokens, with the key's owner as the actor.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-73 (Scoped API keys: create, rotate, revoke, scope enforcement and last used). Issue file: docs/issues/I-73-scoped-api-keys-create-rotate-revoke-scope-enforce.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-093, D-095, D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-179, REQ-180; API-354, API-355, API-356.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
