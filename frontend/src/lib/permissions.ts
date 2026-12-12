/**
 * What a person may do in the current workspace, used only to hide or disable controls. The keys come from API-014
 * (`permissions` of the membership, read from the database), so a custom role is handled like a built in one. The backend
 * enforces every rule again (docs/API_BOUNDARY.md rule 1). Record rules (a Developer's own bugs, deleting other people's
 * files) belong to the built in roles and stay role checks in the screens (D-157).
 */
export type BuiltinRole = "org_admin" | "qa_lead" | "qa_engineer" | "developer" | "viewer";
export type Role = BuiltinRole | "custom";

/** The keys the screens ask about (a subset of the catalogue, so a typo fails the type check). */
export type Action =
  | "org.update_settings"
  | "settings.general.update"
  | "settings.plan.read"
  | "member.list"
  | "member.update_role"
  | "member.reset_password"
  | "invitation.create"
  | "audit.read"
  | "label.manage"
  | "project.create"
  | "project.update" // edit and archive a project, manage its components and environments
  | "bug.create"
  | "bug.update_fields"
  | "bug.assign"
  | "bug.transition"
  | "bug.set_severity_priority"
  | "bug.delete"
  | "comment.create"
  | "attachment.upload"
  | "attachment.delete"
  | "suite.manage"
  | "case.manage"
  | "run.create"
  | "run.execute"
  | "run.complete"
  | "run.bug_from_failure"
  | "release.manage"
  | "ai.bug_writer"
  | "ai.triage"
  | "ai.test_cases"
  | "ai.release_summary"
  | "ai.usage_read"
  | "ai.configure"
  | "ai.provider.manage"
  | "ai.data_sent.read"
  | "ai.instructions.workspace"
  | "ai.instructions.personal"
  | "ai.proposal.create";

export function can(who: { permissions: readonly string[] } | undefined, action: Action): boolean {
  return !!who && who.permissions.includes(action);
}

export const ROLE_NAMES: Record<Role, string> = {
  org_admin: "Org Admin",
  qa_lead: "QA Lead",
  qa_engineer: "QA Engineer",
  developer: "Developer",
  viewer: "Viewer",
  custom: "Custom role",
};
