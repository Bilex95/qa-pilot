// Regression flow (I-98, BL-077, D-142): several tabs of one signed in browser refresh the one rotating refresh cookie at the same time and
// nobody is sent to the sign in screen. Per round the script signs in once in a fresh browser context, opens 6 tabs of that context at the
// same moment on different screens with the network slowed (CDP: 400 ms latency, as the probe of D-138), waits, then reloads all 6 at the same
// moment. It fails when any tab ends on /login, and when a tab could not open at all (a probe error is never counted as a pass).
//
// Usage (stack up, baseline seeded):  & <repo>\scripts\prod-flows.ps1 check-session-tabs-flow smoke-login
// Env: TABS_ROUNDS (default 3), TABS_COUNT (default 6), PROBE_LATENCY (default 400).
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const ROUNDS = Number(process.env.TABS_ROUNDS || 3);
const TABS = Number(process.env.TABS_COUNT || 6);
const LATENCY = Number(process.env.PROBE_LATENCY || 400);
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const log = (m) => console.log(`flow-session-tabs: ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PATHS = ['dashboard', 'bugs', 'projects', 'tests', 'runs', 'releases', 'members', 'settings'];

async function signIn(page, email) {
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  for (let i = 0; i < 4; i++) {
    await page.fill('#l-email', email); await page.fill('#l-pass', PW);
    await sleep(150);
    if ((await page.inputValue('#l-email')) === email) break;
  }
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/*/dashboard');
}

// After the settle time a tab is fine when it is still on an /o/ screen
async function settle(page) {
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    if (page.url().includes('/login')) return false;
    await sleep(500);
  }
  return !page.url().includes('/login');
}

async function main() {
  const browser = await chromium.launch();
  let signedOut = 0, notOpened = 0, tabsChecked = 0;
  try {
    for (let round = 1; round <= ROUNDS; round++) {
      const ctx = await browser.newContext();
      try {
        const first = await ctx.newPage();
        await signIn(first, 'amara@lumenfreight.test');
        const pages = await Promise.all(Array.from({ length: TABS }, async () => {
          const p = await ctx.newPage();
          const cdp = await ctx.newCDPSession(p);
          await cdp.send('Network.enable');
          await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY, downloadThroughput: -1, uploadThroughput: -1 });
          return p;
        }));
        for (const phase of ['open', 'reload']) {
          await Promise.all(pages.map(async (p, i) => {
            try {
              if (phase === 'open') await p.goto(`${BASE}/o/lumen/${PATHS[i % PATHS.length]}`, { waitUntil: 'commit', timeout: 60_000 });
              else await p.reload({ waitUntil: 'commit', timeout: 60_000 });
            } catch (e) { notOpened++; log(`round ${round} tab ${i + 1} (${phase}) did not open: ${e.message.split('\n')[0]}`); }
          }));
          const results = await Promise.all(pages.map((p) => settle(p)));
          results.forEach((ok, i) => {
            tabsChecked++;
            if (!ok) { signedOut++; log(`round ${round} tab ${i + 1} (${phase}) was sent to ${pages[i].url()}`); }
          });
        }
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
  log(`${signedOut} of ${tabsChecked} tab checks ended on the sign in screen (${ROUNDS} rounds, ${TABS} tabs, ${notOpened} did not open)`);
  if (signedOut) throw new Error(`${signedOut} tab checks ended on the sign in screen`);
  if (notOpened) throw new Error(`${notOpened} tabs could not open`);
}

try { await main(); console.log('flow-session-tabs: PASS'); } catch (e) { console.error(`flow-session-tabs: FAIL ${e.message}`); process.exitCode = 1; }
