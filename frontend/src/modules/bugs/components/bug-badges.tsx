import { SEVERITY_NAME, SLA_TEXT, STATUS_NAME } from "../schemas";

/** Badges from the locked design: colour plus text, never colour alone (REQ-021). */
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge st st-${status}`}>{STATUS_NAME[status] ?? status}</span>;
}

/** Severity and priority are one shared component (REQ-068); this file keeps the import path the screens already use. */
export { PriorityTag, SeverityBadge } from "@/components/severity-badge";

export function SlaBadge({ severity }: { severity: string }) {
  return (
    <span className="badge sla"
      title={`Not fixed within ${SLA_TEXT[severity] ?? "its limit"} of being reported (SLA for ${SEVERITY_NAME[severity] ?? severity} bugs)`}>
      Past SLA
    </span>
  );
}
