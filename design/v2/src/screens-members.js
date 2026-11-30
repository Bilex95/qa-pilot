/* ==========================================================================
   Members and roles (SCR-19, SCR-31, SCR-32), Security (SCR-33), two factor setup (SCR-48) and the two factor
   step of sign in (SCR-47). Part 3a. Uses the shell helpers of screens-settings.js.
   ========================================================================== */
const membersTabs = cur => `<nav class="tabs set-subtabs" aria-label="Members and roles sections">${[['members', 'Members', '/settings/members'], ['roles', 'Roles', '/settings/roles']].map(([k, l, p]) => `<a class="tab" href="${o(p)}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
const memberRoleName = u => { const c = setCustomOf(u); return c ? c.name : ROLES[setRoleKey(u)]; };
const manageMembers = () => S.role === 'org_admin';

/* ---- Members (SCR-19) ------------------------------------------------------------------------------------------------------ */
function roleSelect(u, off) {
  const custom = setCustomOf(u), key = setRoleKey(u);
  return `<label class="sr-only" for="mr-${u.id}">Role for ${esc(u.name)}</label><select class="select" id="mr-${u.id}" style="width:auto;min-width:170px" data-action="role-change" ${off ? 'disabled' : ''}><optgroup label="Built in roles">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${!custom && k === key ? 'selected' : ''}>${v}</option>`).join('')}</optgroup><optgroup label="Custom roles">${SET_ROLES.map(r => `<option ${custom && custom.id === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</optgroup></select>`;
}
function memberRow(u, manage) {
  const [status, mfa, last] = SET_MEMBER_META[u.id], off = status === 'deactivated', owner = u.id === 'u1';
  const actions = manage ? `<button class="btn sm" data-action="mem-menu" data-id="${u.id}" aria-haspopup="menu" aria-label="Actions for ${esc(u.name)}">Actions${ic.chev.replace('<svg', '<svg width="14" height="14"')}</button>` : '';
  return `<tr class="${off ? 'set-off' : ''}"><td class="title-cell">${who(u.id)}${owner ? '<span class="set-owner">Owner</span>' : ''}</td><td data-label="Email" class="small">${esc(u.email)}</td>
    <td data-label="Role">${manage ? roleSelect(u, off || owner) : memberRoleName(u)}${setCustomOf(u) && !manage ? ' <span class="muted small">(custom)</span>' : ''}</td>
    <td data-label="Status">${off ? '<span class="badge st-wont_fix">Deactivated</span>' : '<span class="badge ready"><span class="dot"></span>Active</span>'}</td>
    <td data-label="Two factor" class="small">${off ? 'Not applicable' : mfa ? 'On' : 'Off'}</td><td data-label="Last active" class="small">${last}</td><td class="no-label">${actions}</td></tr>`;
}
function inviteDialogV2(st) {
  const bad = st === 'invite-domain', link = st === 'invite-link';
  return setDialog({ id: 'inv', title: 'Invite people', cls: 'sheet-md', body: `<div class="field ${bad ? 'invalid' : ''}"><label for="inv-email">Email</label><input class="input" id="inv-email" type="email" value="${bad ? 'guest@partner-studio.test' : link ? 'nadia.haddad@lumenfreight.test' : ''}" ${bad ? 'aria-invalid="true" aria-describedby="inv-email-e"' : ''}>${bad ? fieldErr('inv-email-e', 'partner-studio.test is not an allowed email domain (email_domain_not_allowed). Allowed: ' + SET_DOMAINS.join(', ') + '. Change the list under Security.') : ''}</div>
    <div class="field"><label for="inv-role">Role</label><select class="select" id="inv-role"><optgroup label="Built in roles">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === 'developer' ? 'selected' : ''}>${v}</option>`).join('')}</optgroup><optgroup label="Custom roles">${SET_ROLES.map(r => `<option>${r.name}</option>`).join('')}</optgroup></select><div class="hint">You can change the role later. Custom roles are listed under Roles.</div></div>
    ${link ? `<div class="banner ok">${ic.check}<div>Invitation created. Copy the link and send it yourself. It works once and expires in 7 days. This is the only time the link is shown.</div></div><div class="copy-row"><label class="sr-only" for="inv-link">Invite link</label><input class="input" id="inv-link" readonly value="https://qapilot.test/invite/k7Qm2vX9pL4w"><button class="btn" data-action="toast" data-msg="Link copied">${ic.copy}Copy</button></div>` : ''}`,
  foot: `<button class="btn" data-action="set-close">${link ? 'Done' : 'Cancel'}</button>${link ? '' : '<button class="btn primary" data-action="mem-invite-create">Create invite link</button>'}` });
}
function memberDialog(st) {
  const name = n => `<b>${n}</b>`;
  if (st === 'invite' || st === 'invite-link' || st === 'invite-domain') return inviteDialogV2(st);
  if (st === 'deactivate' || st === 'deactivate-last-admin') {
    const last = st === 'deactivate-last-admin';
    return setDialog({ id: 'da', title: last ? 'Deactivate Amara Okafor?' : 'Deactivate Priya Raman?', cls: 'sheet-md', body: last
      ? `<div class="banner error" role="alert">${ic.alert}<div><b>This is the last active Org Admin.</b> A workspace always needs one (last_admin). Amara Okafor is also the owner, so ownership must be transferred first. Make another person an Org Admin, then try again.</div></div>`
      : `<p>${name('Priya Raman')} is signed out at once and every API key they created is revoked. They cannot sign in to this workspace until you reactivate them.</p><ul class="set-list"><li>Their bugs, comments and history stay and keep their name.</li><li>They no longer appear as an assignee option.</li><li>Reactivating restores the same role.</li></ul>`,
    foot: `<button class="btn" data-action="set-close">${last ? 'Close' : 'Cancel'}</button><button class="btn danger-solid" ${last ? 'disabled aria-disabled="true"' : 'data-action="mem-deactivate-confirm"'}>Deactivate member</button>` });
  }
  if (st === 'transfer' || st === 'transfer-error' || st === 'transfer-no-admin') {
    const none = st === 'transfer-no-admin', bad = st === 'transfer-error';
    return setDialog({ id: 'tr', title: 'Transfer ownership', cls: 'sheet-md', body: `<div class="banner warn">${ic.alert}<div>You stay an Org Admin, but you stop being the owner. Only the owner can delete the workspace or transfer it again. This is recorded in the audit log.</div></div>
      ${none ? `<div class="banner error" role="alert">${ic.alert}<div><b>There is no one to transfer to.</b> The new owner must be an active Org Admin. Make a member an Org Admin first.</div></div>` : ''}
      ${bad ? `<div class="banner error" role="alert">${ic.alert}<div>The password or the code is not correct. Ownership did not change.</div></div>` : ''}
      <div class="field"><label for="tr-to">New owner</label><select class="select" id="tr-to" ${none ? 'disabled' : ''}>${none ? '<option>No active Org Admin</option>' : '<option>Arjun Mehta (Org Admin)</option>'}</select></div>
      <div class="field"><label for="tr-word">Type <span class="mono">transfer</span> to confirm</label><input class="input mono" id="tr-word" autocomplete="off" data-confirm-word="transfer" value="${bad ? 'transfer' : ''}" ${none ? 'disabled' : ''}></div>
      <div class="grid g2"><div class="field"><label for="tr-pass">Your password</label><input class="input" id="tr-pass" type="password" autocomplete="current-password" ${bad ? 'aria-invalid="true"' : ''}></div><div class="field"><label for="tr-code">Two factor code</label><input class="input mono" id="tr-code" inputmode="numeric" maxlength="6" placeholder="6 digits" autocomplete="one-time-code"></div></div>`,
    foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-confirm-btn data-action="mem-transfer-confirm" ${bad ? '' : 'disabled aria-disabled="true"'}>Transfer ownership</button>` });
  }
  if (st === 'reset-mfa') return setDialog({ id: 'rm', title: 'Reset two factor for Tomás Silva?', cls: 'sheet-md', body: `<p>Use this when ${name('Tomás Silva')} lost their device and has no recovery codes. Their authenticator is removed and their recovery codes stop working.</p><ul class="set-list"><li>They sign in with their password only, until they set two factor up again.</li><li>If the workspace requires two factor, they are asked to set it up on their next sign in.</li><li>The reset is recorded in the audit log.</li></ul>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="mem-reset-confirm">Reset two factor</button>` });
  if (st === 'revoke-sessions') return setDialog({ id: 'rs', title: 'End all sessions for Diego Alvarez?', cls: 'sheet-md', body: `<p>${name('Diego Alvarez')} has 2 active sessions: Chrome on Windows and Safari on iPhone. Both end within 15 minutes, and a new sign in is needed.</p><p class="hint">Their password and role do not change.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="mem-revoke-confirm">End sessions</button>` });
  return '';
}
function membersBody() {
  const manage = manageMembers(), st = S.state;
  const none = st === 'search-empty';
  const rows = none ? '' : USERS.map(u => memberRow(u, manage)).join('');
  return `${manage ? '' : roNote('You can see who is in the workspace. Only an Org Admin changes roles, invites people or deactivates them.')}
    <div class="set-cards"><section class="panel"><div class="filters"><label class="sr-only" for="m-q">Search members</label><input class="input search-f" id="m-q" placeholder="Search by name or email" value="${none ? 'zzz' : ''}"><label class="sr-only" for="m-r">Role</label><select class="select" id="m-r"><option>All roles</option>${Object.values(ROLES).map(r => `<option>${r}</option>`).join('')}${SET_ROLES.map(r => `<option>${r.name}</option>`).join('')}</select><label class="sr-only" for="m-s">Status</label><select class="select" id="m-s"><option>Any status</option><option>Active</option><option>Deactivated</option></select></div>
      ${none ? `<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No members match "zzz"</h2><p>Check the spelling, or clear the search and the filters.</p><a class="btn" href="${o('/settings/members')}">Clear search</a></div>` : `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Two factor</th><th>Last active</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div><div class="pager"><span class="grow">${USERS.length} members, ${USERS.length - 1} active. Deactivated people stay in history with their name.</span></div>`}</section>
    <section class="panel"><div class="panel-head"><h2>Pending invitations</h2></div><div class="table-wrap"><table class="t stackable"><tbody>${SET_PENDING.map(([em, role, exp, blocked]) => `<tr><td class="title-cell">${em}</td><td data-label="Role">${role}</td><td data-label="Expires" class="small">${exp}</td><td data-label="Status" class="small">${blocked ? '<span class="badge blocked">Domain not allowed</span>' : '<span class="badge st-new">Waiting</span>'}</td><td class="no-label">${manage ? `<button class="btn ghost sm" data-action="toast" data-msg="Invitation revoked" aria-label="Revoke invitation for ${em}">Revoke</button>` : ''}</td></tr>`).join('')}</tbody></table></div><div class="panel-body"><p class="hint">An invitation to a domain that is not on the allowed list under Security cannot be accepted. Add the domain, or revoke the invitation.</p></div></section></div>${memberDialog(st)}`;
}
SET_BODIES.members = membersBody;
const MEMBER_STATES = ['default', 'search-empty', 'invite', 'invite-link', 'invite-domain', 'deactivate', 'deactivate-last-admin', 'transfer', 'transfer-error', 'transfer-no-admin', 'reset-mfa', 'revoke-sessions', 'loading', 'error', 'denied'];
registerScreen({ id: 'members', route: '/o/:org/settings/members', title: 'Members and roles', nav: 'members', roles: R_OAQL, states: MEMBER_STATES, sample: '/o/lumen/settings/members', checkRoles: ['org_admin', 'qa_lead', 'viewer'],
  render: () => settingsPage('members', { tabs: membersTabs('members'), body: membersBody, skeleton: 'table', crumb: 'Members and roles', title: 'Members and roles', sub: manageMembers() ? 'Invite people, choose what each person can do, and keep access under control.' : 'People in this workspace and what their roles allow.', actions: manageMembers() ? `<button class="btn" data-action="mem-transfer">Transfer ownership</button><button class="btn primary" data-action="mem-invite">${ic.plus}Invite people</button>` : '' }) });
