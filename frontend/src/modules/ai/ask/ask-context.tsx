"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api, unwrap } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { useOrg } from "@/modules/shell/org-context";

import { AskPanel } from "./ask-panel";
import type { ChatOut, Proposal } from "./hooks";

/** One message of the conversation. It lives only in this browser tab (D-097): nothing here is written to storage. */
export type Turn = { role: "user"; text: string } | { role: "assistant"; answer: ChatOut };

export type ChatProblem =
  | { kind: "error"; message: string }
  | { kind: "rate"; message: string }
  | { kind: "limit"; message: string; resetAt: string | null }
  | { kind: "off"; message: string };

export type CardResult = { entity_type: string; id: string; count: number };

type Ask = {
  open: boolean;
  toggle: () => void;
  close: () => void;
  turns: Turn[];
  draft: string;
  setDraft: (v: string) => void;
  thinking: boolean;
  problem: ChatProblem | null;
  send: (text: string) => void;
  retry: () => void;
  /** A card as it is now (after an edit, a confirm or a decline), kept so closing the panel does not forget it. */
  setCard: (proposal: Proposal, result?: CardResult) => void;
  results: Record<string, CardResult>;
};

const AskContext = createContext<Ask | null>(null);

export function useAsk(): Ask {
  const ask = useContext(AskContext);
  if (!ask) throw new Error("useAsk outside AskProvider");
  return ask;
}

/** How long the composer stays closed after the per minute limit (the server's window is one minute). */
const RATE_WAIT_MS = 20_000;

export function AskProvider({ children }: { children: ReactNode }) {
  const org = useOrg();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [problem, setProblem] = useState<ChatProblem | null>(null);
  const [results, setResults] = useState<Record<string, CardResult>>({});
  const opener = useRef<HTMLElement | null>(null);

  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    // after the panel is gone: focus returns to whatever opened it (REQ-076), or the AI button when that is no longer there
    requestAnimationFrame(() => {
      const back = opener.current;
      if (back && back !== document.body && document.contains(back)) back.focus();
      else document.querySelector<HTMLElement>('[data-slot="ai-icon"]')?.focus();
    });
  }, []);
  const toggle = useCallback(() => (open ? close() : show()), [open, close, show]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // A dialog that uses the shortcut itself calls preventDefault; a modal dialog that is not this panel keeps the keyboard.
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k" || e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]:not(#ai-drawer)')) return;
      e.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const ask = useCallback(
    async (history: Turn[]) => {
      setThinking(true);
      setProblem(null);
      const messages = history.slice(-20).map((t) =>
        t.role === "user" ? { role: "user" as const, content: t.text } : { role: "assistant" as const, content: t.answer.reply.slice(0, 4000) || "(no answer)" });
      const key = /\/bugs\/([A-Za-z][A-Za-z0-9]*-\d+)$/.exec(window.location.pathname)?.[1];
      try {
        const answer = await unwrap(api.POST("/api/v1/orgs/{org_id}/ai/chat", {
          params: { path: { org_id: org.id } },
          body: { messages, page_context: { route: window.location.pathname.slice(0, 200), ...(key ? { entity_ref: key } : {}) } },
        }));
        setTurns((now) => [...now, { role: "assistant", answer }]);
      } catch (err) {
        const e = err instanceof ApiError ? err : new ApiError(0, "error", "Something went wrong.");
        if (e.code === "ai_limit_reached" || e.code === "daily_limit") {
          const resetAt = (e.details as { reset_at?: string } | undefined)?.reset_at ?? null;
          setProblem({ kind: "limit", message: e.message, resetAt });
        } else if (e.code === "rate_limited") {
          setProblem({ kind: "rate", message: e.message });
          setTimeout(() => setProblem((p) => (p?.kind === "rate" ? null : p)), RATE_WAIT_MS);
        } else if (e.code === "ai_disabled") setProblem({ kind: "off", message: e.message });
        else setProblem({ kind: "error", message: e.message });
      } finally {
        setThinking(false);
      }
    },
    [org.id],
  );

  const send = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, 4000);
      if (!clean || thinking) return;
      // A message that was never answered (error or limit) is replaced, so the conversation stays person, answer, person.
      const last = turns[turns.length - 1];
      const next: Turn[] = [...(last?.role === "user" ? turns.slice(0, -1) : turns), { role: "user", text: clean }];
      setTurns(next);
      setDraft("");
      void ask(next);
    },
    [turns, thinking, ask],
  );
  const retry = useCallback(() => {
    if (!thinking && turns[turns.length - 1]?.role === "user") void ask(turns);
  }, [thinking, turns, ask]);

  const setCard = useCallback((proposal: Proposal, result?: CardResult) => {
    setTurns((now) => now.map((t) =>
      t.role === "assistant" && t.answer.proposals.some((p) => p.id === proposal.id)
        ? { ...t, answer: { ...t.answer, proposals: t.answer.proposals.map((p) => (p.id === proposal.id ? proposal : p)) } }
        : t));
    if (result) setResults((now) => ({ ...now, [proposal.id]: result }));
  }, []);

  const value = useMemo<Ask>(
    () => ({ open, toggle, close, turns, draft, setDraft, thinking, problem, send, retry, setCard, results }),
    [open, toggle, close, turns, draft, thinking, problem, send, retry, setCard, results],
  );
  return (
    <AskContext.Provider value={value}>
      {children}
      {open ? <AskPanel pathname={pathname} /> : null}
    </AskContext.Provider>
  );
}
