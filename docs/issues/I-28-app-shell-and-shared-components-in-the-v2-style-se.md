# I-28 Stage 8: App shell and shared components in the v2 style, severity scale, AI gradient rule

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built, CI pending

## Goal and requirement IDs

Restyle the application shell and every shared component to the v2 design so the screen issues only compose them, add the one severity and priority badge used everywhere, enforce that the AI gradient appears only on AI surfaces, and extend the layout, axe and accessibility tree checks to run in light and dark and across the three themes.

Requirements closed by this issue (4): REQ-067, REQ-068, REQ-071, REQ-072

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-067 | The AI gradient (violet #7C3AED to cyan #06B6D4) is used only on AI surfaces. | Must | UNIT, AXE | process or design requirement, evidence from this issue |
| REQ-068 | Severity and priority use a vivid, consistent scale and always carry a text label. | Must | AXE, MAN | feature |
| REQ-071 | Every control has a 44 px target, a visible focus ring and keyboard access. | Must | E2E, AXE | process or design requirement, evidence from this issue |
| REQ-072 | Layout, axe and accessibility tree checks cover every new or restyled screen at all widths. | Must | AXE, E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-067:** The gradient token is referenced only by the AI icon, the Ask QA Pilot panel header, the AI home, AI suggestion cards and AI badges; a lint script fails when it appears in any other component; text on the gradient meets 4.5:1.
* **REQ-068:** Critical red, high orange, medium amber, low green in every theme and mode; every badge shows the word as well as the colour; contrast of badge text and border at least 4.5:1 and 3:1; board, list, detail and report use the same component.
* **REQ-071:** Layout check finds no interactive element under 44 px at 390 px; Tab reaches every control in a logical order; dialogs and the AI panel trap and return focus; Esc closes them. Applies to every screen added in Stages 8 to 11B.
* **REQ-072:** Each new screen and popup is in `e2e/scripts/check-app-layout.mjs` for the nine widths, in light and dark; axe reports zero serious or critical issues; the accessibility tree check lists landmarks, names and roles; CI is the judge.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-064, REQ-065, REQ-070

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-030, D-044, D-081

## Scope and exclusions

* Shell: top bar with the AI icon slot (the working icon arrives in I-36), notification bell slot (I-52), theme and mode quick switch, org logo slot, sidebar entries per role as in `SCREEN_INVENTORY.md` section 7 (entries for later screens appear when those screens exist), demo banner slot.
* Shared components with the v2 elevation and 1 px border tokens, a visible focus ring, 44 px targets at touch widths, dialogs and sheets that trap and return focus and close on Esc.
* Severity and priority badge (REQ-068): critical red, high orange, medium amber, low green in every theme and mode, always with the text label, border 3:1 and text 4.5:1; one component for board, list, detail and report.
* AI gradient token referenced only by the AI icon, panel header, AI home, suggestion cards and AI badges; a lint script fails when it is used elsewhere (REQ-067); text on the gradient 4.5:1.
* Layout check: parameterise `check-app-layout.mjs` by mode (light, dark) and theme (default theme for all screens, all three themes only for dashboard, bug detail, AI panel and AI home); a check that no interactive element is under 44 px at 390 px (REQ-071); axe and the accessibility tree check accept the same parameters (REQ-072).

* Not in this issue: Screen content restyle (I-29, I-30); the AI panel itself (I-36).

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/shell`, `frontend/src/components` (button, input, select, dialog, sheet, tabs, table, card, badge, toast, skeleton, empty state), severity and priority badge component
* E2E and scripts: `e2e/scripts/check-app-layout.mjs` (add the mode and theme matrix), `e2e/scripts/check-app-axe.mjs`, `e2e/scripts/check-a11y-tree.mjs`, gradient lint script
* Depends on: [I-27](I-27-design-tokens-three-themes-light-and-dark-modes-de.md) Design tokens: three themes, light and dark modes, density, motion, type
* Migration: None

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
* Layout and axe runs on the existing screens in light and dark with the new shell show zero serious or critical findings.
* Unit: the badge component renders the word for every level in every theme; gradient lint fails on a planted use.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A shell change touches every screen: run the full layout matrix in CI before merging, and keep behaviour unchanged (existing flows and Newman pass untouched).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 1 Dec 2026, D-126 to D-128)

| Requirement | Evidence |
|---|---|
| REQ-067 | `scripts/check_ai_gradient.py` passes on the product and fails on a planted gradient in a non AI rule, in a mixed selector list, and in a non AI component (`scripts/tests/test_shell_components.py`, 5 tests); runs in the CI frontend job. The gradient is on the top bar mark (`.ai-slot`); white on both stops 4.5:1 (pair `on-solid-ai-slot`, plus the locked `ai-on-gradient` and `ai-gradient-text`). `check-shell-flow.mjs` scans every painted element and finds the gradient only inside `.ai` elements. |
| REQ-068 | One component `components/severity-badge.tsx` (re-exported by `bug-badges.tsx`) used by board, list, detail, release, reports, AI triage and the sign in sample; a Python test fails if a screen draws `sev-` markup itself. Word always printed; border 3:1 and text 4.5:1 in 6 of 6 theme and mode sets (app pairs 45 of 45 per set); the flow computes real contrast on the rendered badges in all 6 sets. |
| REQ-071 | Shared `useFocusTrap` for Dialog, Sheet and the mobile drawer; flow asserts focus in, Tab and Shift+Tab trapped, Escape closes, focus returns to the opener for the bell sheet (1440 and 390) and the drawer (390); every top bar control and drawer link at least 44 px at 390; the layout check keeps the 44 px rule on touch widths and now covers the sheet. Reduced motion: sheet animation uses the motion tokens and the existing global reduced motion rule applies. |
| REQ-072 | `check-app-layout.mjs`: new state "notifications sheet" (all widths, light and dark shards); `check-app-axe.mjs`: every screen at 1440 and 390 in both modes plus the sheet, the drawer, and dashboard and bug detail in teal and coral; `check-a11y-tree.mjs`: shell landmarks (banner, Main navigation, Sections, search, main, AI mark, bell), the sheet as a named modal dialog with focus in and back, `--mode dark`. CI is the judge. |

Checks (all flows and the layout against the production build, D-129): frontend lint, typecheck and build PASS (gate.ps1 -Only frontend); `scripts/tests` 27 run, 26 passed, 1 skipped (needs the backend); contrast app pairs 270 of 270 (45 in each of 6 sets); appearance flow 40 of 40, shell flow 32 of 32, a11y tree PASS; axe 82 scans, 0 violations (every screen at 1440 and 390 in light and dark, the sheet and drawer, dashboard and bug detail in teal and coral), which also covers the dark screens CI shards would; layout 373 states at 390 and 1440 PASS after one fix (the board scrolled sideways because of the screen reader word in the priority tag, D-129). Backend untouched, so pytest and Newman were not rerun. Parity: five key screens captured in `design/review-i28/after-light` and `after-dark` for the owner; the locked baselines are not changed. The 12 other widths of the layout check run in CI. `check_conventions.py`: checked 3, skipped 209 of 212 (unchanged, no new endpoint; D-125).

Not done here by design: the working AI button and panel (I-36), notification content (I-52), table, tab and card restyle (I-29, I-30), a JavaScript unit runner (BL-070).

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-28 (App shell and shared components in the v2 style, severity scale, AI gradient rule). Issue file: docs/issues/I-28-app-shell-and-shared-components-in-the-v2-style-se.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-030, D-044, D-081 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-067, REQ-068, REQ-071, REQ-072.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
