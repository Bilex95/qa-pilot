# I-97 Stage 11B: Final QA report v2, README and CHANGELOG, live smoke tests

**Stage:** 11B | **Size:** L (large, about half a day) | **Batch:** 11B.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

Close the version with evidence: every REQ-001 to REQ-218 Verified or listed with a reason, live smoke tests against the deployed demo, a current README (quick start, demo link, architecture, how to use your own AI by key and MCP, free hosting limits) and a CHANGELOG of v2.0.0 by stage (REQ-206, REQ-207).

Requirements closed by this issue (2): REQ-206, REQ-207

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-206 | The final QA report v2 and live smoke tests. | Must | MAN | process or design requirement, evidence from this issue |
| REQ-207 | README and CHANGELOG are current. | Must | MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-206:** `docs/reviews/FINAL_QA_REPORT.md` is extended to every REQ-001 to REQ-218 with status Verified and evidence; live smoke tests against the deployed demo (sign in, one AI feature, MCP connect, CI import) pass and are recorded; any requirement not Verified is listed with the reason; the clean clone check is repeated.
* **REQ-207:** README has quick start, the demo link, architecture, how to use your own AI (key and MCP) and the free hosting limits; CHANGELOG lists v2.0.0 changes by stage; the quick start passes the clean clone check.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-215, REQ-217

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-100, D-081

## Scope and exclusions

* Extend the final QA report with a row per requirement, its status and evidence (test name, screenshot or review section) using the stage reviews; any requirement not Verified is listed with the reason and a backlog id.
* Live smoke tests on the deployed demo: sign in as a role, one AI feature, an MCP connection from a client, one CI import; record the output.
* Repeat the clean clone check from the README; write the launch checklist and a summary for the product owner.

## Module ownership and dependencies

* Backend: none
* Frontend: none
* E2E and scripts: `docs/reviews/FINAL_QA_REPORT.md` (extended to REQ-001 to REQ-218), `README.md`, `CHANGELOG.md`, `e2e/scripts/smoke-live-demo.mjs` (sign in, one AI feature, MCP connect, CI import), clean clone check
* Depends on: [I-96](I-96-security-pass-on-the-deployed-demo.md) Security pass on the deployed demo, [I-91](I-91-pricing-page-annual-toggle-comparison-table-and-th.md) Pricing page, annual toggle, comparison table and the waitlist
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* The smoke script passes against the live URL; the clean clone check passes; `check_traceability.py` shows REQ-064 to REQ-218 all with evidence.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A requirement that cannot be verified as written (see STAGE_PLAN_NOTES) must be reported as such, never marked Verified without evidence.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] The Stage 11B review `docs/reviews/STAGE_11B_REVIEW.md` and the v2.0.0 tag are done by the main session after the owner's final approval.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-97 (Final QA report v2, README and CHANGELOG, live smoke tests). Issue file: docs/issues/I-97-final-qa-report-v2-readme-and-changelog-live-smoke.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-100, D-081 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-206, REQ-207.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Extra stop: The Stage 11B review `docs/reviews/STAGE_11B_REVIEW.md` and the v2.0.0 tag are done by the main session after the owner's final approval.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
