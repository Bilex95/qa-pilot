/**
 * What a person may do in the current workspace, used only to hide or disable controls. The keys come from API-014
 * (`permissions` of the membership, read from the database), so a custom role is handled like a built in one. The backend
 * enforces every rule again (docs/API_BOUNDARY.md rule 1). Record rules (own bugs only, assigning, other people's moves, deleting
 * other people's comments and files) are keys too (`bug.update_any` and so on, D-160): no screen tests a role name for them.
 */
export type BuiltinRole = "org_admin" | "qa_lead" | "qa_engineer" | "developer" | "viewer";
export type Role = BuiltinRole | "custom";

/** The keys the screens ask about (a subset of the catalogue, so a typo fails the type check). */
export type Action =
  | "org.update_settings"
  | "settings.general.update"
  | "settings.plan.read"
  | "member.list"
  | "role.manage"
  | "member.update_role"
  | "member.reset_password"
  | "member.remove"
  | "member.deactivate"
  | "org.transfer_ownership"
  | "invitation.create"
  | "audit.read"
  | "audit.export"
  | "label.manage"
  | "project.create"
  | "project.update" // edit and archive a project, manage its components and environments
  | "bug.create"
  | "bug.update_fields"
  | "bug.assign"
  | "bug.transition"
  | "bug.update_any" // edit bugs other people reported
  | "bug.assign_any" // assign to anyone, not only yourself
  | "bug.transition_any" // move bugs assigned to others
  | "bug.set_severity_priority"
  | "bug.delete"
  | "comment.create"
  | "comment.delete_any"
  | "attachment.upload"
  | "attachment.delete"
  | "attachment.delete_any"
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
