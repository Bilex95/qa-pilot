# I-42 Stage 9: Active sessions: list, sign out one or all others, admin ends a member's sessions

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Users see their active sessions and can sign out any of them; Org Admins can end a member's sessions (REQ-107).

Requirements closed by this issue (1): REQ-107

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-107 | Users see their active sessions and can sign out any of them. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-107:** The list shows device and browser summary, approximate time and last used, marks the current session; "Sign out" revokes that refresh token family (the access token ends within its 15 minute life); "Sign out all other sessions" is available; an Org Admin can end a member's sessions from Members; each user sees only their own sessions (a test proves others get 404).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-010, D-056

## Scope and exclusions

* AuthSession entity; refresh rotation keeps the session id; API-012 updates `last_used_at`.
* API-155 to API-157 (list mine, sign out one, sign out all others) and API-186, API-187 (Org Admin lists and ends a member's sessions).
* The access token ends within its 15 minute life; document it in the response text and the guide article later.
* Store only the first three octets (or /48) of the address, never the full IP.

* Not in this issue: The sessions list UI (I-52, SCR-45) and the session length policy (I-44).

## Module ownership and dependencies

* Backend: `backend/app/modules/auth` (session service, device label from user agent, approximate time, ip prefix only)
* Frontend: none (the list is shown in the Profile area built in I-52 and in Members, I-41 menu entry added here)
* E2E and scripts: `postman/build_collection.py`
* Depends on: [I-41](I-41-members-lifecycle-deactivate-reactivate-transfer-o.md) Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell
* Migration: `v2_auth_sessions` (AuthSession, RefreshToken.session_id; backfill one session per live refresh chain)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-155 | GET | `/auth/me/sessions` | `session.manage_own` (all) | T (another user's sessions never listed) |
| API-156 | DELETE | `/auth/me/sessions/{session_id}` | `session.manage_own` (all) | T |
| API-157 | POST | `/auth/me/sessions/revoke-others` | `session.manage_own` (all) | T |
| API-186 | GET | `{O}/members/{membership_id}/sessions` | `member.revoke_sessions` (OA) | T |
| API-187 | POST | `{O}/members/{membership_id}/sessions/revoke` | `member.revoke_sessions` (OA) | T |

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
* Another user's session id is 404; revoke others keeps the current session; revoked refresh token is 401.
* Backfill: migration creates a session per live chain on the `large-20k` database.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Existing signed in users must not be signed out by the migration; backfill the sessions before enforcing.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-42 (Active sessions: list, sign out one or all others, admin ends a member's sessions). Issue file: docs/issues/I-42-active-sessions-list-sign-out-one-or-all-others-ad.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-010, D-056 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-107; API-155, API-156, API-157, API-186, API-187.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
