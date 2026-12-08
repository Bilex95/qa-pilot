#!/usr/bin/env sh
# Runs the Postman collection with Newman inside Docker, on the Compose network, so the whole run is one WSL session
# (I-24, D-048). It is a thin wrapper: the run itself is scripts/ci-newman.sh, the same script CI calls (D-133).
#
#   sh scripts/newman.sh            (inside WSL, or anywhere Docker is available)
#   powershell -File scripts/newman.ps1   (from Windows)
# Reads SEED_USER_PASSWORD from the environment or .env and never prints it. The exit code is Newman's.
cd "$(dirname "$0")/.." || exit 1
exec sh scripts/ci-newman.sh
