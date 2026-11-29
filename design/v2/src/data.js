/* Synthetic data (fictional company "Lumen Freight"; no real people or brands), helpers, roles and permissions. */
const NOW = new Date('2026-11-16T10:00:00Z');
const ROLES = { org_admin: 'Org Admin', qa_lead: 'QA Lead', qa_engineer: 'QA Engineer', developer: 'Developer', viewer: 'Viewer' };
const AV = ['#0C6B67', '#3E5BA9', '#8A4B9E', '#B5400B', '#2F6F3E', '#5B4BA6', '#8C3A3A', '#2563C9', '#6B5B2E', '#40566E'];
const USERS = [
  { id: 'u1', name: 'Amara Okafor', email: 'amara@lumenfreight.test', role: 'org_admin', joined: '2026-03-02' },
  { id: 'u2', name: 'Lukas Weber', email: 'lukas@lumenfreight.test', role: 'qa_lead', joined: '2026-03-04' },
  { id: 'u3', name: 'Priya Raman', email: 'priya@lumenfreight.test', role: 'qa_engineer', joined: '2026-03-10' },
  { id: 'u4', name: 'Diego Alvarez', email: 'diego@lumenfreight.test', role: 'developer', joined: '2026-03-11' },
  { id: 'u5', name: 'Hana Sato', email: 'hana@lumenfreight.test', role: 'viewer', joined: '2026-04-01' },
  { id: 'u6', name: 'Tomás Silva', email: 'tomas@lumenfreight.test', role: 'qa_engineer', joined: '2026-05-19' },
  { id: 'u7', name: 'Mei Chen', email: 'mei@lumenfreight.test', role: 'developer', joined: '2026-05-20' },
  { id: 'u8', name: 'Kwame Mensah', email: 'kwame@lumenfreight.test', role: 'developer', joined: '2026-06-02' },
  { id: 'u9', name: 'Sofia Rossi', email: 'sofia@lumenfreight.test', role: 'viewer', joined: '2026-07-14' },
  { id: 'u10', name: 'Arjun Mehta', email: 'arjun@lumenfreight.test', role: 'qa_lead', joined: '2026-08-21' },
];
const ME_BY_ROLE = { org_admin: 'u1', qa_lead: 'u2', qa_engineer: 'u3', developer: 'u4', viewer: 'u5' };
const ORGS = [{ slug: 'lumen', name: 'Lumen Freight', initials: 'LF' }, { slug: 'harbor', name: 'Harbor Clinics', initials: 'HC' }];
const PROJECTS = [
  { id: 'p1', key: 'WEB', name: 'Customer portal', desc: 'Booking, checkout and account pages for shippers.', comps: ['Checkout', 'Accounts', 'Search', 'Notifications'] },
  { id: 'p2', key: 'API', name: 'Shipping API', desc: 'Public REST API for rates, tracking and webhooks.', comps: ['Rates', 'Tracking', 'Webhooks', 'Auth'] },
  { id: 'p3', key: 'MOB', name: 'Driver app', desc: 'Android and iOS app used by delivery drivers.', comps: ['Onboarding', 'Navigation', 'Proof of delivery', 'Offline sync'] },
];
const ENVS = ['dev', 'staging', 'prod'];
const LABELS = { regression: 'Regression', payments: 'Payments', browser: 'Browser', ui: 'UI', ux: 'UX', api: 'API', security: 'Security', docs: 'Docs', crash: 'Crash', 'data loss': 'Data loss', android: 'Android', performance: 'Performance' };
// [key, title, severity, priority, status, assignee, reporter, component, env, hoursAgo, labels, release]
const RAW_BUGS = [
  ['WEB-142', 'Checkout total ignores discount code after changing delivery address', 'critical', 'p1', 'in_progress', 'u4', 'u3', 'Checkout', 'prod', 20, ['regression', 'payments'], 'r1'],
  ['WEB-141', 'Password reset link opens a blank page in Safari 17', 'high', 'p2', 'triaged', null, 'u6', 'Accounts', 'prod', 30, ['browser'], null],
  ['WEB-139', 'Search results show archived shipments for new customers', 'medium', 'p3', 'new', null, 'u3', 'Search', 'staging', 6, [], null],
  ['WEB-138', 'Order history table overlaps the footer at 768 px width', 'low', 'p4', 'ready_for_retest', 'u7', 'u6', 'Accounts', 'staging', 50, ['ui'], 'r1'],
  ['WEB-137', 'Card payment fails with 3D Secure on the second attempt', 'critical', 'p1', 'triaged', 'u8', 'u3', 'Checkout', 'prod', 70, ['payments'], 'r1'],
  ['WEB-135', 'Notification preferences are not saved when toggled quickly', 'medium', 'p3', 'fixed', 'u7', 'u6', 'Notifications', 'staging', 26, [], 'r1'],
  ['WEB-133', 'Invoice PDF shows the wrong currency symbol for CHF', 'high', 'p2', 'reopened', 'u4', 'u3', 'Checkout', 'prod', 140, ['regression'], null],
  ['WEB-131', 'Login form accepts trailing spaces in email and then fails', 'low', 'p4', 'verified', null, 'u6', 'Accounts', 'staging', 90, [], null],
  ['WEB-128', 'Saved addresses list does not scroll on small screens', 'low', 'p3', 'closed', 'u7', 'u3', 'Accounts', 'prod', 400, ['ui'], 'r4'],
  ['WEB-126', 'Session expires during checkout without a warning', 'high', 'p2', 'in_progress', 'u8', 'u2', 'Checkout', 'prod', 40, ['ux'], 'r1'],
  ['WEB-124', 'Search suggestions flicker while typing', 'low', 'p4', 'wont_fix', null, 'u6', 'Search', 'dev', 500, [], null],
  ['API-88', 'Rate quote returns 500 when parcel weight has three decimals', 'high', 'p1', 'in_progress', 'u4', 'u3', 'Rates', 'prod', 10, ['api'], 'r2'],
  ['API-87', 'Tracking webhook retries forever after receiver returns 410', 'high', 'p2', 'triaged', 'u8', 'u6', 'Webhooks', 'prod', 150, ['api'], null],
  ['API-85', 'Token refresh endpoint accepts revoked refresh tokens', 'critical', 'p1', 'fixed', 'u4', 'u2', 'Auth', 'staging', 15, ['security'], null],
  ['API-84', 'Tracking events arrive out of order for multi leg shipments', 'medium', 'p3', 'new', null, 'u3', 'Tracking', 'prod', 3, [], null],
  ['API-82', 'OpenAPI spec lists the wrong type for pickup_window', 'low', 'p4', 'ready_for_retest', 'u7', 'u6', 'Rates', 'dev', 70, ['docs'], 'r2'],
  ['API-80', 'Pagination cursor skips records that share a timestamp', 'medium', 'p2', 'verified', 'u8', 'u3', 'Tracking', 'staging', 200, [], 'r2'],
  ['API-77', 'Webhook signature header uses lowercase hex', 'low', 'p4', 'closed', 'u8', 'u6', 'Webhooks', 'prod', 600, [], null],
  ['MOB-61', 'App crashes when the proof of delivery photo exceeds 12 MB', 'critical', 'p1', 'new', null, 'u6', 'Proof of delivery', 'prod', 4, ['crash'], null],
  ['MOB-60', 'Offline queue loses scans after the app is force closed', 'high', 'p1', 'triaged', 'u4', 'u3', 'Offline sync', 'prod', 60, ['data loss'], null],
  ['MOB-58', 'Turn by turn voice repeats the same instruction twice', 'medium', 'p3', 'in_progress', 'u7', 'u6', 'Navigation', 'staging', 30, [], null],
  ['MOB-57', 'Onboarding skips the licence photo step on Android 14', 'high', 'p2', 'ready_for_retest', 'u8', 'u3', 'Onboarding', 'staging', 20, ['android'], null],
  ['MOB-55', 'Map tiles load slowly on 3G connections', 'medium', 'p3', 'reopened', 'u7', 'u6', 'Navigation', 'prod', 360, ['performance'], null],
  ['MOB-52', 'Signature pad is too small on tablets', 'low', 'p4', 'verified', null, 'u3', 'Proof of delivery', 'staging', 100, ['ui'], 'r3'],
  ['MOB-50', 'Driver name is truncated on the delivery receipt', 'low', 'p4', 'closed', 'u8', 'u6', 'Proof of delivery', 'prod', 800, [], 'r3'],
];
const BUGS = RAW_BUGS.map(([key, title, sev, pri, status, assignee, reporter, comp, env, h, labels, release]) => ({
  key, title, sev, pri, status, assignee, reporter, comp, env, h, labels, release, project: PROJECTS.find(p => key.startsWith(p.key)) }));
