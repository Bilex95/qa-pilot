import { isPriority, isSeverity, PRIORITY_SCALE, PRIORITY_WORD, SEVERITY_LABEL } from "@/lib/severity";

/**
 * The one severity badge (REQ-068): board, list, detail, report and the AI panels all render this. The colour comes from the
 * level, the word is always in the markup (never colour alone), and the 1 px border and the text meet the contrast pairs
 * in design/v2/app-contrast-pairs.json in every theme and mode.
 */
export function SeverityBadge({ severity }: { severity: string }) {
  const level = isSeverity(severity) ? severity : null;
  return (
    <span className={`badge sev-badge sev-${level ?? "unknown"}`} data-level={level ?? severity}>
      <span className="dot" aria-hidden="true" />
      {level ? SEVERITY_LABEL[level] : severity}
    </span>
  );
}

/** The one priority tag: the code (P1 to P4) is visible, the word that goes with it is read out and shown on hover. */
export function PriorityTag({ priority }: { priority: string }) {
  const level = isPriority(priority) ? priority : null;
  const code = priority.toUpperCase();
  const word = level ? PRIORITY_WORD[level] : "";
  return (
    <span className={`pri ${priority} pri-${level ? PRIORITY_SCALE[level] : "unknown"}`} data-level={priority}
      title={word ? `Priority ${code}, ${word}` : `Priority ${code}`}>
      {code}
      {word ? <span className="sr-only"> {word}</span> : null}
    </span>
  );
}
