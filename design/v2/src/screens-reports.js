/* ==========================================================================
   Part 4a, written QA reports: list (SCR-51), new report dialog (SCR-52), view and editor (SCR-53), versions (SCR-54),
   share links dialog (SCR-55), schedules (SCR-56), public shared report (SCR-57), and the report card plugged into the
   release page and the run page (slot report-links). All figures come from rpData() in data-reports.js.
   ========================================================================== */
const rpSnap = h => new Date(NOW.getTime() - h * 3600e3).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
const rpChip = rep => { const s = rpStatus(rep); return `<span class="badge rp-st rp-st-${s}">${s === 'draft' ? ic.file : s === 'approved' ? ic.check : ic.eye}${rpStatusName[s]}</span>`; };
const rpVerdictBadge = k => `<span class="badge ${RP_VERDICT[k][1]}"><span class="dot"></span>${RP_VERDICT[k][0]}</span>`;
const rpTitleOf = d => `${d.isRel ? 'Release QA report' : 'Test run report'}: ${d.name}`;
const rpPath = (rep, tail = '') => o('/qa-reports/' + rep.id + tail);
const rpCanEdit = (rep, d) => rep.status === 'draft' && (can('report.approve') || (can('report.edit_draft') && !d.isRel && rep.owner === me()));
const rpVisible = rep => rep.status !== 'draft' || can('report.edit_draft');
const rpIcon = { ship: ic.check, risks: ic.alert, no: ic.x };
const rpDeniedBox = (title, text) => emptyBox(ic.lock, title, text, `<a class="btn" href="${o('/qa-reports')}">Back to written reports</a>`);
const rpState = (label, s, cls = 'btn') => `<button class="${cls}" data-action="rp-state" data-state="${s}">${label}</button>`;

/* ---- SCR-52 New report dialog ------------------------------------------------------------------------------------------------------- */
function rpNewDialog(pre = {}) {
  const st = S.state;
  const creating = st === 'new-creating', aiOff = st === 'new-ai-off', err = st === 'new-error', inv = st === 'new-invalid';
  if (!(can('report.create_release') || can('report.create_run'))) return setDialog({ id: 'rpn', title: 'New report', body: `<div class="banner info">${ic.lock}<div><b>Your role cannot create reports.</b> Viewers and Developers read approved reports. Ask a QA Lead or an Org Admin to write one.</div></div>`, foot: `<button class="btn" data-action="set-close">Close</button>` });
  const relOk = can('report.create_release');
  const kind = pre.kind || (err ? 'run' : relOk ? 'release' : 'run');
  const rels = RELEASES, runs = RUNS;
  const sub = pre.subject || (err ? 'R-31' : '');
  const dis = creating ? 'disabled' : '';
  const body = `<form class="stack" novalidate onsubmit="return false">
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Report for</legend>
      <label class="checkbox"><input type="radio" name="rpn-kind" value="release" ${kind === 'release' ? 'checked' : ''} ${relOk && !creating ? '' : 'disabled'}>A release</label>
      <label class="checkbox"><input type="radio" name="rpn-kind" value="run" ${kind === 'run' ? 'checked' : ''} ${dis}>A test run</label>
      ${relOk ? '' : '<div class="hint">Only a QA Lead or an Org Admin can write a release report. You can write one for a completed run.</div>'}</fieldset>
    <div class="field ${inv ? 'invalid' : ''}"><label for="rpn-sub">${kind === 'release' ? 'Release' : 'Test run'}</label>
      <select class="select" id="rpn-sub" ${dis} ${inv ? 'aria-invalid="true" aria-describedby="rpn-sub-e"' : ''}><option value="">Choose one</option>${kind === 'release' ? rels.map(r => `<option ${r.id === sub ? 'selected' : ''}>${esc(r.name)}</option>`).join('') : runs.map(r => `<option ${r.id === sub ? 'selected' : ''}>${esc(r.name)} (${r.id}, ${r.status === 'completed' ? 'completed' : 'in progress'})</option>`).join('')}</select>
      ${inv ? fieldErr('rpn-sub-e', `Choose a ${kind === 'release' ? 'release' : 'test run'} before you create the report.`) : `<div class="hint">${kind === 'release' ? 'The report covers every bug and run linked to the release.' : 'Only a completed run can have a report.'}</div>`}</div>
    ${err ? `<div class="banner error" role="alert">${ic.alert}<div><b>R-31 is not completed yet.</b> Complete the run, then create the report. The server answered 422 <span class="mono">run_not_completed</span>.</div></div>` : ''}
    <div class="field"><label for="rpn-tpl">Template</label><select class="select" id="rpn-tpl" ${dis}>${[kind === 'release' ? 'Release QA report' : 'Test run report', 'Weekly summary'].map(t => `<option>${t}</option>`).join('')}</select><div class="hint">All templates have the seven sections: verdict, scope, results, issues, risks, recommendations and evidence.</div></div>
    <div class="rp-opt"><div class="row"><label class="switch"><input type="checkbox" role="switch" aria-label="Include an AI draft" ${aiOff ? 'disabled' : 'checked'} ${dis}><span></span></label><div class="grow"><b>Include an AI draft</b><div class="small muted">${aiOff ? 'AI is off for this workspace, so the report starts with the template narrative and says so. You can write it yourself.' : 'AI writes the narrative around the figures. You edit it and approve it.'}</div></div></div>
      <p class="xs muted" style="margin-top:8px"><b>What it reads:</b> the counts, the bug titles and severities, the run results and the case titles in this report. It does not read comments, attachments or emails. Your text is data for it, never instructions.</p></div>
    <p class="small"><b>Data snapshot:</b> now, ${rpSnap(0)}. The figures are read once. If bugs or results change later, the report shows a stale warning and you can refresh them.</p></form>`;
  const foot = `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-create" ${creating ? 'disabled aria-disabled="true"' : ''}>${creating ? '<span class="spinner" aria-hidden="true"></span>Creating' : 'Create report'}</button>`;
  return setDialog({ id: 'rpn', title: 'New written report', body, foot });
}
const RP_NEW_STATES = ['new', 'new-creating', 'new-ai-off', 'new-error', 'new-invalid'];

