/* Mock data for part 4c: the Guide (articles written for the product), the first run tour steps and the sample project steps.
   Article text follows the project writing style: short plain words, no dashes used as punctuation. Facts come from the
   requirements and decisions (D-085 to D-099); no feature is invented. Fictional workspace Lumen Freight. */

/* Block types: ['h', text] heading, ['p', text], ['ul', [items]], ['ol', [items]], ['note', text], ['code', text], ['go', label, path below the org]. */
const GD_TOPICS = [
  ['start', 'Start here', 'What QA Pilot is and your first hour.'],
  ['daily', 'Daily work', 'Test a web app from plan to report.'],
  ['ai', 'AI', 'What the AI does, what it sees and how to use your own.'],
  ['connect', 'Connect your tools', 'GitHub, Slack, CI, Jira and the browser extension.'],
];

const GD_ARTICLES = [
  { slug: 'what-is-qa-pilot', topic: 'start', title: 'What QA Pilot is', minutes: 3, owner: 'Amara Okafor', reviewed: '12 Nov 2026',
    summary: 'Bugs, tests and releases in one place, with AI that only suggests.',
    body: [
      ['p', 'QA Pilot is a place for a software team to track bugs, plan and run tests, and decide whether a release is ready. Bugs, test cases, test runs and releases live in one workspace. A failed test becomes a bug in one click, and a release page shows what still blocks it.'],
      ['h', 'What is in the workspace'],
      ['ul', ['Bugs: report, triage, assign and follow each one through a workflow.', 'Test suites and cases: write a check once and run it many times.', 'Test runs: record pass, fail, blocked or skipped for each case, by hand or from your CI.', 'Releases: link bugs and runs to a release and see its readiness with the reasons.', 'Reports: charts for the team and written QA reports you can share with a link that expires.']],
      ['h', 'Where AI helps'],
      ['p', 'AI can draft a bug from rough notes, explain a log, suggest test cases and phrase a release summary. It only suggests. Nothing is saved until you accept it. The article How AI works says what it sees.'],
      ['h', 'Roles'],
      ['p', 'Five built in roles decide what you can do: Org Admin, QA Lead, QA Engineer, Developer and Viewer. Read the first hour article for your role to see what to try first.'],
      ['go', 'Open the dashboard', '/dashboard'], ['go', 'Read about roles in Settings', '/settings/roles'],
    ] },
  { slug: 'first-hour-org-admin', topic: 'start', title: 'Your first hour as an Org Admin', minutes: 5, owner: 'Amara Okafor', reviewed: '12 Nov 2026', role: 'org_admin',
    summary: 'Invite your team, protect the workspace and choose the AI.',
    body: [
      ['p', 'You set up the workspace and look after who can do what. Everything below is in Settings.'],
      ['ol', ['Open General and check the workspace name, logo and time zone.', 'Open Members and invite your team. Give each person the role that fits their work.', 'Open Security. You can ask everyone to use two factor sign in, and set the allowed email domains.', 'Open AI. QA Pilot starts on its free default AI. You can switch to your own key whenever you like.', 'Open Integrations and connect GitHub or Slack if your team uses them. Only an Org Admin can change a connection.', 'Create a first project, or add the sample project to look around with example data.']],
      ['note', 'A key or token is shown once, when you create it. Copy it then. QA Pilot cannot show it again.'],
      ['go', 'Invite people', '/settings/members'], ['go', 'Open Settings', '/settings'], ['go', 'Read how AI works', '/guide/how-ai-works'],
    ] },
  { slug: 'first-hour-qa-lead', topic: 'start', title: 'Your first hour as a QA Lead', minutes: 5, owner: 'Lukas Weber', reviewed: '12 Nov 2026', role: 'qa_lead',
    summary: 'Set the rules for quality, plan a release and check its readiness.',
    body: [
      ['p', 'You decide how the team works and when a release is ready.'],
      ['ol', ['Open Settings, Workflow and check the statuses and the moves your team can make.', 'Open Settings, SLAs and quality rules. Set the hours for each severity and the readiness thresholds.', 'Open Releases and pick the next release. Link its bugs and test runs.', 'Create a test plan for the release so everyone sees what is left to run.', 'Open the release page and read the readiness. The reasons tell you what blocks it.', 'When the testing is done, write a QA report and approve it.']],
      ['go', 'Open releases', '/releases'], ['go', 'Open test plans', '/plans'], ['go', 'Open written reports', '/qa-reports'],
    ] },
  { slug: 'first-hour-qa-engineer', topic: 'start', title: 'Your first hour as a QA Engineer', minutes: 5, owner: 'Lukas Weber', reviewed: '12 Nov 2026', role: 'qa_engineer',
    summary: 'Write a test, run it and report what you find.',
    body: [
      ['p', 'You write tests, run them and report bugs. This is a good first hour.'],
      ['ol', ['Open Test suites and pick a suite. Add a test case, or paste a user story and let AI suggest cases. You review each one before it is saved.', 'Open Test runs and start a run for the suite.', 'Record a result for each case. When one fails, choose Create bug from this step. The bug is prefilled with the steps and the run.', 'Try an exploratory session when you want to explore without a script. It has a timer and a notes stream.', 'Install the browser extension to send a screenshot and the recent console and network activity as a bug draft.']],
      ['go', 'Open test suites', '/tests'], ['go', 'Open test runs', '/runs'], ['go', 'Read about the extension', '/guide/browser-extension'],
    ] },
  { slug: 'first-hour-developer', topic: 'start', title: 'Your first hour as a Developer', minutes: 4, owner: 'Lukas Weber', reviewed: '12 Nov 2026', role: 'developer',
    summary: 'Find your bugs, fix them and let GitHub keep the links.',
    body: [
      ['p', 'You fix bugs and show what you did.'],
      ['ol', ['Open My work. It lists the bugs assigned to you, with the ones past their time first.', 'Open a bug and read the steps, the attachments and the AI explanation of the log if one was added.', 'Move the bug to In progress when you start, and to Fixed when the fix is ready.', 'Put the bug key, for example WEB-142, in your commit message, branch name or pull request title. When GitHub is connected, the commit or pull request shows on the bug.', 'If you report a bug yourself, it is saved as Medium and P3. A QA Engineer or QA Lead sets the real severity at triage.']],
      ['go', 'Open My work', '/my-work'], ['go', 'Open all bugs', '/bugs'], ['go', 'Read how to connect GitHub', '/guide/connect-github-slack-ci-jira'],
    ] },
  { slug: 'first-hour-viewer', topic: 'start', title: 'Your first hour as a Viewer', minutes: 3, owner: 'Amara Okafor', reviewed: '12 Nov 2026', role: 'viewer',
    summary: 'Read the dashboard, the releases and the reports.',
    body: [
      ['p', 'You can read everything your workspace shares with you. You cannot change anything.'],
      ['ol', ['Open the Dashboard to see open bugs by severity, test results and release readiness.', 'Open Releases to see each release and the reasons behind its readiness.', 'Open Reports and Written reports to read the QA reports that were approved.', 'Ask QA Pilot a question, for example what blocks the next release. It answers from what your role can already read, and it cannot change anything for you.']],
      ['note', 'If you need a bug reported or a change made, ask a QA Engineer or a QA Lead.'],
      ['go', 'Open the dashboard', '/dashboard'], ['go', 'Open releases', '/releases'], ['go', 'Open written reports', '/qa-reports'],
    ] },
  { slug: 'test-a-web-app', topic: 'daily', title: 'How to test a web app, from plan to report', minutes: 8, owner: 'Lukas Weber', reviewed: '12 Nov 2026',
    summary: 'The whole loop in eight steps.',
    body: [
      ['p', 'This is the loop most teams follow. Each step links to the screen where you do it.'],
      ['h', '1. Set up the project'],
      ['p', 'Create a project for the web app and add its components, for example Checkout and Accounts. Link a release such as WEB 2.4.0.'],
      ['h', '2. Write down what the app must do'],
      ['p', 'Add requirements if you track them. You can link test cases to a requirement, and the coverage screen shows which ones have no test.'],
      ['h', '3. Write the test cases'],
      ['p', 'Group cases in suites by feature. Write them by hand, or paste a user story and let AI suggest cases. You review and accept each suggestion.'],
      ['h', '4. Plan the testing'],
      ['p', 'Create a test plan for the release. It lists which suites run, who runs them and by when.'],
      ['h', '5. Run the tests'],
      ['p', 'Start a run and record pass, fail, blocked or skipped for each case. Automated results from your CI can arrive as a run too.'],
      ['h', '6. Report and fix bugs'],
      ['p', 'From a failed step choose Create bug. The bug moves through the workflow, from New to Verified, and the person who fixed it moves it to Ready for retest.'],
      ['h', '7. Check readiness'],
      ['p', 'The release page shows Ready, At risk or Blocked, and gives the reasons. The rules come from your quality settings, so the answer is the same everywhere.'],
      ['h', '8. Write and share the report'],
      ['p', 'Create a written QA report for the release. The numbers are filled from the data. You write the reason and the recommendation, or let AI draft them. Approve it, then share a link that expires if someone outside the workspace needs to read it.'],
      ['go', 'Open projects', '/projects'], ['go', 'Open test suites', '/tests'], ['go', 'Open test plans', '/plans'], ['go', 'Open written reports', '/qa-reports'],
    ] },
  { slug: 'how-ai-works', topic: 'ai', title: 'How AI works and what data it sees', minutes: 6, owner: 'Amara Okafor', reviewed: '12 Nov 2026',
    summary: 'Which AI answers, what it receives, what is kept and who decides.',
    body: [
      ['p', 'AI in QA Pilot is a helper that makes suggestions. It never changes your data by itself.'],
      ['h', 'Which AI answers'],
      ['p', 'By default QA Pilot uses a free AI service. If it fails, a free backup service answers instead, and the answer says so. An Org Admin can switch to the workspace own key. A workspace that uses its own key never falls back to a service it did not choose. If no AI can answer, every form still works by hand.'],
      ['note', 'Free AI services can use what they receive to improve their products. Do not put private data through the default AI. Use your own key for that.'],
      ['h', 'What each feature sends'],
      ['ul', ['Bug Writer: your rough notes, the pasted log, the project and component names.', 'Explain this log: the log text you pasted.', 'Duplicate check: the new title and the titles of open bugs in the project.', 'Triage: the bug title, description, steps and environment.', 'Test case generator: the story you typed and the titles of the cases already in the suite.', 'Release summary: the counts and bug titles shown on the release page.', 'Ask QA Pilot: your message and only the records its read tools return for your role.']],
      ['p', 'Attachments, email addresses and anything your role cannot open by hand are never sent.'],
      ['h', 'What is not stored'],
      ['p', 'The text you send to the model is not stored. The usage log keeps metadata only: the feature, the number of tokens, the provider, the model and whether it worked. Chat messages stay in your browser tab. The server sees the last 20 turns of a chat and keeps none of them.'],
      ['h', 'You decide'],
      ['ul', ['Every suggestion says why, what it looked at and how sure it is: High, Medium or Low.', 'A suggestion is not saved until you accept it. You can edit it or dismiss it.', 'A change proposed in chat is a card you confirm. It expires after 15 minutes. It runs with your role and is marked AI assisted in the history.', 'Text from your workspace, such as a bug description, is treated as data and never as an instruction.']],
      ['h', 'Limits'],
      ['p', 'An Org Admin sets a daily limit for the workspace and for each person. Each chat turn counts as one call. The AI home screen shows an estimate of time saved. It is an estimate, not a measurement. The minutes per accepted suggestion are: Bug Writer 5, Triage 2, Duplicate check 3, Test cases 10, Release summary 15, Report draft 20, Explain log 5.'],
      ['go', 'Open AI settings', '/settings/ai'], ['go', 'Open AI usage', '/ai-usage'],
    ] },
  { slug: 'use-your-own-ai', topic: 'ai', title: 'How to use your own AI: a key and the MCP server', minutes: 7, owner: 'Amara Okafor', reviewed: '12 Nov 2026',
    summary: 'Bring your own API key, or use Claude, ChatGPT or Cursor with your workspace.',
    body: [
      ['p', 'There are two different things here. A key makes QA Pilot use your AI provider. The MCP server lets your own AI tool use QA Pilot.'],
      ['h', 'Use your own API key'],
      ['ol', ['Open Settings, AI. Only an Org Admin can do this.', 'Choose your own key and pick a provider. Anthropic, OpenAI, Gemini and any service that speaks the OpenAI format are supported. For the last one you also enter the base URL. It must start with https and must not be a private address.', 'Paste the key and choose Test connection. A failure shows a safe reason and never the key.', 'Save. QA Pilot shows only the last four characters from then on. The key is stored encrypted.']],
      ['p', 'Your provider bills you for the calls. You can delete the key at any time and the workspace goes back to the default AI.'],
      ['h', 'Connect Claude, ChatGPT or Cursor with MCP'],
      ['p', 'MCP is a way for an AI tool to call QA Pilot. The tool acts as you. It can do what your role can do and no more.'],
      ['ol', ['Open Settings, API keys and create a key from the MCP connection preset. It has the scopes MCP and Read. Add Write if the tool may create bugs, add comments or move a bug.', 'Copy the server URL from the MCP card in Settings, AI.', 'Add the server to your tool. For Claude Desktop, Claude Code and Cursor the card has a copy button with the setting. Paste your key where it says YOUR_MCP_KEY.']],
      ['code', '{\n  "mcpServers": {\n    "qa-pilot": {\n      "url": "https://mcp.qapilot.test/o/lumen",\n      "headers": { "Authorization": "Bearer YOUR_MCP_KEY" }\n    }\n  }\n}'],
      ['p', 'ChatGPT and other tools that can add a remote MCP server use the same server URL and the same header. Check that your plan lets you add one.'],
      ['h', 'The ten tools'],
      ['p', 'Read tools: search_bugs, get_bug, list_test_runs, get_run_results, generate_test_cases (it returns drafts and saves nothing), get_release_report and get_dashboard. Write tools: create_bug, update_bug_status and add_comment. There is no tool that deletes anything or changes settings, members or keys.'],
      ['note', 'Keep confirmation on in your AI client. Write tools ask the client to confirm with you before they run. Every call is recorded in the audit log as via MCP, with the key prefix.'],
      ['go', 'Create an API key', '/settings/api-keys?state=create'], ['go', 'Open the MCP card', '/settings/ai'],
    ] },
  { slug: 'connect-github-slack-ci-jira', topic: 'connect', title: 'How to connect GitHub, Slack, CI and Jira', minutes: 9, owner: 'Amara Okafor', reviewed: '12 Nov 2026',
    summary: 'What each connection does and how to set it up. Only an Org Admin can connect.',
    body: [
      ['p', 'Open Settings, Integrations. Each card shows if the connection works. Choose Test to run a safe read call. Choose Disconnect to delete the stored tokens at once. A QA Lead can see the status but not change it.'],
      ['h', 'GitHub'],
      ['ol', ['Choose Connect on the GitHub card and install the QA Pilot app on the repositories you pick.', 'Map each repository to a project.', 'Put a bug key such as WEB-142 in a commit message, a branch name or a pull request title or body. The commit or pull request shows on the bug.', 'Optional: turn on the rule that moves a bug to Ready for retest when its pull request merges. It follows your workflow rules and leaves a closed bug alone.']],
      ['p', 'From a bug you can also create a GitHub issue. It carries the title, steps, expected and actual result and a link back. Comments and attachments are not sent.'],
      ['h', 'Slack'],
      ['ol', ['Choose Connect on the Slack card and add the free app to your Slack workspace.', 'Pick a channel for each event: a new critical bug, an SLA breach, a release verdict and a scheduled report.', 'Messages hold titles, keys and links. They never hold descriptions or attachments.']],
      ['p', 'A message shortcut can create a bug from a Slack message. It works only for people whose Slack email matches a member.'],
      ['h', 'CI results'],
      ['ol', ['Create an API key with the CI write scope in Settings, API keys.', 'Store the key as a secret in your CI, for example QAP_API_KEY.', 'Add the ready step from the CI card to your workflow. It uploads a JUnit XML or Playwright JSON file of up to 10 MB.']],
      ['p', 'The results show up as an automated run next to your manual runs. Tests are matched to cases by case id, then by name. Tests with no match are listed so you can match, create or ignore them.'],
      ['h', 'Jira'],
      ['ol', ['Choose Connect on the Jira card. Enter your Jira Cloud site, your email and an API token.', 'Pick the Jira project and map the statuses.', 'Link a bug to a Jira issue, or create the issue from the bug.']],
      ['p', 'Status and comments sync both ways. When both sides change the same thing, QA Pilot follows fixed rules. The Jira card shows them in plain words with an example.'],
      ['go', 'Open Integrations', '/settings/integrations'], ['go', 'Open Webhooks', '/settings/integrations/webhooks'],
    ] },
  { slug: 'browser-extension', topic: 'connect', title: 'The browser capture extension', minutes: 4, owner: 'Priya Raman', reviewed: '12 Nov 2026',
    summary: 'Send a screenshot and the recent logs as a bug draft.',
    body: [
      ['p', 'The extension runs in Chrome. With one click it captures the visible tab, the last 60 seconds of console messages and network requests, the browser and screen details and the page address.'],
      ['h', 'Install it'],
      ['ol', ['Load the extension as an unpacked extension in Chrome. No store listing is needed.', 'Open its options. Enter your QA Pilot server address and paste a key with the Capture scope. The key stays in the extension and is not synced.', 'Revoke the key in Settings, API keys at any time.']],
      ['h', 'What is masked'],
      ['p', 'Before anything leaves your browser, the extension replaces secrets with [masked]. This covers authorization and cookie headers, query values for names such as token, key, secret and password, and anything that looks like a key. Request and response bodies are not captured. You see exactly what will be sent and can untick any part.'],
      ['h', 'What happens next'],
      ['p', 'QA Pilot opens the New bug form with your draft. The screenshot opens in the annotation editor. AI Bug Writer can suggest the text. Nothing is saved until you choose Save bug.'],
      ['go', 'Open New bug', '/bugs/new'], ['go', 'Create an API key', '/settings/api-keys?state=create'],
    ] },
];

