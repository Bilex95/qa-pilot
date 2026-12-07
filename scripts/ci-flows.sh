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
# D-149: never run (or mark) the flows with packages other than the ones the lock file pins: CI would judge with different rules
if [ -f e2e/package.json ] || [ -f e2e/package-lock.json ]; then
  if ! node scripts/check-e2e-deps.mjs; then
    bash scripts/gate-marker.sh clear flows; bash scripts/gate-marker.sh clear axe
    echo "FAILED: e2e dependencies differ from the lock file, nothing was run"
    exit 1
  fi
fi
if [ "${FLOWS_AI_MOCK:-on}" = "on" ]; then
  sh scripts/ai-mock.sh on || exit 1
  trap 'sh scripts/ai-mock.sh off >/dev/null 2>&1' EXIT
fi
failed=""
ROOT="$PWD"
mkdir -p "$ROOT/.gate"
cd e2e || exit 1
for f in "$@"; do
  echo "== $f"
  node "scripts/$f.mjs" 2>&1 | tee "$ROOT/.gate/flow-last.txt"
  rc=${PIPESTATUS[0]}
  if [ "$rc" -ne 0 ]; then failed="$failed $f"; fi
  # the axe scan is its own gate check (D-141): its pass count comes from its own summary line
  if [ "$f" = "check-app-axe" ]; then bash "$ROOT/scripts/gate-marker.sh" from-file axe "$rc" "$ROOT/.gate/flow-last.txt"; fi
done
# Gate marker for the flows (D-141): every script of this run passed -> the marker lists them (it adds up with earlier clean runs of the
# same commit); one failure removes it. An empty run writes nothing.
if [ -n "$failed" ]; then bash "$ROOT/scripts/gate-marker.sh" clear flows
elif [ "$#" -gt 0 ]; then
  scope="$(printf '%s,' "$@")"; scope="${scope%,}"
  bash "$ROOT/scripts/gate-marker.sh" write flows "$#" "$scope"
fi
if [ -n "$failed" ]; then echo "FAILED:$failed"; fi
# number of failed scripts, at most 255
set -- $failed
exit "$#"
