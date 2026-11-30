/* ==========================================================================
   Part 4c, launch screens: Demo sign in (SCR-74), Restore workspace (SCR-75), Public API docs (SCR-76), the demo banner
   (a change to the shell), the browser extension popup (design review screen `ext-popup`, REQ-191 to REQ-194) and the
   New bug from capture states (SCR-11). All names, keys and addresses are made up.
   ========================================================================== */
const LCH = { demo: false };
const lchPublic = (inner, cls = '') => `<div class="pr-public"><header class="pr-top"><a class="brand" href="#/login">${brandMark}<span>QA Pilot</span></a><nav class="pr-nav" aria-label="Public pages"><a href="#/docs/api">API docs</a><a href="#/pricing">Pricing</a><a href="#/login">Sign in</a>${S.clean ? '' : previewButton()}</nav></header><main id="main" class="pr-main ${cls}" tabindex="-1">${inner}</main>${prFoot}</div>`;

/* ---- Demo banner: shown on every app page when the workspace is the demo ---- */
const lchBanner = () => `<div class="demo-banner" role="region" aria-label="Demo workspace notice">${ic.info}<span><b>Demo workspace.</b> Resets nightly. Do not enter real data.</span><a href="#/demo">About the demo</a></div>`;
function lchSyncDemo() {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  if (p.get('demo') === '1') LCH.demo = true; else if (p.get('demo') === '0') LCH.demo = false;
  if (current.slug === 'dashboard' && S.state === 'demo') LCH.demo = true;
}
function lchApplyBanner() {
  lchSyncDemo(); if (!LCH.demo) return;
  const m = document.querySelector('#app .main'); if (m && !m.querySelector('.demo-banner')) m.insertAdjacentHTML('afterbegin', lchBanner());
}
new MutationObserver(lchApplyBanner).observe(document.getElementById('app'), { childList: true });
{
  const base = SCREENS.find(x => x.id === 'dashboard');
  rpOverride('dashboard', { states: [...base.states, 'demo'], wrap: html => html });
}

/* ---- Demo sign in (SCR-74) ---- */
const LCH_DEMO_ROLES = [
  ['org_admin', 'Manages members, security, AI and integrations. Sees every setting.'],
  ['qa_lead', 'Sets the quality rules, plans releases, reads readiness and approves reports.'],
  ['qa_engineer', 'Writes and runs tests, reports bugs and uses AI to draft them.'],
  ['developer', 'Works the bugs assigned to them and links commits to bugs.'],
  ['viewer', 'Reads dashboards, releases and reports. Changes nothing.'],
];
const LCH_DEMO_STATES = ['default', 'signing-in', 'error', 'rate-limited', 'off'];
function scrDemo() {
  const st = S.state;
  if (st === 'off') return lchPublic(`<div class="panel lc-card"><div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h1>Page not found</h1><p>There is no page at this address. The demo is not switched on in this installation (404 <span class="mono">not_found</span>).</p><div class="row"><a class="btn primary" href="#/login">Sign in</a><a class="btn" href="#/register">Create a workspace</a></div></div></div>`);
  const busy = st === 'signing-in', pick = 'qa_lead';
  const banner = st === 'error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>We could not sign you in.</b> The demo server did not answer. Nothing was changed. Try again in a moment.</div></div>`
    : st === 'rate-limited' ? `<div class="banner error" role="alert">${ic.alert}<div><b>Too many sign ins from your network.</b> Wait a minute, then try again (429 <span class="mono">rate_limited</span>).</div></div>`
      : busy ? `<div class="banner info" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Signing you in as ${ROLES[pick]}.</b> This takes a moment.</div></div>` : '';
  const cards = LCH_DEMO_ROLES.map(([r, d]) => `<li class="panel lc-role"><div class="lc-role-top"><span class="avatar" style="background:var(--brand);color:var(--on-brand)" aria-hidden="true">${initials(user(ME_BY_ROLE[r]).name)}</span><div><h2>${ROLES[r]}</h2><span class="small muted">${esc(user(ME_BY_ROLE[r]).name)}</span></div></div><p>${d}</p><button class="btn ${r === 'qa_lead' ? 'primary' : ''}" data-action="demo-signin" data-role="${r}" ${busy || st === 'rate-limited' ? 'disabled aria-disabled="true"' : ''}>${busy && r === pick ? '<span class="spinner" aria-hidden="true"></span>Signing in' : `Sign in as ${ROLES[r]}`}</button></li>`).join('');
  return lchPublic(`<div class="pr-hero"><h1>Try QA Pilot with the demo workspace</h1><p>Pick a role and you are in with one click. No email and no password. You see a made up company, Lumen Freight, so you can look around freely.</p></div>
    <div class="banner warn" role="note">${ic.alert}<div><b>Demo workspace, resets nightly, do not enter real data.</b> Everything you create is removed at the next reset.</div></div>${banner}
    <ul class="lc-roles" aria-label="Sign in as one of five roles">${cards}</ul>
    <section class="panel" aria-labelledby="lc-demo-h"><div class="panel-head"><h2 id="lc-demo-h">What to know about the demo</h2></div><div class="panel-body"><dl class="set-facts lc-facts"><dt>Nightly reset</dt><dd>Every night at 03:00 UTC the workspace goes back to its starting data. Nothing you create is kept.</dd><dt>AI limits</dt><dd>AI runs on the free default provider. The demo allows 20 AI calls a day, and a limit per network address. A free provider may use what it receives, so type nothing private.</dd><dt>Caps</dt><dd>Uploads and exports are limited in size.</dd><dt>Switched off</dt><dd>Outgoing webhooks, outgoing email and real integrations. You can look at their screens.</dd><dt>Not allowed</dt><dd>Changing a password or an email, creating API keys beyond the demo limits and inviting real email addresses.</dd></dl></div></section>
    <p class="small muted" style="margin:0">Want your own workspace? <a href="#/register">Create a free workspace</a>.</p>`);
}
registerScreen({ id: 'demo', route: '/demo', title: 'Demo sign in', roles: 'all', shell: false, states: LCH_DEMO_STATES, sample: '/demo', checkRoles: ['viewer'], render: () => scrDemo() });

