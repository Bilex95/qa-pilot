# I-92 Stage 11B: General API rate limit with a shared store and the datetime model guard

**Stage:** 11B | **Size:** L (large, about half a day) | **Batch:** 11B.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

Add the general API rate limit that counts across several backend processes (BL-034), and a guard that fails when any response model emits a datetime in another format (BL-041 follow up) (REQ-198, REQ-199).

Requirements closed by this issue (2): REQ-198, REQ-199

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-198 | A general API rate limit per user and per API key (BL-034). | Must | API, UNIT | feature |
| REQ-199 | The datetime model guard (BL-041 follow up). | Should | UNIT | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-198:** A shared store (the database or Redis when present) counts requests per user and per key per minute (defaults 300 for users, 120 for keys, configurable); over the limit returns 429 `rate_limited` with `Retry-After` and the envelope; health, the public share page and the waitlist have their own lower limits; sign in, reset and AI limits are unchanged; works across several backend processes (a test uses two workers); limits show in the public API docs.
* **REQ-199:** A shared schema base serialises every datetime in the fixed width UTC format and a test fails when a response model emits any other format; applies to all v2 schemas.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-181

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-078, D-082, BL-034, BL-041

## Scope and exclusions

* Limiter dependency applied to every route; sign in, reset and AI limits unchanged; the earlier per class limiters of I-67, I-73, I-86 and the public routes move onto the shared store without changing their numbers.
* A test with two workers proves the count is shared; the limits are shown on the public API docs page.
* Datetime guard: one shared schema base serialises every datetime in the fixed width UTC format (D-082) and a test walks every response model of the OpenAPI schema and fails on any other format; applies to all v2 schemas.

## Module ownership and dependencies

* Backend: `backend/app/core/ratelimit` (per user 300 and per API key 120 per minute, configurable; lower classes for health, the public share page, waitlist, demo and callbacks; 429 `rate_limited` with `Retry-After`, `details.limit` and `details.window_seconds`), `backend/app/core/schema` (ApiModel datetime guard)
* Frontend: rate limit numbers on the public API docs page (SCR-76)
* E2E and scripts: a two worker test, `scripts/check_traceability.py` (datetime guard test), `e2e/scripts/check-api-docs.mjs`
* Depends on: the Stage 11A review gate only
* Migration: `v2_rate_limit_counter` (RateLimitCounter in the database, Redis when present)

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* 429 envelope with `Retry-After`; two worker shared count; per key and per user buckets independent; health endpoint exempt from the user limit but limited per IP; datetime guard fails on a planted bad model.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A database counter adds a write per request; use a short window bucket with an upsert, measure the added latency against REQ-211, and allow Redis through configuration.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-92 (General API rate limit with a shared store and the datetime model guard). Issue file: docs/issues/I-92-general-api-rate-limit-with-a-shared-store-and-the.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-078, D-082, BL-034, BL-041 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-198, REQ-199.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
