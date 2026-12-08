// Appearance foundations (I-27: REQ-064 to REQ-066, REQ-069, REQ-074).
//   1. no flash: with every script chunk blocked (React never runs) the inline boot script alone has set theme, mode and density
//   2. an invalid stored copy reads as the defaults (indigo, system, comfortable)
//   3. system mode follows an emulated prefers-color-scheme live; light and dark override it
//   4. the user menu switches theme, mode and density with no reload, the tokens really change, the choice survives a reload
//   5. the account restores the choice when the local copy is gone (a new device), and a null theme is the workspace default
//   6. density: compact changes row and control height at 1440 and changes no target size at 390
//   7. motion: transitions use the 150 to 250 ms tokens; reduced motion makes every duration 0 and stops the shimmer loop
//   8. type: the sans family is served from the app (no third party request) and tables and metrics use tabular numerals
// Usage (from e2e/, stack up, baseline seeded): node scripts/check-appearance-flow.mjs [--base http://localhost:3000] [--api http://localhost:8000]
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const STORAGE_KEY = 'qa-pilot.appearance';
const BRAND = { indigo: { light: '#4F46E5', dark: '#818CF8' }, teal: { light: '#0F766E', dark: '#2DD4BF' }, coral: { light: '#C2391B', dark: '#FF8A6B' } };
const PAGE_BG = { light: '#F4F5F8', dark: '#0D1016' };

const failures = [];
let checks = 0;
const expect = (ok, what) => { checks++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const attrs = (page) => page.evaluate(() => {
  const d = document.documentElement;
  return { theme: d.dataset.theme, mode: d.dataset.mode, density: d.dataset.density, scheme: d.style.colorScheme };
});
const token = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toUpperCase(), name);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** One CSS time ("150ms", ".15s", "0.15s", "0s") in whole milliseconds; NaN when it is not a time. */
const toMs = (v) => { const t = String(v).trim(); const n = parseFloat(t); return Number.isNaN(n) ? NaN : Math.round(t.endsWith('ms') ? n : n * 1000); };

const browser = await chromium.launch();
async function signedIn(options) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  page.setDefaultTimeout(120_000);
  const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: 'amara@lumenfreight.test', password: PW } });
  if (!res.ok()) throw new Error(`sign in failed with ${res.status()}`);
  const { access_token: accessToken } = await res.json();
  return { ctx, page, accessToken };
}
async function resetAccount(page, accessToken) {
  await page.request.put(`${API}/api/v1/auth/me/preferences`, {
    headers: { Authorization: `Bearer ${accessToken}` }, data: { theme: null, color_mode: 'system', density: 'comfortable' } });
}