/* ---- Restore workspace (SCR-75) ---- */
const LCH_RS_STATES = ['default', 'restoring', 'restored', 'invalid', 'error', 'signed-out', 'not-owner'];
function scrRestore() {
  const st = S.state;
  const card = (icon, h1, body) => lchPublic(`<div class="panel lc-card"><div class="panel-body stack lc-card-in"><span class="lc-card-ic" aria-hidden="true">${icon}</span><h1>${h1}</h1>${body}</div></div>`);
  const facts = `<dl class="set-facts lc-facts"><dt>Workspace</dt><dd>Lumen Freight</dd><dt>Deleted</dt><dd>3 Nov 2026, by Amara Okafor (the owner)</dd><dt>Removed for good on</dt><dd><b>3 Dec 2026</b>, in 17 days</dd></dl>`;
  if (st === 'restored') return card(ic.check, 'Lumen Freight is back', `<div class="banner ok" role="status">${ic.check}<div><b>The workspace was restored.</b> Every member can open it again. The restore is written to the audit log.</div></div><div class="row"><a class="btn primary" href="${o('/dashboard')}">Open the workspace</a></div>`);
  if (st === 'invalid') return card(ic.lock, 'This restore link cannot be used', `<p>The link was already used, has expired, or was replaced. The answer is the same for all three, so nothing about the workspace is shown (410 <span class="mono">restore_invalid</span>).</p><p class="small muted">A restore link works once and stops on the day the workspace is removed for good. If that day has passed, the data cannot come back.</p><div class="row"><a class="btn primary" href="#/login">Sign in</a><a class="btn" href="#/register">Create a workspace</a></div>`);
  if (st === 'error') return card(ic.alert, 'We could not restore the workspace', `<div class="banner error" role="alert">${ic.alert}<div><b>The server did not answer.</b> Nothing was changed. The workspace is still deleted and can still be restored until 3 Dec 2026.</div></div>${facts}<div class="row"><button class="btn primary" data-action="retry">${ic.refresh}Try again</button></div>`);
  if (st === 'signed-out') return card(ic.lock, 'Sign in as the owner to restore', `<p>Only the owner of a workspace can restore it, and you must be signed in. After you sign in you come back to this page.</p>${facts}<div class="row"><a class="btn primary" href="#/login">Sign in</a></div>`);
  if (st === 'not-owner') return card(ic.lock, 'Only the owner can restore this workspace', `<p>You are signed in as Priya Raman. The owner is Amara Okafor (403 <span class="mono">owner_required</span>). Nothing about the workspace was changed.</p><p class="small muted">Ask the owner to open the restore link from their deletion email.</p><div class="row"><a class="btn" href="#/login">Switch account</a></div>`);
  const busy = st === 'restoring';
  return card(ic.refresh, 'Restore Lumen Freight', `<p>This workspace was deleted. Restoring brings it back exactly as it was, with everything in it. Nothing was removed during the 30 days of waiting.</p>${facts}<ul class="set-list"><li>Only the owner can do this, signed in, with this link.</li><li>The link works once.</li><li>The restore is written to the audit log.</li></ul>${busy ? `<div class="banner info" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Restoring the workspace.</b> This takes a moment.</div></div>` : ''}<div class="row"><button class="btn primary" data-action="rs-restore" ${busy ? 'disabled aria-disabled="true"' : ''}>${busy ? '<span class="spinner" aria-hidden="true"></span>Restoring' : 'Restore workspace'}</button><a class="btn" href="#/login">Not now</a></div>`);
}
registerScreen({ id: 'restore-workspace', route: '/restore-workspace', title: 'Restore workspace', roles: 'all', shell: false, states: LCH_RS_STATES, sample: '/restore-workspace', checkRoles: ['org_admin'], render: () => scrRestore() });

