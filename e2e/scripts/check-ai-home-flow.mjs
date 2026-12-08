// I-37 acceptance flow (REQ-084, SCR-25): the AI home is in the navigation, its figures equal API-243, a waiting card opens its record and
// is reviewed and confirmed from the home; a Viewer sees the figures with no card and no provider health.
//
// Usage (stack up, baseline seeded, mock AI):
//   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\run-flows.ps1 check-ai-home-flow
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it.
//
// Test data: a project (key H + 4 letters, "flow-i37-<timestamp>") with one bug and one pending proposal card. Cleanup in `finally`: the
// project's bugs are deleted and the project archived (the card expires by itself).
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const RUN = Date.now();
const KEY = `H${[...String(RUN).slice(-4)].map((c) => String.fromCharCode(65 + Number(c))).join('')}`;
const log = (m) => console.log(`flow-i37-home: ${m}`);
const check = (c, m) => { if (!c) throw new Error(m); };

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* 204 */ }
  return { status: res.status, json };
}
async function login(email) {
  const r = await api('/auth/login', { method: 'POST', body: { email, password: PW } });
  check(r.status === 200, `could not sign in ${email.split('@')[0]}: ${r.status}`);
  return r.json.access_token;
}
async function fillStable(page, selector, value) {
  for (let i = 0; i < 4; i++) {
    await page.fill(selector, value);
    await page.waitForTimeout(150);
    if ((await page.inputValue(selector)) === value) return;
  }
  throw new Error(`could not fill ${selector}`);
}
async function signIn(browser, email) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  await fillStable(page, '#l-email', email);
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/*/dashboard');
  await page.goto(`${BASE}/o/lumen/dashboard`);
  await page.waitForSelector('.sidebar a');
  return page;
}

const state = { orgId: '', project: null, leadToken: '' };
const O = () => `/orgs/${state.orgId}`;

async function cleanup() {
  if (!state.project) return;
  const bugs = (await api(`${O()}/bugs?project_id=${state.project.id}&page_size=100`, { token: state.leadToken })).json?.items ?? [];
  for (const b of bugs) await api(`${O()}/bugs/${b.id}`, { method: 'DELETE', token: state.leadToken });
  const archived = await api(`${O()}/projects/${state.project.id}`, { method: 'PATCH', token: state.leadToken, body: { archived: true } });
  log(`cleanup: ${bugs.length} bug(s) deleted, project archived (${archived.status})`);
}

async function main() {
  const adminToken = await login('amara@lumenfreight.test');
  state.orgId = (await api('/orgs', { token: adminToken })).json.find((o) => o.org.slug === 'lumen').org.id;
  const members = (await api(`${O()}/members?page_size=100`, { token: adminToken })).json.items;
  const person = (role) => members.find((m) => m.role === role && m.user.email.endsWith('@lumenfreight.test'))?.user;
  const qa = person('qa_engineer'); const lead = person('qa_lead'); const viewer = person('viewer');
  check(qa && lead && viewer, 'the baseline seed has no QA Engineer, QA Lead or Viewer');
  state.leadToken = await login(lead.email);
  const qaToken = await login(qa.email);
  const made = await api(`${O()}/projects`, { method: 'POST', token: state.leadToken, body: { name: `flow-i37-${RUN}`, key: KEY, description: '' } });
  check(made.status === 201, `project not created: ${made.status}`);
  state.project = made.json;
  const bug = await api(`${O()}/bugs`, { method: 'POST', token: state.leadToken, body: { project_id: made.json.id, title: 'Totals ignore the discount', severity: 'medium' } });
  check(bug.status === 201, `bug not created: ${bug.status}`);

  // one real AI call with an accepted outcome, and one card waiting for the QA Engineer
  const explained = await api(`${O()}/ai/explain-log`, { method: 'POST', token: qaToken, body: { log: 'ERROR totals mismatch' } });
  check(explained.status === 200, `explain log failed: ${explained.status}`);
  check((await api(`${O()}/ai/usage/${explained.json.usage_id}/outcome`, { method: 'POST', token: qaToken, body: { outcome: 'accepted' } })).status === 204, 'outcome not saved');
  const card = await api(`${O()}/ai/proposals`, { method: 'POST', token: qaToken, body: { action_type: 'add_comment', payload: { bug_id: bug.json.id, body: 'Retested on staging.' }, why: 'The retest passed.' } });
  check(card.status === 201, `card not created: ${card.status}`);
  const figures = (await api(`${O()}/ai/home`, { token: qaToken })).json;

  const browser = await chromium.launch();
  try {
    const page = await signIn(browser, qa.email);
    await page.click('.sidebar a:has-text("AI home")');
    await page.waitForURL('**/o/lumen/ai');
    await page.waitForSelector('.ai-hero');
    const hero = await page.locator('.ai-hero .num').allInnerTexts();
    const total = figures.by_feature.reduce((n, f) => n + f.calls, 0);
    check(Number(hero[0]) === total, `actions this week show ${hero[0]}, the API says ${total}`);
    check(hero[1] === `${figures.acceptance_rate}%`, `acceptance shows ${hero[1]}, the API says ${figures.acceptance_rate}`);
    check(Number(hero[3]) === figures.usage.used_today, `calls today show ${hero[3]}, the API says ${figures.usage.used_today}`);
    check((await page.locator('.ai-hero').innerText()).includes('An estimate, not a measurement'), 'the time saved has no estimate label');
    check((await page.locator('[data-box="health"]').count()) === 0, 'a QA Engineer sees the provider health');
    log('figures equal API-243, the saved time says estimate, no health for a QA Engineer');

    const row = page.locator(`[data-waiting="${card.json.id}"]`);
    await row.waitFor();
    check((await row.locator('a:has-text("Open")').getAttribute('href')).endsWith(`/bugs/${bug.json.key}`), 'the card does not open its bug');
    await row.getByRole('button', { name: 'Review' }).click();
    await page.locator('.ai-prop[data-proposal="pending"] button:has-text("Confirm")').click();
    await page.waitForSelector('.ai-prop[data-proposal="confirmed"]');
    await page.waitForSelector(`[data-waiting="${card.json.id}"]`, { state: 'detached' });
    const comments = (await api(`${O()}/bugs/${bug.json.id}/comments`, { token: qaToken })).json;
    check((comments.items ?? comments).some((c) => c.body === 'Retested on staging.'), 'confirming did not add the comment');
    log('the waiting card opens its bug, is reviewed and confirmed on the home, and the comment is saved');

    const seen = await signIn(browser, viewer.email);
    await seen.goto(`${BASE}/o/lumen/ai`);
    await seen.waitForSelector('.ai-hero');
    await seen.waitForSelector('text=Your role reads data and cannot approve changes.');
    check((await seen.locator('.ai-q, [data-box="health"], .banner').count()) === 0, 'a Viewer sees a card, a health box or a banner');
    check((await seen.locator('a:has-text("Usage log")').count()) === 0, 'a Viewer sees the usage log link');
    log('a Viewer reads the figures: no card, no health, no usage log link');
  } finally {
    await browser.close();
  }
}

let failed = false;
try {
  await main();
} catch (e) {
  failed = true;
  console.error(`flow-i37-home: FAIL ${e.message}`);
} finally {
  await cleanup();
}
if (!failed) log('PASS');
process.exit(failed ? 1 : 0);
