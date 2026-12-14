"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { IconInfo, IconLock, IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api, unwrap, type Schemas } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { can, ROLE_NAMES, type BuiltinRole } from "@/lib/permissions";
import { useSession } from "@/lib/session/session-provider";
import { useRoles } from "@/modules/settings/roles/hooks";
import { useOrg } from "@/modules/shell/org-context";

import { DeactivateMemberDialog } from "./components/deactivate-member-dialog";
import { InviteDialog } from "./components/invite-dialog";
import { MembersTable } from "./components/members-table";
import { PendingInvitations } from "./components/pending-invitations";
import { RemoveMemberDialog } from "./components/remove-member-dialog";
import { ResetPasswordDialog } from "./components/reset-password-dialog";
import { TransferOwnershipDialog } from "./components/transfer-ownership-dialog";
import { PAGE_SIZE, ROLE_ORDER } from "./schemas";

type Member = Schemas["MemberOut"];
type StatusFilter = "all" | "active" | "deactivated";

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * SCR-19 Members, the Members area of Settings (API-024 to API-029, API-183, API-184, API-188; REQ-006, REQ-009, REQ-102, REQ-103).
 * An Org Admin manages; a QA Lead reads (member.list and invitation.list in PERSONAS_AND_ROLES.md); everyone else sees the no access
 * state. The settings shell supplies the heading.
 */
