# I-98 Stage 8: Several tabs share one session refresh (BL-077)

**Stage:** 8 | **Size:** S (small, about 1 hour) | **Batch:** 8.4b, right after I-35 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Built (2 Dec 2026, D-142)

## Goal

A person with several tabs open, or several tabs loading at once on a slow connection, is never signed out because two tabs refreshed the same rotating refresh token at the same time (HIGH, BL-077; found by the probe of D-138, flaky entry 5).

## Requirements touched

Session handling as decided in D-010 (refresh rotation with reuse detection). No new requirement id and no new endpoint.

## Scope

* Browser: `frontend/src/lib/session/token-store.ts` takes a Web Locks lock (`navigator.locks.request("qap-refresh")`) around the refresh. Inside the lock it first checks whether another tab already stored a fresh access token (a `BroadcastChannel` message carries the token and its expiry), so only one tab calls the refresh endpoint. Without Web Locks the old behaviour stays (one refresh per tab).
* Server: a rotated refresh token used again inside the grace window gets the successor for the whole round trip (D-010 already allows this; the window is measured with a throttled two tab test and widened only if the measurement needs it). Reuse outside the window still ends every session.
* Test: a flow `check-session-tabs-flow.mjs` opens 6 tabs of one browser context at once under 400 ms latency (CDP) and expects no sign in screen in any of them; a pytest for the grace window; added to the CI flow jobs.

## Not in this issue

Cross device sessions, session lists (Stage 9), SSO.

## Definition of done

* The six tab flow passes on the production build (`scripts/prod-flows.ps1`) and in CI; pytest, ruff, mypy, lint, typecheck, build pass.
* Decision recorded in `docs/DECISIONS.md`, BL-077 closed, `PROGRESS.md` and this DAG updated.

## Review (2 Dec 2026, D-142)

* **Cause:** the 30 s grace of D-039 let an older refresh token through only while its successor was unused. In a context with several tabs a second tab already used the successor, so a third tab carrying the first token got 401 and went to `/login`.
* **Built:** browser lock (`qap-refresh`) and broadcast (`qap-session`) in `token-store.ts`, a 401 forces a real refresh (`client.ts` passes the rejected token); server resolves an older token inside the window to the head of its chain; the window is the setting `REFRESH_GRACE_SECONDS` (default 20, 5 to 30). No endpoint changed, so no OpenAPI or Postman change.
* **Regression flow `check-session-tabs-flow.mjs`:** 3 rounds of 6 tabs of one context opened at once, then reloaded at once, 400 ms latency. Before the fix on the production build: 15 of 36 tab checks ended on the sign in screen. After: 0 of 36. In the first CI flows job and in `run-flows.ps1`.
* **Tests:** 5 new pytest cases (head of chain inside the window, reuse outside, logout ends the chain, just inside and just outside the edge with a controllable clock) replace the one old case that expected 401 inside the window.
* **Checks:** conventions checked 22, skipped 190 of 212 (no endpoint changed). The run-save probe already signs in once per context (D-138), so it was not changed.
