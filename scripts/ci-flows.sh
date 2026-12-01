#!/usr/bin/env bash
# The ONE way the screen flows run, for CI and for the local gate (D-133). Names are the scripts of e2e/scripts without `.mjs`; a failing
# script does not stop the others, and the exit code is the number of failed scripts.
#   CI (a flows job):  bash scripts/ci-flows.sh smoke-login check-signout ...
#   Local:             scripts/run-flows.ps1 (Windows) calls this same script
# The backend is put on the test overlay first (docker-compose.test.yml: mock AI provider, QAP_TEST_MODE, no keys) and restored afterwards.
# Where Docker is not reachable from this shell (the Windows build machine, Docker runs in WSL), the caller does that itself and sets
# FLOWS_AI_MOCK=caller.
set -u
cd "$(dirname "$0")/.." || exit 1
if [ "${FLOWS_AI_MOCK:-on}" = "on" ]; then
  sh scripts/ai-mock.sh on || exit 1
  trap 'sh scripts/ai-mock.sh off >/dev/null 2>&1' EXIT
fi
failed=""
cd e2e || exit 1
for f in "$@"; do
  echo "== $f"
  node "scripts/$f.mjs" || failed="$failed $f"
done
if [ -n "$failed" ]; then echo "FAILED:$failed"; fi
# number of failed scripts, at most 255
set -- $failed
exit "$#"
