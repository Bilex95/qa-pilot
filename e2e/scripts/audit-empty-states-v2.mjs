// Empty states audit for the version 2 prototype (REQ-163).
// Opens every registered screen in the states that can show an empty or notice box, for an Org Admin and a Viewer, and
// lists every `.state-box` that is not an error: its title, whether it has a sentence of text, and whether it offers a next step
// (a link or a button). A box with no sentence or no link or button is reported as a problem.
// One page at a time, 1440 px, light mode, one browser. Foreground only.
// Usage (from e2e/): node scripts/audit-empty-states-v2.mjs [--only=id,id] [--roles=org_admin,viewer] [--all-states] [--list]
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { requireChecked } from './lib/require-checked.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = pathToFileURL(resolve(root, 'design/reference/approved-v2.html')).href;
const arg = (name, dflt) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1].split(',') : dflt; };
const ONLY = arg('only', null), ROLES = arg('roles', ['org_admin', 'viewer']);
const CANDIDATE = /empty|none|^new$|hidden|^off$|archived|filtered|no-|unread|^soon$|expired|denied|results|^default$|^start$/;
const browser = await chromium.launch();
const probe = async (page, url) => {
  await page.goto(url); await page.waitForSelector('#main', { timeout: 5000 }); await page.waitForTimeout(30);
  return page.evaluate(() => [...document.querySelectorAll('.state-box:not(.error)')].filter(b => b.getBoundingClientRect().width > 1).map(b => {
    const h = b.querySelector('h1,h2,h3'), p = b.querySelector('p');
    return { title: h ? h.textContent.trim() : '', text: p ? p.textContent.trim() : '', actions: b.querySelectorAll('a[href], button').length, guide: !!b.querySelector('a[href*="/guide"]') };
  }));
};
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await ctx.newPage();
await page.goto(html); await page.waitForSelector('#main');
const screens = await page.evaluate(() => window.QAP.screens());
const seen = new Map(); const problems = []; let pages = 0;
for (const sc of screens) {
  if (ONLY && !ONLY.includes(sc.id)) continue;
  const states = process.argv.includes('--all-states') ? sc.states : sc.states.filter(s => CANDIDATE.test(s));
  for (const state of states) for (const role of ROLES) {
    const q = new URLSearchParams({ clean: '1', role, ...(state === 'default' ? {} : { state }) });
    let boxes = [];
    try { boxes = await probe(page, `${html}#${sc.sample}?${q}`); } catch (e) { problems.push(`${sc.id}/${state}/${role}: ${e.message.split('\n')[0]}`); continue; }
    pages++;
    for (const b of boxes) {
      const key = `${sc.id}|${state}|${b.title}`;
      const rec = seen.get(key) || { sc: sc.id, state, title: b.title, roles: [], ok: true, why: [] };
      rec.roles.push(`${role}${b.actions ? '' : ' (no link or button)'}`);
      if (b.text.length < 20) { rec.ok = false; rec.why.push('no sentence'); }
      if (!b.actions) { rec.ok = false; rec.why.push(`no next step for ${role}`); }
      seen.set(key, rec);
    }
  }
}
await browser.close();
const all = [...seen.values()];
if (process.argv.includes('--list')) for (const r of all) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.sc}/${r.state}: ${r.title}${r.ok ? '' : '  <- ' + [...new Set(r.why)].join(', ')}`);
const bad = all.filter(r => !r.ok);
console.log(`pages ${pages}, boxes found ${all.length}, with a sentence and a next step ${all.length - bad.length}, failing ${bad.length}`);
for (const r of bad) console.log(` - ${r.sc}/${r.state}: "${r.title}" (${[...new Set(r.why)].join(', ')})`);
for (const p of problems) console.log(` ! ${p}`);
requireChecked(pages, 'pages');
process.exit(bad.length || problems.length ? 1 : 0);
