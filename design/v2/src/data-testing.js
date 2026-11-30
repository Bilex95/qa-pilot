/* Part 4b data: test plans, milestones, exploratory sessions, automated (CI) runs, unmatched tests, flaky tests and the annotation sample.
   Rule (note 63): every figure is computed from the shared dataset (RUNS, CASES, BUGS, RELEASES, RP_HISTORY, passRate, runCounts).
   Plan progress reads RUNS, milestone progress reads the plans, session counts read the notes, run counts read the results, the flaky
   list reads RP_HISTORY (the same history the dashboard widget and the written reports use). The only typed values are small extras the
   dataset does not hold (planned runs that do not exist yet, session notes, CI results, owners and commits) and they are labelled here. */
Object.assign(PERM, {
  'plan.manage': ['org_admin', 'qa_lead'],
  'milestone.manage': ['org_admin', 'qa_lead'],
  'exploratory.create': ['org_admin', 'qa_lead', 'qa_engineer'],
  'attachment.annotate': ['org_admin', 'qa_lead', 'qa_engineer', 'developer'],
  'data.import': ['org_admin', 'qa_lead'],
  'case.flaky': ['org_admin', 'qa_lead', 'qa_engineer'],
  'case.flaky.clear': ['org_admin', 'qa_lead'],
});
/* Icons for this part (same style as icons.js; that file stays untouched) */
const tic = {
  play: I('<path d="M7 4l13 8-13 8z"/>'),
  pause: I('<path d="M8 5v14M16 5v14"/>'),
  stop: I('<rect x="6" y="6" width="12" height="12" rx="1"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  branch: I('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="9" r="2"/><path d="M6 7v10M18 11c0 4-6 3-12 6"/>'),
  bolt: I('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
  hand: I('<path d="M8 12V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 6-5 6-3 0-4-2-5-4l-2-4a1.5 1.5 0 0 1 3-1l1 2"/>'),
  cursor: I('<path d="M5 3l14 7-6 2-2 6z"/>'),
  arrow: I('<path d="M5 19L19 5M10 5h9v9"/>'),
  box: I('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
  text: I('<path d="M5 6h14M12 6v13M9 19h6"/>'),
  blur: I('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16M15 4v16"/>'),
  undo: I('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: I('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  zoomin: I('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 8v6M8 11h6"/>'),
  zoomout: I('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6"/>'),
  fit: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  question: I('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>'),
  bulb: I('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>'),
  note: I('<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/>'),
  camera: I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  flag: I('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  keyboard: I('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
  cloudoff: I('<path d="M7 18a5 5 0 0 1-.5-9.9A6 6 0 0 1 18 9a4 4 0 0 1 1 7.9"/><path d="M3 3l18 18"/>'),
};
const TODAY = '2026-11-16';
const ttDays = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(TODAY + 'T00:00:00Z')) / 864e5);
const ttPlural = (n, w, pl) => `${n} ${n === 1 ? w : (pl || w + 's')}`;
const ttDue = d => { const n = ttDays(d); return n < 0 ? `${ttPlural(-n, 'day')} over due` : n === 0 ? 'Due today' : `Due in ${ttPlural(n, 'day')}`; };
const ttDur = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${(Math.round(s * 10) / 10)} s`;
const ttClock = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/* ---- Test plans (typed: which runs a plan expects; a planned run without a run id is not created yet) ---- */
const TP_PLANS = [
  { id: 'pl1', name: 'WEB 2.4.0 release test plan', project: 'p1', release: 'r1', milestone: 'm1', owner: 'u2', suites: ['s1', 's2'], due: '2026-11-24', closed: false,
    scope: 'Checkout and account flows for the new checkout and saved payment methods. Full regression on staging, then a cross browser pass and an accessibility pass before the release.',
    risks: ['Discount codes are dropped after an address change (WEB-142), so the checkout suite cannot pass yet.', 'Safari 17 is covered by one tester only.'],
    planned: [{ run: 'R-31' }, { name: 'Cross browser pass', env: 'staging' }, { name: 'Accessibility pass', env: 'staging' }] },
  { id: 'pl2', name: 'API 1.9.0 release test plan', project: 'p2', release: 'r2', milestone: 'm2', owner: 'u10', suites: ['s3'], due: '2026-11-27', closed: false,
    scope: 'Tracking events endpoint with decimal weights and the webhook retry policy.',
    risks: ['The retry policy has one open High bug (API-87).'],
    planned: [{ run: 'R-30' }, { run: 'R-26' }, { name: 'Load check', env: 'staging' }] },
  { id: 'pl3', name: 'MOB 3.1.0 release test plan', project: 'p3', release: 'r3', milestone: 'm3', owner: 'u2', suites: ['s4'], due: '2026-11-19', closed: false,
    scope: 'Driver onboarding on phones and the new tablet layout for proof of delivery.',
    risks: ['Tablet devices are shared with another team until Thursday.'],
    planned: [{ run: 'R-29' }, { name: 'Tablet layout pass', env: 'staging' }] },
  { id: 'pl4', name: 'WEB 2.3.2 hotfix plan', project: 'p1', release: 'r4', milestone: 'm4', owner: 'u3', suites: ['s1', 's2'], due: '2026-11-02', closed: true,
    scope: 'Saved addresses hotfix. One production check of the checkout and account suites.',
    risks: [], planned: [{ run: 'R-27' }] },
  { id: 'pl5', name: 'Shipping API contract plan', project: 'p2', release: null, milestone: 'm5', owner: 'u10', suites: ['s3'], due: '2026-11-10', closed: false,
    scope: 'Contract tests for the public tracking and rates endpoints before partners upgrade.',
    risks: ['No run has started and the due date has passed.'],
    planned: [{ name: 'Contract tests', env: 'staging' }, { name: 'Webhook retry check', env: 'staging' }] },
  { id: 'pl6', name: 'Checkout redesign plan', project: 'p1', release: null, milestone: null, owner: 'u2', suites: ['s1'], due: '2026-12-08', closed: false,
    scope: 'Smoke and regression for the redesigned checkout, planned for the next sprint.',
    risks: [], planned: [{ name: 'Smoke run', env: 'staging' }, { name: 'Regression run', env: 'staging' }] },
];
const tpById = id => TP_PLANS.find(p => p.id === id);
const tpRuns = pl => pl.planned.filter(x => x.run).map(x => RUNS.find(r => r.id === x.run));
function tpProgress(pl) {
  const runs = tpRuns(pl), c = { pass: 0, fail: 0, blocked: 0, skipped: 0, untested: 0 };
  runs.forEach(r => { const k = runCounts(r); Object.keys(c).forEach(x => { c[x] += k[x]; }); });
  const total = Object.values(c).reduce((a, b) => a + b, 0), done = c.pass + c.fail + c.blocked + c.skipped;
  const completed = runs.filter(r => r.status === 'completed').length, planned = pl.planned.length;
  return { runs, counts: c, total, done, completed, planned, started: runs.length, rate: passRate(runs), pct: planned ? Math.round(100 * completed / planned) : 0 };
}
const TP_STATUS = { planned: 'Planned', progress: 'In progress', complete: 'Complete', overdue: 'Over due' };
function tpStatus(pl) {
  const g = tpProgress(pl);
  if (pl.closed || (g.completed === g.planned && g.planned)) return 'complete';
  if (ttDays(pl.due) < 0) return 'overdue';
  return g.started ? 'progress' : 'planned';
}
const tpCoverage = pl => { const ids = CASES.filter(c => pl.suites.includes(c.suite)).map(c => c.id); const hit = ids.filter(id => tpRuns(pl).some(r => id in r.results && r.results[id] !== 'untested')); return { ids, hit: hit.length, total: ids.length }; };
/* Requirement coverage of a plan: requirements linked (REQS in data-reports.js) to cases in the plan's suites */
const tpReqs = pl => { const c = tpCoverage(pl); return (typeof REQS !== 'undefined' ? REQS : []).filter(q => (q.cases || []).some(id => c.ids.includes(id))); };

/* ---- Milestones (typed: name, due date, which plans; progress and status are computed from the plans) ---- */
const MILESTONES = [
  { id: 'm1', name: 'WEB 2.4.0 beta freeze', due: '2026-11-20', plans: ['pl1'], desc: 'Checkout feature complete and the first regression run closed.' },
  { id: 'm2', name: 'API 1.9.0 launch', due: '2026-11-28', plans: ['pl2'], desc: 'Partners can upgrade to decimal weights.' },
  { id: 'm3', name: 'Driver app tablet release', due: '2026-11-20', plans: ['pl3'], desc: 'Tablet layout for proof of delivery in the stores.' },
  { id: 'm4', name: 'WEB 2.3.2 hotfix', due: '2026-11-02', plans: ['pl4'], desc: 'Saved addresses fix in production.' },
  { id: 'm5', name: 'Contract tests sign off', due: '2026-11-10', plans: ['pl5'], desc: 'Partner contract checks signed off by the QA Lead.' },
];
const msById = id => MILESTONES.find(m => m.id === id);
function msProgress(m) {
  const ps = m.plans.map(tpById), planned = ps.reduce((a, p) => a + p.planned.length, 0), done = ps.reduce((a, p) => a + tpProgress(p).completed, 0);
  return { planned, done, pct: planned ? Math.round(100 * done / planned) : 0 };
}
/* Rule: done at 100 percent; late when the due date has passed; at risk when 7 days or fewer are left and under half is done; otherwise on track. */
function msStatus(m) {
  const g = msProgress(m), n = ttDays(m.due);
  if (g.pct === 100) return 'done';
  if (n < 0) return 'late';
  if (n <= 7 && g.pct < 50) return 'risk';
  return 'track';
}
const MS_STATUS = { track: 'On track', risk: 'At risk', late: 'Late', done: 'Done' };
const MS_RULE = 'Done at 100 percent. Late when the due date has passed. At risk when 7 days or fewer are left and less than half of the planned runs are complete. Otherwise on track.';
const msReleases = m => [...new Set(m.plans.map(tpById).map(p => p.release).filter(Boolean))].map(id => RELEASES.find(r => r.id === id));

/* ---- Exploratory sessions (typed: charters and notes; counts, bugs and timer text are computed) ---- */
const EX_TYPES = { note: 'Note', question: 'Question', bug: 'Bug', idea: 'Idea' };
const EX_SESSIONS = [
  { id: 'ex1', charter: 'Explore discount codes when the delivery address changes', mission: 'Find out which discount codes survive an address change and what the customer sees when one is dropped.', area: 'Checkout', project: 'p1', tester: 'u3', box: 45, status: 'running', elapsed: 22,
    notes: [
      { at: 120, type: 'note', text: 'Started with SAVE10 on one parcel. Total shows 90.00 before the address change.' },
      { at: 360, type: 'question', text: 'Should an expired code be removed silently when the address changes?' },
      { at: 690, type: 'bug', text: 'SAVE10 disappears after choosing another saved address.', bug: 'WEB-142', shots: 1 },
      { at: 900, type: 'idea', text: 'Show a short message under the total when a code is removed.' },
      { at: 1140, type: 'note', text: 'With two codes only the first is kept. May be by design, ask product.' },
      { at: 1260, type: 'note', text: 'Summary page keeps the discount line when the page is reloaded.', shots: 1 },
    ] },
  { id: 'ex2', charter: 'Explore the tablet layout of proof of delivery', mission: 'Check signature, photo and note capture on a 10 inch tablet in both orientations.', area: 'Proof of delivery', project: 'p3', tester: 'u6', box: 60, status: 'planned', elapsed: 0, notes: [] },
  { id: 'ex3', charter: 'Explore webhook retry behaviour', mission: 'See how retries behave when an endpoint answers 410, 500 or never answers.', area: 'Webhooks', project: 'p2', tester: 'u3', box: 30, status: 'finished', elapsed: 33,
    notes: [
      { at: 180, type: 'note', text: 'Endpoint answering 500 is retried after 1, 5 and 30 minutes as documented.' },
      { at: 540, type: 'bug', text: 'An endpoint answering 410 is still retried forever.', bug: 'API-87', shots: 1 },
      { at: 1200, type: 'question', text: 'Is the retry cap per event or per endpoint?' },
      { at: 1740, type: 'idea', text: 'List disabled endpoints on the integrations page.' },
    ],
    debrief: { summary: 'Retry timing matches the written policy. A 410 answer should stop retries and does not (API-87). The retry cap is unclear in the documentation.', areas: ['Retry schedule', 'Disabled endpoint handling', 'Delivery log'], followups: ['Add a test case for a 410 answer', 'Ask the platform team about the retry cap'] } },
  { id: 'ex4', charter: 'Explore password reset edge cases', mission: 'Try expired, reused and parallel reset links.', area: 'Accounts', project: 'p1', tester: 'u6', box: 45, status: 'paused', elapsed: 18,
    notes: [
      { at: 150, type: 'note', text: 'Reset link works once, second use shows the expired page.' },
      { at: 600, type: 'question', text: 'Does a new link cancel the old one?' },
      { at: 1020, type: 'note', text: 'Two links requested in a row: both worked for a minute.' },
    ] },
  { id: 'ex5', charter: 'Explore saved addresses on mobile web', mission: 'Add, edit and delete addresses on a small screen.', area: 'Accounts', project: 'p1', tester: 'u6', box: 45, status: 'finished', elapsed: 45,
    notes: [
      { at: 240, type: 'note', text: 'Delete asks for confirmation on every address.' },
      { at: 900, type: 'idea', text: 'Allow dragging to set the default address.' },
      { at: 1700, type: 'note', text: 'A long street name wraps correctly.' },
    ],
    debrief: { summary: 'No defects found. The address form is usable on a 390 pixel wide screen.', areas: ['Add address', 'Delete address', 'Long text'], followups: ['Consider a default address shortcut'] } },
];
const exById = id => EX_SESSIONS.find(s => s.id === id);
const exBugs = s => s.notes.filter(n => n.type === 'bug').map(n => n.bug);
const EX_STATUS = { planned: 'Planned', running: 'Running', paused: 'Paused', finished: 'Finished' };
const exNote = at => ttClock(at);

/* ---- Automated runs (typed: CI results; counts, duration text and flaky marks are computed) ---- */
const CI_RUNS = [
  { id: 'R-34', project: 'p1', name: 'WEB main, CI build 2184', env: 'staging', branch: 'main', commit: '3fa9c1e', durS: 412, started: 3, by: 'u3',
    results: [
      { suite: 'Checkout', name: 'checkout applies a valid discount code', id: 'TC-101', status: 'pass', dur: 1.9 },
      { suite: 'Checkout', name: 'checkout recalculates total after address change', id: 'TC-103', status: 'fail', dur: 4.2, msg: 'AssertionError: expected total 85.50 but received 95.00', stack: ['at checkout.spec.ts:58:24', 'at Object.recalculate (pricing/total.ts:112:9)', 'at CartPage.changeAddress (pages/cart.ts:74:15)', 'at async Context.<anonymous> (checkout.spec.ts:55:5)'] },
      { suite: 'Checkout', name: 'checkout pays with a 3D Secure card', id: 'TC-104', status: 'pass', dur: 7.3 },
      { suite: 'Checkout', name: 'checkout with 100 parcels loads under 2 seconds', id: 'TC-105', status: 'pass', dur: 9.8 },
      { suite: 'Checkout', name: 'checkout remembers the last used card', id: null, status: 'pass', dur: 2.4 },
      { suite: 'Login and accounts', name: 'login with a valid account', id: 'TC-111', status: 'pass', dur: 1.2 },
      { suite: 'Login and accounts', name: 'login locks after 10 wrong passwords', id: 'TC-112', status: 'pass', dur: 6.1 },
      { suite: 'Login and accounts', name: 'login trims trailing spaces in the email', id: 'TC-114', status: 'skipped', dur: 0 },
      { suite: 'Login and accounts', name: 'account export my data link', id: null, status: 'fail', dur: 3.5, msg: 'TimeoutError: link "Export my data" not found within 3000 ms', stack: ['at account.spec.ts:31:18', 'at Page.click (playwright/page.ts:204:11)', 'at async Context.<anonymous> (account.spec.ts:29:5)'] },
      { suite: 'Login and accounts', name: 'login shows a banner after logout', id: null, status: 'pass', dur: 1.7 },
      { suite: 'Cart', name: 'cart keeps the order note field', id: null, status: 'skipped', dur: 0 },
    ] },
  { id: 'R-33', project: 'p2', name: 'API contract tests, CI build 2183', env: 'staging', branch: 'release/1.9', commit: 'b71d20a', durS: 96, started: 20, by: 'u6',
    results: [
      { suite: 'Shipment tracking API', name: 'list tracking events for a shipment', id: 'TC-121', status: 'pass', dur: 0.8 },
      { suite: 'Shipment tracking API', name: 'unknown shipment returns 404', id: 'TC-122', status: 'pass', dur: 0.6 },
      { suite: 'Shipment tracking API', name: 'events are ordered for multi leg shipments', id: 'TC-123', status: 'pass', dur: 1.4 },
    ] },
  { id: 'R-32', project: 'p3', name: 'MOB instrumented tests, CI build 2180', env: 'staging', branch: 'main', commit: '9e4c7d2', durS: 1260, started: 30, by: 'u6',
    results: [
      { suite: 'Driver onboarding', name: 'complete onboarding as a new driver', id: 'TC-131', status: 'pass', dur: 42 },
      { suite: 'Driver onboarding', name: 'licence photo step cannot be skipped', id: 'TC-132', status: 'fail', dur: 18.4, msg: 'AssertionError: Skip button is visible on the licence step', stack: ['at LicenceStepTest.kt:44', 'at androidx.test.espresso.ViewInteraction.check (ViewInteraction.java:171)'] },
      { suite: 'Driver onboarding', name: 'onboarding with low storage', id: 'TC-133', status: 'pass', dur: 55 },
    ] },
];
const ciById = id => CI_RUNS.find(r => r.id === id);
const ciCounts = r => { const c = { pass: 0, fail: 0, blocked: 0, skipped: 0, untested: 0 }; r.results.forEach(x => { c[x.status]++; }); return c; };
const ciRate = r => { const c = ciCounts(r), t = c.pass + c.fail; return t ? Math.round(100 * c.pass / t) : null; };
const ciUnmatched = r => r.results.filter(x => !x.id);
const ciFlakyId = id => !!id && rpIsFlaky(id);
const ciProject = r => PROJECTS.find(p => p.id === r.project);
/* Close name matches the picker offers for an unmatched result (typed: the closest case by words in the name) */
const CI_CLOSE = {
  'checkout remembers the last used card': [['TC-104', 'Pay with a 3D Secure card'], ['TC-101', 'Apply a valid discount code']],
  'account export my data link': [['TC-111', 'Sign in with a valid account']],
  'login shows a banner after logout': [['TC-111', 'Sign in with a valid account'], ['TC-113', 'Reset password from the email link']],
  'cart keeps the order note field': [['TC-105', 'Checkout with 100 parcels in the cart']],
};
const ciSuiteFor = r => SUITES.find(s => s.project === r.project);

/* ---- Flaky tests (typed: owner, last commit, known flaky marks; flip counts and rates are computed from RP_HISTORY) ---- */
const FK_EXTRA = {
  'TC-123': { owner: 'u10', commit: 'b71d20a', same: false, known: null },
  'TC-104': { owner: 'u3', commit: '3fa9c1e', same: true, known: null },
  'TC-105': { owner: 'u2', commit: '3fa9c1e', same: false, known: { by: 'u2', reason: 'Depends on a shared test database that is slow on Mondays. Tracked in the platform backlog.' } },
};
function fkRows() {
  return Object.keys(RP_HISTORY).filter(rpIsFlaky).map(id => {
    const h = RP_HISTORY[id], flips = rpFlips(h), x = FK_EXTRA[id] || { owner: 'u2', commit: '3fa9c1e', same: false, known: null }, c = CASES.find(k => k.id === id);
    const rate = Math.round(100 * flips / (h.length - 1));
    const runs = [...RUNS.filter(r => id in r.results).map(r => r.id), ...CI_RUNS.filter(r => r.results.some(y => y.id === id)).map(r => r.id)];
    return { id, title: c.title, hist: h, flips, rate, fail: rpFailRate(id), owner: x.owner, commit: x.commit, same: x.same, known: x.known, quarantine: !x.known && rate >= 60, runs };
  }).sort((a, b) => b.rate - a.rate);
}
const FK_DEFINITION = 'A test is flaky when it both passes and fails on the same commit, or when its result changes at least 3 times in its last 10 runs. The flake rate is the number of changes divided by the 9 possible changes in 10 runs.';

/* ---- Annotation sample: shapes on the sample screenshot (typed; view box 640 by 360) ---- */
const AN_SHAPES = [
  { id: 'a1', kind: 'box', x: 36, y: 152, w: 568, h: 34, color: 'danger', label: 'Box', alt: 'Red box around the line that should show the SAVE10 discount' },
  { id: 'a2', kind: 'arrow', x1: 520, y1: 264, x2: 520, y2: 194, color: 'danger', label: 'Arrow', alt: 'Red arrow pointing up at the discount line' },
  { id: 'a3', kind: 'text', x: 300, y: 292, text: 'Code gone after address change', color: 'info', label: 'Text label', alt: 'Blue text: Code gone after address change' },
  { id: 'a4', kind: 'blur', x: 56, y: 272, w: 200, h: 28, color: 'ink', label: 'Blur', alt: 'Blurred area over the shipper email address' },
];
const AN_COLORS = [['danger', 'Red', '--danger-solid'], ['info', 'Blue', '--info-solid'], ['success', 'Green', '--success-solid'], ['ink', 'Ink', '--text']];
const AN_TOOLS = [['select', 'Select', 'V'], ['arrow', 'Arrow', 'A'], ['box', 'Box', 'B'], ['text', 'Text label', 'T'], ['blur', 'Blur private data', 'U']];
