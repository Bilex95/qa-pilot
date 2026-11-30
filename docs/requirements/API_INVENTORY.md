# API Inventory

## 1. Conventions (REQ-054)

* Base path `/api/v1`. Tenant routes start with `/api/v1/orgs/{org_id}` (written `{O}` below, D-002).
* Auth: `Authorization: Bearer <access JWT>` on every route except those marked Public.
* Role column uses the action keys from `PERSONAS_AND_ROLES.md`; the server checks membership first, then the action.
* JSON in and out, snake_case fields, ISO 8601 UTC timestamps.
* **Error envelope** for every non 2xx: `{"error": {"code": "string", "message": "string", "details": {} | []}}`.
* **Pagination** (D-004): `?page=1&page_size=25` (max 100) returns `{"items": [...], "page": 1, "page_size": 25, "total": 123}`.
* Every response carries `X-Request-ID` (echoed from the request or generated).
* OpenAPI at `/api/v1/openapi.json`, docs at `/api/v1/docs`.

### Standard errors (apply to every endpoint, not repeated)

| Status | Code | When |
|---|---|---|
| 401 | `unauthorized` | Missing, expired or invalid access token |
| 403 | `forbidden` | Member, but role lacks the action |
| 404 | `org_not_found` | Not a member of `{org_id}` (D-003) |
| 404 | `not_found` | Resource missing, deleted, or in another org |
| 422 | `validation_error` | Body or query invalid; `details` lists `{loc, msg}` |
| 429 | `rate_limited` | Throttle hit; `Retry-After` header set |
| 500 | `internal_error` | Unexpected; message is generic, request id included |

### Shared shapes

* `UserSummary`: `{id, full_name, email}`
* `BugSummary`: `{id, key, title, status, severity, priority, project_id, assignee: UserSummary|null, labels: [{id,name,color}], updated_at, sla_breached}`
* `Bug`: `BugSummary` plus `{description, steps_to_reproduce: [str], expected_result, actual_result, component, environment, reporter, release, source_run_result_id, ai_assisted, created_at, resolved_at, closed_at, comment_count, attachment_count}`

## 2. Endpoints

### 2.1 Health

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-001 | GET | `/api/v1/health` | Public | none | `{status:"ok", db:"ok", version}` | 503 `db_unavailable` |

### 2.2 Auth (module `auth`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-010 | POST | `/auth/register` | Public | `{full_name, email, password}` | 201 `{access_token, refresh_token, user}` | 409 `email_taken`, 422 |
| API-011 | POST | `/auth/login` | Public | `{email, password}` | `{access_token, refresh_token, user}` | 401 `invalid_credentials`, 429 |
| API-012 | POST | `/auth/refresh` | Public (refresh token) | `{refresh_token}` | `{access_token, refresh_token}` | 401 `invalid_refresh_token` |
| API-013 | POST | `/auth/logout` | Signed in | `{refresh_token}` | 204 | none |
| API-014 | GET | `/auth/me` | Signed in | none | `{user, memberships:[{org:{id,name,slug,ai_enabled}, role}], pending_invitations:[...]}` | none |
| API-015 | PATCH | `/auth/me` | Signed in | `{full_name}` | `user` | 422 |
| API-016 | POST | `/auth/me/password` | Signed in | `{current_password, new_password}` | 200 `{access_token, refresh_token, expires_in}`: a fresh pair for this device, issued after the change. Every other session ends (every refresh token is revoked and every access token issued before the change is refused: D-055) | 400 `wrong_password`, 422 |
| API-152 | POST | `/auth/password-reset/preview` | Public | `{token}` | `{email_masked, expires_at}` | 410 `reset_invalid` (the same answer for an unknown, used, expired or replaced link), 422, 429 |
| API-153 | POST | `/auth/password-reset/confirm` | Public | `{token, new_password}` | 204 (the link is used up, every session of the person ends) | 410 `reset_invalid`, 422, 429 |

### 2.3 Orgs, members, invitations (module `orgs`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-020 | POST | `/orgs` | Signed in | `{name, slug}` | 201 `{org, membership}` | 409 `slug_taken` |
| API-021 | GET | `/orgs` | Signed in | none | `[{org, role}]` (my orgs) | none |
| API-022 | GET | `{O}` | `org.read` | none | `{id, name, slug, ai_enabled, ai_daily_limit, my_role}` | 404 |
| API-023 | PATCH | `{O}` | `org.update_settings` | `{name?, ai_enabled?, ai_daily_limit?}` | org | 403, 422 |
| API-024 | GET | `{O}/members` | `member.list_basic` (full fields for `member.list`) | `?page&q&role` | page of `{membership_id, user: UserSummary, role, joined_at}` | none |
| API-025 | PATCH | `{O}/members/{membership_id}` | `member.update_role` | `{role}` | membership | 409 `last_admin` |
| API-026 | DELETE | `{O}/members/{membership_id}` | `member.remove` | none | 204 | 409 `last_admin` |
| API-027 | POST | `{O}/invitations` | `invitation.create` | `{email, role}` | 201 `{id, email, role, expires_at, invite_url}` (url shown once) | 409 `already_member` |
| API-028 | GET | `{O}/invitations` | `invitation.list` | `?status` | list of invitations without token | none |
| API-029 | DELETE | `{O}/invitations/{invitation_id}` | `invitation.revoke` | none | 204 | none |
| API-030 | POST | `/invitations/preview` | Public | `{token}` (the token is in the body, never in a path or query: BL-014, D-055) | `{org_name, role, email_masked, expires_at}` | 410 `invitation_invalid`, 422 |
| API-031 | POST | `/invitations/accept` | Signed in (email must match) | `{token}` | `{org, membership}` | 403 `email_mismatch`, 410, 422 |
| API-151 | POST | `{O}/members/{membership_id}/password-reset` | `member.reset_password` (Org Admin) | none | 201 `{reset_url, expires_at}` (url shown once, single use, 1 hour, `/reset-password#<token>`) | 404, 409 `own_account`, 409 `shared_account` |

### 2.4 Projects (module `projects`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-040 | GET | `{O}/projects` | `project.read` | `?include_archived&page` | page of `{id, name, key, description, open_bug_count, archived_at}` | none |
| API-041 | POST | `{O}/projects` | `project.create` | `{name, key, description?}` | 201 project (with default environments) | 409 `key_taken` |
| API-042 | GET | `{O}/projects/{project_id}` | `project.read` | none | project plus components and environments | 404 |
| API-043 | PATCH | `{O}/projects/{project_id}` | `project.update` / `project.archive` | `{name?, description?, archived?}` | project | 422 |
| API-044 | GET | `{O}/projects/{project_id}/components` | `project.read` | none | `[{id, name, description, open_bug_count}]` | 404 |
| API-045 | POST | `{O}/projects/{project_id}/components` | `component.manage` | `{name, description?}` | 201 component | 409 `name_taken` |
| API-046 | PATCH | `{O}/components/{component_id}` | `component.manage` | `{name?, description?}` | component | 409 |
| API-047 | DELETE | `{O}/components/{component_id}` | `component.manage` | none | 204 (bugs unlinked) | none |
| API-048 | GET | `{O}/projects/{project_id}/environments` | `project.read` | none | `[{id, name, sort_order}]` | 404 |
| API-049 | POST | `{O}/projects/{project_id}/environments` | `environment.manage` | `{name}` | 201 environment | 409 |
| API-050 | PATCH | `{O}/environments/{environment_id}` | `environment.manage` | `{name?, sort_order?}` | environment | 409 |
| API-051 | DELETE | `{O}/environments/{environment_id}` | `environment.manage` | none | 204 | 409 `in_use` if runs reference it |
| API-052 | GET | `{O}/labels` | `org.read` | none | `[{id, name, color}]` | none |
| API-053 | POST | `{O}/labels` | `label.manage` | `{name, color}` | 201 label | 409 |
| API-054 | DELETE | `{O}/labels/{label_id}` | `label.manage` | none | 204 | none |

### 2.5 Bugs (module `bugs`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-060 | GET | `{O}/bugs` | `bug.read` | `?project_id&status[]&severity[]&priority[]&assignee_id&reporter_id&component_id&environment_id&label_id&release_id&sla_breached&q&sort=-updated_at&page&page_size` | page of `BugSummary` | 422 |
| API-061 | POST | `{O}/bugs` | `bug.create` | `{project_id, title, description?, steps_to_reproduce?, expected_result?, actual_result?, severity?, priority?, component_id?, environment_id?, label_ids?, assignee_id?, release_id?, source_run_result_id?, ai_assisted?}` | 201 `Bug` | 403 (developer sets severity), 422 |
| API-062 | GET | `{O}/bugs/{bug_ref}` | `bug.read` | `bug_ref` is a UUID or key like `WEB-42` | `Bug` | 404 |
| API-063 | PATCH | `{O}/bugs/{bug_id}` | `bug.update_fields`, `bug.set_severity_priority`, `bug.assign` per field | any editable field | `Bug` | 403, 422 |
| API-064 | DELETE | `{O}/bugs/{bug_id}` | `bug.delete` | none | 204 | none |
| API-065 | GET | `{O}/bugs/{bug_id}/transitions` | `bug.read` | none | `{current, allowed:[status]}` for the caller | none |
| API-066 | POST | `{O}/bugs/{bug_id}/transitions` | `bug.transition` | `{to_status, comment?}` | `Bug` | 403, 409 `invalid_transition` |
| API-067 | GET | `{O}/bug-workflow` | `bug.read` | none | `{statuses:[...], transitions:[{from,to,roles}]}` | none |
| API-068 | GET | `{O}/bugs/board` | `bug.read` | `?project_id&assignee_id&severity[]&q` | `{columns:[{status, total, items:[BugSummary] (first 50)}]}` | 422 |
| API-069 | GET | `{O}/bugs/{bug_id}/comments` | `bug.read` | `?page` | page of `{id, author, body, created_at, edited_at}` | none |
| API-070 | POST | `{O}/bugs/{bug_id}/comments` | `comment.create` | `{body}` | 201 comment | 422 |
| API-071 | PATCH | `{O}/comments/{comment_id}` | `comment.update` (own) | `{body}` | comment | 403 |
| API-072 | DELETE | `{O}/comments/{comment_id}` | `comment.delete` | none | 204 | 403 |
| API-073 | GET | `{O}/bugs/{bug_id}/attachments` | `bug.read` | none | `[{id, filename, content_type, size_bytes, uploaded_by, created_at}]` | none |
| API-074 | POST | `{O}/bugs/{bug_id}/attachments` | `attachment.upload` | multipart `file` | 201 attachment | 413 `file_too_large`, 415 `unsupported_type`, 409 `too_many_files` |
| API-075 | GET | `{O}/attachments/{attachment_id}/download` | `attachment.download` | none | file stream, `Content-Disposition: attachment` | 404 |
| API-076 | DELETE | `{O}/attachments/{attachment_id}` | `attachment.delete` | none | 204 | 403 |
| API-077 | GET | `{O}/bugs/{bug_id}/activity` | `bug.read` | `?page` | page of `{id, kind, actor, field, old_value, new_value, created_at}` | none |
| API-078 | GET | `{O}/saved-views` | `saved_view.manage` | none | `[{id, name, filters}]` (mine) | none |
| API-079 | POST | `{O}/saved-views` | `saved_view.manage` | `{name, filters}` | 201 view | 422 |
| API-080 | DELETE | `{O}/saved-views/{view_id}` | `saved_view.manage` (own) | none | 204 | 404 |