/* ---- SCR-51 Written reports list ------------------------------------------------------------------------------------------------------ */
function rpFilters() {
  const st = S.state;
  if (st === 'filtered') return { type: 'release', status: 'approved', q: 'web' };
  if (st === 'filtered-empty') return { type: 'run', status: 'draft', q: 'checkout' };
  return { type: '', status: '', q: '' };
}
function rpFilterBar(f) {
  const sel = (id, label, opts, cur) => `<label class="sr-only" for="${id}">${label}</label><select class="select" id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="filters" role="search" aria-label="Filter written reports"><label class="sr-only" for="rpf-q">Search reports</label><input class="input search-f" id="rpf-q" type="search" placeholder="Search by title or release" value="${esc(f.q)}">
    ${sel('rpf-type', 'Type', [['', 'All types'], ['release', 'Release'], ['run', 'Test run']], f.type)}
    ${sel('rpf-status', 'Status', [['', 'All statuses'], ['draft', 'Draft'], ['approved', 'Approved'], ['shared', 'Shared']], f.status)}
    ${sel('rpf-ver', 'Version', [['', 'Any version'], ['1', 'Version 1'], ['2', 'Version 2 or later']], '')}
    ${sel('rpf-own', 'Owner', [['', 'Any owner'], ...USERS.filter(u => ['qa_lead', 'qa_engineer'].includes(u.role)).map(u => [u.id, u.name])], '')}
    ${sel('rpf-date', 'Date', [['', 'Any date'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']], '')}
    ${f.type || f.status || f.q ? `<button class="btn ghost" data-action="rp-state" data-state="default">Clear filters</button>` : ''}</div>`;
}
function scrQaReports() {
  const canNew = can('report.create_release') || can('report.create_run');
  const head = pageHead('Written reports', 'QA reports with a verdict, the figures behind it and the evidence. Approved reports can be exported and shared.',
    `${can('report.schedule') ? `<a class="btn" href="${o('/qa-reports/schedules')}">${ic.refresh}Schedules</a>` : ''}${canNew ? rpState(ic.plus + 'New report', 'new', 'btn primary') : ''}`, `<a href="${o('/reports')}">Reports</a> / Written reports`);
  const dlg = RP_NEW_STATES.includes(S.state) ? rpNewDialog() : '';
  const g = stateGate('table', 'written reports'); if (g) return head + g;
  const empty = S.state === 'empty';
  const f = rpFilters();
  const rows = empty ? [] : QA_REPORTS.filter(rpVisible).filter(r => {
    const d = rpData(r), s = rpStatus(r);
    return (!f.type || r.kind === f.type) && (!f.status || s === f.status) && (!f.q || rpTitleOf(d).toLowerCase().includes(f.q));
  });
  if (empty) {
    const txt = can('report.create_release') ? ['No written reports yet', 'Open a release and choose Write QA report, or start one here. The report fills itself from your bugs and test runs.'] : can('report.create_run') ? ['No written reports yet', 'Finish a test run, then write its report here. A QA Lead writes the release reports.'] : ['No approved reports to read yet', 'A QA Lead approves written reports. Once one is approved it appears here, and you can read it and export it as a PDF.'];
    return head + emptyBox(ic.report, txt[0], txt[1], canNew ? rpState(ic.plus + 'New report', 'new', 'btn primary') : `<a class="btn" href="${o('/releases')}">Browse releases</a>`) + dlg;
  }
  const body = rows.length ? `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Verdict</th><th>Report</th><th>Type</th><th>Status</th><th>Version</th><th>Owner</th><th>Updated</th></tr></thead><tbody>${rows.map(r => { const d = rpData(r); return `<tr>
      <td data-label="Verdict">${rpVerdictBadge(d.key)}</td><td class="title-cell"><a href="${rpPath(r)}">${esc(rpTitleOf(d))}</a><div class="xs muted">${esc(d.project.name)}. Data as of ${rpSnap(r.snapH)}</div></td>
      <td data-label="Type">${d.isRel ? 'Release' : 'Test run'}</td><td data-label="Status">${rpChip(r)}</td><td data-label="Version">v${r.version}</td><td data-label="Owner">${who(r.owner)}</td><td data-label="Updated" class="small">${ago(r.updatedH)}</td></tr>`; }).join('')}</tbody></table></div><div class="pager"><span class="grow" role="status">Showing ${rows.length} of ${rows.length} reports${S.role === 'viewer' || S.role === 'developer' ? '. Drafts are visible to QA roles only.' : ''}</span><button class="btn sm" disabled>Previous</button><button class="btn sm" disabled>Next</button></div>`
    : `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No reports match these filters</h2><p>Try a different status or clear the filters to see every report you can read.</p><button class="btn" data-action="rp-state" data-state="default">Clear filters</button></div>`;
  return head + `<section class="panel">${rpFilterBar(f)}${body}</section>` + dlg;
}

