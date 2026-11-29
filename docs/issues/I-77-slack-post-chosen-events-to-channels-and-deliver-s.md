# I-77 Stage 11A: Slack: post chosen events to channels and deliver scheduled reports and verdicts

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Post new critical bugs, SLA breaches, release verdicts and scheduled reports to chosen Slack channels, never descriptions or attachments by default (REQ-169, REQ-183).

Requirements closed by this issue (2): REQ-169, REQ-183

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-169 | Slack: post chosen events to a channel. | Must | API, E2E | feature |
| REQ-183 | Scheduled report and verdict delivery to Slack. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-169:** An Org Admin connects Slack (free app, bot token stored encrypted) and picks a channel per event: new critical bug, SLA breach, release verdict, scheduled report; messages contain titles, keys and links, never descriptions or attachments by default; delivery failures retry 3 times and show in the integration card; no event for projects the channel is not mapped to.
* **REQ-183:** When Slack is connected, a scheduled weekly report (REQ-141) and a release verdict (REQ-169) can post to the chosen channel as a short summary with a link to the approved report; nothing is posted from a draft; an expired share link is never posted.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-097

## Scope and exclusions

* API-332 channel list; mapping channel per event and per project, no event for projects the channel is not mapped to; failures retry 3 times and show in the card and the integration log.
* REQ-183: a scheduled weekly report (I-68) and a release verdict post a short summary with a link to the approved report; nothing is posted from a draft; an expired share link is never posted.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/slack` (bot token encrypted, channel list, message builders with titles, keys and links only, retry 3 times), event hooks for critical bugs, SLA breach, release verdict and scheduled reports
* Frontend: Slack section of the integration detail (channel per event), Slack delivery note on the report schedules screen (SCR-56)
* E2E and scripts: recorded Slack API fixtures, `e2e/scripts/check-slack-flow.mjs`
* Depends on: [I-74](I-74-integration-framework-connect-test-disconnect-mapp.md) Integration framework: connect, test, disconnect, mappings, log and the integration detail screen
* Migration: None (mappings in IntegrationMapping)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-332 | GET | `{O}/integrations/slack/channels` | `integration.manage` (OA) | T, fixtures |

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
* Each event type with fixtures; unmapped project posts nothing; draft report posts nothing; retry then log on 5xx; message contains no description text (assert).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Slack message links must point at the app route, not at a share link, unless one was created on purpose.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-77 (Slack: post chosen events to channels and deliver scheduled reports and verdicts). Issue file: docs/issues/I-77-slack-post-chosen-events-to-channels-and-deliver-s.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099, D-097 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-169, REQ-183; API-332.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
