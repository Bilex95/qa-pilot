// Review pairs for the owner (I-28): the running app at 1440, light and dark, on five key screens, saved next to nothing else so the
// locked baselines stay untouched. The "before" is the locked version 1 set in design/screenshots and the "target" is the version 2
// prototype in design/screenshots-v2/all-1440-light; this script writes only the "after" into design/review-i28/after-<mode>/.
// Usage (stack up, baseline seeded, from e2e/): node scripts/capture-review-pairs.mjs [--base http://localhost:3000] [--api http://localhost:8000]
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

const browser = await chromium.launch();
try {
  for (const mode of ['light', 'dark']) {
    const dir = resolve(root, 'design', 'review-i28', `after-${mode}`);
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: mode, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(90_000);
    const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: 'amara@lumenfreight.test', password: PW } });
    if (!res.ok()) throw new Error(`sign in failed with ${res.status()}`);
    const { access_token: token } = await res.json();
    await page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${token}` }, data: { theme: null, color_mode: 'system', density: 'comfortable' } });
    const orgs = await (await page.request.get(`${API}/api/v1/orgs`, { headers: { Authorization: `Bearer ${token}` } })).json();
    const org = orgs.find((o) => o.org.slug === 'lumen').org;
    const bug = (await (await page.request.get(`${API}/api/v1/orgs/${org.id}/bugs?page_size=1`, { headers: { Authorization: `Bearer ${token}` } })).json()).items[0];
    const screens = [['dashboard', '/o/lumen/dashboard', 'h1'], ['bug-list', '/o/lumen/bugs', 'table.t .sev-badge'], ['bug-detail', `/o/lumen/bugs/${bug.key}`, '.timeline'],
      ['board', '/o/lumen/board', '.board'], ['bug-new', '/o/lumen/bugs/new', 'h1']];
    for (const [name, path, ready] of screens) {
      await page.goto(`${BASE}${path}`);
      await page.waitForSelector(ready);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: resolve(dir, `${name}.png`) });
      console.log(`captured ${mode} ${name}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
