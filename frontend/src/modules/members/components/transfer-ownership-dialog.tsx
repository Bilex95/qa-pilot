"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { Button, Spinner } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Banner } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api, unwrap, type Schemas } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { useSession } from "@/lib/session/session-provider";
import { useOrg } from "@/modules/shell/org-context";

type Member = Schemas["MemberOut"];

const CONFIRM_WORD = "transfer";

/**
 * Transfer ownership (API-188, REQ-103). Only the owner opens it. The new owner is an active Org Admin; the owner types a word and
 * their password again. The password lives only in this component's state and leaves it when the dialog closes.
 */
export function TransferOwnershipDialog({ admins, onClose }: { admins: Member[]; onClose: () => void }) {
  const org = useOrg();
  const qc = useQueryClient();
  const toast = useToast();
  const { reloadMe } = useSession();
  const [target, setTarget] = useState(admins[0]?.membership_id ?? "");
  const [word, setWord] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const none = admins.length === 0;
  const ready = !none && target !== "" && word.trim().toLowerCase() === CONFIRM_WORD && password !== "";

  const transfer = useMutation({
    gcTime: 0,
    mutationFn: () =>
      unwrap(api.POST("/api/v1/orgs/{org_id}/ownership-transfer", {
        params: { path: { org_id: org.id } },
        body: { target_membership_id: target, password },
      })),
    onSuccess: async () => {
      const name = admins.find((a) => a.membership_id === target)?.user.full_name ?? "the new owner";
      setPassword("");
      await Promise.all([reloadMe(), qc.invalidateQueries({ queryKey: ["members", org.id] })]);
      toast(`${name} is now the owner`);
      onClose();
    },
    onError: (err) => {
      setPassword("");
      if (isApiError(err, "wrong_password")) setError("The password is not correct. Ownership did not change.");
      else if (isApiError(err, "owner_required")) setError("Only the owner can transfer ownership. Reload the page.");
      else if (isApiError(err, "not_found") || isApiError(err, "validation_error")) {
        setError("That person is no longer an active Org Admin. Close this and try again.");
      } else setError("Could not transfer ownership. Try again.");
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || transfer.isPending) return;
    setError(undefined);
    transfer.mutate();
  }

  function close() {
    setPassword("");
    transfer.reset();
    onClose();
  }

  return (
    <Dialog
      className="sheet-md"
      title="Transfer ownership"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" type="submit" form="transfer-form" disabled={!ready || transfer.isPending}>
            {transfer.isPending ? <Spinner /> : null}
            Transfer ownership
          </Button>
        </>
      }
    >
      <form id="transfer-form" className="modal-body" onSubmit={submit} noValidate>
        <Banner kind="warn">
          You stay an Org Admin, but you stop being the owner. Only the owner can delete the workspace or transfer it again. This is
          recorded in the audit log.
        </Banner>
        {none ? (
          <Banner kind="error">
            <b>There is no one to transfer to.</b> The new owner must be an active Org Admin. Make a member an Org Admin first.
          </Banner>
        ) : null}
        {error ? <Banner kind="error">{error}</Banner> : null}
        <Field id="tr-to" label="New owner">
          {(aria) => (
            <Select {...aria} value={target} disabled={none} onChange={(e) => setTarget(e.target.value)}>
              {none ? <option value="">No active Org Admin</option> : null}
              {admins.map((a) => <option key={a.membership_id} value={a.membership_id}>{a.user.full_name} (Org Admin)</option>)}
            </Select>
          )}
        </Field>
        <Field id="tr-word" label={<>Type <span className="mono">{CONFIRM_WORD}</span> to confirm</>}>
          {(aria) => (
            <Input {...aria} className="mono" autoComplete="off" value={word} disabled={none} onChange={(e) => setWord(e.target.value)} />
          )}
        </Field>
        <Field id="tr-pass" label="Your password">
          {(aria) => (
            <Input {...aria} type="password" autoComplete="current-password" value={password} disabled={none}
              aria-invalid={error ? true : aria["aria-invalid"]} onChange={(e) => setPassword(e.target.value)} />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