try {
  // 1 and 2: the boot script alone, React blocked
  {
    const ctx = await browser.newContext({ colorScheme: 'light' });
    await ctx.route('**/_next/static/chunks/**', (r) => r.abort());
    const cases = [
      [{ theme: 'coral', color_mode: 'dark', density: 'compact' }, { theme: 'coral', mode: 'dark', density: 'compact', scheme: 'dark' }, 'stored coral, dark, compact'],
      [{ theme: 'teal', color_mode: 'light', density: 'comfortable' }, { theme: 'teal', mode: 'light', density: 'comfortable', scheme: 'light' }, 'stored teal, light'],
      [{ theme: 'purple', color_mode: 'auto', density: 'tight' }, { theme: 'indigo', mode: 'light', density: 'comfortable', scheme: 'light' }, 'invalid stored values fall back to the defaults'],
      [{ theme: null, color_mode: 'system', density: 'comfortable' }, { theme: 'indigo', mode: 'light', density: 'comfortable', scheme: 'light' }, 'null theme is the workspace default, system follows a light system'],
    ];
    for (const [stored, want, label] of cases) {
      const page = await ctx.newPage();
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify(stored)]);
      await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
      expect(same(await attrs(page), want), `no flash, React blocked: ${label} (${JSON.stringify(await attrs(page))})`);
      await page.close();
    }
    const page = await ctx.newPage();
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    expect(same(await attrs(page), { theme: 'indigo', mode: 'light', density: 'comfortable', scheme: 'light' }), 'first visit with nothing stored: indigo, light, comfortable');
    await ctx.close();
  }

  // 3: system mode follows prefers-color-scheme live
  {
    const ctx = await browser.newContext({ colorScheme: 'dark' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(120_000);
    await page.goto(`${BASE}/login`);
    await page.waitForSelector('#l-email');
    expect((await attrs(page)).mode === 'dark' && (await token(page, '--page')) === PAGE_BG.dark, 'system mode on a dark system: dark tokens');
    await page.evaluate(() => { window.__noReload = true; });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.mode === 'light');
    expect((await token(page, '--page')) === PAGE_BG.light && await page.evaluate(() => window.__noReload === true), 'system mode follows the system to light with no reload');
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ theme: null, color_mode: 'dark', density: 'comfortable' })), STORAGE_KEY);
    await page.reload();
    await page.waitForSelector('#l-email');
    await page.emulateMedia({ colorScheme: 'light' });
    expect((await attrs(page)).mode === 'dark', 'dark overrides a light system');
    await ctx.close();
  }

  // 4 and 5: the user menu, no reload, reload keeps it, the account restores it
  {
    const { ctx, page, accessToken } = await signedIn({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    try {
      await resetAccount(page, accessToken);
      await page.goto(`${BASE}/o/lumen/dashboard`);
      await page.waitForSelector('.user-btn');
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => { window.__noReload = true; });
      const open = async () => { await page.click('.user-btn'); await page.waitForSelector('.menu'); };
      const choose = async (group, label) => {
        if (!(await page.locator('.menu').count())) await open();
        await page.locator(`.menu [data-appearance="${group}"]`, { hasText: label }).click();
      };
      for (const theme of ['teal', 'coral', 'indigo']) {
        const label = { teal: 'Deep teal', coral: 'Warm coral', indigo: 'Indigo' }[theme];
        for (const mode of ['dark', 'light']) {
          await choose('theme', label);
          await choose('mode', mode === 'dark' ? 'Dark' : 'Light');
          const got = await attrs(page);
          expect(got.theme === theme && got.mode === mode, `menu: ${theme} ${mode} applied at once (${got.theme} ${got.mode})`);
          expect((await token(page, '--brand')) === BRAND[theme][mode].toUpperCase(), `menu: --brand is ${BRAND[theme][mode]} for ${theme} ${mode}`);
        }
      }
      expect(await page.evaluate(() => window.__noReload === true), 'the page was never reloaded while switching');
      // the checked item carries aria-checked
      expect(await page.locator('.menu [role="menuitemradio"][aria-checked="true"]').count() === 3, 'one checked radio per group (theme, mode, density)');
      await choose('theme', 'Deep teal');
      await choose('mode', 'Dark');
      await choose('density', 'Compact');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800); // the save request
      await page.reload();
      await page.waitForSelector('.user-btn');
      expect(same(await attrs(page), { theme: 'teal', mode: 'dark', density: 'compact', scheme: 'dark' }), 'a reload keeps theme, mode and density');
      // the account copy: drop the local copy (a new device) and the saved choice comes back
      await page.evaluate((k) => localStorage.removeItem(k), STORAGE_KEY);
      await page.reload();
      await page.waitForSelector('.user-btn');
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'teal', null, { timeout: 15_000 }).catch(() => {});
      expect((await attrs(page)).theme === 'teal' && (await attrs(page)).density === 'compact', 'without a local copy the account restores the choice');
      const saved = await (await page.request.get(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${accessToken}` } })).json();
      expect(same(saved, { theme: 'teal', color_mode: 'dark', density: 'compact' }), `API-234 returns what the menu saved (${JSON.stringify(saved)})`);

      // 6: density at 1440 and at 390
      await page.goto(`${BASE}/o/lumen/bugs`);
      await page.waitForSelector('table.t td');
      const metrics = () => page.evaluate(() => {
        const px = (el, p) => parseFloat(getComputedStyle(el)[p]);
        const btn = document.querySelector('.btn:not(.sm):not(.icon-btn)');
        const td = document.querySelector('table.t td');
        return { btn: btn ? btn.getBoundingClientRect().height : null, tdPad: px(td, 'paddingTop'), nav: document.querySelector('.nav a')?.getBoundingClientRect().height };
      });
      const compact = await metrics();
      expect(compact.btn === 32 && compact.tdPad === 6 && compact.nav === 32, `compact at 1440: control 32, row padding 6, nav 32 (${JSON.stringify(compact)})`);
      // the account copy wins after a sign in, so change the account, not only the local copy
      const put = (density) => page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${accessToken}` }, data: { density } });
      await put('comfortable');
      await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ theme: 'teal', color_mode: 'dark', density: 'comfortable' })), STORAGE_KEY);
      await page.reload();
      await page.waitForSelector('table.t td');
      await page.waitForFunction(() => document.documentElement.dataset.density === 'comfortable');
      const comfortable = await metrics();
      expect(comfortable.tdPad === 12 && comfortable.btn >= 44 && comfortable.nav >= 44, `comfortable at 1440 is the v2 size (control 44, row padding 12, nav 44) and taller (${JSON.stringify(comfortable)})`);
      await page.setViewportSize({ width: 390, height: 844 });
      await put('compact');
      await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ theme: 'teal', color_mode: 'dark', density: 'compact' })), STORAGE_KEY);
      await page.reload();
      await page.waitForSelector('.menu-toggle');
      await page.waitForFunction(() => document.documentElement.dataset.density === 'compact');
      const small = await page.evaluate(() => {
        const sizes = [...document.querySelectorAll('.btn, .menu-toggle, .user-btn, .input, .select')]
          .filter((e) => e.getBoundingClientRect().width > 0).map((e) => Math.round(e.getBoundingClientRect().height));
        return { min: Math.min(...sizes), count: sizes.length };
      });
      expect(small.count > 0 && small.min >= 44, `compact at 390: every target stays at least 44 px (smallest ${small.min} of ${small.count})`);
    } finally {
      await resetAccount(page, accessToken);
      await ctx.close();
    }
  }

  // 7 and 8: motion and type
  for (const reduce of [false, true]) {
    const { ctx, page, accessToken } = await signedIn({ viewport: { width: 1440, height: 900 }, reducedMotion: reduce ? 'reduce' : 'no-preference', colorScheme: 'light' });
    const hosts = new Set();
    page.on('request', (r) => { try { hosts.add(new URL(r.url()).host); } catch { /* data: urls */ } });
    try {
      await page.goto(`${BASE}/o/lumen/bugs`);
      await page.waitForSelector('table.t td');
      await page.waitForLoadState('networkidle');
      const m = await page.evaluate(() => {
        const secs = (v) => v.split(',').map((s) => (s.trim().endsWith('ms') ? parseFloat(s) : parseFloat(s) * 1000));
        const probe = document.createElement('div');
        probe.className = 'sk';
        document.body.appendChild(probe);
        const sk = getComputedStyle(probe);
        const btn = getComputedStyle(document.querySelector('.btn'));
        const out = {
          btnTransitionMs: secs(btn.transitionDuration), skAnimation: sk.animationName, skMs: secs(sk.animationDuration),
          tokens: ['--dur-fast', '--dur', '--dur-slow'].map((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()),
          tableNums: getComputedStyle(document.querySelector('table.t')).fontVariantNumeric,
          font: getComputedStyle(document.body).fontFamily,
        };
        probe.remove();
        return out;
      });
      if (reduce) {
        expect(m.btnTransitionMs.every((v) => v === 0), `reduced motion: button transition is 0 ms (${m.btnTransitionMs})`);
        expect(m.skAnimation === 'none' && m.skMs.every((v) => v === 0), `reduced motion: no shimmer loop (${m.skAnimation})`);
      } else {
        // The production build minifies "150ms" to ".15s": compare the parsed milliseconds, never the serialised text
        expect(same(m.tokens.map(toMs), [150, 200, 250]), `motion tokens are 150, 200 and 250 ms (${m.tokens})`);
        expect(m.btnTransitionMs.every((v) => v >= 150 && v <= 250), `button transition is within 150 to 250 ms (${m.btnTransitionMs})`);
        expect(m.skAnimation === 'shimmer', 'the skeleton shimmers when motion is allowed');
      }
      expect(m.tableNums.includes('tabular-nums'), `tables use tabular numerals (${m.tableNums})`);
      expect(/inter/i.test(m.font), `the sans family is Inter (${m.font.slice(0, 60)})`);
      const outside = [...hosts].filter((h) => h && !h.startsWith('localhost') && !h.startsWith('127.0.0.1'));
      expect(outside.length === 0, `no third party request while loading the page (${outside.join(', ') || 'none'})`);
      // the data-motion switch of the prototype does the same as the OS setting
      if (!reduce) {
        await page.evaluate(() => { document.documentElement.dataset.motion = 'reduced'; });
        const off = await page.evaluate(() => getComputedStyle(document.querySelector('.btn')).transitionDuration);
        expect(off.split(',').every((v) => toMs(v) === 0), `data-motion="reduced" switches transitions off (${off})`);
      }
    } finally {
      await resetAccount(page, accessToken);
      await ctx.close();
    }
  }
} catch (e) {
  failures.push(`could not finish: ${String(e.message || e).split(/\r?\n/)[0]}`);
}
await browser.close();
if (failures.length) {
  console.log(`FAIL: ${failures.length} problem(s) in ${checks} checks`);
  failures.forEach((f) => console.log(`  - ${f}`));
  process.exit(1);
}
console.log(`PASS: ${checks} appearance checks (no flash, system mode live, menu switch with no reload, account restore, density, motion tokens and reduced motion, self hosted type)`);
