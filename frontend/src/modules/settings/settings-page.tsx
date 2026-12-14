"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { LoadingPanel } from "@/components/ui/feedback";
import { can } from "@/lib/permissions";
import { AiSettings } from "@/modules/ai/settings/ai-settings";
import { MembersPage } from "@/modules/members/members-page";
import { NotFoundScreen } from "@/modules/shell/not-found-screen";
import { useOrg, type CurrentOrg } from "@/modules/shell/org-context";

import { AREAS, GROUPS, LEGACY_TABS, findArea, type Area, type AreaId } from "./areas";
import { AuditTab } from "./components/audit-tab";
import { LabelsTab } from "./components/labels-tab";
import { ProfileTab } from "./components/profile-tab";
import { GeneralSettings } from "./general-settings";
import { PermissionDenied } from "./permission-denied";
import { PlanSettings } from "./plan-settings";
import { RolesSettings } from "./roles/roles-settings";

const BODIES: Record<AreaId, () => ReactNode> = {
  general: () => <GeneralSettings />,
  members: () => <MembersPage />,
  roles: () => <RolesSettings />,
  audit: () => <AuditTab />,
  plan: () => <PlanSettings />,
  fields: () => <LabelsTab />,
  ai: () => <AiSettings />,
  profile: () => <ProfileTab />,
};

const allowed = (org: CurrentOrg, a: Area) => !a.requires || can(org, a.requires);

/** The areas of the role, by group, only the groups that have one (REQ-097). */
function NavList({ org, current, base }: { org: CurrentOrg; current?: AreaId; base: string }) {
  return (
    <nav className="set-nav" aria-label="Settings areas">
      {GROUPS.map((group, i) => {
        const items = AREAS.filter((a) => a.group === group && allowed(org, a));
        if (!items.length) return null;
        return (
          <div key={group} role="group" aria-labelledby={`set-g${i}`}>
            <h2 className="set-group-h" id={`set-g${i}`}>{group}</h2>
            <ul>
              {items.map((a) => (
                <li key={a.id}>
                  <Link href={`${base}/settings/${a.id}`} aria-current={a.id === current ? "page" : undefined}><span>{a.label}</span></Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function PageHead({ title, sub, crumbs }: { title: string; sub: string; crumbs: ReactNode }) {
  return (
    <div className="page-head">
      <div className="grow">
        <div className="crumbs">{crumbs}</div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </div>
  );
}

/**
 * SCR-26 Settings shell (REQ-097): the areas in four groups on the left, one area on the right. A role sees only the areas whose
 * permission key it holds and only the areas that exist. An area the role may not use opens SCR-77 inside the shell and fetches no
 * data (its body is never rendered). At 390 px the index is a list and an area is the detail screen with a way back. The four old
 * tabs (`?tab=`) go to their areas, so no link breaks. The API checks again for every request (D-003).
 */
export function SettingsPage({ area }: { area?: string }) {
  const org = useOrg();
  const router = useRouter();
  const tab = useSearchParams().get("tab");
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const first = AREAS.find((a) => allowed(org, a));
  const legacy = !area && tab ? LEGACY_TABS[tab] : undefined;

  useEffect(() => {
    if (legacy) router.replace(`${base}/settings/${allowed(org, findArea(legacy)!) ? legacy : "profile"}`, { scroll: false });
  }, [legacy, router, base, org]);

  if (legacy) return <LoadingPanel rows={4} />;

  if (!area) {
    // Index: the list on its own at 390 px, the list and the first allowed area from 768 px up
    return (
      <>
        <PageHead title="Settings" sub="You see the areas your role can use." crumbs={<><Link href={`${base}/dashboard`}>Workspace</Link> / Settings</>} />
        <div className="set-shell set-index">
          <div className="set-nav-col"><NavList org={org} base={base} current={first?.id} /></div>
          <div className="set-detail">
            {first ? <><h2 className="set-index-h">{first.label}</h2>{BODIES[first.id]()}</> : null}
          </div>
        </div>
      </>
    );
  }

  const found = findArea(area);
  if (!found) {
    return <NotFoundScreen home={`${base}/settings`} />;
  }
  const ok = allowed(org, found);
  return (
    <>
      <PageHead title={found.label} sub={found.what}
        crumbs={<><Link href={`${base}/settings`}>Settings</Link> / {found.group} / {found.label}</>} />
      <div className="set-shell">
        <div className="set-nav-col"><NavList org={org} base={base} current={ok ? found.id : undefined} /></div>
        <div className="set-detail" data-area={found.id}>
          <Link className="set-back" href={`${base}/settings`}>All settings</Link>
          {ok ? BODIES[found.id]() : (
            <PermissionDenied variant="area" name={found.label} who={found.who} back={{ href: `${base}/settings`, label: "Back to settings" }} />
          )}
        </div>
      </div>
    </>
  );
}
