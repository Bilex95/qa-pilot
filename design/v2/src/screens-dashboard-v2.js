/* ==========================================================================
   Part 4a: dashboard v2 widgets (SCR-05 changes), My work (SCR-58), Requirements and coverage (SCR-59), and the requirements
   panel on the test case editor. Every figure is computed from data.js and data-reports.js.
   ========================================================================== */
const dwOpens = (label, path) => `<span class="dw-open">Opens: ${label}. <span class="mono">${path}</span></span>`;
const dwPanel = (title, body, extra = '') => `<section class="panel"><div class="panel-head"><h3>${title}</h3>${extra}</div><div class="panel-body">${body}</div></section>`;
const dwH = h => h === null ? 'n/a' : h >= 72 ? `${(h / 24).toFixed(1)} days` : `${h} h`;

function dwComponents() {
  const rows = dbComponents(), max = Math.max(1, ...rows.map(r => Math.max(r.opened, r.closed)));
  const top = rows[0];
  return dwPanel('Defect trends by component', `<div class="legend" style="margin-bottom:8px"><span><i style="background:var(--series-1)"></i>Opened (solid)</span><span><i class="hatch"></i>Closed (hatched)</span></div>
    <div class="dw-rows">${rows.map(r => `<a class="dw-row" href="${o('/bugs?component=' + encodeURIComponent(r.comp))}"><span><b>${esc(r.comp)}</b> <span class="xs muted">${r.project}</span></span><span class="dw-bars"><span class="dw-bar"><i class="o" style="width:${Math.max(2, 100 * r.opened / max * 0.8)}%"></i>${r.opened} opened</span><span class="dw-bar"><i class="c" style="width:${Math.max(2, 100 * r.closed / max * 0.8)}%"></i>${r.closed} closed</span></span></a>`).join('')}</div>
    <p class="dw-sentence" style="margin-top:8px">${esc(top.comp)} has the most reported bugs: ${top.opened} opened and ${top.closed} closed.</p>
    <details class="small" style="margin-top:8px"><summary>Show as table</summary><div class="table-wrap"><table class="t"><caption class="sr-only">Bugs opened and closed per component</caption><thead><tr><th>Component</th><th>Opened</th><th>Closed</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.comp)}</td><td>${r.opened}</td><td>${r.closed}</td></tr>`).join('')}</tbody></table></div></details>
    ${dwOpens('Bugs filtered by component and status', '/bugs?component=Checkout')}`);
}
function dwMttf() {
  const rows = dbMttf(), done = rows.filter(r => r.n), max = Math.max(1, ...done.map(r => r.mean));
  const n = done.reduce((a, r) => a + r.n, 0), mean = Math.round(done.reduce((a, r) => a + r.mean * r.n, 0) / n), prev = Math.round(done.reduce((a, r) => a + r.prev * r.n, 0) / n);
  const delta = mean - prev;
  return dwPanel('Mean time to fix', `<div class="dw-rows">${rows.map(r => `<a class="dw-mttf" href="${o('/bugs?severity=' + r.k + '&status=resolved')}"><span>${sevBadge(r.k)}</span><span class="dw-meter" aria-hidden="true"><i style="width:${r.mean === null ? 0 : 100 * r.mean / max}%"></i></span><span class="small"><b>${dwH(r.mean)}</b> mean, ${dwH(r.median)} median, ${r.n} bug${r.n === 1 ? '' : 's'}</span></a>`).join('')}</div>
    <p class="dw-sentence" style="margin-top:8px"><b>${dwH(mean)}</b> across all severities. ${delta === 0 ? 'No change' : (delta < 0 ? 'Faster' : 'Slower') + ' by ' + dwH(Math.abs(delta))} compared with the previous period (${dwH(prev)}). Faster is better.</p>
    <p class="xs muted">Hours from created to fixed, for bugs that were fixed in the range. The sample size is shown for each severity.</p>
    ${dwOpens('Bugs filtered by severity and status Resolved', '/bugs?severity=critical&status=resolved')}`);
}
function dwReopen() {
  const r = dbReopen();
  return dwPanel('Reopen rate', `<div class="row" style="align-items:flex-end"><div><div class="dw-big">${r.pct}%</div><div class="dw-sentence">${r.reopened} of ${r.resolved} resolved bugs were reopened</div></div><div class="grow"></div>${sparkline(r.weekly)}</div>
    <p class="xs muted" style="margin-top:8px"><b>Definition:</b> the share of resolved bugs that were reopened within 30 days. The line shows the last 6 weeks.</p>
    <p class="small" style="margin-top:8px">Reopened now: ${r.keys.map(k => `<a class="mono" href="${o('/bugs/' + k)}">${k}</a>`).join(', ')}</p>
    ${dwOpens('Bugs filtered by status Reopened', '/bugs?status=reopened')}`);
}
function dwCoverage() {
  const c = reqCoverage();
  return dwPanel('Coverage by requirement', `<div class="row" style="align-items:flex-end"><div class="dw-big">${c.pct}%</div><div class="dw-sentence grow">${c.covered} of ${c.total} requirements have a linked test case</div></div>
    <div class="dw-meter" style="margin:8px 0" role="img" aria-label="${c.pct} percent of requirements covered"><i style="width:${c.pct}%"></i></div>
    <h4 class="label">Gaps, with no linked case</h4><ul class="dw-gap-list">${c.gaps.slice(0, 4).map(q => `<li><a href="${o('/requirements?gap=1')}"><span class="mono">${q.key}</span> ${esc(q.title)}</a></li>`).join('')}</ul>${c.gaps.length > 4 ? `<p class="xs muted">and ${c.gaps.length - 4} more.</p>` : ''}
    ${dwOpens('Requirements filtered to those not covered', '/requirements?gap=1')}`);
}
function dwFlaky() {
  const f = dbFlaky();
  return dwPanel('Flaky tests', `<div class="dw-rows">${f.map(x => `<a class="dw-mttf" style="grid-template-columns:minmax(0,1fr) auto" href="${o('/tests/cases/' + x.id)}"><span><span class="mono">${x.id}</span> ${esc(x.title)}<span class="xs muted" style="display:block">${x.flips} flips, ${x.fail}% of the last 10 runs failed</span></span><span class="dw-strip" aria-hidden="true">${x.hist.split('').map(ch => `<span class="dw-cell ${ch === 'P' ? 'p' : 'f'}">${ch}</span>`).join('')}</span><span class="sr-only">Last 10 results, oldest first: ${x.hist.split('').map(ch => ch === 'P' ? 'pass' : 'fail').join(', ')}</span></a>`).join('')}</div>
    <p class="xs muted" style="margin-top:8px">P is a pass and F is a fail, oldest on the left. A test is flaky when its result flips at least 3 times in its last 10 runs.</p>
    ${dwOpens('Test case for each row', '/tests/cases/TC-123')}`);
}
function dwReadiness() {
  const rows = dbReadiness(), g = { ready: '✓', at_risk: '!', blocked: '×' };
  return dwPanel('Readiness history', `<div class="legend" style="margin-bottom:8px"><span><span class="dw-cell dw-r-ready" aria-hidden="true">✓</span>Ready</span><span><span class="dw-cell dw-r-at_risk" aria-hidden="true">!</span>At risk</span><span><span class="dw-cell dw-r-blocked" aria-hidden="true">×</span>Blocked</span></div>
    ${rows.map(r => { const first = r.days[0], last = r.days[r.days.length - 1]; return `<div class="dw-ready-row"><a href="${o('/releases/' + r.id)}">${esc(r.name)}</a><span><span class="dw-strip" aria-hidden="true">${r.days.map(s => `<span class="dw-cell dw-r-${s}">${g[s]}</span>`).join('')}</span><span class="sr-only">${esc(r.name)} over the last 14 days: ${first === last ? readinessName[last] + ' throughout' : 'was ' + readinessName[first] + ', now ' + readinessName[last]}.</span></span></div>`; }).join('')}
    <p class="dw-sentence" style="margin-top:8px">${rows.map(r => `${r.name} is ${readinessName[r.days[r.days.length - 1]].toLowerCase()} today`).join('. ')}. Oldest day on the left, today on the right.</p>
    ${dwOpens('The release page of each row', '/releases/r1')}`);
}
function dwReports() {
  const reps = QA_REPORTS.filter(rpVisible).slice(0, 3);
  return `<section class="panel" data-slot="report-links"><div class="panel-head"><h2>Written reports</h2><a class="small" href="${o('/qa-reports')}">All reports</a></div><div class="rd-list">${reps.length ? reps.map(r => { const d = rpData(r); return `<div class="rd-card ${({ no: 'blocked', risks: 'at_risk', ship: 'ready' })[d.key]}"><div><a href="${rpPath(r)}">${esc(rpTitleOf(d))}</a><div class="xs muted">${rpStatusName[rpStatus(r)]}, version ${r.version}</div></div>${rpVerdictBadge(d.key)}</div>`; }).join('') : `<div class="panel-body muted small">No reports yet. A written report states the verdict for a release. <a href="${o('/qa-reports')}">Open written reports</a></div>`}</div></section>`;
}
function dwWidgets() {
  const st = S.state;
  const range = `<label class="sr-only" for="dw-range">Range</label><select class="select" id="dw-range" style="width:auto">${DB_RANGES.map(([v, l], i) => `<option value="${v}" ${i === 0 ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const head = `<div class="dw-head"><h2>Trends and coverage</h2><a class="btn" href="${o('/my-work')}">My work</a>${range}</div>`;
  if (st === 'widgets-loading') return head + `<div role="status" aria-live="polite"><span class="sr-only">Loading the widgets</span>${skeleton('grid')}</div>`;
  if (st === 'widgets-empty') {
    const e = (t, msg) => dwPanel(t, `<p class="dw-empty">${msg}</p>`);
    return head + `<div class="grid g2">${e('Defect trends by component', 'No bugs reported in this range. Bars appear when your team reports bugs.')}${e('Mean time to fix', 'n/a. No bug was fixed in this range yet.')}${e('Reopen rate', 'n/a. There are no resolved bugs to measure.')}${e('Coverage by requirement', 'No requirements yet. Add requirements and link test cases to see coverage.')}${e('Flaky tests', 'Hidden. Flaky detection needs at least 3 completed runs and this workspace has 0.')}${e('Readiness history', 'No release yet. A daily snapshot starts when you create one.')}</div>`;
  }
  const fail = t => dwPanel(t, `<div class="dw-widget-err"><div class="err" role="alert">${ic.alert}<span>Could not load this widget. The other widgets are fine.</span></div><button class="btn sm" data-action="retry">${ic.refresh}Try again</button></div>`);
  return head + `<div class="grid g2">${dwComponents()}${dwMttf()}${dwReopen()}${dwCoverage()}${st === 'widgets-error' ? fail('Flaky tests') : dwFlaky()}${st === 'widgets-error' ? fail('Readiness history') : dwReadiness()}</div>`;
}
rpOverride('dashboard', { states: ['default', 'empty', 'loading', 'error', 'widgets-loading', 'widgets-empty', 'widgets-error'], wrap: html => {
  if (['loading', 'error', 'empty'].includes(S.state)) return html;
  return html.replace(/<div class="slot" data-slot="report-links">.*?<\/div>/s, dwReports()) + dwWidgets();
} });

/* ---- SCR-58 My work ------------------------------------------------------------------------------------------------------------------- */
const MW_MENTIONS = [['Priya Raman mentioned you on WEB-142', 'WEB-142', '2 h ago'], ['Diego Alvarez mentioned you on API-88', 'API-88', '1 d ago'], ['Mei Chen mentioned you on WEB-138', 'WEB-138', '2 d ago']];
const MW_AI = [['Set WEB-142 to Critical and assign it to Diego Alvarez', '/bugs/WEB-142', '5 h ago'], ['Create 3 test cases from the discount code story', '/tests', '1 d ago']];
function mwDue(b) {
  if (!NOT_FIXED(b.status)) return ['SLA clock stopped', false];
  const left = SLA_HOURS[b.sev] - createdHoursAgo(b);
  return left < 0 ? [`Overdue by ${dwH(-left)}`, true] : [`Due in ${dwH(left)}`, false];
}
const mwSlaLeft = b => NOT_FIXED(b.status) ? SLA_HOURS[b.sev] - createdHoursAgo(b) : 9999;
function mwPanel(id, title, items, none, more = '') {
  return `<section class="panel" aria-labelledby="mw-${id}"><div class="panel-head"><h2 id="mw-${id}">${title}</h2><span class="badge">${items.length}</span></div>${items.length ? `<ul class="mw-list">${items.join('')}</ul>` : `<div class="mw-empty">${none}</div>`}${more}</section>`;
}
function scrMyWork() {
  const head = pageHead('My work', `What waits for you, ${esc(user(me()).name.split(' ')[0])}. Most urgent first.`, `<a class="btn" href="${o('/dashboard')}">Dashboard</a>`);
  const g = stateGate('grid', 'your work'); if (g) return head + g;
  const qa = ['org_admin', 'qa_lead', 'qa_engineer'].includes(S.role), full = S.role !== 'viewer';
  const mine = full ? BUGS.filter(b => b.assignee === me() && OPEN(b.status)).sort((a, b) => mwSlaLeft(a) - mwSlaLeft(b)) : [];
  const review = qa ? BUGS.filter(b => b.status === 'ready_for_retest') : [];
  const drafts = can('report.approve') ? QA_REPORTS.filter(r => r.status === 'draft') : [];
  const runs = qa ? RUNS.filter(r => r.status === 'in_progress' && r.by === me()) : [];
  const reps = QA_REPORTS.filter(r => rpVisible(r) && (qa ? r.owner === me() : r.status === 'approved'));
  const ai = can('ai.writer') ? MW_AI : [];
  const bugLi = b => { const [t, over] = mwDue(b); return `<li><div><a href="${o('/bugs/' + b.key)}"><span class="mono">${b.key}</span>&nbsp;${esc(b.title)}</a><div class="xs muted">${sevBadge(b.sev)} ${stBadge(b.status)}</div></div><span class="mw-due ${over ? 'over' : ''}">${t}</span></li>`; };
  const none = !mine.length && !review.length && !drafts.length && !runs.length && !ai.length && !reps.length && !MW_MENTIONS.length;
  if (S.state === 'empty' || none) return head + emptyBox(ic.check, 'Nothing is waiting for you', 'Bugs assigned to you, reviews, runs, reports and AI suggestions show here. Read the guide to see how work reaches you.', `<a class="btn" href="${o('/guide')}">Open the guide</a>`);
  const sections = [];
  if (full) sections.push(mwPanel('assigned', 'Assigned to me', mine.map(bugLi), 'No open bug is assigned to you.'));
  if (qa) sections.push(mwPanel('review', 'Waiting for my review', [...review.map(bugLi), ...drafts.map(r => { const d = rpData(r); return `<li><div><a href="${rpPath(r)}">${esc(rpTitleOf(d))}</a><div class="xs muted">Report draft, version ${r.version}, waiting for approval</div></div>${rpVerdictBadge(d.key)}</li>`; })], 'Nothing is waiting for a retest or an approval.'));
  if (qa) sections.push(mwPanel('runs', 'My open test runs', runs.map(r => `<li><div><a href="${o('/runs/' + r.id)}">${esc(r.name)}</a><div class="xs muted">${progressBar(runCounts(r)).replace('class="progress"', 'class="progress" style="margin-top:6px"')}</div></div><span class="mw-due">${passRate([r])}% pass</span></li>`), 'You have no run in progress.'));
  if (full) sections.push(mwPanel('reports', qa ? 'My reports' : 'Reports to read', reps.map(r => { const d = rpData(r); return `<li><div><a href="${rpPath(r)}">${esc(rpTitleOf(d))}</a><div class="xs muted">${rpStatusName[rpStatus(r)]}, version ${r.version}</div></div>${rpVerdictBadge(d.key)}</li>`; }), qa ? 'You own no report yet.' : 'No approved report to read yet.'));
  if (full) sections.push(mwPanel('ai', 'AI suggestions waiting', ai.map(([t, p, w]) => `<li><div><a href="${o(p)}">${esc(t)}</a><div class="xs muted">Needs your confirmation. Nothing changes until you accept.</div></div><span class="mw-due">${w}</span></li>`), can('ai.writer') ? 'No suggestion is waiting.' : 'AI suggestions are for QA roles and Developers.'));
  sections.push(mwPanel('mentions', 'Mentions', MW_MENTIONS.map(([t, k, w]) => `<li><div><a href="${o('/bugs/' + k)}">${esc(t)}</a></div><span class="mw-due">${w}</span></li>`), 'Nobody mentioned you.'));
  return head + (S.role === 'viewer' ? `<div class="banner info" style="margin-bottom:16px">${ic.info}<div><b>You see mentions and read items.</b> Viewers do not have assigned work. Approved reports you can read are listed under Reports to read.</div></div>` : '') + `<div class="mw-grid">${S.role === 'viewer' ? mwPanel('reports', 'Reports to read', QA_REPORTS.filter(r => r.status === 'approved').map(r => { const d = rpData(r); return `<li><div><a href="${rpPath(r)}">${esc(rpTitleOf(d))}</a><div class="xs muted">${rpStatusName[rpStatus(r)]}, version ${r.version}</div></div>${rpVerdictBadge(d.key)}</li>`; }), 'No approved report to read yet.') + mwPanel('mentions', 'Mentions', MW_MENTIONS.map(([t, k, w]) => `<li><div><a href="${o('/bugs/' + k)}">${esc(t)}</a></div><span class="mw-due">${w}</span></li>`), 'Nobody mentioned you.') : sections.join('')}</div>`;
}

/* ---- SCR-59 Requirements and coverage ---------------------------------------------------------------------------------------------------- */
function rqDialog() {
  const st = S.state;
  if (st === 'new' || st === 'new-invalid' || st === 'new-taken') {
    if (!can('requirement.manage')) return setDialog({ id: 'rqn', title: 'New requirement', body: `<div class="banner info">${ic.lock}<div><b>Your role cannot create requirements.</b> A QA Lead or an Org Admin does. QA Engineers can link cases to the ones that exist.</div></div>`, foot: `<button class="btn" data-action="set-close">Close</button>` });
    const inv = st === 'new-invalid', tk = st === 'new-taken';
    return setDialog({ id: 'rqn', title: 'New requirement', body: `<form class="stack" novalidate onsubmit="return false">
      <div class="field"><label for="rqn-p">Project</label><select class="select" id="rqn-p">${PROJECTS.map(p => `<option>${esc(p.name)}</option>`).join('')}</select></div>
      <div class="field ${tk ? 'invalid' : ''}"><label for="rqn-k">Key</label><input class="input mono" id="rqn-k" value="${tk ? 'RQ-101' : ''}" placeholder="RQ-107" ${tk ? 'aria-invalid="true" aria-describedby="rqn-k-e"' : 'aria-describedby="rqn-k-h"'}>${tk ? fieldErr('rqn-k-e', 'RQ-101 is already used in this project. Choose another key. (409 key_taken)') : '<div class="hint" id="rqn-k-h">Unique in the project, for example the id from your tracker.</div>'}</div>
      <div class="field ${inv ? 'invalid' : ''}"><label for="rqn-t">Title</label><input class="input" id="rqn-t" ${inv ? 'aria-invalid="true" aria-describedby="rqn-t-e"' : ''} placeholder="Saved addresses can be edited">${inv ? fieldErr('rqn-t-e', 'Enter a title of 3 to 200 characters.') : ''}</div>
      <div class="field"><label for="rqn-u">Link to the spec (optional)</label><input class="input" id="rqn-u" type="url" placeholder="https://tracker.lumenfreight.test/spec/107"><div class="hint">A plain link. QA Pilot does not read the other site.</div></div></form>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rq-save">Create requirement</button>` });
  }
  if (st === 'link') {
    const q = REQS[5];
    return setDialog({ id: 'rql', title: `Link test cases to ${q.key}`, body: `<p class="small">${esc(q.title)}. Choose the cases that verify it. Cases from this project only.</p><fieldset class="rq-pick" style="margin:0"><legend class="sr-only">Test cases</legend>${CASES.filter(c => SUITES.find(s => s.id === c.suite).project === q.project).map(c => `<label class="checkbox"><input type="checkbox" ${c.id === 'TC-114' ? 'checked' : ''}><span><span class="mono">${c.id}</span> ${esc(c.title)}</span></label>`).join('')}</fieldset><p class="xs muted">Unlinking later is recorded in the audit log. A case from another project cannot be linked.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rq-save">Save links</button>` });
  }
  if (st === 'unlink') return setDialog({ id: 'rqu', title: 'Unlink this case?', body: `<p><span class="mono">TC-103</span> will no longer count toward <span class="mono">RQ-101</span>. Both records stay. The change is recorded in the audit log.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rq-save">Unlink case</button>` });
  return '';
}
function scrRequirements() {
  const head = pageHead('Requirements and coverage', 'Which requirements have test cases, and how many of those cases pass.', `<label class="sr-only" for="rq-proj">Project</label><select class="select" id="rq-proj" style="width:auto"><option>All projects</option>${PROJECTS.map(p => `<option>${esc(p.name)}</option>`).join('')}</select>${can('requirement.manage') ? rpState(ic.plus + 'New requirement', 'new', 'btn primary') : ''}`);
  const g = stateGate('table', 'requirements'); if (g) return head + g;
  const dlg = rqDialog();
  if (S.state === 'empty') return head + emptyBox(ic.clip, 'No requirements yet', can('requirement.manage') ? 'A requirement is a short record with a key and a title. Link test cases to it and coverage appears here.' : 'A QA Lead or an Org Admin creates requirements. Once they exist you can link test cases to them.', can('requirement.manage') ? rpState(ic.plus + 'New requirement', 'new', 'btn primary') : '') + dlg;
  const c = reqCoverage();
  const canLink = can('requirement.link');
  return head + `${can('requirement.manage') ? '' : `<div class="banner info" style="margin-bottom:16px">${ic.info}<div><b>${canLink ? 'You can link cases.' : 'Read only.'}</b> ${canLink ? 'A QA Lead or an Org Admin creates and edits requirements.' : 'Only QA roles link cases to requirements.'}</div></div>`}
    <div class="rq-sum"><section class="panel panel-body"><div class="dw-big">${c.pct}%</div><div class="dw-sentence">${c.covered} of ${c.total} requirements have a linked case</div><div class="dw-meter" style="margin-top:8px" role="img" aria-label="${c.pct} percent covered"><i style="width:${c.pct}%"></i></div></section>
    <section class="panel panel-body"><h2 class="label" style="font-size:var(--fs-md)">Gaps, with no linked case</h2><ul class="dw-gap-list">${c.gaps.map(q => `<li><span><span class="mono">${q.key}</span> ${esc(q.title)}</span></li>`).join('')}</ul></section></div>
    <section class="panel"><div class="table-wrap"><table class="t stackable"><thead><tr><th>Requirement</th><th>Project</th><th>Linked cases</th><th>Passing</th><th>Coverage</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${REQS.map(q => { const s = reqStats(q); return `<tr><td class="title-cell" data-label="Requirement"><span class="mono">${q.key}</span> ${esc(q.title)}${q.url ? `<div class="xs muted">Spec: <span class="mono">${esc(q.url.replace('https://', ''))}</span></div>` : ''}</td><td data-label="Project">${esc(PROJECTS.find(p => p.id === q.project).key)}</td>
      <td data-label="Linked cases">${q.cases.length ? `<div class="rq-chips">${q.cases.map(id => `<a class="rq-chip" href="${o('/tests/cases/' + id)}">${id}</a>`).join('')}</div>` : '<span class="muted">None</span>'}</td>
      <td data-label="Passing">${s.share === null ? '<span class="muted">n/a</span>' : `<b>${s.share}%</b> <span class="xs muted">${s.pass} of ${s.n}</span>`}</td>
      <td data-label="Coverage">${s.covered ? '<span class="badge ready"><span class="dot"></span>Covered</span>' : `<span class="rq-flag">${ic.alert}Not covered</span>`}</td>
      <td data-label="Actions">${canLink ? `<div class="row">${rpState('Link cases', 'link', 'btn sm')}${q.cases.length ? rpState('Unlink', 'unlink', 'btn sm') : ''}</div>` : ''}</td></tr>`; }).join('')}</tbody></table></div></section>` + dlg;
}

