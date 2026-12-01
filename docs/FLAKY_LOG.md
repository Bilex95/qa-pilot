# Flaky test log

One line per transient failure that passed on rerun. Rule (owner, 1 Dec 2026): a failure is logged here on its first occurrence with date, job and symptom. If the same failure happens a second time, open an issue for it with a root cause investigation. Never raise a timeout or add a blind retry to hide it (STAND_OUT_PROMPTS rule 4).

| # | Date | Where | Symptom | Rerun | Count | Status |
|---|---|---|---|---|---|---|
| 1 | 1 Dec 2026 | Local layout run on the production build (`scripts/prod-flows.ps1`, `check-app-layout.mjs`, 390 and 1440 px, 373 states), made by the I-28 builder before the push of `a6131bd`. Not a CI job: the CI run for that head (46546916825) passed all 18 jobs, including every layout shard. | A transient sign in timeout at the start of the layout check. | Passed on the second run. | 1 | Watching. A second occurrence, local or in CI, opens an issue. |

The exact step and the timeout text were not recorded by the builder; the next occurrence must capture the failing step name, the page URL, the elapsed time and whether the API answered (`/api/v1/system/health`).
