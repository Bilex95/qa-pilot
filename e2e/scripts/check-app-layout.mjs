// Responsive and popup checks for the real app (standing rule from the Stage 3 gate, D-044).
// Fails when anything overflows the viewport, a popup is cut off, text is clipped or too small,
// or a tap target is under 44 px on touch widths.
//
// Usage (from e2e/, stack up, baseline seeded):
//   node scripts/check-app-layout.mjs [--base http://localhost:3000] [--shots ../e2e/parity/stage3-fix/after]
// Reads SEED_USER_PASSWORD from ../.env or the environment. Never prints it.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { revokeResetLinks } from './revoke-reset-links.mjs';
import { audit, scrollBoxes, SIDEWAYS_BY_DESIGN } from './lib/layout-audit.mjs';
import { askStates } from './lib/ask-states.mjs';
import { aiStates } from './lib/ai-states.mjs';
import { membersStates } from './lib/members-states.mjs';
import { auditStates, auditDeniedState } from './lib/audit-states.mjs';
import { requireChecked } from './lib/require-checked.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const SHOTS = arg('--shots', null);
const ONLY = arg('--only', null)?.split(',') ?? null; // run only these viewport labels (comma separated), for debugging and for the CI shards
const wanted = (v) => !ONLY || ONLY.includes(v.label);
const TRACE = process.argv.includes('--trace');
const ASK_ONLY = process.argv.includes('--ask-only'); // only the signed out screens, the dashboard and the I-36 states
// Colour mode, theme and density (I-27). The mode is the emulated prefers-color-scheme (the account choice stays `system`, so this also
// exercises system mode); theme and density are saved on the Org Admin account for the run and put back at the end.
const MODE = arg('--mode', 'light');
const THEME = arg('--theme', null);
const DENSITY = arg('--density', null);
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// Widths from the standing rule; 200% zoom is emulated as half the CSS width at device scale 2.
const VIEWPORTS = [
  { label: '320', width: 320, height: 640, scale: 1 },
  { label: '360', width: 360, height: 780, scale: 1 },
  { label: '375', width: 375, height: 812, scale: 1 },
  { label: '390', width: 390, height: 844, scale: 1 },
  { label: '412', width: 412, height: 915, scale: 1 },
  { label: '430', width: 430, height: 932, scale: 1 },
  { label: '768', width: 768, height: 1024, scale: 1 },
  { label: '1024', width: 1024, height: 768, scale: 1 },
  { label: '1280', width: 1280, height: 800, scale: 1 },
  { label: '1440', width: 1440, height: 900, scale: 1 },
  { label: '1920', width: 1920, height: 1080, scale: 1 },
  { label: '2560', width: 2560, height: 1440, scale: 1 },
  { label: '1280-zoom200', width: 640, height: 400, scale: 2 },
  { label: '1920-zoom200', width: 960, height: 540, scale: 2 },
];
// A width that matches nothing (an unquoted PowerShell `390,1440` arrives as "390 1440" or as two arguments) would check nothing or only
// half of what was asked for: refuse before anything is started
const stray = ONLY && process.argv[process.argv.indexOf('--only') + 2];
const unknown = (ONLY ?? []).filter((label) => !VIEWPORTS.some((v) => v.label === label));
if (process.argv.includes('--only') && (!ONLY || unknown.length || (stray && !stray.startsWith('--')))) {
  console.log(`FAIL: --only needs one comma separated list of known widths (got "${unknown.join(', ')}"${stray && !stray.startsWith('--') ? ` and "${stray}"` : ''})`);
  process.exit(2);
}
const TOUCH_MAX = 1024; // 44 px targets at or below this CSS width (D-035)
const POPUP_MARGIN = 4;

// Long text fixture (rule 4): a person and a workspace with very long names, created through the public API.
const LONG = {
  email: 'maximiliana.alexandrina.featherstonehaugh.montgomery@a-very-long-company-domain-name.test',
  name: 'Maximiliana Alexandrina Featherstonehaugh Montgomery Wolfeschlegelsteinhausen',
  org: 'International Freight Forwarding Quality Assurance and Release Engineering Group',
  slug: 'long-name-layout-fixture',
};

