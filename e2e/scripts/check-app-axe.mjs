// I-13 accessibility scan: axe (WCAG 2.0 and 2.1, levels A and AA) on every Stage 4 screen with real content, at 1440 and 390 px.
//
// Usage (stack up, baseline seeded):
//   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\e2e.ps1 check-app-axe.mjs [--shots]
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it. Changes no data except one custom role
// ("Axe I40 role ...", I-40) that it creates for the Roles states and deletes in `finally`, and one person (axe-i41@qapilot.test, I-41)
// that it registers, invites and removes again for the Members states (deactivated row, deactivated screen, transfer dialog).
// Fails when any screen has a violation (the Next.js development overlay is excluded: it is not part of the product).
import { chromium } from 'playwright';
import { axeViolations } from './lib/axe-scan.mjs';
import { askStates } from './lib/ask-states.mjs';
import { aiStates } from './lib/ai-states.mjs';
import { rolesStates, rolesReadOnlyStates } from './lib/roles-states.mjs';
import { membersStates } from './lib/members-states.mjs';
import { auditStates, auditDeniedState } from './lib/audit-states.mjs';
import { requireChecked } from './lib/require-checked.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000') + '/api/v1';
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const api = async (path, token) => (await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } })).json();
const email = 'amara@lumenfreight.test';
const token = (await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password: PW }) })).json()).access_token;
const orgs = await api('/orgs', token);
const org = `/orgs/${orgs.find((o) => o.org.slug === 'lumen').org.id}`;
const bug = (await api(`${org}/bugs?page_size=1`, token)).items[0];
const run = (await api(`${org}/test-runs?page_size=1`, token)).items[0];
const release = (await api(`${org}/releases?page_size=1`, token)).items[0];
const suite = (await api(`${org}/test-suites?page_size=1`, token)).items?.[0] ?? (await api(`${org}/test-suites`, token))[0];
// I-40: the Roles states need one custom role and a QA Lead to sign in as; the role is created here and removed in `finally`
const ROLE = `Axe I40 role ${Date.now()}`;
const sendJson = (method, path, body) => fetch(`${API}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: body ? JSON.stringify(body) : undefined });
const lead = (await api(`${org}/members?page_size=100`, token)).items.find((m) => m.role === 'qa_lead' && m.user.email.endsWith('@lumenfreight.test'));
const madeRole = await (await sendJson('POST', `${org}/roles`, { name: ROLE, permission_keys: ['bug.read', 'bug.create'] })).json();
const testCase = suite ?(await api(`${org}/test-suites/${suite.id}/cases?page_size=1`, token)).items[0] : null;
// I-41: the person of the Members states. Registered (or signed in when the account is left from an earlier run), invited as a Viewer
// and accepted through the API; the membership is removed in `finally` (the user record stays, as in any registration).
const PERSON = { email: 'axe-i41@qapilot.test', membershipId: '' };
{
  const plain = { 'Content-Type': 'application/json' };
  const post = (path, body, headers = plain) => fetch(`${API}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  let reg = await post('/auth/register', { full_name: 'Axe I41 Person', email: PERSON.email, password: PW });
  if (reg.status === 409) reg = await post('/auth/login', { email: PERSON.email, password: PW });
  const personToken = (await reg.json()).access_token;
  const listed = (await api(`${org}/members?q=axe-i41&page_size=100`, token)).items.find((m) => m.user.email === PERSON.email);
  if (!listed) {
    const inv = await (await post(`${org}/invitations`, { email: PERSON.email, role: 'viewer' }, { ...plain, Authorization: `Bearer ${token}` })).json();
    await post('/invitations/accept', { token: inv.invite_url.split('#').pop() }, { ...plain, Authorization: `Bearer ${personToken}` });
  }
  PERSON.membershipId = (await api(`${org}/members?q=axe-i41&page_size=100`, token)).items.find((m) => m.user.email === PERSON.email).membership_id;
}
const callAsAdmin = async (method, path, body) => {
  const res = await sendJson(method, `${org}${path}`, body);
  let json = null;
  try { json = await res.json(); } catch { /* 204 */ }
  return { status: res.status, json };
};

