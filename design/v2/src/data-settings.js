/* Mock data for the settings shell and the Workspace group (part 3a). Fictional workspace Lumen Freight.
   Everything here is invented: addresses use .test or documentation ranges, secrets are obviously fake. */
const SET_GROUPS = ['Workspace', 'Work', 'Connections', 'Personal'];
const R_OA = ['org_admin'], R_OAQL = ['org_admin', 'qa_lead'], R_ALL = ['org_admin', 'qa_lead', 'qa_engineer', 'developer', 'viewer'];
/* The 12 areas (REQ-097). roles: who sees the area (D-091 and the matrix in PERSONAS_AND_ROLES 7.5). ro: roles that see it read only.
   Data and Email are sub pages of General (D-106). 'import' is the one extra entry: a QA Lead has no General area but may import (D-091). */
const SET_AREAS = [
  { id: 'general', group: 'Workspace', label: 'General', path: '/settings/general', roles: R_OA, who: 'an Org Admin', what: 'The workspace name, logo, time zone, data import and export, and email.', part: '' },
  { id: 'import', group: 'Workspace', label: 'Import data', path: '/settings/data/import', roles: ['qa_lead'], who: 'a QA Lead or an Org Admin', what: 'Bring bugs and test cases in from a CSV file.', part: '' },
  { id: 'members', group: 'Workspace', label: 'Members and roles', path: '/settings/members', roles: R_OAQL, ro: ['qa_lead'], who: 'an Org Admin', what: 'Who is in the workspace and what each role can do. A QA Lead can look but not change.', part: '' },
  { id: 'security', group: 'Workspace', label: 'Security', path: '/settings/security', roles: R_OA, who: 'an Org Admin', what: 'Two factor sign in policy, password rules, allowed email domains and session length.', part: '' },
  { id: 'audit', group: 'Workspace', label: 'Audit log', path: '/settings/audit', roles: R_OA, who: 'an Org Admin', what: 'Every change in the workspace, who made it and how.', part: '' },
  { id: 'plan', group: 'Workspace', label: 'Plan and usage', path: '/settings/plan', roles: R_OA, who: 'an Org Admin', what: 'The plan, members, AI usage and storage.', part: '' },
  { id: 'workflow', group: 'Work', label: 'Workflow', path: '/settings/workflow', roles: R_OAQL, who: 'a QA Lead or an Org Admin', what: 'Statuses, transitions and required fields.', part: '3b' },
  { id: 'fields', group: 'Work', label: 'Fields and templates', path: '/settings/fields', roles: R_OAQL, who: 'a QA Lead or an Org Admin', what: 'Custom fields, templates, severity and priority scales, labels.', part: '3b' },
  { id: 'quality', group: 'Work', label: 'SLAs and quality rules', path: '/settings/quality', roles: R_OAQL, who: 'a QA Lead or an Org Admin', what: 'Response times, release readiness rules and auto reopen.', part: '3b' },
  { id: 'ai', group: 'Work', label: 'AI', path: '/settings/ai', roles: R_OAQL, ro: ['qa_lead'], who: 'an Org Admin', what: 'Which AI the workspace uses, keys, switches and limits.', part: '2' },
  { id: 'integrations', group: 'Connections', label: 'Integrations', path: '/settings/integrations', roles: R_OAQL, ro: ['qa_lead'], who: 'an Org Admin', what: 'GitHub, Slack, CI results, Jira and webhooks.', part: '4' },
  { id: 'api-keys', group: 'Connections', label: 'API keys', path: '/settings/api-keys', roles: R_OA, who: 'an Org Admin', what: 'Keys for scripts, CI and MCP connections.', part: '4' },
  { id: 'profile', group: 'Personal', label: 'Profile, notifications and appearance', path: '/settings/profile', roles: R_ALL, who: 'everyone', what: 'Your name, password, two factor, sessions, notifications and theme.', part: '3b' },
];
/* Screen id to area id, so a screen highlights the right entry. Sub pages map to their parent. */
const SET_SCREEN_AREA = {
  'settings-general': 'general', 'settings-data': 'general', 'settings-email': 'general', 'settings-import': 'general',
  members: 'members', roles: 'members', 'settings-security': 'security', 'settings-audit': 'audit', 'settings-plan': 'plan',
  'settings-workflow': 'workflow', 'settings-fields': 'fields', 'settings-quality': 'quality', 'settings-ai': 'ai',
  integrations: 'integrations', 'api-keys': 'api-keys', 'settings-profile': 'profile',
};

