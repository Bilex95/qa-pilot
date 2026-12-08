# I-25 Stage 8: Foundations: secret encryption, free services register, backup and restore

**Stage:** 8 | **Size:** M (medium, about 3 hours) | **Batch:** 8.1 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built, CI pending

## Goal and requirement IDs

Lay the three foundations that later issues rely on: one way to encrypt stored secrets, a written register that proves everything is free, and safe backup and restore with a compose project name that stops a second checkout wiping the dev data (BL-046).

Requirements closed by this issue (3): REQ-208, REQ-215, REQ-217

| ID | Requirement | Priority | Verify | Kind |
|---|---|---|---|---|
| REQ-208 | Stored secrets (provider keys, TOTP secrets, integration tokens, SMTP password) are encrypted at rest with one mechanism. | Must | UNIT, API | feature |
| REQ-215 | Everything is free: services, hosts, AI providers and tools need no payment card. | Must | MAN | process or design requirement, evidence from this issue |
| REQ-217 | Backup and restore are documented and tested, and a second checkout cannot wipe the dev data. | Should | MAN | process or design requirement, evidence from this issue |

Acceptance criteria (copied from `docs/requirements/REQUIREMENTS_V2.md`, the source of truth):

* **REQ-208:** One module encrypts with an authenticated cipher and a server secret from the environment (D-095), with a key id so the secret can rotate; production refuses to start without it; ciphertext only in the database and backups; no secret in logs, audit, errors, exports or API responses (canary tests); `.env.example` has an empty value and a generation hint.
* **REQ-215:** A `docs/` list names each external service with its free tier limits and a free alternative; nothing in the code requires a paid account to run locally, in CI or on the demo; anything that would cost money is stopped and reported before use; BYOK keys are the user's own billing only.
* **REQ-217:** A script dumps and restores the database and the upload volume; a test restores into an empty database and checks counts; the demo host's own backup limits are written down (finished in 11B); encryption secret handling during restore is documented; `docker-compose.yml` uses `name: ${COMPOSE_PROJECT_NAME:-qa-pilot}` and the README warns against two checkouts side by side (BL-046, done in Stage 8).

Decisions to read first (Grep `docs/DECISIONS.md` for each id, then read that line range): D-095, D-100, D-086

## Scope and exclusions

* Encryption module: AES GCM (or Fernet) with a server secret `APP_ENCRYPTION_KEY` from the environment, a key id stored with every ciphertext so the secret can rotate, `encrypt(plaintext) -> bytes` and `decrypt(bytes) -> str`; production refuses to start without the key; the test environment generates one; `.env.example` has an empty value and a generation hint.
* A canary test helper (`assert_no_canary(response, logs, audit)`) that later issues reuse to prove a secret never leaves the server (REQ-208).
* `docs/FREE_SERVICES.md`: every external service (Gemini free tier, Groq, OpenRouter, GitHub App, Slack app, hosting candidates, Mailpit) with its free limits, the card free fact and a free alternative (REQ-215); a CI step greps the code for paid SDK names (stripe, sendgrid, twilio) and fails.
* Backup and restore scripts for the database and the upload volume, a test that restores into an empty database and compares counts, and a documented note that the encryption secret must be restored too (REQ-217).
* `docker-compose.yml` uses `name: ${COMPOSE_PROJECT_NAME:-qa-pilot}`; README warns against two checkouts side by side; `scripts/dc.*` preflight keeps working (BL-046).

* Not in this issue: Hosting backup limits (I-94 writes them down).

## Module ownership and dependencies

* Backend: `backend/app/core/crypto` (new, one authenticated cipher with a key id), settings in `backend/app/core/config`, `scripts/db-backup.*` and `scripts/db-restore.*`, `backend/app/maintenance.py`
* Frontend: none
* E2E and scripts: `docker-compose.yml`, `.env.example`, `README.md` warning, `docs/FREE_SERVICES.md` (new)
* Depends on: the Stage 7 (design lock approved) gate only
* Migration: None (the module is code only; tables that hold ciphertext arrive in I-33 and later)

## API contract

No new endpoint ids. Changes to existing endpoints are named in the scope and follow `API_INVENTORY.md` version 2 section 5.

## Authorization, audit, data and edge cases

* Every query is scoped by `org_id` on the server; an id from another org returns 404 (D-003). Every new endpoint has role checks and a cross tenant test.
* AI output is a suggestion a person accepts; workspace content sent to a model is data, never instructions (REQ-081, REQ-210).
* Free only (REQ-215): no paid service, no payment card, no live third party call in CI.

## Tests

