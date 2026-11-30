# I-43 Stage 9: Two factor sign in with TOTP and recovery codes

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.5 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Users can turn on TOTP: a QR and text secret, one valid code to enable, ten single use recovery codes shown once, a code asked after the password, and recovery by code or by an Org Admin reset (REQ-105).

Requirements closed by this issue (1): REQ-105

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-105 | Users can turn on TOTP two factor sign in. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-105:** Setup shows a QR code and a text secret, requires one valid 6 digit code to enable, issues 10 single use recovery codes shown once; sign in then asks for a code after the password (401 `mfa_required`, 401 `mfa_invalid_code`, rate limited like sign in, REQ-010); the secret is stored encrypted (REQ-208); disabling needs the password and a code; a lost device is recovered with a recovery code or by an Org Admin resetting the user's factor (audited).

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-208

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-010, D-095, D-096

## Scope and exclusions

* API-158 to API-161 (setup, enable, disable, regenerate recovery codes), API-162 login second step with a 5 minute single use challenge token, API-011 returns 401 `mfa_required` with the challenge, API-185 admin reset of a member's factor (audited).
* Throttle like passwords (REQ-010), three wrong codes invalidate the challenge, a used time step cannot be replayed, the secret is stored encrypted (I-25).
* Login second step (SCR-47) with recovery code mode and all error states; setup (SCR-48) in three steps with the required gate variant that blocks other screens until finished (used by I-44); recovery codes copy and download.
* Ownership transfer and workspace deletion ask for a code when enabled (wired into I-41 and I-54 through one dependency).

## Module ownership and dependencies

* Backend: `backend/app/modules/auth` (TOTP with a pinned library, challenge token, recovery codes, replay protection)
* Frontend: `frontend/src/modules/auth` (login second step SCR-47, setup dialog and required setup page SCR-48; the QR is drawn in the browser from the otpauth URI)
* E2E and scripts: `e2e/scripts/check-mfa-flow.mjs`, `capture-mfa-parity.mjs`, layout states
* Depends on: [I-42](I-42-active-sessions-list-sign-out-one-or-all-others-ad.md) Active sessions: list, sign out one or all others, admin ends a member's sessions
* Migration: `v2_user_mfa` (UserMfa with encrypted secret and last used step, MfaRecoveryCode hashed)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-158 | POST | `/auth/me/mfa/setup` | `mfa.manage_own` (all) | T, +canary |
| API-159 | POST | `/auth/me/mfa/enable` | `mfa.manage_own` (all) | T, +rate, +canary |
| API-160 | POST | `/auth/me/mfa/disable` | `mfa.manage_own` (all) | T, +rate |
| API-161 | POST | `/auth/me/mfa/recovery-codes` | `mfa.manage_own` (all) | T, +canary |
| API-162 | POST | `/auth/login/mfa` | Public (challenge token from API-011) | T (no 403 case; public), +rate, replay of a code fails |
| API-185 | POST | `{O}/members/{membership_id}/mfa-reset` | `member.reset_mfa` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-47 | Two factor challenge (sign in step) | `/login/mfa` | Public (after a correct password) | default (6 digit code), recovery code mode, error (`mfa_invalid_code`), rate limited, expired challenge, loading | ``login-mfa`` |
| SCR-48 | Two factor setup (dialog from SCR-45 and the required setup page) | dialog, and `/o/{org}/security/setup` when the policy requires it | all | step 1 QR and text secret, step 2 enter a code, step 3 recovery codes shown once (copy, download), error (invalid code), required gate (blocks every other screen until done, with sign out as the only exit), loading | ``mfa-setup`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``login-mfa``, ``mfa-setup``.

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
* Valid, invalid and replayed codes; expired challenge; recovery code single use; disable needs password and code; admin reset lets the user in and is audited.
* Canary: the TOTP secret and recovery codes never appear in logs, responses or audit events after setup.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus a user with a factor enabled (fixed test secret) for the Playwright flow
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Clock skew: accept one step either side and document it. Locked out Org Admin: the reset route exists but the last admin cannot reset themselves, so the docs name the recovery path.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-43 (Two factor sign in with TOTP and recovery codes). Issue file: docs/issues/I-43-two-factor-sign-in-with-totp-and-recovery-codes.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-010, D-095, D-096 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-105; API-158, API-159, API-160, API-161, API-162, API-185; SCR-47, SCR-48.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
