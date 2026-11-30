/* ==========================================================================
   Part 4c, Connections detail: Integration detail (SCR-41: GitHub, Slack, CI results, Jira), Webhooks (SCR-42) and the
   Webhook delivery log (SCR-43). Replaces the three stubs of part 3b by registering the same ids.
   All names, addresses, keys and secrets are made up (Lumen Freight, .test addresses, DEMO values).
   ========================================================================== */
const IXD_PROVS = ['github', 'slack', 'ci', 'jira'];
const IXD_VARS = { github: ['none', 'connecting', 'test', 'test-ok', 'test-failed', 'disconnect'], slack: ['none', 'error', 'test', 'test-ok', 'test-failed', 'disconnect'], ci: ['none', 'test', 'test-ok', 'test-failed'], jira: ['none', 'connect', 'conflicts', 'test', 'test-ok', 'test-failed', 'disconnect'] };
const IXD_STATES = ['default', ...IXD_PROVS.flatMap(p => [...(p === 'github' ? [] : [p]), ...IXD_VARS[p].map(v => p + '-' + v)]), 'loading', 'error', 'denied', 'not-found'];
const IXD_FAKE_KEY = 'qap_demo_a1b2';
const IXD_INFO = {
  github: { name: 'GitHub', icon: 'branch', line: 'Link pull requests and commits to bugs, and move a bug when its fix is merged.', who: 'Installed on lumen-freight (3 repositories)', check: 'Checked 4 minutes ago',
    fail: 'GitHub answered 401 bad_credentials. The app installation no longer has access to lumen-freight/portal. Reinstall the app on GitHub, then test again.', ok: 'GitHub answered. Read access works for 3 repositories.' },
  slack: { name: 'Slack', icon: 'hash', line: 'Post new critical bugs and release changes to a channel you choose.', who: 'Workspace lumenfreight, bot QA Pilot', check: 'Checked 22 minutes ago',
    fail: 'Slack answered invalid_auth. The bot token was revoked or replaced. Reconnect Slack to get a new one, then test again.', ok: 'Slack answered. The bot can post to #qa-alerts and #releases.' },
  ci: { name: 'CI results import', icon: 'pipeline', line: 'Send test results from your pipeline and see them as a test run.', who: 'Endpoint ready, key CI results, staging', check: 'Last import 3 hours ago',
    fail: 'The key you chose has no CI write scope (403 api_key_scope_denied). Choose a key with the ci:write scope, or create one, then test again.', ok: 'The endpoint answered and the key is accepted. No results were imported by this test.' },
  jira: { name: 'Jira', icon: 'ticket', line: 'Keep bugs in step with Jira issues. The QA Pilot workflow wins a status conflict.', who: 'Site lumen-freight.jira.test, project LUM', check: 'Checked 9 minutes ago',
    fail: 'Jira answered 401. The API token was rejected. Create a new token in Jira and paste it in, then test again.', ok: 'Jira answered. The project LUM is readable and 214 issue statuses are mapped.' },
};
function ixdWhich(p) {
  const st = S.state;
  for (const k of IXD_PROVS) { if (st === k) return { prov: k, v: '' }; if (st.startsWith(k + '-')) return { prov: k, v: st.slice(k.length + 1) }; }
  return { prov: IXD_PROVS.includes(p.provider) ? p.provider : '', v: '' };
}
const ixdState = (prov, v) => (prov === 'github' && !v ? 'default' : v ? prov + '-' + v : prov);
const ixdDis = () => (canChangeConn() ? '' : ' disabled aria-disabled="true"');
const ixdSw = (id, label, on, sub = '') => `<div class="ixd-sw"><label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}${ixdDis()} aria-describedby="${id}-h"><span></span></label><div><label for="${id}">${label}</label><p class="small muted" id="${id}-h">${sub}</p></div></div>`;
const ixdCopyBtn = (what, id) => `<button class="btn sm" type="button" data-action="ixd-copy" data-what="${what}" aria-label="Copy ${what}">${ic.copy}Copy</button>`;
const ixdCode = (text, what) => `<div class="ixd-codewrap"><pre class="lc-code" tabindex="0" aria-label="${what}"><code>${esc(text)}</code></pre>${ixdCopyBtn(what)}</div>`;
function ixdSec(title, body, open = true) {
  return `<details class="panel ixd-sec" ${open ? 'open' : ''}><summary><h2>${title}</h2><span class="smp-chev" aria-hidden="true">${ic.chev}</span></summary><div class="ixd-sec-body">${body}</div></details>`;
}
const ixdTbl = (heads, rows) => `<div class="table-wrap"><table class="t stackable"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td ${heads[i] ? `data-label="${heads[i]}"` : 'class="no-label"'}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

/* The status block: what is connected, the Test button and its three results, Disconnect. */
function ixdStatus(prov, v) {
  const info = IXD_INFO[prov], bad = v === 'test-failed' || v === 'error', st = bad ? ['at_risk', 'Needs attention'] : ['ready', 'Connected'];
  const testing = v === 'test';
  let box = '';
  if (testing) box = `<div class="banner info" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Testing the connection.</b> Making one safe read call to ${info.name}. This takes a few seconds.</div></div>`;
  else if (v === 'test-ok') box = `<div class="banner ok" role="status">${ic.check}<div><b>The test passed.</b> ${info.ok} Checked just now.</div></div>`;
  else if (v === 'test-failed') box = `<div class="banner error" role="alert">${ic.alert}<div><b>The test failed.</b> ${info.fail}<br><span class="small">This message is safe to share. It never contains a token or a secret.</span></div></div>`;
  else if (v === 'error' && prov === 'slack') box = `<div class="banner warn" role="alert">${ic.alert}<div><b>Slack needs attention.</b> The last 3 messages could not be delivered (invalid_auth). Each one was tried 3 times. See the error log below.</div></div>`;
  const edit = canChangeConn();
  const acts = `<div class="row ixd-acts"><button class="btn ${edit ? 'primary' : ''}" type="button" data-action="ixd-test" data-prov="${prov}" ${testing || !edit ? 'disabled aria-disabled="true"' : ''}>${testing ? '<span class="spinner" aria-hidden="true"></span>Testing' : 'Test connection'}</button>${edit ? `<a class="btn danger" href="${o('/settings/integrations/' + prov + '?state=' + prov + '-disconnect')}" aria-label="Disconnect ${info.name}">Disconnect</a>` : '<span class="small muted">Only an Org Admin can test or change this.</span>'}</div>`;
  return `<section class="panel ixd-head" aria-labelledby="ixd-h"><div class="int-head"><span class="int-icon" aria-hidden="true">${ic[info.icon]}</span><h2 id="ixd-h">${info.name} connection</h2><span class="badge ${st[0]}"><span class="dot"></span>${st[1]}</span></div><p class="small muted" style="margin:0">${info.line}</p>
    <dl class="set-facts"><dt>What is connected</dt><dd>${info.who}</dd><dt>Last check</dt><dd>${v === 'test-ok' ? 'Just now' : bad ? 'Failed 4 minutes ago' : info.check}</dd></dl>${box}${acts}</section>`;
}

/* Not connected: what happens and how to connect. */
function ixdConnect(prov, v) {
  const info = IXD_INFO[prov], edit = canChangeConn();
  const only = edit ? '' : `<p class="small muted" style="margin:0">Only an Org Admin can connect ${info.name}. Ask Amara Okafor, an Org Admin.</p>`;
  const head = `<section class="panel ixd-head" aria-labelledby="ixd-h"><div class="int-head"><span class="int-icon" aria-hidden="true">${ic[info.icon]}</span><h2 id="ixd-h">${info.name} is not connected</h2><span class="badge"><span class="dot"></span>Not connected</span></div><p class="small muted" style="margin:0">${info.line} Nothing is sent or received until you connect.</p>`;
  if (prov === 'github' && v === 'connecting') return head.replace('is not connected', 'is waiting for GitHub').replace('<span class="badge"><span class="dot"></span>Not connected</span>', '<span class="badge at_risk"><span class="dot"></span>Connecting</span>') + `<div class="banner info" role="status"><span class="spinner" aria-hidden="true"></span><div><b>Finish the installation on GitHub.</b> Pick the repositories QA Pilot may read, then come back to this page. It checks again every few seconds. The link back expires in 10 minutes.</div></div><div class="row"><a class="btn" href="${o('/settings/integrations/github?state=github-none')}">Cancel</a></div></section>`;
  if (prov === 'github') return head + `<ol class="set-list"><li>Install the free QA Pilot app on GitHub and choose the repositories.</li><li>Map each repository to a project here.</li><li>Put a bug key such as WEB-142 in a commit or pull request and it links to the bug.</li></ol>${only}<div class="row"><button class="btn primary" type="button" data-action="ixd-go" data-to="github-connecting"${ixdDis()}>Connect GitHub</button><a class="btn" href="${o('/guide/connect-github-slack-ci-jira')}">Read the guide</a></div></section>`;
  if (prov === 'slack') return head + `<ol class="set-list"><li>Add the free QA Pilot app to your Slack workspace.</li><li>Pick a channel for each event.</li><li>The bot token is stored encrypted and is never shown again.</li></ol>${only}<div class="row"><button class="btn primary" type="button" data-action="toast" data-msg="Slack install page opened"${ixdDis()}>Connect Slack</button><a class="btn" href="${o('/guide/connect-github-slack-ci-jira')}">Read the guide</a></div></section>`;
  if (prov === 'ci') return head + `<div class="banner warn">${ic.alert}<div><b>You need a key first.</b> The import endpoint accepts only an API key with the CI write scope, and there is none yet.</div></div>${only}<div class="row"><a class="btn primary" href="${o('/settings/api-keys?state=create')}">${ic.key}Create a key</a><a class="btn" href="${o('/guide/connect-github-slack-ci-jira')}">Read the guide</a></div></section>`;
  const bad = v === 'connect';
  return head + `<div class="stack"><div class="field ${bad ? 'invalid' : ''}"><label for="jc-site">Jira Cloud site</label><input class="input" id="jc-site" value="${bad ? 'http://10.0.0.5:8080' : ''}" placeholder="https://your-team.example.test" ${bad ? 'aria-invalid="true" aria-describedby="jc-site-e"' : ''}${ixdDis()}>${bad ? fieldErr('jc-site-e', 'The address must start with https and cannot point to a private network (422).') : ''}</div>
    <div class="field"><label for="jc-mail">Jira account email</label><input class="input" id="jc-mail" type="email" placeholder="name@example.test"${ixdDis()}></div>
    <div class="field"><label for="jc-tok">API token</label><input class="input" id="jc-tok" type="password" autocomplete="off" aria-describedby="jc-tok-h"${ixdDis()}><div class="hint" id="jc-tok-h">Create it in your Atlassian account. QA Pilot stores it encrypted and never shows it again.</div></div></div>${only}<div class="row"><button class="btn primary" type="button" data-action="ixd-go" data-to="jira-test"${ixdDis()}>Connect Jira</button><a class="btn" href="${o('/guide/connect-github-slack-ci-jira')}">Read the guide</a></div></section>`;
}

/* Provider sections */
const IXD_REPOS = [['lumen-freight/portal', 'Customer portal', 'WEB', true], ['lumen-freight/shipping-api', 'Shipping API', 'API', false], ['lumen-freight/driver-app', 'Driver app', 'MOB', false]];
function ixdGithub() {
  const repos = ixdTbl(['Repository', 'Project', 'Key pattern', 'Link status'], IXD_REPOS.map(r => [`<span class="mono">${r[0]}</span>`, r[1], `<span class="mono">${r[2]}-123</span>`, '<span class="badge ready"><span class="dot"></span>Linked</span>']));
  const rules = ixdTbl(['Project', 'What happens', 'Rule'], IXD_REPOS.map(r => [r[1], r[3] ? 'On. WEB-142 moved when pull request 412 merged, 2 days ago.' : 'Off. Bugs stay where they are.', ixdSw('gh-r-' + r[2], 'Rule for ' + r[1], r[3], '')]));
  const log = ixdTbl(['When', 'What happened'], [['4 min ago', 'Pull request 412 linked to WEB-142 (title, author, state and address)'], ['2 days ago', 'Pull request 412 merged. WEB-142 moved to Ready for retest through the workflow. Actor GitHub.'], ['3 days ago', 'Pull request 398 mentions API-88. API-88 is closed, so it was left alone.']]);
  return [
    ixdSec('Repositories', `<p class="small muted">Each repository is mapped to one project in this workspace. A repository mapped here can never act on another workspace.</p>${repos}<div class="row"><button class="btn" type="button" data-action="toast" data-msg="GitHub opened to choose more repositories"${ixdDis()}>${ic.plus}Add a repository</button></div>`),
    ixdSec('Link commits and pull requests by bug key', `<p>A bug key in a commit message, branch name or pull request title or body links it to the bug.</p><dl class="set-facts"><dt>Pattern</dt><dd><span class="mono">PROJECT-number</span>, for example <span class="mono">WEB-142</span></dd><dt>Example</dt><dd><span class="mono">Fix discount after address change (WEB-142)</span></dd><dt>What the bug shows</dt><dd>The title, author name, state and address of each link, to every role that can read the bug.</dd><dt>Ignored</dt><dd>Keys that belong to another workspace or do not exist. A repeated event never adds a second link.</dd></dl>`),
    ixdSec('Create an issue from a bug', `${ixdSw('gh-issue', 'Show Create GitHub issue on bugs', true, 'Anyone who can edit a bug sees the button. One issue per bug. A second try returns 409 issue_exists.')}<div class="grid g2"><div class="ixd-card"><b>Sent to GitHub</b><p class="small">Title, steps to reproduce, expected result, actual result and a link back to the bug.</p></div><div class="ixd-card"><b>Never sent</b><p class="small">Comments and attachments.</p></div></div>`),
    ixdSec('Move a bug when its pull request merges', `<p>Optional, per project. When a linked pull request merges, a bug moves to Ready for retest through your normal workflow rules. A closed bug is left alone. If the move is not allowed, the bug gets an activity note that says why.</p>${rules}`, false),
    ixdSec('Recent events', log, false),
  ].join('');
}
function ixdSlack(v) {
  const ch = n => `<select class="select" aria-label="Channel for ${n}"${ixdDis()}><option>#qa-alerts</option><option>#releases</option><option>#general</option></select>`;
  const ev = [['New critical bug', true, 0], ['SLA breach', true, 0], ['Release verdict', true, 1], ['Scheduled report (approved reports only)', false, 1]];
  const evTbl = ixdTbl(['Event', 'Channel', 'Send'], ev.map(([n, on, c], i) => [n, ch(n).replace('<option>' + ['#qa-alerts', '#releases'][c] + '</option>', '<option selected>' + ['#qa-alerts', '#releases'][c] + '</option>'), ixdSw('sl-e' + i, 'Send ' + n, on, '')]));
  const errors = ixdTbl(['When', 'Message', 'Result'], v === 'error'
    ? [['8 min ago', 'New critical bug WEB-142', '<span class="badge blocked"><span class="dot"></span>Failed after 3 tries</span> invalid_auth'], ['1 hour ago', 'SLA breach on WEB-141', '<span class="badge blocked"><span class="dot"></span>Failed after 3 tries</span> invalid_auth'], ['2 hours ago', 'Release verdict WEB 2.4.0', '<span class="badge blocked"><span class="dot"></span>Failed after 3 tries</span> invalid_auth']]
    : [['22 min ago', 'New critical bug WEB-142', '<span class="badge ready"><span class="dot"></span>Delivered</span>'], ['Yesterday', 'Release verdict WEB 2.3.2', '<span class="badge ready"><span class="dot"></span>Delivered</span>']]);
  return [
    ixdSec('Channels and events', `<p class="small muted">Pick a channel for each event. No event is sent for a project the channel is not mapped to. Projects mapped: Customer portal, Shipping API, Driver app.</p>${evTbl}`),
    ixdSec('What a message holds', `<p>Titles, keys and links. Never descriptions or attachments. A message that cannot be delivered is tried 3 times, then it shows in the error log below.</p>`),
    ixdSec('Create a bug from a Slack message', `${ixdSw('sl-sc', 'Message shortcut', true, 'Opens a prefilled bug form in Slack. The person is matched to a member by email, and the bug is created as that member under their role.')}<ul class="set-list"><li>A Slack user with no matching member gets a safe message and no bug is created.</li><li>Every request is checked with the Slack signing secret (401 webhook_signature_invalid when it fails).</li><li>If the free Slack plan limits block the shortcut, this card says so and the feature stays off.</li></ul>`, false),
    ixdSec(v === 'error' ? 'Error log (3 failures)' : 'Delivery log', errors, v === 'error'),
  ].join('');
}
function ixdCi() {
  const runs = ixdTbl(['Run', 'When', 'Results', 'Not matched'], CI_RUNS.map(r => { const c = ciCounts(r); return [`<a href="${o('/runs/' + r.id)}">${r.id} ${esc(r.name)}</a>`, r.started + ' hours ago', `${r.results.length} (${c.fail} failed)`, ciUnmatched(r).length]; }));
  const step = '- name: Send test results to QA Pilot\n  if: always()\n  run: |\n    curl --fail --silent --show-error \\\n      -H "Authorization: Bearer ${{ secrets.QAP_API_KEY }}" \\\n      -F "file=@test-results/junit.xml" \\\n      -F "project_id=YOUR_PROJECT_ID" \\\n      -F "run_name=Nightly ${{ github.run_number }}" \\\n      -F "commit_sha=${{ github.sha }}" \\\n      -F "branch=${{ github.ref_name }}" \\\n      -F "external_run_id=${{ github.run_id }}" \\\n      https://api.qapilot.test/api/v1/orgs/YOUR_ORG_ID/ci/results';
  return [
    ixdSec('Endpoint', `<p>Send a JUnit XML or Playwright JSON file of up to 10 MB with the project, a run name, the commit and the branch. A repeat of the same run id returns the same run.</p>${ixdCode('POST https://api.qapilot.test/api/v1/orgs/YOUR_ORG_ID/ci/results', 'the endpoint')}<p class="small muted">Malformed files return 422 ci_payload_invalid with the first problem. Files are parsed with external entities and DTDs switched off.</p>`),
    ixdSec('Key to use', `<div class="field"><label for="ci-key">API key</label><select class="select" id="ci-key"${ixdDis()}><option>CI results, staging (${IXD_FAKE_KEY}, CI write)</option></select><div class="hint">Only keys with the CI write scope are listed. A pipeline key does nothing else. Store it as a secret in your CI, never in the repository.</div></div><div class="row"><a class="btn" href="${o('/settings/api-keys?state=create')}">${ic.key}Create a key</a></div>`),
    ixdSec('Ready GitHub Actions step', `<p>Add this step after your tests. It holds no secret: the key comes from the repository secret QAP_API_KEY.</p>${ixdCode(step, 'the GitHub Actions step')}`),
    ixdSec('How a result is matched to a case', `<fieldset class="ixd-radios"><legend class="sr-only">Mapping rule</legend><label class="checkbox"><input type="radio" name="ci-map" checked${ixdDis()}>By case id first, then by name</label><label class="checkbox"><input type="radio" name="ci-map"${ixdDis()}>By case id only</label><label class="checkbox"><input type="radio" name="ci-map"${ixdDis()}>By name only</label></fieldset><p class="small muted">A case id is a code such as TC-103 in the test name. A name match needs the same text as the case title. Tests with no match are listed so you can match, create or ignore them. <a href="${o('/runs/R-34')}">See the unmatched tests of the last import</a>.</p>`, false),
    ixdSec('Recent imports', runs, false),
  ].join('');
}
function ixdJira(v) {
  const maps = [['Title', 'Summary', 'Both ways. The last write wins inside 5 minutes.'], ['Description', 'Description', 'To Jira when the issue is created.'], ['Severity', 'Priority', 'To Jira. Critical is Highest, High is High, Medium is Medium, Low is Low.'], ['Assignee', 'Assignee', 'Both ways, matched by email.'], ['Status', 'Status', 'Both ways, through the table below. The QA Pilot workflow wins.'], ['Comments', 'Comments', 'Both ways. Append only: an edit in Jira is never copied.']];
  const st = [['New', 'To Do'], ['Triaged', 'To Do'], ['In progress', 'In Progress'], ['Fixed', 'In Review'], ['Ready for retest', 'Ready for QA'], ['Verified', 'Done'], ['Closed', 'Done'], ['Reopened', 'To Do'], ["Won't fix", "Won't Do"]];
  const rules = `<ol class="ixd-rules"><li><b>The last write wins, per field, inside 5 minutes.</b> If a title is changed in both places within 5 minutes, the later change is kept.</li><li><b>Status follows QA Pilot.</b> If Jira moves an issue to a status that QA Pilot does not allow from where the bug is, the bug stays put and Jira is set back with a note.</li><li><b>Comments are append only.</b> A new comment is copied to the other side. An edited or deleted comment is never changed remotely.</li><li><b>No loops.</b> Every synced change carries a mark of where it started, so a change is never sent back to its origin.</li></ol><p class="small muted">Every conflict is written to the log below for Org Admins and QA Leads.</p>`;
  const ex = `<div class="ixd-ex"><h3>Example: a status conflict</h3><ol class="ixd-tl"><li><span class="mono small">10:02</span> Bug WEB-141 is Triaged in QA Pilot.</li><li><span class="mono small">10:04</span> Someone moves the linked issue LUM-88 to Done in Jira.</li><li><span class="mono small">10:04</span> QA Pilot checks its workflow. A Triaged bug cannot go straight to Closed, so the move is refused.</li><li><span class="mono small">10:05</span> <b>Result:</b> WEB-141 stays Triaged. LUM-88 is set back to To Do with the comment "Status reverted by QA Pilot: Triaged cannot move to Closed." The conflict is logged.</li></ol></div>`;
  const log = ixdTbl(['When', 'Item', 'What happened', 'Result'], [
    ['2 days ago', 'WEB-141 and LUM-88', 'Jira moved the issue to Done. QA Pilot does not allow Triaged to Closed.', '<span class="badge ready"><span class="dot"></span>Resolved</span> Jira set back to To Do'],
    ['4 days ago', 'WEB-139 and LUM-84', 'Title changed in both places 3 minutes apart.', '<span class="badge ready"><span class="dot"></span>Resolved</span> Later change kept (Jira)'],
    ['6 days ago', 'API-88 and LUM-79', 'Comment edited in Jira.', '<span class="badge ready"><span class="dot"></span>Resolved</span> Not copied, comments are append only'],
    ...(v === 'conflicts' ? [['9 min ago', 'WEB-142 and LUM-91', 'Jira did not answer when QA Pilot sent a status change (503).', '<span class="badge at_risk"><span class="dot"></span>Will retry</span> Next try in 5 minutes']] : []),
  ]);
  return [
    ixdSec('Site and project', `<div class="grid g2"><div class="field"><label for="jr-site">Jira Cloud site</label><input class="input" id="jr-site" value="https://lumen-freight.jira.test" readonly></div><div class="field"><label for="jr-proj">Jira project</label><select class="select" id="jr-proj"${ixdDis()}><option>LUM, Lumen Freight work</option></select></div><div class="field"><label for="jr-qp">QA Pilot project</label><select class="select" id="jr-qp"${ixdDis()}>${PROJECTS.map(p => `<option>${p.name}</option>`).join('')}</select></div><div class="field"><label for="jr-tok">API token</label><input class="input" id="jr-tok" value="Stored encrypted, not shown" readonly></div></div><p class="small muted">A bug can link to a Jira issue, or create one. The link shows on both sides. Disconnect stops the sync and keeps the links.</p>`),
    ixdSec('Field mapping', ixdTbl(['QA Pilot field', 'Jira field', 'How it syncs'], maps)),
    ixdSec('Status mapping', ixdTbl(['QA Pilot status', 'Jira status'], st.map(([a, b]) => [a, `<select class="select" aria-label="Jira status for ${a}"${ixdDis()}><option>${b}</option></select>`])), false),
    ixdSec('When both sides change the same thing', `${rules}${ex}`),
    ixdSec(v === 'conflicts' ? 'Conflict and error log (1 will retry)' : 'Conflict and error log', log, v === 'conflicts'),
  ].join('');
}

