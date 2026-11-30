/* ==========================================================================
   Part 4b, testing depth: test plans (SCR-60), plan detail (SCR-61), milestones (SCR-62), exploratory sessions (SCR-63) and the
   session runner (SCR-64). All figures come from data-testing.js, which reads the shared dataset (RUNS, CASES, BUGS, RELEASES, REQS).
   ========================================================================== */
const ttBadge = (kind, label, icon) => `<span class="badge tt-st tt-${kind}">${icon}${label}</span>`;
const tpIcon = { planned: tic.clock, progress: ic.refresh, complete: ic.check, overdue: ic.alert };
const tpChip = pl => { const s = tpStatus(pl); return ttBadge(s, TP_STATUS[s], tpIcon[s]); };
const msIcon = { track: ic.check, risk: ic.alert, late: tic.flag, done: ic.check };
const msChip = m => { const s = msStatus(m); return ttBadge(s, MS_STATUS[s], msIcon[s]); };
const tpPath = (pl, tail = '') => o('/plans/' + pl.id + tail);
const ttDo = (label, attrs, cls = 'btn') => `<button class="${cls}" data-action="tt-do" ${attrs}>${label}</button>`;
const ttState = (label, s, cls = 'btn') => `<button class="${cls}" data-action="tt-state" data-state="${s}">${label}</button>`;
const ttSel = (id, label, opts, cur, extra = '') => `<div class="field"><label for="${id}">${label}</label><select class="select" id="${id}" ${extra}>${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const ttPeople = () => USERS.filter(u => ['qa_lead', 'qa_engineer', 'org_admin'].includes(u.role)).map(u => [u.id, u.name]);
const ttDenied = (id, title, text) => setDialog({ id, title, body: `<div class="banner info">${ic.lock}<div><b>${text}</b> Ask a QA Lead or an Org Admin.</div></div>`, foot: `<button class="btn" data-action="set-close">Close</button>` });
const tpProgCell = pl => {
  const g = tpProgress(pl);
  return `<div class="tt-prog"><div class="tt-bar" role="img" aria-label="${g.completed} of ${g.planned} runs complete"><i style="width:${g.pct}%"></i></div><div class="small">${g.completed} of ${g.planned} runs complete</div><div class="xs muted">${g.done ? `${g.done} of ${g.total} cases executed, pass rate ${g.rate === null ? 'n/a' : g.rate + '%'}` : 'No cases executed yet'}</div></div>`;
};
const tpRelease = pl => pl.release ? RELEASES.find(r => r.id === pl.release) : null;
const tpForRelease = pl => { const r = tpRelease(pl), m = pl.milestone ? msById(pl.milestone) : null; return `${r ? `<a href="${o('/releases/' + r.id)}">${esc(r.name)}</a>` : '<span class="muted">No release</span>'}${m ? `<div class="xs muted">Milestone: <a href="${o('/plans/milestones')}">${esc(m.name)}</a></div>` : ''}`; };

/* ---- SCR-60 Test plans ---------------------------------------------------------------------------------------------------------------- */
function tpNewDialog() {
  if (!can('plan.manage')) return ttDenied('tpn', 'New test plan', 'Your role cannot create test plans.');
  const inv = S.state === 'create-invalid';
  const body = `<form class="stack" novalidate onsubmit="return false">
    <div class="field ${inv ? 'invalid' : ''}"><label for="tpn-name">Name</label><input class="input" id="tpn-name" ${inv ? 'aria-invalid="true" aria-describedby="tpn-name-e"' : 'aria-describedby="tpn-name-h"'} placeholder="WEB 2.5.0 release test plan">${inv ? fieldErr('tpn-name-e', 'Enter a name of 3 to 120 characters.') : '<div class="hint" id="tpn-name-h">Shown in the list and in the release report.</div>'}</div>
    <div class="grid g2">${ttSel('tpn-proj', 'Project', PROJECTS.map(p => [p.id, p.name]), 'p1')}${ttSel('tpn-rel', 'Release (optional)', [['', 'No release'], ...RELEASES.filter(r => r.project === 'p1').map(r => [r.id, r.name])], '')}</div>
    <div class="grid g2">${ttSel('tpn-ms', 'Milestone (optional)', [['', 'No milestone'], ...MILESTONES.map(m => [m.id, m.name])], '')}${ttSel('tpn-own', 'Owner', ttPeople(), me() && ttPeople().some(p => p[0] === me()) ? me() : 'u2')}</div>
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Scope: suites</legend>${SUITES.filter(s => s.project === 'p1').map(s => `<label class="checkbox"><input type="checkbox" ${s.id === 's1' ? 'checked' : ''}>${esc(s.name)}</label>`).join('')}</fieldset>
    <div class="field"><label for="tpn-runs">Planned runs</label><textarea class="textarea" id="tpn-runs" rows="3" placeholder="Smoke run&#10;Cross browser pass"></textarea><div class="hint">One name per line. You can link existing runs later.</div></div>
    <div class="field"><label for="tpn-due">Due date</label><input class="input" id="tpn-due" type="date" value="2026-12-04"></div></form>`;
  return setDialog({ id: 'tpn', title: 'New test plan', cls: 'sheet-md', body, foot: `<button class="btn" data-action="set-close">Cancel</button>${ttDo('Create plan', 'data-msg="Plan created" data-go="/plans/pl6"', 'btn primary')}` });
}
function scrPlans() {
  const canNew = can('plan.manage'), st = S.state;
  const head = pageHead('Test plans', 'Group runs toward a release, with a scope, a due date and one place to see progress.',
    `<a class="btn" href="${o('/plans/milestones')}">${tic.flag}Milestones</a>${canNew ? ttState(ic.plus + 'New plan', 'create', 'btn primary') : ''}`, `<a href="${o('/runs')}">Test runs</a> / Test plans`);
  const dlg = ['create', 'create-invalid'].includes(st) ? tpNewDialog() : '';
  const g = stateGate('table', 'test plans'); if (g) return head + g;
  if (st === 'empty') return head + emptyBox(ic.plan, 'No test plans yet', canNew ? 'A plan groups the runs you need before a release. Create one, choose its suites and add the runs as you start them.' : 'A QA Lead creates test plans. Once one exists you can follow its progress here.', canNew ? ttState(ic.plus + 'New plan', 'create', 'btn primary') : `<a class="btn" href="${o('/runs')}">Browse test runs</a>`) + dlg;
  const f = st === 'filtered' ? { q: 'web', status: 'progress', project: 'p1' } : st === 'filtered-empty' ? { q: 'mobile', status: 'complete', project: '' } : { q: '', status: '', project: '' };
  const rows = st === 'archived' ? [] : TP_PLANS.filter(p => (!f.q || p.name.toLowerCase().includes(f.q)) && (!f.status || tpStatus(p) === f.status) && (!f.project || p.project === f.project));
  const sel = (id, label, opts, cur) => `<label class="sr-only" for="${id}">${label}</label><select class="select" id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const bar = `<div class="filters" role="search" aria-label="Filter test plans"><label class="sr-only" for="tpf-q">Search plans</label><input class="input search-f" id="tpf-q" type="search" placeholder="Search by plan name" value="${esc(f.q)}">
    ${sel('tpf-st', 'Status', [['', 'All statuses'], ...Object.entries(TP_STATUS)], f.status)}${sel('tpf-pr', 'Project', [['', 'All projects'], ...PROJECTS.map(p => [p.id, p.name])], f.project)}
    <label class="checkbox"><input type="checkbox" ${st === 'archived' ? 'checked' : ''} data-action="tt-state" data-state="${st === 'archived' ? 'default' : 'archived'}">Show archived</label>
    ${f.q || f.status || st === 'archived' ? ttState('Clear filters', 'default', 'btn ghost') : ''}</div>`;
  let body;
  if (!rows.length) body = `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>${st === 'archived' ? 'No archived plans' : 'No plans match these filters'}</h2><p>${st === 'archived' ? 'Plans you archive are kept here and can be restored by a QA Lead.' : 'Try another status or clear the filters to see every plan.'}</p>${ttState('Clear filters', 'default')}</div>`;
  else body = `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Plan</th><th>Status</th><th>Release and milestone</th><th>Owner</th><th style="width:26%">Progress</th><th>Due</th></tr></thead><tbody>${rows.map(p => `<tr>
    <td class="title-cell"><a href="${tpPath(p)}">${esc(p.name)}</a><div class="xs muted">${esc(PROJECTS.find(x => x.id === p.project).name)}</div></td><td data-label="Status">${tpChip(p)}</td><td data-label="Release and milestone">${tpForRelease(p)}</td><td data-label="Owner">${who(p.owner)}</td><td data-label="Progress">${tpProgCell(p)}</td>
    <td data-label="Due" class="small">${fmtDate(p.due)}<div class="xs muted">${ttDays(p.due) < 0 && tpStatus(p) !== 'complete' ? ttDue(p.due) : tpStatus(p) === 'complete' ? 'Complete' : ttDue(p.due)}</div></td></tr>`).join('')}</tbody></table></div><div class="pager"><span class="grow" role="status">Showing ${rows.length} of ${TP_PLANS.length} plans</span><button class="btn sm" disabled>Previous</button><button class="btn sm" disabled>Next</button></div>`;
  return head + `<section class="panel">${bar}${body}</section>` + dlg;
}

