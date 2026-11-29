# I-89 Stage 11A: Bug capture API and draft landing in New bug

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Receive a capture from the extension with a `capture` key, keep it as a draft, and land the person on the New bug form prefilled, with the AI Bug Writer filling title, steps and expected and actual when AI is on (REQ-193).

Requirements closed by this issue (1): REQ-193

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-193 | The capture is sent as a bug draft and the AI Bug Writer fills the text. | Should | E2E, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-193:** The extension posts to a capture endpoint with a `capture` scoped key and opens the New bug form in QA Pilot prefilled with the draft (nothing is saved until the person saves); the screenshot opens in the annotation editor (REQ-157); the AI Bug Writer proposes title, steps and expected and actual with why and confidence (REQ-085) when AI is on, and the form works unchanged when it is off.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-009, D-099

## Scope and exclusions

* API-359 create draft (project, page url, user agent, viewport, OS, console, network, screenshot; 5 MB cap; headers on the block list dropped again server side) and API-360 read by the creator only, marking it opened (410 `draft_expired`).
* API-061 accepts `capture_draft_id`; the form works unchanged when AI is off.

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs/capture` (draft store, server side masking again, block list headers, AI Bug Writer call)
* Frontend: New bug (SCR-11) opens prefilled from `draft_id` with nothing saved until Save, the screenshot opens in the annotation editor (SCR-65), the AI Bug Writer proposes the text when AI is on
* E2E and scripts: `postman/fixtures/` capture corpus, `e2e/scripts/check-capture-flow.mjs`
* Depends on: [I-73](I-73-scoped-api-keys-create-rotate-revoke-scope-enforce.md) Scoped API keys: create, rotate, revoke, scope enforcement and last used, [I-59](I-59-screenshot-annotation-editor-arrow-box-text-and-bl.md) Screenshot annotation editor: arrow, box, text and blur on bugs and comments
* Migration: `v2_capture_drafts` (CaptureDraft with masked console and network arrays, expiry)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-359 | POST | `{O}/capture/drafts` | `capture.create` (OA, QL, QE, DEV), key (`capture`) | T, +seed:capture_corpus (secrets that must be masked), +rate |
| API-360 | GET | `{O}/capture/drafts/{draft_id}` | `capture.create` (OA, QL, QE, DEV), the creator only | T |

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
* Masking corpus (`capture_corpus`): authorization, cookie and token headers, key named query values, key patterns; other creators get 404; expired draft 410; the form saves nothing before Save.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `capture_corpus`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Captured network data can hold personal data; store only what the person ticked, expire drafts, and say so in the extension docs.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-89 (Bug capture API and draft landing in New bug). Issue file: docs/issues/I-89-bug-capture-api-and-draft-landing-in-new-bug.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-009, D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-193; API-359, API-360.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
