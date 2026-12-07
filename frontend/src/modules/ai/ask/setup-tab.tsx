"use client";

import Link from "next/link";

import { IconAlert, IconCheck, IconInfo } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

import { useSetup, type Setup } from "./hooks";

const HEALTH: Record<Setup["health"], [string, string]> = {
  ok: ["Healthy", "The last calls were answered."],
  degraded: ["Having trouble", "Some calls failed or were answered by a backup. This clears after a successful call."],
  down: ["Failing", "Calls are failing. AI features show the manual fallback until this is fixed."],
  unknown: ["No calls yet", "Health is shown after the first AI call."],
  not_configured: ["Not set up", "No AI provider is configured, so AI features show the manual fallback."],
};

/** The Setup tab (REQ-083): which AI is active, today's use, health and who can change it. Never a key or a URL. */
export function SetupTab() {
  const org = useOrg();
  const query = useSetup();
  const admin = can(org.role, "ai.configure");
  const s = query.data;
  const [word, detail] = s ? HEALTH[s.health] : ["", ""];
  const full = !!s && s.daily_limit !== null && s.used_today !== null && s.used_today >= s.daily_limit;
  return (
    <div className="ai-scroll" role="region" aria-label="Setup" tabIndex={0}>
      {query.isPending ? (
        <div role="status"><span className="sr-only">Loading</span><div className="sk sk-line" /><div className="sk sk-line" style={{ width: "70%" }} /></div>
      ) : !s ? (
        <div className="stack" role="alert">
          <p>Could not load the setup.</p>
          <div><Button size="sm" onClick={() => void query.refetch()}>Try again</Button></div>
        </div>
      ) : (
        <>
          <div className="ai-box" data-box="source">
            <span className="ai-k">Active AI</span>
            <h3>{s.source === "own_key" ? "Your own AI" : "QA Pilot default AI"}</h3>
            <dl className="ai-facts">
              {s.source === "own_key" ? <><dt>Provider</dt><dd>{s.provider}</dd></> : <><dt>Source</dt><dd>QA Pilot default AI ({s.provider})</dd></>}
              <dt>Model</dt><dd className="mono">{s.model || "None"}</dd>
              {s.source === "own_key" && s.key_last4 ? (
                <><dt>Key</dt><dd><span className="ai-dots" aria-hidden="true">••••••••{s.key_last4}</span><span className="sr-only">ending in {s.key_last4}</span> (last 4 characters)</dd></>
              ) : null}
            </dl>
            {s.source === "default" ? <p className="hint">A free provider may use data to improve its products. Use demo or non sensitive data only.</p> : null}
          </div>
          <div className="ai-box" data-box="health">
            <span className="ai-k">Provider health</span>
            <span className="ai-health">{s.health === "ok" ? <IconCheck /> : s.health === "unknown" ? <IconInfo /> : <IconAlert />}{word}</span>
            <p className="small">{detail}</p>
          </div>
          {s.used_today !== null && s.daily_limit !== null ? (
            <div className="ai-box" data-box="usage">
              <span className="ai-k">Usage today</span>
              <div className={`ai-meter${full ? " ai-full" : ""}`}>
                <div className="ai-meter-top"><span>Workspace</span><b>{s.used_today} of {s.daily_limit}</b></div>
                <div className="ai-track" role="img" aria-label={`Workspace: ${s.used_today} of ${s.daily_limit} used`}>
                  <i style={{ width: `${Math.min(100, (100 * s.used_today) / Math.max(1, s.daily_limit))}%` }} />
                </div>
                <span className="hint">Resets at 00:00 UTC</span>
              </div>
            </div>
          ) : null}
          <div className="ai-box" data-box="change">
            <span className="ai-k">Change the AI</span>
            {admin ? (
              <>
                <p className="small">Switch AI on or off and set the daily limit in Settings, AI.</p>
                <Link className="btn primary" href={`/o/${encodeURIComponent(org.slug)}/settings?tab=org`}>Open Settings, AI</Link>
              </>
            ) : (
              <p className="small">Only an Org Admin can change the AI. Ask {s.who_to_ask.join(", ") || "an Org Admin"}.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
