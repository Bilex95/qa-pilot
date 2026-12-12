# I-39 Stage 9: Settings shell, General and Plan and usage, permission denied screen

**Stage:** 9 | **Size:** L (large, about half a day) | **Batch:** 9.2 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Built (12 Dec 2026), not pushed; layout pending CI

## Goal and requirement IDs

Create the Settings shell of 12 areas in four groups that shows each role only the areas it can use, move the v1 tabs into it with redirects, and build the first two areas: General (name, logo, accent, time zone, date format, language) and Plan and usage (Solo Flight, members, AI usage, storage).

Requirements closed by this issue (3): REQ-097, REQ-104, REQ-113

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-097 | Settings is one shell of 12 areas in four groups, each shown only to the roles that can use it. | Must | E2E, AXE | feature |
| REQ-104 | General: name, logo, brand accent, time zone, date format and language. | Should | API, E2E | feature |
| REQ-113 | Plan and usage shows the plan, members, AI usage and storage. | Must | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-097:** Left navigation groups Workspace, Work, Connections, Personal with the areas above; a role sees only the areas whose permission keys it holds; direct navigation to a forbidden area shows the not allowed state (no data fetched); at 390 px the navigation is a list screen then a detail screen; the old four tabs map to the new areas without a broken link.
* **REQ-104:** Org Admin can edit all six; name 2 to 80 characters; logo PNG, JPEG or WebP up to 512 KB checked by content sniffing and shown in the shell and reports (SVG refused); accent is one of the three themes and sets the workspace default; time zone is an IANA name; date format is one of three presets applied in lists and reports; language accepts `en` now and stores the choice for later; invalid values return 422.
* **REQ-113:** Shows "Solo Flight" for every workspace for now, with the plan's listed limits as information only (nothing is enforced, D-092); member count against the plan's suggested limit; AI calls today and in 30 days against the limit; storage used by attachments in MB; a link to the pricing page; invoices show "not available yet".

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-089, D-091, D-092

## Scope and exclusions

* Shell (SCR-26): groups Workspace, Work, Connections, Personal; entries show only for areas whose permission keys the role holds and only for areas that exist; direct navigation to a forbidden area shows SCR-77 inside the shell with no data fetched; at 390 px a list screen then a detail screen.
* Old tab URLs (Organization, Profile, Audit, Labels, AI) redirect to the matching area without a broken link; the Members route move is done in I-41.
* General (SCR-27): API-164 to API-167 (logo PNG, JPEG or WebP up to 512 KB sniffed, SVG refused; logo served with `nosniff`); accent sets the workspace default theme; date format applied in lists and reports through one helper; API-022 and API-023 carry the new org fields.
* Plan and usage (SCR-35): API-170 shows Solo Flight with the listed limits as information only (nothing enforced, D-092), member count against the suggested limit, AI calls today and over 30 days, storage in MB, link to the pricing page (built in I-91, hidden until it exists), invoices "not available yet".
* Permission denied screen (SCR-77) with the inside the shell variant, the deactivated member variant and the two factor gate variant (links built in I-43 and I-41).

* Not in this issue: Other areas (later issues add their own entries).

## Module ownership and dependencies

