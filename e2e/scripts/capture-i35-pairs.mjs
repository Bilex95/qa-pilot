// I-35 review pairs: the AI suggestion panels with and without the explanation (why, confidence, what it looked at) at 1440 and 390,
// light and dark, written to design/review-i35/<phase>-<mode>-<width>/ so the locked baselines stay untouched (owner rule).
// "before" is the same screen with the explanation block hidden by one style rule (the panel as it was before I-35, apart from the
// triage "Confidence" row that moved into the block); "after" is the screen as built, with the list of inputs open.
// Usage (stack up, baseline seeded, from e2e/): node scripts/capture-i35-pairs.mjs [--base http://localhost:3000]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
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

const NOTES = 'Checkout crashes when I press Pay in prod\n1. Open the cart\n2. Press Pay';
const browser = await chromium.launch();
try {
  for (const mode of ['light', 'dark']) {
    for (const width of [1440, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: mode, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(90_000);
      const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: 'amara@lumenfreight.test', password: PW } });
      if (!res.ok()) throw new Error(`sign in failed with ${res.status()}`);
      const { access_token: token } = await res.json();
      await page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${token}` }, data: { theme: null, color_mode: 'system', density: 'comfortable' } });
      const orgs = await (await page.request.get(`${API}/api/v1/orgs`, { headers: { Authorization: `Bearer ${token}` } })).json();
      const orgId = orgs.find((o) => o.org.slug === 'lumen').org.id;
      const get = async (path) => (await page.request.get(`${API}/api/v1/orgs/${orgId}${path}`, { headers: { Authorization: `Bearer ${token}` } })).json();
      const bug = (await get('/bugs?page_size=1')).items[0];
      const release = (await get('/releases?page_size=1')).items[0];

      const shoot = async (name, selector) => {
        for (const phase of ['before', 'after']) {
          const dir = resolve(root, 'design', 'review-i35', `${phase}-${mode}-${width}`);
          mkdirSync(dir, { recursive: true });
          await page.evaluate((hide) => { document.getElementById('i35-hide')?.remove(); if (hide) { const s = document.createElement('style'); s.id = 'i35-hide'; s.textContent = '.ai-explain{display:none!important}'; document.head.append(s); } }, phase === 'before');
          if (phase === 'after') { const summary = page.locator(`${selector} .ai-inputs summary`).first(); if (!(await page.locator(`${selector} .ai-inputs[open]`).count())) await summary.click(); }
          else { const open = page.locator(`${selector} .ai-inputs[open] summary`).first(); if (await open.count()) await open.click(); }
          await page.evaluate(() => document.fonts.ready);
          await page.locator(selector).first().screenshot({ path: resolve(dir, `${name}.png`) });
          console.log(`captured ${phase} ${mode} ${width} ${name}`);
        }
      };

      await page.goto(`${BASE}/o/lumen/bugs/${bug.key}`);
      await page.getByRole('button', { name: 'Suggest triage' }).click();
      await page.waitForSelector('.ai-panel .ai-explain');
      await shoot('triage', '.ai-panel');

      await page.goto(`${BASE}/o/lumen/bugs/new`);
      await page.locator('#w-notes').fill(NOTES);
      await page.getByRole('button', { name: 'Write the report' }).click();
      await page.waitForSelector('.ai-panel .ai-explain');
      await shoot('bug-writer', '.ai-panel');

      await page.goto(`${BASE}/o/lumen/releases/${release.id}`);
      await page.getByRole('button', { name: 'Draft summary' }).click();
      await page.waitForSelector('.ai-panel .ai-explain');
      await shoot('release-summary', '.ai-panel');
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
