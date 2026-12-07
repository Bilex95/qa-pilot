// I-29 review pairs: the eight restyled screens (bug list, board, bug detail, new bug, test suites, case editor, test runs, run
// execution) at 1440 and 390, light and dark, written to design/review-i29/<phase>-<mode>-<width>/ so the locked baselines stay
// untouched (owner rule). Run once before the restyle with --phase before and once after with --phase after.
// Usage (stack up, baseline seeded, from e2e/): node scripts/capture-i29-pairs.mjs --phase after [--base http://localhost:3000]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const PHASE = arg('--phase', process.env.I29_PHASE || 'before');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const browser = await chromium.launch();
try {
  for (const mode of ['light', 'dark']) {
    for (const width of [1440, 390]) {
      const dir = resolve(root, 'design', 'review-i29', `${PHASE}-${mode}-${width}`);
      mkdirSync(dir, { recursive: true });
      const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: mode, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(90_000);
      const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: 'amara@lumenfreight.test', password: PW } });
      if (!res.ok()) throw new Error(`sign in failed with ${res.status()}`);
      const { access_token: token } = await res.json();
      await page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${token}` }, data: { theme: null, color_mode: 'system', density: 'comfortable' } });
      const shot = async (name, ready) => {
        await page.waitForSelector(ready);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: resolve(dir, `${name}.png`) });
        console.log(`captured ${PHASE} ${mode} ${width} ${name}`);
      };
      const firstHref = async (path, selector) => {
        await page.goto(`${BASE}${path}`);
        await page.waitForSelector(selector);
        return page.getAttribute(selector, 'href');
      };
      await page.goto(`${BASE}/o/lumen/bugs`);
      await shot('bug-list', 'table.t .sev-badge');
      const bugHref = await firstHref('/o/lumen/bugs', 'table.t tbody tr a[href*="/bugs/"]');
      await page.goto(`${BASE}${bugHref}`);
      await shot('bug-detail', '.panel-body.prose');
      await page.goto(`${BASE}/o/lumen/board`);
      await shot('board', '.board');
      await page.goto(`${BASE}/o/lumen/bugs/new`);
      await shot('bug-new', 'h1');
      await page.goto(`${BASE}/o/lumen/tests`);
      await shot('test-suites', 'h1');
      const caseHref = await firstHref('/o/lumen/tests', 'a[href*="/tests/cases/"]:not([href$="/new"])').catch(() => null);
      if (caseHref) { await page.goto(`${BASE}${caseHref}`); await shot('test-case', 'h1'); }
      await page.goto(`${BASE}/o/lumen/runs`);
      await shot('test-runs', 'h1');
      const runHref = await firstHref('/o/lumen/runs', 'a[href*="/runs/"]').catch(() => null);
      if (runHref) { await page.goto(`${BASE}${runHref}`); await shot('test-run', 'h1'); }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
