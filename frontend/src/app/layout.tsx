import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import { BOOT_SCRIPT } from "@/lib/preferences/boot-script";

import "./tokens.css";
import "./globals.css";
import "./app.css";
import { Providers } from "./providers";

// One sans family, served from the app itself: next/font downloads it at build time and serves it from our own origin
// (no runtime request to Google, CSP font-src 'self'). Tabular numerals come from font-variant-numeric in app.css (REQ-074).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "QA Pilot", template: "%s | QA Pilot" },
  description: "Bug tracking and QA management with AI assistance.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the boot script sets data-theme, data-mode, data-density and color-scheme on <html> before React runs
    <html lang="en" className={inter.variable} data-theme="indigo" data-mode="light" data-density="comfortable" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
