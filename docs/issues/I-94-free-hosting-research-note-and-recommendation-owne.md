# I-94 Stage 11B: Free hosting research note and recommendation (owner decision required)

**Stage:** 11B | **Size:** S (small, about 2 hours) | **Batch:** 11B.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

Research the current free hosting for the frontend, backend and PostgreSQL that needs no payment card, propose the most reliable option with its limits (sleep, storage, expiry, cold start), and stop for the owner's approval before any account is created (REQ-203).

Requirements closed by this issue (1): REQ-203

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-203 | The demo runs on free hosting with no card. | Must | MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-203:** The host for frontend, backend and PostgreSQL is chosen from a research note listing current free limits (sleep, storage, expiry) and needs no payment card; the choice is proposed to the product owner and no account is created before approval (D-100); limits and the cold start behaviour are written in the README.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-100

## Scope and exclusions

* For each candidate list free limits with the date checked and the source link, card requirement, region, HTTPS, secret store, scheduled job support, backup limits, and how the nightly demo reset and the scheduler would run there.
* Recommend one option and one fallback, name the risks (free tier changes) and the exit plan; update `docs/FREE_SERVICES.md`.
* Do not create any account, project or token.

## Module ownership and dependencies

* Backend: none
* Frontend: none
* E2E and scripts: `docs/reviews/HOSTING_OPTIONS.md` (the research note), README hosting section draft
* Depends on: the Stage 11A review gate only
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Manual: the note has a checked date and source links for every limit stated.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Limits change often; the note carries dates and the review repeats the check just before deployment.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] STOP after the note: the main session asks the product owner to approve the hosting choice (D-100). No account is created in this issue.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-94 (Free hosting research note and recommendation (owner decision required)). Issue file: docs/issues/I-94-free-hosting-research-note-and-recommendation-owne.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-203.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Extra stop: STOP after the note: the main session asks the product owner to approve the hosting choice (D-100). No account is created in this issue.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
