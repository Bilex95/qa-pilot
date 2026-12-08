// Render and accessibility check for the version 2 prototype (design/reference/approved-v2.html).
// For every registered screen, in every state, at 1440 and 390 px, in light and dark mode (default brand theme):
//   no console errors, no horizontal scroll, exactly one h1, Label in Name (WCAG 2.5.3) for every control that has an
//   aria-label, no interactive target below the size rules, a visible focus indicator on the first focusable elements,
//   and an axe scan (WCAG 2.1 A and AA plus label-content-name-mismatch) with zero serious or critical violations.
// Extra passes cover the overlays (preview menu, AI panel, notifications, account and org menus, dialogs),
// the other two brand themes and the compact density.
// One page at a time, one browser, to keep memory low. Windows host, no Docker.
// Usage (from e2e/): node scripts/check-prototype-v2.mjs [--only=id,id] [--widths=1440,390] [--modes=light,dark]
//                                                      [--themes=indigo] [--roles=all] [--skip-extras]
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { requireChecked } from './lib/require-checked.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = pathToFileURL(resolve(root, 'design/reference/approved-v2.html')).href;
const arg = (name, dflt) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1].split(',') : dflt; };
const ONLY = arg('only', null), WIDTHS = arg('widths', ['1440', '390']).map(Number), MODES = arg('modes', ['light', 'dark']), THEMES = arg('themes', ['indigo']);
const SKIP_EXTRAS = process.argv.includes('--skip-extras');
const DENSITY = arg('density', [null])[0]; // --density=compact runs every screen in compact density (labels carry no density)
const failures = [];
let pages = 0, axeRuns = 0;

// ---- in page audits (serialised into the browser) -------------------------------------------------------------
const audits = () => {
  const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const shown = el => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  const visibleText = el => {
    let t = '';
    const walk = n => {
      if (n.nodeType === 3) { t += n.textContent; return; }
      if (n.nodeType !== 1) return;
      const s = getComputedStyle(n);
      if (n.getAttribute('aria-hidden') === 'true' || s.display === 'none' || s.visibility === 'hidden' || n.classList.contains('sr-only') || n.tagName === 'svg') return;
      n.childNodes.forEach(walk);
    };
    el.childNodes.forEach(walk);
    return t;
  };
  const out = { h1: [...document.querySelectorAll('h1')].filter(shown).length, scrollX: document.documentElement.scrollWidth - window.innerWidth, lin: [], small: [] };
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=tab], [role=button]';
  const vw = window.innerWidth, compact = document.documentElement.dataset.density === 'compact';
  const need = vw <= 1024 ? 44 : (compact ? 32 : 44);
  for (const el of document.querySelectorAll(sel)) {
    if (!shown(el) && !(el.type === 'checkbox' || el.type === 'radio')) continue;
    const label = el.getAttribute('aria-label');
    if (label && !['TEXTAREA', 'INPUT', 'SELECT'].includes(el.tagName)) {
      const vis = norm(visibleText(el));
      if (vis && !norm(label).includes(vis)) out.lin.push(`${el.tagName.toLowerCase()} "${label}" does not contain its visible text "${vis}"`);
    }
    let r = el.getBoundingClientRect();
    if (r.right < 0 || r.left < 0 && el.classList.contains('skip')) continue;
    if (el.classList.contains('skip')) continue;
    if ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // inline links inside a sentence are exempt (WCAG 2.5.8)
    if (el.tagName === 'A' && el.parentElement && !el.closest('.btn, .nav, .brand, .menu, td, th, .card, .rd-card, li.proj, .suite-list, .crumbs') && norm(el.parentElement.textContent) !== norm(el.textContent)) continue;
    if (el.closest('.crumbs') && norm(el.parentElement.textContent) !== norm(el.textContent)) continue;
    const iconOnly = !norm(visibleText(el));
    const tooTall = r.height < need - 0.5;
    const tooNarrow = iconOnly && r.width < need - 0.5;
    if (tooTall || tooNarrow) out.small.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')} "${(el.getAttribute('aria-label') || visibleText(el) || '').trim().slice(0, 30)}" is ${Math.round(r.width)}x${Math.round(r.height)}, needs ${need}`);
  }
  return out;
};
const focusAudit = async page => {
  const res = [];
  await page.keyboard.press('Tab');
  for (let i = 0; i < 2; i++) {
    const info = await page.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const s = getComputedStyle(e);
      return { tag: e.tagName.toLowerCase(), cls: e.className, outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, shadow: s.boxShadow !== 'none' };
    });
    res.push(info);
    await page.keyboard.press('Tab');
  }
  return res;
};

