// Measures p95 response time against the performance targets of REQ-211 (and REQ-062, REQ-151) on the seeded baseline.
//
// Usage (stack up, baseline seeded):
//   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\e2e.ps1 measure-api-latency.mjs [--n 50] [--only <name>] [--list]
// Reads SEED_USER_PASSWORD from ../.env or the environment and never prints it. Read only: it changes no data (every measured
// request is a GET, or a POST that only reads and is marked `readOnlyPost`).
//
// The targets are data (TARGETS below). A later issue that builds one of the endpoints sets `built: true` and fills `path` (and `method`
// and `body` when it is not a plain GET): nothing else changes. A target whose endpoint is not built yet is printed as SKIPPED with the
// reason and counted separately, so it can never pass silently.
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(name);
const API = arg('--api', 'http://localhost:8000') + '/api/v1';
const N = Number(arg('--n', '50'));
const ONLY = arg('--only', null);

const today = new Date().toISOString().slice(0, 10);
const from = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);

// name, the p95 target in ms (null: reported only), the requirement, whether the endpoint exists, and how to call it.
// `path` is a function of the org prefix (`/orgs/<id>`). `owner` says which part builds a missing endpoint.
export const TARGETS = [
  { name: 'dashboard', ms: 500, req: 'REQ-151, NFR-PERF-02', built: true, path: (o) => `${o}/dashboard` },
  { name: 'bug-list', ms: 300, req: 'REQ-062', built: true, path: (o) => `${o}/bugs?page_size=25` },
  { name: 'audit-list', ms: 300, req: 'REQ-211 (audit list with filters)', built: true, path: (o) => `${o}/audit-events?action=bug&page_size=25`, role: 'admin' },
  { name: 'audit-filtered', ms: 300, req: 'REQ-111 (p95 at 50,000 events: seed with --audit-events 50000)', built: true, path: (o) => `${o}/audit-events?source=ui&ai_assisted=false&entity_type=bug&q=bug&page_size=25`, role: 'admin' },
  { name: 'bug-trend', ms: null, req: 'info', built: true, path: (o) => `${o}/reports/bug-trend?from=${from}&to=${today}&interval=day` },
  { name: 'summary', ms: null, req: 'info', built: true, path: (o) => `${o}/reports/summary?from=${from}&to=${today}` },
  { name: 'releases', ms: null, req: 'info', built: true, path: (o) => `${o}/releases?page_size=25` },
  { name: 'system-health', ms: 300, req: 'REQ-212 (API-366)', built: true, path: (o) => `${o}/system/health`, role: 'admin' },
  { name: 'ask-turn', ms: 300, req: 'REQ-211 (Ask turn, model excluded)', built: false, owner: 'measured in pytest, test_a_turn_without_the_model_takes_under_300_ms: 50 live turns would use the per minute window' },
  { name: 'ai-home', ms: 300, req: 'REQ-211 (AI home)', built: false, owner: 'the AI home issue' },
  { name: 'notification-list', ms: 150, req: 'REQ-211 (notification list)', built: false, owner: 'the notifications issue' },
  { name: 'report-create', ms: 800, req: 'REQ-211 (report create, model excluded)', built: false, owner: 'the AI report issue' },
  { name: 'public-report', ms: 200, req: 'REQ-211 (public report)', built: false, owner: 'the report sharing issue' },
  { name: 'report-pdf-100', ms: 10_000, req: 'REQ-211 (PDF for 100 bugs)', built: false, owner: 'the report PDF issue' },
  { name: 'ci-import-2000', ms: 5_000, req: 'REQ-211 (CI import of 2,000 results)', built: false, owner: 'the CI import issue' },
  { name: 'mcp-read-tools', ms: 300, req: 'REQ-211 (MCP read tools)', built: false, owner: 'the MCP issue' },
];

export const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

if (flag('--list')) {
  for (const t of TARGETS) console.log(`${t.name.padEnd(20)} ${t.ms === null ? 'info' : `${t.ms} ms`.padEnd(8)} ${t.built ? 'built' : 'not built yet'}  ${t.req}`);
  process.exit(0);
}
if (ONLY && !TARGETS.some((t) => t.name === ONLY)) {
  console.error(`unknown target "${ONLY}". Known: ${TARGETS.map((t) => t.name).join(', ')}`);
  process.exit(2);
}

const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const signIn = async (email) => (await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password: PW }) })).json()).access_token;
const tokens = { lead: await signIn('lukas@lumenfreight.test'), admin: await signIn('amara@lumenfreight.test') };
const orgs = await (await fetch(`${API}/orgs`, { headers: { Authorization: `Bearer ${tokens.lead}` } })).json();
const org = `/orgs/${orgs.find((o) => o.org.slug === 'lumen').org.id}`;

const call = async (t) => {
  const t0 = performance.now();
  const res = await fetch(`${API}${t.path(org)}`, {
    method: t.method ?? 'GET',
    headers: { Authorization: `Bearer ${tokens[t.role ?? 'lead']}`, ...(t.body ? { 'Content-Type': 'application/json' } : {}) },
    body: t.body ? JSON.stringify(t.body) : undefined,
  });
  await res.arrayBuffer();
  return { ms: performance.now() - t0, status: res.status };
};

let passed = 0;
let failed = 0;
let skipped = 0;
for (const t of TARGETS.filter((x) => !ONLY || x.name === ONLY)) {
  if (!t.built) {
    skipped += 1;
    console.log(`${t.name.padEnd(20)} SKIPPED: endpoint not built yet (${t.owner}); target ${t.ms} ms, ${t.req}`);
    continue;
  }
  await call(t); // warm up
  const times = [];
  for (let i = 0; i < N; i++) {
    const r = await call(t);
    if (r.status !== 200) { console.error(`${t.name}: status ${r.status}`); process.exit(1); }
    times.push(r.ms);
  }
  times.sort((a, b) => a - b);
  const p95 = pct(times, 95);
  const line = `${t.name.padEnd(20)} n=${N}  p50 ${pct(times, 50).toFixed(0)} ms  p95 ${p95.toFixed(0)} ms  max ${times.at(-1).toFixed(0)} ms`;
  if (t.ms === null) { console.log(`${line}  (info)`); continue; }
  const ok = p95 < t.ms;
  ok ? passed++ : failed++;
  console.log(`${line}  ${ok ? 'PASS' : 'FAIL'}: target under ${t.ms} ms (${t.req})`);
}
console.log(`${passed} passed, ${failed} failed, ${skipped} skipped (not built yet, not measured)`);
process.exit(failed === 0 ? 0 : 1);
