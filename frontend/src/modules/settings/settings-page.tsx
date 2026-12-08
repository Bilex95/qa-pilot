"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { IconLock } from "@/components/icons";
import { EmptyState } from "@/components/ui/feedback";
import { can, ROLE_NAMES, type Action } from "@/lib/permissions";
import { AiSettings } from "@/modules/ai/settings/ai-settings";
import { useOrg } from "@/modules/shell/org-context";

import { AuditTab } from "./components/audit-tab";
import { LabelsTab } from "./components/labels-tab";
import { OrganizationTab } from "./components/organization-tab";
import { ProfileTab } from "./components/profile-tab";

type Tab = { key: string; label: string; requires?: Action; render: () => React.ReactNode };

/** Order from the locked prototype (SCR-20, SCR-39): Organization, Labels, Audit log, AI, My profile. */
const TABS: Tab[] = [
  { key: "org", label: "Organization", requires: "org.update_settings", render: () => <OrganizationTab /> },
  { key: "labels", label: "Labels", requires: "label.manage", render: () => <LabelsTab /> },
  { key: "audit", label: "Audit log", requires: "audit.read", render: () => <AuditTab /> },
  { key: "ai", label: "AI", requires: "ai.data_sent.read", render: () => <AiSettings /> },
  { key: "profile", label: "My profile", render: () => <ProfileTab /> },
];

/**
 * SCR-20 Settings (REQ-011, REQ-012). Org Admin sees every tab, QA Lead sees Labels, AI (read only) and My profile, everyone
 * else sees only My profile. The tab is in the address (`?tab=audit`, or `/settings/ai` for AI) so other screens can link to it;
 * a tab the role may not use falls back to My profile. The API refuses what a role may not do whatever the screen shows (D-003).
 */
export function SettingsPage({ area }: { area?: "ai" }) {
  const org = useOrg();
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().get("tab");
  const asked = area ?? query;
  const tabs = TABS.filter((t) => !t.requires || can(org.role, t.requires));
  const active = (asked ? tabs.find((t) => t.key === asked) : tabs[0]) ?? tabs[tabs.length - 1]!;
  const admin = can(org.role, "org.update_settings");
  const home = `/o/${encodeURIComponent(org.slug)}/settings`;
  const go = (key: string) => {
    if (key === "ai") router.push(`${home}/ai`, { scroll: false });
    else if (pathname === home) router.replace(`${home}?tab=${encodeURIComponent(key)}`, { scroll: false });
    else router.push(`${home}?tab=${encodeURIComponent(key)}`, { scroll: false });
  };

  if (area === "ai" && !can(org.role, "ai.data_sent.read")) {
    return (
      <>
        <div className="page-head"><div className="grow"><h1>Settings</h1></div></div>
        <EmptyState icon={IconLock} title="You do not have access to AI settings"
          action={<Link className="btn" href={`/o/${encodeURIComponent(org.slug)}/ai`}>Go to AI home</Link>}>
          Your role is {ROLE_NAMES[org.role]}. Only an Org Admin can choose the AI, add a key and set limits.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Settings</h1>
          <p>{admin ? "Workspace settings, labels, audit log and your profile." : "Your profile and the settings your role can manage."}</p>
        </div>
      </div>
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className="tab"
            role="tab"
            id={`settings-tab-${t.key}`}
            aria-selected={t.key === active.key}
            aria-controls="settings-panel"
            onClick={() => go(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${active.key}`}>
        {active.render()}
      </div>
    </>
  );
}
