/* Core screens SCR-01 to SCR-22 (ported from the locked v1 prototype). Registered at the end of this file. */
/* Auth screens */
function authLayout(inner) {
  return `<div class="auth"><aside class="auth-side"><a class="brand" href="#/login">${brandMark}<span>QA Pilot</span></a>
    <h1>Rough notes in. Clear bug reports out.</h1>
    <p>Report bugs, run test cycles and see release risk in one place. AI drafts the tedious parts; you decide what gets saved.</p>
    <div class="ai-demo" aria-hidden="true"><div class="raw">"checkout total wrong after changing address, discount gone, prod, chrome"</div>
      <div class="suggest" style="padding:14px"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div>
        <div style="font-weight:700"><mark>Checkout total ignores discount code after changing delivery address</mark></div>
        <div class="row small" style="margin-top:8px">${sevBadge('critical')}<span class="muted">Checkout, prod</span></div></div></div>
  </aside><main class="auth-main" id="main" tabindex="-1">${S.clean ? '' : `<div class="auth-tools">${previewButton()}</div>`}${inner}</main></div>`;
}
function scrLogin() {
  const err = S.state === 'error', load = S.state === 'loading';
  return authLayout(`<div class="auth-card"><h2>Sign in</h2><p class="muted">Welcome back. Sign in to your workspace.</p>
    <form data-action="login" novalidate>
      ${err ? `<div class="banner error" role="alert">${ic.alert}<div>Email or password is incorrect. Check both and try again.</div></div>` : ''}
      <div class="field"><label for="l-email">Email</label><input class="input" id="l-email" type="email" autocomplete="email" value="${err || load ? 'priya@lumenfreight.test' : ''}" ${load ? 'disabled' : ''}></div>
      <div class="field"><div class="row between"><label for="l-pass" class="label">Password</label><a class="small" href="#/login">Forgot password?</a></div><input class="input" id="l-pass" type="password" autocomplete="current-password" value="${err || load ? 'not-the-password' : ''}" ${load ? 'disabled' : ''}></div>
      <button class="btn primary" type="submit" ${load ? 'aria-disabled="true"' : ''}>${load ? '<span class="spinner" aria-hidden="true"></span>Signing in' : 'Sign in'}</button>
      <p class="small muted">New to QA Pilot? <a href="#/register">Create an account</a></p>
      <div class="banner info small">${ic.info}<div>Prototype: any email signs you in. Use <b>View as</b> in the header to switch roles.</div></div>
    </form></div>`);
}
function scrRegister() {
  const err = S.state === 'error';
  return authLayout(`<div class="auth-card"><h2>Create your account</h2><p class="muted">You will set up or join a workspace next.</p>
    <form data-action="register" novalidate>
      <div class="field"><label for="r-name">Full name</label><input class="input" id="r-name" autocomplete="name" value="${err ? 'Priya Raman' : ''}"></div>
      <div class="field ${err ? 'invalid' : ''}"><label for="r-email">Work email</label><input class="input" id="r-email" type="email" value="${err ? 'priya@lumenfreight.test' : ''}" ${err ? 'aria-invalid="true" aria-describedby="r-email-e"' : ''}>${err ? `<div class="err" id="r-email-e">${ic.alert.replace('<svg', '<svg width="16" height="16"')}<span>An account with this email already exists. <a href="#/login">Sign in instead</a></span></div>` : ''}</div>
      <div class="field ${err ? 'invalid' : ''}"><label for="r-pass">Password</label><input class="input" id="r-pass" type="password" value="${err ? 'short1' : ''}" aria-describedby="r-pass-h${err ? ' r-pass-e' : ''}" ${err ? 'aria-invalid="true"' : ''}><div class="hint" id="r-pass-h">At least 10 characters with a letter and a number.</div>${err ? `<div class="err" id="r-pass-e">${ic.alert.replace('<svg', '<svg width="16" height="16"')}<span>Password is too short. Use at least 10 characters.</span></div>` : ''}</div>
      <button class="btn primary" type="submit">Create account</button>
      <p class="small muted">Already have an account? <a href="#/login">Sign in</a></p>
    </form></div>`);
}
function scrOrgSetup() {
  const err = S.state === 'error';
  return authLayout(`<div class="auth-card"><h2>Set up your workspace</h2><p class="muted">A workspace holds your projects, bugs and tests. You will be its Org Admin.</p>
    <form data-action="org-setup" novalidate>
      <div class="field"><label for="o-name">Organization name</label><input class="input" id="o-name" value="Lumen Freight"></div>
      <div class="field ${err ? 'invalid' : ''}"><label for="o-slug">Workspace address</label><div class="row" style="flex-wrap:nowrap;gap:0"><span class="input" style="width:auto;border-right:0;border-radius:4px 0 0 4px;background:var(--sunken);color:var(--text-3)">qapilot.app/o/</span><input class="input" id="o-slug" value="lumen" style="border-radius:0 4px 4px 0" ${err ? 'aria-invalid="true" aria-describedby="o-slug-e"' : ''}></div>${err ? `<div class="err" id="o-slug-e">${ic.alert.replace('<svg', '<svg width="16" height="16"')}This address is taken. Try lumen-freight.</div>` : '<div class="hint">Lowercase letters, numbers and hyphens.</div>'}</div>
      <button class="btn primary" type="submit">Create workspace</button>
      <p class="small muted">Waiting for an invite? Ask your admin for the invite link.</p>
    </form></div>`);
}
function scrInvite() {
  const err = S.state === 'error';
  if (err) return authLayout(`<div class="auth-card"><div class="state-box error" style="padding:0;align-items:flex-start;text-align:left">${ic.alert.replace('<svg', '<svg class="big"')}<h2>This invite link no longer works</h2><p>It expired on 9 November or was already used. Ask your workspace admin for a new link.</p><a class="btn" href="#/login">Go to sign in</a></div></div>`);
  return authLayout(`<div class="auth-card"><h2>Join Lumen Freight</h2><p class="muted">Amara Okafor invited <b>t•••s@lumenfreight.test</b> to join as <b>QA Engineer</b>. The link expires on 23 November.</p>
    <form data-action="accept-invite"><div class="banner info">${ic.info}<div>Sign in or create an account with the invited email to accept.</div></div>
      <button class="btn primary" type="submit">Accept and continue</button><a class="btn" href="#/register">Create an account</a></form></div>`);
}

/* ==========================================================================
   Dashboard
   ========================================================================== */
function scrDashboard() {
  const sub = S.role === 'developer' ? `You have ${BUGS.filter(b => b.assignee === me() && OPEN(b.status)).length} open bugs assigned to you.` : 'Quality across all projects in Lumen Freight.';
  const head = pageHead(`Dashboard`, sub, `<label class="sr-only" for="d-proj">Project</label><select class="select" id="d-proj" style="width:auto"><option>All projects</option>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select>`);
  const g = stateGate('readout', 'the dashboard'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.dash, 'Nothing to measure yet', 'Create a project and report the first bug. Charts fill in as your team works.', can('project.manage') ? `<a class="btn primary" href="${o('/projects')}">${ic.plus}Create a project</a>` : '');
  const open = BUGS.filter(b => OPEN(b.status));
  const crit = open.filter(b => b.sev === 'critical').length;
  const sla = open.filter(slaBreached).length;
  const rate7 = passRate(RUNS.filter(r => r.started <= 168));
  const comps = {}; open.forEach(b => comps[b.comp] = (comps[b.comp] || 0) + 1);
  const topComps = Object.entries(comps).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const mine = BUGS.filter(b => b.assignee === me() && OPEN(b.status));
  return head + `
  <section class="readout" aria-label="Key numbers">
    <div><div class="metric-top"><div class="num">${open.length}</div>${sparkline([9, 10, 12, 11, 13, 14, 13, 15, 16, 15, 17, 18, 17, open.length])}</div><div class="cap">Open bugs</div>${trend(2, '', 'down')}<div class="sub">${BUGS.length - open.length} resolved or closed</div></div>
    <div class="${crit ? 'alert' : ''}"><div class="metric-top"><div class="num">${crit}</div>${sparkline([2, 3, 3, 4, 3, 4, 4, 5, 4, 5, 4, crit])}</div><div class="cap">Open Critical</div>${trend(1, '', 'down')}<div class="sub">${open.filter(b => b.sev === 'critical' && b.status === 'new').length} not triaged yet</div></div>
    <div class="${sla ? 'alert' : ''}"><div class="metric-top"><div class="num">${sla}</div>${sparkline([1, 1, 2, 2, 3, 2, 3, 4, 3, 4, 5, sla])}</div><div class="cap">Past SLA</div>${trend(0, '', 'down')}<div class="sub"><a href="${o('/bugs')}" data-action="filter-sla">See breaching bugs</a></div></div>
    <div><div class="metric-top"><div class="num">${rate7}%</div>${sparkline([71, 74, 70, 78, 76, 80, 79, rate7])}</div><div class="cap">Run pass rate, 7 days</div>${trend(4, ' points', 'up')}<div class="sub">${RUNS.filter(r => r.started <= 168).length} runs</div></div>
  </section>
  <div class="grid g2">
    <section class="panel"><div class="panel-head"><h2>Open bugs by severity</h2></div><div class="panel-body">
      ${hbars(SEVS.map(([k, v]) => ({ label: v, labelHtml: sevBadge(k), v: open.filter(b => b.sev === k).length })))}</div></section>
    <section class="panel"><div class="panel-head"><h2>Opened and closed, last 30 days</h2>${trendLegend}</div><div class="panel-body">${lineChart(trendSeries())}
      <details class="small" style="margin-top:8px"><summary>Show as table</summary><div class="table-wrap"><table class="t"><thead><tr><th>Day</th><th>Opened</th><th>Closed</th></tr></thead><tbody>${(() => { const t = trendSeries(); return t.opened.slice(-7).map((v, i) => `<tr><td>${7 - i} days ago</td><td>${v}</td><td>${t.closed.slice(-7)[i]}</td></tr>`).join(''); })()}</tbody></table></div></details></div></section>
    <section class="panel"><div class="panel-head"><h2>Components with most open bugs</h2></div><div class="panel-body">${hbars(topComps.map(([k, v]) => ({ label: k, v })))}</div></section>
    <section class="panel"><div class="panel-head"><h2>Release readiness</h2><a class="small" href="${o('/releases')}">All releases</a></div>
      <div class="rd-list">${RELEASES.filter(r => r.status !== 'released').map(r => { const rd = readiness(r); return `<div class="rd-card ${rd.status}"><div><a href="${o('/releases/' + r.id)}">${esc(r.name)}</a><div class="xs muted">Target ${fmtDate(r.target)}</div></div>${readyBadge(rd.status)}<div class="why">${esc(rd.reasons[0])}</div></div>`; }).join('')}</div></section>
    ${slot('report-links', 'Links to saved reports and the report builder arrive in part 4.')}
  </div>
  ${S.role === 'developer' ? `<section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Assigned to you</h2></div>${bugTable(mine, false)}</section>` : ''}`;
}

/* ==========================================================================
   Projects
   ========================================================================== */
