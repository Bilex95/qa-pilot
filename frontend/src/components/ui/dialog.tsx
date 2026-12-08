"use client";

import { useId, useRef, type ReactNode } from "react";

import { IconX } from "@/components/icons";
import { useFocusTrap } from "@/lib/use-focus-trap";

import { Button } from "./button";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
};

/**
 * Modal dialog in the locked design (.modal-back, .modal). Focus moves into the dialog, Tab stays inside it,
 * Escape and a click on the backdrop close it, and focus returns to the control that opened it (NFR accessibility).
 */
export function Dialog({ title, onClose, children, footer }: DialogProps) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  useFocusTrap(box, { onEscape: onClose, initialFocus: "input, select, textarea" });

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={box}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <IconX />
          </Button>
        </div>
        {children}
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}