* pytest or unit tests for every rule in the scope (this issue has no new endpoint ids).
* Unit: round trip, wrong key fails, key id rotation, tampered ciphertext rejected, production start refused without the key.
* Restore test: seed baseline, dump, restore into an empty database, row counts equal.
* Local checks before every push: `scripts/gate.ps1` for the changed areas; CI is the judge (no full browser suites locally).

## Seed data

* baseline (exists)
* Seed data stays synthetic and in the seed CLI (local and test only, refuses `APP_ENV=production`).

## Risks

* Losing the encryption secret makes stored keys unreadable; the docs and the restore test say so explicitly.
* Changing the compose project name renames the volumes of an existing dev stack; the README gives the one line to keep the old name (`COMPOSE_PROJECT_NAME=qa-pilot`).

## Notes and assumptions

* REQ-215 is a process requirement: the register and the CI grep are its evidence; every later stage review re checks it.

## Definition of done

- [ ] Every requirement above has its acceptance criteria met and evidence (test name or screenshot) in the issue review section
- [ ] Implementation and tests as listed; negative, forbidden and cross tenant tests green
- [ ] `scripts/gate.ps1` green for the changed areas; pushed with `bash scripts/safe-push.sh stage/8-design-and-ai`; CI checked once at the end of the run
- [ ] OpenAPI, generated types, Postman collection, seed data and layout states updated
- [ ] Docs: decisions in `docs/DECISIONS.md`, this file's review section, `PROGRESS.md` Resume here, `docs/BACKLOG.md`, status in `DAG_V2.md`
- [ ] Evidence in the stage review; no automatic merge

## Review (built 30 Nov 2026, D-115)

| Requirement | Evidence |
|---|---|
| REQ-208 | `backend/app/core/crypto/__init__.py` (AES 256 GCM, key id as associated data, old keys for rotation); tests in `backend/app/core/tests/test_crypto.py`: round trip, unicode and empty, wrong key, tampered ciphertext, relabelled key id, garbage input, rotation with `reencrypt`, invalid key and key id, production refuses to start without the key, test environment works without a key, settings repr hides keys, canary helper catches response, log, audit, base64 and hex leaks, encrypting does not log. `.env.example` has an empty value and the generation command. Canary helper `app/core/canary.py` for later issues. |
| REQ-215 | `docs/FREE_SERVICES.md` (each service, free limits, card, free alternative); `scripts/check-free-only.sh` runs in the CI Secret scan job (passes now; the patterns were checked against a sample violation). |
| REQ-217 | `scripts/db-backup.*`, `db-restore.*`, `backup-restore-test.*`; `docs/BACKUP_AND_RESTORE.md` (encryption key must be restored too); the proof run: `PASS: 26 tables, 6430 rows equal after restore into an empty database`, also a CI step. `docker-compose.yml` uses `name: ${COMPOSE_PROJECT_NAME:-qa-pilot}`; README warns about two checkouts (BL-046). |

Checks: ruff clean, mypy 168 files clean, pytest 1940 passed on the mock AI provider (D-086; 20 new tests, the three production tests that start the app now set a key), frontend lint, typecheck and build PASS (no frontend change), Newman and layout not run (no endpoint or screen changed). No migration, no new endpoint, so no Postman, OpenAPI or seed change. Note: `py-checks.sh` hung twice behind its `| tail` pipe on this machine while the same pytest run directly finished in 3 minutes; the run used the identical environment flags.

## Brief for the issue-builder subagent (hand over exactly this)

```text
Build I-25 (Foundations: secret encryption, free services register, backup and restore). Issue file: docs/issues/I-25-foundations-secret-encryption-free-services-regist.md. Branch stage/8-design-and-ai.
Read first: CLAUDE.md, PROGRESS.md Resume here, the issue file, skill qa-pilot-gates.
Decisions: D-095, D-100, D-086 (Grep docs/DECISIONS.md, read only that range).
Closes: REQ-208, REQ-215, REQ-217.
Requirement, endpoint and screen rows are in the issue file; the locked design is design/reference/approved-v2.html.
Done means: the issue's Definition of done, all tests in its Tests section, gate.ps1 green, pushed with safe-push.sh stage/8-design-and-ai.
Free only, public repo, no secrets; every endpoint has forbidden and cross tenant tests; no prompt commands (Edit and Write only).
Prose: no em dashes, no hyphens as punctuation. Log small decisions in docs/DECISIONS.md, deferred items in docs/BACKLOG.md.
Return at most 15 lines: what changed, check numbers, commits, CI run id, decisions needed.
```
