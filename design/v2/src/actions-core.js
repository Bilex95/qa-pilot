/* Core actions, toast, menus, modals, forms, drag and drop. Other files add actions with registerActions. */
function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = `toast ${kind}`; t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  t.innerHTML = (kind === 'error' ? ic.alert : ic.check).replace('<svg', '<svg width="16" height="16"') + `<span>${esc(msg)}</span>`;
  document.getElementById('toasts').appendChild(t); setTimeout(() => t.remove(), 3200);
}
function setState(s) { const { path, params } = parse(); params.set('state', s); if (s === 'default') params.delete('state'); const q = params.toString(); location.hash = path + (q ? '?' + q : ''); }
/* role 'menu' for lists of items; 'dialog' for popovers that hold controls (preview settings, notifications) */
/* focus return (step 5a): a menu or dialog remembers the control that opened it and gives focus back when it closes */
let menuOpener = null, modalOpener = null, navOpener = null;
function closeNav() { if (!document.body.classList.contains('nav-open')) return; document.body.classList.remove('nav-open'); const o = navOpener; navOpener = null; if (o && document.contains(o)) o.focus(); }
const restoreFocus = o => {
  const a = document.activeElement; if (a && a !== document.body && document.contains(a)) return;
  let t = o && o.el && document.contains(o.el) ? o.el : (o && o.action ? document.querySelector(`[data-action="${o.action}"]`) : null);
  if (t && typeof t.focus === 'function') t.focus();
};
const openerOf = el => (el && el !== document.body ? { el, action: el.dataset ? el.dataset.action : '' } : null);
function openMenu(anchor, html, role = 'menu', label = '') {
  closeMenus(); menuOpener = openerOf(anchor); const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', role); if (label) m.setAttribute('aria-label', label); m.innerHTML = html; document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(); m.style.top = `${r.bottom + window.scrollY + 4}px`; m.style.left = `${Math.max(8, Math.min(r.left + window.scrollX, window.innerWidth - m.offsetWidth - 8))}px`;
  const first = m.querySelector('button:not([disabled]), a, select'); if (first) first.focus();
  return m;
}
function closeMenus() { const ms = document.querySelectorAll('.menu'); if (!ms.length) return; ms.forEach(m => m.remove()); const o = menuOpener; menuOpener = null; restoreFocus(o); }
function openModal(html) { modalOpener = openerOf(document.activeElement); const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d.firstElementChild); const f = document.querySelector('.modal input:not([disabled]), .modal select, .modal textarea') || document.querySelector('.modal .btn:not(.icon-btn)') || document.querySelector('.modal button'); if (f) f.focus(); }
function closeModal() { const had = document.querySelectorAll('.modal-back').length; document.querySelectorAll('.modal-back').forEach(m => m.remove()); if (S.state === 'invite') setState('default'); if (had) { const o = modalOpener; modalOpener = null; restoreFocus(o); } }
function moveBug(key, to) {
  const b = BUGS.find(x => x.key === key);
  if (!allowedTargets(b).includes(to)) {
    const why = S.role === 'viewer' ? 'Viewers cannot change bugs.' : S.role === 'developer' && b.assignee && b.assignee !== me() ? `${key} is assigned to ${user(b.assignee).name}. Only the assignee can move it.` : `${STATUS_NAME[b.status]} cannot move to ${STATUS_NAME[to]} for your role.`;
    toast(why, 'error'); return false;
  }
  const from = b.status; b.status = to; b.h = 0;
  if (to === 'in_progress' && !b.assignee && S.role === 'developer') b.assignee = me();
  toast(`${key} moved from ${STATUS_NAME[from]} to ${STATUS_NAME[to]}`); return true;
}