function scrIntegrationDetail(p) {
  const { prov, v } = ixdWhich(p);
  const info = prov && IXD_INFO[prov];
  const crumb = `<a href="${o('/settings/integrations')}">Integrations</a> / ${info ? info.name : 'Not found'}`;
  if (!info || S.state === 'not-found') return settingsPage('integrations', { crumb, title: 'Integration not found', sub: 'The address names a connection that does not exist.', body: () => emptyBox(ic.search, 'There is no such connection', 'QA Pilot connects to GitHub, Slack, CI results and Jira. Choose one from the list.', `<a class="btn primary" href="${o('/settings/integrations')}">Back to integrations</a>`) });
  const none = v === 'none' || v === 'connecting' || v === 'connect';
  const body = () => {
    const ro = canChangeConn() ? '' : roNote(`You can see this connection and its settings. Only an Org Admin can change, test or remove it.`);
    if (none) return ro + ixdConnect(prov, v);
    const dlg = v === 'disconnect' && canChangeConn() ? setDialog({ id: 'ixd-dc', title: `Disconnect ${info.name}?`, cls: 'sheet-md', body: `<ul class="set-list"><li>QA Pilot stops ${prov === 'ci' ? 'accepting imports from this key' : 'sending and receiving events'} at once.</li><li>The stored ${prov === 'ci' ? 'key link is' : 'token is'} deleted and cannot be recovered.</li><li>${prov === 'jira' ? 'Links between bugs and Jira issues are kept, and the sync stops.' : 'Bugs, runs and releases keep their history.'}</li><li>Features that need ${info.name} answer 409 integration_not_connected until you connect again.</li></ul><p class="small">The change is written to the audit log.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><a class="btn danger-solid" href="${o('/settings/integrations?state=none')}">Disconnect ${info.name}</a>` }) : '';
    const sec = { github: ixdGithub, slack: () => ixdSlack(v), ci: ixdCi, jira: () => ixdJira(v) }[prov]();
    return ro + ixdStatus(prov, v) + `<div class="stack ixd-secs">${sec}</div>` + dlg;
  };
  return settingsPage('integrations', { crumb, title: info.name, sub: info.line, body, skeleton: 'detail' });
}
registerScreen({ id: 'integration-detail', route: '/o/:org/settings/integrations/:provider', title: 'Integration details', nav: 'settings', roles: R_OAQL, states: IXD_STATES, sample: '/o/lumen/settings/integrations/github', checkRoles: ['org_admin', 'qa_lead'], render: p => scrIntegrationDetail(p) });
registerAfterRender('integration-detail', () => { if (window.innerWidth <= 640) document.querySelectorAll('.ixd-sec').forEach((d, i) => { if (i > 0) d.open = false; }); });

