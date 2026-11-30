# I-76 Stage 11A: GitHub: create an issue from a bug, merged pull request moves the bug to Ready for Retest

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Create a GitHub issue from a bug with a link back, and optionally move a bug to Ready for Retest when its linked pull request merges (REQ-167, REQ-168).

Requirements closed by this issue (2): REQ-167, REQ-168

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-167 | GitHub: create an issue from a bug. | Should | API, E2E | feature |
| REQ-168 | GitHub: a merged pull request moves the bug to Ready for Retest. | Must | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-167:** A button on the bug (roles that can edit bugs) creates a GitHub issue in the mapped repository with title, steps, expected, actual and a link back, stores the link, and does not send comments or attachments; failure shows a retryable message; one issue per bug (409 on a second).
* **REQ-168:** When a linked PR merges, a bug in a workflow state that allows the move goes to Ready for Retest through the normal workflow rules, with an activity note naming the PR and actor "GitHub"; the rule is configurable per project (off, on) and audited; a bug that is already closed is left alone; no move when the transition is not allowed (an activity note says why).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-005, D-099

## Scope and exclusions

* API-335: title, steps, expected, actual and a link back; no comments or attachments sent; one issue per bug (409 `issue_exists`); a failure is 502 `integration_error` and retryable.
* API-337 and API-338 per project rule (off by default, audited); on merge the move uses the workflow rules, activity names the PR and actor GitHub; closed bugs are left alone; a refused transition leaves an activity note with the reason.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/github`, `backend/app/modules/bugs` (transition through the normal workflow rules with actor GitHub)
* Frontend: Create GitHub issue button on the bug detail (SCR-10), project overview rule toggle for Org Admins (SCR-07)
* E2E and scripts: `e2e/scripts/check-github-flow.mjs`
* Depends on: [I-75](I-75-github-connect-through-the-github-app-signed-webho.md) GitHub: connect through the GitHub App, signed webhooks, commits and pull requests linked to bugs
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-335 | POST | `{O}/bugs/{bug_id}/github-issue` | `bug.update_fields` (OA, QL, QE, DEV) | T, fixtures, no comments or attachments sent |
| API-337 | GET | `{O}/projects/{project_id}/integration-rules` | `integration.read` (OA, QL) | T |
| API-338 | PUT | `{O}/projects/{project_id}/integration-rules` | `integration.manage` (OA) | T |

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
* Rule on and off; closed bug; disallowed transition note; issue create failure retry; no attachment bytes in the outgoing payload (assert).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Per project rule needs the auto transition to respect required fields (I-47); if a field is missing the move is refused with a note, not forced.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-76 (GitHub: create an issue from a bug, merged pull request moves the bug to Ready for Retest). Issue file: docs/issues/I-76-github-create-an-issue-from-a-bug-merged-pull-requ.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-005, D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-167, REQ-168; API-335, API-337, API-338.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
