# Screen Inventory

App routes use the org slug (D-029). The prototype uses hash routes with the same path, for example `approved.html#/o/acme/bugs`.

## 1. Screenshot naming

`design/screenshots/<slug>-<state>-<viewport>.png`
* `state`: `default`, `empty`, `loading`, `error`, or a named variant (for example `ai`).
* `viewport`: `desktop` (1440x900) or `mobile` (390x844).
* Every screen gets `default-desktop` and `default-mobile`. Extra states are captured at desktop size. The full list of planned files is in section 3.

## 2. Screens

| ID | Screen | Route | Roles | REQs | States | Slug |
|---|---|---|---|---|---|---|
| SCR-01 | Login | `/login` | Public | REQ-002, REQ-003, REQ-010 | default, error (wrong credentials), loading (submitting), mobile | `login` |
| SCR-02 | Register | `/register` | Public | REQ-001, REQ-010 | default, error (validation), mobile | `register` |
| SCR-03 | Org setup | `/onboarding/org` | Signed in, no org | REQ-004 | default, error (slug taken), mobile | `org-setup` |
| SCR-04 | Accept invitation | `/invite/{token}` | Public preview, signed in to accept | REQ-006 | default, error (expired link), mobile | `invite` |
| SCR-05 | Dashboard | `/o/{org}/dashboard` | All | REQ-038, REQ-041, REQ-005 | default, empty (new org), loading, error, mobile | `dashboard` |
| SCR-06 | Projects | `/o/{org}/projects` | All (create: Admin, Lead) | REQ-013 | default, empty, loading, error, mobile | `projects` |
| SCR-07 | Project overview | `/o/{org}/projects/{key}` | All (manage: Admin, Lead) | REQ-013, REQ-014, REQ-015, REQ-016 | default, empty (no bugs), loading, error, mobile | `project-overview` |
| SCR-08 | Bug list | `/o/{org}/bugs` | All | REQ-020, REQ-026, REQ-027, REQ-041, REQ-062 | default, empty (no match), loading, error, mobile | `bug-list` |
| SCR-09 | Kanban board | `/o/{org}/board` | All (drag: per workflow) | REQ-019, REQ-028 | default, empty, loading, error, mobile | `board` |
| SCR-10 | Bug detail | `/o/{org}/bugs/{key}` | All (edit per matrix) | REQ-018 to REQ-025, REQ-029, REQ-045, REQ-049 | default, ai (triage panel with suggestion), loading, error (not found), mobile | `bug-detail` |
| SCR-11 | New bug | `/o/{org}/bugs/new` | Admin, Lead, QA Engineer, Developer | REQ-017, REQ-021, REQ-022, REQ-024, REQ-034, REQ-043, REQ-044, REQ-046, REQ-049 | default, ai (Bug Writer suggestion and duplicate warning), error (validation), loading (AI working), mobile | `bug-new` |
| SCR-12 | Test suites | `/o/{org}/tests` | All (manage: Admin, Lead, QA Engineer) | REQ-030 | default, empty, loading, error, mobile | `test-suites` |
| SCR-13 | Test case editor | `/o/{org}/tests/cases/{id}` and `/o/{org}/tests/cases/new` | All (edit: Admin, Lead, QA Engineer) | REQ-031, REQ-047, REQ-049 | default, ai (generated cases to pick), loading, error, mobile | `test-case-editor` |
| SCR-14 | Test runs | `/o/{org}/runs` | All (create: Admin, Lead, QA Engineer) | REQ-032 | default, empty, loading, error, mobile | `test-runs` |
| SCR-15 | Test run execution | `/o/{org}/runs/{id}` | All (execute: Admin, Lead, QA Engineer) | REQ-033, REQ-034 | default, failed (result marked Fail with "create bug" action), loading, error, mobile | `test-run` |
| SCR-16 | Releases | `/o/{org}/releases` | All (manage: Admin, Lead) | REQ-035, REQ-037 | default, empty, loading, error, mobile | `releases` |
| SCR-17 | Release detail | `/o/{org}/releases/{id}` | All (manage and AI: Admin, Lead) | REQ-035, REQ-036, REQ-037, REQ-048, REQ-049 | default, ai (readiness summary suggestion), loading, error, mobile | `release-detail` |
| SCR-18 | Reports | `/o/{org}/reports` | All | REQ-039, REQ-040 | default, empty (no data in range), loading, error, mobile | `reports` |
| SCR-19 | Members and roles | `/o/{org}/members` | Admin (manage), Lead (read) | REQ-006, REQ-009, REQ-010 | default, invite (invite dialog with link), loading, error, mobile | `members` |
| SCR-20 | Settings | `/o/{org}/settings` | All (tabs per role) | REQ-011, REQ-012, REQ-022, REQ-052, REQ-053 | default (org tab), profile, loading, error, mobile | `settings` |
| SCR-21 | AI usage | `/o/{org}/ai-usage` | Admin, Lead | REQ-042, REQ-051, REQ-052 | default, empty, loading, error, mobile | `ai-usage` |
| SCR-22 | Not found | any unknown route | All | REQ-058 | default, mobile | `not-found` |

Shared layout (not a screen): the app shell with sidebar, header, org switcher, user menu and "Report bug" button appears on SCR-05 to SCR-21 and covers REQ-005, REQ-007 (role aware navigation) and REQ-056.

Cross cutting requirements REQ-007, REQ-008, REQ-055, REQ-056 and REQ-057 apply to every screen.

## 3. Planned screenshot files

Default at both viewports for every screen, extra states at desktop:

| Slug | Files |
|---|---|
| `login` | `login-default-desktop.png`, `login-default-mobile.png`, `login-error-desktop.png`, `login-loading-desktop.png` |
| `register` | `register-default-desktop.png`, `register-default-mobile.png`, `register-error-desktop.png` |
| `org-setup` | `org-setup-default-desktop.png`, `org-setup-default-mobile.png`, `org-setup-error-desktop.png` |
| `invite` | `invite-default-desktop.png`, `invite-default-mobile.png`, `invite-error-desktop.png` |
| `dashboard` | `dashboard-default-desktop.png`, `dashboard-default-mobile.png`, `dashboard-empty-desktop.png`, `dashboard-loading-desktop.png`, `dashboard-error-desktop.png` |
| `projects` | `projects-default-desktop.png`, `projects-default-mobile.png`, `projects-empty-desktop.png`, `projects-loading-desktop.png`, `projects-error-desktop.png` |
| `project-overview` | `project-overview-default-desktop.png`, `project-overview-default-mobile.png`, `project-overview-empty-desktop.png`, `project-overview-loading-desktop.png`, `project-overview-error-desktop.png` |
| `bug-list` | `bug-list-default-desktop.png`, `bug-list-default-mobile.png`, `bug-list-empty-desktop.png`, `bug-list-loading-desktop.png`, `bug-list-error-desktop.png` |
| `board` | `board-default-desktop.png`, `board-default-mobile.png`, `board-empty-desktop.png`, `board-loading-desktop.png`, `board-error-desktop.png` |
| `bug-detail` | `bug-detail-default-desktop.png`, `bug-detail-default-mobile.png`, `bug-detail-ai-desktop.png`, `bug-detail-loading-desktop.png`, `bug-detail-error-desktop.png` |
| `bug-new` | `bug-new-default-desktop.png`, `bug-new-default-mobile.png`, `bug-new-ai-desktop.png`, `bug-new-error-desktop.png`, `bug-new-loading-desktop.png` |
| `test-suites` | `test-suites-default-desktop.png`, `test-suites-default-mobile.png`, `test-suites-empty-desktop.png`, `test-suites-loading-desktop.png`, `test-suites-error-desktop.png` |
| `test-case-editor` | `test-case-editor-default-desktop.png`, `test-case-editor-default-mobile.png`, `test-case-editor-ai-desktop.png`, `test-case-editor-loading-desktop.png`, `test-case-editor-error-desktop.png` |
| `test-runs` | `test-runs-default-desktop.png`, `test-runs-default-mobile.png`, `test-runs-empty-desktop.png`, `test-runs-loading-desktop.png`, `test-runs-error-desktop.png` |
| `test-run` | `test-run-default-desktop.png`, `test-run-default-mobile.png`, `test-run-failed-desktop.png`, `test-run-loading-desktop.png`, `test-run-error-desktop.png` |
| `releases` | `releases-default-desktop.png`, `releases-default-mobile.png`, `releases-empty-desktop.png`, `releases-loading-desktop.png`, `releases-error-desktop.png` |
| `release-detail` | `release-detail-default-desktop.png`, `release-detail-default-mobile.png`, `release-detail-ai-desktop.png`, `release-detail-loading-desktop.png`, `release-detail-error-desktop.png` |
| `reports` | `reports-default-desktop.png`, `reports-default-mobile.png`, `reports-empty-desktop.png`, `reports-loading-desktop.png`, `reports-error-desktop.png` |
| `members` | `members-default-desktop.png`, `members-default-mobile.png`, `members-invite-desktop.png`, `members-loading-desktop.png`, `members-error-desktop.png` |
| `settings` | `settings-default-desktop.png`, `settings-default-mobile.png`, `settings-profile-desktop.png`, `settings-loading-desktop.png`, `settings-error-desktop.png` |
| `ai-usage` | `ai-usage-default-desktop.png`, `ai-usage-default-mobile.png`, `ai-usage-empty-desktop.png`, `ai-usage-loading-desktop.png`, `ai-usage-error-desktop.png` |
| `not-found` | `not-found-default-desktop.png`, `not-found-default-mobile.png` |

Total planned: 100 files. Final mapping is confirmed in Stage 2.

## 4. Final mapping after Stage 2 (prototype and screenshots)

Confirmed against `design/reference/approved.html` and the 100 files in `design/screenshots/` (contact sheet: `design/screenshots/INDEX.md`). Open any row in the prototype with `approved.html#<prototype route>?role=<role>&state=<state>`.

