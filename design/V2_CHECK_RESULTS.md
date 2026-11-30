# Version 2 prototype: first full verification pass (Stage 7 step 5a)

Date: 2026-11-30. Build: `design/reference/approved-v2.html` (1029 KB). Machine: Windows host, no Docker, one browser and one page at a time.

## Result in one paragraph

Every registered screen (70) in every state and every role the prototype lists for it was rendered and scanned in four combinations (indigo, comfortable density; 1440 and 390 px; light and dark): 1215 page states each, 4860 pages, with no console error, no horizontal scroll, exactly one h1, no label in name mismatch, no target below the size rules, a visible focus indicator and no serious or critical axe violation. The same held for teal and coral, for compact density and for the overlays. The keyboard walk found real focus problems (listed below), all fixed in `actions-core.js` and `app.js`; nothing else needed a fix. No rule, pair list, threshold or target size was changed.

## Runs

"Pages" means page states rendered and scanned with axe (one page per state, role, mode and width). All runs: `node scripts/check-prototype-v2.mjs` from `e2e/`, with `--all`.

| Step | Combination | Screens and states | Pages | Result |
| --- | --- | --- | --- | --- |
| 1 | `build_prototype_v2.py --check`, `check_contrast_v2.py`, `check_scr_coverage_v2.py --final` | build, 208 pairs x 6, 77 SCR | n/a | up to date, 208 of 208 in all 6 theme and mode sets, coverage OK |
| 2 | indigo, comfortable, 1440, light | all 70 screens, 1215 states, in 12 groups of `--only` | 1215 | 0 problems |
| 2 | indigo, comfortable, 1440, dark | same | 1215 | 0 problems |
| 2 | indigo, comfortable, 390, light | same | 1215 | 0 problems |
| 2 | indigo, comfortable, 390, dark | same | 1215 | 0 problems |
| 3 | teal, 1440 and 390, light and dark | the 26 requested screens, 556 states | 2224 | 0 problems |
| 3 | coral, 1440 and 390, light and dark | same | 2224 | 0 problems |
| 3 | indigo compact, 1440, light | same 556 states | 556 | 0 problems |
| 3 | indigo compact, 390, light | same 556 states | 556 | 0 problems |
| 4 | overlay extras (preview menu, AI panel, notifications, account and org menus, nav drawer, delete and new project dialogs, toast success and error, shortcuts dialog, audit drawer, webhook drawer, tour step, notification popover, settings subnav), 1440 and 390, light and dark | 17 overlays | 68 (90 before the extras were added) | 0 problems |
| 5 | keyboard walk, 1440 and 390 | 10 key screens (11 pages, runner counts twice), 23 overlays | 20 walks, 23 overlay tests | passed after the fixes |
| 6 | reduced motion: media query, Preview switch, both; 1440 and 390 | 26 screens and states | 156 | passed; the control run (full motion) fails as it must |
| 7 | regression after the fixes: indigo 1440 light and 390 dark, every screen and state | 1215 states each | 2430 | 0 problems |
| 7 | regression, all five roles, 1440 light | dashboard, bug list, bug detail, board, settings | 155 | 0 problems |
| 7 | `audit-empty-states-v2.mjs` | candidate states for Org Admin and Viewer | 342 | 124 boxes found, 124 with a sentence and a next step, 0 failing |
| 7 | contrast and coverage again, `build --check` | | | all pass, unchanged |

Total pages rendered and scanned with axe in the final form of the prototype or in a form that differs only in the focus code: about 13,000.

The 26 screens of step 3 are: dashboard, bug list, bug detail (with the AI panel states), New bug, board, release detail, AI home, Ask QA Pilot, settings shell, General, Members, Roles, Security, AI settings, QA reports list and QA report view (all 50 states), public report, pricing, guide article, tour, annotation editor, notification inbox, notification popover, flaky tests, login and the two factor sign in step.

The groups of step 2 (together every screen): settings-import, webhooks, webhook-log, bug-new, test-case-editor | ask-panel, settings-ai, settings-general, settings-data, settings-email | settings-audit, settings-plan, settings-workflow, settings-fields, settings-quality, integrations, api-keys, settings-profile | members, roles, settings-security, mfa-setup | notif-bell, report-versions, report-schedules, org-setup, integration-detail, milestones, flaky | dashboard, projects, project-overview, bug-list, bug-detail, board, test-suites, test-runs, releases, release-detail, reports | test-run, settings, ai-usage, test-plans, exploratory | guide, ai-home, login-mfa, notifications, pricing-app, denied, my-work, requirements | qa-reports, qa-report | test-plan, exploratory-session, annotation-editor | guide-article, tour, api-docs, login, register, invite, not-found, pricing, public-report, demo, restore-workspace, ext-popup.

## Problems found and how they were fixed

Render and axe checks: no problem of any kind in 13,000 pages (console errors 0, horizontal scroll 0, h1 count 0, label in name 0, target size 0, focus indicator 0, axe serious or critical 0).

Keyboard walk (found by the new `check-keyboard-v2.mjs`; fixed in the prototype):

