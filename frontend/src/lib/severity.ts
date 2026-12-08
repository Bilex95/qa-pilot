/** The severity and priority scale (REQ-068): one list, one set of words, used by every screen through components/severity-badge.tsx.
 *  Colour follows the level (critical red, high orange, medium amber, low green) and the word is always shown. */
export const SEVERITY_LEVELS = ["critical", "high", "medium", "low"] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const PRIORITY_LEVELS = ["p1", "p2", "p3", "p4"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

/** The code shown, and the word that follows it (read by screen readers, shown in the tooltip). */
export const PRIORITY_WORD: Record<PriorityLevel, string> = {
  p1: "urgent",
  p2: "high",
  p3: "normal",
  p4: "low",
};

/** The scale step a priority borrows its colour from (P1 is as loud as critical, P4 as calm as low). */
export const PRIORITY_SCALE: Record<PriorityLevel, SeverityLevel> = {
  p1: "critical",
  p2: "high",
  p3: "medium",
  p4: "low",
};

export const isSeverity = (v: string): v is SeverityLevel => (SEVERITY_LEVELS as readonly string[]).includes(v);
export const isPriority = (v: string): v is PriorityLevel => (PRIORITY_LEVELS as readonly string[]).includes(v);
