"use client";

import Link from "next/link";
import { useState } from "react";

import { IconSpark } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Banner, ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { isApiError } from "@/lib/api/errors";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { useAsk } from "../ask/ask-context";
import { useInstructions, useSetup } from "../ask/hooks";
import { HealthBanner } from "../components/health-banner";
import { UsageLogTable } from "../components/usage-log-table";
import { useUsageLog } from "../hooks";
import { FEATURE_NAMES, providerName } from "../labels";
import { useAiSettings, useDataSent } from "../settings-hooks";
import { FeaturesPanel } from "./features-panel";
import { SourcePanels } from "./source-panels";

/**
 * SCR-39 AI settings (REQ-088 to REQ-096). The Org Admin changes the AI; a QA Lead sees the Setup view, the workspace instruction and
 * the data table, read only. I-39 moves this into the new settings shell without changing it.
 */
export function AiSettings() {
  const org = useOrg();
  return can(org.role, "ai.configure") ? <AdminView /> : <LeadView />;
}

function AdminView() {
  const org = useOrg();
  const { settings, provider, health } = useAiSettings(true);
  const base = `/o/${encodeURIComponent(org.slug)}`;
  if (settings.isPending || provider.isPending || health.isPending) return <LoadingPanel rows={8} />;
  const failure = settings.error ?? provider.error ?? health.error;
  if (!settings.data || !provider.data || !health.data) {
    return (
      <ErrorState what="the AI settings" requestId={isApiError(failure) ? failure.requestId : undefined}
        onRetry={() => { void settings.refetch(); void provider.refetch(); void health.refetch(); }} />
    );
  }
  return (
    <div className="stack">
      <HealthBanner health={health.data} href={`${base}/ai-usage`} link="See the usage log" />
      <SourcePanels provider={provider.data} />
      <FeaturesPanel key={JSON.stringify(settings.data)} settings={settings.data} />
      <DataSentPanel />
      <section className="panel" data-panel="mcp">
        <div className="panel-head"><h2>Connect from Claude or ChatGPT (MCP)</h2></div>
        <div className="panel-body">
          <div className="ai-ph">
            <IconSpark />
            <div>
              <p><b>Connect from Claude or ChatGPT (MCP) arrives in a later release.</b></p>
              <p className="ai-ph-sub">You will connect your own AI subscription, and QA Pilot will supply bugs, tests and reports.</p>
              <Link className="ai-src" href={`${base}/guide`}>Read about it in the guide</Link>
            </div>
          </div>
        </div>
      </section>
      <RecentLog />
    </div>
  );
}

/** What each feature sends to a model (API-254), from the table the prompt builders are tested against. */
function DataSentPanel() {
  const query = useDataSent();
  return (
    <section className="panel" data-panel="data-sent">
      <div className="panel-head"><h2>What data is sent to the model</h2></div>
      {query.isPending ? <div className="panel-body"><div role="status"><span className="sr-only">Loading</span><div className="sk sk-line" /></div></div> : !query.data ? (
        <div className="panel-body stack" role="alert"><p>Could not load the table.</p><div><Button size="sm" onClick={() => void query.refetch()}>Try again</Button></div></div>
      ) : (
        <div className="table-wrap">
          <table className="t stackable">
            <thead><tr><th>Feature</th><th>Sent</th></tr></thead>
            <tbody>
              {query.data.map((r) => (
                <tr key={r.feature}>
                  <td data-label="Feature"><b>{FEATURE_NAMES[r.feature]}</b></td>
                  <td data-label="Sent" className="small">{r.sent_to_model ? r.fields.join("; ") : "Nothing is sent to a model."}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="panel-body"><p className="hint">Prompt text is never stored. The usage log keeps metadata only.</p></div>
    </section>
  );
}

function RecentLog() {
  const org = useOrg();
  const [range] = useState(() => {
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const now = new Date();
    return { from: iso(new Date(now.getTime() - 29 * 86_400_000)), to: iso(now) }; // the last 30 UTC days, fixed when the screen opens
  });
  const log = useUsageLog(range.from, range.to, 1);
  return (
    <section className="panel" data-panel="log">
      <div className="panel-head">
        <h2>Usage log</h2>
        <Link className="btn sm" href={`/o/${encodeURIComponent(org.slug)}/ai-usage`}>Open AI usage</Link>
      </div>
      {log.isPending ? <div className="panel-body"><div role="status"><span className="sr-only">Loading</span><div className="sk sk-line" /></div></div> : !log.data ? (
        <div className="panel-body stack" role="alert"><p>Could not load the usage log.</p><div><Button size="sm" onClick={() => void log.refetch()}>Try again</Button></div></div>
      ) : log.data.items.length === 0 ? (
        <div className="panel-body small muted">No AI requests yet. Each request appears here with the provider that answered.</div>
      ) : (
        <UsageLogTable rows={log.data.items.slice(0, 5)} />
      )}
    </section>
  );
}

function LeadView() {
  const setup = useSetup();
  const instructions = useInstructions(true);
  const ask = useAsk();
  if (setup.isPending || instructions.isPending) return <LoadingPanel rows={6} />;
  const failure = setup.error ?? instructions.error;
  if (!setup.data || !instructions.data) {
    return (
      <ErrorState what="the AI settings" requestId={isApiError(failure) ? failure.requestId : undefined}
        onRetry={() => { void setup.refetch(); void instructions.refetch(); }} />
    );
  }
  const s = setup.data;
  const text = instructions.data.workspace.text;
  return (
    <div className="stack">
      <Banner kind="info">You can see how AI is set up and the workspace instructions. Only an Org Admin changes the AI.</Banner>
      <section className="panel" data-panel="setup">
        <div className="panel-head"><h2>Setup</h2></div>
        <div className="panel-body stack">
          <dl className="ai-facts">
            <dt>Source</dt><dd>{s.source === "own_key" ? "Your own AI" : "QA Pilot default AI"}</dd>
            <dt>Provider</dt><dd>{providerName(s.provider)}</dd>
            <dt>Model</dt><dd className="mono">{s.model || "None"}</dd>
            {s.daily_limit !== null ? <><dt>Daily limit</dt><dd>{s.daily_limit} calls for the workspace</dd></> : null}
            {s.used_today !== null ? <><dt>Used today</dt><dd>{s.used_today} calls</dd></> : null}
          </dl>
        </div>
      </section>
      <section className="panel" data-panel="instructions">
        <div className="panel-head"><h2>Workspace instructions</h2></div>
        <div className="panel-body stack">
          <p className="small" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text || "No workspace instruction is set."}</p>
          <p className="small muted">You can edit it in the Ask QA Pilot panel, on the Instructions tab.</p>
          <div><Button onClick={ask.toggle}><IconSpark />Ask QA Pilot</Button></div>
        </div>
      </section>
      <DataSentPanel />
    </div>
  );
}