/* ---- Public API docs (SCR-76) ---- */
const LCH_BASE = 'https://api.qapilot.test/api/v1';
const LCH_EPS = [
  ['Bugs', 'GET', '/orgs/{org_id}/bugs', 'read', 'List bugs with filters, newest first.'],
  ['Bugs', 'POST', '/orgs/{org_id}/bugs', 'write', 'Create a bug.'],
  ['Bugs', 'GET', '/orgs/{org_id}/bugs/{bug_ref}', 'read', 'Read one bug by id or by key such as WEB-42.'],
  ['Bugs', 'POST', '/orgs/{org_id}/bugs/{bug_id}/transitions', 'write', 'Move a bug to another status.'],
  ['Bugs', 'POST', '/orgs/{org_id}/bugs/{bug_id}/comments', 'write', 'Add a comment to a bug.'],
  ['Test runs', 'GET', '/orgs/{org_id}/test-runs', 'read', 'List test runs with their counts and pass rate.'],
  ['Test runs', 'GET', '/orgs/{org_id}/test-runs/{run_id}', 'read', 'Read one run with its results.'],
  ['Releases', 'GET', '/orgs/{org_id}/releases', 'read', 'List releases with their readiness.'],
  ['Releases', 'GET', '/orgs/{org_id}/releases/{release_id}/readiness', 'read', 'Read the readiness of a release and its reasons.'],
  ['Dashboard', 'GET', '/orgs/{org_id}/dashboard', 'read', 'Read the dashboard numbers.'],
  ['CI results', 'POST', '/orgs/{org_id}/ci/results', 'ci:write', 'Import a JUnit XML or Playwright JSON file as a test run.'],
  ['Capture drafts', 'POST', '/orgs/{org_id}/capture/drafts', 'capture', 'Send a bug draft from the browser extension.'],
  ['MCP', 'POST', '/mcp', 'mcp', 'Model Context Protocol over streamable HTTP, for AI tools.'],
];
const lchMethod = m => `<span class="badge ${m === 'GET' ? 'tone-blue' : 'ready'} lc-method">${m}</span>`;
const lchEpRow = e => `<tr><td data-label="Method">${lchMethod(e[1])}</td><td data-label="Path"><span class="mono lc-path">${e[2]}</span></td><td data-label="Scope"><span class="key-scope">${e[3]}</span></td><td data-label="What it does" class="small">${e[4]}</td></tr>`;
const lchEpTable = rows => `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Method</th><th>Path</th><th>Scope</th><th>What it does</th></tr></thead><tbody>${rows.map(lchEpRow).join('')}</tbody></table></div>`;
const lchCurl1 = `curl -H "Authorization: Bearer qap_demo_YOUR_KEY" \\\n  "${LCH_BASE}/orgs/YOUR_ORG_ID/bugs?status[]=in_progress&page=1&page_size=2"`;
const lchRes1 = '{\n  "items": [\n    {\n      "id": "00000000-0000-4000-8000-000000000142",\n      "key": "WEB-142",\n      "title": "Checkout total ignores discount code after changing delivery address",\n      "status": "in_progress",\n      "severity": "critical",\n      "priority": "p1",\n      "assignee": { "id": "00000000-0000-4000-8000-0000000000a4", "full_name": "Diego Alvarez", "email": "diego@lumenfreight.test" },\n      "labels": [],\n      "updated_at": "2026-11-15T14:02:11Z",\n      "sla_breached": false\n    }\n  ],\n  "page": 1,\n  "page_size": 2,\n  "total": 1\n}';
const lchCurl2 = `curl -X POST -H "Authorization: Bearer qap_demo_YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"project_id": "YOUR_PROJECT_ID", "title": "Total ignores discount code", "severity": "high"}' \\\n  "${LCH_BASE}/orgs/YOUR_ORG_ID/bugs"`;
const lchRes429 = 'HTTP/1.1 429 Too Many Requests\nRetry-After: 12\nX-Request-ID: 7f3c9a12\nContent-Type: application/json\n\n{\n  "error": {\n    "code": "rate_limited",\n    "message": "Too many requests. Try again in 12 seconds.",\n    "details": {}\n  }\n}';
const lchErrEnv = '{\n  "error": {\n    "code": "validation_error",\n    "message": "The request is not valid.",\n    "details": [ { "loc": ["body", "title"], "msg": "Field required" } ]\n  }\n}';
const LCH_DOC = [
  ['overview', 'Getting started', 'Overview', () => `<p>The QA Pilot API is JSON over https. Fields are snake_case and times are ISO 8601 in UTC. Every response carries an <span class="mono">X-Request-ID</span> header. Quote it when you ask for help.</p>${ixdCode('Base URL: ' + LCH_BASE, 'the base URL')}<p class="small muted">This page is generated from the live OpenAPI document and lists only the public endpoints. <a href="#/docs/api?state=default" data-action="toast" data-msg="The OpenAPI file would download here">Download openapi.json</a></p>`],
  ['auth', 'Getting started', 'Authentication', () => `<p>Send an API key in the Authorization header. An Org Admin creates keys in Settings, API keys. The secret is shown once.</p>${ixdCode('curl -H "Authorization: Bearer qap_demo_YOUR_KEY" ' + LCH_BASE + '/health', 'a request with a key')}<p>A key has a name, scopes, an optional list of projects and an optional expiry. A key never has more access than the person who made it. If that person loses a role, the key is narrowed to match.</p>`],
  ['scopes', 'Getting started', 'Scopes', () => ixdTbl(['Scope', 'What the key can do'], [['<span class="key-scope">read</span>', 'Call GET endpoints. Nothing can change.'], ['<span class="key-scope">write</span>', 'Call write endpoints, within the role of the key owner.'], ['<span class="key-scope">ci:write</span>', 'Only the CI results import.'], ['<span class="key-scope">capture</span>', 'Only the browser extension draft endpoint.'], ['<span class="key-scope">mcp</span>', 'Use the MCP server. Pair it with read, and write if the tool may change bugs.']]) + '<p class="small muted">A call outside the scope of the key answers 403 api_key_scope_denied. A key limited to some projects answers 404 for the others.</p>'],
  ['errors', 'Reference', 'Errors', () => `<p>Every answer that is not a success has the same envelope.</p>${ixdCode(lchErrEnv, 'the error envelope')}${ixdTbl(['Status', 'Code', 'When'], [['401', '<span class="mono">unauthorized</span>', 'The key is missing, expired, revoked or invalid.'], ['403', '<span class="mono">forbidden</span>, <span class="mono">api_key_scope_denied</span>', 'The role or the key scope does not allow it.'], ['404', '<span class="mono">not_found</span>', 'It does not exist, or it belongs to another workspace.'], ['409', '<span class="mono">invalid_transition</span>', 'The workflow does not allow the move.'], ['413', '<span class="mono">payload_too_large</span>', 'The file is over the size limit.'], ['422', '<span class="mono">validation_error</span>, <span class="mono">ci_payload_invalid</span>', 'The body or the query is not valid. details lists each problem.'], ['429', '<span class="mono">rate_limited</span>', 'Too many requests. See Rate limits.'], ['500', '<span class="mono">internal_error</span>', 'Something failed on our side. The message is generic.']])}`],
  ['pagination', 'Reference', 'Pagination', () => `<p>List endpoints take <span class="mono">page</span> (from 1) and <span class="mono">page_size</span> (25 by default, 100 at most) and answer with this shape.</p>${ixdCode('{ "items": [ ], "page": 1, "page_size": 25, "total": 123 }', 'the page shape')}`],
  ['limits', 'Reference', 'Rate limits', () => `<p>Requests are counted per minute and the count is shared across servers.</p>${ixdTbl(['Who', 'Limit', 'Note'], [['A signed in person', '300 requests a minute', 'The default. An Org Admin can change it.'], ['An API key', '120 requests a minute', 'The default, counted for each key.'], ['An MCP connection', '120 requests a minute', 'Counted for the key it uses.'], ['Health, public report pages, the waitlist', 'Lower limits of their own', 'Counted for each network address.'], ['Sign in, password reset, AI features', 'Their own limits', 'Not changed by the limits above.']])}<h3 class="lc-h3">When you reach a limit</h3><p>The answer is 429 with the code <span class="mono">rate_limited</span> and a <span class="mono">Retry-After</span> header. It holds the number of seconds to wait. Wait that long, then try again. Do not retry at once.</p>${ixdCode(lchRes429, 'a 429 answer')}`],
  ['ex-list', 'Endpoints', 'Example: list bugs', () => `<p>Request</p>${ixdCode(lchCurl1, 'the list request')}<p>Response</p>${ixdCode(lchRes1, 'the list response')}<p>Create a bug</p>${ixdCode(lchCurl2, 'the create request')}<p class="small muted">All values here are made up. Use your own key, workspace id and project id.</p>`],
  ...['Bugs', 'Test runs', 'Releases', 'Dashboard', 'CI results', 'Capture drafts', 'MCP'].map(g => ['ep-' + g.toLowerCase().replace(/ /g, '-'), 'Endpoints', g, () => lchEpTable(LCH_EPS.filter(e => e[0] === g))]),
];
const LCH_DOC_STATES = ['default', 'search', 'no-results', 'loading', 'error'];
function lchDocSearch(q) {
  const ql = q.toLowerCase();
  const eps = LCH_EPS.filter(e => (e.join(' ') + ' ' + e[0]).toLowerCase().includes(ql));
  const secs = LCH_DOC.filter(d => d[2].toLowerCase().includes(ql));
  if (!eps.length && !secs.length) return `<section class="panel"><div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No endpoint or section matches "${esc(q)}"</h2><p>Try a shorter word such as bug, run or scope, or clear the search to read everything.</p><button class="btn primary" data-action="lc-clear">Clear the search</button></div></section>`;
  return `<section class="panel" aria-labelledby="lc-res-h"><div class="panel-head"><h2 id="lc-res-h">Search results</h2><button class="btn sm" data-action="lc-clear">Clear the search</button></div><div class="panel-body stack"><p class="small muted" role="status" style="margin:0">${eps.length} endpoints and ${secs.length} sections match "${esc(q)}".</p>${secs.length ? `<ul class="set-list">${secs.map(d => `<li><a href="#lc-doc-${d[0]}" data-action="lc-jump" data-target="lc-doc-${d[0]}">${d[2]}</a> <span class="small muted">in ${d[1]}</span></li>`).join('')}</ul>` : ''}${eps.length ? lchEpTable(eps) : ''}</div></section>`;
}
function scrApiDocs() {
  const st = S.state;
  if (st === 'loading') return lchPublic(`<div class="pr-hero"><h1>API documentation</h1></div>${loadingWrap('detail')}`);
  if (st === 'error') return lchPublic(`<div class="pr-hero"><h1>API documentation</h1></div>${errorBox('the API documentation')}`);
  const q = st === 'search' ? 'bug' : st === 'no-results' ? 'zebra' : '';
  const groups = ['Getting started', 'Reference', 'Endpoints'];
  const nav = `<nav class="lc-doc-nav" aria-label="API sections"><details open><summary>On this page</summary>${groups.map((g, i) => `<div class="lc-doc-g"><b id="lc-g${i}">${g}</b><ul aria-labelledby="lc-g${i}">${LCH_DOC.filter(d => d[1] === g).map(d => `<li><a href="#lc-doc-${d[0]}" data-action="lc-jump" data-target="lc-doc-${d[0]}">${d[2]}</a></li>`).join('')}</ul></div>`).join('')}</details></nav>`;
  const secs = LCH_DOC.map(d => `<details class="panel lc-doc-sec" id="lc-doc-${d[0]}" open><summary><h2>${d[2]}</h2><span class="smp-chev" aria-hidden="true">${ic.chev}</span></summary><div class="ixd-sec-body">${d[3]()}</div></details>`).join('');
  return lchPublic(`<div class="pr-hero"><h1>API documentation</h1><p>Read and write bugs, test runs and releases from your own scripts and tools. Version 1.</p></div>
    <div class="lc-doc"><div class="lc-doc-side">${nav}</div><div class="lc-doc-main"><div class="field lc-doc-search"><label for="lc-q">Search the documentation</label>${ic.search}<input class="input" id="lc-q" type="search" value="${q}" placeholder="For example: bug, scope, retry" autocomplete="off"></div><div id="lc-doc-results">${q ? lchDocSearch(q) : ''}</div><div class="stack">${secs}</div></div></div>`, 'wide');
}
registerScreen({ id: 'api-docs', route: '/docs/api', title: 'API documentation', roles: 'all', shell: false, states: LCH_DOC_STATES, sample: '/docs/api', checkRoles: ['viewer'], render: () => scrApiDocs() });
registerAfterRender('api-docs', () => { if (window.innerWidth <= 640) { document.querySelectorAll('.lc-doc-sec').forEach((d, i) => { if (i > 0) d.open = false; }); const n = document.querySelector('.lc-doc-nav details'); if (n) n.open = false; } });

