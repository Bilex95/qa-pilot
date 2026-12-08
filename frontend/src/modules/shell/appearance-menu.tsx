"use client";

import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import {
  COLOR_MODES,
  DENSITIES,
  DENSITY_LABELS,
  effectiveTheme,
  MODE_LABELS,
  THEME_LABELS,
  THEMES,
  type ColorMode,
  type Density,
  type Theme,
} from "@/lib/preferences/model";
import { useAppearance } from "@/lib/preferences/provider";

/** Quick switch for theme, colour mode and density inside the user menu, until the Settings area (SCR-45) arrives in Stage 9.
 *  Every choice applies at once and is saved to the account (API-235). The menu stays open so all three can be set in one visit. */
export function AppearanceMenu() {
  const { prefs, update } = useAppearance();
  const keepOpen = (e: Event) => e.preventDefault();
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Theme</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={effectiveTheme(prefs)} onValueChange={(v) => update({ theme: v as Theme })} aria-label="Theme">
        {THEMES.map((t) => (
          <DropdownMenuRadioItem key={t} value={t} onSelect={keepOpen} data-appearance="theme">
            {THEME_LABELS[t]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuLabel>Colour mode</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={prefs.color_mode} onValueChange={(v) => update({ color_mode: v as ColorMode })} aria-label="Colour mode">
        {COLOR_MODES.map((m) => (
          <DropdownMenuRadioItem key={m} value={m} onSelect={keepOpen} data-appearance="mode">
            {MODE_LABELS[m]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuLabel>Density</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={prefs.density} onValueChange={(v) => update({ density: v as Density })} aria-label="Density">
        {DENSITIES.map((d) => (
          <DropdownMenuRadioItem key={d} value={d} onSelect={keepOpen} data-appearance="density">
            {DENSITY_LABELS[d]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
    </>
  );
}
