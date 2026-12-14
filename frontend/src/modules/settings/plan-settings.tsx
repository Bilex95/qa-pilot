"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { api, unwrap } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { useOrg } from "@/modules/shell/org-context";

function Meter({ value, max, label, over }: { value: number; max: number; label: string; over?: boolean }) {
  const pct = max > 0 ? Math.min(100, (100 * value) / max) : 0;
  return <div className={`set-meter${over ? " over" : ""}`} role="img" aria-label={label}><i style={{ width: `${pct}%` }} /></div>;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** SCR-35 Plan and usage (API-170; REQ-113). The plan's limits are information only: nothing is enforced (D-092). */
export function PlanSettings() {
  const org = useOrg();
  const plan = useQuery({
    queryKey: ["plan", org.id],
    queryFn: () => unwrap(api.GET("/api/v1/orgs/{org_id}/plan", { params: { path: { org_id: org.id } } })),
  });
  if (plan.isLoading) return <LoadingPanel rows={8} />;
  if (plan.isError || !plan.data) {
    return <ErrorState what="the plan and usage" onRetry={() => void plan.refetch()} requestId={isApiError(plan.error) ? plan.error.requestId : undefined} />;
  }
  const p = plan.data;
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const extra = p.members.count - p.members.suggested_limit;
  const over = extra > 0;
  return (
    <div className="set-cards">
      <section className="panel">
        <div className="panel-head"><h2>Your plan</h2><span className="badge ready"><span className="dot" />Current plan</span></div>
        <div className="panel-body stack">
          <div>
            <div className="num" style={{ fontSize: "var(--fs-2xl)", fontWeight: "var(--fw-bold)" }}>{p.plan_display.name}</div>
            <div className="muted small">{p.plan_display.summary}</div>
          </div>
          <ul className="set-list">{p.plan_display.includes.map((line) => <li key={line}>{line}</li>)}</ul>
          <p className="hint">These are the limits we suggest. Nothing is enforced yet: no feature is hidden and nobody is blocked.</p>
        </div>
      </section>
      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="panel">
          <div className="panel-head"><h2>Members</h2></div>
          <div className="panel-body set-stat" data-stat="members">
            <div className="num">{p.members.count} <span className="small muted">of {p.members.suggested_limit} suggested</span></div>
            <Meter value={p.members.count} max={p.members.suggested_limit} over={over}
              label={`${p.members.count} active members, ${p.members.suggested_limit} suggested`} />
            <p className="small">
              {p.members.count} active {plural(p.members.count, "member", "members")}
              {over ? `, ${extra} more than ${p.plan_display.name} suggests. Nobody is blocked.` : "."}{" "}
              <Link href={`${base}/settings/members`}>See members</Link>
            </p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>AI usage</h2></div>
          <div className="panel-body set-stat" data-stat="ai">
            <div className="num">{p.ai.today} <span className="small muted">of {p.ai.daily_limit} calls today</span></div>
            <Meter value={p.ai.today} max={p.ai.daily_limit} over={p.ai.today >= p.ai.daily_limit}
              label={`${p.ai.today} of ${p.ai.daily_limit} AI calls used today`} />
            <p className="small">
              {p.ai.last_30_days} {plural(p.ai.last_30_days, "call", "calls")} in the last 30 days. The daily limit resets at 00:00 UTC.{" "}
              <Link href={`${base}/ai-usage`}>Open AI usage</Link>
            </p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Storage</h2></div>
          <div className="panel-body set-stat" data-stat="storage">
            <div className="num">{p.storage_mb} MB <span className="small muted">of a {p.storage_guide_mb / 1024} GB guide</span></div>
            <Meter value={p.storage_mb} max={p.storage_guide_mb} label={`${p.storage_mb} MB of ${p.storage_guide_mb} MB used`} />
            <div className="small">Attachments and screenshots. The {p.storage_guide_mb / 1024} GB guide is not a limit.</div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Invoices</h2></div>
          <div className="panel-body" data-stat="invoices">
            <p className="small">Invoices are not available yet. You are on a free plan, so nothing is billed.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
