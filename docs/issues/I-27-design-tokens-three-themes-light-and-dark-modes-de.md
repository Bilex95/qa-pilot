# I-27 Stage 8: Design tokens: three themes, light and dark modes, density, motion, type

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built, CI pending

## Goal and requirement IDs

Replace the v1 tokens with the v2 token set from the locked prototype: three brand themes (indigo, deep teal, warm coral) switching at runtime, light, dark and system modes with no flash on first paint, comfortable and compact density, one motion token that reduced motion switches off, a self hosted sans family with tabular numbers, and the script that proves every token pair meets WCAG AA.

Requirements closed by this issue (6): REQ-064, REQ-065, REQ-066, REQ-069, REQ-070, REQ-074

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-064 | Three brand themes (indigo, deep teal, warm coral) switch at runtime; the owner picks the default after Stage 7. | Must | UNIT, E2E | feature |
| REQ-065 | Light, dark and system colour modes. | Must | E2E, AXE | feature |
| REQ-066 | Comfortable and compact density. | Should | E2E | feature |
| REQ-069 | Motion is 150 to 250 ms, purposeful and switched off by reduced motion. | Should | E2E | process or design requirement, evidence from this issue |
| REQ-070 | Every text and UI token pair meets WCAG AA in all three themes and both modes. | Must | UNIT | process or design requirement, evidence from this issue |
| REQ-074 | Modern type, layered surfaces and tabular numbers. | Should | MAN, E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-064:** A `data-theme` attribute switches every token (primary, focus, link, chart accent) with no reload; the choice is stored per user and restored on the next sign in; the unchosen themes stay selectable until the owner removes them; every screen renders in all three themes with no hard coded colour (a lint script fails on a hex value outside the token file).
* **REQ-065:** Setting `system` follows `prefers-color-scheme` live; `light` and `dark` override it; no flash of the wrong mode on first paint (mode applied before hydration); every screen is checked in both modes by the layout run.
* **REQ-066:** A user setting changes row height and padding tokens only; compact keeps every target at least 44 px on touch widths (below 1024 px the setting has no effect on target size); the choice persists per user.
* **REQ-069:** Transitions, skeleton shimmer, save confirmation and board drag feedback have durations from 150 to 250 ms from one token; with `prefers-reduced-motion: reduce` they are 0 ms or an instant state change and no shimmer loops; a Playwright check emulates reduced motion and reads computed durations.
* **REQ-070:** A script computes contrast for every foreground and background pair in `TOKENS`, for 3 themes x 2 modes, and fails below 4.5:1 text, 3:1 large text and UI boundaries; the report is attached to each stage review.
* **REQ-074:** One sans family (Inter or Geist) is served from the app itself (no third party font request); metrics, counts and tables use tabular numerals; cards use the shared elevation and 1 px border tokens; headings follow the type scale in the prototype.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-044, D-081, D-089

## Scope and exclusions