/* ---- Webhooks (SCR-42) ---- */
const WHK_EVENTS = [
  ['bug.created', 'A bug is created by any route', 'bug_id, key, project_id, severity, status, reporter_id'],
  ['bug.updated', 'A field other than status changes', 'bug_id, key, changed_fields (names only)'],
  ['bug.status_changed', 'A status move completes', 'bug_id, key, from_status, to_status, actor_id, via'],
  ['run.completed', 'A manual or automated run completes', 'run_id, project_id, run_type, counts, pass_rate'],
  ['release.status_changed', 'A release changes status', 'release_id, project_id, from_status, to_status, readiness'],
];
const WHK_LIST = [
  { id: 'wh1', url: 'https://hooks.lumenfreight.test/qa-pilot', events: ['bug.created', 'bug.status_changed', 'release.status_changed'], status: 'active', last: '9 minutes ago', code: 200, created: '12 Oct 2026' },
  { id: 'wh2', url: 'https://ci.lumenfreight.test/hooks/qa-runs', events: ['run.completed'], status: 'active', last: '2 hours ago', code: 200, created: '3 Nov 2026' },
  { id: 'wh3', url: 'https://staging.lumenfreight.test/hooks/old', events: ['bug.updated'], status: 'disabled', last: '2 days ago', code: 503, created: '8 Aug 2026', reason: 'Every delivery failed for 7 days (last answer 503), so it was disabled on 14 Nov 2026. An Org Admin was notified.' },
];
const WHK_FAKE_SECRET = 'whsec_demo_DEMO0000FAKE1111FAKE2222FAKE3333';
const WHK_BADGE = { active: ['ready', 'Active'], paused: ['', 'Paused'], disabled: ['blocked', 'Disabled after 7 days of failures'] };
const WHK_STATES = ['default', 'empty', 'create', 'create-invalid', 'create-blocked', 'secret', 'edit', 'rotate', 'rotate-secret', 'delete', 'loading', 'error', 'denied'];
const whkPath = id => o('/settings/integrations/webhooks' + (id ? '/' + id : ''));
const whkEvChips = list => `<div class="row key-scopes">${list.map(e => `<span class="key-scope">${e}</span>`).join('')}</div>`;
function whkRow(w) {
  const [bc, bl] = WHK_BADGE[w.status];
  return `<tr class="${w.status === 'disabled' ? 'set-off' : ''}"><td class="title-cell"><b class="mono" style="white-space:normal;word-break:break-all">${esc(w.url)}</b><span class="small muted">Created ${w.created}</span></td><td data-label="Events">${whkEvChips(w.events)}</td>
    <td data-label="Status"><span class="badge ${bc}"><span class="dot"></span>${bl}</span>${w.reason ? `<div class="small muted" style="margin-top:4px">${w.reason}</div>` : ''}</td>
    <td data-label="Last delivery" class="small">${w.code} ${w.code === 200 ? 'OK' : 'error'}, ${w.last}</td>
    <td data-label="Active">${ixdSw2('whk-sw-' + w.id, 'Active for ' + w.url, w.status === 'active')}</td>
    <td class="no-label"><div class="row"><a class="btn sm" href="${whkPath(w.id)}" aria-label="View deliveries of ${esc(w.url)}">Deliveries</a><a class="btn sm" href="${whkPath() + '?state=edit'}" aria-label="Edit ${esc(w.url)}">Edit</a><a class="btn sm" href="${whkPath() + '?state=rotate'}" aria-label="Rotate secret of ${esc(w.url)}">Rotate secret</a><a class="btn sm danger" href="${whkPath() + '?state=delete'}" aria-label="Delete ${esc(w.url)}">Delete</a></div></td></tr>`;
}
const ixdSw2 = (id, label, on) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} aria-label="${esc(label)}"><span></span></label>`;
function whkDialog(st) {
  const evBoxes = (sel, inv) => `<fieldset class="key-scopes-f ${inv ? 'invalid' : ''}" ${inv ? 'aria-describedby="wh-ev-e"' : ''}><legend>Events</legend>${WHK_EVENTS.map(([k, d]) => `<label class="key-opt"><input type="checkbox" ${sel.includes(k) ? 'checked' : ''}><span><b class="mono">${k}</b><span class="small muted">${d}</span></span></label>`).join('')}${inv ? fieldErr('wh-ev-e', 'Choose at least one event.') : ''}</fieldset>`;
  if (st === 'create' || st === 'create-invalid' || st === 'create-blocked') {
    const bad = st !== 'create', blocked = st === 'create-blocked';
    return setDialog({ id: 'wh-new', title: 'Create a webhook', cls: 'sheet-md', body: `<div class="field ${bad ? 'invalid' : ''}"><label for="wh-url">Endpoint address</label><input class="input" id="wh-url" value="${blocked ? 'https://192.168.1.20/hooks' : bad ? 'http://hooks.lumenfreight.test/qa' : ''}" placeholder="https://example.test/hooks/qa-pilot" ${bad ? 'aria-invalid="true" aria-describedby="wh-url-e"' : 'aria-describedby="wh-url-h"'}>${bad ? fieldErr('wh-url-e', blocked ? 'That address points to a private or internal network. A webhook can only call a public https address (422).' : 'The address must start with https (422).') : '<div class="hint" id="wh-url-h">https only. It is checked again every time QA Pilot sends, and redirects are not followed.</div>'}</div>${evBoxes(bad ? [] : ['bug.created'], bad)}<div class="ixd-sw"><label class="switch"><input type="checkbox" id="wh-active" checked aria-describedby="wh-active-h"><span></span></label><div><label for="wh-active">Active</label><p class="small muted" id="wh-active-h">Turn it off to keep the endpoint without sending anything.</p></div></div><div class="banner info">${ic.info}<div>QA Pilot makes a signing secret when you save. You see it once.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="whk-create">Create webhook</button>` });
  }
  if (st === 'edit') return setDialog({ id: 'wh-ed', title: 'Edit webhook', cls: 'sheet-md', body: `<div class="field"><label for="wh-url">Endpoint address</label><input class="input" id="wh-url" value="${WHK_LIST[0].url}"></div>${evBoxes(WHK_LIST[0].events, false)}<div class="ixd-sw"><label class="switch"><input type="checkbox" id="wh-active" checked aria-describedby="wh-active-h"><span></span></label><div><label for="wh-active">Active</label><p class="small muted" id="wh-active-h">The secret is not shown again. Use Rotate secret to get a new one.</p></div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="whk-saved">Save changes</button>` });
  if (st === 'secret' || st === 'rotate-secret') {
    const rot = st === 'rotate-secret';
    return setDialog({ id: 'wh-sec', title: rot ? 'New signing secret' : 'Webhook created', cls: 'sheet-md', body: `<div class="banner warn" role="alert">${ic.alert}<div><b>Copy the secret now.</b> It is shown once and cannot be shown again. If you lose it, rotate it.</div></div><div class="key-secret"><code id="whk-secret-v">${WHK_FAKE_SECRET}</code><button class="btn" type="button" data-action="ixd-copy" data-what="the secret">${ic.copy}Copy</button></div><p class="small muted">This is a made up value for the design preview. It is not a working secret.</p>${rot ? '<p class="small">The old secret keeps working for 24 hours, so you can switch over without a gap.</p>' : '<p class="small">QA Pilot signs every delivery with this secret. See how to check the signature on this page.</p>'}<label class="checkbox"><input type="checkbox" id="key-stored">I have stored it somewhere safe</label>`, foot: `<button class="btn primary" id="key-done" data-action="set-close" disabled aria-disabled="true">Done</button>` });
  }
  if (st === 'rotate') return setDialog({ id: 'wh-rot', title: 'Rotate the secret?', cls: 'sheet-md', body: `<p>A new signing secret is made for <span class="mono">${WHK_LIST[0].url}</span>. The old one keeps working for 24 hours. Update your endpoint before then.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="whk-rotate">Rotate secret</button>` });
  if (st === 'delete') return setDialog({ id: 'wh-del', title: 'Delete this webhook?', cls: 'sheet-md', body: `<div class="banner error">${ic.alert}<div><b>This cannot be undone.</b> QA Pilot stops sending events to this address and the delivery log of this endpoint is removed.</div></div>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn danger-solid" data-action="set-close">Delete webhook</button>` });
  return '';
}
function whkBody() {
  const st = S.state;
  const verify = `const crypto = require('crypto');\nfunction verify(header, rawBody, secret) {\n  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')));\n  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;\n  const expected = crypto.createHmac('sha256', secret).update(parts.t + '.' + rawBody).digest('hex');\n  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));\n}`;
  const list = st === 'empty' ? emptyBox(ic.webhook, 'No webhooks yet', 'A webhook sends a signed message to your own address when a bug, run or release changes. Create one to feed a dashboard, a chat bot or an internal tool.', `<button class="btn primary" data-action="whk-open-create">${ic.plus}Create a webhook</button>`)
    : `<section class="panel"><div class="panel-head"><h2>Endpoints</h2><span class="badge">${WHK_LIST.length} endpoints</span></div><div class="table-wrap"><table class="t stackable"><thead><tr><th>Endpoint</th><th>Events</th><th>Status</th><th>Last delivery</th><th>Active</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${WHK_LIST.map(whkRow).join('')}</tbody></table></div></section>`;
  const cat = ixdSec('Events you can choose', ixdTbl(['Event', 'Fires when', 'Data sent'], [...WHK_EVENTS.map(([a, b, c]) => [`<span class="mono">${a}</span>`, b, `<span class="small">${c}</span>`]), ['<span class="mono">webhook.test</span>', 'You choose Send a test event', '<span class="small">message</span>']]) + '<p class="small muted">A payload holds ids and keys. It never holds descriptions or attachments.</p>', false);
  const sign = ixdSec('How to check a signature', `<p>Every delivery carries the header <span class="mono">X-QAPilot-Signature: t=&lt;unix time&gt;,v1=&lt;hex&gt;</span>. The value v1 is an HMAC SHA 256 of the text <span class="mono">t.body</span> made with your secret.</p><ol class="set-list"><li>Read t and v1 from the header.</li><li>Reject the request when t is more than 5 minutes old.</li><li>Make the HMAC of t, a dot and the raw body with your secret, and compare it to v1 in constant time.</li></ol>${ixdCode(verify, 'the example check')}`, false);
  const rules = `<div class="banner info">${ic.info}<div>A failed delivery is tried again after 1, 5 and 30 minutes, then 3 more times over 24 hours, then it stops. An endpoint that fails for 7 days is disabled and you are told. Deliveries are kept for 30 days.</div></div>`;
  return `<div class="set-cards">${rules}${list}${cat}${sign}</div>${whkDialog(st)}`;
}
function scrWebhooks() {
  return settingsPage('integrations', { allow: S.role === 'org_admin', deny: { label: 'Webhooks', who: 'an Org Admin', roles: R_OA }, crumb: `<a href="${o('/settings/integrations')}">Integrations</a> / Webhooks`, title: 'Webhooks', sub: 'Send signed events to your own endpoints when bugs, runs and releases change.', body: whkBody, skeleton: 'table', actions: S.state === 'empty' ? '' : `<button class="btn primary" data-action="whk-open-create">${ic.plus}Create a webhook</button>` });
}
registerScreen({ id: 'webhooks', route: '/o/:org/settings/integrations/webhooks', title: 'Webhooks', nav: 'settings', roles: R_OA, states: WHK_STATES, sample: '/o/lumen/settings/integrations/webhooks', checkRoles: ['org_admin', 'qa_lead'], render: () => scrWebhooks() });

