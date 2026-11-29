/* Part 4a data: written reports, share links, schedules, requirements, My work and the dashboard widgets.
   Rule (note 63): every number is computed here from the shared dataset in data.js (BUGS, RUNS, CASES, RELEASES, readiness()).
   A figure is never typed in twice: the report, the release page, the run page and the dashboard all read the same helpers. The only
   typed values are small extras the dataset does not hold (device lists, step text, case history, resolve times, the previous period)
   and they are labelled as such below. */
Object.assign(PERM, {
  'report.read': A,
  'report.create_release': ['org_admin', 'qa_lead'],
  'report.create_run': ['org_admin', 'qa_lead', 'qa_engineer'],
  'report.edit_draft': ['org_admin', 'qa_lead', 'qa_engineer'],
  'report.approve': ['org_admin', 'qa_lead'],
  'report.share': ['org_admin', 'qa_lead'],
  'report.schedule': ['org_admin', 'qa_lead'],
  'requirement.manage': ['org_admin', 'qa_lead'],
  'requirement.link': ['org_admin', 'qa_lead', 'qa_engineer'],
});

/* ---- Extras the dataset does not hold (fictional) ------------------------------------------------------------------------- */
const RP_RUN_ENV = {
  'R-31': 'Chrome 130 on Windows 11, Safari 17 on macOS 14, Firefox 132 on Windows 11',
  'R-30': 'API client 3.2, no browser',
  'R-29': 'Pixel 8 (Android 14), Galaxy Tab S9 (Android 14), iPhone 15 (iOS 18)',
  'R-27': 'Chrome 129 on Windows 11',
  'R-26': 'API client 3.2, no browser',
};
const RP_RUN_BUGS = { 'R-31': ['WEB-142', 'WEB-137'], 'R-26': ['API-87'], 'R-29': [], 'R-27': [], 'R-30': [] };
const RP_STEPS = {
  'WEB-142': ['Apply SAVE10 in the cart', 'Change the delivery address to another city', 'The total ignores the code'],
  'WEB-137': ['Pay with a 3D Secure test card', 'Decline once, then pay again', 'The second attempt fails'],
  'WEB-126': ['Sign in and fill the cart', 'Wait 30 minutes on the payment page', 'The session ends without a warning'],
  'API-87': ['Register a webhook that returns 410', 'Send a tracking event', 'Retries never stop'],
};
/* Last 10 results of a case, oldest first (P pass, F fail). Flips are counted in code. */
const RP_HISTORY = { 'TC-123': 'PFPPFPFPPP', 'TC-105': 'PPFPPPPFPP', 'TC-104': 'PFFPFPPFPF', 'TC-112': 'PPPPPPPPPP', 'TC-133': 'PPPPPFPPPP' };
const rpFlips = h => { let n = 0; for (let i = 1; i < h.length; i++) if (h[i] !== h[i - 1]) n++; return n; };
const rpIsFlaky = id => RP_HISTORY[id] && rpFlips(RP_HISTORY[id]) >= 3;
const rpFailRate = id => Math.round(100 * (RP_HISTORY[id].match(/F/g) || []).length / RP_HISTORY[id].length);