/* ---- General ---------------------------------------------------------------------------------------------------- */
const SET_GENERAL = { name: 'Lumen Freight', slug: 'lumen', logo: 'lumen-logo.png', logoKb: 48, accent: 'indigo', tz: 'Europe/Berlin', dateFmt: 'day-month-year', lang: 'en' };
const SET_TZ = ['Europe/Berlin', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney', 'UTC'];
const SET_DATEFMT = [['day-month-year', '16 Nov 2026'], ['month-day-year', 'Nov 16, 2026'], ['iso', '2026-11-16']];
const SET_LANGS = [['en', 'English'], ['de', 'Deutsch (planned, saved for later)'], ['es', 'Espanol (planned, saved for later)']];
const SET_ACCENTS = [['indigo', 'Indigo', 'The default'], ['teal', 'Teal', 'Calm and cool'], ['coral', 'Coral', 'Warm and bold']];

/* ---- Data: export jobs, retention, import preview -------------------------------------------------------------------- */
const SET_EXPORTS = [
  { id: 'ex-1', fmt: 'JSON', by: 'u1', when: '2 hours ago', status: 'ready', size: '18.4 MB', note: 'Link valid for 22 more hours. Only you can download it.' },
  { id: 'ex-2', fmt: 'CSV', by: 'u1', when: '3 days ago', status: 'expired', size: '9.1 MB', note: 'The link expired after 24 hours. Start a new export.' },
];
const SET_EXPORT_STATUS = { queued: ['Queued', 'st-new'], running: ['Running', 'st-in_progress'], ready: ['Ready', 'ready'], expired: ['Expired', 'st-wont_fix'], failed: ['Failed', 'blocked'] };
const SET_IMPORT_FIELDS = ['Title', 'Description', 'Severity', 'Priority', 'Status', 'Component', 'Environment', 'Labels', 'Do not import'];
const SET_IMPORT_COLS = [
  ['Summary', 'Title', 'Matched by header'], ['Details', 'Description', 'Matched by header'], ['Severity', 'Severity', 'Matched by header'],
  ['Prio', 'Priority', 'Matched from the Jira preset'], ['State', 'Status', 'Matched from the Jira preset'], ['Module', 'Component', 'Matched by header'],
  ['Env', 'Environment', 'Matched by header'], ['Reporter note', 'Do not import', 'No match, left out'],
];
/* [row, title, severity, priority, status, reason or ''] The reason is the plain words of the error code import_invalid. */
const SET_IMPORT_ROWS = [
  [2, 'Checkout total ignores gift card', 'High', 'P2', 'New', ''],
  [3, 'Order history export is empty', 'Medium', 'P3', 'New', ''],
  [4, 'Driver map pin jumps on zoom', 'Low', 'P4', 'Triaged', ''],
  [5, '', 'High', 'P2', 'New', 'Title is required'],
  [6, 'Invoice PDF cut off on page two', 'Urgent', 'P2', 'New', 'Severity "Urgent" is not one of Critical, High, Medium, Low'],
  [7, 'Rate quote rounds weight down', 'High', 'P1', 'Reopened', ''],
  [8, 'Login page flickers in dark mode', 'Low', 'P9', 'New', 'Priority "P9" is not one of P1 to P4'],
  [9, 'Webhook retries ignore backoff', 'Medium', 'P3', 'In review', 'Status "In review" does not exist in this project'],
];

/* ---- Email (SMTP) ---------------------------------------------------------------------------------------------------- */
const SET_SMTP = { host: 'smtp.lumenfreight.test', port: '587', user: 'qa-pilot@lumenfreight.test', sender: 'QA Pilot <qa-pilot@lumenfreight.test>', tls: 'starttls' };

/* ---- Members ---------------------------------------------------------------------------------------------------------- */
/* id: [status, two factor on, last active]. u1 is the owner. u9 was deactivated; u10 has no two factor. */
const SET_MEMBER_META = {
  u1: ['active', true, 'Active now'], u2: ['active', true, '12 minutes ago'], u3: ['active', true, '1 hour ago'], u4: ['active', false, 'Yesterday'], u5: ['active', false, '3 days ago'],
  u6: ['active', true, '2 hours ago'], u7: ['active', false, '4 days ago'], u8: ['active', true, 'Yesterday'], u9: ['deactivated', false, '6 weeks ago'], u10: ['active', true, 'Today, 08:40'],
};
/* Arjun Mehta became an Org Admin (audit event ev5), so ownership can be transferred to him. v1 screens keep the old role value. */
const SET_ROLE_OVERRIDE = { u10: 'org_admin' };
const setRoleKey = u => SET_ROLE_OVERRIDE[u.id] || u.role;
const setCustomOf = u => SET_ROLES.find(r => r.members.includes(u.id));
const SET_PENDING = [
  ['tomas.silva@lumenfreight.test', 'QA Engineer', 'Expires 23 Nov 2026', false], ['nadia.haddad@lumenfreight.test', 'Developer', 'Expires 19 Nov 2026', false],
  ['guest@partner-studio.test', 'Viewer', 'Expires 21 Nov 2026', true],
];

/* ---- Roles and the permission grid ------------------------------------------------------------------------------------ */
/* [key, what it allows, built in roles that hold it as letters A L E D V, reserved to Org Admin] */
const PERM_AREAS = [
  ['Bugs', [['bug.create', 'Report bugs', 'ALED'], ['bug.edit', 'Edit bug fields', 'ALE'], ['bug.sevpri', 'Set severity and priority', 'ALE'], ['bug.assign', 'Assign bugs', 'ALE'], ['bug.delete', 'Delete bugs', 'AL'], ['comment.create', 'Comment on bugs', 'ALEDV'], ['attachment.upload', 'Upload attachments', 'ALED']]],
  ['Testing and releases', [['test.manage', 'Write and run tests', 'ALE'], ['plan.manage', 'Manage test plans', 'AL'], ['requirement.manage', 'Manage requirements', 'AL'], ['release.manage', 'Manage releases', 'AL'], ['report.approve', 'Approve written reports', 'AL'], ['report.share', 'Create share links', 'AL']]],
  ['AI', [['ai.ask', 'Use Ask QA Pilot and proposals', 'ALED'], ['ai.ask_read', 'Read only chat', 'ALEDV'], ['ai.usage', 'See AI usage', 'AL'], ['ai.instructions.workspace', 'Edit workspace instructions', 'AL'], ['ai.provider.manage', 'Choose the AI and keys', 'A']]],
  ['Members and security', [['member.list', 'See the members list', 'AL'], ['member.update_role', 'Change a role', 'A'], ['member.deactivate', 'Deactivate members', 'A'], ['member.reset_mfa', 'Reset two factor', 'A'], ['member.revoke_sessions', 'End sessions', 'A'], ['role.manage', 'Create and edit custom roles', 'A'], ['settings.security.manage', 'Security policy', 'A'], ['member.remove', 'Remove members', 'A', true], ['org.transfer_ownership', 'Transfer ownership', 'A', true]]],
  ['Workspace settings', [['settings.general.update', 'Edit General', 'A'], ['settings.plan.read', 'See Plan and usage', 'A'], ['settings.workflow.manage', 'Edit workflow', 'AL'], ['settings.fields.manage', 'Edit fields and templates', 'AL'], ['settings.sla.manage', 'Edit SLAs and rules', 'AL'], ['audit.read', 'Read the audit log', 'A'], ['audit.export', 'Export the audit log', 'A'], ['smtp.manage', 'Edit email settings', 'A']]],
  ['Data and connections', [['data.import', 'Import CSV files', 'AL'], ['data.export', 'Export the workspace', 'A'], ['data.delete_workspace', 'Delete the workspace', 'A', true], ['integration.read', 'See integration status', 'AL'], ['integration.manage', 'Connect and disconnect', 'A'], ['apikey.manage', 'Create API keys', 'A'], ['mcp.use', 'Use an MCP connection', 'ALED']]],
];
const PERM_ROLE_LETTERS = [['A', 'org_admin'], ['L', 'qa_lead'], ['E', 'qa_engineer'], ['D', 'developer'], ['V', 'viewer']];
/* Custom roles. keys is a list of permission keys. members is the list of user ids using the role. */
const SET_ROLES = [
  { id: 'cr1', name: 'Release manager', desc: 'Runs releases and reports without any admin access.', from: 'QA Lead', members: ['u7'], keys: ['bug.create', 'bug.edit', 'bug.sevpri', 'bug.assign', 'comment.create', 'attachment.upload', 'test.manage', 'release.manage', 'report.approve', 'report.share', 'ai.ask', 'ai.ask_read', 'ai.usage', 'member.list', 'mcp.use'] },
  { id: 'cr2', name: 'Support triager', desc: 'Reads and triages customer reported bugs.', from: 'QA Engineer', members: [], keys: ['bug.create', 'bug.edit', 'bug.sevpri', 'comment.create', 'ai.ask_read'] },
  { id: 'cr3', name: 'Auditor', desc: 'Reads the audit log and the members list. Changes nothing.', from: 'Viewer', members: ['u9'], keys: ['comment.create', 'ai.ask_read', 'member.list', 'audit.read', 'settings.plan.read'] },
];
const SET_BUILTIN_DESC = { org_admin: 'Everything, including security, roles, data and billing.', qa_lead: 'Runs the QA work: releases, workflow, fields, reports and imports.', qa_engineer: 'Reports, tests and triages bugs.', developer: 'Reports bugs and works the ones assigned to them.', viewer: 'Reads everything. Cannot change anything.' };

/* ---- Security --------------------------------------------------------------------------------------------------------- */
const SET_DOMAINS = ['lumenfreight.test', 'lumen-partners.test'];
const SET_SESSIONS = [
  { id: 'ss1', device: 'Chrome on Windows', place: 'Berlin, Germany', last: 'Active now', current: true },
  { id: 'ss2', device: 'Safari on iPhone', place: 'Munich, Germany', last: '2 hours ago', current: false },
  { id: 'ss3', device: 'Firefox on Linux', place: 'Hamburg, Germany', last: '3 days ago', current: false },
];
/* Obviously fake secrets: the manual code is the word DEMO repeated, the recovery codes are numbered placeholders. */
const SET_MFA_SECRET = 'DEMO DEMO DEMO DEMO';
const SET_RECOVERY = ['demo-0001-aaaa', 'demo-0002-bbbb', 'demo-0003-cccc', 'demo-0004-dddd', 'demo-0005-eeee', 'demo-0006-ffff', 'demo-0007-gggg', 'demo-0008-hhhh', 'demo-0009-iiii', 'demo-0010-jjjj'];

/* ---- Audit log ---------------------------------------------------------------------------------------------------------- */
/* [id, when, actor, action, entity, source, ai assisted, ip prefix, before, after]. source: ui, ai (confirmed AI proposal), mcp, api_key, system. */
const SET_AUDIT = [
  ['ev1', '10 minutes ago', 'u2', 'bug.status_changed', 'WEB-142', 'ui', false, '203.0.113.x', { status: 'Triaged' }, { status: 'In progress' }],
  ['ev2', '1 hour ago', 'u1', 'invitation.created', 'nadia.haddad@lumenfreight.test', 'ui', false, '203.0.113.x', {}, { role: 'Developer', expires: '19 Nov 2026' }],
  ['ev3', '3 hours ago', 'u2', 'bug.updated', 'WEB-142', 'ai', true, '203.0.113.x', { severity: 'High' }, { severity: 'Critical' }],
  ['ev4', '5 hours ago', 'u3', 'bug.commented', 'API-88', 'mcp', true, '198.51.100.x', {}, { comment: 'Added reproduction steps' }],
  ['ev5', '1 day ago', 'u1', 'member.role_changed', 'Arjun Mehta', 'ui', false, '203.0.113.x', { role: 'QA Lead' }, { role: 'Org Admin' }],
  ['ev6', '1 day ago', 'u4', 'bug.updated', 'API-87', 'api_key', false, '198.51.100.x', { assignee: 'None' }, { assignee: 'Diego Alvarez' }],
  ['ev7', '2 days ago', 'u1', 'ai.limit_changed', 'AI settings', 'ui', false, '203.0.113.x', { daily_limit: 300 }, { daily_limit: 500 }],
  ['ev8', '2 days ago', 'u1', 'member.deactivated', 'Sofia Rossi', 'ui', false, '203.0.113.x', { status: 'Active' }, { status: 'Deactivated' }],
  ['ev9', '4 days ago', 'u2', 'release.summary_accepted', 'WEB 2.3.2', 'ai', true, '203.0.113.x', {}, { summary: 'Accepted as written' }],
  ['ev10', '5 days ago', 'u1', 'settings.security_updated', 'Security policy', 'ui', false, '203.0.113.x', { session_days: 30, require_mfa: false }, { session_days: 14, require_mfa: false }],
];
const SET_AUDIT_SOURCES = [['', 'Any source'], ['ui', 'Person in the app'], ['ai', 'AI assisted'], ['mcp', 'Via MCP'], ['api_key', 'API key'], ['system', 'System']];
const SET_SRC_LABEL = { ui: 'Person', ai: 'AI assisted', mcp: 'Via MCP', api_key: 'API key', system: 'System' };

/* ---- Plan ---------------------------------------------------------------------------------------------------------------- */
const SET_PLAN_INCLUDES = ['Up to 3 members suggested', 'Unlimited bugs and test cases', 'AI with your own key, the free provider or the daily built in allowance', 'Basic reports'];
const SET_USAGE = { membersActive: 9, membersSuggested: 3, storageMb: 412, storageGuideMb: 2048 };