registerActions((el, e) => ({
    'open-nav': () => { navOpener = el; document.body.classList.add('nav-open'); setTimeout(() => { const f = document.querySelector('.sidebar a, .sidebar button'); if (f) f.focus(); }, 20); },
    'close-nav': () => closeNav(),
    retry: () => setState('default'),
    toast: () => toast(el.dataset.msg),
    'ai-run': () => { setState('loading'); setTimeout(() => setState(el.dataset.state || 'ai'), 900); },
    'ai-accept': () => { toast(el.dataset.msg || 'Suggestion accepted'); setState('default'); setTimeout(flashSaved, 30); },
    'ai-edit': () => { toast('Suggestion copied into the form for editing'); },
    'ai-discard': () => { toast('Suggestion discarded'); setState('default'); },
    'org-menu': () => openMenu(el, `<div class="menu-label">Your workspaces</div>${ORGS.map(x => `<a href="#/o/${x.slug}/dashboard" role="menuitem">${x.name}${x.slug === S.org ? ' (current)' : ''}</a>`).join('')}<a href="#/onboarding/org" role="menuitem">${ic.plus.replace('<svg', '<svg width="14" height="14"')}Create workspace</a>`),
    'user-menu': () => openMenu(el, `<div class="menu-label">${esc(user(me()).name)}, ${ROLES[S.role]}</div><a href="${o('/settings?state=profile')}" role="menuitem">${ic.user.replace('<svg', '<svg width="14" height="14"')}My profile</a><a href="#/login" role="menuitem">${ic.logout.replace('<svg', '<svg width="14" height="14"')}Sign out</a>`),
    'move-menu': () => { const b = BUGS.find(x => x.key === el.dataset.key); const ok = allowedTargets(b); openMenu(el, `<div class="menu-label">Move ${b.key} to</div>${STATUSES.filter(([k]) => k !== b.status).map(([k, v]) => `<button role="menuitem" data-action="move-to" data-key="${b.key}" data-to="${k}" ${ok.includes(k) ? '' : 'disabled aria-disabled="true"'}>${v}${ok.includes(k) ? '' : ' (not allowed)'}</button>`).join('')}`); },
    'move-to': () => { if (moveBug(el.dataset.key, el.dataset.to)) render(); closeMenus(); },
    transition: () => { if (moveBug(el.dataset.key, el.dataset.to)) render(); },
    'self-assign': () => { const b = BUGS.find(x => x.key === el.dataset.key); b.assignee = me(); toast(`${b.key} assigned to you`); render(); },
    'confirm-delete': () => openModal(`<div class="modal-back" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="del-h" data-stop><div class="modal-head"><h2 id="del-h">Delete this bug?</h2></div><div class="modal-body"><p>The bug disappears from lists and boards. It stays in the audit log.</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" style="background:var(--danger);border-color:var(--danger)" data-action="deleted">Delete bug</button></div></div></div>`),
    deleted: () => { closeModal(); toast('Bug deleted'); go(o('/bugs')); },
    'close-modal': () => closeModal(),
    'edit-start': () => { editing = el.dataset.what; render(); const f = document.querySelector('#e-title, #e-desc, #e-step-1, #e-exp'); if (f) f.focus(); },
    'edit-cancel': () => { editing = ''; render(); },
    invite: () => openModal(inviteDialog(false)),
    'create-invite': () => { closeModal(); openModal(inviteDialog(true)); },
    'new-project': () => openModal(`<div class="modal-back" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="np-h" data-stop><div class="modal-head"><h2 id="np-h">New project</h2><button class="btn ghost icon-btn" data-action="close-modal" aria-label="Close">${ic.x}</button></div><div class="modal-body"><div class="field"><label for="np-n">Name</label><input class="input" id="np-n" placeholder="Warehouse scanner"></div><div class="field"><label for="np-k">Key</label><input class="input mono" id="np-k" placeholder="WHS" maxlength="6"><div class="hint">2 to 6 capital letters. Used in bug ids like WHS-1.</div></div><p class="hint">Environments dev, staging and prod are added for you.</p></div><div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="close-modal">Create project</button></div></div></div>`),
    'new-run': () => openModal(`<div class="modal-back" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="nr-h" data-stop><div class="modal-head"><h2 id="nr-h">New test run</h2><button class="btn ghost icon-btn" data-action="close-modal" aria-label="Close">${ic.x}</button></div><div class="modal-body"><div class="field"><label for="nr-p">Project</label><select class="select" id="nr-p">${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select></div><div class="field"><label for="nr-n">Name</label><input class="input" id="nr-n" value="WEB 2.4.0 regression, round 2"></div><div class="grid g2"><div class="field"><label for="nr-e">Environment</label><select class="select" id="nr-e"><option>staging</option><option>prod</option><option>dev</option></select></div><div class="field"><label for="nr-r">Release</label><select class="select" id="nr-r"><option>WEB 2.4.0</option><option>None</option></select></div></div><fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Suites to include</legend>${SUITES.filter(s => s.project === 'p1').map(s => `<label class="checkbox"><input type="checkbox" checked>${s.name} (${CASES.filter(c => c.suite === s.id).length} cases)</label>`).join('')}</fieldset></div><div class="modal-foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" data-action="start-run">Start run with 9 cases</button></div></div></div>`),
    'start-run': () => { closeModal(); toast('Run started'); go(o('/runs/R-31')); },
    view: () => { F.view = el.dataset.view; refreshBugs(); },
    sort: () => { F.sort = el.dataset.sort; refreshBugs(); },
    'clear-filters': () => { Object.assign(F, { q: '', project: '', status: '', sev: '', assignee: '' }); if (S.state === 'empty') setState('default'); else refreshBugs(); },
    'save-view': () => toast('View saved as "My filters"'),
    'filter-sla': () => { F.view = 'sla'; },
    'pick-suite': () => { e.preventDefault(); selSuite = el.dataset.id; render(); },
    tab: () => {
      tabState[el.dataset.group] = el.dataset.tab;
      if (el.dataset.group === 'settings') { const { path, params } = parse(); params.delete('tab'); params.delete('state'); const q = params.toString(); history.replaceState(null, '', '#' + path + (q ? '?' + q : '')); }
      if (S.state === 'profile') setState('default'); else render();
    },
    'expand-case': () => { tabState.run = tabState.run === el.dataset.id ? '' : el.dataset.id; render(); },
    'set-result': () => { const r = RUNS.find(x => location.hash.includes(x.id)); r.results[el.dataset.id] = el.dataset.res; tabState.run = el.dataset.id; render(); toast(`${el.dataset.id} marked ${el.dataset.res}`); },
}));

