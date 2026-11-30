# I-91 Stage 11B: Pricing page, annual toggle, comparison table and the waitlist

**Stage:** 11B | **Size:** M (medium, about 3 hours) | **Batch:** 11B.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

A public and in app pricing page shows Solo Flight (free), Co-Pilot (8 dollars per member a month), Flight Crew (16) and Mission Control (talk to us) with monthly and annual prices (two months free: 80 and 160 dollars a year), a real comparison table, and Join the waitlist buttons that store an email and the plan of interest (REQ-195, REQ-196, REQ-197).

Requirements closed by this issue (3): REQ-195, REQ-196, REQ-197

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-195 | A public and in app pricing page shows the four plans. | Must | E2E, AXE | feature |
| REQ-196 | Monthly and annual billing display and a feature comparison table. | Should | E2E, AXE | feature |
| REQ-197 | Join the waitlist stores an email and the plan of interest. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-195:** Plans: Solo Flight (free), Co-Pilot (8 dollars per member a month), Flight Crew (16 dollars per member a month), Mission Control (talk to us); each card lists who it is for and key limits from D-092; the page is reachable signed out and signed in at `/pricing`; paid cards show "Join the waitlist" and Mission Control "Talk to us"; no payment provider script or call is on the page (a test checks the network).
* **REQ-196:** A toggle switches displayed prices between monthly and annual (two months free: 80 and 160 dollars a year per member for Co-Pilot and Flight Crew); the comparison table lists every feature by plan from the audit table, is a real table with row headers, and works at 390 px (stacked); copy states that nothing is charged.
* **REQ-197:** `POST /public/waitlist` takes email and plan (`co_pilot`, `flight_crew`, `mission_control`), validates the format (422), is idempotent per email and plan (200, no duplicate), is rate limited per IP (429), shows a consent line, stores no payment data, and never emails anyone; storage is outside any org (a platform table); Org Admins of a workspace can not read it; the owner can export and delete an address on request (documented).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-092, D-100, D-089

## Scope and exclusions

* API-362 `GET /public/plans` (cached, per IP limit) and API-363 `POST /public/waitlist` (email format, plan, consent required, idempotent per email and plan with 200 and no duplicate, per IP limit 429, no email is sent, no payment data); storage is a platform table that Org Admins cannot read; the documented owner path exports and deletes an address on request.
* Pricing screen (SCR-72): four columns at 1440 px, stacked cards at 390 px, annual toggle, comparison table with row headers that becomes one card per feature group; copy says nothing is charged; waitlist dialog (SCR-73).
* A test checks the network for any payment provider script or request.

## Module ownership and dependencies

* Backend: `backend/app/modules/platform` (new: public plans, waitlist with idempotent insert and per IP limit)
* Frontend: `frontend/src/app/pricing` (public) and `/o/{org}/pricing` (in app, current plan marked), waitlist dialog, link from Plan and usage (SCR-35)
* E2E and scripts: `e2e/scripts/check-pricing-flow.mjs` (signed out, network assertion: no payment script or call), parity captures
* Depends on: the Stage 11A review gate only
* Migration: `v2_plan_catalog_waitlist` (PlanCatalog seeded with the four plans and their limits, WaitlistEntry in a platform table outside any org)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-362 | GET | `/public/plans` | Public | +pub, no payment provider call |
| API-363 | POST | `/public/waitlist` | Public | +pub, +rate, idempotent, no org can read it |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-72 | Pricing | `/pricing` (also in app at `/o/{org}/pricing`) | Public and all | default (four plans, who it is for, limits, Join the waitlist or Talk to us), annual (two months free, prices switch), comparison table (real table with row headers), current plan marked (in app), loading, error | ``pricing`` |
| SCR-73 | Waitlist dialog | opens from SCR-72 | Public and all | default (email, plan, consent line), submitting, done ("you are on the list", nothing charged), error (422), rate limited | ``waitlist`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``pricing``, ``waitlist``.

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
* Idempotency, consent required, rate limit 429 in the envelope, no org can read the table, plan values equal the D-092 limits.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Prices are display only (D-092, BL-048); the page must never imply a charge.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-91 (Pricing page, annual toggle, comparison table and the waitlist). Issue file: docs/issues/I-91-pricing-page-annual-toggle-comparison-table-and-th.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-092, D-100, D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-195, REQ-196, REQ-197; API-362, API-363; SCR-72, SCR-73.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
