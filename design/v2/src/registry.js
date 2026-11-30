/* ==========================================================================
   Registry: shared state and the places other files plug into.
   This file loads first. Screen files call registerScreen, registerNav, registerActions and
   registerAfterRender; adding a file adds screens without editing earlier files.
   ========================================================================== */
const S = { role: 'qa_lead', state: 'default', clean: false, org: 'lumen', theme: 'indigo', modePref: 'light', mode: 'light', density: 'comfortable', motion: 'full', aiOpen: false };
const F = { q: '', project: '', status: '', sev: '', assignee: '', view: 'all', sort: 'updated' };
let selSuite = 's1';
let tabState = {};
let dragKey = null;
let editing = ''; // bug detail inline edit: '', 'title', 'desc', 'steps', 'ea' or 'labels' (also ?edit= in the address)
let lastPath = '';
let current = { slug: 'login' };

const SCREENS = [];
const NAV = [];
const ACTION_FACTORIES = [];
const AFTER_RENDER = {};
const DEFAULT_STATES = ['default', 'empty', 'loading', 'error'];

/* registerScreen({ id, route, title, roles, render, states, nav, shell, sample, checkRoles })
   id         unique name; registering an existing id replaces it (a later part overrides a stub)
   route      '/o/:org/bugs/:key' style pattern; the address is #/o/lumen/bugs/WEB-142
   title      page title (the h1 text is up to render)
   roles      'all' or a list of roles that may open it (informational; render shows the forbidden state)
   render     (params) => html string; params holds the route params, for example { org, key }
   states     names the state switch offers, for example ['default','empty','loading','error'] (default list)
   nav        id of the left navigation entry to highlight (see registerNav)
   shell      false for screens without the app shell (auth screens); default true for /o/ routes
   sample     a concrete path the automated checks open, for example '/o/lumen/bugs/WEB-142'
   checkRoles roles the render check uses for this screen (default ['qa_lead']) */
function registerScreen(def) {
  if (!def.id || !def.route || typeof def.render !== 'function') throw new Error('registerScreen needs id, route and render');
  const segs = def.route.split('/').filter(Boolean);
  const names = [];
  const rx = new RegExp('^/' + segs.map(s => s[0] === ':' ? (names.push(s.slice(1)), '([^/]+)') : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('/') + '$');
  const entry = {
    roles: 'all', states: DEFAULT_STATES, nav: null, shell: def.route.startsWith('/o/'), sample: def.route.replace(/:org/, 'lumen'), checkRoles: ['qa_lead'], title: def.id,
    ...def, rx, names, statics: segs.filter(s => s[0] !== ':').length,
  };
  const i = SCREENS.findIndex(x => x.id === def.id);
  if (i >= 0) SCREENS[i] = entry; else SCREENS.push(entry);
  SCREENS.sort((a, b) => b.statics - a.statics);
}
function matchScreen(path) {
  for (const sc of SCREENS) {
    const m = path.match(sc.rx);
    if (m) { const params = {}; sc.names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); return { sc, params }; }
  }
  return null;
}

/* registerNav({ id, group, label, icon, path, order, show, parent, badge, ai })
   path   '/dashboard' style, below the org; an optional query string is allowed ('/settings?tab=labels')
   show   () => boolean, usually a permission check such as () => can('member.view')
   parent id of another entry; children show as indented links (always, or when the parent is current if parentOnly)
   badge  () => number shown as a count
   ai     true gives the entry the AI accent */
function registerNav(item) {
  const i = NAV.findIndex(x => x.id === item.id);
  const entry = { order: 50, group: '', show: () => true, ...item };
  if (i >= 0) NAV[i] = entry; else NAV.push(entry);
}
const NAV_GROUP_ORDER = ['', 'Bugs', 'Testing', 'Delivery', 'Workspace'];

function registerActions(factory) { ACTION_FACTORIES.push(factory); }
function registerAfterRender(slug, fn) { (AFTER_RENDER[slug] = AFTER_RENDER[slug] || []).push(fn); }

/* Public description for the automated checks and the screenshot script */
window.QAP = {
  screens: () => SCREENS.map(s => ({ id: s.id, route: s.route, title: s.title, roles: s.roles, states: s.states, sample: s.sample, checkRoles: s.checkRoles, nav: s.nav, shell: s.shell })),
  state: () => ({ ...S }),
  themes: ['indigo', 'teal', 'coral'], modes: ['light', 'dark', 'system'], densities: ['comfortable', 'compact'],
};

const o = path => `#/o/${S.org}${path}`;
function parse() {
  const raw = location.hash.slice(1) || '/login';
  const [path, q] = raw.split('?');
  return { path, params: new URLSearchParams(q || '') };
}
function go(hash) { location.hash = hash; }
