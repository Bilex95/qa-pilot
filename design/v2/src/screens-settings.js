/* ==========================================================================
   Settings shell (SCR-26), General (SCR-27), Email (SCR-28), Data (SCR-29), Import wizard (SCR-30),
   Audit log (SCR-34), Plan and usage (SCR-35), stubs for the Work, Connections and Personal areas,
   and the mount of the part 2 AI settings screen inside the shell. Part 3a.
   Members, roles, security and the two factor screens are in screens-members.js.
   ========================================================================== */
const setArea = id => SET_AREAS.find(a => a.id === id);
const setAllowed = id => setArea(id).roles.includes(S.role);
const setReadOnly = id => (setArea(id).ro || []).includes(S.role);
const setCanImport = () => S.role === 'org_admin' || S.role === 'qa_lead';
const SET_BODIES = {};
const SET_STATES = ['default', 'loading', 'error', 'denied'];

/* Left list: four groups, only the areas the role may use. A QA Lead has no General, so the import entry shows for them. */
function setNavList(cur) {
  const groups = SET_GROUPS.map((g, gi) => {
    const items = SET_AREAS.filter(a => a.group === g && setAllowed(a.id));
    if (!items.length) return '';
    return `<div role="group" aria-labelledby="set-g${gi}"><div class="set-group-h" id="set-g${gi}">${g}</div><ul>${items.map(a => `<li><a href="${o(a.path)}" ${a.id === cur ? 'aria-current="page"' : ''}><span>${a.label}</span>${(a.ro || []).includes(S.role) ? '<span class="set-ro">Read only</span>' : ''}${ic.chevr}</a></li>`).join('')}</ul></div>`;
  }).join('');
  return `<nav class="set-nav" aria-label="Settings areas">${groups}</nav>`;
}
function setShell(cur, detailHtml, index) {
  return `<div class="set-shell ${index ? 'set-index' : ''}"><div class="set-nav-col">${setNavList(cur)}</div><div class="set-detail">${detailHtml}</div></div>`;
}
const setWho = a => a.roles.includes('qa_lead') ? 'Ask Lukas Weber (QA Lead) or Amara Okafor (Org Admin).' : 'Ask Amara Okafor, an Org Admin.';
function setDenied(a) {
  return emptyBox(ic.lock, `You do not have access to ${a.label}`, `Only ${a.who} can open ${a.label}. Your role is ${ROLES[S.role]}. ${setWho(a)} Nothing was loaded.`, `<a class="btn" href="${o('/settings')}">Back to settings</a>`);
}
/* One area page: breadcrumb, mobile back link, page head, optional tabs, then the body. body is a function so a denied or loading page never renders it. */
function settingsPage(areaId, opt = {}) {
  const a = setArea(areaId);
  const ok = opt.allow !== undefined ? opt.allow : setAllowed(areaId);
  const cur = setAllowed(areaId) ? areaId : (areaId === 'general' && setCanImport() ? 'import' : areaId);
  const crumbs = `<a href="${o('/settings')}">Settings</a> / ${a.group} / ${opt.crumb || a.label}`;
  const denied = !ok || S.state === 'denied';
  const head = pageHead(opt.title || a.label, opt.sub !== undefined ? opt.sub : a.what, denied ? '' : (opt.actions || ''), crumbs);
  let inner;
  if (denied) inner = setDenied(opt.deny || a);
  else {
    const g = stateGate(opt.skeleton || 'detail', a.label.toLowerCase());
    inner = (opt.tabs || '') + (g || opt.body());
  }
  return setShell(cur, `<a class="set-back" href="${o('/settings')}">${ic.chevr}All settings</a>` + head + inner);
}
const roNote = what => `<div class="banner info set-ro-banner">${ic.info}<div><b>Read only.</b> ${what}</div></div>`;
function stubBody(a, part, extra = '') {
  return `<div class="banner info set-stub-note">${ic.info}<div><b>Placeholder.</b> ${a.label} is built in part ${part} of the prototype. The shell, the list and the access rules around it are final.</div></div>${slot('screen:settings-' + a.id, a.what + ' Arrives in part ' + part + '.')}${extra}`;
}

/* ---- Save bar pattern: unsaved changes, Save, Discard, saving, saved (success pulse), error ------------------------------ */
function saveBarInner(st) {
  const msg = { dirty: [ic.alert, 'You have unsaved changes'], saving: ['<span class="spinner" aria-hidden="true"></span>', 'Saving'], saved: [ic.check, 'Saved. Your changes are live.'], error: [ic.alert, 'Could not save. Fix the highlighted fields and try again.'] }[st];
  if (!msg) return '';
  const btns = st === 'saved' ? '' : `<div class="row"><button class="btn" type="button" data-action="set-discard" ${st === 'saving' ? 'disabled aria-disabled="true"' : ''}>Discard changes</button><button class="btn primary" type="button" data-action="set-save" ${st === 'saving' ? 'disabled aria-disabled="true"' : ''}>${st === 'saving' ? 'Saving' : 'Save changes'}</button></div>`;
  return `<div class="set-save-msg">${msg[0]}<span>${msg[1]}</span></div>${btns}`;
}
const saveBar = st => `<div class="set-save" data-state="${st || ''}" ${st ? '' : 'hidden'} role="status" aria-live="polite">${saveBarInner(st)}</div>`;
function setSaveBar(st) {
  const bar = document.querySelector('.set-save'); if (!bar) return;
  bar.dataset.state = st; bar.hidden = !st; bar.innerHTML = saveBarInner(st);
}
/* A dialog in the standard modal frame. Closing returns the screen to its default state. */
function setDialog({ id, title, body, foot, cls = '' }) {
  return `<div class="modal-back" data-action="set-close"><div class="modal ${cls}" role="dialog" aria-modal="true" aria-labelledby="${id}-h" data-stop><div class="modal-head"><h2 id="${id}-h">${title}</h2><button class="btn ghost icon-btn" data-action="set-close" aria-label="Close">${ic.x}</button></div><div class="modal-body">${body}</div><div class="modal-foot">${foot}</div></div></div>`;
}
const fieldErr = (id, msg) => `<div class="err" id="${id}">${ic.alert.replace('<svg', '<svg width="14" height="14"')}<span>${msg}</span></div>`;
const jobBadge = k => `<span class="badge ${SET_EXPORT_STATUS[k][1]}">${SET_EXPORT_STATUS[k][0]}</span>`;