function scrProjects() {
  const head = pageHead('Projects', 'Each project has its own bugs, components, environments and test suites.', can('project.manage') ? `<button class="btn primary" data-action="new-project">${ic.plus}New project</button>` : '');
  const g = stateGate('table', 'projects'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.folder, 'No projects yet', can('project.manage') ? 'Create your first project to start tracking bugs and tests.' : 'An admin or QA lead creates projects. Once one exists it appears here.', can('project.manage') ? `<button class="btn primary" data-action="new-project">${ic.plus}New project</button>` : '');
  return head + `<div class="panel"><div class="table-wrap"><table class="t stackable"><thead><tr><th>Project</th><th>Key</th><th>Open bugs</th><th>Critical</th><th>Last run</th><th>Next release</th></tr></thead><tbody>
    ${PROJECTS.map(p => { const bugs = BUGS.filter(b => b.project === p && OPEN(b.status)); const run = RUNS.filter(r => r.project === p.id)[0]; const rel = RELEASES.find(r => r.project === p.id && r.status !== 'released');
      return `<tr><td class="title-cell"><a href="${o('/projects/' + p.key)}">${esc(p.name)}</a><div class="xs muted">${esc(p.desc)}</div></td><td data-label="Key"><span class="mono">${p.key}</span></td><td data-label="Open bugs">${bugs.length}</td><td data-label="Critical">${bugs.filter(b => b.sev === 'critical').length}</td><td data-label="Last run">${run ? `${passRate([run])}% pass` : '<span class="muted">None</span>'}</td><td data-label="Next release">${rel ? `${esc(rel.name)} ${readyBadge(readiness(rel).status)}` : '<span class="muted">None planned</span>'}</td></tr>`; }).join('')}
  </tbody></table></div></div>`;
}
function scrProject(key) {
  const p = PROJECTS.find(x => x.key === key); if (!p) return scrNotFound();
  const head = pageHead(`${esc(p.name)} <span class="mono muted" style="font-size:16px">${p.key}</span>`, esc(p.desc), can('project.manage') ? `<button class="btn" data-action="toast" data-msg="Project settings saved">Edit project</button>` : '', `<a href="${o('/projects')}">Projects</a> / ${p.key}`);
  const g = stateGate('detail', 'this project'); if (g) return head + g;
  const empty = S.state === 'empty';
  const bugs = empty ? [] : BUGS.filter(b => b.project === p);
  const open = bugs.filter(b => OPEN(b.status));
  const runs = empty ? [] : RUNS.filter(r => r.project === p.id);
  return head + `
  <section class="readout" aria-label="Project numbers"><div><div class="num">${open.length}</div><div class="cap">Open bugs</div></div><div class="${open.some(b => b.sev === 'critical') ? 'alert' : ''}"><div class="num">${open.filter(b => b.sev === 'critical').length}</div><div class="cap">Open Critical</div></div><div><div class="num">${runs.length ? passRate(runs) + '%' : 'None'}</div><div class="cap">Pass rate, all runs</div></div><div><div class="num">${SUITES.filter(s => s.project === p.id).length}</div><div class="cap">Test suites</div></div></section>
  <div class="split">
    <div class="stack">
      <section class="panel"><div class="panel-head"><h2>Recently updated bugs</h2><a class="small" href="${o('/bugs')}">All bugs</a></div>
        ${open.length ? bugTable(open.slice(0, 5), false) : `<div class="state-box">${ic.bug.replace('<svg', '<svg class="big"')}<h2>No bugs in ${esc(p.name)}</h2><p>Bugs reported for this project will show up here.</p>${can('bug.create') ? `<a class="btn primary" href="${o('/bugs/new')}">${ic.plus}Report bug</a>` : `<a class="btn" href="${o('/guide')}">Learn more in the Guide</a>`}</div>`}</section>
      <section class="panel"><div class="panel-head"><h2>Latest test runs</h2></div>${runs.length ? `<div class="table-wrap"><table class="t stackable"><tbody>${runs.map(r => `<tr><td class="title-cell"><a href="${o('/runs/' + r.id)}">${esc(r.name)}</a></td><td data-label="Progress" style="width:40%">${progressBar(runCounts(r))}</td><td data-label="Pass rate">${passRate([r])}%</td></tr>`).join('')}</tbody></table></div>` : `<div class="panel-body muted">No runs yet. A run records a result for each test case. ${can('test.manage') ? `<a href="${o('/runs')}">Start a run</a>` : `<a href="${o('/guide/test-a-web-app')}">See how testing works</a>`}</div>`}</section>
    </div>
    <div class="stack">
      <section class="panel"><div class="panel-head"><h3>Components</h3>${can('project.manage') ? `<button class="btn sm" data-action="toast" data-msg="Component added">${ic.plus}Add</button>` : ''}</div>
        <div class="table-wrap"><table class="t"><tbody>${p.comps.map(c => `<tr><td>${esc(c)}</td><td style="text-align:right" class="muted small">${open.filter(b => b.comp === c).length} open</td></tr>`).join('')}</tbody></table></div></section>
      <section class="panel"><div class="panel-head"><h3>Environments</h3>${can('project.manage') ? `<button class="btn sm" data-action="toast" data-msg="Environment added">${ic.plus}Add</button>` : ''}</div>
        <div class="panel-body row">${ENVS.map(e => `<span class="label-chip mono">${e}</span>`).join('')}</div></section>
    </div>
  </div>`;
}

/* ==========================================================================
   Bug list
   ========================================================================== */
const VIEWS = [['all', 'All open'], ['mine', 'Assigned to me'], ['critical-prod', 'Critical in prod'], ['retest', 'Ready for retest'], ['sla', 'Past SLA']];
function filteredBugs() {
  let list = BUGS.slice();
  if (F.view === 'all') list = list.filter(b => OPEN(b.status));
  if (F.view === 'mine') list = list.filter(b => b.assignee === me() && OPEN(b.status));
  if (F.view === 'critical-prod') list = list.filter(b => b.sev === 'critical' && b.env === 'prod' && OPEN(b.status));
  if (F.view === 'retest') list = list.filter(b => b.status === 'ready_for_retest');
  if (F.view === 'sla') list = list.filter(slaBreached);
  if (F.q) { const q = F.q.toLowerCase(); list = list.filter(b => b.key.toLowerCase().includes(q) || b.title.toLowerCase().includes(q)); }
  if (F.project) list = list.filter(b => b.project.id === F.project);
  if (F.status) list = list.filter(b => b.status === F.status);
  if (F.sev) list = list.filter(b => b.sev === F.sev);
  if (F.assignee) list = list.filter(b => F.assignee === 'none' ? !b.assignee : b.assignee === F.assignee);
  const sevRank = { critical: 0, high: 1, medium: 2, low: 3 };
  if (F.sort === 'updated') list.sort((a, b) => a.h - b.h);
  if (F.sort === 'severity') list.sort((a, b) => sevRank[a.sev] - sevRank[b.sev] || a.h - b.h);
  if (F.sort === 'priority') list.sort((a, b) => a.pri.localeCompare(b.pri) || a.h - b.h);
  return list;
}
function bugTable(list, sortable = true, removable = false) {
  const sortBtn = (k, label) => sortable ? `<button data-action="sort" data-sort="${k}" aria-label="Sort by ${label}">${label}${F.sort === k ? ic.down.replace('<svg', '<svg width="12" height="12"') : ''}</button>` : label;
  return `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Key</th><th>Title</th><th>Status</th><th>${sortBtn('severity', 'Severity')}</th><th>${sortBtn('priority', 'Priority')}</th><th>Assignee</th><th>${sortBtn('updated', 'Updated')}</th>${removable ? '<th><span class="sr-only">Actions</span></th>' : ''}</tr></thead><tbody>
    ${list.map(b => `<tr><td data-label="Key" class="no-label"><span class="mono muted">${b.key}</span></td><td class="title-cell"><a href="${o('/bugs/' + b.key)}">${esc(b.title)}</a><div class="xs muted">${esc(b.comp)}, ${b.env}${b.labels.length ? ' ' + labelChips(b.labels) : ''}</div></td><td data-label="Status">${stBadge(b.status)}</td><td data-label="Severity">${sevBadge(b.sev)}</td><td data-label="Priority">${priTag(b.pri)}</td><td data-label="Assignee">${who(b.assignee)}</td><td data-label="Updated"><span class="small">${ago(b.h)}</span>${slaBreached(b) ? ` <span class="badge sla" title="Not fixed within ${SLA_TEXT[b.sev]} of being reported (SLA for ${SEV_NAME[b.sev]} bugs)">Past SLA</span>` : ''}</td>${removable ? `<td data-label="Actions"><button class="btn ghost sm" data-action="toast" data-msg="${b.key} removed from the release">Remove</button></td>` : ''}</tr>`).join('')}
  </tbody></table></div>`;
}
function scrBugList() {
  const head = pageHead('Bugs', 'Every bug across your projects. Filter, search and save views.', `${can('bug.create') ? `<a class="btn primary" href="${o('/bugs/new')}">${ic.plus}Report bug</a>` : ''}<button class="btn" data-action="toast" data-msg="Exported 18 bugs to CSV">${ic.download}Export CSV</button>`);
  const g = stateGate('table', 'bugs'); if (g) return head + g;
  return head + `<div class="panel" id="bug-panel">${bugListInner()}</div>`;
}
function bugListInner() {
  const list = S.state === 'empty' ? [] : filteredBugs();
  const qVal = S.state === 'empty' ? 'refund' : F.q;
  const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  return `<div class="views" role="group" aria-label="Saved views">${VIEWS.map(([k, l]) => `<button class="view-tab" data-action="view" data-view="${k}" aria-pressed="${F.view === k}">${l}</button>`).join('')}<button class="view-tab" data-action="save-view">${ic.plus.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px"')} Save view</button></div>
  <div class="filters" role="search">
    <label class="sr-only" for="f-q">Search</label><input id="f-q" class="input search-f" placeholder="Search key or title" value="${esc(qVal)}" data-action="filter" data-f="q">
    <label class="sr-only" for="f-p">Project</label><select id="f-p" class="select" data-action="filter" data-f="project">${opt('', 'All projects', F.project)}${PROJECTS.map(p => opt(p.id, p.name, F.project)).join('')}</select>
    <label class="sr-only" for="f-s">Status</label><select id="f-s" class="select" data-action="filter" data-f="status">${opt('', 'Any status', F.status)}${STATUSES.map(([k, v]) => opt(k, v, F.status)).join('')}</select>
    <label class="sr-only" for="f-v">Severity</label><select id="f-v" class="select" data-action="filter" data-f="sev">${opt('', 'Any severity', F.sev)}${SEVS.map(([k, v]) => opt(k, v, F.sev)).join('')}</select>
    <label class="sr-only" for="f-a">Assignee</label><select id="f-a" class="select" data-action="filter" data-f="assignee">${opt('', 'Anyone', F.assignee)}${opt('none', 'Unassigned', F.assignee)}${USERS.filter(u => u.role === 'developer').map(u => opt(u.id, u.name, F.assignee)).join('')}</select>
    ${qVal || F.project || F.status || F.sev || F.assignee ? `<button class="btn ghost sm" data-action="clear-filters">Clear filters</button>` : ''}
  </div>
  ${list.length ? bugTable(list) + `<div class="pager"><span class="grow">Showing 1 to ${list.length} of ${list.length}</span><button class="btn sm" disabled>Previous</button><button class="btn sm" disabled>Next</button></div>`
    : `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No bugs match these filters</h2><p>Try a different search or clear the filters to see every open bug.</p><button class="btn" data-action="clear-filters">Clear filters</button></div>`}`;
}

/* ==========================================================================
   Board
   ========================================================================== */
