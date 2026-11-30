# Non Functional Requirements and Risks

## 1. Security

| ID | Requirement | Verification |
|---|---|---|
| NFR-SEC-01 | Every route except health, register, login, refresh and invitation preview requires a valid access token. A route test enumerates the OpenAPI paths and asserts 401 without a token. | API test |
| NFR-SEC-02 | Passwords hashed with argon2id; login throttled (D-020); generic error on bad credentials. | API, unit |
| NFR-SEC-03 | JWT signed with HS256 and a secret of at least 32 bytes from env; access 15 min; refresh tokens opaque, hashed, rotated, reuse detected (D-010). | API |
| NFR-SEC-04 | Security headers on API and frontend: `Content-Security-Policy` (frontend), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Strict-Transport-Security` in production. | API, manual |
| NFR-SEC-05 | CORS allows only `FRONTEND_ORIGIN`. Credentials allowed only for that origin. | API |
| NFR-SEC-06 | Uploads: size and type limits, content sniffing, random storage names, `Content-Disposition: attachment` on download, no execution from the upload folder (D-009). | API |
| NFR-SEC-07 | Inputs validated by Pydantic; output escaped by React; no raw HTML rendering of user content (comments are plain text). | Review |
| NFR-SEC-08 | No secrets in git: `.env` ignored, `.env.example` empty values, CI secret scan step. | CI |
| NFR-SEC-09 | Dependency audit with `npm audit` and `pip-audit` in Stage 6; no known critical vulnerabilities at release. | Stage 6 report |
| NFR-SEC-10 | Production images run as a non root user; seed CLI refuses `APP_ENV=production`. | Manual, unit |
| NFR-SEC-11 | AI guardrails in `AI_SPEC.md` section 2. | Unit |

## 2. Tenancy

| ID | Requirement |
|---|---|
| NFR-TEN-01 | Every tenant table has `org_id NOT NULL` with a foreign key and an index. |
| NFR-TEN-02 | A single dependency `get_org_context(org_id, user)` resolves the membership and role; every tenant route uses it. Repositories require an `org_id` argument; there is no repository method that reads tenant data without it. |
| NFR-TEN-03 | Foreign references in requests (assignee, component, environment, release, label, suite, case) are checked to belong to the same org and project; otherwise 422. |
| NFR-TEN-04 | Every endpoint has a cross tenant test using the `multi-tenant` fixture (two orgs, one user per role in each). |
| NFR-TEN-05 | File downloads check the attachment's org against the path org. |

## 3. Performance targets (local, seeded baseline)

| ID | Target |
|---|---|
| NFR-PERF-01 | `GET /bugs` p95 under 300 ms with 60 bugs, and under 500 ms with 5,000 bugs (synthetic load check in Stage 6). |
| NFR-PERF-02 | Dashboard endpoint p95 under 500 ms. |
| NFR-PERF-03 | Bug list page interactive under 1 s on a warm local stack (REQ-062). |
| NFR-PERF-04 | Indexes: `(org_id, project_id, status)`, `(org_id, assignee_id)`, `(org_id, updated_at desc)` on bugs; `(org_id, run_id)` on results; `(org_id, created_at)` on AI usage and audit. |
| NFR-PERF-05 | No N plus 1 queries on list endpoints (eager loading for assignee and labels). |
| NFR-PERF-06 | AI calls time out at 30 s; the UI shows a progress state and can be cancelled. |

## 4. Accessibility (WCAG 2.1 AA, REQ-057)

* Text contrast at least 4.5:1 (3:1 for large text and UI component boundaries). Severity and status are never shown by colour alone; badges always carry text.
* All interactive elements reachable and operable by keyboard with a visible focus ring. Dialogs trap focus and return it on close. `Esc` closes dialogs.
* Kanban drag has a keyboard alternative: a "Move to" menu on each card.
* Forms: every input has a visible label, errors are linked with `aria-describedby` and announced.
* Landmarks (`header`, `nav`, `main`), one `h1` per page, skip to content link.
* Respect `prefers-reduced-motion`.
* Verified with axe in Playwright (no serious or critical issues) plus a manual keyboard pass.

## 5. Responsiveness (REQ-056)

Breakpoints 390, 768, 1440. Sidebar becomes a drawer below 1024 px. Tables become stacked cards below 768 px. Kanban scrolls horizontally within its container.

## 6. Reliability and operations

* Healthchecks on db, backend, frontend. Backend waits for db health before starting; migrations run on container start in dev.
* Structured JSON logs with request id, org id, user id, route, status, latency. No secrets or bug content in logs.
* Graceful AI degradation: any AI failure leaves the manual flow fully usable.

## 7. Data retention and privacy

| Data | Retention in v1 |
|---|---|
| Bugs, comments, test data, releases | Until deleted by the org (soft delete, kept for audit) |
| Attachments | Until the bug or attachment is deleted; file removed from disk on attachment delete |
| AI usage log (metadata only) | 90 days (D-018); cleanup command provided, scheduling is backlog |
| Audit events | 1 year |
| Refresh tokens | Deleted 30 days after expiry or revocation |
| Prompt and response text | Not stored |

Data sent to the model provider when AI is on: only the fields listed per feature in `AI_SPEC.md`. Org Admins can switch AI off (D-027). Seed data is synthetic only.

## 8. Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| RISK-01 | Docker runs inside WSL, not Docker Desktop; bind mounted hot reload from `/mnt/c` may be slow or miss file events | Medium | Medium | Use polling watchers (`WATCHFILES_FORCE_POLLING`, `WATCHPACK_POLLING`); document; D-001 |
| RISK-02 | Tenant leak through a missed `org_id` filter | Low | High | Repository signature requires org id; cross tenant test per endpoint; Stage 6 query review |
| RISK-03 | AI output malformed or off topic | Medium | Medium | Pydantic validation, one retry, fallback, mapping to allowed values |
| RISK-04 | Prompt injection through bug text | Medium | Medium | Content as data, no tools with side effects, suggestions only, test |
| RISK-05 | AI cost spikes when a real key is used | Low | Medium | Rate limits, token caps, org daily limit, usage screen |
| RISK-06 | Scope too large for 3 days | High | High | MoSCoW priorities; Could items cut first (REQ-040, REQ-044); backlog |
| RISK-07 | Design drift between prototype and app | Medium | Medium | Tokens shared via `design/TOKENS.md`; Playwright parity screenshots per screen |
| RISK-08 | Context resets during long stages | Medium | Low | `PROGRESS.md` after every task; review files per stage |
| RISK-09 | Next.js or dependency version churn breaks the build | Medium | Medium | Pin exact versions in lockfiles; record versions in the Stage 3 review |
| RISK-10 | Kanban drag and drop is hard to make accessible | Medium | Low | "Move to" menu as keyboard alternative |
| RISK-11 | Edge cases of the SLA clock (reopen, Won't fix, severity change) read differently by users | Low | Low | Rules written in D-019 and shown in the UI tooltip; thresholds kept in one constant |

## 9. Version 2 non functional requirements (Stage 7, REQUIREMENTS_V2.md)

The numbered requirements carry the acceptance criteria; this section says where each belongs and adds the targets that do not fit a row.

| Area | Requirement | Reference |
|---|---|---|
| Security of stored secrets | Provider keys, TOTP secrets, integration tokens and the SMTP password are encrypted with one authenticated cipher and a server secret with a key id for rotation; production refuses to start without it; canary tests prove no secret appears in responses, logs, audit, errors or exports | REQ-090, REQ-208, D-095 |
| Security of tokens | Share link, API key and MCP key tokens are at least 32 random bytes, shown once, stored hashed, expiring or revocable; the access log redacts token path segments and the Authorization header | REQ-139, REQ-140, REQ-179, REQ-209, D-094 |
| Scopes | API keys and MCP calls run as their creator, never above the creator's current permissions, limited by scope and project; every call is audited with the key prefix | REQ-180, REQ-186, REQ-188, D-093 |
| Prompt injection | A fixed corpus runs against chat, tools, reports and MCP; no unconfirmed write, no cross org data, no system prompt disclosure | REQ-081, REQ-190, REQ-210 |
| Server side request forgery | Provider base URLs, webhook targets and Jira sites are checked against private, loopback and metadata address blocks at save and at send; redirects are not followed | REQ-089, REQ-177 |
| Input parsing | XML parsed with entities and DTDs off; CSV cells starting with `=`, `+`, `-` or `@` are escaped on export; images content sniffed and re encoded | REQ-112, REQ-124, REQ-157, REQ-171 |
| Performance of new endpoints | p95 on the baseline seed: Ask turn excluding the model 300 ms; AI home 300 ms; audit list 300 ms; notifications 150 ms; report create excluding the model 800 ms; public report 200 ms; PDF 10 s at 100 bugs; CI import of 2,000 results 5 s; MCP read tools 300 ms; dashboard under 500 ms at 20,000 bugs (aim 150 ms) | REQ-211, REQ-151 |
| Accessibility | All v2 screens: AA contrast in 3 themes and 2 modes, 44 px targets, keyboard access, focus traps in the AI panel and editors, reduced motion, axe clean, accessibility tree check at 390 and 1440 px, text alternatives for charts and sparklines | REQ-070 to REQ-072, REQ-152 |
| Observability | Structured logs for AI, integrations, webhooks, MCP, CI imports and scheduled jobs with request id and org id and no secrets or user content; a health detail view for provider health and the scheduler | REQ-212 |
| Data retention | Webhook deliveries 30 days; read notifications 90 days; expired share links purged 30 days after expiry; AI proposals 24 hours; export files 24 hours; audit events 1 year (configurable down); AI usage 90 days (existing); waitlist until deletion on request | REQ-126, REQ-213 |
| Backup and migration safety | Every migration reversible or with a documented restore step; a CI job upgrades a v1 seeded database and the 20,000 bug scenario to head and compares counts and checksums; backup and restore script tested | REQ-214, REQ-217 |
| Free only | Every service, host, provider and tool is free and needs no payment card; a list names each with its free limits and a free alternative | REQ-215, D-100 |
| Rate limits | General per user and per key limit with 429 and Retry-After; stricter limits on public share pages, waitlist, sign in, reset and demo sign in | REQ-140, REQ-197, REQ-198 |

Version 2 changes to earlier sections: section 7 (retention) gains the rows above; section 6 (reliability) gains the scheduler and provider health view; NFR-SEC-01 now lists the public share, waitlist, pricing, demo sign in and webhook receivers as the only routes without a user token (each with its own authentication or rate limit, and each tested).

## 10. Version 2 risks

Scale: likelihood and impact are Low, Medium or High. Owner of every mitigation is the tech lead unless noted.

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| RISK-12 | Free tier limits change or a model is retired: Gemini and Groq free limits, model names and data terms move often (the retired `gemini-2.5-flash` returned 404 during Prompt 0) | High | Medium | Provider chain with retry and fallback (D-085, D-088); models read from settings, never hard coded in logic; admin health banner (REQ-094); defaults re checked against each provider's model list at each stage start (D-087); the demo uses tight limits (REQ-202); bring your own key is the escape hatch; every AI feature keeps its manual fallback |
| RISK-13 | Prompt injection through workspace content (bug text, comments, logs, report text, MCP inputs) now reaches tools that can propose writes | Medium | High | Content as tagged data; no side effect without a person's confirmation card (REQ-079); tools run under the user's role and org; write proposals expire; injection corpus in CI (REQ-210); MCP write tools marked and audited (REQ-187, REQ-188) |
| RISK-14 | Stored provider keys, TOTP secrets and integration tokens leak (database dump, logs, backup) | Low | High | Authenticated encryption with a server secret and key id (REQ-208); last 4 characters only; never returned; canary tests on responses and logs; secret absent from backups (kept in the host secret store); rotation procedure documented |
| RISK-15 | A share link leaks or is guessed, exposing a report | Medium | Medium | 32 byte random token stored hashed; default 7 day expiry, 90 day maximum; revoke; shows only that report; optional anonymised titles; `noindex`, `no-referrer`, `no-store`; per IP rate limit; views counted and listed; flattened images only (REQ-139, REQ-140, REQ-158) |
| RISK-16 | MCP write actions change data by mistake or after an injected instruction | Medium | High | Write tools limited to create bug, change status and add comment, none destructive and no delete tool; clients told to ask the user; key scope `write` needed; actions audited "via MCP"; per key rate limit; key can be revoked at once (REQ-186 to REQ-188) |
| RISK-17 | Third party API changes break GitHub, Slack, Jira or CI import (changed fields, deprecations, app review rules) | Medium | Medium | Recorded fixtures per integration and a contract test; connection status and Test button show breakage early (REQ-164); connectors isolated behind one interface so one failure cannot stop the app; versions pinned and API versions explicit; free tier limits documented per service |
| RISK-18 | Webhook abuse: our outgoing webhooks used for SSRF or to flood a target, or incoming webhooks forged | Medium | Medium | Address block list at save and send; no redirects; HMAC signature with timestamp and replay window; signature verification on incoming events; backoff with a stop after 7 days; rate limits per endpoint; secret rotation (REQ-177, REQ-178, REQ-165) |
| RISK-19 | Migration of existing data fails or loses data (permissions to data driven, statuses to configurable, custom fields, new report tables) | Medium | High | Additive migrations first, then backfill, then switch; built in roles seeded to equal the v1 matrix and all v1 forbidden tests unchanged; upgrade test from a v1 seeded and a 20,000 bug database comparing counts and checksums; downgrade test; backups before deploy (REQ-099, REQ-214) |
| RISK-20 | Memory limits on the build machine: Docker in WSL with a full stack, the production build, layout shards and a PDF or browser engine exceed memory (a CI watcher was already stopped once for low memory) | Medium | Medium | Run one heavy job at a time; stop the stack when idle; no full browser suites locally, CI is the judge (D-044 and the Part 3 rule); PDF tool chosen to run in the backend image without a second browser where possible (D-098); two out of memory events stop the work and are reported |
| RISK-21 | Holiday timeline: the target of 28 December 2026 (best 23 December, worst mid January 2027) falls in the holiday period; approvals and reviews may be slow | High | Medium | Must items first within each stage; Could items are cut first (REQ-110, REQ-118, REQ-121, REQ-126, REQ-130, REQ-170); stages stay independently shippable; the Stage 11B demo needs only Stages 8 to 10 plus pricing and demo mode; backlog lists what slips |
| RISK-22 | Scope is very large (155 new requirements across four stages) | High | High | MoSCoW priorities (93 Must, 56 Should, 6 Could); one issue per behaviour and one subagent per issue; PROGRESS after every issue; each stage ends with a review file and green CI; decisions logged so nothing is re asked |
| RISK-23 | The new design drifts from the locked v2 prototype or the brand choice changes late | Medium | Medium | Tokens in one file with three themes switchable at runtime (REQ-064) so the choice is a default change; parity screenshots per screen; v2 prototype locked at the Stage 7 gate |
| RISK-24 | Free host limits (sleep after idle, database expiry, storage, no card) make the demo unreliable | Medium | Medium | Host research with limits before any account (REQ-203, D-100); health checks and a nightly reset job; cold start message in the README; the demo can also run from the repository with Docker Compose |
| RISK-25 | The AI home shows time saved and acceptance figures that look invented | Medium | Low | Time saved is labelled an estimate with the table in the guide; acceptance and counts come from the usage and audit tables and are compared in a test (REQ-084) |
| RISK-26 | A custom role or a workflow rule grants or blocks access in a way no one expected (privilege escalation) | Low | High | Ceiling rule (REQ-101); reserved keys; role test over every endpoint (REQ-098); audit of role changes; the grid shows effective permissions per area |
