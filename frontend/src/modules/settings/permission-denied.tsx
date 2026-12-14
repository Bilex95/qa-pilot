"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { IconLock } from "@/components/icons";
import { EmptyState } from "@/components/ui/feedback";
import { ROLE_NAMES } from "@/lib/permissions";
import { useOrg } from "@/modules/shell/org-context";

export type DeniedVariant = "area" | "route" | "deactivated" | "two-factor";

/**
 * SCR-77 Permission denied. `area` is the screen inside the Settings shell (what it is, which role can use it, the way back, and
 * nothing was loaded); `route` is the same for any other forbidden route. `deactivated` (403 `member_deactivated`) is shown by the
 * workspace layout itself (`app/o/[org]/layout.tsx`, I-41, no workspace is loaded for it); `two-factor` (a policy gate, links to
 * SCR-48) is the state whose link arrives with I-43.
 */
export function PermissionDenied({ variant = "route", name, who, back, children }: {
  variant?: DeniedVariant;
  /** What the person tried to open, for example "Plan and usage". */
  name?: string;
  /** Who can use it, for example "an Org Admin". */
  who?: string;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  const org = useOrg();
  const base = `/o/${encodeURIComponent(org.slug)}`;
  if (variant === "deactivated") {
    return (
      <EmptyState icon={IconLock} title="Your account is deactivated in this workspace"
        action={<Link className="btn" href="/login">Sign out</Link>}>
        An Org Admin turned your access off. You cannot open anything here until they turn it on again.
      </EmptyState>
    );
  }
  if (variant === "two-factor") {
    return (
      <EmptyState icon={IconLock} title="Two factor sign in is required"
        action={<Link className="btn primary" href={`${base}/settings/profile`}>Set up two factor</Link>}>
        This workspace asks everyone to use two factor sign in. Set it up to continue.
      </EmptyState>
    );
  }
  const link = back ?? { href: `${base}/dashboard`, label: "Go to the dashboard" };
  return (
    <EmptyState icon={IconLock} title={name ? `You do not have access to ${name}` : "You do not have access to this page"}
      action={<Link className="btn" href={link.href}>{link.label}</Link>}>
      {who ? `Only ${who} can open ${name ?? "this page"}. ` : ""}Your role is {ROLE_NAMES[org.role]}. Ask an Org Admin if you need it. Nothing was loaded.
      {children}
    </EmptyState>
  );
}
