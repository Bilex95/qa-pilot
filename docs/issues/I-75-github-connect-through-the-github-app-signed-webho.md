# I-75 Stage 11A: GitHub: connect through the GitHub App, signed webhooks, commits and pull requests linked to bugs

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

An Org Admin installs the free GitHub App for chosen repositories and maps them to projects; commits and pull requests that mention a bug key appear on that bug (REQ-165, REQ-166).

Requirements closed by this issue (2): REQ-165, REQ-166

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-165 | GitHub: connect a repository through a GitHub App. | Must | API, UNIT | feature |
| REQ-166 | GitHub: commits and pull requests are linked to bugs by key. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-165:** An Org Admin installs the free GitHub App for chosen repositories and maps them to projects; installation ids and tokens are stored encrypted; incoming webhooks are verified by the App's secret (401 `webhook_signature_invalid`) and matched to the org by installation id only; a repository mapped in org A cannot affect org B.
* **REQ-166:** A bug key such as `MOB-12` in a commit message, branch name or PR title or body links that commit or PR to the bug in the same org; links show on the bug with title, author name, state and URL; keys of another org or unknown keys are ignored; replays of an event do not duplicate links; a bug page shows the links to every role that can read it.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-100

## Scope and exclusions

* Webhook receiver API-339: constant time signature check (401 `webhook_signature_invalid`), 5 minute replay window, delivery id dedupe, the org found only through the installation id, body size cap, per source rate limit.
* Link by key: keys of another org or unknown keys are ignored; replays never duplicate links; API-334 lists links for any role that can read the bug.
* A repository mapped in org A cannot affect org B (cross tenant test with two installations).

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/github` (App install, installation token cache encrypted, webhook receiver with `X-Hub-Signature-256`, key parser for `MOB-12` in commits, branches, PR titles and bodies)
* Frontend: bug detail links panel (SCR-10) with title, author name, state and URL; GitHub section of the integration detail
* E2E and scripts: recorded GitHub event fixtures, `e2e/scripts/check-github-flow.mjs`, parity capture of the links panel
* Depends on: [I-74](I-74-integration-framework-connect-test-disconnect-mapp.md) Integration framework: connect, test, disconnect, mappings, log and the integration detail screen
* Migration: `v2_external_links` (ExternalLink for commits, pull requests and issues; repository mapping rows)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-334 | GET | `{O}/bugs/{bug_id}/links` | `bug.read` (all) | T |
| API-339 | POST | `/public/integrations/github/webhook` | Public (GitHub signature `X-Hub-Signature-256`) | +sig, replay (same delivery id ignored), cross org (installation id only), +rate |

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
* Recorded fixtures: push, pull request opened and edited, replayed delivery, wrong signature, unknown installation, foreign key.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `github_fixtures`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* GitHub App settings (private key, webhook secret) are environment secrets for the platform; document the manual registration steps in the guide and keep the registration free.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-75 (GitHub: connect through the GitHub App, signed webhooks, commits and pull requests linked to bugs). Issue file: docs/issues/I-75-github-connect-through-the-github-app-signed-webho.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-165, REQ-166; API-334, API-339.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
