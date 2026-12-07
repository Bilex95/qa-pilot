// Regression flow: a typed "actual result" of a failed case on the run screen is never lost when the person leaves the page at once
// (flaky entry 3, D-138). For each variant the script types a unique text, optionally blurs, leaves the page by browser back, a reload, a
// link click or closing the tab, with the network slowed (CDP: 400 ms latency, 40 KB/s), then reads the API for up to 10 s. It fails when
// any typed text is missing, and when an attempt could not even open the screen (a probe error is never counted as a pass).
//
// Usage (stack up, baseline seeded):  & <repo>\scripts\prod-flows.ps1 check-run-save-flow smoke-login
// Env: PROBE_ATTEMPTS (default 4 per variant, 11 variants; the measurement of D-138 used 20), PROBE_LATENCY (default 400).
// Fixtures are removed in `finally` like check-runs-flow.mjs.
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const ATTEMPTS = Number(process.env.PROBE_ATTEMPTS || 4);
const LATENCY = Number(process.env.PROBE_LATENCY || 400);
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const RUN = Date.now();
const log = (m) => console.log(`flow-run-save: ${m}`);
const check = (c, m) => { if (!c) throw new Error(m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}/api/v1${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* 204 */ }
  return { status: res.status, json };
}
async function login(email) {
  const r = await api('/auth/login', { method: 'POST', body: { email, password: PW } });
  if (r.status !== 200) throw new Error(`could not sign in: ${r.status}`);
  return r.json.access_token;
}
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

// variant: how the person leaves. blur: null (no blur: the focus is still in the field), 0 or a delay in ms after the blur.
const VARIANTS = [
  { id: 'link-blur0', leave: 'link', blur: 0 }, { id: 'link-blur100', leave: 'link', blur: 100 },
  { id: 'back-blur0', leave: 'back', blur: 0 }, { id: 'back-blur100', leave: 'back', blur: 100 },
  { id: 'reload-blur0', leave: 'reload', blur: 0 }, { id: 'reload-blur100', leave: 'reload', blur: 100 },
  { id: 'close-blur0', leave: 'close', blur: 0 }, { id: 'close-blur100', leave: 'close', blur: 100 },
  { id: 'back-noblur', leave: 'back', blur: null }, { id: 'reload-noblur', leave: 'reload', blur: null },
  { id: 'close-noblur', leave: 'close', blur: null },
];

const state = { orgId: '', project: null, suite: null, leadToken: '' };
const O = () => `/orgs/${state.orgId}`;

async function cleanup() {
  if (state.suite) await api(`${O()}/test-suites/${state.suite.id}`, { method: 'DELETE', token: state.leadToken });
  if (state.project) await api(`${O()}/projects/${state.project.id}`, { method: 'PATCH', token: state.leadToken, body: { archived: true } });
}

