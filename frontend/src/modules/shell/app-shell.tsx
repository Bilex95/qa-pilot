"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";

import { Brand } from "@/components/brand";
import { IconChevron, IconLogout, IconMenu, IconPlus, IconSearch, IconUser } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { can, ROLE_NAMES } from "@/lib/permissions";
import { useSession } from "@/lib/session/session-provider";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { initials } from "@/lib/utils";
import { AskButton } from "@/modules/ai/ask/ask-button";
import { AskProvider } from "@/modules/ai/ask/ask-context";

import { AppearanceMenu } from "./appearance-menu";
import { DemoBanner, NotificationsBell } from "./header-slots";
import { OrgLogo } from "./org-logo";
import { NAV } from "./nav";
import { useOrg } from "./org-context";

/** Below 1024 px the navigation drawer is a panel: it traps focus, Escape closes it and focus returns to the menu button (D-112, REQ-071). */
function DrawerTrap({ target, onClose }: { target: RefObject<HTMLElement | null>; onClose: () => void }) {
  useFocusTrap(target, { onEscape: onClose });
  return null;
}

/** App shell from the locked prototype (sidebar, header, org switcher, user menu). Role aware (REQ-007). */
export function AppShell({ children }: { children: ReactNode }) {
  const org = useOrg();
  const { me, logout } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);
  const [navPath, setNavPath] = useState(pathname);
  if (navPath !== pathname) {
    // Close the mobile drawer after navigating (state adjusted during render, not in an effect)
    setNavPath(pathname);
    setNavOpen(false);
  }
  const base = `/o/${encodeURIComponent(org.slug)}`;
  const rel = pathname.slice(base.length + 1);
  const section = rel.split("/")[0] ?? "";
  // The longest nav path that contains the address is the current one, so Members (settings/members) wins over Settings
  const activePath = NAV.flatMap((g) => g.items.map((i) => i.path))
    .filter((p) => rel === p || rel.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];

  useEffect(() => {
    document.body.classList.toggle("nav-open", navOpen);
    return () => document.body.classList.remove("nav-open");
  }, [navOpen]);
  useEffect(() => {
    // A page change must not leave focus lost on the body (the control that was clicked may be gone): put it on the content area
    const a = document.activeElement;
    if (!a || a === document.body || !document.body.contains(a)) document.getElementById("main")?.focus({ preventScroll: true });
  }, [pathname]);
  const sidebar = useRef<HTMLElement>(null);

  async function signOut() {
    // RequireAuth sends a signed out user to /login exactly once; a second replace here would mount the
    // sign in page twice and wipe anything typed in between (found by the Stage 3 layout checks)
    await logout();
  }

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    router.push(`${base}/bugs${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  }

  const user = me?.user;
  return (
    <AskProvider key={org.id}>
    <div className="shell">
      <aside className="sidebar" aria-label="Main navigation" ref={sidebar}>
        <Brand href={`${base}/dashboard`} />
        <nav className="nav" aria-label="Sections">
          {NAV.map(({ group, items }) => (
            <div key={group ?? "main"} style={{ display: "contents" }}>
              {group ? <div className="nav-group">{group}</div> : null}
              {items
                .filter((i) => !i.requires || can(org,i.requires))
                .map((i) => (
                  <Link key={i.key} href={`${base}/${i.path}`} aria-current={activePath === i.path ? "page" : undefined}>
                    <i.icon />
                    <span>{i.label}</span>
                  </Link>
                ))}
            </div>
          ))}
        </nav>
      </aside>
      {navOpen ? <DrawerTrap target={sidebar} onClose={() => setNavOpen(false)} /> : null}
      <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />
      <div className="main">
        <DemoBanner />
        <header className="header">
          <Button variant="ghost" size="icon" className="menu-toggle" aria-label="Open navigation" aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}>
            <IconMenu />
          </Button>
          <DropdownMenu>
            {/* WCAG 2.5.3 Label in Name (BL-042): the accessible name starts with the visible text (the initials, then the name).
                The space node keeps the two spans apart as text, the way the name reads. */}
            <DropdownMenuTrigger className="org-switch" aria-label={`${initials(org.name)} ${org.name}, switch organization`}>
              <OrgLogo org={org} />{" "}
              <span className="hide-sm org-name" title={org.name}>{org.name}</span>
              <IconChevron width={14} height={14} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Your workspaces</DropdownMenuLabel>
              {me?.memberships.filter((m) => m.status === "active").map((m) => (
                <DropdownMenuItem key={m.org.id} asChild>
                  <Link href={`/o/${encodeURIComponent(m.org.slug)}/dashboard`}>
                    {m.org.name}
                    {m.org.slug === org.slug ? " (current)" : ""}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem asChild>
                <Link href="/onboarding/org">
                  <IconPlus />
                  Create workspace
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <form className="search" role="search" onSubmit={onSearch}>
            <label className="sr-only" htmlFor="gsearch">Search bugs</label>
            <IconSearch />
            <input id="gsearch" name="q" className="input" placeholder="Search bugs by key or title" />
          </form>
          <div className="header-spacer" />
          <div className="header-actions">
            {can(org,"bug.create") ? (
              <Link className="btn primary hide-sm" href={`${base}/bugs/new`}>
                <IconPlus />
                Report bug
              </Link>
            ) : null}
            <AskButton />
            <NotificationsBell />
          </div>
          {user ? (
            <DropdownMenu>
              {/* Label in Name (BL-042): the visible text is the avatar initials, so the name starts with them */}
              <DropdownMenuTrigger className="user-btn" aria-label={`${initials(user.full_name)}, account menu for ${user.full_name}`}>
                <Avatar id={user.id} name={user.full_name} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  {user.full_name}, {ROLE_NAMES[org.role]}
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href={`${base}/settings/profile`}>
                    <IconUser />
                    My profile
                  </Link>
                </DropdownMenuItem>
                <AppearanceMenu />
                <DropdownMenuItem onSelect={() => void signOut()}>
                  <IconLogout />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </header>
        <main id="main" className={`content${section === "board" ? " wide" : ""}`} tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
    </AskProvider>
  );
}