const QA_REPORTS = [
  { id: 'rep1', kind: 'release', subject: 'r1', status: 'draft', version: 1, owner: 'u2', template: 'Release QA report', snapH: 14, updatedH: 3, links: 0 },
  { id: 'rep2', kind: 'release', subject: 'r4', status: 'approved', version: 2, owner: 'u2', template: 'Release QA report', snapH: 100, updatedH: 100, links: 1, approvedBy: 'u1', approvedAt: '12 Nov 2026, 09:14' },
  { id: 'rep3', kind: 'run', subject: 'R-29', status: 'approved', version: 1, owner: 'u6', template: 'Test run report', snapH: 52, updatedH: 40, links: 0, approvedBy: 'u2', approvedAt: '14 Nov 2026, 16:40' },
  { id: 'rep4', kind: 'release', subject: 'r3', status: 'draft', version: 1, owner: 'u2', template: 'Release QA report', snapH: 30, updatedH: 20, links: 0 },
  { id: 'rep5', kind: 'run', subject: 'R-26', status: 'approved', version: 1, owner: 'u6', template: 'Test run report', snapH: 56, updatedH: 30, links: 1, approvedBy: 'u10', approvedAt: '15 Nov 2026, 11:05' },
];
const rpById = id => QA_REPORTS.find(r => r.id === id) || QA_REPORTS[0];
const rpStatus = r => r.status === 'approved' && r.links > 0 ? 'shared' : r.status;
const rpStatusName = { draft: 'Draft', approved: 'Approved', shared: 'Shared' };
const RP_VERDICT = { ship: ['Ship', 'ready'], risks: ['Ship with risks', 'at_risk'], no: ['Do not ship', 'blocked'] };
const sevRank = { critical: 0, high: 1, medium: 2, low: 3 };

