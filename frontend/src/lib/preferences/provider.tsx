"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";

import { useToast } from "@/components/ui/toast";
import { api, unwrap } from "@/lib/api/client";
import { useSession } from "@/lib/session/session-provider";

import { applyToRoot, resolveMode, sanitize, type Preferences } from "./model";
import { getServerSnapshot, getSnapshot, setLocal, subscribe } from "./store";

type AppearanceValue = {
  prefs: Preferences;
  /** The mode in force right now (`system` resolved through the operating system). */
  mode: "light" | "dark";
  /** Change some choices at once: applied immediately, saved to the account when signed in (API-235). */
  update: (changes: Partial<Preferences>) => void;
};

const AppearanceContext = createContext<AppearanceValue | null>(null);
const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeSystem(cb: () => void): () => void {
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb); // `system` follows the operating system live (REQ-065)
  return () => mq.removeEventListener("change", cb);
}

/** Theme, colour mode and density (REQ-064 to REQ-066): the attributes on <html> are set before first paint by the boot script;
 *  this provider keeps them in step with the stored choice, the operating system and the account. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const toast = useToast();
  const prefs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const systemDark = useSyncExternalStore(subscribeSystem, () => window.matchMedia(DARK_QUERY).matches, () => false);
  const signedIn = status === "authenticated";

  useEffect(() => applyToRoot(prefs, systemDark), [prefs, systemDark]);

  // The account copy wins after a sign in: it is how a choice made on another device arrives here
  const saved = useQuery({
    queryKey: ["preferences"],
    queryFn: async () => sanitize(await unwrap(api.GET("/api/v1/auth/me/preferences"))),
    enabled: signedIn,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (saved.data) setLocal(saved.data);
  }, [saved.data]);

  // The saved copy is read once per sign in; a later answer to this mutation is not copied back (it could land after a newer click)
  const { mutate } = useMutation({
    mutationFn: (changes: Partial<Preferences>) => unwrap(api.PUT("/api/v1/auth/me/preferences", { body: changes })),
  });

  const update = useCallback(
    (changes: Partial<Preferences>) => {
      const before = getSnapshot();
      setLocal({ ...before, ...changes });
      if (signedIn) {
        mutate(changes, {
          onError: () => {
            setLocal(before);
            toast("Your appearance choice was not saved. Try again.", "error");
          },
        });
      }
    },
    [signedIn, mutate, toast],
  );

  const value = useMemo<AppearanceValue>(
    () => ({ prefs, mode: resolveMode(prefs.color_mode, systemDark), update }),
    [prefs, systemDark, update],
  );
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error("useAppearance must be used inside AppearanceProvider");
  return ctx;
}
