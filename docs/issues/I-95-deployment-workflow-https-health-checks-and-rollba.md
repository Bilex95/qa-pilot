# I-95 Stage 11B: Deployment workflow, HTTPS, health checks and rollback

**Stage:** 11B | **Size:** L (large, about half a day) | **Batch:** 11B.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11b-launch` | **Status:** Planned

## Goal and requirement IDs

Deploy the chosen free host from `main` after CI passes, serve HTTPS only, and fail or roll back when the health check fails (REQ-204). Requires the owner's approval of I-94 first.

Requirements closed by this issue (1): REQ-204

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-204 | HTTPS, health checks and a deploy workflow from main. | Must | MAN, E2E | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-204:** The public URL serves HTTPS only (HTTP redirects); health endpoints report db and app; a GitHub Actions workflow deploys `main` after CI passes using the host's secret store (no secret in git); a failed health check rolls the release back or fails the workflow; non root images (REQ-063).

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-217

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-100

## Scope and exclusions

* Deploy workflow with environment secrets only, a health check step that fails the workflow and rolls back, a backup taken before each deploy (REQ-217 finished here with the host's own limits written down).
* HTTP redirects to HTTPS; health endpoint reports db and app; cold start behaviour and limits written in the README.
* Seed the demo workspace on the host with `DEMO_MODE=true` and verify the nightly reset runs there.

## Module ownership and dependencies

* Backend: API-001 adds `app` and `scheduler` fields, still public and cheap (503 `db_unavailable` stays); non root images (REQ-063)
* Frontend: none
* E2E and scripts: `.github/workflows/deploy.yml` (deploys `main` after CI passes using the host's secret store, no secret in git), `scripts/deploy-check.*`, host configuration files, README deployment section
* Depends on: [I-92](I-92-general-api-rate-limit-with-a-shared-store-and-the.md) General API rate limit with a shared store and the datetime model guard, [I-93](I-93-demo-mode-nightly-reset-one-click-sign-in-per-role.md) Demo mode: nightly reset, one click sign in per role, banner and tight limits, [I-94](I-94-free-hosting-research-note-and-recommendation-owne.md) Free hosting research note and recommendation (owner decision required)
* Migration: None (API-001 health change only)

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* A deployment to the host succeeds from `main`; a deliberately broken release fails the health check and is rolled back (recorded in the review); no secret in git (secret scan).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Free hosts sleep and expire; the README states the behaviour, and the demo reset timing must account for cold starts.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11b-launch`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] Do not start before the owner approved the hosting choice recorded after I-94.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-95 (Deployment workflow, HTTPS, health checks and rollback). Issue file: docs/issues/I-95-deployment-workflow-https-health-checks-and-rollba.md. Branch stage/11b-launch.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-204.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11b-launch.
Extra stop: Do not start before the owner approved the hosting choice recorded after I-94.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
