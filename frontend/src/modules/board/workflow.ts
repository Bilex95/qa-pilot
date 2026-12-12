import type { Schemas } from "@/lib/api/client";
import { STATUS_NAME } from "@/modules/bugs/schemas";

export type Workflow = Schemas["WorkflowOut"];
export type BoardBug = Schemas["BugSummaryOut"];
export type Board = Schemas["BoardOut"];

/** The button and menu wording of each move (from the locked prototype). */
export const TRANSITION_LABEL: Record<string, string> = {
  triaged: "Mark triaged",
  in_progress: "Start work",
  fixed: "Mark fixed",
  ready_for_retest: "Ready for retest",
  verified: "Verify fix",
  closed: "Close",
  reopened: "Reopen",
  wont_fix: "Won't fix",
};

type Person = { permissions: readonly string[] | undefined; userId: string | undefined; role?: string };

/**
 * The statuses this person may move this bug to: the moves of the workflow definition (API-067) whose permission key they hold, and
 * without `bug.transition_any` only a bug assigned to them or to nobody (D-006, D-160). It only decides what the screen offers: the
 * server checks again and its answer wins (D-025).
 */
export function allowedTargets(workflow: Workflow | undefined, bug: Pick<BoardBug, "status" | "assignee_id">, who: Person): string[] {
  const keys = who.permissions;
  if (!workflow || !keys || !keys.includes("bug.transition")) return [];
  if (!keys.includes("bug.transition_any") && bug.assignee_id !== null && bug.assignee_id !== who.userId) return [];
  return workflow.transitions.filter((t) => t.from === bug.status && keys.includes(t.key)).map((t) => t.to);
}

/** Why a move is refused, in the words the card shows (the prototype's wording). */
export function whyNot(bug: Pick<BoardBug, "key" | "status" | "assignee_id" | "assignee_name">, to: string, who: Person): string {
  const keys = who.permissions ?? [];
  if (!keys.includes("bug.transition")) return who.role === "viewer" ? "Viewers cannot change bugs." : "Your role cannot change bugs.";
  if (!keys.includes("bug.transition_any") && bug.assignee_id && bug.assignee_id !== who.userId) {
    return `${bug.key} is assigned to ${bug.assignee_name ?? "someone else"}. Only the assignee can move it.`;
  }
  return `${STATUS_NAME[bug.status] ?? bug.status} cannot move to ${STATUS_NAME[to] ?? to} for your role.`;
}

/** The board with one card moved to another column, for the optimistic update (counts follow; nothing else changes). */
export function moveCard(board: Board, bug: BoardBug, to: string): Board {
  const moved: BoardBug = { ...bug, status: to as BoardBug["status"] };
  return {
    columns: board.columns.map((c) => {
      if (c.status === bug.status) return { ...c, total: Math.max(0, c.total - 1), items: c.items.filter((b) => b.id !== bug.id) };
      if (c.status === to) return { ...c, total: c.total + 1, items: [moved, ...c.items] };
      return c;
    }),
  };
}