| Slug | Screen | Prototype route | Captured as | States in prototype | Requirements |
|---|---|---|---|---|---|
| `login` | SCR-01 | `/login` | any | default, error, loading | REQ-002, REQ-003, REQ-010 |
| `register` | SCR-02 | `/register` | any | default, error | REQ-001, REQ-010 |
| `org-setup` | SCR-03 | `/onboarding/org` | any | default, error | REQ-004 |
| `invite` | SCR-04 | `/invite/{token}` | any | default, error | REQ-006 |
| `dashboard` | SCR-05 | `/o/lumen/dashboard` | QA Lead | default, empty, loading, error | REQ-005, REQ-038, REQ-041 |
| `projects` | SCR-06 | `/o/lumen/projects` | QA Lead | default, empty, loading, error | REQ-013 |
| `project-overview` | SCR-07 | `/o/lumen/projects/WEB` | QA Lead | default, empty, loading, error | REQ-013 to REQ-016 |
| `bug-list` | SCR-08 | `/o/lumen/bugs` | QA Lead | default, empty, loading, error | REQ-020, REQ-026, REQ-027, REQ-041, REQ-062 |
| `board` | SCR-09 | `/o/lumen/board` | QA Lead | default, empty, loading, error | REQ-019, REQ-028 |
| `bug-detail` | SCR-10 | `/o/lumen/bugs/WEB-142` | QA Lead | default, ai, loading, error | REQ-018 to REQ-025, REQ-029, REQ-045, REQ-049 |
| `bug-new` | SCR-11 | `/o/lumen/bugs/new` (`?from=run` for the run prefill) | QA Engineer | default, ai, loading, error | REQ-017, REQ-021, REQ-022, REQ-024, REQ-034, REQ-043, REQ-044, REQ-046, REQ-049 |
| `test-suites` | SCR-12 | `/o/lumen/tests` | QA Lead | default, empty, loading, error | REQ-030 |
| `test-case-editor` | SCR-13 | `/o/lumen/tests/cases/TC-103`; ai state on `/o/lumen/tests/cases/new` | QA Lead | default, ai, loading, error | REQ-031, REQ-047, REQ-049 |
| `test-runs` | SCR-14 | `/o/lumen/runs` | QA Lead | default, empty, loading, error | REQ-032 |
| `test-run` | SCR-15 | `/o/lumen/runs/R-31` | QA Lead | default, failed, loading, error | REQ-033, REQ-034 |
| `releases` | SCR-16 | `/o/lumen/releases` | QA Lead | default, empty, loading, error | REQ-035, REQ-037 |
| `release-detail` | SCR-17 | `/o/lumen/releases/r1` (r4 shows an accepted summary) | QA Lead | default, ai, loading, error | REQ-035 to REQ-037, REQ-048, REQ-049 |
| `reports` | SCR-18 | `/o/lumen/reports` | QA Lead | default, empty, loading, error | REQ-039, REQ-040 |
| `members` | SCR-19 | `/o/lumen/members` | Org Admin | default, invite, loading, error | REQ-006, REQ-009 |
| `settings` | SCR-20 | `/o/lumen/settings` | Org Admin | default, profile, loading, error | REQ-011, REQ-012, REQ-022, REQ-052, REQ-053 |
| `ai-usage` | SCR-21 | `/o/lumen/ai-usage` | Org Admin | default, empty, loading, error | REQ-042, REQ-051, REQ-052 |
| `not-found` | SCR-22 | any unknown route | any | default | REQ-058 |

Role views are switched with **View as** in the prototype header; every screen above can be opened as each of the 5 roles. A second org (`/o/harbor/...`) exists in the org switcher to show multi org membership (REQ-005).

Mobile support covers 320 to 1024 px as well as the 390 px screenshots (D-035).

---

# Version 2 (Stage 7)

Source: `REQUIREMENTS_V2.md`, `PERSONAS_AND_ROLES.md` section 7, the locked v2 prototype `design/reference/approved-v2.html` (Stage 7 step 4, not yet built), decisions D-089 to D-106. The last v1 screen id is SCR-22, so version 2 adds **SCR-23 to SCR-77 (55 new screens, panels and dialogs)** and changes SCR-01 to SCR-22 and the shared shell (section 6). Nothing here is built in Stage 7.

## 5. Conventions for version 2

* **Routes** keep the org slug (D-029). Settings areas live under `/o/{org}/settings/<area>` (the old tab URLs redirect to the matching area, REQ-097). Public routes are marked Public.
* **Who sees it** names built in roles (OA Org Admin, QL QA Lead, QE QA Engineer, DEV Developer, VW Viewer) and the permission key; with custom roles (REQ-100) a screen shows to any role holding the key, and the menu entry is hidden otherwise.
* **States to design.** Every screen has `default`, `loading` (skeleton, no layout shift), `error` (with retry) and, for a list or dashboard widget, `empty` (one sentence, a role aware next step and a guide link, REQ-163). Every role gated screen also has `denied`: the full page of SCR-77 shown on direct navigation, with no data fetched (REQ-097). Extra named states are listed per screen.
* **Responsive.** Each screen is designed at 1440 px and 390 px and checked at the nine widths of the layout check (320, 360, 375, 390, 412, 430, 768, 1024, 1440, D-077 and D-081), in light and dark mode and in the three themes (REQ-064, REQ-065, REQ-072). Rules (D-044, REQ-071): no horizontal page scroll, every control 44 px or more at touch widths, panels become full screen sheets at 390 px, tables become stacked cards or scroll inside their own container, charts keep a text alternative. In compact density the targets stay 44 px below 1024 px (REQ-066).
* **Popups and panels** are screens for the layout check: each has its own id and states and is opened by a step in `e2e/scripts/check-app-layout.mjs` (rule of CLAUDE.md). Dialogs trap and return focus and close on Esc (REQ-071).
* **Screenshots.** Naming extends section 1: `design/screenshots/<slug>-<state>-<viewport>.png`, and v2 adds a `-dark` suffix for dark mode (for example `ai-home-default-desktop-dark.png`) and a `-<theme>` token only for the three theme comparison sheets. The v2 prototype covers every new screen; the mapping file is written in Stage 7 step 5.

## 6. New screens, panels and dialogs

