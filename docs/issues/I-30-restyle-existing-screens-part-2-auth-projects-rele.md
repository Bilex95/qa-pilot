# I-30 Stage 8: Restyle existing screens, part 2: auth, projects, releases, dashboard, reports, members, settings, AI usage

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned

## Goal and requirement IDs

Restyle SCR-01 to SCR-07, SCR-16 to SCR-22 to the locked v2 design without changing behaviour, then produce the whole product parity comparison against `approved-v2.html` and close REQ-073.

Requirements closed by this issue (1): REQ-073

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-073 | Every existing screen is restyled to the locked v2 design without changing behaviour. | Must | E2E, MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-073:** Existing flows, Newman and pytest pass unchanged; parity screenshots at 1440 and 390 px, light and dark, are compared with `approved-v2.html` and differences are listed in the stage review.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-044, D-067

## Scope and exclusions

* Login, register, org setup, accept invitation, projects, project overview, releases, release detail, reports, members, settings tabs, AI usage and not found, restyled with the v2 components.
* Run the full parity capture for all 22 existing screens at 1440 and 390 px in light and dark and list every difference with a verdict in the stage review (REQ-073).
* All existing flows, Newman and pytest unchanged and green; the lint and contrast scripts green.

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/auth`, `projects`, `releases`, `dashboard`, `members`, `settings`, `orgs`, `ai`, `frontend/src/app/not-found.tsx`
* E2E and scripts: parity captures for the same areas; the parity report in the stage review
* Depends on: [I-29](I-29-restyle-existing-screens-part-1-bugs-board-bug-det.md) Restyle existing screens, part 1: bugs, board, bug detail, new bug, tests and runs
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
* Every existing flow script passes unchanged.
* Layout, axe and accessibility tree checks green for all existing screens in light and dark.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The dashboard charts need v2 colours that keep 3:1 against the surface; check them in all three themes.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 7 Dec 2026, D-144)

| Item | Evidence |
|---|---|
| REQ-073 | The remaining screens (sign in, register, forgot and reset password, accept invitation, org setup, dashboard, reports, projects, project overview, releases, release detail, members, settings, AI usage, not found) take the prototype's shared rules from the I-30 block in `frontend/src/app/app.css`. No markup, behaviour or data changed; every existing flow script runs unchanged against the production build. |
| Parity | 13 screens at 1440 and 390, light and dark, before and after: `design/review-i30/before-*` and `after-*` (script `e2e/scripts/capture-i30-pairs.mjs`, production build). Against `design/screenshots-v2/all-1440-light/dashboard.png`: figure cards, panels, severity bars, chart marks and headings match. Differences are listed in D-144 (features of other issues). No locked baseline or `e2e/parity` file was replaced. |
| Found while checking | The version 1 banner variant rules kept coloured text over the new rule (seen in the settings pair, dark); fixed by setting the colour on each variant. |
| Checks | Quoted from `scripts/gate-report.sh` in the report of the run: pytest, newman (reseed ran), frontend, layout, axe, flows, conventions. |

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-30 (Restyle existing screens, part 2: auth, projects, releases, dashboard, reports, members, settings, AI usage). Issue file: docs/issues/I-30-restyle-existing-screens-part-2-auth-projects-rele.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-044, D-067 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-073.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
