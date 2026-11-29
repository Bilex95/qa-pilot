# I-88 Stage 11A: MCP stdio bridge, end to end client tests, Settings card and docs

**Stage:** 11A | **Size:** M (medium, about 3 hours) | **Batch:** 11A.4 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/11a-integrations` | **Status:** Planned

## Goal and requirement IDs

Let a remote client connect over streamable HTTP and a local client run the stdio bridge (Claude Desktop, Claude Code, Cursor), with a Settings card that shows the server URL, a create MCP key shortcut and copy buttons for each client config (REQ-185, REQ-189).

Requirements closed by this issue (2): REQ-185, REQ-189

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-185 | Streamable HTTP and stdio transports. | Must | API, E2E | feature |
| REQ-189 | MCP docs and a Settings card with copy buttons. | Must | E2E, AXE | feature |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-185:** A remote client connects over streamable HTTP at one URL with the key in an `Authorization` header; a local client runs a small stdio bridge shipped with the repo (Claude Desktop, Claude Code, Cursor) that forwards to the same server; an end to end test uses an MCP client library over both transports.
* **REQ-189:** Settings, AI shows an "Connect from Claude, ChatGPT, Cursor and other MCP clients" card with the server URL, a create MCP key shortcut, and copy buttons for the config of Claude Desktop, Claude Code and Cursor (the key placeholder, never a real key); a docs page in the guide (REQ-160) explains setup and safety; copy buttons announce "copied".

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-093, D-099

## Scope and exclusions

* Stdio bridge forwarding to the same server with the key from the environment; documented configs for Claude Desktop, Claude Code and Cursor.
* Settings card (the card sits on SCR-39 built in I-37): server URL, shortcut to create a key with scopes `mcp` and `read` (and `write` by choice), copy buttons with the key placeholder only (never a real key) that announce copied.
* Guide article on setup and safety updated (keep confirmation on in your AI client).
* End to end test with an MCP client library over both transports.

## Module ownership and dependencies

* Backend: none
* Frontend: `frontend/src/modules/ai/settings` (replace the placeholder card of I-37 with the working Connect from Claude, ChatGPT, Cursor and other MCP clients card)
* E2E and scripts: `tools/mcp-stdio/` (small bridge shipped in the repo), `e2e/scripts/check-mcp-e2e.mjs` using an MCP client library over HTTP and stdio, guide articles updated (I-69)
* Depends on: [I-87](I-87-mcp-write-tools-confirmation-marks-and-the-safety.md) MCP write tools, confirmation marks and the safety and injection tests, [I-74](I-74-integration-framework-connect-test-disconnect-mapp.md) Integration framework: connect, test, disconnect, mappings, log and the integration detail screen
* Migration: None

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
* E2E over HTTP and over stdio against the seeded stack; the card never shows a real key; copy buttons announce copied (axe and a flow assertion).
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Client config formats differ by version; keep each config in one tested template.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/11a-integrations`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-88 (MCP stdio bridge, end to end client tests, Settings card and docs). Issue file: docs/issues/I-88-mcp-stdio-bridge-end-to-end-client-tests-settings.md. Branch stage/11a-integrations.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates and qa-pilot-ui-checks.
Decisions: D-093, D-099 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-185, REQ-189.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/11a-integrations.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
