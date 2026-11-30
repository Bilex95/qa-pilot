# Domain Model

All ids are UUIDs. All timestamps are UTC (D-024). Every tenant owned table has a non null `org_id` and an index that starts with `org_id`. Columns `created_at` and `updated_at` exist on every table and are not repeated below.

## 1. Entities

### 1.1 Identity and tenancy (modules `auth`, `orgs`)

| Entity | Fields | Notes |
|---|---|---|
| **User** | id, email (unique, lowercased), full_name, password_hash, is_active, last_login_at | Not tenant owned; joined to orgs through Membership |
| **RefreshToken** | id, user_id, token_hash (unique), expires_at, revoked_at, replaced_by_id, user_agent | Rotation chain (D-010) |
| **Organization** | id, name, slug (unique), ai_enabled (default true), ai_daily_limit (default 500), created_by_id | The tenant |
| **Membership** | id, org_id, user_id, role (`org_admin`, `qa_lead`, `qa_engineer`, `developer`, `viewer`), status (`active`, `removed`) | Unique (org_id, user_id) |
| **Invitation** | id, org_id, email, role, token_hash (unique), invited_by_id, expires_at, accepted_at, accepted_by_id, revoked_at | Single use (D-011) |

### 1.2 Projects (module `projects`)

| Entity | Fields | Notes |
|---|---|---|
| **Project** | id, org_id, name, key (2 to 6 uppercase), description, archived_at, next_bug_number (default 1) | Unique (org_id, key) |
| **Component** | id, org_id, project_id, name, description | Unique (project_id, name) |
| **Environment** | id, org_id, project_id, name, sort_order | Defaults dev, staging, prod |
| **Label** | id, org_id, name, color (token name) | Unique (org_id, name) |

### 1.3 Bugs (module `bugs`)

| Entity | Fields | Notes |
|---|---|---|
| **Bug** | id, org_id, project_id, number, title, description, steps_to_reproduce (list of strings), expected_result, actual_result, severity, priority, status, component_id, environment_id, reporter_id, assignee_id, release_id, source_run_result_id, ai_assisted (bool), status_changed_at, resolved_at, closed_at, deleted_at | Key is `{project.key}-{number}`; unique (project_id, number) |
| **BugLabel** | bug_id, label_id, org_id | Join table |
| **Comment** | id, org_id, bug_id, author_id, body, edited_at, deleted_at | |
| **Attachment** | id, org_id, bug_id, uploaded_by_id, filename, content_type, size_bytes, storage_key | File on local volume (D-009) |
| **BugActivity** | id, org_id, bug_id, actor_id, kind (`created`, `field_changed`, `status_changed`, `assigned`, `commented`, `attachment_added`, `attachment_removed`, `linked_release`), field, old_value, new_value | Timeline (REQ-025) |
| **SavedView** | id, org_id, user_id, name, filters (JSON) | Private (D-017) |

### 1.4 Test management (module `testing`)

| Entity | Fields | Notes |
|---|---|---|
| **TestSuite** | id, org_id, project_id, name, description, component_id, deleted_at | |
| **TestCase** | id, org_id, suite_id, title, preconditions, steps (list of {action, expected}), tags (list), priority, case_type (`positive`, `negative`, `edge`), ai_generated (bool), deleted_at | |
| **TestRun** | id, org_id, project_id, name, environment_id, release_id, status (`in_progress`, `completed`), created_by_id, started_at, completed_at | |
| **TestRunResult** | id, org_id, run_id, case_id, case_title (snapshot), steps (snapshot), result (`untested`, `pass`, `fail`, `blocked`, `skipped`), failed_step_index, actual_result, note, executed_by_id, executed_at | Snapshot keeps history stable (REQ-032) |

### 1.5 Releases (module `releases`)

| Entity | Fields | Notes |
|---|---|---|
| **Release** | id, org_id, project_id, name (version), description, target_date, status (`planned`, `in_progress`, `released`), released_at, ai_summary (text, accepted only), ai_summary_at, ai_summary_by_id | Readiness is computed, not stored (D-014) |

### 1.6 AI and audit (modules `ai`, `audit`)

| Entity | Fields | Notes |
|---|---|---|
| **AIUsage** | id, org_id, user_id, feature (`bug_writer`, `explain_log`, `triage`, `duplicates`, `test_cases`, `release_summary`), provider, model, status (`ok`, `invalid_output`, `error`, `rate_limited`, `fallback`), input_tokens, output_tokens, latency_ms, outcome (`accepted`, `edited`, `discarded`, null) | No prompt text (D-018) |
| **AuditEvent** | id, org_id (nullable for auth events before org), actor_id, action, entity_type, entity_id, data (JSON, no secrets), ip, request_id | Append only |

