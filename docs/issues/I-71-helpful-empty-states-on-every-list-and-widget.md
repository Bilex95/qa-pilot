# I-71 Stage 10: Helpful empty states on every list and widget

**Stage:** 10 | **Size:** M (medium, about 3 hours) | **Batch:** 10.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Every list and dashboard widget shows, when empty, what it is, the one next step the role can take (a Viewer sees an explanation and no create button) and a guide link (REQ-163).

Requirements closed by this issue (1): REQ-163

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-163 | Helpful empty states explain the screen and offer the next step. | Must | E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-163:** Every list and dashboard widget shows, when empty, one sentence of what it is, one primary next step (role aware: a Viewer sees an explanation without a create button) and a guide link; a layout check asserts the empty state on every screen in `check-app-layout.mjs`.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089

## Scope and exclusions

* Inventory of every list and widget (v1 and v2) in a table in this issue's review; one shared component; wire the guide links to the I-69 articles; extend the layout check with an empty fixture org so each screen is asserted empty.

## Module ownership and dependencies

* Backend: none
* Frontend: every list and dashboard widget in `frontend/src/modules/*`, one `EmptyState` component (one sentence, one role aware next step, a guide link)
* E2E and scripts: `e2e/scripts/check-app-layout.mjs` (assert the empty state on every screen), `check-empty-states.mjs`
* Depends on: [I-57](I-57-requirement-records-and-links-on-test-cases.md) Requirement records and links on test cases, [I-58](I-58-test-plans-and-milestones.md) Test plans and milestones, [I-60](I-60-exploratory-sessions-with-charter-timer-notes-and.md) Exploratory sessions with charter, timer, notes and bugs raised, [I-63](I-63-dashboard-widgets-coverage-flaky-readiness-history.md) Dashboard widgets: coverage, flaky, readiness history, milestones, My work, click through, [I-64](I-64-written-qa-report-data-snapshot-template-narrative.md) Written QA report: data snapshot, template narrative, verdict, list and create, [I-69](I-69-guide-centre-and-the-required-articles.md) Guide centre and the required articles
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
* Layout check asserts the empty state on every screen; a Viewer never sees a create button in an empty state.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* an empty org fixture created by the layout check
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Screens added after this issue must follow the component; the lint rule from I-28 gains a check that lists use it.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-71 (Helpful empty states on every list and widget). Issue file: docs/issues/I-71-helpful-empty-states-on-every-list-and-widget.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-163.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
