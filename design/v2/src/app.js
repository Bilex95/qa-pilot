/* ==========================================================================
   App: preferences (brand theme, colour mode, density, motion, role), router, shell, AI panel,
   preview menu, notification menu. Boots on DOMContentLoaded, so screen files may load in any order.
   ========================================================================== */

/* ---- Preferences --------------------------------------------------------- */
const PREF_KEY = 'qap2-prefs';
const THEME_NAMES = { indigo: 'Indigo', teal: 'Teal', coral: 'Coral' };
const MODE_NAMES = { light: 'Light', dark: 'Dark', system: 'System' };
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
    if (THEME_NAMES[p.theme]) S.theme = p.theme;
    if (MODE_NAMES[p.modePref]) S.modePref = p.modePref;
    if (p.density === 'compact' || p.density === 'comfortable') S.density = p.density;
    if (p.motion === 'reduced') S.motion = 'reduced';
    if (ROLES[p.role]) S.role = p.role;
  } catch (e) { /* storage can be blocked; the prototype works without it */ }
}
function savePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify({ theme: S.theme, modePref: S.modePref, density: S.density, motion: S.motion, role: S.role })); } catch (e) { /* ignore */ }
}
function applyPrefs() {
  const r = document.documentElement;
  S.mode = S.modePref === 'system' ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : S.modePref;
  r.dataset.theme = S.theme; r.dataset.mode = S.mode; r.dataset.density = S.density; r.dataset.modePref = S.modePref;
  if (S.motion === 'reduced') r.dataset.motion = 'reduced'; else delete r.dataset.motion;
}
function readParams(params) {
  let changed = false;
  const take = (key, ok, set) => { const v = params.get(key); if (v && ok(v)) { set(v); changed = true; } };
  take('role', v => ROLES[v], v => { S.role = v; });
  take('theme', v => THEME_NAMES[v], v => { S.theme = v; });
  take('mode', v => MODE_NAMES[v], v => { S.modePref = v; });
  take('density', v => v === 'compact' || v === 'comfortable', v => { S.density = v; });
  take('motion', v => v === 'reduced' || v === 'full', v => { S.motion = v; });
  if (changed) { applyPrefs(); savePrefs(); }
}
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => { if (S.modePref === 'system') applyPrefs(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
}

/* ---- Router -------------------------------------------------------------- */
/* focus management for dialogs that are states of a screen (step 5a): focus moves into the dialog when it opens, and back to the
   control that opened it when it closes. Menus and dialogs opened by an action do the same in actions-core.js. */
let dlgOpener = null;
const ctlKey = el => {
  if (!el || el === document.body) return null;
  const label = (el.getAttribute('aria-label') || el.textContent || '').trim();
  if (el.dataset && el.dataset.action) return { action: el.dataset.action, label };
  if (el.tagName === 'A' && el.getAttribute('href')) return { href: el.getAttribute('href'), label };
  return null;
};
const ctlFind = k => { if (!k) return null; if (k.href) return [...document.querySelectorAll('#app a[href]')].find(x => x.getAttribute('href') === k.href && (x.getAttribute('aria-label') || x.textContent || '').trim() === k.label) || null; const all = [...document.querySelectorAll(`[data-action="${k.action}"]`)].filter(x => !x.disabled); return all.find(x => (x.getAttribute('aria-label') || x.textContent.trim()) === k.label) || all[0] || null; };
function manageDialogFocus(prevEl) {
  const dlg = document.querySelector('#app .modal-back .modal, #app .set-drawer');
  if (dlg) {
    const here = location.hash.split('?')[0];
    const wrap = dlg.closest('.modal-back') || dlg;
    if (dlgOpener && dlgOpener.path !== here) dlgOpener = null;
    if (!wrap.contains(prevEl) && !dlgOpener) { dlgOpener = ctlKey(prevEl); if (dlgOpener) dlgOpener.path = here; }
    if (dlg.contains(document.activeElement)) return;
    let t = null; const again = wrap.contains(prevEl) ? ctlKey(prevEl) : null;
    if (again) t = [...dlg.querySelectorAll(`[data-action="${again.action}"]`)].find(x => !x.disabled) || null;
    t = t || dlg.querySelector('input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])') || dlg.querySelector('.btn:not(.icon-btn):not([disabled])') || dlg.querySelector('button:not([disabled]), a[href]');
    if (t) t.focus();
  } else if (dlgOpener) { const t = dlgOpener.path === location.hash.split('?')[0] ? ctlFind(dlgOpener) : null; dlgOpener = null; if (t) t.focus(); }
}
function render() {
  const prevEl = document.activeElement;
  const { path, params } = parse();
  readParams(params);
  S.state = params.get('state') || 'default';
  editing = params.get('edit') || (path === lastPath ? editing : ''); lastPath = path;
  S.clean = params.get('clean') === '1';
  document.body.classList.toggle('clean', S.clean);
  document.body.classList.remove('nav-open');
  document.querySelectorAll('body > .menu, body > .modal-back').forEach(x => x.remove());
  const hit = matchScreen(path);
  let sc = null, p = {};
  if (hit && !(hit.params.org && !ORGS.some(x => x.slug === hit.params.org))) { sc = hit.sc; p = hit.params; if (p.org) S.org = p.org; }
  let html, slug, nav, states, shellOn;
  if (!sc) { slug = 'not-found'; html = scrNotFound(); nav = null; states = ['default']; shellOn = true; }
  else { slug = sc.id; nav = sc.nav; states = sc.states; shellOn = sc.shell; html = sc.render(p); }
  current = { slug, nav, states, title: sc ? sc.title : 'Page not found' };
  const app = document.getElementById('app');
  app.innerHTML = shellOn ? shell(html, nav) : html;
  document.title = `${current.title} | QA Pilot prototype`;
  document.documentElement.dataset.screen = slug;
  (AFTER_RENDER[slug] || []).forEach(fn => fn());
  setAiPanel(S.aiOpen, true);
  window.scrollTo(0, 0);
  manageDialogFocus(prevEl);
}

/* ---- Shell --------------------------------------------------------------- */
const UNREAD = 3;
function avatarVisible(id, size) {
  const u = user(id); const i = USERS.indexOf(u);
  return `<span class="avatar" style="background:${AV[i % AV.length]}${size ? `;width:${size}px;height:${size}px` : ''}">${initials(u.name)}</span>`;
}
const previewButton = () => `<button class="btn preview-btn" data-action="preview-menu" aria-haspopup="dialog" aria-label="Preview, design settings">${ic.sliders}<span class="hide-sm">Preview</span></button>`;
function navHtml(nav) {
  const groups = [...NAV_GROUP_ORDER, ...NAV.map(n => n.group).filter(g => !NAV_GROUP_ORDER.includes(g))].filter((g, i, a) => a.indexOf(g) === i);
  const vis = NAV.filter(n => n.show());
  const link = (n, sub) => {
    const cur = nav === n.id;
    const count = n.badge ? `<span class="count">${n.badge()}</span>` : '';
    return `<a href="${o(n.path)}" class="${n.ai ? 'ai-nav' : ''} ${sub ? 'sub' : ''}" ${cur && !sub ? 'aria-current="page"' : ''}>${n.icon || ''}<span>${n.label}</span>${count}</a>`;
  };
  return groups.map(g => {
    const items = vis.filter(n => n.group === g && !n.parent).sort((a, b) => a.order - b.order);
    if (!items.length) return '';
    return (g ? `<div class="nav-group">${g}</div>` : '') + items.map(n => {
      const kids = vis.filter(k => k.parent === n.id).sort((a, b) => a.order - b.order);
      const showKids = kids.length && (!n.parentOnly || nav === n.id);
      return link(n) + (showKids ? kids.map(k => link(k, true)).join('') : '');
    }).join('');
  }).join('');
}
function shell(inner, nav) {
  const org = ORGS.find(x => x.slug === S.org);
  const meId = me(), meName = user(meId).name;
  return `
  <div class="shell">
    <aside class="sidebar" aria-label="Main navigation">
      <a class="brand" href="${o('/dashboard')}">${brandMark}<span>QA Pilot</span></a>
      <nav class="nav" aria-label="Sections">${navHtml(nav)}</nav>
      <div class="sidebar-foot">AI provider: mock (offline)</div>
    </aside>
    <div class="scrim" data-action="close-nav"></div>
    <div class="main">
      <header class="header">
        <button class="btn ghost icon-btn menu-toggle" data-action="open-nav" aria-label="Open navigation">${ic.menu}</button>
        <button class="org-switch" data-action="org-menu" aria-haspopup="menu" aria-label="${org.initials} ${esc(org.name)}, switch organization"><span class="org-badge">${org.initials}</span> <span class="hide-sm org-name" title="${esc(org.name)}">${esc(org.name)}</span>${ic.chev.replace('<svg', '<svg width="14" height="14"')}</button>
        <div class="search"><label class="sr-only" for="gsearch">Search bugs</label>${ic.search}<input id="gsearch" class="input" placeholder="Search bugs by key or title" data-action="global-search"></div>
        <div class="header-spacer"></div>
        <div class="header-actions">
          ${can('bug.create') ? `<a class="btn primary hide-md hide-sm" href="${o('/bugs/new')}">${ic.plus}Report bug</a>` : ''}
          <button class="ai-btn" data-action="ai-panel" aria-haspopup="dialog" aria-expanded="${S.aiOpen}" aria-controls="ai-drawer" aria-keyshortcuts="Control+K" aria-label="Ask QA Pilot">${ic.spark}<span class="ai-btn-text">Ask QA Pilot</span><kbd aria-hidden="true">Ctrl K</kbd></button>
          <button class="btn ghost icon-btn bell" data-action="notif-menu" aria-haspopup="dialog" aria-label="Notifications, ${UNREAD} unread">${ic.bell}<span class="badge-count">${UNREAD}</span></button>
          ${S.clean ? '' : previewButton()}
          <button class="user-btn" data-action="user-menu" aria-haspopup="menu" aria-label="${initials(meName)} ${esc(meName)}, account menu">${avatarVisible(meId, 32)}</button>
        </div>
      </header>
      <main id="main" class="content ${current.slug === 'board' ? 'wide' : ''}" tabindex="-1">${inner}</main>
    </div>
  </div>
  <aside class="ai-drawer" id="ai-drawer" role="dialog" aria-modal="false" aria-label="Ask QA Pilot">
    <div class="ai-drawer-head">${ic.spark.replace('<svg', '<svg width="20" height="20"')}<h2><span class="ai-text">Ask QA Pilot</span></h2><button class="btn ghost icon-btn" data-action="ai-panel-close" aria-label="Close AI panel">${ic.x}</button></div>
    <div class="ai-drawer-body">
      <div class="field"><label for="ai-q">Ask about bugs, tests or releases</label><input class="input" id="ai-q" placeholder="For example: what is blocking WEB 2.4.0?"></div>
      ${slot('ai-panel', 'The assistant conversation, suggestions with why and confidence, and shortcuts arrive in part 2.')}
    </div>
  </aside>`;
}
function setAiPanel(open, quiet) {
  S.aiOpen = open;
  document.body.classList.toggle('ai-open', open);
  document.querySelectorAll('.ai-btn').forEach(b => b.setAttribute('aria-expanded', String(open)));
  if (quiet) return;
  if (open) { const q = document.getElementById('ai-q'); if (q) setTimeout(() => q.focus(), 60); }
  else { const b = document.querySelector('.ai-btn'); if (b) b.focus(); }
}

/* ---- Preview menu (design preview only) ----------------------------------- */
function previewMenuHtml() {
  const seg = (action, label, options, cur) => `<div class="menu-group"><span class="label small" id="pv-${action}">${label}</span><div class="seg" role="group" aria-labelledby="pv-${action}">${options.map(([v, l, extra]) => `<button type="button" data-action="${action}" data-v="${v}" aria-pressed="${cur === v}">${extra || ''}${l}</button>`).join('')}</div></div>`;
  return `<div class="menu-label">Design preview only. Not part of the product.</div>
    ${seg('set-theme', 'Brand', Object.entries(THEME_NAMES).map(([k, v]) => [k, v, `<span class="swatch"><i class="${k}"></i></span> `]), S.theme)}
    ${seg('set-mode', 'Colour mode', Object.entries(MODE_NAMES), S.modePref)}
    ${seg('set-density', 'Density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], S.density)}
    ${seg('set-motion', 'Motion', [['full', 'Full'], ['reduced', 'Reduced']], S.motion)}
    <div class="menu-group"><label class="label small" for="role-select">View as role</label><select id="role-select" class="select">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === S.role ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="menu-group"><label class="label small" for="dev-state">Screen state</label><select id="dev-state" class="select">${(current.states || ['default']).map(x => `<option ${x === S.state ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="preview-note">Screen <span class="mono">${esc(current.slug)}</span></div>`;
}
function syncPreviewMenu() {
  const cur = { 'set-theme': S.theme, 'set-mode': S.modePref, 'set-density': S.density, 'set-motion': S.motion };
  document.querySelectorAll('.menu .seg button').forEach(b => b.setAttribute('aria-pressed', String(cur[b.dataset.action] === b.dataset.v)));
}

registerActions((el, e) => ({
  'preview-menu': () => openMenu(el, previewMenuHtml(), 'dialog', 'Preview settings'),
  'notif-menu': () => openMenu(el, `<div class="menu-label">Notifications</div><div class="notif-empty">${slot('notifications', 'Unread items, mentions and assignments arrive in part 3.')}</div>`, 'dialog', 'Notifications'),
  'set-theme': () => { S.theme = el.dataset.v; applyPrefs(); savePrefs(); syncPreviewMenu(); },
  'set-mode': () => { S.modePref = el.dataset.v; applyPrefs(); savePrefs(); syncPreviewMenu(); },
  'set-density': () => { S.density = el.dataset.v; applyPrefs(); savePrefs(); syncPreviewMenu(); },
  'set-motion': () => { S.motion = el.dataset.v; applyPrefs(); savePrefs(); syncPreviewMenu(); },
  'ai-panel': () => setAiPanel(!S.aiOpen),
  'ai-panel-close': () => setAiPanel(false),
  'search-open': () => { go(o('/bugs')); setTimeout(() => { const f = document.getElementById('f-q'); if (f) f.focus(); }, 60); },
}));

/* ---- Boot ---------------------------------------------------------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!e.target.closest('.menu') && !e.target.closest('[data-action="move-menu"],[data-action="org-menu"],[data-action="user-menu"],[data-action="preview-menu"],[data-action="notif-menu"]')) closeMenus();
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'close-modal' && e.target.closest('[data-stop]') && el.classList.contains('modal-back')) return;
  for (const f of ACTION_FACTORIES) { const acts = f(el, e); if (acts[a]) { acts[a](); break; } }
});
window.addEventListener('hashchange', render);
function boot() { loadPrefs(); applyPrefs(); render(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