// ---- runner ---------------------------------------------------------------------------------------------------
const browser = await chromium.launch();
const run = async (label, url, { width, extra, skipFocus, minorAxe } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(url); await page.waitForSelector('#main', { timeout: 5000 });
    await page.waitForTimeout(40);
    if (extra) await extra(page);
    pages++;
    const text = await page.locator('#app').innerText();
    if (text.trim().length < 20) failures.push(`${label}: blank page`);
    if (/undefined|NaN|\[object Object\]/.test(text)) failures.push(`${label}: rendered undefined, NaN or [object Object]`);
    if (errors.length) failures.push(`${label}: console error ${errors.slice(0, 2).join('; ')}`);
    const a = await page.evaluate(audits);
    if (a.h1 !== 1) failures.push(`${label}: ${a.h1} visible h1 (needs 1)`);
    if (a.scrollX > 1) failures.push(`${label}: horizontal scroll, page is ${a.scrollX}px wider than the window`);
    for (const m of a.lin.slice(0, 3)) failures.push(`${label}: label in name: ${m}`);
    for (const m of a.small.slice(0, 4)) failures.push(`${label}: small target: ${m}`);
    if (!skipFocus) {
      const f = await focusAudit(page);
      f.forEach((x, i) => { if (!x) failures.push(`${label}: focus ${i + 1} not on an element`); else if (!x.outline && !x.shadow) failures.push(`${label}: no visible focus indicator on ${x.tag}.${x.cls}`); });
    }
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).options({ rules: { 'label-content-name-mismatch': { enabled: true } } }).analyze();
    axeRuns++;
    for (const v of axe.violations.filter(v => ['serious', 'critical'].includes(v.impact))) {
      failures.push(`${label}: axe ${v.id} (${v.impact}): ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')}`);
    }
  } catch (e) { failures.push(`${label}: ${e.message.split('\n')[0]}`); }
  if (process.argv.includes('--progress')) console.log(`done ${label}`);
  await ctx.close();
};
const q = (path, o = {}) => `${html}#${path}?${new URLSearchParams({ clean: '1', ...o })}`;

// registry
let screens;
{
  const ctx = await browser.newContext(); const p = await ctx.newPage(); await p.goto(html); await p.waitForSelector('#main');
  screens = await p.evaluate(() => window.QAP.screens()); await ctx.close();
}
let totalStates = 0;
for (const sc of screens) {
  if (ONLY && !ONLY.includes(sc.id)) continue;
  if (process.argv.includes('--extras-only')) break;
  const roles = process.argv.includes('--roles=all') ? ['org_admin', 'qa_lead', 'qa_engineer', 'developer', 'viewer'] : sc.checkRoles;
  for (const state of sc.states) for (const role of roles) for (const mode of MODES) for (const theme of THEMES) for (const width of WIDTHS) {
    totalStates++;
    const o = { role, mode, theme }; if (state !== 'default') o.state = state;
    if (DENSITY) o.density = DENSITY;
    await run(`${sc.id}/${state}/${role}/${theme}-${mode}${DENSITY ? '-' + DENSITY : ''}/${width}`, q(sc.sample, o), { width });
  }
}
if (!process.argv.includes('--extras-only')) console.log(`screens ${screens.length}, screen states ${totalStates / (MODES.length * THEMES.length * WIDTHS.length)} (roles counted), pages rendered ${pages}, axe scans ${axeRuns}`);

