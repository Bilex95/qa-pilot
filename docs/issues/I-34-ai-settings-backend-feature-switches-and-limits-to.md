# I-34 Stage 8: AI settings backend: feature switches and limits, tone and language, instructions, data sent, health

**Stage:** 8 | **Size:** L (large, about half a day) | **Batch:** 8.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned

## Goal and requirement IDs

Give Org Admins control over each AI feature and make the AI explain itself operationally: per feature switches and daily limits, tone and output language, standing workspace and personal instructions, a generated table of the data sent to the model, and provider health that tells admins about a bad key or a retired model (BL-047).

Requirements closed by this issue (4): REQ-082, REQ-093, REQ-094, REQ-095

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-082 | Instructions tab: standing instructions that shape tone, language and focus of answers. | Should | API, E2E | feature |
| REQ-093 | Per feature switches and daily limits. | Must | API, E2E | feature |
| REQ-094 | Usage log shows which provider answered, and Org Admins see a provider health banner. | Must | API, E2E | feature |
| REQ-095 | AI settings show the data sent to the model and let admins set tone and language. | Should | UNIT, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-082:** A workspace instruction (Org Admin, QA Lead) and a personal instruction (any role that may use AI) up to 1,000 characters each are saved and added to the system context as data under the same guardrails; they can never widen permissions or disable confirmation; each is shown with who set it; changes are audited.
* **REQ-093:** Each AI feature (Bug Writer, Explain log, Triage, Duplicates, Test cases, Release summary, Ask, Reports) has an on or off switch and an optional daily limit; the existing org switch and limit stay; a feature switched off returns 403 `ai_disabled` and its buttons are hidden; limits are enforced per org per day, with the reset time in the message.
* **REQ-094:** The AI usage screen gets columns provider, attempts and fallback reason from API-147; a banner appears in Settings, AI and on the AI home for Org Admins when the last calls hit a permanent error (bad key, retired model) or fell back; the banner names the provider and the fix and clears after a successful call; Test connection result is linked.
* **REQ-095:** A read only table per feature lists the fields sent (generated from the same constants as AI_SPEC so they cannot drift); tone (concise, neutral, friendly) and output language (English first, other languages allowed by the model) are saved per workspace and added as instructions under the guardrails.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-018, D-027, D-097, D-085, BL-047

## Scope and exclusions

* API-248, API-249: org switch and limit (kept), per feature on and off and optional daily limit for Bug Writer, Explain log, Triage, Duplicates, Test cases, Release summary, Ask, Reports; a switched off feature returns 403 `ai_disabled`; limits per org per day with `reset_at` in the 429 message.
* Instructions (REQ-082): workspace instruction (OA, QL) and personal instruction (OA, QL, QE, DEV), 1,000 characters each, API-245 to API-247; added to the system context as data under the same guardrails, can never widen permissions or disable confirmation; shown with who set them; audited.
* Tone (concise, neutral, friendly) and output language saved per workspace and added as instructions (REQ-095); API-254 returns the data sent per feature, generated from the same constants as the prompt builders, with a test that compares it with the real builders.
* Health (REQ-094): API-255 and the `health` block on API-146 and API-147 (provider, attempts, fallback reason, last permanent error, fix text); clears after a successful call.
* Wire the per feature switches into the v1 features (API-140 to API-145 respect them) and into chat and proposals.

* Not in this issue: The screens (I-37) and the Setup tab (I-36).

## Module ownership and dependencies

* Backend: `backend/app/modules/ai` (application, api, schemas), `backend/app/modules/ai/domain/constants` (data sent table generated from the same constants as the prompt builders)
* Frontend: none
* E2E and scripts: `postman/build_collection.py`
* Depends on: [I-31](I-31-ask-qa-pilot-backend-chat-endpoint-and-read-tools.md) Ask QA Pilot backend: chat endpoint and read tools, [I-33](I-33-bring-your-own-ai-key-provider-per-workspace-test.md) Bring your own AI key: provider per workspace, test connection, no cross fallback
* Migration: `v2_ai_feature_settings` (AiFeatureSetting, UserAiInstruction, AiDailyCounter; WorkspaceAiSettings fields workspace_instruction, tone, output_language)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-245 | GET | `{O}/ai/instructions` | `ai.instructions.personal` (OA, QL, QE, DEV); workspace part also `ai.instructions.workspace` | T |
| API-246 | PUT | `{O}/ai/instructions/workspace` | `ai.instructions.workspace` (OA, QL) | T, +inj |
| API-247 | PUT | `{O}/ai/instructions/personal` | `ai.instructions.personal` (OA, QL, QE, DEV) | T, +inj |
| API-248 | GET | `{O}/ai/settings` | `ai.configure` (OA) | T |
| API-249 | PATCH | `{O}/ai/settings` | `ai.configure` (OA) | T |
| API-254 | GET | `{O}/ai/data-sent` | `ai.configure` (OA); QL reads through `ai.setup.read` | T, a test compares it with the real prompt builders |
| API-255 | GET | `{O}/ai/health` | `ai.configure` (OA) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* Every new write is audited (REQ-216) with the events of `DOMAIN_MODEL.md` version 2 section 12; secrets never appear in responses, logs, audit events, errors or exports (canary tests where the endpoint obligations say `+canary`).
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.
* Risk: The limit counter must be atomic per org and day (AiDailyCounter) to avoid overshoot under parallel calls.

## Tests

* pytest: the `T` set for every endpoint above, plus the extras named in the obligations column; unit tests for the rules in the scope.
* Newman: edit `postman/build_collection.py`, run `python postman/build_collection.py`, run Newman on the seeded stack (reseed first); a request for each endpoint with happy, invalid, unauthorized, forbidden and cross tenant cases.
* OpenAPI regenerated with `scripts/api-types`; the CI contract job is green.
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Each feature switch off returns 403 and the same call works when on; daily limit enforced and reset time shown; instructions cannot change tool permissions (injection cases).
* Health: a retired model response sets the banner state; a later success clears it.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The limit counter must be atomic per org and day (AiDailyCounter) to avoid overshoot under parallel calls.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-34 (AI settings backend: feature switches and limits, tone and language, instructions, data sent, health). Issue file: docs/issues/I-34-ai-settings-backend-feature-switches-and-limits-to.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-018, D-027, D-097, D-085, BL-047 (Grep docs/DECISIONS.md, read only that range).
Closes: 82,93,94,95; API 245-249,254,255.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
