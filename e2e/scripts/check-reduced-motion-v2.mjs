// Reduced motion check for the version 2 prototype (Stage 7 step 5a).
// With prefers-reduced-motion: reduce AND with the Preview switch data-motion="reduced" (each on its own, and both together),
// no element (nor its ::before and ::after) has a CSS animation or transition longer than 1 ms, no animation or transition
// is running (document.getAnimations()), the page still renders without console errors and the main controls still work
// (AI panel, a menu and a dialog open and close).
// Usage (from e2e/): node scripts/check-reduced-motion-v2.mjs [--widths=1440,390]
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { requireChecked } from './lib/require-checked.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = pathToFileURL(resolve(root, 'design/reference/approved-v2.html')).href;
const arg = (name, dflt) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1].split(',') : dflt; };
const WIDTHS = arg('widths', ['1440', '390']).map(Number);
const failures = []; let pages = 0;

// [screen id, state, role]
const KEY = [
  ['dashboard', 'default', 'qa_lead'], ['dashboard', 'widgets-loading', 'qa_lead'], ['bug-list', 'default', 'qa_lead'], ['bug-detail', 'default', 'qa_lead'], ['bug-detail', 'ai', 'qa_lead'],
  ['bug-new', 'default', 'qa_lead'], ['board', 'default', 'qa_lead'], ['test-run', 'default', 'qa_lead'], ['release-detail', 'default', 'qa_lead'], ['ai-home', 'default', 'qa_lead'],
  ['ask-panel', 'thinking', 'qa_lead'], ['settings-general', 'default', 'org_admin'], ['members', 'default', 'org_admin'], ['roles', 'default', 'org_admin'], ['settings-security', 'default', 'org_admin'],
  ['qa-report', 'ai-drafting', 'qa_lead'], ['qa-reports', 'loading', 'qa_lead'], ['public-report', 'loading', 'qa_lead'], ['pricing', 'waitlist-submitting', 'viewer'], ['guide-article', 'default', 'qa_lead'],
  ['tour', 'step-2', 'qa_lead'], ['annotation-editor', 'saving', 'qa_lead'], ['exploratory-session', 'saving', 'qa_lead'], ['notifications', 'default', 'qa_lead'], ['flaky', 'default', 'qa_lead'], ['login', 'default', 'viewer'],
];

const audit = () => {
  const ms = v => v.split(',').map(s => { s = s.trim(); return s.endsWith('ms') ? parseFloat(s) : parseFloat(s) * 1000; });
  const bad = [];
  const test = (el, pseudo) => {
    const s = getComputedStyle(el, pseudo);
    const tag = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].slice(0, 2).join('.')}${pseudo || ''}`;
    const an = s.animationName.split(',').map(x => x.trim()), ad = ms(s.animationDuration);
    an.forEach((n, i) => { if (n !== 'none' && (ad[i % ad.length] || 0) > 1) bad.push(`${tag} animation ${n} ${ad[i % ad.length]}ms`); });
    const tp = s.transitionProperty.split(',').map(x => x.trim()), td = ms(s.transitionDuration), tdl = ms(s.transitionDelay);
    tp.forEach((p, i) => { const d = td[i % td.length] || 0, dl = tdl[i % tdl.length] || 0; if (p !== 'none' && (d > 1 || dl > 1)) bad.push(`${tag} transition ${p} ${d}ms delay ${dl}ms`); });
  };
  for (const el of document.querySelectorAll('body, body *')) { if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue; test(el); test(el, '::before'); test(el, '::after'); }
  const running = document.getAnimations().filter(a => { const t = a.effect && a.effect.getComputedTiming(); return t && t.activeDuration > 1 && t.iterations !== 0 && a.playState === 'running'; }).map(a => (a.animationName || a.transitionProperty || 'animation'));
  return { bad: [...new Set(bad)], running: [...new Set(running)] };
};

const browser = await chromium.launch();
const q = (path, o = {}) => `${html}#${path}?${new URLSearchParams({ clean: '1', mode: 'light', ...o })}`;
let screens;
{ const c = await browser.newContext(); const p = await c.newPage(); await p.goto(html); await p.waitForSelector('#main'); screens = await p.evaluate(() => window.QAP.screens()); await c.close(); }