/* ---- Webhook delivery log (SCR-43) ---- */
const WHD = [
  { id: 'd1', when: '16 Nov, 09:51', event: 'bug.status_changed', status: 'ok', code: 200, ms: 142, tries: 1, next: 'None', resp: 'ok' },
  { id: 'd2', when: '16 Nov, 09:44', event: 'bug.created', status: 'ok', code: 200, ms: 98, tries: 1, next: 'None', resp: 'ok' },
  { id: 'd3', when: '16 Nov, 09:12', event: 'release.status_changed', status: 'retry', code: 503, ms: 3002, tries: 2, next: 'In 4 minutes (attempt 3 of 7)', resp: '{"error":"upstream temporarily unavailable"}' },
  { id: 'd4', when: '16 Nov, 08:30', event: 'bug.created', status: 'ok', code: 200, ms: 121, tries: 2, next: 'None', resp: 'ok' },
  { id: 'd5', when: '15 Nov, 22:10', event: 'bug.status_changed', status: 'dead', code: 500, ms: 804, tries: 7, next: 'Stopped after 7 attempts', resp: '{"error":"internal error","request":"r-7731"}' },
  { id: 'd6', when: '15 Nov, 16:02', event: 'bug.created', status: 'ok', code: 200, ms: 110, tries: 1, next: 'None', resp: 'ok' },
];
const WHD_BADGE = { ok: ['ready', 'Delivered'], retry: ['at_risk', 'Retrying'], dead: ['blocked', 'Abandoned'] };
const WHD_STATES = ['default', 'filtered', 'empty', 'detail', 'detail-ok', 'detail-abandoned', 'redeliver', 'redelivered', 'loading', 'error', 'denied'];
const whdOf = st => (st === 'detail-ok' ? 'd1' : st === 'detail-abandoned' ? 'd5' : 'd3');
const WHD_SIG = 'X-QAPilot-Signature: t=1763284320,v1=a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
function whdRow(d) {
  const [bc, bl] = WHD_BADGE[d.status];
  return `<tr><td data-label="Time" class="small">${d.when}</td><td data-label="Event"><span class="mono small">${d.event}</span></td><td data-label="Status"><span class="badge ${bc}"><span class="dot"></span>${bl}</span></td><td data-label="Response" class="small">${d.code}</td><td data-label="Duration" class="small">${d.ms} ms</td><td data-label="Attempts" class="small">${d.tries} of 7</td><td data-label="Next retry" class="small">${d.next}</td><td class="no-label"><a class="btn sm" href="${whkPath('wh1')}?state=${d.status === 'ok' ? 'detail-ok' : d.status === 'dead' ? 'detail-abandoned' : 'detail'}" aria-label="Open details of the ${d.event} delivery at ${d.when}">Details</a></td></tr>`;
}
function whdDrawer(st) {
  const d = WHD.find(x => x.id === whdOf(st)), [bc, bl] = WHD_BADGE[d.status], me2 = canChangeConn();
  const payload = `{\n  "event_id": "evt_demo_0001",\n  "event": "${d.event}",\n  "occurred_at": "2026-11-16T09:12:04Z",\n  "org_id": "00000000-0000-4000-8000-000000000001",\n  "data": {\n    "release_id": "r1",\n    "project_id": "p1",\n    "from_status": "planned",\n    "to_status": "in_testing",\n    "readiness": "blocked"\n  }\n}`;
  const attempts = d.tries === 1 ? [[1, d.when, d.code, d.ms + ' ms', d.resp]] : d.status === 'dead' ? [[1, '22:10', 500, '790 ms', d.resp], [2, '22:11', 500, '802 ms', d.resp], [3, '22:16', 500, '811 ms', d.resp], [4, '22:46', 500, '798 ms', d.resp], [5, '03:10', 500, '806 ms', d.resp], [6, '10:10', 500, '799 ms', d.resp], [7, '22:10', 500, '804 ms', d.resp]] : [[1, '09:12', 503, '3002 ms', d.resp], [2, '09:13', d.code, d.ms + ' ms', d.resp]];
  return `<div class="whk-drawer-back" data-action="whk-close"></div><aside class="whk-drawer" role="dialog" aria-modal="true" aria-labelledby="whd-h" tabindex="-1"><div class="whk-drawer-head"><h2 id="whd-h">Delivery details</h2><a class="btn ghost icon-btn" id="whd-close" href="${whkPath('wh1')}" aria-label="Close details">${ic.x}</a></div><div class="whk-drawer-body">
    <dl class="set-facts"><dt>Event</dt><dd><span class="mono">${d.event}</span></dd><dt>Status</dt><dd><span class="badge ${bc}"><span class="dot"></span>${bl}</span></dd><dt>Endpoint</dt><dd class="mono" style="white-space:normal;word-break:break-all">${WHK_LIST[0].url}</dd><dt>Attempts</dt><dd>${d.tries} of 7. ${d.next}.</dd></dl>
    <div><h3 class="whk-h3">Signature header sent</h3>${ixdCode(WHD_SIG, 'the signature header')}<p class="small muted">Made with the secret of this endpoint. The secret itself is never shown or logged.</p></div>
    <div><h3 class="whk-h3">Payload</h3>${ixdCode(payload, 'the payload')}<p class="small muted">Ids and keys only. No descriptions and no attachments.</p></div>
    <div><h3 class="whk-h3">Attempts</h3>${ixdTbl(['No.', 'Time', 'Answer', 'Duration', 'First 200 characters of the response'], attempts.map(a => [a[0], a[1], a[2], a[3], `<span class="mono small" style="white-space:normal;word-break:break-all">${esc(a[4])}</span>`])).replace('<div class="table-wrap">', '<div class="table-wrap" tabindex="0" role="region" aria-label="Attempts table">')}</div>
    ${me2 ? `<div class="row"><a class="btn primary" href="${whkPath('wh1')}?state=redeliver">${ic.refresh}Redeliver</a><span class="small muted">Sends this event again with a new attempt.</span></div>` : ''}</div></aside>`;
}
function whdBody() {
  const st = S.state;
  const rows = st === 'filtered' ? WHD.filter(d => d.status === 'retry') : WHD;
  const filters = `<div class="filters whd-filters"><div class="field"><label for="whd-s">Status</label><select class="select" id="whd-s"><option ${st === 'filtered' ? '' : 'selected'}>All</option><option>Delivered</option><option ${st === 'filtered' ? 'selected' : ''}>Retrying</option><option>Abandoned</option></select></div><div class="field"><label for="whd-e">Event</label><select class="select" id="whd-e"><option>All events</option>${WHK_LIST[0].events.map(e => `<option>${e}</option>`).join('')}</select></div>${st === 'filtered' ? `<a class="btn" href="${whkPath('wh1')}">Clear filters</a>` : ''}</div>`;
  const top = `<section class="panel"><div class="panel-body stack"><div class="row"><span class="mono" style="white-space:normal;word-break:break-all">${WHK_LIST[0].url}</span><span class="badge ready"><span class="dot"></span>Active</span></div>${whkEvChips(WHK_LIST[0].events)}<div class="row"><button class="btn" type="button" data-action="toast" data-msg="A webhook.test event was sent. Check the log in a moment.">Send a test event</button><span class="small muted">Failed deliveries are tried again after 1, 5 and 30 minutes, then 3 more times over 24 hours. Kept for 30 days.</span></div></div></section>`;
  const tbl = st === 'empty' ? emptyBox(ic.webhook, 'No deliveries yet', 'Deliveries appear here as soon as a bug, run or release changes, or when you send a test event. Each one shows its answer and every retry.', `<button class="btn primary" data-action="toast" data-msg="A webhook.test event was sent. Check the log in a moment.">Send a test event</button>`)
    : `<section class="panel">${filters}<div class="table-wrap"><table class="t stackable"><thead><tr><th>Time</th><th>Event</th><th>Status</th><th>Response</th><th>Duration</th><th>Attempts</th><th>Next retry</th><th><span class="sr-only">Details</span></th></tr></thead><tbody>${rows.map(whdRow).join('')}</tbody></table></div><div class="panel-body small muted" role="status">${rows.length} of ${WHD.length} deliveries${st === 'filtered' ? ', filtered by Retrying' : ''}.</div></section>`;
  const dlg = st === 'redeliver' ? setDialog({ id: 'whd-rd', title: 'Redeliver this event?', cls: 'sheet-md', body: `<p>The same payload is sent again to <span class="mono">${WHK_LIST[0].url}</span> with a fresh signature and a new attempt. Your endpoint should handle the same event id twice.</p>`, foot: `<button class="btn" data-action="set-close">Cancel</button><button class="btn primary" data-action="whd-redeliver">Redeliver</button>` }) : '';
  const ok = st === 'redelivered' ? `<div class="banner ok" role="status">${ic.check}<div><b>Queued.</b> A new attempt starts within a minute (202). The result shows in the log.</div></div>` : '';
  return `<div class="set-cards">${ok}${top}${tbl}</div>${dlg}${st.startsWith('detail') ? whdDrawer(st) : ''}`;
}
function scrWebhookLog() {
  return settingsPage('integrations', { allow: S.role === 'org_admin', deny: { label: 'Webhook deliveries', who: 'an Org Admin', roles: R_OA }, crumb: `<a href="${o('/settings/integrations')}">Integrations</a> / <a href="${whkPath()}">Webhooks</a> / Deliveries`, title: 'Webhook deliveries', sub: 'Every attempt to reach one endpoint, with its answer and its retries.', body: whdBody, skeleton: 'table' });
}
registerScreen({ id: 'webhook-log', route: '/o/:org/settings/integrations/webhooks/:id', title: 'Webhook deliveries', nav: 'settings', roles: R_OA, states: WHD_STATES, sample: '/o/lumen/settings/integrations/webhooks/wh1', checkRoles: ['org_admin', 'qa_lead'], render: () => scrWebhookLog() });
registerAfterRender('webhook-log', () => { const c = document.getElementById('whd-close'); if (c) c.focus(); });

