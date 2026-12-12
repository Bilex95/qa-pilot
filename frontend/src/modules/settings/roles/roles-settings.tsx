"use client";

import { useMemo, useState } from "react";

import { IconInfo, IconLock, IconPlus, IconUsers } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { isApiError } from "@/lib/api/errors";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { DeleteRoleDialog } from "./delete-role-dialog";
import { gridColumns, usePermissionGrid, useRoleDetails, useRoles, type RoleDetail, type RoleSummary } from "./hooks";
import { PermissionGrid } from "./permission-grid";
import { RoleEditor, type EditorMode } from "./role-editor";

const BUILTIN_DESC: Record<string, string> = {
  org_admin: "Everything, including security, roles, data and billing.",
  qa_lead: "Runs the QA work: releases, workflow, fields, reports and imports.",
  qa_engineer: "Reports, tests and triages bugs.",
  developer: "Reports bugs and works the ones assigned to them.",
  viewer: "Reads everything. Cannot change anything.",
};

type Open = { kind: "editor"; mode: EditorMode; role?: RoleDetail } | { kind: "delete"; role: RoleSummary };

const members = (n: number) => `${n} ${n === 1 ? "member" : "members"}`;

/** The keys of a role for a read only person, by name: they may not ask for the grid (API-178 needs `role.manage`), so no descriptions. */
function ReadOnlyRole({ role, onClose }: { role: RoleDetail; onClose: () => void }) {
  return (
    <Dialog className="sheet-md" title={role.is_builtin ? `${role.name} (built in)` : role.name} onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}>
      <div className="modal-body">
        {role.description ? <p style={{ overflowWrap: "anywhere" }}>{role.description}</p> : null}
        <p className="small muted">{role.permission_keys.length} permissions. Only an Org Admin sees what each one allows.</p>
        <ul className="perm-keys">{role.permission_keys.map((k) => <li key={k}><span className="perm-key">{k}</span></li>)}</ul>
      </div>
    </Dialog>
  );
}

/**
 * SCR-31 Roles and permission grid (API-177, API-178, API-180 to API-182; REQ-099 to REQ-101). An Org Admin, or a custom role with
 * `role.manage`, creates, edits and deletes; a QA Lead (`member.list`) reads the lists. The API checks every request again.
 */
