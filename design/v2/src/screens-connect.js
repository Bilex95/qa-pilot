/* ==========================================================================
   Part 3b, the Connections group of the settings shell: Integrations (SCR-40) and API keys (SCR-44).
   The detail screens SCR-41 to SCR-43 are built later (part 4c); here they are marked stub screens so the
   links from the cards land somewhere. Registering the same ids later replaces the stubs.
   ========================================================================== */
const scopeChip = s => `<span class="key-scope">${s}</span>`;
const canChangeConn = () => S.role === 'org_admin';

/* ---- Integrations list (SCR-40) -------------------------------------------------------------------------------------------- */
const INT_BADGE = { ok: ['ready', 'Connected'], bad: ['at_risk', 'Needs attention'], none: ['', 'Not connected'] };
function intCard(c, status, soon) {
  const [bc, bl] = INT_BADGE[status];
  const badge = soon ? `<span class="badge"><span class="dot"></span>Coming in a later release</span>` : `<span class="badge ${bc}"><span class="dot"></span>${bl}</span>`;
  const edit = canChangeConn();
  let detail, acts = '';
  if (soon) detail = '<p class="small">Not connected. This connection arrives in a later release. The card is here so you can see how it will look.</p>';
  else if (status === 'ok') detail = `<p class="small">${c.ok}</p>`;
  else if (status === 'bad') detail = `<div class="banner warn int-warn">${ic.alert}<div><b>${c.name} needs attention.</b> ${c.bad}</div></div>`;
  else detail = '<p class="small">Not connected. Nothing is sent or received.</p>';
  if (soon) acts = `<button class="btn" disabled aria-disabled="true">Connect ${c.name}</button>`;
  else if (!edit) acts = `<a class="btn" href="${o(c.path)}" aria-label="View details for ${c.name}">View details</a><span class="small muted">Only an Org Admin can change this.</span>`;
  else if (status === 'ok') acts = `<a class="btn" href="${o(c.path)}" aria-label="Manage ${c.name}">Manage</a><button class="btn" type="button" data-action="toast" data-msg="${c.name} answered. The connection works." aria-label="Test ${c.name}">Test</button><a class="btn danger" href="${o('/settings/integrations?state=disconnect')}" aria-label="Disconnect ${c.name}">Disconnect</a>`;
  else if (status === 'bad') acts = `<a class="btn primary" href="${o(c.path)}" aria-label="Reconnect ${c.name}">Reconnect</a><a class="btn danger" href="${o('/settings/integrations?state=disconnect')}" aria-label="Disconnect ${c.name}">Disconnect</a>`;
  else acts = `<a class="btn primary" href="${o(c.path)}" aria-label="Connect ${c.name}">Connect</a>`;
  return `<article class="panel int-card" aria-labelledby="int-${c.id}-h"><div class="int-head"><span class="int-icon" aria-hidden="true">${ic[c.icon]}</span><h2 id="int-${c.id}-h">${c.name}</h2>${badge}</div><p class="small muted">${c.line}</p>${detail}<div class="row int-acts">${acts}</div></article>`;
}
function integrationsBody() {
  const st = S.state, soon = st === 'soon', map = INT_STATUS[st] || INT_STATUS.default;
  const counts = INT_LIST.reduce((a, c) => { a[map[c.id]]++; return a; }, { ok: 0, bad: 0, none: 0 });
  const intro = soon ? `<div class="banner info">${ic.info}<div><b>Connections arrive in a later release.</b> Nothing here is connected and no setting is saved. The cards show the layout that will be used.</div></div>`
    : `<p class="small int-sum" role="status">${counts.ok} connected, ${counts.bad} needs attention, ${counts.none} not connected.</p>`;
  const dlg = st === 'disconnect' ? setDialog({ id: 'int-dc', title: 'Disconnect Slack?', cls: 'sheet-md', body: `<ul class="set-list"><li>QA Pilot stops posting to #qa-alerts at once.</li><li>The stored bot token is deleted and cannot be read again.</li><li>Bugs and releases keep their history. Channel settings are removed.</li></ul><p class="small">You can connect Slack again later and choose the channel again.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="set-close">Disconnect Slack</button>` }) : '';
  return `${canChangeConn() ? '' : roNote('You can see the status of each connection. Only an Org Admin connects, changes or removes them.')}${intro}<div class="int-grid">${INT_LIST.map(c => intCard(c, map[c.id], soon)).join('')}</div>${dlg}`;
}
SET_BODIES.integrations = integrationsBody;
registerScreen({ id: 'integrations', route: '/o/:org/settings/integrations', title: 'Integrations', nav: 'settings', roles: R_OAQL,
  states: ['default', 'connected', 'none', 'soon', 'disconnect', 'loading', 'error', 'denied'],
  sample: '/o/lumen/settings/integrations', checkRoles: ['org_admin', 'qa_lead'],
  render: () => settingsPage('integrations', { body: integrationsBody, skeleton: 'grid' }) });

