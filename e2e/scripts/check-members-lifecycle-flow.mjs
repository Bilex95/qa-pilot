// I-41 acceptance flow: Members in the Settings shell, deactivate, reactivate and transfer ownership (SCR-19, SCR-77; API-183, API-184,
// API-188; REQ-102, REQ-103).
//
// Usage (from e2e/, stack up, baseline seeded):
//   powershell -File ../scripts/with-wsl.ps1 -Up node scripts/check-members-lifecycle-flow.mjs
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it.
//
// Test data: one person flow-i41-<timestamp>@qapilot.test, registered, invited as a Developer and accepted through the API. The script
// gives the workspace back to Amara Okafor and removes the membership in `finally`, also after a failure (the user record stays, as in
// any registration). A reseed restores the owner and every status too.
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
const EMAIL = `flow-i41-${RUN}@qapilot.test`;
const NAME = 'Flow I41 Person';
const ADMIN = 'amara@lumenfreight.test';
const log = (m) => console.log(`flow-i41: ${m}`);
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
async function fillStable(page, selector, value) {
  for (let i = 0; i < 4; i++) {
    await page.fill(selector, value);
    await page.waitForTimeout(150);
    if ((await page.inputValue(selector)) === value) return;
  }
  throw new Error(`could not fill ${selector}`);
}
async function signIn(page, email) {
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  await fillStable(page, '#l-email', email);
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
}
const rowOf = (page, email) => page.locator('table.t tbody tr', { hasText: email });
async function openMembers(page, find = EMAIL) {
  await page.goto(`${BASE}/o/lumen/settings/members`);
  await page.waitForSelector('table.t tbody tr');
  await fillStable(page, '#m-q', find);
  await rowOf(page, find).first().waitFor();
}

const state = { adminToken: '', orgId: '', membershipId: '', person: null, ownerIsPerson: false };

async function cleanup() {
  const notes = [];
  const O = `/orgs/${state.orgId}`;
  if (state.person && state.ownerIsPerson) {
    const back = (await api(`${O}/members?page_size=100&q=amara`, { token: state.adminToken })).json?.items?.find((m) => m.user.email === ADMIN);
    const r = await api(`${O}/ownership-transfer`, { method: 'POST', token: state.person,
      body: { target_membership_id: back.membership_id, password: PW } });
    notes.push(`ownership given back (${r.status})`);
  }
  if (state.membershipId) {
    const r = await api(`${O}/members/${state.membershipId}`, { method: 'DELETE', token: state.adminToken });
    notes.push(`test member removed (${r.status})`);
  }
  log(`cleanup: ${notes.join(', ')}`);
}

