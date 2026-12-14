"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { isApiError } from "@/lib/api/errors";
import { AppearanceProvider } from "@/lib/preferences/provider";
import { SessionProvider } from "@/lib/session/session-provider";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    // A 403 `member_deactivated` on any request means an Org Admin turned this person's access off while the page was open (REQ-102):
    // read the sessions again, the workspace then shows the deactivated screen instead of an error on every panel
    const onDeactivated = (err: unknown) => {
      if (isApiError(err, "member_deactivated")) void client.invalidateQueries({ queryKey: ["me"] });
    };
    const client: QueryClient = new QueryClient({
        queryCache: new QueryCache({ onError: onDeactivated }),
        mutationCache: new MutationCache({ onError: onDeactivated }),
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: true, // D-025: refresh on focus, no live push
            retry: (count, err) => count < 2 && !(isApiError(err) && err.status >= 400 && err.status < 500),
          },
        },
    });
    return client;
  });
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
