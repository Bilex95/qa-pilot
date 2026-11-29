# I-56 Stage 9: Stage 9 closing pass: role matrix over every settings endpoint, migration check, audit enumeration

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.7 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

Prove the stage as a whole: every settings endpoint is refused for every role that may not use it, every migration of Stage 8 and 9 keeps existing data, every new write is audited, and the new screens are green in the layout, axe and accessibility tree runs.

Requirements closed by this issue (3): REQ-098, REQ-214, REQ-216

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-098 | The API refuses every settings action a role may not do. | Must | API | process or design requirement, evidence from this issue |
| REQ-214 | Migrations never lose existing data. | Must | API, UNIT | process or design requirement, evidence from this issue |
| REQ-216 | Every new write is audited. | Must | API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-098:** A parametrised test runs every settings endpoint for all five built in roles and a custom role with no keys, asserting 200 or 403 `forbidden` exactly as the matrix says; the UI hides the same controls; cross tenant 404 for every id.
* **REQ-214:** Every migration is reversible or has a documented restore step; a CI job upgrades a database seeded at the previous release (v1 baseline plus the `large-20k` scenario) to head and compares row counts and a checksum of key columns; permission, workflow and status migrations map every existing membership, bug and status; a downgrade to the previous stage runs in a test.
* **REQ-216:** A test enumerates the new write endpoints and checks an audit event with actor, org, entity, action and source (`ui`, `ai_assisted`, `api_key`, `mcp`, `integration`, `system`); events listed in `DOMAIN_MODEL.md` section 6 are extended; secrets never appear in events.

Also shows evidence for (closed by another issue, listed so nothing is missed): REQ-097, REQ-099, REQ-213

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-081, D-103, BL-038

## Scope and exclusions

* REQ-098: one parametrised test enumerates every settings and Stage 9 endpoint from the OpenAPI schema and runs it as each of the five built in roles and a custom role with no keys, asserting 200 or 403 `forbidden` exactly as the matrix says, plus 404 for a foreign id.
* REQ-214: a CI job restores a database seeded at the v1 release (baseline plus `large-20k`), upgrades to head and compares row counts and a checksum of key columns; a downgrade to the Stage 8 head runs in a test; every migration is reversible or documents its restore step.
* REQ-216: a test lists every v2 write endpoint (Stage 8 and 9) and asserts an audit event with actor, org, entity, action and source, and no secrets.
* Fix whatever these checks find; extend the layout run to every Stage 9 screen and state not yet covered; write the Stage 9 evidence list for the review.

## Module ownership and dependencies

* Backend: `backend/app/tests/role_matrix`, `backend/app/tests/audit_enumeration`, `scripts/migration-check.ps1` (extend), `scripts/check_traceability.py`
* Frontend: none
* E2E and scripts: `.github/workflows/ci.yml` (upgrade job), `e2e/scripts/check-app-layout.mjs`, `check-a11y-tree.mjs`
* Depends on: [I-39](I-39-settings-shell-general-and-plan-and-usage-permissi.md) Settings shell, General and Plan and usage, permission denied screen, [I-40](I-40-custom-roles-permission-grid-role-editor-and-creat.md) Custom roles: permission grid, role editor and creator limit, [I-41](I-41-members-lifecycle-deactivate-reactivate-transfer-o.md) Members lifecycle: deactivate, reactivate, transfer ownership, Members area in the new shell, [I-42](I-42-active-sessions-list-sign-out-one-or-all-others-ad.md) Active sessions: list, sign out one or all others, admin ends a member's sessions, [I-43](I-43-two-factor-sign-in-with-totp-and-recovery-codes.md) Two factor sign in with TOTP and recovery codes, [I-44](I-44-security-area-require-two-factor-password-policy-a.md) Security area: require two factor, password policy, allowed email domains, session length, [I-45](I-45-audit-log-area-filters-ai-and-mcp-marks-csv-export.md) Audit log area: filters, AI and MCP marks, CSV export, [I-46](I-46-workflow-bug-statuses-and-allowed-transitions-as-d.md) Workflow: bug statuses and allowed transitions as data, [I-47](I-47-workflow-who-may-move-what-and-required-fields-per.md) Workflow: who may move what and required fields per status, [I-48](I-48-custom-fields-on-bugs-and-test-cases.md) Custom fields on bugs and test cases, [I-49](I-49-templates-and-severity-and-priority-scales.md) Templates and severity and priority scales, [I-50](I-50-sla-hours-readiness-thresholds-and-auto-reopen-rul.md) SLA hours, readiness thresholds and auto reopen rules, [I-51](I-51-notifications-engine-and-optional-email-through-sm.md) Notifications engine and optional email through SMTP, [I-52](I-52-bell-notification-inbox-profile-area-and-shortcuts.md) Bell, notification inbox, Profile area and shortcuts dialog, [I-53](I-53-csv-import-of-bugs-and-test-cases-with-preview-and.md) CSV import of bugs and test cases with preview and column mapping, [I-54](I-54-data-area-workspace-export-retention-and-delete-wo.md) Data area: workspace export, retention and delete workspace with restore, [I-55](I-55-integrations-and-api-keys-screens-with-their-table.md) Integrations and API keys screens with their tables, not yet working
* Migration: None (fixes only)

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* The three tests above are the deliverable; plus full gate and CI green on the last commit.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Findings here can be large; budget the fixes, and log anything not fixed in BLOCKERS or the backlog with a reason.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge
- [ ] The Stage 9 review file `docs/reviews/STAGE_9_REVIEW.md` is written by the main session after this issue.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-56 (Stage 9 closing pass: role matrix over every settings endpoint, migration check, audit enumeration). Issue file: docs/issues/I-56-stage-9-closing-pass-role-matrix-over-every-settin.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-081, D-103, BL-038 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-098, REQ-214, REQ-216.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Extra stop: The Stage 9 review file `docs/reviews/STAGE_9_REVIEW.md` is written by the main session after this issue.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
