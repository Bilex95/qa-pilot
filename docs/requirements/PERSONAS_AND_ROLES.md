# Personas and Roles

## 1. Personas

| Persona | Role | Context | Goals | Frustrations QA Pilot removes |
|---|---|---|---|---|
| Amara Okafor | Org Admin | Engineering manager at a 40 person SaaS company in Lagos | Set up the workspace, invite the team, control who can do what, watch AI spend | Chasing people for access; no visibility into tool usage |
| Lukas Weber | QA Lead | Leads 4 testers in Berlin, owns release sign off | Plan test cycles, triage incoming bugs quickly, tell stakeholders if the release can ship | Inconsistent bug reports, duplicate tickets, writing status summaries by hand |
| Priya Raman | QA Engineer | Manual and exploratory tester in Bengaluru | Report clear bugs fast, execute runs, write cases from user stories | Rewriting notes into templates, repetitive case writing |
| Diego Alvarez | Developer | Backend developer in Mexico City | See bugs assigned to him with clear repro steps, move them along, ask questions | Vague bugs, not knowing what to pick up next |
| Hana Sato | Viewer | Product manager in Tokyo | Know quality status and release risk at a glance | Asking QA for status updates |

The seed data (Stage 3) creates these personas plus extra members so every role has at least two users.

## 2. Roles

| Role key | Name | Summary |
|---|---|---|
| `org_admin` | Org Admin | Everything in the org, including members, settings, audit log and AI controls |
| `qa_lead` | QA Lead | Owns projects, releases, triage, test planning and reports; cannot manage members or org settings |
| `qa_engineer` | QA Engineer | Reports and edits bugs, writes cases, executes runs, uses AI helpers |
| `developer` | Developer | Works assigned bugs, self assigns unassigned bugs, comments, reports bugs without severity or priority (D-006, D-032) |
| `viewer` | Viewer | Read only across the org except comments; no AI (D-007) |

Rules that apply to everyone:
* Roles are per membership; a user can be QA Lead in one org and Viewer in another (D-022).
* A role never grants access to another org (REQ-008).
* AI features never let a user do more than they could do by hand (D-028).

## 3. Permission matrix

Legend: **Y** allowed, **O** own records only (see notes), **A** assigned to me only, **N** denied (403, control hidden or disabled in UI). Action keys are the names used by backend policy helpers.

### 3.1 Org, members, settings

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `org.read` | Y | Y | Y | Y | Y |
| `org.update_settings` | Y | N | N | N | N |
| `member.list` (members screen) | Y | Y | N | N | N |
| `member.list_basic` (assignee pickers) | Y | Y | Y | Y | Y |
| `member.update_role` | Y | N | N | N | N |
| `member.remove` | Y | N | N | N | N |
| `invitation.create` / `invitation.revoke` | Y | N | N | N | N |
| `invitation.list` | Y | Y | N | N | N |
| `audit.read` | Y | N | N | N | N |
| `label.manage` | Y | Y | N | N | N |

### 3.2 Projects

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `project.read` | Y | Y | Y | Y | Y |
| `project.create` / `project.update` / `project.archive` | Y | Y | N | N | N |
| `component.manage` / `environment.manage` | Y | Y | N | N | N |

### 3.3 Bugs

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `bug.read` (list, board, detail, activity) | Y | Y | Y | Y | Y |
| `bug.create` | Y | Y | Y | Y (no severity or priority) | N |
| `bug.update_fields` (title, description, steps, expected, actual, component, environment, labels, release) | Y | Y | Y | O (reported by me) | N |
| `bug.set_severity_priority` | Y | Y | Y | N | N |
| `bug.assign` | Y | Y | Y | Self (only when unassigned) | N |
| `bug.transition` | Y (any allowed) | Y (any allowed) | Y (QA transitions, section 4 of DOMAIN_MODEL) | A (dev transitions) | N |
| `bug.delete` | Y | Y | N | N | N |
| `comment.create` | Y | Y | Y | Y | Y |
| `comment.update` / `comment.delete` | Y (delete any) | O | O | O | O |
| `attachment.upload` | Y | Y | Y | Y | N |
| `attachment.delete` | Y | Y | O | O | N |
| `attachment.download` | Y | Y | Y | Y | Y |
| `saved_view.manage` | Y | Y | Y | Y | Y (private views only) |

