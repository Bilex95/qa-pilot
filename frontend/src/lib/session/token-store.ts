/**
 * Access token kept in memory only (D-010, D-039). The refresh token lives in an httpOnly cookie that only the
 * Next.js session route handlers can read.
 */
let accessToken: string | null = null;
let expiresAt = 0;
let inflight: Promise<string | null> | null = null;
const listeners = new Set<(token: string | null) => void>();

export function setAccessToken(token: string | null, expiresInSeconds = 0): void {
  accessToken = token;
  expiresAt = token ? Date.now() + expiresInSeconds * 1000 : 0;
  listeners.forEach((l) => l(token));
}

export function onTokenChange(listener: (token: string | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Several tabs of one browser share one rotating refresh cookie (D-142, BL-077). A Web Locks lock lets one tab refresh at a
 * time, and a BroadcastChannel hands the new access token to the other tabs, which adopt it instead of refreshing again.
 * Without Web Locks or BroadcastChannel each tab refreshes by itself, as before (the server accepts that inside its window).
 */
type TokenMessage = { type: "token"; token: string; expiresAt: number };
const channel: BroadcastChannel | null = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("qap-session");
if (channel) {
  channel.onmessage = (ev: MessageEvent<TokenMessage>) => {
    const m = ev.data;
    if (m?.type !== "token" || typeof m.token !== "string" || m.expiresAt <= expiresAt) return;
    accessToken = m.token;
    expiresAt = m.expiresAt;
    listeners.forEach((l) => l(m.token));
  };
}

function isFresh(): boolean {
  return !!accessToken && Date.now() < expiresAt - 30_000;
}

function hasLocks(): boolean {
  return typeof navigator !== "undefined" && !!navigator.locks && typeof navigator.locks.request === "function";
}

async function doRefresh(stale: string | null): Promise<string | null> {
  if (!hasLocks()) return callRefresh();
  return navigator.locks.request("qap-refresh", async () => {
    // Another tab refreshed while this one waited for the lock: adopt its token (not the one the caller found rejected)
    if (isFresh() && accessToken !== stale) return accessToken;
    return callRefresh();
  });
}

async function callRefresh(): Promise<string | null> {
  // One retry: another tab may have rotated the cookie a moment ago (backend grace window, D-039)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch("/api/session/refresh", { method: "POST", credentials: "same-origin" });
      if (res.ok) {
        const body = (await res.json()) as { access_token: string; expires_in: number };
        setAccessToken(body.access_token, body.expires_in);
        try {
          channel?.postMessage({ type: "token", token: body.access_token, expiresAt } satisfies TokenMessage);
        } catch {
          /* a closed channel only means the other tabs refresh by themselves */
        }
        return body.access_token;
      }
      if (res.status !== 401 || attempt === 1) break;
    } catch {
      break;
    }
    await sleep(350);
  }
  setAccessToken(null);
  return null;
}

/** Share one refresh between every caller on the page (React strict mode mounts twice). */
export function refreshAccessToken(stale: string | null = null): Promise<string | null> {
  if (!inflight) inflight = doRefresh(stale).finally(() => (inflight = null));
  return inflight;
}

export async function getAccessToken(): Promise<string | null> {
  if (isFresh()) return accessToken;
  return refreshAccessToken(accessToken);
}

export function currentAccessToken(): string | null {
  return accessToken;
}
