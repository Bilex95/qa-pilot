# I-37 Stage 8: AI home, AI settings screen, MCP placeholder and usage log columns

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.6 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned

## Goal and requirement IDs

Build the AI home (what AI did this week, what waits, acceptance rate, estimated time saved, usage against the limit), the Settings, AI screen with every control of I-33 and I-34, the placeholder card for connecting from Claude or ChatGPT through MCP, and the new columns on the AI usage log.

Requirements closed by this issue (2): REQ-084, REQ-096

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-084 | An AI home shows what AI did, what waits and what it saved. | Must | API, E2E | feature |
| REQ-096 | A placeholder card announces connecting from Claude or ChatGPT through MCP. | Should | E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-084:** One screen with: AI actions this week by feature, suggestions waiting for approval (each opens its record), acceptance rate, estimated time saved (minutes per accepted suggestion from a documented table, shown as an estimate), and usage against the daily limit; numbers equal the usage and audit data (a test seeds known rows and compares); all roles with AI access see their own org data only; empty state explains how to start.
* **REQ-096:** Settings, AI shows a card "Connect from Claude or ChatGPT (MCP)" with the text that it arrives in a later release and a link to the guide centre; it is replaced by the working card in REQ-189.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-094

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-018, D-076, D-087

## Scope and exclusions

* API-243 `GET {O}/ai/home` (7d or 30d): by feature calls and outcomes, waiting proposals, acceptance rate, estimated minutes saved from a documented table shown as an estimate, usage against the limit, health; numbers equal the usage and audit data (a test seeds known rows and compares).
* AI home screen (SCR-25) with the provider health banner for Org Admins and the empty state.
* AI settings screen (SCR-39): source cards, own key form (provider, model, base URL for compatible providers, key), key saved with the last 4 characters, Test connection, health banner, switches and limits per feature, data sent table, tone and language; QA Lead sees the read only Setup view; the MCP card is a placeholder text with a guide link, replaced in I-88 (REQ-096).
* AI usage screen (SCR-21): columns provider, attempts and fallback reason, health banner for Org Admins (REQ-094 UI part).
* Place the AI area inside the existing four tab settings for now; I-39 moves it into the new shell without code changes to the screen.

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/application/home` (aggregation of usage, outcomes and proposals), `api`, `schemas`
* Frontend: `frontend/src/modules/ai` (home, settings), `frontend/src/modules/settings` (AI area inside the v1 settings tabs until I-39)
* E2E and scripts: `e2e/scripts/check-ai-home-flow.mjs`, `check-ai-settings-flow.mjs`, parity captures
* Depends on: [I-33](I-33-bring-your-own-ai-key-provider-per-workspace-test.md) Bring your own AI key: provider per workspace, test connection, no cross fallback, [I-34](I-34-ai-settings-backend-feature-switches-and-limits-to.md) AI settings backend: feature switches and limits, tone and language, instructions, data sent, health, [I-36](I-36-ask-qa-pilot-panel-ai-icon-ctrl-k-chat-proposal-ca.md) Ask QA Pilot panel: AI icon, Ctrl+K, chat, proposal cards, Instructions and Setup tabs
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-243 | GET | `{O}/ai/home` | `ai.home.read` (all) | T, +perf, +seed:ai_usage (known rows compared with the figures), empty state |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-25 | AI home | `/o/{org}/ai` | all (`ai.home.read`); VW sees their org data read only | default (this week by feature, waiting for approval, acceptance rate, estimated time saved with its "estimate" label, usage against the limit), empty (explains how to start), loading, error, provider health banner (OA only), denied is not used (all roles) | ``ai-home`` |
| SCR-39 | AI settings | `/o/{org}/settings/ai` | OA (`ai.configure`, `ai.provider.manage`); QL sees the Setup view and instructions (`ai.setup.read`) | default (source cards: QA Pilot default AI with its data note, own key), own key form (provider, model, base URL for compatible, key), key saved (last 4), testing, test ok, test failed (safe reason), health banner (bad key, retired model, fallback), switches and limits per feature, data sent table, tone and language, MCP card (placeholder in S8, working with copy buttons in S11A), loading, error, denied (QL sees read only) | ``settings-ai`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``ai-home``, ``settings-ai``.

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
* Known seed (`ai_usage`) compared with the figures; empty state; Org Admin banner for a bad key fixture; QL read only; key never in the DOM after saving (only the last 4).
* Performance: AI home 300 ms p95 (REQ-211).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `ai_usage` (known usage and outcome rows)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Estimated time saved must never read as a measured fact; the label "estimate" is part of the acceptance.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] Stage 8 review file `docs/reviews/STAGE_8_REVIEW.md` is written by the main session after this issue; the live smoke test on the free provider (Prompt 0 script) is run once on the final code.

## Review (8 Dec 2026)

**Built:** API-243 (`ai/application/home.py`), the AI home (`/o/{org}/ai`, in the navigation), Settings, AI (`/o/{org}/settings/ai`, a tab of the v1 settings), the MCP placeholder with a guide placeholder page, provider, attempts and fallback reason columns and the Org Admin health banner on AI usage, seed scenario `ai-usage`, and BL-084 (the Ask panel links). Decisions: D-150.

**Evidence**
* REQ-084: `test_ai_home_api.py` (known seeded rows equal the figures and API-147, every role, outsiders 404, empty, the caller's own waiting cards with their record, p95 under 300 ms with 5,000 rows); `check-ai-home-flow.mjs`.
* REQ-096: `check-ai-settings-flow.mjs` (card text and guide link).
* REQ-088 to REQ-095 screen side: `check-ai-settings-flow.mjs` (only the last 4 characters in the page after saving, test ok and http_401 with the health banner, delete, limit and tone saved, QA Lead read only, Viewer no access).
* Layout, axe and tree: `e2e/scripts/lib/ai-states.mjs` (every state), plus QA Lead, Viewer and guide states; `check-keyboard.mjs` sections 4 and 5.
* Parity: `e2e/scripts/capture-ai-home-parity.mjs` writes `e2e/parity/stage5/i37/`. Captured 8 Dec 2026 in five small batches (`--part`, `--only`) on the dev frontend with seed data and browser answered AI states, 29 screenshots, no watchdog stop (the first single run was stopped, BL-083). The first pictures showed the usage log overflowing with the very long test name; fixed the same day, with a layout assertion, and the 11 affected pictures captured again (BL-085).

**Differences from the prototype** (D-150): per feature limit fields added; limit per person, calls per minute, "Saved by", "Never sent" column, suggested model name, per person meter and the Accept button in the waiting list are not there (Review opens the proposal card instead). The prototype file is unchanged.

Accepted by the owner (8 Dec 2026): the per feature limit fields meet the Stage 8 brief ("per feature switches and daily limits"), so the prototype was incomplete there.

**Gates:** see the table of `bash scripts/gate-report.sh` in the stage review; layout is pending CI (D-147).

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-37 (AI home, AI settings screen, MCP placeholder and usage log columns). Issue file: docs/issues/I-37-ai-home-ai-settings-screen-mcp-placeholder-and-usa.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-018, D-076, D-087 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-084, REQ-096; API-243; SCR-25, SCR-39.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Extra stop: Stage 8 review file `docs/reviews/STAGE_8_REVIEW.md` is written by the main session after this issue; the live smoke test on the free provider (Prompt 0 script) is run once on the final code.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
