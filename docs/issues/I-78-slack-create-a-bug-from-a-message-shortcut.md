# I-78 Stage 11A: Slack: create a bug from a message shortcut

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

A Slack message shortcut opens a prefilled bug form in Slack and creates the bug as the mapped member, within free app limits (REQ-170, a Could requirement; if free limits block it the card says so and the feature stays off).

Requirements closed by this issue (1): REQ-170

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-170 | Slack: create a bug from a message. | Could | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-170:** A message shortcut opens a prefilled bug form in Slack within free app limits; requests are verified with the Slack signing secret (401 `webhook_signature_invalid`) and the Slack user is mapped to a member by email; an unmapped user gets a safe message and no bug; the bug is created as that member under their role; if the free plan limits block it the card says so and the feature stays off (documented).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-089

## Scope and exclusions

* API-340 events and API-341 interactive: verified with the Slack signing secret and timestamp (401 `webhook_signature_invalid`); an unmapped Slack user gets a safe message and no bug; the bug is created under that member's role and project permissions.
* A written feasibility check at the start: if the free Slack plan cannot support message shortcuts, build the endpoints and tests, keep the feature off with the documented reason, and record a decision.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/slack` (event URL check, interactive payload, signing secret check, user mapped by email, bug created as that member under their role)
* Frontend: Slack section note when free plan limits block the feature
* E2E and scripts: recorded signed fixtures
* Depends on: [I-77](I-77-slack-post-chosen-events-to-channels-and-deliver-s.md) Slack: post chosen events to channels and deliver scheduled reports and verdicts
* Migration: None

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-340 | POST | `/public/integrations/slack/events` | Public (Slack signing secret and timestamp) | +sig, +rate |
| API-341 | POST | `/public/integrations/slack/interactive` | Public (Slack signing secret) | +sig, unmapped user creates no bug, +rate |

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
* Signed fixtures: valid, bad signature, old timestamp, unmapped user, member without create permission.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Free plan limits may block the feature; the acceptance allows an off by documented reason outcome.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-78 (Slack: create a bug from a message shortcut). Issue file: docs/issues/I-78-slack-create-a-bug-from-a-message-shortcut.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-170; API-340, API-341.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