/* ---- The data snapshot of one report: everything below is computed -------------------------------------------------------- */
function rpData(rep) {
  const isRel = rep.kind === 'release';
  const rel = isRel ? RELEASES.find(x => x.id === rep.subject) : null;
  const run1 = isRel ? null : RUNS.find(x => x.id === rep.subject);
  const runs = isRel ? RUNS.filter(r => r.release === rel.id) : [run1];
  const project = PROJECTS.find(p => p.id === (rel ? rel.project : run1.project));
  const name = rel ? rel.name : run1.name;
  const bugs = (isRel ? BUGS.filter(b => b.release === rel.id) : BUGS.filter(b => (RP_RUN_BUGS[run1.id] || []).includes(b.key)))
    .slice().sort((a, b) => (OPEN(b.status) - OPEN(a.status)) || (sevRank[a.sev] - sevRank[b.sev]) || a.key.localeCompare(b.key));
  const open = bugs.filter(b => OPEN(b.status));
  const counts = { pass: 0, fail: 0, blocked: 0, skipped: 0, untested: 0 };
  runs.forEach(r => { const c = runCounts(r); Object.keys(counts).forEach(k => { counts[k] += c[k]; }); });
  const rate = passRate(runs);
  let prev = null, prevRate = null;
  if (isRel) {
    prev = RELEASES.filter(x => x.project === rel.project && x.target < rel.target).sort((a, b) => b.target.localeCompare(a.target))[0] || null;
    if (prev) prevRate = passRate(RUNS.filter(r => r.release === prev.id));
  } else {
    const p = RUNS.filter(r => r.project === run1.project && r.id !== run1.id && r.status === 'completed' && r.started > run1.started).sort((a, b) => a.started - b.started)[0];
    if (p) { prev = { name: p.name }; prevRate = passRate([p]); }
  }
  const rd = isRel ? readiness(rel) : null;
  let key, reasons, rule;
  if (isRel) {
    key = { blocked: 'no', at_risk: 'risks', ready: 'ship' }[rd.status]; reasons = rd.reasons;
    rule = { no: 'Readiness rule failed: any open Critical bug, or a pass rate under 80%.', risks: 'Readiness warning: open High bugs, a pass rate under 95%, runs in progress, or no runs.', ship: 'All readiness rules passed: no open Critical bug, pass rate at least 95%.' }[key];
  } else {
    const warn = []; if (rate !== null && rate >= 80 && rate < 95) warn.push(`Pass rate ${rate}% is below 95%`); if (counts.untested) warn.push(`${counts.untested} case${counts.untested > 1 ? 's' : ''} not run`); if (counts.blocked) warn.push(`${counts.blocked} blocked`);
    const open1 = open.filter(b => b.sev === 'critical').length;
    if (open1 || (rate !== null && rate < 80)) { key = 'no'; reasons = [open1 ? `${open1} open Critical bug${open1 > 1 ? 's' : ''}` : `Pass rate ${rate}% is below 80%`, ...warn]; }
    else if (warn.length) { key = 'risks'; reasons = warn; } else { key = 'ship'; reasons = [`No open Critical or High bugs, pass rate ${rate}%`]; }
    rule = { no: 'Readiness rule failed: any open Critical bug, or a pass rate under 80%.', risks: 'Readiness warning: a pass rate under 95%, cases not run, or blocked cases.', ship: 'All readiness rules passed for this run.' }[key];
  }
  const caseIds = [...new Set(runs.flatMap(r => Object.keys(r.results)))];
  const suites = [...new Set(caseIds.map(c => CASES.find(x => x.id === c).suite))].map(s => SUITES.find(x => x.id === s).name);
  const envs = [...new Set(runs.map(r => r.env))];
  const devices = [...new Set(runs.map(r => RP_RUN_ENV[r.id]).filter(Boolean))];
  const testers = [...new Set(runs.map(r => r.by))];
  const lastStarted = Math.min(...runs.map(r => r.started));
  const notRun = caseIds.filter(c => runs.some(r => ['untested', 'blocked', 'skipped'].includes(r.results[c]))).map(c => ({ id: c, title: CASES.find(x => x.id === c).title, why: runs.map(r => r.results[c]).find(x => ['untested', 'blocked', 'skipped'].includes(x)) }));
  const flaky = caseIds.filter(rpIsFlaky).map(c => ({ id: c, title: CASES.find(x => x.id === c).title, flips: rpFlips(RP_HISTORY[c]) }));
  const sla = open.filter(slaBreached);
  const reopened = bugs.filter(b => b.status === 'reopened');
  const fixFirst = open.filter(b => b.sev === 'critical' || b.sev === 'high');
  const canWait = open.filter(b => b.sev === 'medium' || b.sev === 'low');
  const d = { rep, isRel, rel, run1, runs, project, name, bugs, open, counts, rate, prev, prevRate, rd, key, reasons, rule, caseIds, suites, envs, devices, testers, lastStarted, notRun, flaky, sla, reopened, fixFirst, canWait,
    crit: open.filter(b => b.sev === 'critical').length, high: open.filter(b => b.sev === 'high').length };
  d.text = rpText(d);
  d.figures = rpFigures(d);
  return d;
}
const rpPlural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function rpText(d) {
  const word = RP_VERDICT[d.key][0].toLowerCase();
  const delta = d.prevRate === null ? null : d.rate - d.prevRate;
  return {
    reason: `${d.name} is ${d.key === 'ship' ? 'ready to ship' : d.key === 'risks' ? 'fit to ship with risks' : 'not ready to ship'}: ${d.reasons.slice(0, 2).join(' and ').replace(/^./, c => c.toLowerCase())}. ${d.open.length} of ${d.bugs.length} linked bug${d.bugs.length === 1 ? '' : 's'} ${d.open.length === 1 ? 'is' : 'are'} still open and ${d.rate === null ? 'no cases were executed' : d.rate + '% of executed cases passed'}.`,
    results: `${d.counts.pass} passed, ${d.counts.fail} failed, ${d.counts.blocked} blocked and ${d.counts.skipped} skipped, with ${d.counts.untested} not run yet. ${delta === null ? 'There is no earlier ' + (d.isRel ? 'release' : 'run') + ' to compare with.' : `The pass rate is ${d.rate}%, ${delta === 0 ? 'the same as' : (delta > 0 ? 'up ' : 'down ') + Math.abs(delta) + ' points from'} ${d.prev.name} (${d.prevRate}%).`}`,
    risks: `${rpPlural(d.notRun.length, 'case')} not fully tested, ${rpPlural(d.flaky.length, 'flaky test')}, ${rpPlural(d.sla.length, 'SLA breach')} and ${rpPlural(d.reopened.length, 'reopened bug')}.`,
    recs: d.fixFirst.length ? `Fix ${d.fixFirst.map(b => b.key).join(', ')} before release. ${d.canWait.length ? d.canWait.map(b => b.key).join(', ') + ' can wait for the next release.' : 'Nothing else needs to wait.'}` : `No Critical or High bug is open. ${d.canWait.length ? d.canWait.map(b => b.key).join(', ') + ' can wait for the next release.' : 'Nothing is waiting.'}`,
    verdictWord: word,
  };
}
/* Every figure with where it came from: the panel "Figures checked against the data". */
function rpFigures(d) {
  const runSrc = `Test run results, ${d.runs.map(r => r.id).join(', ')}`;
  const bugSrc = d.isRel ? `Bugs linked to ${d.name}` : `Bugs raised from ${d.run1.id}`;
  const f = [['Cases passed', d.counts.pass, runSrc], ['Cases failed', d.counts.fail, runSrc], ['Cases blocked', d.counts.blocked, runSrc], ['Cases skipped', d.counts.skipped, runSrc], ['Cases not run', d.counts.untested, runSrc],
    ['Pass rate', d.rate === null ? 'n/a' : d.rate + '%', `${runSrc} (pass over pass, fail and blocked)`],
    ['Linked bugs', d.bugs.length, bugSrc], ['Open bugs', d.open.length, bugSrc], ['Open Critical bugs', d.crit, bugSrc], ['Open High bugs', d.high, bugSrc], ['SLA breaches', d.sla.length, `${bugSrc}, SLA rules`], ['Reopened bugs', d.reopened.length, bugSrc]];
  if (d.prevRate !== null) f.splice(6, 0, [`Pass rate of ${d.prev.name}`, d.prevRate + '%', `Test run results of ${d.prev.name}`]);
  return f;
}

