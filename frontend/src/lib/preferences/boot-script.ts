import { DEFAULT_THEME, STORAGE_KEY } from "./model";

/**
 * Runs in <head> before the first paint and before React hydrates, so the page never shows the wrong theme or mode (REQ-065).
 * It repeats the rules of `model.ts` (sanitize, resolveMode, applyToRoot) in plain ES5 because it is inlined as text; the layout
 * check `check-appearance-flow.mjs` proves the two agree. A failure must never stop the page: the token file already defaults to
 * indigo and light.
 */
export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement,p={};try{p=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})||"{}")||{}}catch(e){}
var t=["indigo","teal","coral"].indexOf(p.theme)>-1?p.theme:${JSON.stringify(DEFAULT_THEME)};
var c=["system","light","dark"].indexOf(p.color_mode)>-1?p.color_mode:"system";
var n=["comfortable","compact"].indexOf(p.density)>-1?p.density:"comfortable";
var m=c==="system"?(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):c;
d.dataset.theme=t;d.dataset.mode=m;d.dataset.density=n;d.style.colorScheme=m}catch(e){}})();`;
