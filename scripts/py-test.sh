#!/usr/bin/env bash
# pytest on chosen paths inside the running backend container, the way CI runs it (scripts/ci-pytest.sh, D-133). Run in WSL from any folder.
#   sh scripts/py-test.sh app/modules/system -x
cd "$(dirname "$0")/.." || exit 1
sh scripts/ai-mock.sh guard-env || exit 3
CI_PYTEST_COMPOSE=1 exec bash scripts/ci-pytest.sh --show-capture=no --tb=short "$@"