// extras: overlays, other themes, compact density
if (!SKIP_EXTRAS && !ONLY) {
  for (const width of WIDTHS) for (const mode of MODES) {
    const base = q('/o/lumen/dashboard', { mode, role: 'qa_lead' });
    const unclean = `${html}#/o/lumen/dashboard?${new URLSearchParams({ mode, role: 'qa_lead' })}`;
    await run(`extra/shell-with-preview/${mode}/${width}`, unclean, { width });
    await run(`extra/preview-menu/${mode}/${width}`, unclean, { width, skipFocus: true, extra: async p => { await p.click('[data-action="preview-menu"]'); await p.waitForSelector('.menu'); } });
    await run(`extra/ai-panel/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.click('.ai-btn'); await p.waitForTimeout(80); } });
    await run(`extra/notifications/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.click('[data-action="notif-menu"]'); await p.waitForSelector('.menu'); } });
    await run(`extra/account-menu/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.click('[data-action="user-menu"]'); await p.waitForSelector('.menu'); } });
    await run(`extra/org-menu/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.click('[data-action="org-menu"]'); await p.waitForSelector('.menu'); } });
    await run(`extra/nav-drawer/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { if (width <= 1023) { await p.click('[data-action="open-nav"]'); await p.waitForTimeout(80); } } });
    await run(`extra/delete-dialog/${mode}/${width}`, q('/o/lumen/bugs/WEB-142', { mode, role: 'qa_lead' }), { width, skipFocus: true, extra: async p => { await p.click('[data-action="confirm-delete"]'); await p.waitForSelector('.modal'); } });
    await run(`extra/new-project-dialog/${mode}/${width}`, q('/o/lumen/projects', { mode, role: 'qa_lead' }), { width, skipFocus: true, extra: async p => { await p.click('[data-action="new-project"]'); await p.waitForSelector('.modal'); } });
    // step 5a: toasts, dialogs opened by shortcut, drawers and the tour
    await run(`extra/toast-success/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.evaluate(() => toast('Saved changes')); await p.waitForSelector('.toast'); } });
    await run(`extra/toast-error/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.evaluate(() => toast('Could not save, try again', 'error')); await p.waitForSelector('.toast.error'); } });
    await run(`extra/shortcuts-dialog/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.keyboard.press('Shift+?'); await p.waitForSelector('.modal-back[data-kb]'); } });
    await run(`extra/audit-drawer/${mode}/${width}`, q('/o/lumen/settings/audit', { mode, role: 'org_admin' }), { width, skipFocus: true, extra: async p => { await p.locator('a[aria-label^="View details"]').first().click(); await p.waitForSelector('.set-drawer'); } });
    await run(`extra/webhook-drawer/${mode}/${width}`, q('/o/lumen/settings/integrations/webhooks/wh1', { mode, role: 'org_admin', state: 'detail' }), { width, skipFocus: true });
    await run(`extra/tour-step/${mode}/${width}`, q('/o/lumen/tour', { mode, role: 'qa_lead', state: 'step-3' }), { width, skipFocus: true });
    await run(`extra/notification-popover/${mode}/${width}`, base, { width, skipFocus: true, extra: async p => { await p.click('[data-action="notif-menu"]'); await p.waitForSelector('.menu'); } });
    await run(`extra/settings-subnav/${mode}/${width}`, q('/o/lumen/settings', { mode, role: 'org_admin', tab: 'labels' }), { width });
  }
  if (!process.argv.includes('--overlays-only')) for (const theme of ['teal', 'coral']) for (const mode of MODES) for (const width of WIDTHS) {
    for (const id of ['dashboard', 'bug-list', 'bug-detail', 'board', 'login']) {
      const sc = screens.find(s => s.id === id);
      await run(`theme/${id}/${theme}-${mode}/${width}`, q(sc.sample, { theme, mode, role: 'qa_lead' }), { width });
    }
  }
  if (!process.argv.includes('--overlays-only')) for (const width of [1440, 390]) for (const id of ['dashboard', 'bug-list', 'bug-detail', 'board', 'test-run']) {
    const sc = screens.find(s => s.id === id);
    await run(`compact/${id}/${width}`, q(sc.sample, { density: 'compact', role: 'qa_lead' }), { width });
  }
}
await browser.close();

if (failures.length) {
  console.log(`\nRENDER CHECK FAILED: ${failures.length} problem(s)`);
  const seen = new Set();
  for (const f of failures) { const k = f.replace(/^[^:]*: /, '').replace(/\d+x\d+/g, 'NxN'); if (!seen.has(k) || process.argv.includes('--all')) { console.log(' -', f); seen.add(k); } }
  console.log(`(${failures.length} total, ${seen.size} distinct; pass --all to list every one)`);
  process.exit(1);
}
requireChecked(pages, 'pages');
console.log(`RENDER CHECK PASSED: ${pages} pages, ${axeRuns} axe scans, 0 problems`);