### 2.6 Test management (module `testing`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-090 | GET | `{O}/test-suites` | `test.read` | `?project_id&page` | page of `{id, name, project_id, component, case_count, last_run_pass_rate}` | none |
| API-091 | POST | `{O}/test-suites` | `suite.manage` | `{project_id, name, description?, component_id?}` | 201 suite | 422 |
| API-092 | GET | `{O}/test-suites/{suite_id}` | `test.read` | none | suite | 404 |
| API-093 | PATCH | `{O}/test-suites/{suite_id}` | `suite.manage` | `{name?, description?, component_id?}` | suite | 422 |
| API-094 | DELETE | `{O}/test-suites/{suite_id}` | `suite.manage` | none | 204 (soft) | none |
| API-095 | GET | `{O}/test-suites/{suite_id}/cases` | `test.read` | `?tag&case_type (positive, negative, edge)&page` | page of `{id, title, priority, case_type, tags, step_count, ai_generated}` | none |
| API-096 | POST | `{O}/test-suites/{suite_id}/cases` | `case.manage` | `{title (5 to 200 chars), preconditions?, steps:[{action, expected}], tags?, priority?, case_type? (positive, negative, edge)}` | 201 case | 422 |
| API-097 | GET | `{O}/test-cases/{case_id}` | `test.read` | none | full case | 404 |
| API-098 | PATCH | `{O}/test-cases/{case_id}` | `case.manage` | any case field | case | 422 |
| API-099 | DELETE | `{O}/test-cases/{case_id}` | `case.manage` | none | 204 (soft) | none |
| API-100 | POST | `{O}/test-suites/{suite_id}/cases/bulk` | `case.manage` | `{cases:[case input], ai_usage_id?}` (max 50) | 201 `{created:[case]}` | 422 |
| API-101 | GET | `{O}/test-runs` | `test.read` | `?project_id&status&release_id&page` | page of `{id, name, status, environment, release, counts:{pass,fail,blocked,skipped,untested}, pass_rate, created_at}` | none |
| API-102 | POST | `{O}/test-runs` | `run.create` | `{project_id, name, environment_id?, release_id?, suite_ids?, case_ids?}` | 201 run with results | 422 (no cases) |
| API-103 | GET | `{O}/test-runs/{run_id}` | `test.read` | none | run with results (snapshot steps, result, linked bug keys) | 404 |
| API-104 | PATCH | `{O}/test-runs/{run_id}` | `run.complete` | `{name?, status?: "completed", release_id?}` | run | 409 `run_completed` |
| API-105 | PATCH | `{O}/test-runs/{run_id}/results/{result_id}` | `run.execute` | `{result, failed_step_index?, actual_result?, note?}` | result | 409 `run_completed`, 422 |
| API-106 | GET | `{O}/test-runs/{run_id}/results/{result_id}/bug-draft` | `run.bug_from_failure` | none | prefilled bug input with `source_run_result_id` | 409 `result_not_failed` |

### 2.7 Releases (module `releases`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-110 | GET | `{O}/releases` | `release.read` | `?project_id&status&page` | page of `{id, name, project_id, status, target_date, readiness, open_bug_count, pass_rate}` | none |
| API-111 | POST | `{O}/releases` | `release.manage` | `{project_id, name, target_date?, description?}` | 201 release | 409 `name_taken` |
| API-112 | GET | `{O}/releases/{release_id}` | `release.read` | none | release with linked bugs summary, runs summary, readiness, ai_summary | 404 |
| API-113 | PATCH | `{O}/releases/{release_id}` | `release.manage` | `{name?, target_date?, description?, status?, ai_summary?, ai_usage_id?}` | release | 422 |
| API-114 | DELETE | `{O}/releases/{release_id}` | `release.manage` | none | 204 (unlinks bugs and runs) | 409 `released` |
| API-115 | GET | `{O}/releases/{release_id}/readiness` | `release.read` | none | `{status, reasons:[str], metrics:{open_by_severity, pass_rate, runs_in_progress, linked_runs}}` | 404 |
| API-116 | POST | `{O}/releases/{release_id}/bugs` | `release.manage` | `{bug_ids:[uuid]}` | `{linked: n}` | 422 (bug from other project) |
| API-117 | DELETE | `{O}/releases/{release_id}/bugs/{bug_id}` | `release.manage` | none | 204 | none |
| API-118 | POST | `{O}/releases/{release_id}/runs` | `release.manage` | `{run_ids:[uuid]}` | `{linked: n}` | 422 |
| API-119 | DELETE | `{O}/releases/{release_id}/runs/{run_id}` | `release.manage` | none | 204 | none |

### 2.8 Dashboard and reports (module `dashboard`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-130 | GET | `{O}/dashboard` | `dashboard.read` | `?project_id` | `{open_by_severity, sla_breached, trend:[{date, opened, closed}] (30 days), pass_rate:{last_7_days, runs}, top_components:[{name, open}], releases:[{id, name, readiness}], my_assigned_count}` | none |
| API-131 | GET | `{O}/reports/bug-trend` | `report.read` | `?project_id&from&to&interval=day|week` | `[{date, opened, closed, open_total}]` | 422 (range over 366 days) |
| API-132 | GET | `{O}/reports/summary` | `report.read` | `?project_id&from&to` | `{by_status, by_severity, by_component, by_assignee, run_pass_rate}` | 422 |
| API-133 | GET | `{O}/reports/bugs.csv` | `report.export` | same filters as API-060 | `text/csv` | 422 |

### 2.9 AI (module `ai`); schemas in `AI_SPEC.md`

All AI endpoints: check `ai_enabled` (403 `ai_disabled`), rate limits (429), write one AIUsage row, return `{usage_id, suggestion, provider, fallback: bool}`. They never write domain data (REQ-049).

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-140 | POST | `{O}/ai/bug-writer` | `ai.bug_writer` | `{project_id, notes, log?}` | `BugDraftSuggestion` | 422, 502 `ai_unavailable` (only if fallback also fails) |
| API-141 | POST | `{O}/ai/explain-log` | `ai.explain_log` | `{log}` | `LogExplanation` | 422 |
| API-142 | POST | `{O}/ai/triage` | `ai.triage` | `{bug_id}` or `{project_id, title, description, actual_result}` | `TriageSuggestion` | 404 |
| API-143 | POST | `{O}/ai/duplicates` | `ai.duplicates` | `{project_id, title, actual_result?, steps?, exclude_bug_id?}` | `{candidates:[{bug: BugSummary, score}]}` | 422 |
| API-144 | POST | `{O}/ai/test-cases` | `ai.test_cases` | `{project_id, story, count?: 3..15}` | `GeneratedTestCases` | 422 |
| API-145 | POST | `{O}/ai/release-summary` | `ai.release_summary` | `{release_id}` | `ReleaseSummarySuggestion` | 404 |
| API-146 | GET | `{O}/ai/usage` | `ai.usage_read` | `?feature&user_id&from&to&page` | page of AIUsage rows | none |
| API-147 | GET | `{O}/ai/usage/summary` | `ai.usage_read` | `?from&to` | `{provider, model, totals_by_feature:[{feature, calls, input_tokens, output_tokens, avg_latency_ms, acceptance_rate}], daily_limit, used_today}` | none |
| API-148 | POST | `{O}/ai/usage/{usage_id}/outcome` | caller of the original request | `{outcome: accepted|edited|discarded}` | 204 | 404, 409 `outcome_set` |

### 2.10 Audit (module `audit`)

| ID | Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|---|
| API-150 | GET | `{O}/audit-events` | `audit.read` | `?action&actor_id&entity_type&from&to&page` | page of audit events; each event carries `actor_name` and, for role changes, removals and reset links, `target_name` (the person it was about; both also for a person removed since) | none |
| API-154 | GET | `{O}/audit-events/actors` | `audit.read` | none | `[{id, full_name}]`: only people with at least one event in this workspace, removed members included, by name (for the actor filter) | none |

## 3. Counts

101 endpoints across 10 groups (counted by `scripts/check_traceability.py`). Every endpoint gets: Pydantic request and response schemas, pytest cases for happy, invalid, unauthorized, forbidden and cross tenant paths, and a Postman request (CLAUDE.md rules).

---

# Version 2 (Stage 7)

Source: `REQUIREMENTS_V2.md`, the v2 matrix in `PERSONAS_AND_ROLES.md` section 7, `DOMAIN_MODEL.md` version 2, decisions D-089 to D-106. Nothing here is built in Stage 7. The last v1 id is API-154, so version 2 starts at **API-155 and ends at API-366** (212 new endpoints). Existing endpoints that change are listed in section 5.

## 4. Version 2 conventions

* Section 1 still applies: base path, `{O}` for `/api/v1/orgs/{org_id}`, the error envelope, pagination, `X-Request-ID`, the standard errors. Public routes outside `{O}` are marked Public and listed again in section 9 with their abuse controls.
* **Roles** are written as the permission key from `PERSONAS_AND_ROLES.md` section 7 or 8, then in brackets the built in roles that hold it: OA Org Admin, QL QA Lead, QE QA Engineer, DEV Developer, VW Viewer, "all" for all five. A custom role holds a key only if its creator did (REQ-101). The server checks membership (404 `org_not_found`), then deactivation (403 `member_deactivated`), then the key (403 `forbidden`).
* **Stage** is the stage of the group heading unless the row says otherwise: S8, S9, S10, S11A, S11B.
* **Auth by key.** Endpoints marked `key` also accept an API key (REQ-180): a `read` key only reaches GET routes, a `write` key the write routes its owner's role may call, `ci:write` only API-319, `capture` only API-359, `mcp` only API-357 and API-358. Everything else needs a user token.
* **Every write is audited** (REQ-216) with the actions in `DOMAIN_MODEL.md` section 12; this is not repeated per row.
* **Common error codes** are in `REQUIREMENTS_V2.md` section 3. Codes this inventory adds are in section 10.
* **Test obligations** (column Tests). `T` is the standard set for every endpoint (REQ-218): happy path; invalid input 422; unauthorized 401; forbidden 403 for every built in role that lacks the key and for a custom role with no keys; cross tenant 404 (an id from another org, D-003); a Postman request for the happy path, the forbidden case and the cross tenant case; OpenAPI and generated types current; the audit event asserted for writes; no secret in any response or log. Extras: `+canary` a canary secret must not appear in responses, logs, audit or exports (REQ-208); `+seed:<name>` seed data needed (names in section 11); `+inj` the injection corpus (REQ-210); `+perf` the p95 target in REQ-211; `+ssrf` address block list test; `+sig` recorded signed fixture; `+rate` rate limit test (429 envelope with `Retry-After`); `+pub` public route checks (no org, user or other record leaks, headers); `+two` two orgs prove isolation of a secret or key.

## 5. Changes to existing endpoints (no new id)

