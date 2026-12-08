import type { Metadata } from "next";

import { AiHomePage } from "@/modules/ai/home-page";

export const metadata: Metadata = { title: "AI home" };

export default function Page() {
  return <AiHomePage />;
}
