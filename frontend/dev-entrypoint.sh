#!/bin/sh
# Start of the DEV frontend container (docker-compose.yml `command`, Dockerfile dev target). The two named volumes that sit over /app keep
# their content between runs, so each can fall out of step with what the container needs; both used to end as a dev server that would not
# start or served a different build than the lock file says (D-145). This script checks both, then starts the command it was given.
#
# 1. /app/.next must be writable by the user the server runs as. The dev image runs as root. A production image, which runs as the non root
#    user `app`, once ended up on this volume (D-135) and the server died on a lock file permission error; the cause is now a clear message.
# 2. /app/node_modules is a volume. Docker fills it from the image only when it is created, never again, so after a dependency change
#    (package-lock.json) it kept the old packages. The Dockerfile stamps the lock file hash into node_modules; when the stamp does not match
#    the lock file in the bind mount, run `npm ci` once. If that fails (no network) the server still starts on what is there, with a warning.
#
# QAP_APP_DIR (default /app) exists only so scripts/tests/test_dev_entrypoint.py can run this on a temp folder.
set -u
APP="${QAP_APP_DIR:-/app}"
cd "$APP" || exit 1

mkdir -p .next 2>/dev/null
probe=".next/.qap-write-probe"
if ! ( : > "$probe" ) 2>/dev/null; then
  if [ "$(id -u)" = "0" ] && chown -R "$(id -u):$(id -g)" .next 2>/dev/null && ( : > "$probe" ) 2>/dev/null; then
    echo "dev-entrypoint: .next was not writable, fixed its owner"
  else
    echo "dev-entrypoint: $APP/.next is not writable by uid $(id -u). It holds files of another user (a production image on this volume?)." >&2
    echo "dev-entrypoint: remove ONLY this project's cache volume and start again: docker compose down; docker volume rm <project>_frontend_next" >&2
    exit 1
  fi
fi
rm -f "$probe"

if [ -f package-lock.json ]; then
  want="$(sha256sum package-lock.json | cut -d' ' -f1)"
  have="$(cat node_modules/.qap-lock-sha 2>/dev/null || true)"
  if [ "$want" != "$have" ]; then
    echo "dev-entrypoint: node_modules does not match package-lock.json (new volume content, or a dependency change): running npm ci"
    if npm ci --no-audit --no-fund; then
      echo "$want" > node_modules/.qap-lock-sha
    else
      echo "dev-entrypoint: WARNING npm ci failed, starting with the packages that are there" >&2
    fi
  fi
fi

exec "$@"
