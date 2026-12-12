// I-40 acceptance flow: Roles and the role editor (SCR-31, SCR-32; API-179, API-181, API-182; REQ-100, REQ-101).
//
// Usage (from e2e/, stack up, baseline seeded):
//   powershell -File ../scripts/with-wsl.ps1 -Up node scripts/check-roles-flow.mjs
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it.
//
// Test data: the custom roles "Flow I40 ..." and one temporary move of a seeded QA Lead to a custom role that holds the QA Lead's keys plus
// role.manage (there is no endpoint to give a person a custom role before I-41, so the row is changed in the database). Everything is
// removed or put back in `finally`, also after a failure.
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { psql } from './revoke-reset-links.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const RUN = Date.now();
const NAME = `Flow I40 role ${RUN}`;
const KEEPER = `Flow I40 keeper ${RUN}`;
const log = (m) => console.log(`flow-i40: ${m}`);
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
async function signIn(page, email) {
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('#l-email');
  await page.waitForLoadState('networkidle');
  await fillStable(page, '#l-email', email);
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
}
async function openRoles(page) {
  await page.goto(`${BASE}/o/lumen/settings/roles`);
  await page.waitForSelector('.set-rolelist li[data-role]');
}
const rowOf = (page, name) => page.locator('.set-rolelist li', { has: page.locator(`b:text-is("${name}")`) });

const state = { adminToken: '', orgId: '', roleIds: [], moved: null };

async function cleanup() {
  const notes = [];
  if (state.moved) {
    const { membershipId, role, roleId } = state.moved;
    psql(`update memberships set role = '${role}', role_id = '${roleId}' where id = '${membershipId}';`);
    notes.push('the QA Lead holds the QA Lead role again');
  }
  for (const id of state.roleIds) {
    const r = await api(`/orgs/${state.orgId}/roles/${id}`, { method: 'DELETE', token: state.adminToken });
    notes.push(`role removed (${r.status})`);
  }
  log(`cleanup: ${notes.join(', ')}`);
}