async function ensureLongFixture() {
  const login = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: LONG.email, password: PW }) });
  let token;
  if (login.ok) token = (await login.json()).access_token;
  else {
    const reg = await fetch(`${API}/api/v1/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: LONG.name, email: LONG.email, password: PW }) });
    if (!reg.ok) throw new Error(`could not create the long text fixture user: ${reg.status} ${await reg.text()}`);
    token = (await reg.json()).access_token;
  }
  const orgs = await (await fetch(`${API}/api/v1/orgs`, { headers: { Authorization: `Bearer ${token}` } })).json();
  if (!orgs.some((o) => o.org.slug === LONG.slug)) {
    const r = await fetch(`${API}/api/v1/orgs`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: LONG.org, slug: LONG.slug }) });
    if (!r.ok && r.status !== 409) throw new Error(`could not create the long text fixture org: ${r.status}`);
  }
}

// Label fixture for the Settings, Labels tab (I-02): created through the public API as the Lumen Org Admin and removed
// again at the end, so the baseline seed is left as it was. 40 characters is the longest allowed name (rule 4).
// Named so they never match a seeded label (the seed has Regression and Payments, I-12): the check deletes and recreates these
const LABEL_NAMES = ['Layout regression', 'Layout payments', 'Intermittent freight reconciliation fail'];
async function labelAdmin() {
  const login = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'amara@lumenfreight.test', password: PW }) });
  if (!login.ok) throw new Error(`could not sign in the Lumen admin for the label fixture: ${login.status}`);
  const token = (await login.json()).access_token;
  const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const orgs = await (await fetch(`${API}/api/v1/orgs`, { headers: h })).json();
  const orgId = orgs.find((o) => o.org.slug === 'lumen').org.id;
  return { h, base: `${API}/api/v1/orgs/${orgId}/labels` };
}
async function ensureLabelFixture() {
  const { h, base } = await labelAdmin();
  for (const name of LABEL_NAMES) {
    const r = await fetch(base, { method: 'POST', headers: h, body: JSON.stringify({ name }) });
    if (!r.ok && r.status !== 409) throw new Error(`could not create the label fixture ${name}: ${r.status}`);
  }
}
async function removeLabelFixture() {
  const { h, base } = await labelAdmin();
  const all = await (await fetch(base, { headers: h })).json();
  for (const l of all.filter((x) => LABEL_NAMES.includes(x.name))) await fetch(`${base}/${l.id}`, { method: 'DELETE', headers: h });
}

// Invitation fixture for the Members screen (I-10): the layout check creates one invitation through the dialog and revokes it
// again through the API at the end. The invite link itself is never read, printed or stored by this script.
const INVITE_EMAIL = 'layout-i10@qapilot.test';
async function removeInviteFixture() {
  const { h } = await labelAdmin();
  const base = (await labelAdmin()).base.replace(/\/labels$/, '');
  const pending = await (await fetch(`${base}/invitations?status=pending`, { headers: h })).json();
  for (const i of pending.filter((x) => x.email === INVITE_EMAIL)) await fetch(`${base}/invitations/${i.id}`, { method: 'DELETE', headers: h });
}

// Bug fixtures for the bug list and the New bug form (I-03), created through the public API as the Lumen Org Admin and removed at
// the end: a project with a 59 character component, five bugs (one with a 200 character title, one with a 158 character unbroken
// word, one carrying 8 labels), and a saved view with a 59 character name. Bugs are soft deleted, so the rows stay and the keys are
// used up; the project is archived again so it does not show up in the project pickers afterwards.
const BUG_PROJECT = { key: 'LAYT', name: 'Layout fixture project' };
const FIXTURE_LABELS = ['Layout label one', 'Layout label two', 'Layout label three', 'Layout label four', 'Layout label five'];
const LONG_COMPONENT = 'Reconciliation '.repeat(4).trim();
const LONG_TITLE = 'Shipment manifest export fails for carrier references with non Latin characters on routes with many stops. '.repeat(3).slice(0, 200).trim();
const UNBROKEN_TITLE = `Unbroken${'x'.repeat(150)}`;
const LONG_VIEW = 'Critical checkout regressions across all supported releases';
const VIEW_NAME = 'Layout view check';
async function bugApi() {
  const { h, base } = await labelAdmin();
  return { h, org: base.replace(/\/labels$/, '') };
}
async function must(res, what) {
  if (!res.ok) throw new Error(`${what}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}
// Bug detail fixture (I-05): the long title bug gets a long description, 12 steps, long results, 32 comments (the first of 5,000
// characters with an unbroken word, so "Show older" appears), 10 files (three with very long names), a status move and two field
// changes. The files are deleted again with the bugs (clearBugFixture), so nothing is left on the upload volume.
const BUG_FIX = { key: '' };
const LONG_DESCRIPTION = `${'A long paragraph of text that keeps going and going and fills the line. '.repeat(30)}Unbroken${'y'.repeat(120)}`;
const LONG_STEPS = Array.from({ length: 12 }, (_, i) => (i === 2 ? `Step ${'unbrokenstep'.repeat(12)}`
  : `Open the shipment screen number ${i + 1} and wait for the manifest to finish loading`));
const HUGE_COMMENT = `${'A very long comment that goes on and on. '.repeat(120)}Unbroken${'z'.repeat(200)}`.slice(0, 5000);
async function enrichDetailFixture(h, org, bug) {
  BUG_FIX.key = bug.key;
  const json = (method, body) => ({ method, headers: h, body: JSON.stringify(body) });
  await must(await fetch(`${org}/bugs/${bug.id}/comments`, json('POST', { body: HUGE_COMMENT })), 'comment');
  for (let i = 1; i <= 31; i++) await must(await fetch(`${org}/bugs/${bug.id}/comments`, json('POST', { body: `Layout comment ${i}\nwith a second line` })), 'comment');
  const authOnly = { Authorization: h.Authorization };
  for (let i = 1; i <= 10; i++) {
    const form = new FormData();
    const name = i <= 3 ? `${'very long attachment name '.repeat(8)}${i}.log` : `shot-${i}.txt`;
    form.append('file', new Blob([`file ${i}\n`], { type: 'text/plain' }), name);
    await must(await fetch(`${org}/bugs/${bug.id}/attachments`, { method: 'POST', headers: authOnly, body: form }), `attach ${i}`);
  }
  await must(await fetch(`${org}/bugs/${bug.id}/transitions`, json('POST', { to_status: 'triaged' })), 'move');
  await must(await fetch(`${org}/bugs/${bug.id}`, json('PATCH', { severity: 'high' })), 'change severity');
  await must(await fetch(`${org}/bugs/${bug.id}`, json('PATCH', { priority: 'p2' })), 'change priority');
}
async function clearBugFixture() {
  const { h, org } = await bugApi();
  const projects = await must(await fetch(`${org}/projects?include_archived=true&page_size=100`, { headers: h }), 'list projects');
  const project = projects.items.find((p) => p.key === BUG_PROJECT.key);
  if (project) {
    const bugs = await must(await fetch(`${org}/bugs?project_id=${project.id}&page_size=100`, { headers: h }), 'list fixture bugs');
    for (const b of bugs.items) {
      const files = await fetch(`${org}/bugs/${b.id}/attachments`, { headers: h }).then((r) => (r.ok ? r.json() : []));
      for (const f of files) await fetch(`${org}/attachments/${f.id}`, { method: 'DELETE', headers: h });
      await fetch(`${org}/bugs/${b.id}`, { method: 'DELETE', headers: h });
    }
  }
  if (project) { // test suites of the fixture project (their cases are soft deleted with them)
    const found = await must(await fetch(`${org}/test-suites?project_id=${project.id}&page_size=100`, { headers: h }), 'list fixture suites');
    for (const s of found.items) await fetch(`${org}/test-suites/${s.id}`, { method: 'DELETE', headers: h });
  }
  const views = await must(await fetch(`${org}/saved-views`, { headers: h }), 'list saved views');
  for (const v of views.filter((x) => [LONG_VIEW, VIEW_NAME].includes(x.name))) await fetch(`${org}/saved-views/${v.id}`, { method: 'DELETE', headers: h });
  const labels = await must(await fetch(`${org}/labels`, { headers: h }), 'list labels');
  for (const l of labels.filter((x) => FIXTURE_LABELS.includes(x.name))) await fetch(`${org}/labels/${l.id}`, { method: 'DELETE', headers: h });
  return { h, org, project };
}
async function ensureBugFixture() {
  let { h, org, project } = await clearBugFixture();
  const json = (body) => ({ method: 'POST', headers: h, body: JSON.stringify(body) });
  if (!project) project = await must(await fetch(`${org}/projects`, json({ name: BUG_PROJECT.name, key: BUG_PROJECT.key })), 'create the fixture project');
  else if (project.archived_at) await must(await fetch(`${org}/projects/${project.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ archived: false }) }), 'unarchive the fixture project');
  const comps = await must(await fetch(`${org}/projects/${project.id}/components`, { headers: h }), 'list components');
  const component = comps.find((c) => c.name === LONG_COMPONENT) ?? await must(await fetch(`${org}/projects/${project.id}/components`, json({ name: LONG_COMPONENT })), 'create the long component');
  const envs = await must(await fetch(`${org}/projects/${project.id}/environments`, { headers: h }), 'list environments');
  const prod = envs.find((e) => e.name === 'prod') ?? envs[0];
  for (const name of FIXTURE_LABELS) await must(await fetch(`${org}/labels`, json({ name })), `create label ${name}`);
  const labels = await must(await fetch(`${org}/labels`, { headers: h }), 'list labels');
  const idOf = (n) => labels.find((l) => l.name === n).id;
  const eight = [...LABEL_NAMES, ...FIXTURE_LABELS].map(idOf);
  const members = await must(await fetch(`${org}/members?page_size=100`, { headers: h }), 'list members');
  const diego = members.items.find((m) => m.user.email === 'diego@lumenfreight.test').user.id;
  const bug = async (b) => must(await fetch(`${org}/bugs`, json({ project_id: project.id, ...b })), `create bug ${b.title.slice(0, 20)}`);
  await bug({ title: 'Checkout total ignores the discount code', severity: 'high', priority: 'p2', component_id: component.id,
    environment_id: prod.id, assignee_id: diego, label_ids: [idOf('Layout regression'), idOf('Layout payments')] });
  const detail = await bug({ title: LONG_TITLE, severity: 'critical', priority: 'p1', component_id: component.id, environment_id: prod.id,
    assignee_id: diego, label_ids: eight, description: LONG_DESCRIPTION, steps_to_reproduce: LONG_STEPS,
    expected_result: `Expected ${'unbrokenresult'.repeat(10)} and then a longer sentence of text`,
    actual_result: `Actual ${'unbrokenoutcome'.repeat(10)} and then a longer sentence of text` });
  await enrichDetailFixture(h, org, detail);
  await bug({ title: UNBROKEN_TITLE, severity: 'medium', priority: 'p3', environment_id: prod.id });
  await bug({ title: 'Tooltip is cut off on the shipment map', severity: 'low', priority: 'p4' });
  await bug({ title: 'Driver app crashes when the network drops during upload', severity: 'high', priority: 'p2', assignee_id: diego });
  await must(await fetch(`${org}/saved-views`, json({ name: LONG_VIEW, filters: { version: 1, severity: ['critical'], open: true } })), 'create the long view');
}
// Test suite fixtures for the suites screen and the case editor (I-06): a suite with 30 cases (so the pager shows), one case with
// a 200 character title, 50 steps of long text and 20 tags, a suite with an 80 character name and a 1000 character description,
// and an empty suite. Created in the fixture project and removed with it (clearBugFixture).
const SUITE_A = 'Layout fixture suite';
const SUITE_B = 'Intermittent carrier reconciliation and settlement ledger export checks for long running batches';
const SUITE_B_NAME = SUITE_B.slice(0, 80).trim();
const SUITE_C = 'Layout empty suite';
const TEST_FIX = { caseKey: '' };
async function ensureTestFixture() {
  const { h, org } = await bugApi();
  const projects = await must(await fetch(`${org}/projects?include_archived=true&page_size=100`, { headers: h }), 'list projects');
  const project = projects.items.find((p) => p.key === BUG_PROJECT.key); // ensureBugFixture has created it
  const json = (body) => ({ method: 'POST', headers: h, body: JSON.stringify(body) });
  const comps = await must(await fetch(`${org}/projects/${project.id}/components`, { headers: h }), 'list components');
  const component = comps.find((c) => c.name === LONG_COMPONENT);
  const suite = async (body) => must(await fetch(`${org}/test-suites`, json({ project_id: project.id, ...body })), 'create suite');
  const a = await suite({ name: SUITE_A, description: 'Cart, discounts and payment. '.repeat(10).trim(), component_id: component?.id });
  await suite({ name: SUITE_B_NAME, description: 'Long description of what this suite covers. '.repeat(22).slice(0, 1000).trim() });
  await suite({ name: SUITE_C });
  const step = (i, long) => ({ action: long ? `Step ${i} ${'unbrokenaction'.repeat(8)} with text that goes on and on to fill the box` : `Action ${i}`,
    expected: long ? `Expected ${i} ${'unbrokenexpectation'.repeat(6)} and a longer sentence of text` : `Expected ${i}` });
  const long = await must(await fetch(`${org}/test-suites/${a.id}/cases`, json({
    title: LONG_TITLE, preconditions: 'A shipper with parcels in the cart. '.repeat(10).trim(), case_type: 'edge', priority: 'p1',
    steps: Array.from({ length: 50 }, (_, i) => step(i + 1, i % 5 === 0)),
    tags: ['t'.repeat(30), ...Array.from({ length: 19 }, (_, i) => `tag-${i + 1}`)] })), 'create the long case');
  TEST_FIX.caseKey = long.key;
  await must(await fetch(`${org}/test-suites/${a.id}/cases/bulk`, json({ cases: Array.from({ length: 29 }, (_, i) => ({
    title: `Layout fixture case number ${i + 1}`, steps: [step(1, false), step(2, false)], tags: ['discounts', 'layout'], case_type: ['positive', 'negative', 'edge'][i % 3],
    priority: ['p1', 'p2', 'p3', 'p4'][i % 4] })) })), 'create the bulk cases');
}
// Test run fixtures (I-07): a run in progress and a completed run with a 120 character name, both from the 31 case suite (the first case
// has 50 steps). A run cannot be deleted in v1 (BL-027), so the two runs are created once and found again by name on later runs;
// their cases are snapshots, so deleting the fixture suite afterwards does not touch them.
const RUN_A = 'Layout run in progress';
const RUN_B = `Layout completed run ${'with a very long name that must wrap or truncate '.repeat(3)}`.slice(0, 120).trim();
const RUN_FIX = { key: '', id: '', resultId: '', doneKey: '' };
async function ensureRunFixture() {
  const { h, org } = await bugApi();
  const projects = await must(await fetch(`${org}/projects?include_archived=true&page_size=100`, { headers: h }), 'list projects');
  const project = projects.items.find((p) => p.key === BUG_PROJECT.key);
  const suites = await must(await fetch(`${org}/test-suites?project_id=${project.id}&page_size=100`, { headers: h }), 'list suites');
  const suite = suites.items.find((s) => s.name === SUITE_A);
  const envs = await must(await fetch(`${org}/projects/${project.id}/environments`, { headers: h }), 'list environments');
  const post = (path, body, method = 'POST') => fetch(`${org}${path}`, { method, headers: h, body: JSON.stringify(body) });
  const existing = await must(await fetch(`${org}/test-runs?page_size=100`, { headers: h }), 'list runs');
  const start = async (name) => {
    const found = existing.items.find((r) => r.name === name);
    if (found) return must(await fetch(`${org}/test-runs/${found.id}`, { headers: h }), 'get run');
    const created = await must(await post('/test-runs', { project_id: project.id, name, environment_id: envs[0].id, suite_ids: [suite.id] }), `start ${name}`);
    existing.items.push(created); // a second call for the same name finds this run: on a fresh database it used to start another, untouched one
    return created;
  };
  const a = await start(RUN_A);
  if (a.status === 'in_progress' && a.counts.untested === a.total) {
    const set = async (i, body) => must(await post(`/test-runs/${a.id}/results/${a.results[i].id}`, body, 'PATCH'), 'set result');
    await set(0, { result: 'fail', failed_step_index: 2, actual_result: `Total went up by 4.20 ${'and the discount code disappeared '.repeat(8)}`.trim() });
    await set(1, { result: 'pass', note: 'Fine' }); await set(2, { result: 'blocked' }); await set(3, { result: 'skipped' });
    for (let i = 4; i < 12; i++) await set(i, { result: 'pass' });
  }
  const shown = await start(RUN_A);
  RUN_FIX.key = shown.key; RUN_FIX.id = shown.id; RUN_FIX.resultId = shown.results[0].id;
  const b = await start(RUN_B);
  if (b.status === 'in_progress') {
    for (let i = 0; i < 6; i++) await must(await post(`/test-runs/${b.id}/results/${b.results[i].id}`, { result: i % 3 === 2 ? 'fail' : 'pass' }, 'PATCH'), 'set result');
    await must(await post(`/test-runs/${b.id}`, { status: 'completed' }, 'PATCH'), 'complete the run');
  }
  RUN_FIX.doneKey = b.key;
}
// Release fixtures (I-08): a planned release with a 60 character name and a 1000 character description that holds every fixture bug and
// the fixture run (it is deleted again at the end, unlinking them), and a released release created once (a released release cannot be
// deleted in v1, so it is found again by name on later runs).
const REL_PLANNED = 'Layout planned release with a very long version name 2026.11.24'.slice(0, 60).trim();
const REL_DONE = 'Layout released release';
const REL_FIX = { id: '', doneId: '' };
async function ensureReleaseFixture() {
  await removeReleaseFixture(); // one left by a killed run would make the name taken
  const { h, org } = await bugApi();
  const projects = await must(await fetch(`${org}/projects?include_archived=true&page_size=100`, { headers: h }), 'list projects');
  const project = projects.items.find((p) => p.key === BUG_PROJECT.key);
  const post = (path, body, method = 'POST') => fetch(`${org}${path}`, { method, headers: h, body: JSON.stringify(body) });
  const planned = await must(await post('/releases', { project_id: project.id, name: REL_PLANNED, target_date: '2026-11-24',
    description: 'What ships in this release and why it matters to the people waiting for it. '.repeat(13).slice(0, 1000).trim() }), 'plan the release');
  REL_FIX.id = planned.id;
  const bugs = await must(await fetch(`${org}/bugs?project_id=${project.id}&page_size=100`, { headers: h }), 'list bugs');
  await must(await post(`/releases/${planned.id}/bugs`, { bug_ids: bugs.items.map((b) => b.id) }), 'link the bugs');
  await must(await post(`/releases/${planned.id}/runs`, { run_ids: [RUN_FIX.id] }), 'link the run');
  const all = await must(await fetch(`${org}/releases?project_id=${project.id}&page_size=100`, { headers: h }), 'list releases');
  const done = all.items.find((r) => r.name === REL_DONE)
    ?? await must(await post('/releases', { project_id: project.id, name: REL_DONE, target_date: '2026-10-01', description: 'Shipped.' }), 'plan the released release');
  if (done.status !== 'released') await must(await post(`/releases/${done.id}`, { status: 'released' }, 'PATCH'), 'release it');
  REL_FIX.doneId = done.id;
}
async function removeReleaseFixture() {
  const { h, org } = await bugApi();
  const all = await must(await fetch(`${org}/releases?page_size=100`, { headers: h }), 'list releases');
  for (const r of all.items.filter((x) => x.name === REL_PLANNED)) await fetch(`${org}/releases/${r.id}`, { method: 'DELETE', headers: h });
}
async function removeBugFixture() {
  const { h, org, project } = await clearBugFixture();
  if (project) await fetch(`${org}/projects/${project.id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ archived: true }) });
}

// Reset password fixture (I-23): a person who belongs to the Lumen workspace only, registered and invited through the API, so the
// Members row can offer Reset password and the reset page has a real link (the token lives in memory only, never printed). The
// membership is removed again at the end; the user record stays, as in any registration.
const RESET_EMAIL = 'layout-i23@qapilot.test';
const RESET_FIX = { token: '', membershipId: '' };
async function ensureResetFixture() {
  const { h, org } = await bugApi();
  const asJson = (headers, body) => ({ method: 'POST', headers, body: JSON.stringify(body) });
  const plain = { 'Content-Type': 'application/json' };
  let reg = await fetch(`${API}/api/v1/auth/register`, asJson(plain, { full_name: 'Layout I23 Person', email: RESET_EMAIL, password: PW }));
  if (reg.status === 409) reg = await fetch(`${API}/api/v1/auth/login`, asJson(plain, { email: RESET_EMAIL, password: PW }));
  const user = await must(reg, 'register or sign in the reset fixture person');
  const members = await must(await fetch(`${org}/members?q=layout-i23&page_size=100`, { headers: h }), 'list members');
  if (!members.items.some((m) => m.user.email === RESET_EMAIL)) {
    const inv = await must(await fetch(`${org}/invitations`, asJson(h, { email: RESET_EMAIL, role: 'viewer' })), 'invite the reset fixture person');
    await must(await fetch(`${API}/api/v1/invitations/accept`, asJson({ ...plain, Authorization: `Bearer ${user.access_token}` }, { token: inv.invite_url.split('#').pop() })), 'accept the invitation');
  }
  const found = (await must(await fetch(`${org}/members?q=layout-i23&page_size=100`, { headers: h }), 'list members')).items.find((m) => m.user.email === RESET_EMAIL);
  RESET_FIX.membershipId = found.membership_id;
  await freshResetToken();
}
// A newer link replaces the older one, and the Members dialog below creates one at every width, so each width starts with a new link
async function freshResetToken() {
  const { h, org } = await bugApi();
  const link = await must(await fetch(`${org}/members/${RESET_FIX.membershipId}/password-reset`, { method: 'POST', headers: h }), 'create the reset link');
  RESET_FIX.token = link.reset_url.split('#').pop();
}
async function removeResetFixture() {
  const { h, org } = await bugApi();
  const members = await must(await fetch(`${org}/members?q=layout-i23&page_size=100`, { headers: h }), 'list members');
  for (const m of members.items.filter((x) => x.user.email === RESET_EMAIL)) await fetch(`${org}/members/${m.membership_id}`, { method: 'DELETE', headers: h });
  // Removing the membership does not end the person's reset links: revoke them so none stays live after the run
  const { revoked } = revokeResetLinks([RESET_EMAIL]);
  console.log(`reset fixture: revoked ${revoked} live reset link(s); none is left`);
}

