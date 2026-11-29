# I-90 Stage 11A: Chrome capture extension (Manifest V3): masking, preview of what is sent, install docs

**Stage:** 11A | **Size:** L (large, about half a day) | **Batch:** 11A.3 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

A Chrome extension captures a screenshot, the last 60 seconds of console entries and network requests, device and URL, shows exactly what will be sent with checkboxes, masks secrets in the browser, and sends it to the capture API (REQ-191, REQ-192, REQ-194).

Requirements closed by this issue (3): REQ-191, REQ-192, REQ-194

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-191 | A Chrome Manifest V3 extension captures a screenshot, console logs, network requests, device and URL. | Should | MAN, UNIT | feature |
| REQ-192 | Secrets are masked before anything leaves the browser. | Must | UNIT, API | feature |
| REQ-194 | Unpacked install docs and a safe key setup. | Should | MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-191:** One click captures the visible tab, the last 60 seconds of console entries, the last 60 seconds of network requests (method, URL, status, timing), user agent, viewport, OS and the page URL; the user sees exactly what will be sent and can untick parts; permissions in the manifest are the minimum (active tab and debugger or scripting as needed, listed in the docs).
* **REQ-192:** Authorization, cookie and token headers, URL query values for keys named token, key, secret, password, auth, session and code, request and response bodies by default (not captured), and values matching key patterns are replaced by `[masked]` in the extension; unit tests with a corpus of secrets show none remain in the payload; the server also drops any header named in the block list.
* **REQ-194:** Docs describe loading the unpacked extension in Chrome, setting the server URL and pasting a key (stored in extension local storage, never synced); no paid store listing is needed; the extension only talks to the configured QA Pilot origin; the key can be revoked in Settings (REQ-179).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-099, D-100

## Scope and exclusions

* Masking before anything leaves the browser: `Authorization`, cookie and token headers, URL query values for keys named token, key, secret, password, auth, session and code, bodies not captured, key pattern values replaced by `[masked]`; unit tests with a corpus show none remain.
* Minimum permissions (active tab and scripting as needed, listed in the docs); talks only to the configured QA Pilot origin; the key lives in extension local storage, never synced, and can be revoked in Settings.
* Unpacked install docs; no store listing needed (REQ-215, BL-057).

## Module ownership and dependencies

* Backend: none
* Frontend: none
* E2E and scripts: `extension/` (Manifest V3 service worker, content script, popup, masking module with a unit test corpus), `extension/README.md` and the guide article (unpacked install, server URL, key setup, minimum permissions)
* Depends on: [I-89](I-89-bug-capture-api-and-draft-landing-in-new-bug.md) Bug capture API and draft landing in New bug
* Migration: None

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Masking unit tests (browser side) and the server corpus of I-89; a manual review checklist for the permission list (REQ-191 is verified manually and by unit tests).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Extensions cannot be fully tested in headless CI; keep logic in a pure module with unit tests, and record a manual run in the review.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-90 (Chrome capture extension (Manifest V3): masking, preview of what is sent, install docs). Issue file: docs/issues/I-90-chrome-capture-extension-manifest-v3-masking-previ.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-099, D-100 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-191, REQ-192, REQ-194.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
