/* ==========================================================================
   Part 3b, Personal: Profile, notifications and appearance (SCR-45), Keyboard shortcuts (SCR-46),
   the notification bell popover (SCR-49) and the notification inbox (SCR-50).
   The bell and the user menu are shell parts; they are re-pointed by registering the same actions first
   (the first matching action wins), so no earlier file is edited.
   ========================================================================== */

/* ---- Keyboard shortcuts dialog (SCR-46) ---------------------------------------------------------------------------------- */
function kbKeys(keys) { return keys.split(' then ').map((k, i, a) => `<kbd class="kb">${k}</kbd>${i < a.length - 1 ? '<span class="kb-then">then</span>' : ''}`).join(''); }
function kbBody() {
  return `<p class="small muted">Shortcuts work when you are not typing in a field. Press the question mark key to open this list from any page.</p>${SHORTCUTS.map(([g, rows], i) => `<section class="kb-group" aria-labelledby="kb-g${i}"><h3 id="kb-g${i}">${g}</h3><dl class="kb-list">${rows.map(([k, w]) => `<div><dt>${kbKeys(k)}</dt><dd>${w}</dd></div>`).join('')}</dl></section>`).join('')}`;
}
function kbDialogHtml(closeAction, global) {
  return `<div class="modal-back" data-action="${closeAction}" ${global ? 'data-kb="1"' : ''}><div class="modal sheet-md" role="dialog" aria-modal="true" aria-labelledby="kb-h" data-stop><div class="modal-head"><h2 id="kb-h">Keyboard shortcuts</h2><button class="btn ghost icon-btn" data-action="${closeAction}" aria-label="Close">${ic.x}</button></div><div class="modal-body">${kbBody()}</div><div class="modal-foot"><button class="btn primary" data-action="${closeAction}">Close</button></div></div></div>`;
}
let kbReturn = null, kbPending = false;
function kbOpenGlobal() {
  if (document.querySelector('.modal-back')) return;
  kbReturn = document.activeElement;
  closeMenus();
  const d = document.createElement('div'); d.innerHTML = kbDialogHtml('kb-close', true); document.body.appendChild(d.firstElementChild);
  const f = document.querySelector('.modal button'); if (f) f.focus();
}
function kbCloseGlobal() {
  document.querySelectorAll('.modal-back[data-kb]').forEach(m => m.remove());
  if (kbReturn && kbReturn.focus) kbReturn.focus();
}
document.addEventListener('keydown', e => {
  const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); kbOpenGlobal(); }
  if (e.key === 'Escape' && document.querySelector('.modal-back[data-kb]')) { const r = kbReturn; setTimeout(() => { if (r && r.focus) r.focus(); }, 0); }
}, true);