* Backend: `backend/app/modules/orgs` (settings, logo storage with content sniffing), `backend/app/modules/orgs/api`
* Frontend: `frontend/src/modules/settings` (shell with 12 areas in four groups, General, Plan), `frontend/src/modules/shell` (logo and accent), permission denied screen
* E2E and scripts: `e2e/scripts/check-settings-flow.mjs` (extend), `capture-settings-parity.mjs`, layout states, upload fixtures in `postman/fixtures/`
* Depends on: [I-38](I-38-data-driven-permissions-roles-and-permission-keys.md) Data driven permissions: roles and permission keys in the database
* Migration: `v2_org_settings` (OrgSettings: logo, accent_theme, time_zone, date_format, language; Organization.plan, plan_display data; Organization fields added to API-022)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-164 | PATCH | `{O}/settings/general` | `settings.general.update` (OA) | T |
| API-165 | POST | `{O}/settings/general/logo` | `settings.general.update` (OA) | T, upload fixtures in `postman/fixtures/` |
| API-166 | DELETE | `{O}/settings/general/logo` | `settings.general.update` (OA) | T |
| API-167 | GET | `{O}/logo` | `org.read` (all) | T |
| API-170 | GET | `{O}/plan` | `settings.plan.read` (OA) | T, +seed:baseline |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-26 | Settings shell (12 areas in four groups) | `/o/{org}/settings` | all (list shows only the areas the role may use) | default (grouped left navigation, first allowed area open), loading, error, denied (direct link to a forbidden area opens SCR-77 inside the shell) | ``settings-shell`` |
| SCR-27 | General | `/o/{org}/settings/general` | OA (`settings.general.update`) | default (name, logo, accent theme, time zone, date format, language), saving, saved, error (422 per field), logo error (size or type), loading, denied | ``settings-general`` |
| SCR-35 | Plan and usage | `/o/{org}/settings/plan` | OA (`settings.plan.read`) | default (Solo Flight, members against the suggested limit, AI usage, storage, invoices "not available yet", link to pricing), loading, error, denied | ``settings-plan`` |
| SCR-77 | Permission denied | any forbidden route, and inside the settings shell | signed in roles without the key | default (what the screen is, which role can use it, link back), inside the shell variant, deactivated member (403 `member_deactivated`, sign out only), two factor required gate (links to SCR-48) | ``denied`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``settings-shell``, ``settings-general``, ``settings-plan``, ``denied``.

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
* Role matrix: each of the five roles sees exactly the areas of `PERSONAS_AND_ROLES.md`; forbidden direct URL shows SCR-77 and fires no data request.
* Logo upload: SVG refused, wrong magic bytes refused, 513 KB refused.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Date and time zone handling must be one helper; scattered formatting will be missed by the layout check.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (12 Dec 2026)

**Built:** migration 0023 (General fields as columns on `organizations`, D-159); API-164 to API-167 and API-170; the org fields on API-022, API-023 and `/auth/me`; the shell at `/settings` and `/settings/[area]` with the areas that exist (General, Audit log, Plan and usage, Fields and templates, AI, Profile) shown by permission key; old `?tab=` addresses redirect; General (name, logo, accent, time zone, date format, language, save bar, logo refused and picked states); Plan and usage; SCR-77 (`PermissionDenied`, four variants); the logo in the top bar; one date helper (`lib/format/org-date.ts`) used by members, releases and reports; the workspace accent as default theme.

**Evidence per requirement:** REQ-097 `test_general_api.py` forbidden and custom role cases, `check-settings-flow` (areas per role, forbidden areas show SCR-77 and fire no request, old tabs redirect), layout states `settings-shell`, `settings-general-denied`, `denied`; REQ-104 `test_general_api.py` (six fields, 422 cases, SVG, wrong bytes, 512 KB and 513 KB, audit, nosniff, replace and delete remove the file), flow saves a name, date format and a PNG logo; REQ-113 `test_plan_and_usage` and the flow check of members and invoices.

**Existing tests changed:** one. `test_auth_api.py::test_me_lists_memberships_and_pending_invitations`: the `org` object of `/auth/me` was `{id, name, slug, ai_enabled}`, now also `logo_url: null, accent_theme: "indigo", time_zone: "UTC", date_format: "dmy"` (the issue adds them). No forbidden or cross tenant test was changed. Flows changed to the new addresses and area names: `check-settings-flow` (the Organization tab AI switch and limit steps were removed; that behaviour lives in Settings, AI and `check-ai-settings-flow`), `check-ai-settings-flow`, `check-bugs-flow`, `check-app-layout`, `check-app-axe` and `check-a11y-tree` (new screens added). `capture-settings-parity.mjs` (I-11) is superseded by `capture-settings-shell-parity.mjs`.

**Known gaps (BL-092):** other screens still format dates themselves; Postman has no 513 KB logo request; the SCR-77 deactivated and two factor variants have no route yet; accent tiles have no colour swatch; no pricing link or waitlist until I-91. Parity pictures are captured by `capture-settings-shell-parity.mjs` into `e2e/parity/stage9/i39/` and listed in the Stage 9 review.

**Layout fixes after CI run 49012084267 (7 of 8 jobs red):** (1) the accent radios were 18 px: they are 44 px up to 1024 px, like the AI source choices (`.set-tile input`); (2) "See members" and "Open AI usage" sat in a `div`, so they were not inside a sentence: they are in a `p` now (the standing sentence exemption); (3) the settings column is 260 px narrower than the page, so the AI request log (a stackable table) was 132 px too wide at 1280: `.set-detail` is a container and the table stacks under 720 px of its own width (the BL-085 technique); (4) the step "open settings as the QA Lead" was a flow fault, not an app fault: under 768 px `/settings` is the list of areas and the area is hidden, so the flow now opens `/settings/fields` before it waits for the label table. No permission was changed: the QA Lead keeps Fields and templates, AI and Profile.

**Checks:** see the gate table in the report. Newman not run (owner runs it once). Layout is pending CI; this issue is NOT done until `bash scripts/ci-layout-status.sh <head>` passes.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-39 (Settings shell, General and Plan and usage, permission denied screen). Issue file: docs/issues/I-39-settings-shell-general-and-plan-and-usage-permissi.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-089, D-091, D-092 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-097, REQ-104, REQ-113; API-164, API-165, API-166, API-167, API-170; SCR-26, SCR-27, SCR-35, SCR-77.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