/* Stub screens for SCR-41 to SCR-43. Part 4c registers the same ids with the real screens. */
function intStubBody(what, slotName) {
  return `<div class="banner info set-stub-note">${ic.info}<div><b>Placeholder.</b> ${what} is built in part 4c of the prototype. The list, the card status and the access rules around it are final.</div></div>${slot(slotName, what + ' arrives in part 4c.')}<div class="row"><a href="${o('/settings/integrations')}">Back to integrations</a></div>`;
}
[['integration-detail', '/o/:org/settings/integrations/:provider', 'Integration details', 'SCR-41, the status, mappings, rules and the test for one connector', '/o/lumen/settings/integrations/github'],
  ['webhooks', '/o/:org/settings/integrations/webhooks', 'Webhooks', 'SCR-42, the webhook list and the create dialog', '/o/lumen/settings/integrations/webhooks'],
  ['webhook-log', '/o/:org/settings/integrations/webhooks/:id', 'Webhook deliveries', 'SCR-43, the delivery log of one endpoint', '/o/lumen/settings/integrations/webhooks/wh1']].forEach(([id, route, title, what, sample]) => {
  registerScreen({ id, route, title, nav: 'settings', roles: R_OAQL, states: SET_STATES, sample, checkRoles: ['org_admin'],
    render: () => settingsPage('integrations', { crumb: `<a href="${o('/settings/integrations')}">Integrations</a> / ${title}`, title, sub: 'Opens from a card on the Integrations list.', body: () => intStubBody(what, 'screen:' + id) }) });
});

