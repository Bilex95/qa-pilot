# I-82 Stage 11A: Jira: two way sync of status and comments with conflict rules

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Keep status and comments in sync between QA Pilot and Jira under the written conflict rules, with every conflict recorded (REQ-176).

Requirements closed by this issue (1): REQ-176

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-176 | Jira: two way sync with clear conflict rules. | Should | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-176:** Status and comments sync both ways through a mapping table of statuses; rules (D-099): the last write wins per field within a 5 minute window, status conflicts prefer QA Pilot's workflow and are reverted in Jira with a note, comments are append only and never edited remotely, and loops are prevented by an origin marker; each conflict is recorded in an integration log shown to Org Admin and QA Lead; tests replay conflicting events from fixtures.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099

## Scope and exclusions

* API-342 receiver (401 `webhook_signature_invalid`, dedupe, rate limit); outgoing sync on status change and new comment; mapping table from I-81.
* Rules from D-099: last write wins per field within a 5 minute window; QA Pilot workflow wins status conflicts; comments never edited remotely; origin marker stops loops.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/jira/sync` (webhook receiver with shared secret path token and header secret, last write wins per field within 5 minutes, status conflicts prefer QA Pilot and are reverted in Jira with a note, comments append only, loop prevention by origin marker, integration log)
* Frontend: conflict and error log on the Jira section for Org Admin and QA Lead (SCR-41)
* E2E and scripts: conflict replay fixtures, `e2e/scripts/check-jira-flow.mjs`
* Depends on: [I-81](I-81-jira-cloud-connect-and-link-bugs-to-jira-issues.md) Jira Cloud: connect and link bugs to Jira issues
* Migration: `v2_jira_sync_state` (origin marker and last write times on ExternalLink)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-342 | POST | `/public/integrations/jira/webhook` | Public (shared secret in the URL path token and a header secret) | +sig, conflict replay fixtures, loop prevention, +rate |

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
* Replay conflicting events from fixtures: simultaneous status change, comment echo, deleted remote issue, disallowed transition; each conflict logged.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Loops and double writes are the classic failure; test the echo of every outgoing change.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-82 (Jira: two way sync of status and comments with conflict rules). Issue file: docs/issues/I-82-jira-two-way-sync-of-status-and-comments-with-conf.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-176; API-342.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
