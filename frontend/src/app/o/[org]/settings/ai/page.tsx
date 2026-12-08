import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsPage } from "@/modules/settings/settings-page";

export const metadata: Metadata = { title: "AI settings" };

export default function Page() {
  return (
    <Suspense>
      <SettingsPage area="ai" />
    </Suspense>
  );
}