### 3.4 Test management

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `test.read` (suites, cases, runs) | Y | Y | Y | Y | Y |
| `suite.manage` | Y | Y | Y | N | N |
| `case.manage` | Y | Y | Y | N | N |
| `run.create` | Y | Y | Y | N | N |
| `run.execute` (record results) | Y | Y | Y | N | N |
| `run.complete` | Y | Y | Y | N | N |
| `run.bug_from_failure` | Y | Y | Y | N | N |

### 3.5 Releases, dashboard, reports

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `release.read` (including readiness and accepted summary) | Y | Y | Y | Y | Y |
| `release.manage` (create, edit, status, link bugs and runs) | Y | Y | N | N | N |
| `dashboard.read` / `report.read` | Y | Y | Y | Y | Y |
| `report.export` | Y | Y | Y | Y | Y |

### 3.6 AI

| Action key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `ai.bug_writer` / `ai.explain_log` / `ai.duplicates` | Y | Y | Y | Y | N |
| `ai.triage` | Y | Y | Y | N | N |
| `ai.test_cases` | Y | Y | Y | N | N |
| `ai.release_summary` | Y | Y | N | N | N |
| `ai.usage_read` (AI usage screen) | Y | Y | N | N | N |
| `ai.configure` (on or off, daily limit) | Y | N | N | N | N |

All AI actions also require the org setting AI on (D-027) and respect rate limits (D-012).

## 4. Navigation per role

| Menu item | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| Dashboard | Y | Y | Y | Y | Y |
| Projects | Y | Y | Y | Y | Y |
| Bugs (list) | Y | Y | Y | Y | Y |
| Board | Y | Y | Y | Y | Y |
| Test suites | Y | Y | Y | Y | Y |
| Test runs | Y | Y | Y | Y | Y |
| Releases | Y | Y | Y | Y | Y |
| Reports | Y | Y | Y | Y | Y |
| Members | Y | Y (read only) | N | N | N |
| Settings | Y (all tabs) | Profile and Labels tabs | Profile tab only | Profile tab only | Profile tab only |
| AI usage | Y | Y | N | N | N |
| "Report bug" button | Y | Y | Y | Y | N |

---

# Version 2 additions (Stage 7, REQUIREMENTS_V2.md)

## 5. Audiences and personas

Version 2 serves five audiences. First focus: small agencies and startup product teams (D-089). The five built in roles stay the same; each audience maps onto them. The names below are fictional.

