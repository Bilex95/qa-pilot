import type { Action } from "@/lib/permissions";

export type AreaId = "general" | "members" | "roles" | "audit" | "plan" | "fields" | "ai" | "profile";
export type GroupName = "Workspace" | "Work" | "Connections" | "Personal";

export type Area = {
  id: AreaId;
  group: GroupName;
  label: string;
  /** The permission key that opens the area, or none when every member may open it. */
  requires?: Action;
  /** One line under the heading, and in the denied screen: who may use the area. */
  what: string;
  who: string;
};

export const GROUPS: GroupName[] = ["Workspace", "Work", "Connections", "Personal"];

/**
 * The areas that exist, in the order of the locked prototype (SCR-26, REQ-097). The prototype has twelve; an area appears here when
 * its issue lands, so the list never links to a screen that is not built. An area shows only to a role that holds its key (D-157).
 */
export const AREAS: Area[] = [
  { id: "general", group: "Workspace", label: "General", requires: "settings.general.update", who: "an Org Admin",
    what: "The workspace name, logo, accent, time zone, date format and language." },
  { id: "members", group: "Workspace", label: "Members", requires: "member.list", who: "an Org Admin or a QA Lead",
    what: "Who is in the workspace and what each role can do. A QA Lead can look but not change." },
  { id: "roles", group: "Workspace", label: "Roles", requires: "member.list", who: "an Org Admin or a QA Lead",
    what: "Five built in roles and your own custom roles, with the permission each one holds." },
  { id: "audit", group: "Workspace", label: "Audit log", requires: "audit.read", who: "an Org Admin",
    what: "Every change in the workspace, who made it and how." },
  { id: "plan", group: "Workspace", label: "Plan and usage", requires: "settings.plan.read", who: "an Org Admin",
    what: "The plan, members, AI usage and storage." },
  { id: "fields", group: "Work", label: "Fields and templates", requires: "label.manage", who: "a QA Lead or an Org Admin",
    what: "Labels today; custom fields, templates and scales arrive later." },
  { id: "ai", group: "Work", label: "AI", requires: "ai.data_sent.read", who: "an Org Admin",
    what: "Which AI the workspace uses, keys, switches and limits." },
  { id: "profile", group: "Personal", label: "Profile, notifications and appearance", who: "everyone",
    what: "Your name, password, sessions and appearance." },
];

export const findArea = (id: string | undefined): Area | undefined => AREAS.find((a) => a.id === id);

/** The old `?tab=` values of the four tab Settings screen and where they live now (REQ-097: no broken link). */
export const LEGACY_TABS: Record<string, AreaId> = { org: "general", labels: "fields", audit: "audit", ai: "ai", profile: "profile" };