/* ---- Browser extension popup (design review screen, REQ-191 to REQ-194) ---- */
const XTN_STATES = ['default', 'start', 'capturing', 'sending', 'sent', 'unticked', 'not-signed-in', 'connection-error', 'key-error'];
const XTN_CONSOLE = ['09:58:12 error  PricingError: discount context lost on cart rebuild', '09:58:12 warn   retry GET /api/cart?token=[masked]', '09:58:09 log    cart rebuilt for 3 items', '09:58:05 warn   Authorization: [masked]'];
const XTN_NET = ['POST /api/cart/rebuild  500  412 ms', 'GET  /api/cart?token=[masked]  200  88 ms', 'POST /api/session?code=[masked]  200  141 ms', 'GET  /static/app.js  200  36 ms'];
function xtnPart(id, title, count, lines, on = true) {
  return `<li class="xtn-part"><div class="xtn-part-top"><label class="checkbox"><input type="checkbox" id="xp-${id}" ${on ? 'checked' : ''}><span><b>${title}</b> <span class="small muted">${count}</span></span></label></div>${lines ? `<details class="xtn-prev"><summary>Show what will be sent</summary><pre class="lc-code" tabindex="0" aria-label="${title} that will be sent">${esc(lines.join('\n'))}</pre></details>` : ''}</li>`;
}
function xtnBody(st) {
  const shot = `<div class="xtn-shot" role="img" aria-label="Screenshot of the checkout page, example"><i></i><i></i><i></i><i></i></div>`;
  if (st === 'not-signed-in') return `<div class="stack"><div class="banner info">${ic.info}<div><b>Add your server and key first.</b> The extension only talks to the address you enter, and the key stays in this browser. It is never synced.</div></div><div class="field"><label for="xs-url">QA Pilot address</label><input class="input" id="xs-url" placeholder="https://qapilot.example.test"></div><div class="field"><label for="xs-key">Capture key</label><input class="input" id="xs-key" type="password" autocomplete="off" aria-describedby="xs-key-h"><div class="hint" id="xs-key-h">A key with the Capture scope. Create one in Settings, API keys.</div></div><button class="btn primary" data-action="xtn-state" data-s="start">Save and connect</button></div>`;
  if (st === 'start') return `<div class="stack"><p class="small" style="margin:0">Capture the visible tab. Nothing leaves your browser until you choose Send.</p><div class="xtn-who small muted">Signed in to lumenfreight as Priya Raman</div><button class="btn primary" data-action="xtn-state" data-s="capturing">${ic.img}Capture this tab</button></div>`;
  if (st === 'capturing') return `<div class="stack" role="status"><div class="banner info"><span class="spinner" aria-hidden="true"></span><div><b>Capturing the tab.</b> Taking the screenshot and reading the last 60 seconds of console and network activity.</div></div><div class="sk" style="height:96px"></div><div class="sk sk-line" style="width:70%"></div></div>`;
  if (st === 'sent') return `<div class="stack"><div class="banner ok" role="status">${ic.check}<div><b>Draft created.</b> Nothing is saved as a bug yet. Open it in QA Pilot, review it and choose Save bug.</div></div><a class="btn primary" href="${o('/bugs/new?state=capture')}">Open the draft in QA Pilot</a><button class="btn" data-action="xtn-state" data-s="start">Capture another</button></div>`;
  const sending = st === 'sending', none = st === 'unticked', off = sending || none;
  const err = st === 'connection-error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>Could not reach QA Pilot.</b> The address qapilot.example.test did not answer. Your capture is kept in this popup. Check the address and your connection, then try again.</div></div>`
    : st === 'key-error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>The key was refused.</b> It was revoked, has expired, or has no Capture scope (403 <span class="mono">api_key_scope_denied</span>). Create a new key in Settings, API keys and paste it in the options.</div></div>` : '';
  return `<div class="stack">${err}${sending ? `<div class="banner info" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Sending the draft.</b> Only the ticked parts are sent.</div></div>` : ''}
    <div class="field"><label for="xp-proj">Project</label><select class="select" id="xp-proj"${sending ? ' disabled aria-disabled="true"' : ''}>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select></div>
    <div class="xtn-shotrow">${shot}<button class="btn sm" data-action="toast" data-msg="The annotation editor opens here"${sending ? ' disabled aria-disabled="true"' : ''}>${ic.wand}Annotate</button></div>
    <p class="small" style="margin:0"><b>You decide what is sent.</b> Untick any part.</p>
    <ul class="xtn-parts">${xtnPart('shot', 'Screenshot', 'checkout, 1440 by 900', null, !none)}${xtnPart('con', 'Console, last 60 seconds', '14 entries, 2 masked', XTN_CONSOLE, !none)}${xtnPart('net', 'Network, last 60 seconds', '23 requests, 2 masked', XTN_NET, !none)}${xtnPart('dev', 'Device and page', 'Chrome 131, Windows 11, 1440 by 900', ['Page https://portal.lumenfreight.test/checkout?session=[masked]', 'Browser Chrome 131, Windows 11', 'Viewport 1440 by 900'], !none)}</ul>
    <div class="banner info xtn-mask">${ic.shield}<div><b>Secrets are masked in your browser first.</b> Authorization and cookie headers, query values named token, key, secret, password, auth, session or code, and anything shaped like a key become [masked]. Request and response bodies are not captured.</div></div>
    ${none ? `<p class="small" role="status" style="margin:0;color:var(--danger)">Tick at least one part to send.</p>` : ''}
    <button class="btn primary" data-action="xtn-state" data-s="sending" ${off ? 'disabled aria-disabled="true"' : ''}>${sending ? '<span class="spinner" aria-hidden="true"></span>Sending' : 'Send to QA Pilot'}</button></div>`;
}
registerScreen({ id: 'ext-popup', route: '/extension-popup', title: 'Browser extension popup', roles: 'all', shell: false, states: XTN_STATES, sample: '/extension-popup', checkRoles: ['qa_engineer'],
  render: () => lchPublic(`<div class="pr-hero"><h1>Browser extension popup</h1><p>Design review screen for the QA Pilot capture extension (REQ-191 to REQ-194). The extension is a Chrome Manifest V3 extension loaded as an unpacked extension. It is not part of the web app: this page only shows the popup, which is 360 pixels wide.</p></div>
    <div class="xtn-stage"><section class="xtn-pop" aria-labelledby="xtn-h"><header class="xtn-head">${brandMark}<h2 id="xtn-h">QA Pilot capture</h2><span class="badge"><span class="dot"></span>Extension</span></header><div class="xtn-body">${xtnBody(S.state)}</div></section>
    <div class="xtn-notes"><h2 class="lc-h3">States of the popup</h2><div class="row">${XTN_STATES.map(s => `<a class="btn sm" href="#/extension-popup${s === 'default' ? '' : '?state=' + s}" ${S.state === s ? 'aria-current="true"' : ''}>${s}</a>`).join('')}</div><p class="small muted">The key and the address live in the extension storage only, are never synced, and the extension talks only to the address you set. Revoke the key any time in Settings, API keys.</p></div></div>`, 'wide') });

