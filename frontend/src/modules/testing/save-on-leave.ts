"use client";

import { useEffect, useRef } from "react";

import { API_URL } from "@/lib/env";
import { currentAccessToken } from "@/lib/session/token-store";

/** A result edit that has been typed but not sent yet (the person has not left the field). */
export type UnsentResult = { path: string; body: { result: "fail"; failed_step_index: number; actual_result: string } };

/**
 * Send one edit so that it survives the page going away (`keepalive`). Best effort: the access token in memory is used as it is, there
 * is no time to refresh it. Used only when the page is being hidden or closed with text that was never sent (D-138).
 */
export function sendWhileLeaving(item: UnsentResult): void {
  const token = currentAccessToken();
  try {
    void fetch(`${API_URL}${item.path}`, {
      method: "PATCH", keepalive: true,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(item.body),
    }).catch(() => undefined);
  } catch {
    /* nothing more can be done while the page goes away */
  }
}

/**
 * Keeps typed but unsent results from being lost (D-138): when the tab is hidden or closed they are sent with `keepalive`, and the
 * browser asks before leaving while anything is unsent, still being saved, or failed to save. `unsent` and `busy` are read when the
 * event happens, so they can read refs and the query client.
 */
export function useSaveOnLeave(unsent: () => UnsentResult[], busy: () => boolean): void {
  const read = useRef({ unsent, busy });
  useEffect(() => { read.current = { unsent, busy }; });
  useEffect(() => {
    const flush = () => { for (const item of read.current.unsent()) sendWhileLeaving(item); };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (read.current.unsent().length || read.current.busy()) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);
}
