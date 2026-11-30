#!/usr/bin/env bash
# pytest on chosen paths inside the running backend container, always on the mock AI provider (D-086). Run in WSL from any folder.
#   sh scripts/py-test.sh app/modules/system -x
cd "$(dirname "$0")/.." || exit 1
sh scripts/ai-mock.sh guard-env || exit 3
exec timeout "${PYTEST_TIMEOUT:-1500}" docker compose exec -T -e QAP_TEST_MODE=1 -e AI_PROVIDER=mock -e AI_FALLBACK_PROVIDER= \
  -e ANTHROPIC_API_KEY= -e GEMINI_API_KEY= -e OPENAI_COMPAT_API_KEY= backend pytest -q -p no:cacheprovider --show-capture=no --tb=short "$@"
