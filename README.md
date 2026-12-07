# QA Pilot

AI assisted bug tracking and QA management. Next.js and TypeScript on the front, FastAPI, SQLAlchemy and PostgreSQL on the back, with an AI layer (mock provider by default, Anthropic optional) whose output is always a suggestion the user accepts.

* Requirements: `docs/requirements/`
* Build plan and decisions: `docs/BUILD_PLAN.md`, `docs/DECISIONS.md`
* Locked design: `design/reference/approved.html` and `design/screenshots/`
* User guide: `docs/USER_GUIDE.md`; changes: `CHANGELOG.md`
* Parity report and final QA report: `docs/reviews/PARITY.md`, `docs/reviews/FINAL_QA_REPORT.md`
* Everything in the demo data is fictional.

## Quick start on Windows (5 commands)

You need Docker Desktop (Compose v2) and Git, a few GB of free memory for Docker (the running stack used about 2 GB here), and free ports 3001 (the web app; set `QAP_FRONTEND_PORT` in `.env` to change it), 8000 and 5432. Run these in PowerShell:

```
git clone https://github.com/Bilex95/qa-pilot.git
cd qa-pilot
copy .env.example .env
```

Now open `.env` and fill the three empty values before you go on: `POSTGRES_PASSWORD`, `JWT_SECRET` (at least 32 random characters) and `SEED_USER_PASSWORD` (the password every demo account shares; at least 10 characters with a letter and a number, or the seed refuses to run). Then:

```
docker compose up -d --wait
docker compose exec backend python -m app.seed --scenario baseline
```

The first `up` builds the images and took about 8 minutes on a clean machine; later starts take under a minute. When it returns, all three services are healthy. Then open http://localhost:3001.

### Seeded logins

All accounts use your `SEED_USER_PASSWORD`. Workspace "Lumen Freight":

| Email | Role |
|---|---|
| `amara@lumenfreight.test` | Org Admin |
| `lukas@lumenfreight.test`, `arjun@lumenfreight.test` | QA Lead |
| `priya@lumenfreight.test`, `tomas@lumenfreight.test` | QA Engineer |
| `diego@lumenfreight.test`, `mei@lumenfreight.test`, `kwame@lumenfreight.test` | Developer |
| `hana@lumenfreight.test`, `sofia@lumenfreight.test` | Viewer |

Priya also belongs to a second workspace ("Harbor Clinics") as a Viewer, to show the workspace switcher. Other scenarios (`empty`, `sla-breach`, `release-blocked`, `multi-tenant`) are loaded with `--scenario <name>`; the seed CLI prints each scenario's logins and expected counts.

## Running locally

You need Docker with Compose v2.

1. Copy the environment file and fill the empty values with your own random secrets:

   ```
   cp .env.example .env
   ```

   Set `POSTGRES_PASSWORD`, `JWT_SECRET` (at least 32 random characters, for example `python -c "import secrets;print(secrets.token_urlsafe(48))"`) and `SEED_USER_PASSWORD` (the password every demo account will share). Leave `AI_PROVIDER=mock` to work offline, or for free live AI set `AI_PROVIDER=gemini` (model `gemini-3.5-flash-lite`) and `AI_FALLBACK_PROVIDER=openai_compatible` (Groq, `qwen/qwen3.8-27b`) with the two keys.

2. Start the stack and load the demo data:

   ```
   docker compose up -d --wait
   docker compose exec backend python -m app.seed --scenario baseline
   ```

3. Open http://localhost:3001 and sign in with a demo account such as `priya@lumenfreight.test` and your `SEED_USER_PASSWORD`. The API docs are at http://localhost:8000/api/v1/docs.

Checks: `docker compose exec backend pytest -q`, `docker compose exec backend ruff check .`, `docker compose exec backend mypy app`, and in `frontend`: `npm run lint && npm run typecheck && npm run build`.

### Two checkouts side by side (warning)

Docker Compose names volumes after the project name, which is `qa-pilot` by default. A second checkout of this repository on the same machine would use the same database and upload volumes, and a `docker compose down -v` or a seed reset there would wipe the data of the first. Give each extra checkout its own name and its own port in its `.env`, for example `COMPOSE_PROJECT_NAME=qa-pilot-b` and `DB_HOST_PORT=5434` (the backend and frontend ports must differ too). An existing dev stack keeps its data as long as the name stays `qa-pilot`, the default. `COMPOSE_PROJECT_NAME=qa-pilot` in `.env` makes that explicit.

### Backup and restore

`sh scripts/db-backup.sh` writes the database dump and the upload archive to `backups/<time>`; `sh scripts/db-restore.sh <folder>` restores into a new database `<name>_restore` and only overwrites the live one with `--database <name> --yes`. Keep `SECRETS_ENCRYPTION_KEY` with every backup: stored secrets are encrypted and cannot be read without it. Details and the proof test: `docs/BACKUP_AND_RESTORE.md`.

## Security

* Stored secrets (provider keys, TOTP secrets, integration tokens, SMTP password) are encrypted with AES 256 GCM using `SECRETS_ENCRYPTION_KEY`; production refuses to start without it.
* Everything is free to run: see `docs/FREE_SERVICES.md`.
* No secrets are committed. `.env` is ignored; `.env.example` holds only empty placeholders.
* The demo accounts and the seed CLI are for local and test use only; the seed CLI refuses to run when `APP_ENV=production`.
* The app refuses to start without a `JWT_SECRET` of at least 32 characters, and in production without a database URL of its own.
* Every query is scoped to the caller's organization on the server.
* Report a vulnerability privately: see [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE).
