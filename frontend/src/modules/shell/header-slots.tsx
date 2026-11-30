"use client";

import { useState } from "react";

import { IconBell, IconSpark } from "@/components/icons";
import { Banner, EmptyState } from "@/components/ui/feedback";
import { Sheet } from "@/components/ui/sheet";
import { initials } from "@/lib/utils";

/**
 * Slot for the AI icon in the top bar (REQ-067). The working Ask QA Pilot button and panel arrive with I-36; until then the
 * slot shows the gradient mark, which is one of the few places the AI gradient may appear. It is not a control, so it is not
 * in the tab order.
 */
export function AiSlot() {
  return (
    <span className="ai-slot" data-slot="ai-icon" role="img" aria-label="AI assistant, Ask QA Pilot arrives with the AI panel">
      <IconSpark />
    </span>
  );
}

/**
 * Notification bell (slot for I-52): a real button with a 44 px target that opens the notifications sheet. The count badge shows
 * only when there is something unread; the number is always in the accessible name.
 */
export function NotificationsBell({ unread = 0 }: { unread?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn ghost icon-btn bell" data-slot="notifications" aria-haspopup="dialog" aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications, none unread"} onClick={() => setOpen(true)}>
        <IconBell />
        {unread ? <span className="badge-count" aria-hidden="true">{unread}</span> : null}
      </button>
      {open ? (
        <Sheet title="Notifications" onClose={() => setOpen(false)}>
          <EmptyState icon={IconBell} title="You are all caught up">
            Mentions, assignments and release news will appear here.
          </EmptyState>
        </Sheet>
      ) : null}
    </>
  );
}

/** Organisation logo slot: the workspace initials until a logo upload exists (Settings, Stage 9). */
export function OrgLogo({ name }: { name: string }) {
  return <span className="org-badge" data-slot="org-logo" aria-hidden="true">{initials(name)}</span>;
}

/** Banner slot under the top bar. Shown only on a demo deployment (NEXT_PUBLIC_DEMO_MODE=1, set at build time; no secret). */
export function DemoBanner() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "1") return null;
  return (
    <div className="demo-banner" data-slot="demo-banner" role="status">
      <Banner kind="info">This is a demo workspace with sample data. It resets every night at 03:00 UTC.</Banner>
    </div>
  );
}
