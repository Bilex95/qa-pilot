# I-44 Stage 9: Security area: require two factor, password policy, allowed email domains, session length

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.6 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Org Admins set the workspace security policy: require two factor, password policy, allowed email domains and the maximum session age (REQ-106, REQ-108, REQ-109, REQ-110).

Requirements closed by this issue (4): REQ-106, REQ-108, REQ-109, REQ-110

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-106 | An Org Admin can require two factor sign in for the workspace. | Should | API, E2E | feature |
| REQ-108 | The password policy is configurable by the Org Admin. | Should | API, UNIT | feature |
| REQ-109 | Allowed email domains restrict invitations. | Should | API | feature |
| REQ-110 | Session length is configurable. | Could | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-106:** With the policy on, members without a factor are redirected to setup after their next sign in and cannot open other screens or call the API (403 `mfa_required`) until they finish; the policy page shows how many members have a factor; turning it on never locks out the acting Org Admin before they have set theirs up; audited.
* **REQ-108:** Minimum length (12 to 64, default current), required character classes and a block list check; changes apply to new and changed passwords only (422 `password_policy` with the unmet rules); existing passwords are never rejected at sign in; shown to users on the registration, reset and change forms.
* **REQ-109:** With a list set (up to 20 domains), creating or accepting an invite for another domain returns 422 `email_domain_not_allowed`; an empty list allows all; existing members are not removed; comparison is case insensitive on the part after the last `@`.
* **REQ-110:** Org Admin sets maximum session age (1 to 30 days, default 30); refresh tokens older than that are refused (401); the access token life stays 15 minutes (D-010).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-020, D-096

## Scope and exclusions

* API-168, API-169 and the public API-163 password policy; 422 `password_policy` with the unmet rules on registration, reset and change; existing passwords are never rejected at sign in.
* Require two factor: members without a factor are redirected to setup (SCR-48 gate) and get 403 `mfa_required` on every other call; the acting admin is never locked out before they have a factor (409 `mfa_setup_required`).
* Allowed email domains (up to 20, case insensitive on the part after the last `@`): 422 `email_domain_not_allowed` on invite create and accept; existing members stay.
* Session age 1 to 30 days: API-012 refuses older chains.
* Security screen (SCR-33) with the count of members who have a factor.

## Module ownership and dependencies

* Backend: `backend/app/modules/orgs` (policy service), `backend/app/modules/auth` (password validation, session age, mfa gate), `backend/app/modules/orgs` (invite domain check)
* Frontend: `frontend/src/modules/settings/security`; register, reset and change password forms show the rules
* E2E and scripts: `e2e/scripts/check-security-flow.mjs`, `capture-security-parity.mjs`
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen, [I-43](I-43-two-factor-sign-in-with-totp-and-recovery-codes.md) Two factor sign in with TOTP and recovery codes
* Migration: `v2_org_security_policy` (OrgSecurityPolicy with defaults equal to today's behaviour)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-163 | GET | `/auth/password-policy` | Public (platform default); with a token, the effective policy | T, +rate, +pub |
| API-168 | GET | `{O}/settings/security` | `settings.security.manage` (OA) | T |
| API-169 | PUT | `{O}/settings/security` | `settings.security.manage` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-33 | Security | `/o/{org}/settings/security` | OA (`settings.security.manage`) | default (require two factor with the count of members who have one, password policy, allowed email domains, session length), saving, error (422 per rule), blocked (cannot require before the admin has a factor), loading, denied | ``settings-security`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-security``.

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
* Each rule rejects and accepts on the boundary; require two factor flow end to end; policy change applies to new passwords only.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The two factor gate must not block sign out or the setup routes themselves.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-44 (Security area: require two factor, password policy, allowed email domains, session length). Issue file: docs/issues/I-44-security-area-require-two-factor-password-policy-a.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-020, D-096 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-106, REQ-108, REQ-109, REQ-110; API-163, API-168, API-169; SCR-33.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
