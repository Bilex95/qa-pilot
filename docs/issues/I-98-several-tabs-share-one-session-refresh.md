# I-98 Stage 8: Several tabs share one session refresh (BL-077)

**Stage:** 8 | **Size:** S (small, about 1 hour) | **Batch:** 8.4b, right after I-35 (see [DAG V2](DAG_V2.md)) | **Branch:** `stage/8-design-and-ai` | **Status:** Planned (added by the owner on 2 Dec 2026; not built in the I-35 run)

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