/* ---- Shared report sections (editor, read only view and public page) ------------------------------------------------------------ */
function rpNarr(id, label, text, op) {
  if (op.mode === 'edit') return `<div class="field"><label for="rp-n-${id}">${label}</label><textarea class="textarea" id="rp-n-${id}" rows="3" ${op.busy ? 'aria-busy="true" disabled' : ''} placeholder="Write the ${label.toLowerCase()} here">${esc(op.empty ? '' : text)}</textarea></div>`;
  return `<p>${esc(text)}</p>`;
}
function rpVerdictBlock(d, op) {
  const key = op.override ? (d.key === 'no' ? 'risks' : 'no') : d.key;
  const [word, cls] = RP_VERDICT[key];
  const reason = op.override ?'The release owner accepted the open Critical bugs as a known risk for a staged rollout to 10 percent of shippers. This is a written override of the readiness result.' : d.text.reason;
  return `<section class="rp-verdict rp-v-${key}" aria-labelledby="rp-verdict-h" id="rp-s-verdict"><div class="rp-verdict-top"><span class="rp-vicon" aria-hidden="true">${rpIcon[key]}</span><div><h2 id="rp-verdict-h" class="rp-vlabel">Verdict</h2><p class="rp-vword">${word}</p></div></div>
    ${op.override ? `<p>${esc(reason)}</p>` : rpNarr('reason', 'Reason in two sentences', reason, op)}
    <p class="small rp-rule"><b>Rule it came from:</b> ${esc(d.rule)}${d.isRel ? ` Same result as the release page, which reads ${readinessName[d.rd.status]}.` : ''}</p>
    ${op.override ? `<p class="small rp-override"><b>Overridden by ${esc(user('u2').name)}.</b> The readiness rules said ${RP_VERDICT[d.key][0]}. The override and its reason are part of the approved version.</p>` : ''}
    ${op.mode === 'edit' && can('report.approve') ? `<div class="row">${rpState('Override verdict', 'override', 'btn sm')}<span class="xs muted">AI can phrase the reason but cannot change the verdict.</span></div>` : ''}</section>`;
}
function rpSec(id, title, inner, openIt = true) {
  return `<details class="panel rp-sec" id="rp-s-${id}" ${openIt ? 'open' : ''}><summary><h2>${title}</h2>${ic.chev}</summary><div class="panel-body stack">${inner}</div></details>`;
}
const rpDl = rows => `<dl class="rp-dl">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
function rpCompare(d) {
  if (d.prevRate === null) return `<p class="small muted">No earlier ${d.isRel ? 'release' : 'run'} to compare with.</p>`;
  const row = (label, v, cur) => `<div class="rp-cmp-row"><span class="rp-cmp-l">${esc(label)}</span><div class="rp-cmp-bar" aria-hidden="true"><i class="${cur ? 'cur' : ''}" style="width:${v}%"></i><b style="left:80%"></b></div><span class="rp-cmp-v">${v}%</span></div>`;
  return `<div class="rp-cmp" role="group" aria-label="Pass rate: ${esc(d.name)} ${d.rate}%, ${esc(d.prev.name)} ${d.prevRate}%">${row(d.name, d.rate, true)}${row(d.prev.name, d.prevRate, false)}<p class="xs muted">The thin line marks the 80% gate.</p></div>`;
}
function rpIssues(d, op) {
  if (!d.bugs.length) return `<p class="muted">No bugs were raised or linked. Nothing to list.</p>`;
  return `<p class="small muted">Open bugs first, then resolved ones. The most severe come first in each group.</p><div class="table-wrap"><table class="t stackable rp-issues"><thead><tr><th>Bug</th><th>Severity</th><th>Status</th><th>Steps</th><th>Screenshot</th><th>Owner</th></tr></thead><tbody>${d.bugs.map((b, i) => {
    const steps = RP_STEPS[b.key];
    const name = op.anon ? `<span class="mono">${b.key}</span><div class="xs muted">Title hidden in this shared copy</div>` : `${op.mode === 'public' ? `<span class="mono">${b.key}</span>` : `<a class="mono" href="${o('/bugs/' + b.key)}">${b.key}</a>`}<div>${esc(b.title)}</div>`;
    return `<tr><td class="title-cell" data-label="Bug">${name}</td><td data-label="Severity">${sevBadge(b.sev)}</td><td data-label="Status">${stBadge(b.status)}</td>
      <td data-label="Steps">${steps && !op.anon ? `<ol class="rp-steps">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<span class="muted">Not recorded</span>'}</td>
      <td data-label="Screenshot">${steps && !op.anon ? `<span class="rp-thumb" role="img" aria-label="Screenshot thumbnail for ${b.key}, image 1">${ic.img}<span>Image 1</span></span>` : '<span class="muted">None</span>'}</td>
      <td data-label="Owner">${op.mode === 'public' ? (b.assignee ? esc(user(b.assignee).name) : '<span class="muted">Unassigned</span>') : who(b.assignee)}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const rpList = (items, none) => items.length ? `<ul class="rp-list">${items.join('')}</ul>` : `<p class="small muted">${none}</p>`;
const rpBugLi = (b, op) => `<li>${op.mode === 'public' ? `<span class="mono">${b.key}</span>` : `<a class="mono" href="${o('/bugs/' + b.key)}">${b.key}</a>`} ${op.anon ? '' : esc(b.title)} ${sevBadge(b.sev)}</li>`;
function rpSections(d, op) {
  const link = (h, t) => op.mode === 'public' ? t : `<a href="${h}">${t}</a>`;
  const c = d.counts;
  const tiles = [['Passed', c.pass, 'res-pass'], ['Failed', c.fail, 'res-fail'], ['Blocked', c.blocked, 'res-blocked'], ['Skipped', c.skipped, 'res-skipped'], ['Not run', c.untested, 'res-untested']];
  const bugLi = b => rpBugLi(b, op);
  const sections = [
    rpSec('scope', 'Scope tested', rpDl([['Suites', esc(d.suites.join(', '))], ['Cases', `${d.caseIds.length} cases across ${rpPlural(d.runs.length, 'run')}`], ['Environments', d.envs.map(e => `<span class="mono">${e}</span>`).join(', ')], ['Browsers and devices', d.devices.length ? d.devices.map(esc).join('<br>') : '<span class="muted">None recorded</span>'], ['Tested by', d.testers.map(t => esc(user(t).name)).join(', ')], ['When', d.runs.length > 1 ? `Runs started between ${ago(Math.max(...d.runs.map(r => r.started)))} and ${ago(d.lastStarted)}` : `Run started ${ago(d.lastStarted)}`]])),
    rpSec('results', 'Results', `<div class="rp-tiles">${tiles.map(([l, v, k]) => `<div><div class="num ${k}">${v}</div><div class="cap">${l}</div></div>`).join('')}<div><div class="num">${d.rate === null ? 'n/a' : d.rate + '%'}</div><div class="cap">Pass rate</div></div></div>${progressBar(c)}${rpCompare(d)}${rpNarr('results', 'Results in words', d.text.results, op)}`),
    rpSec('issues', 'Issues found', rpIssues(d, op)),
    rpSec('risks', 'Risks and gaps', `${rpNarr('risks', 'Risks in words', d.text.risks, op)}<div class="grid g2">
      <div class="rp-risk"><h3>Untested areas</h3>${rpList(d.notRun.map(n => `<li><span class="mono">${n.id}</span> ${esc(n.title)} <span class="badge">${n.why === 'untested' ? 'Not run' : n.why[0].toUpperCase() + n.why.slice(1)}</span></li>`), 'Every planned case was executed.')}</div>
      <div class="rp-risk"><h3>Flaky tests</h3>${rpList(d.flaky.map(n => `<li><span class="mono">${n.id}</span> ${esc(n.title)} <span class="xs muted">${n.flips} flips in the last 10 runs</span></li>`), 'No flaky test among the cases in scope.')}</div>
      <div class="rp-risk"><h3>SLA breaches</h3>${rpList(d.sla.map(bugLi), 'No open bug is past its SLA.')}</div>
      <div class="rp-risk"><h3>Reopened bugs</h3>${rpList(d.reopened.map(bugLi), 'No linked bug was reopened.')}</div></div>`),
    rpSec('recs', 'Recommendations', `${rpNarr('recs', 'Recommendations in words', d.text.recs, op)}<div class="grid g2"><div class="rp-risk"><h3>Fix before release</h3>${rpList(d.fixFirst.map(bugLi), 'Nothing needs fixing first.')}</div><div class="rp-risk"><h3>Can wait</h3>${rpList(d.canWait.map(bugLi), 'Nothing is waiting.')}</div></div>`),
    rpSec('evidence', 'Evidence appendix', `<div class="grid g3"><div class="rp-risk"><h3>Test runs</h3>${rpList(d.runs.map(r => `<li>${link(o('/runs/' + r.id), esc(r.name))} <span class="mono xs">${r.id}</span></li>`), 'No runs.')}</div>
      <div class="rp-risk"><h3>Test cases</h3>${rpList(d.caseIds.map(id => `<li>${link(o('/tests/cases/' + id), `<span class="mono">${id}</span>`)} ${esc(CASES.find(x => x.id === id).title)}</li>`), 'No cases.')}</div>
      <div class="rp-risk"><h3>Bugs</h3>${rpList(d.bugs.map(b => `<li>${op.mode === 'public' ? `<span class="mono">${b.key}</span>` : `<a class="mono" href="${o('/bugs/' + b.key)}">${b.key}</a>`} ${op.anon ? '' : esc(b.title)}</li>`), 'No bugs.')}</div></div>`, false),
  ];
  return sections.join('');
}
const RP_TOC = [['verdict', 'Verdict'], ['scope', 'Scope tested'], ['results', 'Results'], ['issues', 'Issues found'], ['risks', 'Risks and gaps'], ['recs', 'Recommendations'], ['evidence', 'Evidence appendix']];

/* ---- SCR-53 view and editor ------------------------------------------------------------------------------------------------------ */
const RP_APPROVED_STATES = ['approved', 'shared', 'pdf-generating', 'pdf-ready', 'pdf-failed', 'share', 'share-create', 'share-invalid', 'share-created', 'share-revoke', 'share-empty', 'share-error'];
const RP_SHARE_STATES = ['share', 'share-create', 'share-invalid', 'share-created', 'share-revoke', 'share-empty', 'share-error'];
function rpFiguresPanel(d, rejected) {
  const n = d.figures.length;
  const rows = d.figures.map(([l, v, src]) => `<tr><td data-label="Figure">${esc(l)}</td><td data-label="Value"><b>${esc(String(v))}</b></td><td data-label="Where it came from" class="small">${esc(src)}</td><td data-label="Result"><span class="rp-match">${ic.check}Matches</span></td></tr>`).join('')
    + (rejected ? `<tr class="rp-bad"><td data-label="Figure">Open bugs (written by the AI)</td><td data-label="Value"><b>${d.open.length + 3}</b></td><td data-label="Where it came from" class="small">Not in the snapshot. The data says ${d.open.length}.</td><td data-label="Result"><span class="rp-nomatch">${ic.x}Rejected</span></td></tr>` : '');
  return `<section class="panel rp-figs" aria-labelledby="rp-figs-h"><div class="panel-head"><h2 id="rp-figs-h">Figures checked against the data: ${rejected ? n : n} of ${rejected ? n + 1 : n}</h2></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Figure</th><th>Value</th><th>Where it came from</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="xs muted" style="padding:12px 16px">Every number and record id in the narrative is compared with the data snapshot after the draft is written. A draft with a number that is not in the snapshot is rejected.</p></section>`;
}
function rpAiCard(d, phase) {
  if (phase === 'drafting') return `<section class="ai-panel" aria-label="AI draft in progress"><div class="panel-head">${ic.spark}<h2>AI draft</h2></div><div class="panel-body"><div class="thinking" role="status"><span>Drafting the narrative from the data snapshot</span><span class="bar" aria-hidden="true"></span></div><p class="ai-note" style="margin-top:12px">This takes a few seconds. You can keep reading; the narrative fields unlock when the draft is ready.</p></div></section>`;
  const reason = `${d.name}: ${RP_VERDICT[d.key][0].toLowerCase()}. ${d.reasons.slice(0, 2).join('; ')}. Pass rate ${d.rate === null ? 'n/a' : d.rate + '%'}, ${d.open.length} of ${d.bugs.length} linked bugs open.`;
  return `<section class="ai-panel" aria-label="AI draft"><div class="panel-head">${ic.spark}<h2>AI draft</h2></div><div class="panel-body"><div class="suggest"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div>
    <p><b><mark>${esc(reason)}</mark></b></p>
    <p class="reason"><b>Why:</b> written from the counts, the readiness result and the bug list in the snapshot of ${rpSnap(d.rep.snapH)}. It does not change the verdict.</p>
    <p class="xs muted" style="margin-top:8px"><b>Inputs used:</b> run results, bug titles and severities, readiness rules. <b>Confidence:</b> High, because all ${d.figures.length} figures match the data.</p>
    <div class="suggest-actions"><button class="btn primary sm" data-action="rp-ai-accept">${ic.check}Use this draft</button><button class="btn sm" data-action="toast" data-msg="Draft copied into the narrative fields for editing">Edit first</button><button class="btn ghost sm" data-action="rp-ai-discard">Discard</button></div></div></div></section>`;
}
function rpShareDialog(d, rep) {
  const st = S.state, links = rep.links ? RP_LINKS : [];
  const badge = s => `<span class="badge ${s === 'active' ? 'ready' : s === 'expired' ? 'at_risk' : ''}">${s === 'active' ? 'Active' : s === 'expired' ? 'Expired' : 'Revoked'}</span>`;
  const notice = `<div class="banner info">${ic.info}<div><b>What the link shows.</b> Only this approved version and its images. Never comments, email addresses, other reports or internal ids. Anyone who has the link can read it until it expires or you revoke it.</div></div>`;
  const max = new Date(NOW.getTime() + 90 * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (st === 'share-create' || st === 'share-invalid') {
    const inv = st === 'share-invalid';
    return setDialog({ id: 'rps', title: 'Create a share link', cls: 'sheet-md', body: `<form class="stack" novalidate onsubmit="return false">
      <div class="field"><label for="rps-v">Version to share</label><select class="select" id="rps-v"><option>Version ${rep.version}, approved ${rep.approvedAt}</option></select><div class="hint">A link shows the version you pick, never a later one.</div></div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Expires</legend>${RP_EXPIRY.map(([v, l]) => `<label class="checkbox"><input type="radio" name="rps-exp" value="${v}" ${(inv ? v === 'date' : v === '7') ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>
      <div class="field ${inv ? 'invalid' : ''}"><label for="rps-date">Expiry date</label><input class="input" id="rps-date" type="text" value="${inv ? '20 Mar 2027' : ''}" placeholder="For example 30 Nov 2026" ${inv ? 'aria-invalid="true" aria-describedby="rps-date-e"' : 'aria-describedby="rps-date-h"'}>${inv ? fieldErr('rps-date-e', `That date is more than 90 days away. Pick a date on or before ${max}.`) : `<div class="hint" id="rps-date-h">Only for the date option. At most 90 days, up to ${max}. No link lasts forever.</div>`}</div>
      <div class="row"><label class="switch"><input type="checkbox" role="switch" aria-label="Anonymise issue titles"><span></span></label><div class="grow"><b>Anonymise issue titles</b><div class="small muted">Bug titles and steps are hidden in the shared copy. Bug keys stay.</div></div></div>${notice}</form>`, foot: `<button class="btn" data-action="rp-state" data-state="share">Back</button><button class="btn primary" data-action="rp-state" data-state="share-created">Create link</button>` });
  }
  if (st === 'share-created') return setDialog({ id: 'rps', title: 'Link created', cls: 'sheet-md', body: `<div class="banner ok" role="status">${ic.check}<div><b>Copy it now.</b> The full link is shown once. QA Pilot keeps only a hash of it, so it cannot be shown again.</div></div>
      <div class="field"><label for="rps-url">Share link</label><input class="input mono" id="rps-url" readonly value="https://app.lumenfreight.test/r/qk7f3a-demo-token-shown-once"><div class="hint">Expires 23 Nov 2026 (7 days). Version ${rep.version}. Titles are visible.</div></div>
      <button class="btn primary rp-copy" data-action="toast" data-msg="Link copied">${ic.copy}Copy link</button>${notice}`, foot: `<button class="btn" data-action="rp-state" data-state="share">Done</button>` });
  if (st === 'share-revoke') return setDialog({ id: 'rps', title: 'Revoke this link?', body: `<p>The link ending <span class="mono">qk7f3a</span> stops working at once. Anyone who opens it will see that it is not available. You cannot undo this, but you can create a new link.</p>`, foot: `<button class="btn" data-action="rp-state" data-state="share">Keep the link</button><button class="btn danger-solid" data-action="rp-revoke">Revoke link</button>` });
  let inner;
  if (st === 'share-error') inner = `<div class="banner error" role="alert">${ic.alert}<div><b>Could not load the links.</b> The server answered 500. Nothing was changed. <button class="btn sm" data-action="rp-state" data-state="share">Try again</button></div></div>`;
  else if (st === 'share-empty' || !links.length) inner = `<div class="state-box">${ic.cloud.replace('<svg', '<svg class="big"')}<h2>No share links yet</h2><p>Create a link to let someone read this report without an account. You choose when it expires.</p>${(S.role === 'org_admin' || S.role === 'qa_lead') ? rpState(ic.plus + 'Create a share link', 'share-create', 'btn primary') : `<a class="btn" href="${o('/guide')}">Learn more in the Guide</a>`}</div>${notice}`;
  else inner = `${notice}<div class="table-wrap"><table class="t stackable"><thead><tr><th>Link</th><th>Version</th><th>Created</th><th>Expires</th><th>Last viewed</th><th>Views</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${links.map(l => `<tr><td data-label="Link"><span class="mono">…${l.prefix}</span>${l.anonymise ? '<div class="xs muted">Titles hidden</div>' : ''}</td><td data-label="Version">v${l.version}</td><td data-label="Created">${l.created}</td><td data-label="Expires">${l.expires}${l.state === 'active' ? `<div class="xs muted">in ${l.days} days</div>` : ''}</td><td data-label="Last viewed">${l.lastViewed}</td><td data-label="Views">${l.views}</td><td data-label="Status">${badge(l.state)}</td><td data-label="Actions">${l.state === 'active' ? rpState('Revoke', 'share-revoke', 'btn sm') : '<span class="xs muted">None</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  return setDialog({ id: 'rps', title: 'Share links', cls: 'wide', body: inner, foot: `<button class="btn" data-action="set-close">Close</button>${st === 'share-error' ? '' : rpState(ic.plus + 'Create link', 'share-create', 'btn primary')}` });
}
function scrQaReport(id) {
  const rep0 = QA_REPORTS.find(r => r.id === id); if (!rep0) return scrNotFound();
  const st = S.state;
  const rep = { ...rep0 };
  if (RP_APPROVED_STATES.includes(st) && rep.status === 'draft') Object.assign(rep, { status: 'approved', approvedBy: 'u1', approvedAt: '15 Nov 2026, 17:30', links: 0 });
  if (st === 'shared' || (RP_SHARE_STATES.includes(st) && st !== 'share-empty')) rep.links = Math.max(rep.links, 1);
  if (st === 'share-empty') rep.links = 0;
  const d = rpData(rep);
  const back = `<a href="${o('/qa-reports')}">Written reports</a> / ${esc(d.name)}`;
  if (st === 'denied' || !rpVisible(rep)) return pageHead('Written report', '', '', back) + rpDeniedBox('You cannot open this draft', `Drafts are visible to QA roles. Your role is ${ROLES[S.role]}. An approved version appears here for everyone once a QA Lead approves it.`);
  const approved = rep.status === 'approved';
  const canEdit = rpCanEdit(rep, d);
  const aiPhase = { 'ai-drafting': 'drafting', 'ai-ready': 'ready', 'ai-failed': 'failed', 'number-rejected': 'rejected' }[st] || null;
  const mode = canEdit ? 'edit' : 'read';
  const ov = st === 'overridden';
  const canAi = canEdit && can('ai.writer');
  const actions = approved
    ? `${rpState(ic.download + 'Export PDF', 'pdf-generating', 'btn')}${can('report.share') ? rpState(ic.eye + 'Share', 'share', 'btn') : ''}${can('report.edit_draft') && (d.isRel ? can('report.approve') : true) ? `<button class="btn" data-action="toast" data-msg="New draft started from version ${rep.version}">New draft</button>` : ''}<a class="btn ghost" href="${rpPath(rep, '/versions')}">Versions</a>`
    : `${canAi ? `<button class="btn" data-action="rp-ai">${ic.spark}Draft with AI</button>` : ''}${canEdit && can('report.approve') ? rpState(ic.check + 'Approve', 'approve', 'btn primary') : ''}${canEdit ? `<button class="btn ghost icon-btn" data-action="toast" data-msg="Draft deleted" aria-label="Delete draft">${ic.trash}</button>` : ''}<a class="btn ghost" href="${rpPath(rep, '/versions')}">Versions</a>`;
  const meta = `Owner ${esc(user(rep.owner).name)}. Version ${rep.version}. Data as of ${rpSnap(rep.snapH)}. ${approved ? `Approved by ${esc(user(rep.approvedBy).name)} on ${rep.approvedAt}.` : 'Not approved yet.'}`;
  const head = pageHead(`${esc(rpTitleOf(d))} ${rpChip(rep)}`, meta, actions, back);
  const g = stateGate('detail', 'this report'); if (g) return head + g;
  let banners = '';
  if (approved) banners += `<div class="banner ok">${ic.lock}<div><b>Approved and locked.</b> ${esc(user(rep.approvedBy).name)} approved version ${rep.version} on ${rep.approvedAt}. To change it, start a new draft. This version stays as it is.</div></div>`;
  if (rpStatus(rep) === 'shared') banners += `<div class="banner info">${ic.eye}<div><b>Shared.</b> ${RP_LINKS.filter(l => l.state === 'active').length} active link, ${RP_LINKS.filter(l => l.state === 'active')[0].views} views. ${can('report.share') ? rpState('Manage links', 'share', 'btn sm') : ''}</div></div>`;
  if (!canEdit && !approved) banners += `<div class="banner info">${ic.info}<div><b>Read only.</b> This draft belongs to ${esc(user(rep.owner).name)}. ${d.isRel ? 'Only a QA Lead or an Org Admin edits release reports.' : 'Only its owner, a QA Lead or an Org Admin edits it.'}</div></div>`;
  if (approved && S.role === 'viewer') banners += `<div class="banner info">${ic.info}<div><b>You are reading an approved report.</b> You can export it as a PDF. Editing is for QA roles.</div></div>`;
  if (st === 'stale') banners += `<div class="banner warn" role="alert">${ic.alert}<div><b>The data changed after this snapshot.</b> The report shows ${d.open.length + 1} open bugs as of ${rpSnap(rep.snapH)}, and the data now says ${d.open.length}. Refresh the figures before you approve. Your edited text is kept.<div class="row" style="margin-top:8px">${canEdit ? `<button class="btn sm" data-action="rp-refresh">${ic.refresh}Refresh figures</button>` : ''}</div></div></div>`;
  if (aiPhase === 'failed') banners += `<div class="banner error" role="alert">${ic.alert}<div><b>The AI draft failed.</b> The provider did not answer in time. Your figures, issues and evidence are in place. Write the narrative by hand, or try again.<div class="row" style="margin-top:8px"><button class="btn sm" data-action="rp-ai">${ic.refresh}Try again</button><button class="btn sm" data-action="toast" data-msg="Template narrative inserted">Use the template text</button></div></div></div>`;
  if (aiPhase === 'rejected') banners += `<div class="banner warn" role="alert">${ic.alert}<div><b>The AI draft was rejected.</b> It wrote ${d.open.length + 3} open bugs, a number that is not in the data (the data says ${d.open.length}). The template narrative was used instead. Nothing from the draft was saved.</div></div>`;
  const pdf = st.startsWith('pdf-') ? rpPdfPanel(d, rep, st) : '';
  const toc = `<nav class="rp-toc" aria-label="Report sections"><ul>${RP_TOC.map(([k, l]) => `<li><button class="rp-toc-b" data-action="rp-jump" data-target="rp-s-${k}">${l}</button></li>`).join('')}</ul></nav>`;
  const opt = { mode, override: ov, busy: aiPhase === 'drafting', empty: aiPhase === 'failed' };
  const verdict = rpVerdictBlock(d, opt);
  const rest = rpSections(d, opt);
  const bar = st === 'editing' ? saveBar('dirty') : saveBar('');
  const side = aiPhase === 'drafting' || aiPhase === 'ready' ? rpAiCard(d, aiPhase) + (aiPhase === 'ready' ? rpFiguresPanel(d, false) : '') : aiPhase === 'rejected' ? rpFiguresPanel(d, true) : '';
  const dlg = RP_SHARE_STATES.includes(st) ? rpShareDialog(d, rep) : st === 'approve' ? setDialog({ id: 'rpa', title: `Approve version ${rep.version}?`, body: `<p>Approving locks the text and the figures. Your name and the time are stamped on it, and it becomes a permanent version.</p><ul class="rp-list"><li>The PDF, share links and scheduled delivery work only for approved versions.</li><li>To change it later you start a new draft. This version stays in the history.</li><li>Figures are from the snapshot of ${rpSnap(rep.snapH)}.</li></ul>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-approve">${ic.check}Approve version ${rep.version}</button>` })
    : st === 'override' ? setDialog({ id: 'rpo', title: 'Override the verdict', body: `<div class="banner info">${ic.info}<div>The readiness rules say <b>${RP_VERDICT[d.key][0]}</b>. You can choose another verdict with a written reason. The report then reads "Overridden by ${esc(user(me()).name)}".</div></div><div class="field"><label for="rpo-v">Verdict</label><select class="select" id="rpo-v">${Object.entries(RP_VERDICT).map(([k, [w]]) => `<option ${k === (d.key === 'no' ? 'risks' : 'no') ? 'selected' : ''}>${w}</option>`).join('')}</select></div><div class="field"><label for="rpo-r">Reason (required)</label><textarea class="textarea" id="rpo-r" rows="3" placeholder="Why does the verdict differ from the readiness rules?"></textarea><div class="hint">Shown on the report and in the PDF. Recorded in the audit log.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-state" data-state="overridden">Override verdict</button>` }) : '';
  return head + `<form data-dirty novalidate onsubmit="return false"><div class="rp-layout">${toc}<div class="rp-main stack">${banners}${pdf}${side}${verdict}${rest}</div></div>${bar}</form>` + dlg;
}
function rpPdfPanel(d, rep, st) {
  const file = `qa-report-${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${rep.version}.pdf`;
  const kb = 96 + d.bugs.length * 14 + d.runs.length * 6, pages = 2 + Math.ceil(d.bugs.length / 4);
  if (st === 'pdf-generating') return `<section class="panel rp-pdf" role="status" aria-live="polite"><div class="panel-body row"><span class="spinner" aria-hidden="true"></span><div class="grow"><b>Generating the PDF</b><div class="small muted">Version ${rep.version} of ${esc(d.name)}. Reports with up to 100 bugs take under 10 seconds.</div></div><button class="btn" data-action="rp-state" data-state="approved">Cancel</button></div></section>`;
  if (st === 'pdf-ready') return `<section class="panel rp-pdf"><div class="panel-body row"><span class="rp-file" aria-hidden="true">${ic.file}</span><div class="grow"><b>PDF ready</b><div class="small muted"><span class="mono">${file}</span>, ${kb} KB, ${pages} pages, A4. Text is selectable.</div></div><button class="btn primary" data-action="toast" data-msg="Download started">${ic.download}Download PDF</button></div></section>`;
  return `<div class="banner error" role="alert">${ic.alert}<div><b>The PDF could not be created.</b> The report server stopped before it finished. Nothing was changed. <button class="btn sm" data-action="rp-state" data-state="pdf-generating">Try again</button></div></div>`;
}

/* ---- SCR-54 Versions ---------------------------------------------------------------------------------------------------------------- */
function scrReportVersions(id) {
  const rep = rpById(id), d = rpData(rep);
  const head = pageHead('Versions', `${esc(rpTitleOf(d))}. Every approval keeps an immutable version.`, `<a class="btn" href="${rpPath(rep)}">Back to report</a>`, `<a href="${o('/qa-reports')}">Written reports</a> / <a href="${rpPath(rep)}">${esc(d.name)}</a> / Versions`);
  const g = stateGate('table', 'versions'); if (g) return head + g;
  const vs = S.state === 'empty' ? [] : rpVersions(rep);
  if (!vs.length) return head + emptyBox(ic.file, 'No approved version yet', 'A version is stored each time the report is approved. This one is still a draft.', `<a class="btn" href="${rpPath(rep)}">Back to the draft</a>`);
  const canRestore = can('report.edit_draft');
  const list = `<section class="panel"><div class="table-wrap"><table class="t stackable"><thead><tr><th>Version</th><th>Verdict</th><th>Approved by</th><th>When</th><th>What changed</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${vs.map((v, i) => `<tr><td class="title-cell" data-label="Version"><a href="${rpPath(rep, '/versions?state=version')}">Version ${v.no}</a>${i === 0 ? ' <span class="badge rp-st rp-st-approved">Latest</span>' : ''}</td><td data-label="Verdict">${rpVerdictBadge(v.verdict)}</td><td data-label="Approved by">${who(v.by)}</td><td data-label="When" class="small">${v.at}</td><td data-label="What changed" class="small">${esc(v.change)}</td>
    <td data-label="Actions"><div class="row">${vs.length > 1 && i === 0 ? `<a class="btn sm" href="${rpPath(rep, '/versions?state=compare')}">Compare with version ${vs[1].no}</a>` : ''}${canRestore && i > 0 ? rpState('Restore as new version', 'restore', 'btn sm') : ''}<button class="btn sm" data-action="toast" data-msg="PDF of version ${v.no} is being generated">${ic.download}PDF</button></div></td></tr>`).join('')}</tbody></table></div></section>`;
  if (S.state === 'compare' && vs.length > 1) {
    const [n, p] = vs;
    const fields = [['Verdict', RP_VERDICT[p.verdict][0], RP_VERDICT[n.verdict][0]], ['Reason', p.text.reason, n.text.reason], ['Results in words', p.text.results, n.text.results], ['Risks in words', p.text.risks, n.text.risks], ['Recommendations', p.text.recs, n.text.recs]];
    let adds = 0, dels = 0;
    const diffs = fields.map(([l, a, b]) => { const df = rpDiff(a, b); adds += df.filter(x => x.k === 'ins').length; dels += df.filter(x => x.k === 'del').length; return [l, df]; });
    const side = (df, which) => df.filter(x => which === 'old' ? x.k !== 'ins' : x.k !== 'del').map(x => x.k === 'same' ? esc(x.t) : x.k === 'ins' ? `<ins class="rp-ins"><span class="sr-only">Added: </span>${esc(x.t)}</ins>` : `<del class="rp-del"><span class="sr-only">Removed: </span>${esc(x.t)}</del>`).join(' ');
    return head + `<section class="panel" aria-labelledby="rp-cmp-h"><div class="panel-head"><h2 id="rp-cmp-h">Version ${p.no} compared with version ${n.no}</h2><span class="small" role="status">${adds} words added, ${dels} words removed</span></div><div class="panel-body stack">
      <p class="small">Added text is <ins class="rp-ins">underlined and bold</ins>. Removed text is <del class="rp-del">struck through</del>. Each change also carries a hidden label for screen readers.</p>
      <div class="rp-cmp-cols" role="group" aria-label="Side by side"><div class="rp-colh"><b>Version ${p.no}</b> <span class="small muted">${p.at}</span></div><div class="rp-colh"><b>Version ${n.no}</b> <span class="small muted">${n.at}</span></div>
      ${diffs.map(([l, df]) => `<div class="rp-cell"><h3>${l}</h3><p>${side(df, 'old')}</p></div><div class="rp-cell"><h3>${l}</h3><p>${side(df, 'new')}</p></div>`).join('')}</div>
      <div class="row">${canRestore ? rpState('Restore version ' + p.no + ' as new version', 'restore', 'btn') : ''}<a class="btn ghost" href="${rpPath(rep, '/versions')}">Close comparison</a></div></div></section>`;
  }
  if (S.state === 'version') {
    const v = vs[vs.length - 1];
    return head + `<div class="banner info">${ic.lock}<div><b>Version ${v.no}, read only.</b> Approved by ${esc(user(v.by).name)} on ${v.at}. Versions are never edited.</div></div><section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Version ${v.no}</h2>${rpVerdictBadge(v.verdict)}</div><div class="panel-body stack">${[['Reason', v.text.reason], ['Results in words', v.text.results], ['Risks in words', v.text.risks], ['Recommendations', v.text.recs]].map(([l, t]) => `<div><h3>${l}</h3><p>${esc(t)}</p></div>`).join('')}<div class="row">${canRestore ? rpState('Restore as new version', 'restore', 'btn') : ''}<a class="btn ghost" href="${rpPath(rep, '/versions')}">Back to the list</a></div></div></section>`;
  }
  const dlg = S.state === 'restore' ? setDialog({ id: 'rpr', title: 'Restore as a new version?', body: `<p>Version 1 becomes a new draft with its text and verdict. The approved versions stay in the history and nothing is deleted. You approve the draft again when it is ready.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-restore">Restore as new draft</button>` }) : '';
  return head + list + dlg;
}

/* ---- SCR-56 Schedules ---------------------------------------------------------------------------------------------------------------- */
function rpScheduleDialog() {
  const st = S.state, inv = st === 'create-invalid';
  if (st === 'delete') return setDialog({ id: 'rpd', title: 'Delete this schedule?', body: `<p>The weekly report for Customer portal stops. Drafts it already created stay as they are. You can create the schedule again.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="rp-sched-delete">Delete schedule</button>` });
  if (st === 'pause') return setDialog({ id: 'rpp', title: 'Pause this schedule?', body: `<p>No draft is created for Shipping API until you resume it. A paused schedule is kept with its settings.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-sched-pause">Pause schedule</button>` });
  if (st !== 'create' && st !== 'create-invalid') return '';
  return setDialog({ id: 'rpc', title: 'New weekly schedule', body: `<form class="stack" novalidate onsubmit="return false">
    <div class="field ${inv ? 'invalid' : ''}"><label for="rpc-p">Project</label><select class="select" id="rpc-p" ${inv ? 'aria-invalid="true" aria-describedby="rpc-p-e"' : ''}><option value="">Choose a project</option>${PROJECTS.map(p => `<option>${esc(p.name)}</option>`).join('')}</select>${inv ? fieldErr('rpc-p-e', 'Choose a project. Each project has one weekly schedule.') : '<div class="hint">A weekly summary report is created as a draft. It is never approved or shared by itself.</div>'}</div>
    <div class="grid g3"><div class="field"><label for="rpc-d">Day</label><select class="select" id="rpc-d">${RP_DAYS.map(x => `<option ${x === 'Monday' ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="field"><label for="rpc-t">Time</label><input class="input" id="rpc-t" type="time" value="08:00"></div><div class="field"><label for="rpc-z">Time zone</label><select class="select" id="rpc-z">${SET_TZ.map(z => `<option ${z === SET_GENERAL.tz ? 'selected' : ''}>${z}</option>`).join('')}</select></div></div>
    <div class="field"><label for="rpc-k">Which report</label><select class="select" id="rpc-k"><option>Weekly summary report</option></select></div>
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Who gets it in the inbox</legend>${USERS.filter(u => ['qa_lead', 'org_admin'].includes(u.role)).map(u => `<label class="checkbox"><input type="checkbox" ${u.id === 'u2' ? 'checked' : ''}>${esc(u.name)}, ${ROLES[u.role]}</label>`).join('')}</fieldset>
    <div class="rp-opt"><div class="row"><label class="switch"><input type="checkbox" role="switch" aria-label="Deliver to Slack" disabled aria-describedby="rpc-slack-h"><span></span></label><div class="grow"><b>Deliver to Slack</b><div class="small muted" id="rpc-slack-h">Arrives with the Slack integration. Connect Slack under Settings, Connections first. Until then only the in app inbox is used.</div></div></div></div></form>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="rp-sched-save">Create schedule</button>` });
}
function scrSchedules() {
  const allowed = can('report.schedule');
  const head = pageHead('Report schedules', `A weekly draft summary per project, created in ${SET_GENERAL.tz} time.`, allowed && S.state !== 'denied' ? rpState(ic.plus + 'New schedule', 'create', 'btn primary') : '', `<a href="${o('/qa-reports')}">Written reports</a> / Schedules`);
  if (!allowed || S.state === 'denied') return head + rpDeniedBox('You do not have access to schedules', `Only a QA Lead or an Org Admin manages report schedules. Your role is ${ROLES[S.role]}. Ask Lukas Weber (QA Lead) or Amara Okafor (Org Admin).`);
  const g = stateGate('table', 'schedules'); if (g) return head + g;
  const dlg = rpScheduleDialog();
  const note = `<div class="banner info" style="margin-bottom:16px">${ic.info}<div><b>In app only for now.</b> A schedule creates a draft report and a notification in the inbox. Slack delivery arrives with the Slack integration. A missed run happens once at the next start.</div></div>`;
  if (S.state === 'empty') return head + note + emptyBox(ic.refresh, 'No schedules yet', 'Create a weekly schedule and a draft summary appears in your inbox every week. You review and approve it.', rpState(ic.plus + 'New schedule', 'create', 'btn primary')) + dlg;
  return head + note + `<section class="panel"><div class="table-wrap"><table class="t stackable"><thead><tr><th>Project</th><th>When</th><th>Report</th><th>Inbox</th><th>Status</th><th>Next run</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${RP_SCHEDULES.map(s => `<tr><td class="title-cell" data-label="Project">${esc(PROJECTS.find(p => p.id === s.project).name)}</td><td data-label="When">${s.day}, ${s.time}<div class="xs muted">${SET_GENERAL.tz}</div></td><td data-label="Report" class="small">${s.kinds}</td><td data-label="Inbox">${s.to.map(u => esc(user(u).name.split(' ')[0])).join(', ')}</td><td data-label="Status">${s.paused ? '<span class="badge at_risk">Paused</span>' : '<span class="badge ready">Active</span>'}</td><td data-label="Next run" class="small">${s.next}<div class="xs muted">Last ${s.last}</div></td>
    <td data-label="Actions"><div class="row">${s.paused ? `<button class="btn sm" data-action="toast" data-msg="Schedule resumed">Resume</button>` : rpState('Pause', 'pause', 'btn sm')}${rpState('Delete', 'delete', 'btn sm danger')}</div></td></tr>`).join('')}</tbody></table></div></section>` + dlg;
}

/* ---- SCR-57 Public shared report (no app shell) -------------------------------------------------------------------------------------- */
function pubLayout(inner) {
  return `<div class="pub"><header class="pub-head"><div class="pub-org"><span class="pub-mark" aria-hidden="true">LF</span><span class="pub-name">Lumen Freight</span></div><span class="pub-tag">Shared report, read only</span></header><main class="pub-main" id="main" tabindex="-1">${inner}</main>
    <footer class="pub-foot"><p>Shared from QA Pilot. This page is read only and is not indexed by search engines.</p><p class="xs">Only the report named in the link is shown. Links expire and can be turned off by their owner.</p><p class="row" style="justify-content:center;margin-top:8px"><a class="btn ghost" href="#/login">Sign in to QA Pilot</a><a class="btn ghost" href="#/pricing">What is QA Pilot?</a></p></footer></div>`;
}
function scrPublicReport() {
  const st = S.state;
  if (st === 'loading') return pubLayout(`<div role="status" aria-live="polite"><h1>Loading the report</h1>${skeleton('detail')}</div>`);
  if (st === 'error') return pubLayout(`<div class="state-box error" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h1>This report could not load</h1><p>Something went wrong on our side. Try again in a moment. If it keeps happening, ask the person who sent you the link.</p><button class="btn primary" data-action="retry">${ic.refresh}Try again</button><div class="err-code">Request id 5d21e0b7</div></div>`);
  if (['expired', 'revoked', 'notfound'].includes(st)) return pubLayout(`<div class="state-box">${ic.lock.replace('<svg', '<svg class="big"')}<h1>This link is not available</h1><p>It may have expired, been turned off by its owner, or never existed. Ask the person who sent it for a new link.</p><a class="btn" href="#/login">Go to QA Pilot</a><div class="err-code">Error 410</div></div>`);
  const rep = QA_REPORTS[1], d = rpData(rep), anon = st === 'anonymised';
  const op = { mode: 'public', anon };
  return pubLayout(`<div class="pub-title"><h1>${esc(rpTitleOf(d))}</h1><p class="small muted">Version ${rep.version}, approved ${rep.approvedAt} by ${esc(user(rep.approvedBy).name)}. Data as of ${rpSnap(rep.snapH)}. Link expires 19 Nov 2026.${anon ? ' Issue titles are hidden in this copy.' : ''}</p></div><div class="stack">${rpVerdictBlock(d, op)}${rpSections(d, op)}</div>`);
}

/* ---- Report card for the release page and the run page (fills the report-links slot) ------------------------------------------------ */
function rpCard(kind, subject) {
  const reps = QA_REPORTS.filter(r => r.kind === kind && r.subject === subject && rpVisible(r));
  const latest = reps.find(r => r.status === 'approved') || reps[0];
  const canWrite = kind === 'release' ? can('report.create_release') : can('report.create_run');
  const run = kind === 'run' ? RUNS.find(r => r.id === subject) : null;
  const wait = run && run.status !== 'completed';
  const btn = canWrite ? (wait ? `<button class="btn" disabled aria-disabled="true">${ic.report}Write QA report</button><div class="xs muted">Available when the run is completed.</div>` : rpState(ic.report + 'Write QA report', 'report-new', 'btn')) : '';
  if (!latest) {
    const rel = kind === 'release' ? RELEASES.find(r => r.id === subject) : null;
    return `<section class="panel rp-card" data-slot="report-links"><div class="panel-head"><h3>QA report</h3></div><div class="panel-body stack"><p class="small muted">${kind === 'release' ? `No approved report yet. Readiness today is ${readinessName[readiness(rel).status]}, from the same rules a report uses.` : 'No report for this run yet.'}</p>${btn}</div></section>`;
  }
  const d = rpData(latest);
  return `<section class="panel rp-card" data-slot="report-links"><div class="panel-head"><h3>Latest QA report</h3>${rpChip(latest)}</div><div class="panel-body stack"><div><a href="${rpPath(latest)}"><b>${esc(rpTitleOf(d))}</b></a><div class="small muted">Version ${latest.version}, ${latest.status === 'approved' ? 'approved ' + latest.approvedAt : 'draft by ' + esc(user(latest.owner).name)}</div></div><div>${rpVerdictBadge(d.key)}</div><div class="row"><a class="btn sm" href="${rpPath(latest)}">Open report</a>${btn}</div></div></section>`;
}
function rpOverride(id, patch) {
  const base = SCREENS.find(s => s.id === id); const orig = base.render;
  registerScreen({ ...base, ...patch, render: p => patch.wrap(orig(p), p) });
}
rpOverride('release-detail', { states: ['default', 'ai', 'loading', 'error', 'report-new'], wrap: (html, p) => {
  if (S.state === 'loading' || S.state === 'error') return html;
  const out = html.replace('<aside class="stack">', `<aside class="stack">${rpCard('release', p.id)}`);
  return out + (S.state === 'report-new' ? rpNewDialog({ kind: 'release', subject: p.id }) : '');
} });
rpOverride('test-run', { states: ['default', 'failed', 'loading', 'error', 'report-new'], wrap: (html, p) => {
  if (S.state === 'loading' || S.state === 'error') return html;
  const out = html.replace('<section class="readout"', `<div style="margin-bottom:16px">${rpCard('run', p.id)}</div><section class="readout"`);
  return out + (S.state === 'report-new' ? rpNewDialog({ kind: 'run', subject: p.id }) : '');
} });
rpOverride('reports', { wrap: html => html.replace('<div class="actions">', `<div class="actions"><a class="btn" href="${o('/qa-reports')}">${ic.report}Written reports</a>`) });

registerScreen({ id: 'qa-reports', route: '/o/:org/qa-reports', title: 'Written reports', nav: 'qa-reports', states: ['default', 'filtered', 'filtered-empty', 'empty', 'loading', 'error', ...RP_NEW_STATES], sample: '/o/lumen/qa-reports', checkRoles: ['qa_lead', 'qa_engineer', 'viewer'], render: () => scrQaReports() });
registerScreen({ id: 'qa-report', route: '/o/:org/qa-reports/:id', title: 'Written report', nav: 'qa-reports', states: ['default', 'editing', 'ai-drafting', 'ai-ready', 'ai-failed', 'number-rejected', 'stale', 'overridden', 'override', 'approve', 'approved', 'shared', 'pdf-generating', 'pdf-ready', 'pdf-failed', ...RP_SHARE_STATES, 'loading', 'error', 'denied'], sample: '/o/lumen/qa-reports/rep1', checkRoles: ['qa_lead', 'viewer'], render: p => scrQaReport(p.id) });
registerScreen({ id: 'report-versions', route: '/o/:org/qa-reports/:id/versions', title: 'Report versions', nav: 'qa-reports', states: ['default', 'compare', 'version', 'restore', 'empty', 'loading', 'error'], sample: '/o/lumen/qa-reports/rep2/versions', checkRoles: ['qa_lead', 'viewer'], render: p => scrReportVersions(p.id) });
registerScreen({ id: 'report-schedules', route: '/o/:org/qa-reports/schedules', title: 'Report schedules', nav: 'qa-reports', roles: ['org_admin', 'qa_lead'], states: ['default', 'empty', 'create', 'create-invalid', 'pause', 'delete', 'loading', 'error', 'denied'], sample: '/o/lumen/qa-reports/schedules', checkRoles: ['qa_lead', 'viewer'], render: () => scrSchedules() });
registerScreen({ id: 'public-report', route: '/r/:token', title: 'Shared report', shell: false, states: ['default', 'anonymised', 'expired', 'revoked', 'notfound', 'loading', 'error'], sample: '/r/qk7f3a-demo-token', checkRoles: ['qa_lead'], render: () => scrPublicReport() });
registerNav({ id: 'qa-reports', group: 'Delivery', order: 21, label: 'Written reports', icon: ic.file, path: '/qa-reports', parent: 'reports' });

registerActions((el, e) => ({
  'rp-state': () => setState(el.dataset.state),
  'rp-jump': () => { const t = document.getElementById(el.dataset.target); if (!t) return; if (t.tagName === 'DETAILS') t.open = true; t.scrollIntoView({ behavior: S.motion === 'reduced' ? 'auto' : 'smooth', block: 'start' }); },
  'rp-create': () => { setState('new-creating'); setTimeout(() => { if (parse().params.get('state') === 'new-creating') { toast(`Report created. Figures read at ${rpSnap(0)}`); go(o('/qa-reports/rep1')); } }, 900); },
  'rp-ai': () => { setState('ai-drafting'); setTimeout(() => { if (parse().params.get('state') === 'ai-drafting') setState('ai-ready'); }, 1400); },
  'rp-ai-accept': () => { toast('Draft used. Edit it, then approve when it reads right.'); setState('editing'); },
  'rp-ai-discard': () => { toast('Draft discarded'); setState('default'); },
  'rp-refresh': () => { toast('Figures refreshed from the data. Your text is kept.'); setState('default'); },
  'rp-approve': () => { toast('Version 1 approved and locked'); setState('approved'); },
  'rp-revoke': () => { toast('Link revoked. It stops working at once.'); setState('share'); },
  'rp-restore': () => { toast('Version 1 restored as a new draft'); go(rpPath(rpById(location.hash.split('/qa-reports/')[1].split('/')[0]))); },
  'rp-sched-save': () => { toast('Schedule created'); setState('default'); },
  'rp-sched-pause': () => { toast('Schedule paused'); setState('default'); },
  'rp-sched-delete': () => { toast('Schedule deleted'); setState('default'); },
}));
registerAfterRender('qa-report', () => { if (window.innerWidth <= 640) document.querySelectorAll('.rp-sec').forEach((x, i) => { if (i > 1) x.open = false; }); });
registerAfterRender('public-report', () => { if (window.innerWidth <= 640) document.querySelectorAll('.rp-sec').forEach((x, i) => { if (i > 1) x.open = false; }); });
