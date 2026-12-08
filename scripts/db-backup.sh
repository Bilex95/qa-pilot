#!/usr/bin/env sh
# Backs up the database and the upload volume of the running stack (REQ-217).
#
#   sh scripts/db-backup.sh [folder]        (inside WSL, or anywhere Docker is available)
#   powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/db-backup.ps1 [folder]
#
# Writes <folder>/db.dump (pg_dump custom format) and <folder>/uploads.tar. The default folder is backups/<UTC time>, which is
# gitignored. Secrets in the database (provider keys, TOTP secrets, tokens) are CIPHERTEXT (D-095). The encryption key is NOT in
# the backup: store SECRETS_ENCRYPTION_KEY (and any SECRETS_ENCRYPTION_OLD_KEYS) with the backup, in a place that is not the repo.
# Without that key the encrypted values cannot be read after a restore. See docs/BACKUP_AND_RESTORE.md.
set -eu
cd "$(dirname "$0")/.."
OUT="${1:-backups/$(date -u +%Y%m%dT%H%M%SZ)}"
mkdir -p "$OUT"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$OUT/db.dump"
docker compose exec -T backend tar -C /data/uploads -cf - . > "$OUT/uploads.tar"
if [ ! -s "$OUT/db.dump" ]; then echo "backup failed: db.dump is empty" >&2; exit 1; fi
echo "backup written to $OUT (db.dump $(wc -c < "$OUT/db.dump") bytes, uploads.tar $(wc -c < "$OUT/uploads.tar") bytes)"
echo "Reminder: keep SECRETS_ENCRYPTION_KEY with this backup, outside the repository."
