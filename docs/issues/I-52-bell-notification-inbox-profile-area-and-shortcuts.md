# I-52 Stage 9: Bell, notification inbox, Profile area and shortcuts dialog

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.6 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Build the user facing side of notifications and the personal area: the bell with its inbox and the Profile, notifications and appearance area for every role (REQ-127, REQ-123).

Requirements closed by this issue (2): REQ-127, REQ-123

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-127 | A bell with an inbox shows in app notifications. | Must | API, E2E, AXE | feature |
| REQ-123 | Profile, notifications and appearance are one personal area for everyone. | Must | E2E, AXE | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-127:** The bell in the top bar shows an unread count (99+ cap); the inbox lists items newest first, paged, with filters All and Unread; opening an item marks it read and goes to the record; "Mark all read" works; a user sees only their own items in their active org (cross tenant and cross user tests, 404); the bell has an accessible name with the count.
* **REQ-123:** Name and password (v1), two factor (REQ-105), notification choices (REQ-129), theme, mode and density (REQ-064 to REQ-066) and a keyboard shortcuts list (Ctrl+K, search, go to bugs, new bug) shown in a dialog from the area and in tooltips; every role sees this area.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-044, D-089

## Scope and exclusions

* Bell popover (SCR-49): unread count capped at 99+, accessible name with the count, recent items, empty "all caught up", mark all read; full screen sheet at 390 px.
* Inbox (SCR-50): All and Unread filters, paged, opening an item marks it read and goes to the record.
* Profile area (SCR-45): Profile (name, password with the policy), Security (two factor status and recovery codes, sessions list with Sign out and Sign out all others), Notifications (in app and email per event), Appearance (theme tiles, mode, density, shortcuts link); the v1 Profile tab redirects here.
* Keyboard shortcuts dialog (SCR-46) from the area and from `?`: Ctrl+K, search, go to bugs, new bug.

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/notifications` (bell popover, inbox), `frontend/src/modules/settings/profile` (tabs Profile, Security, Notifications, Appearance), shortcuts dialog
* E2E and scripts: `e2e/scripts/check-notifications-flow.mjs`, `check-profile-flow.mjs`, parity captures, layout states
* Depends on: [I-51](I-51-notifications-engine-and-optional-email-through-sm.md) Notifications engine and optional email through SMTP, [I-42](I-42-active-sessions-list-sign-out-one-or-all-others-ad.md) Active sessions: list, sign out one or all others, admin ends a member's sessions, [I-43](I-43-two-factor-sign-in-with-totp-and-recovery-codes.md) Two factor sign in with TOTP and recovery codes, [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-45 | Profile, notifications and appearance | `/o/{org}/settings/profile` | all (`profile.manage_own` and the other `_own` keys) | tabs Profile (name, password with the policy shown), Security (two factor status, recovery codes, sessions list with Sign out and Sign out all others), Notifications (in app and email per event), Appearance (theme of three, mode, density, shortcuts link); default per tab, saving, saved, error, loading; denied not used | ``settings-profile`` |
| SCR-46 | Keyboard shortcuts dialog | opens from SCR-45 and from the `?` key | all | default (list: Ctrl+K, search, go to bugs, new bug), closing returns focus | ``shortcuts`` |
| SCR-49 | Notification bell popover | opens from the bell in the top bar of every signed in page | all (`notification.read_own`) | default (recent items, unread count with 99+ cap, accessible name with the count), empty ("you are all caught up"), loading, error, mark all read | ``bell`` |
| SCR-50 | Notification inbox | `/o/{org}/notifications` | all | default (All and Unread filters, paged), empty, loading, error, item opened (marks read and goes to the record) | ``notifications`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-profile``, ``shortcuts``, ``bell``, ``notifications``.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Cross user test in the flow: user B never sees user A's items; keyboard only path through the bell and the dialog; every role sees the area.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The bell polls; use a modest interval and stop when the tab is hidden (no real time updates, BL-049).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-52 (Bell, notification inbox, Profile area and shortcuts dialog). Issue file: docs/issues/I-52-bell-notification-inbox-profile-area-and-shortcuts.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-044, D-089 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-127, REQ-123; SCR-45, SCR-46, SCR-49, SCR-50.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
