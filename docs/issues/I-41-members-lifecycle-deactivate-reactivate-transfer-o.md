# I-41 Stage 9: Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Org Admins deactivate and reactivate members and the owner transfers ownership; the Members screen becomes Settings, Members and roles with the old route redirecting (REQ-102, REQ-103).

Requirements closed by this issue (2): REQ-102, REQ-103

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-102 | Org Admins deactivate and reactivate members. | Must | API, E2E | feature |
| REQ-103 | The current owner transfers ownership of the workspace. | Should | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-102:** Deactivating sets the membership inactive, revokes the member's refresh tokens and API keys they created for that org, and returns 403 `member_deactivated` on their next request in that org; their bugs, comments and history stay and show their name; the member still counts in history but not as an assignee option; the last active Org Admin cannot be deactivated (409 `last_admin`); reactivation restores the same role; audited.
* **REQ-103:** The workspace has one `owner` (the creator by default) who cannot be demoted, deactivated or removed except by transfer (403 `owner_required`); transfer targets an active Org Admin, needs the owner's password (and a TOTP code when enabled) and is audited; after transfer the previous owner stays Org Admin.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-056, D-090, D-091

## Scope and exclusions

* API-183, API-184: deactivate sets the membership inactive, revokes the member's refresh tokens (their API keys are revoked once keys exist, I-55), and every org route then answers 403 `member_deactivated`; history keeps their name; they are not offered as assignee; the last active Org Admin cannot be deactivated (409 `last_admin`); reactivation restores the same role.
* API-188 ownership transfer: owner only, target an active Org Admin, needs the owner's password (and a TOTP code when enabled, wired in I-43), previous owner stays Org Admin; the owner cannot be demoted, deactivated or removed except by transfer (403 `owner_required`; API-025 and API-026 changes).
* Members screen (SCR-19) in the shell at `/o/{org}/settings/members`; greyed rows for deactivated people; transfer dialog. The version 1 address `/o/{org}/members` stays as a permanent redirect (HTTP 308, kept for query strings and deep links) to the new one (D-109, D-113); a flow check asserts the 308 and the final address.
* Deactivated member screen variant of SCR-77 (sign out only).

## Module ownership and dependencies

* Backend: `backend/app/modules/orgs` (member service), `backend/app/modules/auth` (refresh token revoke on deactivate)
* Frontend: `frontend/src/modules/members` (SCR-19 changes: status column, role select with custom roles, deactivate, reactivate, transfer dialog)
* E2E and scripts: `e2e/scripts/check-members-flow.mjs` (extend), `capture-members-parity.mjs`
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database, [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen
* Migration: `v2_membership_status_owner` (Membership.status, Organization.owner_id backfilled; deactivated_at)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-183 | POST | `{O}/members/{membership_id}/deactivate` | `member.deactivate` (OA) | T, the next call of the member returns 403 `member_deactivated`, keys revoked |
| API-184 | POST | `{O}/members/{membership_id}/reactivate` | `member.deactivate` (OA) | T |
| API-188 | POST | `{O}/ownership-transfer` | `org.transfer_ownership` (OA, owner) | T |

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
* Deactivated user: the next call is 403 `member_deactivated`, refresh fails, history still shows the name, last admin guard, reactivation restores the role.
* Ownership: wrong password 400, non admin target 422, non owner 403 `owner_required`.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Access tokens live 15 minutes: the deactivation check must run on every request (membership lookup), not only at refresh.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-41 (Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell). Issue file: docs/issues/I-41-members-lifecycle-deactivate-reactivate-transfer-o.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-056, D-090, D-091 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-102, REQ-103; API-183, API-184, API-188.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```

## Review (I-41, 14 Dec 2026)
* **Built:** migration 0025 (deactivated state, workspace owner), API-183, API-184, API-188 with audit events, deactivation checked on every org request, custom role by id on PATCH member, Members as a Settings area with deactivate and transfer dialogs, SCR-77 deactivated screen, 308 from the old address. Decisions: D-162. Follow ups: BL-094.
* **Tests:** backend/app/modules/orgs/tests/test_members_lifecycle_api.py (happy, invalid, unauthorized, forbidden for every built in role and a custom role, cross tenant), about 40 Postman requests (Newman is run by the owner), flow check-members-lifecycle-flow, Members states in layout, axe and a11y-tree scripts.
* **Existing tests changed:** none in pytest. e2e: check-settings-flow area list gains Members, check-app-layout QA Lead area list gains Members and the members path is settings/members, check-a11y-tree Members path.
* **Local gates:** python (ruff, mypy, pytest 2968 passed) and frontend (lint, typecheck, build) green. The first full layout run failed at the members lifecycle states: the wait for the filtered people list looked at every table row including the pending invitations table, and the transfer dialog wait looked for a visible option. Both fixed in lib/members-states.mjs (script faults, no app or permission change).
* **Known gaps:** see BL-094 (custom role invites, two factor and last active columns, transfer code field).
