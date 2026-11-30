# I-67 Stage 10: Report share links and the public shared report

**Stage:** 10 | **Size:** L (large, about half a day) | **Batch:** 10.5 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/10-reporting-and-guidance` | **Status:** Planned

## Goal and requirement IDs

QA Leads create expiring, revocable share links for an approved version, and anyone with the link reads only that report without signing in (REQ-139, REQ-140, REQ-209).

Requirements closed by this issue (3): REQ-139, REQ-140, REQ-209

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-139 | A report has a share link with expiry that can be revoked. | Must | API, E2E | feature |
| REQ-140 | A shared report is readable without signing in and shows only that report. | Must | API, E2E | feature |
| REQ-209 | Share links, API keys and MCP keys are random, hashed and scoped. | Must | UNIT, API | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-139:** QA Lead and Org Admin create a link for an approved version with expiry 1, 7 (default), 30 days or a chosen date up to 90 days (D-094); the link carries a random token of at least 32 bytes stored only as a hash and shown once; revoke ends it at once; the list shows created, expiry, views and revoked state; expired, revoked or unknown tokens return 410 `share_link_invalid` with no detail; audited.
* **REQ-140:** `GET /public/reports/{token}` and its page need no account, return only the approved version's content and attached images of that report, expose no org, user email, internal id, other report, comment or API; the page sends `noindex` and `no-referrer` and `Cache-Control: no-store`; requests are rate limited per IP (429); bug titles can be hidden by an "anonymise issue titles" toggle; tests prove another token, another org's id and a revoked link return nothing.
* **REQ-209:** Tokens are at least 32 random bytes, shown once, stored as hashes (constant time compare), carry a short public prefix for lookup and display, have expiry or revoke, and are never in logs (the access log redacts the token path segment and `Authorization` header); a test greps logs after a run.

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-094, D-098

## Scope and exclusions

* API-268 to API-270: create (expiry 1, 7 default, 30 days or a date up to 90; token of 32 random bytes shown once and stored as a hash with constant time compare; anonymise titles toggle), list (no token), revoke (immediate).
* API-271 and API-272 public: the approved version's content and flattened images only, no org, email, internal id, comments or other report; expired, revoked and unknown look identical (410 `share_link_invalid`); `noindex`, `no-referrer`, `no-store`; rate limit per IP; p95 200 ms.
* Share links dialog (SCR-55) and the public page (SCR-57: reading column, print view, expired state).
* REQ-209 across tokens: a test greps the access log and application log after a run for any token or `Authorization` value; the same helper covers API keys later (I-73).

## Module ownership and dependencies

* Backend: `backend/app/modules/qareports` (share links), a public router outside `{O}`, access log redaction of the token segment
* Frontend: `frontend/src/modules/qareports` (share dialog SCR-55), `frontend/src/app/r/[token]` (public page SCR-57, no app navigation)
* E2E and scripts: `e2e/scripts/check-public-report.mjs` (signed out, headers, no internal ids), `capture-public-report-parity.mjs`
* Depends on: [I-65](I-65-written-qa-report-ai-draft-with-number-check-editi.md) Written QA report: AI draft with number check, editing, approval and versions, [I-59](I-59-screenshot-annotation-editor-arrow-box-text-and-bl.md) Screenshot annotation editor: arrow, box, text and blur on bugs and comments
* Migration: `v2_share_links` (ShareLink with token hash, prefix, version, expiry, views, revoked_at)

## API contract

Copied from `docs/requirements/API_INVENTORY.md` version 2 (`{O}` = `/api/v1/orgs/{org_id}`). Request, response and error columns are in the inventory section named by the id; read that row before building. Standard errors and the common error codes of `REQUIREMENTS_V2.md` section 3 apply.

| ID | Method | Path | Permission (roles) | Test obligations |
|---|---|---|---|---|
| API-268 | POST | `{O}/qa-reports/{report_id}/share-links` | `report.share` (OA, QL) | T, token at least 32 bytes and stored as a hash, never in logs |
| API-269 | GET | `{O}/qa-reports/{report_id}/share-links` | `report.share` (OA, QL) | T, +canary |
| API-270 | DELETE | `{O}/qa-reports/{report_id}/share-links/{link_id}` | `report.share` (OA, QL) | T, the public read returns 410 at once |
| API-271 | GET | `/public/reports/{token}` | Public (the token) | T minus 401 and 403, +pub (`noindex`, `no-referrer`, `no-store`), +rate, +perf (200 ms), another token or org id returns nothing |
| API-272 | GET | `/public/reports/{token}/images/{attachment_id}` | Public (the token) | +pub, an original and an image of another report both give 404 |

`T` is the standard set: happy path, invalid input 422, unauthorized 401, forbidden 403 for every built in role without the key (and a custom role with no keys), cross tenant 404, a Postman request for the happy, forbidden and cross tenant cases, OpenAPI and generated types current, the audit event asserted for writes, no secret in any response or log.

## Screens and design reference

Design reference: `design/reference/approved-v2.html` (locked at the Stage 7 gate), screens below by id. Build to the prototype; where it lacks a state listed here, add the state to the prototype first and say so in the review (prototype first rule). Tokens, themes, modes and density come from I-27.

| ID | Screen | Route | Who sees it | States to build and check | Slug |
|---|---|---|---|---|---|
| SCR-55 | Share links dialog | opens from SCR-53 | OA, QL (`report.share`) | default (list with created, expiry, views, revoked), create (version, expiry choice 1, 7, 30 days or a date up to 90, anonymise titles), created (link shown once, copy), revoke confirm, empty, error | ``share-links`` |
| SCR-57 | Public shared report | `/r/{token}` | Public (token) | default (verdict, seven sections, flattened images, titles anonymised when chosen, no navigation to the app), expired or revoked (one plain message, no detail), loading, error, print view | ``public-report`` |

Parity screenshots to capture (`e2e/scripts/capture-<area>-parity.mjs`, compared with the prototype and listed in the stage review): for each slug `<slug>-default-desktop` and `<slug>-default-mobile` in light, the same two with `-dark`, and one desktop file per extra state: ``share-links``, ``public-report``.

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
* Public checks: another token, another org's id and a revoked link return nothing; headers; images of another report and originals give 404; rate limit 429 in the envelope.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* The public page is the one place content leaves the tenant; review it against the injection and leak tests twice, and keep the page free of third party scripts.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/10-reporting-and-guidance`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated ; parity screenshots captured
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-67 (Report share links and the public shared report). Issue file: docs/issues/I-67-report-share-links-and-the-public-shared-report.md. Branch stage/10-reporting-and-guidance.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-094, D-098 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-139, REQ-140, REQ-209; API-268, API-269, API-270, API-271, API-272; SCR-55, SCR-57.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/10-reporting-and-guidance.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