/* ---- New bug from capture (SCR-11 states capture, capture-ai-off, capture-expired) ---- */
const CAP_STATES = ['capture', 'capture-ai-off', 'capture-expired'];
{
  const base = SCREENS.find(x => x.id === 'bug-new'), orig = base.render;
  registerScreen({ ...base, states: [...base.states, ...CAP_STATES], render: p => {
    const st = S.state;
    if (!CAP_STATES.includes(st)) return orig(p);
    if (st === 'capture-expired') return pageHead('Report a bug', 'This draft came from the browser extension.', '', `<a href="${o('/bugs')}">Bugs</a> / New`) + emptyBox(ic.clock, 'This capture is no longer available', 'A capture draft is kept for a short time and this one has expired (410 draft_expired). Nothing was saved. Capture the page again with the extension, or report the bug by hand.', `<a class="btn primary" href="${o('/bugs/new')}">${ic.plus}Report a bug by hand</a>`);
    S.state = st === 'capture' ? 'ai' : 'default';
    let html = orig(p);
    S.state = st;
    if (!can('bug.create')) return html;
    const draft = `<div class="banner info">${ic.info}<div><b>Draft from the browser extension.</b> Page https://portal.lumenfreight.test/checkout, captured by Priya Raman a few minutes ago. Nothing is saved until you choose Save bug.</div></div>`;
    const capture = `<section class="cap-panel" aria-labelledby="cap-h"><h3 id="cap-h">Captured with the extension</h3>
      <div class="cap-shot-row"><div class="xtn-shot" role="img" aria-label="Captured screenshot of the checkout page, example"><i></i><i></i><i></i><i></i></div><div class="stack" style="gap:var(--sp-2)"><span class="mono small">checkout-summary.png</span><span class="small muted">1440 by 900, captured with the page</span><a class="btn sm" href="${o('/annotate?state=capture')}">${ic.wand}Annotate the screenshot</a></div></div>
      <details class="cap-logs"><summary>Console and network, last 60 seconds (2 of 14 and 2 of 23 masked)</summary><pre class="lc-code" tabindex="0" aria-label="Captured console and network lines">${esc(['Console', ...XTN_CONSOLE, '', 'Network', ...XTN_NET].join('\n'))}</pre></details>
      <div class="banner ok cap-mask">${ic.shield}<div><b>Logs were masked.</b> The extension replaced 4 secret values with [masked] before sending, and the server removed 1 more header from its block list. Request and response bodies were not captured.</div></div></section>`;
    html = html.replace(/<div class="drop">[\s\S]*?<\/div><\/div>/, capture);
    html = html.replace('<div class="grid g2"><div class="field', draft + '<div class="grid g2"><div class="field');
    if (st === 'capture-ai-off') html = html.replace(/<aside class="stack">[\s\S]*<\/aside>/, `<aside class="stack"><section class="panel"><div class="panel-head">${ic.spark}<h3>AI Bug Writer</h3></div><div class="panel-body"><p class="small" style="margin:0"><b>AI is switched off for this workspace.</b> The form works as it is: the capture is attached and you write the title and steps yourself. An Org Admin can switch AI on in Settings, AI.</p></div></section></aside>`);
    return html;
  } });
}
const capHook = () => {
  if (S.state !== 'capture') return;
  const sug = document.querySelectorAll('.ai-panel .suggest');
  aiEnhance(sug[0], { why: 'The capture holds the page address, the error PricingError in the console and a failed request to the cart rebuild call.', inputs: [{ label: 'The captured screenshot' }, { label: 'Console, last 60 seconds (14 entries)' }, { label: 'Network, last 60 seconds (23 requests)' }, { label: 'Page https://portal.lumenfreight.test/checkout' }], conf: 'high' });
  const prev = S.state; S.state = 'ai';
  (AFTER_RENDER['bug-new'] || []).filter(f => f !== capHook).forEach(f => f());
  S.state = prev;
};
registerAfterRender('bug-new', capHook);

