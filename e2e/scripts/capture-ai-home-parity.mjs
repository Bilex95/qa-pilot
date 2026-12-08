// I-37 parity capture (SCR-25, SCR-39): the states of the AI home and Settings, AI from the app, and the matching states of the locked
// prototype. Output (gitignored): e2e/parity/stage5/i37/<slug>-<desktop|mobile>[-dark].png and prototype-<screen>-<state>-desktop.png.
// Usage (from e2e/, stack up, baseline seeded): node scripts/capture-ai-home-parity.mjs [--base http://localhost:3000]
// Small batches for a machine short of memory (BL-083): --part desktop-light,desktop-dark,mobile-light,mobile-dark,prototype picks the
// parts, --only <slug>,<slug> picks screens (ai-home-off, settings-ai-delete, ...). Both default to everything. A run that shoots
// nothing, or misses a named slug, exits 1.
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
const list = (name) => arg(name, '').split(',').filter(Boolean);
const parts = list('--part');
const only = list('--only');
const wantPart = (part) => parts.length === 0 || parts.includes(part);
const taken = new Set();
const DONE = new Error('every wanted screen of this part is captured');

const browser = await chromium.launch();
try {
  for (const [label, viewport] of SIZES) {
    for (const mode of ['light', 'dark']) {
      if (!wantPart(`${label}-${mode}`)) continue;
      // dark and mobile have the default states only: do not sign in for a batch that has none of them
      if (only.length && (mode === 'dark' || label === 'mobile') && !only.some((s) => s.endsWith('-default'))) continue;
      const left = new Set(only.filter((s) => (mode === 'light' && label === 'desktop') || s.endsWith('-default')));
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
        if (only.length && !only.includes(slug)) return;
        await page.screenshot({ path: resolve(out, `${slug}-${suffix}.png`), fullPage: true });
        shots++;
        taken.add(slug);
        if (left.delete(slug) && left.size === 0) throw DONE; // the context is closed next, with its routes
      }).catch((e) => { if (e !== DONE) throw e; });
      await context.close();
    }
  }
  const proto = wantPart('prototype') ? await browser.newPage({ viewport: SIZES[0][1] }) : null;
  const PROTO = [['ai', 'ai-home', ['default', 'empty', 'off', 'failing']], ['settings/ai', 'settings-ai', ['default', 'key-form', 'key-saved', 'test-failed']]];
  for (const [route, slug, states] of PROTO) {
    for (const state of states) {
      if (!proto || (only.length && !only.includes(`${slug}-${state}`))) continue;
      taken.add(`${slug}-${state}`);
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
const missed = only.filter((s) => !taken.has(s));
if (shots === 0 || missed.length) { console.error(`capture-ai-home-parity: FAIL, not captured: ${missed.join(', ') || 'anything'}`); process.exitCode = 1; }
