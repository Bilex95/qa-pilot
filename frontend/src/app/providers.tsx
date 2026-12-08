"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { isApiError } from "@/lib/api/errors";
import { AppearanceProvider } from "@/lib/preferences/provider";
import { SessionProvider } from "@/lib/session/session-provider";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: true, // D-025: refresh on focus, no live push
            retry: (count, err) => count < 2 && !(isApiError(err) && err.status >= 400 && err.status < 500),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ToastProvider>
          <AppearanceProvider>{children}</AppearanceProvider>
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
