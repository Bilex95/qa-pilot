// I-37 parity capture (SCR-25, SCR-39): the states of the AI home and Settings, AI from the app, and the matching states of the locked
// prototype. Output (gitignored): e2e/parity/stage5/i37/<slug>-<desktop|mobile>[-dark].png and prototype-<screen>-<state>-desktop.png.
// Usage (from e2e/, stack up, baseline seeded): node scripts/capture-ai-home-parity.mjs [--base http://localhost:3000]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { aiStates } from './lib/ai-states.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const out = resolve(root, 'e2e', 'parity', 'stage5', 'i37');
mkdirSync(out, { recursive: true });
const PROTOTYPE = pathToFileURL(resolve(root, 'design', 'reference', 'approved-v2.html')).href;
const SIZES = [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]];
let shots = 0;

const browser = await chromium.launch();
try {
  for (const [label, viewport] of SIZES) {
    for (const mode of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme: mode, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`${BASE}/login`);
      await page.waitForSelector('#l-email');
      await page.waitForLoadState('networkidle');
      for (let i = 0; i < 4; i++) { await page.fill('#l-email', 'amara@lumenfreight.test'); await page.fill('#l-pass', PW); await page.waitForTimeout(150); if (await page.inputValue('#l-email')) break; }
      await page.click('button[type=submit]');
      await page.waitForURL('**/o/*/dashboard');
      const suffix = `${label}${mode === 'dark' ? '-dark' : ''}`;
      await aiStates(page, BASE, async (_name, slug) => {
        // dark and mobile: the default state of each screen only; light desktop has every state
        if (!slug.endsWith('-default') && (mode === 'dark' || label === 'mobile')) return;
        await page.screenshot({ path: resolve(out, `${slug}-${suffix}.png`), fullPage: true });
        shots++;
      });
      await context.close();
    }
  }
  const proto = await browser.newPage({ viewport: SIZES[0][1] });
  const PROTO = [['ai', 'ai-home', ['default', 'empty', 'off', 'failing']], ['settings/ai', 'settings-ai', ['default', 'key-form', 'key-saved', 'test-failed']]];
  for (const [route, slug, states] of PROTO) {
    for (const state of states) {
      await proto.goto(`${PROTOTYPE}#/o/lumen/${route}${state === 'default' ? '' : `?state=${state}`}`);
      await proto.waitForTimeout(700);
      await proto.screenshot({ path: resolve(out, `prototype-${slug}-${state}-desktop.png`), fullPage: true });
      shots++;
    }
  }
} finally {
  await browser.close();
}
console.log(`capture-ai-home-parity: ${shots} screenshots in e2e/parity/stage5/i37`);
