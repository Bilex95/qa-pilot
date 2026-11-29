# I-59 Stage 10: Screenshot annotation editor: arrow, box, text and blur on bugs and comments

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

Uploading or pasting an image opens an editor with arrow, box, text and blur tools; saving stores a flattened annotated image, keeps the original restricted, and blur permanently removes private data (REQ-157, REQ-158).

Requirements closed by this issue (2): REQ-157, REQ-158

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-157 | Screenshots can be uploaded and annotated on bugs and comments. | Must | E2E, API, AXE | feature |
| REQ-158 | Blur permanently removes private data. | Must | UNIT, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-157:** Uploading or pasting an image opens an editor with arrow, box, text and blur tools and undo; Save stores the annotated image as an attachment and keeps the original; works on bugs, comments and exploratory notes; keyboard operable (tools in a labelled toolbar, arrow keys move the selected shape); limits and sniffing follow NFR-SEC-06 and D-009; roles follow `attachment.upload`.
* **REQ-158:** The exported annotated image is flattened so blurred regions cannot be recovered (pixelation strong enough that a test comparing region pixels to the original shows no match); the original is visible only to the uploader, QA Lead and Org Admin and can be deleted; a test confirms the public report and the share link serve only the flattened copy.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-009

## Scope and exclusions

* API-308 (attachments on comments), API-310 (annotate: flattened image content sniffed and re encoded, plus the shapes JSON), API-311, API-312 (delete the original, the flattened copy stays), API-313; API-074 and API-076 changes: `kind` and `visibility`.
* Blur is a strong pixelation applied on a canvas and flattened on export; a test compares region pixels with the original and finds no match (REQ-158); the original is visible only to the uploader, QA Lead and Org Admin.
* Editor (SCR-65): arrow keys move the selected shape, tools in a labelled toolbar, undo, a warning that blur is permanent, cancel confirm; at 390 px full screen with the toolbar scrolling in its own row and pinch zoom allowed.
* Works on bugs, comments and (from I-60) exploratory notes; limits and sniffing follow NFR-SEC-06 and D-009.

## Module ownership and dependencies

* Backend: `backend/app/modules/bugs` (attachment service: annotated copy, restricted original, comment attachments), image re encoding with a pinned library
* Frontend: `frontend/src/modules/bugs/annotation` (canvas editor with a labelled toolbar), upload and paste hooks on bug detail, comments
* E2E and scripts: `postman/fixtures/` (PNG, JPEG, a flattening sample), `e2e/scripts/check-annotation-flow.mjs`, `capture-annotation-parity.mjs`
* Depends on: the Stage 9 review gate only
* Migration: `v2_attachment_annotation` (Attachment kind, parent, visibility; Annotation shapes)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-308 | POST | `{O}/comments/{comment_id}/attachments` | `attachment.upload` (as v1) | T, upload fixtures |
| API-310 | POST | `{O}/attachments/{attachment_id}/annotate` | `attachment.annotate` (OA, QL, QE, DEV) | T, +seed:image fixture, blurred region pixels do not match the original |
| API-311 | GET | `{O}/attachments/{attachment_id}/annotation` | `attachment.download` (as v1; the original only for the uploader, QL, OA) | T |
| API-312 | DELETE | `{O}/attachments/{attachment_id}/original` | `attachment.delete` (as v1) | T |
| API-313 | GET | `{O}/comments/{comment_id}/attachments` | `bug.read` (all) | T |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-65 | Annotation editor | opens from an upload or paste on SCR-10, comments and SCR-64 (and from a capture draft) | OA, QL, QE, DEV (`attachment.annotate`) | default (labelled toolbar: arrow, box, text, blur, undo), shape selected (arrow keys move it), blur applied (preview warns it is permanent), saving (loading), saved, error (size or type), cancel confirm | ``annotation-editor`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``annotation-editor``.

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
* Pixel comparison test for blur; originals hidden from DEV and VW; public report serves only flattened copies (finished in I-67); keyboard only annotation flow.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline plus `image_fixtures`
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Canvas editing is the hardest UI of the stage; keep the toolset to the four tools and keep the accessibility tree check on the toolbar from the start.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-59 (Screenshot annotation editor: arrow, box, text and blur on bugs and comments). Issue file: docs/issues/I-59-screenshot-annotation-editor-arrow-box-text-and-bl.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-009 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-157, REQ-158; API-308, API-310, API-311, API-312, API-313; SCR-65.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
