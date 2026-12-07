// I-30 review pairs: the existing screens restyled in part 2 (login, register, forgot password, dashboard, projects, project overview,
// releases, release detail, reports, members, settings, AI usage, not found) at 1440 and 390, light and dark, written to
// design/review-i30/<phase>-<mode>-<width>/ so the locked baselines stay untouched (owner rule). Run once before the restyle with
// --phase before and once after with --phase after.
// Usage (stack up, baseline seeded, from e2e/): node scripts/capture-i30-pairs.mjs --phase after [--base http://localhost:3000]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const PHASE = arg('--phase', process.env.I30_PHASE || 'before');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const browser = await chromium.launch();
try {
  for (const mode of ['light', 'dark']) {
    for (const width of [1440, 390]) {
      const dir = resolve(root, 'design', 'review-i30', `${PHASE}-${mode}-${width}`);
      mkdirSync(dir, { recursive: true });
      const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: mode, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(90_000);
      const shot = async (name, ready) => {
        await page.waitForSelector(ready);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: resolve(dir, `${name}.png`) });
        console.log(`captured ${PHASE} ${mode} ${width} ${name}`);
      };
      // signed out screens first
      await page.goto(`${BASE}/login`);
      await shot('login', 'form');
      await page.goto(`${BASE}/register`);
      await shot('register', 'form');
      await page.goto(`${BASE}/forgot-password`);
      await shot('forgot-password', '.auth-card');
      const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: 'amara@lumenfreight.test', password: PW } });
      if (!res.ok()) throw new Error(`sign in failed with ${res.status()}`);
      const { access_token: token } = await res.json();
      await page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${token}` }, data: { theme: null, color_mode: 'system', density: 'comfortable' } });
      await page.goto(`${BASE}/o/lumen/dashboard`);
      await shot('dashboard', '.readout');
      await page.goto(`${BASE}/o/lumen/projects`);
      await shot('projects', 'h1');
      await page.goto(`${BASE}/o/lumen/projects/WEB`);
      await shot('project-overview', 'h1');
      await page.goto(`${BASE}/o/lumen/releases`);
      await shot('releases', 'h1');
      const relHref = await page.getAttribute('a[href*="/releases/"]', 'href').catch(() => null);
      if (relHref) { await page.goto(`${BASE}${relHref}`); await shot('release-detail', 'h1'); }
      await page.goto(`${BASE}/o/lumen/reports`);
      await shot('reports', 'h1');
      await page.goto(`${BASE}/o/lumen/members`);
      await shot('members', 'h1');
      await page.goto(`${BASE}/o/lumen/settings`);
      await shot('settings', 'h1');
      await page.goto(`${BASE}/o/lumen/ai-usage`);
      await shot('ai-usage', 'h1');
      await page.goto(`${BASE}/o/lumen/no-such-screen`);
      await shot('not-found', '.state-box, main');
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