registerActions((el, e) => ({
  'ixd-test': () => { const prov = el.dataset.prov; setState(ixdState(prov, 'test')); setTimeout(() => { if (parse().params.get('state') === ixdState(prov, 'test')) setState(ixdState(prov, 'test-ok')); }, 1100); },
  'ixd-go': () => setState(el.dataset.to),
  'ixd-copy': () => { el.innerHTML = `${ic.check}Copied`; toast(`Copied ${el.dataset.what || 'to the clipboard'}`); },
  'whk-open-create': () => setState('create'),
  'whk-create': () => setState('secret'),
  'whk-rotate': () => setState('rotate-secret'),
  'whk-saved': () => { toast('Webhook saved'); setState('default'); },
  'whd-redeliver': () => setState('redelivered'),
  'whk-close': () => go(whkPath('wh1')),
}));
document.addEventListener('keydown', e => {
  const dr = document.querySelector('.whk-drawer'); if (!dr) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); go(whkPath('wh1')); return; }
  if (e.key === 'Tab') {
    const f = [...dr.querySelectorAll('a[href], button, input, select, textarea, pre[tabindex], .table-wrap[tabindex]')].filter(x => !x.disabled); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dr)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}, true);
document.addEventListener('change', e => {
  if (e.target.id !== 'key-stored' || !document.getElementById('whk-secret-v')) return;
  const b = document.getElementById('key-done'); if (!b) return;
  b.disabled = !e.target.checked; b.setAttribute('aria-disabled', String(!e.target.checked));
});
