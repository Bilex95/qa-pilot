// I-36 parity capture (SCR-23, SCR-24): every state of the panel and the proposal card from the app, and the matching states of the
// locked prototype. Output (gitignored): e2e/parity/stage5/i36/<slug>-<desktop|mobile>[-dark].png and prototype-<state>-...png.
// Usage (from e2e/, stack up, baseline seeded): node scripts/capture-ask-parity.mjs [--base http://localhost:3000]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { askStates } from './lib/ask-states.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const out = resolve(root, 'e2e', 'parity', 'stage5', 'i36');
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
      await askStates(page, BASE, async (_name, slug) => {
        // dark: the default state of each slug only; light: desktop has every state, mobile the defaults
        const isDefault = slug.endsWith('-default');
        if (!isDefault && (mode === 'dark' || label === 'mobile')) return;
        await page.screenshot({ path: resolve(out, `${slug}-${suffix}.png`) });
        shots++;
      });
      await context.close();
    }
  }
  const proto = await browser.newPage({ viewport: SIZES[0][1] });
  for (const state of ['default', 'answer', 'proposal', 'outcomes', 'setup', 'instructions']) {
    await proto.goto(`${PROTOTYPE}#/o/lumen/ai/ask${state === 'default' ? '' : `?state=${state}`}`);
    await proto.waitForTimeout(700);
    await proto.screenshot({ path: resolve(out, `prototype-${state}-desktop.png`) });
    shots++;
  }
} finally {
  await browser.close();
}
console.log(`capture-ask-parity: ${shots} screenshots in e2e/parity/stage5/i36`);
