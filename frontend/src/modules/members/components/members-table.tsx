"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api, unwrap, type Schemas } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { ROLE_NAMES, type BuiltinRole } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { formatDate, ROLE_ORDER } from "../schemas";

type Member = Schemas["MemberOut"];
type RoleSummary = Schemas["RoleOut"];

type Props = {
  items: Member[];
  /** May change roles (`member.update_role`): the role select, reset password and remove. */
  manage: boolean;
  /** May deactivate and reactivate (`member.deactivate`). */
  canDeactivate: boolean;
  myUserId: string | undefined;
  soleAdmin: boolean;
  /** The roles of the workspace (API-177), for the custom roles in the select. */
  roles: RoleSummary[] | undefined;
  onRemove: (member: Member) => void;
  onResetPassword: (member: Member) => void;
  onDeactivate: (member: Member) => void;
  onReactivate: (member: Member) => void;
};

export function MembersTable(props: Props) {
  return (
    <div className="table-wrap">
      <table className="t stackable">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Status</th>
            <th>Joined</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {props.items.map((m) => (
            <MemberRow key={m.membership_id} member={m} isMe={m.user.id === props.myUserId} {...props} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The select value: the role key for a built in role, `custom:<id>` for a custom one (so a built in value stays the plain key). */
const valueOf = (m: Pick<Member, "role" | "role_id">) => (m.role === "custom" ? `custom:${m.role_id}` : m.role);

function MemberRow({ member, manage, canDeactivate, isMe, soleAdmin, roles, onRemove, onResetPassword, onDeactivate, onReactivate }: Props & {
  member: Member;
  isMe: boolean;
}) {
  const org = useOrg();
  const qc = useQueryClient();
  const toast = useToast();
  const name = member.user.full_name;
  const off = member.status === "deactivated";
  const selectId = `role-${member.membership_id}`;
  const noteId = `${selectId}-note`;
  const custom = (roles ?? []).filter((r) => !r.is_builtin);
  // Your own row and the owner's row are locked (D-049, REQ-103): the server refuses the rest (409 last_admin, 403 owner_required)
  const note = member.is_owner
    ? "The owner stays an Org Admin. Transfer ownership first."
    : soleAdmin
      ? "You are the only Org Admin. Make someone else an Org Admin first."
      : "You cannot change your own role.";
  const locked = isMe || member.is_owner || off;

  const change = useMutation({
    mutationFn: (value: string) =>
      unwrap(api.PATCH("/api/v1/orgs/{org_id}/members/{membership_id}", {
        params: { path: { org_id: org.id, membership_id: member.membership_id } },
        body: value.startsWith("custom:") ? { role_id: value.slice("custom:".length) } : { role: value as BuiltinRole },
      })),
    onSuccess: (_, value) => {
      const label = value.startsWith("custom:") ? custom.find((r) => r.id === value.slice(7))?.name : ROLE_NAMES[value as BuiltinRole];
      toast(`${name} is now ${label ?? "updated"}`);
    },
    onError: (err) => {
      // The select is controlled by the server's role, so it is back on the actual role as soon as the request fails
      toast(
        isApiError(err, "last_admin")
          ? "The last Org Admin cannot be demoted. Make someone else an Org Admin first."
          : isApiError(err, "owner_required")
            ? "The owner cannot be demoted. Transfer ownership first."
            : "Could not change the role. Try again.",
        "error",
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["members", org.id] }),
  });

  const shown = change.isPending ? change.variables : valueOf(member);
  const canSelect = manage && (member.role !== "custom" || roles !== undefined);

  return (
    <tr className={off ? "set-off" : undefined} data-status={member.status}>
      <td className="title-cell">
        <span className="who">
          <Avatar id={member.user.id} name={name} />
          {name}
        </span>
        {member.is_owner ? <span className="set-owner">Owner</span> : null}
      </td>
      <td data-label="Email" className="small" style={{ overflowWrap: "anywhere" }}>{member.user.email ?? ""}</td>
      <td data-label="Role">
        {canSelect ? (
          <>
            <label className="sr-only" htmlFor={selectId}>Role for {name}</label>
            <Select id={selectId} style={{ width: "auto", minWidth: 150, maxWidth: "100%" }} value={shown}
              disabled={locked || change.isPending} title={locked && !off ? note : undefined}
              aria-describedby={locked && !off ? noteId : undefined} onChange={(e) => change.mutate(e.target.value)}>
              <optgroup label="Built in roles">
                {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}
              </optgroup>
              {custom.length ? (
                <optgroup label="Custom roles">
                  {custom.map((r) => <option key={r.id} value={`custom:${r.id}`}>{r.name}</option>)}
                </optgroup>
              ) : null}
            </Select>
            {locked && !off ? <span className="sr-only" id={noteId}>{note}</span> : null}
          </>
        ) : (
          <span style={{ overflowWrap: "anywhere" }}>
            {member.role_name || ROLE_NAMES[member.role]}
            {member.role === "custom" ? <span className="muted small"> (custom)</span> : null}
          </span>
        )}
      </td>
      <td data-label="Status">
        {off ? (
          <span className="badge st-wont_fix">Deactivated</span>
        ) : (
          <span className="badge ready"><span className="dot" />Active</span>
        )}
      </td>
      <td data-label="Joined" className="small">{formatDate(member.joined_at)}</td>
      <td className="no-label">
        {(manage || canDeactivate) && !isMe ? (
          <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
            {/* Label in Name (BL-042): the visible text is "Reset password", so the name keeps those words in a row */}
            {manage && !off ? (
              <Button variant="ghost" size="sm" aria-label={`Reset password for ${name}`} onClick={() => onResetPassword(member)}>
                Reset password
              </Button>
            ) : null}
            {canDeactivate && off ? (
              <Button size="sm" aria-label={`Reactivate ${name}`} onClick={() => onReactivate(member)}>Reactivate</Button>
            ) : null}
            {canDeactivate && !off && !member.is_owner ? (
              <Button variant="ghost" size="sm" aria-label={`Deactivate ${name}`} onClick={() => onDeactivate(member)}>Deactivate</Button>
            ) : null}
            {manage && !member.is_owner ? (
              <Button variant="danger" size="sm" className="ghost" aria-label={`Remove ${name}`} onClick={() => onRemove(member)}>
                Remove
              </Button>
            ) : null}
          </span>
        ) : null}
      </td>
    </tr>
  );
}