registerNav({ id: 'members', group: 'Workspace', order: 10, label: 'Members', icon: ic.users, path: '/settings/members', show: () => can('member.view') });

/* ---- Roles and the permission grid (SCR-31, SCR-32) --------------------------------------------------------------------------- */
const permRoleNames = letters => PERM_ROLE_LETTERS.filter(([l]) => letters.includes(l)).map(([, k]) => ROLES[k]);
const reserved = k => PERM_AREAS.some(([, ks]) => ks.some(x => x[0] === k && x[3]));
/* mode compare: read only, built in and custom columns. mode edit: a checkbox column for the role being edited. */
function permGrid({ mode, role, lacks = [], off }) {
  const edit = mode === 'edit', mine = role ? role.keys : [];
  const why = k => reserved(k) ? 'Reserved to Org Admin. A custom role can never hold this.' : lacks.includes(k) ? 'You do not hold this permission, so you cannot give it.' : '';
  const dis = k => off || !!why(k);
  const cols = edit ? 5 + 2 : 5 + 1 + SET_ROLES.length;
  const head = `<tr><th scope="col">Permission</th>${PERM_ROLE_LETTERS.map(([, k]) => `<th class="role" scope="col">${ROLES[k]}</th>`).join('')}${edit ? '<th class="role" scope="col">This role</th>' : SET_ROLES.map(r => `<th class="role" scope="col">${esc(r.name)}</th>`).join('')}${edit ? '' : ''}</tr>`;
  const yn = on => on ? '<span class="yes">Yes</span>' : '<span class="no">No</span>';
  const desk = PERM_AREAS.map(([area, keys]) => `<tr class="perm-area"><th colspan="${cols}" scope="colgroup"><div class="row between"><span>${area}</span>${edit && !off ? `<label class="checkbox"><input type="checkbox" data-action="perm-area" data-area="${area}">Select all in ${area}</label>` : ''}</div></th></tr>${keys.map(([k, d, letters]) => `<tr class="${dis(k) && edit ? 'locked' : ''}"><td class="pk"><span class="perm-key">${k}</span><div class="small muted">${d}</div>${edit && why(k) ? `<div class="perm-why">${ic.lock}<span>${why(k)}</span></div>` : ''}</td>${PERM_ROLE_LETTERS.map(([l]) => `<td class="ck">${yn(letters.includes(l))}</td>`).join('')}${edit ? `<td class="ck"><label class="checkbox"><input type="checkbox" data-perm="${k}" data-area="${area}" ${mine.includes(k) && !lacks.includes(k) ? 'checked' : ''} ${dis(k) ? 'disabled' : ''}><span class="sr-only">Allow ${k}</span></label></td>` : SET_ROLES.map(r => `<td class="ck">${yn(r.keys.includes(k))}</td>`).join('')}</tr>`).join('')}`).join('');
  const mob = PERM_AREAS.map(([area, keys]) => `<h3>${area}</h3>${edit && !off ? `<label class="checkbox"><input type="checkbox" data-action="perm-area" data-area="${area}">Select all in ${area}</label>` : ''}<ul>${keys.map(([k, d, letters]) => `<li><span class="perm-key">${k}</span><span class="small">${d}</span><span class="small muted">Built in: ${permRoleNames(letters).join(', ')}</span>${edit ? `<label class="checkbox"><input type="checkbox" data-perm="${k}" data-area="${area}" ${mine.includes(k) && !lacks.includes(k) ? 'checked' : ''} ${dis(k) ? 'disabled' : ''}>Allow for this role</label>${why(k) ? `<span class="perm-why">${ic.lock}<span>${why(k)}</span></span>` : ''}` : `<span class="small">Custom: ${SET_ROLES.filter(r => r.keys.includes(k)).map(r => esc(r.name)).join(', ') || 'none'}</span>`}</li>`).join('')}</ul>`).join('');
  return `<div class="perm-desk"><div class="table-wrap" ${edit && !off ? '' : 'tabindex="0" role="region" aria-label="Permission grid, scrolls sideways"'}><table class="t perm-t"><thead>${head}</thead><tbody>${desk}</tbody></table></div></div><div class="perm-mob">${mob}</div>`;
}
function roleEditor(st) {
  const clash = st === 'editor-clash', exceeds = st === 'editor-exceeds', limited = st === 'editor-limited', builtin = st === 'editor-builtin', isNew = st === 'editor-new', copy = st === 'editor-copy';
  const base = SET_ROLES[0];
  const role = isNew ? { keys: [] } : builtin ? { keys: PERM_AREAS.flatMap(([, ks]) => ks.filter(k => k[2].includes('L')).map(k => k[0])) } : base;
  const lacks = exceeds ? ['member.deactivate', 'audit.export'] : limited ? ['member.deactivate', 'member.reset_mfa', 'audit.export', 'data.export', 'settings.security.manage', 'settings.plan.read', 'role.manage'] : [];
  const title = isNew ? 'New role' : copy ? 'Duplicate role' : builtin ? 'QA Lead (built in)' : `Edit role: ${base.name}`;
  const banners = `${builtin ? `<div class="banner info">${ic.lock}<div><b>Built in roles cannot be changed or deleted</b> (builtin_role_immutable). You can copy this one into a new custom role and change the copy.</div></div>` : ''}
    ${exceeds ? `<div class="banner error" role="alert">${ic.alert}<div><b>You cannot give permissions you do not hold</b> (role_exceeds_creator). member.deactivate and audit.export were switched off. Review the grid and save again.</div></div>` : ''}
    ${limited ? `<div class="banner info">${ic.info}<div>You hold <span class="mono">role.manage</span> through the custom role Role keeper. A role you create never grants more than you have, so the rows you lack are switched off and say why.</div></div>` : ''}
    ${st === 'editor-edit' ? `<div class="banner info">${ic.info}<div>1 member uses this role: Mei Chen. Changes apply on their next request.</div></div>` : ''}`;
  const name = clash ? 'Release manager' : isNew ? '' : copy ? base.name + ' copy' : builtin ? 'QA Lead' : base.name;
  return setDialog({ id: 're', title, cls: 'wide', body: `${banners}
    <div class="grid g2"><div class="field ${clash ? 'invalid' : ''}"><label for="re-name">Name</label><input class="input" id="re-name" value="${name}" maxlength="40" ${builtin ? 'disabled' : ''} ${clash ? 'aria-invalid="true" aria-describedby="re-name-e"' : 'aria-describedby="re-name-h"'}>${clash ? fieldErr('re-name-e', 'A role named Release manager already exists. Names must be unique, 2 to 40 characters.') : '<div class="hint" id="re-name-h">2 to 40 characters, unique in this workspace.</div>'}</div>
      <div class="field"><label for="re-from">Start from</label><select class="select" id="re-from" ${builtin ? 'disabled' : ''}><option>${isNew ? 'Nothing' : 'Keep as it is'}</option>${Object.values(ROLES).map(r => `<option>${r}</option>`).join('')}</select><div class="hint">Copies that role's permissions into the grid. You can change every row.</div></div></div>
    <div class="field"><label for="re-desc">Description</label><input class="input" id="re-desc" value="${builtin ? esc(SET_BUILTIN_DESC.qa_lead) : isNew ? '' : esc(base.desc)}" ${builtin ? 'disabled' : ''}></div>
    ${permGrid({ mode: 'edit', role, lacks, off: builtin })}`,
  foot: `<button class="btn" data-action="set-close">${builtin ? 'Close' : 'Cancel'}</button>${builtin ? `<a class="btn primary" href="${o('/settings/roles?state=editor-copy')}">Copy into a new role</a>` : '<button class="btn primary" data-action="role-save">Save role</button>'}` });
}
function roleDeleteDialog(st) {
  const r = SET_ROLES[0], un = SET_ROLES[1];
  if (st === 'delete-in-use') return setDialog({ id: 'rd', title: `${r.name} is in use`, cls: 'sheet-md', body: `<div class="banner warn" role="alert">${ic.alert}<div><b>This role cannot be deleted yet</b> (role_in_use). 1 member has it: ${who('u7')}. Move them to another role first.</div></div>`, foot: `<button class="btn" data-action="set-close">Close</button><a class="btn primary" href="${o('/settings/roles?state=delete-reassign')}">Move members and delete</a>` });
  if (st === 'delete-reassign') return setDialog({ id: 'rd', title: `Delete ${r.name}`, cls: 'sheet-md', body: `<p>1 member will move to the role you choose. The role is then deleted.</p><div class="who-row">${who('u7')}</div><div class="field"><label for="rd-to">Move them to</label><select class="select" id="rd-to"><optgroup label="Built in roles">${Object.entries(ROLES).map(([k, v]) => `<option ${k === 'developer' ? 'selected' : ''}>${v}</option>`).join('')}</optgroup><optgroup label="Custom roles">${SET_ROLES.filter(x => x.id !== r.id).map(x => `<option>${x.name}</option>`).join('')}</optgroup></select><div class="hint">Mei Chen currently has the permissions of ${r.name}. Check that the new role is enough for their work.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="role-delete-confirm">Move member and delete role</button>` });
  if (st === 'delete-confirm') return setDialog({ id: 'rd', title: `Delete ${un.name}?`, cls: 'sheet-md', body: `<p>No member uses this role, so nothing else changes. This cannot be undone, but you can create the role again.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="role-delete-confirm">${ic.trash}Delete role</button>` });
  return '';
}
function rolesBody() {
  const st = S.state, manage = manageMembers(), none = st === 'empty';
  const customs = none ? [] : SET_ROLES;
  const builtIn = Object.entries(ROLES).map(([k, v]) => `<li><div class="grow"><b>${v}</b> <span class="set-lock">${ic.lock}Built in</span><div class="small muted">${SET_BUILTIN_DESC[k]}</div></div><span class="small">${USERS.filter(u => setRoleKey(u) === k && !setCustomOf(u)).length} members</span><a class="btn sm" href="${o('/settings/roles?state=editor-builtin')}" aria-label="View ${v} permissions">View</a></li>`).join('');
  const custom = customs.length ? customs.map(r => `<li><div class="grow"><b>${esc(r.name)}</b>${r.members.length ? ' <span class="badge st-in_progress">In use</span>' : ''}<div class="small muted">${esc(r.desc)} Based on ${r.from}.</div></div><span class="small">${r.members.length} ${r.members.length === 1 ? 'member' : 'members'}</span>${manage ? `<div class="row"><a class="btn sm" href="${o('/settings/roles?state=editor-edit')}" aria-label="Edit ${esc(r.name)}">Edit</a><a class="btn sm" href="${o('/settings/roles?state=editor-copy')}" aria-label="Duplicate ${esc(r.name)}">Duplicate</a><a class="btn sm danger" href="${o('/settings/roles?state=' + (r.members.length ? 'delete-in-use' : 'delete-confirm'))}" aria-label="Delete ${esc(r.name)}">Delete</a></div>` : ''}</li>`).join('')
    : `<li><div class="state-box" style="width:100%">${ic.users.replace('<svg', '<svg class="big"')}<h2>No custom roles yet</h2><p>The five built in roles cover most teams. Create a custom role when someone needs something in between, for example release work without admin access.</p>${manage ? `<a class="btn primary" href="${o('/settings/roles?state=editor-new')}">${ic.plus}New role</a>` : ''}</div></li>`;
  const dialog = st.startsWith('editor-') ? roleEditor(st) : st.startsWith('delete-') ? roleDeleteDialog(st) : '';
  return `${manage ? '' : roNote('You can see the roles and the permission grid. Only an Org Admin creates, edits or deletes roles.')}
    <div class="set-cards"><section class="panel"><div class="panel-head"><h2>Built in roles</h2><span class="small muted">Five roles, read only</span></div><ul class="set-rolelist">${builtIn}</ul></section>
    <section class="panel"><div class="panel-head"><h2>Custom roles</h2>${manage ? `<a class="btn sm primary" href="${o('/settings/roles?state=editor-new')}">${ic.plus}New role</a>` : ''}</div><ul class="set-rolelist">${custom}</ul><div class="panel-body" style="border-top:1px solid var(--border)"><p class="hint">A custom role never grants more than the person who creates it has. Keys reserved to Org Admin (remove members, transfer ownership, delete the workspace) can never be given. A role in use cannot be deleted until its members are moved.</p></div></section>
    <section class="panel"><div class="panel-head"><h2>Compare the permissions</h2></div><div class="panel-body">${permGrid({ mode: 'compare' })}</div></section></div>${dialog}`;
}
SET_BODIES.roles = rolesBody;
registerScreen({ id: 'roles', route: '/o/:org/settings/roles', title: 'Roles and permissions', nav: 'settings', roles: R_OAQL, states: ['default', 'empty', 'editor-new', 'editor-copy', 'editor-edit', 'editor-limited', 'editor-clash', 'editor-exceeds', 'editor-builtin', 'delete-in-use', 'delete-reassign', 'delete-confirm', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/roles', checkRoles: ['org_admin', 'qa_lead', 'viewer'],
  render: () => settingsPage('members', { tabs: membersTabs('roles'), body: rolesBody, skeleton: 'table', crumb: 'Members and roles / Roles', title: 'Roles and permissions', sub: 'Five built in roles and your own custom roles, with the permission each one holds.', actions: manageMembers() ? `<a class="btn primary" href="${o('/settings/roles?state=editor-new')}">${ic.plus}New role</a>` : '' }) });

/* ---- Security (SCR-33) with sessions ----------------------------------------------------------------------------------------------------- */
function sessionsPanel(list, extra = '') {
  const rows = list.map(s => `<tr><td class="title-cell"><b>${s.device}</b>${s.current ? '<span class="set-this">This device</span>' : ''}</td><td data-label="Place" class="small">${s.place}</td><td data-label="Last active" class="small">${s.last}</td><td class="no-label">${s.current ? '<span class="muted small">Current session</span>' : `<button class="btn sm" data-action="set-signout-one" aria-label="Sign out ${s.device}">Sign out</button>`}</td></tr>`).join('');
  const others = list.filter(s => !s.current).length;
  return `<section class="panel set-sessions"><div class="panel-head"><h2>Active sessions</h2><button class="btn sm" data-action="set-signout-all" ${others ? '' : 'disabled aria-disabled="true"'}>Sign out all other sessions</button></div>${extra}<div class="table-wrap"><table class="t stackable"><thead><tr><th>Device</th><th>Place</th><th>Last active</th><th><span class="sr-only">Action</span></th></tr></thead><tbody>${rows}</tbody></table></div><div class="panel-body">${others ? '' : '<p class="small">You are signed in on this device only.</p>'}<p class="hint">Places are approximate. Only the first part of the network address is kept. Signing out a session ends it within 15 minutes.</p></div></section>`;
}
const mfaCodes = () => `<ol class="mfa-codes" aria-label="Recovery codes">${SET_RECOVERY.map(c => `<li>${c}</li>`).join('')}</ol>`;
function mfaDialog(st) {
  if (st === 'mfa-disable' || st === 'mfa-disable-error') {
    const bad = st === 'mfa-disable-error';
    return setDialog({ id: 'md', title: 'Turn off two factor?', cls: 'sheet-md', body: `<p>Your account goes back to a password only. Your recovery codes stop working. If the workspace requires two factor, you are asked to set it up again.</p>${bad ? `<div class="banner error" role="alert">${ic.alert}<div>The password or the code is not correct (mfa_invalid_code). Two factor is still on.</div></div>` : ''}<div class="field"><label for="md-pass">Your password</label><input class="input" id="md-pass" type="password" autocomplete="current-password" ${bad ? 'aria-invalid="true"' : ''}></div><div class="field"><label for="md-code">Code from your app</label><input class="input mono" id="md-code" inputmode="numeric" maxlength="6" placeholder="6 digits" autocomplete="one-time-code"></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="mfa-disable-confirm">Turn off two factor</button>` });
  }
  if (st === 'mfa-regen') return setDialog({ id: 'mg', title: 'Make new recovery codes?', cls: 'sheet-md', body: `<p>Your 10 current codes stop working at once. You get 10 new single use codes, shown one time.</p><div class="field"><label for="mg-pass">Your password</label><input class="input" id="mg-pass" type="password" autocomplete="current-password"></div><div class="field"><label for="mg-code">Code from your app</label><input class="input mono" id="mg-code" inputmode="numeric" maxlength="6" placeholder="6 digits" autocomplete="one-time-code"></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="mfa-regen-confirm">Make new codes</button>` });
  if (st === 'mfa-regen-done') return setDialog({ id: 'mg', title: 'Your new recovery codes', cls: 'sheet-md', body: `<div class="banner warn">${ic.alert}<div>This is the only time these codes are shown. Each works once. Keep them somewhere safe and apart from your password.</div></div>${mfaCodes()}<div class="row"><button class="btn" data-action="toast" data-msg="Codes copied">${ic.copy}Copy codes</button><button class="btn" data-action="toast" data-msg="Codes downloaded">${ic.download}Download codes</button></div>`, foot: `<button class="btn primary" data-action="set-close">I saved them</button>` });
  return '';
}
function securityBody() {
  const st = S.state, off = st === 'mfa-off', blocked = st === 'blocked', inv = st === 'invalid';
  const bar = { dirty: 'dirty', saving: 'saving', saved: 'saved', invalid: 'error', 'domain-error': 'dirty' }[st] || '';
  const doms = st === 'domains-empty' ? [] : SET_DOMAINS;
  const sess = st === 'sessions-only-this' ? SET_SESSIONS.filter(s => s.current) : SET_SESSIONS;
  const mine = off ? `<div class="banner warn">${ic.alert}<div><b>Two factor is off for your account.</b> Turn it on so a stolen password alone cannot open your workspace.</div></div><div><a class="btn primary" href="${o('/security/setup')}">${ic.lock}Set up two factor</a></div>`
    : `<dl class="set-facts"><dt>Status</dt><dd><span class="badge ready"><span class="dot"></span>On</span> since 4 Nov 2026</dd><dt>Method</dt><dd>Authenticator app (TOTP)</dd><dt>Recovery codes</dt><dd>8 of 10 unused</dd></dl><div class="row"><button class="btn" data-action="mfa-regen">${ic.refresh}Make new recovery codes</button><button class="btn danger" data-action="mfa-disable">Turn off two factor</button></div>`;
  return `<div class="set-cards">
    <section class="panel"><div class="panel-head"><h2>Your two factor sign in</h2></div><div class="panel-body stack">${mine}</div></section>
    <form class="set-cards" data-dirty novalidate onsubmit="return false">
    <section class="panel"><div class="panel-head"><h2>Two factor for everyone</h2></div><div class="panel-body stack">
      ${blocked ? `<div class="banner error" role="alert">${ic.alert}<div><b>Set up your own two factor first.</b> You cannot require it for the workspace until you have it, or you could lock yourself out. <a href="${o('/security/setup')}">Set up two factor</a></div></div>` : ''}
      <div class="ai-sw"><label class="switch"><input type="checkbox" id="sec-req" ${blocked ? 'disabled' : 'checked'} aria-describedby="sec-req-h"><span></span></label><div class="ai-sw-text"><label for="sec-req">Require two factor sign in for every member</label><p id="sec-req-h">7 of 9 active members have it on. The other 2 are asked to set it up on their next sign in and cannot open anything else until they finish.</p></div></div>
      <div class="field"><label for="sec-grace">Grace period</label><select class="select" id="sec-grace" style="max-width:260px" ${blocked ? 'disabled' : ''}><option>None, ask at the next sign in</option><option selected>7 days</option><option>14 days</option><option>30 days</option></select><div class="hint">How long members may keep working before setup is required.</div></div></div></section>
    <section class="panel"><div class="panel-head"><h2>Password rules</h2></div><div class="panel-body stack"><div class="grid g2">
      <div class="field ${inv ? 'invalid' : ''}"><label for="sec-len">Minimum length</label><input class="input" id="sec-len" type="number" value="${inv ? 8 : 12}" min="12" max="64" ${inv ? 'aria-invalid="true" aria-describedby="sec-len-e"' : 'aria-describedby="sec-len-h"'}>${inv ? fieldErr('sec-len-e', 'Use a number from 12 to 64 (password_policy).') : '<div class="hint" id="sec-len-h">12 to 64 characters.</div>'}</div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Must contain</legend><label class="checkbox"><input type="checkbox" checked>An upper case letter</label><label class="checkbox"><input type="checkbox" checked>A lower case letter</label><label class="checkbox"><input type="checkbox" checked>A digit</label><label class="checkbox"><input type="checkbox">A symbol</label></fieldset></div>
      <div class="ai-sw"><label class="switch"><input type="checkbox" id="sec-block" checked aria-describedby="sec-block-h"><span></span></label><div class="ai-sw-text"><label for="sec-block">Refuse passwords from a list of common ones</label><p id="sec-block-h">Applies to new and changed passwords only. Existing passwords still sign in.</p></div></div></div></section>
    <section class="panel"><div class="panel-head"><h2>Allowed email domains</h2></div><div class="panel-body stack">
      ${doms.length ? `<ul class="set-chips" aria-label="Allowed domains">${doms.map(d => `<li class="set-chip">${d}<button class="btn ghost sm" type="button" data-action="toast" data-msg="${d} removed. Save to apply." aria-label="Remove ${d}">${ic.x}</button></li>`).join('')}</ul>` : `<div class="banner info">${ic.info}<div><b>No restriction.</b> Anyone with an invitation can join, whatever their email domain. Add a domain to limit invitations.</div></div>`}
      <div class="set-inline"><div class="field ${st === 'domain-error' ? 'invalid' : ''}"><label for="sec-dom">Add a domain</label><input class="input mono" id="sec-dom" value="${st === 'domain-error' ? 'partner studio' : ''}" placeholder="example.test" ${st === 'domain-error' ? 'aria-invalid="true" aria-describedby="sec-dom-e"' : ''}>${st === 'domain-error' ? fieldErr('sec-dom-e', 'Enter a domain like example.test, without spaces or an @ sign.') : ''}</div><button class="btn" type="button" data-action="toast" data-msg="Domain added. Save to apply.">${ic.plus}Add domain</button></div>
      ${doms.length ? `<div class="banner warn">${ic.alert}<div><b>1 pending invitation is affected.</b> guest@partner-studio.test uses a domain that is not on the list, so it can no longer be accepted. Add partner-studio.test, or revoke the invitation. Existing members are not removed. Up to 20 domains.</div></div>` : '<p class="hint">Up to 20 domains. Existing members are never removed by this list.</p>'}</div></section>
    <section class="panel"><div class="panel-head"><h2>Session length</h2></div><div class="panel-body"><div class="field ${inv ? 'invalid' : ''}"><label for="sec-days">Sign out after</label><div class="set-inline"><input class="input" id="sec-days" type="number" value="${inv ? 45 : 14}" min="1" max="30" style="max-width:120px" ${inv ? 'aria-invalid="true" aria-describedby="sec-days-e"' : 'aria-describedby="sec-days-h"'}><span class="small">days</span></div>${inv ? fieldErr('sec-days-e', 'Use a number from 1 to 30.') : '<div class="hint" id="sec-days-h">1 to 30 days. Each sign in is renewed for 15 minutes at a time inside this limit.</div>'}</div></div></section>
    ${saveBar(bar)}</form>
    ${sessionsPanel(sess)}</div>${mfaDialog(st)}`;
}
SET_BODIES.security = securityBody;
registerScreen({ id: 'settings-security', route: '/o/:org/settings/security', title: 'Security', nav: 'settings', roles: R_OA, states: ['default', 'dirty', 'saving', 'saved', 'invalid', 'blocked', 'mfa-off', 'mfa-disable', 'mfa-disable-error', 'mfa-regen', 'mfa-regen-done', 'domains-empty', 'domain-error', 'sessions-only-this', 'loading', 'error', 'denied'], sample: '/o/lumen/settings/security', checkRoles: ['org_admin', 'viewer'],
  render: () => settingsPage('security', { body: securityBody, sub: 'Two factor sign in, password rules, allowed email domains, session length and your own sessions.' }) });

/* ---- Two factor setup (SCR-48) -------------------------------------------------------------------------------------------------------------- */
const MFA_STEPS = ['Scan', 'Confirm', 'Recovery codes'];
function mfaSetupBody() {
  const st = S.state, gate = st === 'required';
  const step = { default: 1, required: 1, code: 2, 'code-error': 2, verifying: 2, codes: 3, 'codes-saved': 3, done: 3 }[st] || 1;
  const stepper = `<ol class="set-steps" aria-label="Setup steps, step ${step} of 3">${MFA_STEPS.map((l, i) => `<li ${i + 1 === step && st !== 'done' ? 'aria-current="step"' : ''} class="${i + 1 < step || st === 'done' ? 'done' : ''}"><span class="n" aria-hidden="true">${i + 1 < step || st === 'done' ? ic.check.replace('<svg', '<svg width="12" height="12"') : i + 1}</span><span>${l}</span></li>`).join('')}</ol>`;
  const qr = `<div class="mfa-enrol"><div class="mfa-qr" role="img" aria-label="Placeholder for the QR code. The product shows a scannable code here."></div><div class="stack" style="flex:1;min-width:220px"><p class="small"><b>Scan the code</b> with an authenticator app such as your phone's built in one, then continue.</p><p class="small muted">Cannot scan? Type this key into the app by hand:</p><div class="mfa-secret">${SET_MFA_SECRET}</div><div class="hint">Prototype placeholder. This is not a real key.</div></div></div>`;
  let body = '';
  if (step === 1) body = `${gate ? `<div class="banner warn" role="alert">${ic.alert}<div><b>Your workspace requires two factor.</b> Finish this setup to keep working. Nothing else opens until you do.</div></div>` : ''}${qr}<div class="row"><a class="btn primary" href="${o('/security/setup?state=code')}">I scanned it, continue</a>${gate ? `<a class="btn" href="#/login">Sign out</a>` : `<a class="btn" href="${o('/settings/security')}">Cancel</a>`}</div>`;
  if (step === 2) body = `<form class="stack" data-action="mfa-verify" novalidate>${st === 'code-error' ? `<div class="banner error" role="alert">${ic.alert}<div>That code is not right (mfa_invalid_code). Codes change every 30 seconds. Check the time on your phone and try the newest code.</div></div>` : ''}<div class="field ${st === 'code-error' ? 'invalid' : ''}"><label for="mfa-c">6 digit code from the app</label><input class="input mfa-code" id="mfa-c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${st === 'code-error' ? '123456' : st === 'verifying' ? '482913' : ''}" placeholder="000000" ${st === 'verifying' ? 'disabled' : ''} ${st === 'code-error' ? 'aria-invalid="true"' : ''}></div><div class="row"><button class="btn primary" type="submit" ${st === 'verifying' ? 'aria-disabled="true"' : ''}>${st === 'verifying' ? '<span class="spinner" aria-hidden="true"></span>Checking the code' : 'Turn on two factor'}</button><a class="btn" href="${o('/security/setup')}">Back</a></div></form>`;
  if (st === 'codes' || st === 'codes-saved') body = `<div class="banner warn">${ic.alert}<div><b>Save these recovery codes now.</b> They are shown one time. Each works once if you lose your phone. Store them apart from your password.</div></div>${mfaCodes()}<div class="row"><button class="btn" data-action="toast" data-msg="Codes copied">${ic.copy}Copy codes</button><button class="btn" data-action="toast" data-msg="Codes downloaded">${ic.download}Download codes</button></div><label class="checkbox"><input type="checkbox" id="mfa-saved" data-action="mfa-saved" ${st === 'codes-saved' ? 'checked' : ''}>I saved them</label><div><button class="btn primary" id="mfa-finish" data-action="mfa-finish" ${st === 'codes-saved' ? '' : 'disabled aria-disabled="true"'}>Finish</button></div>`;
  if (st === 'done') body = `<div class="banner ok" role="status">${ic.check}<div><b>Two factor is on.</b> From your next sign in, QA Pilot asks for a code after your password.</div></div><div class="row"><a class="btn primary" href="${o('/settings/security')}">Back to security</a><a class="btn" href="${o('/dashboard')}">Go to dashboard</a></div>`;
  const card = `<section class="panel mfa-card"><div class="panel-head"><h2>${st === 'done' ? 'All set' : 'Set up two factor sign in'}</h2></div><div class="panel-body mfa-stages">${st === 'done' ? '' : `<p class="small muted">Step ${step} of 3</p>`}${st === 'done' ? '' : stepper}${body}</div></section>`;
  return card;
}
function scrMfaSetup() {
  const g = stateGate('detail', 'two factor setup');
  const crumbs = `<a href="${o('/settings')}">Settings</a> / Personal / Two factor`;
  if (S.state === 'required') return `<div class="set-gate" role="dialog" aria-modal="true" aria-labelledby="gate-h"><div class="set-gate-in"><a class="brand" href="#/login" style="color:var(--text)">${brandMark}<span>QA Pilot</span></a><h1 id="gate-h">Set up two factor to continue</h1><p class="muted">Lumen Freight requires two factor sign in. Sign out is the only other option.</p>${mfaSetupBody()}</div></div>`;
  return pageHead('Set up two factor', 'Add an authenticator app to your sign in.', '', crumbs) + (g || mfaSetupBody());
}
registerScreen({ id: 'mfa-setup', route: '/o/:org/security/setup', title: 'Set up two factor', nav: 'settings', roles: 'all', states: ['default', 'code', 'code-error', 'verifying', 'codes', 'codes-saved', 'done', 'required', 'loading', 'error'], sample: '/o/lumen/security/setup', checkRoles: ['org_admin', 'viewer'], render: () => scrMfaSetup() });

/* ---- Two factor step of sign in (SCR-47) ----------------------------------------------------------------------------------------------------- */
function scrLoginMfa() {
  const st = S.state, rec = st === 'recovery' || st === 'recovery-error';
  if (st === 'locked') return authLayout(`<div class="auth-card"><h2>Too many attempts</h2><p class="muted">For your safety, sign in is paused.</p><div class="stack" style="margin-top:var(--sp-6)"><div class="banner error" role="alert">${ic.lock}<div><b>Locked for 15 minutes.</b> You entered a wrong code 5 times. Try again at 10:58. If you lost your device, an Org Admin can reset your two factor.</div></div><a class="btn" href="#/login">Back to sign in</a></div></div>`);
  if (st === 'expired') return authLayout(`<div class="auth-card"><h2>This sign in expired</h2><p class="muted">You waited too long to enter the code.</p><div class="stack" style="margin-top:var(--sp-6)"><div class="banner warn" role="alert">${ic.alert}<div>Start again with your password. Nothing was changed.</div></div><a class="btn primary" href="#/login">Back to sign in</a></div></div>`);
  const load = st === 'loading', err = st === 'error' || st === 'recovery-error';
  return authLayout(`<div class="auth-card"><h2>${rec ? 'Use a recovery code' : 'Enter your code'}</h2><p class="muted">${rec ? 'Enter one of the recovery codes you saved. Each works once.' : 'Open your authenticator app and type the 6 digit code for QA Pilot.'}</p>
    <form data-action="login" novalidate>
      ${err ? `<div class="banner error" role="alert">${ic.alert}<div>${rec ? 'That recovery code is not valid or was already used (mfa_invalid_code).' : 'That code is not right (mfa_invalid_code). 2 attempts left before sign in is paused.'}</div></div>` : ''}
      <div class="field ${err ? 'invalid' : ''}"><label for="mfa-l">${rec ? 'Recovery code' : '6 digit code'}</label><input class="input ${rec ? 'mono' : 'mfa-code'}" id="mfa-l" ${rec ? '' : 'inputmode="numeric" maxlength="6" placeholder="000000"'} autocomplete="one-time-code" value="${err ? (rec ? 'demo-0000-zzzz' : '123456') : load ? '482913' : ''}" ${load ? 'disabled' : ''} ${err ? 'aria-invalid="true"' : ''}></div>
      <button class="btn primary" type="submit" ${load ? 'aria-disabled="true"' : ''}>${load ? '<span class="spinner" aria-hidden="true"></span>Checking' : 'Verify and sign in'}</button>
      <div class="row between"><a class="small" href="#/login/mfa${rec ? '' : '?state=recovery'}">${rec ? 'Use the app code instead' : 'Use a recovery code'}</a><a class="small" href="#/login">Back to sign in</a></div>
    </form></div>`);
}
registerScreen({ id: 'login-mfa', route: '/login/mfa', title: 'Two factor sign in', render: () => scrLoginMfa(), states: ['default', 'recovery', 'error', 'recovery-error', 'locked', 'expired', 'loading'], shell: false });

/* ---- Actions ------------------------------------------------------------------------------------------------------------------------------------ */
registerActions((el) => ({
  'mem-invite': () => setState('invite'),
  'mem-invite-create': () => setState('invite-link'),
  'mem-transfer': () => setState('transfer'),
  'mem-menu': () => {
    const id = el.dataset.id, u = user(id), [status, mfa] = SET_MEMBER_META[id], off = status === 'deactivated', owner = id === 'u1';
    const item = (a, t, dis, extra = '') => `<button role="menuitem" data-action="${a}" ${extra} ${dis ? 'disabled aria-disabled="true"' : ''}>${t}</button>`;
    openMenu(el, `<div class="menu-label">${esc(u.name)}</div>${off ? item('mem-reactivate', 'Reactivate') : item('mem-deactivate', 'Deactivate', false, owner ? 'data-last="deactivate-last-admin"' : '')}${item('mem-reset', 'Reset two factor', !mfa || off)}${item('mem-revoke', 'End all sessions', off)}${item('mem-transfer', 'Transfer ownership to this person', owner || off || setRoleKey(u) !== 'org_admin')}`);
  },
  'mem-deactivate': () => { closeMenus(); setState(el.dataset.last || 'deactivate'); },
  'mem-reactivate': () => { closeMenus(); toast('Member reactivated with the same role'); },
  'mem-reset': () => { closeMenus(); setState('reset-mfa'); },
  'mem-revoke': () => { closeMenus(); setState('revoke-sessions'); },
  'mem-deactivate-confirm': () => { toast('Priya Raman deactivated'); setState('default'); },
  'mem-transfer-confirm': () => { toast('Ownership transferred to Arjun Mehta'); setState('default'); },
  'mem-reset-confirm': () => { toast('Two factor reset for Tomás Silva'); setState('default'); },
  'mem-revoke-confirm': () => { toast('Sessions ended for Diego Alvarez'); setState('default'); },
  'role-save': () => { toast('Role saved'); setState('default'); },
  'role-delete-confirm': () => { toast('Role deleted'); setState('default'); },
  'mfa-disable': () => setState('mfa-disable'),
  'mfa-regen': () => setState('mfa-regen'),
  'mfa-disable-confirm': () => { toast('Two factor turned off'); setState('mfa-off'); },
  'mfa-regen-confirm': () => setState('mfa-regen-done'),
  'set-signout-one': () => toast('Session signed out'),
  'set-signout-all': () => { toast('All other sessions signed out'); setState('sessions-only-this'); },
  'mfa-finish': () => { if (!el.disabled) setState('done'); },
}));
document.addEventListener('submit', e => {
  if (e.target.dataset.action === 'mfa-verify') { e.preventDefault(); setState('verifying'); setTimeout(() => { if (parse().params.get('state') === 'verifying') setState('codes'); }, 900); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.action === 'perm-area') {
    document.querySelectorAll(`input[data-perm][data-area="${t.dataset.area}"]:not(:disabled)`).forEach(i => { i.checked = t.checked; });
  }
  if (t.id === 'mfa-saved') { const b = document.getElementById('mfa-finish'); if (b) { b.disabled = !t.checked; b.setAttribute('aria-disabled', String(!t.checked)); } }
});
