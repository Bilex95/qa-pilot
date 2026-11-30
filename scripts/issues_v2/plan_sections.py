"""Fixed prose sections of DAG_V2.md: order, parallel lanes, cross stage items, deferred work, merge rules."""

ORDER = """## Suggested order, lanes and what can run in parallel

The order below respects every dependency. A lane is a chain that can be built on its own worktree while another lane runs; issues in different lanes of the same stage have no dependency on each other unless a join is named.

| Stage | Suggested order (one builder at a time) | Parallel lanes (separate worktrees) | Joins |
|---|---|---|---|
| 8 | I-25, I-26, I-27, I-28, I-31, I-33, I-32, I-34, I-29, I-35, I-30, I-36, I-37 | A design: I-27, I-28, I-29, I-30. B AI backend: I-31, I-32 and I-33, I-34. C foundations: I-25, I-26 (first, independent of each other) | I-35 needs I-28, I-31, I-32. I-36 needs I-28, I-31, I-32, I-34, I-35. I-37 needs I-33, I-34, I-36 |
| 9 | I-38, I-39, I-40, I-41, I-42, I-43, I-44, I-45, I-46, I-47, I-48, I-49, I-50, I-51, I-52, I-53, I-54, I-55, I-56 | A roles: I-40. B members and security: I-41, I-42, I-43, I-44. C workflow: I-46, I-47, I-50. D fields and data: I-48, I-49, I-53. E audit: I-45. F notifications: I-51, I-52. G data lifecycle and shells: I-54, I-55 | I-38 and I-39 are a shared root: nothing else starts before them. I-52 needs I-42, I-43, I-51. I-56 needs everything |
| 10 | I-57, I-58, I-59, I-60, I-61, I-62, I-63, I-64, I-65, I-66, I-67, I-68, I-69, I-70, I-71, I-72 | A testing depth: I-57, I-58, I-59 then I-60. B dashboard: I-61, I-62 then I-63. C reports: I-64, I-65 then I-66, I-67, I-68. D guidance: I-69, I-70 | I-63 needs I-57, I-58. I-64 needs I-57, I-58, I-60. I-67 needs I-59. I-71 and I-72 close the stage |
| 11A | I-73, I-74, I-75, I-76, I-77, I-78, I-79, I-80, I-83, I-84, I-85, I-86, I-87, I-88, I-89, I-90 (I-81 and I-82, Jira, are deferred to a later stage after the demo, D-113) | A GitHub: I-75, I-76. B Slack: I-77, I-78. C CI: I-79, I-80. E webhooks: I-83, I-84. F MCP: I-86, I-87, I-88. G capture: I-89, I-90 | I-73 (API keys) and I-74 (framework) are the two roots; every other issue needs one of them. I-88 needs I-87 and I-74 |
| 11B | I-94 first (it ends in an owner decision), I-91, I-92, I-93, I-95, I-96, I-97 | A product: I-91. B platform: I-92, I-93. C hosting: I-94 then I-95, I-96 | I-95 needs I-92, I-93 and the owner's approval of I-94. I-97 needs I-96 and I-91 |

**Parallel in practice.** On the build machine one Docker stack runs at a time (host ports are owned by this project, D-048, and WSL memory is limited). Two worktrees can build in parallel only when one of them is docs, design or frontend only work that does not need the stack, or when each worktree uses its own `COMPOSE_PROJECT_NAME` and host ports (enabled by I-25, BL-046). The plan therefore gives one suggested serial order per stage and shows the lanes so the main session can use them when memory allows.

**Critical path.** The critical path of each stage is printed above with its stage graph. A stage cannot finish faster than that chain, however many lanes run. The other lanes fit around it.
"""

