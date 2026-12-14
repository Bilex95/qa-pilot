"use client";

import { Button, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/**
 * Confirm before turning a person's access off (API-183, REQ-102). The owner has no Deactivate button (and the last active Org Admin is
 * always the owner), so the prototype's last admin variant cannot be opened from the screen; the API still answers 409 `last_admin`
 * and the screen explains it in a message (D-162).
 */
export function DeactivateMemberDialog({ name, pending, onConfirm, onClose }: {
  name: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      className="sheet-md"
      title={`Deactivate ${name}?`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" style={{ background: "var(--danger)", borderColor: "var(--danger)" }} disabled={pending} onClick={onConfirm}>
            {pending ? <Spinner /> : null}
            Deactivate member
          </Button>
        </>
      }
    >
      <div className="modal-body">
        <p><b style={{ overflowWrap: "anywhere" }}>{name}</b> is signed out at once. They cannot sign in to this workspace until you reactivate them.</p>
        <ul className="set-list">
          <li>Their bugs, comments and history stay and keep their name.</li>
          <li>They no longer appear as an assignee option.</li>
          <li>Reactivating restores the same role.</li>
        </ul>
      </div>
    </Dialog>
  );
}