document.addEventListener('submit', e => {
  e.preventDefault(); const a = e.target.dataset.action;
  if (a === 'login') go(o('/dashboard'));
  if (a === 'register') go('#/onboarding/org');
  if (a === 'org-setup') go(o('/dashboard'));
  if (a === 'accept-invite') go(o('/dashboard'));
  if (a === 'comment') { toast('Comment posted'); e.target.reset(); }
  if (a === 'edit-title' || a === 'edit-desc' || a === 'edit-labels' || a === 'edit-steps' || a === 'edit-ea') { editing = ''; render(); toast({ 'edit-title': 'Title updated', 'edit-desc': 'Description updated', 'edit-labels': 'Labels updated', 'edit-steps': 'Steps updated', 'edit-ea': 'Results updated' }[a]); flashSaved(); }
  if (a === 'submit-bug') { toast('WEB-143 saved'); go(o('/bugs/WEB-142')); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.action === 'filter' && el.tagName === 'INPUT') { F[el.dataset.f] = el.value; refreshBugs(el.id); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'role-select') { S.role = el.value; try { localStorage.setItem('qap-role', S.role); } catch (err) {} const { path, params } = parse(); params.delete('role'); const q = params.toString(); history.replaceState(null, '', '#' + path + (q ? '?' + q : '')); render(); toast(`Viewing as ${ROLES[S.role]}`); }
  if (el.id === 'dev-state') setState(el.value);
  if (el.dataset.action === 'filter' && el.tagName === 'SELECT') { F[el.dataset.f] = el.value; refreshBugs(); }
  if (el.dataset.action === 'field-change') toast(`${el.dataset.label} updated`);
  if (el.dataset.action === 'role-change') toast('Role updated');
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeMenus(); closeModal(); closeNav(); if (S.aiOpen) setAiPanel(false); }
  /* below 1024 px the navigation drawer and the AI panel cover the page, so they trap focus like a dialog */
  if (e.key === 'Tab' && window.innerWidth <= 1023 && !document.querySelector('.modal')) {
    const box = document.body.classList.contains('nav-open') ? document.querySelector('.sidebar') : (S.aiOpen ? document.getElementById('ai-drawer') : null);
    if (box) {
      const f = [...box.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')].filter(x => !x.disabled && x.getClientRects().length);
      if (f.length) { const first = f[0], last = f[f.length - 1], a = document.activeElement;
        if (!box.contains(a)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } }
    }
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setAiPanel(!S.aiOpen); }
  if (e.key === 'Enter' && e.target.id === 'gsearch') { F.q = e.target.value; F.view = 'all'; go(o('/bugs')); }
  if (e.key === 'Tab' && document.querySelector('.set-drawer')) { /* audit details drawer (aria-modal): wrap at both ends */
    const f = [...document.querySelectorAll('.set-drawer a[href], .set-drawer button, .set-drawer input, .set-drawer select, .set-drawer textarea')].filter(x => !x.disabled);
    if (f.length) { const first = f[0], last = f[f.length - 1], a = document.activeElement, inside = a && a.closest('.set-drawer');
      if (!inside) { e.preventDefault(); first.focus(); } else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } }
  }
  if (e.key === 'Tab' && document.querySelector('.modal')) {
    const f = [...document.querySelectorAll('.modal button, .modal input, .modal select, .modal textarea, .modal a')].filter(x => !x.disabled);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
function refreshBugs(focusId) {
  const p = document.getElementById('bug-panel'); if (!p) { render(); return; }
  p.innerHTML = bugListInner();
  if (focusId) { const f = document.getElementById(focusId); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
}
/* Tooltip for chart marks */
const tip = document.getElementById('tip');
document.addEventListener('mousemove', e => {
  const t = e.target.closest('[data-tip]');
  if (!t) { tip.style.display = 'none'; return; }
  tip.textContent = t.getAttribute('data-tip'); tip.style.display = 'block';
  tip.style.left = `${Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`;
});

registerAfterRender('board', () => {
  document.querySelectorAll('.card[draggable="true"]').forEach(c => {
    c.addEventListener('dragstart', ev => { dragKey = c.dataset.key; c.classList.add('dragging'); document.getElementById('board').classList.add('dragging'); ev.dataTransfer.setData('text/plain', dragKey); ev.dataTransfer.effectAllowed = 'move';
      const ok = allowedTargets(BUGS.find(x => x.key === dragKey)); document.querySelectorAll('.col').forEach(col => col.dataset.ok = ok.includes(col.dataset.col) ? '1' : '0'); });
    c.addEventListener('dragend', () => { c.classList.remove('dragging'); document.getElementById('board').classList.remove('dragging'); document.querySelectorAll('.col').forEach(col => col.classList.remove('drop-ok', 'drop-no')); });
  });
  document.querySelectorAll('.col').forEach(col => {
    col.addEventListener('dragover', ev => { ev.preventDefault(); col.classList.toggle('drop-ok', col.dataset.ok === '1'); col.classList.toggle('drop-no', col.dataset.ok !== '1'); });
    col.addEventListener('dragleave', () => col.classList.remove('drop-ok', 'drop-no'));
    col.addEventListener('drop', ev => { ev.preventDefault(); const b = BUGS.find(x => x.key === dragKey); if (b && b.status !== col.dataset.col && moveBug(dragKey, col.dataset.col)) render(); else document.querySelectorAll('.col').forEach(x => x.classList.remove('drop-ok', 'drop-no')); });
  });
});
