// BL-082 pairs: organization setup and accept invitation, the two screens capture-i30-pairs.mjs could not reach, at 1440 and 390, light
// and dark, written to design/review-i30/after-<mode>-<width>/ next to the other pairs. The other half of each pair is the locked
// design/screenshots-v2 picture (the state before the restyle is gone, D-153). Needs the `captures` seed scenario: a person with no
// workspace, and the pending invitation of nadia, whose token is derived from the seed password here and never printed.
// Usage (stack up, from e2e/): node scripts/capture-onboarding-pairs.mjs [--screen org-setup|invite] [--base http://localhost:3000]
import { chromium } from 'playwright';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const SCREEN = arg('--screen', '');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const SCREENS = [
  // the invitation is only previewed, never accepted, so the capture repeats
  { name: 'invite', path: () => `/invite#${createHmac('sha256', PW).update('invite:lumen:nadia').digest('hex')}`, ready: 'h2:has-text("Join Lumen Freight")' },
  { name: 'org-setup', path: () => '/onboarding/org', ready: 'h2:has-text("Set up your workspace")', email: 'newcomer@no-workspace.test' },
].filter((s) => !SCREEN || s.name === SCREEN);
let shots = 0;

const browser = await chromium.launch();
try {
  for (const screen of SCREENS) {
    for (const mode of ['light', 'dark']) {
      for (const width of [1440, 390]) {
        const dir = resolve(root, 'design', 'review-i30', `after-${mode}-${width}`);
        mkdirSync(dir, { recursive: true });
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, colorScheme: mode, reducedMotion: 'reduce' });
        const page = await context.newPage();
        page.setDefaultTimeout(90_000);
        if (screen.email) {
          const res = await page.request.post(`${BASE}/api/session/login`, { data: { email: screen.email, password: PW } });
          if (!res.ok()) throw new Error(`sign in failed with ${res.status()} (is the captures scenario seeded?)`);
        }
        // a failed navigation would put the address, token included, into the error text
        await page.goto(`${BASE}${screen.path()}`).catch(() => { throw new Error(`could not open the ${screen.name} screen`); });
        await page.waitForSelector(screen.ready);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({ content: 'nextjs-portal { display: none }' }); // the dev server's badge is not part of the screen
        await page.screenshot({ path: resolve(dir, `${screen.name}.png`) });
        shots++;
        console.log(`captured ${mode} ${width} ${screen.name}`);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`capture-onboarding-pairs: ${shots} screenshots in design/review-i30`);
if (shots === 0) process.exitCode = 1;
