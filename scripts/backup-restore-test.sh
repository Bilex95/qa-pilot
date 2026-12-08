#!/usr/bin/env sh
# Proves backup and restore (REQ-217): dump the running database (baseline seeded) and the uploads, restore into an EMPTY
# throwaway database, and compare the row count of every table. Also checks that the uploads archive lists the same files as
# the volume. The live database is only read. Exit 0 when every count is equal.
#
#   sh scripts/backup-restore-test.sh        (stack up, baseline seeded)
set -eu
cd "$(dirname "$0")/.."
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
LIVE="$(docker compose exec -T db sh -c 'printf %s "$POSTGRES_DB"')"
TARGET="${LIVE}_restore"

COUNTS_SQL="select table_name || ' ' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1"
counts() {
  docker compose exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d \"$1\" -At -c \"$COUNTS_SQL\""
}

sh scripts/db-backup.sh "$WORK/backup" >/dev/null
sh scripts/db-restore.sh "$WORK/backup" >/dev/null
counts "$LIVE" > "$WORK/live.txt"
counts "$TARGET" > "$WORK/restored.txt"
docker compose exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -c 'DROP DATABASE IF EXISTS \"$TARGET\" WITH (FORCE)'" >/dev/null

TABLES="$(wc -l < "$WORK/live.txt")"
ROWS="$(awk '{s += $2} END {print s + 0}' "$WORK/live.txt")"
if [ "$TABLES" -lt 10 ] || [ "$ROWS" -lt 1 ]; then
  echo "FAIL: the live database looks empty ($TABLES tables, $ROWS rows). Seed the baseline first." >&2
  exit 1
fi
if ! diff "$WORK/live.txt" "$WORK/restored.txt"; then
  echo "FAIL: restored counts differ from the live counts" >&2
  exit 1
fi
FILES_LIVE="$(docker compose exec -T backend sh -c 'cd /data/uploads && find . -type f | wc -l' | tr -d '\r')"
FILES_TAR="$(tar -tf "$WORK/backup/uploads.tar" | grep -vc '/$' || true)"
if [ "$FILES_LIVE" != "$FILES_TAR" ]; then
  echo "FAIL: uploads archive has $FILES_TAR files, the volume has $FILES_LIVE" >&2
  exit 1
fi
echo "PASS: $TABLES tables, $ROWS rows equal after restore into an empty database; $FILES_TAR upload files archived"