### 6.1 AI front door (Stage 8)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-23 | Ask QA Pilot panel (tabs Chat, Instructions, Setup) | opens over any signed in route (Ctrl+K or the top bar AI icon) | all; VW read only chat (`ai.ask_read`); proposals for OA, QL, QE, DEV | REQ-075 to REQ-087, REQ-096 | chat default (empty with example prompts), chat thinking (loading), chat answer with sources, chat error (manual fallback message), chat limit reached (`ai_limit_reached` with reset time), AI off (explains how to turn it on, or who to ask), Instructions default, Instructions saved, Setup default (source, model, last 4, usage, health), denied tab content for VW | 1440: side panel 420 px, page stays usable; 390: full screen sheet, message field at the bottom above the keyboard, tabs as a segmented control, focus trap and Esc | `ask-panel` |
| SCR-24 | Proposal card (component in SCR-23, SCR-25) | inside the panel and the AI home | OA, QL, QE, DEV (create and confirm); VW never sees one | REQ-079, REQ-080, REQ-085 | pending (exact fields, why, inputs used, confidence word, Confirm, Edit, Discard), editing, confirming (loading), confirmed (link to the record), expired (410 message), declined, failed (reason from the endpoint) | 390: buttons stack full width, fields in a labelled list; 1440: two column field grid | `proposal-card` |
| SCR-25 | AI home | `/o/{org}/ai` | all (`ai.home.read`); VW sees their org data read only | REQ-084, REQ-085, REQ-094 | default (this week by feature, waiting for approval, acceptance rate, estimated time saved with its "estimate" label, usage against the limit), empty (explains how to start), loading, error, provider health banner (OA only), denied is not used (all roles) | 1440: hero tiles, two columns; 390: tiles stack, list items open the record | `ai-home` |

### 6.2 Settings shell and areas (Stage 9; AI area is Stage 8)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-26 | Settings shell (12 areas in four groups) | `/o/{org}/settings` | all (list shows only the areas the role may use) | REQ-097, REQ-098, REQ-123 | default (grouped left navigation, first allowed area open), loading, error, denied (direct link to a forbidden area opens SCR-77 inside the shell) | 1440: left navigation 260 px and detail; 390: a list screen then a detail screen with a back button (no side by side) | `settings-shell` |
| SCR-27 | General | `/o/{org}/settings/general` | OA (`settings.general.update`) | REQ-104 | default (name, logo, accent theme, time zone, date format, language), saving, saved, error (422 per field), logo error (size or type), loading, denied | 390: one column, logo preview above the file button | `settings-general` |
| SCR-28 | Email (SMTP) | `/o/{org}/settings/email` | OA (`smtp.manage`) | REQ-130 | default (not configured explains nothing is emailed), configured (password masked), testing, test ok, test failed (safe reason), loading, error, denied | 390: stacked form | `settings-email` |
| SCR-29 | Data: export, retention, delete workspace | `/o/{org}/settings/data` | OA (`data.export`, `data.delete_workspace` for owner) | REQ-125, REQ-126 | default (export history, retention fields, danger zone), export queued, export ready (download link, 24 hour expiry shown), export rate limited, delete confirm dialog (type the slug, password, code), deletion pending (30 day countdown), loading, error, denied | 1440: sections as cards; 390: danger zone last, dialog as full screen sheet | `settings-data` |
| SCR-30 | Import wizard | `/o/{org}/settings/data/import` | OA, QL (`data.import`) | REQ-124, REQ-156 | step 1 upload and project, step 2 column mapping (auto matched, presets shown), step 3 preview of 20 rows and error list, committing, done (counts), invalid file, expired, loading, error, denied | 1440: three step stepper and wide preview table; 390: one step per screen, preview table scrolls inside its container | `import-wizard` |
| SCR-31 | Roles and permission grid | `/o/{org}/settings/roles` | OA (`role.manage`); QL read only (`member.list`) | REQ-099 to REQ-101 | default (built in roles marked locked, custom roles), empty custom roles, loading, error, denied | 1440: role list left, grid right; 390: role list then grid as grouped checklists | `roles` |
| SCR-32 | Role editor dialog | opens from SCR-31 | OA (`role.manage`) | REQ-100, REQ-101 | new, editing, key disabled (the editor lacks it, with a tooltip), saving, error (name clash, `role_exceeds_creator`), role in use (delete blocked), built in (read only) | 390: full screen sheet, grid grouped by area with area level select all | `role-editor` |
| SCR-33 | Security | `/o/{org}/settings/security` | OA (`settings.security.manage`) | REQ-106, REQ-108 to REQ-110 | default (require two factor with the count of members who have one, password policy, allowed email domains, session length), saving, error (422 per rule), blocked (cannot require before the admin has a factor), loading, denied | 390: stacked cards | `settings-security` |
| SCR-34 | Audit log | `/o/{org}/settings/audit` | OA (`audit.read`, `audit.export`) | REQ-111, REQ-112 | default (filters actor, action, entity, AI assisted, via MCP or API key, dates, all in the URL), empty (helpful), exporting, truncated notice, loading, error, denied | 1440: filter bar and table; 390: filters in a sheet, rows as cards | `settings-audit` |
| SCR-35 | Plan and usage | `/o/{org}/settings/plan` | OA (`settings.plan.read`) | REQ-113, REQ-195 | default (Solo Flight, members against the suggested limit, AI usage, storage, invoices "not available yet", link to pricing), loading, error, denied | 390: stacked meters with text values | `settings-plan` |
| SCR-36 | Workflow | `/o/{org}/settings/workflow` | OA, QL (`settings.workflow.manage`) | REQ-114, REQ-115 | default (statuses by category, transitions table, who may move, required fields), editing, status in use (archive blocked), warning (a status with no exit), saving, error, loading, denied | 1440: statuses left, transition matrix right; 390: status list then a per status detail with allowed moves as a checklist | `settings-workflow` |
| SCR-37 | Fields and templates | `/o/{org}/settings/fields` | OA, QL (`settings.fields.manage`) | REQ-116 to REQ-118 | tabs Custom fields, Templates, Severity and priority scales, Labels (v1 list); default per tab, empty per tab, field limit reached (20), contrast failure on a scale colour, saving, error, loading, denied | 390: tabs become a select; field editor as a sheet | `settings-fields` |
| SCR-38 | SLAs and quality rules | `/o/{org}/settings/quality` | OA, QL (`settings.sla.manage`) | REQ-119 to REQ-121 | default (hours per severity, readiness thresholds, auto reopen per project), saving, error (range), loading, denied | 390: stacked cards, numeric fields with units in the label | `settings-quality` |
| SCR-39 | AI settings | `/o/{org}/settings/ai` | OA (`ai.configure`, `ai.provider.manage`); QL sees the Setup view and instructions (`ai.setup.read`) | REQ-088 to REQ-096, REQ-189 | default (source cards: QA Pilot default AI with its data note, own key), own key form (provider, model, base URL for compatible, key), key saved (last 4), testing, test ok, test failed (safe reason), health banner (bad key, retired model, fallback), switches and limits per feature, data sent table, tone and language, MCP card (placeholder in S8, working with copy buttons in S11A), loading, error, denied (QL sees read only) | 390: cards stack, the data table is a stacked list | `settings-ai` |
| SCR-40 | Integrations | `/o/{org}/settings/integrations` | OA (`integration.manage`); QL read only (`integration.read`) | REQ-122, REQ-164 | default (card per connector: GitHub, Slack, CI results, Jira, webhooks), not connected, coming soon (S9), connected, error (with safe reason), loading, error page state, denied | 390: one card per row with the status as text | `integrations` |
| SCR-41 | Integration detail (GitHub, Slack, CI; the Jira parts are deferred, D-113) | `/o/{org}/settings/integrations/{provider}` | OA; QL read only | REQ-164 to REQ-170, REQ-174, REQ-183 | default (status, last check, Test, Disconnect), connecting, connected with mappings (repository to project, event to channel; Jira statuses deferred), rule toggles (merged PR moves the bug), disconnect confirm, test ok, test failed, error log (Slack; the Jira conflict log is deferred), CI setup (key link and the workflow snippet with copy button), loading, error, denied | 390: sections as accordions, mappings as stacked rows | `integration-detail` |
| SCR-42 | Webhooks (list and create dialog) | `/o/{org}/settings/integrations/webhooks` | OA (`integration.manage`) | REQ-177 | default (endpoint, events, status), empty, create dialog (URL, events), secret shown once (copy button), URL blocked error, rotate confirm, disabled (7 days of failures, with reason), loading, error, denied | 390: rows as cards, dialog as sheet | `webhooks` |
| SCR-43 | Webhook delivery log | `/o/{org}/settings/integrations/webhooks/{id}` | OA (`integration.manage`) | REQ-178 | default (attempts with time, status code, duration, response snippet), empty, redeliver confirm, retrying, abandoned, loading, error, denied | 390: attempt list with an expandable detail | `webhook-log` |
| SCR-44 | API keys (list, create dialog) | `/o/{org}/settings/api-keys` | OA (`apikey.manage`) | REQ-122, REQ-179, REQ-180, REQ-189 | default (prefix, scopes, owner, last used, expiry), empty, create dialog (name, scopes, projects, expiry), secret shown once (copy button, warning), rotate (keep old up to 24 hours), revoke confirm, expired, revoked, loading, error, denied | 390: key cards, scopes as text chips | `api-keys` |
| SCR-45 | Profile, notifications and appearance | `/o/{org}/settings/profile` | all (`profile.manage_own` and the other `_own` keys) | REQ-064 to REQ-066, REQ-105, REQ-107, REQ-123, REQ-129 | tabs Profile (name, password with the policy shown), Security (two factor status, recovery codes, sessions list with Sign out and Sign out all others), Notifications (in app and email per event), Appearance (theme of three, mode, density, shortcuts link); default per tab, saving, saved, error, loading; denied not used | 390: tabs as a select; theme choices as large 44 px tiles with the name shown | `settings-profile` |
| SCR-46 | Keyboard shortcuts dialog | opens from SCR-45 and from the `?` key | all | REQ-123 | default (list: Ctrl+K, search, go to bugs, new bug), closing returns focus | 390: sheet, hidden on touch only when no keyboard is detected (still reachable from SCR-45) | `shortcuts` |
| SCR-47 | Two factor challenge (sign in step) | `/login/mfa` | Public (after a correct password) | REQ-105 | default (6 digit code), recovery code mode, error (`mfa_invalid_code`), rate limited, expired challenge, loading | 390: one field, large numeric keyboard, 44 px buttons | `login-mfa` |
| SCR-48 | Two factor setup (dialog from SCR-45 and the required setup page) | dialog, and `/o/{org}/security/setup` when the policy requires it | all | REQ-105, REQ-106 | step 1 QR and text secret, step 2 enter a code, step 3 recovery codes shown once (copy, download), error (invalid code), required gate (blocks every other screen until done, with sign out as the only exit), loading | 390: the QR above the text secret, recovery codes in two columns | `mfa-setup` |

