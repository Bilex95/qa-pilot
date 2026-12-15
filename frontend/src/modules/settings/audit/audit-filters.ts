/** The Audit log filters (SCR-34, REQ-111): one place that reads them from the address and writes them back, so a filtered view can be
 *  shared and survives a reload. The address holds plain words; the date range is local days (the API gets them as UTC instants). */

export type AuditFilters = {
  action: string;
  actor: string;
  entity: string;
  /** "" any, "yes" only actions a person confirmed from an AI proposal, "no" only the others */
  ai: "" | "yes" | "no";
  source: "" | "ui" | "api_key" | "mcp" | "integration" | "system";
  q: string;
  from: string;
  to: string;
};

export const NO_FILTERS: AuditFilters = { action: "", actor: "", entity: "", ai: "", source: "", q: "", from: "", to: "" };

export const SOURCES: { value: AuditFilters["source"]; label: string }[] = [
  { value: "", label: "Any source" },
  { value: "ui", label: "In the app" },
  { value: "api_key", label: "Via an API key" },
  { value: "mcp", label: "Via MCP" },
  { value: "integration", label: "Integrations" },
  { value: "system", label: "System" },
];

export const AI_CHOICES: { value: AuditFilters["ai"]; label: string }[] = [
  { value: "", label: "AI assisted or not" },
  { value: "yes", label: "AI assisted only" },
  { value: "no", label: "Not AI assisted" },
];

/** The entity types events are written with, in words (API-150 `entity_type`). */
export const ENTITY_TYPES: { value: string; label: string }[] = [
  { value: "", label: "All records" },
  { value: "bug", label: "Bugs" },
  { value: "comment", label: "Comments" },
  { value: "attachment", label: "Files" },
  { value: "project", label: "Projects" },
  { value: "label", label: "Labels" },
  { value: "release", label: "Releases" },
  { value: "test_suite", label: "Test suites" },
  { value: "test_case", label: "Test cases" },
  { value: "test_run", label: "Test runs" },
  { value: "membership", label: "Members" },
  { value: "invitation", label: "Invitations" },
  { value: "role", label: "Roles" },
  { value: "user", label: "Accounts" },
  { value: "org", label: "Workspace" },
  { value: "workspace_ai_settings", label: "AI settings" },
  { value: "audit", label: "Audit log" },
];

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

export function readFilters(params: URLSearchParams): { filters: AuditFilters; page: number } {
  const text = (k: string, max: number) => (params.get(k) ?? "").slice(0, max);
  const day = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(params.get(k) ?? "") ? (params.get(k) as string) : "");
  const page = Number(params.get("page"));
  return {
    filters: {
      action: text("action", 60), actor: /^[0-9a-f-]{36}$/i.test(params.get("actor") ?? "") ? (params.get("actor") as string) : "",
      entity: text("entity", 40), ai: pick(params.get("ai"), ["", "yes", "no"] as const, ""),
      source: pick(params.get("source"), ["", "ui", "api_key", "mcp", "integration", "system"] as const, ""), q: text("q", 100),
      from: day("from"), to: day("to"),
    },
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilters(filters: AuditFilters, page: number): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

export const countActive = (f: AuditFilters): number => Object.values(f).filter(Boolean).length;
