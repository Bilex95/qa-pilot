# I-36 Stage 8: Ask QA Pilot panel: AI icon, Ctrl+K, chat, proposal cards, Instructions and Setup tabs

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.5 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built (7 Dec 2026), done only when CI layout passes (D-147)

## Goal and requirement IDs

Build the visible AI front door: the bright AI icon in the top bar of every signed in page, Ctrl+K (Cmd+K) opening the Ask QA Pilot panel with the Chat, Instructions and Setup tabs, proposal cards a person confirms, and the explanation component on every answer.

Requirements closed by this issue (3): REQ-075, REQ-076, REQ-083

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-075 | A bright AI icon sits in the top bar of every signed in page. | Must | E2E, AXE | feature |
| REQ-076 | Ctrl+K (Cmd+K on macOS) opens the Ask QA Pilot panel. | Must | E2E, AXE | process or design requirement, evidence from this issue |
| REQ-083 | Setup tab shows which AI is active and links to Settings, AI. | Must | E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-075:** The icon (AI gradient, accessible name "Ask QA Pilot") renders in the app shell on every route including settings and the AI home, at 390 and 1440 px, with a 44 px target and a tooltip showing the shortcut; with AI switched off by the Org Admin it stays visible and the panel explains how to turn it on (Org Admin) or who to ask (others).
* **REQ-076:** The shortcut works on every page unless a text field has focus inside a dialog that handles it; the panel opens as a side panel on wide screens and a full screen sheet at 390 px; focus moves to the message field and returns to the opener on close; Esc closes; the panel has tabs Chat, Instructions and Setup.
* **REQ-083:** The tab states the active source (QA Pilot default AI, or the workspace's own provider and model, with the last 4 key characters only), the model, today's usage against the limit and the health of the provider; Org Admins get a link to Settings, AI; others see who to ask; no key or URL query is shown.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-044, D-081, D-097

## Scope and exclusions

* AI icon (gradient, accessible name "Ask QA Pilot", 44 px, tooltip with the shortcut) on every route including settings and the AI home; stays visible when AI is off and the panel explains how to turn it on (Org Admin) or who to ask (others) (REQ-075).
* Shortcut works on every page unless a text field inside a dialog that handles it has focus; side panel 420 px on wide screens, full screen sheet at 390 px; focus moves to the message field and returns to the opener; Esc closes (REQ-076).
* Chat tab: empty state with example prompts, thinking, answer with source links, error with manual fallback, limit reached with the reset time; Instructions tab (workspace and personal, saved state); Setup tab with active source, model, last 4 characters, usage, health and the link to Settings, AI for Org Admins (REQ-083).
* Proposal card (SCR-24): pending with exact fields, why, inputs used and confidence word, Confirm, Edit, Discard; editing, confirming, confirmed with link, expired, declined, failed; buttons stack at 390 px.
* Viewer sees chat with no proposal cards.

* Not in this issue: AI home and settings screens (I-37).

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/ai/ask` (panel, chat, proposal card, tabs), `frontend/src/modules/shell` (top bar icon and shortcut)
* E2E and scripts: `e2e/scripts/check-ask-flow.mjs` (new), `capture-ask-parity.mjs`, layout states, injection flow
* Depends on: [I-28](I-28-app-shell-and-shared-components-in-the-v2-style-se.md) App shell and shared components in the v2 style, severity scale, AI gradient rule, [I-31](I-31-ask-qa-pilot-backend-chat-endpoint-and-read-tools.md) Ask QA Pilot backend: chat endpoint and read tools, [I-32](I-32-ai-proposals-confirm-cards-ai-assisted-audit-and-a.md) AI proposals: confirm cards, AI assisted audit and activity marks, [I-34](I-34-ai-settings-backend-feature-switches-and-limits-to.md) AI settings backend: feature switches and limits, tone and language, instructions, data sent, health, [I-35](I-35-explainable-ai-why-inputs-used-and-confidence-on-e.md) Explainable AI: why, inputs used and confidence on every suggestion
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-23 | Ask QA Pilot panel (tabs Chat, Instructions, Setup) | opens over any signed in route (Ctrl+K or the top bar AI icon) | all; VW read only chat (`ai.ask_read`); proposals for OA, QL, QE, DEV | chat default (empty with example prompts), chat thinking (loading), chat answer with sources, chat error (manual fallback message), chat limit reached (`ai_limit_reached` with reset time), AI off (explains how to turn it on, or who to ask), Instructions default, Instructions saved, Setup default (source, model, last 4, usage, health), denied tab content for VW | ``ask-panel`` |
| SCR-24 | Proposal card (component in SCR-23, SCR-25) | inside the panel and the AI home | OA, QL, QE, DEV (create and confirm); VW never sees one | pending (exact fields, why, inputs used, confidence word, Confirm, Edit, Discard), editing, confirming (loading), confirmed (link to the record), expired (410 message), declined, failed (reason from the endpoint) | ``proposal-card`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``ask-panel``, ``proposal-card``.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Flow: open by icon and by Ctrl+K, ask, see sources, propose a bug, confirm, see the AI mark on the bug, decline another, Viewer read only, AI off state, limit reached state.
* Injection flow: a bug containing coaxing text is summarised and no proposal appears.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Focus trap and Esc inside a full screen sheet with a virtual keyboard at 390 px; test with the layout run at 320 and 390.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (7 Dec 2026)

| Requirement or screen | Evidence |
|---|---|
| REQ-075 | `check-ask-flow`: the icon on six routes, 44 px, name "Ask QA Pilot", tooltip with the shortcut; AI off for the Org Admin and for a QA Engineer |
| REQ-076 | `check-ask-flow`: icon, Ctrl+K and Meta+K, focus in the message field and back to the opener, Escape, 400 px non modal side panel, full screen modal sheet at 390 with a focus trap |
| REQ-083 | `check-ask-flow` Setup assertions for QA Engineer, Viewer and Org Admin; layout state with an own key (last 4 characters only) |
| SCR-23, SCR-24 | 17 states in `e2e/scripts/lib/ask-states.mjs`, used by the layout check, axe (light and dark, 1440 and 390) and `capture-ask-parity.mjs` (output `e2e/parity/stage5/i36/`, gitignored) |
| Injection | `check-ask-flow`: a bug with coaxing text is searched and read, no card appears |
| BL-078 | `check-tests-flow` asserts the generator explanation; the chat flow asserts it on answers and cards |

No backend, endpoint, migration, OpenAPI, Postman or seed change, so no new pytest. Layout: the Ask states were run alone on the production build at 320, 390, 768 and 1440 (100 states, clean; not a gate marker); the full local run is pending CI (D-147). Differences from the prototype: see D-148 and BL-084.

CI run 47912358545 failed on Label in Name (axe 80, keyboard on the open dialog) while the local scan passed on stale packages. Fixed in D-149.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-36 (Ask QA Pilot panel: AI icon, Ctrl+K, chat, proposal cards, Instructions and Setup tabs). Issue file: docs/issues/I-36-ask-qa-pilot-panel-ai-icon-ctrl-k-chat-proposal-ca.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-044, D-081, D-097 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-075, REQ-076, REQ-083; SCR-23, SCR-24.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