/* ---- Profile, notifications and appearance (SCR-45) -------------------------------------------------------------------------- */
const PF_TAB_OF = { default: 'profile', dirty: 'profile', saving: 'profile', saved: 'profile', invalid: 'profile', 'pw-error': 'profile', 'pw-saved': 'profile', security: 'security', notifications: 'notifications', 'notif-dirty': 'notifications', 'notif-saved': 'notifications', appearance: 'appearance', shortcuts: 'appearance' };
const pfTab = () => PF_TAB_OF[S.state] || 'profile';
function pfTabs() {
  const cur = pfTab();
  return `<nav class="tabs set-subtabs fl-tabs" aria-label="Personal sections">${PROFILE_TABS.map(([k, l, s]) => `<a class="tab" href="${o('/settings/profile' + (s === 'default' ? '' : '?state=' + s))}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
    <div class="fl-tabsel field"><label for="pf-tabsel">Section</label><select class="select" id="pf-tabsel">${PROFILE_TABS.map(([k, l, s]) => `<option value="${s}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
}
function pfProfile() {
  const u = user(me()), st = S.state, inv = st === 'invalid', pwE = st === 'pw-error';
  const bar = { dirty: 'dirty', saving: 'saving', saved: 'saved', invalid: 'error' }[st] || '';
  const hint = (ok, t) => `<li class="${ok === null ? '' : ok ? 'ok' : 'bad'}">${ok === null ? ic.minus : ok ? ic.check : ic.alert}<span>${t}</span></li>`;
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false">
    <section class="panel ${st === 'saved' ? 'just-saved' : ''}"><div class="panel-head"><h2>Profile</h2></div><div class="panel-body stack">
      <div class="field ${inv ? 'invalid' : ''}"><label for="pf-name">Name</label><input class="input" id="pf-name" value="${inv ? 'A' : esc(u.name)}" ${inv ? 'aria-invalid="true" aria-describedby="pf-name-e"' : 'aria-describedby="pf-name-h"'} autocomplete="name">${inv ? fieldErr('pf-name-e', 'The name needs 2 to 80 characters. You entered 1.') : '<div class="hint" id="pf-name-h">Shown on bugs, comments and in the members list.</div>'}</div>
      <div class="field"><label for="pf-email">Email</label><input class="input" id="pf-email" value="${esc(u.email)}" disabled aria-describedby="pf-email-h"><div class="hint" id="pf-email-h">Your email is how you sign in. It cannot be changed here. Ask an Org Admin if it must change.</div></div>
      <dl class="set-facts"><dt>Role</dt><dd>${ROLES[S.role]}</dd><dt>Workspace</dt><dd>Lumen Freight</dd></dl></div></section>
    ${bar ? saveBar(bar) : saveBar('')}</form>
    <form class="set-cards pf-pw" novalidate onsubmit="return false"><section class="panel ${st === 'pw-saved' ? 'just-saved' : ''}"><div class="panel-head"><h2>Password</h2></div><div class="panel-body stack">
      ${st === 'pw-saved' ? `<div class="banner ok" role="status">${ic.check}<div><b>Password changed.</b> Your other sessions were signed out. This device stays signed in.</div></div>` : ''}
      <div class="field ${pwE ? 'invalid' : ''}"><label for="pw-cur">Current password</label><input class="input" id="pw-cur" type="password" autocomplete="current-password" ${pwE ? 'aria-invalid="true" aria-describedby="pw-cur-e"' : ''}>${pwE ? fieldErr('pw-cur-e', 'That is not your current password.') : ''}</div>
      <div class="field ${pwE ? 'invalid' : ''}"><label for="pw-new">New password</label><input class="input" id="pw-new" type="password" autocomplete="new-password" aria-describedby="pw-rules" ${pwE ? 'aria-invalid="true" value="correct horse"' : ''}></div>
      <div class="field"><label for="pw-new2">Repeat the new password</label><input class="input" id="pw-new2" type="password" autocomplete="new-password"></div>
      <ul class="pf-rules" id="pw-rules" aria-label="Password rules">${hint(pwE ? true : null, '12 to 64 characters')}${hint(pwE ? false : null, 'At least three of: lower case, upper case, a number, a symbol')}${hint(pwE ? false : null, 'Not a common password')}</ul>
      <div><button class="btn primary" type="button" data-action="toast" data-msg="Password changed. Other sessions were signed out.">Change password</button></div></div></section></form>`;
}
function pfSecurity() {
  const on = SET_MEMBER_META[me()][1];
  return `<div class="set-cards"><section class="panel"><div class="panel-head"><h2>Two factor sign in</h2><span class="badge ${on ? 'ready' : 'at_risk'}"><span class="dot"></span>${on ? 'On' : 'Off'}</span></div><div class="panel-body stack">
    ${on ? '<p class="small">A code from your authenticator app is asked for each time you sign in. You have 8 of 10 recovery codes left.</p>' : '<p class="small">Add a second step to sign in with a code from an authenticator app. It protects your account if your password leaks.</p>'}
    <div class="row"><a class="btn ${on ? '' : 'primary'}" href="${o('/security/setup')}">${on ? 'Manage two factor' : 'Set up two factor'}</a>${S.role === 'org_admin' ? `<a href="${o('/settings/security')}">Workspace security policy</a>` : ''}</div></div></section>
    ${sessionsPanel(SET_SESSIONS)}</div>`;
}
function pfNotifications() {
  const st = S.state, saved = st === 'notif-saved', dirty = st === 'notif-dirty';
  const kinds = NT_KINDS.filter(k => k[0] === 'integration_error' ? ['org_admin', 'qa_lead'].includes(S.role) : k[0] === 'webhook_disabled' ? S.role === 'org_admin' : true);
  const rows = kinds.map(([k, label, what, a, m]) => `<tr><td class="title-cell"><span class="pf-kind"><span class="nt-ico" aria-hidden="true">${ic[NT_KIND_ICON[k]]}</span><span><b>${label}</b><span class="small muted">${what}</span></span></span></td>
    <td data-label="In app"><div class="pf-sw"><label class="switch"><input type="checkbox" ${a ? 'checked' : ''}><span></span><span class="sr-only">In app: ${label}</span></label><span class="small" aria-hidden="true">In app</span></div></td>
    <td data-label="Email"><div class="pf-sw"><label class="switch"><input type="checkbox" ${m ? 'checked' : ''}><span></span><span class="sr-only">Email: ${label}</span></label><span class="small" aria-hidden="true">Email</span></div></td></tr>`).join('');
  return `<form class="set-cards" data-dirty novalidate onsubmit="return false"><section class="panel ${saved ? 'just-saved' : ''}"><div class="panel-head"><h2>Which notifications you get</h2></div>
    <p class="panel-intro small">Choose, for each kind, whether it shows in the bell and the inbox, and whether it is also emailed. In app is on by default and email is off. Only the kinds that apply to your role are listed. Your own actions never notify you.</p>
    <div class="banner info pf-note">${ic.info}<div>Email is only sent when an Org Admin has set up outgoing email for the workspace. Until then, the email switches are saved but nothing is mailed.</div></div>
    <div class="table-wrap"><table class="t stackable pf-nt"><thead><tr><th>Kind</th><th>In app</th><th>Email</th></tr></thead><tbody>${rows}</tbody></table></div></section>${saveBar(dirty ? 'dirty' : saved ? 'saved' : '')}</form>`;
}
function pfAppearance() {
  const modes = [['light', 'Light', 'Bright surfaces'], ['dark', 'Dark', 'Easy on the eyes at night'], ['system', 'System', 'Follows your device']];
  const dens = [['comfortable', 'Comfortable', 'Roomy, 44 px targets'], ['compact', 'Compact', 'More on screen, 32 px targets on large screens']];
  const tiles = (name, list, cur) => list.map(([k, l, d]) => `<label class="set-tile pf-tile"><input type="radio" name="${name}" value="${k}" ${k === cur ? 'checked' : ''}><span class="pf-mini ${name === 'pf-mode' ? 'm-' + k : 'd-' + k}" aria-hidden="true"><i></i><i></i><i></i></span><span><b>${l}</b><span class="small">${d}</span></span></label>`).join('');
  return `<div class="set-cards"><section class="panel"><div class="panel-head"><h2>Colour mode</h2></div><div class="panel-body stack"><fieldset class="set-tiles"><legend>Light, dark or system</legend>${tiles('pf-mode', modes, S.modePref)}</fieldset><p class="hint">Applies at once and is remembered for you in this workspace.</p></div></section>
    <section class="panel"><div class="panel-head"><h2>Density</h2></div><div class="panel-body stack"><fieldset class="set-tiles pf-two"><legend>How much fits on a page</legend>${tiles('pf-dens', dens, S.density)}</fieldset><p class="hint">On a phone every target stays at 44 px in both densities.</p></div></section>
    <section class="panel"><div class="panel-head"><h2>Workspace brand</h2></div><div class="panel-body"><dl class="set-facts"><dt>Brand colour</dt><dd>${THEME_NAMES[S.theme]}, set for everyone by an Org Admin in General settings. It is not a personal choice.</dd></dl></div></section>
    <section class="panel"><div class="panel-head"><h2>Keyboard shortcuts</h2></div><div class="panel-body row"><a class="btn" id="pf-kb-btn" href="${o('/settings/profile?state=shortcuts')}">${ic.keyboard}Keyboard shortcuts</a><span class="small muted">Or press the question mark key on any page.</span></div></section></div>${S.state === 'shortcuts' ? kbDialogHtml('set-close', false) : ''}`;
}
function profileBody() {
  const t = pfTab();
  return t === 'security' ? pfSecurity() : t === 'notifications' ? pfNotifications() : t === 'appearance' ? pfAppearance() : pfProfile();
}
SET_BODIES.profile = profileBody;
registerScreen({ id: 'settings-profile', route: '/o/:org/settings/profile', title: 'Profile, notifications and appearance', nav: 'settings', roles: 'all',
  states: ['default', 'dirty', 'saving', 'saved', 'invalid', 'pw-error', 'pw-saved', 'security', 'notifications', 'notif-dirty', 'notif-saved', 'appearance', 'shortcuts', 'loading', 'error'],
  sample: '/o/lumen/settings/profile', checkRoles: ['qa_engineer'],
  render: () => { if (S.state === 'shortcuts') kbPending = true; return settingsPage('profile', { tabs: pfTabs(), body: profileBody, skeleton: 'grid' }); } });
registerAfterRender('settings-profile', () => { if (S.state !== 'shortcuts' && kbPending) { kbPending = false; const b = document.getElementById('pf-kb-btn'); if (b) b.focus(); } });

/* ---- Notification bell popover (SCR-49) ------------------------------------------------------------------------------------------- */
const ntRel = i => `${i[5]}`;
const ntItem = i => `<li class="nt-item ${i[6] ? 'unread' : ''}"><a href="${o(i[3])}"><span class="nt-ico" aria-hidden="true">${ic[NT_KIND_ICON[i[1]]]}</span><span class="nt-main"><span class="nt-title">${esc(i[2])}</span><span class="nt-meta">${ntRel(i)}</span></span>${i[6] ? '<span class="nt-dot" aria-hidden="true"></span><span class="sr-only">Unread</span>' : ''}</a></li>`;
function bellHtml(st, inline) {
  const unread = NT_ITEMS.filter(i => i[6]).length;
  const capped = st === 'capped';
  const count = capped ? '99+' : String(unread);
  const head = `<div class="nt-pop-head"><h2 id="nt-h">Notifications</h2>${st === 'default' || capped ? `<span class="badge" id="nt-count">${count} unread</span>` : ''}<button class="btn sm" type="button" data-action="nt-read-all" ${st === 'default' || capped ? '' : 'disabled aria-disabled="true"'}>Mark all read</button>${inline ? '' : `<button class="btn ghost icon-btn nt-close" type="button" data-action="nt-close" aria-label="Close notifications">${ic.x}</button>`}</div>`;
  let body;
  if (st === 'loading') body = `<div role="status" aria-live="polite" class="nt-skel"><span class="sr-only">Loading notifications</span>${[1, 2, 3, 4].map(() => '<div class="nt-skel-row" aria-hidden="true"><div class="sk" style="height:32px;width:32px;border-radius:50%"></div><div class="grow"><div class="sk sk-line" style="width:85%"></div><div class="sk sk-line" style="width:40%"></div></div></div>').join('')}</div>`;
  else if (st === 'error') body = `<div class="nt-state" role="alert">${ic.alert}<p><b>Could not load notifications.</b></p><p class="small muted">The server did not respond. Your items are safe.</p><button class="btn sm" type="button" data-action="nt-retry">${ic.refresh}Try again</button></div>`;
  else if (st === 'empty') body = `<div class="nt-state">${ic.inbox}<p><b>You are all caught up.</b></p><p class="small muted">New assignments, mentions and warnings show up here.</p></div>`;
  else body = `<ul class="nt-list" aria-labelledby="nt-h">${NT_ITEMS.slice(0, 6).map(ntItem).join('')}</ul>`;
  const foot = `<div class="nt-pop-foot"><a href="${o('/notifications')}">Open the inbox</a><a href="${o('/settings/profile?state=notifications')}">Notification settings</a></div>`;
  return head + body + foot;
}
registerActions((el, e) => ({
  'notif-menu': () => { const m = openMenu(el, bellHtml('default', false), 'dialog', 'Notifications'); m.classList.add('nt-pop'); const r = el.getBoundingClientRect(); m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth + window.scrollX, window.innerWidth - m.offsetWidth - 8))}px`; },
  'nt-close': () => { closeMenus(); const b = document.querySelector('[data-action="notif-menu"]'); if (b) b.focus(); },
  'nt-retry': () => toast('Notifications reloaded'),
  'nt-read-all': () => {
    document.querySelectorAll('.nt-item.unread, .nt-row.unread').forEach(x => { x.classList.remove('unread'); x.querySelectorAll('.nt-dot, .nt-unread-tag').forEach(d => d.remove()); });
    const c = document.getElementById('nt-count'); if (c) c.textContent = '0 unread';
    const b = document.querySelector('[data-action="notif-menu"]'); if (b) { b.setAttribute('aria-label', 'Notifications, none unread'); const n = b.querySelector('.badge-count'); if (n) n.hidden = true; }
    el.disabled = true; el.setAttribute('aria-disabled', 'true'); toast('All notifications marked read');
  },
  'nt-toggle': () => {
    const row = el.closest('.nt-row'); if (!row) return;
    const was = row.classList.contains('unread'); row.classList.toggle('unread', !was);
    el.textContent = was ? 'Mark unread' : 'Mark read'; el.setAttribute('aria-label', `${el.textContent}: ${row.dataset.title}`);
    const tag = row.querySelector('.nt-state-tag'); if (tag) tag.textContent = was ? 'Read' : 'Unread';
    toast(was ? 'Marked read' : 'Marked unread');
  },
  'nt-bulk': () => toast(el.dataset.msg),
  'kb-open': () => { closeMenus(); kbReturn = document.querySelector('.user-btn'); const d = document.createElement('div'); d.innerHTML = kbDialogHtml('kb-close', true); document.body.appendChild(d.firstElementChild); const f = document.querySelector('.modal button'); if (f) f.focus(); },
  'kb-close': () => kbCloseGlobal(),
  'user-menu': () => openMenu(el, `<div class="menu-label">${esc(user(me()).name)}, ${ROLES[S.role]}</div><a href="${o('/settings/profile')}" role="menuitem">${ic.user.replace('<svg', '<svg width="14" height="14"')}My profile</a><button role="menuitem" data-action="kb-open">${ic.keyboard.replace('<svg', '<svg width="14" height="14"')}Keyboard shortcuts</button><a href="#/login" role="menuitem">${ic.logout.replace('<svg', '<svg width="14" height="14"')}Sign out</a>`),
}));
registerScreen({ id: 'notif-bell', route: '/o/:org/notifications/bell', title: 'Notification bell', nav: null, roles: 'all',
  states: ['default', 'empty', 'loading', 'error', 'capped'], sample: '/o/lumen/notifications/bell', checkRoles: ['developer'],
  render: () => `${pageHead('Notification bell', 'Design review page. In the product this is the popover that opens from the bell in the top bar. At 390 px it opens as a full screen sheet.', '', `<a href="${o('/notifications')}">Notifications</a> / Bell`)}<div class="nt-pop-inline" role="region" aria-label="Notification popover, preview">${bellHtml(S.state, true)}</div>` });

/* ---- Notification inbox (SCR-50) ------------------------------------------------------------------------------------------------------- */
const NT_TAB_STATE = { default: 'all', empty: 'all', bulk: 'all', page2: 'all', error: 'all', loading: 'all', unread: 'unread', 'unread-empty': 'unread', assigned: 'assigned', 'assigned-empty': 'assigned', mentions: 'mentions', 'mentions-empty': 'mentions', status: 'status', 'status-empty': 'status', sla: 'sla', 'sla-empty': 'sla', ai: 'ai', 'ai-empty': 'ai' };
const NT_EMPTY = {
  all: ['No notifications yet', 'When someone assigns you a bug or mentions you, or a bug you follow changes, it shows up here.'],
  unread: ['You are all caught up', 'Nothing is waiting. New items appear here until you read them.'],
  assigned: ['No bugs assigned to you', 'When someone assigns a bug to you, you are told here.'],
  mentions: ['Nobody has mentioned you', 'Write @ and a name in a comment to mention someone. You see yours here.'],
  status: ['No status changes', 'You are told when a bug you reported, own or follow changes status.'],
  sla: ['No SLA warnings', 'The bugs you own are inside their time. Warnings come at 80 percent and at breach.'],
  ai: ['No AI suggestions are waiting', 'When a proposal needs your confirmation before it expires, it is listed here.'],
};
function ntRow(i, sel) {
  const u = i[6];
  return `<li class="nt-row ${u ? 'unread' : ''}" data-title="${esc(i[2])}"><label class="checkbox nt-sel"><input type="checkbox" ${sel ? 'checked' : ''}><span class="sr-only">Select: ${esc(i[2])}</span></label><span class="nt-ico" aria-hidden="true">${ic[NT_KIND_ICON[i[1]]]}</span>
    <div class="nt-main"><a class="nt-title" href="${o(i[3])}">${esc(i[2])}</a><span class="nt-meta">${NT_KINDS.find(k => k[0] === i[1])[1]}, ${i[5]}</span></div>
    <span class="nt-state-tag ${u ? 'nt-unread-tag' : ''}">${u ? 'Unread' : 'Read'}</span><button class="btn sm" type="button" data-action="nt-toggle" aria-label="${u ? 'Mark read' : 'Mark unread'}: ${esc(i[2])}">${u ? 'Mark read' : 'Mark unread'}</button></li>`;
}
function inboxBody() {
  const st = S.state, tab = NT_TAB_STATE[st] || 'all', empty = st.endsWith('empty') || st === 'empty';
  const unreadN = NT_ITEMS.filter(i => i[6]).length;
  const tabs = `<nav class="tabs set-subtabs fl-tabs nt-tabs" aria-label="Notification filters">${NT_TABS.map(([k, l, s]) => `<a class="tab" href="${o('/notifications' + (s === 'default' ? '' : '?state=' + s))}" ${k === tab ? 'aria-current="page"' : ''}>${l}${k === 'unread' && !empty ? `<span class="count">${unreadN}</span>` : ''}</a>`).join('')}</nav>
    <div class="fl-tabsel field"><label for="nt-tabsel">Show</label><select class="select" id="nt-tabsel">${NT_TABS.map(([k, l, s]) => `<option value="${s}" ${k === tab ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const gate = stateGate('table', 'notifications');
  if (gate) return tabs + gate;
  let list = NT_ITEMS.slice();
  if (tab === 'unread') list = list.filter(i => i[6]);
  else if (tab !== 'all') list = list.filter(i => NT_TAB_OF[i[1]] === tab);
  const page2 = st === 'page2';
  if (empty) list = [];
  const total = empty ? 0 : tab === 'all' ? NT_TOTAL : list.length;
  const shown = page2 ? list.slice(7, 14) : list.slice(0, 7);
  const from = empty ? 0 : page2 ? 8 : 1, to = empty ? 0 : from + shown.length - 1;
  const filters = `<div class="filters nt-filters"><div class="field"><label class="sr-only" for="nt-proj">Project</label><select class="select" id="nt-proj"><option>All projects</option>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select></div><div class="field"><label class="sr-only" for="nt-when">Time</label><select class="select" id="nt-when"><option>Any time</option><option>Last 24 hours</option><option>Last 7 days</option><option>Last 30 days</option></select></div><span class="grow"></span><button class="btn sm" type="button" data-action="nt-read-all" ${unreadN && !empty ? '' : 'disabled aria-disabled="true"'}>Mark all read</button></div>`;
  const bulk = st === 'bulk' ? `<div class="nt-bulk" role="region" aria-label="Bulk actions"><span><b>3 selected</b></span><div class="row"><button class="btn sm" type="button" data-action="nt-bulk" data-msg="3 marked read">Mark read</button><button class="btn sm" type="button" data-action="nt-bulk" data-msg="3 marked unread">Mark unread</button><button class="btn sm ghost" type="button" data-action="nt-bulk" data-msg="Selection cleared">Clear selection</button></div></div>` : '';
  let main;
  if (empty) {
    const [t, d] = NT_EMPTY[tab];
    main = `<section class="panel">${filters}<div class="state-box">${(tab === 'unread' ? ic.check : ic.inbox).replace('<svg', '<svg class="big"')}<h2>${t}</h2><p>${d}</p>${tab === 'all' ? `<a class="btn" href="${o('/settings/profile?state=notifications')}">Choose what you are told about</a>` : `<a class="btn" href="${o('/notifications')}">Show all notifications</a>`}</div></section>`;
  }
  else {
    const selAll = `<div class="nt-head"><label class="checkbox"><input type="checkbox" ${st === 'bulk' ? 'checked' : ''}><span>Select all on this page</span></label></div>`;
    const pager = `<div class="pager"><span class="grow" role="status">Showing ${from} to ${to} of ${total}</span><a class="btn sm" href="${o('/notifications')}" ${page2 ? '' : 'aria-disabled="true" tabindex="-1" style="pointer-events:none"'}>Previous</a><a class="btn sm" href="${o('/notifications?state=page2')}" ${page2 || shown.length < 7 || total <= 7 ? 'aria-disabled="true" tabindex="-1" style="pointer-events:none"' : ''}>Next</a></div>`;
    main = `<section class="panel">${filters}${bulk}${selAll}<ul class="nt-rows">${shown.map((i, n) => ntRow(i, st === 'bulk' && n < 3)).join('')}</ul>${pager}</section>`;
  }
  return tabs + main;
}
registerScreen({ id: 'notifications', route: '/o/:org/notifications', title: 'Notifications', nav: null, roles: 'all',
  states: ['default', 'unread', 'assigned', 'mentions', 'status', 'sla', 'ai', 'empty', 'unread-empty', 'assigned-empty', 'mentions-empty', 'status-empty', 'sla-empty', 'ai-empty', 'bulk', 'page2', 'loading', 'error'],
  sample: '/o/lumen/notifications', checkRoles: ['developer'],
  render: () => `${pageHead('Notifications', 'Everything that needs you, newest first. You only ever see your own.', `<a class="btn" href="${o('/settings/profile?state=notifications')}">${ic.sliders}Notification settings</a>`, `<a href="${o('/dashboard')}">Dashboard</a> / Notifications`)}${inboxBody()}` });

document.addEventListener('change', e => {
  if (e.target.id === 'pf-tabsel') setState(e.target.value);
  if (e.target.id === 'nt-tabsel') { const { params } = parse(); const s = e.target.value; go(o('/notifications') + (s === 'default' ? '' : '?state=' + s)); }
  if (e.target.name === 'pf-mode') { S.modePref = e.target.value; applyPrefs(); savePrefs(); toast('Colour mode saved'); }
  if (e.target.name === 'pf-dens') { S.density = e.target.value; applyPrefs(); savePrefs(); toast('Density saved'); }
});
