"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap, type Schemas } from "@/lib/api/client";
import { useSession } from "@/lib/session/session-provider";
import { useOrg } from "@/modules/shell/org-context";

export type AiHome = Schemas["HomeOut"];
export type AiSettings = Schemas["SettingsOut"];
export type SettingsPatch = Schemas["SettingsPatch"];
export type Provider = Schemas["ProviderOut"];
export type ProviderIn = Schemas["ProviderIn"];

/** API-243: this week's AI home. */
export function useAiHome() {
  const org = useOrg();
  return useQuery({
    queryKey: ["ai-home", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/home", { params: { path: { org_id: org.id }, query: { range: "7d" } } })),
  });
}

/** API-248, API-250, API-255 and API-254: everything the Org Admin's screen shows. */
export function useAiSettings(enabled: boolean) {
  const org = useOrg();
  const params = { path: { org_id: org.id } };
  return {
    settings: useQuery({ enabled, queryKey: ["ai-settings", org.id], queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/settings", { params })) }),
    provider: useQuery({ enabled, queryKey: ["ai-provider", org.id], queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/provider", { params })) }),
    health: useQuery({ enabled, queryKey: ["ai-health", org.id], queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/health", { params })) }),
  };
}

export function useDataSent() {
  const org = useOrg();
  return useQuery({
    queryKey: ["ai-data-sent", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/data-sent", { params: { path: { org_id: org.id } } })),
  });
}

/** API-249. The workspace switch also drives the shell's AI controls, so the session is read again. */
export function useSaveAiSettings(onSaved: () => void) {
  const org = useOrg();
  const client = useQueryClient();
  const { reloadMe } = useSession();
  return useMutation({
    mutationFn: (body: SettingsPatch) => unwrap(api.PATCH("/api/v1/orgs/{org_id}/ai/settings", { params: { path: { org_id: org.id } }, body })),
    // told here, not in a `mutate` callback: the saved data remounts the form, and a callback of an unmounted form never runs
    onSuccess: async (saved) => {
      onSaved();
      client.setQueryData(["ai-settings", org.id], saved);
      await Promise.all([client.invalidateQueries({ queryKey: ["org", org.id] }), client.invalidateQueries({ queryKey: ["ai-setup", org.id] }), reloadMe()]);
    },
  });
}

/** API-251, API-252, API-253. `gcTime` 0: the key typed into the form is not kept in the cache of finished mutations (REQ-090). */
export function useProviderActions() {
  const org = useOrg();
  const client = useQueryClient();
  const params = { path: { org_id: org.id } };
  const refresh = () => Promise.all(["ai-provider", "ai-health", "ai-setup"].map((k) => client.invalidateQueries({ queryKey: [k, org.id] })));
  return {
    save: useMutation({ gcTime: 0, mutationFn: (body: ProviderIn) => unwrap(api.PUT("/api/v1/orgs/{org_id}/ai/provider", { params, body })), onSuccess: refresh }),
    remove: useMutation({ mutationFn: () => unwrap(api.DELETE("/api/v1/orgs/{org_id}/ai/provider", { params })), onSuccess: refresh }),
    test: useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/orgs/{org_id}/ai/provider/test", { params, body: {} })), onSettled: refresh }),
  };
}
