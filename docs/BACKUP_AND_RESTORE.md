# Backup and restore (REQ-217, REQ-208)

## What is backed up

| Part | Script | File |
|---|---|---|
| PostgreSQL database | `scripts/db-backup.sh` (`pg_dump`, custom format, no owners) | `db.dump` |
| Upload volume `/data/uploads` | the same script (`tar`) | `uploads.tar` |

Backups go to `backups/<UTC time>` (gitignored) or the folder you name. On Windows: `powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/db-backup.ps1`.

## Restore

`sh scripts/db-restore.sh <folder>` restores into a NEW database `<name>_restore` (dropped and recreated each time), so live data is never touched. To overwrite the live database and unpack the uploads: `sh scripts/db-restore.sh <folder> --database <live name> --yes`. Without `--yes` the script refuses. Stop the backend first when you overwrite the live database.

## The encryption secret must be backed up too (REQ-208, D-095)

Provider API keys, TOTP secrets, integration tokens and the SMTP password are stored as AES 256 GCM ciphertext. The backup holds only ciphertext, which is the point, but it also means the key is NOT in the backup.

* Store `SECRETS_ENCRYPTION_KEY`, its id and any `SECRETS_ENCRYPTION_OLD_KEYS` together with the backup, in a place that is not the repository (a password manager is enough).
* Restoring with a different key does not fail the restore; each stored secret then fails its integrity check when it is first used, and the owner must enter the keys again.
* Rotation: set the new key and a new id (`SECRETS_ENCRYPTION_KEY_ID=k2`), keep the previous one as `SECRETS_ENCRYPTION_OLD_KEYS=k1:<old key>`. Old values stay readable; a re encryption job (later issues) moves them to the new key; remove the old key only afterwards and take a fresh backup.

## Proof test

`sh scripts/backup-restore-test.sh` (CI step "Backup and restore into an empty database") dumps the seeded database, restores into an empty database, compares the row count of every table with the live database, drops the throwaway database and checks that the uploads archive holds the same number of files as the volume. It prints `PASS` with the table and row totals.

## Two checkouts

A second checkout must use its own `COMPOSE_PROJECT_NAME` and ports (README), otherwise both share the same volumes (BL-046).

## Demo host

The demo host's own backup limits are written down in Stage 11B, issue I-94.
