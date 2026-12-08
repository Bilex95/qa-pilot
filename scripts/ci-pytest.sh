#!/usr/bin/env bash
# The ONE way the backend tests run, for CI and for the local gate (D-133), so the two environments cannot drift.
#   CI (the backend job):      bash scripts/ci-pytest.sh                     (on the runner, next to a Postgres service)
#   Local gate (py-checks.sh): CI_PYTEST_COMPOSE=1 bash scripts/ci-pytest.sh  (inside the running backend container)
# Extra arguments go to pytest (paths, -x, --tb=short ...). The environment is set here and nowhere else: the AI settings are blanked, so
# the default is the mock provider with no key and a developer's .env can never reach a live provider (D-086); QAP_TEST_MODE is removed,
# because the tests switch the test mode on themselves through backend/conftest.py (monkeypatch). A test that needs a flag only a local
# script sets therefore fails here, locally, before CI sees it. Production code never reads a test flag: the app refuses to start when
# QAP_TEST_MODE is set with APP_ENV=production.
#
# Gate marker (D-141): a run of the whole suite that passes writes .gate/markers/pytest.marker through scripts/gate-marker.sh; a failing run,
# a timeout, or a partial run (extra arguments such as a path or -x) removes it.
set -u
cd "$(dirname "$0")/.." || exit 1
AI_ENV="AI_PROVIDER=mock AI_FALLBACK_PROVIDER= ANTHROPIC_API_KEY= GEMINI_API_KEY= OPENAI_COMPAT_API_KEY= QAP_TEST_MODE="
LIMIT="${PYTEST_TIMEOUT:-1800}"
ROOT="$PWD"
mkdir -p "$ROOT/.gate"
OUT="$ROOT/.gate/pytest-last.txt"
set -o pipefail

if [ "${CI_PYTEST_COMPOSE:-}" = "1" ]; then
  flags=""
  for v in $AI_ENV; do flags="$flags -e $v"; done
  # shellcheck disable=SC2086  (the flags are separate words on purpose)
  timeout "$LIMIT" docker compose exec -T $flags backend pytest -q -p no:cacheprovider "$@" 2>&1 | tee "$OUT"
  code=$?
else
  cd backend || exit 1
  # shellcheck disable=SC2086
  timeout "$LIMIT" env $AI_ENV pytest -q -p no:cacheprovider "$@" 2>&1 | tee "$OUT"
  code=$?
fi
if [ "$#" -gt 0 ]; then bash "$ROOT/scripts/gate-marker.sh" clear pytest; else bash "$ROOT/scripts/gate-marker.sh" from-file pytest "$code" "$OUT"; fi
exit "$code"
