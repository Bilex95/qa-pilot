/* Mock data for the AI surfaces (part 2). Fictional workspace Lumen Freight; no real keys, addresses or people.
   Keys are only ever shown as dots plus the last four characters of an obviously fake value. */
const AIX = {
  limit: 500, usedToday: 37, perPerson: 50, perMinute: 20,
  keyLast4: 'DEMO', keyProvider: 'Anthropic', keyModel: 'claude-sonnet-4-5',
  mcpUrl: 'https://mcp.qapilot.test/o/lumen',
};
/* Minutes saved per accepted suggestion (D-097). It is an estimate, not a measurement. */
const AI_MINUTES = { 'Bug Writer': 5, 'Triage': 2, 'Duplicate check': 3, 'Test Case Generator': 10, 'Release summary': 15, 'Explain log': 5 };
/* This week by feature: requests made, suggestions accepted (Ask QA Pilot and Duplicate check keep no accept count the same way). */
const AI_WEEK = [
  { name: 'Bug Writer', n: 38, acc: 29 },
  { name: 'Triage', n: 29, acc: 21 },
  { name: 'Duplicate check', n: 71, acc: 19 },
  { name: 'Explain log', n: 9, acc: 6 },
  { name: 'Test Case Generator', n: 12, acc: 9 },
  { name: 'Release summary', n: 3, acc: 3 },
  { name: 'Ask QA Pilot', n: 64, acc: 0 },
];
/* Suggestions waiting for a person to accept (REQ-084). href is below the org. */
const AI_QUEUE = [
  { id: 'q1', feature: 'Triage', what: 'Critical, P1, Checkout', record: 'WEB-142', href: '/bugs/WEB-142?state=ai', age: '12 min', conf: 'high' },
  { id: 'q2', feature: 'Test Case Generator', what: '6 draft cases for Checkout', record: 'Checkout suite', href: '/tests/cases/TC-103?state=ai', age: '40 min', conf: 'medium' },
  { id: 'q3', feature: 'Release summary', what: 'Do not ship yet: two Critical bugs open', record: 'WEB 2.4.0', href: '/releases/r1?state=ai', age: '2 h', conf: 'high' },
  { id: 'q4', feature: 'Bug Writer', what: 'Draft for the proof of delivery crash', record: 'New bug', href: '/bugs/new?state=ai', age: '3 h', conf: 'low' },
];
/* Usage log rows: provider, model, attempts, fallback reason (REQ-092, BL-047). */
const AI_LOG = [
  { t: '2 min ago', u: 'u3', f: 'Bug Writer', prov: 'QA Pilot AI (Gemini)', model: 'gemini-flash', tries: 1, why: '', ok: true },
  { t: '9 min ago', u: 'u2', f: 'Triage', prov: 'QA Pilot AI (Gemini)', model: 'gemini-flash', tries: 1, why: '', ok: true },
  { t: '22 min ago', u: 'u6', f: 'Test Case Generator', prov: 'QA Pilot AI (Groq)', model: 'llama-versatile', tries: 2, why: 'Gemini returned http_429, retried on Groq', ok: true },
  { t: '31 min ago', u: 'u4', f: 'Explain log', prov: 'QA Pilot AI (Groq)', model: 'llama-versatile', tries: 2, why: 'Gemini timed out after 10 s', ok: true },
  { t: '1 h ago', u: 'u3', f: 'Duplicate check', prov: 'Local match', model: 'none', tries: 1, why: '', ok: true },
  { t: '2 h ago', u: 'u2', f: 'Ask QA Pilot', prov: 'QA Pilot AI (Gemini)', model: 'gemini-flash', tries: 1, why: '', ok: true },
  { t: '3 h ago', u: 'u7', f: 'Ask QA Pilot', prov: 'None answered', model: 'none', tries: 2, why: 'Gemini http_503, Groq timeout. Manual fallback shown', ok: false },
];
const AI_SWITCHES = [
  ['writer', 'Bug Writer', 'Drafts a bug report from rough notes.'],
  ['explain', 'Explain this log', 'Explains a pasted log or stack trace in plain words.'],
  ['dupes', 'Duplicate check', 'Warns when a new bug looks like an open one.'],
  ['triage', 'Triage', 'Suggests severity, priority and component.'],
  ['cases', 'Test Case Generator', 'Suggests test cases from a story or criteria.'],
  ['release', 'Release summary', 'Drafts a plain English risk summary.'],
  ['ask', 'Ask QA Pilot', 'The chat panel. Reads workspace data, proposes changes you confirm.'],
];
const AI_SENT = [
  ['Bug Writer', 'Your rough notes, the pasted log, the project and component names', 'Attachments, other bugs, people\'s emails'],
  ['Explain this log', 'The log text you pasted', 'Anything else on the bug'],
  ['Duplicate check', 'The new title and the titles of open bugs in the project', 'Descriptions, comments, people'],
  ['Triage', 'The bug title, description, steps and environment', 'Comments, attachments, people'],
  ['Test Case Generator', 'The story or criteria you typed, and the titles of existing cases in the suite', 'Run results, bugs'],
  ['Release summary', 'The counts and bug titles shown on the release page', 'Descriptions, comments, people'],
  ['Ask QA Pilot', 'Your message and only the records its read tools return for your role', 'Anything your role cannot open by hand'],
];
const MCP_TOOLS = [
  ['search_bugs', 'read', 'Find bugs by text, status, severity or project'],
  ['get_bug', 'read', 'Read one bug with its steps and comments'],
  ['list_test_runs', 'read', 'List test runs with their counts'],
  ['get_run_results', 'read', 'Read the result of each case in a run'],
  ['get_release_readiness', 'read', 'Read the readiness and its reasons'],
  ['get_dashboard', 'read', 'Read the dashboard numbers'],
  ['search_test_cases', 'read', 'Find test cases by text or suite'],
  ['create_bug', 'write', 'Create a bug (recorded as AI assisted)'],
  ['update_bug_status', 'write', 'Move a bug to another status'],
  ['add_comment', 'write', 'Add a comment to a bug'],
];
const AI_KEYS = [
  ['mcp-claude', 'read and write bugs'],
  ['mcp-readonly', 'read only'],
];