/* ---- Requirements panel on the test case editor ---------------------------------------------------------------------------------------- */
rpOverride('test-case-editor', { states: ['default', 'ai', 'loading', 'error', 'req-link', 'req-unlink'], wrap: (html, p) => {
  if (S.state === 'loading' || S.state === 'error') return html;
  const id = p.id === 'new' ? null : p.id, linked = id ? reqsOfCase(id) : [];
  const card = `<section class="panel"><div class="panel-head"><h3>Requirements</h3>${can('requirement.link') && id ? rpState('Link requirements', 'req-link', 'btn sm') : ''}</div><div class="panel-body stack">${linked.length ? `<ul class="rp-list">${linked.map(q => `<li><span class="mono">${q.key}</span> ${esc(q.title)} ${can('requirement.link') ? rpState('Unlink', 'req-unlink', 'btn sm') : ''}</li>`).join('')}</ul>` : '<p class="small muted">No requirement is linked. Link one so coverage can count this case.</p>'}</div></section>`;
  let dlg = '';
  if (S.state === 'req-link' && id) dlg = setDialog({ id: 'rcl', title: `Link requirements to ${id}`, body: `<p class="small">Choose the requirements this case verifies. Requirements from the same project only.</p><fieldset class="rq-pick" style="margin:0"><legend class="sr-only">Requirements</legend>${REQS.filter(q => q.project === 'p1').map(q => `<label class="checkbox"><input type="checkbox" ${q.cases.includes(id) ? 'checked' : ''}><span><span class="mono">${q.key}</span> ${esc(q.title)}</span></label>`).join('')}</fieldset><p class="xs muted">Unlinking is recorded in the audit log.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rq-save">Save links</button>` });
  if (S.state === 'req-unlink' && linked.length) dlg = setDialog({ id: 'rcu', title: 'Unlink this requirement?', body: `<p><span class="mono">${linked[0].key}</span> no longer counts <span class="mono">${id}</span> toward coverage. Both records stay. The change is recorded in the audit log.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rq-save">Unlink requirement</button>` });
  return html.replace('<aside class="stack">', `<aside class="stack">${card}`) + dlg;
} });

registerScreen({ id: 'my-work', route: '/o/:org/my-work', title: 'My work', nav: 'my-work', states: ['default', 'empty', 'loading', 'error'], sample: '/o/lumen/my-work', checkRoles: ['qa_lead', 'developer', 'viewer'], render: () => scrMyWork() });
registerScreen({ id: 'requirements', route: '/o/:org/requirements', title: 'Requirements and coverage', nav: 'requirements', states: ['default', 'empty', 'new', 'new-invalid', 'new-taken', 'link', 'unlink', 'loading', 'error'], sample: '/o/lumen/requirements', checkRoles: ['qa_lead', 'qa_engineer', 'viewer'], render: () => scrRequirements() });
registerNav({ id: 'my-work', group: '', order: 15, label: 'My work', icon: ic.user, path: '/my-work' });
registerNav({ id: 'requirements', group: 'Testing', order: 25, label: 'Requirements', icon: ic.clip, path: '/requirements' });
registerActions((el, e) => ({
  'rq-save': () => { toast('Saved'); setState('default'); },
}));
