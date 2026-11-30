# I-84 Stage 11A: Webhook deliveries: log, retries with backoff, redeliver and auto disable

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Every webhook attempt is logged and failed deliveries retry with backoff, can be redelivered by hand, and endpoints that fail for 7 days are disabled with a notification (REQ-178).

Requirements closed by this issue (1): REQ-178

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-178 | A webhook delivery log with retries. | Should | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-178:** Every attempt is logged (time, status code, duration, first 200 characters of the response, never request secrets); failures retry with backoff (1, 5, 30 minutes, then 3 more up to 24 hours) and then stop; manual "Redeliver" works; endpoints failing for 7 days are disabled with a notification; deliveries kept 30 days; Org Admin only.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099

## Scope and exclusions

* API-350 to API-352 list, read with attempts, redeliver; the request secret never appears in the log; the response snippet is truncated and escaped.

## Module ownership and dependencies

* Backend: `backend/app/modules/integrations/webhooks` (delivery worker on the scheduler, at most 7 attempts in all (the first send and 6 retries after 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours and 12 hours, each delay measured from the previous failure and given up to 10 percent random jitter, last retry about 20.6 hours after the first failure), then the delivery is marked abandoned (D-099); auto disable after 7 days of failures with a notification, purge at 30 days registered in the I-54 command)
* Frontend: Delivery log (SCR-43): attempts with time, status, duration and a 200 character response snippet, redeliver confirm, retrying and abandoned states
* E2E and scripts: `e2e/scripts/check-webhooks-flow.mjs`
* Depends on: [I-83](I-83-outgoing-webhooks-endpoints-signing-secret-rotatio.md) Outgoing webhooks: endpoints, signing, secret rotation and the event catalogue
* Migration: `v2_webhook_deliveries` (WebhookDelivery, WebhookAttempt)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-350 | GET | `{O}/webhooks/{webhook_id}/deliveries` | `integration.manage` (OA) | T |
| API-351 | GET | `{O}/webhooks/{webhook_id}/deliveries/{delivery_id}` | `integration.manage` (OA) | T, no request secrets |
| API-352 | POST | `{O}/webhooks/{webhook_id}/deliveries/{delivery_id}/redeliver` | `integration.manage` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-43 | Webhook delivery log | `/o/{org}/settings/integrations/webhooks/{id}` | OA (`integration.manage`) | default (attempts with time, status code, duration, response snippet), empty, redeliver confirm, retrying, abandoned, loading, error, denied | ``webhook-log`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``webhook-log``.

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
* Time travel tests of the backoff schedule and the 7 day disable; redeliver creates a new attempt; two workers do not double send.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A flood of failing endpoints must not starve the scheduler: cap concurrent deliveries and per endpoint rate.

## Notes and assumptions

* Acceptance (D-112, D-113): a measured focus return test for the webhook delivery drawer. A keyboard script opens the drawer from each row's Details button, checks that focus moves into the drawer, that Escape closes it, and that focus returns to the same Details button (measured by `document.activeElement`, in the layout run at 1440 and 390). This closes the known gap of the prototype, where the drawer's focus return was not measured.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-84 (Webhook deliveries: log, retries with backoff, redeliver and auto disable). Issue file: docs/issues/I-84-webhook-deliveries-log-retries-with-backoff-redeli.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-178; API-350, API-351, API-352; SCR-43.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