| Audience | Persona | Built in role they use | Likely plan | Goals | Pains | First hour in QA Pilot | Features they care about |
|---|---|---|---|---|---|---|---|
| Freelance QA tester | Noor Haddad, tests web apps for three clients | Org Admin of her own workspace (Solo Flight), invites a client as Viewer | Solo Flight | Look professional to clients, find and report bugs fast, hand over a report | Rewriting notes, screenshots by hand, spreadsheets for test cases, clients asking for status | Signs up, runs the sample project, files a bug with the capture extension, asks Ask QA Pilot to draft test cases, creates a run, writes a report and shares a link with the client | Capture and annotation (REQ-157, REQ-191), AI drafts (REQ-079), QA report and share link (REQ-131, REQ-139), free plan (REQ-195), own API key (REQ-089) |
| Freelance creator | Sam Brooks, builds apps and sites for clients | Org Admin, works as QA Engineer on his own work | Solo Flight | Know it works before handing over, keep a clean record of what was tested | No QA process, tests in his head, no proof of testing | Imports a CSV of issues, uses the guide "how to test a web app", runs a small test plan, exports a PDF report for the client | Guide centre and sample project (REQ-159, REQ-162), test plans (REQ-153), PDF (REQ-138), CSV import (REQ-124) |
| Small agency | Elena Costa, runs a 12 person agency with several client projects | Org Admin (Elena), QA Lead, QA Engineers, Developers, clients as Viewers | Co-Pilot | One tool for all clients, GitHub and Slack in the loop, reports clients read without an account | Tool sprawl, chasing status, bugs lost between chat and issues, no audit of who changed what | Creates a project per client, connects GitHub and Slack, invites the team with roles, sets SLAs, publishes the first release report with a share link | GitHub and Slack (REQ-165, REQ-169), share links (REQ-139), API keys (REQ-179), notifications (REQ-127), settings basics (REQ-097) |
| Startup product team | Marcus Lee, QA Lead of a 25 person startup | QA Lead, with developers and a product manager as Viewer | Co-Pilot then Flight Crew | Fast triage, test results from CI next to manual runs, release decisions the CEO can read | Flaky tests, unclear release status, slow tools, AI that is a black box | Connects GitHub, adds the CI step, asks Ask QA Pilot why a release is blocked, reviews the written report and approves it | CI import and flaky tests (REQ-171 to REQ-173), AI front door (REQ-075), explainable AI (REQ-085), dashboard (REQ-142 to REQ-150); Jira (REQ-175) is deferred until after the demo (D-113) |
| Enterprise QA | Dr. Ingrid Falk, head of QA at a regulated company | Org Admin (owner), custom roles for auditors and vendors | Mission Control | Control who can do what, evidence for auditors, data kept inside rules, own AI | Uncontrolled access, no audit trail, AI data leaving the company, tools that cannot be configured | Requires two factor sign in, sets password policy and allowed domains, creates a read only auditor role, configures workflow and required fields, reviews the audit log and exports it | Custom roles (REQ-100, REQ-101), two factor policy (REQ-106), audit log filters and export (REQ-111, REQ-112), workflow (REQ-114, REQ-115), own API key and MCP (REQ-089, REQ-184), data export (REQ-125). SSO is not in v2 (D-096) |

The v1 personas (Amara, Lukas, Priya, Diego, Hana) stay the seed personas in the demo and map to the role of each audience above: Amara is the agency or enterprise Org Admin, Lukas the startup QA Lead, Priya the QA Engineer, Diego the Developer and Hana the client or product manager Viewer.

## 6. Rules for permissions in version 2

* **Permission keys.** Every action has a key named `<area>.<action>` in lower case with dots (D-090), for example `report.approve`. The policy helpers check keys, not role names.
* **Built in roles are fixed sets of keys.** The five roles are stored as built in roles (REQ-099); they cannot be edited or deleted (409 `builtin_role_immutable`). Their keys are exactly the matrices in sections 3 and 7.
* **Custom roles.** A custom role is a named set of permission keys, created per org by a holder of `role.manage` (Org Admin by default). It never grants more than its creator has: saving a key the editor lacks returns 403 `role_exceeds_creator` (REQ-101). A custom role cannot hold `member.remove`, `org.transfer_ownership` or `data.delete_workspace` (keys reserved to Org Admin, D-090). A role in use cannot be deleted (409 `role_in_use`).
* **One role per membership** (D-022) stays: a member has one built in or custom role per org.
* **AI and keys never exceed the person.** AI proposals run under the confirming user's keys; API keys and MCP keys run as their creator and never exceed the creator's current keys (REQ-180, REQ-186).
* **The API is the authority.** Menus follow permissions, but a forbidden call returns 403 `forbidden` whatever the UI shows; cross tenant calls return 404 (D-003).
* **A deactivated member** has no keys and every call returns 403 `member_deactivated` (REQ-102).

## 7. Version 2 permission matrix

Same legend as section 3. Keys are new unless marked existing. A custom role may hold any subset the creator holds.

### 7.1 Settings areas, security, data