/* ---- API keys (SCR-44) --------------------------------------------------------------------------------------------------------------------- */
function keyRow(k) {
  const [bc, bl] = KEY_STATUS[k.status], gone = k.status === 'revoked';
  const acts = gone ? '<span class="muted small">No longer works</span>' : `<div class="row"><a class="btn sm" href="${o('/settings/api-keys?state=rotate')}" aria-label="Rotate ${esc(k.name)}">Rotate</a><a class="btn sm danger" href="${o('/settings/api-keys?state=revoke')}" aria-label="Revoke ${esc(k.name)}">Revoke</a></div>`;
  const narrow = k.status === 'narrowed' ? `<div class="small key-narrow">${ic.alert}<span>Narrowed. <a href="${o('/settings/api-keys?state=narrowed')}">See why</a></span></div>` : '';
  return `<tr class="${gone || k.status === 'expired' ? 'set-off' : ''}"><td class="title-cell"><b>${esc(k.name)}</b><span class="mono small muted">${k.prefix}</span></td>
    <td data-label="Scopes"><div class="row key-scopes">${k.scopes.map(scopeChip).join('')}</div></td><td data-label="Projects" class="small">${k.projects}</td>
    <td data-label="Last used" class="small">${k.last}</td><td data-label="Created by" class="small">${who(k.by)}</td><td data-label="Expires" class="small">${k.exp}</td>
    <td data-label="Status"><span class="badge ${bc}"><span class="dot"></span>${bl}</span>${narrow}</td><td class="no-label">${acts}</td></tr>`;
}
function keyDialog(st) {
  const inv = st === 'create-invalid';
  const scopes = KEY_SCOPES.map(([k, l, d]) => `<label class="key-opt"><input type="checkbox" ${!inv && k === 'read' ? 'checked' : ''}><span><b>${l}</b> <span class="mono small muted">${k}</span><span class="small muted">${d}</span></span></label>`).join('');
  const projects = PROJECTS.map(p => `<label class="checkbox"><input type="checkbox" ${p.key === 'WEB' ? 'checked' : ''}>${p.name}</label>`).join('');
  if (st === 'create' || inv) {
    return setDialog({ id: 'key-new', title: 'Create an API key', cls: 'sheet-md', body: `
      <div class="field ${inv ? 'invalid' : ''}"><label for="k-name">Name</label><input class="input" id="k-name" ${inv ? 'aria-invalid="true" aria-describedby="k-name-e"' : 'aria-describedby="k-name-h"'} placeholder="For example CI results, staging">${inv ? fieldErr('k-name-e', 'Give the key a name so you can tell keys apart later.') : '<div class="hint" id="k-name-h">Shown in the list and in the audit log. Never the secret.</div>'}</div>
      <fieldset class="key-presets"><legend>Start from</legend><div class="row"><button class="btn sm" type="button" data-action="toast" data-msg="Read only selected">Read only</button><button class="btn sm" type="button" data-action="toast" data-msg="CI import selected">CI import</button><button class="btn sm" type="button" data-action="toast" data-msg="Extension capture selected">Extension capture</button><button class="btn sm" type="button" data-action="toast" data-msg="MCP connection selected">MCP connection</button></div></fieldset>
      <fieldset class="key-scopes-f ${inv ? 'invalid' : ''}" ${inv ? 'aria-describedby="k-sc-e"' : ''}><legend>What it may do</legend>${scopes}${inv ? fieldErr('k-sc-e', 'Choose at least one scope. MCP needs Read, and Write if the client may change bugs.') : ''}</fieldset>
      <fieldset><legend>Which projects</legend><label class="checkbox"><input type="radio" name="kp" ${inv ? 'checked' : ''}>All projects</label><label class="checkbox"><input type="radio" name="kp" ${inv ? '' : 'checked'}>Only the projects I choose</label><div class="key-projects">${projects}</div></fieldset>
      <div class="field"><label for="k-exp">Expires</label><select class="select" id="k-exp"><option>In 30 days</option><option selected>In 90 days</option><option>In 1 year</option><option>Never</option></select></div>
      <div class="banner info">${ic.info}<div>A key never has more access than you, now or later. If you lose a role, the key is narrowed to match.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="keyx-create">Create key</button>` });
  }
  if (st === 'secret' || st === 'rotate-secret') {
    const rot = st === 'rotate-secret';
    return setDialog({ id: 'key-secret', title: rot ? 'New secret for Claude connection' : 'Your new API key', cls: 'sheet-md', body: `
      <div class="banner warn" role="alert">${ic.alert}<div><b>Copy this key now.</b> It is shown once. QA Pilot keeps only a fingerprint, so it cannot be shown again. If you lose it, rotate the key.</div></div>
      <div class="key-secret"><code id="key-secret-v">${KEY_FAKE_SECRET}</code><button class="btn" type="button" data-action="keyx-copy">${ic.copy}Copy</button></div>
      <p class="small muted">This is a made up value for the design preview. It is not a working key.</p>
      ${rot ? `<p class="small">The old key keeps working for 24 hours, then stops. Update whatever uses it before then.</p>` : ''}
      <label class="checkbox"><input type="checkbox" id="key-stored" data-action="keyx-stored">I have stored it somewhere safe</label>`, foot: `<button class="btn primary" id="key-done" data-action="set-close" disabled aria-disabled="true">Done</button>` });
  }
  if (st === 'rotate') {
    return setDialog({ id: 'key-rot', title: 'Rotate Claude connection?', cls: 'sheet-md', body: `<p>A new secret is made with the same name, scopes and projects. Anything that uses the old secret must be updated.</p><div class="field"><label for="k-keep">Keep the old secret working for</label><select class="select" id="k-keep" aria-describedby="k-keep-h"><option>Not at all</option><option>1 hour</option><option selected>24 hours</option></select><div class="hint" id="k-keep-h">So you can switch over without a gap. At most 24 hours.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="keyx-rotate">Rotate key</button>` });
  }
  if (st === 'revoke') {
    return setDialog({ id: 'key-rev', title: 'Revoke Triage bot?', cls: 'sheet-md', body: `<div class="banner error">${ic.alert}<div><b>This cannot be undone.</b> Every call that uses this key stops at once and gets a 401 answer.</div></div><p class="small">The key stays in the list as Revoked, so the audit log still makes sense. Create a new key if something still needs access.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="set-close">Revoke key</button>` });
  }
  if (st === 'narrowed') {
    return setDialog({ id: 'key-nar', title: 'Why is Triage bot narrowed?', cls: 'sheet-md', body: `<p>This key was created by <b>Tomás Silva</b>. On 14 Nov 2026 his role changed from QA Lead to QA Engineer. A key never exceeds what its creator can do now.</p><dl class="set-facts"><dt>Still works</dt><dd>Read, and writes a QA Engineer may make</dd><dt>Paused</dt><dd>Anything only a QA Lead may do, such as deleting bugs</dd><dt>Calls refused</dt><dd>403 <span class="mono">api_key_scope_denied</span></dd></dl><p class="small">If the creator is deactivated, the key is refused entirely. Rotate it as yourself to give the integration a key you own.</p>`, foot: `<button class="btn" data-action="set-close">Close</button><a class="btn primary" href="${o('/settings/api-keys?state=rotate')}">Rotate as me</a>` });
  }
  return '';
}
function apiKeysBody() {
  const st = S.state;
  const list = st === 'empty' ? emptyBox(ic.key, 'No API keys yet', 'Create a key for a script, your CI pipeline, the browser extension or an MCP connection. You see the secret once, when you create it.', `<a class="btn primary" href="${o('/settings/api-keys?state=create')}">${ic.plus}Create an API key</a>`)
    : `<section class="panel"><div class="panel-head"><h2>Keys</h2><span class="badge">${KEY_LIST.length} keys</span></div><div class="table-wrap"><table class="t stackable key-t"><thead><tr><th>Name</th><th>Scopes</th><th>Projects</th><th>Last used</th><th>Created by</th><th>Expires</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${KEY_LIST.map(keyRow).join('')}</tbody></table></div></section>`;
  return `<div class="set-cards"><div class="banner info">${ic.info}<div>Keys sign scripts and tools in as you, within your role. Use one per tool. For Claude, ChatGPT or Cursor, see the MCP card in <a href="${o('/settings/ai')}">Settings, AI</a>.</div></div>${list}</div>${keyDialog(st)}`;
}
SET_BODIES['api-keys'] = apiKeysBody;
registerScreen({ id: 'api-keys', route: '/o/:org/settings/api-keys', title: 'API keys', nav: 'settings', roles: R_OA,
  states: ['default', 'empty', 'create', 'create-invalid', 'secret', 'rotate', 'rotate-secret', 'revoke', 'narrowed', 'loading', 'error', 'denied'],
  sample: '/o/lumen/settings/api-keys', checkRoles: ['org_admin'],
  render: () => settingsPage('api-keys', { body: apiKeysBody, skeleton: 'table', actions: S.state === 'empty' ? '' : `<a class="btn primary" href="${o('/settings/api-keys?state=create')}">${ic.plus}Create an API key</a>` }) });

registerActions((el, e) => ({
  'keyx-create': () => setState('secret'),
  'keyx-rotate': () => setState('rotate-secret'),
  'keyx-copy': () => { el.innerHTML = `${ic.check}Copied`; toast('Key copied'); },
  'keyx-stored': () => {},
}));
document.addEventListener('change', e => {
  if (e.target.id !== 'key-stored') return;
  const b = document.getElementById('key-done'); if (!b) return;
  b.disabled = !e.target.checked; b.setAttribute('aria-disabled', String(!e.target.checked));
});
