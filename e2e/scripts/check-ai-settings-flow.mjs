// I-37 acceptance flow (REQ-088 to REQ-096, SCR-39, BL-084): the Org Admin opens Settings, AI from the tabs, saves an own key (only its
// last 4 characters are ever shown again), tests it (works and fails), deletes it, changes a switch limit and the tone; the MCP card links
// to the guide; "Open Settings, AI" in the Ask panel lands here; a QA Lead reads only; a Viewer has no access.
//
// Usage (stack up, baseline seeded, mock AI and test mode, so no key reaches a third party):
//   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\run-flows.ps1 check-ai-settings-flow
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it.
//
// Cleanup in `finally`: the own key is deleted and the tone and the Bug Writer limit are put back.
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

// made up for the run: the stand in provider of test mode never sends it anywhere
const SECRET = `flow-key-${Date.now()}-q7w9`;
const BAD = `fail401-${Date.now()}-z2x4`;
const log = (m) => console.log(`flow-i37-settings: ${m}`);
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
  return page;
}

const state = { orgId: '', adminToken: '', before: null };
const O = () => `/orgs/${state.orgId}`;

async function cleanup() {
  if (!state.before) return;
  const removed = await api(`${O()}/ai/provider`, { method: 'DELETE', token: state.adminToken });
  const writer = state.before.features.find((f) => f.feature === 'bug_writer');
  const restored = await api(`${O()}/ai/settings`, { method: 'PATCH', token: state.adminToken, body: { tone: state.before.tone, features: [writer] } });
  log(`cleanup: key deleted (${removed.status}), settings restored (${restored.status})`);
}

async function saveKey(page, key) {
  await page.fill('#sai-model', 'flow-model');
  await page.fill('#sai-key', key);
  await page.getByRole('button', { name: 'Save key' }).click();
  await page.waitForSelector('button:has-text("Test connection")');
  const html = await page.content();
  check(!html.includes(key), 'the full key is still in the page after saving');
  check((await page.locator('[data-panel="key"]').innerText()).includes(key.slice(-4)), 'the last 4 characters are not shown');
}

async function main() {
  state.adminToken = await login('amara@lumenfreight.test');
  state.orgId = (await api('/orgs', { token: state.adminToken })).json.find((o) => o.org.slug === 'lumen').org.id;
  const members = (await api(`${O()}/members?page_size=100`, { token: state.adminToken })).json.items;
  const person = (role) => members.find((m) => m.role === role && m.user.email.endsWith('@lumenfreight.test'))?.user;
  const lead = person('qa_lead'); const viewer = person('viewer');
  check(lead && viewer, 'the baseline seed has no QA Lead or Viewer');
  await api(`${O()}/ai/provider`, { method: 'DELETE', token: state.adminToken });
  state.before = (await api(`${O()}/ai/settings`, { token: state.adminToken })).json;

  const browser = await chromium.launch();
  try {
    const page = await signIn(browser, 'amara@lumenfreight.test');
    await page.goto(`${BASE}/o/lumen/settings`);
    await page.locator('.set-nav').getByRole('link', { name: 'AI', exact: true }).click();
    await page.waitForURL('**/o/lumen/settings/ai');
    await page.waitForSelector('[data-panel="features"]');
    await page.waitForSelector('[data-panel="data-sent"] tbody tr');
    const mcp = page.locator('[data-panel="mcp"]');
    check((await mcp.innerText()).includes('arrives in a later release'), 'the MCP card does not say it is a later release');
    check((await mcp.locator('a').getAttribute('href')).endsWith('/guide'), 'the MCP card has no guide link');
    log('the AI tab opens Settings, AI with the data table and the MCP placeholder');

    await page.getByRole('radio', { name: /Bring your own key/ }).check();
    await saveKey(page, SECRET);
    await page.getByRole('button', { name: 'Test connection' }).click();
    await page.waitForSelector('text=The connection works');
    await page.getByRole('button', { name: 'Replace key' }).click();
    await saveKey(page, BAD);
    await page.getByRole('button', { name: 'Test connection' }).click();
    await page.waitForSelector('text=The test failed: http_401');
    await page.waitForSelector('[data-health="failing"]');
    await page.getByRole('button', { name: 'Delete key' }).click();
    await page.locator('[role=dialog]').getByRole('button', { name: 'Delete key' }).click();
    await page.waitForSelector('[data-panel="key"]', { state: 'detached' });
    check((await api(`${O()}/ai/provider`, { token: state.adminToken })).json.mode === 'default', 'the key is still saved');
    log('own key: saved with the last 4 only, tested (works, then http_401 with the health banner) and deleted');

    await page.selectOption('#ai-tone', 'friendly');
    await page.getByLabel('Bug Writer daily limit').fill('77');
    await page.getByRole('button', { name: 'Save AI settings' }).click();
    await page.waitForSelector('text=AI settings saved');
    const after = (await api(`${O()}/ai/settings`, { token: state.adminToken })).json;
    check(after.tone === 'friendly' && after.features.find((f) => f.feature === 'bug_writer').daily_limit === 77, 'the settings were not saved');
    log('tone and a feature limit are saved');

    await page.goto(`${BASE}/o/lumen/dashboard`);
    await page.click('button[data-slot="ai-icon"]');
    await page.locator('#ai-drawer').getByRole('tab', { name: 'Setup' }).click();
    await page.locator('#ai-drawer a:has-text("Open Settings, AI")').click();
    await page.waitForURL('**/o/lumen/settings/ai');
    log('"Open Settings, AI" in the Ask panel lands on Settings, AI (BL-084)');

    const ql = await signIn(browser, lead.email);
    await ql.goto(`${BASE}/o/lumen/settings/ai`);
    await ql.waitForSelector('[data-panel="setup"]');
    await ql.waitForSelector('[data-panel="data-sent"] tbody tr');
    check((await ql.locator('.set-detail input, .set-detail select, .set-detail textarea').count()) === 0, 'a QA Lead has a control that changes the AI');
    log('a QA Lead sees the setup, the instruction and the data table, read only');

    const seen = await signIn(browser, viewer.email);
    await seen.goto(`${BASE}/o/lumen/settings/ai`);
    await seen.waitForSelector('text=You do not have access to AI');
    log('a Viewer has no access');
  } finally {
    await browser.close();
  }
}

let failed = false;
try {
  await main();
} catch (e) {
  failed = true;
  console.error(`flow-i37-settings: FAIL ${e.message}`);
} finally {
  await cleanup();
}
if (!failed) log('PASS');
process.exit(failed ? 1 : 0);
