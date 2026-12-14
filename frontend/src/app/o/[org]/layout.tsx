"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { IconLock } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingPanel } from "@/components/ui/feedback";
import { setOrgFormat } from "@/lib/format/org-date";
import { effectiveTheme, readStored, setWorkspaceTheme } from "@/lib/preferences/model";
import { RequireAuth } from "@/lib/session/require-auth";
import { useSession } from "@/lib/session/session-provider";
import { AppShell } from "@/modules/shell/app-shell";
import { OrgContext } from "@/modules/shell/org-context";
import { NotFoundScreen } from "@/modules/shell/not-found-screen";

function OrgGate({ children }: { children: ReactNode }) {
  const { org: slug } = useParams<{ org: string }>();
  const { me, meLoading, reloadMe } = useSession();
  if (meLoading || !me) {
    return (
      <main id="main" className="content">
        {meLoading ? <LoadingPanel rows={4} /> : <ErrorState what="your workspace" onRetry={() => void reloadMe()} />}
      </main>
    );
  }
  const membership = me.memberships.find((m) => m.org.slug === slug);
  const firstActive = me.memberships.find((m) => m.status === "active");
  if (!membership) {
    // Same screen whether the workspace does not exist or belongs to someone else (D-003)
    return (
      <main id="main" className="content">
        <NotFoundScreen home={firstActive ? `/o/${encodeURIComponent(firstActive.org.slug)}/dashboard` : "/onboarding/org"} />
      </main>
    );
  }
  if (membership.status === "deactivated") {
    // SCR-77, deactivated variant: nothing of the workspace is loaded and the only way out is signing out (REQ-102)
    return <DeactivatedScreen orgName={membership.org.name} otherHome={firstActive ? `/o/${encodeURIComponent(firstActive.org.slug)}/dashboard` : undefined} />;
  }
  return <WorkspaceFrame membership={membership}>{children}</WorkspaceFrame>;
}

function DeactivatedScreen({ orgName, otherHome }: { orgName: string; otherHome?: string }) {
  const { logout } = useSession();
  return (
    <main id="main" className="content" tabIndex={-1}>
      <EmptyState icon={IconLock} title="Your account is deactivated in this workspace"
        action={
          <span className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            {otherHome ? <Link className="btn" href={otherHome}>Open another workspace</Link> : null}
            <Button variant="primary" onClick={() => void logout()}>Sign out</Button>
          </span>
        }>
        An Org Admin turned your access to {orgName} off. You cannot open anything here until they turn it on again.
      </EmptyState>
    </main>
  );
}

type Membership = NonNullable<ReturnType<typeof useSession>["me"]>["memberships"][number];

/** Hands the workspace settings to the helpers every screen uses: the date format and the default accent (REQ-104). */
function WorkspaceFrame({ membership, children }: { membership: Membership; children: ReactNode }) {
  const { date_format, time_zone, accent_theme } = membership.org;
  setOrgFormat({ date_format, time_zone }); // before the children render, so their dates already follow it
  setWorkspaceTheme(accent_theme);
  useEffect(() => {
    // A person's own theme wins; without one the workspace accent is the theme (the boot script cannot know it yet)
    if (readStored().theme === null) document.documentElement.dataset.theme = effectiveTheme(readStored());
  }, [accent_theme]);
  return (
    <OrgContext.Provider value={{ ...membership.org, role: membership.role, permissions: membership.permissions }}>
      <AppShell>{children}</AppShell>
    </OrgContext.Provider>
  );
}

export default function OrgLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth fallback={<main id="main" className="content"><LoadingPanel rows={4} /></main>}>
      <OrgGate>{children}</OrgGate>
    </RequireAuth>
  );
}