| Endpoint | Change | REQs | Stage |
|---|---|---|---|
| API-001 `GET /health` | Adds `app` and `scheduler` fields (`ok`), still public and cheap; 503 `db_unavailable` stays | REQ-204 | 11B |
| API-011 `POST /auth/login` | For a user with a factor, a correct password returns 401 `mfa_required` with `details.challenge_token` (valid 5 minutes, single use); the tokens come from API-162. Counts against the same sign in throttle | REQ-105 | 9 |
| API-012 `POST /auth/refresh` | Refuses a chain older than the org policy `session_max_age_days` (401 `invalid_refresh_token`); updates `AuthSession.last_used_at` | REQ-107, REQ-110 | 9 |
| API-010, API-016, API-153 | Validate the password policy: registration and reset use the platform default, a change uses the strictest policy of the user's active orgs; 422 `password_policy` with the unmet rules | REQ-108 | 9 |
| API-014 `GET /auth/me` | Memberships add `role_id`, `permissions` (key list), `status`, `is_owner`; response adds `mfa_enabled`, `preferences` | REQ-097, REQ-099 | 9 |
| API-022 and API-023 `{O}` | Org adds `logo_url`, `accent_theme`, `time_zone`, `date_format`, `language`, `plan`, `is_demo`; `PATCH` keeps AI on and off and limit and is the only place `ai_enabled` and `ai_daily_limit` change (`ai.configure`) | REQ-104, REQ-113 | 9 |
| API-024 to API-026, API-027, API-031 | Members and invitations use `role_id` (built in or custom); members show `status`; API-027 and API-031 return 422 `email_domain_not_allowed`; API-025 and API-026 refuse the owner (403 `owner_required`) and the last admin (409 `last_admin`); a deactivated member answers 403 `member_deactivated` on every org route | REQ-099, REQ-102, REQ-109 | 9 |
| API-060 `GET {O}/bugs` | New filters `cf[<field key>]=`, `opened_from`, `opened_to`, `closed_from`, `closed_to`, `component_id` list, `has_link`, `followed_by_me`; `custom_fields` column set; the dashboard click through (REQ-150) uses only these | REQ-116, REQ-150 | 9, 10 |
| API-061 and API-063 | Accept `custom_fields` (map), `template_id`, `source_session_id`, `capture_draft_id`; required fields per status checked on a status move; 422 `custom_field_invalid` | REQ-116, REQ-155, REQ-193 | 9, 10, 11A |
| API-062 `GET {O}/bugs/{bug_ref}` | Adds `custom_fields`, `links` (external links), `followers`, `workflow_hints` (required fields before a move), per field `via` marks in activity | REQ-115, REQ-166 | 9, 11A |
| API-065, API-066, API-067 | Read the data driven workflow; the 409 code stays `invalid_transition` with `details.allowed` and `details.reason`; a role that may not move gets 403 `forbidden`; missing required fields 422 `required_field_missing` with `details.fields` | REQ-114, REQ-115, D-105 | 9 |
| API-068 `GET {O}/bugs/board` | Columns follow the configured statuses and their order | REQ-114 | 9 |
| API-070 and API-071 | Parse `@name` mentions into notifications; accept attachments through API-308 | REQ-128, REQ-157 | 9, 10 |
| API-074 and API-076 | Attachments carry `kind` and `visibility`; deleting an original follows API-312 | REQ-158 | 10 |
| API-077 `GET {O}/bugs/{bug_id}/activity` | Items add `via`, `actor_label`, `proposal_id` | REQ-080, REQ-188 | 8 |
| API-096, API-098, API-097 | Cases accept and return `custom_fields`, `template_id`, `requirements`, `flaky` summary | REQ-116, REQ-156, REQ-173 | 9, 10 |
| API-101 `GET {O}/test-runs` | Adds `run_type`, `test_plan_id` filters and the type badge field; counts unchanged | REQ-172, REQ-153 | 10, 11A |
| API-103 | Results add `duration_ms`, `error_message`, `matched_by`; run adds `run_type`, `commit_sha`, `branch`; 106 `bug-draft` works for automated failures | REQ-172 | 11A |
| API-104 `PATCH` run complete | Triggers the auto reopen rule and a flaky re evaluation | REQ-121, REQ-173 | 9, 11A |
| API-112 and API-115 | Readiness reads QualityRules (API-211); the response adds `rules_used` and `verdict_hint` | REQ-120, REQ-133 | 9 |
| API-130 `GET {O}/dashboard` | Reads BugDailyStat; adds `mttr_hours` and keeps every v1 key; p95 target set in REQ-151 | REQ-151 | 10 |
| API-140 to API-145 | Every suggestion schema adds `why`, `inputs_used`, `confidence` (REQ-085); calls respect per feature switches and limits (403 `ai_disabled`, 429 `ai_limit_reached` with `reset_at`); workspace instructions, tone and language are added as data; a workspace on its own key never falls back to a provider it did not configure | REQ-085, REQ-092, REQ-093, REQ-095 | 8 |
| API-146 and API-147 | Rows and summary add `provider`, `attempts`, `fallback_reason`, `source`, and a `health` block (last permanent error, fallback seen) | REQ-094 | 8 |
| API-150 `GET {O}/audit-events` | New filters `ai_assisted`, `source` (`mcp`, `api_key`, `integration`, `system`, `ui`), `from`, `to`, `q`; events add `source`, `ai_assisted`, `api_key_prefix`, `tool_name`; p95 300 ms at 50,000 events; all filters in the URL | REQ-111, REQ-188 | 9 |
| API-133 `GET {O}/reports/bugs.csv` | Escapes cells starting with `=`, `+`, `-` or `@`; adds custom field columns | REQ-112, REQ-116 | 9 |
| API-043 `PATCH` project | Accepts the GitHub merged pull request rule through API-338 only; `is_sample` is read only | REQ-162, REQ-168 | 10, 11A |

## 6. New endpoints

### 6.1 Appearance preferences (Stage 8)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-234 | GET | `/auth/me/preferences` | `appearance.manage_own` (all) | none | `{theme, color_mode, density}` | none | REQ-064, REQ-065, REQ-066 | T (only own data) |
| API-235 | PUT | `/auth/me/preferences` | `appearance.manage_own` (all) | `{theme?, color_mode?, density?}` | preferences | 422 | REQ-064 to REQ-066, REQ-123 | T |

### 6.2 AI front door, proposals, settings and keys (Stage 8)