const screens = [
  ['dashboard', '/o/lumen/dashboard', 'h1'],
  ['projects', '/o/lumen/projects', 'table.t tbody tr'],
  ['project overview', '/o/lumen/projects/WEB', '.readout'],
  ['bugs', '/o/lumen/bugs', 'table.t tbody tr'],
  ['new bug', '/o/lumen/bugs/new', 'h1'],
  ['bug detail', `/o/lumen/bugs/${bug.key}`, '.timeline'],
  ['board', '/o/lumen/board', '.board'],
  ['test suites', '/o/lumen/tests', 'h1'],
  ...(testCase ? [['test case', `/o/lumen/tests/cases/${testCase.id}`, 'h1']] : []),
  ['test runs', '/o/lumen/runs', 'table.t tbody tr'],
  ['test run', `/o/lumen/runs/${run.key}`, '.case-row'],
  ['releases', '/o/lumen/releases', 'table.t tbody tr'],
  ['release', `/o/lumen/releases/${release.id}`, '.page-head h1 .badge'],
  ['reports', '/o/lumen/reports', '.panel .panel-head h2'],
  ['members', '/o/lumen/settings/members', 'table.t tbody tr'],
  ['settings', '/o/lumen/settings', 'h1'],
  ['settings general', '/o/lumen/settings/general', '#g-name'],
  ['settings plan', '/o/lumen/settings/plan', '[data-stat="storage"]'],
  ['settings audit', '/o/lumen/settings/audit', '.set-detail[data-area="audit"] table.t tbody tr'],
  ['not found', '/o/lumen/nothing-here', 'text=Page not found'],
];

// Light and dark mode (REQ-065, I-27): the mode is an emulated prefers-color-scheme with the account choice on `system`.
// `--theme teal|coral` saves that theme on the Org Admin account for the run and puts it back at the end; `--modes light` runs one mode.
const MODES = arg('--modes', 'light,dark').split(',');
const THEME = arg('--theme', null);
const savePrefs = (changes) => fetch(`${API}/auth/me/preferences`, { method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(changes) });
if (THEME) await savePrefs({ theme: THEME });

// I-28 (REQ-072): the three themes are checked on the dashboard and the bug detail in both modes at 1440 (the other screens run in
// the default theme); `--themes none` skips this part. Popups: the notifications sheet, and at 390 the navigation drawer.
const THEME_SCREENS = new Set(['dashboard', 'bug detail']);
const EXTRA_THEMES = arg('--themes', 'teal,coral').split(',').filter((t) => t && t !== 'none' && t !== THEME);