const STATUSES = [
  ['new', 'New'], ['triaged', 'Triaged'], ['in_progress', 'In progress'], ['fixed', 'Fixed'], ['ready_for_retest', 'Ready for retest'],
  ['verified', 'Verified'], ['closed', 'Closed'], ['reopened', 'Reopened'], ['wont_fix', "Won't fix"]];
const STATUS_NAME = Object.fromEntries(STATUSES);
const OPEN = s => !['verified', 'closed', 'wont_fix'].includes(s);
const SEVS = [['critical', 'Critical'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
const SEV_NAME = Object.fromEntries(SEVS);
// D-019 (confirmed): calendar time from creation until Fixed. Won't fix also stops the clock; Reopened restarts it from creation.
const SLA_HOURS = { critical: 24, high: 72, medium: 336, low: 720 };
const SLA_TEXT = { critical: '24 hours', high: '3 days', medium: '14 days', low: '30 days' };
const createdHoursAgo = b => b.h + 30; // the prototype reports every bug 30 hours before its last update
const NOT_FIXED = s => ['new', 'triaged', 'in_progress', 'reopened'].includes(s);
const slaBreached = b => NOT_FIXED(b.status) && createdHoursAgo(b) > SLA_HOURS[b.sev];

// Workflow (DOMAIN_MODEL section 4). roles beyond admin and lead.
const TRANSITIONS = [
  ['new', 'triaged', ['qa_engineer']], ['new', 'wont_fix', []], ['triaged', 'in_progress', ['developer']], ['triaged', 'wont_fix', []],
  ['in_progress', 'fixed', ['developer']], ['in_progress', 'triaged', ['developer']], ['fixed', 'ready_for_retest', ['developer']],
  ['fixed', 'reopened', ['qa_engineer']], ['ready_for_retest', 'verified', ['qa_engineer']], ['ready_for_retest', 'reopened', ['qa_engineer']],
  ['verified', 'closed', ['qa_engineer']], ['verified', 'reopened', ['qa_engineer']], ['closed', 'reopened', ['qa_engineer']],
  ['wont_fix', 'reopened', []], ['reopened', 'triaged', []], ['reopened', 'in_progress', ['developer']]];

const SUITES = [
  { id: 's1', project: 'p1', name: 'Checkout', comp: 'Checkout', desc: 'Cart, discounts, payment and order confirmation.' },
  { id: 's2', project: 'p1', name: 'Login and accounts', comp: 'Accounts', desc: 'Sign in, password reset and profile.' },
  { id: 's3', project: 'p2', name: 'Shipment tracking API', comp: 'Tracking', desc: 'Tracking events endpoint and ordering.' },
  { id: 's4', project: 'p3', name: 'Driver onboarding', comp: 'Onboarding', desc: 'First run setup, licence and vehicle checks.' },
];
const st = (a, e) => ({ a, e });
const CASES = [
  { id: 'TC-101', suite: 's1', title: 'Apply a valid discount code', type: 'positive', pri: 'p2', tags: ['discounts'], pre: 'Signed in shipper with one parcel in the cart.', steps: [st('Open the cart', 'Cart shows one parcel and the subtotal'), st('Enter code SAVE10 and choose Apply', 'Code is accepted and listed under the subtotal'), st('Check the order total', 'Total is reduced by 10 percent'), st('Continue to payment', 'Payment page shows the reduced total')] },
  { id: 'TC-102', suite: 's1', title: 'Reject an expired discount code', type: 'negative', pri: 'p3', tags: ['discounts'], pre: 'Code OLD5 expired yesterday.', steps: [st('Enter code OLD5 and choose Apply', 'Message says the code has expired'), st('Check the order total', 'Total is unchanged')] },
  { id: 'TC-103', suite: 's1', title: 'Recalculate total after changing delivery address', type: 'positive', pri: 'p1', tags: ['discounts', 'address'], pre: 'Discount SAVE10 applied to the cart.', steps: [st('Open checkout', 'Delivery address and total are shown'), st('Change the delivery address to another city', 'Shipping cost updates'), st('Check the order total', 'Total includes the new shipping cost and still applies SAVE10'), st('Place the order', 'Confirmation shows the same total')] },
  { id: 'TC-104', suite: 's1', title: 'Pay with a 3D Secure card', type: 'positive', pri: 'p1', tags: ['payments'], pre: 'Test card 4000 0027 6000 3184.', steps: [st('Enter the card and choose Pay', '3D Secure challenge opens'), st('Approve the challenge', 'Order is confirmed')] },
  { id: 'TC-105', suite: 's1', title: 'Checkout with 100 parcels in the cart', type: 'edge', pri: 'p3', tags: ['limits'], pre: 'Cart filled with 100 parcels by script.', steps: [st('Open the cart', 'All 100 parcels are listed with paging'), st('Continue to payment', 'Page loads in under 2 seconds')] },
  { id: 'TC-111', suite: 's2', title: 'Sign in with a valid account', type: 'positive', pri: 'p1', tags: ['auth'], pre: 'Active account exists.', steps: [st('Open the sign in page', 'Email and password fields are shown'), st('Enter valid details and choose Sign in', 'Dashboard opens')] },
  { id: 'TC-112', suite: 's2', title: 'Lock the account after 10 wrong passwords', type: 'negative', pri: 'p2', tags: ['auth', 'security'], pre: 'Active account exists.', steps: [st('Enter a wrong password 10 times', 'Each attempt shows a generic error'), st('Enter the correct password', 'Message says to try again in 15 minutes')] },
  { id: 'TC-113', suite: 's2', title: 'Reset password from the email link', type: 'positive', pri: 'p2', tags: ['auth'], pre: 'Reset email received.', steps: [st('Open the link from the email', 'Reset form opens'), st('Enter a new password twice', 'Password is changed and you are signed in')] },
  { id: 'TC-114', suite: 's2', title: 'Email with trailing spaces', type: 'edge', pri: 'p4', tags: ['auth'], pre: '', steps: [st('Enter the email with two trailing spaces', 'Spaces are trimmed'), st('Sign in', 'Sign in succeeds')] },
  { id: 'TC-121', suite: 's3', title: 'List tracking events for a shipment', type: 'positive', pri: 'p1', tags: ['tracking'], pre: 'Shipment with 5 events.', steps: [st('GET /v2/shipments/{id}/events', '200 with 5 events')] },
  { id: 'TC-122', suite: 's3', title: 'Unknown shipment returns 404', type: 'negative', pri: 'p2', tags: ['tracking'], pre: '', steps: [st('GET events for a random id', '404 with error code shipment_not_found')] },
  { id: 'TC-123', suite: 's3', title: 'Events are ordered for multi leg shipments', type: 'edge', pri: 'p2', tags: ['tracking'], pre: 'Shipment with 3 legs.', steps: [st('GET events', 'Events sorted by occurred_at across legs')] },
  { id: 'TC-131', suite: 's4', title: 'Complete onboarding as a new driver', type: 'positive', pri: 'p1', tags: ['onboarding'], pre: 'Fresh install.', steps: [st('Open the app and sign in', 'Onboarding starts'), st('Take the licence photo', 'Photo is accepted'), st('Confirm the vehicle', 'Home screen opens')] },
  { id: 'TC-132', suite: 's4', title: 'Licence photo step cannot be skipped', type: 'negative', pri: 'p1', tags: ['onboarding'], pre: 'Fresh install on Android 14.', steps: [st('Reach the licence step', 'Skip is not offered'), st('Press back', 'Stays on the licence step')] },
  { id: 'TC-133', suite: 's4', title: 'Onboarding with less than 50 MB free storage', type: 'edge', pri: 'p3', tags: ['storage'], pre: 'Device storage nearly full.', steps: [st('Start onboarding', 'Warning about storage is shown'), st('Continue', 'Photo is saved at lower quality')] },
];
// Runs: results keyed by case id
const RUNS = [
  { id: 'R-31', project: 'p1', name: 'WEB 2.4.0 regression', env: 'staging', release: 'r1', status: 'in_progress', by: 'u2', started: 30,
    results: { 'TC-101': 'pass', 'TC-102': 'pass', 'TC-103': 'fail', 'TC-104': 'fail', 'TC-105': 'blocked', 'TC-111': 'pass', 'TC-112': 'pass', 'TC-113': 'pass', 'TC-114': 'untested' } },
  { id: 'R-30', project: 'p2', name: 'API 1.9.0 smoke', env: 'staging', release: 'r2', status: 'in_progress', by: 'u3', started: 8,
    results: { 'TC-121': 'pass', 'TC-122': 'pass', 'TC-123': 'untested' } },
  { id: 'R-29', project: 'p3', name: 'MOB 3.1.0 full regression', env: 'staging', release: 'r3', status: 'completed', by: 'u6', started: 52,
    results: { 'TC-131': 'pass', 'TC-132': 'pass', 'TC-133': 'pass' } },
  { id: 'R-27', project: 'p1', name: 'WEB 2.3.2 hotfix check', env: 'prod', release: 'r4', status: 'completed', by: 'u3', started: 340,
    results: { 'TC-101': 'pass', 'TC-103': 'pass', 'TC-111': 'pass', 'TC-113': 'pass' } },
  { id: 'R-26', project: 'p2', name: 'API nightly, 14 November', env: 'staging', release: null, status: 'completed', by: 'u6', started: 56,
    results: { 'TC-121': 'pass', 'TC-122': 'fail', 'TC-123': 'pass' } },
];
const RELEASES = [
  { id: 'r1', project: 'p1', name: 'WEB 2.4.0', target: '2026-11-24', status: 'in_progress', desc: 'New checkout flow and saved payment methods.' },
  { id: 'r2', project: 'p2', name: 'API 1.9.0', target: '2026-11-28', status: 'planned', desc: 'Decimal weights and webhook retry policy.' },
  { id: 'r3', project: 'p3', name: 'MOB 3.1.0', target: '2026-11-20', status: 'in_progress', desc: 'Tablet layout for proof of delivery.' },
  { id: 'r4', project: 'p1', name: 'WEB 2.3.2', target: '2026-11-02', status: 'released', desc: 'Hotfix for saved addresses.',
    summary: { headline: 'Shipped with no open risk', text: 'The hotfix closed the one linked bug and the hotfix check passed all 4 cases on production. Nothing open is linked to this release.', by: 'u2', at: '2 Nov 2026' } },
];


const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const user = id => USERS.find(u => u.id === id);
const initials = n => n.split(' ').map(x => x[0]).join('').slice(0, 2);
const avatar = (id, size) => { const u = user(id); if (!u) return ''; const i = USERS.indexOf(u); return `<span class="avatar" style="background:${AV[i % AV.length]}${size ? `;width:${size}px;height:${size}px` : ''}" aria-hidden="true">${initials(u.name)}</span>`; };
const who = id => id ? `<span class="who">${avatar(id)}<span>${esc(user(id).name)}</span></span>` : '<span class="muted">Unassigned</span>';
const ago = h => h < 1 ? 'just now' : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
const sevBadge = s => `<span class="badge sev-${s}"><span class="dot"></span>${SEV_NAME[s]}</span>`;
const stBadge = s => `<span class="badge st st-${s}">${STATUS_NAME[s]}</span>`;
const priTag = p => `<span class="pri ${p}" title="Priority ${p.toUpperCase()}">${p.toUpperCase()}</span>`;
const labelChips = ls => ls.map(l => `<span class="label-chip">${esc(LABELS[l])}</span>`).join(' ');
const readinessName = { ready: 'Ready', at_risk: 'At risk', blocked: 'Blocked' };
const readyBadge = r => `<span class="badge ${r}"><span class="dot"></span>${readinessName[r]}</span>`;
const runCounts = run => { const c = { pass: 0, fail: 0, blocked: 0, skipped: 0, untested: 0 }; Object.values(run.results).forEach(r => c[r]++); return c; };
const passRate = runs => { let p = 0, t = 0; runs.forEach(r => { const c = runCounts(r); p += c.pass; t += c.pass + c.fail + c.blocked; }); return t ? Math.round(100 * p / t) : null; };
const progressBar = c => { const total = Object.values(c).reduce((a, b) => a + b, 0); return `<div class="progress" role="img" aria-label="${c.pass} pass, ${c.fail} fail, ${c.blocked} blocked, ${c.skipped} skipped, ${c.untested} untested">${['pass', 'fail', 'blocked', 'skipped'].map(k => c[k] ? `<i style="width:${100 * c[k] / total}%;background:var(--res-${k})" data-tip="${c[k]} ${k}"></i>` : '').join('')}</div>`; };

function readiness(rel) {
  const bugs = BUGS.filter(b => b.release === rel.id && OPEN(b.status));
  const runs = RUNS.filter(r => r.release === rel.id);
  const crit = bugs.filter(b => b.sev === 'critical').length, high = bugs.filter(b => b.sev === 'high').length;
  const rate = passRate(runs), inProg = runs.filter(r => r.status === 'in_progress').length;
  const reasons = [];
  let status = 'ready';
  if (crit) reasons.push(`${crit} open Critical bug${crit > 1 ? 's' : ''}`);
  if (rate !== null && rate < 80) reasons.push(`Pass rate ${rate}% is below 80%`);
  if (reasons.length) status = 'blocked';
  const risk = [];
  if (high) risk.push(`${high} open High bug${high > 1 ? 's' : ''}`);
  if (rate !== null && rate >= 80 && rate < 95) risk.push(`Pass rate ${rate}% is below 95%`);
  if (inProg) risk.push(`${inProg} run${inProg > 1 ? 's' : ''} still in progress`);
  if (!runs.length) risk.push('No test runs linked');
  if (status === 'ready' && risk.length) status = 'at_risk';
  reasons.push(...risk);
  if (!reasons.length) reasons.push(`No open Critical or High bugs, pass rate ${rate}%`);
  return { status, reasons, rate, open: bugs.length, runs };
}
const fmtDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const A = ['org_admin', 'qa_lead', 'qa_engineer', 'developer', 'viewer'];
const PERM = {
  'project.manage': ['org_admin', 'qa_lead'],
  'bug.create': ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],
  'bug.sevpri': ['org_admin', 'qa_lead', 'qa_engineer'],
  'bug.assign': ['org_admin', 'qa_lead', 'qa_engineer'],
  'bug.delete': ['org_admin', 'qa_lead'],
  'bug.edit': ['org_admin', 'qa_lead', 'qa_engineer'],
  'comment.create': A,
  'attachment.upload': ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],
  'test.manage': ['org_admin', 'qa_lead', 'qa_engineer'],
  'release.manage': ['org_admin', 'qa_lead'],
  'ai.writer': ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],
  'ai.triage': ['org_admin', 'qa_lead', 'qa_engineer'],
  'ai.cases': ['org_admin', 'qa_lead', 'qa_engineer'],
  'ai.release': ['org_admin', 'qa_lead'],
  'ai.usage': ['org_admin', 'qa_lead'],
  'member.view': ['org_admin', 'qa_lead'],
  'member.manage': ['org_admin'],
  'settings.org': ['org_admin'],
  'label.manage': ['org_admin', 'qa_lead'],
  'audit.read': ['org_admin'],
};
const can = a => PERM[a].includes(S.role);
const me = () => ME_BY_ROLE[S.role];
function allowedTargets(bug) {
  if (S.role === 'viewer') return [];
  return TRANSITIONS.filter(([f, , roles]) => f === bug.status).filter(([, , roles]) => {
    if (S.role === 'org_admin' || S.role === 'qa_lead') return true;
    if (!roles.includes(S.role)) return false;
    if (S.role === 'developer') return bug.assignee === me() || bug.assignee === null;
    return true;
  }).map(([, t]) => t);
}
