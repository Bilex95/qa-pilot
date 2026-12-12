// I-39 parity capture: the Settings shell, General, Plan and usage and the permission denied screen (SCR-26, SCR-27, SCR-35, SCR-77).
//
// Usage (from e2e/, production frontend up, baseline seeded):
//   node scripts/capture-settings-shell-parity.mjs
// Writes e2e/parity/stage9/i39/<slug>-<state>-<desktop|mobile>[-dark].png; the prototype pictures to compare with are in
// design/screenshots-v2/ (settings-shell, settings-general, settings-plan, denied). Reads SEED_USER_PASSWORD from ../.env or the
// environment and never prints it. The workspace is changed only by the saved state, and that is put back.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`;
const OUT = resolve(root, 'e2e', 'parity', 'stage9', 'i39');
mkdirSync(OUT, { recursive: true });
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }
const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function open(browser, email, viewport, mode) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', colorScheme: mode });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  await page.fill('#l-email', email);
  await page.fill('#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
  return { ctx, page };
}
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: resolve(OUT, `${name}.png`) }); console.log(name); };

const browser = await chromium.launch();
try {
  for (const mode of ['light', 'dark']) {
    const sfx = mode === 'dark' ? '-dark' : '';
    for (const [size, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
      const { ctx, page } = await open(browser, 'amara@lumenfreight.test', viewport, mode);
      await page.goto(`${BASE}/o/lumen/settings`);
      await page.waitForSelector('.set-nav a');
      await shot(page, `settings-shell-default-${size}${sfx}`);
      await page.goto(`${BASE}/o/lumen/settings/general`);
      await page.waitForSelector('#g-name');
      await shot(page, `settings-general-default-${size}${sfx}`);
      await page.goto(`${BASE}/o/lumen/settings/plan`);
      await page.waitForSelector('[data-stat="storage"]');
      await shot(page, `settings-plan-default-${size}${sfx}`);
      await ctx.close();
      const viewer = await open(browser, 'hana@lumenfreight.test', viewport, mode).catch(() => null);
      if (viewer) {
        await viewer.page.goto(`${BASE}/o/lumen/settings/plan`);
        await viewer.page.waitForSelector('text=You do not have access to Plan and usage');
        await shot(viewer.page, `denied-default-${size}${sfx}`);
        await viewer.ctx.close();
      }
    }
  }
  // Extra states, desktop, light
  const { ctx, page } = await open(browser, 'amara@lumenfreight.test', { width: 1440, height: 900 }, 'light');
  await page.goto(`${BASE}/o/lumen/settings/general`);
  await page.waitForSelector('#g-name');
  await page.selectOption('#g-df', 'iso');
  await shot(page, 'settings-general-dirty-desktop');
  await page.setInputFiles('#g-logo-file', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') });
  await shot(page, 'settings-general-logo-error-desktop');
  await page.setInputFiles('#g-logo-file', { name: 'lumen-logo-2026.png', mimeType: 'image/png', buffer: TINY_PNG });
  await shot(page, 'settings-general-logo-picked-desktop');
  await page.fill('#g-name', 'x');
  await page.click('button:has-text("Save changes")');
  await page.waitForSelector('#g-name-e');
  await shot(page, 'settings-general-invalid-desktop');
  await ctx.close();
} finally {
  await browser.close();
}
