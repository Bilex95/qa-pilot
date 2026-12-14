"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Banner } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { api, unwrap } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { useOrg } from "@/modules/shell/org-context";

import type { RoleSummary } from "./hooks";

/**
 * Delete a custom role (API-182). A role that members hold cannot be deleted (409 `role_in_use`): the dialog says how many and sends the
 * Org Admin to Members to move them first. Moving them from here is BL-093.
 */
export function DeleteRoleDialog({ role, onClose }: { role: RoleSummary; onClose: () => void }) {
  const org = useOrg();
  const qc = useQueryClient();
  const toast = useToast();
  const [inUse, setInUse] = useState(role.member_count);
  const [failed, setFailed] = useState(false);

  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/orgs/{org_id}/roles/{role_id}", { params: { path: { org_id: org.id, role_id: role.id } } })),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["roles", org.id] });
      toast(`${role.name} deleted`);
      onClose();
    },
    onError: async (err) => {
      if (isApiError(err, "role_in_use")) {
        const n = (err.details as { member_count?: number } | undefined)?.member_count;
        setInUse(typeof n === "number" && n > 0 ? n : 1);
        await qc.invalidateQueries({ queryKey: ["roles", org.id] });
      } else if (isApiError(err, "not_found")) {
        await qc.invalidateQueries({ queryKey: ["roles", org.id] });
        onClose();
      } else {
        setFailed(true);
      }
    },
  });

  const base = `/o/${encodeURIComponent(org.slug)}`;
  const blocked = inUse > 0;
  return (
    <Dialog
      className="sheet-md"
      title={blocked ? `${role.name} is in use` : `Delete ${role.name}?`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{blocked ? "Close" : "Cancel"}</Button>
          {blocked ? (
            <Link className="btn primary" href={`${base}/settings/members`}>Open members</Link>
          ) : (
            <Button variant="primary" style={{ background: "var(--danger)", borderColor: "var(--danger)" }} disabled={remove.isPending}
              onClick={() => remove.mutate()}>
              {remove.isPending ? <Spinner /> : null}
              Delete role
            </Button>
          )}
        </>
      }
    >
      <div className="modal-body">
        {blocked ? (
          <Banner kind="warn">
            <b>This role cannot be deleted yet</b> (role_in_use). {inUse} {inUse === 1 ? "member has" : "members have"} it. Move them to another role on the Members screen first.
          </Banner>
        ) : (
          <p style={{ overflowWrap: "anywhere" }}>No member uses this role, so nothing else changes. This cannot be undone, but you can create the role again.</p>
        )}
        {failed ? <Banner kind="error">Could not delete the role. Check your connection and try again.</Banner> : null}
      </div>
    </Dialog>
  );
}