/* Per role: a short tour of the first screen after sign in (3 to 6 steps, here 4). sel is a CSS selector of a real control;
   only controls the role has are named. A custom role uses the tour of the built in role it was copied from, or the Viewer tour. */
const TOUR_STEPS = {
  org_admin: [
    { sel: '.nav a[href$="/settings"]', title: 'Start in Settings', text: 'Invite your team, protect the workspace with two factor, choose the AI and connect your tools. Only an Org Admin sees all of it.' },
    { sel: '.nav a[href$="/projects"]', title: 'Projects hold the work', text: 'Create a project, or add the sample project to look around with example bugs and tests.' },
    { sel: '.ai-btn', title: 'Ask QA Pilot', text: 'Ask about bugs, tests and releases. It reads only what your role can read, and a change is always a card you confirm.' },
    { sel: '.nav a[href$="/guide"]', title: 'The guide has your first hour', text: 'Short articles for each role, how AI works and how to connect GitHub, Slack, CI and Jira. You can replay this tour from here.' },
  ],
  qa_lead: [
    { sel: '.nav a[href$="/releases"]', title: 'Releases show readiness', text: 'Each release says Ready, At risk or Blocked and gives the reasons. The rules come from your quality settings.' },
    { sel: '.nav a[href$="/bugs"]', title: 'Triage the bugs', text: 'Set severity and priority, assign work and watch the bugs that are past their time.' },
    { sel: '.nav a[href$="/runs"]', title: 'Test runs and plans', text: 'Plan the testing for a release, then follow each run until every case has a result.' },
    { sel: '.nav a[href$="/guide"]', title: 'The guide has your first hour', text: 'A short article for a QA Lead, and the steps from plan to report. You can replay this tour from here.' },
  ],
  qa_engineer: [
    { sel: '.header-actions .btn.primary', title: 'Report a bug fast', text: 'Write the bug yourself, or paste rough notes and let AI Bug Writer draft it. You decide what is saved.' },
    { sel: '.nav a[href$="/tests"]', title: 'Write your test cases', text: 'Group cases in suites. Paste a user story and AI can suggest cases for you to review.' },
    { sel: '.nav a[href$="/runs"]', title: 'Run the tests', text: 'Record a result for each case. A failed step can become a prefilled bug in one click.' },
    { sel: '.nav a[href$="/guide"]', title: 'The guide has your first hour', text: 'A short article for a QA Engineer, and how to use the browser extension. You can replay this tour from here.' },
  ],
  developer: [
    { sel: '.nav a[href$="/my-work"]', title: 'My work is your list', text: 'The bugs assigned to you, with the ones past their time first. Start here each day.' },
    { sel: '.nav a[href$="/bugs"]', title: 'Find any bug', text: 'Search and filter all bugs. Put a bug key in a commit message and GitHub links it for you.' },
    { sel: '.bell', title: 'Notifications', text: 'You are told when a bug is assigned to you, when someone mentions you and when a bug you follow changes.' },
    { sel: '.nav a[href$="/guide"]', title: 'The guide has your first hour', text: 'A short article for a Developer, and how GitHub links work. You can replay this tour from here.' },
  ],
  viewer: [
    { sel: '.nav a[href$="/dashboard"]', title: 'The dashboard is your summary', text: 'Open bugs by severity, test results and release readiness, always from the current data.' },
    { sel: '.nav a[href$="/releases"]', title: 'Releases and their reasons', text: 'See if a release is ready and why. You can read everything here and change nothing.' },
    { sel: '.ai-btn', title: 'Ask a question', text: 'Ask QA Pilot, for example what blocks the next release. It answers from what you can already read.' },
    { sel: '.nav a[href$="/guide"]', title: 'The guide has your first hour', text: 'A short article for a Viewer. You can replay this tour from here.' },
  ],
};