// variants: media only, switch only, both
const VARIANTS = process.argv.includes('--control') ? [['control-full-motion', 'no-preference', { motion: 'full' }]] /* sanity: this must FAIL, proving the audit sees motion */
  : [['media', 'reduce', {}], ['switch', 'no-preference', { motion: 'reduced' }], ['both', 'reduce', { motion: 'reduced' }]];
for (const width of WIDTHS) for (const [vname, media, extra] of VARIANTS) {
  for (const [id, state, role] of KEY) {
    const sc = screens.find(s => s.id === id); if (!sc) { failures.push(`${id}: not registered`); continue; }
    const label = `${id}/${state}/${vname}/${width}`;
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: media });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    try {
      const o = { role, ...extra }; if (state !== 'default') o.state = state;
      await page.goto(q(sc.sample, o)); await page.waitForSelector('#main', { timeout: 5000 }); await page.waitForTimeout(120);
      pages++;
      if (vname === 'switch') { const dm = await page.evaluate(() => document.documentElement.dataset.motion); if (dm !== 'reduced') failures.push(`${label}: data-motion is ${dm}, not reduced`); }
      const a = await page.evaluate(audit);
      if (a.bad.length) failures.push(`${label}: ${a.bad.length} animated rule(s) over 1 ms: ${a.bad.slice(0, 3).join(' | ')}`);
      if (a.running.length) failures.push(`${label}: running animation ${a.running.slice(0, 3).join(', ')}`);
      const txt = await page.locator('#app').innerText(); if (txt.trim().length < 20) failures.push(`${label}: blank page`);
      if (errors.length) failures.push(`${label}: console error ${errors[0]}`);
      // the page still works: AI panel, a menu and (where present) a dialog open and close
      if (id === 'dashboard' && state === 'default') {
        const w2 = width <= 1023;
        await page.click('.ai-btn'); await page.waitForTimeout(80);
        if (!(await page.evaluate(() => document.body.classList.contains('ai-open')))) failures.push(`${label}: AI panel did not open`);
        const a2 = await page.evaluate(audit); if (a2.bad.length || a2.running.length) failures.push(`${label}: AI panel open: ${[...a2.bad, ...a2.running].slice(0, 2).join(' | ')}`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(80);
        if (await page.evaluate(() => document.body.classList.contains('ai-open'))) failures.push(`${label}: AI panel did not close`);
        await page.click('[data-action="org-menu"]'); await page.waitForSelector('.menu');
        const a3 = await page.evaluate(audit); if (a3.bad.length || a3.running.length) failures.push(`${label}: menu open: ${[...a3.bad, ...a3.running].slice(0, 2).join(' | ')}`);
        await page.keyboard.press('Escape');
        if (w2) { await page.click('[data-action="open-nav"]'); await page.waitForTimeout(60); const a4 = await page.evaluate(audit); if (a4.bad.length || a4.running.length) failures.push(`${label}: nav drawer open: ${[...a4.bad, ...a4.running].slice(0, 2).join(' | ')}`); }
      }
      if (id === 'bug-detail' && state === 'default') {
        await page.click('[data-action="confirm-delete"]'); await page.waitForSelector('.modal');
        const a5 = await page.evaluate(audit); if (a5.bad.length || a5.running.length) failures.push(`${label}: dialog open: ${[...a5.bad, ...a5.running].slice(0, 2).join(' | ')}`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(60);
        if (await page.locator('.modal').count()) failures.push(`${label}: dialog did not close`);
      }
    } catch (e) { failures.push(`${label}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
}
await browser.close();
console.log(`reduced motion: ${pages} pages (${KEY.length} screens and states x ${VARIANTS.length} variants x ${WIDTHS.length} widths)`);
if (failures.length) { console.log(`\nREDUCED MOTION CHECK FAILED: ${failures.length} problem(s)`); const seen = new Set(); for (const f of failures) { const k = f.replace(/^[^:]*: /, ''); if (!seen.has(k)) { console.log(' -', f); seen.add(k); } } process.exit(1); }
requireChecked(pages, 'pages');
console.log('REDUCED MOTION CHECK PASSED');
