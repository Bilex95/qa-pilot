# Version 2 Traceability: requirement to entity, endpoint and screen

Stage 7 step 2, 2026-11-28. Covers REQ-064 to REQ-218 of `REQUIREMENTS_V2.md`. Entities are in `DOMAIN_MODEL.md` version 2 (sections 7 and 8), endpoints in `API_INVENTORY.md` version 2 (sections 5 to 8, written API-nnn; "chg" means an existing endpoint changed in section 5), screens in `SCREEN_INVENTORY.md` version 2 (sections 6 and 7, written SCR-nn). "None, process or design requirement" means the row is met by a design rule, a script, a test or a document and needs no new entity, endpoint or screen of its own; the stage review gives its evidence.

| REQ | Entity | Endpoints | Screens |
|---|---|---|---|
| REQ-064 | UserPreference, OrgSettings.accent_theme | API-234, API-235, API-164 | SCR-45, SCR-27, all screens |
| REQ-065 | UserPreference | API-234, API-235 | SCR-45, shell |
| REQ-066 | UserPreference | API-234, API-235 | SCR-45 |
| REQ-067 | None, process or design requirement (lint rule) | none | SCR-23, SCR-24, SCR-25 |
| REQ-068 | ScaleLevel (colour tokens, labels) | API-207 | SCR-08, SCR-09, SCR-10, SCR-53 |
| REQ-069 | None, process or design requirement | none | all screens |
| REQ-070 | None, process or design requirement (contrast script) | none | all screens |
| REQ-071 | None, process or design requirement | none | every screen and dialog in section 6 |
| REQ-072 | None, process or design requirement (layout and axe checks) | none | every screen and dialog in section 6 |
| REQ-073 | None, process or design requirement (restyle) | none | SCR-01 to SCR-22 |
| REQ-074 | None, process or design requirement | none | all screens |
| REQ-075 | AiUsage (setup data only) | API-244 | shell, SCR-23 |
| REQ-076 | None, process or design requirement (shortcut, UI) | none | SCR-23 |
| REQ-077 | AiUsage, AiDailyCounter | API-236 | SCR-23 |
| REQ-078 | None (tools call existing application services under the caller's role) | API-236 | SCR-23 |
| REQ-079 | AiProposal | API-236, API-237, API-238, API-239, API-240, API-241, API-242 | SCR-24, SCR-23 |
| REQ-080 | AuditEvent.ai_assisted, BugActivity.via, AiProposal | API-241, API-150 (chg), API-077 (chg) | SCR-34, SCR-10 |
| REQ-081 | None, process or design requirement (test obligation on the chat and proposals) | API-236, API-237 | SCR-23 |
| REQ-082 | WorkspaceAiSettings.workspace_instruction, UserAiInstruction | API-245, API-246, API-247 | SCR-23 |
| REQ-083 | WorkspaceAiSettings | API-244 | SCR-23, SCR-39 |
| REQ-084 | AiDailyCounter, AiUsage, AiProposal | API-243 | SCR-25 |
| REQ-085 | AiUsage.confidence (why and inputs used are returned, not stored) | API-140 to API-145 (chg), API-236, API-241, API-260 | SCR-10, SCR-11, SCR-13, SCR-17, SCR-23, SCR-24, SCR-53 |
| REQ-086 | AiDailyCounter, AiUsage | API-236 | SCR-23 |
| REQ-087 | Role, RolePermission (`ai.ask_read`) | API-236, API-237 | SCR-23 |
| REQ-088 | AiUsage.source, WorkspaceAiSettings.mode | API-244, API-147 (chg) | SCR-23, SCR-39 |
| REQ-089 | WorkspaceAiSettings | API-250, API-251 | SCR-39 |
| REQ-090 | WorkspaceAiSettings.key_enc, key_last4 | API-250, API-251, API-252 | SCR-39 |
| REQ-091 | WorkspaceAiSettings.last_test_at, last_test_status | API-253 | SCR-39 |
| REQ-092 | WorkspaceAiSettings.mode | API-140 to API-145 (chg), API-236 | SCR-39 |
| REQ-093 | AiFeatureSetting, AiDailyCounter | API-248, API-249 | SCR-39 |
| REQ-094 | WorkspaceAiSettings.health_status, AiUsage | API-255, API-146 (chg), API-147 (chg), API-366 | SCR-39, SCR-25, SCR-21 |
| REQ-095 | WorkspaceAiSettings.tone and output_language | API-248, API-249, API-254 | SCR-39 |
| REQ-096 | None, process or design requirement (static card) | none | SCR-39 |
| REQ-097 | Role, RolePermission | API-014 (chg) | SCR-26, SCR-77 |
| REQ-098 | None, process or design requirement (parametrised role test over every settings endpoint) | all settings endpoints, API-155 to API-233 | SCR-77 |
| REQ-099 | Role, RolePermission, Membership.role_id | API-177, API-178, API-180, API-024 to API-026 (chg) | SCR-31, SCR-19 |
| REQ-100 | Role, RolePermission | API-177 to API-182 | SCR-31, SCR-32 |
| REQ-101 | Role, RolePermission | API-178, API-179, API-181 | SCR-32 |
| REQ-102 | Membership.status, AuthSession, ApiKey.revoked_at | API-183, API-184 | SCR-19 |
| REQ-103 | Organization.owner_id | API-188 | SCR-19 |
| REQ-104 | OrgSettings | API-164, API-165, API-166, API-167, API-022 (chg) | SCR-27 |
| REQ-105 | UserMfa, MfaRecoveryCode | API-158 to API-162, API-185, API-011 (chg) | SCR-45, SCR-47, SCR-48, SCR-19 |
| REQ-106 | OrgSecurityPolicy.require_mfa | API-168, API-169 | SCR-33, SCR-48, SCR-77 |
| REQ-107 | AuthSession, RefreshToken.session_id | API-155, API-156, API-157, API-186, API-187 | SCR-45, SCR-19 |
| REQ-108 | OrgSecurityPolicy (password fields) | API-163, API-169, API-010 (chg), API-016 (chg), API-153 (chg) | SCR-33, SCR-02, SCR-45 |
| REQ-109 | OrgSecurityPolicy.allowed_email_domains | API-169, API-027 (chg), API-031 (chg) | SCR-33, SCR-04, SCR-19 |
| REQ-110 | OrgSecurityPolicy.session_max_age_days | API-169, API-012 (chg) | SCR-33 |
| REQ-111 | AuditEvent (source, ai_assisted, api_key_prefix, tool_name) | API-150 (chg) | SCR-34 |
| REQ-112 | AuditEvent | API-191 | SCR-34 |
| REQ-113 | Organization.plan, PlanCatalog | API-170, API-362 | SCR-35 |
| REQ-114 | WorkflowStatus, WorkflowTransition | API-192 to API-197, API-065 to API-068 (chg) | SCR-36, SCR-09, SCR-10 |
| REQ-115 | WorkflowTransitionRole, WorkflowRequiredField | API-197, API-198, API-066 (chg), API-062 (chg) | SCR-36, SCR-09, SCR-10 |
| REQ-116 | CustomFieldDefinition, CustomFieldValue | API-199 to API-202, API-060 (chg), API-061 (chg), API-063 (chg), API-096 (chg), API-098 (chg), API-133 (chg) | SCR-37, SCR-08, SCR-10, SCR-11, SCR-13 |
| REQ-117 | Template | API-203 to API-206, API-061 (chg) | SCR-37, SCR-11, SCR-13 |
| REQ-118 | ScaleLevel | API-207, API-208 | SCR-37 |
| REQ-119 | SlaRule | API-209, API-210 | SCR-38 |
| REQ-120 | QualityRules | API-211, API-212, API-112 (chg), API-115 (chg) | SCR-38, SCR-17 |
| REQ-121 | AutoReopenRule, BugActivity (kind auto_reopened) | API-213, API-214, API-104 (chg) | SCR-38, SCR-07 |
| REQ-122 | IntegrationConnection, ApiKey (tables exist in Stage 9) | API-324, API-325, API-353 | SCR-40, SCR-44 |
| REQ-123 | UserPreference, NotificationPreference, UserMfa | API-234, API-235, API-219, API-220, API-155 to API-162 | SCR-45, SCR-46, SCR-26 |
| REQ-124 | ImportJob | API-223 to API-229 | SCR-30 |
| REQ-125 | ExportJob | API-230 to API-233 | SCR-29 |
| REQ-126 | OrgSettings (retention), WorkspaceDeletion | API-171, API-172, API-189, API-190 | SCR-29, SCR-75 |
| REQ-127 | Notification | API-215, API-216, API-217, API-218 | SCR-49, SCR-50 |
| REQ-128 | Notification, BugFollower, Comment.mentions | API-221, API-222, API-070 (chg), API-071 (chg) | SCR-50, SCR-10 |
| REQ-129 | NotificationPreference | API-219, API-220 | SCR-45 |
| REQ-130 | SmtpSettings, EmailOutbox | API-173 to API-176 | SCR-28 |
| REQ-131 | Report, ReportVersion | API-256, API-257, API-258 | SCR-51, SCR-52, SCR-53, SCR-17, SCR-16 |
| REQ-132 | Report (kind run) | API-256, API-258 | SCR-52, SCR-53, SCR-15 |
| REQ-133 | Report.verdict fields, QualityRules | API-258, API-261, API-115 (chg) | SCR-53 |
| REQ-134 | Report.working_snapshot | API-256, API-260 | SCR-53 |
| REQ-135 | Report, AiUsage | API-260, API-256 | SCR-52, SCR-53 |
| REQ-136 | Report.status | API-259, API-262, API-263, API-264 | SCR-53 |
| REQ-137 | ReportVersion | API-265, API-266 | SCR-54 |
| REQ-138 | ReportVersion | API-267 | SCR-53 |
| REQ-139 | ShareLink | API-268, API-269, API-270 | SCR-55 |
| REQ-140 | ShareLink, Attachment (kind annotated) | API-271, API-272 | SCR-57 |
| REQ-141 | ReportSchedule, ScheduledJobRun | API-273 to API-276 | SCR-56 |
| REQ-142 | BugDailyStat | API-278 | SCR-05 |
| REQ-143 | Bug timestamps, BugDailyStat | API-279 | SCR-05 |
| REQ-144 | BugActivity | API-280 | SCR-05 |
| REQ-145 | Requirement, RequirementCaseLink | API-281 | SCR-05, SCR-59 |
| REQ-146 | CaseFlakyState | API-282, API-322 | SCR-05, SCR-71 |
| REQ-147 | ReadinessSnapshot | API-283 | SCR-05, SCR-17 |
| REQ-148 | Notification (mentions), AiProposal, Bug, TestRun | API-284 | SCR-58 |
| REQ-149 | BugDailyStat | API-277 | SCR-05 |
| REQ-150 | None (filters on existing lists) | API-060 (chg), API-101 (chg) | SCR-05, SCR-08, SCR-14 |
| REQ-151 | BugDailyStat (pre aggregation) | API-130 (chg), API-277, API-278 | SCR-05 |
| REQ-152 | None, process or design requirement (a11y tree check) | none | every screen |
| REQ-153 | TestPlan, TestPlanSuite, TestPlanRun | API-285 to API-290 | SCR-60, SCR-61 |
| REQ-154 | Milestone | API-291 to API-294 | SCR-62, SCR-61, SCR-05, SCR-16 |
| REQ-155 | ExploratorySession, ExploratoryNote, ExploratorySessionBug | API-295 to API-302, API-309 | SCR-63, SCR-64 |
| REQ-156 | Requirement, RequirementCaseLink | API-303 to API-307, API-228 | SCR-59, SCR-13 |
| REQ-157 | Attachment (kind, parent), Annotation | API-308, API-309, API-310, API-311, API-313 | SCR-65, SCR-10, SCR-64 |
| REQ-158 | Attachment.visibility, Annotation | API-310, API-311, API-312, API-272 | SCR-65, SCR-57 |
| REQ-159 | None, process or design requirement (content files in the repository) | none | SCR-66, SCR-67 |
| REQ-160 | None, process or design requirement (content files) | none | SCR-66, SCR-67 |
| REQ-161 | GuideProgress (kind tour) | API-314, API-315 | SCR-68 |
| REQ-162 | Project.is_sample, GuideProgress (kind sample_step) | API-316, API-317, API-318 | SCR-69, SCR-06, SCR-07 |
| REQ-163 | None, process or design requirement (empty states) | none | every list screen (SCR-06, SCR-08, SCR-12, SCR-14, SCR-16, SCR-25, SCR-50, SCR-51, SCR-59 to SCR-64, SCR-71 and others) |
| REQ-164 | IntegrationConnection, IntegrationLog | API-324, API-325, API-326, API-328, API-329 | SCR-40, SCR-41 |
| REQ-165 | IntegrationConnection, IntegrationMapping, IntegrationEvent | API-326, API-327, API-330, API-331, API-339 | SCR-41 |
| REQ-166 | ExternalLink, IntegrationEvent | API-334, API-339 | SCR-10 |
| REQ-167 | ExternalLink | API-335 | SCR-10 |
| REQ-168 | IntegrationMapping (rule), BugActivity.via | API-337, API-338, API-339 | SCR-41, SCR-10, SCR-07 |
| REQ-169 | IntegrationMapping (slack_event), IntegrationLog | API-331, API-332, API-333 | SCR-41 |
| REQ-170 | IntegrationEvent | API-340, API-341 | SCR-41 |
| REQ-171 | AutomatedRunMeta | API-319 | SCR-41 (CI card) |
| REQ-172 | TestRun.run_type, TestRunResult, AutomatedRunMeta, CiUnmatchedTest | API-319, API-320, API-321, API-101 (chg), API-103 (chg) | SCR-14, SCR-15, SCR-70 |
| REQ-173 | CaseFlakyState | API-322, API-323, API-282 | SCR-71, SCR-13 |
| REQ-174 | None, process or design requirement (repository snippet and guide article) | API-319 | SCR-41, SCR-67 |
| REQ-175 | Deferred (D-113, BL-066): IntegrationConnection, ExternalLink | API-336 (deferred; API-326 and API-334 are built for the other providers) | SCR-41 and SCR-10 Jira parts (deferred) |
| REQ-176 | Deferred (D-113, BL-066): IntegrationLog, ExternalLink, IntegrationMapping (jira_status) | API-336 and API-342 (deferred) | SCR-41 Jira part (deferred) |
| REQ-177 | WebhookEndpoint | API-343 to API-349 | SCR-42 |
| REQ-178 | WebhookDelivery, WebhookAttempt | API-349, API-350, API-351, API-352 | SCR-43 |
| REQ-179 | ApiKey | API-353 to API-356 | SCR-44 |
| REQ-180 | ApiKey (scopes, project_ids) | API-354 (enforced on every key authenticated endpoint) | SCR-44 |
| REQ-181 | None (generated from OpenAPI) | API-361 | SCR-76 |
| REQ-182 | None, process or design requirement (CI workflow) | none | none |
| REQ-183 | ReportSchedule, IntegrationMapping (slack_event) | API-274, API-275, API-331 | SCR-56, SCR-41 |
| REQ-184 | None (tool surface over existing services) | API-357, API-358 (tool table in API inventory section 8) | SCR-39 |
| REQ-185 | None (transport) | API-357, API-358 | SCR-39 |
| REQ-186 | ApiKey | API-357 | none |
| REQ-187 | None, process or design requirement (tool annotations) | API-357 | none |
| REQ-188 | AuditEvent.source, tool_name, BugActivity.via | API-357, API-150 (chg) | SCR-34, SCR-10 |
| REQ-189 | ApiKey | API-354, API-357 | SCR-39, SCR-67 |
| REQ-190 | None, process or design requirement (contract, cross tenant and injection tests) | API-357 | none |
| REQ-191 | CaptureDraft | API-359 | SCR-11 (extension is outside the app screens) |
| REQ-192 | CaptureDraft (masked console and network) | API-359 | none |
| REQ-193 | CaptureDraft | API-359, API-360, API-061 (chg) | SCR-11, SCR-65 |
| REQ-194 | None, process or design requirement (docs) | none | SCR-67 |
| REQ-195 | PlanCatalog | API-362 | SCR-72, SCR-35 |
| REQ-196 | PlanCatalog | API-362 | SCR-72 |
| REQ-197 | WaitlistEntry | API-363 | SCR-73 |
| REQ-198 | RateLimitCounter | all endpoints (API inventory section 9) | SCR-76 |
| REQ-199 | None, process or design requirement (schema base) | none | none |
| REQ-200 | Organization.is_demo, DemoResetRun, ScheduledJobRun | API-365 | SCR-74 |
| REQ-201 | Organization.is_demo (personas from seed) | API-364 | SCR-74, SCR-01 |
| REQ-202 | Organization.is_demo | API-365 | SCR-74, shell banner |
| REQ-203 | None, process or design requirement (hosting research note) | none | none |
| REQ-204 | None, process or design requirement (deploy workflow) | API-001 (chg) | none |
| REQ-205 | None, process or design requirement (security pass) | none | none |
| REQ-206 | None, process or design requirement (final report) | none | none |
| REQ-207 | None, process or design requirement (README, CHANGELOG) | none | none |
| REQ-208 | All `*_enc` fields (WorkspaceAiSettings, UserMfa, IntegrationConnection, SmtpSettings, WebhookEndpoint) | none (module used by API-251, API-158, API-326, API-174, API-344) | none |
| REQ-209 | ShareLink.token_hash, ApiKey.secret_hash | API-268, API-354 | none |
| REQ-210 | None, process or design requirement (injection corpus) | API-236, API-237, API-260, API-357 | none |
| REQ-211 | None, process or design requirement (p95 targets; BugDailyStat helps) | API-236, API-243, API-150, API-215, API-256, API-271, API-267, API-319, API-357 | none |
| REQ-212 | ScheduledJobRun | API-366 | none |
| REQ-213 | ScheduledJobRun (purge job), all retention fields | none (purge command) | none |
| REQ-214 | None, process or design requirement (migration checks, `DOMAIN_MODEL.md` section 14) | none | none |
| REQ-215 | None, process or design requirement (free only register, D-100) | none | none |
| REQ-216 | AuditEvent (v2 columns, events in `DOMAIN_MODEL.md` section 12) | every write endpoint | none |
| REQ-217 | None, process or design requirement (backup scripts, compose name) | none | none |
| REQ-218 | None, process or design requirement (conventions) | every endpoint | none |

## Coverage check

* Rows above: 155, one for each of REQ-064 to REQ-218, no gaps and no duplicates.
* Requirements with a home in a new entity, endpoint or screen: the rest are marked "None, process or design requirement" and each of those has a named mechanism (a lint or contrast script, a test obligation, a content file, a research note or a document).
* Every new endpoint API-155 to API-366 names at least one requirement in its REQs column; every screen SCR-23 to SCR-77 names its requirements; every new entity in `DOMAIN_MODEL.md` section 8 appears in at least one row above, so each table is reachable from a requirement.
* Result: **no requirement is missing a home.**
