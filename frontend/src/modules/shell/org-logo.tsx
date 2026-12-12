"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import { api } from "@/lib/api/client";
import { initials } from "@/lib/utils";

/**
 * The logo of the workspace as an object URL. The logo endpoint needs the bearer token, so an <img src> cannot load it directly:
 * the file is fetched with the session and shown from memory. `logoUrl` changes with the file, which refreshes the picture.
 */
export function useOrgLogo(orgId: string, logoUrl: string | null | undefined): string | null {
  const blob = useQuery({
    queryKey: ["org-logo", orgId, logoUrl],
    enabled: !!logoUrl,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const { data, response } = await api.GET("/api/v1/orgs/{org_id}/logo", { params: { path: { org_id: orgId } }, parseAs: "blob" });
      if (!response.ok || !data) throw new Error("no logo");
      return data as Blob;
    },
  });
  const url = useMemo(() => (blob.data ? URL.createObjectURL(blob.data) : null), [blob.data]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return logoUrl ? url : null;
}

/** Organisation logo slot in the top bar: the uploaded logo, or the workspace initials when there is none (REQ-104). */
export function OrgLogo({ org }: { org: { id: string; name: string; logo_url?: string | null } }) {
  const url = useOrgLogo(org.id, org.logo_url);
  return (
    <span className="org-badge" data-slot="org-logo" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- an object URL made in memory, there is nothing for next/image to optimise */}
      {url ? <img src={url} alt="" /> : initials(org.name)}
    </span>
  );
}
