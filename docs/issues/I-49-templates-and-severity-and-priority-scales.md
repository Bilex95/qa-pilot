# I-49 Stage 9: Templates and severity and priority scales

**Stage:** 9 | **Size:** M (medium, about 3 hours) | **Batch:** 9.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/9-settings` | **Status:** Planned

## Goal and requirement IDs

QA Leads manage bug and case templates that prefill forms and feed the AI Bug Writer, and rename and recolour the four severity and priority levels without changing their count or order (REQ-117, REQ-118).

Requirements closed by this issue (2): REQ-117, REQ-118

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-117 | Bug and test case templates. | Should | API, E2E | feature |
| REQ-118 | Severity and priority scales can be renamed and recoloured. | Could | API, E2E | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-117:** A template holds default title pattern, description, steps, severity, labels and custom field values; QA Lead and Org Admin manage them; picking a template on New bug or New case prefills the form; the AI Bug Writer receives the template headings as the target structure; one default template per entity per project.
* **REQ-118:** The four levels stay fixed in count and order (so SLAs, reports and the AI mapping keep working); the label and a colour token from the vivid palette can be changed; the text label always shows; contrast is checked on save (422 when a chosen token fails AA).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-030, D-054

## Scope and exclusions

* API-203 to API-206 (templates, one default per entity per project, 409 `default_exists`); picking a template prefills the form; the AI Bug Writer receives the template headings as the target structure.
* API-207, API-208 scales: four fixed keys, label and a colour token from the vivid palette, 422 when the token fails AA, the text label always shows.

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs`, `backend/app/modules/testing` (template apply), `backend/app/modules/orgs` (scale service with contrast check)
* Frontend: `frontend/src/modules/settings/fields` (Templates and Scales tabs), New bug and New case template picker, severity badge reads the scale
* E2E and scripts: `e2e/scripts/check-fields-flow.mjs`
* Depends on: [I-48](I-48-custom-fields-on-bugs-and-test-cases.md) Custom fields on bugs and test cases
* Migration: `v2_templates_scales` (Template, ScaleLevel with the four fixed levels backfilled)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-203 | GET | `{O}/templates` | `org.read` (all) | T |
| API-204 | POST | `{O}/templates` | `settings.fields.manage` (OA, QL) | T |
| API-205 | PATCH | `{O}/templates/{template_id}` | `settings.fields.manage` (OA, QL) | T |
| API-206 | DELETE | `{O}/templates/{template_id}` | `settings.fields.manage` (OA, QL) | T |
| API-207 | GET | `{O}/scales` | `org.read` (all) | T |
| API-208 | PUT | `{O}/scales/{scale}` | `settings.fields.manage` (OA, QL) | T, contrast check |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* Every new write is audited (REQ-216) with the events of `DOMAIN_MODEL.md` version 2 section 12; secrets never appear in responses, logs, audit events, errors or exports (canary tests where the endpoint obligations say `+canary`).
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest: the `T` set for every endpoint above, plus the extras named in the obligations column; unit tests for the rules in the scope.
* Newman: edit `postman/build_collection.py`, run `python postman/build_collection.py`, run Newman on the seeded stack (reseed first); a request for each endpoint with happy, invalid, unauthorized, forbidden and cross tenant cases.
* OpenAPI regenerated with `scripts/api-types`; the CI contract job is green.
* Playwright: a flow script for the screens (`e2e/scripts/check-<area>-flow.mjs`) that signs in as the roles that may and may not use them, and is added to the CI flow jobs.
* Layout: every screen, popup and state above is added to `e2e/scripts/check-app-layout.mjs` (nine widths, light and dark, default theme; popups opened by an explicit step with focus trap and Esc asserted).
* axe: zero serious or critical findings on every new screen in `check-app-axe.mjs`; the accessibility tree check (`check-a11y-tree.mjs`) lists the new screens.
* Contrast failure rejected; renamed level shows in board, list, detail and report; template prefill; AI Bug Writer prompt contains the headings (prompt assertion).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* A custom label must never be sent to the model as an instruction; it goes in as data (injection corpus case).

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/9-settings`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-49 (Templates and severity and priority scales). Issue file: docs/issues/I-49-templates-and-severity-and-priority-scales.md. Branch stage/9-settings.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-030, D-054 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-117, REQ-118; API-203, API-204, API-205, API-206, API-207, API-208.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/9-settings.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