All AI endpoints keep the v1 rules (section 2.9): `ai_enabled`, per feature switch, daily limit, one AIUsage row per call, and treat content as data. `{O}/ai/chat` and the proposal routes never write domain data themselves.

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-236 | POST | `{O}/ai/chat` | `ai.ask` (OA, QL, QE, DEV) or `ai.ask_read` (also VW, read tools only) | `{messages:[{role, content}] (last 20 kept), page_context?:{route, entity_ref}}`, messages are not stored (D-097) | `{reply, sources:[{type, id, key, label}], proposals:[AiProposal], why, inputs_used, confidence, usage_id, provider, fallback}` | 403 `ai_disabled`, 429 `ai_limit_reached` (with `reset_at`), 422, 502 `ai_unavailable` | REQ-075 to REQ-079, REQ-081, REQ-085, REQ-086, REQ-087 | T, +inj, +perf, +two (a tool never returns another org's record), per tool role tests (REQ-078), +seed:baseline |
| API-237 | POST | `{O}/ai/proposals` | `ai.proposal.create` (OA, QL, QE, DEV) | `{action_type: create_bug|change_bug_status|add_comment|generate_test_cases, payload}` | 201 AiProposal (15 minute expiry) | 403 `forbidden` (Viewer, or the underlying key missing), 422 | REQ-079, REQ-087 | T, +inj |
| API-238 | GET | `{O}/ai/proposals` | `ai.proposal.confirm` (OA, QL, QE, DEV) | `?status&page` (mine only) | page of AiProposal | none | REQ-079, REQ-148 | T (other users' proposals 404) |
| API-239 | GET | `{O}/ai/proposals/{proposal_id}` | `ai.proposal.confirm` (OA, QL, QE, DEV) | none | AiProposal | 404 | REQ-079 | T |
| API-240 | PATCH | `{O}/ai/proposals/{proposal_id}` | `ai.proposal.confirm` (OA, QL, QE, DEV) | `{payload}` (edit before confirming) | AiProposal | 410 `proposal_expired`, 409 `proposal_not_pending`, 422 | REQ-079 | T |
| API-241 | POST | `{O}/ai/proposals/{proposal_id}/confirm` | `ai.proposal.confirm` and the underlying action key | none | `{proposal, result:{entity_type, id}}`, runs the normal endpoint as the confirming user with `ai_assisted = true` | 410 `proposal_expired`, 403 `forbidden`, 409 `proposal_not_pending`, 422 (the normal endpoint's errors) | REQ-079, REQ-080 | T, +seed:proposals, a test that nothing runs before confirm (409 `proposal_not_confirmed`) |
| API-242 | POST | `{O}/ai/proposals/{proposal_id}/decline` | `ai.proposal.confirm` (OA, QL, QE, DEV) | none | 204, no data change | 404, 409 `proposal_not_pending` | REQ-079, REQ-080 | T |
| API-243 | GET | `{O}/ai/home` | `ai.home.read` (all) | `?range=7d|30d` | `{by_feature:[{feature, calls, accepted, edited, discarded}], waiting:[{proposal_id, kind, entity_ref, expires_at}], acceptance_rate, est_minutes_saved, estimate_note, usage:{used_today, daily_limit}, health}` | 422 | REQ-084, REQ-094 | T, +perf, +seed:ai_usage (known rows compared with the figures), empty state |
| API-244 | GET | `{O}/ai/setup` | `ai.setup.read` (all; VW own source only, no usage) | none | `{source: default|own_key, provider, model, key_last4, used_today, daily_limit, health, who_to_ask}` | none | REQ-075, REQ-083, REQ-088 | T, +canary |
| API-245 | GET | `{O}/ai/instructions` | `ai.instructions.personal` (OA, QL, QE, DEV); workspace part also `ai.instructions.workspace` | none | `{workspace:{text, set_by, set_at}, personal:{text}}` | none | REQ-082 | T |
| API-246 | PUT | `{O}/ai/instructions/workspace` | `ai.instructions.workspace` (OA, QL) | `{text (at most 1000)}` | instruction | 422 | REQ-082 | T, +inj |
| API-247 | PUT | `{O}/ai/instructions/personal` | `ai.instructions.personal` (OA, QL, QE, DEV) | `{text (at most 1000)}` | instruction | 422 | REQ-082 | T, +inj |
| API-248 | GET | `{O}/ai/settings` | `ai.configure` (OA) | none | `{ai_enabled, ai_daily_limit, tone, output_language, features:[{feature, enabled, daily_limit}]}` | none | REQ-093, REQ-095 | T |
| API-249 | PATCH | `{O}/ai/settings` | `ai.configure` (OA) | `{ai_enabled?, ai_daily_limit?, tone?, output_language?, features?:[{feature, enabled, daily_limit}]}` | settings | 422 | REQ-093, REQ-095 | T |
| API-250 | GET | `{O}/ai/provider` | `ai.provider.manage` (OA) | none | `{mode, provider, model, base_url, key_last4, last_test_at, last_test_status, health}` (never the key) | none | REQ-089, REQ-090 | T, +canary |
| API-251 | PUT | `{O}/ai/provider` | `ai.provider.manage` (OA) | `{provider: anthropic|openai|gemini|openai_compatible, model, base_url? (https, required for openai_compatible), api_key}` | provider view without the key | 422 `validation_error` (bad or blocked base URL), 403 | REQ-089, REQ-090, REQ-092 | T, +canary, +ssrf, +two (org B cannot use org A's key) |
| API-252 | DELETE | `{O}/ai/provider` | `ai.provider.manage` (OA) | none | 204, ciphertext removed, back to the default AI | none | REQ-090 | T, +canary |
| API-253 | POST | `{O}/ai/provider/test` | `ai.provider.manage` (OA) | `{provider?, model?, base_url?, api_key?}` (test unsaved values or the saved ones) | `{ok, reason}` | 422 `provider_test_failed` (`http_401`, `http_404`, `timeout`) | REQ-091 | T, +canary, +ssrf, recorded provider fixtures, does not count against the daily limit |
| API-254 | GET | `{O}/ai/data-sent` | `ai.configure` (OA); QL reads through `ai.setup.read` | none | `[{feature, fields:[str]}]` generated from the AI_SPEC constants | none | REQ-095 | T, a test compares it with the real prompt builders |
| API-255 | GET | `{O}/ai/health` | `ai.configure` (OA) | none | `{status, provider, detail_code, fix, last_call_at, last_test_at}` | none | REQ-094 | T |

### 6.3 Settings: general, security, plan, email (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-155 | GET | `/auth/me/sessions` | `session.manage_own` (all) | none | `[{id, device_label, browser, os, ip_prefix, created_at, last_used_at, current}]` | none | REQ-107 | T (another user's sessions never listed) |
| API-156 | DELETE | `/auth/me/sessions/{session_id}` | `session.manage_own` (all) | none | 204 (refresh chain revoked; the access token ends within 15 minutes) | 404 (not mine) | REQ-107 | T |
| API-157 | POST | `/auth/me/sessions/revoke-others` | `session.manage_own` (all) | none | `{revoked: n}` | none | REQ-107 | T |
| API-158 | POST | `/auth/me/mfa/setup` | `mfa.manage_own` (all) | none | `{secret, otpauth_uri}` (the QR is drawn in the browser from the URI), secret stored encrypted and pending | 409 `mfa_already_enabled` | REQ-105 | T, +canary |
| API-159 | POST | `/auth/me/mfa/enable` | `mfa.manage_own` (all) | `{code}` | `{recovery_codes:[10 strings]}` shown once | 401 `mfa_invalid_code`, 429 | REQ-105 | T, +rate, +canary |
| API-160 | POST | `/auth/me/mfa/disable` | `mfa.manage_own` (all) | `{password, code}` | 204 | 400 `wrong_password`, 401 `mfa_invalid_code`, 403 `mfa_required` when the org policy requires it | REQ-105, REQ-106 | T, +rate |
| API-161 | POST | `/auth/me/mfa/recovery-codes` | `mfa.manage_own` (all) | `{password, code}` | `{recovery_codes}` (replaces the set) | 401 `mfa_invalid_code` | REQ-105 | T, +canary |
| API-162 | POST | `/auth/login/mfa` | Public (challenge token from API-011) | `{challenge_token, code|recovery_code}` | `{access_token, refresh_token, user}` | 401 `mfa_invalid_code`, 401 `invalid_credentials` (expired challenge), 429 | REQ-105 | T (no 403 case; public), +rate, replay of a code fails |
| API-163 | GET | `/auth/password-policy` | Public (platform default); with a token, the effective policy | none | `{min_length, require_upper, require_lower, require_digit, require_symbol, blocklist_check}` | 429 | REQ-108 | T, +rate, +pub |
| API-164 | PATCH | `{O}/settings/general` | `settings.general.update` (OA) | `{name?, accent_theme?, time_zone?, date_format?, language?}` (name 2 to 80) | settings | 422 | REQ-104 | T |
| API-165 | POST | `{O}/settings/general/logo` | `settings.general.update` (OA) | multipart `file` (PNG, JPEG, WebP, at most 512 KB, content sniffed, SVG refused) | `{logo_url}` | 413 `file_too_large`, 415 `unsupported_type` | REQ-104 | T, upload fixtures in `postman/fixtures/` |
| API-166 | DELETE | `{O}/settings/general/logo` | `settings.general.update` (OA) | none | 204 | none | REQ-104 | T |
| API-167 | GET | `{O}/logo` | `org.read` (all) | none | image stream (cached, `nosniff`) | 404 | REQ-104 | T |
| API-168 | GET | `{O}/settings/security` | `settings.security.manage` (OA) | none | `{require_mfa, mfa_enrolled_count, member_count, password policy, allowed_email_domains, session_max_age_days}` | none | REQ-106 to REQ-110 | T |
| API-169 | PUT | `{O}/settings/security` | `settings.security.manage` (OA) | the same fields | settings | 422 (length 12 to 64, at most 20 domains, session age 1 to 30), 409 `mfa_setup_required` when the acting admin has no factor and tries to require one | REQ-106 to REQ-110 | T |
| API-170 | GET | `{O}/plan` | `settings.plan.read` (OA) | none | `{plan, plan_display (from API-362), members:{count, suggested_limit}, ai:{today, last_30_days, daily_limit}, storage_mb, invoices:"not_available"}` | none | REQ-113 | T, +seed:baseline |
| API-171 | GET | `{O}/settings/retention` | `data.delete_workspace` (OA, owner) | none | `{ai_usage_retention_days, audit_retention_days}` | none | REQ-126 | T |
| API-172 | PUT | `{O}/settings/retention` | `data.delete_workspace` (OA, owner) | same fields (AI usage at most 90, audit at most 365, audit at least 30) | settings | 422 | REQ-126 | T |
| API-173 | GET | `{O}/settings/smtp` | `smtp.manage` (OA) | none | `{host, port, username, sender_address, tls_mode, last_test_at, last_test_status, configured}` (never the password) | none | REQ-130 | T, +canary |
| API-174 | PUT | `{O}/settings/smtp` | `smtp.manage` (OA) | `{host, port, username, password, sender_address, tls_mode}` | view without password | 422 (production refuses a Mailpit host) | REQ-130 | T, +canary |
| API-175 | POST | `{O}/settings/smtp/test` | `smtp.manage` (OA) | `{to?}` (defaults to the caller) | `{ok, reason}` | 422 `smtp_test_failed` | REQ-130 | T, +canary, Mailpit in the dev profile |
| API-176 | DELETE | `{O}/settings/smtp` | `smtp.manage` (OA) | none | 204 | none | REQ-130 | T |

### 6.4 Members, roles, ownership and workspace lifecycle (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-177 | GET | `{O}/roles` | `member.list` (OA, QL) | none | `[{id, key, name, is_builtin, member_count, permission_count}]` | none | REQ-099, REQ-100 | T |
| API-178 | GET | `{O}/permissions` | `role.manage` (OA) | none | `[{key, area, description, reserved, held_by_me}]` (the grid) | none | REQ-100, REQ-101 | T |
| API-179 | POST | `{O}/roles` | `role.manage` (OA) | `{name, description?, copied_from_key?, permission_keys:[str]}` | 201 role | 403 `role_exceeds_creator`, 422 (name clash, reserved key), 409 | REQ-100, REQ-101 | T, +seed:roles, a QL holder of `role.manage` cannot add `member.remove` |
| API-180 | GET | `{O}/roles/{role_id}` | `member.list` (OA, QL) | none | role with `permission_keys` | 404 | REQ-099 | T |
| API-181 | PATCH | `{O}/roles/{role_id}` | `role.manage` (OA) | `{name?, description?, permission_keys?}` | role | 409 `builtin_role_immutable`, 403 `role_exceeds_creator`, 422 | REQ-099 to REQ-101 | T |
| API-182 | DELETE | `{O}/roles/{role_id}` | `role.manage` (OA) | none | 204 | 409 `builtin_role_immutable`, 409 `role_in_use` | REQ-099, REQ-100 | T |
| API-183 | POST | `{O}/members/{membership_id}/deactivate` | `member.deactivate` (OA) | none | membership | 409 `last_admin`, 403 `owner_required` | REQ-102 | T, the next call of the member returns 403 `member_deactivated`, keys revoked |
| API-184 | POST | `{O}/members/{membership_id}/reactivate` | `member.deactivate` (OA) | none | membership (same role) | 409 | REQ-102 | T |
| API-185 | POST | `{O}/members/{membership_id}/mfa-reset` | `member.reset_mfa` (OA) | none | 204 | 404 | REQ-105 | T |
| API-186 | GET | `{O}/members/{membership_id}/sessions` | `member.revoke_sessions` (OA) | none | session list of that person | none | REQ-107 | T |
| API-187 | POST | `{O}/members/{membership_id}/sessions/revoke` | `member.revoke_sessions` (OA) | none | `{revoked: n}` | none | REQ-107 | T |
| API-188 | POST | `{O}/ownership-transfer` | `org.transfer_ownership` (OA, owner) | `{target_membership_id, password, code?}` | org | 403 `owner_required`, 400 `wrong_password`, 401 `mfa_invalid_code`, 422 (target not an active Org Admin) | REQ-103 | T |
| API-189 | POST | `{O}/workspace/delete` | `data.delete_workspace` (OA, owner) | `{slug, password, code?}` | `{purge_after, restore_hint}` | 422 (slug mismatch), 400 `wrong_password`, 403 `owner_required` | REQ-126 | T, soft delete hides the org from every member |
| API-190 | POST | `/orgs/restore` | Signed in (owner, with the restore token from the confirmation) | `{token}` | org | 410 `restore_invalid`, 403 | REQ-126 | T (no org id in the path), single use |

### 6.5 Audit export (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-191 | GET | `{O}/audit-events/export` | `audit.export` (OA) | same filters as API-150 | `text/csv` (UTF 8, header, ISO 8601, at most 50,000 rows, `X-Truncated: true` when cut, formula cells prefixed with `'`) | 422 | REQ-112 | T, +perf, formula injection cases, the export is itself audited |

### 6.6 Workflow, fields, templates, scales, SLAs and rules (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-192 | GET | `{O}/workflow` | `bug.read` (all) | none | `{statuses:[{id, key, name, category, sort_order, color_token, archived}], transitions:[{id, from, to, roles, assignee_rule}], required_fields:[{status, field_ref}]}` | none | REQ-114, REQ-115 | T, default equals D-005 |
| API-193 | POST | `{O}/workflow/statuses` | `settings.workflow.manage` (OA, QL) | `{key?, name, category, color_token?}` | 201 status | 409 `key_taken`, 422 | REQ-114 | T |
| API-194 | PATCH | `{O}/workflow/statuses/{status_id}` | `settings.workflow.manage` (OA, QL) | `{name?, color_token?}` (category fixed after creation) | status | 422 | REQ-114 | T |
| API-195 | DELETE | `{O}/workflow/statuses/{status_id}` | `settings.workflow.manage` (OA, QL) | none (archives) | 204 | 409 `status_in_use` | REQ-114 | T |
| API-196 | PUT | `{O}/workflow/statuses/order` | `settings.workflow.manage` (OA, QL) | `{ids:[uuid]}` | statuses | 422 | REQ-114 | T |
| API-197 | PUT | `{O}/workflow/transitions` | `settings.workflow.manage` (OA, QL) | `{transitions:[{from, to, role_ids, assignee_rule}]}` (replaces the table) | transitions | 422 (unknown status, a status left with no way out is a warning in `details`) | REQ-114, REQ-115 | T, a bug cannot move by an unlisted transition (409 `invalid_transition`) |
| API-198 | PUT | `{O}/workflow/required-fields` | `settings.workflow.manage` (OA, QL) | `{items:[{status_id, field_ref}]}` | items | 422 | REQ-115 | T, a move without them is 422 `required_field_missing` |
| API-199 | GET | `{O}/custom-fields` | `org.read` (all) | `?entity&project_id&include_archived` | `[CustomFieldDefinition]` | none | REQ-116 | T |
| API-200 | POST | `{O}/custom-fields` | `settings.fields.manage` (OA, QL) | `{entity, project_id?, name, type, required?, options?}` | 201 field | 409 `custom_field_limit` (20 per entity), 409 `key_taken`, 422 | REQ-116 | T |
| API-201 | PATCH | `{O}/custom-fields/{field_id}` | `settings.fields.manage` (OA, QL) | `{name?, required?, options?, sort_order?}` (type fixed) | field | 422 | REQ-116 | T |
| API-202 | DELETE | `{O}/custom-fields/{field_id}` | `settings.fields.manage` (OA, QL) | none (archives, values kept) | 204 | none | REQ-116 | T |
| API-203 | GET | `{O}/templates` | `org.read` (all) | `?entity&project_id` | `[Template]` | none | REQ-117 | T |
| API-204 | POST | `{O}/templates` | `settings.fields.manage` (OA, QL) | template fields | 201 template | 422, 409 `default_exists` | REQ-117 | T |
| API-205 | PATCH | `{O}/templates/{template_id}` | `settings.fields.manage` (OA, QL) | any template field | template | 422 | REQ-117 | T |
| API-206 | DELETE | `{O}/templates/{template_id}` | `settings.fields.manage` (OA, QL) | none | 204 | none | REQ-117 | T |
| API-207 | GET | `{O}/scales` | `org.read` (all) | none | `{severity:[{key, label, color_token}], priority:[...]}` | none | REQ-068, REQ-118 | T |
| API-208 | PUT | `{O}/scales/{scale}` | `settings.fields.manage` (OA, QL) | `{levels:[{key, label, color_token}]}` (four fixed keys) | scale | 422 (colour fails AA, label empty, keys changed) | REQ-118 | T, contrast check |
| API-209 | GET | `{O}/sla-rules` | `bug.read` (all) | none | `[{severity_key, hours_to_fix}]` | none | REQ-119 | T |
| API-210 | PUT | `{O}/sla-rules` | `settings.sla.manage` (OA, QL) | `{rules:[{severity_key, hours_to_fix}]}` (1 to 2000) | rules | 422 | REQ-119 | T, breach flags recalculated on read |
| API-211 | GET | `{O}/quality-rules` | `release.read` (all) | none | QualityRules | none | REQ-120 | T |
| API-212 | PUT | `{O}/quality-rules` | `settings.sla.manage` (OA, QL) | QualityRules fields | rules | 422 | REQ-120 | T, a changed threshold changes the verdict |
| API-213 | GET | `{O}/projects/{project_id}/auto-reopen` | `settings.sla.manage` (OA, QL) | none | `{enabled}` | 404 | REQ-121 | T |
| API-214 | PUT | `{O}/projects/{project_id}/auto-reopen` | `settings.sla.manage` (OA, QL) | `{enabled}` | rule | 404 | REQ-121 | T, fires on a completed run with a failed linked case |

### 6.7 Notifications and follow (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-215 | GET | `{O}/notifications` | `notification.read_own` (all) | `?status=all|unread&page&page_size` | page of `{id, kind, title, entity_ref, actor, read_at, created_at}` | none | REQ-127 | T (cross user: another person's items never listed), +perf |
| API-216 | GET | `{O}/notifications/unread-count` | `notification.read_own` (all) | none | `{count}` | none | REQ-127 | T, +perf |
| API-217 | POST | `{O}/notifications/{notification_id}/read` | `notification.read_own` (all) | none | 204 | 404 (not mine) | REQ-127 | T |
| API-218 | POST | `{O}/notifications/read-all` | `notification.read_own` (all) | none | `{marked: n}` | none | REQ-127 | T |
| API-219 | GET | `{O}/notification-preferences` | `notification.configure_own` (all) | none | `[{kind, in_app, email}]` (mine, with documented defaults) | none | REQ-129 | T |
| API-220 | PUT | `{O}/notification-preferences` | `notification.configure_own` (all) | `{items:[{kind, in_app, email}]}` | preferences | 422 | REQ-129 | T, an off type creates no item |
| API-221 | POST | `{O}/bugs/{bug_id}/follow` | `notification.configure_own` (all) | none | 204 | 404 | REQ-128 | T |
| API-222 | DELETE | `{O}/bugs/{bug_id}/follow` | `notification.configure_own` (all) | none | 204 | none | REQ-128 | T |

### 6.8 Data: import and export (Stage 9)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-223 | POST | `{O}/imports` | `data.import` (OA, QL) | multipart `file` (CSV, UTF 8, at most 5 MB, 5,000 rows), fields `project_id`, `entity`, `preset?` | 201 ImportJob with `headers` and `suggested_mapping` | 413 `file_too_large`, 422 `import_invalid`, 404 (project) | REQ-124 | T, fixtures for generic, TestRail, Qase, Jira headers in `postman/fixtures/` |
| API-224 | GET | `{O}/imports` | `data.import` (OA, QL) | `?page` | page of ImportJob | none | REQ-124 | T |
| API-225 | GET | `{O}/imports/{import_id}` | `data.import` (OA, QL) | none | ImportJob with preview and errors | 404 | REQ-124 | T |
| API-226 | PUT | `{O}/imports/{import_id}/mapping` | `data.import` (OA, QL) | `{mapping:{column: field}}` | ImportJob | 409 `import_state_invalid`, 422 | REQ-124 | T |
| API-227 | POST | `{O}/imports/{import_id}/validate` | `data.import` (OA, QL) | none (dry run, writes nothing) | `{preview:[first 20 rows], error_count, errors:[{row, field, code}]}` | 409 `import_state_invalid`, 422 `import_invalid` | REQ-124 | T, a test proves nothing was written |
| API-228 | POST | `{O}/imports/{import_id}/commit` | `data.import` (OA, QL) | none | `{created_count}`, one transaction, records tagged `imported`, importer as reporter | 409 `import_state_invalid`, 422 `import_invalid` | REQ-124, REQ-156 | T, formula text stored as text, round trip with API-230 |
| API-229 | DELETE | `{O}/imports/{import_id}` | `data.import` (OA, QL) | none (cancel, file deleted) | 204 | 409 | REQ-124 | T |
| API-230 | POST | `{O}/exports` | `data.export` (OA) | `{format: json_zip|csv_zip}` | 202 ExportJob | 429 `rate_limited` (one per hour) | REQ-125 | T, +canary (no secrets in the archive), round trip |
| API-231 | GET | `{O}/exports` | `data.export` (OA) | `?page` | page of ExportJob (mine) | none | REQ-125 | T |
| API-232 | GET | `{O}/exports/{export_id}` | `data.export` (OA) | none | ExportJob (status, size, expires_at) | 404 | REQ-125 | T |
| API-233 | GET | `{O}/exports/{export_id}/download` | `data.export` (OA, the requester only) | none | zip stream | 404, 410 `export_expired` | REQ-125 | T (another admin gets 404) |

### 6.9 Dashboard additions (Stage 10)

All read only, `dashboard.read` (all), `?project_id` and range filters, p95 under 500 ms at 20,000 bugs (REQ-151), and a text table alternative field for every chart. Seed: `baseline` and `large-20k`.

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-277 | GET | `{O}/dashboard/hero` | `dashboard.read` (all) | `?project_id` | 4 to 5 metrics each `{key, value, delta_text, trend: up|down|flat, sparkline:[14 points], readiness_word?}` in one call | none | REQ-149 | T, +perf, equals direct counts |
| API-278 | GET | `{O}/dashboard/defect-trends` | `dashboard.read` (all) | `?weeks=4|12|26&project_id` | `[{week, component, opened, closed}]` (empty components omitted) | 422 | REQ-142, REQ-150 | T, +perf, equals a direct count query |
| API-279 | GET | `{O}/dashboard/mean-time-to-fix` | `dashboard.read` (all) | `?from&to&project_id` | `{overall:{mean_hours, median_hours, n}, by_severity:[...]}` (`null` when n is 0) | 422 | REQ-143 | T, seed with known timestamps |
| API-280 | GET | `{O}/dashboard/reopen-rate` | `dashboard.read` (all) | `?weeks&project_id` | `{overall, by_week:[{week, rate}], definition}` | 422 | REQ-144 | T, seed with known reopen events |
| API-281 | GET | `{O}/dashboard/coverage` | `dashboard.read` (all) | `?project_id` | `{requirements:[{key, title, case_count, passing_share, covered}], uncovered_count}` | none | REQ-145 | T, fixed seed |
| API-282 | GET | `{O}/dashboard/flaky` | `dashboard.read` (all) | `?project_id` | `{items:[{case, flip_count, known_flaky}], hidden_reason?}` (hidden under 3 completed runs) | none | REQ-146 | T |
| API-283 | GET | `{O}/dashboard/readiness-history` | `dashboard.read` (all) | `?release_id&from&to` | `[{release, points:[{taken_at, status, metrics}]}]` | 404 | REQ-147 | T, snapshots immutable |
| API-284 | GET | `{O}/dashboard/my-work` | `dashboard.read` (all; VW sees mentions and read items) | none | `{bugs:[BugSummary by SLA due], runs:[...], proposals:[...], mentions:[...]}` | none | REQ-148 | T, scoped to caller and org |

### 6.10 Written reports (Stage 10; Slack delivery in S11A)

Path prefix `qa-reports` keeps these apart from the v1 `{O}/reports/*` dashboard reports (API-131 to API-133, D-105).

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-256 | POST | `{O}/qa-reports` | `report.create_release` (OA, QL) for `kind=release` or `weekly`; `report.create_run` (OA, QL, QE) for `kind=run` | `{kind, project_id, release_id? | run_id?, draft_with_ai?: bool}` | 201 Report with snapshot, verdict, narrative (AI or template) | 404, 422 (run not completed, release of another project), 403 `ai_disabled` is not an error here: the report is created with the template narrative | REQ-131 to REQ-135 | T, +seed:release_blocked, every figure equals a fresh query, +inj, +perf (800 ms excluding the model) |
| API-257 | GET | `{O}/qa-reports` | `report.read` (all) | `?kind&status&project_id&release_id&page` | page of report summaries (VW sees approved only) | none | REQ-131 | T |
| API-258 | GET | `{O}/qa-reports/{report_id}` | `report.read` (all; drafts only for `report.edit_draft` holders and the creator) | none | Report with sections, verdict, state, `has_share_link` | 404 | REQ-131, REQ-133 | T |
| API-259 | PATCH | `{O}/qa-reports/{report_id}` | `report.edit_draft` (OA, QL, QE own run reports) | `{narrative?: {section: text}, title?}` | Report | 409 `report_approved`, 422 | REQ-136 | T, +inj |
| API-260 | POST | `{O}/qa-reports/{report_id}/draft-narrative` | `ai.report_draft` (OA, QL, QE run reports) | none | Report with a new AI narrative as a suggestion (`why`, `inputs_used`, `confidence`), rejected when a number is not in the snapshot | 403 `ai_disabled`, 429 `ai_limit_reached`, 409 `report_approved` | REQ-134, REQ-135 | T, +inj, number validator tests, mock fallback |
| API-261 | POST | `{O}/qa-reports/{report_id}/verdict` | `report.approve` (OA, QL) | `{verdict, reason}` (override of the default) | Report | 422 (reason required), 409 `report_approved` | REQ-133 | T |
| API-262 | POST | `{O}/qa-reports/{report_id}/approve` | `report.approve` (OA, QL) | none | Report, a new immutable ReportVersion, approver and time stamped | 409 `report_approved` | REQ-136, REQ-137 | T |
| API-263 | POST | `{O}/qa-reports/{report_id}/new-draft` | `report.edit_draft` (OA, QL, QE own run reports) | none | Report back in `draft` (version number advances at approval) | 409 `report_not_approved` | REQ-136 | T |
| API-264 | DELETE | `{O}/qa-reports/{report_id}` | `report.edit_draft` (OA, QL, QE own run reports) | none (soft delete, drafts only) | 204 | 409 `report_approved` | REQ-137 | T |
| API-265 | GET | `{O}/qa-reports/{report_id}/versions` | `report.read` (all) | none | `[{version_no, verdict, approved_by, approved_at}]` | 404 | REQ-137 | T |
| API-266 | GET | `{O}/qa-reports/{report_id}/versions/{version_no}` | `report.read` (all) | none | the version, read only | 404 | REQ-137 | T |
| API-267 | GET | `{O}/qa-reports/{report_id}/pdf` | `report.export` (all) | `?version` (default latest approved) | `application/pdf` (A4, selectable text, page numbers) | 409 `report_not_approved` | REQ-138 | T, +perf (10 s at 100 bugs), CI renders one and extracts the verdict, no external requests |
| API-268 | POST | `{O}/qa-reports/{report_id}/share-links` | `report.share` (OA, QL) | `{version_no, expires_in_days: 1|7|30 | expires_at (at most 90 days), anonymise_titles?}` | 201 `{id, url (shown once), expires_at}` | 409 `report_not_approved`, 422 | REQ-139 | T, token at least 32 bytes and stored as a hash, never in logs |
| API-269 | GET | `{O}/qa-reports/{report_id}/share-links` | `report.share` (OA, QL) | none | `[{id, prefix, version_no, created_at, expires_at, views, revoked_at}]` (no token) | none | REQ-139 | T, +canary |
| API-270 | DELETE | `{O}/qa-reports/{report_id}/share-links/{link_id}` | `report.share` (OA, QL) | none (revoke, immediate) | 204 | 404 | REQ-139 | T, the public read returns 410 at once |
| API-271 | GET | `/public/reports/{token}` | Public (the token) | none | the approved version's content only (no org, email, internal id, comments, other reports) | 410 `share_link_invalid` (expired, revoked and unknown look the same), 429 | REQ-140, REQ-158, REQ-209 | T minus 401 and 403, +pub (`noindex`, `no-referrer`, `no-store`), +rate, +perf (200 ms), another token or org id returns nothing |
| API-272 | GET | `/public/reports/{token}/images/{attachment_id}` | Public (the token) | none | the flattened image of an issue in that version | 410 `share_link_invalid`, 404 | REQ-140, REQ-158 | +pub, an original and an image of another report both give 404 |
| API-273 | GET | `{O}/report-schedules` | `report.schedule` (OA, QL) | `?project_id` | `[ReportSchedule]` | none | REQ-141 | T |
| API-274 | POST | `{O}/report-schedules` | `report.schedule` (OA, QL) | `{project_id, weekday, time_local}` | 201 schedule | 409 `schedule_exists`, 404, 422 | REQ-141, REQ-183 | T |
| API-275 | PATCH | `{O}/report-schedules/{schedule_id}` | `report.schedule` (OA, QL) | `{weekday?, time_local?, paused?}` | schedule | 422 | REQ-141 | T, a missed run executes once on start |
| API-276 | DELETE | `{O}/report-schedules/{schedule_id}` | `report.schedule` (OA, QL) | none | 204 | none | REQ-141 | T |

### 6.11 Testing depth, requirements and annotation (Stage 10)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-285 | GET | `{O}/test-plans` | `plan.read` (all) | `?project_id&release_id&include_archived&page` | page of plans with progress (completed runs over planned, pass rate) | none | REQ-153 | T |
| API-286 | POST | `{O}/test-plans` | `plan.manage` (OA, QL) | `{project_id, name, release_id?, milestone_id?, suite_ids?, planned_runs?, owner_id?}` | 201 plan | 422 (project of another org or release of another project), 404 | REQ-153 | T |
| API-287 | GET | `{O}/test-plans/{plan_id}` | `plan.read` (all) | none | plan with suites, runs, milestone, progress | 404 | REQ-153, REQ-154 | T |
| API-288 | PATCH | `{O}/test-plans/{plan_id}` | `plan.manage` (OA, QL) | any plan field, `archived?` | plan | 422 | REQ-153 | T |
| API-289 | DELETE | `{O}/test-plans/{plan_id}` | `plan.manage` (OA, QL) | none (archive) | 204 | none | REQ-153 | T |
| API-290 | PUT | `{O}/test-plans/{plan_id}/runs` | `plan.manage` (OA, QL) | `{run_ids:[uuid]}` (set) | plan | 422 (run of another project) | REQ-153 | T |
| API-291 | GET | `{O}/milestones` | `plan.read` (all) | `?project_id` | `[{id, name, due_date, status, progress, plans, releases}]` (status computed with text) | none | REQ-154 | T |
| API-292 | POST | `{O}/milestones` | `milestone.manage` (OA, QL) | `{project_id, name, due_date, description?}` | 201 milestone | 422 | REQ-154 | T |
| API-293 | PATCH | `{O}/milestones/{milestone_id}` | `milestone.manage` (OA, QL) | any field, `plan_ids?`, `release_ids?` | milestone | 422 | REQ-154 | T |
| API-294 | DELETE | `{O}/milestones/{milestone_id}` | `milestone.manage` (OA, QL) | none (archive, links cleared) | 204 | none | REQ-154 | T |
| API-295 | GET | `{O}/exploratory-sessions` | `exploratory.read` (all) | `?project_id&status&page` | page of sessions | none | REQ-155 | T |
| API-296 | POST | `{O}/exploratory-sessions` | `exploratory.manage` (OA, QL, QE) | `{project_id, charter_goal, charter_area?, time_box_minutes, release_id?}` | 201 session | 422 | REQ-155 | T |
| API-297 | GET | `{O}/exploratory-sessions/{session_id}` | `exploratory.read` (all) | none | session with `elapsed_seconds`, notes, bugs, attachments | 404 | REQ-155 | T |
| API-298 | PATCH | `{O}/exploratory-sessions/{session_id}` | `exploratory.manage` (OA, QL, QE) | charter fields | session | 409 `session_completed`, 422 | REQ-155 | T |
| API-299 | POST | `{O}/exploratory-sessions/{session_id}/timer` | `exploratory.manage` (OA, QL, QE) | `{action: start|pause|resume|stop}` | session (server stored times) | 409 `timer_state_invalid`, 409 `session_completed` | REQ-155 | T, survives a reload |
| API-300 | POST | `{O}/exploratory-sessions/{session_id}/notes` | `exploratory.manage` (OA, QL, QE) | `{body}` | 201 note (timestamped) | 409 `session_completed`, 422 | REQ-155 | T |
| API-301 | POST | `{O}/exploratory-sessions/{session_id}/complete` | `exploratory.manage` (OA, QL, QE) | `{summary}` | session | 409 `session_completed` | REQ-155 | T |
| API-302 | GET | `{O}/exploratory-sessions/{session_id}/bug-draft` | `bug.create` (OA, QL, QE, DEV) and `exploratory.read` | none | prefilled bug input with `source_session_id` (the bug is linked when API-061 saves it) | 404 | REQ-155 | T |
| API-303 | GET | `{O}/requirements` | `test.read` (all) | `?project_id&q&include_archived&page` | page of `{id, key, title, external_url, case_count}` | none | REQ-156 | T |
| API-304 | POST | `{O}/requirements` | `requirement.manage` (OA, QL) | `{project_id, key, title, external_url?}` | 201 requirement | 409 `key_taken`, 422 | REQ-156 | T |
| API-305 | PATCH | `{O}/requirements/{requirement_id}` | `requirement.manage` (OA, QL) | `{title?, external_url?}` | requirement | 422 | REQ-156 | T |
| API-306 | DELETE | `{O}/requirements/{requirement_id}` | `requirement.manage` (OA, QL) | none (archive) | 204 | none | REQ-156 | T |
| API-307 | PUT | `{O}/test-cases/{case_id}/requirements` | `requirement.link` (OA, QL, QE) | `{requirement_ids:[uuid]}` (set; removals audited) | `{linked:[requirement]}` | 422 (other project), 404 (other org) | REQ-156 | T |
| API-308 | POST | `{O}/comments/{comment_id}/attachments` | `attachment.upload` (as v1) | multipart `file` | 201 attachment | 413, 415, 409 `too_many_files` | REQ-157 | T, upload fixtures |
| API-309 | POST | `{O}/exploratory-sessions/{session_id}/notes/{note_id}/attachments` | `attachment.upload` and `exploratory.manage` | multipart `file` | 201 attachment | 413, 415, 409 | REQ-155, REQ-157 | T |
| API-310 | POST | `{O}/attachments/{attachment_id}/annotate` | `attachment.annotate` (OA, QL, QE, DEV) | multipart `image` (the flattened result, content sniffed and re encoded) and `shapes` JSON | 201 annotated attachment (original kept, restricted) | 413, 415, 422 | REQ-157, REQ-158 | T, +seed:image fixture, blurred region pixels do not match the original |
| API-311 | GET | `{O}/attachments/{attachment_id}/annotation` | `attachment.download` (as v1; the original only for the uploader, QL, OA) | none | `{shapes, original_id?, annotated_id}` | 404, 403 | REQ-157, REQ-158 | T |
| API-312 | DELETE | `{O}/attachments/{attachment_id}/original` | `attachment.delete` (as v1) | none | 204 (the flattened copy stays) | 404 | REQ-158 | T |
| API-313 | GET | `{O}/comments/{comment_id}/attachments` | `bug.read` (all) | none | `[attachment]` (restricted originals hidden from others) | none | REQ-157 | T |

### 6.12 Guidance (Stage 10)

Guide articles are content files in the repository rendered by the frontend (REQ-159); they need no endpoint. These routes store progress and the sample project.

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-314 | GET | `{O}/guide/progress` | `guide.read` (all) | none | `[{kind, key, status, completed_at}]` (mine) | none | REQ-161, REQ-162 | T |
| API-315 | PUT | `{O}/guide/progress/{key}` | `guide.read` (all) | `{kind, status: completed|skipped}` | item | 422 | REQ-161, REQ-162 | T |
| API-316 | GET | `{O}/sample-project` | `guide.read` (all) | none | `{exists, project?, steps:[{key, done}]}` | none | REQ-162 | T |
| API-317 | POST | `{O}/sample-project` | `sample.create` (OA, QL) | none | 201 project with bugs, a suite, cases, a run and a release, tagged `sample` | 409 `sample_exists` | REQ-162 | T |
| API-318 | DELETE | `{O}/sample-project` | `sample.create` (OA, QL) | none | 204 (one action) | 404 | REQ-162 | T |

### 6.13 CI results and flaky tests (Stage 11A)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-319 | POST | `{O}/ci/results` | `ci.import` (OA, QL, QE, DEV), key (`ci:write`) | multipart `file` (JUnit XML or Playwright JSON, at most 10 MB) with `project_id`, `run_name`, `commit_sha`, `branch`, `external_run_id` | 201 run `{run, matched, unmatched}` (a repeat of the same `external_run_id` returns 200 with the same run) | 422 `ci_payload_invalid`, 401, 403 `api_key_scope_denied`, 413, 404 | REQ-171, REQ-172, REQ-174 | T, +seed:ci_fixtures (JUnit and Playwright samples), XML entity and DTD attack fixtures, +perf (2,000 results in 5 s), +rate |
| API-320 | GET | `{O}/test-runs/{run_id}/unmatched` | `test.read` (all) | none | `[CiUnmatchedTest]` | 404 | REQ-172 | T |
| API-321 | POST | `{O}/test-runs/{run_id}/unmatched/create-cases` | `data.import` (OA, QL) | `{ids?, suite_id}` | `{created:[case]}` | 422 | REQ-172 | T |
| API-322 | GET | `{O}/test-cases/{case_id}/flaky` | `test.read` (all) | none | `{is_flaky, flip_count, history:[last 10 results], known_flaky, reason}` | 404 | REQ-146, REQ-173 | T, fixtures of both flaky patterns |
| API-323 | PUT | `{O}/test-cases/{case_id}/known-flaky` | `case.manage` (OA, QL, QE); clearing the mark (`known_flaky: false`) needs OA or QL (403 for QE) | `{known_flaky, reason?}` (a reason of at least 10 characters is required to mark); the state records who marked it and when | state (`known_flaky`, `marked_by`, `marked_at`, `reason`) | 422, 403 (QE clearing) | REQ-173 | T (QE can mark and cannot clear; QL and OA can both; marker recorded), excluded from readiness failures, listed in report risks |

### 6.14 Integrations, webhooks, API keys, MCP and capture (tables in Stage 9, behaviour in Stage 11A)

`{provider}` is `github`, `slack`, `jira` or `ci`; anything else is 404 `not_found`. In Stage 9 only API-324, API-325 and API-353 exist, so the two screens render with "Not connected, coming soon" (REQ-122).

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-324 | GET | `{O}/integrations` | `integration.read` (OA, QL) | none | `[{provider, status, external_account_name, last_check_at, last_error, coming_soon}]` | none | REQ-122, REQ-164 | T, S9 returns not connected for every provider |
| API-325 | GET | `{O}/integrations/{provider}` | `integration.read` (OA, QL) | none | connector detail (status, mappings summary, no secrets) | 404 | REQ-164 | T, +canary |
| API-326 | POST | `{O}/integrations/{provider}/connect` | `integration.manage` (OA) | github: `{}` (returns the App install URL with a signed state); slack: `{}` (install URL); jira: `{site_url, email, api_token}` (https, checked); ci: `{}` (links to API keys) | `{status, redirect_url?}` | 422, 409 | REQ-164, REQ-165, REQ-169, REQ-175 | T, +canary, +ssrf (Jira site), recorded fixtures |
| API-327 | GET | `/public/integrations/{provider}/callback` | Public (signed `state`, expires in 10 minutes) | `?state&code|installation_id` | redirect to Settings, Integrations | 400 `state_invalid` | REQ-165, REQ-169 | +sig, state replay and cross org tests, +rate |
| API-328 | POST | `{O}/integrations/{provider}/test` | `integration.manage` (OA) | none | `{ok, reason}` (a safe read call) | 409 `integration_not_connected` | REQ-164 | T, fixtures |
| API-329 | DELETE | `{O}/integrations/{provider}` | `integration.manage` (OA) | none (deletes stored tokens) | 204 | none | REQ-164, REQ-175 | T, +canary, a later call is 409 `integration_not_connected` |
| API-330 | GET | `{O}/integrations/{provider}/mappings` | `integration.read` (OA, QL) | none | mappings (repository to project, event to channel, Jira project, status mapping) | 409 | REQ-165, REQ-169, REQ-176 | T |
| API-331 | PUT | `{O}/integrations/{provider}/mappings` | `integration.manage` (OA) | `{mappings:[...]}` (project ids checked in this org) | mappings | 422, 409 | REQ-165, REQ-169, REQ-176, REQ-183 | T |
| API-332 | GET | `{O}/integrations/slack/channels` | `integration.manage` (OA) | none | `[{id, name}]` | 409 `integration_not_connected` | REQ-169 | T, fixtures |
| API-333 | GET | `{O}/integrations/{provider}/log` | `integration.read` (OA, QL) | `?kind&page` | page of IntegrationLog (conflicts, errors) | none | REQ-169, REQ-176 | T |
| API-334 | GET | `{O}/bugs/{bug_id}/links` | `bug.read` (all) | none | `[ExternalLink]` | 404 | REQ-166, REQ-175 | T |
| API-335 | POST | `{O}/bugs/{bug_id}/github-issue` | `bug.update_fields` (OA, QL, QE, DEV) | none | 201 ExternalLink | 409 `integration_not_connected`, 409 `issue_exists`, 502 `integration_error` (retryable) | REQ-167 | T, fixtures, no comments or attachments sent |
| API-336 | POST | `{O}/bugs/{bug_id}/jira-issue` | `bug.update_fields` (OA, QL, QE, DEV) | `{mode: create|link, jira_key?}` | 201 ExternalLink | 409 `integration_not_connected`, 502 `integration_error`, 422 | REQ-175, REQ-176 | DEFERRED to a later stage after the demo (D-113, BL-066); not built in Stage 11A |
| API-337 | GET | `{O}/projects/{project_id}/integration-rules` | `integration.read` (OA, QL) | none | `{github_merge_moves_to_ready_for_retest}` | 404 | REQ-168 | T |
| API-338 | PUT | `{O}/projects/{project_id}/integration-rules` | `integration.manage` (OA) | `{github_merge_moves_to_ready_for_retest: bool}` | rules | 404 | REQ-168 | T |
| API-339 | POST | `/public/integrations/github/webhook` | Public (GitHub signature `X-Hub-Signature-256`) | GitHub event | 202 | 401 `webhook_signature_invalid` | REQ-165, REQ-166, REQ-168 | +sig, replay (same delivery id ignored), cross org (installation id only), +rate |
| API-340 | POST | `/public/integrations/slack/events` | Public (Slack signing secret and timestamp) | Slack event or URL check | 200 | 401 `webhook_signature_invalid` | REQ-170 | +sig, +rate |
| API-341 | POST | `/public/integrations/slack/interactive` | Public (Slack signing secret) | message shortcut payload | 200 (modal or safe message) | 401 `webhook_signature_invalid` | REQ-170 | +sig, unmapped user creates no bug, +rate |
| API-342 | POST | `/public/integrations/jira/webhook` | Public (shared secret in the URL path token and a header secret) | Jira event | 202 | 401 `webhook_signature_invalid` | REQ-176 | DEFERRED to a later stage after the demo (D-113, BL-066); not built in Stage 11A |
| API-343 | GET | `{O}/webhooks` | `integration.manage` (OA) | none | `[{id, url, events, status, last_delivery_at}]` | none | REQ-177 | T |
| API-344 | POST | `{O}/webhooks` | `integration.manage` (OA) | `{url (https), events:[bug.created|bug.updated|bug.status_changed|run.completed|release.status_changed]}` | 201 `{webhook, secret}` (secret shown once) | 422 (blocked address, bad event) | REQ-177 | T, +ssrf, +canary |
| API-345 | GET | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | none | webhook (no secret) | 404 | REQ-177 | T, +canary |
| API-346 | PATCH | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | `{url?, events?, status?: active|disabled}` | webhook | 422 | REQ-177 | T, +ssrf |
| API-347 | DELETE | `{O}/webhooks/{webhook_id}` | `integration.manage` (OA) | none | 204 | none | REQ-177 | T |
| API-348 | POST | `{O}/webhooks/{webhook_id}/rotate-secret` | `integration.manage` (OA) | none | `{secret}` once; the old one stays valid 24 hours | 404 | REQ-177 | T, +canary |
| API-349 | POST | `{O}/webhooks/{webhook_id}/test` | `integration.manage` (OA) | none | delivery of a `webhook.test` event | 422 | REQ-177, REQ-178 | T, +sig |
| API-350 | GET | `{O}/webhooks/{webhook_id}/deliveries` | `integration.manage` (OA) | `?status&page` | page of deliveries | none | REQ-178 | T |
| API-351 | GET | `{O}/webhooks/{webhook_id}/deliveries/{delivery_id}` | `integration.manage` (OA) | none | delivery with attempts (status code, duration, first 200 characters of the response) | 404 | REQ-178 | T, no request secrets |
| API-352 | POST | `{O}/webhooks/{webhook_id}/deliveries/{delivery_id}/redeliver` | `integration.manage` (OA) | none | 202 | 404 | REQ-178 | T |
| API-353 | GET | `{O}/api-keys` | `apikey.manage` (OA) | none | `[{id, name, prefix, scopes, project_ids, created_by, created_at, last_used_at, expires_at, revoked_at}]` (S9: empty list, screen only) | none | REQ-122, REQ-179 | T, +canary |
| API-354 | POST | `{O}/api-keys` | `apikey.manage` (OA) | `{name, scopes:[read|write|ci:write|capture|mcp], project_ids?, expires_at?}` | 201 `{key, secret}` (secret shown once) | 422 (scope not allowed for the owner's keys) | REQ-179, REQ-180, REQ-189 | T, +canary, hashed storage, key of org A fails in org B (+two) |
| API-355 | POST | `{O}/api-keys/{key_id}/rotate` | `apikey.manage` (OA) | `{keep_old_hours?: 0 to 24}` | `{key, secret}` once | 404, 409 | REQ-179 | T, +canary |
| API-356 | DELETE | `{O}/api-keys/{key_id}` | `apikey.manage` (OA) | none (revoke, immediate) | 204 | none | REQ-179 | T, the next call with it is 401 |
| API-357 | POST | `/api/v1/mcp` | Public path, key (`mcp` scope plus `read` or `write`); org taken from the key | MCP JSON RPC over streamable HTTP | MCP response | 401, 403 `api_key_scope_denied`, protocol errors | REQ-184 to REQ-190 | see section 8, +inj, +rate, +two |
| API-358 | GET | `/api/v1/mcp` | Public path, key (`mcp`) | stream request | MCP event stream | 401, 405 when unused | REQ-185 | MCP client library test over both transports |
| API-359 | POST | `{O}/capture/drafts` | `capture.create` (OA, QL, QE, DEV), key (`capture`) | `{project_id, page_url, user_agent, viewport, os, console:[...], network:[...], screenshot (multipart)}` (server drops block listed headers again) | 201 `{draft_id, open_url}` | 422, 401, 403 `api_key_scope_denied`, 413 | REQ-191 to REQ-193 | T, +seed:capture_corpus (secrets that must be masked), +rate |
| API-360 | GET | `{O}/capture/drafts/{draft_id}` | `capture.create` (OA, QL, QE, DEV), the creator only | none | the draft (marks it `opened`) | 404, 410 `draft_expired` | REQ-193 | T |
| API-361 | GET | `/public/openapi.json` | Public | none | OpenAPI limited to the public API surface, generated live | none | REQ-181 | +pub, a test compares the endpoint list with the live OpenAPI |

### 6.15 Pricing, waitlist, demo and health (Stage 11B)

| ID | Method | Path | Permission (roles) | Request | Response | Errors | REQs | Tests |
|---|---|---|---|---|---|---|---|---|
| API-362 | GET | `/public/plans` | Public | none | the PlanCatalog (four plans, monthly and annual prices, limits, features, comparison rows) | none | REQ-195, REQ-196, REQ-113 | +pub, no payment provider call |
| API-363 | POST | `/public/waitlist` | Public | `{email, plan: co_pilot|flight_crew|mission_control, consent: true}` | 200 `{ok: true}` (also for a repeat, no duplicate) | 422, 429 | REQ-197 | +pub, +rate, idempotent, no org can read it |
| API-364 | POST | `/demo/sign-in` | Public, only when `DEMO_MODE=true` | `{role: org_admin|qa_lead|qa_engineer|developer|viewer}` | `{access_token, refresh_token, user}` | 404 `not_found` when the mode is off, 429 | REQ-201 | +pub, +rate, non demo config test returns 404, demo users cannot change passwords or emails |
| API-365 | GET | `/public/demo` | Public | none | `{demo: bool, resets_at, ai_daily_limit, banner_text}` | none | REQ-200, REQ-202 | +pub |
| API-366 | GET | `{O}/system/health` | `system.health.read` (OA) | none | `{providers, scheduler:{job, last_run_at, status}, queue_depth, webhook_backlog}` | none | REQ-094, REQ-212 | T |

## 7. Counts (version 2)

212 new endpoints, API-155 to API-366, so the inventory totals 313 endpoints (101 in version 1 plus 212). By stage: S8 22, S9 82 (79 settings endpoints plus the three list endpoints of the integration and API key screens, API-324, API-325 and API-353), S10 63, S11A 40, S11B 5 (the per area table in section 12 gives the ids). `scripts/check_traceability.py` is extended in Stage 8 to count these (D-103). Public routes and their abuse controls are in section 9.

## 8. MCP server (Stage 11A)

One server at `/api/v1/mcp` (streamable HTTP) and a stdio bridge in the repository that forwards to it. The key needs scope `mcp` plus `read` for read tools and `write` for write tools (D-093). The tool runs as the key's member in the key's org through the same application services as the REST endpoint in the table, so the same permission key and the same errors apply (`api_key_scope_denied`, cross tenant ids return not found). Annotations follow REQ-187.

| Tool | Uses | Permission key (roles) | Scope | Kind | Notes | REQs |
|---|---|---|---|---|---|---|
| `search_bugs` | API-060 | `bug.read` (all) | `mcp` + `read` | read | filters as the REST list, at most 50 results, titles and keys only | REQ-184 |
| `get_bug` | API-062 | `bug.read` (all) | `mcp` + `read` | read | no attachment bytes, no hashes | REQ-184, REQ-190 |
| `create_bug` | API-061 | `bug.create` (OA, QL, QE, DEV) | `mcp` + `write` | write (`readOnlyHint: false`, `destructiveHint: false`, confirm) | activity shows "via MCP" | REQ-184, REQ-187, REQ-188 |
| `update_bug_status` | API-066 | `bug.transition` (per workflow) | `mcp` + `write` | write (confirm) | the workflow rules and required fields apply | REQ-184, REQ-187 |
| `add_comment` | API-070 | `comment.create` (OA, QL, QE, DEV) | `mcp` + `write` | write (confirm) | | REQ-184, REQ-187 |
| `list_test_runs` | API-101 | `test.read` (all) | `mcp` + `read` | read | | REQ-184 |
| `get_run_results` | API-103 | `test.read` (all) | `mcp` + `read` | read | result text only, no attachments | REQ-184 |
| `generate_test_cases` | the logic of API-144 | `ai.test_cases` (OA, QL, QE) | `mcp` + `read` | read like (drafts only, saves nothing) | counts against the AI daily limit; refused with 403 `ai_disabled` when AI is off | REQ-184, REQ-187 |
| `get_release_report` | API-257, API-266, API-115 | `report.read` (all) | `mcp` + `read` | read | returns the latest approved report version for the release; when none exists it returns the readiness result and says no report is approved yet (D-105) | REQ-184 |
| `get_dashboard` | API-130, API-277 | `dashboard.read` (all) | `mcp` + `read` | read | | REQ-184 |

There is no delete tool and no tool that changes settings, members or keys. Every call is audited with `source = mcp`, the key prefix and the tool name; reads log metadata only. Bug text, comments and logs returned by a tool are data inside labelled blocks and never cause a call (REQ-190). Unknown tools and bad input give a protocol error with no stack trace.

**Webhook event catalogue (REQ-177, D-099).** Header `X-QAPilot-Signature: t=<unix time>,v1=<hex HMAC SHA 256 of "t.body">`, replay window 5 minutes. Payload `{event_id, event, occurred_at, org_id, data}` carries ids and keys, never descriptions or attachments.

| Event | Fired when | `data` fields |
|---|---|---|
| `bug.created` | a bug is created by any route | `bug_id`, `key`, `project_id`, `severity`, `status`, `reporter_id` |
| `bug.updated` | a field other than status changes | `bug_id`, `key`, `changed_fields` (names only) |
| `bug.status_changed` | a transition completes | `bug_id`, `key`, `from_status`, `to_status`, `actor_id`, `via` |
| `run.completed` | a manual or automated run completes | `run_id`, `project_id`, `run_type`, `counts`, `pass_rate` |
| `release.status_changed` | a release changes status | `release_id`, `project_id`, `from_status`, `to_status`, `readiness` |
| `webhook.test` | the Test button | `message` |

## 9. Unauthenticated and special authentication endpoints

These are the only routes without a user token (NFR-SEC-01 as extended). Each has its own control and a test.

| Endpoint | Authentication | Abuse controls | Tests |
|---|---|---|---|
| API-011, API-010, API-012 (v1) | credentials or refresh token | per IP and per email sign in throttle (REQ-010) | existing |
| API-162 `/auth/login/mfa` | challenge token (5 minutes, single use) | code throttle like passwords, three wrong codes invalidate the challenge, code replay blocked by `last_used_step` | +rate, replay |
| API-163 `/auth/password-policy` | none | per IP rate limit; returns rules only, no org data | +rate |
| API-030, API-152, API-153 (v1) | token in the body | per IP limits, same answer for every invalid token | existing |
| API-271, API-272 `/public/reports/{token}` | share token (32 bytes, hashed) | per IP limit and per token limit, same 410 for expired, revoked or unknown, `noindex`, `no-referrer`, `no-store`, token redacted in the access log | +pub, +rate |
| API-327 integration callback | signed `state` | state expires in 10 minutes, single use, bound to the org and user, per IP limit | state replay |
| API-339 to API-342 webhook receivers | provider signature and timestamp (GitHub App secret, Slack signing secret, Jira secret) | constant time compare, 5 minute replay window, delivery id dedupe, per source rate limit, org found only through the installation or team id, body size cap | +sig |
| API-357, API-358 MCP | API key with `mcp` scope | per key rate limit (default 120 a minute), scope and role checks, every call audited, body size cap | +rate, +inj |
| API-319 CI results, API-359 capture | API key (`ci:write`, `capture`) | per key limit, size caps (10 MB and 5 MB), XML hardening, masking | +rate |
| API-361 `/public/openapi.json` | none | static, cached, per IP limit | +pub |
| API-362 `/public/plans` | none | cached, per IP limit | +pub |
| API-363 `/public/waitlist` | none | per IP limit (lower than the general one), email format check, idempotent, consent required, no email is sent | +rate |
| API-364 `/demo/sign-in`, API-365 | none, only when `DEMO_MODE=true` | 404 when off, per IP limit, demo personas only, no password change, lower AI limit | +rate, non demo test |
| API-190 `/orgs/restore` | signed in plus the restore token | single use, expires with the purge date | token replay |

**Rate limit behaviour (REQ-198).** A shared counter (the database, `RateLimitCounter`; Redis when present) counts per user (default 300 a minute), per API key (default 120) and per IP for the public classes (share page, waitlist, demo and callbacks, each lower than the general one; sign in, reset and AI limits unchanged). Over the limit the response is 429 `rate_limited` in the error envelope with a `Retry-After` header and `details.limit`, `details.window_seconds`. The limits are shown on the public API docs page (REQ-181). A test with two workers proves the count is shared.

## 10. Error codes added by this inventory

All use the envelope. They extend the list in `REQUIREMENTS_V2.md` section 3.

| Status | Code | When |
|---|---|---|
| 409 | `report_approved` | editing, regenerating or deleting an approved report (use API-263 first) |
| 409 | `mfa_already_enabled` | API-158 for a user with a factor |
| 409 | `mfa_setup_required` | requiring two factor before the acting admin has one |
| 409 | `import_state_invalid` | an import step called in the wrong state (section 11.4 of the domain model) |
| 410 | `export_expired` | download after 24 hours |
| 409 | `custom_field_limit` | more than 20 fields for an entity |
| 409 | `default_exists` | a second default template |
| 409 | `proposal_not_pending` | confirm, edit or decline of a proposal that is no longer pending |
| 409 | `session_completed`, `timer_state_invalid` | exploratory session rules |
| 409 | `issue_exists`, `schedule_exists` | one GitHub issue per bug, one schedule per project |
| 410 | `restore_invalid`, `draft_expired` | workspace restore token, capture draft |
| 400 | `state_invalid` | integration callback state |
| 422 | `smtp_test_failed` | SMTP test |
| 502 | `integration_error` | a third party call failed; message says it can be retried |

Changed meaning: `invalid_transition` (409, v1) is kept and replaces the name `status_transition_not_allowed` in the register (D-105).

## 11. Seed data needed by the tests

| Seed | Used by |
|---|---|
| `baseline` (exists) | most tests, Newman, the AI home equality test |
| `large-20k` (exists) | dashboard, audit filter and export performance, migration check |
| `ai_usage` (known usage and outcome rows) | API-243 |
| `proposals` (pending, expired, confirmed) | API-238 to API-242 |
| `roles` (a custom role with a few keys) | API-177 to API-182, the parametrised role test (REQ-098) |
| `release_blocked` (release with failed rule) and `reopen_events` (known reopen history) | reports, readiness, reopen rate |
| `ci_fixtures` (JUnit and Playwright samples, malicious XML) | API-319 |
| `capture_corpus` (headers, tokens and URLs that must be masked) | API-359 |
| `image_fixtures` (PNG, JPEG and a flattening sample) | API-165, API-310 |
| `demo` (five personas, `DEMO_MODE` true) | API-364, API-365 |

Seed data stays synthetic and lives in the existing seed CLI (local and test only, refuses `APP_ENV=production`).

## 12. Counts by area

| Area | IDs | Count | Stage |
|---|---|---|---|
| Appearance | API-234, 235 | 2 | 8 |
| AI front door and settings | API-236 to 255 | 20 | 8 |
| Security, sessions, general, plan, email | API-155 to 176 | 22 | 9 |
| Members, roles, lifecycle | API-177 to 190 | 14 | 9 |
| Audit export | API-191 | 1 | 9 |
| Workflow, fields, templates, scales, SLAs, rules | API-192 to 214 | 23 | 9 |
| Notifications and follow | API-215 to 222 | 8 | 9 |
| Import and export | API-223 to 233 | 11 | 9 |
| Dashboard additions | API-277 to 284 | 8 | 10 |
| Written reports and schedules | API-256 to 276 | 21 | 10 |
| Testing depth, requirements, annotation | API-285 to 313 | 29 | 10 |
| Guidance and sample | API-314 to 318 | 5 | 10 |
| CI results and flaky | API-319 to 323 | 5 | 11A |
| Integrations, webhooks, keys, MCP, capture | API-324 to 361 | 38 | 9 (3 reads) and 11A |
| Pricing, waitlist, demo, health | API-362 to 366 | 5 | 11B |
| **Total** | API-155 to API-366 | **212** | |