export function MembersPage() {
  const org = useOrg();
  const { me } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const allowed = can(org, "member.list");
  const manage = can(org, "member.update_role");
  const canDeactivate = can(org, "member.deactivate");
  const iAmOwner = !!me?.memberships.find((m) => m.org.id === org.id)?.is_owner;
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 250);
  const [roleFilter, setRoleFilter] = useState<"" | BuiltinRole>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [resetting, setResetting] = useState<Member | null>(null);
  const [deactivating, setDeactivating] = useState<Member | null>(null);
  const [transferring, setTransferring] = useState(false);

  const members = useQuery({
    queryKey: ["members", org.id, { q, role: roleFilter, status: statusFilter }],
    enabled: allowed,
    placeholderData: keepPreviousData, // keep the table (and the search box focus) while a new search loads
    queryFn: () =>
      unwrap(api.GET("/api/v1/orgs/{org_id}/members", {
        params: {
          path: { org_id: org.id },
          query: { page: 1, page_size: PAGE_SIZE, q: q || undefined, role: roleFilter || undefined, status: statusFilter },
        },
      })),
  });

  // The active Org Admins: tells a sole Org Admin from several (the explanations) and is the list the owner hands the workspace to
  const admins = useQuery({
    queryKey: ["members", org.id, "admins"],
    enabled: allowed && (manage || canDeactivate || iAmOwner),
    queryFn: () =>
      unwrap(api.GET("/api/v1/orgs/{org_id}/members", {
        params: { path: { org_id: org.id }, query: { page: 1, page_size: PAGE_SIZE, role: "org_admin", status: "active" } },
      })),
  });

  const roles = useRoles(allowed && manage);

  const refresh = () => qc.invalidateQueries({ queryKey: ["members", org.id] });

  const remove = useMutation({
    mutationFn: (member: Member) =>
      unwrap(api.DELETE("/api/v1/orgs/{org_id}/members/{membership_id}", {
        params: { path: { org_id: org.id, membership_id: member.membership_id } },
      })),
    onSuccess: (_, member) => {
      toast(`${member.user.full_name} removed`);
      setRemoving(null);
    },
    onError: (err) => {
      setRemoving(null);
      if (isApiError(err, "last_admin")) toast("The last Org Admin cannot be removed. Make someone else an Org Admin first.", "error");
      else if (isApiError(err, "owner_required")) toast("The owner cannot be removed. Transfer ownership first.", "error");
      else if (isApiError(err, "not_found")) toast("That person is already gone from this workspace.");
      else toast("Could not remove the member. Try again.", "error");
    },
    onSettled: refresh,
  });

  const deactivate = useMutation({
    mutationFn: (member: Member) =>
      unwrap(api.POST("/api/v1/orgs/{org_id}/members/{membership_id}/deactivate", {
        params: { path: { org_id: org.id, membership_id: member.membership_id } },
      })),
    onSuccess: (_, member) => {
      toast(`${member.user.full_name} deactivated`);
      setDeactivating(null);
    },
    onError: (err) => {
      setDeactivating(null);
      if (isApiError(err, "last_admin")) toast("The last Org Admin cannot be deactivated. Make someone else an Org Admin first.", "error");
      else if (isApiError(err, "owner_required")) toast("The owner cannot be deactivated. Transfer ownership first.", "error");
      else if (isApiError(err, "already_deactivated")) toast("That person is already deactivated.");
      else toast("Could not deactivate the member. Try again.", "error");
    },
    onSettled: refresh,
  });

  const reactivate = useMutation({
    mutationFn: (member: Member) =>
      unwrap(api.POST("/api/v1/orgs/{org_id}/members/{membership_id}/reactivate", {
        params: { path: { org_id: org.id, membership_id: member.membership_id } },
      })),
    onSuccess: (_, member) => toast(`${member.user.full_name} reactivated`),
    onError: (err) => {
      if (isApiError(err, "not_deactivated")) toast("That person is already active.");
      else toast("Could not reactivate the member. Try again.", "error");
    },
    onSettled: refresh,
  });

  if (!allowed) {
    return (
      <EmptyState icon={IconLock} title="You do not have access to Members">
        Your role is {ROLE_NAMES[org.role]}. Ask an Org Admin if you need access.
      </EmptyState>
    );
  }

  const data = members.data;
  const filtered = q !== "" || roleFilter !== "" || statusFilter !== "all";
  const soleAdmin = admins.data?.total === 1;
  const otherAdmins = (admins.data?.items ?? []).filter((a) => a.user.id !== me?.user.id);

  return (
    <div className="set-cards">
      {manage ? null : (
        <div className="banner info set-ro-banner">
          <IconInfo />
          <div><b>Read only.</b> You can see who is in the workspace. Only an Org Admin changes roles, invites people or deactivates them.</div>
        </div>
      )}
      {members.isPending ? (
        <TableSkeleton />
      ) : !data ? (
        <ErrorState what="members" onRetry={() => void members.refetch()}
          requestId={isApiError(members.error) ? members.error.requestId : undefined} />
      ) : (
        <>
          <section className="panel">
            <div className="panel-head">
              <h2>People</h2>
              {manage || iAmOwner ? (
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  {iAmOwner ? <Button size="sm" onClick={() => setTransferring(true)}>Transfer ownership</Button> : null}
                  {manage ? (
                    <Button variant="primary" size="sm" onClick={() => setInviting(true)}>
                      <IconPlus />
                      Invite people
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="filters">
              <label className="sr-only" htmlFor="m-q">Search members</label>
              <Input id="m-q" className="search-f" type="search" placeholder="Search by name or email" value={search}
                autoComplete="off" onChange={(e) => setSearch(e.target.value)} />
              <label className="sr-only" htmlFor="m-r">Role</label>
              <Select id="m-r" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as "" | BuiltinRole)}>
                <option value="">All roles</option>
                {ROLE_ORDER.map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}
              </Select>
              <label className="sr-only" htmlFor="m-s">Status</label>
              <Select id="m-s" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
                <option value="all">Any status</option>
                <option value="active">Active</option>
                <option value="deactivated">Deactivated</option>
              </Select>
            </div>
            {data.items.length === 0 ? (
              <p className="panel-body muted" role="status">
                {filtered ? "No one matches your search or role filter." : "No members yet."}
              </p>
            ) : (
              <MembersTable items={data.items} manage={manage} canDeactivate={canDeactivate} myUserId={me?.user.id}
                soleAdmin={soleAdmin} roles={roles.data} onRemove={setRemoving} onResetPassword={setResetting}
                onDeactivate={setDeactivating} onReactivate={(m) => reactivate.mutate(m)} />
            )}
            {data.total > data.items.length ? (
              <p className="panel-body small muted" role="status">
                Showing the first {data.items.length} of {data.total} members. Search or filter to find the rest.
              </p>
            ) : (
              <p className="panel-body small muted">Deactivated people stay in history with their name.</p>
            )}
          </section>
          <PendingInvitations canRevoke={manage} />
        </>
      )}

      {inviting ? <InviteDialog onClose={() => setInviting(false)} /> : null}
      {resetting ? <ResetPasswordDialog member={resetting} onClose={() => setResetting(null)} /> : null}
      {removing ? (
        <RemoveMemberDialog name={removing.user.full_name} orgName={org.name} pending={remove.isPending}
          onConfirm={() => remove.mutate(removing)} onClose={() => setRemoving(null)} />
      ) : null}
      {deactivating ? (
        <DeactivateMemberDialog name={deactivating.user.full_name} pending={deactivate.isPending}
          onConfirm={() => deactivate.mutate(deactivating)} onClose={() => setDeactivating(null)} />
      ) : null}
      {transferring ? <TransferOwnershipDialog admins={otherAdmins} onClose={() => setTransferring(false)} /> : null}
    </div>
  );
}