const browser = await chromium.launch();
let violations = 0;
let scans = 0;
async function scan(page, label, name) {
  const found = await axeViolations(page);
  scans += 1;
  if (!found.length) { console.log(`ok   [${label}] ${name}`); return; }
  for (const v of found) {
    violations += 1;
    console.log(`FAIL [${label}] ${name}: ${v.id} (${v.impact}) ${v.help}`);
    for (const n of v.nodes.slice(0, 3)) console.log(`       ${n.target.join(' ')}  ${(n.failureSummary ?? '').split('\n')[1] ?? ''}`);
  }
}
async function signedInPage(size, mode, as = email) {
  const ctx = await browser.newContext({ viewport: size, reducedMotion: 'reduce', colorScheme: mode });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90_000);
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  for (let i = 0; i < 4; i++) { await page.fill('#l-email', as); await page.waitForTimeout(150); if ((await page.inputValue('#l-email')) === as) break; }
  for (let i = 0; i < 4; i++) { await page.fill('#l-pass', PW); await page.waitForTimeout(150); if ((await page.inputValue('#l-pass')) === PW) break; }
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/*/dashboard');
  return { ctx, page };
}
async function visit(page, path, ready) {
  await page.goto(`${BASE}${path}`);
  await page.waitForSelector(ready);
  await page.waitForLoadState('networkidle');
}
try {
  for (const [mode, [vp, size]] of MODES.flatMap((m) => [['1440', { width: 1440, height: 900 }], ['390', { width: 390, height: 844 }]].map((v) => [m, v]))) {
    const { ctx, page } = await signedInPage(size, mode);
    for (const [name, path, ready] of screens) {
      await visit(page, path, ready);
      await scan(page, `${mode} ${vp}`, name);
    }
    // Popups of the shell: the notifications sheet, and the navigation drawer on a phone
    await visit(page, '/o/lumen/dashboard', 'h1');
    await page.click('button[data-slot="notifications"]');
    await page.waitForSelector('.sheet');
    await scan(page, `${mode} ${vp}`, 'notifications sheet');
    await page.keyboard.press('Escape');
    if (vp === '390') {
      await page.click('.menu-toggle');
      await page.waitForSelector('body.nav-open .sidebar');
      await page.waitForTimeout(300);
      await scan(page, `${mode} ${vp}`, 'navigation drawer');
      await page.keyboard.press('Escape');
    }
    // I-35 (REQ-085): the AI explanation (why, the confidence meter with its word, what it looked at) with its list of inputs open
    await visit(page, `/o/lumen/bugs/${bug.key}`, '.timeline');
    await page.getByRole('button', { name: 'Suggest triage' }).click();
    await page.waitForSelector('.ai-panel .ai-explain .ai-conf b');
    await page.locator('.ai-panel .ai-inputs summary').click();
    await scan(page, `${mode} ${vp}`, 'AI explanation');
    // I-36: every state of the Ask QA Pilot panel and the proposal card
    await askStates(page, BASE, (name) => scan(page, `${mode} ${vp}`, name));
    // I-37: every state of the AI home and Settings, AI
    await aiStates(page, BASE, (name) => scan(page, `${mode} ${vp}`, name));
    // I-40: the Roles screen and the role editor as the Org Admin, then the read only list as a QA Lead
    await rolesStates(page, BASE, (name) => scan(page, `${mode} ${vp}`, name), { custom: ROLE });
    // I-41: the Members dialogs, a deactivated row, the transfer dialog, and the deactivated person's own screen
    await membersStates(page, BASE, (name, opts) => scan(opts?.on ?? page, `${mode} ${vp}`, name), {
      call: callAsAdmin, person: PERSON,
      asPerson: async () => { const s = await signedInPage(size, mode, PERSON.email); return { page: s.page, done: () => s.ctx.close() }; },
    });
    // I-45: the Audit log filters, the filter sheet at 390, exporting and the cut notice
    await auditStates(page, BASE, (name) => scan(page, `${mode} ${vp}`, name));
    await ctx.close();
    const leadSession = await signedInPage(size, mode, lead.user.email);
    await rolesReadOnlyStates(leadSession.page, BASE, (name) => scan(leadSession.page, `${mode} ${vp}`, name));
    await auditDeniedState(leadSession.page, BASE, (name) => scan(leadSession.page, `${mode} ${vp}`, name));
    await leadSession.ctx.close();
  }
  for (const theme of EXTRA_THEMES) {
    await savePrefs({ theme });
    for (const mode of MODES) {
      const { ctx, page } = await signedInPage({ width: 1440, height: 900 }, mode);
      for (const [name, path, ready] of screens.filter(([n]) => THEME_SCREENS.has(n))) {
        await visit(page, path, ready);
        await scan(page, `${theme} ${mode} 1440`, name);
      }
      await ctx.close();
    }
  }
} finally {
  if (madeRole?.id) await sendJson('DELETE', `${org}/roles/${madeRole.id}`);
  if (PERSON.membershipId) await sendJson('DELETE', `${org}/members/${PERSON.membershipId}`);
  await browser.close();
  if (THEME || EXTRA_THEMES.length) await savePrefs({ theme: null });
}
requireChecked(scans, 'scans');
console.log(violations ? `FAIL: ${violations} violation(s) in ${scans} scans` : `PASS: no axe violations (WCAG 2.0 and 2.1 A and AA) in ${scans} scans: every screen at 1440 and 390 px in ${MODES.join(' and ')} mode${THEME ? `, theme ${THEME}` : ''}, the shell popups, and the dashboard and bug detail in ${EXTRA_THEMES.join(' and ') || 'no other'} theme`);
process.exit(violations ? 1 : 0);