async function main() {
  const reg = await api('/auth/register', { method: 'POST', body: { full_name: NAME, email: EMAIL, password: PW } });
  check(reg.status === 201, `could not register the test person: ${reg.status}`);
  state.person = reg.json.access_token;
  let refresh = reg.json.refresh_token;
  const login = await api('/auth/login', { method: 'POST', body: { email: ADMIN, password: PW } });
  state.adminToken = login.json.access_token;
  state.orgId = (await api('/orgs', { token: state.adminToken })).json.find((o) => o.org.slug === 'lumen').org.id;
  const O = `/orgs/${state.orgId}`;
  const invite = await api(`${O}/invitations`, { method: 'POST', token: state.adminToken, body: { email: EMAIL, role: 'developer' } });
  check(invite.status === 201, `could not invite: ${invite.status}`);
  const accept = await api('/invitations/accept', { method: 'POST', token: state.person, body: { token: invite.json.invite_url.split('#').pop() } });
  check(accept.status === 200 || accept.status === 201, `could not accept: ${accept.status}`);
  state.membershipId = (await api(`${O}/members?page_size=100&q=flow-i41`, { token: state.adminToken })).json.items.find((m) => m.user.email === EMAIL).membership_id;
  log('a test Developer joined the workspace');

  const amara = (await api(`${O}/members?page_size=100&q=amara`, { token: state.adminToken })).json.items.find((m) => m.user.email === ADMIN);
  check(amara.is_owner === true, 'Amara is not the owner of the baseline workspace');

  const browser = await chromium.launch();
  try {
    // 1. The old address is a permanent redirect with the query kept; the nav item and the area say Members
    const res = await fetch(`${BASE}/o/lumen/members?from=old`, { redirect: 'manual' });
    check(res.status === 308, `the old Members address answered ${res.status}, expected 308`);
    check(res.headers.get('location')?.endsWith('/o/lumen/settings/members?from=old'), `the redirect goes to ${res.headers.get('location')}`);
    const admin = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    admin.setDefaultTimeout(60_000);
    await signIn(admin, ADMIN);
    await admin.goto(`${BASE}/o/lumen/members?from=old`);
    await admin.waitForURL('**/o/lumen/settings/members?from=old');
    await admin.waitForSelector('table.t tbody tr');
    check((await admin.getByRole('heading', { level: 1 }).first().innerText()).trim() === 'Members', 'the heading of the area is not Members');
    check((await admin.locator('.sidebar a[aria-current="page"]').allInnerTexts()).join('|').trim() === 'Members', 'the sidebar does not mark only Members as current');
    log('the old address gives 308 to settings/members with the query, and the sidebar marks Members');

    // 2. The person is signed in and working; the Org Admin deactivates them in the screen
    const person = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    person.setDefaultTimeout(60_000);
    await signIn(person, EMAIL);
    await openMembers(admin);
    const row = rowOf(admin, EMAIL);
    check((await row.locator('.set-owner').count()) === 0, 'the test person is shown as the owner');
    check((await rowOf(admin, ADMIN).locator('.set-owner').count()) === 1, 'the owner is not marked');
    check((await rowOf(admin, ADMIN).locator('button[aria-label^="Deactivate"]').count()) === 0, 'the owner row offers Deactivate');
    await row.locator(`button[aria-label="Deactivate ${NAME}"]`).click();
    await admin.waitForSelector('.modal');
    check((await admin.locator('.modal').innerText()).includes('signed out at once'), 'the deactivate dialog does not say what happens');
    await admin.keyboard.press('Escape');
    await admin.waitForSelector('.modal', { state: 'detached' });
    await row.locator(`button[aria-label="Deactivate ${NAME}"]`).click();
    await admin.click('.modal button:has-text("Deactivate member")');
    await admin.waitForSelector('.modal', { state: 'detached' });
    await row.locator('.badge:has-text("Deactivated")').waitFor();
    check(await row.locator('select').isDisabled(), 'the role select of a deactivated person is enabled');
    check(await row.evaluate((el) => el.classList.contains('set-off')), 'a deactivated row is not greyed');
    log('the Org Admin deactivated the person: greyed row, Deactivated badge, role locked');

    // 3. The next request of the person is refused, the screen switches to the deactivated variant, refresh is revoked
    const refused = await api(`${O}/projects`, { token: state.person });
    check(refused.status === 403 && refused.json.error.code === 'member_deactivated', `the person's next request answered ${refused.status}`);
    const refreshed = await api('/auth/refresh', { method: 'POST', body: { refresh_token: refresh } });
    check(refreshed.status === 401, `refresh after deactivation answered ${refreshed.status}`);
    await person.click('.sidebar a:has-text("Projects")');
    await person.waitForSelector('text=Your account is deactivated in this workspace');
    check((await person.locator('.sidebar').count()) === 0, 'the deactivated screen still shows the workspace menu');
    check((await person.locator('main button:has-text("Sign out")').count()) === 1, 'the deactivated screen has no sign out button');
    log('403 member_deactivated at once, refresh refused, the open page switched to the deactivated screen with sign out only');
    await person.click('main button:has-text("Sign out")');
    await person.waitForURL((u) => u.pathname === '/login');

    // 4. The list keeps the name, the filter finds them, they are not an assignee option, history stays
    const listed = (await api(`${O}/members?page_size=100&status=all`, { token: state.adminToken })).json.items.find((m) => m.user.email === EMAIL);
    check(listed.status === 'deactivated' && listed.user.full_name === NAME, 'the deactivated person is not listed with their name');
    const assignable = (await api(`${O}/members?page_size=100`, { token: state.adminToken })).json.items;
    check(!assignable.some((m) => m.user.email === EMAIL), 'a deactivated person is offered as an assignee');
    await openMembers(admin, 'flow-i41');
    await admin.selectOption('#m-s', 'active');
    await admin.waitForFunction((e) => ![...document.querySelectorAll('table.t tbody tr')].some((r) => r.textContent.includes(e)), EMAIL);
    await admin.selectOption('#m-s', 'deactivated');
    await rowOf(admin, EMAIL).waitFor();
    await admin.selectOption('#m-s', 'all');
    log('the status filter splits active and deactivated, the deactivated person is not an assignee option');

    // 5. Reactivation restores the same role and the access
    await rowOf(admin, EMAIL).locator(`button[aria-label="Reactivate ${NAME}"]`).click();
    await admin.waitForSelector('text=reactivated');
    await rowOf(admin, EMAIL).locator('.badge:has-text("Active")').waitFor();
    const back = (await api(`${O}/members?page_size=100&q=flow-i41`, { token: state.adminToken })).json.items.find((m) => m.user.email === EMAIL);
    check(back.role === 'developer' && back.status === 'active', `after reactivation: ${back.role} ${back.status}`);
    await signIn(person, EMAIL);
    await person.waitForSelector('h1');
    check((await person.locator('text=Your account is deactivated').count()) === 0, 'the reactivated person still sees the deactivated screen');
    log('reactivation restored the Developer role and the access');

    // 6. Promote them, then the owner transfers ownership in the dialog: a wrong password is refused, the right one works
    await openMembers(admin);
    await rowOf(admin, EMAIL).locator('select').selectOption('org_admin');
    await admin.waitForSelector(`text=${NAME} is now Org Admin`);
    await admin.getByRole('button', { name: 'Transfer ownership' }).first().click();
    await admin.waitForSelector('.modal');
    const send = admin.locator('.modal button:has-text("Transfer ownership")');
    check(await send.isDisabled(), 'Transfer ownership can be sent before the word and the password are typed');
    await admin.selectOption('#tr-to', { label: `${NAME} (Org Admin)` });
    await fillStable(admin, '#tr-word', 'transfer');
    await fillStable(admin, '#tr-pass', 'Not-the-right-password-1');
    await send.click();
    await admin.waitForSelector('.modal .banner.error');
    check((await admin.locator('.modal .banner.error').innerText()).includes('password is not correct'), 'the wrong password is not explained');
    check((await api(`${O}/members?page_size=100&q=amara`, { token: state.adminToken })).json.items[0].is_owner === true, 'a wrong password moved the ownership');
    await fillStable(admin, '#tr-pass', PW);
    await send.click();
    await admin.waitForSelector('.modal', { state: 'detached' });
    state.ownerIsPerson = true;
    await admin.waitForSelector(`text=${NAME} is now the owner`);
    await rowOf(admin, EMAIL).locator('.set-owner').waitFor();
    check((await admin.getByRole('button', { name: 'Transfer ownership' }).count()) === 0, 'the previous owner still sees Transfer ownership');
    const roles = (await api(`${O}/members?page_size=100&q=amara`, { token: state.adminToken })).json.items[0];
    check(roles.role === 'org_admin' && roles.is_owner === false, 'the previous owner is not an Org Admin without ownership');
    log('the transfer needs the word and the password; the previous owner stays an Org Admin');

    // 7. The new owner cannot be deactivated, demoted or removed; the old owner now can be handled like any admin
    const guarded = await api(`${O}/members/${state.membershipId}/deactivate`, { method: 'POST', token: state.adminToken });
    check(guarded.status === 403 && guarded.json.error.code === 'owner_required', `deactivating the owner answered ${guarded.status}`);
    check((await rowOf(admin, EMAIL).locator('button[aria-label^="Deactivate"], button[aria-label^="Remove"]').count()) === 0, 'the owner row offers Deactivate or Remove');
    check(await rowOf(admin, EMAIL).locator('select').isDisabled(), 'the owner role select is enabled');
    log('the new owner has no Deactivate, Remove or role change, and the API answers 403 owner_required');

    // 8. The new owner gives the workspace back, in the screen
    await openMembers(person, 'amara');
    await person.getByRole('button', { name: 'Transfer ownership' }).first().click();
    await person.waitForSelector('.modal');
    await person.selectOption('#tr-to', { label: 'Amara Okafor (Org Admin)' });
    await fillStable(person, '#tr-word', 'transfer');
    await fillStable(person, '#tr-pass', PW);
    await person.click('.modal button:has-text("Transfer ownership")');
    await person.waitForSelector('text=Amara Okafor is now the owner');
    state.ownerIsPerson = false;
    check((await api(`${O}/members?page_size=100&q=amara`, { token: state.adminToken })).json.items[0].is_owner === true, 'ownership did not return to Amara');
    log('ownership went back to Amara in the screen');
  } finally {
    await browser.close();
  }
  refresh = '';
}

let failed = false;
try {
  await main();
} catch (e) {
  failed = true;
  console.log(`FAIL: ${String(e.message || e).split(/\r?\n/)[0]}`);
} finally {
  await cleanup().catch((e) => console.log(`cleanup problem: ${e.message}`));
}
if (failed) process.exit(1);
console.log('PASS: members in settings, 308 redirect, deactivate, refused next request, reactivate, transfer ownership and back');
