"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Everything a keyboard can land on inside a popup. */
export const FOCUSABLE =
  "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

type Options = {
  /** Called on Escape. */
  onEscape: () => void;
  /** Where focus goes on open: a selector inside the container, or the first focusable thing when omitted. */
  initialFocus?: string;
  /** Put focus back on the control that opened the popup when it closes (default true, REQ-071). */
  returnFocus?: boolean;
  /**
   * False for a non modal side panel (the Ask QA Pilot panel on wide screens, D-112): Tab leaves it, and Escape closes it only when
   * nothing else took the key (a menu or a modal dialog opened above it). Default true.
   */
  trap?: boolean;
};

/**
 * One focus rule for every dialog and sheet (REQ-071, D-112): focus moves inside when the popup opens, Tab and Shift+Tab
 * stay inside it, Escape closes it, and focus returns to the control that opened it. Only mount it while the popup is open.
 */
export function useFocusTrap(container: RefObject<HTMLElement | null>, { onEscape, initialFocus, returnFocus = true, trap = true }: Options) {
  const escape = useRef(onEscape);
  useEffect(() => {
    escape.current = onEscape;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const box = container.current;
    // The first match that can take focus: a disabled field (the transfer dialog with no one to transfer to) is skipped
    const wanted = initialFocus ? [...(box?.querySelectorAll<HTMLElement>(initialFocus) ?? [])].find((el) => !el.matches(":disabled")) : null;
    const target = wanted ?? box?.querySelector<HTMLElement>(FOCUSABLE);
    // A panel that is still becoming visible (the mobile drawer fades its visibility in) cannot take focus on the first try
    let frame = 0;
    let tries = 0;
    const focusTarget = () => {
      target?.focus();
      if (target && document.activeElement !== target && tries++ < 12) frame = requestAnimationFrame(focusTarget);
    };
    focusTarget();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!trap && (e.defaultPrevented || document.querySelector('[aria-modal="true"]'))) return;
        e.stopPropagation();
        escape.current();
        return;
      }
      if (!trap || e.key !== "Tab" || !container.current) return;
      const items = [...container.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!container.current.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      if (returnFocus && opener && document.contains(opener)) opener.focus();
    };
  }, [container, initialFocus, returnFocus, trap]);
}