/* ---- Index (SCR-26) ------------------------------------------------------------------------------------------------------------ */
function scrSettingsIndex() {
  const first = SET_AREAS.find(a => setAllowed(a.id));
  const head = pageHead('Settings', 'Twelve areas in four groups. You see the ones your role can use.', '', `<a href="${o('/dashboard')}">Workspace</a> / Settings`);
  let detail;
  if (S.state === 'loading') detail = loadingWrap('detail');
  else if (S.state === 'error') detail = errorBox('settings');
  else if (S.state === 'denied') detail = setDenied(setArea('security'));
  else detail = `<h2 class="set-index-h">${first.label}</h2>${SET_BODIES[first.id] ? SET_BODIES[first.id]() : ''}`;
  return head + setShell(first.id, detail, true);
}
registerScreen({ id: 'settings', route: '/o/:org/settings', title: 'Settings', nav: 'settings', roles: 'all', states: SET_STATES, sample: '/o/lumen/settings', checkRoles: ['org_admin', 'qa_lead', 'viewer'], render: () => scrSettingsIndex() });

/* ---- General (SCR-27) ---------------------------------------------------------------------------------------------------------- */
const generalTabs = cur => `<nav class="tabs set-subtabs" aria-label="General sections">${[['general', 'General', '/settings/general'], ['data', 'Data', '/settings/data'], ['email', 'Email', '/settings/email']].map(([k, l, p]) => `<a class="tab" href="${o(p)}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
function generalBody() {
  const g = SET_GENERAL, st = S.state;
  const picked = st === 'logo-picked', logoErr = st === 'logo-error', inv = st === 'invalid';
  const bar = { dirty: 'dirty', 'logo-picked': 'dirty', saving: 'saving', saved: 'saved', invalid: 'error', 'logo-error': 'dirty' }[st] || '';
  const fileName = picked ? 'lumen-logo-2026.png' : g.logo, fileKb = picked ? 61 : g.logoKb;
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false">
    <section class="panel ${st === 'saved' ? 'just-saved' : ''}"><div class="panel-head"><h2>Workspace</h2></div><div class="panel-body stack">
      <div class="field ${inv ? 'invalid' : ''}"><label for="g-name">Workspace name</label><input class="input" id="g-name" value="${inv ? 'L' : g.name}" ${inv ? 'aria-invalid="true" aria-describedby="g-name-e"' : 'aria-describedby="g-name-h"'}>${inv ? fieldErr('g-name-e', 'The name needs 2 to 80 characters. You entered 1.') : '<div class="hint" id="g-name-h">2 to 80 characters. Shown in the top bar and on reports.</div>'}</div>
      <div class="field"><label for="g-slug">Workspace address</label><input class="input mono" id="g-slug" value="${g.slug}" disabled aria-describedby="g-slug-h"><div class="hint" id="g-slug-h">The address cannot be changed after setup.</div></div>
      <div class="field"><span class="label" id="g-logo-l">Logo</span><div class="set-logo" role="group" aria-labelledby="g-logo-l">
        <div class="set-logo-prev ${logoErr ? '' : 'has'}" aria-hidden="true">${logoErr ? ic.img : 'LF'}</div>
        <div class="set-logo-meta">${logoErr ? `<div class="err" role="alert">${ic.alert.replace('<svg', '<svg width="14" height="14"')}<span>logo.svg was not accepted. SVG files are refused. Use PNG, JPEG or WebP up to 512 KB.</span></div>` : `<div class="small"><b>${fileName}</b>, ${fileKb} KB${picked ? ' <span class="muted">(new, not saved yet)</span>' : ''}</div>`}
          <div class="row"><button class="btn" type="button" data-action="set-logo-pick">${ic.cloud}${logoErr ? 'Choose another file' : 'Choose a file'}</button><button class="btn ghost" type="button" data-action="toast" data-msg="Logo removed. Save to apply.">Remove logo</button></div>
          <div class="hint">PNG, JPEG or WebP, at most 512 KB. The file type is checked by its content, not its name. Shown in the shell and in reports.</div></div></div></div>
    </div></section>
    <section class="panel"><div class="panel-head"><h2>Brand accent</h2></div><div class="panel-body stack">
      <fieldset class="set-tiles"><legend>Default accent for this workspace</legend>${SET_ACCENTS.map(([k, l, d]) => `<label class="set-tile"><input type="radio" name="g-accent" value="${k}" ${k === g.accent ? 'checked' : ''}><span class="swatch" aria-hidden="true"><i class="${k}"></i></span><span><b>${l}</b><span class="small">${d}</span></span></label>`).join('')}</fieldset>
      <p class="hint">The brand colour applies to everyone in the workspace. Each person chooses light, dark or system and the density under Profile, notifications and appearance.</p></div></section>
    <section class="panel"><div class="panel-head"><h2>Region</h2></div><div class="panel-body stack"><div class="grid g3">
      <div class="field"><label for="g-tz">Time zone</label><select class="select" id="g-tz">${SET_TZ.map(z => `<option ${z === g.tz ? 'selected' : ''}>${z}</option>`).join('')}</select></div>
      <div class="field"><label for="g-df">Date format</label><select class="select" id="g-df">${SET_DATEFMT.map(([k, l]) => `<option value="${k}" ${k === g.dateFmt ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="g-lang">Default language</label><select class="select" id="g-lang">${SET_LANGS.map(([k, l]) => `<option value="${k}" ${k === g.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <p class="hint">The time zone sets when schedules run and how times read in reports. Only English is available now. Your choice is stored for later.</p></div></section>
    ${saveBar(bar)}</form>`;
}
SET_BODIES.general = generalBody;
const GENERAL_STATES = ['default', 'dirty', 'logo-picked', 'logo-error', 'invalid', 'saving', 'saved', 'loading', 'error', 'denied'];
registerScreen({ id: 'settings-general', route: '/o/:org/settings/general', title: 'General settings', nav: 'settings', roles: R_OA, states: GENERAL_STATES, sample: '/o/lumen/settings/general', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('general', { tabs: generalTabs('general'), body: generalBody, crumb: 'General' }) });

/* ---- Data: export, retention, delete workspace (SCR-29) ----------------------------------------------------------------------- */
function exportRows(st) {
  const jobs = st === 'empty' ? [] : st === 'export-ready' ? [{ fmt: 'JSON', when: 'Just now', status: 'ready', size: '18.6 MB', note: 'Link valid for 24 hours. Only you can download it.' }]
    : st === 'export-queued' ? [{ fmt: 'JSON', when: 'Just now', status: 'queued', size: 'Not known yet', note: 'Waiting for a free worker. This usually takes under a minute.' }, ...SET_EXPORTS]
      : st === 'export-running' ? [{ fmt: 'JSON', when: '1 minute ago', status: 'running', size: 'Not known yet', note: 'Writing bugs and comments, 40 percent.', pct: 40 }, ...SET_EXPORTS]
        : st === 'export-failed' ? [{ fmt: 'CSV', when: '5 minutes ago', status: 'failed', size: 'None', note: 'The export stopped before it finished. Nothing was kept. Start it again.' }, ...SET_EXPORTS]
          : SET_EXPORTS;
  if (!jobs.length) return `<div class="state-box">${ic.cloud.replace('<svg', '<svg class="big"')}<h2>No exports yet</h2><p>Start an export to get every project, bug, test and report as files. The download link lasts 24 hours.</p><button class="btn primary" data-action="set-export">${ic.download}Start an export</button></div>`;
  return `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Format</th><th>Requested</th><th>Status</th><th>Size</th><th>Details</th><th><span class="sr-only">Action</span></th></tr></thead><tbody>${jobs.map(j => `<tr><td class="title-cell"><b>${j.fmt} files in a zip</b></td><td data-label="Requested" class="small">${j.when}</td><td data-label="Status">${jobBadge(j.status)}</td><td data-label="Size" class="small">${j.size}</td><td data-label="Details" class="small">${j.note}${j.pct ? `<div class="set-meter" role="img" aria-label="${j.pct} percent written" style="margin-top:6px"><i style="width:${j.pct}%"></i></div>` : ''}</td><td class="no-label">${j.status === 'ready' ? `<button class="btn sm" data-action="toast" data-msg="Download started">${ic.download}Download</button>` : j.status === 'expired' || j.status === 'failed' ? `<button class="btn sm" data-action="toast" data-msg="Export queued">${ic.refresh}Export again</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function dwDialog(st) {
  const bad = st === 'delete-error';
  return setDialog({ id: 'dw', title: 'Delete this workspace?', cls: 'sheet-md', body: `<div class="banner warn">${ic.alert}<div>The workspace is hidden at once and removed for good after 30 days. Until then the owner can restore it from the link in the confirmation email. Bugs, tests, files and members all go.</div></div>
    ${bad ? `<div class="banner error" role="alert">${ic.alert}<div>The password is not correct. Nothing was deleted.</div></div>` : ''}
    <div class="field"><label for="dw-slug">Type the workspace address <span class="mono">lumen</span> to confirm</label><input class="input mono" id="dw-slug" autocomplete="off" data-confirm-word="lumen" value="${bad ? 'lumen' : ''}"></div>
    <div class="field"><label for="dw-pass">Your password</label><input class="input" id="dw-pass" type="password" autocomplete="current-password" ${bad ? 'aria-invalid="true"' : ''}></div>
    <div class="field"><label for="dw-code">Two factor code</label><input class="input mono" id="dw-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 digits"></div>`,
  foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-confirm-btn data-action="set-delete-confirm" ${bad ? '' : 'disabled aria-disabled="true"'}>${ic.trash}Delete workspace</button>` });
}
function dataBody() {
  const st = S.state, limited = st === 'export-limited', pending = st === 'delete-pending';
  return `<div class="set-cards">
    ${pending ? `<div class="banner error" role="alert">${ic.alert}<div><b>Deletion is scheduled.</b> This workspace is hidden now and will be removed for good on 16 Dec 2026, in 30 days. Amara Okafor, the owner, can restore it until then. <button class="btn sm" data-action="toast" data-msg="Workspace restored" style="margin-left:8px">Restore workspace</button></div></div>` : ''}
    <section class="panel"><div class="panel-head"><h2>Import from a CSV file</h2></div><div class="panel-body row between"><p class="small" style="max-width:62ch">Bring bugs or test cases in from TestRail, Qase, Jira or any CSV file. You map the columns and see every problem row before anything is saved.</p><a class="btn primary" href="${o('/settings/data/import')}">${ic.cloud}Start an import</a></div></section>
    <section class="panel"><div class="panel-head"><h2>Export the workspace</h2></div><div class="panel-body stack">
      <p class="small">One file for everything: projects, bugs with comments and history, tests, runs, releases, labels, custom fields and settings. Keys, tokens and password hashes are never included.</p>
      ${limited ? `<div class="banner warn" role="status">${ic.alert}<div><b>One export per hour.</b> The last one started 20 minutes ago. You can start another in 40 minutes.</div></div>` : ''}
      <fieldset class="set-pick"><legend>Format</legend>
        <label class="set-tile"><input type="radio" name="x-fmt" checked><span><b>JSON</b><span class="small">One file per entity inside a zip</span></span></label>
        <label class="set-tile"><input type="radio" name="x-fmt"><span><b>CSV</b><span class="small">One file per table inside a zip</span></span></label></fieldset>
      <div class="row"><button class="btn primary" data-action="set-export" ${limited ? 'disabled aria-disabled="true"' : ''}>${ic.download}Start export</button><span class="hint">Only the person who starts it can download it, for 24 hours.</span></div></div>
      <div class="panel-head" style="border-top:1px solid var(--border)"><h2>Export history</h2></div>${exportRows(st)}</section>
    <section class="panel"><div class="panel-head"><h2>Retention</h2></div><div class="panel-body stack"><div class="grid g2">
      <div class="field"><label for="r-ai">Keep AI usage records for</label><div class="set-inline"><input class="input" id="r-ai" type="number" value="90" min="1" max="90" style="max-width:120px" aria-describedby="r-ai-h"><span class="small">days</span></div><div class="hint" id="r-ai-h">Up to 90 days. Only metadata is ever stored, never prompt text.</div></div>
      <div class="field"><label for="r-au">Keep audit events for</label><div class="set-inline"><input class="input" id="r-au" type="number" value="365" min="30" max="365" style="max-width:120px" aria-describedby="r-au-h"><span class="small">days</span></div><div class="hint" id="r-au-h">30 to 365 days. 30 days is the shortest allowed, so recent history always stays.</div></div></div>
      <div><button class="btn primary" data-action="toast" data-msg="Retention saved">Save retention</button></div></div></section>
    <section class="panel set-danger"><div class="panel-head"><h2>Danger zone</h2></div><div class="panel-body row between"><div style="max-width:62ch"><b>Delete this workspace</b><p class="small muted">Only the owner, Amara Okafor, can do this. It needs the workspace address, the owner's password and a two factor code, and it can be undone for 30 days.</p></div><button class="btn danger" data-action="set-delete" ${pending ? 'disabled aria-disabled="true"' : ''}>${ic.trash}Delete workspace</button></div></section>
  </div>${st === 'delete' || st === 'delete-error' ? dwDialog(st) : ''}`;
}
SET_BODIES.data = dataBody;
registerScreen({ id: 'settings-data', route: '/o/:org/settings/data', title: 'Data settings', nav: 'settings', roles: R_OA, states: ['default', 'empty', 'export-queued', 'export-running', 'export-ready', 'export-failed', 'export-limited', 'delete', 'delete-error', 'delete-pending', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/data', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('general', { tabs: generalTabs('data'), body: dataBody, crumb: 'General / Data', title: 'Data', sub: 'Import, export, retention and deleting the workspace.' }) });

/* ---- Import wizard (SCR-30) --------------------------------------------------------------------------------------------------- */
const IMP_STEPS = ['Type', 'File', 'Mapping and preview', 'Confirm', 'Result'];
const IMP_STATE_STEP = { default: 1, upload: 2, 'invalid-file': 2, 'empty-file': 2, expired: 2, map: 3, confirm: 4, running: 5, done: 5, failed: 5 };
function impStepper(n) {
  return `<ol class="set-steps" aria-label="Import steps, step ${n} of ${IMP_STEPS.length}">${IMP_STEPS.map((l, i) => `<li ${i + 1 === n ? 'aria-current="step"' : ''} class="${i + 1 < n ? 'done' : ''}"><span class="n" aria-hidden="true">${i + 1 < n ? ic.check.replace('<svg', '<svg width="12" height="12"') : i + 1}</span><span>${l}${i + 1 < n ? '<span class="sr-only"> (done)</span>' : ''}</span></li>`).join('')}</ol>`;
}
function impPreview() {
  const bad = SET_IMPORT_ROWS.filter(r => r[5]).length;
  return `<div class="table-wrap"><table class="t stackable imp-table"><thead><tr><th>Row</th><th>Title</th><th>Severity</th><th>Priority</th><th>Status</th><th>Result</th></tr></thead><tbody>${SET_IMPORT_ROWS.map(r => `<tr class="${r[5] ? 'bad' : ''}"><td class="title-cell"><b>Row ${r[0]}</b></td><td data-label="Title">${r[1] ? esc(r[1]) : '<span class="muted">Empty</span>'}</td><td data-label="Severity">${r[2]}</td><td data-label="Priority">${r[3]}</td><td data-label="Status">${r[4]}</td><td data-label="Result">${r[5] ? `<span class="imp-reason">${ic.alert.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;margin-right:4px"')}Will be skipped: ${r[5]}</span>` : `<span class="imp-ok">${ic.check.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;margin-right:4px"')}Ready to import</span>`}</td></tr>`).join('')}</tbody></table></div><div class="pager"><span class="grow">Showing the first ${SET_IMPORT_ROWS.length} of 214 rows. ${bad} of these have a problem. The result lists every problem row.</span></div>`;
}
function importBody() {
  const st = S.state, step = IMP_STATE_STEP[st] || 1;
  const errPrev = st === 'invalid-file' ? `<div class="banner error" role="alert">${ic.alert}<div><b>This file cannot be imported.</b> orders-export.xlsx is not a CSV file. Save it as CSV (UTF 8) and choose it again. The limits are 5 MB and 5,000 rows.</div></div>`
    : st === 'empty-file' ? `<div class="banner warn" role="alert">${ic.alert}<div><b>The file has a header row and no data rows.</b> There is nothing to import. Check the export and choose the file again.</div></div>`
      : st === 'expired' ? `<div class="banner warn" role="alert">${ic.alert}<div><b>The uploaded file expired.</b> Uploads are kept for 24 hours and then deleted. Choose the file again to continue. Nothing was imported.</div></div>` : '';
  let body = '';
  if (step === 1) body = `<section class="panel"><div class="panel-head"><h2>What are you importing?</h2></div><div class="panel-body stack">
      <fieldset class="set-pick"><legend>Type</legend><label class="set-tile"><input type="radio" name="i-type" checked><span><b>Bugs</b><span class="small">Title, description, severity, status</span></span></label><label class="set-tile"><input type="radio" name="i-type"><span><b>Test cases</b><span class="small">Title, steps, expected result, suite</span></span></label></fieldset>
      <div class="grid g2"><div class="field"><label for="i-proj">Into project</label><select class="select" id="i-proj">${PROJECTS.map(p => `<option>${p.name} (${p.key})</option>`).join('')}</select></div>
      <div class="field"><label for="i-preset">Where does the file come from?</label><select class="select" id="i-preset"><option>Jira export</option><option>TestRail export</option><option>Qase export</option><option>Any CSV file</option></select><div class="hint">The preset only picks sensible column matches. You can change every one.</div></div></div>
      <div><a class="btn primary" href="${o('/settings/data/import?state=upload')}">Continue to the file</a></div></div></section>`;
  if (step === 2) body = `${errPrev}<section class="panel"><div class="panel-head"><h2>Choose the file</h2></div><div class="panel-body stack">
      <div class="drop" role="group" aria-label="File upload area"><div class="stack" style="align-items:center;text-align:center">${ic.cloud.replace('<svg', '<svg width="32" height="32"')}<div><b>${st === 'default' || st === 'upload' ? (st === 'upload' ? 'jira-bugs-nov.csv' : 'No file chosen') : 'No valid file'}</b>${st === 'upload' ? '<div class="small muted">214 rows, 86 KB, UTF 8</div>' : ''}</div><a class="btn" href="${o('/settings/data/import?state=upload')}">${st === 'upload' ? 'Choose a different file' : 'Choose a CSV file'}</a></div></div>
      <p class="hint">CSV in UTF 8, at most 5 MB and 5,000 rows. Text that looks like a formula or a script is kept as plain text.</p>
      <div class="row"><a class="btn" href="${o('/settings/data/import')}">Back</a>${st === 'upload' ? `<a class="btn primary" href="${o('/settings/data/import?state=map')}">Continue to mapping</a>` : '<button class="btn primary" disabled aria-disabled="true">Continue to mapping</button>'}</div></div></section>`;
  if (step === 3) body = `<section class="panel"><div class="panel-head"><h2>Match the columns</h2></div><div class="panel-body stack"><p class="small">We matched 7 of 8 columns for you. Change any match, or choose Do not import. Nothing is saved yet.</p>
      <div class="table-wrap"><table class="t stackable imp-map"><thead><tr><th>Column in your file</th><th>Goes into</th><th>How it was matched</th></tr></thead><tbody>${SET_IMPORT_COLS.map(([c, f, how], i) => `<tr><td class="title-cell"><span class="mono">${c}</span></td><td data-label="Goes into"><label class="sr-only" for="im-${i}">Field for column ${c}</label><select class="select" id="im-${i}">${SET_IMPORT_FIELDS.map(x => `<option ${x === f ? 'selected' : ''}>${x}</option>`).join('')}</select></td><td data-label="Matched" class="small muted">${how}</td></tr>`).join('')}</tbody></table></div></div></section>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Preview</h2><span class="small muted">5 ready, 3 with problems in the first 8 rows</span></div>${impPreview()}</section>
    <div class="row" style="margin-top:16px"><a class="btn" href="${o('/settings/data/import?state=upload')}">Back</a><a class="btn primary" href="${o('/settings/data/import?state=confirm')}">Continue to confirm</a></div>`;
  if (step === 4) body = `<section class="panel"><div class="panel-head"><h2>Confirm the import</h2></div><div class="panel-body stack">
      <div class="imp-sum"><div><div class="num">189</div><div class="cap">Rows will be created</div></div><div><div class="num">25</div><div class="cap">Rows will be skipped</div></div><div><div class="num">0</div><div class="cap">Existing bugs changed</div></div></div>
      <p class="small">The import is one step: either all 189 rows are created or none. They are marked imported and credited to you as reporter. The 25 skipped rows are listed in an error report you can download after the import. Importing never changes or deletes an existing bug.</p>
      <label class="checkbox"><input type="checkbox" checked>Skip the 25 problem rows and import the rest</label>
      <div class="row"><a class="btn" href="${o('/settings/data/import?state=map')}">Back</a><a class="btn primary" href="${o('/settings/data/import?state=running')}">Import 189 bugs</a></div></div></section>`;
  if (step === 5 && st === 'running') body = `<section class="panel"><div class="panel-head"><h2>Importing</h2></div><div class="panel-body stack" role="status" aria-live="polite"><div class="row"><span class="spinner" aria-hidden="true"></span><b>Creating bugs, 62 percent</b></div><div class="set-meter" role="img" aria-label="62 percent imported"><i style="width:62%"></i></div><p class="small muted">117 of 189 rows are created so far. You can leave this page. QA Pilot sends a notification when the import finishes.</p></div></section>`;
  if (step === 5 && st === 'done') body = `<section class="panel just-saved"><div class="panel-head"><h2>Import finished</h2></div><div class="panel-body stack"><div class="banner ok" role="status">${ic.check}<div><b>189 bugs were created in Customer portal.</b> They carry the label imported.</div></div>
      <div class="imp-sum"><div><div class="num">189</div><div class="cap">Created</div></div><div><div class="num">25</div><div class="cap">Skipped</div></div><div><div class="num">214</div><div class="cap">Rows in the file</div></div></div>
      <div class="row"><button class="btn" data-action="toast" data-msg="Error report downloaded">${ic.download}Download the error report</button><a class="btn primary" href="${o('/bugs')}">See the imported bugs</a></div><p class="hint">The error report is a CSV with the row number, the field and the reason for each skipped row, so you can fix the file and import just those rows.</p></div></section>`;
  if (step === 5 && st === 'failed') body = `<section class="panel"><div class="panel-head"><h2>Import stopped</h2></div><div class="panel-body stack"><div class="banner error" role="alert">${ic.alert}<div><b>Nothing was imported.</b> The server stopped at row 131 and rolled everything back, so your project is unchanged. The reason was: the database was busy. Try again in a minute.</div></div><div class="row"><a class="btn" href="${o('/settings/data/import?state=confirm')}">Back to confirm</a><a class="btn primary" href="${o('/settings/data/import?state=running')}">${ic.refresh}Try again</a></div></div></section>`;
  return `<p class="small muted" style="margin-bottom:var(--sp-3)">Step ${step} of ${IMP_STEPS.length}</p>${impStepper(step)}${body}`;
}
SET_BODIES.import = importBody;
registerScreen({ id: 'settings-import', route: '/o/:org/settings/data/import', title: 'Import data', nav: 'settings', roles: R_OAQL, states: ['default', 'upload', 'invalid-file', 'empty-file', 'expired', 'map', 'confirm', 'running', 'done', 'failed', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/data/import', checkRoles: ['org_admin', 'qa_lead', 'viewer'],
  render: () => settingsPage('general', { allow: setCanImport(), deny: setArea('import'), body: importBody, crumb: 'General / Data / Import', title: 'Import data', sub: 'Bring bugs or test cases in from a CSV file, in five steps.' }) });

/* ---- Email (SCR-28) ------------------------------------------------------------------------------------------------------------- */
function emailBody() {
  const st = S.state, conf = ['configured', 'testing', 'test-ok', 'test-failed', 'invalid', 'mailpit-blocked', 'saved'].includes(st), inv = st === 'invalid', blocked = st === 'mailpit-blocked';
  const res = st === 'testing' ? `<div class="banner info" role="status">${ic.refresh}<div>Sending a test mail to amara@lumenfreight.test. This takes up to 10 seconds.</div></div>`
    : st === 'test-ok' ? `<div class="banner ok" role="status">${ic.check}<div><b>The test mail was sent.</b> The server accepted it at 10:42. Check the inbox of amara@lumenfreight.test.</div></div>`
      : st === 'test-failed' ? `<div class="banner error" role="alert">${ic.alert}<div><b>The test mail failed: connection_refused.</b> QA Pilot could not reach smtp.lumenfreight.test on port 587. Check the host, the port and the encryption setting, then try again. The password is never shown in this message.</div></div>` : '';
  return `<div class="set-cards">
    ${conf ? '' : `<div class="banner info">${ic.info}<div><b>Email is not set up.</b> Nothing is emailed from this workspace. Notifications still appear in the app. Add an SMTP server below to also send them by email. This is optional.</div></div>`}
    ${blocked ? `<div class="banner error" role="alert">${ic.alert}<div><b>This host is not allowed.</b> Production workspaces cannot send through Mailpit. Use your own SMTP server.</div></div>` : ''}
    ${res}
    <form class="set-cards" data-dirty novalidate onsubmit="return false">
    <section class="panel ${st === 'saved' ? 'just-saved' : ''}"><div class="panel-head"><h2>SMTP server</h2>${conf ? `<span class="badge ready"><span class="dot"></span>Configured</span>` : `<span class="badge st-wont_fix">Not configured</span>`}</div><div class="panel-body stack">
      <div class="grid g2"><div class="field ${blocked ? 'invalid' : ''}"><label for="e-host">Host</label><input class="input mono" id="e-host" value="${blocked ? 'mailpit.qapilot.test' : conf ? SET_SMTP.host : ''}" placeholder="smtp.example.test" ${blocked ? 'aria-invalid="true" aria-describedby="e-host-e"' : ''}>${blocked ? fieldErr('e-host-e', 'Mailpit hosts are refused in production.') : ''}</div>
      <div class="field ${inv ? 'invalid' : ''}"><label for="e-port">Port</label><input class="input mono" id="e-port" value="${inv ? '99999' : conf ? SET_SMTP.port : ''}" placeholder="587" ${inv ? 'aria-invalid="true" aria-describedby="e-port-e"' : ''}>${inv ? fieldErr('e-port-e', 'The port must be a number from 1 to 65535.') : ''}</div></div>
      <div class="grid g2"><div class="field"><label for="e-user">User name</label><input class="input" id="e-user" value="${conf ? SET_SMTP.user : ''}" autocomplete="off"></div>
      <div class="field"><label for="e-pass">Password</label><input class="input" id="e-pass" type="password" autocomplete="new-password" placeholder="${conf ? 'Saved. Leave empty to keep it.' : ''}" aria-describedby="e-pass-h"><div class="hint" id="e-pass-h">${conf ? 'The saved password is stored encrypted and is never shown again.' : 'Stored encrypted. Never shown again after saving.'}</div></div></div>
      <div class="grid g2"><div class="field"><label for="e-from">Sender address</label><input class="input" id="e-from" value="${conf ? esc(SET_SMTP.sender) : ''}" placeholder="QA Pilot &lt;qa-pilot@example.test&gt;"></div>
      <div class="field"><label for="e-tls">Encryption</label><select class="select" id="e-tls"><option selected>STARTTLS</option><option>TLS</option><option>None (only for localhost)</option></select></div></div></div></section>
    <section class="panel"><div class="panel-head"><h2>Send a test email</h2></div><div class="panel-body stack"><div class="set-inline"><div class="field"><label for="e-to">Send to</label><input class="input" id="e-to" value="amara@lumenfreight.test"></div><button class="btn" type="button" data-action="set-email-test" ${st === 'testing' ? 'disabled aria-disabled="true"' : ''}>${st === 'testing' ? '<span class="spinner" aria-hidden="true"></span>Sending' : `${ic.msg}Send test email`}</button></div><p class="hint">A failed send is tried 3 times, then logged. A failed email never blocks what you are doing in the app.</p></div></section>
    <section class="panel"><div class="panel-head"><h2>Local development</h2></div><div class="panel-body"><div class="banner info">${ic.info}<div>On a local machine the development setup includes <b>Mailpit</b>, a mail catcher that shows every message in a web page and sends none for real. A hosted workspace refuses Mailpit as a server. No paid email service is needed or built in.</div></div></div></section>
    ${saveBar(inv ? 'error' : st === 'saved' ? 'saved' : '')}</form></div>`;
}
SET_BODIES.email = emailBody;
registerScreen({ id: 'settings-email', route: '/o/:org/settings/email', title: 'Email settings', nav: 'settings', roles: R_OA, states: ['default', 'configured', 'testing', 'test-ok', 'test-failed', 'invalid', 'mailpit-blocked', 'saved', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/email', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('general', { tabs: generalTabs('email'), body: emailBody, crumb: 'General / Email', title: 'Email', sub: 'Optional email delivery through your own SMTP server.' }) });

/* ---- Audit log (SCR-34) ------------------------------------------------------------------------------------------------------------ */
function auditRows(rows) {
  if (!rows.length) return `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No events match these filters</h2><p>Try a wider date range, or clear the actor and action filters. Events are kept for 365 days.</p><a class="btn" href="${o('/settings/audit')}">Clear filters</a></div>`;
  return `<div class="table-wrap"><table class="t stackable"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Source</th><th><span class="sr-only">Details</span></th></tr></thead><tbody>${rows.map(r => `<tr><td data-label="When" class="small">${r[1]}</td><td data-label="Who">${who(r[2])}</td><td data-label="Action"><span class="mono small">${r[3]}</span></td><td data-label="Entity" class="small">${esc(r[4])}</td><td data-label="Source"><span class="set-src">${SET_SRC_LABEL[r[5]]}</span>${r[6] ? ' ' + aiMark() : ''}</td><td class="no-label"><a class="btn sm" href="${o('/settings/audit?state=detail&ev=' + r[0])}" aria-label="View details of ${r[3]} on ${esc(r[4])}">View</a></td></tr>`).join('')}</tbody></table></div>`;
}
function auditDrawer() {
  const ev = SET_AUDIT.find(e => e[0] === parse().params.get('ev')) || SET_AUDIT[2];
  const fmt = j => esc(Object.keys(j).length ? JSON.stringify(j, null, 2) : 'Nothing before. This event created it.');
  return `<div class="set-drawer-back" data-action="set-close-audit"></div><aside class="set-drawer" role="dialog" aria-modal="true" aria-labelledby="ad-h"><div class="set-drawer-head"><h2 id="ad-h">Event details</h2><a class="btn ghost icon-btn" href="${o('/settings/audit')}" aria-label="Close details">${ic.x}</a></div><div class="set-drawer-body">
    <dl class="set-facts"><dt>Action</dt><dd class="mono">${ev[3]}</dd><dt>Entity</dt><dd>${esc(ev[4])}</dd><dt>Who</dt><dd>${who(ev[2])}</dd><dt>When</dt><dd>${ev[1]}</dd><dt>Source</dt><dd><span class="set-src">${SET_SRC_LABEL[ev[5]]}</span>${ev[6] ? ' ' + aiMark() : ''}</dd><dt>Network</dt><dd class="mono small">${ev[7]}</dd></dl>
    ${ev[6] ? `<div class="banner info">${ic.info}<div>${ev[5] === 'mcp' ? 'Made through an MCP connection, under the key owner\'s permissions.' : 'An AI proposal that the person confirmed. Nothing changed until they did.'}</div></div>` : ''}
    <div class="set-diff"><div><h3>Before</h3><pre>${fmt(ev[8])}</pre></div><div><h3>After</h3><pre>${fmt(ev[9])}</pre></div></div>
    <p class="hint">Events never hold passwords, keys or tokens. Only the last network part is kept.</p></div></aside>`;
}
function auditBody() {
  const st = S.state, filtered = st === 'filtered', none = st === 'empty';
  const rows = none ? [] : filtered ? SET_AUDIT.filter(r => r[5] === 'ai') : SET_AUDIT;
  const job = st === 'exporting' ? `<div class="banner info" role="status">${ic.refresh}<div><b>Preparing the CSV.</b> 38,200 of 41,000 rows are written. The file is ready in a moment. <span class="set-meter" role="img" aria-label="93 percent prepared" style="display:block;margin-top:8px"><i style="width:93%"></i></span></div></div>`
    : st === 'export-ready' ? `<div class="banner ok" role="status">${ic.check}<div><b>The export is ready.</b> audit-2026-11-16.csv, 41,000 rows. The link works for 24 hours. <button class="btn sm" data-action="toast" data-msg="Download started" style="margin-left:8px">${ic.download}Download CSV</button></div></div>`
      : st === 'truncated' ? `<div class="banner warn" role="status">${ic.alert}<div><b>The export was cut at 50,000 rows.</b> Your filters match 63,412 events. Narrow the date range and export again to get the rest. The file says so in its first line.</div></div>`
        : st === 'export-expired' ? `<div class="banner warn" role="status">${ic.alert}<div><b>The last export expired.</b> The link works for 24 hours. Export again to get a new file.</div></div>` : '';
  const chips = filtered ? `<ul class="set-chips" aria-label="Active filters"><li class="set-chip">Source: AI assisted<a class="btn ghost sm" href="${o('/settings/audit')}" aria-label="Remove filter Source: AI assisted">${ic.x}</a></li><li class="set-chip">Dates: last 30 days<a class="btn ghost sm" href="${o('/settings/audit')}" aria-label="Remove filter Dates: last 30 days">${ic.x}</a></li></ul>` : '';
  return `<div class="set-cards">${job}
    <section class="panel"><form class="filters" onsubmit="return false" aria-label="Audit filters" style="flex-wrap:wrap;align-items:flex-end">
      <div class="field"><label for="a-actor">Actor</label><select class="select" id="a-actor"><option>Anyone</option>${USERS.slice(0, 6).map(u => `<option>${esc(u.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="a-act">Action</label><select class="select" id="a-act"><option>All actions</option><option>Bugs</option><option>Members and roles</option><option>Security</option><option>AI controls</option><option>Data</option></select></div>
      <div class="field"><label for="a-ent">Entity</label><select class="select" id="a-ent"><option>All entities</option><option>Bug</option><option>Member</option><option>Release</option><option>Setting</option></select></div>
      <div class="field"><label for="a-src">Source</label><select class="select" id="a-src">${SET_AUDIT_SOURCES.map(([k, l]) => `<option ${filtered && k === 'ai' ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="a-from">From</label><input class="input" id="a-from" type="date" value="${filtered ? '2026-10-17' : ''}"></div>
      <div class="field"><label for="a-to">To</label><input class="input" id="a-to" type="date" value="${filtered ? '2026-11-16' : ''}"></div>
      <div class="row"><a class="btn primary" href="${o('/settings/audit?state=filtered')}">Apply filters</a><a class="btn" href="${o('/settings/audit')}">Clear</a></div></form>
      ${chips ? `<div class="panel-body" style="padding-top:0">${chips}</div>` : ''}
      ${auditRows(rows)}${rows.length ? `<div class="pager"><span class="grow">Showing 1 to ${rows.length} of ${filtered ? '312' : '41,000'}. Filters are kept in the address.</span><button class="btn sm" disabled>Previous</button><button class="btn sm">Next</button></div>` : ''}</section>
    <div class="banner info">${ic.info}<div><b>How long events are kept.</b> 365 days, as set under General, Data. The shortest you can set is 30 days. Exports are capped at 50,000 rows and every export is itself recorded here.</div></div></div>${st === 'detail' ? auditDrawer() : ''}`;
}
SET_BODIES.audit = auditBody;
const auditActions = () => `<button class="btn" data-action="set-audit-export">${ic.download}Export CSV</button>`;
registerScreen({ id: 'settings-audit', route: '/o/:org/settings/audit', title: 'Audit log', nav: 'settings', roles: R_OA, states: ['default', 'filtered', 'empty', 'exporting', 'export-ready', 'truncated', 'export-expired', 'detail', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/audit', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('audit', { body: auditBody, actions: auditActions(), skeleton: 'table', sub: 'Every change in the workspace, who made it and how. Filters and the CSV export are for Org Admins.' }) });

/* ---- Plan and usage (SCR-35) ------------------------------------------------------------------------------------------------------- */
function planBody() {
  const u = SET_USAGE, st = S.state, listed = st === 'waitlisted';
  const meter = (pct, label, over) => `<div class="set-meter ${over ? 'over' : ''}" role="img" aria-label="${label}"><i style="width:${Math.min(100, pct)}%"></i></div>`;
  return `<div class="set-cards">
    <section class="panel"><div class="panel-head"><h2>Your plan</h2><span class="badge ready"><span class="dot"></span>Current plan</span></div><div class="panel-body stack">
      <div class="row between"><div><div class="num" style="font-size:var(--fs-2xl);font-weight:var(--fw-bold)">Solo Flight</div><div class="muted small">Free. Every workspace is on this plan for now.</div></div></div>
      <ul class="set-list">${SET_PLAN_INCLUDES.map(i => `<li>${i}</li>`).join('')}</ul>
      <p class="hint">These are the limits we suggest. Nothing is enforced yet: no feature is hidden and nobody is blocked.</p></div></section>
    <div class="grid g2" style="align-items:start">
      <section class="panel"><div class="panel-head"><h2>Members</h2></div><div class="panel-body set-stat"><div class="num">${u.membersActive} <span class="small muted">of ${u.membersSuggested} suggested</span></div>${meter(100, `${u.membersActive} active members, ${u.membersSuggested} suggested`, true)}<div class="small">${u.membersActive} active members, ${u.membersActive - u.membersSuggested} more than Solo Flight suggests. Nobody is blocked. <a href="${o('/settings/members')}">See members</a></div></div></section>
      <section class="panel"><div class="panel-head"><h2>AI usage</h2></div><div class="panel-body set-stat"><div class="num">${AIX.usedToday} <span class="small muted">of ${AIX.limit} calls today</span></div>${meter(100 * AIX.usedToday / AIX.limit, `${AIX.usedToday} of ${AIX.limit} AI calls used today`)}<div class="small">1,015 calls in the last 30 days. The daily limit resets at 00:00 UTC. <a href="${o('/ai-usage')}">Open AI usage</a></div></div></section>
      <section class="panel"><div class="panel-head"><h2>Storage</h2></div><div class="panel-body set-stat"><div class="num">${u.storageMb} MB <span class="small muted">of a 2 GB guide</span></div>${meter(100 * u.storageMb / u.storageGuideMb, `${u.storageMb} MB of 2048 MB used`)}<div class="small">Attachments and screenshots. The 2 GB guide is not a limit.</div></div></section>
      <section class="panel"><div class="panel-head"><h2>Invoices</h2></div><div class="panel-body"><p class="small">Invoices are not available yet. You are on a free plan, so nothing is billed.</p></div></section></div>
    <section class="panel"><div class="panel-head"><h2>Paid plans</h2></div><div class="panel-body stack"><p class="small" style="max-width:70ch">Paid plans are on the waitlist. Co-Pilot, Flight Crew and Mission Control cannot be bought yet, and QA Pilot takes no payment. Join the waitlist to hear when they open. Nothing is charged and you can ask us to delete your entry.</p>
      <div class="row"><button class="btn primary" data-action="set-waitlist" ${listed ? 'disabled aria-disabled="true"' : ''}>${listed ? `${ic.check}You are on the waitlist` : 'Join the waitlist'}</button><a href="${o('/pricing')}">Compare the plans</a></div></div></section></div>`;
}
SET_BODIES.plan = planBody;
registerScreen({ id: 'settings-plan', route: '/o/:org/settings/plan', title: 'Plan and usage', nav: 'settings', roles: R_OA, states: ['default', 'waitlisted', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/plan', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('plan', { body: planBody, skeleton: 'grid' }) });

/* ---- Stubs for parts 3b and 4: Work, Connections, Personal ---------------------------------------------------------------------- */
[['workflow', 'settings-workflow', 'Workflow', '3b'], ['fields', 'settings-fields', 'Fields and templates', '3b'], ['quality', 'settings-quality', 'SLAs and quality rules', '3b'], ['integrations', 'integrations', 'Integrations', '4'], ['api-keys', 'api-keys', 'API keys', '4'], ['profile', 'settings-profile', 'Profile, notifications and appearance', '3b']].forEach(([area, id, title, part]) => {
  const a = setArea(area);
  const bodyFn = () => (setReadOnly(area) ? roNote('You can see the status of connections. Only an Org Admin connects, changes or removes them.') : '') + stubBody(a, part);
  SET_BODIES[area] = bodyFn;
  registerScreen({ id, route: '/o/:org' + a.path, title, nav: 'settings', roles: a.roles, states: SET_STATES, sample: '/o/lumen' + a.path, checkRoles: area === 'profile' ? ['viewer'] : area === 'api-keys' ? ['org_admin', 'viewer'] : ['qa_lead', 'viewer'],
    render: () => settingsPage(area, { body: bodyFn, sub: a.what }) });
});

/* ---- AI settings, mounted in the shell without changing its content --------------------------------------------------------------- */
function aiMounted() {
  if (S.role === 'qa_lead') {
    return `${roNote('You can see how AI is set up and the workspace instructions. Only an Org Admin changes the AI.')}<div class="set-cards"><section class="panel"><div class="panel-head"><h2>Setup</h2></div><div class="panel-body stack"><dl class="set-facts"><dt>Source</dt><dd>QA Pilot default AI</dd><dt>Order</dt><dd>Gemini first, Groq as backup</dd><dt>Daily limit</dt><dd>${AIX.limit} calls for the workspace, ${AIX.perPerson} for each person</dd><dt>Used today</dt><dd>${AIX.usedToday} calls</dd></dl><p class="small">The workspace instructions are in the Ask QA Pilot panel, on the Instructions tab. You can edit them there.</p><div><button class="btn" data-action="ai-panel">${ic.spark}Open Ask QA Pilot</button></div></div></section></div>`;
  }
  const raw = scrSettingsAI();
  const inner = raw.replace(/^<div class="page-head">[\s\S]*?<\/p><\/div><\/div>/, '').replace(/<nav class="tabs" aria-label="Settings areas">[\s\S]*?<\/nav>/, '');
  return `<div class="set-embed">${inner}</div>`;
}
SET_BODIES.ai = aiMounted;
registerScreen({ id: 'settings-ai', route: '/o/:org/settings/ai', title: 'AI settings', nav: 'settings', roles: R_OAQL, states: AI_SET_STATES, sample: '/o/lumen/settings/ai', checkRoles: ['org_admin', 'qa_lead'],
  render: () => settingsPage('ai', { body: aiMounted, sub: 'Which AI the workspace uses, keys, switches and limits.' }) });

/* ---- Navigation: the shell list replaces the old sub entries in the left rail --------------------------------------------------------- */
registerNav({ id: 'settings-org', group: 'Workspace', order: 41, label: 'General', icon: '', path: '/settings/general', parent: 'settings', show: () => false });
registerNav({ id: 'settings-labels', group: 'Workspace', order: 42, label: 'Labels', icon: '', path: '/settings/fields', parent: 'settings', show: () => false });
registerNav({ id: 'settings-audit', group: 'Workspace', order: 43, label: 'Audit log', icon: '', path: '/settings/audit', parent: 'settings', show: () => false });
registerNav({ id: 'settings-ai', group: 'Workspace', order: 43.5, label: 'AI', icon: '', path: '/settings/ai', parent: 'settings', show: () => false });
registerNav({ id: 'settings-profile', group: 'Workspace', order: 44, label: 'My profile', icon: '', path: '/settings/profile', parent: 'settings', show: () => false });

/* ---- Actions --------------------------------------------------------------------------------------------------------------------------- */
registerActions((el, e) => ({
  'set-close': () => { if (el.classList.contains('modal-back') && e.target.closest('[data-stop]')) return; setState('default'); },
  'set-close-audit': () => go(o('/settings/audit')),
  'set-save': () => { setSaveBar('saving'); setTimeout(() => { setSaveBar('saved'); flashSaved(); toast('Saved'); }, 700); },
  'set-discard': () => { render(); toast('Changes discarded'); },
  'set-logo-pick': () => setState('logo-picked'),
  'set-export': () => setState('export-queued'),
  'set-delete': () => setState('delete'),
  'set-delete-confirm': () => { toast('Workspace scheduled for deletion'); setState('delete-pending'); },
  'set-email-test': () => { setState('testing'); setTimeout(() => { if (parse().params.get('state') === 'testing') setState('test-ok'); }, 900); },
  'set-audit-export': () => setState('exporting'),
  'set-waitlist': () => { toast('You are on the waitlist. Nothing was charged.'); setState('waitlisted'); },
}));
document.addEventListener('input', e => {
  const f = e.target.closest && e.target.closest('[data-dirty]');
  if (f) { const bar = document.querySelector('.set-save'); if (bar && bar.dataset.state !== 'saving') setSaveBar('dirty'); }
  if (e.target.dataset && e.target.dataset.confirmWord) {
    const btn = document.querySelector('[data-confirm-btn]');
    if (btn && S.state !== 'delete-error') { const okv = e.target.value.trim() === e.target.dataset.confirmWord; btn.disabled = !okv; btn.setAttribute('aria-disabled', String(!okv)); }
  }
});
document.addEventListener('change', e => {
  const f = e.target.closest && e.target.closest('[data-dirty]');
  if (f) { const bar = document.querySelector('.set-save'); if (bar && bar.dataset.state !== 'saving') setSaveBar('dirty'); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.set-drawer')) go(o('/settings/audit'));
  else if (document.querySelector('.modal-back[data-action="set-close"]')) setState('default');
}, true); /* capture phase: runs before the core Escape handler removes the dialog */
