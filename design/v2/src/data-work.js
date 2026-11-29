/* Mock data for part 3b: Work, Connections, Personal, notifications and pricing. Fictional workspace Lumen Freight.
   Every secret, key and token here is an obviously fake placeholder (the word DEMO or numbered filler). */

/* More icons, in the same stroke style as icons.js. Generic glyphs, no brand logos. */
Object.assign(ic, {
  branch: I('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="9" r="2"/><path d="M6 7v10M18 11c0 4-6 3-12 6"/>'),
  hash: I('<path d="M5 9h15M4 15h15M10 4L8 20M16 4l-2 16"/>'),
  pipeline: I('<rect x="3" y="4" width="6" height="6" rx="1"/><rect x="15" y="4" width="6" height="6" rx="1"/><rect x="9" y="14" width="6" height="6" rx="1"/><path d="M9 7h6M6 10v2h6v2M18 10v2h-6"/>'),
  ticket: I('<path d="M4 8a2 2 0 0 0 0 8v2h16v-2a2 2 0 0 1 0-8V6H4z"/><path d="M10 8v8"/>'),
  webhook: I('<circle cx="12" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M11 9.5L7.5 15M8.5 17h7M13 9.5l3.5 5.5"/>'),
  key: I('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>'),
  keyboard: I('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
  at: I('<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  inbox: I('<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>'),
  flag: I('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  swap: I('<path d="M7 7h12M15 3l4 4-4 4M17 17H5M9 21l-4-4 4-4"/>'),
  tag: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>'),
  mail: I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
  shield: I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>'),
});

/* ---- Workflow (SCR-36) ------------------------------------------------------------------------------------------ */
const WF_CATS = { open: 'Open', progress: 'In progress', resolved: 'Resolved', closed: 'Closed', rejected: 'Rejected' };
/* [key, name, category, bugs in use across the workspace, can be archived without a reassign] */
const WF_STATUSES = [
  ['new', 'New', 'open', 14], ['triaged', 'Triaged', 'open', 9], ['in_progress', 'In progress', 'progress', 11], ['fixed', 'Fixed', 'resolved', 6],
  ['ready_for_retest', 'Ready for retest', 'resolved', 5], ['verified', 'Verified', 'resolved', 18], ['closed', 'Closed', 'closed', 212],
  ['reopened', 'Reopened', 'open', 4], ['wont_fix', "Won't fix", 'rejected', 17],
];
const WF_NAME = Object.fromEntries(WF_STATUSES.map(s => [s[0], s[1]]));
const WF_REQUIRED = { in_progress: ['Assignee'], fixed: ['Resolution note'], ready_for_retest: ['Fix version'], wont_fix: ['Resolution note'] };
const WF_REQ_FIELDS = ['Assignee', 'Resolution note', 'Fix version'];
const WF_ROLE_COLS = [['qa_engineer', 'QA Engineer'], ['developer', 'Developer']];

/* ---- Fields and templates (SCR-37) --------------------------------------------------------------------------- */
const FLD_TYPES = { text: 'Text', number: 'Number', select: 'Select', date: 'Date', user: 'User' };
/* [id, entity, name, type, options, required, visible on (form, list, filter), project scope, records using it, order] */
const FLD_LIST = [
  ['f1', 'bug', 'Customer tier', 'select', ['Standard', 'Plus', 'Enterprise'], false, ['form', 'list', 'filter'], 'Whole workspace', 142],
  ['f2', 'bug', 'Affected build', 'text', [], true, ['form', 'list'], 'Whole workspace', 188],
  ['f3', 'bug', 'Customer impact (shippers)', 'number', [], false, ['form'], 'Customer portal', 37],
  ['f4', 'bug', 'Fix due', 'date', [], false, ['form', 'list', 'filter'], 'Whole workspace', 54],
  ['f5', 'bug', 'Reviewer', 'user', [], false, ['form', 'filter'], 'Whole workspace', 29],
  ['f6', 'test_case', 'Automation state', 'select', ['Manual', 'Scripted', 'Automated'], true, ['form', 'list', 'filter'], 'Whole workspace', 96],
  ['f7', 'test_case', 'Last reviewed', 'date', [], false, ['form'], 'Whole workspace', 41],
];
const FLD_ARCHIVED = [['f8', 'bug', 'Legacy ticket id', 'text', 12, '3 weeks ago']];
const FLD_LIMIT = 20;
/* [id, entity, name, project, default, title pattern, description, steps, severity, labels, uses] */
const TPL_LIST = [
  ['t1', 'bug', 'Standard bug report', 'Whole workspace', true, '[Area] Short summary of what is wrong', 'What happened:\nWhat you expected:\nImpact:', ['Open the page', 'Do the action', 'Observe the result'], 'medium', ['regression'], 64],
  ['t2', 'bug', 'Payment issue', 'Customer portal', false, '[Payments] Summary', 'Payment method:\nAmount and currency:\nWhat the shipper saw:', ['Add a parcel to the cart', 'Open checkout', 'Pay with the card'], 'high', ['payments'], 11],
  ['t3', 'test_case', 'Positive flow case', 'Whole workspace', true, 'Verify that [outcome] when [action]', 'Precondition:\nTest data:', ['Open the start page', 'Perform the action', 'Check the result'], '', [], 38],
  ['t4', 'test_case', 'API contract case', 'Shipment tracking API', false, 'GET [path] returns [status]', 'Fixture shipment:\nAuthentication:', ['Send the request', 'Check the status code', 'Check the response body'], '', ['api'], 9],
];
/* The vivid palette a scale may use. Each tone maps to existing badge colours. level is where it sits by default. */
const SCALE_TONES = [['red', 'Red', 'sev-critical'], ['orange', 'Orange', 'sev-high'], ['amber', 'Amber', 'sev-medium'], ['green', 'Green', 'sev-low'], ['blue', 'Blue', 'tone-blue']];
const SCALE_SEV = [['critical', 'Critical', 'red'], ['high', 'High', 'orange'], ['medium', 'Medium', 'amber'], ['low', 'Low', 'green']];
const SCALE_PRI = [['p1', 'P1', 'Urgent'], ['p2', 'P2', 'High'], ['p3', 'P3', 'Normal'], ['p4', 'P4', 'Low']];
const LABEL_USE = { regression: 41, payments: 18, browser: 12, ui: 22, ux: 9, api: 27, security: 7, docs: 5, crash: 8, 'data loss': 3, android: 14, performance: 10 };

/* ---- SLAs and quality rules (SCR-38) ---------------------------------------------------------------------------- */
/* Hours to fix per severity. The prototype keeps the v1 defaults (D-019). Breach counts come from the sample bugs. */
const QR_SLA = { critical: 24, high: 72, medium: 336, low: 720 };
const QR_DEFAULTS = { crit: 1, pass_block: 80, high: 1, pass_risk: 95 };
/* Sample release for the live preview: five days of the same release. [label, open critical, open high, pass rate, runs in progress] */
const QR_DAYS = [['Mon', 2, 5, 70, 1], ['Tue', 1, 4, 78, 1], ['Wed', 0, 3, 86, 1], ['Thu', 0, 1, 93, 0], ['Fri', 0, 0, 98, 0]];
const QR_REOPEN = [
  ['p1', 'Customer portal', true, 'WEB'], ['p2', 'Shipment API', true, 'API'], ['p3', 'Driver app', false, 'MOB'],
];

/* ---- Integrations (SCR-40) -------------------------------------------------------------------------------------- */
/* [id, name, icon, one line, connected summary, needs attention reason, detail path] */
const INT_LIST = [
  { id: 'github', name: 'GitHub', icon: 'branch', line: 'Link pull requests and commits to bugs, and move a bug when its fix is merged.', ok: 'lumen-freight/portal and 2 more repositories. Last event 4 minutes ago.', bad: 'The app installation lost access to lumen-freight/portal. Reinstall it on GitHub, then test again.', path: '/settings/integrations/github' },
  { id: 'slack', name: 'Slack', icon: 'hash', line: 'Post new critical bugs and release changes to a channel you choose.', ok: 'Posting to #qa-alerts. Last message 22 minutes ago.', bad: 'Slack answered invalid_auth. The bot token was revoked. Reconnect to restore messages.', path: '/settings/integrations/slack' },
  { id: 'ci', name: 'CI results import', icon: 'pipeline', line: 'Send test results from your pipeline and see them as a test run.', ok: 'Last import 2 hours ago: 214 results into run R-32.', bad: 'The last import was rejected: the key has no ci:write scope. Create a key with that scope.', path: '/settings/integrations/ci' },
  { id: 'jira', name: 'Jira', icon: 'ticket', line: 'Keep bugs in step with Jira issues. QA Pilot workflow wins a status conflict.', ok: 'Project LUM linked. 3 conflicts in the last 7 days, all resolved.', bad: 'Jira rejected the API token. Create a new token and paste it in.', path: '/settings/integrations/jira' },
  { id: 'webhooks', name: 'Webhooks', icon: 'webhook', line: 'Send signed events to your own endpoints when bugs and releases change.', ok: '2 endpoints active. Last delivery 9 minutes ago, 200.', bad: 'An endpoint failed for 7 days and was disabled. Fix it and enable it again.', path: '/settings/integrations/webhooks' },
];
/* Per state: status of each connector. ok, bad, none. */
const INT_STATUS = {
  default: { github: 'ok', slack: 'bad', ci: 'none', jira: 'none', webhooks: 'ok' },
  connected: { github: 'ok', slack: 'ok', ci: 'ok', jira: 'ok', webhooks: 'ok' },
  none: { github: 'none', slack: 'none', ci: 'none', jira: 'none', webhooks: 'none' },
  soon: { github: 'none', slack: 'none', ci: 'none', jira: 'none', webhooks: 'none' },
  disconnect: { github: 'ok', slack: 'bad', ci: 'none', jira: 'none', webhooks: 'ok' },
};

/* ---- API keys (SCR-44) --------------------------------------------------------------------------------------------- */
const KEY_SCOPES = [
  ['read', 'Read', 'Read bugs, tests, releases and reports. Nothing can change.'],
  ['write', 'Write', 'Create and update records within your own role. Never settings, members or keys.'],
  ['ci:write', 'CI write', 'Only the CI results import. Use it in a pipeline.'],
  ['capture', 'Capture', 'Only the browser extension draft endpoint.'],
  ['mcp', 'MCP', 'Lets an AI client such as Claude or Cursor connect. Pair it with Read, and Write if it may change bugs.'],
];
/* Obviously fake prefixes. status: active, soon (expires in under 14 days), expired, revoked, narrowed. */
const KEY_LIST = [
  { id: 'k1', name: 'CI results, staging', prefix: 'qap_demo_a1b2', scopes: ['ci:write'], projects: 'Customer portal, Shipment API', last: '2 hours ago', by: 'u1', created: '12 Oct 2026', exp: 'Never', status: 'active' },
  { id: 'k2', name: 'Claude connection', prefix: 'qap_demo_c3d4', scopes: ['mcp', 'read', 'write'], projects: 'All projects', last: 'Yesterday', by: 'u1', created: '2 Nov 2026', exp: '1 Feb 2027', status: 'active' },
  { id: 'k3', name: 'Capture extension, Priya', prefix: 'qap_demo_e5f6', scopes: ['capture'], projects: 'Customer portal', last: '3 days ago', by: 'u2', created: '20 Sep 2026', exp: '24 Nov 2026', status: 'soon' },
  { id: 'k4', name: 'Release dashboard export', prefix: 'qap_demo_g7h8', scopes: ['read'], projects: 'All projects', last: '9 days ago', by: 'u6', created: '1 Aug 2026', exp: '1 Nov 2026', status: 'expired' },
  { id: 'k5', name: 'Old nightly script', prefix: 'qap_demo_i9j0', scopes: ['read', 'write'], projects: 'Shipment API', last: '6 weeks ago', by: 'u1', created: '3 Jun 2026', exp: 'Never', status: 'revoked' },
  { id: 'k6', name: 'Triage bot', prefix: 'qap_demo_k1l2', scopes: ['read', 'write'], projects: 'Customer portal', last: '1 hour ago', by: 'u6', created: '8 Sep 2026', exp: 'Never', status: 'narrowed' },
];
const KEY_STATUS = { active: ['Active', 'ready'], soon: ['Expires soon', 'at_risk'], expired: ['Expired', 'st-wont_fix'], revoked: ['Revoked', 'st-wont_fix'], narrowed: ['Narrowed', 'at_risk'] };
const KEY_FAKE_SECRET = 'qap_demo_DEMO0000FAKE1111FAKE2222FAKE3333';

/* ---- Notifications (SCR-49, SCR-50, SCR-45) ------------------------------------------------------------------------ */
/* [kind, label, what it tells you, in app default, email default]. The kinds are those of D-105. */
const NT_KINDS = [
  ['assigned', 'A bug is assigned to me', 'Someone gives you a bug.', true, false],
  ['mention', 'I am mentioned', 'Someone writes @ and your name in a comment.', true, false],
  ['status_changed', 'A bug I report or follow changes status', 'The status of a bug you reported, own or follow moves.', true, false],
  ['sla_warning', 'An SLA warning on a bug I own', 'A bug you own reaches 80 percent of its time.', true, false],
  ['sla_breach', 'An SLA breach on a bug I own', 'A bug you own passes its time.', true, false],
  ['ai_proposal_pending', 'An AI suggestion is waiting for me', 'A proposal needs your confirmation before it expires.', true, false],
  ['report_ready', 'A written report is ready', 'A release report is ready to approve or read.', true, false],
  ['integration_error', 'An integration needs attention', 'A connection such as Slack or Jira stopped working. For Org Admins and QA Leads.', true, false],
  ['webhook_disabled', 'A webhook was disabled', 'An endpoint failed for 7 days. For Org Admins.', true, false],
  ['import_finished', 'An import finished', 'A CSV import you started is done, with the counts.', true, false],
  ['export_ready', 'An export is ready', 'A workspace export you asked for can be downloaded.', true, false],
];
const NT_KIND_ICON = { assigned: 'user', mention: 'at', status_changed: 'swap', sla_warning: 'clock', sla_breach: 'flag', ai_proposal_pending: 'spark', report_ready: 'report', integration_error: 'alert', webhook_disabled: 'webhook', import_finished: 'download', export_ready: 'download' };
/* Which inbox tab each kind belongs to. */
const NT_TAB_OF = { assigned: 'assigned', mention: 'mentions', status_changed: 'status', sla_warning: 'sla', sla_breach: 'sla', ai_proposal_pending: 'ai' };
const NT_TABS = [['all', 'All', 'default'], ['unread', 'Unread', 'unread'], ['assigned', 'Assigned to me', 'assigned'], ['mentions', 'Mentions', 'mentions'], ['status', 'Status changes', 'status'], ['sla', 'SLA warnings', 'sla'], ['ai', 'AI suggestions waiting', 'ai']];
/* [id, kind, title (140 characters at most, no description text), link, actor, when, unread] */
const NT_ITEMS = [
  ['n1', 'assigned', 'Lukas Weber assigned WEB-142 to you', '/bugs/WEB-142', 'u2', '10 minutes ago', true],
  ['n2', 'mention', 'Priya Raman mentioned you on API-88', '/bugs/API-88', 'u3', '40 minutes ago', true],
  ['n3', 'sla_warning', 'WEB-131 is at 80 percent of its 24 hour SLA', '/bugs/WEB-131', null, '1 hour ago', true],
  ['n4', 'status_changed', 'Diego Alvarez moved WEB-138 to Fixed', '/bugs/WEB-138', 'u4', '3 hours ago', false],
  ['n5', 'ai_proposal_pending', 'An AI suggestion is waiting: set WEB-142 to Critical', '/bugs/WEB-142', null, '5 hours ago', false],
  ['n6', 'sla_breach', 'API-77 passed its 72 hour SLA', '/bugs/API-77', null, 'Yesterday', false],
  ['n7', 'report_ready', 'The release report for WEB 2.4.0 is ready to approve', '/releases', null, 'Yesterday', false],
  ['n8', 'mention', 'Mei Chen mentioned you on MOB-55', '/bugs/MOB-55', 'u7', '2 days ago', false],
  ['n9', 'assigned', 'Amara Okafor assigned API-85 to you', '/bugs/API-85', 'u1', '2 days ago', false],
  ['n10', 'status_changed', 'Kwame Mensah moved MOB-52 to Verified', '/bugs/MOB-52', 'u8', '3 days ago', false],
  ['n11', 'import_finished', 'Import finished: 38 bugs added, 3 rows skipped', '/settings/data/import', null, '3 days ago', false],
  ['n12', 'integration_error', 'Slack needs attention: the bot token was revoked', '/settings/integrations', null, '3 days ago', false],
  ['n13', 'export_ready', 'Your workspace export is ready to download', '/settings/data', null, '4 days ago', false],
  ['n14', 'status_changed', 'Priya Raman moved API-82 to Ready for retest', '/bugs/API-82', 'u3', '4 days ago', false],
];
const NT_TOTAL = 41;

/* ---- Profile (SCR-45) and shortcuts (SCR-46) ------------------------------------------------------------------------ */
const PROFILE_TABS = [['profile', 'Profile', 'default'], ['security', 'Security', 'security'], ['notifications', 'Notifications', 'notifications'], ['appearance', 'Appearance', 'appearance']];
/* [group, [keys, what it does]] */
const SHORTCUTS = [
  ['Anywhere', [['Ctrl K', 'Open Ask QA Pilot'], ['/', 'Go to search'], ['?', 'Show this list'], ['Esc', 'Close a dialog, menu or panel']]],
  ['Go to', [['G then B', 'All bugs'], ['G then D', 'Dashboard'], ['G then R', 'Releases'], ['G then T', 'Test runs']]],
  ['Create', [['N then B', 'Report a new bug'], ['N then T', 'New test case']]],
  ['Lists and boards', [['J or K', 'Next or previous row'], ['Enter', 'Open the row'], ['Space', 'Select the row']]],
];

/* ---- Pricing (SCR-72, SCR-73) ----------------------------------------------------------------------------------------- */
/* The plans are fixed by D-092. month and year are dollars per member. */
const PLANS = [
  { id: 'solo_flight', name: 'Solo Flight', month: 0, year: 0, who: 'One tester or a small team trying QA Pilot.', limit: 'Up to 3 members', line: 'Free', points: ['Unlimited bugs and tests', 'AI with your own key, the free provider or the daily allowance', 'Basic reports'] },
  { id: 'co_pilot', name: 'Co-Pilot', month: 8, year: 80, who: 'A team that shares reports with clients.', limit: 'Unlimited members', points: ['Everything in Solo Flight', 'Written report with PDF and share links', 'GitHub and Slack', 'Client share pages'] },
  { id: 'flight_crew', name: 'Flight Crew', month: 16, year: 160, who: 'A QA team with its own process and pipeline.', limit: 'Unlimited members', points: ['Everything in Co-Pilot', 'CI results import and Jira', 'Custom workflow and fields', 'Scheduled reports and higher AI limits'], popular: true },
  { id: 'mission_control', name: 'Mission Control', month: null, year: null, who: 'A company with security, audit or data needs.', limit: 'Unlimited members', points: ['Everything in Flight Crew', 'Single sign on (planned)', 'Custom roles', 'Audit export', 'Own cloud AI and data retention controls'] },
];
/* Comparison: [group, [[feature, solo, copilot, crew, mission]]]. true is included, false is not, text is a limit. */
const PLAN_COMPARE = [
  ['Testing and bugs', [['Bugs, test cases and runs', 'Unlimited', 'Unlimited', 'Unlimited', 'Unlimited'], ['Members', 'Up to 3', 'Unlimited', 'Unlimited', 'Unlimited'], ['Releases and readiness', true, true, true, true], ['Custom workflow and fields', false, false, true, true]]],
  ['AI', [['Bug Writer, triage and test cases', true, true, true, true], ['Provider', 'Own key, free provider or daily allowance', 'Same', 'Same, higher limits', 'Own cloud AI'], ['Ask QA Pilot and MCP', true, true, true, true]]],
  ['Reports and sharing', [['Basic reports', true, true, true, true], ['Written report with PDF', false, true, true, true], ['Client share pages', false, true, true, true], ['Scheduled reports', false, false, true, true]]],
  ['Connections', [['GitHub and Slack', false, true, true, true], ['CI results import and Jira', false, false, true, true], ['Webhooks and API keys', true, true, true, true]]],
  ['Security and control', [['Two factor sign in', true, true, true, true], ['Custom roles', false, false, false, true], ['Audit export and retention controls', false, false, false, true], ['Single sign on', false, false, false, 'Planned']]],
];
const WL_PLANS = [['co_pilot', 'Co-Pilot'], ['flight_crew', 'Flight Crew'], ['mission_control', 'Mission Control']];