/* Sample project (SCR-69): steps that tick off as the person does them. done lists the step keys finished in the preview states. */
const SMP_STEPS = [
  { key: 'bug', title: 'File your first bug', text: 'Report a bug in the sample project, in your own words or with AI Bug Writer.', path: '/bugs/new', cta: 'Report a bug' },
  { key: 'triage', title: 'Triage a bug', text: 'Open a New bug, set its severity and assign it.', path: '/bugs', cta: 'Open bugs' },
  { key: 'run', title: 'Run a test', text: 'Start a run on the sample suite and record a result for each case.', path: '/runs', cta: 'Open test runs' },
  { key: 'fail', title: 'Raise a bug from a failed step', text: 'Fail one step and choose Create bug from this step.', path: '/runs/R-31', cta: 'Open the sample run' },
  { key: 'ready', title: 'Check release readiness', text: 'Open the sample release and read why it is At risk.', path: '/releases', cta: 'Open releases' },
];
const SMP_STATE_DONE = { start: [], progress: ['bug', 'triage', 'run'], done: ['bug', 'triage', 'run', 'fail', 'ready'] };

/* Guide progress for the preview (platform stores it per user, REQ-161). */
const GD_RECENT = ['how-ai-works', 'first-hour-qa-lead', 'what-is-qa-pilot'];