export function RolesSettings() {
  const org = useOrg();
  const manage = can(org, "role.manage");
  const roles = useRoles();
  const grid = usePermissionGrid(manage);
  const { details, ready, failed } = useRoleDetails(roles.data);
  const [open, setOpen] = useState<Open>();
  const columns = useMemo(() => gridColumns(details), [details]);

  if (roles.isLoading || (roles.data && !ready && !failed) || (manage && grid.isLoading)) return <LoadingPanel rows={8} />;
  if (roles.isError || !roles.data || failed || (manage && (grid.isError || !grid.data))) {
    const err = roles.error ?? grid.error;
    return <ErrorState what="the roles" requestId={isApiError(err) ? err.requestId : undefined}
      onRetry={() => { void roles.refetch(); void grid.refetch(); }} />;
  }

  const builtIn = roles.data.filter((r) => r.is_builtin);
  const custom = roles.data.filter((r) => !r.is_builtin);
  const detailOf = (r: RoleSummary) => details.find((d) => d.id === r.id);
  const edit = (mode: EditorMode, r?: RoleSummary) => setOpen({ kind: "editor", mode, role: r ? detailOf(r) : undefined });

  return (
    <div className="set-cards">
      {manage ? null : (
        <div className="banner info set-ro-banner"><IconInfo /><div><b>Read only.</b> You can see the roles and what each one holds. Only an Org Admin creates, edits or deletes roles.</div></div>
      )}
      <section className="panel">
        <div className="panel-head"><h2>Built in roles</h2><span className="small muted">Five roles, read only</span></div>
        <ul className="set-rolelist">
          {builtIn.map((r) => (
            <li key={r.id} data-role={r.key}>
              <div className="grow">
                <b>{r.name}</b> <span className="set-lock"><IconLock aria-hidden="true" />Built in</span>
                <div className="small muted">{BUILTIN_DESC[r.key] ?? r.description}</div>
              </div>
              <span className="small">{members(r.member_count)}</span>
              <Button size="sm" aria-label={`View ${r.name} permissions`} onClick={() => edit("view", r)}>View</Button>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Custom roles</h2>
          {manage ? <Button size="sm" variant="primary" onClick={() => edit("new")}><IconPlus aria-hidden="true" />New role</Button> : null}
        </div>
        <ul className="set-rolelist">
          {custom.length ? custom.map((r) => (
            <li key={r.id} data-role={r.key}>
              <div className="grow">
                <b style={{ overflowWrap: "anywhere" }}>{r.name}</b>{r.member_count ? <> <span className="badge st-in_progress">In use</span></> : null}
                <div className="small muted" style={{ overflowWrap: "anywhere" }}>
                  {r.description ? `${r.description} ` : ""}{r.copied_from_key ? `Based on ${builtIn.find((b) => b.key === r.copied_from_key)?.name ?? r.copied_from_key}. ` : ""}{r.permission_count} permissions.
                </div>
              </div>
              <span className="small">{members(r.member_count)}</span>
              {manage ? (
                <div className="row">
                  <Button size="sm" aria-label={`Edit ${r.name}`} onClick={() => edit("edit", r)}>Edit</Button>
                  <Button size="sm" aria-label={`Duplicate ${r.name}`} onClick={() => edit("copy", r)}>Duplicate</Button>
                  <Button size="sm" variant="danger" aria-label={`Delete ${r.name}`} onClick={() => setOpen({ kind: "delete", role: r })}>Delete</Button>
                </div>
              ) : (
                <Button size="sm" aria-label={`View ${r.name} permissions`} onClick={() => edit("view", r)}>View</Button>
              )}
            </li>
          )) : (
            <li>
              <div className="state-box" style={{ width: "100%" }}>
                <IconUsers className="big" />
                <h2>No custom roles yet</h2>
                <p>The five built in roles cover most teams. Create a custom role when someone needs something in between, for example release work without admin access.</p>
                {manage ? <Button variant="primary" onClick={() => edit("new")}><IconPlus aria-hidden="true" />New role</Button> : null}
              </div>
            </li>
          )}
        </ul>
        <div className="panel-body" style={{ borderTop: "1px solid var(--border)" }}>
          <p className="hint">A custom role never grants more than the person who creates it has. Keys reserved to Org Admin (remove members, transfer ownership, delete the workspace) can never be given. A role in use cannot be deleted until its members are moved.</p>
        </div>
      </section>
      {manage && grid.data ? (
        <section className="panel">
          <div className="panel-head"><h2>Compare the permissions</h2></div>
          <div className="panel-body"><PermissionGrid permissions={grid.data} columns={columns} /></div>
        </section>
      ) : (
        <section className="panel">
          <div className="panel-head"><h2>Permissions of each role</h2></div>
          <div className="panel-body">
            <p className="hint">Open View on a role to see the permission keys it holds.</p>
          </div>
        </section>
      )}
      {open?.kind === "editor" && (grid.data || open.mode === "view") ? (
        <RoleEditorHost open={open} permissions={grid.data} builtins={details.filter((d) => d.is_builtin)} columns={columns}
          onClose={() => setOpen(undefined)} onCopy={(r) => setOpen({ kind: "editor", mode: "copy", role: r })} />
      ) : null}
      {open?.kind === "delete" ? <DeleteRoleDialog role={open.role} onClose={() => setOpen(undefined)} /> : null}
    </div>
  );
}

function RoleEditorHost({ open, permissions, builtins, columns, onClose, onCopy }: {
  open: Extract<Open, { kind: "editor" }>;
  permissions: ReturnType<typeof usePermissionGrid>["data"];
  builtins: RoleDetail[];
  columns: ReturnType<typeof gridColumns>;
  onClose: () => void;
  onCopy: (r: RoleDetail) => void;
}) {
  if (permissions) {
    return <RoleEditor mode={open.mode} role={open.role} permissions={permissions} builtins={builtins} columns={columns} onClose={onClose} onCopy={onCopy} />;
  }
  return <ReadOnlyRole role={open.role!} onClose={onClose} />;
}
