/* ==========================================================================
   Part 3b, the Work group of the settings shell: Workflow (SCR-36), Fields and templates (SCR-37),
   SLAs and quality rules (SCR-38). Registered under the ids of the part 3a stubs, so they replace them.
   Uses settingsPage, saveBar, setDialog, roNote and fieldErr from screens-settings.js.
   ========================================================================== */
const wkRo = () => S.state === 'readonly';
const wkDis = on => (on ? ' disabled aria-disabled="true"' : '');
const wkBar = map => saveBar(map[S.state] || '');
const roleChip = (name, locked) => `<span class="wk-role ${locked ? 'locked' : ''}">${locked ? ic.lock : ''}${name}</span>`;
const stBadgeN = k => `<span class="badge st st-${k}">${WF_NAME[k]}</span>`;
const hoursText = h => (h % 24 === 0 && h >= 48 ? `${h / 24} days` : `${h} hours`);
const wkSwitch = (id, label, hint, on, off) => `<div class="wk-sw"><label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}${wkDis(off)} aria-describedby="${id}-h"><span></span></label><div class="wk-sw-text"><label for="${id}">${label}</label><p id="${id}-h">${hint}</p></div></div>`;

/* ---- Workflow (SCR-36) ------------------------------------------------------------------------------------------ */
function wfTrans() {
  let t = TRANSITIONS.map(([f, to, roles]) => [f, to, roles.slice()]);
  if (S.state === 'warning') t = t.filter(x => x[0] !== 'wont_fix');
  if (S.state === 'unreachable') t = t.filter(x => !(x[0] === 'ready_for_retest' && x[1] === 'verified'));
  if (S.state === 'dirty') { const x = t.find(y => y[0] === 'fixed' && y[1] === 'ready_for_retest'); if (x) x[2].push('qa_engineer'); }
  return t;
}
function wfCheck(t) {
  const noExit = WF_STATUSES.filter(s => !t.some(x => x[0] === s[0])).map(s => s[0]);
  const seen = new Set(['new']); let grew = true;
  while (grew) { grew = false; t.forEach(([f, to]) => { if (seen.has(f) && !seen.has(to)) { seen.add(to); grew = true; } }); }
  return { noExit, unreachable: WF_STATUSES.filter(s => !seen.has(s[0])).map(s => s[0]) };
}
const wfNames = ks => ks.map(k => WF_NAME[k]).join(' and ');
function wfDialog(st) {
  if (st === 'reset') {
    return setDialog({ id: 'wf-reset', title: 'Reset to the default workflow?', cls: 'sheet-md', body: `<p>This puts back the nine statuses, the 16 allowed moves, who may make each move and the required fields as QA Pilot ships them.</p><div class="banner warn">${ic.alert}<div><b>What you lose.</b> 3 added moves and 2 changed required fields are removed. Bugs keep their status, because the nine default statuses are kept.</div></div><p class="small muted">The reset is written to the audit log. Nothing is deleted from any bug.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="wfx-reset-confirm">Reset to default</button>` });
  }
  if (st === 'in-use') {
    const n = WF_STATUSES.find(s => s[0] === 'wont_fix')[3];
    return setDialog({ id: 'wf-use', title: "Archive Won't fix?", cls: 'sheet-md', body: `<div class="banner error" role="alert">${ic.alert}<div><b>${n} bugs are in Won't fix.</b> A status that bugs use cannot be archived (409 <span class="mono">status_in_use</span>). Move them first.</div></div>
      <div class="field"><label for="wf-reassign">Reassign the ${n} bugs to</label><select class="select" id="wf-reassign" aria-describedby="wf-reassign-h">${WF_STATUSES.filter(s => s[0] !== 'wont_fix').map(s => `<option value="${s[0]}" ${s[0] === 'closed' ? 'selected' : ''}>${s[1]}</option>`).join('')}</select><div class="hint" id="wf-reassign-h">Each bug gets one history entry by System. A bug that cannot enter the new status because a required field is empty is listed, not moved.</div></div>
      <p class="small">Archived statuses stay readable on old bugs and in exports. You can restore the status later.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="wfx-archive-confirm">Reassign ${n} bugs and archive</button>` });
  }
  return '';
}
function workflowBody() {
  const st = S.state, ro = wkRo(), dis = wkDis(ro);
  const trans = wfTrans(), chk = wfCheck(trans);
  const has = (f, t) => trans.some(x => x[0] === f && x[1] === t);
  const problems = [];
  chk.noExit.forEach(k => problems.push(`<b>${WF_NAME[k]}</b> has no way out. Bugs in it would be stuck. Allow at least one move from ${WF_NAME[k]}, for example to Reopened.`));
  if (chk.unreachable.length) problems.push(`<b>${wfNames(chk.unreachable)}</b> can no longer be reached from New. Allow a move into ${chk.unreachable.length > 1 ? 'the first of them' : WF_NAME[chk.unreachable[0]]}.`);
  const banner = problems.length ? `<div class="banner error wk-problems" role="alert">${ic.alert}<div><b>Fix ${problems.length === 1 ? 'this' : 'these'} before saving.</b><ul>${problems.map(p => `<li>${p}</li>`).join('')}</ul></div></div>` : '';
  const sErr = st === 'save-error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>Could not save the workflow.</b> The server answered with an error. Your changes are still here. Try again, and share request id 7f3c9a12 if it keeps happening.</div></div>` : '';
  const flag = k => (chk.noExit.includes(k) ? `<span class="wk-flag">${ic.alert}No way out</span>` : chk.unreachable.includes(k) ? `<span class="wk-flag">${ic.alert}Not reachable</span>` : '');

  const statusRows = WF_STATUSES.map(([k, name, cat, n], i) => {
    const up = ro || i === 0, down = ro || i === WF_STATUSES.length - 1;
    return `<tr><td class="no-label" data-label="Order"><div class="row wk-tight"><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved ${name} up" aria-label="Move ${name} up"${wkDis(up)}>${ic.up}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved ${name} down" aria-label="Move ${name} down"${wkDis(down)}>${ic.down}</button></div></td>
      <td class="title-cell"><div class="row"><span class="badge st st-${k}">${name}</span>${flag(k)}</div></td>
      <td data-label="Category"><select class="select" aria-label="Category of ${name}"${dis}>${Object.entries(WF_CATS).map(([c, l]) => `<option value="${c}" ${c === cat ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td data-label="Bugs in it" class="num">${n}</td>
      <td class="no-label"><div class="row"><button class="btn sm" type="button" data-action="toast" data-msg="Rename ${name} and save" aria-label="Rename ${name}"${dis}>Rename</button><button class="btn sm" type="button" data-action="wfx-archive" aria-label="Archive ${name}"${dis}>Archive</button></div></td></tr>`;
  }).join('');
  const statuses = `<section class="panel"><div class="panel-head"><h2>Statuses</h2><span class="badge"><span class="dot"></span>${WF_STATUSES.length} statuses, 5 categories</span></div>
    <p class="panel-intro small">Each status sits in one of five fixed categories, so reports and SLAs keep working when you add or rename statuses. The colour comes from the status and is not changed here.</p>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Order</th><th>Status</th><th>Category</th><th>Bugs in it</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${statusRows}</tbody></table></div>
    <div class="panel-body"><button class="btn" type="button" data-action="toast" data-msg="New status added at the end of Open"${dis}>${ic.plus}Add a status</button></div></section>`;

  const head = WF_STATUSES.map(([k, name]) => `<th scope="col" class="wf-colh"><span class="wf-vert">${name}</span></th>`).join('');
  const mrows = WF_STATUSES.map(([k, name]) => `<tr class="${chk.noExit.includes(k) ? 'wk-badrow' : ''}"><th scope="row">${stBadgeN(k)}${flag(k) ? `<div>${flag(k)}</div>` : ''}</th>${WF_STATUSES.map(([t, tn]) => k === t ? `<td class="wf-same"><span class="sr-only">${name} to itself, not applicable</span><span aria-hidden="true">${ic.minus}</span></td>` : `<td class="ck"><label class="wf-cell"><input type="checkbox" ${has(k, t) ? 'checked' : ''}${dis}><span class="sr-only">${name} can move to ${tn}</span></label></td>`).join('')}</tr>`).join('');
  const mobile = WF_STATUSES.map(([k, name]) => `<details class="wf-mob-d"><summary>${stBadgeN(k)}<span class="muted small">${trans.filter(x => x[0] === k).length} moves</span>${flag(k)}</summary><fieldset class="wf-mob-f"><legend class="sr-only">From ${name}, can move to</legend>${WF_STATUSES.filter(s => s[0] !== k).map(([t, tn]) => `<label class="checkbox"><input type="checkbox" ${has(k, t) ? 'checked' : ''}${dis}>${tn}</label>`).join('')}</fieldset></details>`).join('');
  const matrix = `<section class="panel"><div class="panel-head"><h2>Allowed moves</h2></div><p class="panel-intro small">Tick a box to allow a bug to move from the status on the left to the status above. A move that is not ticked is refused with 409 <span class="mono">invalid_transition</span>.</p>
    <div class="wf-desk table-wrap"><table class="t wf-matrix"><caption class="sr-only">Allowed moves, from status in rows to status in columns</caption><thead><tr><th scope="col"><span class="sr-only">From</span><span aria-hidden="true">From</span></th>${head}</tr></thead><tbody>${mrows}</tbody></table></div>
    <div class="wf-mob panel-body">${mobile}</div></section>`;

  const flowGroups = Object.entries(WF_CATS).map(([c, cl]) => {
    const rows = WF_STATUSES.filter(s => s[2] === c).map(([k]) => { const to = trans.filter(x => x[0] === k).map(x => x[1]); return `<li class="wf-flow-row"><div class="wf-flow-from">${stBadgeN(k)}</div><span class="wf-flow-arrow" aria-hidden="true">${ic.chevr}</span><div class="wf-flow-to"><span class="sr-only">${WF_NAME[k]} can move to</span>${to.length ? to.map(stBadgeN).join('') : `<span class="wk-flag">${ic.alert}No way out</span>`}</div></li>`; }).join('');
    return `<div class="wf-flow-cat"><h3>${cl}</h3><ul class="wf-flow">${rows}</ul></div>`;
  }).join('');
  const flow = `<section class="panel"><div class="panel-head"><h2>Flow view</h2></div><p class="panel-intro small">The same moves as a map: each status and where it can go next. New is where every bug starts.</p><div class="panel-body wf-flow-wrap">${flowGroups}</div></section>`;

  const wrows = trans.map(([f, t, roles]) => {
    const changed = st === 'dirty' && f === 'fixed' && t === 'ready_for_retest';
    return `<tr><td class="title-cell"><div class="row">${stBadgeN(f)}<span class="muted" aria-hidden="true">${ic.chevr}</span><span class="sr-only">to</span>${stBadgeN(t)}${changed ? '<span class="badge st-in_progress">Changed</span>' : ''}</div></td>
      <td data-label="Always">${roleChip('Org Admin', true)}${roleChip('QA Lead', true)}</td>
      ${WF_ROLE_COLS.map(([r, rl]) => `<td data-label="${rl}"><label class="checkbox"><input type="checkbox" ${roles.includes(r) ? 'checked' : ''}${dis}><span class="sr-only">${rl} may move ${WF_NAME[f]} to ${WF_NAME[t]}</span><span aria-hidden="true">${rl}</span></label></td>`).join('')}</tr>`;
  }).join('');
  const who = `<section class="panel"><div class="panel-head"><h2>Who may move what</h2></div><p class="panel-intro small">Org Admin and QA Lead can make every allowed move. Choose which other roles may make each one. A Developer may only move bugs assigned to them. A move by a role not on the list is refused with 403 <span class="mono">forbidden</span>. The Viewer role never moves bugs.</p>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Move</th><th>Always</th>${WF_ROLE_COLS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${wrows}</tbody></table></div></section>`;

  const rrows = WF_STATUSES.map(([k, name]) => `<tr><td class="title-cell">${stBadgeN(k)}</td>${WF_REQ_FIELDS.map(f => `<td data-label="${f}"><label class="checkbox"><input type="checkbox" ${(WF_REQUIRED[k] || []).includes(f) ? 'checked' : ''}${dis}><span class="sr-only">${f} is required to enter ${name}</span><span aria-hidden="true">${f}</span></label></td>`).join('')}</tr>`).join('');
  const req = `<section class="panel"><div class="panel-head"><h2>Required fields per status</h2></div><p class="panel-intro small">A bug cannot move into a status until its required fields are filled. The board and the bug page say so before the move. A move without them is refused with 422 <span class="mono">required_field_missing</span> and the field names.</p>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Moving into</th>${WF_REQ_FIELDS.map(f => `<th>${f}</th>`).join('')}</tr></thead><tbody>${rrows}</tbody></table></div></section>`;

  const def = `<section class="panel"><div class="panel-body wk-default"><div class="grow"><div class="row"><b>Default workflow</b><span class="set-lock">${ic.lock}Cannot be deleted</span></div><p class="small muted">QA Pilot always keeps the default workflow so every workspace has one that works. You can change it, and put it back at any time. Every existing bug keeps its status.</p></div><a class="btn" href="${o('/settings/workflow?state=reset')}" ${ro ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>${ic.refresh}Reset to default</a></div></section>`;
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false">${ro ? roNote('You can see how bugs move. Your role cannot change the workflow.') : ''}${banner}${sErr}${statuses}${matrix}${flow}${who}${req}${def}${wkBar({ dirty: 'dirty', warning: 'error', unreachable: 'error', saving: 'saving', saved: 'saved', 'save-error': 'error' })}</form>${wfDialog(st)}`;
}
SET_BODIES.workflow = workflowBody;
registerScreen({ id: 'settings-workflow', route: '/o/:org/settings/workflow', title: 'Workflow', nav: 'settings', roles: R_OAQL,
  states: ['default', 'dirty', 'warning', 'unreachable', 'in-use', 'reset', 'saving', 'saved', 'save-error', 'readonly', 'loading', 'error', 'denied'],
  sample: '/o/lumen/settings/workflow', checkRoles: ['qa_lead'],
  render: () => settingsPage('workflow', { body: workflowBody, skeleton: 'table', actions: wkRo() ? '' : `<a class="btn" href="${o('/settings/workflow?state=reset')}">${ic.refresh}Reset to default</a>` }) });

/* ---- Fields and templates (SCR-37) ---------------------------------------------------------------------------------- */
const FLD_TAB_OF = { default: 'fields', empty: 'fields', limit: 'fields', 'field-new': 'fields', 'field-select': 'fields', 'field-edit': 'fields', 'field-invalid': 'fields', 'field-archive': 'fields', templates: 'templates', 'templates-empty': 'templates', 'template-new': 'templates', 'template-edit': 'templates', scales: 'scales', 'scale-contrast': 'scales', 'scale-saved': 'scales', labels: 'labels' };
const FLD_TABS = [['fields', 'Custom fields', 'default'], ['templates', 'Templates', 'templates'], ['scales', 'Severity and priority', 'scales'], ['labels', 'Labels', 'labels']];
const flTab = () => FLD_TAB_OF[S.state] || 'fields';
function flTabs() {
  const cur = flTab();
  return `<nav class="tabs set-subtabs fl-tabs" aria-label="Fields and templates sections">${FLD_TABS.map(([k, l, s]) => `<a class="tab" href="${o('/settings/fields' + (s === 'default' ? '' : '?state=' + s))}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
    <div class="fl-tabsel field"><label for="fl-tabsel">Section</label><select class="select" id="fl-tabsel">${FLD_TABS.map(([k, l, s]) => `<option value="${s}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
}
const vis = v => ['form', 'list', 'filter'].map(k => `<span class="label-chip ${v.includes(k) ? '' : 'wk-off'}">${{ form: 'Form', list: 'List', filter: 'Filter' }[k]}${v.includes(k) ? '' : ' off'}</span>`).join(' ');
function fieldTable(entity, title, list, dis, limitHit) {
  const rows = list.map(([id, , name, type, opts, req, v, scope, n], i) => `<tr><td class="no-label"><div class="row wk-tight"><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved ${esc(name)} up" aria-label="Move ${esc(name)} up"${wkDis(wkRo() || i === 0)}>${ic.up}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved ${esc(name)} down" aria-label="Move ${esc(name)} down"${wkDis(wkRo() || i === list.length - 1)}>${ic.down}</button></div></td>
    <td class="title-cell"><b>${esc(name)}</b><span class="small muted">${scope}</span></td>
    <td data-label="Type">${FLD_TYPES[type]}${opts.length ? `<div class="small muted">${opts.join(', ')}</div>` : ''}</td>
    <td data-label="Required">${req ? '<span class="badge"><span class="dot"></span>Required</span>' : '<span class="muted">Optional</span>'}</td>
    <td data-label="Shown on">${vis(v)}</td><td data-label="Records using it" class="num">${n}</td>
    <td class="no-label"><div class="row"><a class="btn sm" href="${o('/settings/fields?state=' + (type === 'select' ? 'field-edit' : 'field-edit'))}" aria-label="Edit ${esc(name)}" ${wkRo() ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>Edit</a><a class="btn sm" href="${o('/settings/fields?state=field-archive')}" aria-label="Archive ${esc(name)}" ${wkRo() ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>Archive</a></div></td></tr>`).join('');
  return `<section class="panel"><div class="panel-head"><h2>${title}</h2><span class="badge ${limitHit ? 'blocked' : ''}">${limitHit ? FLD_LIMIT : list.length} of ${FLD_LIMIT} used</span><a class="btn sm primary" href="${o('/settings/fields?state=field-new')}" ${wkRo() || limitHit ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>${ic.plus}New field</a></div>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Order</th><th>Name</th><th>Type</th><th>Required</th><th>Shown on</th><th>Records using it</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function fieldsTabBody() {
  const st = S.state;
  if (st === 'empty') return emptyBox(ic.tag, 'No custom fields yet', 'Add fields your team needs on bugs and test cases, such as customer tier or affected build. Up to 20 for each.', `<a class="btn primary" href="${o('/settings/fields?state=field-new')}">${ic.plus}New field</a>`);
  const limit = st === 'limit';
  const bugs = FLD_LIST.filter(f => f[1] === 'bug'), tcs = FLD_LIST.filter(f => f[1] === 'test_case');
  const full = limit ? bugs.concat(Array.from({ length: FLD_LIMIT - bugs.length }, (_, i) => ['fx' + i, 'bug', 'Extra field ' + (i + 1), 'text', [], false, ['form'], 'Whole workspace', i])) : bugs;
  const lim = limit ? `<div class="banner warn">${ic.alert}<div><b>Bug fields are at the limit of ${FLD_LIMIT}.</b> Archive a field you no longer use to add another. Archived fields keep their stored values.</div></div>` : '';
  const arch = `<section class="panel"><div class="panel-head"><h2>Archived</h2><span class="badge">${FLD_ARCHIVED.length}</span></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Name</th><th>Kept values</th><th>Archived</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${FLD_ARCHIVED.map(([id, , n, t, c, w]) => `<tr><td class="title-cell"><b>${n}</b><span class="small muted">${FLD_TYPES[t]} on bugs</span></td><td data-label="Kept values" class="num">${c}</td><td data-label="Archived">${w}</td><td class="no-label"><button class="btn sm" type="button" data-action="toast" data-msg="${n} restored"${wkDis(wkRo())} aria-label="Restore ${n}">Restore</button></td></tr>`).join('')}</tbody></table></div></section>`;
  return `${lim}${fieldTable('bug', 'Bug fields', full, wkRo(), limit)}${fieldTable('test_case', 'Test case fields', tcs, wkRo(), false)}${arch}<p class="hint">A field can be limited to one project. Values are checked by type (422 <span class="mono">custom_field_invalid</span>), and a user field only accepts an active member.</p>`;
}
function tplBody() {
  const st = S.state, dis = wkDis(wkRo());
  if (st === 'templates-empty') return emptyBox(ic.file, 'No templates yet', 'A template pre fills the New bug or New test case form with a title pattern, description, steps and defaults. The AI Bug Writer uses the headings as its target structure.', `<a class="btn primary" href="${o('/settings/fields?state=template-new')}">${ic.plus}New template</a>`);
  const group = (entity, title) => `<section class="panel"><div class="panel-head"><h2>${title}</h2><a class="btn sm primary" href="${o('/settings/fields?state=template-new')}" ${wkRo() ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>${ic.plus}New template</a></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Name</th><th>Applies to</th><th>Used</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${TPL_LIST.filter(t => t[1] === entity).map(t => `<tr><td class="title-cell"><div class="row"><b>${t[2]}</b>${t[4] ? '<span class="badge ready"><span class="dot"></span>Default</span>' : ''}</div><span class="small muted">${esc(t[5])}</span></td><td data-label="Applies to">${t[3]}</td><td data-label="Used" class="num">${t[10]} times</td><td class="no-label"><div class="row"><a class="btn sm" href="${o('/settings/fields?state=template-edit')}" aria-label="Edit ${t[2]}" ${wkRo() ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>Edit</a><button class="btn sm" type="button" data-action="toast" data-msg="${t[2]} is now the default"${wkDis(wkRo() || t[4])} aria-label="Make default: ${t[2]}">Make default</button></div></td></tr>`).join('')}</tbody></table></div></section>`;
  return `${group('bug', 'Bug templates')}${group('test_case', 'Test case templates')}<p class="hint">One default template for each kind and project. Picking a template on New bug or New test case pre fills the form.</p>`;
}
function tplDialog() {
  const edit = S.state === 'template-edit', t = TPL_LIST[0];
  const title = edit ? t[5] : '[Area] Short summary';
  const desc = edit ? t[6] : 'What happened:\nWhat you expected:';
  const steps = edit ? t[7] : ['Open the page', 'Do the action'];
  const body = `<div class="tpl-grid"><div class="stack">
    <div class="field"><label for="tp-name">Template name</label><input class="input" id="tp-name" value="${edit ? t[2] : ''}" placeholder="For example Payment issue"></div>
    <div class="grid g2"><div class="field"><label for="tp-kind">Applies to</label><select class="select" id="tp-kind"><option>Bugs</option><option>Test cases</option></select></div><div class="field"><label for="tp-proj">Project</label><select class="select" id="tp-proj"><option>Whole workspace</option>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select></div></div>
    <div class="field"><label for="tp-title">Title pattern</label><input class="input" id="tp-title" value="${esc(title)}"></div>
    <div class="field"><label for="tp-desc">Description headings</label><textarea class="textarea" id="tp-desc" rows="4">${esc(desc)}</textarea></div>
    <fieldset class="tpl-steps"><legend>Steps</legend>${steps.map((s, i) => `<div class="row"><label class="sr-only" for="tp-s${i}">Step ${i + 1}</label><input class="input" id="tp-s${i}" value="${esc(s)}"><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Step removed" aria-label="Remove step ${i + 1}">${ic.trash}</button></div>`).join('')}<button class="btn sm" type="button" data-action="toast" data-msg="Step added">${ic.plus}Add a step</button></fieldset>
    <div class="grid g2"><div class="field"><label for="tp-sev">Default severity</label><select class="select" id="tp-sev">${SEVS.map(([k, l]) => `<option value="${k}" ${edit && k === t[8] ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><span class="label">Labels</span><div class="row">${(edit ? t[9] : []).map(l => `<span class="label-chip">${LABELS[l]}</span>`).join('') || '<span class="muted small">None</span>'}</div></div></div>
    <label class="checkbox"><input type="checkbox" ${edit && t[4] ? 'checked' : ''}>Make this the default for bugs in the whole workspace</label></div>
    <aside class="tpl-prev" aria-labelledby="tp-prev-h"><h3 id="tp-prev-h">Preview of the New bug form</h3><div class="tpl-prev-card"><div class="small muted">Title</div><div class="tpl-prev-title">${esc(title)}</div><div class="small muted">Description</div><pre>${esc(desc)}</pre><div class="small muted">Steps to reproduce</div><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><div class="row">${sevBadge(edit ? t[8] : 'medium')}${(edit ? t[9] : []).map(l => `<span class="label-chip">${LABELS[l]}</span>`).join('')}</div></div><p class="hint">The AI Bug Writer receives these headings as the structure it fills in. It still only suggests; you accept.</p></aside></div>`;
  return setDialog({ id: 'tpl', title: edit ? 'Edit template' : 'New template', cls: 'wide', body, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="set-close">Save template</button>` });
}
function fieldDialog() {
  const st = S.state, edit = st === 'field-edit', isSel = st === 'field-select' || st === 'field-invalid' || edit, inv = st === 'field-invalid';
  const f = FLD_LIST[0], opts = edit || isSel ? f[4].concat(inv ? [''] : []) : [];
  const optRows = opts.map((x, i) => `<div class="row fl-opt${inv && x === '' ? ' invalid' : ''}"><label class="sr-only" for="fo-${i}">Option ${i + 1}</label><input class="input" id="fo-${i}" value="${esc(x)}" ${inv && x === '' ? 'aria-invalid="true" aria-describedby="fo-e"' : ''}><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved option up" aria-label="Move option ${i + 1} up">${ic.up}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Moved option down" aria-label="Move option ${i + 1} down">${ic.down}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="Option removed" aria-label="Remove option ${i + 1}">${ic.trash}</button></div>`).join('');
  const body = `${edit ? `<div class="banner info">${ic.info}<div><b>${f[8]} bugs use Customer tier.</b> The type cannot change while records use it (422 <span class="mono">custom_field_invalid</span>). An option that records use cannot be removed until they are reassigned.</div></div>` : ''}
    <fieldset class="fl-entity"><legend>Applies to</legend><label class="checkbox"><input type="radio" name="fe" checked>Bugs</label><label class="checkbox"><input type="radio" name="fe">Test cases</label></fieldset>
    <div class="field ${inv ? 'invalid' : ''}"><label for="fd-name">Field name</label><input class="input" id="fd-name" value="${edit || isSel ? 'Customer tier' : ''}" placeholder="For example Customer tier" ${inv ? 'aria-invalid="true" aria-describedby="fd-name-e"' : ''}>${inv ? fieldErr('fd-name-e', 'A bug field named Customer tier already exists. Choose a different name.') : ''}</div>
    <div class="field"><label for="fd-type">Type</label><select class="select" id="fd-type"${edit ? ' disabled aria-disabled="true" aria-describedby="fd-type-h"' : ''}>${Object.entries(FLD_TYPES).map(([k, l]) => `<option value="${k}" ${(isSel ? 'select' : 'text') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${edit ? '<div class="hint" id="fd-type-h">Locked while records use the field.</div>' : ''}</div>
    ${isSel ? `<fieldset class="fl-opts"><legend>Options, shown in this order</legend>${optRows}${inv ? fieldErr('fo-e', 'Option 4 is empty. Fill it in or remove it.') : ''}<button class="btn sm" type="button" data-action="toast" data-msg="Option added">${ic.plus}Add an option</button><p class="hint">Each option must be different. A person picks one.</p></fieldset>` : ''}
    <label class="checkbox"><input type="checkbox" ${edit ? '' : ''}>Required when a bug is created</label>
    <fieldset class="fl-vis"><legend>Show it on</legend><label class="checkbox"><input type="checkbox" checked>The form</label><label class="checkbox"><input type="checkbox" checked>List columns</label><label class="checkbox"><input type="checkbox" checked>Filters</label></fieldset>
    <div class="field"><label for="fd-scope">Where it applies</label><select class="select" id="fd-scope"><option>Whole workspace</option>${PROJECTS.map(p => `<option>${p.name} only</option>`).join('')}</select></div>`;
  return setDialog({ id: 'fld', title: edit ? 'Edit Customer tier' : 'New custom field', cls: 'sheet-md', body, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="set-close">${edit ? 'Save field' : 'Create field'}</button>` });
}
function archiveFieldDialog() {
  return setDialog({ id: 'fld-arch', title: 'Archive Customer tier?', cls: 'sheet-md', body: `<div class="banner warn">${ic.alert}<div><b>142 bugs have a value in this field.</b></div></div><ul class="set-list"><li>Every stored value is kept and still appears in exports and the audit log.</li><li>The field leaves forms, list columns and filters.</li><li>You can restore it later and the values come back.</li></ul>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="set-close">Archive field</button>` });
}
function scalesBody() {
  const st = S.state, dis = wkDis(wkRo()), bad = st === 'scale-contrast';
  const toneOf = t => SCALE_TONES.find(x => x[0] === t);
  const rows = SCALE_SEV.map(([k, l, tone], i) => {
    const isBad = bad && k === 'medium';
    const cls = toneOf(isBad ? 'amber' : tone)[2];
    return `<tr><td data-label="Level" class="title-cell"><b>Level ${i + 1}</b><span class="small muted">${i === 0 ? 'Highest risk' : i === 3 ? 'Lowest risk' : 'Fixed position'}</span></td>
      <td data-label="Label"><div class="field ${isBad ? 'invalid' : ''}"><label class="sr-only" for="sv-${k}">Label for level ${i + 1}</label><input class="input" id="sv-${k}" value="${l}" ${dis} ${isBad ? 'aria-invalid="true" aria-describedby="sv-e"' : ''}></div></td>
      <td data-label="Colour"><label class="sr-only" for="sc-${k}">Colour for ${l}</label><select class="select" id="sc-${k}"${dis}>${SCALE_TONES.map(([t, n]) => `<option value="${t}" ${!isBad && t === tone ? 'selected' : ''}>${n}</option>`).join('')}${isBad ? '<option selected>Lime</option>' : ''}</select></td>
      <td data-label="Preview"><span class="badge ${cls}"><span class="dot"></span>${l}</span>${isBad ? '' : `<div class="small wk-pass">${ic.check}Passes contrast</div>`}</td>
      <td class="no-label"><div class="row wk-tight"><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="${l} swapped up" aria-label="Move ${l} label up"${wkDis(wkRo() || i === 0)}>${ic.up}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="${l} swapped down" aria-label="Move ${l} label down"${wkDis(wkRo() || i === 3)}>${ic.down}</button></div></td></tr>`;
  }).join('');
  const err = bad ? `<div class="banner error" role="alert" id="sv-e">${ic.alert}<div><b>Medium was not saved.</b> Lime reaches 2.6 to 1 on its background and a label needs 4.5 to 1 (422 <span class="mono">scale_contrast_failed</span>). Choose Red, Orange, Amber, Green or Blue.</div></div>` : '';
  const ok = st === 'scale-saved' ? `<div class="banner ok" role="status">${ic.check}<div><b>Scales saved.</b> Reports, the board and the AI mapping use the new labels. SLAs follow the level, not the label.</div></div>` : '';
  const pri = SCALE_PRI.map(([k, code, l], i) => `<tr><td data-label="Level" class="title-cell"><b>${code}</b><span class="small muted">${i === 0 ? 'Do first' : 'Fixed position'}</span></td><td data-label="Label"><label class="sr-only" for="pr-${k}">Label for ${code}</label><input class="input" id="pr-${k}" value="${l}"${dis}></td><td data-label="Preview"><span class="pri ${k}">${code}</span> <span>${l}</span></td><td class="no-label"><div class="row wk-tight"><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="${l} swapped up" aria-label="Move ${l} priority label up"${wkDis(wkRo() || i === 0)}>${ic.up}</button><button class="btn ghost icon-btn" type="button" data-action="toast" data-msg="${l} swapped down" aria-label="Move ${l} priority label down"${wkDis(wkRo() || i === 3)}>${ic.down}</button></div></td></tr>`).join('');
  const bar = { 'scale-contrast': 'error', 'scale-saved': 'saved' };
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false">${ok}${err}
    <section class="panel"><div class="panel-head"><h2>Severity</h2></div><p class="panel-intro small">There are always four levels, in this order, because SLAs, reports and the AI mapping depend on them. You may rename a level and pick a colour from the palette. The label always shows next to the colour.</p><div class="table-wrap"><table class="t stackable"><thead><tr><th>Level</th><th>Label</th><th>Colour</th><th>Preview</th><th><span class="sr-only">Reorder</span></th></tr></thead><tbody>${rows}</tbody></table></div></section>
    <section class="panel"><div class="panel-head"><h2>Priority</h2></div><p class="panel-intro small">Four fixed levels. Colours are fixed too: P1 uses the Critical colours so it stands out. The code and the label both show.</p><div class="table-wrap"><table class="t stackable"><thead><tr><th>Level</th><th>Label</th><th>Preview</th><th><span class="sr-only">Reorder</span></th></tr></thead><tbody>${pri}</tbody></table></div></section>
    ${saveBar(bar[st] || '')}</form>`;
}
function labelsBody() {
  const dis = wkDis(wkRo());
  const rows = Object.entries(LABELS).map(([k, l]) => `<tr><td class="title-cell"><span class="label-chip">${l}</span></td><td data-label="Bugs using it" class="num">${LABEL_USE[k]}</td><td class="no-label"><div class="row"><button class="btn sm" type="button" data-action="toast" data-msg="Rename ${l} and save" aria-label="Rename ${l}"${dis}>Rename</button><button class="btn sm danger" type="button" data-action="toast" data-msg="${l} removed from ${LABEL_USE[k]} bugs" aria-label="Delete ${l}"${dis}>Delete</button></div></td></tr>`).join('');
  return `<section class="panel"><div class="panel-head"><h2>Labels</h2></div><div class="panel-body"><div class="set-inline"><div class="field"><label for="lb-new">New label</label><input class="input" id="lb-new" placeholder="For example Accessibility"${dis}></div><button class="btn primary" type="button" data-action="toast" data-msg="Label added"${dis}>${ic.plus}Add label</button></div></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Label</th><th>Bugs using it</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function fieldsBody() {
  const st = S.state, tab = flTab();
  let main;
  if (tab === 'templates') main = tplBody(); else if (tab === 'scales') main = scalesBody(); else if (tab === 'labels') main = labelsBody(); else main = fieldsTabBody();
  const bar = { dirty: 'dirty', saving: 'saving', saved: 'saved', error: '' }[st];
  const form = tab === 'fields' && ['dirty', 'saving', 'saved'].includes(st) ? saveBar(bar) : '';
  let dlg = '';
  if (['field-new', 'field-select', 'field-edit', 'field-invalid'].includes(st)) dlg = fieldDialog();
  else if (st === 'field-archive') dlg = archiveFieldDialog();
  else if (st === 'template-new' || st === 'template-edit') dlg = tplDialog();
  const ro = wkRo() ? roNote('You can see the fields, templates and scales. Your role cannot change them.') : '';
  return `${ro}<div class="set-cards">${main}${form}</div>${dlg}`;
}
SET_BODIES.fields = fieldsBody;
registerScreen({ id: 'settings-fields', route: '/o/:org/settings/fields', title: 'Fields and templates', nav: 'settings', roles: R_OAQL,
  states: ['default', 'dirty', 'saving', 'saved', 'empty', 'limit', 'field-new', 'field-select', 'field-edit', 'field-invalid', 'field-archive', 'templates', 'templates-empty', 'template-new', 'template-edit', 'scales', 'scale-contrast', 'scale-saved', 'labels', 'readonly', 'loading', 'error', 'denied'],
  sample: '/o/lumen/settings/fields', checkRoles: ['qa_lead'],
  render: () => settingsPage('fields', { tabs: flTabs(), body: fieldsBody, skeleton: 'table' }) });

/* ---- SLAs and quality rules (SCR-38) ----------------------------------------------------------------------------------- */
function qThresholds() {
  const g = id => { const el = document.getElementById(id); return el ? Number(el.value) : NaN; };
  const d = QR_DEFAULTS;
  const v = (id, def) => { const x = g(id); return Number.isFinite(x) ? x : def; };
  return { crit: v('q-crit', d.crit), pass_block: v('q-pb', d.pass_block), high: v('q-high', d.high), pass_risk: v('q-pr', d.pass_risk), prog: (document.getElementById('q-prog') || { checked: true }).checked };
}
function qState(th, d) {
  const [, crit, high, rate, prog] = d;
  const block = [];
  if (crit >= th.crit) block.push(`${crit} open Critical bug${crit === 1 ? '' : 's'}`);
  if (rate < th.pass_block) block.push(`Pass rate ${rate}% is below ${th.pass_block}%`);
  if (block.length) return ['blocked', block];
  const risk = [];
  if (high >= th.high) risk.push(`${high} open High bug${high === 1 ? '' : 's'}`);
  if (rate < th.pass_risk) risk.push(`Pass rate ${rate}% is below ${th.pass_risk}%`);
  if (th.prog && prog) risk.push(`${prog} run still in progress`);
  if (risk.length) return ['at_risk', risk];
  return ['ready', [`No limit reached, pass rate ${rate}%`]];
}
function qPrevHtml(th, day) {
  const d = QR_DAYS[day], [s, why] = qState(th, d);
  const strip = QR_DAYS.map((x, i) => `<li ${i === day ? 'aria-current="true"' : ''}><span class="q-day">${x[0]}</span>${readyBadge(qState(th, x)[0])}</li>`).join('');
  return `<div class="q-card ${s}"><div class="row between"><div><div class="small muted">WEB 2.4.0, ${d[0]}</div><div class="q-sample">${d[1]} open Critical, ${d[2]} open High, ${d[3]}% pass rate</div></div>${readyBadge(s)}</div><ul class="set-list q-why">${why.map(w => `<li>${w}</li>`).join('')}</ul></div><ol class="q-strip" aria-label="The same release over five days">${strip}</ol>`;
}
function qualityBody() {
  const st = S.state, ro = wkRo(), dis = wkDis(ro), bad = st === 'sla-invalid';
  const d = QR_DEFAULTS;
  const breaches = hrs => SEVS.reduce((n, [k]) => n + BUGS.filter(b => b.sev === k && NOT_FIXED(b.status) && createdHoursAgo(b) > hrs[k]).length, 0);
  const total = breaches(QR_SLA);
  const slaRows = SEVS.map(([k, l]) => {
    const err = bad && (k === 'critical' || k === 'high');
    const val = bad ? (k === 'critical' ? 0 : k === 'high' ? 2500 : QR_SLA[k]) : QR_SLA[k];
    const n = BUGS.filter(b => b.sev === k && NOT_FIXED(b.status) && createdHoursAgo(b) > QR_SLA[k]).length;
    return `<tr><td class="title-cell">${sevBadge(k)}</td><td data-label="Hours to fix"><div class="field ${err ? 'invalid' : ''}"><label class="sr-only" for="sla-${k}">Hours to fix ${l}</label><input class="input num" type="number" id="sla-${k}" value="${val}" min="1" max="2000" inputmode="numeric"${dis} ${err ? `aria-invalid="true" aria-describedby="sla-${k}-e"` : `aria-describedby="sla-${k}-h"`}>${err ? fieldErr(`sla-${k}-e`, 'Enter a whole number from 1 to 2,000 hours.') : `<div class="hint" id="sla-${k}-h">${hoursText(QR_SLA[k])}</div>`}</div></td><td data-label="Open past the time" class="num">${n}</td></tr>`;
  }).join('');
  const sla = `<section class="panel"><div class="panel-head"><h2>Time to fix</h2><span class="badge ${total ? 'blocked' : 'ready'}"><span class="dot"></span>${total} past their time now</span></div>
    <p class="panel-intro small">Hours from when a bug is created until it is Fixed. Won't fix stops the clock and Reopened restarts it from creation. Changing a value recalculates the flags that show on the dashboard, lists and bug pages. History is not rewritten.</p>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Severity</th><th>Hours to fix</th><th>Open past the time</th></tr></thead><tbody>${slaRows}</tbody></table></div></section>`;
  const num = (id, label, val, unit, hint) => `<div class="field"><label for="${id}">${label}</label><div class="q-unit"><input class="input num" type="number" id="${id}" data-qprev value="${val}" min="0" max="${unit === '%' ? 100 : 99}" inputmode="numeric" aria-describedby="${id}-h"${dis}><span class="muted">${unit}</span></div><div class="hint" id="${id}-h">${hint}</div></div>`;
  const th = { ...d, prog: true };
  const readiness = `<section class="panel"><div class="panel-head"><h2>Release readiness</h2></div>
    <p class="panel-intro small">What makes a release Ready, At risk or Blocked. The defaults are the rules QA Pilot shipped with. The release page and the written report use these values.</p>
    <div class="panel-body q-grid"><div class="stack"><h3>Blocked when any of these is true</h3>${num('q-crit', 'Open Critical bugs, at least', d.crit, 'bugs', 'One open Critical bug blocks by default.')}${num('q-pb', 'Pass rate is below', d.pass_block, '%', 'Of the runs linked to the release.')}
      <h3>At risk when any of these is true</h3>${num('q-high', 'Open High bugs, at least', d.high, 'bugs', 'Checked only when the release is not Blocked.')}${num('q-pr', 'Pass rate is below', d.pass_risk, '%', 'Between this and the Blocked limit.')}
      <label class="checkbox"><input type="checkbox" id="q-prog" data-qprev checked${dis}>A run still in progress counts as At risk</label><label class="checkbox"><input type="checkbox" checked${dis}>A release with no linked runs counts as At risk</label></div>
      <div class="q-live"><h3 id="q-live-h">Live preview</h3><div class="field"><label for="q-day">Sample day</label><input type="range" id="q-day" data-qprev min="0" max="4" value="0" aria-valuetext="Mon"><div class="hint">Move through five days of a sample release and see its state change.</div></div><div id="q-prev" aria-live="polite">${qPrevHtml(th, 0)}</div></div></div></section>`;
  const reopenRows = QR_REOPEN.map(([id, name, on, key]) => `<tr><td class="title-cell"><b>${name}</b><span class="small muted mono">${key}</span></td><td data-label="Auto reopen"><div class="wk-sw"><label class="switch"><input type="checkbox" id="ar-${id}" ${on ? 'checked' : ''}${dis} aria-describedby="ar-${id}-h"><span></span></label><div class="wk-sw-text"><label for="ar-${id}">${on ? 'On' : 'Off'}<span class="sr-only"> for ${name}</span></label></div></div></td><td data-label="Last fired" id="ar-${id}-h">${on ? (id === 'p1' ? '2 days ago, WEB-137' : 'Never') : 'Off by default'}</td></tr>`).join('');
  const reopen = `<section class="panel"><div class="panel-head"><h2>Reopen automatically</h2></div>
    <p class="panel-intro small">Reopen a bug that is Resolved when a test linked to it fails in a completed run. Off by default for every project.</p>
    <div class="table-wrap"><table class="t stackable"><thead><tr><th>Project</th><th>Rule</th><th>Last fired</th></tr></thead><tbody>${reopenRows}</tbody></table></div>
    <div class="panel-body"><div class="banner info">${ic.info}<div><b>What happens when the rule fires.</b><ol class="set-list wk-ol"><li>The bug moves to Reopened by an allowed move, even when no person is involved.</li><li>A comment records the failed result with a link to the run.</li><li>The activity shows "reopened automatically" and the actor is System.</li><li>The assignee and the reporter get a notification, if they have that kind switched on.</li><li>The audit log records it with source System.</li></ol></div></div></div></section>`;
  const bar = { dirty: 'dirty', 'sla-invalid': 'error', saving: 'saving', saved: 'saved' };
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false">${ro ? roNote('You can see the rules. Your role cannot change them.') : ''}${sla}${readiness}${reopen}${wkBar(bar)}</form>`;
}
SET_BODIES.quality = qualityBody;
registerScreen({ id: 'settings-quality', route: '/o/:org/settings/quality', title: 'SLAs and quality rules', nav: 'settings', roles: R_OAQL,
  states: ['default', 'dirty', 'sla-invalid', 'saving', 'saved', 'readonly', 'loading', 'error', 'denied'],
  sample: '/o/lumen/settings/quality', checkRoles: ['qa_lead'],
  render: () => settingsPage('quality', { body: qualityBody, skeleton: 'grid' }) });

/* ---- Actions and live behaviour ---------------------------------------------------------------------------------------------- */
registerActions((el, e) => ({
  'wfx-archive': () => setState('in-use'),
  'wfx-archive-confirm': () => { toast("Won't fix archived. 17 bugs reassigned."); setState('saved'); },
  'wfx-reset-confirm': () => { toast('Workflow reset to the default'); setState('saved'); },
}));
function qualityLive() {
  const prev = document.getElementById('q-prev'); if (!prev) return;
  const day = Number((document.getElementById('q-day') || { value: 0 }).value);
  prev.innerHTML = qPrevHtml(qThresholds(), day);
  const r = document.getElementById('q-day'); if (r) r.setAttribute('aria-valuetext', QR_DAYS[day][0]);
}
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-qprev]')) qualityLive(); });
document.addEventListener('change', e => { if (e.target.id === 'fl-tabsel') setState(e.target.value); });
