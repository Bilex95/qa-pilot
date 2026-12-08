# Blockers

Each entry: exact error, what was tried, exact steps for the human, fallback chosen.

None open.

## Watch item (not a blocker): gate pytest looked hung behind `| tail` (I-25, I-26)
* **Symptom reported by I-25:** `gate.ps1 -Only python` and `py-checks.sh` showed no output and were abandoned twice; the same pytest run directly finished in 3 minutes.
* **Tried in I-26 (two runs):** the first stopped at a ruff error, the second ran the old script to the end in 3.5 minutes with the pipe, so the hang did not reproduce. The cause that fits: `| tail -15` prints nothing until pytest ends, the full suite is 3.5 to 7 minutes, and a caller with a shorter wait took the silence for a hang; `tail -15` also hid the failure lines.
* **Fix (D-119):** pytest output goes to `.gate/pytest-full.txt`, the console shows FAILED and summary lines, and `timeout` (default 1500 s, `PYTEST_TIMEOUT`) ends a real hang with exit 124 and a message. Later runs through the new script finished in about 7 minutes with no hang. If a run is ever silent for more than the limit, look at `.gate/pytest-full.txt` first.
