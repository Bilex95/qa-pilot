import { useQueries, useQuery } from "@tanstack/react-query";

import { api, unwrap, type Schemas } from "@/lib/api/client";
import { useOrg } from "@/modules/shell/org-context";

import type { GridColumn } from "./permission-grid";

export type RoleSummary = Schemas["RoleOut"];
export type RoleDetail = Schemas["RoleDetailOut"];

export function useRoles(enabled = true) {
  const org = useOrg();
  return useQuery({
    queryKey: ["roles", org.id],
    enabled,
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/roles", { params: { path: { org_id: org.id } } })),
  });
}

/** The permission grid rows (API-178). Only a holder of `role.manage` may ask, so the query is off for everyone else. */
export function usePermissionGrid(enabled: boolean) {
  const org = useOrg();
  return useQuery({
    queryKey: ["permissions", org.id],
    enabled,
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/permissions", { params: { path: { org_id: org.id } } })),
  });
}

/** One role with its keys (API-180). */
export function useRoleDetails(roles: RoleSummary[] | undefined, enabled = true) {
  const org = useOrg();
  const results = useQueries({
    queries: (roles ?? []).map((r) => ({
      queryKey: ["role", org.id, r.id],
      enabled,
      queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/roles/{role_id}", { params: { path: { org_id: org.id, role_id: r.id } } })),
    })),
  });
  const details = results.map((q) => q.data).filter((d): d is RoleDetail => !!d);
  return { details, ready: !!roles && results.every((q) => q.isSuccess), failed: results.some((q) => q.isError) };
}

/** The columns of the compare grid: the built in roles, then the custom ones. */
export function gridColumns(details: RoleDetail[]): GridColumn[] {
  return details.map((d) => ({ id: `${d.is_builtin ? "builtin" : "custom"}:${d.id}`, name: d.name, keys: new Set(d.permission_keys) }));
}