* One token source file with `data-theme` and `data-mode` attributes; mode applied by a tiny inline script before hydration (no flash); system mode follows `prefers-color-scheme` live.
* UserPreference table and API-234 and API-235; the choice is stored per user and restored on the next sign in (the signed out default is the owner's chosen theme from the Stage 7 gate).
* Density tokens (row height and padding only); below 1024 px the setting has no effect on target size (44 px stays).
* Motion token 150 to 250 ms; reduced motion makes durations 0 and stops shimmer loops.
* Font served from the app (Inter or Geist as the prototype uses), `font-variant-numeric: tabular-nums` on metrics, counts and tables, no third party font request.
* Contrast script (REQ-070): every foreground and background pair in the token source for 3 themes by 2 modes; fails below 4.5:1 text, 3:1 large text and UI boundaries; the report is attached to the stage review.
* Lint script: fails on a hex colour outside the token file (REQ-064).
* A quick switch for theme, mode and density in the shell user menu so the preference is usable before the Settings area (SCR-45) exists in Stage 9.

* Not in this issue: Restyling components and screens (I-28 to I-30). SCR-45 appearance tab (I-52).

## Module ownership and dependencies

* Backend: `backend/app/modules/auth` (preferences routes, schema), `backend/app/modules/auth/tests`
* Frontend: `frontend/src/modules/shell` (theme provider, pre hydration script), `frontend/src/app/app.css`, the token source file (see `design/TOKENS.md`) and the generated `globals.css` (skill qa-pilot-ui-checks), `frontend/src/lib/preferences`
* E2E and scripts: `scripts/check-contrast.*` (new contrast script), a lint script for hard coded colours, `e2e/scripts/check-app-layout.mjs` mode and theme parameters
* Depends on: the Stage 7 (design lock approved) gate only
* Migration: `v2_user_preferences` (UserPreference: theme, color_mode, density per user)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-234 | GET | `/auth/me/preferences` | `appearance.manage_own` (all) | T (only own data) |
| API-235 | PUT | `/auth/me/preferences` | `appearance.manage_own` (all) | T |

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
* Playwright: switch theme and mode without reload, reload keeps the choice, system mode follows an emulated `prefers-color-scheme`, reduced motion emulated and computed durations read (REQ-069).
* Unit: contrast script passes on the shipped tokens and fails on a deliberately bad pair; lint fails on a planted hex.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The token file is the base of every later screen; keep names stable. A contrast failure in the owner's chosen theme blocks the issue: fix the token, never relax the script.

## Notes and assumptions

* Theme default is the owner's choice after Stage 7; this issue reads it from the locked prototype, it does not decide it.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 30 Nov 2026, D-120 to D-124)

| Requirement | Evidence |
|---|---|
| REQ-064 | `data-theme` switches `--brand`, `--focus`, `--link`, `--series-*` from `tokens.css`; `check-appearance-flow.mjs` clicks all three themes in both modes in the user menu with no reload (window marker kept) and reads `--brand` for each (6 of 6). Account copy: API-234 and API-235 (pytest `test_preferences_api.py`, Newman Appearance folder), restored with no local copy (flow). Default indigo (D-114). Hex lint: `scripts/check_no_hex.py` (fails on a planted hex, `scripts/tests`), run in the CI frontend job. |
| REQ-065 | Boot script in `<head>`: flow blocks every script chunk and the attributes are already right (4 stored cases, first visit). System follows an emulated `prefers-color-scheme` live with no reload, `dark` overrides a light system. Layout shard `--mode dark` and axe in light and dark in CI. |
| REQ-066 | Compact: control 32, row padding 6, nav 32 at 1440; at 390 every target stays at least 44 px (flow). Comfortable 36 and 10 (D-123). Choice persists per user (API-235). |
| REQ-069 | Tokens 150, 200 and 250 ms; button transition 150 ms computed; reduced motion emulated: transition 0 ms, shimmer `none`; `data-motion="reduced"` also 0 s (flow). |
| REQ-070 | `check_contrast_v2.py`: 208 of 208 in each of 6 sets (1248), app only pairs 15 of 15 in each of 6 (90); unit tests prove it fails on a bad pair in a tokens file and in a pairs file. Reports `design/CONTRAST_V2.md` and `design/CONTRAST_V2_APP.md`. |
| REQ-074 | Inter through `next/font` (flow: font family Inter, zero third party requests); tabular numerals on tables (flow); cards and panels take `--shadow-1` and the 1 px border. |

Checks: ruff clean, mypy clean (175 files), pytest 2020 passed and 1 failed in the full run (the tenancy review list needed `get_preferences`, fixed; the touched files then 319 passed), frontend lint, typecheck and build PASS, Newman 638 requests and 1106 assertions with 0 failed (reseeded first), `scripts/tests` 8 of 8, appearance flow 40 of 40. Axe locally: 34 of 34 light states clean (1440 and 390), dark 1440 clean on the first 10 screens (stopped there, the dev server took minutes per screen); the full dark run and the dark and teal compact layout shards run in CI. The layout check was not run locally (CI is the judge). The version 1 parity screenshots now differ in colour (D-120); the layout check and CI are the judge.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-27 (Design tokens: three themes, light and dark modes, density, motion, type). Issue file: docs/issues/I-27-design-tokens-three-themes-light-and-dark-modes-de.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-044, D-081, D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-064, REQ-065, REQ-066, REQ-069, REQ-070, REQ-074; API-234, API-235.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