// Sign out through the user menu and sign in again as another Lumen person
async function signInAs(page, email) {
  step = `sign out to sign in as ${email}`;
  await page.click('.user-btn');
  await page.click('.menu >> text=Sign out');
  await page.waitForURL((u) => u.pathname === '/login');
  await page.waitForLoadState('networkidle');
  await fillStable(page, '#l-email', email);
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
}

// The in page audit lives in lib/layout-audit.mjs so the negative tests run the same code on a fixture page
// Fill a field and confirm the value stuck. Typed text that disappears (for example a page that mounts twice
// after a navigation) is a real bug, so every retry is recorded as a problem; the retry only lets the run go on.
const fillRetries = [];
async function fillStable(page, selector, value) {
  for (let i = 0; i < 3; i++) {
    await page.fill(selector, value);
    await page.waitForTimeout(200);
    if (await page.inputValue(selector) === value) return;
    fillRetries.push(`typed text in ${selector} was wiped at step "${step}" (attempt ${i + 1}); the form was replaced after it was filled`);
  }
  throw new Error(`could not keep a value in ${selector}`);
}

let step = 'start';
const problems = new Map();
const note = (vp, where, list) => list.forEach((p) => {
  const key = `${where}: ${p}`;
  if (!problems.has(key)) problems.set(key, []);
  problems.get(key).push(vp.label);
});

// next dev compiles a route on first visit and may abort or reload that navigation once; retry it
async function go(page, path) {
  for (let i = 0; i < 3; i++) {
    try { await page.goto(`${BASE}${path}`); await page.waitForLoadState('networkidle'); return; }
    catch (e) { if (i === 2) throw e; await page.waitForTimeout(1500); }
  }
}