## 2. Relationships (ER diagram)

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : has
    ORGANIZATION ||--o{ MEMBERSHIP : has
    ORGANIZATION ||--o{ INVITATION : issues
    USER ||--o{ REFRESH_TOKEN : owns
    ORGANIZATION ||--o{ PROJECT : owns
    ORGANIZATION ||--o{ LABEL : defines
    PROJECT ||--o{ COMPONENT : has
    PROJECT ||--o{ ENVIRONMENT : has
    PROJECT ||--o{ BUG : contains
    PROJECT ||--o{ TEST_SUITE : contains
    PROJECT ||--o{ TEST_RUN : contains
    PROJECT ||--o{ RELEASE : plans
    BUG }o--o{ LABEL : tagged
    BUG ||--o{ COMMENT : has
    BUG ||--o{ ATTACHMENT : has
    BUG ||--o{ BUG_ACTIVITY : logs
    BUG }o--o| COMPONENT : in
    BUG }o--o| ENVIRONMENT : found_in
    BUG }o--o| RELEASE : targets
    BUG }o--o| TEST_RUN_RESULT : created_from
    USER ||--o{ BUG : reports
    USER |o--o{ BUG : assigned
    TEST_SUITE ||--o{ TEST_CASE : contains
    TEST_RUN ||--o{ TEST_RUN_RESULT : records
    TEST_CASE ||--o{ TEST_RUN_RESULT : snapshot_of
    TEST_RUN }o--o| RELEASE : verifies
    TEST_RUN }o--o| ENVIRONMENT : runs_on
    ORGANIZATION ||--o{ AI_USAGE : meters
    ORGANIZATION ||--o{ AUDIT_EVENT : records
    USER ||--o{ SAVED_VIEW : saves
```

## 3. Enumerations

| Enum | Values |
|---|---|
| Severity | `critical`, `high`, `medium`, `low` |
| Priority | `p1`, `p2`, `p3`, `p4` |
| Bug status | `new`, `triaged`, `in_progress`, `fixed`, `ready_for_retest`, `verified`, `closed`, `reopened`, `wont_fix` |
| Open statuses | every status except `verified`, `closed`, `wont_fix` |
| Run result | `untested`, `pass`, `fail`, `blocked`, `skipped` |
| Run status | `in_progress`, `completed` |
| Release status | `planned`, `in_progress`, `released` |
| Readiness | `ready`, `at_risk`, `blocked` |

## 4. Bug state machine (D-005, D-006)

```mermaid
stateDiagram-v2
    [*] --> new
    new --> triaged
    new --> wont_fix
    triaged --> in_progress
    triaged --> wont_fix
    in_progress --> fixed
    in_progress --> triaged
    fixed --> ready_for_retest
    fixed --> reopened
    ready_for_retest --> verified
    ready_for_retest --> reopened
    verified --> closed
    verified --> reopened
    closed --> reopened
    wont_fix --> reopened
    reopened --> triaged
    reopened --> in_progress
```

### Allowed transitions and who may perform them

Org Admin and QA Lead may perform every transition below. The table lists the additional roles.

| From | To | Also allowed for | Meaning |
|---|---|---|---|
| new | triaged | QA Engineer | Severity and priority confirmed |
| new | wont_fix | (Admin, Lead only) | Rejected at triage |
| triaged | in_progress | Developer (assignee) | Work started |
| triaged | wont_fix | (Admin, Lead only) | Decided not to fix |
| in_progress | fixed | Developer (assignee) | Code fix done |
| in_progress | triaged | Developer (assignee) | Handed back to backlog |
| fixed | ready_for_retest | Developer (assignee) | Fix deployed to a test environment |
| fixed | reopened | QA Engineer | Fix found not to work before deploy |
| ready_for_retest | verified | QA Engineer | Retest passed |
| ready_for_retest | reopened | QA Engineer | Retest failed |
| verified | closed | QA Engineer | Done |
| verified | reopened | QA Engineer | Regression found |
| closed | reopened | QA Engineer | Came back |
| wont_fix | reopened | (Admin, Lead only) | Decision reversed |
| reopened | triaged | (Admin, Lead only) | Back to triage |
| reopened | in_progress | Developer (assignee) | Work restarted |

Rules:
* "Developer (assignee)" means the developer is the bug's assignee, or the bug is unassigned, in which case the move self assigns it (D-006). A bug assigned to someone else returns 403.
* Viewer may perform no transition.
* A transition not in the table returns `409 invalid_transition` with `details.allowed` listing valid targets.
* Side effects: `status_changed_at` set on every move; `resolved_at` set on entering `fixed` or `wont_fix`; `closed_at` set on `closed`; both cleared on `reopened`. Every move writes a BugActivity and an AuditEvent.
* Moving to `in_progress` with no assignee assigns the acting user when that user is a Developer.
* Developers may also self assign an unassigned bug without changing its status (`PATCH` with their own id as `assignee_id`).

## 5. Other workflows

**Test run:** created `in_progress` with every result `untested`. Results can change while `in_progress`. `completed` freezes results. A run cannot be reopened in v1.

**Release:** `planned` to `in_progress` to `released` (Admin, Lead). `released` sets `released_at`. Readiness is advisory; a Lead may release a Blocked release, and the audit event records the readiness at that moment.

**Invitation:** pending to accepted, revoked or expired. Only pending invitations can be accepted.

**Membership:** active to removed. The last active Org Admin cannot be removed or demoted (D-022).

## 6. Audit events

| Action | When |
|---|---|
| `auth.register`, `auth.login`, `auth.login_failed`, `auth.logout`, `auth.password_changed`, `auth.refresh_reuse_detected` | Identity events |
| `org.created`, `org.settings_updated` | Org lifecycle and AI on or off |
| `member.role_changed`, `member.removed`, `invitation.created`, `invitation.revoked`, `invitation.accepted` | Access changes |
| `project.created`, `project.updated`, `project.archived` | Projects |
| `bug.created`, `bug.updated`, `bug.status_changed`, `bug.deleted`, `bug.assigned` | Bugs |
| `attachment.uploaded`, `attachment.deleted`, `comment.deleted` | Content |
| `suite.deleted`, `case.deleted`, `run.created`, `run.completed` | Testing |
| `release.created`, `release.status_changed`, `release.summary_accepted` | Releases |
| `ai.disabled`, `ai.enabled`, `ai.limit_changed` | AI controls |

Each event stores actor, org, entity, action, a small JSON payload without secrets, IP and request id.

---

# Version 2 (Stage 7)

Source: `REQUIREMENTS_V2.md` (REQ-064 to REQ-218), `PERSONAS_AND_ROLES.md` sections 5 to 8, decisions D-089 to D-106. This section only adds; sections 1 to 6 above stay valid and are changed only where section 7 says so. Nothing here is built in Stage 7 (documents only); each table carries the stage that creates it.

Conventions for every table below (same as the top of this file): UUID ids, UTC timestamps, `created_at` and `updated_at` on every table and not repeated, every tenant owned table has a non null `org_id` and every index starts with `org_id`. Extra conventions for version 2:

* `*_enc` means a secret stored by the one encryption module (D-095, REQ-208): a value of `key_id, nonce, ciphertext`. It is never returned, logged, audited or exported.
* `*_hash` means a SHA 256 hash of a random token (at least 32 bytes) with a short public `prefix` for lookup and display (REQ-209). The plain value is shown once.
* A table marked **platform** is not tenant owned (no `org_id`); an Org Admin can never read it through the API.
* A table marked **derived** can be rebuilt from other tables and is never the only copy of a fact.
* Stage 8, 9, 10, 11A or 11B is the stage whose migration creates the table.

## 7. Existing entities that change

All changes are additive: new nullable columns or columns with a default, so every existing row survives (see section 14).

| Entity | Added or changed | Notes |
|---|---|---|
| **Organization** | `owner_id` (user, backfilled from `created_by_id`), `plan` (default `solo_flight`, D-092), `is_demo` (default false), `deleted_at`, `purge_after` | Ownership transfer (REQ-103) writes `owner_id`. Soft deleted orgs answer 404 `org_not_found` to every member. `ai_enabled` and `ai_daily_limit` stay here (REQ-093) |
| **Membership** | `role_id` (FK to Role, backfilled from the v1 `role`), `status` gains `deactivated`, `deactivated_at`, `deactivated_by_id` | The v1 `role` text column stays and is kept in step for one release as the built in role key (`custom` for custom roles); policy helpers read `role_id` (D-102). Unique (org_id, user_id) unchanged |
| **Invitation** | `role_id` next to `role` | Same dual column rule as Membership |
| **User** | `password_changed_at` | Not tenant owned; MFA data lives in UserMfa |
| **RefreshToken** | `session_id` (FK to AuthSession) | Rotation chain (D-010) stays; revoking a session revokes its chain |
| **Project** | `is_sample` (default false) | Sample project (REQ-162); never counted against plan limits |
| **Bug** | `status` becomes a text key that must exist in the org's WorkflowStatus (the nine v1 values are seeded with the same keys), `source_session_id` (nullable FK to ExploratorySession), `external_ref` (nullable, import row key) | A text key, not a foreign key, so archived statuses keep history readable. Custom field values live in CustomFieldValue |
| **BugActivity** | `via` (`ui`, `ai`, `mcp`, `api_key`, `integration`, `system`, default `ui`), `actor_label` (nullable text such as `GitHub`), `proposal_id` (nullable) | Shows the AI mark and "via MCP" (REQ-080, REQ-188); kind gains `auto_reopened`, `link_added`, `custom_field_changed` |
| **Comment** | `via`, `mentions` (list of user ids parsed from `@name`) | Mentions feed notifications (REQ-128) |
| **Attachment** | `owner_type` (`bug`, `comment`, `exploratory_note`, `report`, default `bug`, backfilled) with `owner_id` (replaces the bug only link; `bug_id` stays filled for bugs), `kind` (`original`, `annotated`, `upload`), `parent_attachment_id`, `visibility` (`all`, `restricted`) | An annotated copy is a second Attachment whose parent is the original. The original is `restricted` (uploader, QA Lead, Org Admin, REQ-158). Public report pages serve only `annotated` or `upload` copies |
| **TestCase** | `custom values` through CustomFieldValue, `external_ref` | |
| **TestRun** | `run_type` (`manual`, `automated`, default `manual`), `test_plan_id` (nullable) | Automated details in AutomatedRunMeta |
| **TestRunResult** | `duration_ms`, `error_message` (text), `automated_name`, `matched_by` (`case_id`, `name`, `created`) | Used by CI import (REQ-172) |
| **Release** | `milestone_id` (nullable) | Thresholds come from QualityRules |
| **AIUsage** | `feature` gains `ask` and `report`; `source` (`default`, `own_key`), `attempts`, `fallback_reason` (if Prompt 0 did not already add them), `proposal_id` (nullable), `confidence` (`low`, `medium`, `high`, nullable), `ai_assisted_outcome` stays as `outcome` | Still no prompt text (D-018). `why` and `inputs_used` are returned to the user and not stored |
| **AuditEvent** | `source` (`ui`, `api_key`, `mcp`, `integration`, `system`, default `ui`), `ai_assisted` (bool, default false), `api_key_prefix`, `tool_name` | These columns carry "via MCP" and the AI mark, and back the filters of REQ-111. Index (org_id, created_at desc), (org_id, source, created_at), (org_id, ai_assisted, created_at), (org_id, actor_id, created_at) |

## 8. New entities

### 8.1 Roles, security, sessions and preferences (Stage 9, preferences Stage 8)

| Entity | Fields | Notes |
|---|---|---|
| **Role** (S9) | id, org_id, key (slug, unique per org), name (2 to 40 chars), description, is_builtin, copied_from_key (nullable built in key, used for tours, D-101), created_by_id | Unique (org_id, lower(name)). The five built in roles are seeded per org with `is_builtin = true` and cannot be edited or deleted (409 `builtin_role_immutable`). REQ-099, REQ-100 |
| **RolePermission** (S9) | role_id, org_id, permission_key | Primary key (role_id, permission_key). The key catalogue and its one line descriptions are a code constant (`PERSONAS_AND_ROLES.md` section 8), not a table. A custom role can never hold `member.remove`, `org.transfer_ownership` or `data.delete_workspace` (D-090). REQ-099, REQ-101 |
| **OrgSettings** (S9) | org_id (unique), logo_attachment_key, logo_content_type, accent_theme (`indigo`, `teal`, `coral`), time_zone (IANA), date_format (`iso`, `dmy`, `mdy`), language (default `en`), ai_usage_retention_days (default 90, max 90), audit_retention_days (default 365, max 365) | One row per org, created with the org and backfilled. REQ-104, REQ-126 |
| **OrgSecurityPolicy** (S9) | org_id (unique), require_mfa (bool), require_mfa_since, password_min_length (12 to 64), password_require_upper, password_require_lower, password_require_digit, password_require_symbol, password_blocklist_check (bool), allowed_email_domains (list, at most 20, lower case), session_max_age_days (1 to 30, default 30) | Defaults equal today's behaviour so no existing password is rejected at sign in. REQ-106, REQ-108, REQ-109, REQ-110 |
| **UserMfa** (S9) | id, user_id (unique), secret_enc, enabled_at, last_used_step (integer, blocks code replay), disabled_at | **Platform** (a person has one factor across orgs). TOTP only (D-096). REQ-105 |
| **MfaRecoveryCode** (S9) | id, user_id, code_hash, used_at | **Platform.** 10 per user, single use, replaced as a set. REQ-105 |
| **AuthSession** (S9) | id (also the refresh token family id), user_id, device_label, browser, os, ip_prefix (first two octets or the /48 of IPv6, no full address), created_at, last_used_at, revoked_at, revoked_by_id, end_reason (`user`, `admin`, `password_change`, `deactivated`, `expired`) | **Platform.** Backfilled from existing live RefreshToken chains with device `Unknown`. Index (user_id, revoked_at). REQ-107 |
| **UserPreference** (S8) | user_id (unique), theme (`indigo`, `teal`, `coral`, null = workspace default), color_mode (`light`, `dark`, `system`, default `system`), density (`comfortable`, `compact`) | **Platform.** Restored on every sign in. REQ-064 to REQ-066, REQ-123 |
| **WorkspaceDeletion** (S9) | id, org_id, requested_by_id, requested_at, purge_after (requested_at plus 30 days), restore_token_hash, restored_at, purged_at | One open row per org at most. REQ-126 |

### 8.2 Workflow, fields, templates, scales, SLAs and rules (Stage 9)

| Entity | Fields | Notes |
|---|---|---|
| **WorkflowStatus** | id, org_id, key (unique per org), name, category (`open`, `in_progress`, `resolved`, `closed`, `rejected`), sort_order, color_token, is_initial (exactly one), archived_at | Seeded with the nine v1 statuses: `new` and `reopened` and `triaged` open, `in_progress` in progress, `fixed` and `ready_for_retest` resolved, `verified` and `closed` closed, `wont_fix` rejected (the v1 "open statuses" list in section 3 is exactly the open, in progress and resolved categories). Reports, SLAs and the dashboard read the category, not the key. A status in use cannot be archived (409 `status_in_use`). REQ-114 |
| **WorkflowTransition** | id, org_id, from_status_id, to_status_id, assignee_rule (`any`, `assignee_or_unassigned`) | Unique (org_id, from_status_id, to_status_id). Seeded from the section 4 table. `assignee_or_unassigned` carries the Developer rule of D-006. REQ-114, REQ-115 |
| **WorkflowTransitionRole** | transition_id, org_id, role_id | The roles (built in or custom) that may use a transition; seeded from "Org Admin, QA Lead and the roles in the Also allowed column". REQ-115 |
| **WorkflowRequiredField** | id, org_id, status_id, field_ref (a built in field name such as `resolution_note`, `fix_version`, `assignee`, or `cf:<field id>`) | Unique (status_id, field_ref). A move without them returns 422 `required_field_missing`. REQ-115 |
| **CustomFieldDefinition** | id, org_id, entity (`bug`, `test_case`), project_id (nullable, null means whole org), key, name, type (`text`, `number`, `select`, `date`, `user`), required, options (list of strings, for `select`), sort_order, archived_at | Unique (org_id, entity, key). At most 20 active per org and entity (application rule, D-101). Archiving keeps values. REQ-116 |
| **CustomFieldValue** | id, org_id, field_id, entity_type, entity_id, value_text, value_number, value_date, value_user_id | Typed columns so filters can use indexes. Unique (field_id, entity_id). Index (org_id, field_id, value_text), (org_id, field_id, value_number), (org_id, field_id, value_date), (org_id, field_id, value_user_id). A `user` value must be an active member of the same org (NFR-TEN-03). REQ-116 |
| **Template** | id, org_id, entity (`bug`, `test_case`), project_id (nullable), name, title_pattern, description, steps (list), severity, label_ids, custom_values (map of field key to value), is_default, archived_at | At most one default per (org_id, entity, project_id) (partial unique index). REQ-117 |
| **ScaleLevel** | id, org_id, scale (`severity`, `priority`), key (`critical`, `high`, `medium`, `low`, `p1` to `p4`), label, color_token, sort_order | Four fixed rows per scale per org; only `label` and `color_token` change (D-030, D-101). Unique (org_id, scale, key). REQ-068, REQ-118 |
| **SlaRule** | id, org_id, severity_key, hours_to_fix (1 to 2000) | Unique (org_id, severity_key). Seeded with the v1 values (D-019). Breach is computed on read from these rows, not stored. REQ-119 |
| **QualityRules** | org_id (unique), max_open_critical, max_open_high, min_pass_rate, blocking_status_keys (list), warn_open_high, warn_pass_rate | Seeded with the D-014 values. Read by the readiness endpoint and by the report verdict (D-101). REQ-120 |
| **AutoReopenRule** | id, org_id, project_id, enabled (default false), trigger (`linked_test_failed`), created_by_id | Unique (project_id, trigger). The actor of a firing is `system`. REQ-121 |

### 8.3 AI (Stage 8)

| Entity | Fields | Notes |
|---|---|---|
| **WorkspaceAiSettings** | org_id (unique), mode (`default`, `own_key`), provider (`anthropic`, `openai`, `gemini`, `openai_compatible`), model, base_url (https only), key_enc, key_last4, tone (`concise`, `neutral`, `friendly`), output_language, workspace_instruction (at most 1,000 chars), instruction_set_by_id, instruction_set_at, last_test_at, last_test_status (`ok`, `http_401`, `http_404`, `timeout`, `error`), health_status (`ok`, `degraded`, `failing`), health_detail_code, health_changed_at | `GET` returns `key_last4` and never the key (REQ-090, D-095). With `mode = own_key` retry and fallback only use providers saved here (REQ-092). `base_url` is checked against the private and metadata address block list at save and at call (REQ-089). REQ-082, REQ-083, REQ-089 to REQ-095 |
| **AiFeatureSetting** | id, org_id, feature (`bug_writer`, `explain_log`, `triage`, `duplicates`, `test_cases`, `release_summary`, `ask`, `report`), enabled (default true), daily_limit (nullable) | Unique (org_id, feature). Missing rows mean enabled with no extra limit. REQ-093 |
| **UserAiInstruction** | id, org_id, user_id, text (at most 1,000 chars) | Unique (org_id, user_id). Added to the context as data under the guardrails. REQ-082 |
| **AiProposal** | id, org_id, user_id (the person who will confirm), feature (`ask`, `report`, `test_cases`), action_type (`create_bug`, `change_bug_status`, `add_comment`, `generate_test_cases`), payload (the exact fields, edited in place), why (at most 240 chars), inputs_used (list of references), confidence, status, expires_at (created plus 15 minutes), confirmed_at, result_entity_type, result_entity_id, ai_usage_id, failure_code | Purged 24 hours after creation (REQ-213, D-097). Index (org_id, user_id, status, expires_at). State machine in section 11.2. REQ-079, REQ-080, REQ-087 |
| **AiDailyCounter** | id, org_id, day (UTC date), feature, calls, ok_calls, accepted, edited, discarded, input_tokens, output_tokens, est_minutes_saved | **Derived** from AIUsage and written in the same transaction as the usage row. Unique (org_id, day, feature). Serves the daily and per feature limit checks and the AI home (REQ-084, REQ-093); a test rebuilds it from AIUsage and compares. Minutes per accepted suggestion come from the D-097 table |

### 8.4 Notifications and email (Stage 9)

| Entity | Fields | Notes |
|---|---|---|
| **Notification** | id, org_id, user_id, kind, entity_type, entity_id, title (at most 140 chars, no description text), actor_id, dedupe_key, read_at | Index (org_id, user_id, read_at, created_at desc). Kinds: `assigned`, `mention`, `status_changed`, `sla_warning`, `sla_breach`, `ai_proposal_pending`, `report_ready`, `integration_error`, `webhook_disabled`, `import_finished`, `export_ready` (REQ-128 lists the first six, the others come from REQ-130, REQ-141, REQ-164, REQ-178, REQ-124, REQ-125, D-105). Events with the same `dedupe_key` inside 5 minutes merge. Read items purged after 90 days |
| **NotificationPreference** | id, org_id, user_id, kind, in_app (default true), email (default false) | Unique (org_id, user_id, kind). REQ-129 |
| **BugFollower** | org_id, bug_id, user_id, created_at | Primary key (bug_id, user_id). Reporters and assignees are followers implicitly; this table holds explicit follows. REQ-128 |
| **SmtpSettings** | org_id (unique), host, port, username, password_enc, sender_address, tls_mode (`starttls`, `tls`, `none`), last_test_at, last_test_status | Production refuses a Mailpit host (REQ-130). `none` is allowed only for localhost |
| **EmailOutbox** | id, org_id, user_id, kind, subject, body_text, status (`queued`, `sent`, `failed`), attempts, next_attempt_at, last_error_code | At most 3 attempts (REQ-130). Purged after 30 days. Body carries titles and links only |

### 8.5 Data import, export and lifecycle (Stage 9)

| Entity | Fields | Notes |
|---|---|---|
| **ImportJob** | id, org_id, project_id, created_by_id, entity (`bug`, `test_case`), preset (`generic`, `testrail`, `qase`, `jira`), filename, size_bytes, storage_key, headers (list), mapping (map of column to field), row_count, error_count, errors (first 200 as `{row, field, code}`), status, created_count, committed_at | At most 5 MB and 5,000 rows (REQ-124). The uploaded file is deleted on commit, cancel or after 24 hours. State machine in section 11.4 |
| **ExportJob** | id, org_id, requested_by_id, format (`json_zip`, `csv_zip`), status (`queued`, `running`, `ready`, `failed`, `expired`), storage_key, size_bytes, row_counts, expires_at (ready plus 24 hours), downloaded_at | One per org per hour. Download only by the requester. The file never contains keys, tokens, hashes or secrets (REQ-125) |

### 8.6 Written reports (Stage 10)

| Entity | Fields | Notes |
|---|---|---|
| **Report** | id, org_id, project_id, kind (`release`, `run`, `weekly`), release_id, run_id, title, status (`draft`, `approved`), current_version_no, working_snapshot (typed data snapshot built by queries, REQ-134), working_narrative (map of section key to text), verdict (`ship`, `ship_with_risks`, `do_not_ship`), verdict_default, verdict_reason, verdict_overridden_by_id, verdict_override_reason, ai_usage_id, ai_confidence, created_by_id, approved_by_id, approved_at, deleted_at | Index (org_id, project_id, status, created_at desc). `shared` is not a stored status: it is derived (an approved report with a live ShareLink), see section 11.1. Release reports need `release_id`, run reports `run_id`, weekly reports neither. REQ-131 to REQ-136 |
| **ReportVersion** | id, org_id, report_id, version_no, snapshot, narrative, verdict, verdict_reason, approved_by_id, approved_at | **Immutable**: written once at approval, no update or delete endpoint, a database rule rejects updates. Unique (report_id, version_no). Removed only with the project (soft delete, D-016). REQ-137 |
| **ShareLink** | id, org_id, report_id, version_id, prefix, token_hash (unique), expires_at (at most 90 days), revoked_at, revoked_by_id, anonymise_titles (bool), created_by_id, view_count, last_viewed_at | The plain token is shown once (D-094, REQ-209). Index (token_hash). Expired links are purged 30 days after expiry (REQ-213). Lookups are by hash only and constant time |
| **ReportSchedule** | id, org_id, project_id, kind (`weekly`), weekday, time_local, paused, last_run_at, next_run_at, created_by_id | Unique (project_id, kind). Creates drafts only (REQ-141). Slack delivery uses IntegrationMapping (REQ-183) |
| **ReadinessSnapshot** | id, org_id, release_id, taken_at, trigger (`daily`, `change`, `migration`), status (`ready`, `at_risk`, `blocked`), metrics (counts and pass rate), reasons | **Immutable**. Index (org_id, release_id, taken_at desc). The first rows are written by the migration for open releases (REQ-147) |
| **BugDailyStat** | org_id, project_id, component_id (nullable), day, severity, opened, closed, resolved_seconds_sum, resolved_count | **Derived** pre aggregation for the dashboard (REQ-142, REQ-143, REQ-149, REQ-151, BL-036). Primary key (org_id, project_id, component_id, day, severity). Rebuildable by a command and compared with direct counts in tests |

### 8.7 Testing depth (Stage 10, flaky and automated Stage 10 and 11A)

| Entity | Fields | Notes |
|---|---|---|
| **TestPlan** | id, org_id, project_id, release_id, milestone_id, name, description, owner_id, planned_runs, archived_at | Progress is computed (completed runs over planned, pass rate). REQ-153 |
| **TestPlanSuite** | test_plan_id, suite_id, org_id | Primary key (test_plan_id, suite_id) |
| **TestPlanRun** | test_plan_id, run_id, org_id | Same project only (422 otherwise) |
| **Milestone** | id, org_id, project_id, name, description, due_date, archived_at | Status (`on_track`, `at_risk`, `late`) is computed from due date and linked progress. Releases and plans point at it through `milestone_id`. REQ-154 |
| **ExploratorySession** | id, org_id, project_id, release_id, charter_goal, charter_area, time_box_minutes, status (`planned`, `running`, `paused`, `completed`), started_at, last_resumed_at, accumulated_seconds, ended_at, summary, created_by_id | The timer is server side: elapsed equals accumulated_seconds plus now minus last_resumed_at while `running`, so it survives a reload. REQ-155 |
| **ExploratoryNote** | id, org_id, session_id, author_id, body, noted_at | Attachments use `owner_type = exploratory_note` |
| **ExploratorySessionBug** | session_id, bug_id, org_id | Primary key (session_id, bug_id) |
| **Requirement** | id, org_id, project_id, key (unique per project), title, external_url, archived_at | Lightweight record, not a requirements tool (D-101). REQ-156 |
| **RequirementCaseLink** | requirement_id, case_id, org_id, linked_by_id, linked_at | Primary key (requirement_id, case_id). Same project only. Unlinking is audited |
| **Annotation** | id, org_id, original_attachment_id, annotated_attachment_id, shapes (list of arrow, box, text, blur with coordinates), created_by_id | Blur is flattened into the annotated image, so the stored shapes never hold the hidden pixels (REQ-158) |
| **AutomatedRunMeta** | run_id (unique), org_id, source (`ci`), format (`junit_xml`, `playwright_json`), external_run_id, commit_sha, branch, api_key_id, matched_count, unmatched_count, imported_at | Unique (org_id, project_id, external_run_id) makes the import idempotent (REQ-171) |
| **CiUnmatchedTest** | id, org_id, run_id, name, classname, status, duration_ms, error_message, created_case_id | Listed on the run; an Org Admin or QA Lead action can create cases (REQ-172) |
| **CaseFlakyState** | case_id (unique), org_id, is_flaky, flip_count, last_evaluated_at, evaluated_runs, known_flaky, known_flaky_by_id, known_flaky_at, known_flaky_reason | **Derived** (is_flaky, flip_count) plus a person's mark. Works on manual runs from Stage 10 and on automated runs from Stage 11A (D-099 definition). REQ-146, REQ-173 |
| **CaptureDraft** | id, org_id, created_by_id, project_id, page_url, user_agent, viewport, os, console (list, masked), network (list, masked), screenshot_attachment_id, status (`new`, `opened`, `saved`, `expired`), expires_at (created plus 24 hours) | Nothing becomes a bug until the person saves (REQ-193). Purged after expiry. Masking happens in the extension and again on the server (REQ-192) |

### 8.8 Guidance (Stage 10)

| Entity | Fields | Notes |
|---|---|---|
| **GuideProgress** | id, org_id, user_id, kind (`tour`, `sample_step`, `article_read`), key, status (`completed`, `skipped`), completed_at | Unique (org_id, user_id, kind, key). The tour key is the built in role key; a custom role uses `copied_from_key` or `viewer` (D-101). Guide articles are files in the repository, not rows (REQ-159) |

### 8.9 Integrations, webhooks, API keys and rate limits (tables Stage 9, behaviour Stage 11A, rate limits 11B)

| Entity | Fields | Notes |
|---|---|---|
| **IntegrationConnection** | id, org_id, provider (`github`, `slack`, `jira`, `ci`), status, credentials_enc (installation token, bot token or API token), external_account_name, external_account_id, github_installation_id, last_check_at, last_check_status, last_error_code, connected_by_id, config (non secret settings, for example the Slack signing secret id) | Unique (org_id, provider). Disconnect deletes the ciphertext. State machine in section 11.3. A webhook receiver finds the org by `github_installation_id` or the Slack team id only, never by a payload field. REQ-122, REQ-164, REQ-165, REQ-169, REQ-175 |
| **IntegrationMapping** | id, org_id, connection_id, kind (`github_repo`, `slack_event`, `jira_project`, `jira_status`), project_id, external_ref (repository, channel id, Jira project or status), event (for Slack), config | Unique (connection_id, kind, project_id, external_ref). A repository mapped in org A cannot match in org B because the lookup starts at the connection |
| **ExternalLink** | id, org_id, bug_id, provider, kind (`commit`, `pull_request`, `issue`, `jira_issue`), external_id, url, title, author_name, state, origin (`external`, `qa_pilot`), synced_at | Unique (org_id, provider, kind, external_id, bug_id) so replays never duplicate (REQ-166). Titles and author names only, no bodies |
| **IntegrationEvent** | id, org_id (null until matched), provider, delivery_id, event_type, received_at, processed_at, outcome (`processed`, `ignored`, `failed`), error_code | **Inbound log and replay guard.** Unique (provider, delivery_id). Payloads are not stored, only ids. Purged after 30 days |
| **IntegrationLog** | id, org_id, connection_id, kind (`conflict`, `error`, `sync`, `delivery`), bug_id, detail (small JSON without secrets) | The Jira conflict log and Slack delivery failures shown to Org Admin and QA Lead (REQ-169, REQ-176). Purged after 90 days |
| **WebhookEndpoint** | id, org_id, url (https, address checked), events (list), secret_enc, previous_secret_enc, previous_valid_until (24 hours after rotation), status (`active`, `failing`, `disabled`), first_failure_at, disabled_at, disabled_reason, created_by_id | The signing secret must be readable by the sender, so it is encrypted, not hashed (D-105). Shown once at creation and rotation. REQ-177 |
| **WebhookDelivery** | id, org_id, endpoint_id, event_id (uuid, stable across redelivery), event_type, entity_id, status, attempt_count, next_attempt_at, last_status_code | Payload is rebuilt from ids at send time. Index (org_id, endpoint_id, created_at desc). Purged after 30 days. State machine in section 11.5 |
| **WebhookAttempt** | id, org_id, delivery_id, attempt_no, attempted_at, status_code, duration_ms, response_snippet (first 200 chars), error_code | Never stores request headers or secrets (REQ-178) |
| **ApiKey** | id, org_id, created_by_id (the member whose permissions it runs with), name, prefix (unique), secret_hash, scopes (`read`, `write`, `ci:write`, `capture`, `mcp`), project_ids (list, empty means all), expires_at, last_used_at, revoked_at, revoked_by_id, replaces_key_id, valid_until (set on the old key when rotation keeps it for up to 24 hours) | One key row per secret. Effective permissions are the intersection of scopes and the creator's current keys (REQ-180). Deactivating the creator revokes the key (REQ-102, D-105). Index (prefix) |
| **RateLimitCounter** | key_hash (user, API key or IP, hashed), bucket (`user`, `key`, `public`, `waitlist`, `share`, `demo`), window_start (minute), count | **Platform.** Shared store so limits hold across processes (REQ-198). Primary key (key_hash, bucket, window_start). Rows older than one hour are deleted. IPs are stored hashed |

### 8.10 Platform data (Stage 11B, scheduler Stage 9)

| Entity | Fields | Notes |
|---|---|---|
| **WaitlistEntry** | id, email (lower case), plan (`co_pilot`, `flight_crew`, `mission_control`), consent_at, ip_hash | **Platform.** Unique (email, plan) so a repeat is a 200 with no duplicate (REQ-197). No payment data. Deleted on request by the owner |
| **PlanCatalog** (static) | key (`solo_flight`, `co_pilot`, `flight_crew`, `mission_control`), name, audience, price_monthly, price_annual, limits (list of text), features (list of text), cta (`current`, `waitlist`, `talk_to_us`) | A versioned data file in the backend, served by API-362, not a table: copy and prices change without a migration (D-092). `Organization.plan` holds the key; nothing is enforced yet |
| **DemoResetRun** | id, org_id, started_at, finished_at, status (`ok`, `failed`), counts (map of entity to rows after reset) | **Platform.** Written only when `DEMO_MODE=true`; the nightly job refuses otherwise and never touches an org without `is_demo` (REQ-200). The demo reset also clears the demo's sessions, share links, keys and exports |
| **ScheduledJobRun** | id, job (`weekly_reports`, `readiness_snapshots`, `webhook_retry`, `purge`, `demo_reset`, `stat_rebuild`), started_at, finished_at, status, detail | **Platform.** Lets a missed schedule run once on the next start (REQ-141) and feeds the health view (REQ-212) |

MCP actions need no table of their own: they are AuditEvent rows with `source = mcp`, `api_key_prefix` and `tool_name`, and BugActivity or Comment rows with `via = mcp` (REQ-188). The audit of reads is metadata only.

**Counts:** 66 new tables (plus the static PlanCatalog) and 16 changed ones (Organization, Membership, Invitation, User, RefreshToken, Project, Bug, BugActivity, Comment, Attachment, TestCase, TestRun, TestRunResult, Release, AIUsage, AuditEvent).

## 9. Relationships (version 2)

```mermaid
erDiagram
    ORGANIZATION ||--o{ ROLE : defines
    ROLE ||--o{ ROLE_PERMISSION : grants
    ROLE ||--o{ MEMBERSHIP : assigned
    ORGANIZATION ||--|| ORG_SETTINGS : has
    ORGANIZATION ||--|| ORG_SECURITY_POLICY : has
    USER ||--o| USER_MFA : secures
    USER ||--o{ AUTH_SESSION : signs_in
    AUTH_SESSION ||--o{ REFRESH_TOKEN : chain
    ORGANIZATION ||--o{ WORKFLOW_STATUS : defines
    WORKFLOW_STATUS ||--o{ WORKFLOW_TRANSITION : from_to
    WORKFLOW_TRANSITION ||--o{ WORKFLOW_TRANSITION_ROLE : allows
    WORKFLOW_STATUS ||--o{ WORKFLOW_REQUIRED_FIELD : requires
    ORGANIZATION ||--o{ CUSTOM_FIELD_DEFINITION : defines
    CUSTOM_FIELD_DEFINITION ||--o{ CUSTOM_FIELD_VALUE : holds
    ORGANIZATION ||--|| WORKSPACE_AI_SETTINGS : configures
    ORGANIZATION ||--o{ AI_FEATURE_SETTING : switches
    USER ||--o{ AI_PROPOSAL : confirms
    AI_PROPOSAL }o--o| AI_USAGE : metered_by
    USER ||--o{ NOTIFICATION : receives
    BUG ||--o{ BUG_FOLLOWER : followed_by
    ORGANIZATION ||--o{ IMPORT_JOB : runs
    ORGANIZATION ||--o{ EXPORT_JOB : runs
    PROJECT ||--o{ REPORT : documents
    RELEASE ||--o{ REPORT : subject_of
    TEST_RUN ||--o{ REPORT : subject_of
    REPORT ||--o{ REPORT_VERSION : approved_as
    REPORT_VERSION ||--o{ SHARE_LINK : shared_by
    RELEASE ||--o{ READINESS_SNAPSHOT : recorded
    PROJECT ||--o{ TEST_PLAN : plans
    TEST_PLAN ||--o{ TEST_PLAN_RUN : groups
    MILESTONE ||--o{ TEST_PLAN : targets
    PROJECT ||--o{ EXPLORATORY_SESSION : explores
    EXPLORATORY_SESSION ||--o{ EXPLORATORY_NOTE : notes
    EXPLORATORY_SESSION ||--o{ EXPLORATORY_SESSION_BUG : raised
    PROJECT ||--o{ REQUIREMENT : tracks
    REQUIREMENT ||--o{ REQUIREMENT_CASE_LINK : covered_by
    TEST_CASE ||--o{ REQUIREMENT_CASE_LINK : covers
    ATTACHMENT ||--o| ANNOTATION : annotated_as
    TEST_RUN ||--o| AUTOMATED_RUN_META : imported_as
    TEST_CASE ||--o| CASE_FLAKY_STATE : evaluated
    ORGANIZATION ||--o{ INTEGRATION_CONNECTION : connects
    INTEGRATION_CONNECTION ||--o{ INTEGRATION_MAPPING : maps
    BUG ||--o{ EXTERNAL_LINK : links
    ORGANIZATION ||--o{ WEBHOOK_ENDPOINT : registers
    WEBHOOK_ENDPOINT ||--o{ WEBHOOK_DELIVERY : sends
    WEBHOOK_DELIVERY ||--o{ WEBHOOK_ATTEMPT : tries
    ORGANIZATION ||--o{ API_KEY : issues
```

## 10. Enumerations (version 2)

| Enum | Values |
|---|---|
| Status category | `open`, `in_progress`, `resolved`, `closed`, `rejected` |
| Membership status | `active`, `deactivated`, `removed` |
| Custom field type | `text`, `number`, `select`, `date`, `user` |
| AI feature (usage and switches) | `bug_writer`, `explain_log`, `triage`, `duplicates`, `test_cases`, `release_summary`, `ask`, `report` |
| AI confidence | `low`, `medium`, `high` |
| Audit source | `ui`, `api_key`, `mcp`, `integration`, `system` (plus the `ai_assisted` flag) |
| Report kind, status, verdict | `release`, `run`, `weekly`; `draft`, `approved` (and derived `shared`); `ship`, `ship_with_risks`, `do_not_ship` |
| API key scope | `read`, `write`, `ci:write`, `capture`, `mcp` |
| Integration provider and status | `github`, `slack`, `jira`, `ci`; `not_connected`, `connecting`, `connected`, `error`, `disconnected` |
| Run type | `manual`, `automated` |
| Exploratory status | `planned`, `running`, `paused`, `completed` |
| Milestone status (computed) | `on_track`, `at_risk`, `late` |
| Plan | `solo_flight`, `co_pilot`, `flight_crew`, `mission_control` |
| Theme, color mode, density | `indigo`, `teal`, `coral`; `light`, `dark`, `system`; `comfortable`, `compact` |

## 11. State machines (version 2)

### 11.1 Written report (REQ-136, REQ-137, REQ-139)

```mermaid
stateDiagram-v2
    [*] --> draft: created, snapshot and narrative built
    draft --> draft: edit narrative or verdict override
    draft --> approved: approve (QA Lead, Org Admin), version stored
    approved --> shared: share link created
    shared --> approved: last link expired or revoked
    approved --> draft: edit creates a new draft version
    shared --> draft: edit creates a new draft version, links keep pointing at their approved version
```

Rules: `shared` is derived, not stored. PDF, share links and scheduled delivery need an approved version (409 `report_not_approved`). An approved version never changes. Weekly reports created by a schedule start as `draft` and are never approved or shared automatically.

### 11.2 AI proposal (REQ-079, D-097)

```mermaid
stateDiagram-v2
    [*] --> pending: created with exact fields
    pending --> pending: edited by the owner
    pending --> confirmed: confirm, action runs under the confirming user's keys
    pending --> declined: declined, no side effect
    pending --> expired: 15 minutes pass
    confirmed --> failed: the underlying endpoint refused (403, 409, 422)
    confirmed --> [*]
    declined --> [*]
    expired --> [*]
```

Rules: only the proposal's own user can confirm or decline (404 for others). Confirming an expired one is 410 `proposal_expired`; running anything unconfirmed is 409 `proposal_not_confirmed`. A `failed` proposal writes no data. Rows are purged after 24 hours.

### 11.3 Integration connection (REQ-164)

```mermaid
stateDiagram-v2
    [*] --> not_connected
    not_connected --> connecting: connect started
    connecting --> connected: installation or token verified
    connecting --> not_connected: cancelled or failed
    connected --> error: test or event fails (bad token, revoked install)
    error --> connected: test passes
    connected --> disconnected: disconnect, credentials deleted
    error --> disconnected: disconnect
    disconnected --> connecting: connect again
```

### 11.4 Import job (REQ-124)

```mermaid
stateDiagram-v2
    [*] --> uploaded: file accepted, headers read
    uploaded --> mapped: mapping saved
    mapped --> validated: dry run passed, preview shown
    mapped --> uploaded: dry run found errors, mapping or file fixed
    validated --> committed: commit, one transaction
    uploaded --> cancelled
    mapped --> cancelled
    validated --> cancelled
    uploaded --> expired: 24 hours
    mapped --> expired: 24 hours
    validated --> expired: 24 hours
    validated --> failed: commit rolled back
```

A dry run never writes records. `committed`, `cancelled`, `expired` and `failed` are final and delete the uploaded file.

### 11.5 Webhook delivery (REQ-178)

```mermaid
stateDiagram-v2
    [*] --> pending: event queued
    pending --> succeeded: 2xx
    pending --> retrying: non 2xx or timeout, next attempt scheduled
    retrying --> succeeded: 2xx
    retrying --> retrying: failed again, backoff after 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours and 12 hours (7 attempts in all, up to 10 percent jitter)
    retrying --> abandoned: attempts used up
    abandoned --> pending: manual redeliver
    succeeded --> pending: manual redeliver
```

An endpoint whose deliveries all fail for 7 days becomes `disabled` and its owner is notified (`webhook_disabled`). Redelivery reuses the same `event_id`.

### 11.6 Other version 2 workflows

* **Exploratory session:** `planned` to `running` (start) to `paused` (pause) to `running` (resume) to `completed` (stop with summary). A completed session is read only.
* **Capture draft:** `new` to `opened` (the New bug form loads it) to `saved` (a bug was created) or `expired` after 24 hours.
* **Export job:** `queued` to `running` to `ready` to `expired` (24 hours) or `failed`.
* **Membership:** `active` to `deactivated` (and back by reactivation) to `removed`; the last active Org Admin and the owner cannot be deactivated or removed.
* **API key:** active to `revoked` or expired; a rotated key keeps `valid_until` for at most 24 hours.
* **Workspace deletion:** `active` to soft deleted (30 days, restorable by the owner) to purged.

## 12. Audit events (version 2)

Extends section 6. Every new write is audited with `source` and `ai_assisted` (REQ-216). Payloads never hold a secret.

| Action | When |
|---|---|
| `auth.mfa_enabled`, `auth.mfa_disabled`, `auth.mfa_reset`, `auth.recovery_codes_regenerated`, `auth.mfa_failed`, `auth.session_revoked`, `auth.sessions_revoked_others` | Two factor and sessions |
| `member.deactivated`, `member.reactivated`, `member.sessions_revoked`, `org.ownership_transferred` | Member lifecycle |
| `role.created`, `role.updated`, `role.deleted` | Custom roles (payload lists added and removed keys) |
| `org.general_updated`, `org.logo_updated`, `org.security_policy_updated`, `org.retention_updated`, `org.smtp_updated`, `org.smtp_tested`, `org.deletion_requested`, `org.restored`, `org.purged` | Workspace settings and lifecycle |
| `workflow.status_created`, `workflow.status_updated`, `workflow.status_archived`, `workflow.transitions_updated`, `workflow.required_fields_updated` | Workflow |
| `custom_field.created`, `custom_field.updated`, `custom_field.archived`, `template.created`, `template.updated`, `template.deleted`, `scale.updated` | Fields, templates, scales |
| `sla.updated`, `quality_rules.updated`, `auto_reopen.updated`, `bug.auto_reopened` | SLAs and rules |
| `ai.settings_updated`, `ai.provider_saved`, `ai.provider_deleted`, `ai.provider_tested`, `ai.instruction_updated`, `ai.proposal_created`, `ai.proposal_confirmed`, `ai.proposal_declined`, `ai.proposal_expired` | AI (the confirmed action also writes its own event, for example `bug.created`, with `ai_assisted = true`) |
| `notification.preferences_updated` | Personal settings |
| `import.committed`, `import.cancelled`, `export.requested`, `export.downloaded`, `audit.exported` | Data |
| `report.created`, `report.updated`, `report.verdict_overridden`, `report.approved`, `report.new_draft`, `report.deleted`, `report.pdf_exported`, `report.share_created`, `report.share_revoked`, `report.schedule_created`, `report.schedule_updated`, `report.schedule_deleted` | Written reports (public share views are counted on the link, not audited per view) |
| `plan.created`, `plan.updated`, `plan.archived`, `milestone.created`, `milestone.updated`, `milestone.deleted`, `exploratory.created`, `exploratory.started`, `exploratory.completed`, `requirement.created`, `requirement.updated`, `requirement.archived`, `requirement.linked`, `requirement.unlinked` | Testing depth |
| `attachment.annotated`, `attachment.original_deleted`, `capture.draft_created` | Capture and annotation |
| `sample.created`, `sample.deleted` | Guidance (tour progress is stored in GuideProgress and is not an audit event) |
| `ci.imported`, `case.known_flaky_marked`, `case.known_flaky_cleared`, `case.created_from_ci` | CI results |
| `integration.connected`, `integration.disconnected`, `integration.tested`, `integration.mapping_updated`, `integration.rule_updated`, `github.issue_created`, `jira.issue_created`, `bug.status_changed_by_integration` | Integrations |
| `webhook.created`, `webhook.updated`, `webhook.deleted`, `webhook.secret_rotated`, `webhook.disabled`, `webhook.redelivered` | Webhooks |
| `api_key.created`, `api_key.rotated`, `api_key.revoked`, `api_key.used` (metadata of each call, source `api_key`), `mcp.tool_called` (source `mcp`, tool name, no results) | Keys and MCP |
| `demo.reset`, `demo.signin` | Demo mode (platform events, org id of the demo org) |

## 13. Retention and data export

| Data | Retention |
|---|---|
| Notifications | 90 days after read; unread kept |
| AI proposals | 24 hours (expire after 15 minutes) |
| Capture drafts, export files, import uploads | 24 hours |
| Webhook deliveries and attempts, inbound integration events | 30 days |
| Integration log | 90 days |
| Share links | 30 days after expiry or revocation; the report and its versions stay |
| Email outbox | 30 days |
| AI usage | 90 days, org setting may shorten (REQ-126) |
| Audit events | 1 year, org setting may shorten to a minimum of 30 days; MCP and API key entries 1 year (REQ-213) |
| Rate limit counters | 1 hour |
| Waitlist | Until deletion on request |
| Soft deleted workspace | 30 days, then purged with its files |
| Report versions, readiness snapshots | Kept with the project (D-016) |

A scheduled purge job (`ScheduledJobRun`, job `purge`) and a command implement the table; a test per row (REQ-213).

**Workspace export (REQ-125)** contains projects, components, environments, labels, bugs with comments and history, cases, suites, runs and results, releases, requirements and links, plans, milestones, written reports (approved versions), custom field definitions and values, templates, workflow, scales, SLA and quality rules, and non secret settings. It never contains password hashes, refresh tokens, MFA secrets and recovery codes, provider keys, integration credentials, SMTP password, webhook secrets, API key hashes, share link hashes or audit events (the audit log has its own export, REQ-112). Attachments are listed with metadata and included as files in the JSON zip only (annotated copies; originals marked `restricted` are included only when the requester holds access to them). **Personal data requests:** a user's own data is their profile and sessions; removing a member keeps authored records under their name (v1 rule); the waitlist entry is deleted by the owner on request.

## 14. Migration note (REQ-099, REQ-114, REQ-214, RISK-19)

* **Additive first.** Every Stage 8 and 9 migration creates tables and nullable or defaulted columns, then backfills, then (in a later migration, one stage later) switches the code over. No column is dropped or renamed in version 2; the v1 `Membership.role`, `Invitation.role` and the `Bug.status` values stay.
* **Backfills.** Five built in Role rows with their key sets per org (equal to the v1 matrix plus the new keys, so every v1 forbidden test passes unchanged); `Membership.role_id` from `role`; `Organization.owner_id` from `created_by_id` (when that person is no longer an active Org Admin, the earliest active Org Admin); `Organization.plan = solo_flight`; OrgSettings, OrgSecurityPolicy, QualityRules, SlaRule and ScaleLevel rows with the current values as defaults; the nine WorkflowStatus rows and the transition and role rows from section 4; `Attachment.owner_type = bug`; AuthSession rows for live refresh token chains; first ReadinessSnapshot for each open release; BugDailyStat rebuilt from bugs and activity.
* **Defaults keep behaviour.** MFA not required, password policy equals today's, no email domain list, 30 day sessions, AI features enabled, notification in app on and email off, no SMTP, no integrations, no keys.
* **Checks.** A CI job upgrades a database seeded at the previous release (v1 baseline and the `large-20k` scenario) to head and compares row counts and a checksum of key columns; a downgrade to the previous stage runs in a test; each migration is reversible or has a documented restore step (REQ-214). A backup is taken before every deploy (REQ-217).
* **Data driven permissions switch.** The policy helpers read RolePermission with a per request cache. A guard test asserts that, for each built in role, the permission set equals the v1 matrix plus the new keys of `PERSONAS_AND_ROLES.md` section 7.