### 6.3 Notifications (Stage 9)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-49 | Notification bell popover | opens from the bell in the top bar of every signed in page | all (`notification.read_own`) | REQ-127, REQ-128 | default (recent items, unread count with 99+ cap, accessible name with the count), empty ("you are all caught up"), loading, error, mark all read | 1440: popover 380 px; 390: full screen sheet | `bell` |
| SCR-50 | Notification inbox | `/o/{org}/notifications` | all | REQ-127, REQ-129 | default (All and Unread filters, paged), empty, loading, error, item opened (marks read and goes to the record) | 390: list of cards, filters as a segmented control | `notifications` |

### 6.4 Written reports (Stage 10)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-51 | Written reports list | `/o/{org}/qa-reports` | all (VW approved only; `report.read`) | REQ-131, REQ-132, REQ-137 | default (kind, project, verdict word, status, approver), empty (role aware), loading, error | 390: cards with the verdict as text first | `qa-reports` |
| SCR-52 | New report dialog | opens from SCR-51, SCR-17 and SCR-15 | OA, QL (release); OA, QL, QE (run) | REQ-131, REQ-132, REQ-135 | default (kind, release or run, AI draft toggle), creating (loading), AI off (template narrative, says so), error (422 run not completed), denied (button hidden) | 390: sheet | `report-new` |
| SCR-53 | Written report view and editor | `/o/{org}/qa-reports/{id}` | all read approved; edit for `report.edit_draft` | REQ-131 to REQ-136, REQ-138, REQ-085 | draft (seven sections editable, verdict with reason and override, AI suggestion with why and confidence), approved (read only, Approve done, PDF, Share, New draft), shared (link count), AI draft failed (template narrative), number rejected (validator fell back), loading, error, denied (a draft for a role that cannot see it) | 1440: sections left navigation and content; 390: sections as an accordion, verdict first | `qa-report` |
| SCR-54 | Report versions | `/o/{org}/qa-reports/{id}/versions` | all (`report.read`) | REQ-137 | default (number, approver, time, verdict), version read only, loading, error | 390: list of cards | `report-versions` |
| SCR-55 | Share links dialog | opens from SCR-53 | OA, QL (`report.share`) | REQ-139 | default (list with created, expiry, views, revoked), create (version, expiry choice 1, 7, 30 days or a date up to 90, anonymise titles), created (link shown once, copy), revoke confirm, empty, error | 390: sheet, link with a full width copy button | `share-links` |
| SCR-56 | Report schedules | `/o/{org}/qa-reports/schedules` | OA, QL (`report.schedule`) | REQ-141, REQ-183 | default (project, weekday, time in the org zone, paused, next run), empty, create dialog, paused, Slack delivery note (shown when connected), loading, error, denied | 390: cards | `report-schedules` |
| SCR-57 | Public shared report | `/r/{token}` | Public (token) | REQ-140, REQ-139, REQ-158 | default (verdict, seven sections, flattened images, titles anonymised when chosen, no navigation to the app), expired or revoked (one plain message, no detail), loading, error, print view | 1440: reading column 880 px; 390: single column, tables scroll inside containers; page is `noindex` | `public-report` |