async function main() {
  const adminToken = await login('amara@lumenfreight.test');
  const orgs = await api('/orgs', { token: adminToken });
  state.orgId = orgs.json.find((o) => o.org.slug === 'lumen').org.id;
  const members = (await api(`${O()}/members?page_size=100`, { token: adminToken })).json.items;
  const lead = members.find((m) => m.role === 'qa_lead' && m.user.email.endsWith('@lumenfreight.test')).user;
  const qa = members.find((m) => m.role === 'qa_engineer' && m.user.email.endsWith('@lumenfreight.test')).user;
  state.leadToken = await login(lead.email);
  const key = `P${[...String(RUN).slice(-4)].map((c) => String.fromCharCode(65 + Number(c))).join('')}`;
  state.project = (await api(`${O()}/projects`, { method: 'POST', token: state.leadToken, body: { name: `probe-save-${RUN}`, key } })).json;
  state.suite = (await api(`${O()}/test-suites`, { method: 'POST', token: state.leadToken, body: { project_id: state.project.id, name: 'probe suite' } })).json;
  const cases = [];
  for (const v of VARIANTS) {
    cases.push((await api(`${O()}/test-suites/${state.suite.id}/cases`, { method: 'POST', token: state.leadToken,
      body: { title: `probe ${v.id}`, steps: [1, 2, 3].map((i) => ({ action: `Action ${i}`, expected: `Expected ${i}` })) } })).json);
  }
  const run = (await api(`${O()}/test-runs`, { method: 'POST', token: state.leadToken,
    body: { project_id: state.project.id, name: `probe run ${RUN}`, suite_ids: [state.suite.id] } })).json;
  if (!run?.key) throw new Error('could not start the run');
  const full = (await api(`${O()}/test-runs/${run.key}`, { token: state.leadToken })).json;
  const resultOf = (c) => full.results.find((r) => r.case_key === c.key);
  for (const c of cases) await api(`${O()}/test-runs/${run.id}/results/${resultOf(c).id}`, { method: 'PATCH', token: state.leadToken, body: { result: 'fail', failed_step_index: 1, actual_result: '' } });
  log(`run ${run.key} with ${cases.length} failed cases, ${ATTEMPTS} attempts per variant, latency ${LATENCY} ms`);

  const browser = await chromium.launch();
  const counts = {};
  try {
    // One browser context, and so one sign in and one refresh token, per variant. The variants run side by side; sharing one cookie jar made
    // the pages refresh the same rotating token at once, the server treated it as reuse and ended the session (flaky entry 5).
    async function signedInContext() {
      const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const first = await c.newPage();
      await signIn(first, qa.email);
      await first.close();
      return c;
    }

    async function attempt(v, c, n, progress, ctx) {
      const page = await ctx.newPage();
      page.setDefaultTimeout(30_000);
      page.on('dialog', (d) => { void d.accept(); }); // "Leave site?" (beforeunload): the person chooses Leave
      const text = `probe ${v.id} ${n} ${RUN}`;
      const result = resultOf(c);
      const began = Date.now();
      progress.step = 'reset';
      try {
      await api(`${O()}/test-runs/${run.id}/results/${result.id}`, { method: 'PATCH', token: state.leadToken, body: { result: 'fail', failed_step_index: 1, actual_result: '' } });
      progress.step = 'open the list';
      await page.goto(`${BASE}/o/lumen/runs`);
      progress.step = 'list heading';
      await page.getByRole('heading', { name: 'Test runs' }).waitFor();
      progress.step = 'open the run';
      await page.locator('tr', { hasText: `probe run ${RUN}` }).getByRole('link').first().click(); // client navigation: the list stays in the history
      await page.waitForURL(/\/runs\/R-\d+$/);
      progress.step = 'case row';
      const input = page.locator(`#fa-${c.key}`);
      const caseRow = page.locator(`.case-row[data-case="${c.key}"]`);
      await caseRow.waitFor();
      progress.step = 'expand the case';
      if (!(await input.count())) await caseRow.locator('.expander').click(); // only the first failed case starts open
      progress.step = 'actual result field';
      await input.waitFor();
      } catch (e) {
        // what the screen showed when the setup stopped (flaky entry 5): the address, the elapsed time and the page's own words
        progress.where = `${progress.step} after ${Date.now() - began} ms at ${page.url().replace(BASE, '')}, heading "${(await page.locator('h1').first().innerText({ timeout: 1000 }).catch(() => '')).slice(0, 60)}", `
          + `case row ${await page.locator(`.case-row[data-case="${c.key}"]`).count()}, field ${await page.locator(`#fa-${c.key}`).count()}, open rows ${await page.locator('.case-detail').count()}`;
        await page.close();
        throw e;
      }
      const input = page.locator(`#fa-${c.key}`);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY, downloadThroughput: 40 * 1024, uploadThroughput: 40 * 1024 });
      await input.click();
      await input.fill(text);
      progress.typed = true; // from here on a missing text counts as lost
      if (v.blur !== null) {
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        if (v.blur > 0) await sleep(v.blur);
      }
      const t0 = Date.now();
      if (v.leave === 'link') await page.locator('.crumbs a').first().click({ noWaitAfter: true });
      else if (v.leave === 'back') await page.evaluate(() => history.back());
      else if (v.leave === 'reload') await page.evaluate(() => location.reload());
      else await page.close();
      let saved = false; let ms = null;
      for (let i = 0; i < 40; i++) {
        const live = (await api(`${O()}/test-runs/${run.key}`, { token: state.leadToken })).json;
        if (live.results.find((r) => r.case_key === c.key).actual_result === text) { saved = true; ms = Date.now() - t0; break; }
        await sleep(250);
      }
      if (!page.isClosed()) await page.close();
      return { saved, ms };
    }

    const contexts = [];
    for (let i = 0; i < VARIANTS.length; i++) contexts.push(await signedInContext()); // one after the other: no burst of sign ins
    await Promise.all(VARIANTS.map(async (v, idx) => {
      const out = { saved: 0, lost: 0, slow: 0, maxMs: 0, setup: 0, typed: 0 };
      const vctx = contexts[idx];
      for (let n = 1; n <= ATTEMPTS; n++) {
        const progress = { typed: false };
        try {
          const r = await attempt(v, cases[idx], n, progress, vctx);
          out.typed++;
          if (r.saved) { out.saved++; out.maxMs = Math.max(out.maxMs, r.ms); if (r.ms > 3000) out.slow++; } else out.lost++;
        } catch (e) {
          // an error before the text was typed is a problem of the probe (the screen did not open), not a lost text
          if (progress.typed) { out.typed++; out.lost++; } else out.setup++;
          out.error = `${e.message.split('\n')[0]} while "${progress.where ?? progress.step}"`;
        }
      }
      counts[v.id] = out;
      log(`${v.id}: typed ${out.typed}, saved ${out.saved}, lost ${out.lost}, saved after more than 3 s ${out.slow}, slowest ${out.maxMs} ms, probe setup errors ${out.setup}${out.error ? ` (${out.error})` : ''}`);
    }));
  } finally {
    await browser.close();
  }
  const lost = Object.values(counts).reduce((a, c) => a + c.lost, 0);
  const typed = Object.values(counts).reduce((a, c) => a + c.typed, 0);
  const setup = Object.values(counts).reduce((a, c) => a + c.setup, 0);
  log(`${lost} of ${typed} typed texts were lost (${setup} attempts did not start)`);
  check(lost === 0, `${lost} of ${typed} typed actual results were lost when the person left the page`);
  check(setup === 0, `${setup} attempts could not open the run screen (see the lines above)`);
}

let failed = false;
try { await main(); } catch (e) { failed = true; console.error(`flow-run-save: FAIL ${e.message}`); }
try { await cleanup(); } catch (e) { failed = true; console.error(`flow-run-save: cleanup failed: ${e.message}`); }
if (failed) process.exitCode = 1;
else console.log('flow-run-save: PASS');