async function main() {
  state.adminToken = await login('amara@lumenfreight.test');
  const orgs = await api('/orgs', { token: state.adminToken });
  state.orgId = orgs.json.find((o) => o.org.slug === 'lumen').org.id;
  const O = `/orgs/${state.orgId}`;
  const roles = (await api(`${O}/roles`, { token: state.adminToken })).json;
  const builtin = (key) => roles.find((r) => r.key === key && r.is_builtin);
  const members = (await api(`${O}/members?page_size=100`, { token: state.adminToken })).json.items;
  const leads = members.filter((m) => m.role === 'qa_lead' && m.user.email.endsWith('@lumenfreight.test'));
  check(leads.length >= 2, 'the baseline seed has fewer than two QA Leads');
  const [lead, keeperPerson] = leads;
  const customBefore = roles.filter((r) => !r.is_builtin).length;
  log(`${roles.length} roles, ${customBefore} custom`);

  const browser = await chromium.launch();
  try {
    // 1. An Org Admin: the lists, the grid, create, name clash, change, delete
    const admin = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(admin, 'amara@lumenfreight.test');
    await admin.goto(`${BASE}/o/lumen/settings`);
    await admin.waitForSelector('.set-nav a');
    check((await admin.locator('.set-nav a', { hasText: 'Roles' }).count()) === 1, 'the Org Admin does not see the Roles area');
    await openRoles(admin);
    const builtInRows = await admin.locator('.set-rolelist li[data-role]:has(.set-lock)').count();
    check(builtInRows === 5, `${builtInRows} built in roles listed instead of 5`);
    check((await admin.locator('.perm-desk .perm-t tbody tr').count()) > 50, 'the compare grid has too few rows');
    log('Org Admin sees the five built in roles and the compare grid');

    await admin.getByRole('button', { name: 'New role' }).first().click();
    await admin.waitForSelector('.modal.wide #re-name');
    const reserved = admin.locator('.modal.wide .perm-desk [data-perm="member.remove"]');
    check(await reserved.isDisabled(), 'a reserved key is not disabled');
    await admin.locator('.modal.wide .perm-desk').getByText('Reserved to Org Admin').first().waitFor();
    check(await admin.locator('.modal.wide .perm-desk [data-perm="bug.create"]').isEnabled(), 'an ordinary key is disabled for an Org Admin');
    await admin.fill('#re-name', 'x');
    await admin.click('button:has-text("Save role")');
    await admin.waitForSelector('#re-name-e');
    await fillStable(admin, '#re-name', NAME);
    await admin.selectOption('#re-from', { label: 'Developer' });
    check(await admin.locator('.modal.wide .perm-desk [data-perm="bug.create"]').isChecked(), 'starting from Developer did not tick bug.create');
    check(!(await admin.locator('.modal.wide .perm-desk [data-perm="bug.delete"]').isChecked()), 'starting from Developer ticked bug.delete');
    await admin.locator('.modal.wide .perm-desk [data-action="perm-area"][data-area="Bugs"]').check();
    check(await admin.locator('.modal.wide .perm-desk [data-perm="bug.delete"]').isChecked(), 'select all in Bugs did not tick bug.delete');
    await admin.locator('.modal.wide .perm-desk [data-perm="bug.delete"]').uncheck();
    await admin.click('button:has-text("Save role")');
    await admin.waitForSelector('.modal.wide', { state: 'detached' });
    await rowOf(admin, NAME).waitFor();
    const made = (await api(`${O}/roles`, { token: state.adminToken })).json.find((r) => r.name === NAME);
    check(made, 'the role is not in the API list');
    state.roleIds.push(made.id);
    const detail = (await api(`${O}/roles/${made.id}`, { token: state.adminToken })).json;
    check(detail.copied_from_key === 'developer' && detail.permission_keys.includes('bug.create') && !detail.permission_keys.includes('bug.delete'),
      `the saved keys are wrong: ${detail.permission_keys.length} keys`);
    log('create from Developer with select all works and saves the keys');

    await admin.getByRole('button', { name: 'New role' }).first().click();
    await admin.waitForSelector('.modal.wide #re-name');
    await fillStable(admin, '#re-name', NAME.toUpperCase());
    await admin.click('button:has-text("Save role")');
    await admin.waitForSelector('#re-name-e');
    check(((await admin.locator('#re-name-e').innerText()) || '').includes('already exists'), 'the name clash is not explained');
    await admin.keyboard.press('Escape');
    await admin.waitForSelector('.modal.wide', { state: 'detached' });
    log('a name clash is refused with a message, Escape closes the editor');

    await admin.getByRole('button', { name: `Edit ${NAME}` }).click();
    await admin.waitForSelector('.modal.wide #re-name');
    await admin.locator('.modal.wide .perm-desk [data-perm="bug.create"]').uncheck();
    await admin.click('button:has-text("Save role")');
    await admin.waitForSelector('.modal.wide', { state: 'detached' });
    const changed = (await api(`${O}/roles/${made.id}`, { token: state.adminToken })).json;
    check(!changed.permission_keys.includes('bug.create'), 'the change was not saved');
    log('editing a role saves the changed keys');

    await admin.getByRole('button', { name: `View ${roles[0].name} permissions` }).click();
    await admin.waitForSelector('.modal.wide');
    check((await admin.locator('.modal.wide .perm-desk [data-perm]:not([disabled])').count()) === 0, 'a built in role can be edited');
    await admin.keyboard.press('Escape');
    await admin.waitForSelector('.modal.wide', { state: 'detached' });
    log('a built in role opens read only');

    await admin.getByRole('button', { name: `Delete ${NAME}` }).click();
    await admin.waitForSelector('.modal[role=dialog]');
    await admin.click('button:has-text("Delete role")');
    await admin.waitForSelector('.modal[role=dialog]', { state: 'detached' });
    check((await rowOf(admin, NAME).count()) === 0, 'the deleted role is still listed');
    check((await api(`${O}/roles/${made.id}`, { token: state.adminToken })).status === 404, 'the deleted role still exists');
    state.roleIds = state.roleIds.filter((id) => id !== made.id);
    log('delete removes the role');

    // 2. A QA Lead reads the roles and cannot change them
    const leadPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(leadPage, lead.user.email);
    await openRoles(leadPage);
    check((await leadPage.getByRole('button', { name: 'New role' }).count()) === 0, 'a QA Lead sees New role');
    check((await leadPage.locator('.set-rolelist button:has-text("Edit"), .set-rolelist button:has-text("Delete")').count()) === 0, 'a QA Lead sees Edit or Delete');
    await leadPage.getByRole('button', { name: 'View Viewer permissions' }).click();
    await leadPage.waitForSelector('.modal .perm-keys li');
    await leadPage.keyboard.press('Escape');
    await leadPage.waitForSelector('.modal', { state: 'detached' });
    const leadToken = await login(lead.user.email);
    const refused = await api(`${O}/roles`, { method: 'POST', token: leadToken, body: { name: 'Flow I40 refused', permission_keys: [] } });
    check(refused.status === 403 && refused.json.error.code === 'forbidden', `a QA Lead creating a role got ${refused.status}`);
    log('a QA Lead reads the roles, sees no controls and the API says 403');

    // 3. A QA Lead who holds role.manage cannot give what they lack (REQ-101)
    const leadKeys = (await api(`${O}/roles/${builtin('qa_lead').id}`, { token: state.adminToken })).json.permission_keys;
    const keeper = await api(`${O}/roles`, { method: 'POST', token: state.adminToken, body: { name: KEEPER, permission_keys: [...leadKeys, 'role.manage'] } });
    check(keeper.status === 201, `the keeper role was not created: ${keeper.status}`);
    state.roleIds.push(keeper.json.id);
    psql(`update memberships set role = 'custom', role_id = '${keeper.json.id}' where id = '${keeperPerson.membership_id}';`);
    state.moved = { membershipId: keeperPerson.membership_id, role: 'qa_lead', roleId: builtin('qa_lead').id };
    const keeperToken = await login(keeperPerson.user.email);
    const sneaky = await api(`${O}/roles`, { method: 'POST', token: keeperToken, body: { name: 'Flow I40 sneaky', permission_keys: ['bug.read', 'member.remove'] } });
    check(sneaky.status === 403 && sneaky.json.error.code === 'role_exceeds_creator' && sneaky.json.error.details.keys.join() === 'member.remove',
      `adding member.remove got ${sneaky.status} ${sneaky.json?.error?.code}`);
    const keeperPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(keeperPage, keeperPerson.user.email);
    await openRoles(keeperPage);
    await keeperPage.getByRole('button', { name: 'New role' }).first().click();
    await keeperPage.waitForSelector('.modal.wide #re-name');
    check(await keeperPage.locator('.modal.wide .perm-desk [data-perm="audit.export"]').isDisabled(), 'a key the editor lacks is not disabled');
    await keeperPage.locator('.modal.wide .perm-desk').getByText('You do not hold this permission').first().waitFor();
    check(await keeperPage.locator('.modal.wide .perm-desk [data-perm="bug.create"]').isEnabled(), 'a key the editor holds is disabled');
    log('role_exceeds_creator is 403 and the grid disables the keys the editor lacks');
  } finally {
    await browser.close();
  }
}

main().then(async () => { await cleanup(); log('OK'); }, async (e) => {
  console.error(`flow-i40: FAILED: ${e.message}`);
  try { await cleanup(); } catch (c) { console.error(`flow-i40: cleanup failed: ${c.message}`); }
  process.exit(1);
});
