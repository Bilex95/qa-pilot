import { Avatar } from "@/components/ui/avatar";
import { timeAgo } from "@/modules/bugs/schemas";

import type { UsageRow } from "../hooks";
import { FEATURE_NAMES, providerName } from "../labels";

const OUTCOMES = { accepted: "Accepted", edited: "Edited", discarded: "Discarded" } as const;
const RESULTS: Record<UsageRow["status"], string> = {
  ok: "OK", fallback: "Fallback used", rate_limited: "Limit reached", error: "Failed", invalid_output: "Failed",
};
const num = (n: number) => n.toLocaleString("en-US");
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The request log (API-146), with who answered: provider, attempts and fallback reason. `full` adds tokens, time and outcome. */
export function UsageLogTable({ rows, full = false }: { rows: UsageRow[]; full?: boolean }) {
  return (
    <div className="table-wrap request-log" tabIndex={0} role="region" aria-label="Request log">
      <table className="t stackable">
        <thead>
          <tr>
            <th>When</th><th>Person</th><th>Feature</th><th>Provider</th><th>Attempts</th><th>Fallback reason</th><th>Result</th>
            {full ? <><th>Tokens</th><th>Time</th><th>Outcome</th></> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td data-label="When" className="small">{timeAgo(r.created_at)}</td>
              <td data-label="Person">
                {r.user_id && r.user_name ? <span className="who"><Avatar id={r.user_id} name={r.user_name} /><span>{r.user_name}</span></span> : <span className="muted">Removed user</span>}
              </td>
              <td data-label="Feature">{FEATURE_NAMES[r.feature]}</td>
              <td data-label="Provider" className="small">
                <span>{providerName(r.provider)}{r.source === "own_key" ? " (own key)" : ""} <span className="mono muted">{r.model}</span></span>
              </td>
              <td data-label="Attempts">{r.attempts}</td>
              <td data-label="Fallback reason" className="small">{r.fallback_reason ? <span className="mono">{r.fallback_reason}</span> : <span className="muted">None</span>}</td>
              <td data-label="Result"><span className={`badge ${r.status === "ok" ? "ready" : "at_risk"}`}>{RESULTS[r.status]}</span></td>
              {full ? (
                <>
                  <td data-label="Tokens">{num(r.input_tokens + r.output_tokens)}</td>
                  <td data-label="Time">{seconds(r.latency_ms)}</td>
                  <td data-label="Outcome" className="small">{r.outcome ? OUTCOMES[r.outcome] : <span className="muted">None</span>}</td>
                </>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
