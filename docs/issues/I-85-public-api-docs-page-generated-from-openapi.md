# I-85 Stage 11A: Public API docs page generated from OpenAPI

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

A signed out page at `/docs/api` renders the live public OpenAPI with the conventions explained, so the docs cannot drift from the code (REQ-181). The rate limit numbers are finished by I-92.

Requirements closed by this issue (1): REQ-181

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-181 | A public API docs page generated from OpenAPI. | Should | E2E, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-181:** `/docs/api` (reachable signed out for the public API surface) renders the OpenAPI document with only public endpoints, error envelope, authentication, scopes, pagination and rate limit explained, and copyable curl examples; internal endpoints are excluded; the page is generated from the live OpenAPI so it cannot drift (a test compares the endpoint list).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-073

## Scope and exclusions

* API-361 `GET /public/openapi.json`: only endpoints marked public (API key and public routes), internal endpoints excluded; a test compares the endpoint list with the live OpenAPI.
* Page sections: authentication and scopes, error envelope, pagination, rate limit (placeholder text until I-92 replaces it with the real numbers), curl examples with copy buttons that announce copied.
* Production keeps the interactive API docs off (D-073); this page is the static, curated view.

## Module ownership and dependencies

* Backend: `backend/app/modules/system` (public OpenAPI filter: only public endpoints, cached, per IP limit)
* Frontend: `frontend/src/app/docs/api` (public page SCR-76: endpoints, envelope, authentication, scopes, pagination, rate limits with copyable curl examples)
* E2E and scripts: `e2e/scripts/check-api-docs.mjs` (signed out), parity capture
* Depends on: [I-73](I-73-scoped-api-keys-create-rotate-revoke-scope-enforce.md) Scoped API keys: create, rotate, revoke, scope enforcement and last used
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-361 | GET | `/public/openapi.json` | Public | +pub, a test compares the endpoint list with the live OpenAPI |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-76 | Public API docs | `/docs/api` | Public | default (public endpoints, error envelope, authentication, scopes, pagination, rate limits, curl examples with copy buttons), loading, error | ``api-docs`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``api-docs``.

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
* Endpoint list equals the live OpenAPI public subset; no internal path appears; signed out layout states at nine widths.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Marking endpoints public must be explicit (a tag); an untagged endpoint is internal by default.

## Notes and assumptions

* SCR-76 is listed under Stage 11B in the screen inventory counts; it is built here because REQ-181 is a Stage 11A requirement (see STAGE_PLAN_NOTES).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-85 (Public API docs page generated from OpenAPI). Issue file: docs/issues/I-85-public-api-docs-page-generated-from-openapi.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-073 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-181; API-361; SCR-76.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
