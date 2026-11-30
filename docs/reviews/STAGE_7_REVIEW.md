# Stage 7 review: product uplift (requirements, issue plan, version 2 prototype)

Branch `stage/7-product-uplift`. Stage 7 has no product code. It produces the requirements, the issue plan and the locked design for Stages 8 to 11B. It stops here for the owner's design approval and brand theme choice.

## What was built

### Requirements (`docs/requirements/REQUIREMENTS_V2.md`)
155 requirements, REQ-064 to REQ-218: 93 Must, 56 Should, 6 Could. REQ-175 and REQ-176 (Jira) are Deferred after the owner's decision (D-113), so Stage 11A builds 29. By stage as first written:

| Stage | Requirements |
| --- | --- |
| 8, design system and AI front door and options | REQ-064 to REQ-096 (33) |
| 9, settings (12 areas), notifications | REQ-097 to REQ-130 (34) |
| 10, reporting, testing depth, bug capture, guidance | REQ-131 to REQ-163 (33) |
| 11A, integrations, API keys, webhooks, MCP server, browser extension | REQ-164 to REQ-194 (31) |
| 11B, pricing, rate limits, launch | REQ-195 to REQ-207 (13) |
| All stages, non functional | REQ-208 to REQ-218 (11) |

It also holds personas, the permission matrix, and risks RISK-12 to RISK-26. `docs/requirements/V2_TRACE.md` maps all 155 requirements to screens, endpoints, tables and issues.

### Domain model, API and screens (step 2)
66 tables, 212 endpoints (API-155 to API-366), 55 new screens (SCR-23 to SCR-77).

### Issue plan (`docs/issues/`)
71 issues, I-25 to I-97 without I-81 and I-82 (Jira, deferred, D-113): Stage 8 has 13, Stage 9 has 19, Stage 10 has 16, Stage 11A has 16, Stage 11B has 7. The order and dependencies are in `docs/issues/DAG_V2.md`; `python scripts/build_issues_v2.py --check` proves there is no orphan requirement (REQ-175, REQ-176, API-336 and API-342 are listed as deferred). About 298 planning hours (S 2, M 3, L 5).

### Prototype (`design/reference/approved-v2.html`)
One file of about 1 MB, no network, built by `scripts/build_prototype_v2.py` from `design/v2/src`. 70 registered screens and 77 of 77 SCR ids covered (`python scripts/check_scr_coverage_v2.py --final`). Three switchable brand themes (indigo, deep teal, warm coral), light and dark, comfortable and compact density, five roles. Notes: `design/V2_DESIGN_NOTES.md`.

### Screenshots (`design/screenshots-v2/`, 139 PNG, 17.5 MB, 1x, viewport only)
* `all-1440-light/`: every registered screen (70), default state, indigo.
* `key-390-light/`, `key-1440-dark/`, `key-390-dark/`: the 15 key screens (dashboard, bug list, bug detail, board, AI home, Ask QA Pilot panel, test run, QA report, members, settings General, guide, pricing, release detail, login, notifications).
* `themes/`: six screens (dashboard, bug list, bug detail, AI home, QA report, members) in indigo, teal and coral, each also as one side by side image.
Capture script: `e2e/scripts/capture-prototype-v2.mjs`.

### Checks (details in `design/V2_CHECK_RESULTS.md`)
* About 13,000 pages rendered and scanned with axe (4,860 for indigo, all screens and states, 1440 and 390, light and dark; 2,224 each for teal and coral; compact density; 68 overlay extras): 0 problems.
* Contrast: 208 of 208 pairs pass in each of 6 theme and mode sets (`design/CONTRAST_V2.md`, regenerated again, unchanged; tightest 4.62).
* SCR coverage 77 of 77 (`--final`). Empty states audit 124 of 124 (REQ-163).
* Keyboard: 20 walks and 23 overlay tests pass after six focus fixes. Reduced motion passes on 26 screens and states.
* No rule, pair list, threshold or target size was weakened.

## Decisions D-082 to D-112 (one line each, detail in `docs/DECISIONS.md`)