### 6.5 My work, dashboard views and testing depth (Stage 10)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-58 | My work | `/o/{org}/my-work` | all (`dashboard.read`; VW mentions and read items) | REQ-148 | default (assigned bugs by SLA due, my runs, my pending AI suggestions, mentions), empty (explains and links to the guide), loading, error | 390: four stacked sections | `my-work` |
| SCR-59 | Requirements and coverage | `/o/{org}/requirements` | all read (`test.read`); manage OA, QL (`requirement.manage`) | REQ-145, REQ-156 | default (key, title, linked cases, passing share, "not covered" flag), empty, create dialog, link cases picker (QE too), loading, error | 390: cards | `requirements` |
| SCR-60 | Test plans | `/o/{org}/plans` | all (`plan.read`); manage OA, QL | REQ-153 | default (name, release, progress and pass rate, owner), empty, create dialog, archived filter, loading, error | 390: cards with the progress as text | `test-plans` |
| SCR-61 | Test plan detail | `/o/{org}/plans/{id}` | all; manage OA, QL | REQ-153, REQ-154 | default (suites, linked runs, milestone, progress), no runs yet (empty), link runs picker, loading, error | 390: sections stacked | `test-plan` |
| SCR-62 | Milestones | `/o/{org}/plans/milestones` | all read; manage OA, QL (`milestone.manage`) | REQ-154 | default (due date, status on track, at risk or late as text, linked plans and releases), empty, create dialog, loading, error | 390: cards | `milestones` |
| SCR-63 | Exploratory sessions | `/o/{org}/exploratory` | all read (`exploratory.read`); create OA, QL, QE | REQ-155 | default (charter, status, elapsed, bugs raised), empty, create dialog (goal, area, time box), loading, error | 390: cards | `exploratory` |
| SCR-64 | Exploratory session runner | `/o/{org}/exploratory/{id}` | read all; run OA, QL, QE | REQ-155, REQ-157 | planned, running (timer, notes box, add screenshot, raise bug), paused, over time box (text warning), completed with summary (read only), loading, error, reload keeps the timer (server times) | 390: timer and notes fixed at the top, bugs list below | `exploratory-session` |
| SCR-65 | Annotation editor | opens from an upload or paste on SCR-10, comments and SCR-64 (and from a capture draft) | OA, QL, QE, DEV (`attachment.annotate`) | REQ-157, REQ-158, REQ-193 | default (labelled toolbar: arrow, box, text, blur, undo), shape selected (arrow keys move it), blur applied (preview warns it is permanent), saving (loading), saved, error (size or type), cancel confirm | 1440: canvas with toolbar left; 390: full screen, toolbar scrolls inside its own row, targets 44 px, pinch zoom allowed | `annotation-editor` |

### 6.6 Guidance (Stage 10)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-66 | Guide centre | `/o/{org}/guide` | all (`guide.read`) | REQ-159, REQ-160 | default (search, topics, articles with owner and last reviewed), no results, loading, error | 390: topic list then search results | `guide` |
| SCR-67 | Guide article | `/o/{org}/guide/{slug}` | all | REQ-159, REQ-160, REQ-174, REQ-189, REQ-194 | default (headings, contents list, Next article, Learn more targets), not found, loading | 1440: contents list right; 390: contents as a collapsible block | `guide-article` |
| SCR-68 | First run tour | overlay on the first screen after sign in (per built in role) | all (tour of their role, custom roles inherit) | REQ-161 | step N of N (highlight only controls the role has), skipped, completed, replay from Guide, reduced motion (no animation), keyboard (Esc skips, never blocks) | 390: coach marks become a bottom sheet with Next and Skip | `tour` |
| SCR-69 | Sample project checklist | panel on the project overview and on the dashboard of a workspace with no real project yet (D-113); every person can dismiss it (Dismiss button, remembered per person) | OA, QL create (`sample.create`); all see the checklist | REQ-162 | not created (offer, role aware), created (steps file your first bug, run a test), step done, delete confirm, exists (409 message), dismissed, loading, error | 390: checklist in a collapsible card | `sample-project` |