/* ---- Versions (rep2 has two approved versions; the text of version 2 is the template plus one edited sentence) ---------------- */
function rpVersions(rep) {
  if (rep.status === 'draft' && rep.version === 1) return [];
  const d = rpData(rep);
  if (rep.id !== 'rep2') return [{ no: 1, by: rep.approvedBy, at: rep.approvedAt, change: 'First approval', verdict: d.key, text: d.text }];
  const v1 = { ...d.text, recs: d.text.recs };
  const v2 = { ...d.text, recs: d.text.recs.replace('Nothing is waiting.', 'Nothing is waiting. The saved address fix was checked on production by the hotfix run.'), reason: d.text.reason + ' The approver confirmed the hotfix scope with the release owner.' };
  return [
    { no: 2, by: 'u1', at: '12 Nov 2026, 09:14', change: 'Added the production check to the recommendations and a confirmation sentence to the reason.', verdict: d.key, text: v2 },
    { no: 1, by: 'u2', at: '5 Nov 2026, 14:20', change: 'First approval', verdict: d.key, text: v1 },
  ];
}
/* A small word diff (longest common subsequence). Returns [{k:'same'|'del'|'ins', t}] */
function rpDiff(a, b) {
  const x = a.split(' '), y = b.split(' ');
  const L = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < x.length && j < y.length) { if (x[i] === y[j]) { out.push({ k: 'same', t: x[i] }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { out.push({ k: 'del', t: x[i] }); i++; } else { out.push({ k: 'ins', t: y[j] }); j++; } }
  while (i < x.length) out.push({ k: 'del', t: x[i++] }); while (j < y.length) out.push({ k: 'ins', t: y[j++] });
  return out;
}

/* ---- Share links of rep2 (relative to NOW, 16 Nov 2026) ----------------------------------------------------------------------- */
const RP_LINKS = [
  { id: 'l1', prefix: 'qk7f3a', version: 2, created: '12 Nov 2026', expires: '19 Nov 2026', days: 3, lastViewed: '2 h ago', views: 14, anonymise: false, state: 'active' },
  { id: 'l2', prefix: 'mx91bd', version: 1, created: '5 Nov 2026', expires: '12 Nov 2026', days: 7, lastViewed: '9 d ago', views: 6, anonymise: false, state: 'expired' },
  { id: 'l3', prefix: 'p3wz0c', version: 2, created: '12 Nov 2026', expires: '12 Dec 2026', days: 30, lastViewed: '3 d ago', views: 2, anonymise: true, state: 'revoked' },
];
const RP_EXPIRY = [['1', '1 day'], ['7', '7 days (default)'], ['30', '30 days'], ['date', 'Choose a date, up to 90 days']];

/* ---- Schedules ------------------------------------------------------------------------------------------------------------------ */
const RP_SCHEDULES = [
  { id: 's1', project: 'p1', day: 'Monday', time: '08:00', paused: false, next: 'Mon 23 Nov 2026, 08:00', last: 'Mon 16 Nov 2026, 08:00', to: ['u2', 'u10'], kinds: 'Weekly summary report' },
  { id: 's2', project: 'p2', day: 'Friday', time: '16:30', paused: false, next: 'Fri 20 Nov 2026, 16:30', last: 'Fri 13 Nov 2026, 16:30', to: ['u2'], kinds: 'Weekly summary report' },
  { id: 's3', project: 'p3', day: 'Monday', time: '09:00', paused: true, next: 'Paused', last: 'Mon 2 Nov 2026, 09:00', to: ['u10', 'u3'], kinds: 'Weekly summary report' },
];
const RP_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/* ---- Requirements and coverage -------------------------------------------------------------------------------------------------- */
const REQS = [
  { id: 'q1', key: 'RQ-101', title: 'A discount code applies to the order total', project: 'p1', url: 'https://tracker.lumenfreight.test/spec/101', cases: ['TC-101', 'TC-102', 'TC-103'] },
  { id: 'q2', key: 'RQ-102', title: 'Card payments support 3D Secure', project: 'p1', url: '', cases: ['TC-104'] },
  { id: 'q3', key: 'RQ-103', title: 'Large carts stay usable', project: 'p1', url: '', cases: ['TC-105'] },
  { id: 'q4', key: 'RQ-104', title: 'Sign in locks after 10 wrong passwords', project: 'p1', url: 'https://tracker.lumenfreight.test/spec/104', cases: ['TC-111', 'TC-112'] },
  { id: 'q5', key: 'RQ-105', title: 'Password reset works from the email link', project: 'p1', url: '', cases: ['TC-113'] },
  { id: 'q6', key: 'RQ-106', title: 'Saved addresses scroll on small screens', project: 'p1', url: '', cases: [] },
  { id: 'q7', key: 'RQ-201', title: 'Tracking events are listed and ordered', project: 'p2', url: '', cases: ['TC-121', 'TC-122', 'TC-123'] },
  { id: 'q8', key: 'RQ-202', title: 'Webhook delivery stops after a 410 answer', project: 'p2', url: '', cases: [] },
  { id: 'q9', key: 'RQ-301', title: 'Drivers cannot skip the licence photo', project: 'p3', url: '', cases: ['TC-131', 'TC-132'] },
  { id: 'q10', key: 'RQ-302', title: 'Low storage is handled during onboarding', project: 'p3', url: '', cases: ['TC-133'] },
  { id: 'q11', key: 'RQ-303', title: 'Proof of delivery photos over 12 MB are refused', project: 'p3', url: '', cases: [] },
  { id: 'q12', key: 'RQ-304', title: 'The offline queue survives a force close', project: 'p3', url: '', cases: [] },
];
/* Latest result of a case: the newest run (smallest started) where the case was executed */
function latestResult(cid) {
  const hit = RUNS.slice().sort((a, b) => a.started - b.started).find(r => r.results[cid] && r.results[cid] !== 'untested');
  return hit ? hit.results[cid] : 'untested';
}
function reqStats(q) {
  const n = q.cases.length, pass = q.cases.filter(c => latestResult(c) === 'pass').length;
  return { n, pass, share: n ? Math.round(100 * pass / n) : null, covered: n > 0 };
}
function reqCoverage(projectId) {
  const list = projectId ? REQS.filter(q => q.project === projectId) : REQS;
  const covered = list.filter(q => q.cases.length).length;
  return { list, total: list.length, covered, pct: list.length ? Math.round(100 * covered / list.length) : 0, gaps: list.filter(q => !q.cases.length) };
}
const reqsOfCase = cid => REQS.filter(q => q.cases.includes(cid));

/* ---- Dashboard widgets (all computed from BUGS, RUNS, CASES, RELEASES) -------------------------------------------------------- */
const DB_RANGES = [['4', 'Last 4 weeks'], ['12', 'Last 12 weeks'], ['26', 'Last 26 weeks']];
function dbComponents() {
  const m = {}; BUGS.forEach(b => { const c = m[b.comp] = m[b.comp] || { comp: b.comp, project: b.project.key, opened: 0, closed: 0 }; c.opened++; if (!OPEN(b.status) || b.status === 'fixed') c.closed++; });
  return Object.values(m).sort((a, b) => b.opened - a.opened || a.comp.localeCompare(b.comp)).slice(0, 8);
}
/* Hours from created to fixed for resolved bugs (typed extra: the dataset keeps no resolve time) */
const DB_RESOLVE_H = { 'WEB-135': 22, 'WEB-138': 49, 'WEB-131': 70, 'WEB-128': 300, 'API-85': 11, 'API-82': 60, 'API-80': 180, 'API-77': 400, 'MOB-57': 36, 'MOB-52': 250, 'MOB-50': 520, 'WEB-133': 130, 'MOB-55': 90 };
const DB_PREV_MTTF = { critical: 20, high: 52, medium: 150, low: 340 }; // previous period, typed extra
function dbMttf() {
  return SEVS.map(([k, label]) => {
    const hs = BUGS.filter(b => b.sev === k && DB_RESOLVE_H[b.key] !== undefined).map(b => DB_RESOLVE_H[b.key]).sort((a, b) => a - b);
    const mean = hs.length ? Math.round(hs.reduce((a, b) => a + b, 0) / hs.length) : null;
    const median = hs.length ? hs[Math.floor((hs.length - 1) / 2)] : null;
    return { k, label, n: hs.length, mean, median, prev: DB_PREV_MTTF[k] };
  });
}
function dbReopen() {
  const resolved = BUGS.filter(b => ['fixed', 'ready_for_retest', 'verified', 'closed', 'reopened'].includes(b.status));
  const reopened = BUGS.filter(b => b.status === 'reopened');
  return { resolved: resolved.length, reopened: reopened.length, pct: Math.round(100 * reopened.length / resolved.length), weekly: [8, 12, 10, 15, 9, Math.round(100 * reopened.length / resolved.length)], keys: reopened.map(b => b.key) };
}
function dbFlaky() {
  return Object.keys(RP_HISTORY).filter(rpIsFlaky).map(id => ({ id, title: CASES.find(c => c.id === id).title, flips: rpFlips(RP_HISTORY[id]), fail: rpFailRate(id), hist: RP_HISTORY[id] })).sort((a, b) => b.flips - a.flips);
}
/* 14 daily readiness states per open release; the last one is today's value from readiness() */
const DB_READY_HIST = { r1: 'rrrrrrraaaabbb', r2: 'aaaaaaaaaaaaaa', r3: 'bbbbbbbbaaaaaa' };
function dbReadiness() {
  const code = { r: 'ready', a: 'at_risk', b: 'blocked' };
  return RELEASES.filter(r => r.status !== 'released').map(r => {
    const days = DB_READY_HIST[r.id].split('').map(c => code[c]); days[days.length - 1] = readiness(r).status;
    return { id: r.id, name: r.name, days };
  });
}