CROSS = """## Cross stage items from the prompt file and the backlog

| Item | What | Built in | Notes |
|---|---|---|---|
| BL-046 | Compose project name `${COMPOSE_PROJECT_NAME:-qa-pilot}` and the two checkouts warning | I-25 (Stage 8) | REQ-217; also enables parallel worktrees |
| BL-047 | Provider health shown to people, usage log shows who answered, no cross provider fallback for a workspace key | I-33 (the no fallback rule, REQ-092), I-34 (health data, REQ-094), I-37 (banner and usage columns) | split across three issues because it touches the resolver, the settings data and two screens |
| BL-036 | Dashboard query growth, EXPLAIN ANALYZE and an index or pre aggregation | I-61 (Stage 10) | REQ-151, rerun the `large-20k` latency check |
| BL-038 | Accessibility tree check at 390 px as well as 1440 px | I-72 (Stage 10) | REQ-152; the check is extended to each new screen as it is built (every UI issue lists it) |
| BL-040 | Heavy CI jobs skip on docs only changes | I-79 (Stage 11A) | REQ-182; prompt says fix while in CI work |
| BL-034 | General API rate limit with a shared store | I-92 (Stage 11B) | REQ-198; earlier public routes get their own limiter first (I-67, I-73, I-86) and move onto the shared store here |
| BL-041 follow up | Datetime model guard | I-92 (Stage 11B) | REQ-199 |
| BL-037, BL-039 | Live AI smoke and the suite id query string | done in Prompt 0 | the live smoke script is rerun once on the final code of Stage 8 (I-37) |
| BL-057 | Chrome Web Store listing | not built | v2 documents the unpacked install (REQ-194) |

## Deferred backlog items that must NOT be built in Stages 8 to 11B

These are recorded in `docs/BACKLOG.md`; an issue builder who meets one of them stops and logs it instead of building it.

| Item | Deferred work | Why |
|---|---|---|
| BL-002 | SSO (SAML, OIDC), with SCIM in BL-058 | needs an identity provider setup and support a free, card free launch cannot carry (D-096) |
| BL-003 | A payment provider and real billing | free only; pricing page uses a waitlist (REQ-197) |
| BL-048, BL-065 | Plan enforcement of member and feature limits | needs a billing decision; `Organization.plan` is display only (D-092) |
| BL-049 | Real time updates and presence | notifications and refresh cover v2 (D-025) |
| BL-050 | AI auto apply rules | AI output stays a suggestion a person confirms (D-097) |
| BL-051 | GitLab and Microsoft Teams connectors | GitHub, Slack and CI first, same connector interface (D-099) |
| BL-066 | Jira Cloud integration: connect and link bugs (REQ-175, API-336, formerly I-81) and two way sync with conflict rules (REQ-176, API-342, formerly I-82) | deferred to a later stage after the demo (D-113); the ids I-81 and I-82 are retired |
| BL-052 | Direct TestRail, Qase and Jira API import | v2 imports their CSV exports with header presets (REQ-124) |
| BL-053 | Scheduled reports by email | needs a mail service beyond the customer's own SMTP |
| BL-054 | Regional pricing | needs real billing first |
| BL-055 | OAuth for MCP and the public API | v2 uses scoped API keys (REQ-186) |
| BL-056 | Screen recording and session replay in the extension | storage and privacy design needed |
| BL-057 | Firefox and Safari extensions, store listing | a developer fee is not free |
| BL-059 | Streaming answers in Ask QA Pilot | one JSON answer per turn is simpler to test and audit (D-103) |
| BL-060 | Per project workflows, SLAs, readiness rules and roles | v2 settings are per organization |
| BL-061 | More custom field types and field level permissions | v2 has five types (REQ-116) |
| BL-062 | Passkeys, SMS and trusted devices | v2 has TOTP and recovery codes (D-096) |
| BL-063 | Scheduled recurring exports | export is on demand, one per hour |
| BL-064 | Per key IP allow lists and key expiry reminders | beyond REQ-179 |

## Merge and coordination rules for the builders

* **Migrations.** Alembic revisions form one chain. Each issue names its migration by purpose (`v2_<name>`); the revision number is the next free one when the issue is built (the last version 1 migration is 0015). Two lanes that both add a migration must be merged one after the other and the later one rebased; an issue that needs a table from another issue's migration lists that issue as a dependency.
* **Shared files that conflict.** `postman/build_collection.py`, `e2e/scripts/check-app-layout.mjs`, `backend/app/models.py`, `frontend` navigation, `docs/DECISIONS.md` and `docs/BACKLOG.md`. Builders add their entries in a block at the end of the file under their issue id; the main session renumbers decision ids (D-107 onward) when merging lanes.
* **Every issue** appends its screens to the layout, axe and accessibility tree checks and its endpoints to the Postman generator in the same commit as the feature (CLAUDE.md rule).
* **CI is the judge.** No full browser suites locally; each issue pushes with `bash scripts/safe-push.sh <stage branch>` and checks its run once at the end.
* **Stage review.** After the last issue of a stage the main session writes `docs/reviews/STAGE_N_REVIEW.md`, opens the PR and stops for the owner (never merged by a builder).
"""

SECTIONS = [ORDER, CROSS]