function scrBoard() {
  const head = pageHead('Board', 'Drag a card to change its status. Only moves allowed for your role are accepted.', `<label class="sr-only" for="b-proj">Project</label><select class="select" id="b-proj" style="width:auto"><option>All projects</option>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select>`);
  const g = stateGate('board', 'the board'); if (g) return head + g;
  const empty = S.state === 'empty';
  if (empty) return head + emptyBox(ic.board, 'The board is empty', 'There are no bugs in this project yet. Reported bugs appear in the New column.', can('bug.create') ? `<a class="btn primary" href="${o('/bugs/new')}">${ic.plus}Report bug</a>` : '');
  return head + `<div class="board" id="board">${STATUSES.map(([k, v]) => { const cards = BUGS.filter(b => b.status === k);
    return `<section class="col" data-col="${k}" aria-label="${v}, ${cards.length} bugs"><div class="col-head">${stBadge(k)}<span class="n">${cards.length}</span></div><div class="col-body">
      ${cards.map(b => `<article class="card" draggable="${S.role !== 'viewer'}" data-key="${b.key}"><div class="row between"><span class="k mono">${b.key}</span>${S.role !== 'viewer' ? `<button class="btn ghost sm icon-btn" data-action="move-menu" data-key="${b.key}" aria-label="Move ${b.key} to another status">${ic.move}</button>` : ''}</div><div class="ttl"><a href="${o('/bugs/' + b.key)}">${esc(b.title)}</a></div><div class="meta">${sevBadge(b.sev)}${priTag(b.pri)}${slaBreached(b) ? '<span class="badge sla">SLA</span>' : ''}${b.assignee ? avatar(b.assignee) : ''}</div></article>`).join('') || '<div class="col-empty">No bugs</div>'}
    </div></section>`; }).join('')}</div>`;
}

/* ==========================================================================
   Bug detail
   ========================================================================== */
