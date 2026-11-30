# I-69 Stage 10: Guide centre and the required articles

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

A guide centre inside the app with the required articles, reviewable as files in the repository and available offline with no external call (REQ-159, REQ-160).

Requirements closed by this issue (2): REQ-159, REQ-160

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-159 | A guide centre lives inside the app. | Must | E2E, AXE | process or design requirement, evidence from this issue |
| REQ-160 | The guide has the required articles. | Must | UNIT, E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-159:** A Guide entry in the navigation (all roles) opens a searchable list of articles grouped by topic and a reader with headings, a contents list and "next article"; articles are plain content files in the repository (reviewable in pull requests), rendered safely (no raw HTML); available offline in the app with no external call; a contextual "Learn more" link on screens opens the matching article.
* **REQ-160:** Articles exist and are non empty: what QA Pilot is; first hour for each of the five roles; how to test a web app with QA Pilot from plan to report; how AI works and what data it sees (accurate against AI_SPEC and the actual fields sent); how to use your own AI (API key and MCP); how to connect GitHub, Slack, CI and Jira; each has an owner field and a "last reviewed" date; a test checks every article exists, links resolve and none contains a secret.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089

## Scope and exclusions

* Articles: what QA Pilot is; first hour for each of the five roles; how to test a web app with QA Pilot from plan to report; how AI works and what data it sees (generated from the AI data sent constants so it cannot drift); how to use your own AI (key and MCP, marked as arriving where it is not built yet); how to connect GitHub, Slack and CI (marked as arriving until Stage 11A; I-88 and the 11A issues update them); the Jira section is marked as arriving later, after the demo (D-113).
* Search over titles and headings, a contents list, next article, contextual Learn more links wired to the matching article from the main screens.
* Each article has an owner and a last reviewed date; a test checks every article exists, internal links resolve, headings are in order and no secret pattern appears.
* Rendering: a small markdown renderer that refuses raw HTML.

## Module ownership and dependencies

* Backend: none (content files are rendered by the frontend; an owner and last reviewed date live in each file header)
* Frontend: `frontend/src/modules/guide` (list, search, reader with contents list and next article), content files under `frontend/content/guide/*.md` rendered safely (no raw HTML)
* E2E and scripts: `e2e/scripts/check-guide-flow.mjs`, `check-guide-content.mjs` (articles exist, links resolve, no secret), parity captures
* Depends on: the Stage 9 review gate only
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-66 | Guide centre | `/o/{org}/guide` | all (`guide.read`) | default (search, topics, articles with owner and last reviewed), no results, loading, error | ``guide`` |
| SCR-67 | Guide article | `/o/{org}/guide/{slug}` | all | default (headings, contents list, Next article, Learn more targets), not found, loading | ``guide-article`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``guide``, ``guide-article``.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Content test; keyboard path through the reader; layout states for list, no results and reader at nine widths.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Articles that describe unbuilt features mislead; each article states its stage status, and the 11A issues own the update.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-69 (Guide centre and the required articles). Issue file: docs/issues/I-69-guide-centre-and-the-required-articles.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-159, REQ-160; SCR-66, SCR-67.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
