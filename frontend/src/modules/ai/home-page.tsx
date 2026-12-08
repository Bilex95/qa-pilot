"use client";

import Link from "next/link";
import { useState } from "react";

import { IconSpark } from "@/components/icons";
import { Button, Spinner } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { api, unwrap } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { useAsk } from "./ask/ask-context";
import type { Proposal } from "./ask/hooks";
import { ProposalCard } from "./ask/proposal-card";
import { HealthBanner } from "./components/health-banner";
import { FEATURE_NAMES, providerName } from "./labels";
import { useAiHome, type AiHome } from "./settings-hooks";

type Waiting = AiHome["waiting"][number];

const HEALTH_WORD = { ok: "Healthy", degraded: "Having trouble", failing: "Failing", unknown: "Healthy as far as we know" } as const;
const duration = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
const minutesLeft = (iso: string) => Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));

/**
 * SCR-25 AI home (API-243, REQ-084): what AI did this week, what waits for the person, and what it saved. Every role; the waiting cards
 * are the person's own, so a Viewer has none. Nothing is changed from the list itself: Review opens the card, which asks to confirm.
 */
export function AiHomePage() {
  const org = useOrg();
  const ask = useAsk();
  const query = useAiHome();
  const [open, setOpen] = useState<Record<string, Proposal>>({});
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const head = (
    <div className="page-head">
      <div className="grow">
        <h1>AI home</h1>
        <p>What AI did this week, what waits for you, and what it saved.</p>
      </div>
      <div className="actions"><Button onClick={ask.toggle}><IconSpark />Ask QA Pilot</Button></div>
    </div>
  );

  if (query.isPending) return <>{head}<LoadingPanel rows={8} /></>;
  if (query.isError || !query.data) {
    return <>{head}<ErrorState what="AI home" onRetry={() => void query.refetch()} requestId={isApiError(query.error) ? query.error.requestId : undefined} /></>;
  }
  const d = query.data;
  const admin = can(org.role, "ai.configure");
  const banner = <HealthBanner health={d.health} href={`${base}/settings/ai`} link="Open Settings, AI" />;
  if (!d.ai_enabled) {
    return (
      <>
        {head}
        <EmptyState icon={IconSpark} title="AI is switched off for this workspace"
          action={admin ? <Link className="btn primary" href={`${base}/settings/ai`}>Open Settings, AI</Link> : undefined}>
          Nothing is sent to any model. {admin ? "Switch AI on in Settings, AI to see suggestions and time saved here." : "Ask an Org Admin to switch it on in Settings, AI."}
        </EmptyState>
      </>
    );
  }
  const total = d.by_feature.reduce((n, f) => n + f.calls, 0);
  const shown = Object.keys(open).length;
  if (total === 0 && d.waiting.length === 0 && shown === 0) {
    const writer = can(org.role, "ai.bug_writer");
    return (
      <>
        {head}
        {banner}
        <EmptyState icon={IconSpark} title="No AI use yet"
          action={writer ? <Link className="btn primary" href={`${base}/bugs/new`}><IconSpark />Try the Bug Writer</Link> : undefined}>
          {writer
            ? "Start with a rough note: the Bug Writer turns it into a full report you review. Or ask QA Pilot a question about your bugs and releases."
            : "Ask QA Pilot a question about your bugs and releases. The figures appear here after the first requests."}
        </EmptyState>
      </>
    );
  }

  const order = Object.keys(FEATURE_NAMES);
  const features = [...d.by_feature].sort((a, b) => order.indexOf(a.feature) - order.indexOf(b.feature));
  const max = Math.max(1, ...features.map((f) => f.calls));
  const minutes = d.minutes_per_feature.map((m) => `${FEATURE_NAMES[m.feature as keyof typeof FEATURE_NAMES] ?? m.feature} ${m.minutes} min`).join(", ");
  // a card that was confirmed or declined is no longer waiting, but stays on the screen with its result until the page is left
  const waitingIds = new Set(d.waiting.map((w) => w.proposal_id));
  const settled = Object.values(open).filter((p) => !waitingIds.has(p.id));
  const full = d.usage.used_today >= d.usage.daily_limit;

  return (
    <>
      {head}
      {banner}
      <section className="ai-hero" aria-label="This week">
        <div><div className="num">{total}</div><div className="cap">AI actions this week</div><div className="sub">Across {features.length} {features.length === 1 ? "feature" : "features"}</div></div>
        <div>
          <div className="num">{d.acceptance_rate === null ? "n/a" : `${d.acceptance_rate}%`}</div><div className="cap">Suggestions accepted</div>
          <div className="sub">Accepted or edited. Duplicate check and chat are not counted.</div>
        </div>
        <div><div className="num">{duration(d.est_minutes_saved)}</div><div className="cap">Estimated time saved</div><div className="sub">An estimate, not a measurement.</div></div>
        <div><div className="num">{d.usage.used_today}</div><div className="cap">Calls today</div><div className="sub">Limit {d.usage.daily_limit} a day, resets at 00:00 UTC</div></div>
      </section>

      <section className="panel" style={{ marginBottom: 16 }} aria-label="Waiting for your approval">
        <div className="panel-head"><h2>Waiting for your approval</h2><span className="badge">{d.waiting.length}</span></div>
        {d.waiting.map((w) => (
          <WaitingRow key={w.proposal_id} item={w} base={base} proposal={open[w.proposal_id]}
            onProposal={(p) => setOpen((now) => ({ ...now, [p.id]: p }))}
            onHide={() => setOpen((now) => Object.fromEntries(Object.entries(now).filter(([id]) => id !== w.proposal_id)))} />
        ))}
        {settled.map((p) => (
          <div key={p.id} className="panel-body"><ProposalCard proposal={p} onChange={(next) => setOpen((now) => ({ ...now, [next.id]: next }))} /></div>
        ))}
        {d.waiting.length === 0 && settled.length === 0 ? (
          <div className="panel-body small muted">
            {can(org.role, "ai.proposal.create")
              ? "Nothing is waiting. A suggestion Ask QA Pilot makes for you appears here for 15 minutes."
              : "Nothing is waiting. Your role reads data and cannot approve changes."}
          </div>
        ) : null}
      </section>

      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="panel">
          <div className="panel-head"><h2>This week by feature</h2></div>
          <div className="panel-body">
            {features.length === 0 ? <p className="small muted">No requests this week.</p> : null}
            {features.map((f) => (
              <div key={f.feature} className="ai-feat" data-feature={f.feature}>
                <div>
                  <b>{FEATURE_NAMES[f.feature]}</b>
                  <div className="xs muted">{f.feature === "ask" ? "No accept count" : `${f.accepted + f.edited} accepted`}</div>
                </div>
                <div className="ai-track" role="img" aria-label={`${FEATURE_NAMES[f.feature]}: ${f.calls} this week`}><i style={{ width: `${(100 * f.calls) / max}%` }} /></div>
                <div className="ai-n">{f.calls}</div>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>{d.health ? "Usage and provider health" : "Usage"}</h2>
            {can(org.role, "ai.usage_read") ? <Link className="btn sm" href={`${base}/ai-usage`}>Usage log</Link> : null}
          </div>
          <div className="panel-body stack">
            <div className={`ai-meter${full ? " ai-full" : ""}`}>
              <div className="ai-meter-top"><span>Calls today, workspace</span><b>{d.usage.used_today} of {d.usage.daily_limit}</b></div>
              <div className="ai-track" role="img" aria-label={`Workspace: ${d.usage.used_today} of ${d.usage.daily_limit} used`}>
                <i style={{ width: `${Math.min(100, (100 * d.usage.used_today) / Math.max(1, d.usage.daily_limit))}%` }} />
              </div>
              <span className="hint">Resets at 00:00 UTC</span>
            </div>
            {d.health ? (
              <div className="ai-box" data-box="health">
                <span className="ai-k">Provider health</span>
                <span className="ai-health">{HEALTH_WORD[d.health.status]}</span>
                <p className="small">{d.health.provider ? `${providerName(d.health.provider)}. ` : ""}{d.health.fix ?? "Nothing needs to change."}</p>
              </div>
            ) : null}
          </div>
        </section>
      </div>
      <p className="ai-footnote">Time saved is an estimate. It multiplies accepted suggestions by a fixed number of minutes: {minutes}. It is not measured.</p>
    </>
  );
}

function WaitingRow({ item, base, proposal, onProposal, onHide }: {
  item: Waiting;
  base: string;
  proposal: Proposal | undefined;
  onProposal: (p: Proposal) => void;
  onHide: () => void;
}) {
  const org = useOrg();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const record = item.entity_ref ? `${base}/${item.entity_type === "bug" ? "bugs" : "projects"}/${encodeURIComponent(item.entity_ref)}` : null;

  async function review() {
    setBusy(true);
    setError(null);
    try {
      onProposal(await unwrap(api.GET("/api/v1/orgs/{org_id}/ai/proposals/{proposal_id}", { params: { path: { org_id: org.id, proposal_id: item.proposal_id } } })));
    } catch (err) {
      setError(isApiError(err) ? err.message : "The server did not respond. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="ai-q" data-waiting={item.proposal_id}>
        <div className="ai-q-main">
          <b>{item.title}</b>
          <div className="ai-q-meta">
            <span>{item.entity_ref ?? "Record not found"}</span>
            <span>Expires in {minutesLeft(item.expires_at)} min</span>
            <span>Confidence {item.confidence}</span>
          </div>
          {error ? <p className="err" role="alert">{error}</p> : null}
        </div>
        <div className="ai-q-actions">
          <Button variant="primary" size="sm" aria-expanded={!!proposal} disabled={busy} onClick={() => (proposal ? onHide() : void review())}>
            {busy ? <Spinner /> : null}{proposal ? "Hide" : "Review"}
          </Button>
          {record ? <Link className="btn sm" href={record} aria-label={`Open ${item.entity_ref}`}>Open</Link> : null}
        </div>
      </div>
      {proposal ? <div className="panel-body"><ProposalCard proposal={proposal} onChange={onProposal} /></div> : null}
    </>
  );
}
