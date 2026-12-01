# I-29 Stage 8: Restyle existing screens, part 1: bugs, board, bug detail, new bug, tests and runs

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built (1 Dec 2026, D-137)

## Goal and requirement IDs

Restyle SCR-08 Bug list, SCR-09 Kanban board, SCR-10 Bug detail, SCR-11 New bug, SCR-12 Test suites, SCR-13 Test case editor, SCR-14 Test runs and SCR-15 Test run execution to the locked v2 design without changing behaviour. REQ-073 is closed by I-30 once part 2 is done.

Requirements closed by this issue: none (it builds toward requirements closed by the issues named in its notes).

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-073

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-044, D-067

## Scope and exclusions

* Apply the v2 components, tokens, severity badge and layered cards to each listed screen; keep every existing DOM hook the flows and layout states use, or update the scripts in the same commit.
* Update parity screenshots to v2 at 1440 and 390 px in light and dark; compare each with the prototype and list differences in the review.
* No behaviour change: existing Playwright flows, Newman and pytest pass unchanged (REQ-073).

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/bugs`, `board`, `testing`
* E2E and scripts: parity captures `capture-bugs-parity.mjs`, `capture-board-parity.mjs`, `capture-bug-detail-parity.mjs`, `capture-tests-parity.mjs`, `capture-runs-parity.mjs`; layout states updated
* Depends on: [I-28](I-28-app-shell-and-shared-components-in-the-v2-style-se.md) App shell and shared components in the v2 style, severity scale, AI gradient rule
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
* Existing flow scripts for these screens pass unchanged.
* Layout and axe in light and dark for each screen; accessibility tree check unchanged.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The board drag and the bug detail inline edit rely on DOM structure; re run their flows first.

## Notes and assumptions

* This issue closes no requirement alone; it contributes to REQ-073, closed in I-30.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 1 Dec 2026, D-137)

| Item | Evidence |
|---|---|
| REQ-073 (evidence, closed by I-30) | The eight screens (bug list, board, bug detail, New bug, test suites, case editor, test runs, run execution) take the prototype's rules from one block in `frontend/src/app/app.css`. No markup, behaviour or data changed (the only TSX edit drops inline heading sizes on the bug detail). The v1 flows `check-bugs-flow`, `check-board-flow`, `check-bug-detail-flow`, `check-tests-flow` and `check-runs-flow` run unchanged against the production build. |
| Parity | Before and after pairs, 8 screens at 1440 and 390, light and dark, in `design/review-i29/before-*` and `after-*` (script `e2e/scripts/capture-i29-pairs.mjs`). Against `design/screenshots-v2/all-1440-light`: table header, view tabs, filter row, board column and card, bug detail sections, Expected and Actual boxes, suite list and the run readout now match. Accepted differences: shell items of other issues (Ask QA Pilot, My work, AI home), the QA report panel on the run screen, the AI panel gradient edge, and P2 and P3 tags keep their severity colours (D-126). No locked baseline or parity baseline was replaced. |
| Found while checking | The first draft set `.split` columns for every width and `.panel-body` padding for every width, which undid the version 1 mobile rules (the 390 px bug detail overflowed). Both are now conditional (`min-width: 1181px`, and the 400 px rule restored). The appearance flow caught a hard coded td padding that ignored the density token; the token stays. |
| Checks | See PROGRESS and the report of the run: frontend lint, typecheck and build pass; hex lint and gradient lint pass; flows against the production build; layout at 390 and 1440; axe in light and dark. |

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-29 (Restyle existing screens, part 1: bugs, board, bug detail, new bug, tests and runs). Issue file: docs/issues/I-29-restyle-existing-screens-part-1-bugs-board-bug-det.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-044, D-067 (Grep docs/DECISIONS.md, read only that range).
Closes: no requirement.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
