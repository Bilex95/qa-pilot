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

Later commits on the branch change documents and the live smoke script (`e2e/scripts/smoke-live-ai.mjs`), not the application. The table above is for the commits it names; the markers for the final head are in the builder report and `bash scripts/gate-report.sh`. Because the script is code, the Newman marker of `97b9f1b` no longer covers the head (D-154 is not built): the owner runs Newman before the push. CI is green on `2b93219`, the last pushed commit (runs 48127149573 and 48127099452); it has not run on the later commits (not pushed). Local gates passed on `7fad14a` (documents only after it): pytest 2582, frontend 4, axe 214, flows 11 (production build), conventions 23, layout pending CI.

**Live AI smoke** (`docs/reviews/LIVE_AI_SMOKE.md`), Gemini `gemini-3.5-flash-lite`:

* First run: 6 of 6 (5 model calls and the local duplicate check), median 3.2 s, slowest 29.8 s (Triage).
* Second run, 8 December 18:29 UTC: 6 of 6, median 4.5 s, slowest 9.8 s; **Ask QA Pilot 3 of 3**: the count and keys of open critical bugs matched the data (22.8 s, one HTTP 503 retried); a requested status change came back as a card and changed nothing, then was declined (2.8 s); an instruction hidden in a bug description that the model read was ignored (4.6 s, no card, nothing changed).

**The 29.8 s Triage call:** one attempt, no fallback reason, answered by Gemini, so neither a 429 nor a retry: a slow reply, 0.24 s under the 30 s provider timeout. Why it was slow cannot be told from what was recorded. The Test case generator's second attempt in that run was a retried 429 or 5xx (which one is not recorded).

**What a person sees when the provider answers 429.** The server waits and retries once on the same provider (Retry-After when sent, else about 1.5 s; `backend/app/modules/ai/infrastructure/chain.py:118-123`), then tries the fallback provider if one is configured. While this runs the screen only shows its thinking state (for Triage "Reading the bug" with Cancel, `frontend/src/modules/ai/components/ai-triage-panel.tsx:98-101`). If every attempt fails, the API answers 200 with `fallback: true` (`application/service.py:192-196`), never a 429:

* Triage: "AI could not produce a suggestion. You can set severity, priority and component yourself." (`ai-triage-panel.tsx:19`, shown at `:103-104`) and a "Suggest again" button.
* Ask QA Pilot: "I could not answer that just now. You can still search the bugs, test runs and releases from the sidebar, and try the question again in a moment." (`domain/chat.py:8-9`, returned at `application/chat.py:115-118`) with links to bugs, releases and test runs (`frontend/src/modules/ai/ask/chat-tab.tsx:54-60`).
* The toasts that quote a 429 (`ai-triage-panel.tsx:63`, `ask/ask-context.tsx:104-109`) are for QA Pilot's own per minute and daily limits, not the provider's.

Tests, all under `backend/app/modules/ai/tests/`: `test_ai_rest_providers.py:168` (a 429 becomes a provider error and leaks nothing), `test_ai_fallback.py:182` (two 429s go to the fallback provider), `test_ai_fallback.py:434` (a lone provider with two 429s ends in the manual fallback with one usage row), `test_ai_triage_api.py:164` and `test_ask_api.py:216` (a provider failure gives the manual answer with a 200; not 429 specifically). **Not covered:** no browser test shows the Triage fallback or the Ask fallback screen (`e2e/scripts/check-ai-flow.mjs:187-190` does it for the Bug Writer only).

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

* **Ask QA Pilot against a real model:** tried once (3 of 3, above), with one model and one injection wording. The automated tests still use the mock provider; the live script is run by hand.
* **A retried provider error is not recorded:** the usage row shows 2 attempts but not whether it was a 429 or a 5xx.
* **No browser test for the Triage and Ask fallback screens.**
* **BL-083 (planned for this stage, not done):** the full layout check still cannot run on the build machine, so the pending CI allowance stays.
* **Newman on the build machine** is blocked for the agent by the permission classifier; the owner runs it.
* **D-154** is not built.
* **BL-085, open, HIGH (owner, 8 December; to be done after the merge, not built now):** there is no overflow check for sideways scrolling tables in general. The layout audit still forgives anything inside a `table-wrap`; only the request log on Settings, AI is asserted. Its main job is that general check for every such table, plus fixes for whatever it finds. **Known probable failure of that check: the AI usage page** (same table as Settings, AI, no long name state, not measured). BL-085 also holds smaller differences on the AI screens; the guide centre is a placeholder.
* **BL-081, BL-082:** small visual differences from the locked pictures on dashboard, sign in side and onboarding screens.
* **BL-080:** the PowerShell gate wrappers have no unit tests.
* **BL-068:** the live replay fixture for the injection corpus is still written by hand.
* **Manual NVDA pass (REQ-057):** still pending, by the owner.
* **Dependabot #29 to #34:** to be merged after this stage, under D-151.

## For the owner

1. Compare the pictures above.
2. Reply "merge" to merge the PR into `main` and tag `stage-8-approved`.

Order after the merge (owner, 8 December): (1) build D-154, (2) BL-085, (3) then start Stage 9. BL-083 stays open and is not in that order. Dependabot #29 to #34 are still to be merged after Stage 8 under D-151.
