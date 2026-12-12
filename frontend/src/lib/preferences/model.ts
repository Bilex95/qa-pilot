/** Appearance choices (REQ-064 to REQ-066). The server copy is API-234 and API-235; the local copy only gives the first paint. */
export const THEMES = ["indigo", "teal", "coral"] as const;
export const COLOR_MODES = ["system", "light", "dark"] as const;
export const DENSITIES = ["comfortable", "compact"] as const;

export type Theme = (typeof THEMES)[number];
export type ColorMode = (typeof COLOR_MODES)[number];
export type Density = (typeof DENSITIES)[number];

/** `theme: null` means the workspace default. Until the organisation settings exist (Stage 9) that is the locked brand theme. */
export type Preferences = { theme: Theme | null; color_mode: ColorMode; density: Density };

export const DEFAULT_THEME: Theme = "indigo";
export const DEFAULT_PREFERENCES: Preferences = { theme: null, color_mode: "system", density: "comfortable" };

export const THEME_LABELS: Record<Theme, string> = { indigo: "Indigo", teal: "Deep teal", coral: "Warm coral" };
export const MODE_LABELS: Record<ColorMode, string> = { system: "Match system", light: "Light", dark: "Dark" };
export const DENSITY_LABELS: Record<Density, string> = { comfortable: "Comfortable", compact: "Compact" };

export const STORAGE_KEY = "qa-pilot.appearance";

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/** Anything that is not a valid choice falls back to the default for that field (a stale or edited local copy never breaks the page). */
export function sanitize(raw: unknown): Preferences {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: oneOf(THEMES, o.theme) ? o.theme : null,
    color_mode: oneOf(COLOR_MODES, o.color_mode) ? o.color_mode : DEFAULT_PREFERENCES.color_mode,
    density: oneOf(DENSITIES, o.density) ? o.density : DEFAULT_PREFERENCES.density,
  };
}

/** `system` follows the operating system; `light` and `dark` override it. */
export function resolveMode(mode: ColorMode, systemPrefersDark: boolean): "light" | "dark" {
  return mode === "system" ? (systemPrefersDark ? "dark" : "light") : mode;
}

let workspaceTheme: Theme = DEFAULT_THEME;

/** The accent the workspace chose in Settings, General (REQ-104). It is the theme of everyone who has not picked their own. */
export function setWorkspaceTheme(theme: string | null | undefined): void {
  workspaceTheme = oneOf(THEMES, theme) ? theme : DEFAULT_THEME;
}

export function effectiveTheme(p: Preferences): Theme {
  return p.theme ?? workspaceTheme;
}

type RootLike = { dataset: DOMStringMap; style: { colorScheme: string } };

/** Set the attributes the token file reads. Never touches a class or any other attribute. */
export function applyToRoot(p: Preferences, systemPrefersDark: boolean, root: RootLike = document.documentElement): void {
  const mode = resolveMode(p.color_mode, systemPrefersDark);
  root.dataset.theme = effectiveTheme(p);
  root.dataset.mode = mode;
  root.dataset.density = p.density;
  root.style.colorScheme = mode;
}

export function readStored(): Preferences {
  try {
    return sanitize(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function writeStored(p: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* private mode or blocked storage: the server copy still restores the choice on the next sign in */
  }
}
