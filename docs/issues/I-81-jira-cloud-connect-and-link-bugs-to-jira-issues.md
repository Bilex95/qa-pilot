# I-81 Stage 11A: Jira Cloud: connect and link bugs to Jira issues

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Connect a Jira Cloud site (a free developer instance for manual testing) and link a bug to or create a Jira issue, with the link showing on both sides (REQ-175).

Requirements closed by this issue (1): REQ-175

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-175 | Jira Cloud: connect and link. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-175:** An Org Admin connects a Jira Cloud site with an API token or OAuth app stored encrypted (free developer instance for testing); a bug can be linked to or create a Jira issue in a mapped project; links show on both sides; failures are visible and retryable; Disconnect stops sync and keeps the links.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-100

## Scope and exclusions

* API-336 create or link (409 `integration_not_connected`, 502 `integration_error` retryable); Disconnect stops sync and keeps the links; failures visible and retryable.
* Status mapping table between QA Pilot categories and Jira statuses, stored for I-82.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/jira` (site url https and SSRF guard, API token or OAuth app stored encrypted, create or link an issue, status map storage)
* Frontend: Jira section of the integration detail (project and status mapping), Jira actions on the bug links panel (SCR-10)
* E2E and scripts: recorded Jira fixtures, `e2e/scripts/check-jira-flow.mjs`
* Depends on: [I-74](I-74-integration-framework-connect-test-disconnect-mapp.md) Integration framework: connect, test, disconnect, mappings, log and the integration detail screen
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-336 | POST | `{O}/bugs/{bug_id}/jira-issue` | `bug.update_fields` (OA, QL, QE, DEV) | T, fixtures |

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
* Fixtures for create, link, unknown key, 401 from Jira, rate limit; SSRF test on the site URL; token never returned.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Jira Cloud auth options change; keep the API token path as the tested default and document OAuth as the later option.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-81 (Jira Cloud: connect and link bugs to Jira issues). Issue file: docs/issues/I-81-jira-cloud-connect-and-link-bugs-to-jira-issues.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-175; API-336.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