function scrBugDetail(key) {
  const b = BUGS.find(x => x.key === key); if (!b) return scrNotFound();
  const crumbs = `<a href="${o('/bugs')}">Bugs</a> / <span class="mono">${b.key}</span>`;
  if (S.state === 'loading') return `<div class="crumbs">${crumbs}</div><div class="page-head"><div class="grow"><h1>Bug <span class="mono">${b.key}</span></h1></div></div>` + loadingWrap('detail');
  if (S.state === 'error') return `<div class="crumbs">${crumbs}</div><div class="panel"><div class="state-box error" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h1>Bug ${b.key} was not found</h1><p>It may have been deleted, or it belongs to a workspace you are not a member of.</p><a class="btn primary" href="${o('/bugs')}">Back to bugs</a></div></div>`;
  const targets = allowedTargets(b);
  const canEdit = can('bug.edit') || (S.role === 'developer' && b.reporter === me());
  const ai = S.state === 'ai';
  const sel = (id, opts, cur, enabled, label) => `<label class="sr-only" for="${id}">${label}</label><select class="select" id="${id}" ${enabled ? '' : 'disabled'} data-action="field-change" data-label="${label}">${opts.map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
  const devSelf = S.role === 'developer' && !b.assignee;
  const assigneeOpts = [['', 'Unassigned'], ...USERS.filter(u => u.role !== 'viewer').map(u => [u.id, u.name])];
  return `<div class="crumbs">${crumbs}</div>
  <div class="page-head"><div class="grow"><div class="row small" style="margin-bottom:8px"><span class="mono muted">${b.key}</span>${stBadge(b.status)}${sevBadge(b.sev)}${priTag(b.pri)}${slaBreached(b) ? '<span class="badge sla">Past SLA</span>' : ''}${canEdit && editing !== 'title' ? `<button class="btn ghost sm" data-action="edit-start" data-what="title">Edit title</button>` : ''}</div>${editing === 'title' ? `<form class="stack" data-action="edit-title" style="gap:8px"><div class="field"><label class="sr-only" for="e-title">Title</label><input class="input" id="e-title" value="${esc(b.title)}" maxlength="200" autocomplete="off"></div><div class="row"><button class="btn primary sm" type="submit">Save title</button><button class="btn sm" type="button" data-action="edit-cancel">Cancel</button></div></form>` : `<h1>${esc(b.title)}</h1>`}<p>Reported by ${esc(user(b.reporter).name)} ${ago(createdHoursAgo(b))}. Updated ${ago(b.h)}.</p></div>
    <div class="actions">${targets.length ? targets.map((t, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-action="transition" data-key="${b.key}" data-to="${t}">${transitionLabel(t)}</button>`).join('') : `<span class="small muted">${S.role === 'viewer' ? 'Viewers can comment but cannot change bugs.' : S.role === 'developer' ? 'Only the assignee can move this bug.' : 'No status changes available.'}</span>`}
      ${can('bug.delete') ? `<button class="btn ghost icon-btn" data-action="confirm-delete" aria-label="Delete bug">${ic.trash}</button>` : ''}</div></div>
  <div class="split">
    <div class="stack">
      <section class="panel"><div class="panel-body prose">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3 style="margin:0">Description</h3>${canEdit && editing !== 'desc' ? `<button class="btn ghost sm" data-action="edit-start" data-what="desc" aria-label="Edit description">Edit</button>` : ''}</div>
        ${editing === 'desc' ? `<form class="stack" data-action="edit-desc" style="margin-top:8px"><div class="field"><label class="sr-only" for="e-desc">Description</label><textarea class="textarea" id="e-desc" style="min-height:140px">After applying discount code SAVE10 at checkout, changing the delivery address recalculates shipping but drops the discount. The order total goes up by the discount amount and the code disappears from the summary. Seen by 3 customers in support tickets today.</textarea><div class="hint">Plain text. Up to 20,000 characters.</div></div><div class="row"><button class="btn primary sm" type="submit">Save description</button><button class="btn sm" type="button" data-action="edit-cancel">Cancel</button></div></form>` : `<p style="margin-top:8px">After applying discount code SAVE10 at checkout, changing the delivery address recalculates shipping but drops the discount. The order total goes up by the discount amount and the code disappears from the summary. Seen by 3 customers in support tickets today.</p>`}
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3 style="margin:0">Steps to reproduce</h3>${canEdit && editing !== 'steps' ? `<button class="btn ghost sm" data-action="edit-start" data-what="steps" aria-label="Edit steps to reproduce">Edit</button>` : ''}</div>
        ${editing === 'steps' ? `<form class="stack" data-action="edit-steps" style="margin-top:8px">${['Sign in as a shipper with a parcel in the cart.', 'Apply discount code SAVE10.', 'On the checkout page choose Change address and pick another saved address.', 'Look at the order summary.'].map((s, i) => `<div class="row" style="flex-wrap:nowrap"><span class="mono muted" style="width:20px;text-align:right">${i + 1}</span><input class="input" id="e-step-${i + 1}" aria-label="Step ${i + 1}" value="${esc(s)}"><button type="button" class="btn ghost sm icon-btn" data-action="toast" data-msg="Step removed" aria-label="Remove step ${i + 1}">${ic.trash}</button></div>`).join('')}<div class="row"><button type="button" class="btn sm" data-action="toast" data-msg="Step added">${ic.plus}Add step</button><span class="hint">Up to 50 steps of 1,000 characters.</span></div><div class="row"><button class="btn primary sm" type="submit">Save steps</button><button class="btn sm" type="button" data-action="edit-cancel">Cancel</button></div></form>` : `<ol style="margin-top:8px"><li>Sign in as a shipper with a parcel in the cart.</li><li>Apply discount code SAVE10.</li><li>On the checkout page choose Change address and pick another saved address.</li><li>Look at the order summary.</li></ol>`}
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h3 style="margin:0">Expected and actual</h3>${canEdit && editing !== 'ea' ? `<button class="btn ghost sm" data-action="edit-start" data-what="ea" aria-label="Edit expected and actual result">Edit</button>` : ''}</div>
        ${editing === 'ea' ? `<form class="stack" data-action="edit-ea" style="margin-top:8px"><div class="grid g2"><div class="field"><label for="e-exp">Expected result</label><textarea class="textarea" id="e-exp">Total includes the new shipping cost and still applies SAVE10.</textarea></div><div class="field"><label for="e-act">Actual result</label><textarea class="textarea" id="e-act">SAVE10 is removed and the total rises by the discount amount.</textarea></div></div><div class="hint">Plain text. Up to 5,000 characters each.</div><div class="row"><button class="btn primary sm" type="submit">Save results</button><button class="btn sm" type="button" data-action="edit-cancel">Cancel</button></div></form>` : `<div class="ea" style="margin-top:8px"><div class="exp"><div class="ea-title">Expected</div>Total includes the new shipping cost and still applies SAVE10.</div><div class="act"><div class="ea-title">Actual</div>SAVE10 is removed and the total rises by the discount amount.</div></div>`}
        <h3>Attachments</h3><div class="files"><span class="file">${ic.img}checkout-summary.png <span class="muted xs">412 KB</span></span><span class="file">${ic.file}console.log <span class="muted xs">8 KB</span></span>${can('attachment.upload') ? `<button class="btn sm" data-action="toast" data-msg="Attachment uploaded">${ic.clip}Attach file</button>` : ''}</div>
      </div></section>
      <section class="panel"><div class="panel-body">
        <div class="tabs" role="tablist"><button class="tab" role="tab" aria-selected="${(tabState.bug || 'all') === 'all'}" data-action="tab" data-group="bug" data-tab="all">Comments and activity</button><button class="tab" role="tab" aria-selected="${tabState.bug === 'comments'}" data-action="tab" data-group="bug" data-tab="comments">Comments only</button></div>
        <ul class="timeline">${timeline(b, tabState.bug === 'comments')}</ul>
        ${can('comment.create') ? `<form data-action="comment" style="margin-top:16px" class="stack"><div class="field"><label for="c-body">Add a comment</label><textarea class="textarea" id="c-body" placeholder="Ask a question or share findings. Plain text."></textarea></div><div><button class="btn primary" type="submit">Post comment</button></div></form>` : ''}
      </div></section>
    </div>
    <aside class="stack">
      ${ai && can('ai.triage') ? triagePanel(b, ai) : ''}
      <section class="panel"><div class="panel-head"><h3>Details</h3></div><div class="panel-body"><dl class="dl">
        <dt>Status</dt><dd>${stBadge(b.status)}</dd>
        <dt>Severity</dt><dd>${sel('d-sev', SEVS, b.sev, can('bug.sevpri'), 'Severity')}</dd>
        <dt>Priority</dt><dd>${sel('d-pri', [['p1', 'P1 urgent'], ['p2', 'P2 high'], ['p3', 'P3 normal'], ['p4', 'P4 low']], b.pri, can('bug.sevpri'), 'Priority')}</dd>
        <dt>Assignee</dt><dd>${devSelf ? `<button class="btn sm" data-action="self-assign" data-key="${b.key}">${ic.user}Assign to me</button>` : sel('d-asg', assigneeOpts, b.assignee || '', can('bug.assign'), 'Assignee')}</dd>
        <dt>Component</dt><dd>${sel('d-comp', b.project.comps.map(c => [c, c]), b.comp, canEdit, 'Component')}</dd>
        <dt>Environment</dt><dd>${sel('d-env', ENVS.map(e => [e, e]), b.env, canEdit, 'Environment')}</dd>
        <dt>Release</dt><dd>${sel('d-rel', [['', 'None'], ...RELEASES.filter(r => r.project === b.project.id).map(r => [r.id, r.name])], b.release || '', canEdit, 'Release')}</dd>
        <dt>Labels</dt><dd>${editing === 'labels' ? `<form class="stack" data-action="edit-labels" style="gap:8px"><div class="row" role="group" aria-label="Labels" style="gap:6px">${Object.entries(LABELS).map(([k, v]) => `<button type="button" class="btn sm ${b.labels.includes(k) ? 'primary' : ''}" aria-pressed="${b.labels.includes(k)}">${v}</button>`).join('')}</div><div class="row"><button class="btn primary sm" type="submit">Save labels</button><button class="btn sm" type="button" data-action="edit-cancel">Cancel</button></div></form>` : `${labelChips(b.labels) || '<span class="muted">None</span>'}${canEdit ? ` <button class="btn ghost sm" data-action="edit-start" data-what="labels" aria-label="Edit labels">Edit</button>` : ''}`}</dd>
        <dt>Reporter</dt><dd>${who(b.reporter)}</dd>
        ${b.key === 'WEB-137' ? `<dt>Found in</dt><dd><a href="${o('/runs/R-31')}" class="mono">R-31</a> <span class="muted small">TC-104</span></dd>` : ''}
      </dl></div></section>
      ${!ai && can('ai.triage') ? triagePanel(b, ai) : ''}
    </aside>
  </div>`;
}
const transitionLabel = t => ({ triaged: 'Mark triaged', in_progress: 'Start work', fixed: 'Mark fixed', ready_for_retest: 'Ready for retest', verified: 'Verify fix', closed: 'Close', reopened: 'Reopen', wont_fix: "Won't fix" })[t];
function timeline(b, commentsOnly) {
  const items = [
    ['comment', 'u2', '3 h ago', 'Confirmed on staging with SAVE10 and SPRING15. Raising to Critical because it changes what customers pay.'],
    ['event', 'u2', '3 h ago', `changed severity from <b>High</b> to <b>Critical</b>`],
    ['event', 'u4', '20 h ago', `changed status from ${stBadge('triaged')} to ${stBadge('in_progress')}`],
    ['comment', 'u4', '20 h ago', 'Looks like the address change rebuilds the cart without the applied codes. Working on a fix in the pricing service.'],
    ['event', 'u3', '1 d ago', 'attached <b>checkout-summary.png</b>'],
    ['event', 'u3', '2 d ago', `created this bug with help from the AI Bug Writer`],
  ].filter(x => !commentsOnly || x[0] === 'comment');
  return items.map(([k, u, t, body]) => k === 'comment'
    ? `<li>${avatar(u)}<div><div class="small"><b>${esc(user(u).name)}</b> <span class="muted">${t}</span></div><div class="comment-body">${esc(body)}</div></div></li>`
    : `<li><span class="event-dot">${ic.chevr}</span><div class="small"><b>${esc(user(u).name)}</b> ${body} <span class="muted">${t}</span></div></li>`).join('');
}
function triagePanel(b, ai) {
  return `<section class="ai-panel"><div class="panel-head">${ic.spark}<h3>AI triage</h3></div><div class="panel-body">
    ${ai ? `<div class="suggest" aria-label="AI suggestion, not saved"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div>
      <dl class="dl"><dt>Severity</dt><dd>${sevBadge('critical')}</dd><dt>Priority</dt><dd>${priTag('p1')}</dd><dt>Component</dt><dd>Checkout</dd><dt>Confidence</dt><dd>High</dd></dl>
      <p class="reason">Customers are charged more than the displayed price on production, and the issue affects every order that changes address after a discount. Money and trust impact make this Critical and P1.</p>
      <div style="margin-top:12px">${slot('ai-why-confidence', 'Why this suggestion and how confident the model is arrive in part 2.')}</div>
      <div class="suggest-actions"><button class="btn primary sm" data-action="ai-accept" data-msg="Triage applied: Critical, P1, Checkout">${ic.check}Accept</button><button class="btn sm" data-action="ai-edit">Edit</button><button class="btn ghost sm" data-action="ai-discard">Discard</button></div></div>`
    : `<p class="small muted">Get a suggested severity, priority and component with a short reason. Nothing changes until you accept.</p><button class="btn" style="margin-top:12px" data-action="ai-run" data-state="ai">${ic.spark}Suggest triage</button>`}
    <p class="ai-note" style="margin-top:12px">Mock provider. Bug text is sent as data only.</p></div></section>`;
}

/* ==========================================================================
   New bug with AI Bug Writer and duplicate warning
   ========================================================================== */
function scrBugNew() {
  const head = pageHead('Report a bug', 'Write it yourself, or paste rough notes and let the AI Bug Writer draft it.', '', `<a href="${o('/bugs')}">Bugs</a> / New`);
  if (!can('bug.create')) return head + emptyBox(ic.lock, 'Viewers cannot report bugs', 'Ask a QA engineer or lead to report it, or comment on an existing bug.', `<a class="btn" href="${o('/bugs')}">Back to bugs</a>`);
  const ai = S.state === 'ai', load = S.state === 'loading', err = S.state === 'error';
  const fromRun = parse().params.get('from') === 'run';
  const v = ai || fromRun ? {
    title: fromRun ? 'Total not recalculated with discount after changing delivery address' : 'Checkout total ignores discount code after changing delivery address',
    steps: fromRun ? ['Open checkout with discount SAVE10 applied.', 'Change the delivery address to another city.', 'Check the order total.'] : ['Sign in as a shipper with a parcel in the cart.', 'Apply discount code SAVE10.', 'On checkout choose Change address and pick another saved address.', 'Look at the order summary.'],
    exp: 'Total includes the new shipping cost and still applies SAVE10.', act: 'SAVE10 is removed and the total rises by the discount amount.' } : { title: '', steps: [''], exp: '', act: '' };
  const isDev = S.role === 'developer';
  return head + `<div class="split">
    <form class="panel" data-action="submit-bug" novalidate><div class="panel-body stack">
      ${fromRun ? `<div class="banner info">${ic.info}<div>Prefilled from failed step 3 of <b>TC-103</b> in run <a href="${o('/runs/R-31')}">WEB 2.4.0 regression</a>. Review before saving. The bug will link back to the run.</div></div>` : ''}
      ${err ? `<div class="banner error" role="alert">${ic.alert}<div>Fix 2 fields before saving: title and project.</div></div>` : ''}
      <div class="grid g2"><div class="field ${err ? 'invalid' : ''}"><label for="n-proj">Project</label><select class="select" id="n-proj" ${err ? 'aria-invalid="true"' : ''}>${err ? '<option>Choose a project</option>' : ''}${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select>${err ? '<div class="err">Choose a project.</div>' : ''}</div>
        <div class="field"><label for="n-comp">Component</label><select class="select" id="n-comp">${PROJECTS[0].comps.map(c => `<option>${c}</option>`).join('')}</select></div></div>
      <div class="field ${err ? 'invalid' : ''}"><label for="n-title">Title</label><input class="input" id="n-title" value="${esc(v.title)}" placeholder="What is wrong, where" data-action="dupe-check" ${err ? 'aria-invalid="true" aria-describedby="n-title-e"' : ''}>${err ? '<div class="err" id="n-title-e">Title must be at least 5 characters.</div>' : ''}</div>
      ${ai ? dupesBox() : ''}
      <div class="field"><label>Steps to reproduce</label><div class="stack" style="gap:8px">${v.steps.map((s, i) => `<div class="row" style="flex-wrap:nowrap"><span class="mono muted" style="width:20px;text-align:right">${i + 1}</span><input class="input" aria-label="Step ${i + 1}" value="${esc(s)}"></div>`).join('')}<div><button type="button" class="btn sm" data-action="toast" data-msg="Step added">${ic.plus}Add step</button></div></div></div>
      <div class="grid g2"><div class="field"><label for="n-exp">Expected result</label><textarea class="textarea" id="n-exp">${esc(v.exp)}</textarea></div><div class="field"><label for="n-act">Actual result</label><textarea class="textarea" id="n-act">${esc(v.act)}</textarea></div></div>
      <div class="grid g3">
        <div class="field"><label for="n-sev">Severity</label><select class="select" id="n-sev" ${isDev ? 'disabled aria-describedby="dev-note"' : ''}>${SEVS.map(([k, l]) => `<option value="${k}" ${(ai || fromRun) && k === 'critical' || !(ai || fromRun) && k === 'medium' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="n-pri">Priority</label><select class="select" id="n-pri" ${isDev ? 'disabled aria-describedby="dev-note"' : ''}><option>P1 urgent</option><option>P2 high</option><option selected>P3 normal</option><option>P4 low</option></select></div>
        <div class="field"><label for="n-env">Environment</label><select class="select" id="n-env">${ENVS.map(e => `<option ${e === (fromRun ? 'staging' : 'prod') ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
      </div>
      ${isDev ? `<p class="hint" id="dev-note">Developers report bugs as Medium and P3. A QA engineer or lead sets severity and priority at triage.</p>` : ''}
      <div class="grid g2"><div class="field"><label for="n-asg">Assignee</label><select class="select" id="n-asg" ${can('bug.assign') ? '' : 'disabled'}><option>Unassigned</option>${USERS.filter(u => u.role === 'developer').map(u => `<option>${u.name}</option>`).join('')}</select></div>
        <div class="field"><label for="n-lab">Labels</label><input class="input" id="n-lab" placeholder="Type to add labels" value="${ai ? 'Payments, Regression' : ''}"></div></div>
      <div class="drop">${ic.clip.replace('<svg', '<svg width="18" height="18" style="vertical-align:-4px"')} Drop screenshots, logs or recordings here, or <button type="button" class="btn ghost sm" data-action="toast" data-msg="File picker opened">browse</button><div class="xs">PNG, JPG, GIF, WEBP, PDF, TXT, LOG, JSON, CSV, ZIP, MP4, WEBM. Up to 10 MB each.</div></div>
      <div class="row"><button class="btn primary" type="submit">Save bug</button><a class="btn ghost" href="${o('/bugs')}">Cancel</a></div>
    </div></form>
    <aside class="stack">
      <section class="ai-panel"><div class="panel-head">${ic.spark}<h3>AI Bug Writer</h3></div><div class="panel-body stack">
        <div class="field"><label for="w-notes">Rough notes</label><textarea class="textarea" id="w-notes" placeholder="Describe what happened in your own words">${ai || load ? 'checkout total wrong after changing address. discount SAVE10 disappears. prod, chrome 131. happened 3 times' : ''}</textarea></div>
        <div class="field"><label for="w-log">Log or stack trace (optional)</label><textarea class="textarea mono" id="w-log" style="min-height:64px;font-size:12px" placeholder="Paste console or server output">${ai ? 'PricingError: discount context lost on cart rebuild\n  at rebuildCart (pricing.ts:214)' : ''}</textarea></div>
        ${load ? `<div class="thinking" role="status"><span>Drafting the report</span><div class="bar"></div><button type="button" class="btn ghost sm" data-action="retry">Cancel</button></div>`
          : ai ? `<div class="suggest"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div><p class="small">Draft filled into the form: title, 4 steps, expected and actual results, severity <b>Critical</b>, environment <b>prod</b>, component <b>Checkout</b>.</p><p class="reason"><b>Missing information:</b> which browser versions are affected, and does it happen with every discount code?</p>
              <div class="suggest-actions"><button type="button" class="btn primary sm" data-action="ai-accept" data-msg="Draft accepted. Review the form and save.">${ic.check}Accept</button><button type="button" class="btn sm" data-action="ai-edit">Edit</button><button type="button" class="btn ghost sm" data-action="ai-discard">Discard</button></div></div>
              <details class="small"><summary>Explain this log</summary><div class="suggest" style="margin-top:8px"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div><p><b>PricingError</b> in <span class="mono">rebuildCart</span>: when the cart is rebuilt after an address change, applied discount codes are not carried over.</p><div class="suggest-actions"><button type="button" class="btn sm" data-action="ai-accept" data-msg="Explanation added to the description">Insert into description</button></div></div></details>`
          : `<button type="button" class="btn" data-action="ai-run" data-state="ai">${ic.spark}Write the report</button>`}
        <p class="ai-note">Your notes are sent to the AI as data only. Nothing is saved until you choose Save bug.</p>
      </div></section>
    </aside></div>`;
}
function dupesBox() {
  const d = [['WEB-133', 0.41], ['WEB-126', 0.33], ['WEB-137', 0.27]];
  return `<div class="dupes" role="status"><h3>${ic.alert.replace('<svg', '<svg width="18" height="18"')}This may be a duplicate</h3><p class="small muted" style="margin:4px 0 8px">Open bugs in Customer portal with similar wording. Check them before saving.</p>
    ${d.map(([k, s]) => { const b = BUGS.find(x => x.key === k); return `<div class="dupe"><div><span class="mono muted small">${k}</span> <a href="${o('/bugs/' + k)}" target="_blank">${esc(b.title)}</a> ${stBadge(b.status)}</div><span class="score"><span class="score-bar"><i style="width:${s * 100}%"></i></span>${Math.round(s * 100)}% similar</span></div>`; }).join('')}</div>`;
}

/* ==========================================================================
   Test suites and case editor
   ========================================================================== */
function scrSuites() {
  const head = pageHead('Test suites', 'Group test cases by feature. Generate new cases from a user story.', can('test.manage') ? `<button class="btn" data-action="toast" data-msg="Suite created">${ic.plus}New suite</button><a class="btn primary" href="${o('/tests/cases/new')}">${ic.plus}New test case</a>` : '');
  const g = stateGate('table', 'test suites'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.suite, 'No test suites yet', 'Create a suite for a feature, then add cases by hand or generate them from a user story.', can('test.manage') ? `<button class="btn primary" data-action="toast" data-msg="Suite created">${ic.plus}New suite</button>` : '');
  const s = SUITES.find(x => x.id === selSuite); const cases = CASES.filter(c => c.suite === s.id);
  const lastRun = RUNS.find(r => Object.keys(r.results).some(k => cases.some(c => c.id === k)));
  return head + `<div class="split left">
    <nav class="panel" aria-label="Suites"><ul class="suite-list">${PROJECTS.map(p => `<li class="proj">${esc(p.name)}</li>${SUITES.filter(x => x.project === p.id).map(x => `<li><a href="#" data-action="pick-suite" data-id="${x.id}" aria-current="${x.id === selSuite}"><b>${esc(x.name)}</b><span class="xs muted">${CASES.filter(c => c.suite === x.id).length} cases</span></a></li>`).join('')}`).join('')}</ul></nav>
    <section class="panel"><div class="panel-head"><div style="flex:1"><h2>${esc(s.name)}</h2><p class="small muted">${esc(s.desc)} Component ${esc(s.comp)}.${lastRun ? ` Last run ${passRate([lastRun])}% pass.` : ''}</p></div>${can('test.manage') ? `<a class="btn sm" href="${o('/tests/cases/new')}">${ic.spark}Generate cases</a>` : ''}</div>
      <div class="table-wrap"><table class="t stackable"><thead><tr><th>ID</th><th>Title</th><th>Type</th><th>Priority</th><th>Steps</th><th>Tags</th></tr></thead><tbody>
      ${cases.map(c => `<tr><td data-label="ID" class="no-label"><span class="mono muted">${c.id}</span></td><td class="title-cell"><a href="${o('/tests/cases/' + c.id)}">${esc(c.title)}</a></td><td data-label="Type"><span class="type-tag">${c.type[0].toUpperCase() + c.type.slice(1)}</span></td><td data-label="Priority">${priTag(c.pri)}</td><td data-label="Steps">${c.steps.length}</td><td data-label="Tags">${c.tags.map(t => `<span class="label-chip">${t}</span>`).join(' ')}</td></tr>`).join('')}
      </tbody></table></div></section></div>`;
}
function scrCaseEditor(id) {
  const isNew = id === 'new'; const c = isNew ? CASES[2] : CASES.find(x => x.id === id); if (!c) return scrNotFound();
  const editable = can('test.manage');
  const head = pageHead(isNew ? 'New test case' : `<span class="mono muted" style="font-size:16px">${c.id}</span> ${esc(c.title)}`, isNew ? 'Write the case, or describe the story and let AI suggest cases.' : `In suite ${esc(SUITES.find(s => s.id === c.suite).name)}`, editable ? `<button class="btn primary" data-action="toast" data-msg="Test case saved">Save case</button>` : '', `<a href="${o('/tests')}">Test suites</a> / ${isNew ? 'New case' : c.id}`);
  const g = stateGate('detail', 'this test case'); if (g) return head + g;
  const ai = S.state === 'ai';
  const val = isNew && !ai ? { title: '', pre: '', steps: [st('', '')] } : { title: c.title, pre: c.pre, steps: c.steps };
  const dis = editable ? '' : 'disabled';
  return head + `<div class="split">
    <section class="panel"><div class="panel-body stack">
      <div class="field"><label for="c-title">Title</label><input class="input" id="c-title" value="${esc(val.title)}" ${dis}></div>
      <div class="grid g3"><div class="field"><label for="c-suite">Suite</label><select class="select" id="c-suite" ${dis}>${SUITES.map(s => `<option ${s.id === c.suite ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
        <div class="field"><label for="c-type">Type</label><select class="select" id="c-type" ${dis}><option ${c.type === 'positive' ? 'selected' : ''}>Positive</option><option ${c.type === 'negative' ? 'selected' : ''}>Negative</option><option ${c.type === 'edge' ? 'selected' : ''}>Edge</option></select></div>
        <div class="field"><label for="c-pri">Priority</label><select class="select" id="c-pri" ${dis}>${['p1', 'p2', 'p3', 'p4'].map(p => `<option ${p === c.pri ? 'selected' : ''}>${p.toUpperCase()}</option>`).join('')}</select></div></div>
      <div class="field"><label for="c-pre">Preconditions</label><textarea class="textarea" id="c-pre" style="min-height:64px" ${dis}>${esc(val.pre)}</textarea></div>
      <div class="field"><span class="label">Steps</span><div class="step-ed" style="border-bottom:1px solid var(--border);padding-top:0" aria-hidden="true"><span></span><span class="xs muted">Action</span><span class="xs muted exp-col">Expected result</span><span></span></div>
        ${val.steps.map((s, i) => `<div class="step-ed"><span class="n">${i + 1}</span><textarea class="textarea" aria-label="Step ${i + 1} action" ${dis}>${esc(s.a)}</textarea><textarea class="textarea exp-col" aria-label="Step ${i + 1} expected result" ${dis}>${esc(s.e)}</textarea>${editable ? `<div class="stack" style="gap:2px"><button class="btn ghost sm icon-btn" aria-label="Move step ${i + 1} up" data-action="toast" data-msg="Step moved">${ic.up}</button><button class="btn ghost sm icon-btn" aria-label="Move step ${i + 1} down" data-action="toast" data-msg="Step moved">${ic.down}</button><button class="btn ghost sm icon-btn" aria-label="Remove step ${i + 1}" data-action="toast" data-msg="Step removed">${ic.trash}</button></div>` : '<span></span>'}</div>`).join('')}
        ${editable ? `<div style="margin-top:8px"><button class="btn sm" data-action="toast" data-msg="Step added">${ic.plus}Add step</button></div>` : ''}</div>
      <div class="field"><label for="c-tags">Tags</label><input class="input" id="c-tags" value="${isNew && !ai ? '' : c.tags.join(', ')}" ${dis}></div>
    </div></section>
    <aside class="stack">${can('ai.cases') ? genPanel(ai) : `<section class="panel panel-body small muted">Only QA roles can edit test cases.</section>`}</aside></div>`;
}
function genPanel(ai) {
  const gen = [['positive', 'Recalculate total with discount after address change', 4], ['positive', 'Keep two stacked discount codes after address change', 4], ['negative', 'Expired code is removed when the address changes', 3], ['negative', 'Address outside the delivery area shows an error and keeps the cart', 3], ['edge', 'Change address 10 times in a row', 3], ['edge', 'Discount that makes shipping free crosses back over the threshold', 4]];
  return `<section class="ai-panel"><div class="panel-head">${ic.spark}<h3>Test Case Generator</h3></div><div class="panel-body stack">
    <div class="field"><label for="g-story">User story or acceptance criteria</label><textarea class="textarea" id="g-story" placeholder="As a shipper I want...">${ai ? 'As a shipper I want my discount to stay applied when I change the delivery address, so the price I saw is the price I pay.\n- Discount stays after address change\n- Total shows new shipping cost\n- Expired codes are removed' : ''}</textarea></div>
    <div class="field"><label for="g-count">How many cases</label><select class="select" id="g-count"><option>6</option><option>8</option><option>12</option></select></div>
    ${ai ? `<div class="suggest"><div class="suggest-tag">${ic.spark}6 suggested cases, not saved</div>
      ${gen.map(([t, title, n], i) => `<label class="gen-case"><input type="checkbox" checked><span><span class="type-tag">${t[0].toUpperCase() + t.slice(1)}</span> <b class="small">${esc(title)}</b><span class="xs muted" style="display:block">${n} steps with expected results</span></span></label>`).join('')}
      <div class="suggest-actions"><button class="btn primary sm" data-action="ai-accept" data-msg="6 test cases added to Checkout">${ic.check}Add 6 to Checkout</button><button class="btn sm" data-action="ai-edit">Edit first</button><button class="btn ghost sm" data-action="ai-discard">Discard</button></div></div>`
    : `<button class="btn" data-action="ai-run" data-state="ai">${ic.spark}Generate cases</button>`}
    <p class="ai-note">Covers positive, negative and edge cases. You choose which ones to add.</p></div></section>`;
}

/* ==========================================================================
   Test runs and execution
   ========================================================================== */
function scrRuns() {
  const head = pageHead('Test runs', 'Execute cases against an environment and track results.', can('test.manage') ? `<button class="btn primary" data-action="new-run">${ic.plus}New test run</button>` : '');
  const g = stateGate('table', 'test runs'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.run, 'No test runs yet', 'Start a run from one or more suites. Each run keeps a snapshot of the cases so results stay accurate.', can('test.manage') ? `<button class="btn primary" data-action="new-run">${ic.plus}New test run</button>` : '');
  return head + `<div class="panel"><div class="filters"><div class="legend">${['pass', 'fail', 'blocked', 'skipped', 'untested'].map(k => `<span><i style="background:var(--res-${k})"></i>${k[0].toUpperCase() + k.slice(1)}</span>`).join('')}</div></div>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Run</th><th>Status</th><th>Environment</th><th>Release</th><th style="width:24%">Progress</th><th>Pass rate</th><th>Started</th></tr></thead><tbody>
    ${RUNS.map(r => { const c = runCounts(r); const rel = RELEASES.find(x => x.id === r.release); return `<tr><td class="title-cell"><a href="${o('/runs/' + r.id)}">${esc(r.name)}</a><div class="xs muted mono">${r.id}</div></td><td data-label="Status"><span class="badge ${r.status === 'completed' ? 'st-verified' : 'st-in_progress'}">${r.status === 'completed' ? 'Completed' : 'In progress'}</span></td><td data-label="Environment"><span class="mono small">${r.env}</span></td><td data-label="Release">${rel ? esc(rel.name) : '<span class="muted">None</span>'}</td><td data-label="Progress">${progressBar(c)}<div class="xs muted" style="margin-top:4px">${c.pass + c.fail + c.blocked + c.skipped} of ${Object.keys(r.results).length} executed</div></td><td data-label="Pass rate"><b>${passRate([r])}%</b></td><td data-label="Started" class="small">${ago(r.started)} by ${esc(user(r.by).name.split(' ')[0])}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
}
function scrRun(id) {
  const r = RUNS.find(x => x.id === id); if (!r) return scrNotFound();
  const failedState = S.state === 'failed';
  const results = { ...r.results };
  if (failedState) results['TC-114'] = 'untested';
  const c = { pass: 0, fail: 0, blocked: 0, skipped: 0, untested: 0 }; Object.values(results).forEach(x => c[x]++);
  const canRun = can('test.manage') && r.status === 'in_progress';
  const head = pageHead(esc(r.name), `${r.status === 'completed' ? 'Completed' : 'In progress'} on <span class="mono">${r.env}</span>. ${RELEASES.find(x => x.id === r.release) ? 'Linked to ' + esc(RELEASES.find(x => x.id === r.release).name) + '.' : ''}`, canRun ? `<button class="btn" data-action="toast" data-msg="Run completed. Results are now read only.">Complete run</button>` : '', `<a href="${o('/runs')}">Test runs</a> / <span class="mono">${r.id}</span>`);
  const g = stateGate('detail', 'this run'); if (g) return head + g;
  const caseIds = Object.keys(results);
  const expanded = failedState ? 'TC-103' : (tabState.run || 'TC-103');
  return head + `<section class="readout" aria-label="Run progress">
      <div><div class="num">${passRate([{ results }])}%</div><div class="cap">Pass rate</div></div>
      <div><div class="num">${c.pass}</div><div class="cap">Pass</div></div>
      <div class="${c.fail ? 'alert' : ''}"><div class="num">${c.fail}</div><div class="cap">Fail</div></div>
      <div><div class="num">${c.untested}</div><div class="cap">Not run yet</div><div class="sub">${c.blocked} blocked, ${c.skipped} skipped</div></div></section>
    <div style="margin-bottom:16px">${progressBar(c)}</div>
    <section class="panel">${caseIds.map(cid => { const cs = CASES.find(x => x.id === cid); const res = results[cid]; const open = cid === expanded;
      const failedStep = cid === 'TC-103' ? 2 : cid === 'TC-104' ? 1 : -1;
      return `<div class="case-row"><div class="case-head"><button class="expander" data-action="expand-case" data-id="${cid}" aria-expanded="${open}">${(open ? ic.chev : ic.chevr).replace('<svg', '<svg width="16" height="16"')}<span class="mono muted small">${cid}</span><span>${esc(cs.title)}</span></button>
        <div class="row" style="gap:8px"><span class="res res-${res}">${res === 'untested' ? 'Not run' : res[0].toUpperCase() + res.slice(1)}</span>${canRun ? `<div class="result-btns" role="group" aria-label="Result for ${cid}">${['pass', 'fail', 'blocked', 'skipped'].map(k => `<button class="${k}" aria-pressed="${res === k}" data-action="set-result" data-id="${cid}" data-res="${k}">${k === 'skipped' ? 'Skip' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>` : ''}</div></div>
        ${open ? `<div class="case-detail">${cs.pre ? `<p class="small muted" style="margin-bottom:8px"><b>Preconditions:</b> ${esc(cs.pre)}</p>` : ''}
          <div class="table-wrap"><table class="steps-t"><thead><tr><th style="width:36px">#</th><th>Action</th><th>Expected result</th></tr></thead><tbody>${cs.steps.map((s, i) => `<tr class="${res === 'fail' && i === failedStep ? 'failed' : ''}"><td class="mono">${i + 1}</td><td>${esc(s.a)}</td><td>${esc(s.e)}${res === 'fail' && i === failedStep ? `<div class="err" style="margin-top:4px">Failed at this step</div>` : ''}</td></tr>`).join('')}</tbody></table></div>
          ${res === 'fail' ? `<div class="failbox stack"><div class="grid g2"><div class="field"><label for="fs-${cid}">Failed at step</label><select class="select" id="fs-${cid}" ${canRun ? '' : 'disabled'}>${cs.steps.map((s, i) => `<option ${i === failedStep ? 'selected' : ''}>Step ${i + 1}</option>`).join('')}</select></div><div class="field"><label for="fa-${cid}">Actual result</label><input class="input" id="fa-${cid}" value="Total went up by 4.20 and SAVE10 disappeared" ${canRun ? '' : 'disabled'}></div></div>
            ${cid === 'TC-104' ? `<p class="small">Linked bug: <a href="${o('/bugs/WEB-137')}" class="mono">WEB-137</a></p>` : can('test.manage') ? `<div class="row"><a class="btn primary" href="${o('/bugs/new?from=run')}">${ic.bug}Create bug from failed step</a><span class="small muted">Prefills title, steps up to step ${failedStep + 1}, expected and actual results, environment and component.</span></div>` : ''}</div>` : ''}
        </div>` : ''}</div>`; }).join('')}</section>`;
}

/* ==========================================================================
   Releases
   ========================================================================== */
function scrReleases() {
  const head = pageHead('Releases', 'Readiness is calculated from linked bugs and test runs.', can('release.manage') ? `<button class="btn primary" data-action="toast" data-msg="Release created">${ic.plus}New release</button>` : '');
  const g = stateGate('table', 'releases'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.release, 'No releases planned', 'Create a release, link the bugs and test runs that belong to it, and QA Pilot tells you if it is ready.', can('release.manage') ? `<button class="btn primary" data-action="toast" data-msg="Release created">${ic.plus}New release</button>` : '');
  return head + `<div class="panel"><div class="table-wrap"><table class="t stackable"><thead><tr><th>Release</th><th>Project</th><th>Target date</th><th>Status</th><th>Readiness</th><th>Why</th></tr></thead><tbody>
    ${RELEASES.map(r => { const rd = readiness(r); return `<tr><td class="title-cell"><a href="${o('/releases/' + r.id)}">${esc(r.name)}</a><div class="xs muted">${esc(r.desc)}</div></td><td data-label="Project">${esc(PROJECTS.find(p => p.id === r.project).name)}</td><td data-label="Target date">${fmtDate(r.target)}</td><td data-label="Status">${({ planned: 'Planned', in_progress: 'In progress', released: 'Released' })[r.status]}</td><td data-label="Readiness">${readyBadge(rd.status)}</td><td data-label="Why" class="small muted">${esc(rd.reasons.join('. '))}</td></tr>`; }).join('')}
  </tbody></table></div></div>`;
}
function scrRelease(id) {
  const r = RELEASES.find(x => x.id === id); if (!r) return scrNotFound();
  const rd = readiness(r);
  const head = pageHead(`${esc(r.name)} ${readyBadge(rd.status)}`, `${esc(r.desc)} Target ${fmtDate(r.target)}.`, can('release.manage') ? `<button class="btn" data-action="toast" data-msg="Bugs linked">${ic.plus}Link bugs</button><button class="btn" data-action="toast" data-msg="Run linked">${ic.plus}Link run</button>${r.status !== 'released' ? `<button class="btn primary" data-action="toast" data-msg="Marked as released">Mark released</button>` : ''}<button class="btn ghost" data-action="toast" data-msg="Release saved">Edit release</button>${r.status !== 'released' ? `<button class="btn ghost icon-btn" data-action="toast" data-msg="Release deleted" aria-label="Delete release">${ic.trash}</button>` : ''}` : '', `<a href="${o('/releases')}">Releases</a> / ${esc(r.name)}`);
  const g = stateGate('detail', 'this release'); if (g) return head + g;
  const ai = S.state === 'ai';
  const bugs = BUGS.filter(b => b.release === r.id);
  return head + `<div class="split"><div class="stack">
      <section class="panel"><div class="panel-head"><h2>Why it is ${readinessName[rd.status].toLowerCase()}</h2></div><div class="panel-body"><ul style="margin:0;padding-left:20px">${rd.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="xs muted" style="margin-top:12px">Blocked: any open Critical bug, or pass rate under 80%. At risk: open High bugs, pass rate under 95%, runs in progress, or no runs.</p></div></section>
      <section class="panel"><div class="panel-head"><h2>Linked bugs</h2><span class="small muted">${rd.open} open of ${bugs.length}</span></div>${bugs.length ? bugTable(bugs, false, can('release.manage')) : `<div class="panel-body muted">No bugs linked. Linked bugs decide the readiness of this release. <a href="${o('/bugs')}">Choose bugs to link</a></div>`}</section>
      <section class="panel"><div class="panel-head"><h2>Linked test runs</h2></div>${rd.runs.length ? `<div class="table-wrap"><table class="t stackable"><tbody>${rd.runs.map(x => `<tr><td class="title-cell"><a href="${o('/runs/' + x.id)}">${esc(x.name)}</a></td><td data-label="Status">${x.status === 'completed' ? 'Completed' : 'In progress'}</td><td data-label="Progress" style="width:36%">${progressBar(runCounts(x))}</td><td data-label="Pass rate"><b>${passRate([x])}%</b></td>${can('release.manage') ? `<td data-label="Actions"><button class="btn ghost sm" data-action="toast" data-msg="${esc(x.name)} removed from the release">Remove</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : `<div class="panel-body muted">No runs linked. Linked runs give the pass rate of this release. <a href="${o('/runs')}">Choose runs to link</a></div>`}</section>
    </div>
    <aside class="stack">${summaryPanel(r, rd, ai)}</aside></div>`;
}
function summaryPanel(r, rd, ai) {
  if (r.summary && !ai) return `<section class="panel"><div class="panel-head"><h3>Release summary</h3></div><div class="panel-body"><p><b>${esc(r.summary.headline)}</b></p><p class="small" style="margin-top:8px">${esc(r.summary.text)}</p><p class="xs muted" style="margin-top:12px">Accepted by ${esc(user(r.summary.by).name)} on ${r.summary.at}. Drafted with AI.</p></div></section>`;
  if (!can('ai.release')) return `<section class="panel"><div class="panel-head"><h3>Release summary</h3></div><div class="panel-body small muted">No summary yet. A QA lead publishes one before the release.</div></section>`;
  return `<section class="ai-panel"><div class="panel-head">${ic.spark}<h3>Release Readiness Summary</h3></div><div class="panel-body">
    ${ai ? `<div class="suggest"><div class="suggest-tag">${ic.spark}AI suggestion, not saved</div>
      <p><b><mark>Do not ship yet: two Critical checkout bugs are open</mark></b></p>
      <p class="small" style="margin-top:8px">WEB 2.4.0 has 5 linked bugs, 4 of them still open. Two are Critical and both affect what customers pay at checkout: discounts lost after an address change (WEB-142) and 3D Secure payments failing on retry (WEB-137). The regression run is 63% passed with one case not run yet.</p>
      <p class="label" style="margin-top:12px">Top risks</p><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Customers may be overcharged when they change address.</li><li>Card payments with 3D Secure can fail on the second attempt.</li><li>Checkout with large carts is blocked and untested.</li></ul>
      <p class="small" style="margin-top:12px">Recommendation: <b>Do not ship</b></p>
      <div class="suggest-actions"><button class="btn primary sm" data-action="ai-accept" data-msg="Summary published to the release page">${ic.check}Accept and publish</button><button class="btn sm" data-action="ai-edit">Edit</button><button class="btn ghost sm" data-action="ai-discard">Discard</button></div></div>`
    : `<p class="small muted">Draft a plain English risk summary for stakeholders from the readiness data above. Only the numbers shown here are used.</p><button class="btn" style="margin-top:12px" data-action="ai-run" data-state="ai">${ic.spark}Draft summary</button>`}
    <p class="ai-note" style="margin-top:12px">Viewers see the summary only after a lead accepts it.</p></div></section>`;
}

/* ==========================================================================
   Reports
   ========================================================================== */
function scrReports() {
  const head = pageHead('Reports', 'Trends and workload for the period you choose.', `<button class="btn" data-action="toast" data-msg="Exported to CSV">${ic.download}Export CSV</button>`);
  const g = stateGate('readout', 'reports'); if (g) return head + g;
  const filters = `<div class="panel" style="margin-bottom:16px"><div class="filters" style="border:0"><label class="sr-only" for="rp-p">Project</label><select class="select" id="rp-p"><option>All projects</option>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select><label class="sr-only" for="rp-r">Date range</label><select class="select" id="rp-r"><option>Last 30 days</option><option>Last 7 days</option><option>Last 90 days</option><option>Custom range</option></select>${parse().params.get('range') === 'custom' ? '<label class="sr-only" for="rp-f">From</label><input class="input" id="rp-f" type="date" value="2026-10-17" style="width:auto"><label class="sr-only" for="rp-t">To</label><input class="input" id="rp-t" type="date" value="2026-11-16" style="width:auto">' : ''}<span class="small muted">17 Oct to 16 Nov 2026</span></div></div>`;
  if (S.state === 'empty') return head + filters + emptyBox(ic.report, 'No activity in this range', 'No bugs were opened or closed and no runs were executed between these dates. Pick a wider range.', `<button class="btn" data-action="toast" data-msg="Range set to last 90 days">Show last 90 days</button>`);
  const open = BUGS.filter(b => OPEN(b.status));
  const devs = USERS.filter(u => u.role === 'developer');
  return head + filters + `<div class="grid g2">
    <section class="panel"><div class="panel-head"><h2>Opened and closed per day</h2>${trendLegend}</div><div class="panel-body">${lineChart(trendSeries())}</div></section>
    <section class="panel"><div class="panel-head"><h2>Pass rate per run</h2></div><div class="panel-body">${vbars(RUNS.slice().reverse().map(r => ({ label: r.name, short: r.id, v: passRate([r]) })))}</div></section>
    <section class="panel"><div class="panel-head"><h2>Bugs by status</h2></div><div class="panel-body">${hbars(STATUSES.map(([k, v]) => ({ label: v, labelHtml: stBadge(k), v: BUGS.filter(b => b.status === k).length })))}</div></section>
    <section class="panel"><div class="panel-head"><h2>Open bugs per developer</h2></div><div class="table-wrap"><table class="t"><thead><tr><th>Developer</th><th>Open</th><th>Critical</th><th>Past SLA</th></tr></thead><tbody>${devs.map(u => { const m = open.filter(b => b.assignee === u.id); return `<tr><td>${who(u.id)}</td><td>${m.length}</td><td>${m.filter(b => b.sev === 'critical').length}</td><td>${m.filter(slaBreached).length}</td></tr>`; }).join('')}<tr><td><span class="muted">Unassigned</span></td><td>${open.filter(b => !b.assignee).length}</td><td>${open.filter(b => !b.assignee && b.sev === 'critical').length}</td><td>${open.filter(b => !b.assignee && slaBreached(b)).length}</td></tr></tbody></table></div></section>
  </div>`;
}

/* ==========================================================================
   Members, settings, AI usage, 404
   ========================================================================== */
function scrMembers() {
  if (!can('member.view')) return scrForbidden('Members');
  const manage = can('member.manage');
  const head = pageHead('Members and roles', manage ? 'Invite people and choose what each person can do.' : 'People in this workspace. Only an Org Admin can change roles.', manage ? `<button class="btn primary" data-action="invite">${ic.plus}Invite people</button>` : '');
  const g = stateGate('table', 'members'); if (g) return head + g;
  const body = head + `<section class="panel"><div class="filters"><label class="sr-only" for="m-q">Search members</label><input class="input search-f" id="m-q" placeholder="Search by name or email"><label class="sr-only" for="m-r">Role</label><select class="select" id="m-r"><option>All roles</option>${Object.values(ROLES).map(r => `<option>${r}</option>`).join('')}</select></div>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
    ${USERS.map(u => `<tr><td class="title-cell">${who(u.id)}</td><td data-label="Email" class="small">${esc(u.email)}</td><td data-label="Role">${manage ? `<label class="sr-only" for="role-${u.id}">Role for ${esc(u.name)}</label><select class="select" id="role-${u.id}" style="width:auto;min-width:150px" data-action="role-change" ${u.id === 'u1' ? 'disabled title="The last Org Admin cannot be demoted"' : ''}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === u.role ? 'selected' : ''}>${v}</option>`).join('')}</select>` : ROLES[u.role]}</td><td data-label="Joined" class="small">${fmtDate(u.joined)}</td><td class="no-label">${manage && u.id !== 'u1' ? `<button class="btn ghost sm danger" data-action="toast" data-msg="${esc(u.name)} removed">Remove</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div></section>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Pending invitations</h2></div><div class="table-wrap"><table class="t stackable"><tbody>
      <tr><td class="title-cell">tomas.silva@lumenfreight.test</td><td data-label="Role">QA Engineer</td><td data-label="Expires" class="small">Expires 23 Nov 2026</td><td class="no-label">${manage ? `<button class="btn ghost sm" data-action="toast" data-msg="Invitation revoked">Revoke</button>` : ''}</td></tr>
      <tr><td class="title-cell">nadia.haddad@lumenfreight.test</td><td data-label="Role">Developer</td><td data-label="Expires" class="small">Expires 19 Nov 2026</td><td class="no-label">${manage ? `<button class="btn ghost sm" data-action="toast" data-msg="Invitation revoked">Revoke</button>` : ''}</td></tr>
    </tbody></table></div></section>`;
  return body + (S.state === 'invite' && manage ? inviteDialog(true) : '');
}
function inviteDialog(withLink) {
  return `<div class="modal-back" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="inv-h" data-stop><div class="modal-head"><h2 id="inv-h">Invite people</h2><button class="btn ghost icon-btn" data-action="close-modal" aria-label="Close">${ic.x}</button></div>
    <div class="modal-body"><div class="field"><label for="inv-email">Email</label><input class="input" id="inv-email" type="email" value="${withLink ? 'nadia.haddad@lumenfreight.test' : ''}"></div>
      <div class="field"><label for="inv-role">Role</label><select class="select" id="inv-role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === 'developer' ? 'selected' : ''}>${v}</option>`).join('')}</select><div class="hint">You can change the role later.</div></div>
      ${withLink ? `<div class="banner ok">${ic.check}<div>Invitation created. Copy the link and send it yourself. It works once and expires in 7 days. This is the only time the link is shown.</div></div><div class="copy-row"><label class="sr-only" for="inv-link">Invite link</label><input class="input" id="inv-link" readonly value="https://qapilot.app/invite/k7Qm2vX9pL4w"><button class="btn" data-action="toast" data-msg="Link copied">${ic.copy}Copy</button></div>` : ''}
    </div><div class="modal-foot"><button class="btn" data-action="close-modal">${withLink ? 'Done' : 'Cancel'}</button>${withLink ? '' : `<button class="btn primary" data-action="create-invite">Create invite link</button>`}</div></div></div>`;
}
function scrSettings() {
  const tabs = [['org', 'Organization', can('settings.org')], ['labels', 'Labels', can('label.manage')], ['audit', 'Audit log', can('audit.read')], ['profile', 'My profile', true]].filter(t => t[2]);
  const qTab = parse().params.get('tab'); if (qTab) tabState.settings = qTab;
  let active = S.state === 'profile' ? 'profile' : (tabState.settings && tabs.some(t => t[0] === tabState.settings) ? tabState.settings : tabs[0][0]);
  const head = pageHead('Settings', can('settings.org') ? 'Workspace settings, labels, audit log and your profile.' : 'Your profile and the settings your role can manage.');
  const g = stateGate('detail', 'settings'); if (g && S.state !== 'profile') return head + g;
  const tabBar = `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="tab" role="tab" aria-selected="${k === active}" data-action="tab" data-group="settings" data-tab="${k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (active === 'org') body = `<div class="grid g2" style="align-items:start"><section class="panel"><div class="panel-head"><h2>Workspace</h2></div><div class="panel-body stack">
      <div class="field"><label for="s-name">Organization name</label><input class="input" id="s-name" value="Lumen Freight"></div>
      <div class="field"><label for="s-slug">Workspace address</label><input class="input mono" id="s-slug" value="lumen" disabled><div class="hint">The address cannot be changed after setup.</div></div>
      <div><button class="btn primary" data-action="toast" data-msg="Settings saved">Save changes</button></div></div></section>
    <section class="panel"><div class="panel-head"><h2>AI features</h2></div><div class="panel-body stack">
      <div class="row" style="flex-wrap:nowrap;align-items:flex-start"><label class="switch"><input type="checkbox" checked id="s-ai" aria-describedby="s-ai-h"><span></span></label><div><label for="s-ai" class="label">Use AI features in this workspace</label><p class="hint" id="s-ai-h">Bug Writer, triage, duplicate check, test case generator and release summaries. When off, AI buttons are hidden for everyone.</p></div></div>
      <div class="field"><label for="s-lim">Daily AI request limit for the workspace</label><input class="input" id="s-lim" type="number" value="500" style="max-width:160px"><div class="hint">Each person can also make up to 20 requests per minute.</div></div>
      <div class="banner info small">${ic.info}<div>Provider: mock (offline). Add an Anthropic API key to the server environment to use the real model. Prompt text is never stored.</div></div>
      <div><button class="btn primary" data-action="toast" data-msg="AI settings saved">Save AI settings</button></div></div></section></div>`;
  if (active === 'labels') body = `<section class="panel"><div class="panel-head"><h2>Labels</h2><button class="btn sm" data-action="toast" data-msg="Label added">${ic.plus}New label</button></div><div class="table-wrap"><table class="t"><tbody>${Object.entries(LABELS).map(([k, v]) => `<tr><td><span class="label-chip">${v}</span></td><td class="small muted">${BUGS.filter(b => b.labels.includes(k)).length} bugs</td><td style="text-align:right"><button class="btn ghost sm" data-action="toast" data-msg="Label deleted" aria-label="Delete label ${v}">${ic.trash}</button></td></tr>`).join('')}</tbody></table></div></section>`;
  if (active === 'audit') body = `<section class="panel"><div class="filters"><select class="select" aria-label="Action"><option>All actions</option><option>Access changes</option><option>Bugs</option><option>AI controls</option></select></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead><tbody>
      ${[['10 min ago', 'u2', 'bug.status_changed', 'WEB-142 triaged to in progress'], ['1 h ago', 'u1', 'invitation.created', 'nadia.haddad@... as Developer'], ['3 h ago', 'u2', 'bug.updated', 'WEB-142 severity High to Critical'], ['1 d ago', 'u1', 'member.role_changed', 'Arjun Mehta QA Engineer to QA Lead'], ['2 d ago', 'u1', 'ai.limit_changed', 'Daily limit 300 to 500'], ['5 d ago', 'u2', 'release.summary_accepted', 'WEB 2.3.2']].map(([t, u, a, d]) => `<tr><td data-label="When" class="small">${t}</td><td data-label="Who">${who(u)}</td><td data-label="Action"><span class="mono small">${a}</span></td><td data-label="Details" class="small">${esc(d)}</td></tr>`).join('')}</tbody></table></div></section>`;
  if (active === 'profile') body = `<div class="grid g2" style="align-items:start"><section class="panel"><div class="panel-head"><h2>Profile</h2></div><div class="panel-body stack">
      <div class="row">${avatar(me(), 48)}<div><b>${esc(user(me()).name)}</b><div class="small muted">${ROLES[S.role]} in Lumen Freight</div></div></div>
      <div class="field"><label for="p-name">Full name</label><input class="input" id="p-name" value="${esc(user(me()).name)}"></div>
      <div class="field"><label for="p-email">Email</label><input class="input" id="p-email" value="${esc(user(me()).email)}" disabled><div class="hint">Email cannot be changed in this version.</div></div>
      <div><button class="btn primary" data-action="toast" data-msg="Profile saved">Save profile</button></div></div></section>
    <section class="panel"><div class="panel-head"><h2>Change password</h2></div><div class="panel-body stack">
      <div class="field"><label for="p-cur">Current password</label><input class="input" id="p-cur" type="password"></div>
      <div class="field"><label for="p-new">New password</label><input class="input" id="p-new" type="password" aria-describedby="p-new-h"><div class="hint" id="p-new-h">At least 10 characters with a letter and a number. Other sessions are signed out.</div></div>
      <div class="field"><label for="p-confirm">Confirm new password</label><input class="input" id="p-confirm" type="password"></div>
      <div><button class="btn" data-action="toast" data-msg="Password changed">Change password</button></div></div></section></div>`;
  return head + tabBar + body;
}
function scrAIUsage() {
  if (!can('ai.usage')) return scrForbidden('AI usage');
  const head = pageHead('AI usage', 'Every AI request in this workspace. Only metadata is kept, never the text.', `<label class="sr-only" for="ai-r">Range</label><select class="select" id="ai-r" style="width:auto"><option>Last 30 days</option><option>Last 7 days</option></select>`);
  const g = stateGate('readout', 'AI usage'); if (g) return head + g;
  if (S.state === 'empty') return head + emptyBox(ic.meter, 'No AI requests yet', 'When people use the Bug Writer, triage, duplicate check, test case generator or release summary, each request appears here.', `<a class="btn" href="${o('/bugs/new')}">${ic.spark}Try the Bug Writer</a>`);
  const feats = [['Bug Writer', 214, 182000, 61000, 1900, 78], ['Explain log', 41, 39000, 9000, 1400, 64], ['Triage', 166, 98000, 22000, 1100, 71], ['Duplicate check', 402, 0, 0, 90, 0], ['Test case generator', 58, 61000, 88000, 4200, 83], ['Release summary', 12, 14000, 7000, 2300, 92]];
  return head + `<section class="readout"><div><div class="num">37</div><div class="cap">Requests today</div><div class="sub">Limit 500 per day</div></div><div><div class="num">893</div><div class="cap">Requests, 30 days</div></div><div><div class="num">76%</div><div class="cap">Suggestions accepted</div><div class="sub">Accepted or edited, excluding duplicate checks</div></div><div><div class="num">1.6 s</div><div class="cap">Median response time</div></div></section>
    <div class="banner info" style="margin-bottom:16px">${ic.info}<div>Provider <b>mock (offline)</b>, model <span class="mono">mock-1</span>. Token counts are estimates while the mock provider is active.</div></div>
    <section class="panel"><div class="panel-head"><h2>By feature</h2></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Feature</th><th>Requests</th><th>Input tokens</th><th>Output tokens</th><th>Avg time</th><th>Accepted</th></tr></thead><tbody>
      ${feats.map(([f, n, i, ou, l, a]) => `<tr><td class="title-cell"><b>${f}</b></td><td data-label="Requests">${n}</td><td data-label="Input tokens">${i.toLocaleString('en-US')}</td><td data-label="Output tokens">${ou.toLocaleString('en-US')}</td><td data-label="Avg time">${(l / 1000).toFixed(1)} s</td><td data-label="Accepted">${f === 'Duplicate check' ? '<span class="muted">Not tracked</span>' : a + '%'}</td></tr>`).join('')}
    </tbody></table></div></section>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Recent requests</h2></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>When</th><th>Person</th><th>Feature</th><th>Result</th><th>Tokens</th><th>Time</th><th>Outcome</th></tr></thead><tbody>
      ${[['2 min ago', 'u3', 'Bug Writer', 'ok', '1,240', '1.8 s', 'Accepted'], ['9 min ago', 'u2', 'Triage', 'ok', '610', '1.1 s', 'Edited'], ['22 min ago', 'u6', 'Test case generator', 'ok', '3,820', '4.4 s', 'Accepted'], ['31 min ago', 'u4', 'Explain log', 'fallback', '880', '2.9 s', 'Discarded'], ['1 h ago', 'u3', 'Duplicate check', 'ok', '0', '0.1 s', ''], ['2 h ago', 'u2', 'Release summary', 'ok', '1,050', '2.2 s', 'Accepted']].map(([t, u, f, s, tok, l, out]) => `<tr><td data-label="When" class="small">${t}</td><td data-label="Person">${who(u)}</td><td data-label="Feature">${f}</td><td data-label="Result"><span class="badge ${s === 'ok' ? 'ready' : 'at_risk'}">${s === 'ok' ? 'OK' : 'Fallback used'}</span></td><td data-label="Tokens">${tok}</td><td data-label="Time">${l}</td><td data-label="Outcome" class="small">${out || '<span class="muted">None</span>'}</td></tr>`).join('')}
    </tbody></table></div><div class="pager"><span class="grow">Showing 1 to 6 of 893</span><button class="btn sm" disabled>Previous</button><button class="btn sm">Next</button></div></section>`;
}
function scrForbidden(what) {
  return pageHead(what) + emptyBox(ic.lock, `You do not have access to ${what}`, `Your role is ${ROLES[S.role]}. Ask an Org Admin if you need access.`, `<a class="btn" href="${o('/dashboard')}">Go to dashboard</a>`);
}
function scrNotFound() {
  return `<div class="panel"><div class="state-box">${ic.compass.replace('<svg', '<svg class="big"')}<h1>Page not found</h1><p>The page you asked for does not exist, or the link is out of date.</p><div class="row" style="justify-content:center"><a class="btn primary" href="${o('/dashboard')}">Go to dashboard</a><a class="btn" href="${o('/bugs')}">Browse bugs</a></div><div class="err-code">Error 404</div></div></div>`;
}

/* ==========================================================================
   Registration. Routes keep the v1 addresses; the state names are the v1 names.
   ========================================================================== */
registerScreen({ id: 'login', route: '/login', title: 'Sign in', render: () => scrLogin(), states: ['default', 'error', 'loading'], shell: false });
registerScreen({ id: 'register', route: '/register', title: 'Create account', render: () => scrRegister(), states: ['default', 'error'], shell: false });
registerScreen({ id: 'org-setup', route: '/onboarding/org', title: 'Set up workspace', render: () => scrOrgSetup(), states: ['default', 'error'], shell: false });
registerScreen({ id: 'invite', route: '/invite/:token', title: 'Invitation', render: () => scrInvite(), states: ['default', 'error'], shell: false, sample: '/invite/x1' });
registerScreen({ id: 'dashboard', route: '/o/:org/dashboard', title: 'Dashboard', nav: 'dashboard', render: () => scrDashboard(), checkRoles: ['qa_lead', 'developer'] });
registerScreen({ id: 'projects', route: '/o/:org/projects', title: 'Projects', nav: 'projects', render: () => scrProjects() });
registerScreen({ id: 'project-overview', route: '/o/:org/projects/:key', title: 'Project', nav: 'projects', render: p => scrProject(p.key), sample: '/o/lumen/projects/WEB' });
registerScreen({ id: 'bug-list', route: '/o/:org/bugs', title: 'Bugs', nav: 'bugs', render: () => scrBugList() });
registerScreen({ id: 'bug-new', route: '/o/:org/bugs/new', title: 'Report a bug', nav: 'bugs', render: () => scrBugNew(), states: ['default', 'ai', 'loading', 'error'], checkRoles: ['qa_lead', 'developer', 'viewer'] });
registerScreen({ id: 'bug-detail', route: '/o/:org/bugs/:key', title: 'Bug', nav: 'bugs', render: p => scrBugDetail(p.key), states: ['default', 'ai', 'loading', 'error'], sample: '/o/lumen/bugs/WEB-142', checkRoles: ['qa_lead', 'developer', 'viewer'] });
registerScreen({ id: 'board', route: '/o/:org/board', title: 'Board', nav: 'board', render: () => scrBoard(), checkRoles: ['qa_lead', 'viewer'] });
registerScreen({ id: 'test-suites', route: '/o/:org/tests', title: 'Test suites', nav: 'tests', render: () => scrSuites() });
registerScreen({ id: 'test-case-editor', route: '/o/:org/tests/cases/:id', title: 'Test case', nav: 'tests', render: p => scrCaseEditor(p.id), states: ['default', 'ai', 'loading', 'error'], sample: '/o/lumen/tests/cases/TC-103' });
registerScreen({ id: 'test-runs', route: '/o/:org/runs', title: 'Test runs', nav: 'runs', render: () => scrRuns() });
registerScreen({ id: 'test-run', route: '/o/:org/runs/:id', title: 'Test run', nav: 'runs', render: p => scrRun(p.id), states: ['default', 'failed', 'loading', 'error'], sample: '/o/lumen/runs/R-31' });
registerScreen({ id: 'releases', route: '/o/:org/releases', title: 'Releases', nav: 'releases', render: () => scrReleases() });
registerScreen({ id: 'release-detail', route: '/o/:org/releases/:id', title: 'Release', nav: 'releases', render: p => scrRelease(p.id), states: ['default', 'ai', 'loading', 'error'], sample: '/o/lumen/releases/r1' });
registerScreen({ id: 'reports', route: '/o/:org/reports', title: 'Reports', nav: 'reports', render: () => scrReports() });
registerScreen({ id: 'members', route: '/o/:org/members', title: 'Members', nav: 'members', render: () => scrMembers(), states: ['default', 'invite', 'loading', 'error'], roles: ['org_admin', 'qa_lead'] });
registerScreen({ id: 'settings', route: '/o/:org/settings', title: 'Settings', nav: 'settings', render: () => scrSettings(), states: ['default', 'profile', 'loading', 'error'] });
registerScreen({ id: 'ai-usage', route: '/o/:org/ai-usage', title: 'AI usage', nav: 'ai-usage', render: () => scrAIUsage(), roles: ['org_admin', 'qa_lead'] });
registerScreen({ id: 'not-found', route: '/404', title: 'Page not found', render: () => scrNotFound(), states: ['default'], shell: true, sample: '/o/lumen/nope' });

/* Left navigation. Entries for later parts point at stub screens (screens-stubs.js) that those parts replace. */
registerNav({ id: 'dashboard', group: '', order: 10, label: 'Dashboard', icon: ic.dash, path: '/dashboard' });
registerNav({ id: 'ai', group: '', order: 20, label: 'AI home', icon: ic.spark, path: '/ai', ai: true, show: () => can('ai.writer') });
registerNav({ id: 'projects', group: '', order: 30, label: 'Projects', icon: ic.folder, path: '/projects' });
registerNav({ id: 'bugs', group: 'Bugs', order: 10, label: 'All bugs', icon: ic.bug, path: '/bugs', badge: () => BUGS.filter(b => OPEN(b.status)).length });
registerNav({ id: 'board', group: 'Bugs', order: 20, label: 'Board', icon: ic.board, path: '/board' });
registerNav({ id: 'tests', group: 'Testing', order: 10, label: 'Test suites', icon: ic.suite, path: '/tests' });
registerNav({ id: 'runs', group: 'Testing', order: 20, label: 'Test runs', icon: ic.run, path: '/runs' });
registerNav({ id: 'plans', group: 'Testing', order: 21, label: 'Test plans', icon: ic.plan, path: '/test-plans', parent: 'runs' });
registerNav({ id: 'explore', group: 'Testing', order: 22, label: 'Exploratory sessions', icon: ic.compass, path: '/exploratory', parent: 'runs' });
registerNav({ id: 'releases', group: 'Delivery', order: 10, label: 'Releases', icon: ic.release, path: '/releases' });
registerNav({ id: 'reports', group: 'Delivery', order: 20, label: 'Reports', icon: ic.report, path: '/reports' });
registerNav({ id: 'members', group: 'Workspace', order: 10, label: 'Members', icon: ic.users, path: '/members', show: () => can('member.view') });
registerNav({ id: 'ai-usage', group: 'Workspace', order: 20, label: 'AI usage', icon: ic.meter, path: '/ai-usage', show: () => can('ai.usage') });
registerNav({ id: 'guide', group: 'Workspace', order: 30, label: 'Guide', icon: ic.book, path: '/guide' });
registerNav({ id: 'settings', group: 'Workspace', order: 40, label: 'Settings', icon: ic.gear, path: '/settings', parentOnly: true });
registerNav({ id: 'settings-org', group: 'Workspace', order: 41, label: 'Organization', icon: '', path: '/settings?tab=org', parent: 'settings', show: () => can('settings.org') });
registerNav({ id: 'settings-labels', group: 'Workspace', order: 42, label: 'Labels', icon: '', path: '/settings?tab=labels', parent: 'settings', show: () => can('label.manage') });
registerNav({ id: 'settings-audit', group: 'Workspace', order: 43, label: 'Audit log', icon: '', path: '/settings?tab=audit', parent: 'settings', show: () => can('audit.read') });
registerNav({ id: 'settings-profile', group: 'Workspace', order: 44, label: 'My profile', icon: '', path: '/settings?tab=profile', parent: 'settings' });
