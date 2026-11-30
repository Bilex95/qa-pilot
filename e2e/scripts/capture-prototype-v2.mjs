// Captures screenshots of design/reference/approved-v2.html into design/screenshots-v2/.
// Usage (from e2e/): node scripts/capture-prototype-v2.mjs --set=all|key|themes [--only=id,id]
//   all    every registered screen, default state, role qa_lead (or the screen's first check role), 1440, light, indigo
//   key    the key screens at 390 light, 1440 dark and 390 dark (indigo)
//   themes the 6 theme screens in indigo, teal and coral (light, 1440) and a side by side image per screen
// One browser, one page at a time, viewport only (1x). Run each set as its own call.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = pathToFileURL(resolve(root, 'design/reference/approved-v2.html')).href;
const out = resolve(root, 'design/screenshots-v2');
const arg = (n, d) => { const a = process.argv.find(x => x.startsWith(`--${n}=`)); return a ? a.split('=')[1].split(',') : d; };
const SET = arg('set', ['all'])[0];
const ONLY = arg('only', null);

export const KEY = ['dashboard', 'bug-list', 'bug-detail', 'board', 'ai-home', 'ask-panel', 'test-run', 'qa-report', 'members', 'settings-general', 'guide', 'pricing', 'release-detail', 'login', 'notifications'];
export const THEME_SCREENS = ['dashboard', 'bug-list', 'bug-detail', 'ai-home', 'qa-report', 'members'];
const q = (path, o) => `${html}#${path}?${new URLSearchParams({ clean: '1', ...o })}`;

const browser = await chromium.launch();
const problems = [];
let screens;
{
  const c = await browser.newContext(); const p = await c.newPage(); await p.goto(html); await p.waitForSelector('#main');
  screens = await p.evaluate(() => window.QAP.screens()); await c.close();
}
const byId = Object.fromEntries(screens.map(s => [s.id, s]));
for (const id of [...KEY, ...THEME_SCREENS]) if (!byId[id]) problems.push(`unknown screen id ${id}`);

const shot = async (sc, o, width, file) => {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', e => problems.push(`${file}: page error ${e.message}`));
  try {
    await page.goto(q(sc.sample, { role: sc.checkRoles[0], ...o }));
    await page.waitForSelector('#main', { timeout: 8000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    mkdirSync(dirname(file), { recursive: true });
    await page.screenshot({ path: file, animations: 'disabled' });
  } catch (e) { problems.push(`${file}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
};

let n = 0;
if (SET === 'all') {
  for (const sc of screens) {
    if (ONLY && !ONLY.includes(sc.id)) continue;
    await shot(sc, { mode: 'light', theme: 'indigo' }, 1440, resolve(out, 'all-1440-light', `${sc.id}.png`)); n++;
  }
} else if (SET === 'key') {
  for (const id of KEY) {
    const sc = byId[id]; if (!sc) continue;
    if (ONLY && !ONLY.includes(id)) continue;
    await shot(sc, { mode: 'light', theme: 'indigo' }, 390, resolve(out, 'key-390-light', `${id}.png`)); n++;
    await shot(sc, { mode: 'dark', theme: 'indigo' }, 1440, resolve(out, 'key-1440-dark', `${id}.png`)); n++;
    await shot(sc, { mode: 'dark', theme: 'indigo' }, 390, resolve(out, 'key-390-dark', `${id}.png`)); n++;
  }
} else if (SET === 'themes') {
  const page0 = await browser.newContext({ viewport: { width: 1920, height: 400 } });
  for (const id of THEME_SCREENS) {
    const sc = byId[id]; if (!sc) continue;
    const files = {};
    for (const theme of ['indigo', 'teal', 'coral']) {
      files[theme] = resolve(out, 'themes', `${id}-${theme}.png`);
      await shot(sc, { mode: 'light', theme }, 1440, files[theme]); n++;
    }
    const imgs = Object.entries(files).map(([t, f]) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${t}</figcaption></figure>`).join('');
    const page = await page0.newPage();
    await page.setContent(`<body style="margin:0;display:flex;gap:8px;background:#fff;font:14px sans-serif"><style>figure{margin:0;width:640px}img{width:640px;display:block;border:1px solid #ccc}figcaption{padding:4px;text-align:center}</style>${imgs}</body>`);
    await page.screenshot({ path: resolve(out, 'themes', `${id}-side-by-side.png`), fullPage: true });
    await page.close(); n++;
  }
  await page0.close();
}
await browser.close();
console.log(`set ${SET}: ${n} images written to design/screenshots-v2`);
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }
