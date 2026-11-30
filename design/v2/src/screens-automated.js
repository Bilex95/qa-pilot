/* ==========================================================================
   Part 4b, automated runs next to manual runs: the changes to the runs list (source badge, commit, branch, duration, filters), the
   automated run page (results by suite, failure text, flaky marks), SCR-70 unmatched tests and SCR-71 flaky tests.
   Figures come from data-testing.js (CI_RUNS, RP_HISTORY through rpIsFlaky, RUNS).
   ========================================================================== */
const srcBadge = kind => kind === 'ci' ? ttBadge('src ci', 'CI', tic.bolt) : ttBadge('src', 'Manual', tic.hand);
const ciRunFlaky = r => (r.results ? r.results.some(x => ciFlakyId(x.id)) : Object.keys(r).some(ciFlakyId));
const manualHasFlaky = r => Object.keys(r.results).some(ciFlakyId);
const ciFlakyChip = id => { const h = RP_HISTORY[id], x = FK_EXTRA[id]; return x && x.known ? `<span class="ci-flaky">${ic.alert}Known flaky</span>` : `<span class="ci-flaky">${ic.alert}Flaky, ${rpFlips(h)} changes in 10 runs</span>`; };
const ciStatus = { pass: ['Passed', 'res-pass', ic.check], fail: ['Failed', 'res-fail', ic.x], skipped: ['Skipped', 'res-skipped', ic.minus], blocked: ['Blocked', 'res-blocked', ic.alert] };

/* ---- Runs list: source badge, filters, CI rows ---------------------------------------------------------------------------------------- */
function ciRunRow(r) {
  const c = ciCounts(r), mgr = user(r.by).name.split(' ')[0];
  return `<tr><td class="title-cell"><a href="${o('/runs/' + r.id)}">${esc(r.name)}</a><div class="ci-meta">${srcBadge('ci')}<span class="mono">${r.id}</span><span>${tic.branch.replace('<svg', '<svg width="14" height="14"')} ${esc(r.branch)}</span><span>Commit <span class="mono">${r.commit}</span></span><span>${ttDur(r.durS)}</span>${ciRunFlaky(r) ? `<span class="ci-flaky">${ic.alert}Has flaky tests</span>` : ''}</div></td>
    <td data-label="Status"><span class="badge st-verified">Completed</span></td><td data-label="Environment"><span class="mono small">${r.env}</span></td><td data-label="Release"><span class="muted">None</span></td>
    <td data-label="Progress">${progressBar(c)}<div class="xs muted" style="margin-top:4px">${c.pass} passed, ${c.fail} failed, ${c.skipped} skipped</div></td><td data-label="Pass rate"><b>${ciRate(r)}%</b></td><td data-label="Started" class="small">${ago(r.started)}, imported by ${esc(mgr)}</td></tr>`;
}
function ciFilterBar(f) {
  const sel = (id, label, opts, cur) => `<label class="sr-only" for="${id}">${label}</label><select class="select" id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="filters" role="search" aria-label="Filter test runs">${sel('rf-src', 'Source', [['', 'All sources'], ['manual', 'Manual'], ['ci', 'CI']], f.src)}${sel('rf-proj', 'Project', [['', 'All projects'], ...PROJECTS.map(p => [p.id, p.name])], f.project)}
    <label class="checkbox"><input type="checkbox" ${f.flaky ? 'checked' : ''} data-action="tt-state" data-state="${f.flaky ? 'default' : 'filter-flaky'}">Has flaky tests</label>${f.src || f.flaky || f.project ? ttState('Clear filters', 'default', 'btn ghost') : ''}</div>`;
}
rpOverride('test-runs', { states: ['default', 'empty', 'loading', 'error', 'filter-ci', 'filter-flaky', 'filter-empty'], wrap: html => {
  const st = S.state;
  if (['loading', 'error', 'empty'].includes(st)) return html;
  const f = { src: st === 'filter-ci' || st === 'filter-empty' ? 'ci' : '', flaky: st === 'filter-flaky' || st === 'filter-empty', project: st === 'filter-empty' ? 'p3' : '' };
  const keepM = r => f.src !== 'ci' && (!f.flaky || manualHasFlaky(r)) && (!f.project || r.project === f.project);
  const keepC = r => f.src !== 'manual' && (!f.flaky || ciRunFlaky(r)) && (!f.project || r.project === f.project);
  let shown = 0;
  let out = html.replace(/<tr><td class="title-cell"><a href="[^"]*\/runs\/(R-\d+)">[\s\S]*?<\/tr>/g, (m, id) => {
    const r = RUNS.find(x => x.id === id); if (!keepM(r)) return '';
    shown++;
    return m.replace(`<div class="xs muted mono">${id}</div>`, `<div class="ci-meta">${srcBadge('manual')}<span class="mono">${id}</span>${manualHasFlaky(r) ? `<span class="ci-flaky">${ic.alert}Has flaky tests</span>` : ''}</div>`);
  });
  const ci = CI_RUNS.filter(keepC); shown += ci.length;
  out = out.replace('</tbody>', ci.map(ciRunRow).join('') + '</tbody>');
  out = out.replace('<div class="panel"><div class="filters"><div class="legend">', `<div class="panel">${ciFilterBar(f)}<div class="filters"><div class="legend">`);
  if (!shown) {
    const i = out.indexOf('<div class="panel">');
    return out.slice(0, i) + `<div class="panel">${ciFilterBar(f)}<div class="state-box">${ic.search.replace('<svg', '<svg class="big"')}<h2>No test runs match these filters</h2><p>No run from CI in the Driver app has flaky tests. Clear the filters to see every run.</p>${ttState('Clear filters', 'default')}</div></div>`;
  }
  return out + `<p class="xs muted" style="margin-top:var(--sp-3)" role="status">Showing ${shown} of ${RUNS.length + CI_RUNS.length} runs. Manual and CI runs share this list, the filters, the dashboard and the reports.</p>`;
} });

/* ---- Automated run page ---------------------------------------------------------------------------------------------------------------- */
const UM_STATES = ['unmatched-match', 'unmatched-create', 'unmatched-ignore', 'unmatched-bulk', 'unmatched-bulk-create', 'unmatched-created', 'unmatched-ignored', 'unmatched-error', 'unmatched-loading'];
const CI_STATES = ['auto', 'auto-clean', ...UM_STATES];
function ciResultRow(r, x) {
  const [w, k, i] = ciStatus[x.status];
  const cs = x.id ? CASES.find(c => c.id === x.id) : null;
  const stack = x.stack ? `<div class="ci-stack" tabindex="0" role="region" aria-label="Stack trace for ${esc(x.name)}">${esc(x.stack.join('\n'))}</div>` : '';
  const bug = x.status === 'fail' && can('bug.create') ? `<div style="margin-top:var(--sp-2)"><a class="btn sm" href="${o('/bugs/new?from=run')}">${ic.bug}Create bug from this result</a> <span class="xs muted">Prefills the title, the failure message and the stack.</span></div>` : '';
  return `<div class="ci-row"><div><span class="res ${k}">${i.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;margin-right:4px"')}${w}</span></div>
    <div class="nm"><b>${esc(x.name)}</b><div class="small muted">${cs ? `Case <a class="mono" href="${o('/tests/cases/' + cs.id)}">${cs.id}</a> ${esc(cs.title)}` : 'No matching case. See Unmatched tests.'}${x.id && ciFlakyId(x.id) ? ` ${ciFlakyChip(x.id)}` : ''}</div>${x.msg ? `<div class="ci-msg">${esc(x.msg)}</div>` : ''}${stack}${bug}</div><div class="small" style="text-align:right">${ttDur(x.dur)}</div></div>`;
}
function ciUnmatchedPanel(r) {
  const st = S.state, um = ciUnmatched(r), canM = can('data.import');
  const head = (n, extra = '') => `<div class="panel-head"><h2 id="um-h">Unmatched tests</h2><span class="badge ${n ? 'tt-st tt-risk' : 'tt-st tt-complete'}">${n ? ic.alert : ic.check}${n} unmatched</span>${extra}</div>`;
  if (st === 'unmatched-loading') return `<section class="panel" id="ci-unmatched" aria-labelledby="um-h" aria-busy="true">${head(0).replace(/<span class="badge[^]*?<\/span>/, '')}<div class="panel-body" role="status"><span class="sr-only">Loading unmatched tests</span>${[1, 2, 3].map(() => `<div class="sk" style="height:44px;margin-bottom:var(--sp-2)"></div>`).join('')}</div></section>`;
  if (st === 'unmatched-error') return `<section class="panel" id="ci-unmatched" aria-labelledby="um-h">${head(0).replace(/<span class="badge[^]*?<\/span>/, '')}<div class="state-box error" role="alert">${ic.alert.replace('<svg', '<svg class="big"')}<h3>Could not load unmatched tests</h3><p>The server did not answer. The results above are not affected. Try again.</p>${ttState(ic.refresh + 'Try again', 'auto', 'btn primary')}<div class="err-code">Request id 2c7b81e4</div></div></section>`;
  if (!um.length) return `<section class="panel" id="ci-unmatched" aria-labelledby="um-h">${head(0)}<div class="state-box">${ic.check.replace('<svg', '<svg class="big"')}<h3>Every result matched a test case</h3><p>All ${r.results.length} results were linked by case id or by name. Nothing needs your attention here.</p></div></section>`;
  const created = st === 'unmatched-created', ignored = st === 'unmatched-ignored', bulk = st === 'unmatched-bulk' || st === 'unmatched-bulk-create';
  const rows = um.map((x, i) => {
    const [w, k, ic2] = ciStatus[x.status];
    const done = created && i < 2, ign = ignored && i === 1;
    const side = done ? `<span class="ci-um-actions"><span class="res res-pass">${ic.check.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;margin-right:4px"')}Case TC-${141 + i} created</span></span>`
      : ign ? `<span class="ci-um-actions"><span class="small">Ignored: not a product test</span>${canM ? ttState('Restore', 'auto', 'btn sm') : ''}</span>`
      : canM ? `<span class="ci-um-actions">${ttState('Match to case', 'unmatched-match', 'btn sm')}${ttState('Create case', 'unmatched-create', 'btn sm')}${ttState('Ignore', 'unmatched-ignore', 'btn sm')}</span>` : '<span></span>';
    return `<div class="ci-um-row">${canM && !done && !ign ? `<label class="checkbox" style="min-height:var(--target);min-width:var(--target);justify-content:center"><input type="checkbox" aria-label="Select ${esc(x.name)}" ${bulk && i < 2 ? 'checked' : ''}></label>` : '<span></span>'}<div><b>${esc(x.name)}</b><div class="small muted">${esc(x.suite)}. <span class="res ${k}">${w}</span>, ${ttDur(x.dur)}</div>${x.msg ? `<div class="xs" style="margin-top:2px;overflow-wrap:anywhere">${esc(x.msg)}</div>` : ''}</div>${side}</div>`;
  }).join('');
  const left = created ? um.length - 2 : ignored ? um.length - 1 : um.length;
  const banner = created ? `<div class="banner ok" role="status" style="margin:var(--sp-3) var(--card-pad)">${ic.check}<div><b>2 cases created in the Checkout suite.</b> The results now link to them, and future imports with these names match on their own.</div></div>` : '';
  const bar = bulk ? `<div class="ci-bulk" role="region" aria-label="Bulk actions"><span>2 selected</span>${ttState('Create cases in a suite', 'unmatched-bulk-create', 'btn sm')}${ttState('Ignore selected', 'unmatched-ignore', 'btn sm')}${ttState('Clear selection', 'auto', 'btn ghost sm')}</div>` : '';
  return `<section class="panel" id="ci-unmatched" aria-labelledby="um-h">${head(left)}<p class="small muted" style="padding:var(--sp-3) var(--card-pad) 0">These results matched no case by id or by name. Match them to a case, create a case from them, or ignore them with a reason.${canM ? '' : ' A QA Lead or an Org Admin resolves them. You can read the list.'}</p>${banner}${bar}${rows}${canM && !bulk && !created ? `<div class="ci-bulk" style="background:var(--sunken);color:var(--text)"><span>${ic.info.replace('<svg', '<svg width="16" height="16" style="vertical-align:-3px"')} Select rows to create or ignore several at once.</span>${ttState('Select all ' + um.length, 'unmatched-bulk', 'btn sm')}</div>` : ''}</section>`;
}
function ciUmDialog(r) {
  const st = S.state, um = ciUnmatched(r); if (!UM_STATES.includes(st) || ['unmatched-created', 'unmatched-ignored', 'unmatched-error', 'unmatched-loading', 'unmatched-bulk'].includes(st)) return '';
  if (!can('data.import')) return ttDenied('umd', 'Resolve a test', 'Your role cannot match, create or ignore tests.');
  const x = um[0], close = ttState('Cancel', 'auto');
  if (st === 'unmatched-match') {
    const near = CI_CLOSE[x.name] || [], rest = CASES.filter(c => SUITES.find(s => s.id === c.suite).project === r.project && !near.some(n => n[0] === c.id)).slice(0, 4);
    return setDialog({ id: 'umd', title: 'Match to an existing case', cls: 'sheet-md', body: `<p class="small">Result: <b>${esc(x.name)}</b></p><div class="field"><label for="um-q">Find a case</label><input class="input" id="um-q" type="search" placeholder="Search by id or title"></div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">Closest by name, then others in the project</legend><div class="ci-pick">${[...near.map(n => [n[0], n[1], true]), ...rest.map(c => [c.id, c.title, false])].map(([id, t, nr], i) => `<label><input type="radio" name="um-case" ${i === 0 ? 'checked' : ''}><span><span class="mono">${id}</span> ${esc(t)}${nr ? ' <span class="badge tt-st tt-progress">Close match</span>' : ''}</span></label>`).join('')}</div></fieldset>
      <p class="hint">Future results with this name will match this case on their own.</p>`, foot: `${close}${ttDo('Match to case', 'data-msg="Result matched to the case" data-state="auto"', 'btn primary')}` });
  }
  if (st === 'unmatched-create' || st === 'unmatched-bulk-create') {
    const many = st === 'unmatched-bulk-create', suite = ciSuiteFor(r);
    return setDialog({ id: 'umd', title: many ? 'Create cases from 2 results' : 'Create a case from this result', cls: 'sheet-md', body: `<form class="stack" novalidate onsubmit="return false">${many ? `<ul class="rp-list">${um.slice(0, 2).map(y => `<li>${esc(y.name)}</li>`).join('')}</ul>` : `<div class="field"><label for="umc-t">Case title</label><input class="input" id="umc-t" value="${esc(x.name.charAt(0).toUpperCase() + x.name.slice(1))}"></div>`}
      ${ttSel('umc-s', 'Suite', SUITES.filter(s => s.project === r.project).map(s => [s.id, s.name]), suite.id)}${many ? '' : ttSel('umc-ty', 'Type', [['positive', 'Positive'], ['negative', 'Negative'], ['edge', 'Edge']], 'positive')}
      <p class="hint">The case starts with no steps and the note "Created from CI result ${r.id}". Add steps when you review it. Only Org Admins and QA Leads create cases from results.</p></form>`, foot: `${close}${ttDo(many ? 'Create 2 cases' : 'Create case', `data-msg="${many ? '2 cases created' : 'Case created'}" data-state="unmatched-created"`, 'btn primary')}` });
  }
  return setDialog({ id: 'umd', title: 'Ignore this result', cls: 'sheet-md', body: `<form class="stack" novalidate onsubmit="return false"><p class="small">Result: <b>${esc(x.name)}</b></p>${ttSel('umi-r', 'Reason', [['np', 'Not a product test'], ['dup', 'Duplicate of another test'], ['fx', 'Broken fixture, being fixed'], ['ot', 'Other']], 'np')}<div class="field"><label for="umi-n">Note (optional)</label><textarea class="textarea" id="umi-n" rows="2"></textarea></div><p class="hint">Ignored results stay visible with their reason. You can restore them at any time.</p></form>`, foot: `${close}${ttDo('Ignore result', 'data-msg="Result ignored" data-state="unmatched-ignored"', 'btn primary')}` });
}
function scrAutoRun(r) {
  const c = ciCounts(r), n = r.results.length, um = ciUnmatched(r), p = ciProject(r);
  const head = pageHead(esc(r.name), `${srcBadge('ci')} Completed on <span class="mono">${r.env}</span>. Imported from CI ${ago(r.started)} by ${esc(user(r.by).name)}.`, '', `<a href="${o('/runs')}">Test runs</a> / <span class="mono">${r.id}</span>`);
  const g = stateGate('detail', 'this run'); if (g) return head + g;
  const tiles = `<section class="readout" aria-label="Run results"><div><div class="num">${ciRate(r)}%</div><div class="cap">Pass rate</div></div><div><div class="num">${c.pass}</div><div class="cap">Passed</div></div><div class="${c.fail ? 'alert' : ''}"><div class="num">${c.fail}</div><div class="cap">Failed</div></div><div><div class="num">${c.skipped}</div><div class="cap">Skipped</div><div class="sub">${um.length} unmatched</div></div></section>`;
  const meta = `<div class="ci-meta" style="margin:0 0 var(--sp-3)"><span>${esc(p.name)}</span><span>${tic.branch.replace('<svg', '<svg width="14" height="14"')} Branch <span class="mono">${esc(r.branch)}</span></span><span>Commit <span class="mono">${r.commit}</span></span><span>Duration ${ttDur(r.durS)}</span><span>${n} results</span></div>`;
  const suites = [...new Set(r.results.map(x => x.suite))];
  const groups = suites.map((s, i) => { const rs = r.results.filter(x => x.suite === s), f = rs.filter(x => x.status === 'fail').length; return `<details class="ci-group" open><summary><h3>${esc(s)}</h3><span class="small muted">${ttPlural(rs.length, 'result')}${f ? `, ${f} failed` : ''}</span>${ic.chev}</summary>${rs.map(x => ciResultRow(r, x)).join('')}</details>`; }).join('');
  const flakyN = r.results.filter(x => ciFlakyId(x.id)).length;
  return head + `<div class="stack">${tiles}<div>${progressBar(c)}</div>${meta}
    ${flakyN ? `<div class="banner warn">${ic.alert}<div><b>${ttPlural(flakyN, 'flaky test')} in this run.</b> They are marked below. See <a href="${o('/tests/flaky')}">Flaky tests</a> for the history and the definition.</div></div>` : ''}
    <section class="panel" aria-label="Results by suite"><div class="panel-head"><h2>Results by suite</h2></div>${groups}</section>${ciUnmatchedPanel(r)}</div>` + ciUmDialog(r);
}
rpOverride('test-run', { states: ['default', 'failed', 'loading', 'error', 'report-new', ...CI_STATES], checkRoles: ['qa_lead', 'viewer'], wrap: (html, p) => {
  const ci = ciById(p.id) || (CI_STATES.includes(S.state) ? ciById(S.state === 'auto-clean' ? 'R-33' : 'R-34') : null);
  return ci ? scrAutoRun(ci) : html;
} });

/* ---- SCR-71 Flaky tests ---------------------------------------------------------------------------------------------------------------- */
function fkMarkDialog(rows) {
  const st = S.state; if (!['mark', 'mark-invalid'].includes(st)) return '';
  if (!can('case.flaky')) return ttDenied('fkm', 'Mark known flaky', 'Your role cannot mark a test as known flaky.');
  const inv = st === 'mark-invalid', x = rows.find(r => !r.known) || rows[0];
  return setDialog({ id: 'fkm', title: 'Mark as known flaky', cls: 'sheet-md', body: `<form class="stack" novalidate onsubmit="return false"><p><span class="mono">${x.id}</span> ${esc(x.title)}</p><div class="banner info">${ic.info}<div>A known flaky test stays visible and is listed in report risks, but its failures no longer count against release readiness. The mark is recorded in the audit log.</div></div>
    <div class="field ${inv ? 'invalid' : ''}"><label for="fkm-r">Reason</label><textarea class="textarea" id="fkm-r" rows="3" ${inv ? 'aria-invalid="true" aria-describedby="fkm-r-e"' : ''} placeholder="Depends on a shared test database that is slow on Mondays">${''}</textarea>${inv ? fieldErr('fkm-r-e', 'Give a reason of at least 10 characters so the next person knows why.') : '<div class="hint">Required. Shown next to the mark.</div>'}</div></form>`, foot: `<button class="btn" data-action="set-close">Cancel</button>${ttDo('Mark known flaky', 'data-msg="Marked as known flaky" data-state="default"', 'btn primary')}` });
}
function scrFlaky() {
  const st = S.state, rows = fkRows(), canMark = can('case.flaky');
  const help = `<details class="help-pop" ${st === 'help' ? 'open' : ''}><summary aria-label="What counts as flaky?">${tic.question}What counts as flaky?</summary><div class="help-body" role="group" aria-label="Definition of flaky"><p><b>Flaky</b></p><p>${FK_DEFINITION}</p><p>A QA Engineer, QA Lead or Org Admin can mark a test as <b>known flaky</b>, and the page records who did. Only a QA Lead or an Org Admin can clear the mark. Known flaky tests are listed in report risks but do not count as readiness failures.</p></div></details>`;
  const range = `<label class="sr-only" for="fk-range">Range</label><select class="select" id="fk-range"><option>Last 7 days</option><option selected>Last 30 days</option><option>Last 90 days</option></select>`;
  const head = pageHead('Flaky tests', 'Tests whose result changes without a code change, with the last 10 results of each.', `${range}${help}`, `<a href="${o('/tests')}">Test suites</a> / Flaky tests`);
  const g = stateGate('table', 'flaky tests'); if (g) return head + g;
  if (st === 'hidden') return head + `<div class="panel"><div class="state-box">${ic.info.replace('<svg', '<svg class="big"')}<h2>Not enough history yet</h2><p>Flaky tests need at least 3 completed runs. This workspace has 1 completed run in the range, so the list is hidden rather than guessed. It appears after the third completed run.</p><a class="btn" href="${o('/runs')}">Go to test runs</a></div></div>`;
  if (st === 'empty') return head + `<div class="panel"><div class="state-box">${ic.check.replace('<svg', '<svg class="big"')}<h2>No flaky tests found</h2><p>No test passed and failed on the same commit, and none changed result 3 or more times in its last 10 runs. This page updates after every completed run.</p><a class="btn" href="${o('/runs')}">Browse test runs</a></div></div>`;
  const known = rows.filter(r => r.known).length, qn = rows.filter(r => r.quarantine).length;
  const flags = r => `<div class="fk-flags">${r.known ? `<span class="ci-flaky">${ic.alert}Known flaky</span>` : `<span class="ci-flaky">${ic.alert}Flaky</span>`}${r.quarantine ? `<span class="badge tt-st tt-risk">${ic.alert}Quarantine suggested</span>` : ''}</div>${r.known ? `<div class="xs" style="margin-top:4px">Marked flaky by ${esc(user(r.known.by).name)}: ${esc(r.known.reason)}</div>${can('case.flaky.clear') ? `<div style="margin-top:var(--sp-2)">${ttDo('Clear known flaky', 'data-msg="Known flaky mark cleared. This test counts toward release readiness again." data-state="default"', 'btn sm')}</div>` : ''}` : r.quarantine ? `<div class="xs muted" style="margin-top:4px">Fails or flips in ${r.rate} percent of runs. Move it out of the release gate until it is fixed.</div>` : ''}${r.same ? `<div class="xs muted" style="margin-top:4px">Passed and failed on commit <span class="mono">${r.commit}</span>.</div>` : ''}`;
  const table = `<div class="table-wrap"><table class="t stackable"><thead><tr><th>Test case</th><th>Flake rate</th><th>Last 10 results</th><th>Last commit and owner</th><th>Flag</th><th>Links</th></tr></thead><tbody>${rows.map(r => `<tr>
    <td class="title-cell"><a href="${o('/tests/cases/' + r.id)}"><span class="mono">${r.id}</span> ${esc(r.title)}</a></td><td data-label="Flake rate"><b>${r.rate}%</b><div class="xs muted">${r.flips} changes in 10 runs</div></td>
    <td data-label="Last 10 results"><span class="fk-strip" aria-hidden="true">${r.hist.split('').map(ch => `<span class="dw-cell ${ch === 'P' ? 'p' : 'f'}">${ch}</span>`).join('')}</span><span class="sr-only">Last 10 results, oldest first: ${r.hist.split('').map(ch => ch === 'P' ? 'pass' : 'fail').join(', ')}</span><div class="xs muted">P pass, F fail. Oldest on the left.</div></td>
    <td data-label="Last commit and owner"><span class="mono">${r.commit}</span><div>${who(r.owner)}</div></td><td data-label="Flag">${flags(r)}${canMark && !r.known ? `<div style="margin-top:var(--sp-2)">${ttState('Mark known flaky', 'mark', 'btn sm')}</div>` : ''}</td>
    <td data-label="Links"><a href="${o('/tests/cases/' + r.id)}">Case</a><div class="xs">${r.runs.map(id => `<a class="mono" href="${o('/runs/' + id)}">${id}</a>`).join(', ')}</div></td></tr>`).join('')}</tbody></table></div>`;
  return head + `<div class="stack"><p class="dw-sentence" role="status">${ttPlural(rows.length, 'flaky test')} in the range. ${known} known flaky, ${qn} with a quarantine suggestion. The history is the same one the dashboard and the written reports read.</p><section class="panel">${table}</section></div>` + fkMarkDialog(rows);
}
registerScreen({ id: 'flaky', route: '/o/:org/tests/flaky', title: 'Flaky tests', nav: 'flaky', states: ['default', 'hidden', 'empty', 'help', 'mark', 'mark-invalid', 'loading', 'error'], sample: '/o/lumen/tests/flaky', checkRoles: ['qa_lead', 'viewer'], render: () => scrFlaky() });
registerNav({ id: 'flaky', group: 'Testing', order: 26, label: 'Flaky tests', icon: ic.alert, path: '/tests/flaky', parent: 'tests' });
