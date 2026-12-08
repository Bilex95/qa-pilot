# Stage 8 review: design version 2 and the AI features

Branch `stage/8-design-and-ai`. Written 8 December 2026. Code head checked: `97b9f1b`.

## What was built

| Item | What | Decisions |
|---|---|---|
| I-25 | Secret encryption, free services register, backup and restore | D-115 |
| I-26 | Injection corpus, structured logs, health endpoint, conventions guard | D-116 to D-119 |
| I-27 | Version 2 token file, themes, appearance preferences, density and motion | D-120 to D-124, D-128 |
| I-28 | App shell and shared components in the version 2 style, AI gradient rule | D-126, D-127 |
| I-29, I-30 | Existing screens restyled | D-137, D-144 |
| I-31 | Ask QA Pilot backend: tool loop, limits, privacy | D-130, D-131 |
| I-32 | AI proposals: card, states, confirm under the person's role | D-134 |
| I-33 | Own AI key | D-132 |
| I-34 | AI switches, limits, instructions, tone, data sent, health | D-136 |
| I-35 | Why, inputs used and confidence on every suggestion | D-139 |
| I-36 | Ask QA Pilot panel and proposal cards | D-148, D-149 |
| I-37 | AI home, Settings AI, MCP placeholder, usage log columns | D-150 |
| I-98 | Several tabs share one session refresh | D-142, D-143 |

Added during the stage: typed run results survive leaving the page (D-138), gate markers and layout pending CI (D-141, D-147), dev frontend port (D-146), memory watchdog and no PASS for zero checks (D-152), onboarding picture pairs (D-153).

## Check results

CI run 48120338620 for `97b9f1b`: success, 18 of 18 jobs. Layout, 8 of 8:

```
success  Layout (320, 375, 412 and 430 px)
success  Layout (360 and 390 px)
success  Layout (768 and 1024 px)
success  Layout (1280 and 1440 px)
success  Layout (1920 and 2560 px)
success  Layout (200% zoom)
success  Layout (dark mode, 390 and 1440 px)
success  Layout (teal compact, 390 and 1440 px)
```

| Local gate | Result | Commit |
|---|---|---|
| pytest | pass, 2582 | `d61c095` |
| Newman (run by the owner) | pass, 783, reseed ran | `97b9f1b` |
| frontend | pass, 4 | `d61c095` |
| axe | pass, 214 | `d61c095` |
| flows (production build) | pass, 11 | `d61c095` |
| conventions | pass, 23 (checked 23, skipped 189 of 212) | `d61c095` |
| layout | not run in full locally, judged by CI (D-147) | `d61c095` |

Commits after `d61c095` up to `97b9f1b` change documentation only.

**Live AI smoke** (`docs/reviews/LIVE_AI_SMOKE.md`, section Stage 8), on `97b9f1b` with Gemini `gemini-3.5-flash-lite`: 6 of 6 pass (5 model calls and the local duplicate check), median 3.2 s, slowest 29.8 s (Triage), the Test case generator needed 2 attempts. Ask QA Pilot was not part of it.

## Pictures to compare

* Restyled screens: `design/review-i28/`, `design/review-i29/`, `design/review-i30/` (includes the auth glow change and, from BL-082, organization setup and accept invitation).
* Explanations: `design/review-i35/`.
* Ask panel: `e2e/parity/stage5/i36/`.
* AI home and settings: `e2e/parity/stage5/i37/` (29 pictures).

## Owner decisions during the stage

* **D-150 accepted (8 December):** the per feature limit fields meet the Stage 8 brief ("per feature switches and daily limits"), so the prototype was incomplete there.
* **D-149:** the button name "Ask QA Pilot Ctrl K" meets REQ-075 and WCAG 2.5.3 Label in Name.
* **D-151:** small Dependabot PRs may be merged without asking. Merged so far: #35 (minimatch) and #36 (cross-spawn, three alerts). No open alerts after #36.
* **D-154:** approved with conditions, not yet built.

## Rule text added to the instruction files (D-147)

In `CLAUDE.md`, `.claude/agents/issue-builder.md` and the skills `qa-pilot-gates` and `qa-pilot-ui-checks`:

> Layout only may be pushed as pending CI (`bash scripts/gate-marker.sh pending layout`, D-147); the issue is NOT done until `bash scripts/ci-layout-status.sh <head>` passes and its job lines are quoted; red means fix and repeat.

In `.claude/agents/issue-builder.md` and `qa-pilot-gates`:

> Memory: one threshold, 1.5 GB free (owner, 7 Dec 2026, BL-083). Do not start a heavy job below it; stop a running one that drops below it, record it in BL-083 and report it. One heavy job at a time.

## What went wrong, and what closed it

* The local axe gate passed what CI failed, because installed test packages lagged the lock file. The browser checks now refuse that (D-149).
* The layout check printed PASS after checking nothing. It now fails (D-152).
* The layout check ignored overflow inside a sideways scrolling table. The AI request log now has its own assertion; other tables are still not covered (BL-085).
* A builder stalled for about six hours after its job had finished, with no alert.

## Known gaps

* **Ask QA Pilot has never been tried against a real model.** Its tests use the mock provider and the smoke script does not call it.
* **BL-083 (planned for this stage, not done):** the full layout check still cannot run on the build machine, so the pending CI allowance stays.
* **Newman on the build machine** is blocked for the agent by the permission classifier; the owner runs it.
* **D-154** is not built.
* **BL-085:** smaller differences on the AI screens; the guide centre is a placeholder.
* **BL-081, BL-082:** small visual differences from the locked pictures on dashboard, sign in side and onboarding screens.
* **BL-080:** the PowerShell gate wrappers have no unit tests.
* **BL-068:** the live replay fixture for the injection corpus is still written by hand.
* **Manual NVDA pass (REQ-057):** still pending, by the owner.
* **Dependabot #29 to #34:** to be merged after this stage, under D-151.

## For the owner

1. Compare the pictures above.
2. Reply "merge" to merge the PR into `main` and tag `stage-8-approved`.

Recommended order afterwards: build D-154, then BL-083, then Dependabot #29 to #34.
