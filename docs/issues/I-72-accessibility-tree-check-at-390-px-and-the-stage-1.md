# I-72 Stage 10: Accessibility tree check at 390 px and the Stage 10 closing pass (BL-038)

**Stage:** 10 | **Size:** M (medium, about 3 hours) | **Batch:** 10.6 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Run the accessibility tree check at 390 px as well as 1440 px for every screen including the new v2 screens, fix what it finds, and prove the stage as a whole (REQ-152, BL-038).

Requirements closed by this issue (1): REQ-152

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-152 | The accessibility tree check runs at 390 px as well (BL-038). | Should | AXE, E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-152:** `check-a11y-tree.mjs` audits every listed screen at 390 and 1440 px, including the new v2 screens, and fails on missing names, landmarks or hidden controls; runs in CI.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-131, REQ-138, REQ-139, REQ-149, REQ-151, REQ-163, REQ-209

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-081, BL-038

## Scope and exclusions

* `check-a11y-tree.mjs` audits every listed screen at both widths and fails on missing names, landmarks or hidden controls; add every Stage 8 to 10 screen; run in CI.
* Fix findings; re run layout, axe and the contrast script in light and dark and the three themes; collect the evidence list of REQ-131, REQ-138, REQ-139, REQ-149, REQ-151, REQ-163 and REQ-209 for the review.
* Report numbers against database figures once more on the large seed; PDF generation test present in CI; share link access rules test present.

## Module ownership and dependencies

* Backend: none
* Frontend: fixes found by the checks
* E2E and scripts: `e2e/scripts/check-a11y-tree.mjs` (390 and 1440 px, all v2 screens), `check-app-axe.mjs`, `check-app-layout.mjs`, `.github/workflows/ci.yml`
* Depends on: [I-66](I-66-report-pdf-export-on-the-server-with-free-tooling.md) Report PDF export on the server with free tooling, [I-67](I-67-report-share-links-and-the-public-shared-report.md) Report share links and the public shared report, [I-68](I-68-scheduled-weekly-reports-in-app.md) Scheduled weekly reports in app, [I-70](I-70-first-run-tours-per-role-and-the-sample-project.md) First run tours per role and the sample project, [I-71](I-71-helpful-empty-states-on-every-list-and-widget.md) Helpful empty states on every list and widget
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
* The tree check at both widths is the deliverable; full gate and CI green on the last commit.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Findings at 390 px can be many; budget for fixes, never loosen the check.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] The Stage 10 review file `docs/reviews/STAGE_10_REVIEW.md` is written by the main session after this issue.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-72 (Accessibility tree check at 390 px and the Stage 10 closing pass (BL-038)). Issue file: docs/issues/I-72-accessibility-tree-check-at-390-px-and-the-stage-1.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-081, BL-038 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-152.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Extra stop: The Stage 10 review file `docs/reviews/STAGE_10_REVIEW.md` is written by the main session after this issue.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