registerActions((el, e) => ({
  'demo-signin': () => { setState('signing-in'); const r = el.dataset.role; setTimeout(() => { if (parse().params.get('state') === 'signing-in') go(o('/dashboard') + '?role=' + r + '&demo=1'); }, 900); },
  'rs-restore': () => { setState('restoring'); setTimeout(() => { if (parse().params.get('state') === 'restoring') setState('restored'); }, 900); },
  'xtn-state': () => { const s = el.dataset.s; setState(s); if (s === 'sending') setTimeout(() => { if (parse().params.get('state') === 'sending') setState('sent'); }, 1100); if (s === 'capturing') setTimeout(() => { if (parse().params.get('state') === 'capturing') setState('default'); }, 900); },
  'lc-jump': () => { const t = document.getElementById(el.dataset.target); if (!t) return; e.preventDefault(); if (t.tagName === 'DETAILS') t.open = true; t.scrollIntoView({ behavior: S.motion === 'reduced' ? 'auto' : 'smooth', block: 'start' }); },
  'lc-clear': () => { const q = document.getElementById('lc-q'); if (S.state === 'search' || S.state === 'no-results') setState('default'); else { if (q) { q.value = ''; q.focus(); } document.getElementById('lc-doc-results').innerHTML = ''; } },
}));
document.addEventListener('input', e => {
  if (e.target.id !== 'lc-q') return;
  const r = document.getElementById('lc-doc-results'); if (!r) return;
  const q = e.target.value.trim(); r.innerHTML = q ? lchDocSearch(q) : '';
});
