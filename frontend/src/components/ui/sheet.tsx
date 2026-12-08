"use client";

import { useId, useRef, type ReactNode } from "react";

import { IconX } from "@/components/icons";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Button } from "./button";

type SheetProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Side the sheet slides from (default right). */
  side?: "right" | "left";
};

/**
 * Side sheet in the v2 style (.sheet-back, .sheet). It traps focus, closes on Escape and on a click outside it, and gives focus
 * back to the control that opened it (REQ-071). On touch widths it fills the screen width so no target falls outside it.
 */
export function Sheet({ title, onClose, children, side = "right" }: SheetProps) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box, { onEscape: onClose });
  return (
    <div className={`sheet-back ${side}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={box}>
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
            <IconX />
          </Button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
