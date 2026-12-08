#!/usr/bin/env bash
# The Python checks of the CI frontend job, in ONE script that CI and the local frontend gate both call (D-133, D-141), so a check cannot pass
# locally and fail in CI (the contrast count in test_design_scripts.py did exactly that): generated CSS in sync, no hex outside the token
# file, the AI gradient rule, token and app contrast, and every test under scripts/tests. Exit code 0 only when all pass.
set -u
cd "$(dirname "$0")/.." || exit 1
PY="${PYTHON:-python3}"
"$PY" --version >/dev/null 2>&1 || PY=python   # on Windows python3 can be the store stub
failed=0
run() { echo "== $*"; "$@" || { echo "FAILED: $*"; failed=1; }; }
run "$PY" scripts/build_globals_css.py --check
run "$PY" scripts/build_tokens_css.py --check
run "$PY" scripts/check_no_hex.py
run "$PY" scripts/check_ai_gradient.py
run "$PY" scripts/check_contrast_v2.py --no-report
run "$PY" scripts/check_contrast_v2.py --app --no-report
run "$PY" -m unittest discover scripts/tests
exit "$failed"