| Permission key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `settings.general.update` (General) | Y | N | N | N | N |
| `settings.security.manage` (two factor policy, password policy, domains, session length) | Y | N | N | N | N |
| `settings.plan.read` (Plan and usage) | Y | N | N | N | N |
| `role.manage` (custom roles, grid) | Y | N | N | N | N |
| `member.deactivate` | Y | N | N | N | N |
| `member.reset_mfa` (reset a member's two factor, REQ-105) | Y | N | N | N | N |
| `member.revoke_sessions` (end a member's sessions, REQ-107) | Y | N | N | N | N |
| `system.health.read` (provider health, scheduler, REQ-212) | Y | N | N | N | N |
| `org.transfer_ownership` (owner only) | Y (owner) | N | N | N | N |
| `audit.read` (existing) | Y | N | N | N | N |
| `audit.export` | Y | N | N | N | N |
| `settings.workflow.manage` | Y | Y | N | N | N |
| `settings.fields.manage` (custom fields, templates, scales) | Y | Y | N | N | N |
| `settings.sla.manage` (SLAs, readiness, auto reopen) | Y | Y | N | N | N |
| `integration.read` (status only) | Y | Y | N | N | N |
| `integration.manage` (connect, disconnect, webhooks) | Y | N | N | N | N |
| `apikey.manage` | Y | N | N | N | N |
| `data.import` (CSV import) | Y | Y | N | N | N |
| `data.export` (full export) | Y | N | N | N | N |
| `data.delete_workspace` and retention | Y (owner) | N | N | N | N |
| `smtp.manage` | Y | N | N | N | N |
| `profile.manage_own`, `mfa.manage_own`, `session.manage_own`, `appearance.manage_own` | Y | Y | Y | Y | Y |

### 7.2 AI

| Permission key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `ai.ask` (Ask QA Pilot with read tools) | Y | Y | Y | Y | N |
| `ai.ask_read` (read only chat, no proposals) | Y | Y | Y | Y | Y |
| `ai.proposal.create` (data changing proposal cards) | Y | Y | Y | Y (only what `bug.create` or `comment.create` allow) | N |
| `ai.proposal.confirm` (confirm; the underlying action key must also be held) | Y | Y | Y | Y | N |
| `ai.home.read` | Y | Y | Y | Y | Y |
| `ai.instructions.workspace` | Y | Y | N | N | N |
| `ai.instructions.personal` | Y | Y | Y | Y | N |
| `ai.configure` (existing: on or off, limits; now also per feature switches) | Y | N | N | N | N |
| `ai.provider.manage` (own key, test connection, delete) | Y | N | N | N | N |
| `ai.setup.read` (Setup tab detail) | Y | Y | Y | Y | Y (own source only, no usage) |
| `ai.usage_read` (existing) | Y | Y | N | N | N |
| `ai.report_draft` | Y | Y | Y (run reports) | N | N |
| existing `ai.bug_writer`, `ai.triage`, `ai.test_cases`, `ai.release_summary`, `ai.explain_log`, `ai.duplicates` | as section 3.6 | | | | |

### 7.3 Reports, share links, dashboard

| Permission key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `report.read` (approved reports and versions; existing) | Y | Y | Y | Y | Y |
| `report.create_release` | Y | Y | N | N | N |
| `report.create_run` | Y | Y | Y | N | N |
| `report.edit_draft` | Y | Y | Y (own run reports) | N | N |
| `report.approve` | Y | Y | N | N | N |
| `report.export` (PDF; existing key) | Y | Y | Y | Y | Y |
| `report.share` (create and revoke links) | Y | Y | N | N | N |
| `report.schedule` | Y | Y | N | N | N |
| `dashboard.read` (existing, includes My work) | Y | Y | Y | Y | Y |

### 7.4 Testing depth, capture, notifications, guidance

| Permission key | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| `plan.manage` and `milestone.manage` | Y | Y | N | N | N |
| `plan.read` | Y | Y | Y | Y | Y |
| `exploratory.manage` (create, run, annotate) | Y | Y | Y | N | N |
| `exploratory.read` | Y | Y | Y | Y | Y |
| `requirement.manage` (create, edit requirement records) | Y | Y | N | N | N |
| `requirement.link` (link cases) | Y | Y | Y | N | N |
| `attachment.annotate` (annotate and flatten images; needs `attachment.upload`) | Y | Y | Y | Y | N |
| `capture.create` (extension draft, via key scope) | Y | Y | Y | Y | N |
| `ci.import` (via key scope `ci:write`) | Y | Y | Y | Y | N |
| `notification.read_own`, `notification.configure_own` | Y | Y | Y | Y | Y |
| `guide.read` | Y | Y | Y | Y | Y |
| `sample.create` (sample project) | Y | Y | N | N | N |
| `case.flaky_mark` (mark a case known flaky, with a reason; recorded with who and when, D-111, D-113) | Y | Y | Y | N | N |
| `case.flaky_clear` (clear the known flaky mark) | Y | Y | N | N | N |
| `mcp.use` (key scope; tool access follows the key owner's other keys) | Y | Y | Y | Y | N |

### 7.5 Settings area visibility per built in role

| Area | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| General, Members and roles, Security, Audit log, Plan and usage, Data | Y | N | N | N | N |
| Workflow, Fields and templates, SLAs and quality rules | Y | Y | N | N | N |
| AI | Y (all) | Y (Setup view, instructions) | N | N | N |
| Integrations | Y | Y (read only status) | N | N | N |
| API keys | Y | N | N | N | N |
| Profile, notifications and appearance | Y | Y | Y | Y | Y |

Members (the v1 list) stays visible to Org Admin and QA Lead (read only for QA Lead); the new Members and roles area adds invite, role change, deactivate, transfer and custom roles for Org Admin only.

### 7.6 Navigation additions

| Menu item | Org Admin | QA Lead | QA Engineer | Developer | Viewer |
|---|---|---|---|---|---|
| AI icon (top bar) and Ask QA Pilot | Y | Y | Y | Y | Y (read only) |
| AI home | Y | Y | Y | Y | Y |
| Bell (notifications) | Y | Y | Y | Y | Y |
| Reports (written reports) | Y | Y | Y | Y | Y (read approved) |
| Test plans, Exploratory sessions | Y | Y | Y | Y (read) | Y (read) |
| Guide | Y | Y | Y | Y | Y |
| Pricing (also public) | Y | Y | Y | Y | Y |

## 8. Permission key list

Grouped by area. Existing keys from section 3 are unchanged and not repeated.

* **Settings and org:** `settings.general.update`, `settings.security.manage`, `settings.plan.read`, `settings.workflow.manage`, `settings.fields.manage`, `settings.sla.manage`, `role.manage`, `member.deactivate`, `member.reset_mfa`, `member.revoke_sessions`, `system.health.read`, `org.transfer_ownership`, `audit.export`, `smtp.manage`.
* **Data:** `data.import`, `data.export`, `data.delete_workspace`.
* **Connections:** `integration.read`, `integration.manage`, `apikey.manage`, `mcp.use`, `ci.import`, `capture.create`.
* **AI:** `ai.ask`, `ai.ask_read`, `ai.proposal.create`, `ai.proposal.confirm`, `ai.home.read`, `ai.instructions.workspace`, `ai.instructions.personal`, `ai.provider.manage`, `ai.setup.read`, `ai.report_draft`.
* **Reports:** `report.create_release`, `report.create_run`, `report.edit_draft`, `report.approve`, `report.share`, `report.schedule`.
* **Testing depth:** `plan.read`, `plan.manage`, `milestone.manage`, `exploratory.read`, `exploratory.manage`, `requirement.manage`, `requirement.link`, `attachment.annotate`.
* **Personal and guidance:** `profile.manage_own`, `mfa.manage_own`, `session.manage_own`, `appearance.manage_own`, `notification.read_own`, `notification.configure_own`, `guide.read`, `sample.create`.
* **Reserved to Org Admin (a custom role can never hold them):** `member.remove`, `org.transfer_ownership`, `data.delete_workspace`.

Every key is tested by the parametrised role test of REQ-098 and listed in the grid of REQ-100 with a one line description.
