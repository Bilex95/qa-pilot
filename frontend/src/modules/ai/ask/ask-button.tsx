"use client";

import { useSyncExternalStore } from "react";

import { IconSpark } from "@/components/icons";

import { useAsk } from "./ask-context";

const subscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** The AI icon of the top bar (REQ-067, REQ-075): on every signed in page, also when AI is off (the panel then says why). */
export function AskButton() {
  const { open, toggle } = useAsk();
  const mac = useSyncExternalStore(subscribe, isMac, () => false);
  const shortcut = mac ? "⌘ K" : "Ctrl K";
  return (
    <button type="button" className="ai-btn" data-slot="ai-icon" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? "ai-drawer" : undefined}
      aria-keyshortcuts="Control+K Meta+K" aria-label={`Ask QA Pilot ${shortcut}`} title={`Ask QA Pilot (${shortcut})`} onClick={toggle}>
      <IconSpark />
      <span className="ai-btn-text">Ask QA Pilot</span>{" "}
      {/* the hint is visible text, so the accessible name carries it too; the space above keeps the two words apart (Label in Name, D-149) */}
      <kbd>{shortcut}</kbd>
    </button>
  );
}
