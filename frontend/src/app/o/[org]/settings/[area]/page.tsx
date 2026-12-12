import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsPage } from "@/modules/settings/settings-page";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  return (
    <Suspense>
      <SettingsPage area={area} />
    </Suspense>
  );
}