### 6.7 CI results, flaky tests and automated runs (Stage 11A)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-70 | Unmatched tests | panel on `/o/{org}/runs/{id}` for an automated run | read all; create cases OA, QL (`data.import`) | REQ-172 | default (name, class, status, error), none unmatched (empty), choose suite and create, created, loading, error | 390: list of cards | `unmatched-tests` |
| SCR-71 | Flaky tests | `/o/{org}/tests/flaky` | all (`dashboard.read`) | REQ-146, REQ-173 | default (case, flip count, last 10 results as text and marks, known flaky), hidden (fewer than 3 completed runs, with the reason), empty, mark known flaky dialog (reason; OA, QL and QE can mark, API-323), "Marked flaky by <name>" with the reason and a Clear button for QL and OA only (D-111, D-113), loading, error | 390: cards, result history as a compact text row | `flaky` |

### 6.8 Pricing, demo, restore and public API docs (Stage 11B; restore Stage 9)

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-72 | Pricing | `/pricing` (also in app at `/o/{org}/pricing`) | Public and all | REQ-195, REQ-196, REQ-113 | default (four plans, who it is for, limits, Join the waitlist or Talk to us), annual (two months free, prices switch), comparison table (real table with row headers), current plan marked (in app), loading, error | 1440: four columns and a table; 390: plan cards stacked, comparison table becomes one card per feature group | `pricing` |
| SCR-73 | Waitlist dialog | opens from SCR-72 | Public and all | REQ-197 | default (email, plan, consent line), submitting, done ("you are on the list", nothing charged), error (422), rate limited | 390: sheet | `waitlist` |
| SCR-74 | Demo sign in | `/demo` (only when `DEMO_MODE=true`, else the not found page) | Public | REQ-200 to REQ-202 | default (five role buttons and the demo explanation), signing in (loading), error, rate limited; every app page shows the demo banner (shell change) | 390: five full width buttons | `demo` |
| SCR-75 | Restore workspace | `/restore-workspace` | the owner, signed in, with the token | REQ-126 | default (name, purge date, Restore), restored, link invalid or used, error | 390: single card | `restore-workspace` |
| SCR-76 | Public API docs | `/docs/api` | Public | REQ-181, REQ-198 | default (public endpoints, error envelope, authentication, scopes, pagination, rate limits, curl examples with copy buttons), loading, error | 1440: navigation left; 390: collapsible sections, code blocks scroll inside themselves | `api-docs` |

### 6.9 Shared states

| ID | Screen | Route | Who sees it | REQs | States | 390 and 1440 notes | Slug |
|---|---|---|---|---|---|---|---|
| SCR-77 | Permission denied | any forbidden route, and inside the settings shell | signed in roles without the key | REQ-097, REQ-098, REQ-123 | default (what the screen is, which role can use it, link back), inside the shell variant, deactivated member (403 `member_deactivated`, sign out only), two factor required gate (links to SCR-48) | 390 and 1440: centered card, no data requested | `denied` |

## 7. Existing screens: what changes in version 2

Behaviour stays (REQ-073, D-089); the v2 design applies to all of them in Stage 8 (tokens, three themes, light and dark, density, type, motion). The extra changes by screen:

| ID | Screen | Version 2 change | REQs | Stage |
|---|---|---|---|---|
| Shell | App shell | Top bar gains the AI icon (gradient, name "Ask QA Pilot", 44 px, tooltip with the shortcut), the notification bell (SCR-49), the theme and mode quick switch and the Ctrl+K shortcut; the sidebar gains AI home, Written reports, Test plans, Exploratory, Requirements, Guide, Pricing, My work (shown per role, `PERSONAS_AND_ROLES.md` section 7.6); an org logo and accent; a demo banner when `is_demo`; a provider health dot for OA; menus follow permission keys, not role names | REQ-064 to REQ-067, REQ-075, REQ-076, REQ-097, REQ-127, REQ-202 | 8, 9, 10 |
| SCR-01 | Login | Redesign; second step to SCR-47 for users with a factor; password rules link; demo link when `DEMO_MODE`; reduced motion | REQ-105, REQ-201 | 8, 9 |
| SCR-02 | Register | Shows the platform password policy text from API-163 | REQ-108 | 9 |
| SCR-03 | Org setup | Redesign only | REQ-073 | 8 |
| SCR-04 | Accept invitation | Shows the role (built in or custom name) and the allowed domain error | REQ-109 | 9 |
| SCR-05 | Dashboard | Hero metrics with 14 day sparklines, trend arrows with text and colour coded readiness cards with the word; widgets for defect trends by component, mean time to fix, reopen rate, coverage by requirement, flaky tests, readiness history, milestones; each chart and metric opens the filtered list; text alternatives; skeletons; My work link; empty states per widget | REQ-142 to REQ-151, REQ-163 | 10 |
| SCR-06 | Projects | Sample project offer; sample tag; empty state with the guide link | REQ-162, REQ-163 | 10 |
| SCR-07 | Project overview | Sample checklist panel (SCR-69); integration rule shown to OA; auto reopen status chip | REQ-121, REQ-162, REQ-168 | 9, 10, 11A |
| SCR-08 | Bug list | Custom field columns and filters, followed by me, link filter, date filters used by chart click through, severity and priority from the configurable scale with text labels, AI mark column filter | REQ-068, REQ-116, REQ-150 | 8, 9, 10 |
| SCR-09 | Kanban board | Columns follow the configured statuses and their order; a move that lacks required fields or rights shows the requirement before the drop and a clear message after; vivid severity badges | REQ-068, REQ-114, REQ-115 | 8, 9 |
| SCR-10 | Bug detail | AI panel shows why, inputs used and confidence in one component; AI mark and "via MCP" or "via GitHub" marks in activity; custom fields; follow button; links panel (commits, pull requests, GitHub and Jira issues, Create GitHub issue and Jira actions); annotation editor from uploads; originals marked restricted; required fields hint before a status move | REQ-080, REQ-085, REQ-115, REQ-116, REQ-128, REQ-157, REQ-166, REQ-167, REQ-175, REQ-188 | 8, 9, 10, 11A |
| SCR-11 | New bug | Template picker, custom fields, AI Bug Writer with why and confidence, capture draft landing (prefilled from the extension, nothing saved until Save), raised from an exploratory session | REQ-085, REQ-116, REQ-117, REQ-155, REQ-193 | 8, 9, 10, 11A |
| SCR-12 | Test suites | Run type and flaky markers on cases; requirement link count; empty state | REQ-156, REQ-173, REQ-163 | 10, 11A |
| SCR-13 | Test case editor | Template picker, custom fields, requirement links, known flaky mark and history, AI generator with why and confidence | REQ-085, REQ-116, REQ-117, REQ-156, REQ-173 | 8, 9, 10, 11A |
| SCR-14 | Test runs | Type badge in text (manual or automated), commit and branch for automated, plan filter | REQ-153, REQ-172 | 10, 11A |
| SCR-15 | Test run execution | Create report action, duration and error text for automated results, unmatched tests panel (SCR-70), failed automated results raise a bug | REQ-132, REQ-172 | 10, 11A |
| SCR-16 | Releases | Milestone column, verdict word of the latest report, empty state | REQ-154, REQ-131 | 10 |
| SCR-17 | Release detail | Readiness uses the configurable rules and shows which rule failed; Create report button (SCR-52); readiness history chart; verdict and report links; AI summary with why and confidence | REQ-085, REQ-120, REQ-131, REQ-147 | 8, 9, 10 |
| SCR-18 | Reports | Gains a "Written reports" entry that opens SCR-51; the v1 charts stay | REQ-131 | 10 |
| SCR-19 | Members and roles | Becomes Settings, Members and roles (`/o/{org}/settings/members`, the old route redirects): status column, role select with custom roles, deactivate and reactivate, transfer ownership dialog (password and code), end sessions, reset two factor, invite with custom role and the allowed domain error; deactivated shown greyed with their name kept | REQ-099 to REQ-103, REQ-105, REQ-107, REQ-109 | 9 |
| SCR-20 | Settings | Replaced by the shell SCR-26 and its areas; the v1 tabs map: Organization to General and AI, Profile to SCR-45, Audit to SCR-34 | REQ-097 | 9 |
| SCR-21 | AI usage | Reached from AI settings and AI home; columns provider, attempts, fallback reason; provider health banner for OA | REQ-094 | 8 |
| SCR-22 | Not found | Redesign; distinct from SCR-77 (a route that exists but is not allowed) | REQ-073 | 8 |

## 8. Layout check and parity obligations

* Every id in section 6 (SCR-23 to SCR-77) and every changed screen in section 7 is added to `e2e/scripts/check-app-layout.mjs` by the stage that builds it, with each state in its States column that can be reached by a fixture, at the nine widths, in light and dark, and in the default theme (the three theme comparison runs only the dashboard, bug detail, AI panel and AI home, REQ-064).
* New panels and dialogs (SCR-23, SCR-24, SCR-32, SCR-42 create, SCR-44 create, SCR-46, SCR-48, SCR-49, SCR-52, SCR-55, SCR-65, SCR-68, SCR-73) are opened by an explicit step so they are checked open, with the focus trap and Esc asserted (REQ-071).
* Public screens (SCR-47, SCR-57, SCR-72, SCR-74, SCR-75, SCR-76) are checked signed out; SCR-57 also checks the headers and that no app navigation or internal id is present.
* The `denied` state of each role gated screen is checked with a role that lacks the key (SCR-77 content, no request for the screen's data).
* `check-a11y-tree.mjs` runs at 390 and 1440 px for all of them (REQ-152), axe must report zero serious or critical issues, and the empty state of every list is asserted (REQ-163).
* Parity: each new screen gets `<slug>-default-desktop` and `<slug>-default-mobile` (light), plus `-dark` variants and one file per extra state captured at desktop, compared with the v2 prototype and listed in the stage review.

## 9. Counts (version 2)

55 new ids, SCR-23 to SCR-77: AI 3, settings shell and areas 23 (SCR-26 to SCR-48), notifications 2, reports 7, my work and testing depth 8, guidance 4, CI and flaky 2, pricing, demo, restore and docs 5, shared states 1. By stage that builds the screen: 8 has 4 (SCR-23, SCR-24, SCR-25, SCR-39), 9 has 23 (SCR-26 to SCR-38, SCR-40, SCR-44 as the list and "coming soon" shells, SCR-45 to SCR-50, SCR-75, SCR-77), 10 has 19 (SCR-51 to SCR-69), 11A has 5 (SCR-41 to SCR-43 and SCR-70, SCR-71; SCR-40 and SCR-44 gain their working parts), 11B has 4 (SCR-72, SCR-73, SCR-74, SCR-76). Together with SCR-01 to SCR-22 the product has 77 screens, panels and dialogs.