/* ---- SCR-61 Test plan detail ---------------------------------------------------------------------------------------------------------- */
function tpSuiteStats(pl, sid) {
  const cs = CASES.filter(c => c.suite === sid), runs = tpRuns(pl); let ex = 0, pass = 0;
  cs.forEach(c => { const r = runs.map(x => x.results[c.id]).filter(v => v && v !== 'untested'); if (r.length) { ex++; if (r[0] === 'pass') pass++; } });
  return { name: SUITES.find(s => s.id === sid).name, total: cs.length, ex, pass };
}
function tpReqRows(pl) {
  const ids = CASES.filter(c => pl.suites.includes(c.suite)).map(c => c.id), runs = tpRuns(pl);
  return REQS.filter(q => q.project === pl.project).map(q => {
    const mine = q.cases.filter(id => ids.includes(id));
    const res = mine.map(id => runs.map(r => r.results[id]).find(v => v && v !== 'untested') || 'untested');
    const state = !q.cases.length ? 'gap' : !mine.length ? 'out' : res.includes('fail') ? 'fail' : res.every(v => v === 'pass') ? 'pass' : 'open';
    return { q, mine, state, pass: res.filter(v => v === 'pass').length };
  });
}
function tpDialogs(pl) {
  const st = S.state;
  if (st === 'add-run' || st === 'add-run-none' || st === 'add-run-error') {
    if (!can('plan.manage')) return ttDenied('tpa', 'Add a run', 'Your role cannot change a plan.');
    const free = RUNS.filter(r => r.project === pl.project && !pl.planned.some(x => x.run === r.id));
    const err = st === 'add-run-error', none = st === 'add-run-none';
    const opts = none ? [] : err ? RUNS.filter(r => r.project !== pl.project) : free;
    const body = none ? `<div class="state-box" style="padding:var(--sp-5)">${ic.run.replace('<svg', '<svg class="big"')}<h2>No other runs in this project</h2><p>Every run of ${esc(PROJECTS.find(p => p.id === pl.project).name)} is already in this plan. Start a new run, then add it here.</p><a class="btn primary" href="${o('/runs')}">Go to test runs</a></div>`
      : `<form class="stack" novalidate onsubmit="return false">${err ? `<div class="banner error" role="alert">${ic.alert}<div><b>${opts[0].id} belongs to another project.</b> A plan only takes runs of its own project. The server answered 422.</div></div>` : ''}
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Choose runs to link</legend>${opts.map((r, i) => `<label class="checkbox"><input type="checkbox" ${i === 0 ? 'checked' : ''}><span><b>${esc(r.name)}</b> <span class="mono xs">${r.id}</span><span class="xs muted" style="display:block">${r.status === 'completed' ? 'Completed' : 'In progress'}, ${runCounts(r).pass} passed</span></span></label>`).join('')}</fieldset>
      <p class="hint">The plan counts a run as complete when the run is completed.</p></form>`;
    return setDialog({ id: 'tpa', title: 'Add a run to the plan', cls: 'sheet-md', body, foot: `<button class="btn" data-action="set-close">Cancel</button>${none ? '' : ttDo('Add to plan', 'data-msg="Run added to the plan" data-state="default"', 'btn primary')}` });
  }
  if (st === 'close') {
    if (!can('plan.manage')) return ttDenied('tpc', 'Close plan', 'Your role cannot close a plan.');
    const open = tpRuns(pl).filter(r => r.status !== 'completed');
    const body = `<p>Closing marks <b>${esc(pl.name)}</b> as complete. Its figures stay as they are and you can still read it.</p>
      ${open.length ? `<div class="banner warn" role="alert">${ic.alert}<div><b>${ttPlural(open.length, 'run')} still in progress:</b> ${open.map(r => `<span class="mono">${r.id}</span>`).join(', ')}. ${open.length === 1 ? 'It stays' : 'They stay'} open and keep their results, but no new runs can be added.</div></div><label class="checkbox"><input type="checkbox" id="tpc-ok"> Close the plan even though ${open.length === 1 ? 'a run is' : 'runs are'} still in progress</label>` : `<div class="banner ok">${ic.check}<div>Every linked run is completed.</div></div>`}`;
    return setDialog({ id: 'tpc', title: 'Close this plan?', body, foot: `<button class="btn" data-action="set-close">Keep it open</button>${ttDo('Close plan', 'data-msg="Plan closed" data-state="complete"', 'btn primary')}` });
  }
  return '';
}
function scrPlan(id) {
  const st = S.state;
  const pl = st === 'planned' ? tpById('pl6') : st === 'complete' ? tpById('pl4') : st === 'overdue' ? tpById('pl5') : tpById(id);
  if (!pl) return scrNotFound();
  const crumbs = `<a href="${o('/plans')}">Test plans</a> / ${esc(pl.name)}`;
  const editing = ['edit', 'edit-invalid', 'saving', 'saved', 'save-error'].includes(st);
  const status = tpStatus(pl), canM = can('plan.manage');
  const actions = canM && status !== 'complete' ? `${editing ? '' : ttState(ic.sliders + 'Edit plan', 'edit')}${ttState(ic.plus + 'Add run', 'add-run')}${ttState(ic.check + 'Close plan', 'close', 'btn')}` : canM ? ttState(ic.plus + 'Add run', 'add-run') : '';
  const head = pageHead(`${esc(pl.name)}`, `${tpChip(pl)} <span class="small">${esc(PROJECTS.find(p => p.id === pl.project).name)}. Owner ${esc(user(pl.owner).name)}. ${tpStatus(pl) === 'complete' ? 'Complete.' : ttDue(pl.due) + '.'}</span>`, actions, crumbs);
  const g = stateGate('detail', 'this plan'); if (g) return head + g;
  const gp = tpProgress(pl), rel = tpRelease(pl), ms = pl.milestone ? msById(pl.milestone) : null;
  const inv = st === 'edit-invalid';
  const bar = { edit: 'dirty', 'edit-invalid': 'error', saving: 'saving', saved: 'saved', 'save-error': 'error' }[st] || '';
  const banner = status === 'overdue' ? `<div class="banner error" role="alert">${ic.alert}<div><b>Over due by ${-ttDays(pl.due)} days.</b> ${gp.started ? 'Some runs are still open.' : 'No run has started.'} Move the due date, start the runs, or close the plan.</div></div>` : status === 'planned' ? `<div class="banner info">${ic.info}<div><b>Not started.</b> No run is linked yet. Create the planned runs when testing begins, or add an existing run.</div></div>` : status === 'complete' ? `<div class="banner ok">${ic.check}<div><b>Complete.</b> ${pl.closed ? 'This plan was closed.' : 'Every planned run is completed.'} The figures below are final.</div></div>` : '';
  const stErr = st === 'save-error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>The plan could not be saved.</b> The server did not answer. Your changes are still in the form. Try again.</div></div>` : '';
  const details = editing ? `<section class="panel"><div class="panel-head"><h2>Plan details</h2></div><div class="panel-body stack">
      <div class="field ${inv ? 'invalid' : ''}"><label for="tpe-name">Name</label><input class="input" id="tpe-name" value="${inv ? '' : esc(pl.name)}" ${inv ? 'aria-invalid="true" aria-describedby="tpe-name-e"' : ''}>${inv ? fieldErr('tpe-name-e', 'Enter a name of 3 to 120 characters.') : ''}</div>
      <div class="field"><label for="tpe-scope">Scope</label><textarea class="textarea" id="tpe-scope" rows="3">${esc(pl.scope)}</textarea></div>
      <div class="grid g2"><div class="field"><label for="tpe-due">Due date</label><input class="input" id="tpe-due" type="date" value="${pl.due}"></div>${ttSel('tpe-own', 'Owner', ttPeople(), pl.owner)}</div>
      <div class="grid g2">${ttSel('tpe-rel', 'Release', [['', 'No release'], ...RELEASES.filter(r => r.project === pl.project).map(r => [r.id, r.name])], pl.release || '')}${ttSel('tpe-ms', 'Milestone', [['', 'No milestone'], ...MILESTONES.map(m => [m.id, m.name])], pl.milestone || '')}</div></div></section>`
    : `<section class="panel tt-sec"><div class="panel-head"><h2>Scope</h2></div><div class="panel-body stack"><p>${esc(pl.scope)}</p><dl class="tt-meta"><div><dt>Suites</dt><dd>${pl.suites.map(s => esc(SUITES.find(x => x.id === s).name)).join(', ')}</dd></div><div><dt>Due</dt><dd>${fmtDate(pl.due)}</dd></div><div><dt>Owner</dt><dd>${who(pl.owner)}</dd></div></dl></div></section>`;
  const tiles = `<section class="readout" aria-label="Plan progress"><div><div class="num">${gp.completed} of ${gp.planned}</div><div class="cap">Runs complete</div></div><div><div class="num">${gp.done}</div><div class="cap">Cases executed</div><div class="sub">of ${gp.total}</div></div><div class="${gp.counts.fail ? 'alert' : ''}"><div class="num">${gp.counts.fail}</div><div class="cap">Failed</div></div><div><div class="num">${gp.rate === null ? 'n/a' : gp.rate + '%'}</div><div class="cap">Pass rate</div></div></section>`;
  const suiteRows = pl.suites.map(sid => { const s = tpSuiteStats(pl, sid); return `<div class="tt-suite-row"><div><b>${esc(s.name)}</b><div class="xs muted">${ttPlural(s.total, 'case')} in the suite</div></div><div><div class="tt-bar" role="img" aria-label="${esc(s.name)}: ${s.ex} of ${s.total} cases executed, ${s.pass} passed"><i style="width:${s.total ? 100 * s.ex / s.total : 0}%"></i></div><div class="xs">${s.ex} of ${s.total} executed, ${s.pass} passed</div></div></div>`; }).join('');
  const runItems = pl.planned.map(x => {
    if (x.run) { const r = RUNS.find(k => k.id === x.run), c = runCounts(r); return `<li><div><a href="${o('/runs/' + r.id)}"><b>${esc(r.name)}</b></a> <span class="mono xs">${r.id}</span><div class="xs muted">${r.env}, started ${ago(r.started)}</div></div><div>${progressBar(c)}<div class="xs muted" style="margin-top:4px">${c.pass + c.fail + c.blocked + c.skipped} of ${Object.keys(r.results).length} executed, pass rate ${passRate([r])}%</div></div><span class="badge ${r.status === 'completed' ? 'st-verified' : 'st-in_progress'}">${r.status === 'completed' ? 'Completed' : 'In progress'}</span></li>`; }
    return `<li><div class="tt-todo"><b>${esc(x.name)}</b><div class="xs muted">Planned on ${x.env}. Not created yet.</div></div><div class="xs muted">No results yet</div>${can('test.manage') ? `<a class="btn sm" href="${o('/runs')}">Create run</a>` : '<span class="badge tt-st tt-planned">' + tic.clock + 'Planned</span>'}</li>`;
  }).join('');
  const reqRows = tpReqRows(pl), covered = reqRows.filter(r => ['pass', 'fail', 'open'].includes(r.state)), gaps = reqRows.filter(r => r.state === 'gap');
  const reqLabel = { pass: ['Passing', 'res-pass', ic.check], fail: ['Failing', 'res-fail', ic.x], open: ['Not all run', 'res-untested', tic.clock], out: ['Other suite', 'res-untested', ic.info], gap: ['No cases', 'res-fail', ic.alert] };
  const reqTbl = reqRows.length ? `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Requirement</th><th>Cases in this plan</th><th>Result</th></tr></thead><tbody>${reqRows.map(r => { const [w, k, i] = reqLabel[r.state]; return `<tr><td class="title-cell"><a href="${o('/requirements')}"><span class="mono">${r.q.key}</span></a> ${esc(r.q.title)}</td><td data-label="Cases in this plan">${r.mine.length ? r.mine.map(c => `<a class="mono" href="${o('/tests/cases/' + c)}">${c}</a>`).join(', ') : '<span class="muted">None</span>'}</td><td data-label="Result"><span class="res ${k}">${w}</span></td></tr>`; }).join('')}</tbody></table></div>` : `<p class="small muted" style="padding:var(--sp-4)">No requirements are recorded for this project.</p>`;
  const reports = rel ? QA_REPORTS.filter(r => r.kind === 'release' && r.subject === rel.id && rpVisible(r)) : [];
  const rep = reports.find(r => r.status === 'approved') || reports[0];
  const aside = `<aside class="stack">
    <section class="panel"><div class="panel-head"><h3>Release</h3></div><div class="panel-body stack">${rel ? `<div><a href="${o('/releases/' + rel.id)}"><b>${esc(rel.name)}</b></a><div class="small muted">Target ${fmtDate(rel.target)}</div></div><div>${readyBadge(readiness(rel).status)}</div><p class="small">${esc(readiness(rel).reasons.join('. '))}</p>` : `<p class="small muted">This plan is not linked to a release. Edit the plan to link one.</p>`}</div></section>
    <section class="panel"><div class="panel-head"><h3>Milestone</h3></div><div class="panel-body stack">${ms ? `<div><a href="${o('/plans/milestones')}"><b>${esc(ms.name)}</b></a><div class="small muted">Due ${fmtDate(ms.due)}</div></div><div>${msChip(ms)}</div>` : '<p class="small muted">No milestone. Link one when you edit the plan.</p>'}</div></section>
    <section class="panel"><div class="panel-head"><h3>Written report</h3></div><div class="panel-body stack">${rep ? `<div><a href="${rpPath(rep)}"><b>${esc(rpTitleOf(rpData(rep)))}</b></a><div class="small muted">Version ${rep.version}</div></div><div>${rpChip(rep)}</div>` : `<p class="small muted">${rel ? 'No written report for this release yet.' : 'A written report needs a release.'}</p>${rel && can('report.create_release') ? `<a class="btn sm" href="${o('/releases/' + rel.id + '?state=report-new')}">${ic.report}Write QA report</a>` : ''}`}</div></section>
    <section class="panel"><div class="panel-head"><h3>Risks</h3></div><div class="panel-body">${pl.risks.length ? `<ul class="rp-list">${pl.risks.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<p class="small muted">No risks recorded.</p>'}</div></section></aside>`;
  const main = `<div class="stack">${banner}${stErr}${details}${tiles}
    <section class="panel tt-sec"><div class="panel-head"><h2>Progress by suite</h2></div><div class="panel-body tt-suites">${suiteRows}</div></section>
    <section class="panel tt-sec"><div class="panel-head"><h2>${rel ? `Runs toward ${esc(rel.name)}` : 'Planned runs'}</h2><span class="small muted">${ttPlural(pl.planned.length, 'run')}</span></div><div class="panel-body"><ul class="tt-runlist">${runItems}</ul></div></section>
    <section class="panel tt-sec"><div class="panel-head"><h2>Requirement coverage</h2><span class="small muted">${covered.length} of ${reqRows.length} covered by this plan${gaps.length ? `, ${gaps.length} with no cases` : ''}</span></div>${reqTbl}</section></div>`;
  const form = editing ? `<form data-dirty novalidate onsubmit="return false"><div class="split">${main}${aside}</div>${saveBar(bar)}</form>` : `<div class="split">${main}${aside}</div>`;
  return head + form + tpDialogs(pl);
}

/* ---- SCR-62 Milestones ---------------------------------------------------------------------------------------------------------------- */
function msDialog() {
  const st = S.state;
  if (!['create', 'create-invalid', 'edit'].includes(st)) return '';
  if (!can('milestone.manage')) return ttDenied('msd', 'Milestone', 'Your role cannot change milestones.');
  const edit = st === 'edit', m = edit ? MILESTONES[0] : null, inv = st === 'create-invalid';
  const body = `<form class="stack" novalidate onsubmit="return false">
    <div class="field ${inv ? 'invalid' : ''}"><label for="msd-name">Name</label><input class="input" id="msd-name" value="${edit ? esc(m.name) : ''}" ${inv ? 'aria-invalid="true" aria-describedby="msd-name-e"' : ''} placeholder="WEB 2.5.0 beta freeze">${inv ? fieldErr('msd-name-e', 'Enter a name of 3 to 120 characters.') : ''}</div>
    <div class="field ${inv ? 'invalid' : ''}"><label for="msd-due">Due date</label><input class="input" id="msd-due" type="date" value="${edit ? m.due : ''}" ${inv ? 'aria-invalid="true" aria-describedby="msd-due-e"' : ''}>${inv ? fieldErr('msd-due-e', 'Choose a due date.') : ''}</div>
    <div class="field"><label for="msd-desc">Description (optional)</label><textarea class="textarea" id="msd-desc" rows="2">${edit ? esc(m.desc) : ''}</textarea></div>
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Linked plans</legend>${TP_PLANS.map(p => `<label class="checkbox"><input type="checkbox" ${edit && m.plans.includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</fieldset>
    ${ttSel('msd-rel', 'Link to a release (optional)', [['', 'No release'], ...RELEASES.map(r => [r.id, r.name])], edit ? 'r1' : '')}
    <p class="hint">Status is worked out from the due date and the progress of the linked plans. You do not set it by hand.</p></form>`;
  return setDialog({ id: 'msd', title: edit ? 'Edit milestone' : 'New milestone', cls: 'sheet-md', body, foot: `<button class="btn" data-action="set-close">Cancel</button>${ttDo(edit ? 'Save milestone' : 'Create milestone', `data-msg="${edit ? 'Milestone saved' : 'Milestone created'}" data-state="default"`, 'btn primary')}` });
}
function scrMilestones() {
  const canM = can('milestone.manage'), st = S.state;
  const head = pageHead('Milestones', 'Dates that matter, with the progress of the plans and runs behind them.', canM ? ttState(ic.plus + 'New milestone', 'create', 'btn primary') : '', `<a href="${o('/plans')}">Test plans</a> / Milestones`);
  const g = stateGate('table', 'milestones'); if (g) return head + g;
  const dlg = msDialog();
  if (st === 'empty') return head + emptyBox(tic.flag, 'No milestones yet', canM ? 'A milestone is a date with plans and releases attached. Create one and link the plans that must be done by then.' : 'A QA Lead creates milestones. Once one exists you can follow it here.', canM ? ttState(ic.plus + 'New milestone', 'create', 'btn primary') : `<a class="btn" href="${o('/plans')}">Browse test plans</a>`) + dlg;
  const list = MILESTONES.slice().sort((a, b) => a.due.localeCompare(b.due));
  const tl = `<section class="panel"><div class="panel-head"><h2>Timeline</h2><span class="small muted">Earliest first. Today is ${fmtDate(TODAY)}.</span></div><div class="panel-body"><ol class="ms-tl" aria-label="Milestones in date order">${list.map(m => { const g2 = msProgress(m), s = msStatus(m); return `<li class="${s}"><span class="ms-date">${fmtDate(m.due)}</span><span><b>${esc(m.name)}</b><span class="xs muted" style="display:block">${s === 'done' ? 'Done' : ttDue(m.due)}. ${g2.done} of ${g2.planned} planned runs complete.</span></span>${msChip(m)}</li>`; }).join('')}</ol><p class="xs muted ms-rule"><b>How status is worked out:</b> ${MS_RULE}</p></div></section>`;
  const tbl = `<section class="panel"><div class="panel-head"><h2>All milestones</h2></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Milestone</th><th>Due</th><th>Plans and runs</th><th>Release</th><th style="width:20%">Progress</th><th>Status</th>${canM ? '<th><span class="sr-only">Actions</span></th>' : ''}</tr></thead><tbody>${list.map(m => { const g2 = msProgress(m), ps = m.plans.map(tpById), runs = ps.reduce((a, p) => a + tpRuns(p).length, 0), rels = msReleases(m);
    return `<tr><td class="title-cell"><b>${esc(m.name)}</b><div class="xs muted">${esc(m.desc)}</div></td><td data-label="Due">${fmtDate(m.due)}<div class="xs muted">${msStatus(m) === 'done' ? 'Done' : ttDue(m.due)}</div></td><td data-label="Plans and runs">${ps.map(p => `<a href="${tpPath(p)}">${esc(p.name)}</a>`).join('<br>')}<div class="xs muted">${ttPlural(runs, 'run')} created</div></td><td data-label="Release">${rels.length ? rels.map(r => `<a href="${o('/releases/' + r.id)}">${esc(r.name)}</a>`).join(', ') : '<span class="muted">None</span>'}</td>
    <td data-label="Progress"><div class="tt-bar" role="img" aria-label="${g2.done} of ${g2.planned} planned runs complete"><i style="width:${g2.pct}%"></i></div><div class="xs">${g2.done} of ${g2.planned} runs complete</div></td><td data-label="Status">${msChip(m)}</td>${canM ? `<td data-label="Actions">${ttState('Edit', 'edit', 'btn sm')}</td>` : ''}</tr>`; }).join('')}</tbody></table></div></section>`;
  return head + `<div class="stack">${tl}${tbl}</div>` + dlg;
}

/* ---- SCR-63 Exploratory sessions -------------------------------------------------------------------------------------------------------- */
const exChip = s => ttBadge(s, EX_STATUS[s], { planned: tic.clock, running: tic.play, paused: tic.pause, finished: ic.check }[s]);
const exPath = (s, tail = '') => o('/exploratory/' + s.id + tail);
function exNewDialog() {
  if (!can('exploratory.create')) return ttDenied('exn', 'New session', 'Your role cannot start sessions. Developers and Viewers read them.');
  const inv = S.state === 'create-invalid';
  const body = `<form class="stack" novalidate onsubmit="return false">
    <div class="field ${inv ? 'invalid' : ''}"><label for="exn-goal">Charter: what do you want to find out?</label><textarea class="textarea" id="exn-goal" rows="2" ${inv ? 'aria-invalid="true" aria-describedby="exn-goal-e"' : 'aria-describedby="exn-goal-h"'} placeholder="Explore saved addresses when the postcode is missing"></textarea>${inv ? fieldErr('exn-goal-e', 'Write a charter of 10 to 300 characters so the debrief has something to answer.') : '<div class="hint" id="exn-goal-h">One sentence. It stays pinned at the top of the session.</div>'}</div>
    <div class="grid g2">${ttSel('exn-proj', 'Project', PROJECTS.map(p => [p.id, p.name]), 'p1')}<div class="field"><label for="exn-area">Area</label><input class="input" id="exn-area" placeholder="Checkout"></div></div>
    <div class="grid g2">${ttSel('exn-box', 'Time box', [['30', '30 minutes'], ['45', '45 minutes (default)'], ['60', '60 minutes'], ['90', '90 minutes']], '45')}${ttSel('exn-rel', 'Release (optional)', [['', 'No release'], ...RELEASES.map(r => [r.id, r.name])], '')}</div></form>`;
  return setDialog({ id: 'exn', title: 'New exploratory session', cls: 'sheet-md', body, foot: `<button class="btn" data-action="set-close">Cancel</button>${ttDo('Create session', 'data-msg="Session created. Start it when you are ready." data-go="/exploratory/ex2"', 'btn primary')}` });
}
function scrExploratory() {
  const st = S.state, canN = can('exploratory.create');
  const head = pageHead('Exploratory sessions', 'Timed sessions with a charter, notes, screenshots and the bugs they raise.', canN ? ttState(ic.plus + 'New session', 'create', 'btn primary') : '');
  const g = stateGate('table', 'exploratory sessions'); if (g) return head + g;
  const dlg = ['create', 'create-invalid'].includes(st) ? exNewDialog() : '';
  if (st === 'empty') return head + emptyBox(ic.compass, 'No exploratory sessions yet', canN ? 'Write a charter, set a time box and start exploring. Notes, screenshots and bugs stay with the session.' : 'QA roles run sessions. Once one has been recorded you can read its notes and findings here.', canN ? ttState(ic.plus + 'New session', 'create', 'btn primary') : `<a class="btn" href="${o('/runs')}">Browse test runs</a>`) + dlg;
  const f = st === 'filtered' ? { status: 'finished', project: 'p2', q: 'webhook' } : st === 'filtered-empty' ? { status: 'paused', project: 'p3', q: '' } : { status: '', project: '', q: '' };
  const rows = EX_SESSIONS.filter(s => (!f.status || s.status === f.status) && (!f.project || s.project === f.project) && (!f.q || s.charter.toLowerCase().includes(f.q)));
  const sel = (id, label, opts, cur) => `<label class="sr-only" for="${id}">${label}</label><select class="select" id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const bar = `<div class="filters" role="search" aria-label="Filter sessions"><label class="sr-only" for="exf-q">Search charters</label><input class="input search-f" id="exf-q" type="search" placeholder="Search by charter" value="${esc(f.q)}">
    ${sel('exf-st', 'Status', [['', 'All statuses'], ...Object.entries(EX_STATUS)], f.status)}${sel('exf-pr', 'Project', [['', 'All projects'], ...PROJECTS.map(p => [p.id, p.name])], f.project)}${sel('exf-te', 'Tester', [['', 'Any tester'], ...USERS.filter(u => ['qa_lead', 'qa_engineer'].includes(u.role)).map(u => [u.id, u.name])], '')}
    ${f.status || f.q ? ttState('Clear filters', 'default', 'btn ghost') : ''}</div>`;
  const body = rows.length ? `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Charter</th><th>Tester</th><th>Time box</th><th>Status</th><th>Bugs raised</th><th>Notes</th></tr></thead><tbody>${rows.map(s => { const bugs = exBugs(s); return `<tr>
    <td class="title-cell"><a href="${exPath(s)}">${esc(s.charter)}</a><div class="xs muted">${esc(s.area)}, ${esc(PROJECTS.find(p => p.id === s.project).name)}</div></td><td data-label="Tester">${who(s.tester)}</td>
    <td data-label="Time box">${s.box} min<div class="xs muted">${s.status === 'planned' ? 'Not started' : `${s.elapsed} min used`}</div></td><td data-label="Status">${exChip(s.status)}</td>
    <td data-label="Bugs raised">${bugs.length ? bugs.map(k => `<a class="mono" href="${o('/bugs/' + k)}">${k}</a>`).join(', ') : '<span class="muted">None</span>'}</td><td data-label="Notes">${s.notes.length}</td></tr>`; }).join('')}</tbody></table></div><div class="pager"><span class="grow" role="status">Showing ${rows.length} of ${EX_SESSIONS.length} sessions</span><button class="btn sm" disabled>Previous</button><button class="btn sm" disabled>Next</button></div>`
    : `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No sessions match these filters</h2><p>Try another status or clear the filters to see every session.</p>${ttState('Clear filters', 'default')}</div>`;
  return head + `<section class="panel">${bar}${body}</section>` + dlg;
}

/* ---- SCR-64 Exploratory session runner ------------------------------------------------------------------------------------------------ */
const EX_SHORTCUTS = [['Alt + N', 'Note'], ['Alt + Q', 'Question'], ['Alt + B', 'Bug'], ['Alt + I', 'Idea'], ['Alt + S', 'Add a screenshot'], ['Alt + R', 'Raise a bug'], ['Ctrl + Enter', 'Add the note']];
const exTypeIcon = { note: tic.note, question: tic.question, bug: ic.bug, idea: tic.bulb };
function exShortcutHelp() {
  return `<details class="help-pop"><summary aria-label="Keyboard shortcuts for notes">${tic.keyboard}Shortcuts</summary><div class="help-body" role="group" aria-label="Keyboard shortcuts"><p><b>Add notes without leaving the keyboard.</b></p><table class="t" style="margin-top:8px"><tbody>${EX_SHORTCUTS.map(([k, t]) => `<tr><td><kbd class="tt-kbd">${k}</kbd></td><td>${t}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function exThumbs(n, canAnnotate) {
  return `<div class="ex-strip" aria-label="Screenshots on this note">${Array.from({ length: n }, (_, i) => `<span class="ex-thumb"><span class="pic" role="img" aria-label="Screenshot ${i + 1} thumbnail">${ic.img}</span><span class="small">Screenshot ${i + 1}</span>${canAnnotate ? ttState('Annotate', 'annotate', 'btn sm') : ''}</span>`).join('')}</div>`;
}
function exStream(s, canAnnotate, extra = '') {
  if (!s.notes.length && !extra) return `<p class="small muted">No notes yet. Write the first one in the note box. Notes appear here with the time they were written.</p>`;
  const items = s.notes.map(n => `<li><span class="ex-at">${exNote(n.at)}</span><span><span class="ex-type ${n.type}">${exTypeIcon[n.type]}${EX_TYPES[n.type]}</span></span><div>${esc(n.text)}${n.bug ? `<div class="small" style="margin-top:4px">Raised <a class="mono" href="${o('/bugs/' + n.bug)}">${n.bug}</a></div>` : ''}${n.shots ? exThumbs(n.shots, canAnnotate) : ''}</div></li>`).join('');
  return `<ol class="ex-stream" aria-label="Notes in time order, oldest first">${items}${extra}</ol>`;
}
function exSaveLine(st) {
  if (st === 'saving') return `<span class="ex-save" role="status"><span class="spinner" aria-hidden="true"></span>Saving your notes</span>`;
  if (st === 'save-error') return `<span class="ex-save err" role="alert">${ic.alert}Not saved. Retrying in 10 seconds. Your notes stay in this tab.</span>${ttState('Retry now', 'default', 'btn sm')}`;
  if (st === 'offline') return `<span class="ex-save err" role="status">${tic.cloudoff}Offline. Notes wait in this tab.</span>`;
  return `<span class="ex-save" role="status">${ic.check}All notes saved 12 seconds ago</span>`;
}
function exBugPanel(s, ai, saved) {
  const draft = { title: 'SAVE10 disappears after choosing another saved address', steps: ['Sign in as a shipper with a parcel in the cart.', 'Apply discount code SAVE10.', 'Choose another saved address on the checkout page.'] };
  if (saved) return `<section class="panel"><div class="panel-head"><h3>Bug raised</h3></div><div class="panel-body"><div class="banner ok" role="status">${ic.check}<div><b>WEB-151 was created</b> and linked to this session. It shows in the list below.</div></div></div></section>`;
  return `<section class="ex-raise" aria-labelledby="exr-h"><h3 id="exr-h">Raise a bug from this session</h3>
    <p class="small">Prefilled from the charter and your last notes. The bug links back to this session and keeps its screenshots.</p>
    ${ai ? `<div>${aiSuggestionCard({ tag: 'AI suggestion, not saved', title: 'Bug draft from your notes', body: `<p><b>${esc(draft.title)}</b></p><ol class="ex-list-ul">${draft.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`, why: 'Your note at 11:30 names the code and the address change, and the charter names the checkout area.', inputs: [{ label: 'Session charter' }, { label: '3 notes of this session' }, { label: '1 screenshot caption' }], conf: 'medium', actions: false })}
      <div class="suggest-actions"><button class="btn primary sm" data-action="tt-state" data-state="bug">${ic.check}Use this draft</button><button class="btn sm" data-action="tt-state" data-state="bug">Edit</button><button class="btn ghost sm" data-action="tt-state" data-state="bug">Dismiss</button></div></div>` : `<div class="row">${ttState(ic.spark + 'Draft with the AI Bug Writer', 'bug-ai', 'btn sm')}<span class="xs muted">Optional. You review everything it suggests.</span></div>`}
    <form class="stack" novalidate onsubmit="return false">
      <div class="field"><label for="exr-title">Title</label><input class="input" id="exr-title" value="${esc(draft.title)}"></div>
      <div class="field"><label for="exr-steps">Steps to reproduce</label><textarea class="textarea" id="exr-steps" rows="3">${esc(draft.steps.map((x, i) => `${i + 1}. ${x}`).join('\n'))}</textarea></div>
      <div class="grid g2">${ttSel('exr-sev', 'Severity', SEVS, 'high', can('bug.sevpri') ? '' : 'disabled')}${ttSel('exr-env', 'Environment', ENVS.map(e => [e, e]), 'staging')}</div>
      <p class="xs muted">Linked to session ${s.id}. Charter: ${esc(s.charter)}</p>
      <div class="row">${ttDo('Save bug', 'data-msg="WEB-151 created and linked to this session" data-state="bug-saved"', 'btn primary')}${ttState('Cancel', 'default')}</div></form></section>`;
}
function scrExSession(id) {
  const st = S.state;
  const sid = st === 'planned' ? 'ex2' : st === 'paused' ? 'ex4' : st === 'finished' ? 'ex3' : (EX_SESSIONS.some(x => x.id === id) && !['debrief', 'debrief-invalid', 'warn', 'over', 'bug', 'bug-ai', 'bug-saved', 'annotate', 'saving', 'save-error', 'offline'].includes(st) ? id : 'ex1');
  const s = exById(sid);
  const crumbs = `<a href="${o('/exploratory')}">Exploratory sessions</a> / <span class="mono">${s.id}</span>`;
  const g0 = st === 'loading' ? loadingWrap('detail') : st === 'error' ? errorBox('this session') : null;
  if (g0) return pageHead('Exploratory session', '', '', crumbs) + g0;
  const canRun = can('exploratory.create');
  let status = s.status, elapsed = s.elapsed * 60;
  if (st === 'warn') elapsed = Math.ceil(s.box * 0.8) * 60;
  if (st === 'over') elapsed = (s.box + 3) * 60 + 20;
  if (st === 'debrief' || st === 'debrief-invalid') status = 'running';
  const boxSec = s.box * 60, pct = Math.min(100, 100 * elapsed / boxSec), warn = elapsed >= boxSec * 0.8 && elapsed < boxSec, over = elapsed >= boxSec && status !== 'finished';
  const left = Math.max(0, Math.round((boxSec - elapsed) / 60));
  const finished = status === 'finished', debrief = st === 'debrief' || st === 'debrief-invalid';
  const controls = !canRun ? '' : status === 'planned' ? ttDo(tic.play + 'Start session', 'data-msg="Session started" data-state="default"', 'btn primary') : status === 'running' ? `${ttState(tic.pause + 'Pause', 'paused')}${ttState(tic.stop + 'Stop and debrief', 'debrief', 'btn')}` : status === 'paused' ? `${ttState(tic.play + 'Resume', 'default', 'btn primary')}${ttState(tic.stop + 'Stop and debrief', 'debrief', 'btn')}` : '';
  const charter = `<section class="ex-charter" aria-label="Charter and timer"><div><p class="label" style="color:var(--text-2)">Charter</p><h1>${esc(s.charter)}</h1><dl class="tt-meta"><div><dt>Mission</dt><dd>${esc(s.mission)}</dd></div><div><dt>Area</dt><dd>${esc(s.area)}</dd></div><div><dt>Time box</dt><dd>${s.box} minutes</dd></div><div><dt>Tester</dt><dd>${who(s.tester)}</dd></div></dl></div>
    <div class="ex-timer"><div class="ex-clock"><span aria-hidden="true">${ttClock(elapsed)}</span><span class="sr-only">Elapsed ${Math.floor(elapsed / 60)} minutes ${elapsed % 60} seconds of ${s.box} minutes</span><small aria-hidden="true">of ${s.box}:00</small></div>${exChip(status)}<div class="ex-controls">${controls}</div></div>
    ${status === 'planned' ? '' : `<div class="ex-box ${over ? 'over' : warn ? 'warn' : ''}"><div class="tt-bar" role="img" aria-label="${Math.round(pct)} percent of the time box used"><i style="width:${pct}%"></i></div>${finished ? '' : '<span class="ex-mark" aria-hidden="true"></span>'}<div class="ex-box-legend"><span>Start</span><span>${Math.round(pct)} percent used${finished ? '' : '. Dashed line: 80 percent'}</span><span>End</span></div></div>`}</section>`;
  const alertBox = over && !finished ? `<div class="ex-warn over" role="alert">${ic.alert}<span>The time box has ended. You are ${Math.floor((elapsed - boxSec) / 60)} minutes over. Stop and write the debrief, or keep going. The extra time is recorded.</span></div>` : warn && !finished ? `<div class="ex-warn warn" role="status">${ic.alert}<span>80 percent of the time box is used. ${left} minutes are left.</span></div>` : '';
  const live = `<div class="sr-only" role="status" aria-live="polite">${finished ? 'Session finished' : `Timer ${EX_STATUS[status].toLowerCase()}, ${Math.floor(elapsed / 60)} of ${s.box} minutes`}</div>`;
  const roBanner = !canRun ? `<div class="banner info" style="margin-bottom:var(--sp-4)">${ic.lock}<div><b>Read only.</b> You can read this session. QA Engineers, QA Leads and Org Admins run sessions.</div></div>` : '';
  const offline = st === 'offline' ? `<div class="banner warn" role="status" style="margin-bottom:var(--sp-4)">${tic.cloudoff}<div><b>You are offline.</b> Notes are kept in this tab and sent when the connection is back. The timer keeps its server time, so nothing is lost on reload.</div></div>` : '';
  const bugs = exBugs(s);
  const extraBug = st === 'bug-saved' ? `<li><span class="ex-at">${exNote(Math.round(elapsed - 5))}</span><span><span class="ex-type bug">${ic.bug}Bug</span></span><div>SAVE10 disappears after choosing another saved address.<div class="small" style="margin-top:4px">Raised <span class="mono">WEB-151</span>, just now</div></div></li>` : '';
  const stream = exStream(s, canRun && !finished, extraBug);
  const bugsList = `<section class="panel"><div class="panel-head"><h3>Bugs raised</h3><span class="small muted">${bugs.length + (st === 'bug-saved' ? 1 : 0)}</span></div><div class="panel-body">${bugs.length || st === 'bug-saved' ? `<ul class="rp-list">${st === 'bug-saved' ? `<li><span class="mono">WEB-151</span> SAVE10 disappears after choosing another saved address ${sevBadge('high')}</li>` : ''}${bugs.map(k => { const b = BUGS.find(x => x.key === k); return `<li><a class="mono" href="${o('/bugs/' + k)}">${k}</a> ${esc(b.title)} ${sevBadge(b.sev)}</li>`; }).join('')}</ul>` : '<p class="small muted">No bugs raised yet. Choose Raise a bug in the notes box when you find one, and it is linked to this session.</p>'}</div></section>`;
  const info = `<section class="panel"><div class="panel-head"><h3>Session</h3></div><div class="panel-body"><dl class="dl"><dt>Project</dt><dd>${esc(PROJECTS.find(p => p.id === s.project).name)}</dd><dt>Notes</dt><dd>${s.notes.length + (st === 'bug-saved' ? 1 : 0)}</dd><dt>Screenshots</dt><dd>${s.notes.reduce((a, n) => a + (n.shots || 0), 0)}</dd><dt>Status</dt><dd>${EX_STATUS[status]}</dd></dl></div></section>`;
  const composeOff = status === 'planned' ? 'Start the session to add notes.' : status === 'paused' ? 'Resume the session to add notes.' : '';
  const compose = !canRun || finished ? '' : debrief ? '' : `<section class="panel"><div class="panel-head"><h2>Add a note</h2>${exShortcutHelp()}</div><div class="panel-body ex-compose">
      <div class="ex-types" role="group" aria-label="Note type">${Object.entries(EX_TYPES).map(([k, l], i) => `<button type="button" data-action="ex-type" data-type="${k}" aria-pressed="${i === 0}" ${composeOff ? 'disabled' : ''}>${exTypeIcon[k]}${l} <kbd>Alt ${l[0]}</kbd></button>`).join('')}</div>
      <div class="field"><label for="ex-text">Note</label><textarea class="textarea" id="ex-text" rows="3" ${composeOff ? 'disabled' : ''} placeholder="What did you try and what happened?"></textarea>${composeOff ? `<div class="hint">${composeOff}</div>` : '<div class="hint">Press Ctrl and Enter to add it. The time is added for you.</div>'}</div>
      <div class="row"><button class="btn primary" data-action="ex-add" ${composeOff ? 'disabled aria-disabled="true"' : ''}>Add note</button><button class="btn" data-action="tt-do" data-msg="File picker opened" ${composeOff ? 'disabled aria-disabled="true"' : ''}>${tic.camera}Add screenshot</button><button class="btn" data-action="tt-state" data-state="bug" ${composeOff ? 'disabled aria-disabled="true"' : ''}>${ic.bug}Raise a bug</button><span class="grow"></span>${exSaveLine(st)}</div>
      <div><span class="small muted">Or paste an image with Ctrl and V. A screenshot ready to attach:</span><div class="ex-strip"><span class="ex-thumb"><span class="pic" role="img" aria-label="Pasted screenshot thumbnail">${ic.img}</span><span class="small">pasted-image.png, 118 KB</span>${ttState('Annotate', 'annotate', 'btn sm')}${ttDo('Remove', 'data-msg="Screenshot removed" aria-label="Remove pasted-image.png"', 'btn ghost sm')}</span></div></div></div></section>`;
  const debriefForm = debrief ? `<section class="panel"><div class="panel-head"><h2>Debrief</h2></div><div class="panel-body ex-debrief"><p class="small">You stopped the session at ${ttClock(elapsed)}. A QA Lead reads this summary and it goes into the release report.</p>
      <div class="field ${st === 'debrief-invalid' ? 'invalid' : ''}"><label for="exd-sum">Summary</label><textarea class="textarea" id="exd-sum" rows="4" ${st === 'debrief-invalid' ? 'aria-invalid="true" aria-describedby="exd-sum-e"' : ''} placeholder="What did you learn and how risky is this area now?"></textarea>${st === 'debrief-invalid' ? fieldErr('exd-sum-e', 'Write a summary of at least 20 characters before you finish.') : ''}</div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Areas covered</legend>${['Discount codes', 'Address change', 'Totals and rounding', 'Error messages'].map((a, i) => `<label class="checkbox"><input type="checkbox" ${i < 2 ? 'checked' : ''}>${a}</label>`).join('')}</fieldset>
      <div class="field"><label for="exd-fu">Follow ups, one per line</label><textarea class="textarea" id="exd-fu" rows="3" placeholder="Add a test case for two codes at once"></textarea></div>
      <div class="row">${ttDo('Finish session', 'data-msg="Session finished and read only" data-state="finished"', 'btn primary')}${ttState('Back to the session', 'default')}</div></div></section>` : '';
  const done = finished ? `<section class="panel"><div class="panel-head"><h2>Debrief</h2>${exChip('finished')}</div><div class="panel-body ex-debrief"><div class="banner ok">${ic.check}<div><b>Finished and read only.</b> Notes and the debrief cannot be changed.</div></div><div><h3>Summary</h3><p>${esc(s.debrief.summary)}</p></div><div><h3>Areas covered</h3><ul class="ex-list-ul">${s.debrief.areas.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div><div><h3>Follow ups</h3><ul class="ex-list-ul">${s.debrief.followups.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div></div></section>` : '';
  const raise = st === 'bug' || st === 'bug-ai' ? exBugPanel(s, st === 'bug-ai', false) : st === 'bug-saved' ? exBugPanel(s, false, true) : '';
  const streamPanel = `<section class="panel"><div class="panel-head"><h2>Notes</h2><span class="small muted">${s.notes.length + (st === 'bug-saved' ? 1 : 0)} in time order</span></div><div class="panel-body">${stream}</div></section>`;
  const dlg = st === 'annotate' ? anEditor({ from: 'runner', file: 'pasted-image.png' }) : '';
  return `<div class="crumbs">${crumbs}</div>${charter}${alertBox}${live}${roBanner}${offline}<div class="ex-layout"><div class="stack">${raise}${debriefForm}${compose}${done}${streamPanel}</div><aside class="stack">${bugsList}${info}</aside></div>${dlg}`;
}

registerScreen({ id: 'test-plans', route: '/o/:org/plans', title: 'Test plans', nav: 'plans', states: ['default', 'empty', 'filtered', 'filtered-empty', 'archived', 'create', 'create-invalid', 'loading', 'error'], sample: '/o/lumen/plans', checkRoles: ['qa_lead', 'viewer'], render: () => scrPlans() });
registerScreen({ id: 'test-plan', route: '/o/:org/plans/:id', title: 'Test plan', nav: 'plans', states: ['default', 'planned', 'complete', 'overdue', 'edit', 'edit-invalid', 'saving', 'saved', 'save-error', 'add-run', 'add-run-none', 'add-run-error', 'close', 'loading', 'error'], sample: '/o/lumen/plans/pl1', checkRoles: ['qa_lead', 'viewer'], render: p => scrPlan(p.id) });
registerScreen({ id: 'milestones', route: '/o/:org/plans/milestones', title: 'Milestones', nav: 'milestones', states: ['default', 'empty', 'create', 'create-invalid', 'edit', 'loading', 'error'], sample: '/o/lumen/plans/milestones', checkRoles: ['qa_lead', 'viewer'], render: () => scrMilestones() });
registerScreen({ id: 'exploratory', route: '/o/:org/exploratory', title: 'Exploratory sessions', nav: 'explore', states: ['default', 'empty', 'filtered', 'filtered-empty', 'create', 'create-invalid', 'loading', 'error'], sample: '/o/lumen/exploratory', checkRoles: ['qa_lead', 'viewer'], render: () => scrExploratory() });
registerScreen({ id: 'exploratory-session', route: '/o/:org/exploratory/:id', title: 'Exploratory session', nav: 'explore', states: ['default', 'planned', 'paused', 'warn', 'over', 'bug', 'bug-ai', 'bug-saved', 'annotate', 'debrief', 'debrief-invalid', 'finished', 'saving', 'save-error', 'offline', 'loading', 'error'], sample: '/o/lumen/exploratory/ex1', checkRoles: ['qa_lead', 'viewer'], render: p => scrExSession(p.id) });
registerNav({ id: 'plans', group: 'Testing', order: 21, label: 'Test plans', icon: ic.plan, path: '/plans', parent: 'runs' });
registerNav({ id: 'milestones', group: 'Testing', order: 21.5, label: 'Milestones', icon: tic.flag, path: '/plans/milestones', parent: 'runs' });

registerActions((el, e) => ({
  'tt-state': () => setState(el.dataset.state),
  'tt-do': () => { if (el.dataset.msg) toast(el.dataset.msg); if (el.dataset.go) go(o(el.dataset.go)); else if (el.dataset.state) setState(el.dataset.state); },
  'ex-type': () => { document.querySelectorAll('.ex-types button').forEach(b => { b.setAttribute('aria-pressed', String(b === el)); }); const t = document.getElementById('ex-text'); if (t) t.focus(); },
  'ex-add': () => {
    const t = document.getElementById('ex-text'), list = document.querySelector('.ex-stream'); if (!t) return;
    if (!t.value.trim()) { t.setAttribute('aria-invalid', 'true'); toast('Write something first', 'error'); t.focus(); return; }
    const type = (document.querySelector('.ex-types button[aria-pressed="true"]') || { dataset: { type: 'note' } }).dataset.type;
    if (list) list.insertAdjacentHTML('beforeend', `<li><span class="ex-at">${ttClock(1330)}</span><span><span class="ex-type ${type}">${exTypeIcon[type]}${EX_TYPES[type]}</span></span><div>${esc(t.value)}</div></li>`);
    t.value = ''; t.removeAttribute('aria-invalid'); toast('Note added');
  },
}));
/* Shortcuts of the runner: Alt plus the first letter of a type picks it, Ctrl and Enter adds the note, Alt S and Alt R open the other actions. */
document.addEventListener('keydown', e => {
  if (current.slug !== 'exploratory-session') return;
  const k = e.key.toLowerCase();
  if (e.altKey && !e.ctrlKey && !e.metaKey && 'nqbi'.includes(k) && k.length === 1) { const map = { n: 'note', q: 'question', b: 'bug', i: 'idea' }, b = document.querySelector(`.ex-types button[data-type="${map[k]}"]:not([disabled])`); if (b) { e.preventDefault(); b.click(); } }
  if (e.altKey && k === 's') { e.preventDefault(); toast('File picker opened'); }
  if (e.altKey && k === 'r' && can('exploratory.create')) { e.preventDefault(); setState('bug'); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.id === 'ex-text') { e.preventDefault(); const b = document.querySelector('[data-action="ex-add"]'); if (b) b.click(); }
});
