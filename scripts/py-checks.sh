#!/usr/bin/env bash
# Backend checks inside the running backend container: ruff, mypy, pytest. Run in WSL from any folder.
# Windows side: powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/py-checks.ps1
cd "$(dirname "$0")/.." || exit 1
# Tests always run on the mock AI provider through exec -e flags, so the dev backend container keeps its .env settings (D-086).
sh scripts/ai-mock.sh guard-env || exit 3
docker compose exec -T backend ruff check . || exit 1
docker compose exec -T backend mypy app || exit 1
# pytest writes to a file, not into `| tail`: a pipe to tail shows nothing until pytest ends, so a long run looked like a hang (I-25, D-116),
# and tail -15 cut off the failure lines. Now the full output is in .gate/pytest-full.txt, the console gets the failure lines and the
# summary, and a hard limit (PYTEST_TIMEOUT seconds, default 1500) ends a run that really hangs with exit 124 and a message.
mkdir -p .gate
timeout "${PYTEST_TIMEOUT:-1500}" docker compose exec -T -e QAP_TEST_MODE=1 -e AI_PROVIDER=mock -e AI_FALLBACK_PROVIDER= \
  -e ANTHROPIC_API_KEY= -e GEMINI_API_KEY= -e OPENAI_COMPAT_API_KEY= backend pytest -q -p no:cacheprovider > .gate/pytest-full.txt 2>&1
code=$?
grep -E '^(FAILED|ERROR) |[0-9]+ (passed|failed|error)' .gate/pytest-full.txt | tail -60
if [ "$code" -eq 124 ]; then echo "pytest TIMED OUT after ${PYTEST_TIMEOUT:-1500} s (see .gate/pytest-full.txt)"; fi
exit "$code"
