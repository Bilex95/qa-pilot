# I-93 Stage 11B: Demo mode: nightly reset, one click sign in per role, banner and tight limits

**Stage:** 11B | **Size:** L (large, about half a day) | **Batch:** 11B.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

A public demo workspace that resets every night from the seed, signs in as any of the five roles with one click, shows a demo banner, and runs AI on the free provider with tight limits (REQ-200, REQ-201, REQ-202).

Requirements closed by this issue (3): REQ-200, REQ-201, REQ-202

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-200 | A public demo workspace resets nightly from the seed. | Must | API, UNIT | feature |
| REQ-201 | One click sign in as each role on the demo. | Must | API, E2E | feature |
| REQ-202 | A demo banner and tight limits. | Must | E2E, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-200:** A scheduled job resets the demo org to the baseline seed every night (time documented), keeping nothing a visitor created; it only runs when `DEMO_MODE=true` and refuses otherwise; a check proves the data returns to the manifest counts; other orgs are never touched.
* **REQ-201:** The demo sign in page shows five buttons (one per built in role); each signs in as that seeded persona without typing a password; the endpoint exists only when `DEMO_MODE=true` (404 otherwise, a test in a non demo config); demo users cannot change passwords or emails, create API keys outside the demo limits, or invite real emails.
* **REQ-202:** A persistent banner says "Demo workspace, resets nightly, do not enter real data"; AI runs on the free provider with a lower daily limit (default 20 calls) and a per IP limit; uploads and exports are size capped; outgoing webhooks, SMTP and real integrations are disabled on the demo.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-100, D-086, D-087

## Scope and exclusions

* API-364 `POST /demo/sign-in` (404 when `DEMO_MODE` is off, demo personas only, per IP limit; demo users cannot change passwords or emails, create keys outside demo limits or invite real emails) and API-365 `GET /public/demo` (banner text, reset time, AI limit).
* Nightly reset in the scheduler: only runs when `DEMO_MODE=true`, refuses otherwise, restores the manifest counts of the baseline seed and touches no other org; a check proves the counts.
* AI daily limit default 20 calls for the demo org plus a per IP limit; uploads and exports size capped.

## Module ownership and dependencies

* Backend: `backend/app/modules/platform/demo` (DEMO_MODE guarded routes returning 404 when off, nightly reset to the baseline seed, per IP and per demo AI limits, upload and export caps, outgoing webhooks and SMTP and real integrations disabled in demo)
* Frontend: `frontend/src/app/demo` (SCR-74 five role buttons), shell banner "Demo workspace, resets nightly, do not enter real data"
* E2E and scripts: `e2e/scripts/check-demo-flow.mjs`, a non demo configuration test, `capture-demo-parity.mjs`
* Depends on: the Stage 11A review gate only
* Migration: `v2_demo` (Organization.is_demo, DemoResetRun)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-364 | POST | `/demo/sign-in` | Public, only when `DEMO_MODE=true` | +pub, +rate, non demo config test returns 404, demo users cannot change passwords or emails |
| API-365 | GET | `/public/demo` | Public | +pub |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-74 | Demo sign in | `/demo` (only when `DEMO_MODE=true`, else the not found page) | Public | default (five role buttons and the demo explanation), signing in (loading), error, rate limited; every app page shows the demo banner (shell change) | ``demo`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``demo``.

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
* Non demo config returns 404 on both routes; reset restores the manifest counts and leaves a second org untouched; every limit refuses beyond its cap.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* `demo` (five personas with `DEMO_MODE` true)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The reset is destructive by design: it must be impossible to run outside demo mode (two independent guards, a test for each).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-93 (Demo mode: nightly reset, one click sign in per role, banner and tight limits). Issue file: docs/issues/I-93-demo-mode-nightly-reset-one-click-sign-in-per-role.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-100, D-086, D-087 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-200, REQ-201, REQ-202; API-364, API-365; SCR-74.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
