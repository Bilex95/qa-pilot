import Link from "next/link";

import { Banner } from "@/components/ui/feedback";
import type { Schemas } from "@/lib/api/client";

import { providerName } from "../labels";

type Health = Schemas["HealthOut"];

/** The provider health banner (REQ-094), for an Org Admin only: the server sends `health` to nobody else. Nothing while healthy. */
export function HealthBanner({ health, href, link }: { health: Health | null | undefined; href?: string; link?: string }) {
  if (!health || (health.status !== "failing" && health.status !== "degraded")) return null;
  const failing = health.status === "failing";
  return (
    <div style={{ marginBottom: 16 }} data-health={health.status}>
      <Banner kind={failing ? "error" : "warn"}>
        <b>{failing ? "Your AI provider is failing." : "Your AI provider is having trouble."}</b>{" "}
        {providerName(health.provider)}
        {health.detail_code ? <> reported <span className="mono">{health.detail_code}</span></> : null}. {health.fix}{" "}
        {href && link ? <Link className="ai-src" href={href}>{link}</Link> : null}
      </Banner>
    </div>
  );
}