* D-082 One timestamp format on the wire (BL-041).
* D-083 Free live AI providers: Gemini and an OpenAI compatible one.
* D-084 Dependabot batches, Label in Name, the Microsoft apt flake.
* D-085 Resilient AI providers: retry once, then fall back, record who answered.
* D-086 Local tests always run on the mock AI provider.
* D-087 Live AI defaults from measured results, retry without a second provider.
* D-088 Output token limits per feature, Retry-After honoured.
* D-089 Version 2 requirements register: structure and priorities.
* D-090 Permission keys, custom roles and Viewer chat.
* D-091 Which settings areas are Org Admin only and which QA Lead may use.
* D-092 Plans and limits.
* D-093 What a write tool is for MCP, and API key scopes.
* D-094 Share link defaults.
* D-095 Stored secrets are encrypted with one mechanism.
* D-096 SSO out of scope, two factor design.
* D-097 AI front door rules: chat privacy, proposals, estimates, no auto apply.
* D-098 PDF tooling for reports (WeasyPrint).
* D-099 Integration approach, Jira conflict rules and webhook signing.
* D-100 Free only register, free hosting research and what could cost money.
* D-101 Report, workflow and testing design choices.
* D-102 Domain model for version 2.
* D-103 API inventory for version 2.
* D-104 Screen inventory for version 2.
* D-105 Inconsistencies in the v2 register and how they were resolved.
* D-106 Permission keys added, password policy across orgs, Data and Email placement.
* D-107 The Stage 8 to 11B issue plan.
* D-108 The version 2 prototype foundation (build, themes, tokens, shell).
* D-109 Prototype parts 2 and 3a: AI surfaces and the Workspace settings (members route move).
* D-110 Prototype parts 3b and 4a: Work and Personal settings, notifications, pricing, reports, dashboard.
* D-111 Prototype parts 4b and 4c: testing depth, guidance, integrations, launch screens.
* D-112 Step 5a: first full verification pass and the focus rules for later builders.
* D-113 Owner approval: the ten decisions of this gate (below).

## Known gaps

* `scripts/validate-design-v2.ps1` was not run as one command (over an hour); each part ran on its own and passed.
* Compact density ran in light mode only; the overlay extras for other themes were run once before the last extras were added.
* The webhook delivery drawer's focus return is not measured (now an acceptance item of I-84, D-113).
* Not in the prototype by design: live list filtering, saving narrative text, a print view, the Slack schedule variant, drag and drop of workflow statuses, typed confirmation on API key revoke, a live proposal countdown.
* Screenshots are the default state of each screen only; other states are in the prototype itself.
* Manual NVDA pass (REQ-057) is still pending.

## Decisions of the owner (all decided, recorded as D-113)

1. **Brand theme: indigo (decided).** Recorded only; the lock into `design/reference/approved-v2.html` happens after the PR is merged.
2. **Issue plan size and schedule: decided.** Jira (I-81, I-82) is deferred to a later stage after the demo (BL-066); no pairs are merged. 71 issues, 298 planning hours, about 5 weeks; about one half day to one day earlier than the earlier estimate of about mid January, so still about mid January on its early side (reasoning in `docs/issues/STAGE_PLAN_NOTES.md` section 3). REQ-175, REQ-176, API-336 and API-342 are listed as deferred, not dropped.
3. **D-090: decided.** Ask QA Pilot is read only for Viewers.
4. **D-098: decided.** WeasyPrint; report charts are rendered server side as SVG (added to I-66).
5. **D-109: decided.** Members at `/settings/members`, with a permanent redirect (308) from the version 1 address (added to I-41).
6. **Demo reset time 03:00 UTC: decided.**
7. **Webhook retries: decided.** 7 attempts in all, with the schedule 1 min, 5 min, 30 min, 2 h, 6 h, 12 h after each failure, up to 10 percent jitter, then abandoned (D-099, REQ-178, I-84).
8. **Sample project panel: decided.** On the project overview and on the dashboard of a workspace with no real project, dismissible (prototype, SCR-69, I-70 updated; checks below).
9. **QA Engineer and known flaky (D-111): decided.** QA Engineers may mark and record who did; QA Leads and Org Admins clear (API-323, SCR-71, permission matrix, I-80 and the prototype updated).
10. **Two readings from D-112: decided.** The Ask QA Pilot panel stays non modal on desktop; a measured focus return test for the webhook delivery drawer is an acceptance item of I-84.

Changed prototype screens after the decisions: the dashboard empty state (sample project panel with Dismiss), the sample project offer on the project overview (Dismiss), and Flaky tests (SCR-71). Contrast (208 of 208 in six sets), SCR coverage (77 of 77) and the render and axe check of the changed screens were rerun; see PROGRESS.md for the numbers.

Stage 7 is approved with these decisions. Next: merge the PR, tag `stage-7-approved`, lock indigo into the prototype, and start Stage 8 (I-25).
