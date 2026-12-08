#!/usr/bin/env sh
# Restores a backup made by scripts/db-backup.sh (REQ-217).
#
#   sh scripts/db-restore.sh <folder> [--database NAME] [--yes]
#
# Default target is a NEW database named <POSTGRES_DB>_restore (dropped and recreated), so the live data is never touched.
# To overwrite the live database pass --database <POSTGRES_DB> AND --yes. The upload archive is only unpacked into the live
# volume with --yes, and only when the target is the live database.
# The restored secrets are ciphertext: the app needs the SAME SECRETS_ENCRYPTION_KEY (and old keys) that wrote them.
set -eu
cd "$(dirname "$0")/.."
DIR="${1:-}"
[ -n "$DIR" ] && [ -f "$DIR/db.dump" ] || { echo "usage: sh scripts/db-restore.sh <folder with db.dump> [--database NAME] [--yes]" >&2; exit 2; }
shift
TARGET=""
YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --database) TARGET="${2:-}"; shift 2 ;;
    --yes) YES=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
LIVE="$(docker compose exec -T db sh -c 'printf %s "$POSTGRES_DB"')"
[ -n "$TARGET" ] || TARGET="${LIVE}_restore"
case "$TARGET" in *[!A-Za-z0-9_]*|"") echo "database name must be letters, digits and underscore" >&2; exit 2 ;; esac
if [ "$TARGET" = "$LIVE" ] && [ "$YES" -ne 1 ]; then
  echo "refusing to overwrite the live database '$LIVE' without --yes" >&2
  exit 3
fi
docker compose exec -T db sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS \"$TARGET\" WITH (FORCE)' -c 'CREATE DATABASE \"$TARGET\"'"
docker compose exec -T db sh -c "pg_restore -U \"\$POSTGRES_USER\" -d \"$TARGET\" --no-owner --exit-on-error" < "$DIR/db.dump"
echo "database restored into '$TARGET'"
if [ "$TARGET" = "$LIVE" ] && [ -f "$DIR/uploads.tar" ] && [ "$YES" -eq 1 ]; then
  docker compose exec -T backend sh -c 'tar -C /data/uploads -xf -' < "$DIR/uploads.tar"
  echo "uploads restored into the live volume"
fi
echo "Reminder: use the same SECRETS_ENCRYPTION_KEY that wrote this data, or stored secrets stay unreadable."
