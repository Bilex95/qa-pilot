"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";

import { IconSpark, IconX } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { useAsk } from "./ask-context";
import { ChatTab } from "./chat-tab";
import { InstructionsTab } from "./instructions-tab";
import { SetupTab } from "./setup-tab";

const NARROW = "(max-width: 1024px)";
const watchWidth = (change: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

const TABS = [["chat", "Chat"], ["instructions", "Instructions"], ["setup", "Setup"]] as const;
type Tab = (typeof TABS)[number][0];

/**
 * The Ask QA Pilot panel (SCR-23, REQ-076). On wide screens a side panel that leaves the page usable (D-112); at 1024 px and below it
 * fills the screen, is modal and traps focus. Focus starts in the message field; Escape closes it; focus goes back to the opener.
 */
export function AskPanel({ pathname }: { pathname: string }) {
  const { close } = useAsk();
  const narrow = useSyncExternalStore(watchWidth, () => window.matchMedia(NARROW).matches, () => false);
  const [tab, setTab] = useState<Tab>("chat");
  const box = useRef<HTMLElement>(null);
  useFocusTrap(box, { onEscape: close, initialFocus: "#ai-q:not([disabled])", returnFocus: false, trap: narrow });

  // On a full screen sheet a link to a record would leave the panel on top of it: it closes when the page changes
  const first = useRef(pathname);
  useEffect(() => {
    if (first.current === pathname) return;
    first.current = pathname;
    if (window.matchMedia(NARROW).matches) close();
  }, [pathname, close]);

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const at = TABS.findIndex(([k]) => k === tab);
    const next = TABS[(at + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length]![0];
    setTab(next);
    document.getElementById(`aip-t-${next}`)?.focus();
  }

  return (
    <aside ref={box} id="ai-drawer" className="ai-drawer" role="dialog" aria-modal={narrow} aria-label="Ask QA Pilot">
      <div className="ai-drawer-head">
        <IconSpark />
        <h2><span className="ai-text">Ask QA Pilot</span></h2>
        <Button variant="ghost" size="icon" aria-label="Close AI panel" onClick={close}><IconX /></Button>
      </div>
      <div className="ai-pane">
        <div className="tabs" role="tablist" aria-label="Ask QA Pilot sections" onKeyDown={onTabKey}>
          {TABS.map(([key, label]) => (
            <button key={key} type="button" className="tab" role="tab" id={`aip-t-${key}`} aria-selected={tab === key} aria-controls="aip-p"
              tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="ai-pane" id="aip-p" role="tabpanel" aria-labelledby={`aip-t-${tab}`}>
          {tab === "chat" ? <ChatTab /> : tab === "instructions" ? <InstructionsTab /> : <SetupTab />}
        </div>
      </div>
    </aside>
  );
}
