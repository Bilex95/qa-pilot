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
import { useOrg } from "@/modules/shell/org-context";

import type { RoleDetail } from "./hooks";
import { PermissionGrid, type GridColumn, type Perm } from "./permission-grid";

export type EditorMode = "new" | "copy" | "edit" | "view";
type BuiltinKey = NonNullable<Schemas["RoleCreateIn"]["copied_from_key"]>;

const RESERVED_WHY = "Reserved to Org Admin. A custom role can never hold this.";
const LACKS_WHY = "You do not hold this permission, so you cannot give it.";

/**
 * SCR-32 Role editor (API-179, API-181; REQ-100, REQ-101). The grid disables every key the editor lacks and every reserved key and says
 * why; a key the role already holds but the editor lacks stays as it is and is sent back unchanged, so a rename never strips it. The
 * server checks the limit again (403 `role_exceeds_creator`) and the keys it names are switched off here. Under 768 px the dialog is a
 * full screen sheet with a select all box for each area.
 */
export function RoleEditor({ mode, role, permissions, builtins, columns, onClose, onCopy }: {
  mode: EditorMode;
  role?: RoleDetail;
  permissions: Perm[];
  builtins: RoleDetail[];
  columns: GridColumn[];
  onClose: () => void;
  onCopy?: (role: RoleDetail) => void;
}) {
  const org = useOrg();
  const qc = useQueryClient();
  const toast = useToast();
  const readOnly = mode === "view";
  const why = (p: Perm) => (p.reserved ? RESERVED_WHY : !p.held_by_me ? LACKS_WHY : undefined);

  const [name, setName] = useState(mode === "copy" ? `${role?.name ?? ""} copy`.slice(0, 40) : mode === "new" ? "" : (role?.name ?? ""));
  const [description, setDescription] = useState(mode === "new" ? "" : (role?.description ?? ""));
  const [from, setFrom] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => {
    const keys = new Set(role?.permission_keys ?? []);
    if (mode === "copy") for (const p of permissions) if (why(p)) keys.delete(p.key); // a copy only starts with what the editor may give
    return keys;
  });
  const [nameError, setNameError] = useState<string>();
  const [problem, setProblem] = useState<{ kind: "error" | "warn"; text: string }>();

  const save = useMutation({
    mutationFn: (body: { name: string; description: string; permission_keys: string[]; copied_from_key?: BuiltinKey }) =>
      mode === "edit" && role
        ? unwrap(api.PATCH("/api/v1/orgs/{org_id}/roles/{role_id}", { params: { path: { org_id: org.id, role_id: role.id } },
            body: { name: body.name, description: body.description, permission_keys: body.permission_keys } }))
        : unwrap(api.POST("/api/v1/orgs/{org_id}/roles", { params: { path: { org_id: org.id } }, body })),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["roles", org.id] }), qc.invalidateQueries({ queryKey: ["role", org.id] })]);
      toast(mode === "edit" ? "Role saved. Changes apply on the next request of its members." : "Role created");
      onClose();
    },
    onError: (err) => {
      if (isApiError(err, "role_exceeds_creator")) {
        const keys = Array.isArray((err.details as { keys?: string[] })?.keys) ? (err.details as { keys: string[] }).keys : [];
        setSelected((s) => new Set([...s].filter((k) => !keys.includes(k))));
        setProblem({ kind: "error", text: `You cannot give permissions you do not hold (role_exceeds_creator). ${keys.join(", ")} ${keys.length === 1 ? "was" : "were"} switched off. Review the grid and save again.` });
      } else if (isApiError(err) && err.fieldErrors().name) {
        setNameError(err.fieldErrors().name);
      } else if (isApiError(err) && err.fieldErrors().permission_keys) {
        setProblem({ kind: "error", text: err.fieldErrors().permission_keys ?? "Some permissions are not valid." });
      } else if (isApiError(err, "builtin_role_immutable")) {
        setProblem({ kind: "error", text: "Built in roles cannot be changed or deleted (builtin_role_immutable)." });
      } else if (isApiError(err, "not_found")) {
        setProblem({ kind: "error", text: "This role was deleted by someone else. Close this window and check the list." });
      } else {
        setProblem({ kind: "error", text: "Could not save the role. Check your connection and try again." });
      }
    },
  });

  function startFrom(id: string) {
    setFrom(id);
    const source = builtins.find((b) => b.id === id);
    if (!source) return;
    // the keys the editor may give come from the chosen role; keys already on this role that the editor cannot change stay
    const kept = [...selected].filter((k) => { const p = permissions.find((x) => x.key === k); return p ? !!why(p) : false; });
    const added = source.permission_keys.filter((k) => { const p = permissions.find((x) => x.key === k); return p ? !why(p) : false; });
    setSelected(new Set([...kept, ...added]));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (save.isPending || readOnly) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setNameError("Use 2 to 40 characters.");
      return;
    }
    setNameError(undefined);
    setProblem(undefined);
    const source = builtins.find((b) => b.id === from);
    save.mutate({
      name: trimmed, description: description.trim(), permission_keys: [...selected].sort(),
      ...(mode !== "edit" && source ? { copied_from_key: source.key as BuiltinKey } : {}),
      ...(mode === "copy" && !source && role?.copied_from_key ? { copied_from_key: role.copied_from_key as BuiltinKey } : {}),
    });
  }

  const title = mode === "new" ? "New role" : mode === "copy" ? "Duplicate role" : mode === "view" ? `${role?.name ?? "Role"} (built in)` : `Edit role: ${role?.name ?? ""}`;
  const limited = !readOnly && permissions.some((p) => !p.held_by_me && !p.reserved);

  return (
    <Dialog
      className="wide"
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{readOnly ? "Close" : "Cancel"}</Button>
          {readOnly && role && onCopy ? <Button variant="primary" onClick={() => onCopy(role)}>Copy into a new role</Button> : null}
          {readOnly ? null : (
            <Button variant="primary" type="submit" form="role-editor-form" disabled={save.isPending}>
              {save.isPending ? <Spinner /> : null}
              Save role
            </Button>
          )}
        </>
      }
    >
      <form id="role-editor-form" className="modal-body" onSubmit={submit} noValidate
        {...(readOnly ? { tabIndex: 0, role: "region", "aria-label": `Permissions of ${role?.name ?? "the role"}, scrolls` } : {})}>
        {readOnly ? <Banner kind="info"><b>Built in roles cannot be changed or deleted</b> (builtin_role_immutable). You can copy this one into a new custom role and change the copy.</Banner> : null}
        {problem ? <Banner kind={problem.kind}><div role="alert">{problem.text}</div></Banner> : null}
        {limited ? <Banner kind="info">A role you create never grants more than you have, so the rows you lack are switched off and say why.</Banner> : null}
        {mode === "edit" && role && role.member_count > 0 ? (
          <Banner kind="info">{role.member_count} {role.member_count === 1 ? "member uses" : "members use"} this role. Changes apply on their next request.</Banner>
        ) : null}
        <div className="grid g2">
          <Field id="re-name" label="Name" error={nameError} hint="2 to 40 characters, unique in this workspace.">
            {(aria) => (
              <Input {...aria} value={name} maxLength={40} autoComplete="off" disabled={readOnly}
                onChange={(e) => { setName(e.target.value); if (nameError) setNameError(undefined); }} />
            )}
          </Field>
          {readOnly ? null : (
            <Field id="re-from" label="Start from" hint="Copies that role's permissions into the grid. You can change every row.">
              {(aria) => (
                <Select {...aria} value={from} onChange={(e) => startFrom(e.target.value)}>
                  <option value="">{mode === "new" ? "Nothing" : "Keep as it is"}</option>
                  {builtins.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              )}
            </Field>
          )}
        </div>
        <Field id="re-desc" label="Description">
          {(aria) => (
            <Input {...aria} value={description} maxLength={200} autoComplete="off" disabled={readOnly}
              onChange={(e) => setDescription(e.target.value)} />
          )}
        </Field>
        <PermissionGrid
          permissions={permissions}
          columns={columns.filter((c) => c.id.startsWith("builtin:"))}
          edit={{
            selected: readOnly && role ? new Set(role.permission_keys) : selected,
            why: readOnly ? () => undefined : why, readOnly,
            onToggle: (key, on) => setSelected((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; }),
            onToggleArea: (keys, on) => setSelected((s) => { const n = new Set(s); for (const k of keys) { if (on) n.add(k); else n.delete(k); } return n; }),
          }}
        />
      </form>
    </Dialog>
  );
}
