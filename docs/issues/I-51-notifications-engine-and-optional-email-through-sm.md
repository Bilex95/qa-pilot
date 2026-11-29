# I-51 Stage 9: Notifications engine and optional email through SMTP

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Create in app notifications for assigned to me, mentions, status changes on bugs I reported or follow, SLA warnings and waiting AI proposals, let users choose what they receive, and optionally email through the customer's SMTP (Mailpit locally only, no paid service).

Requirements closed by this issue (3): REQ-128, REQ-129, REQ-130

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-128 | Events that create a notification. | Must | API, UNIT | feature |
| REQ-129 | Users choose which notifications they receive and where. | Must | API, E2E | feature |
| REQ-130 | Optional email delivery through SMTP, with Mailpit locally only. | Could | API, UNIT | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-128:** Notify when: a bug is assigned to me, I am mentioned (`@name` in a comment), a bug I reported or follow changes status, an SLA warning for a bug I own (at 80 percent of the SLA and at breach), and an AI suggestion is waiting for me (a pending proposal); no notification for my own actions; duplicates within 5 minutes for the same event are merged; each event has a test.
* **REQ-129:** In Profile, notifications each event type has in app (default on) and email (default off) toggles; a switched off type creates no item or email; settings are per user per org; defaults are documented; reading the settings returns only the caller's.
* **REQ-130:** An Org Admin can enter SMTP host, port, user and password (stored encrypted) and a sender address and send a test mail; with no SMTP set nothing is emailed and the UI says so; the dev compose profile includes Mailpit and the production configuration refuses to point at Mailpit; failures retry 3 times then log, and never block the request; no paid email service is required or integrated.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-208

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-091, D-095, D-100

## Scope and exclusions

* API-215 to API-222: list (All, Unread, paged), unread count, mark read, read all, preferences (in app on and email off by default), follow and unfollow; no notification for my own actions; duplicates within 5 minutes merge; each event type has a test (REQ-128).
* Triggers: bug assigned, `@name` mention in a comment, status change, SLA at 80 percent and at breach (a scheduled check, first use of the scheduler; record runs in ScheduledJobRun), pending proposal.
* API-173 to API-176 SMTP (host, port, user, password encrypted, sender, TLS mode), test mail, production refuses a Mailpit host; failures retry 3 times then log and never block the request; with no SMTP nothing is emailed and the UI says so.
* SMTP screen (SCR-28) with states; dev compose profile gets Mailpit (not in the default profile, no host port clash).

* Not in this issue: The bell, inbox and Profile area UI (I-52).

## Module ownership and dependencies

* Backend: `backend/app/modules/notifications` (new: events, merge within 5 minutes, preferences, outbox with 3 retries), `backend/app/modules/bugs` (follow, mention parsing in API-070 and API-071), `backend/app/modules/orgs` (SMTP settings)
* Frontend: `frontend/src/modules/settings/email` (SMTP screen)
* E2E and scripts: `docker-compose.yml` dev profile with Mailpit; `postman/build_collection.py`
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database
* Migration: `v2_notifications` (Notification, NotificationPreference, BugFollower, Comment.mentions, SmtpSettings with encrypted password, EmailOutbox)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-215 | GET | `{O}/notifications` | `notification.read_own` (all) | T (cross user: another person's items never listed), +perf |
| API-216 | GET | `{O}/notifications/unread-count` | `notification.read_own` (all) | T, +perf |
| API-217 | POST | `{O}/notifications/{notification_id}/read` | `notification.read_own` (all) | T |
| API-218 | POST | `{O}/notifications/read-all` | `notification.read_own` (all) | T |
| API-219 | GET | `{O}/notification-preferences` | `notification.configure_own` (all) | T |
| API-220 | PUT | `{O}/notification-preferences` | `notification.configure_own` (all) | T, an off type creates no item |
| API-221 | POST | `{O}/bugs/{bug_id}/follow` | `notification.configure_own` (all) | T |
| API-222 | DELETE | `{O}/bugs/{bug_id}/follow` | `notification.configure_own` (all) | T |
| API-173 | GET | `{O}/settings/smtp` | `smtp.manage` (OA) | T, +canary |
| API-174 | PUT | `{O}/settings/smtp` | `smtp.manage` (OA) | T, +canary |
| API-175 | POST | `{O}/settings/smtp/test` | `smtp.manage` (OA) | T, +canary, Mailpit in the dev profile |
| API-176 | DELETE | `{O}/settings/smtp` | `smtp.manage` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-28 | Email (SMTP) | `/o/{org}/settings/email` | OA (`smtp.manage`) | default (not configured explains nothing is emailed), configured (password masked), testing, test ok, test failed (safe reason), loading, error, denied | ``settings-email`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-email``.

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
* Each event creates one item; mentions of a member of another org create none; off type creates no item or email; list p95 150 ms (REQ-211).
* SMTP: canary password never returned; test mail arrives in Mailpit in the dev profile (local only, CI uses a fake SMTP server).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The scheduler is new infrastructure: use a simple in process loop guarded by a database lock row, and test that two backend processes do not double fire.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-51 (Notifications engine and optional email through SMTP). Issue file: docs/issues/I-51-notifications-engine-and-optional-email-through-sm.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-091, D-095, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-128, REQ-129, REQ-130; API-215, API-216, API-217, API-218, API-219, API-220, API-221, API-222, API-173, API-174, API-175, API-176; SCR-28.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