try {
  await ensureLongFixture();
  await ensureLabelFixture();
  await ensureBugFixture();
  await ensureTestFixture();
  await ensureRunFixture();
  await ensureReleaseFixture();
  await ensureResetFixture();
} catch (e) { // a fixture that was half created is removed before the run stops
  console.log(`FAIL: could not create the fixtures: ${String(e.message || e).split(/\r?\n/)[0]}`);
  await removeReleaseFixture().catch(() => {});
  await removeResetFixture().catch(() => {});
  await removeBugFixture().catch(() => {});
  await removeLabelFixture().catch(() => {});
  await removeInviteFixture().catch(() => {});
  process.exit(1);
}
// Light on memory (CLAUDE.md, Part 3): one page at a time (never more than 2), and the browser is closed and started again
// after every batch of widths (default 3, change with --batch), so a long run never holds one big browser process.
const BATCH = Math.max(1, Number(arg('--batch', '3')));
let cleaned = false;
async function cleanupAll() { // runs once, at the end and also when the run stops on an error or Ctrl+C
  if (cleaned) return;
  cleaned = true;
  await removeReleaseFixture().catch((e) => console.log(`note: could not remove the release fixture: ${e.message}`));
  await removeResetFixture().catch((e) => console.log(`note: could not remove the reset fixture member: ${e.message}`));
  await removeBugFixture().catch((e) => console.log(`note: could not remove the bug fixture: ${e.message}`));
  await removeLabelFixture().catch((e) => console.log(`note: could not remove the label fixture: ${e.message}`));
  await removeInviteFixture().catch((e) => console.log(`note: could not revoke the invitation fixture: ${e.message}`));
  if (THEME || DENSITY) await setAdminAppearance({ theme: null, density: 'comfortable' }).catch((e) => console.log(`note: could not restore the appearance choice: ${e.message}`));
}
async function setAdminAppearance(changes) {
  const login = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'amara@lumenfreight.test', password: PW }) });
  if (!login.ok) throw new Error(`appearance sign in failed with ${login.status}`);
  const { access_token: token } = await login.json();
  const res = await fetch(`${API}/api/v1/auth/me/preferences`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(changes) });
  if (!res.ok) throw new Error(`appearance save failed with ${res.status}`);
}
process.on('uncaughtException', async (e) => { console.log(`FAIL: ${String(e.message || e).split(/\r?\n/)[0]}`); await cleanupAll(); process.exit(1); });
process.on('SIGINT', async () => { await cleanupAll(); process.exit(130); });
if (THEME || DENSITY) await setAdminAppearance({ ...(THEME ? { theme: THEME } : {}), ...(DENSITY ? { density: DENSITY } : {}) });
let browser = await chromium.launch();
{ // warm up every route once so first compiles do not disturb the checks
  const warm = await browser.newPage();
  for (const path of ['/login', '/register', '/invite#not-a-real-token-000', '/forgot-password', '/reset-password', '/onboarding/org', '/o/lumen/dashboard',
    '/o/lumen/projects', '/o/lumen/members', '/o/lumen/settings', '/o/lumen/bugs', '/o/lumen/bugs/new', `/o/lumen/bugs/${BUG_FIX.key}`,
    '/o/lumen/tests', '/o/lumen/tests/cases/new', `/o/lumen/tests/cases/${TEST_FIX.caseKey}`, '/o/lumen/board',
    '/o/lumen/runs', `/o/lumen/runs/${RUN_FIX.key}`, '/o/lumen/releases', `/o/lumen/releases/${REL_FIX.id}`,
    '/o/lumen/this-page-does-not-exist']) {
    await go(warm, path).catch(() => {});
  }
  await warm.close();
}
await browser.close();
browser = undefined;
let screens = 0;
let scrollChecked = 0, scrollSkipped = 0;
let started = 0;
for (const vp of VIEWPORTS.filter(wanted)) {
  if (started % BATCH === 0) { if (browser) await browser.close(); browser = await chromium.launch(); }
  started++;
  const touch = vp.width <= TOUCH_MAX;
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.scale, reducedMotion: 'reduce', colorScheme: MODE });
  const page = await ctx.newPage();
  page.setDefaultTimeout(120_000);
  if (process.env.QA_LAYOUT_INJECT_WIPE === '1') {
    // Negative test hook only: wipe the sign in email once after it is typed, like a page that mounts twice
    await page.addInitScript(() => {
      document.addEventListener('input', (e) => {
        const t = e.target;
        if (t && t.id === 'l-email' && !window.__qaWiped) { window.__qaWiped = true; setTimeout(() => { t.value = ''; }, 50); }
      }, true);
    });
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (TRACE) page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log(`  [${vp.label}] navigated ${f.url()}`); });
  const check = async (where, opts = {}) => {
    await page.evaluate(() => document.fonts.ready);
    if (opts.popup === '.menu') {
      // Radix places the menu a frame after it mounts; measure once it has left its initial position
      await page.waitForFunction(() => { const m = document.querySelector('.menu'); return !!m && m.getBoundingClientRect().top > 0; },
        null, { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(150);
    }
    const margin = opts.margin ?? POPUP_MARGIN;
    note(vp, where, await page.evaluate(audit, { checkTargets: touch, popupSelector: opts.popup ?? null, margin }));
    // BL-085, D-155: every sideways scroll box must fit its content where the design says it does not scroll (see lib/layout-audit.mjs)
    const boxes = await page.evaluate(scrollBoxes, { exceptions: SIDEWAYS_BY_DESIGN });
    scrollChecked += boxes.checked;
    scrollSkipped += boxes.skipped;
    note(vp, where, boxes.problems);
    screens++;
    if (SHOTS && opts.shot) await page.screenshot({ path: resolve(SHOTS, `${opts.shot}-${vp.label}.png`) });
  };

  try {
  // Signed out screens
  await freshResetToken();
  for (const [path, shot] of [['/login', 'login'], ['/register', null], ['/invite#not-a-real-token-000', null],
    ['/forgot-password', 'forgot-password'], ['/reset-password', 'reset-password-invalid'],
    [`/reset-password#${RESET_FIX.token}`, 'reset-password']]) {
    await go(page, path);
    await page.waitForSelector('.auth-card h2');
    if (path.startsWith('/reset-password#')) await page.waitForSelector('#rp-new'); // the preview answered: the form is showing
    await check(path.replace(RESET_FIX.token, '[token]'), { shot }); // the token is never printed
  }
  // The reset form with an error on every field (a weak password and two that differ)
  await go(page, `/reset-password#${RESET_FIX.token}`);
  await page.waitForSelector('#rp-new');
  await fillStable(page, '#rp-new', 'short1');
  await fillStable(page, '#rp-confirm', 'other1');
  await page.click('button:has-text("Set password")');
  await page.waitForSelector('.auth-card .err');
  await check('/reset-password (errors)', { shot: 'reset-password-error' });

  // Sign in as the Org Admin (most navigation and controls)
  await go(page, '/login');
  await page.waitForSelector('#l-email');
  step = 'sign in as the Org Admin';
  await fillStable(page, '#l-email', 'amara@lumenfreight.test');
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
  await page.waitForSelector('h1');
  await check('/o/lumen/dashboard', { shot: 'dashboard' });

  // I-36: the Ask QA Pilot panel and the proposal card, every state (a popup flush with the right edge, the full screen below 1025 px)
  step = 'the Ask QA Pilot panel states';
  await askStates(page, BASE, (where, slug) => check(where, { popup: '#ai-drawer', shot: slug, margin: 0 }));
  // I-37: the AI home and Settings, AI, every state
  step = 'the AI home and AI settings states';
  await aiStates(page, BASE, async (where, slug, popup) => {
    await check(where, { shot: slug, ...(popup ? { popup } : {}) }); // check() also runs the general scroll box check (BL-085, D-155)
  });
  // a local run of the changed screens only (never a gate marker: layout-check.ps1 does not pass the flag)
  if (ASK_ONLY) { if (errors.length) note(vp, 'page errors', errors); await ctx.close(); continue; }
  await go(page, '/o/lumen/dashboard');
  await page.waitForSelector('h1');

  // Every popup: org switcher, user menu, mobile navigation drawer
  step = 'open the workspace menu';
  await page.click('.org-switch');
  await check('org switcher menu', { popup: '.menu', shot: 'org-menu' });
  await page.keyboard.press('Escape');
  step = 'open the user menu';
  await page.click('.user-btn');
  await check('user menu', { popup: '.menu', shot: 'user-menu' });
  await page.keyboard.press('Escape');
  // I-28: the notifications sheet (the bell slot of the top bar); it sits flush with the right edge like the drawer on the left
  step = 'open the notifications sheet';
  await page.click('button[data-slot="notifications"]');
  await page.waitForSelector('.sheet');
  await check('notifications sheet', { popup: '.sheet', shot: 'notifications-sheet', margin: 0 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sheet', { state: 'detached' });
  if (await page.isVisible('.menu-toggle')) {
    step = 'open the navigation drawer';
    await page.click('.menu-toggle');
    await page.waitForTimeout(300);
    // the drawer is meant to sit flush with the left edge: it must be inside the screen, no margin needed
    await check('navigation drawer', { popup: '.sidebar', shot: 'nav-drawer', margin: 0 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  for (const path of ['/o/lumen/projects', '/o/lumen/members', '/o/lumen/this-page-does-not-exist', '/onboarding/org']) {
    step = `open ${path}`;
    await go(page, path);
    await page.waitForSelector('h1, h2');
    await check(path);
  }

  // Settings, Labels tab (I-02): default table with a 40 character name, the New label dialog and its error state
  step = 'open settings';
  await go(page, '/o/lumen/settings/fields');
  await page.waitForSelector('table.t .label-chip');
  await check('/o/lumen/settings/fields (labels)', { shot: 'settings-labels' });
  step = 'open the New label dialog';
  await page.click('button:has-text("New label")');
  await page.waitForSelector('.modal');
  await check('new label dialog', { popup: '.modal', shot: 'label-dialog' });
  step = 'submit a name that already exists';
  await page.fill('#label-name', ' layout regression ');
  await page.click('.modal button:has-text("Add label")');
  await page.waitForSelector('.modal .err');
  await check('new label dialog with a duplicate name error', { popup: '.modal', shot: 'label-dialog-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  // The delete confirmation names how many bugs lose the label (the count is real since I-03): Regression is on one fixture bug
  step = 'open the delete label confirmation';
  await page.click('button[aria-label="Delete label Layout regression"]');
  await page.waitForSelector('.modal');
  await page.waitForSelector('#delete-label-count');
  await check('delete label confirmation', { popup: '.modal', shot: 'label-delete-confirm' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });

  // Members and roles (I-10): table, invite dialog (form, then link), remove confirmation, no results, pending invitations
  step = 'open members';
  await go(page, '/o/lumen/settings/members');
  await page.waitForSelector('table.t tbody tr');
  await page.waitForSelector('text=Pending invitations');
  await check('/o/lumen/settings/members (admin)', { shot: 'members' });
  step = 'open the Invite people dialog';
  await page.click('button:has-text("Invite people")');
  await page.waitForSelector('.modal');
  await check('invite dialog', { popup: '.modal', shot: 'members-invite-form' });
  step = 'create an invitation';
  await page.fill('#inv-email', INVITE_EMAIL);
  await page.click('.modal button:has-text("Create invite link")');
  await page.waitForSelector('#inv-link');
  // Mask the secret link in screenshots (the audit measures the same box; dots are as wide as characters in this field)
  await page.addStyleTag({ content: '#inv-link { -webkit-text-security: disc; }' });
  await check('invite dialog with the link', { popup: '.modal', shot: 'members-invite-link' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the remove confirmation';
  await page.click('table.t tbody button:has-text("Remove")');
  await page.waitForSelector('.modal');
  await check('remove member confirmation', { popup: '.modal', shot: 'members-remove' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'search with no results';
  await page.fill('#m-q', 'zzzz-no-such-person');
  await page.waitForSelector('text=No one matches your search or role filter.');
  await check('members: no results', { shot: 'members-no-results' });
  await page.fill('#m-q', '');

  // Reset password (I-23): the confirmation, the link dialog (the link is masked in the screenshot), and the refusal for a person in two workspaces
  step = 'open the Reset password confirmation';
  await fillStable(page, '#m-q', RESET_EMAIL);
  const resetRow = page.locator('table.t tbody tr', { hasText: RESET_EMAIL });
  await resetRow.waitFor();
  await check('members: the row with Reset password and Remove', { shot: 'members-reset-row' });
  await resetRow.locator('button[aria-label^="Reset password for"]').click();
  await page.waitForSelector('.modal');
  await check('reset password confirmation', { popup: '.modal', shot: 'members-reset-confirm' });
  step = 'create the reset link';
  await page.click('.modal button:has-text("Create reset link")');
  await page.waitForSelector('#reset-link');
  await page.addStyleTag({ content: '#reset-link { -webkit-text-security: disc; }' }); // the link is a secret: never in a screenshot
  await check('reset password link dialog', { popup: '.modal', shot: 'members-reset-link' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the refusal for a person in two workspaces';
  await fillStable(page, '#m-q', 'priya@lumenfreight.test');
  const sharedRow = page.locator('table.t tbody tr', { hasText: 'priya@lumenfreight.test' });
  await sharedRow.waitFor();
  await sharedRow.locator('button[aria-label^="Reset password for"]').click();
  await page.waitForSelector('.modal');
  await page.click('.modal button:has-text("Create reset link")');
  await page.waitForSelector('.modal .banner.error');
  await check('reset password refused for a person in two workspaces', { popup: '.modal', shot: 'members-reset-refused' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  await page.fill('#m-q', '');

  // Members lifecycle (I-41): the deactivate confirmation, the transfer dialog (no target, with a target, wrong password), a deactivated
  // row, the filter, and the deactivated person's own screen. The reset fixture person is deactivated and promoted in turn and put back.
  step = 'members lifecycle states';
  const callAsAdmin = async (method, path, body) => {
    const { h, org } = await bugApi();
    const res = await fetch(`${org}${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    let json = null;
    try { json = await res.json(); } catch { /* 204 */ }
    return { status: res.status, json };
  };
  await membersStates(page, BASE, (name, opts) => check(name, opts ?? {}), {
    call: callAsAdmin, person: { email: RESET_EMAIL, membershipId: RESET_FIX.membershipId },
    asPerson: async () => {
      await signInAs(page, RESET_EMAIL);
      return {
        page,
        done: async () => {
          await page.click('main button:has-text("Sign out")');
          await page.waitForURL((u) => u.pathname === '/login');
          await page.waitForLoadState('networkidle');
          await fillStable(page, '#l-email', 'amara@lumenfreight.test');
          await fillStable(page, '#l-pass', PW);
          await page.click('button[type=submit]');
          await page.waitForURL('**/o/lumen/dashboard');
        },
      };
    },
  });

  // Bug list (I-03): the default list with the long text fixtures, More filters, saved views, and every state
  const bugsUrl = /\/api\/v1\/orgs\/[^/]+\/bugs\?/;
  const cors = { 'access-control-allow-origin': BASE, 'access-control-allow-credentials': 'true', 'access-control-expose-headers': 'X-Request-ID' };
  step = 'open the bug list';
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('table.t tbody tr');
  await check('/o/lumen/bugs (admin, long title, 8 labels, long component)', { shot: 'bugs' });
  step = 'open More filters and pick the fixture project and its long component';
  await page.click('button:has-text("More filters")');
  await page.selectOption('#f-p', { label: BUG_PROJECT.name });
  await page.waitForFunction((n) => [...document.querySelectorAll('#f-c option')].some((o) => o.textContent === n), LONG_COMPONENT);
  await page.selectOption('#f-c', { label: LONG_COMPONENT });
  await page.waitForSelector('table.t tbody tr');
  await check('bug list: More filters open, project and a long component chosen', { shot: 'bugs-more-filters' });
  step = 'clear the filters';
  await page.click('button:has-text("Clear filters")');
  await page.waitForSelector('table.t tbody tr');

  // Saved views: the long named view tab, the Save view dialog (form, then the name already taken), and the delete confirmation
  step = 'open the Save view dialog';
  await page.click('.views button:has-text("Save view")');
  await page.waitForSelector('.modal');
  await check('save view dialog', { popup: '.modal', shot: 'bugs-save-view' });
  await fillStable(page, '#view-name', VIEW_NAME);
  await page.click('.modal button:has-text("Save view")');
  await page.waitForSelector('.modal', { state: 'detached' });
  await page.waitForSelector(`.views button[aria-label="Delete view ${VIEW_NAME}"]`);
  step = 'save a view with a name that is taken';
  await page.click('.views button:has-text("Save view")');
  await page.waitForSelector('.modal');
  await fillStable(page, '#view-name', VIEW_NAME.toUpperCase());
  await page.click('.modal button:has-text("Save view")');
  await page.waitForSelector('.modal .err');
  await check('save view dialog with a name already taken', { popup: '.modal', shot: 'bugs-save-view-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'apply the long named view';
  await page.click(`.views button[title="${LONG_VIEW}"]`);
  await page.waitForSelector('table.t tbody tr');
  await check('bug list: the long named saved view applied', { shot: 'bugs-view-applied' });
  step = 'open the delete view confirmation';
  await page.click(`.views button[aria-label="Delete view ${VIEW_NAME}"]`);
  await page.waitForSelector('.modal');
  await check('delete view confirmation', { popup: '.modal', shot: 'bugs-delete-view' });
  await page.click('.modal button:has-text("Delete view")');
  await page.waitForSelector('.modal', { state: 'detached' });
  await page.waitForSelector(`.views button[aria-label="Delete view ${VIEW_NAME}"]`, { state: 'detached' });

  step = 'search with no results';
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('table.t tbody tr');
  await fillStable(page, '#f-q', 'zzzz-no-such-bug');
  await page.waitForSelector('text=No bugs match these filters');
  await check('bug list: no results', { shot: 'bugs-no-results' });

  step = 'show the Past SLA badge';
  await page.route(bugsUrl, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.items.slice(0, 2).forEach((b) => { b.sla_breached = true; }); // the API cannot backdate a bug, so the badge is shown by editing the response
    await route.fulfill({ response: res, json: body });
  });
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('.badge.sla');
  await check('bug list: Past SLA badge', { shot: 'bugs-sla' });
  await page.unroute(bugsUrl);

  step = 'show the loading state';
  await page.route(bugsUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/bugs`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Bugs")');
  await page.waitForSelector('.sk');
  await check('bug list: loading', { shot: 'bugs-loading' });
  await page.waitForSelector('table.t tbody tr');
  await page.unroute(bugsUrl);

  step = 'show the error state';
  await page.route(bugsUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i03' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('.state-box.error');
  await check('bug list: error', { shot: 'bugs-error' });
  await page.unroute(bugsUrl);

  // New bug (SCR-11): default, the error banner, and long text in every field
  step = 'open the New bug form';
  await go(page, '/o/lumen/bugs/new');
  await page.waitForSelector('#n-title');
  await check('/o/lumen/bugs/new (admin)', { shot: 'bug-new' });
  step = 'save an empty bug form';
  await page.click('button:has-text("Save bug")');
  await page.waitForSelector('.banner.error');
  await check('new bug: error banner', { shot: 'bug-new-error' });
  step = 'fill the New bug form with long text';
  await page.selectOption('#n-proj', { label: BUG_PROJECT.name });
  await page.waitForFunction((n) => [...document.querySelectorAll('#n-comp option')].some((o) => o.textContent === n), LONG_COMPONENT);
  await page.selectOption('#n-comp', { label: LONG_COMPONENT });
  await fillStable(page, '#n-title', LONG_TITLE);
  await page.fill('#n-step-1', UNBROKEN_TITLE);
  await page.click('button:has-text("Add step")');
  await page.fill('#n-step-2', LONG_TITLE);
  await page.fill('#n-exp', UNBROKEN_TITLE);
  await page.fill('#n-act', LONG_TITLE.repeat(4));
  for (const b of await page.locator('#n-lab button').all()) await b.click();
  await page.waitForSelector('.dupes'); // the long title matches the fixture bug of the same title: a 200 character row in the warning (I-15)
  await check('new bug: long text, every label chosen, duplicate warning', { shot: 'bug-new-long' });

  // AI Bug Writer and Explain this log (I-15): drafting, the draft, the explained log and a suggestion that failed
  step = 'open the New bug form for the AI panel';
  await go(page, '/o/lumen/bugs/new');
  await page.waitForSelector('#n-title');
  await page.selectOption('#n-proj', { label: BUG_PROJECT.name });
  await page.waitForSelector('#n-env option:has-text("prod")', { state: 'attached' });
  await check('new bug: AI panel', { shot: 'bug-new-ai-idle' });
  await fillStable(page, '#w-notes', 'Checkout crashes when I press Pay in prod\n1. Open the cart\n2. Press Pay');
  await fillStable(page, '#w-log', `PricingError: discount context lost on cart rebuild ${'and the carrier reference was dropped '.repeat(6)}\n  at rebuildCart (pricing.ts:214)`);
  step = 'draft with the AI Bug Writer';
  const writerUrl = /\/api\/v1\/orgs\/[^/]+\/ai\/bug-writer$/;
  await page.route(writerUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.click('button:has-text("Write the report")');
  await page.waitForSelector('.thinking');
  await check('new bug: AI drafting', { shot: 'bug-new-ai-thinking' });
  await page.waitForSelector('.ai-panel .suggest');
  await page.unroute(writerUrl);
  await check('new bug: AI draft in the form', { shot: 'bug-new-ai' });
  step = 'explain the log';
  // the draft's own "What it looked at" disclosure comes first in the page, so name the log disclosure
  const logDetails = 'details:has(> summary:text-is("Explain this log"))';
  await page.click(`${logDetails} > summary`);
  await page.click(`${logDetails} button:has-text("Explain this log")`);
  await page.waitForSelector(`${logDetails} .suggest`);
  await check('new bug: AI draft and an explained log', { shot: 'bug-new-ai-explained' });
  step = 'show a suggestion that failed';
  await go(page, '/o/lumen/bugs/new');
  await page.waitForSelector('#n-title');
  await page.selectOption('#n-proj', { label: BUG_PROJECT.name });
  const aiCors = { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'POST,OPTIONS' };
  await page.route(writerUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: aiCors })
    : route.fulfill({ status: 200, contentType: 'application/json', headers: aiCors, body: JSON.stringify({
      title: 'x', description: '', steps_to_reproduce: [], expected_result: '', actual_result: '', environment: null, environment_id: null, component: null,
      component_id: null, suggested_severity: 'medium', missing_information: [], fallback: true, usage_id: '00000000-0000-4000-8000-000000000000' }) }));
  await fillStable(page, '#w-notes', 'Something odd happens');
  await page.click('button:has-text("Write the report")');
  await page.waitForSelector('text=AI could not produce a suggestion');
  await check('new bug: AI could not produce a suggestion', { shot: 'bug-new-ai-failed' });
  await page.unroute(writerUrl);

  // Test suites (SCR-12) and the case editor (SCR-13), I-06: default with the long fixtures, the pager, dialogs, every state
  const suitesUrl = /\/api\/v1\/orgs\/[^/]+\/test-suites\?/;
  const caseUrl = /\/api\/v1\/orgs\/[^/]+\/test-cases\//;
  step = 'open the test suites';
  await go(page, '/o/lumen/tests');
  await page.waitForSelector('.suite-list a');
  await page.click(`.suite-list a:has-text("${SUITE_A}")`);
  await page.waitForSelector('table.t tbody tr');
  await page.waitForSelector('.pager');
  await check('/o/lumen/tests (admin, 30 cases, a long case)', { shot: 'tests' });
  step = 'open the New suite dialog and a name that is taken';
  await page.click('button:has-text("New suite")');
  await page.waitForSelector('.modal');
  await check('new suite dialog', { popup: '.modal', shot: 'tests-new-suite' });
  await fillStable(page, '#suite-name', SUITE_A.toUpperCase());
  await page.selectOption('#suite-project', { label: BUG_PROJECT.name });
  await page.click('.modal button:has-text("Create suite")');
  await page.waitForSelector('.modal .err');
  await check('new suite dialog with a name already taken', { popup: '.modal', shot: 'tests-new-suite-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the Edit suite dialog';
  await page.click('button:has-text("Edit suite")');
  await page.waitForSelector('.modal');
  await check('edit suite dialog', { popup: '.modal', shot: 'tests-edit-suite' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the delete suite confirmation';
  await page.click('button[aria-label^="Delete suite"]');
  await page.waitForSelector('#delete-suite-count');
  await check('delete suite confirmation', { popup: '.modal', shot: 'tests-delete-suite' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the suite with the long name and the empty suite';
  await page.click(`.suite-list a:has-text("${SUITE_B_NAME.slice(0, 30)}")`);
  await page.waitForSelector('text=No cases in this suite yet');
  await check('tests: suite with an 80 character name and a long description, no cases', { shot: 'tests-long-suite' });
  await page.click(`.suite-list a:has-text("${SUITE_C}")`);
  await page.waitForSelector('text=No cases in this suite yet');
  await check('tests: empty suite', { shot: 'tests-empty-suite' });

  step = 'show the suites no results, loading and error states';
  await page.route(suitesUrl, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { items: [], page: 1, page_size: 100, total: 0 } });
  });
  await go(page, '/o/lumen/tests');
  await page.waitForSelector('text=No test suites yet');
  await check('tests: no suites at all', { shot: 'tests-empty' });
  await page.unroute(suitesUrl);
  await page.route(suitesUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/tests`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Test suites")');
  await page.waitForSelector('.sk');
  await check('tests: loading', { shot: 'tests-loading' });
  await page.waitForSelector('.suite-list a');
  await page.unroute(suitesUrl);
  await page.route(suitesUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i06' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/tests');
  await page.waitForSelector('.state-box.error');
  await check('tests: error', { shot: 'tests-error' });
  await page.unroute(suitesUrl);

  step = 'open the case editor with the long case';
  await go(page, `/o/lumen/tests/cases/${TEST_FIX.caseKey}`);
  await page.waitForSelector('#c-title');
  await page.waitForSelector('textarea[aria-label="Step 50 action"]');
  await check('case editor (admin, 200 character title, 50 steps, 20 tags)', { shot: 'case-editor' });
  step = 'open the delete case confirmation';
  await page.click('button[aria-label^="Delete case"]');
  await page.waitForSelector('.modal');
  await check('delete case confirmation', { popup: '.modal', shot: 'case-delete' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'show the case editor loading, error and not found states';
  await page.route(caseUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/tests/cases/${TEST_FIX.caseKey}`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Test case")');
  await page.waitForSelector('[role=status] .sk');
  await check('case editor: loading', { shot: 'case-loading' });
  await page.waitForSelector('#c-title');
  await page.unroute(caseUrl);
  await page.route(caseUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i06' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, `/o/lumen/tests/cases/${TEST_FIX.caseKey}`);
  await page.waitForSelector('.state-box.error');
  await check('case editor: error', { shot: 'case-error' });
  await page.unroute(caseUrl);
  await go(page, '/o/lumen/tests/cases/TC-999999');
  await page.waitForSelector('text=This test case does not exist');
  await check('case editor: not found', { shot: 'case-not-found' });
  step = 'open the New test case form and save it empty';
  await go(page, '/o/lumen/tests/cases/new');
  await page.waitForSelector('#c-title');
  await check('/o/lumen/tests/cases/new (admin)', { shot: 'case-new' });
  await page.click('button:has-text("Save case")');
  await page.waitForSelector('.banner.error');
  await check('new case: error banner', { shot: 'case-new-error' });
  // Test Case Generator (I-17): the empty panel, a story that is too short, thinking, the pick list, the choice added and a failed answer
  step = 'use the test case generator';
  await check('case editor: generator panel', { shot: 'case-generator' });
  await page.getByRole('button', { name: 'Generate cases' }).click();
  await page.waitForSelector('#g-story-e');
  await check('case editor: generator story too short', { shot: 'case-generator-short' });
  await page.fill('#g-story', `As a shipper I want my discount to stay applied when I change the delivery address, ${'Averyveryverylongunbrokenword'.repeat(8)} so the price I saw is the price I pay.`);
  const genUrl = /\/api\/v1\/orgs\/[^/]+\/ai\/test-cases$/;
  await page.route(genUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.getByRole('button', { name: 'Generate cases' }).click();
  await page.waitForSelector('.ai-panel .thinking');
  await check('case editor: generator thinking', { shot: 'case-generator-thinking' });
  await page.waitForSelector('.ai-panel .gen-case');
  await page.unroute(genUrl);
  await check('case editor: generator pick list', { shot: 'case-generator-picks' });
  await page.locator('.ai-panel .gen-case input').first().uncheck();
  await check('case editor: generator one case unticked', { shot: 'case-generator-unticked' });
  step = 'show a generator answer that failed';
  const genCors = { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'POST,OPTIONS' };
  await page.route(genUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: genCors })
    : route.fulfill({ status: 200, contentType: 'application/json', headers: genCors, body: JSON.stringify({
      cases: [], coverage_notes: '', fallback: true, usage_id: '00000000-0000-4000-8000-000000000000' }) }));
  await page.getByRole('button', { name: 'Generate again' }).click();
  await page.waitForSelector('.ai-panel p[role="status"]');
  await check('case editor: generator failed', { shot: 'case-generator-failed' });
  await page.unroute(genUrl);

  // Settings (I-11): Organization, Audit log and My profile as the Org Admin, with their error, loading and empty states
  // Settings shell (I-39, SCR-26, SCR-27, SCR-35): the index, General with its states, Plan and usage, the old tab address
  step = 'open the Settings index';
  await go(page, '/o/lumen/settings');
  await page.waitForSelector('.set-shell.set-index .set-nav a');
  await check('/o/lumen/settings (index, list)', { shot: 'settings-shell' });
  step = 'open a detail screen at 390 px (list, then detail)';
  await go(page, '/o/lumen/settings/general');
  await page.waitForSelector('#g-name');
  await check('/o/lumen/settings/general (default)', { shot: 'settings-general' });
  step = 'change the date format (dirty)';
  await page.selectOption('#g-df', 'iso');
  await page.waitForSelector('.set-save[data-state="dirty"]');
  await check('settings general: unsaved changes', { shot: 'settings-general-dirty' });
  step = 'pick a logo that is refused (SVG)';
  await page.setInputFiles('#g-logo-file', { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') });
  await page.waitForSelector('.set-logo .err');
  await check('settings general: logo refused', { shot: 'settings-general-logo-error' });
  step = 'pick a logo that is accepted';
  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('#g-logo-file', { name: 'lumen-logo-2026.png', mimeType: 'image/png', buffer: tinyPng });
  await page.waitForSelector('text=new, not saved yet');
  await check('settings general: logo picked', { shot: 'settings-general-logo-picked' });
  step = 'submit a name that is too short';
  await page.fill('#g-name', 'x');
  await page.click('button:has-text("Save changes")');
  await page.waitForSelector('#g-name-e');
  await check('settings general: workspace name error', { shot: 'settings-general-invalid' });
  step = 'show the General loading and error states';
  const orgUrl = /\/api\/v1\/orgs\/[0-9a-f-]{36}$/;
  await page.route(orgUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/settings/general`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .sk');
  await check('settings general: loading', { shot: 'settings-general-loading' });
  await page.waitForSelector('#g-name');
  await page.unroute(orgUrl);
  await page.route(orgUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i39' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await page.goto(`${BASE}/o/lumen/settings/general`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .state-box.error');
  await check('settings general: error', { shot: 'settings-general-error' });
  await page.unroute(orgUrl);

  step = 'open Plan and usage';
  await go(page, '/o/lumen/settings/plan');
  await page.waitForSelector('[data-stat="storage"]');
  await check('/o/lumen/settings/plan (default)', { shot: 'settings-plan' });
  step = 'show the Plan loading and error states';
  const planUrl = /\/api\/v1\/orgs\/[^/]+\/plan$/;
  await page.route(planUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/settings/plan`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .sk');
  await check('settings plan: loading', { shot: 'settings-plan-loading' });
  await page.waitForSelector('[data-stat="storage"]');
  await page.unroute(planUrl);
  await page.route(planUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i39b' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await page.goto(`${BASE}/o/lumen/settings/plan`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .state-box.error');
  await check('settings plan: error', { shot: 'settings-plan-error' });
  await page.unroute(planUrl);

  // Roles (I-40, SCR-31, SCR-32): the lists and the compare grid, the editor (new, name error, built in), the delete dialog, loading, error
  step = 'open Roles';
  await go(page, '/o/lumen/settings/roles');
  await page.waitForSelector('.set-rolelist li[data-role]');
  await check('/o/lumen/settings/roles (default)', { shot: 'settings-roles' });
  step = 'open the role editor (new role)';
  await page.getByRole('button', { name: 'New role' }).first().click();
  await page.waitForSelector('.modal.wide #re-name');
  await check('role editor: new role', { popup: '.modal', shot: 'settings-role-editor', margin: 0 });
  step = 'start from Developer and submit a name that is too short';
  await page.selectOption('#re-from', { label: 'Developer' });
  await page.fill('#re-name', 'x');
  await page.click('button:has-text("Save role")');
  await page.waitForSelector('#re-name-e');
  await check('role editor: name error, copied from Developer', { popup: '.modal', shot: 'settings-role-editor-error', margin: 0 });
  await page.keyboard.press('Escape');
  step = 'open a built in role (read only)';
  await page.locator('.set-rolelist li[data-role] button:has-text("View")').first().click();
  await page.waitForSelector('.modal.wide');
  await check('role editor: built in role, read only', { popup: '.modal', shot: 'settings-role-view', margin: 0 });
  await page.keyboard.press('Escape');
  step = 'show the Roles loading and error states';
  const rolesUrl = /\/api\/v1\/orgs\/[^/]+\/roles$/;
  await page.route(rolesUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/settings/roles`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .sk');
  await check('settings roles: loading', { shot: 'settings-roles-loading' });
  await page.waitForSelector('.set-rolelist li[data-role]');
  await page.unroute(rolesUrl);
  await page.route(rolesUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i40' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await page.goto(`${BASE}/o/lumen/settings/roles`, { waitUntil: 'commit' });
  await page.waitForSelector('.set-detail .state-box.error');
  await check('settings roles: error', { shot: 'settings-roles-error' });
  await page.unroute(rolesUrl);

  step = 'open the Audit log area';
  const auditUrl = /\/api\/v1\/orgs\/[^/]+\/audit-events\?/;
  await go(page, '/o/lumen/settings/audit');
  await page.waitForSelector('table.t tbody tr');
  await check('settings: audit log', { shot: 'settings-audit' });
  step = 'filter the audit log to a range with no events';
  await page.fill('input[aria-label="From date"]', '2020-01-01');
  await page.fill('input[aria-label="To date"]', '2020-01-02');
  await page.waitForSelector('text=No events match these filters');
  await check('settings: audit log, no events match', { shot: 'settings-audit-empty' });
  step = 'enter an end date before the start date';
  await page.fill('input[aria-label="From date"]', '2020-02-01');
  await page.waitForSelector('text=The end date is before the start date');
  await check('settings: audit log, bad date range', { shot: 'settings-audit-range' });
  step = 'show the audit log loading and error states';
  await page.route(auditUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/settings/audit`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Audit log")');
  await page.waitForSelector('.sk');
  await check('settings: audit log loading', { shot: 'settings-audit-loading' });
  await page.waitForSelector('table.t tbody tr');
  await page.unroute(auditUrl);
  await page.route(auditUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i11' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/settings/audit');
  await page.waitForSelector('.state-box.error');
  await check('settings: audit log error', { shot: 'settings-audit-error' });
  await page.unroute(auditUrl);
  // I-45 (SCR-34): the filters at rest, in the address, nothing matching, the filter sheet (under 768 px), exporting and the cut notice
  step = 'audit log filter, export and cut states';
  await auditStates(page, BASE, (name, opts) => check(name, opts ?? {}));

  step = 'open My profile';
  await go(page, '/o/lumen/settings/profile');
  await page.waitForSelector('#p-name');
  await check('settings: my profile', { shot: 'settings-profile' });
  step = 'submit the empty password form';
  await page.click('button:has-text("Change password")');
  await page.waitForSelector('#p-cur-e');
  await check('settings: change password errors', { shot: 'settings-profile-errors' });
  step = 'submit a wrong current password';
  await page.fill('#p-cur', 'Not-my-password-1');
  await page.fill('#p-new', 'Another-pass-2027');
  await page.fill('#p-confirm', 'Another-pass-2027');
  await page.click('button:has-text("Change password")');
  await page.waitForSelector('text=That is not your current password.');
  await check('settings: wrong current password', { shot: 'settings-profile-wrong' });

  // Board (I-04): the nine columns with the long fixture titles, the Move to menu, empty, loading and error
  step = 'open the board';
  await go(page, '/o/lumen/board');
  await page.waitForSelector('article.card');
  await check('/o/lumen/board', { shot: 'board' });
  step = 'open the Move to menu on a card';
  await page.click('article.card button[aria-label^="Move"]');
  await page.waitForSelector('.menu');
  await check('board: Move to menu', { popup: '.menu', shot: 'board-move-menu' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.menu', { state: 'detached' });
  step = 'show the board loading, empty and error states';
  const boardUrl = /\/api\/v1\/orgs\/[^/]+\/bugs\/board/;
  await page.route(boardUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/board`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Board")');
  await page.waitForSelector('.sk');
  await check('board: loading', { shot: 'board-loading' });
  await page.waitForSelector('article.card');
  await page.unroute(boardUrl);
  await page.route(boardUrl, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    await route.fulfill({ response: res, json: { columns: body.columns.map((c) => ({ ...c, total: 0, items: [] })) } });
  });
  await go(page, '/o/lumen/board');
  await page.waitForSelector('text=The board is empty');
  await check('board: empty', { shot: 'board-empty' });
  await page.unroute(boardUrl);
  await page.route(boardUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i04' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/board');
  await page.waitForSelector('.state-box.error');
  await check('board: error', { shot: 'board-error' });
  await page.unroute(boardUrl);

  // Bug detail (I-05): the long fixture bug with its long text, 32 comments, 10 files with long names; every dialog and state
  const detailPath = `/o/lumen/bugs/${BUG_FIX.key}`;
  step = 'open the bug detail';
  await go(page, detailPath);
  await page.waitForSelector('.timeline li[data-comment-id]');
  await page.getByRole('button', { name: /^Download / }).first().waitFor();
  await check('bug detail', { shot: 'bug-detail' });
  // AI triage (I-16): thinking, the suggestion with its long reason, discarded, and a suggestion that failed
  step = 'ask the AI for a triage';
  const triageUrl = /\/api\/v1\/orgs\/[^/]+\/ai\/triage$/;
  await page.route(triageUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.getByRole('button', { name: 'Suggest triage' }).click();
  await page.waitForSelector('.ai-panel .thinking');
  await check('bug detail: AI triage thinking', { shot: 'bug-detail-triage-thinking' });
  await page.waitForSelector('.ai-panel .suggest');
  await page.unroute(triageUrl);
  await check('bug detail: AI triage suggestion', { shot: 'bug-detail-triage' });
  // The explanation (I-35, REQ-085): why, the confidence meter with its word, and what it looked at, closed and open
  step = 'open what the AI looked at';
  await page.waitForSelector('.ai-panel .ai-explain .ai-conf b');
  await page.locator('.ai-panel .ai-inputs summary').click();
  await check('bug detail: AI triage explanation, what it looked at open', { shot: 'bug-detail-triage-explained' });
  await page.locator('.ai-panel').getByRole('button', { name: 'Discard' }).click();
  await page.waitForSelector('.ai-panel :text("Discarded.")');
  await check('bug detail: AI triage discarded', { shot: 'bug-detail-triage-discarded' });
  step = 'show a triage that failed';
  const triageCors = { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'POST,OPTIONS' };
  await page.route(triageUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: triageCors })
    : route.fulfill({ status: 200, contentType: 'application/json', headers: triageCors, body: JSON.stringify({
      severity: null, priority: null, component: null, component_id: null, reason: 'The assistant could not suggest a triage.', confidence: 'low',
      why: 'The assistant could not give a suggestion, so nothing is explained.', inputs_used: ['bug_title'],
      fallback: true, usage_id: '00000000-0000-4000-8000-000000000000' }) }));
  await page.getByRole('button', { name: 'Suggest again' }).click();
  await page.waitForSelector('.ai-panel .suggest[role="status"]');
  await check('bug detail: AI triage failed', { shot: 'bug-detail-triage-failed' });
  await page.unroute(triageUrl);
  // The longest explanation the server can send: a 240 character why with an unbroken word and twenty inputs of 60 characters
  step = 'show the longest explanation';
  await page.route(triageUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: triageCors })
    : route.fulfill({ status: 200, contentType: 'application/json', headers: triageCors, body: JSON.stringify({
      severity: 'high', priority: 'p2', component: null, component_id: null, reason: 'A long explanation test.',
      why: `${'w'.repeat(118)} ${'x'.repeat(121)}`, inputs_used: Array.from({ length: 20 }, (_, i) => `field_${i}_`.padEnd(60, 'z')), confidence: 'high',
      fallback: false, usage_id: '00000000-0000-4000-8000-000000000000' }) }));
  await page.getByRole('button', { name: 'Suggest again' }).click();
  await page.waitForSelector('.ai-panel .ai-explain .ai-conf b');
  await page.locator('.ai-panel .ai-inputs summary').click();
  await check('bug detail: AI triage longest explanation', { shot: 'bug-detail-triage-explained-long' });
  await page.unroute(triageUrl);
  step = 'open the steps editor';
  await page.getByRole('button', { name: 'Edit steps to reproduce' }).click();
  await page.waitForSelector('#e-step-1');
  await page.getByRole('button', { name: 'Add step' }).click();
  await check('bug detail: editing the steps', { shot: 'bug-detail-edit-steps' });
  await page.getByRole('button', { name: 'Cancel' }).click();
  step = 'open the expected and actual editor with a text that is too long';
  await page.getByRole('button', { name: 'Edit expected and actual result' }).click();
  await page.waitForSelector('#e-exp');
  await page.fill('#e-exp', 'x'.repeat(5001));
  await page.waitForSelector('.err');
  await check('bug detail: editing expected and actual (too long)', { shot: 'bug-detail-edit-results' });
  await page.getByRole('button', { name: 'Cancel' }).click();
  step = 'open the delete bug dialog';
  await page.click('button[aria-label="Delete bug"]');
  await page.waitForSelector('.modal');
  await check('bug detail: delete bug dialog', { popup: '.modal', shot: 'bug-detail-delete' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the remove file dialog';
  await page.locator('button[aria-label^="Remove "]').first().click();
  await page.waitForSelector('.modal');
  await check('bug detail: remove file dialog', { popup: '.modal', shot: 'bug-detail-remove-file' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open the delete comment dialog';
  await page.locator('.timeline li[data-comment-id]').first().getByRole('button', { name: 'Delete' }).click();
  await page.waitForSelector('.modal');
  await check('bug detail: delete comment dialog', { popup: '.modal', shot: 'bug-detail-delete-comment' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'edit a comment';
  await page.locator('.timeline li[data-comment-id]').first().getByRole('button', { name: 'Edit' }).click();
  await page.waitForSelector('textarea[id^="c-edit-"]');
  await check('bug detail: editing a comment', { shot: 'bug-detail-edit-comment' });
  await page.getByRole('button', { name: 'Cancel' }).click();
  step = 'show older entries and the comments only tab';
  await page.getByRole('button', { name: 'Show older' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.timeline li[data-comment-id]').length > 25);
  await check('bug detail: older entries loaded', { shot: 'bug-detail-older' });
  await page.getByRole('tab', { name: /Comments only/ }).click();
  await check('bug detail: comments only', { shot: 'bug-detail-comments-only' });
  step = 'post an empty comment for its error';
  await page.getByRole('tab', { name: 'Comments and activity' }).click();
  await page.getByRole('button', { name: 'Post comment' }).click();
  await page.waitForSelector('text=Write something first.');
  await check('bug detail: comment error', { shot: 'bug-detail-comment-error' });
  step = 'show the bug detail loading, error and not found states';
  const bugUrl = /\/api\/v1\/orgs\/[^/]+\/bugs\/[A-Za-z]+-\d+$/;
  await page.route(bugUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}${detailPath}`, { waitUntil: 'commit' });
  await page.waitForSelector('.crumbs');
  await page.waitForSelector('.sk');
  await check('bug detail: loading', { shot: 'bug-detail-loading' });
  await page.waitForSelector('.timeline li[data-comment-id]');
  await page.unroute(bugUrl);
  await page.route(bugUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i05' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, detailPath);
  await page.waitForSelector('.state-box.error');
  await check('bug detail: error', { shot: 'bug-detail-error' });
  await page.unroute(bugUrl);
  await go(page, '/o/lumen/bugs/ZZZZ-999999');
  await page.waitForSelector('text=was not found');
  await check('bug detail: not found', { shot: 'bug-detail-not-found' });

  // Test runs (I-07): the list with its states, the New test run dialog, a run in progress (a 50 step failed case open), the Complete run
  // dialog, a completed run with a 120 character name, loading, error and not found, and the New bug form drafted from the failed step
  step = 'open the test runs list';
  await go(page, '/o/lumen/runs');
  await page.waitForSelector('table.t tbody tr');
  await check('/o/lumen/runs', { shot: 'runs' });
  step = 'open the New test run dialog';
  await page.getByRole('button', { name: 'New test run' }).first().click();
  await page.waitForSelector('.modal');
  await page.selectOption('#nr-p', { label: BUG_PROJECT.name });
  await check('runs: New test run dialog', { popup: '.modal', shot: 'run-dialog' });
  await page.getByRole('button', { name: /^Start run with/ }).click();
  await page.waitForSelector('.modal .err');
  await check('runs: New test run dialog errors', { popup: '.modal', shot: 'run-dialog-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'show the runs loading, empty and error states';
  const runsUrl = /\/api\/v1\/orgs\/[^/]+\/test-runs(\?|$)/;
  await page.route(runsUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/runs`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Test runs")');
  await page.waitForSelector('.sk');
  await check('runs: loading', { shot: 'runs-loading' });
  await page.waitForSelector('table.t tbody tr');
  await page.unroute(runsUrl);
  await page.route(runsUrl, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { items: [], page: 1, page_size: 25, total: 0 } });
  });
  await go(page, '/o/lumen/runs');
  await page.waitForSelector('text=No test runs yet');
  await check('runs: empty', { shot: 'runs-empty' });
  await page.unroute(runsUrl);
  await page.route(runsUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i07' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/runs');
  await page.waitForSelector('.state-box.error');
  await check('runs: error', { shot: 'runs-error' });
  await page.unroute(runsUrl);
  step = 'open a run in progress';
  const runPath = `/o/lumen/runs/${RUN_FIX.key}`;
  await go(page, runPath);
  await page.waitForSelector('.case-row .steps-t');
  await check('run (in progress)', { shot: 'run' });
  step = 'open the Complete run dialog';
  await page.getByRole('button', { name: 'Complete run' }).click();
  await page.waitForSelector('.modal');
  await check('run: Complete run dialog', { popup: '.modal', shot: 'run-complete-dialog' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'open a completed run';
  await go(page, `/o/lumen/runs/${RUN_FIX.doneKey}`);
  await page.waitForSelector('.case-row');
  await check('run (completed, long name)', { shot: 'run-completed' });
  step = 'show the run loading, error and not found states';
  const runOne = /\/api\/v1\/orgs\/[^/]+\/test-runs\/R-\d+$/;
  await page.route(runOne, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}${runPath}`, { waitUntil: 'commit' });
  await page.waitForSelector('.crumbs');
  await page.waitForSelector('.sk');
  await check('run: loading', { shot: 'run-loading' });
  await page.waitForSelector('.case-row');
  await page.unroute(runOne);
  await page.route(runOne, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i07' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, runPath);
  await page.waitForSelector('.state-box.error');
  await check('run: error', { shot: 'run-error' });
  await page.unroute(runOne);
  await go(page, '/o/lumen/runs/R-999999');
  await page.waitForSelector('text=was not found');
  await check('run: not found', { shot: 'run-not-found' });
  step = 'open the New bug form drafted from the failed step';
  await go(page, `/o/lumen/bugs/new?from_run=${RUN_FIX.id}&result=${RUN_FIX.resultId}`);
  await page.waitForSelector('text=Prefilled from a failed step of');
  await check('/o/lumen/bugs/new (from a failed step)', { shot: 'bug-new-from-run' });

  // Releases (I-08): the list and its states, the New release dialog, a planned release with every fixture bug and the fixture run linked
  // (long name and description), its dialogs, a released release, loading, error and not found
  step = 'open the releases list';
  await go(page, '/o/lumen/releases');
  await page.waitForSelector('table.t tbody tr');
  await check('/o/lumen/releases', { shot: 'releases' });
  step = 'open the New release dialog';
  await page.getByRole('button', { name: 'New release' }).first().click();
  await page.waitForSelector('.modal');
  await page.selectOption('#rl-p', { label: BUG_PROJECT.name });
  await page.getByRole('button', { name: 'Plan release' }).click();
  await page.waitForSelector('.modal .err');
  await check('releases: New release dialog errors', { popup: '.modal', shot: 'release-dialog-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'show the releases loading, empty and error states';
  const relUrl = /\/api\/v1\/orgs\/[^/]+\/releases(\?|$)/;
  await page.route(relUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/releases`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Releases")');
  await page.waitForSelector('.sk');
  await check('releases: loading', { shot: 'releases-loading' });
  await page.waitForSelector('table.t tbody tr');
  await page.unroute(relUrl);
  await page.route(relUrl, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { items: [], page: 1, page_size: 25, total: 0 } });
  });
  await go(page, '/o/lumen/releases');
  await page.waitForSelector('text=No releases planned');
  await check('releases: empty', { shot: 'releases-empty' });
  await page.unroute(relUrl);
  await page.route(relUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i08' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/releases');
  await page.waitForSelector('.state-box.error');
  await check('releases: error', { shot: 'releases-error' });
  await page.unroute(relUrl);
  step = 'open a release with bugs and a run linked';
  const relPath = `/o/lumen/releases/${REL_FIX.id}`;
  await go(page, relPath);
  await page.waitForSelector('.page-head h1 .badge');
  await page.waitForSelector('text=Linked test runs');
  await check('release (blocked, long text)', { shot: 'release' });
  for (const [name, selector, shot] of [['Link bugs', '.modal', 'release-link-bugs'], ['Link run', '.modal', 'release-link-run'],
    ['Edit release', '.modal', 'release-edit'], ['Mark released', '.modal', 'release-mark-released'], ['Delete release', '.modal', 'release-delete']]) {
    step = `open the ${name} dialog`;
    await page.getByRole('button', { name }).first().click();
    await page.waitForSelector(selector);
    await check(`release: ${name} dialog`, { popup: selector, shot });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });
  }
  // Release Readiness Summary (I-18): the panel, thinking, the suggestion, the edit field and a failed answer (nothing is published)
  step = 'use the release summary panel';
  await page.waitForSelector('.ai-panel button:has-text("Draft summary")');
  await check('release: summary panel', { shot: 'release-summary' });
  const sumUrl = /\/api\/v1\/orgs\/[^/]+\/ai\/release-summary$/;
  await page.route(sumUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.getByRole('button', { name: 'Draft summary' }).click();
  await page.waitForSelector('.ai-panel .thinking');
  await check('release: summary thinking', { shot: 'release-summary-thinking' });
  await page.waitForSelector('.ai-panel .suggest');
  await page.unroute(sumUrl);
  await check('release: summary suggestion', { shot: 'release-summary-suggestion' });
  await page.getByRole('button', { name: 'Edit', exact: true }).last().click();
  await page.waitForSelector('#rs-text');
  await check('release: summary edit', { shot: 'release-summary-edit' });
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.waitForSelector('.ai-panel button:has-text("Draft again")');
  await check('release: summary discarded', { shot: 'release-summary-discarded' });
  step = 'show a release summary that fell back to the template';
  const sumCors = { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'POST,OPTIONS' };
  await page.route(sumUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: sumCors })
    : route.fulfill({ status: 200, contentType: 'application/json', headers: sumCors, body: JSON.stringify({
      headline: `Do not ship yet: 1 open Critical bug ${'Averyveryverylongunbrokenword'.repeat(6)}`, summary: 'A long template summary. '.repeat(20),
      top_risks: ['WEB-1: A risk with a long title that has to wrap inside the panel on a narrow screen', 'No test runs linked'],
      recommendation: 'do_not_ship', readiness: 'blocked', fallback: true, usage_id: '00000000-0000-4000-8000-000000000000',
      // since I-35 every answer carries the explanation (a served fallback is always low, with the feature's fixed sentence)
      why: 'The model gave no usable answer, so this is the fixed summary of the release facts.', inputs_used: ['release_name', 'readiness_reasons'], confidence: 'low' }) }));
  await page.getByRole('button', { name: 'Draft again' }).click();
  await page.waitForSelector('.ai-panel .suggest p[role="status"]');
  await check('release: summary fallback', { shot: 'release-summary-fallback' });
  await page.unroute(sumUrl);
  step = 'open a released release';
  await go(page, `/o/lumen/releases/${REL_FIX.doneId}`);
  await page.waitForSelector('.page-head h1 .badge');
  await check('release (released)', { shot: 'release-released' });
  step = 'show the release loading, error and not found states';
  const relOne = /\/api\/v1\/orgs\/[^/]+\/releases\/[0-9a-f-]{36}$/;
  await page.route(relOne, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}${relPath}`, { waitUntil: 'commit' });
  await page.waitForSelector('.crumbs');
  await page.waitForSelector('.sk');
  await check('release: loading', { shot: 'release-loading' });
  await page.waitForSelector('.page-head h1 .badge');
  await page.unroute(relOne);
  await page.route(relOne, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i08' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, relPath);
  await page.waitForSelector('.state-box.error');
  await check('release: error', { shot: 'release-error' });
  await page.unroute(relOne);
  await go(page, '/o/lumen/releases/00000000-0000-4000-8000-000000000000');
  await page.waitForSelector('text=This release was not found');
  await check('release: not found', { shot: 'release-not-found' });

  // AI usage (I-19): default with long text, empty, loading and error
  step = 'show the AI usage screen';
  const usageUrl = /\/api\/v1\/orgs\/[^/]+\/ai\/usage(\/summary)?(\?.*)?$/;
  const usageCors = { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' };
  const longName = `Averyveryverylongunbrokenname ${'Averyveryverylongunbrokenword'.repeat(4)}`;
  const featureRow = (feature, calls, accept) => ({ feature, calls, input_tokens: calls * 900, output_tokens: calls * 300, avg_latency_ms: 1900, acceptance_rate: accept });
  const usageBody = (route, empty) => {
    const summary = /summary/.test(route.request().url());
    const totals = empty ? [] : ['bug_writer', 'explain_log', 'triage', 'duplicates', 'test_cases', 'release_summary'].map((f, i) => featureRow(f, 40 + i, f === 'duplicates' ? null : 70 + i));
    const rows = empty ? [] : ['ok', 'fallback', 'rate_limited', 'error'].map((status, i) => ({
      id: `00000000-0000-4000-8000-00000000000${i}`, user_id: `00000000-0000-4000-8000-00000000010${i}`, user_name: i === 0 ? longName : 'Sam Lee',
      feature: ['bug_writer', 'triage', 'test_cases', 'release_summary'][i], provider: 'mock', model: 'mock-1', status, input_tokens: 1200, output_tokens: 400,
      latency_ms: 1800, outcome: i === 0 ? 'accepted' : null, attempts: i + 1, fallback_reason: i === 1 ? 'http_503' : null, source: i === 3 ? 'own_key' : 'default',
      created_at: new Date(Date.now() - 3_600_000 * (i + 1)).toISOString() }));
    return summary
      ? { provider: 'mock', model: 'mock-1', ai_enabled: true, daily_limit: 500, used_today: empty ? 0 : 37, totals_by_feature: totals }
      : { items: rows, page: 1, page_size: 10, total: empty ? 0 : 23,
        health: empty ? null : { status: 'degraded', provider: 'gemini', detail_code: 'timeout', fix: 'The provider did not answer in time or was busy. Nothing needs to change unless this continues.', last_call_at: null, last_test_at: null } };
  };
  const usageRoute = (mode) => async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: usageCors });
    if (mode === 'error') {
      return route.fulfill({ status: 500, contentType: 'application/json', headers: { ...usageCors, 'x-request-id': 'req-layout-i19' },
        body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) });
    }
    if (mode === 'slow') await new Promise((r) => setTimeout(r, 3000));
    return route.fulfill({ status: 200, contentType: 'application/json', headers: usageCors, body: JSON.stringify(usageBody(route, mode === 'empty')) });
  };
  await page.route(usageUrl, usageRoute('default'));
  await go(page, '/o/lumen/ai-usage');
  await page.waitForSelector('text=By feature');
  await check('ai usage', { shot: 'ai-usage' });
  await page.unroute(usageUrl);
  await page.route(usageUrl, usageRoute('empty'));
  await go(page, '/o/lumen/ai-usage');
  await page.waitForSelector('text=No AI requests yet');
  await check('ai usage: empty', { shot: 'ai-usage-empty' });
  await page.unroute(usageUrl);
  await page.route(usageUrl, usageRoute('slow'));
  await page.goto(`${BASE}/o/lumen/ai-usage`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("AI usage")');
  await page.waitForSelector('.sk');
  await check('ai usage: loading', { shot: 'ai-usage-loading' });
  await page.waitForSelector('text=By feature');
  await page.unroute(usageUrl);
  await page.route(usageUrl, usageRoute('error'));
  await go(page, '/o/lumen/ai-usage');
  await page.waitForSelector('.state-box.error');
  await check('ai usage: error', { shot: 'ai-usage-error' });
  await page.unroute(usageUrl);

  // Projects and Project overview (I-13): the list, New project errors, loading, empty, error; the overview with its dialogs, loading,
  // error and not found
  step = 'open the projects list';
  await go(page, '/o/lumen/projects');
  await page.waitForSelector('table.t tbody tr');
  await check('/o/lumen/projects', { shot: 'projects' });
  step = 'open the New project dialog';
  await page.getByRole('button', { name: 'New project' }).first().click();
  await page.waitForSelector('.modal');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForSelector('.modal .err');
  await check('projects: New project dialog errors', { popup: '.modal', shot: 'project-dialog-error' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'show the projects loading, empty and error states';
  const projUrl = /\/api\/v1\/orgs\/[^/]+\/projects(\?|$)/;
  await page.route(projUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/projects`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Projects")');
  await page.waitForSelector('.sk');
  await check('projects: loading', { shot: 'projects-loading' });
  await page.waitForSelector('table.t tbody tr');
  await page.unroute(projUrl);
  await page.route(projUrl, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { items: [], page: 1, page_size: 25, total: 0 } });
  });
  await go(page, '/o/lumen/projects');
  await page.waitForSelector('text=No projects yet');
  await check('projects: empty', { shot: 'projects-empty' });
  await page.unroute(projUrl);
  await page.route(projUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i13' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/projects');
  await page.waitForSelector('.state-box.error');
  await check('projects: error', { shot: 'projects-error' });
  await page.unroute(projUrl);
  step = 'open a project overview';
  const projPath = `/o/lumen/projects/${BUG_PROJECT.key}`;
  await go(page, projPath);
  await page.waitForSelector('.readout');
  await page.waitForSelector('text=Environments');
  await check('project overview', { shot: 'project' });
  for (const [name, button, selector, shot] of [['Edit project', 'Edit project', '.modal', 'project-edit'],
    ['Components', 'Add', '.modal', 'project-components'], ['Environments', 'Add', '.modal', 'project-environments']]) {
    step = `open the ${name} dialog`;
    const scope = name === 'Edit project' ? page : page.locator('.panel', { hasText: name }).last();
    await scope.getByRole('button', { name: button }).first().click();
    await page.waitForSelector(selector);
    await check(`project: ${name} dialog`, { popup: selector, shot });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });
  }
  step = 'open the archive confirmation';
  await page.getByRole('button', { name: 'Edit project' }).click();
  await page.getByRole('button', { name: 'Archive project' }).click();
  await page.waitForSelector('.modal .modal-body p');
  await check('project: archive confirmation', { popup: '.modal', shot: 'project-archive' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
  step = 'show the project loading, error and not found states';
  const projOne = /\/api\/v1\/orgs\/[^/]+\/projects\/[0-9a-f-]{36}$/;
  await page.route(projOne, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}${projPath}`, { waitUntil: 'commit' });
  await page.waitForSelector('.crumbs');
  await page.waitForSelector('.sk');
  await check('project: loading', { shot: 'project-loading' });
  await page.waitForSelector('.readout');
  await page.unroute(projOne);
  await page.route(projOne, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i13' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, projPath);
  await page.waitForSelector('.state-box.error');
  await check('project: error', { shot: 'project-error' });
  await page.unroute(projOne);
  await go(page, '/o/lumen/projects/ZZZZZ');
  await page.waitForSelector('text=This project was not found');
  await check('project: not found', { shot: 'project-not-found' });

  // Dashboard and Reports (I-09): filled, one project, loading, empty, error, then the Reports custom range and its range error
  step = 'open the dashboard for the fixture project';
  await go(page, '/o/lumen/dashboard');
  await page.waitForSelector('.readout');
  await page.selectOption('#d-proj', { label: BUG_PROJECT.name });
  await page.waitForSelector('.readout');
  await check('dashboard (one project)', { shot: 'dashboard-project' });
  step = 'show the dashboard loading, empty and error states';
  const dashUrl = /\/api\/v1\/orgs\/[^/]+\/dashboard(\?|$)/;
  await page.route(dashUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/dashboard`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Dashboard")');
  await page.waitForSelector('.sk');
  await check('dashboard: loading', { shot: 'dashboard-loading' });
  await page.waitForSelector('.readout');
  await page.unroute(dashUrl);
  await page.route(dashUrl, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), has_data: false } });
  });
  await go(page, '/o/lumen/dashboard');
  await page.waitForSelector('text=Nothing to measure yet');
  await check('dashboard: empty', { shot: 'dashboard-empty' });
  await page.unroute(dashUrl);
  await page.route(dashUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i09' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/dashboard');
  await page.waitForSelector('.state-box.error');
  await check('dashboard: error', { shot: 'dashboard-error' });
  await page.unroute(dashUrl);

  step = 'open the reports';
  await go(page, '/o/lumen/reports');
  await page.waitForSelector('.panel .panel-head h2');
  await check('/o/lumen/reports', { shot: 'reports' });
  step = 'pick a custom range that is too long';
  await page.selectOption('#rp-r', 'custom');
  await page.fill('#rp-f', '2020-01-01');
  await page.fill('#rp-t', '2026-01-01');
  await page.waitForSelector('[role=alert]');
  await check('reports: custom range error', { shot: 'reports-range-error' });
  await page.fill('#rp-f', '2026-01-01');
  await page.fill('#rp-t', '2026-01-31');
  await check('reports: custom range', { shot: 'reports-custom' });
  step = 'show the reports loading, empty and error states';
  const repUrl = /\/api\/v1\/orgs\/[^/]+\/reports\/(bug-trend|summary)/;
  await page.route(repUrl, async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(`${BASE}/o/lumen/reports`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Reports")');
  await page.waitForSelector('.sk');
  await check('reports: loading', { shot: 'reports-loading' });
  await page.waitForSelector('.panel .panel-head h2');
  await page.unroute(repUrl);
  await page.route(repUrl, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    await route.fulfill({ response: res, json: Array.isArray(body) ? body.map((p) => ({ ...p, opened: 0, closed: 0 }))
      : { ...body, total: 0, by_status: [], by_severity: [], by_component: [], by_assignee: [], run_pass_rate: [] } });
  });
  await go(page, '/o/lumen/reports');
  await page.waitForSelector('text=No activity in this range');
  await check('reports: empty', { shot: 'reports-empty' });
  await page.unroute(repUrl);
  await page.route(repUrl, (route) => route.request().method() === 'OPTIONS'
    ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
    : route.fulfill({ status: 500, contentType: 'application/json', headers: { ...cors, 'x-request-id': 'req-layout-i09' },
      body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } }) }));
  await go(page, '/o/lumen/reports');
  await page.waitForSelector('.state-box.error');
  await check('reports: error', { shot: 'reports-error' });
  await page.unroute(repUrl);

  // The QA Lead reads the same screen without any controls (REQ-006, PERSONAS_AND_ROLES.md section 3.1)
  step = 'sign out to sign in as the QA Lead';
  await page.click('.user-btn');
  await page.click('.menu >> text=Sign out');
  await page.waitForURL((u) => u.pathname === '/login');
  await page.waitForLoadState('networkidle');
  await fillStable(page, '#l-email', 'lukas@lumenfreight.test');
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL('**/o/lumen/dashboard');
  step = 'open members as the QA Lead';
  await go(page, '/o/lumen/members');
  await page.waitForSelector('table.t tbody tr');
  await page.waitForSelector('text=Pending invitations');
  if (await page.locator('table.t select, button:has-text("Invite people"), button:has-text("Remove"), button:has-text("Revoke")').count()) {
    note(vp, 'members (QA Lead)', ['the QA Lead sees a control that only an Org Admin may use']);
  }
  await check('/o/lumen/members (QA Lead, read only)', { shot: 'members-lead' });
  step = 'open settings as the QA Lead';
  await go(page, '/o/lumen/settings');
  await page.waitForSelector('.set-nav a');
  const leadAreas = (await page.locator('.set-nav a').allInnerTexts()).map((t) => t.trim()).join('|');
  if (leadAreas !== 'Members|Roles|Fields and templates|AI|Profile, notifications and appearance') note(vp, 'settings (QA Lead)', [`the QA Lead sees the areas "${leadAreas}" instead of Members, Roles, Fields and templates, AI and Profile`]);
  // under 768 px /settings is the list of areas and the area itself is hidden: open Fields and templates directly
  await go(page, '/o/lumen/settings/fields');
  await page.waitForSelector('table.t .label-chip');
  await check('/o/lumen/settings/fields (QA Lead)', { shot: 'settings-lead' });
  step = 'open AI settings as the QA Lead';
  await go(page, '/o/lumen/settings/ai');
  await page.waitForSelector('[data-panel="data-sent"] table');
  await check('/o/lumen/settings/ai (QA Lead, read only)', { shot: 'settings-ai-lead' });
  step = 'open Roles as the QA Lead (read only, key list)';
  await go(page, '/o/lumen/settings/roles');
  await page.waitForSelector('.set-rolelist li[data-role]');
  await check('/o/lumen/settings/roles (QA Lead, read only)', { shot: 'settings-roles-lead' });
  await page.getByRole('button', { name: 'View Viewer permissions' }).click();
  await page.waitForSelector('.modal .perm-keys li');
  await check('role keys dialog (QA Lead)', { popup: '.modal', shot: 'settings-roles-lead-keys' });
  await page.keyboard.press('Escape');

  // The Developer: severity and priority are disabled on the New bug form (D-032); the Viewer cannot report bugs
  await signInAs(page, 'diego@lumenfreight.test');
  step = 'open the bug list as the Developer';
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('table.t tbody tr');
  await check('/o/lumen/bugs (Developer)', { shot: 'bugs-developer' });
  step = 'open the New bug form as the Developer';
  await go(page, '/o/lumen/bugs/new');
  await page.waitForSelector('#n-title');
  if (!(await page.isDisabled('#n-sev')) || !(await page.isDisabled('#n-pri')) || !(await page.isVisible('#dev-note'))) {
    note(vp, 'new bug (Developer)', ['severity and priority must be disabled with the hint for a Developer']);
  }
  await check('/o/lumen/bugs/new (Developer)', { shot: 'bug-new-developer' });
  step = 'open the test suites and a case as the Developer';
  await go(page, '/o/lumen/tests');
  await page.waitForSelector('.suite-list a');
  await page.click(`.suite-list a:has-text("${SUITE_A}")`);
  await page.waitForSelector('table.t tbody tr');
  if (await page.locator('button:has-text("New suite"), button:has-text("Edit suite"), button[aria-label^="Delete suite"], a:has-text("New test case")').count()) {
    note(vp, 'tests (Developer)', ['the Developer sees a control that only QA roles may use']);
  }
  await check('/o/lumen/tests (Developer, read only)', { shot: 'tests-developer' });
  await go(page, `/o/lumen/tests/cases/${TEST_FIX.caseKey}`);
  await page.waitForSelector('textarea[aria-label="Step 1 action"]');
  if (!(await page.isDisabled('#c-title')) || !(await page.isDisabled('textarea[aria-label="Step 1 action"]')) ||
      await page.locator('button:has-text("Save case"), button:has-text("Add step"), button[aria-label^="Delete case"]').count()) {
    note(vp, 'case editor (Developer)', ['the fields must be disabled and there must be no Save, Add step or Delete']);
  }
  await page.waitForSelector('text=Only QA roles can edit test cases.');
  await check('case editor (Developer, read only)', { shot: 'case-editor-developer' });
  step = 'open the bug detail as the Developer';
  await go(page, detailPath);
  await page.waitForSelector('.timeline li[data-comment-id]');
  await page.getByRole('button', { name: /^Download / }).first().waitFor();
  if (await page.locator('button[aria-label="Delete bug"], button[aria-label^="Remove "]').count()) {
    note(vp, 'bug detail (Developer)', ['the Developer sees a delete bug or remove file control that is not theirs']);
  }
  await check('bug detail (Developer)', { shot: 'bug-detail-developer' });
  step = 'open the runs as the Developer';
  await go(page, '/o/lumen/runs');
  await page.waitForSelector('table.t tbody tr');
  if (await page.getByRole('button', { name: 'New test run' }).count()) note(vp, 'runs (Developer)', ['the Developer sees New test run']);
  await check('/o/lumen/runs (Developer)', { shot: 'runs-developer' });
  await go(page, `/o/lumen/runs/${RUN_FIX.key}`);
  await page.waitForSelector('.case-row');
  if (await page.locator('.result-btns, button:has-text("Complete run"), a:has-text("Create bug from failed step")').count()) {
    note(vp, 'run (Developer)', ['the Developer sees result, Complete run or Create bug controls']);
  }
  await check('run (Developer, read only)', { shot: 'run-developer' });
  step = 'open the releases as the Developer';
  await go(page, `/o/lumen/releases/${REL_FIX.id}`);
  await page.waitForSelector('.page-head h1 .badge');
  if (await page.locator('.page-head .actions button, button:has-text("Remove")').count()) {
    note(vp, 'release (Developer)', ['the Developer sees release controls']);
  }
  await check('release (Developer, read only)', { shot: 'release-developer' });
  await signInAs(page, 'hana@lumenfreight.test');
  step = 'open the bug list as the Viewer';
  await go(page, '/o/lumen/bugs');
  await page.waitForSelector('table.t tbody tr');
  if (await page.locator('a:has-text("Report bug")').count()) note(vp, 'bug list (Viewer)', ['the Viewer sees the Report bug button']);
  await check('/o/lumen/bugs (Viewer)', { shot: 'bugs-viewer' });
  step = 'open the New bug form as the Viewer';
  await go(page, '/o/lumen/bugs/new');
  await page.waitForSelector('text=Viewers cannot report bugs');
  await check('/o/lumen/bugs/new (Viewer, no access)', { shot: 'bug-new-viewer' });
  step = 'open settings as the Viewer';
  await go(page, '/o/lumen/settings');
  await page.waitForSelector('.set-nav a');
  const viewerAreas = (await page.locator('.set-nav a').allInnerTexts()).map((t) => t.trim()).join('|');
  if (viewerAreas !== 'Profile, notifications and appearance') note(vp, 'settings (Viewer)', [`the Viewer sees the areas "${viewerAreas}" instead of only Profile`]);
  // under 768 px /settings is the list of areas and the area is hidden: open Profile directly
  await go(page, '/o/lumen/settings/profile');
  await page.waitForSelector('#p-name');
  await check('/o/lumen/settings/profile (Viewer)', { shot: 'settings-viewer' });
  step = 'open settings areas the Viewer may not use (SCR-77 inside the shell, nothing fetched)';
  const fetched = [];
  page.on('request', (r) => { if (r.url().includes('/api/v1/') && /\/(plan|audit-events|ai\/settings)(\?|$)/.test(r.url())) fetched.push(r.url()); });
  await go(page, '/o/lumen/settings/ai');
  await page.waitForSelector('text=You do not have access to AI');
  await check('/o/lumen/settings/ai (Viewer, no access)', { shot: 'settings-ai-denied' });
  await go(page, '/o/lumen/settings/plan');
  await page.waitForSelector('text=You do not have access to Plan and usage');
  await check('/o/lumen/settings/plan (Viewer, denied)', { shot: 'denied' });
  await go(page, '/o/lumen/settings/general');
  await page.waitForSelector('text=You do not have access to General');
  await check('/o/lumen/settings/general (Viewer, denied)', { shot: 'settings-general-denied' });
  await auditDeniedState(page, BASE, (name, opts) => check(name, opts ?? {}));
  if (fetched.length) note(vp, 'settings denied (Viewer)', [`a forbidden area fetched data: ${fetched.join(', ')}`]);
  await go(page, '/o/lumen/guide');
  await page.waitForSelector('text=The guide is on its way');
  await check('/o/lumen/guide (placeholder)', { shot: 'guide' });
  step = 'open the board as the Viewer';
  await go(page, '/o/lumen/board');
  await page.waitForSelector('article.card');
  if (await page.locator('article.card[draggable="true"], button[aria-label^="Move"]').count()) {
    note(vp, 'board (Viewer)', ['the Viewer can drag a card or sees a Move to button']);
  }
  await check('/o/lumen/board (Viewer, read only)', { shot: 'board-viewer' });
  step = 'open the bug detail as the Viewer';
  await go(page, detailPath);
  await page.waitForSelector('.timeline li[data-comment-id]');
  await page.getByRole('button', { name: /^Download / }).first().waitFor();
  await page.waitForSelector('text=Viewers can comment but cannot change bugs.');
  if (await page.locator('.page-head .actions button, #bug-file-input, button[aria-label^="Remove "], .dl select:not(:disabled)').count()) {
    note(vp, 'bug detail (Viewer)', ['the Viewer sees a status, delete, attach or remove control, or an editable field']);
  }
  await check('bug detail (Viewer, read only)', { shot: 'bug-detail-viewer' });

  // Long names and emails (rule 4)
  step = 'back to the dashboard to sign out';
  await go(page, '/o/lumen/dashboard');
  await page.waitForSelector('.user-btn');
  await page.click('.user-btn');
  step = 'sign out';
  await page.click('.menu >> text=Sign out');
  await page.waitForURL((u) => u.pathname === '/login');
  await page.waitForLoadState('networkidle'); // fill only after the sign in page has hydrated
  step = 'sign in as the long names fixture';
  await fillStable(page, '#l-email', LONG.email);
  await fillStable(page, '#l-pass', PW);
  await page.click('button[type=submit]');
  await page.waitForURL(`**/o/${LONG.slug}/dashboard`);
  await page.waitForSelector('h1');
  await check('long names: dashboard', { shot: 'long-names' });
  await page.click('.org-switch');
  await check('long names: org switcher menu', { popup: '.menu' });
  await page.keyboard.press('Escape');
  await page.click('.user-btn');
  await check('long names: user menu', { popup: '.menu', shot: 'long-names-user-menu' });
  await page.keyboard.press('Escape');
  // A workspace with no labels shows the empty state (the long names fixture org has none)
  step = 'open settings in the long names workspace';
  await go(page, `/o/${LONG.slug}/settings/fields`); // the empty state is on Labels
  await page.waitForSelector('.state-box');
  await check('long names: settings (labels empty state)', { shot: 'settings-labels-empty' });
  step = 'open members in the long names workspace';
  await go(page, `/o/${LONG.slug}/members`);
  await page.waitForSelector('table.t tbody tr');
  await check('long names: members', { shot: 'members-long-names' });
  // A workspace with no bugs at all shows the empty state with the Report bug action
  step = 'open the bug list in the long names workspace';
  await go(page, `/o/${LONG.slug}/bugs`);
  await page.waitForSelector('text=No bugs yet');
  await check('long names: bug list (empty state)', { shot: 'bugs-empty' });
  step = 'open the test suites in the long names workspace';
  await go(page, `/o/${LONG.slug}/tests`);
  await page.waitForSelector('text=No test suites yet');
  await check('long names: test suites (empty state)', { shot: 'tests-empty-workspace' });

  } catch (e) {
    // A step that cannot run is itself a failure: record it and carry on with the next width
    note(vp, 'flow', [`could not finish the checks at step "${step}": ${String(e.message || e).split(/\r?\n/)[0]}`]);
    if (SHOTS) await page.screenshot({ path: resolve(SHOTS, `flow-error-${vp.label}.png`) }).catch(() => {});
  }
  if (fillRetries.length) note(vp, 'form', fillRetries.splice(0));
  if (errors.length) note(vp, 'page errors', errors);
  await ctx.close();
}
if (browser) await browser.close();
await cleanupAll();

console.log(`Mode ${MODE}, theme ${THEME ?? 'default'}, density ${DENSITY ?? 'default'}`);
console.log(`Checked ${screens} screen and popup states at ${VIEWPORTS.filter(wanted).map((v) => v.label).join(', ')}`);
if (problems.size) {
  console.log(`FAIL: ${problems.size} problem(s)`);
  for (const [k, labels] of problems) console.log(`  - [${labels.join(', ')}] ${k}`);
  process.exit(1);
}
requireChecked(screens, 'screen and popup states');
console.log(`Scroll boxes: ${scrollChecked} measured, ${scrollSkipped} left out (sideways scrollers by design, or between 641 and 1279 px)`);
// a run that included a width where the rule applies must have found boxes to measure (the dashboard alone has tables), or it proved nothing
if (VIEWPORTS.filter(wanted).some((v) => v.width <= 640 || v.width >= 1280)) requireChecked(scrollChecked, 'sideways scroll boxes');
console.log('PASS: nothing outside the screen, no popup cut off, no clipped or tiny text, 44 px targets on touch widths');
