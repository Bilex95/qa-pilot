# I-35 Stage 8: Explainable AI: why, inputs used and confidence on every suggestion

**Stage:** 8 | **Size:** M (medium, about 3 hours) | **Batch:** 8.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Done (2 Dec 2026, D-139; review section at the end)

## Goal and requirement IDs

Make every AI suggestion say why it was made, what it looked at and how sure it is, in one component used by the five v1 features, chat answers, proposal cards and later report drafts.

Requirements closed by this issue (1): REQ-085

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-085 | Every AI suggestion shows a short why, what it looked at and a confidence level. | Must | UNIT, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-085:** The suggestion schema gains `why` (at most 240 characters), `inputs_used` (record references or field names, never raw private text) and `confidence` (`low`, `medium`, `high`) validated by Pydantic; all five v1 features, chat answers, proposal cards and report drafts show them in one component; where the model gives none, the server derives `inputs_used` and sets `confidence` to `low`; confidence is shown with text, not colour alone.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-018, D-097

## Scope and exclusions

* Add `why` (at most 240 characters), `inputs_used` (record references or field names, never raw private text) and `confidence` (`low`, `medium`, `high`) to the suggestion schemas of API-140 to API-145, API-236 and the proposal payloads; validated by Pydantic; when the model gives none the server derives `inputs_used` and sets `confidence` to `low`.
* Update the prompts so the model returns the three fields; the mock provider returns deterministic values; invalid output falls back as today.
* One frontend component showing the three fields with confidence as text (not colour alone), used by the Bug Writer, Explain log, Triage, Duplicate warning, Test case generator and Release summary panels.

* Not in this issue: Report drafts (I-65) reuse the component later.

## Module ownership and dependencies

* Backend: `backend/app/modules/ai/schemas` (suggestion base schema), each v1 feature in `application`, `domain/rules.py` (derivation of `inputs_used` and default `low` confidence)
* Frontend: `frontend/src/modules/ai` (one `AiExplanation` component), the five v1 AI panels
* E2E and scripts: `e2e/scripts/check-ai-flow.mjs`, `capture-ai-parity.mjs`
* Depends on: [I-28](I-28-app-shell-and-shared-components-in-the-v2-style-se.md) App shell and shared components in the v2 style, severity scale, AI gradient rule, [I-31](I-31-ask-qa-pilot-backend-chat-endpoint-and-read-tools.md) Ask QA Pilot backend: chat endpoint and read tools, [I-32](I-32-ai-proposals-confirm-cards-ai-assisted-audit-and-a.md) AI proposals: confirm cards, AI assisted audit and activity marks
* Migration: `v2_ai_usage_confidence` (AiUsage.confidence only; why and inputs used are returned, not stored)

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Unit: schema validation, derivation fallback, length cap. Existing AI flows extended to assert the component; layout states for the component at the nine widths.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Models may put private text in `why`; cap length and strip record bodies in the derivation, add a corpus case.

## Notes and assumptions

* No new endpoint id: the change list of API_INVENTORY section 5 (API-140 to API-145) is the contract.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (2 Dec 2026, D-139)

| Acceptance (REQ-085) | Evidence |
|---|---|
| `why` at most 240 characters, `inputs_used` references only, `confidence` low, medium, high, validated by Pydantic | `test_ai_explain_rules.py` (cut, default, echo drop, inputs filter, confidence fallback), `test_ai_explain_api.py` (all five features on the mock, a scripted model that gives none, long, invented and quoted values, an unknown confidence goes to the fallback), `test_ask_api.py::test_the_why_of_an_answer_is_cut_dropped_when_it_quotes_and_its_level_is_kept` |
| Where the model gives none the server derives `inputs_used` and sets `low` | `test_a_model_that_gives_none_gets_derived_inputs_and_low_confidence`, `test_a_provider_failure_still_explains_itself_with_low_confidence`; the level is on the usage row (`ai_usage.confidence`, migration 0021, round trip) |
| Never raw private text | injection corpus: `test_the_injection_corpus_never_comes_back_through_the_why` (every corpus string of 30 characters or more, as notes, why and input name) |
| One component in the five v1 panels, chat answers and proposal cards | `AiExplanation` in the Bug Writer, Explain log, Triage, Duplicate warning, Test case generator and Release summary panels; chat and cards get it in I-36 (their API fields already existed and are checked); the AI flow asserts it in five panels, keyboard open and 44 px summary |
| Confidence as text, not colour alone | the meter has the word next to three segments; axe 86 scans clean, including the open explanation in both modes at 1440 and 390 |

* Checks: ruff and mypy clean (200 files), pytest 2548 passed and 2 skipped (CI style), Newman 778 requests and 1368 assertions, frontend lint, typecheck and build pass, AI flow and axe on the production build (`scripts/prod-flows.ps1`), conventions checked 22, skipped 190 of 212 (no endpoint added). The layout states ('what it looked at' open, the longest explanation: a 240 character why with an unbroken word and 20 inputs of 60 characters) run in CI.
* Screenshots: before and after pairs in `design/review-i35/{before,after}-{light,dark}-{1440,390}/` (triage, bug-writer, release-summary; 12 pairs). Before is the same screen with the explanation hidden by one style rule; no locked baseline or parity screenshot was replaced.
* Not in this issue: the test case generator has no flow assertion of the component (BL-078; layout and axe cover the shared component), report drafts (I-65), chat and proposal card UI (I-36).

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-35 (Explainable AI: why, inputs used and confidence on every suggestion). Issue file: docs/issues/I-35-explainable-ai-why-inputs-used-and-confidence-on-e.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-018, D-097 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-085.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