| Kind | Where | Fix |
| --- | --- | --- |
| Focus not returned after Escape or close | preview menu, organisation menu, account menu, notifications popover, delete dialog, new project dialog | `openMenu` and `openModal` remember the opener, `closeMenus` and `closeModal` restore focus (`actions-core.js`) |
| Dialog with no field never took focus, so Tab was not trapped | delete dialog | `openModal` falls back to the first button (Cancel) |
| Dialogs that are states of a screen took no focus, did not trap and did not return focus | waitlist, role editor and the other settings dialogs | `manageDialogFocus` in `render()` (`app.js`): focus in on open, remembered opener (button or link) gets it back on close |
| Navigation drawer at 390 took no focus, did not trap | nav drawer | focus moves in, Tab wraps, Escape and the scrim return focus to the menu button |
| Ask QA Pilot panel at 390 covers the page but did not trap | AI panel | Tab wraps inside it below 1024 px |
| Audit details drawer (aria-modal) did not trap or return focus | audit log | Tab trap, focus in, focus returns to the View link (closes item 1 of decision 46) |

Faults of the new check script itself, fixed in the script (not weakened): the candidate list needed the selector passed in, controls inside a closed `details` are not focusable and must not count, a modal dialog or a covering panel limits the walk to its own controls, and three selectors for opening dialogs were wrong.

## Not run, or run in a reduced form

* `scripts/validate-design-v2.ps1` was not run as one command: its render step alone is about 4860 pages (over an hour at this machine's speed, 0.4 to 1 page a second) and would exceed any single call limit. Each of its parts was run separately and passed (build check, contrast, coverage, the render check in every combination, and the keyboard and reduced motion checks, which I added to it).
* Compact density was run in light mode only (the target rules do not depend on the mode). Teal and coral were run in the full 26 screen set, all states, both widths and both modes.
* The overlay extras of the stock script that run the other themes and compact density were not repeated in the final form (they ran once, 90 pages, before the new extras were added).
* The walk of the webhook delivery drawer opens it by address, so its focus return after Escape is not measured.
* Teal `qa-report` was rerun in two halves after a first call was lost; the numbers above are from the completed runs.
* The runs were chained in background shells, one browser at a time, because a call over 180 seconds is moved to the background by the tool; no two browsers ran together.

## Final numbers

* Pages checked per combination (step 2, indigo, comfortable): 1215 each at 1440 light, 1440 dark, 390 light, 390 dark.
* Contrast: 208 pairs in each of 6 theme and mode sets, all pass; tightest margin 4.62 (AI gradient text on sunken, light) and 4.83 (on danger, dark).
* SCR coverage: 77 of 77, nothing pending, nothing unmapped, `ext-popup` and `pricing-app` explained.
* Empty states audit (REQ-163): 124 of 124 boxes have a sentence and a next step.
* Keyboard: 20 walks (10 screens at 2 widths): every interactive element reached by Tab, at most 4 backward jumps in the order, focus visible at every stop; 23 overlay tests (focus in, trap for modal ones, Escape closes, focus returns) all pass.
* Reduced motion: 0 animations or transitions over 1 ms, 0 running animations, on 26 screens and states in 3 variants at 2 widths; the page still works (AI panel, menu, dialog, nav drawer open and close).

## Rerun after the owner's decisions (D-113, 30 Nov 2026)

Changed prototype screens: dashboard (the empty state shows the sample project panel with a Dismiss button), project overview (the offer has Dismiss), Flaky tests (SCR-71, "Marked flaky by <name>" and a Clear button for QA Lead and Org Admin only).

* Build check: up to date. Contrast: 208 of 208 in each of 6 sets, unchanged. SCR coverage: 77 of 77 (`--final`).
* Render and axe: 640 pages, 640 axe scans, 0 problems (`check-prototype-v2.mjs --only=dashboard,flaky,project-overview --skip-extras --roles=all`; the script scanned all roles for the changed screens).
* Keyboard (`check-keyboard-v2.mjs --only=dashboard`): the empty dashboard walk reaches every control (33 of 33 at 1440, 11 of 11 at 390), and a new test dismisses the panel with Enter on the 44 px button, confirms the panel is gone and focus is on the first action of the empty dashboard inside the main area, at both widths.
* Empty states audit on the three screens: 4 boxes, 4 with a sentence and a next step, 0 failing.
* Screenshot regenerated for the changed default state: `design/screenshots-v2/all-1440-light/flaky.png`. The dashboard empty state is not part of the screenshot set.
* Nothing was weakened: no rule, pair list, threshold or target size changed.

## Open conflicts for the owner

None with a rule. Both readings below were confirmed by the owner (D-113); the second is now an acceptance item of I-84. Two readings to confirm (recorded as decisions 115 and 116 in `V2_DESIGN_NOTES.md`):

1. The Ask QA Pilot panel is a non modal side panel at desktop widths (`aria-modal="false"`, the page stays usable beside it), so Tab can leave it. Below 1024 px it covers the page and traps focus. If the owner wants a trap at every width, the desktop panel would also have to hide or inert the page behind it, which changes its design.
2. The webhook delivery drawer's own focus return is not part of the generic return and is not measured; decision 113 already lists it as left for later.
