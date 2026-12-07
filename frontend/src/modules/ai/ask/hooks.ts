"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap, type Schemas } from "@/lib/api/client";
import { useOrg } from "@/modules/shell/org-context";

export type ChatOut = Schemas["ChatOut"];
export type Proposal = Schemas["ProposalOut"];
export type Setup = Schemas["SetupOut"];
export type Instructions = Schemas["InstructionsOut"];

/** API-244: where the AI comes from. Never carries a key or a URL. */
export function useSetup() {
  const org = useOrg();
  return useQuery({
    queryKey: ["ai-setup", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/setup", { params: { path: { org_id: org.id } } })),
  });
}

/** API-245: the workspace instruction and my own. Not for a Viewer. */
export function useInstructions(enabled: boolean) {
  const org = useOrg();
  return useQuery({
    enabled,
    queryKey: ["ai-instructions", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/ai/instructions", { params: { path: { org_id: org.id } } })),
  });
}

/** API-246 and API-247: save one instruction; an empty text clears it. */
export function useSaveInstruction(scope: "workspace" | "personal") {
  const org = useOrg();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => {
      const options = { params: { path: { org_id: org.id } }, body: { text } };
      return scope === "workspace"
        ? unwrap(api.PUT("/api/v1/orgs/{org_id}/ai/instructions/workspace", options))
        : unwrap(api.PUT("/api/v1/orgs/{org_id}/ai/instructions/personal", options));
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["ai-instructions", org.id] }),
  });
}

/** The bug a card is about: its key and current status, so the card can show what changes. */
export function useCardBug(bugId: string | null) {
  const org = useOrg();
  return useQuery({
    enabled: !!bugId,
    queryKey: ["ai-card-bug", org.id, bugId],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/bugs/{bug_ref}", { params: { path: { org_id: org.id, bug_ref: bugId! } } })),
  });
}

export function useCardProject(projectId: string | null) {
  const org = useOrg();
  return useQuery({
    enabled: !!projectId,
    queryKey: ["ai-card-project", org.id, projectId],
    queryFn: () =>
      unwrap(api.GET("/api/v1/orgs/{org_id}/projects/{project_id}", { params: { path: { org_id: org.id, project_id: projectId! } } })),
  });
}
