# I-96 Stage 11B: Security pass on the deployed demo

**Stage:** 11B | **Size:** M (medium, about 3 hours) | **Batch:** 11B.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

Verify the deployed demo from the outside: headers (CSP, nosniff, referrer policy, frame deny, HSTS), CORS, rate limits, secret scan, dependency audit and CodeQL with no open alerts, and re check the share link, MCP and API key endpoints (REQ-205).

Requirements closed by this issue (1): REQ-205

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-205 | A security pass on the deployed demo. | Must | MAN, API | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-205:** Headers (CSP, nosniff, referrer policy, frame deny, HSTS) and CORS verified on the live URL; rate limits active; secret scan clean; `npm audit` and `pip-audit` with no critical findings; CodeQL on main with zero open alerts; share link, MCP and API key endpoints re checked from outside; results recorded.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-073, D-081

## Scope and exclusions

* Run the checks against the live URL and record results; `npm audit` and `pip-audit` with no critical findings; CodeQL on `main` with zero open alerts; secret scan clean.
* Re test the public surfaces from outside: share link headers and expiry, MCP key auth and cross tenant, API key scopes, demo sign in limits, waitlist rate limit.
* Fix every finding with an obvious fix and log the rest as decisions or blockers.

## Module ownership and dependencies

* Backend: fixes found by the pass
* Frontend: fixes found by the pass
* E2E and scripts: `scripts/security-pass.*` (header, CORS and endpoint checks against a URL), `docs/reviews/SECURITY_PASS.md`
* Depends on: [I-95](I-95-deployment-workflow-https-health-checks-and-rollba.md) Deployment workflow, HTTPS, health checks and rollback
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
* The results table in the review is the deliverable; every public endpoint of `API_INVENTORY.md` section 9 is exercised once from outside.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Findings can need product decisions (CSP strictness versus the annotation canvas); stop and report those rather than loosen a header.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-96 (Security pass on the deployed demo). Issue file: docs/issues/I-96-security-pass-on-the-deployed-demo.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-073, D-081 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-205.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
