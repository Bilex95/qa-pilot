/* ==========================================================================
   Part 4c, guidance: Guide centre (SCR-66), Guide article (SCR-67), First run tour (SCR-68) and the Sample project
   checklist (SCR-69). The Guide stub of part 1 is replaced by registering the same id. Articles are written in data-guide.js.
   ========================================================================== */
const gdArticle = slug => GD_ARTICLES.find(a => a.slug === slug);
const gdPath = slug => o('/guide/' + slug);
const gdPlain = a => (a.title + ' ' + a.summary + ' ' + a.body.map(b => (Array.isArray(b[1]) ? b[1].join(' ') : b[1])).join(' ')).toLowerCase();
const gdRoleSlug = () => 'first-hour-' + S.role.replace('_', '-');
const gdReadSet = () => (S.state === 'new' ? [] : GD_RECENT);
const gdTopic = key => GD_TOPICS.find(t => t[0] === key);
const gdCard = (a, opt = {}) => {
  const read = gdReadSet().includes(a.slug);
  const mine = a.role === S.role;
  return `<a class="gd-card" href="${gdPath(a.slug)}"><h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p><div class="gd-meta"><span>${a.minutes} min read</span><span>Owner ${esc(a.owner)}</span><span>Last reviewed ${a.reviewed}</span>${mine ? '<span class="badge ready"><span class="dot"></span>For your role</span>' : ''}${read ? `<span class="gd-read">${ic.check}Read</span>` : ''}</div></a>`;
};

function gdHome() {
  const mine = gdArticle(gdRoleSlug());
  const read = gdReadSet();
  const done = read.length, total = GD_ARTICLES.length;
  const recent = read.map(gdArticle).filter(Boolean);
  const tourDone = S.state !== 'new';
  const hero = `<section class="gd-hero" aria-labelledby="gd-hero-h"><span class="badge"><span class="dot"></span>${ROLES[S.role]}</span><h2 id="gd-hero-h">Your first hour as ${/^[aeiou]/i.test(ROLES[S.role]) ? 'an' : 'a'} ${ROLES[S.role]}</h2><p>${esc(mine.summary)} It takes about ${mine.minutes} minutes.</p><div class="row"><a class="btn primary" href="${gdPath(mine.slug)}">${ic.book}Start the first hour</a><a class="btn" href="${o('/tour?state=replay')}">${ic.compass}${tourDone ? 'Replay the tour' : 'Start the tour'}</a></div></section>`;
  const prog = `<section class="panel gd-prog" aria-labelledby="gd-prog-h"><h2 id="gd-prog-h">Your progress</h2><div class="gd-track" role="progressbar" aria-label="Articles read" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${100 * done / total}%"></i></div><p class="small" style="margin:0"><b>${done} of ${total}</b> articles read. Tour: ${tourDone ? 'finished' : 'not started'}.</p>${recent.length ? `<h3 class="small" style="margin-top:var(--sp-2)">Recently read</h3><ul class="gd-recent">${recent.map(a => `<li><a href="${gdPath(a.slug)}">${esc(a.title)}</a></li>`).join('')}</ul>` : `<p class="small muted" style="margin:0">Nothing read yet. Start with the first hour, or read what QA Pilot is.</p><a class="btn sm" href="${gdPath('what-is-qa-pilot')}">Read what QA Pilot is</a>`}</section>`;
  const topics = GD_TOPICS.map(([k, name, line]) => `<section class="gd-topic" aria-labelledby="gd-t-${k}"><h2 id="gd-t-${k}">${name}</h2><p>${line}</p><div class="gd-grid">${GD_ARTICLES.filter(a => a.topic === k).map(gdCard).join('')}</div></section>`).join('');
  return `<div class="gd-top">${hero}${prog}</div>${topics}`;
}
function gdResults(q) {
  const hits = GD_ARTICLES.filter(a => gdPlain(a).includes(q.toLowerCase()));
  if (!hits.length) return emptyBox(ic.search, `No article matches "${esc(q)}"`, 'Try a shorter word, or browse the topics. Each topic lists its articles with a short summary.', `<button class="btn primary" data-action="gd-clear">Clear the search</button>`);
  return `<p class="gd-count" role="status">${hits.length} ${hits.length === 1 ? 'article matches' : 'articles match'} "${esc(q)}".</p><div class="gd-grid">${hits.map(gdCard).join('')}</div>`;
}
function scrGuide() {
  const head = pageHead('Guide', 'Short articles on how QA Pilot works, written for each role.', `<a class="btn" href="${o('/tour?state=replay')}">${ic.compass}Replay the tour</a>`);
  const g = stateGate('grid', 'the guide'); if (g) return head + g;
  const q = S.state === 'results' ? 'key' : S.state === 'no-results' ? 'zebra' : '';
  return head + `<div class="gd-search"><div class="field"><label for="gd-q">Search the guide</label>${ic.search}<input class="input" id="gd-q" type="search" value="${q}" placeholder="For example: webhook, MCP, readiness" autocomplete="off"></div></div><div id="gd-results">${q ? gdResults(q) : gdHome()}</div>`;
}
registerScreen({ id: 'guide', route: '/o/:org/guide', title: 'Guide', nav: 'guide', roles: 'all', states: ['default', 'new', 'results', 'no-results', 'loading', 'error'], sample: '/o/lumen/guide', checkRoles: ['org_admin', 'viewer'], render: () => scrGuide() });

/* ---- Guide article (SCR-67) ---- */
function gdBody(blocks) {
  let out = '', go = [], hi = 0;
  const flush = () => { if (go.length) { out += `<div class="gd-go">${go.map(([, l, p]) => `<a class="btn" href="${o(p)}">${esc(l)}${ic.chevr}</a>`).join('')}</div>`; go = []; } };
  for (const b of blocks) {
    if (b[0] === 'go') { go.push(b); continue; }
    flush();
    if (b[0] === 'h') out += `<h2 id="gd-h${hi++}">${esc(b[1])}</h2>`;
    else if (b[0] === 'p') out += `<p>${esc(b[1])}</p>`;
    else if (b[0] === 'ul') out += `<ul>${b[1].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    else if (b[0] === 'ol') out += `<ol>${b[1].map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
    else if (b[0] === 'note') out += `<div class="gd-note">${ic.info}<div>${esc(b[1])}</div></div>`;
    else if (b[0] === 'code') out += `<pre class="lc-code" tabindex="0" aria-label="Example setting"><code>${esc(b[1])}</code></pre>`;
  }
  flush();
  return out;
}
function gdVote() {
  const st = S.state;
  if (st === 'helpful') return `<div class="banner ok" role="status">${ic.check}<div><b>Thank you.</b> We use the votes to see which articles to improve first.</div></div>`;
  if (st === 'not-helpful') return `<div class="field"><label for="gd-fb">What was missing or unclear?</label><textarea class="textarea" id="gd-fb" placeholder="A sentence is enough. Do not include private data."></textarea></div><div class="row"><button class="btn primary" data-action="gd-vote" data-v="feedback-sent">Send</button><a class="btn" href="${gdPath(parse().path.split('/').pop())}">Cancel</a></div>`;
  if (st === 'feedback-sent') return `<div class="banner ok" role="status">${ic.check}<div><b>Sent. Thank you.</b> The owner of the article reads every note.</div></div>`;
  return `<div class="row" role="group" aria-labelledby="gd-help-h"><button class="btn" data-action="gd-vote" data-v="helpful">Yes, it helped</button><button class="btn" data-action="gd-vote" data-v="not-helpful">Not really</button></div>`;
}
function scrGuideArticle(slug) {
  const a = gdArticle(slug);
  const crumbs = `<a href="${o('/guide')}">Guide</a> / ${a ? esc(gdTopic(a.topic)[1]) : 'Article'}`;
  const head = `<div class="crumbs">${crumbs}</div>`;
  if (S.state === 'loading' || S.state === 'error') {
    const h = pageHead(a ? a.title : 'Guide article', '', '', crumbs);
    return h + (S.state === 'loading' ? loadingWrap('detail') : errorBox('this article'));
  }
  if (!a || S.state === 'not-found') return `<div class="crumbs"><a href="${o('/guide')}">Guide</a> / Article</div><div class="panel"><div class="state-box">${ic.book.replace('<svg', '<svg class="big"')}<h1>That article does not exist</h1><p>The address may be old, or the article was renamed. Search the guide, or start from the list of topics.</p><div class="row"><a class="btn primary" href="${o('/guide')}">Open the Guide</a><a class="btn" href="${gdPath('what-is-qa-pilot')}">Read what QA Pilot is</a></div></div></div>`;
  const hs = a.body.filter(b => b[0] === 'h');
  const toc = hs.length ? `<aside class="gd-toc" aria-label="On this page"><details open><summary>On this page</summary><nav aria-label="Contents"><ol>${hs.map((h, i) => `<li><a href="#gd-h${i}" data-action="gd-jump" data-target="gd-h${i}">${esc(h[1])}</a></li>`).join('')}</ol></nav></details></aside>` : '';
  const i = GD_ARTICLES.indexOf(a), prev = GD_ARTICLES[i - 1], next = GD_ARTICLES[i + 1];
  const pn = `<nav class="gd-pn" aria-label="More articles">${prev ? `<a href="${gdPath(prev.slug)}"><span>Previous article</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}${next ? `<a class="next" href="${gdPath(next.slug)}"><span>Next article</span><b>${esc(next.title)}</b></a>` : ''}</nav>`;
  return head + `<div class="gd-article">${toc}<div class="gd-main"><article class="gd-doc"><h1>${esc(a.title)}</h1><p class="gd-lede">${esc(a.summary)}</p><div class="gd-docmeta"><span>${a.minutes} min read</span><span>Owner ${esc(a.owner)}</span><span>Last reviewed ${a.reviewed}</span>${a.role ? `<span>For ${ROLES[a.role]}s</span>` : ''}</div><div class="gd-text">${gdBody(a.body)}</div><div class="gd-help"><h2 id="gd-help-h" style="font-size:var(--fs-lg)">Was this article helpful?</h2>${gdVote()}</div></article>${pn}</div></div>`;
}
registerScreen({ id: 'guide-article', route: '/o/:org/guide/:slug', title: 'Guide article', nav: 'guide', roles: 'all', states: ['default', 'helpful', 'not-helpful', 'feedback-sent', 'not-found', 'loading', 'error'], sample: '/o/lumen/guide/how-ai-works', checkRoles: ['qa_lead', 'viewer'], render: p => scrGuideArticle(p.slug) });
registerAfterRender('guide-article', () => { if (window.innerWidth <= 640) { const d = document.querySelector('.gd-toc details'); if (d) d.open = false; } });

/* ---- First run tour (SCR-68) ----
   In the product the tour opens on the first screen after the first sign in. Here the design review screen `tour`
   draws the dashboard under the overlay, one state per step. Progress is stored per user (guide progress, kind tour). */
const tourSteps = () => TOUR_STEPS[S.role] || TOUR_STEPS.viewer;
const tourIdx = () => { const m = /^step-(\d)$/.exec(S.state); return m ? Math.min(+m[1], tourSteps().length) - 1 : 0; };
const tourState = i => (i === 0 ? 'default' : 'step-' + (i + 1));
function tourOverlay() {
  const steps = tourSteps(), i = tourIdx(), s = steps[i], last = i === steps.length - 1, replay = S.state === 'replay';
  return `<div class="tour-layer" id="tour-layer"><div class="tour-scrim"></div><div class="tour-spot" id="tour-spot"></div>
    <div class="tour-pop" id="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tour-h" aria-describedby="tour-d" tabindex="-1">
      <span class="tour-step">${replay ? 'Replay, step' : 'Step'} ${i + 1} of ${steps.length}</span>
      <h2 id="tour-h">${esc(s.title)}</h2><p id="tour-d">${esc(s.text)}</p>
      <div class="tour-dots" aria-hidden="true">${steps.map((_, k) => `<i class="${k <= i ? 'on' : ''} ${k === i ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="tour-foot"><button class="btn ghost" data-action="tour-skip">Skip tour</button><span class="grow"></span><button class="btn" data-action="tour-back" ${i === 0 ? 'disabled aria-disabled="true"' : ''}>Back</button><button class="btn primary" data-action="tour-next">${last ? 'Finish' : 'Next'}</button></div>
    </div><div class="sr-only" role="status" aria-live="polite">Step ${i + 1} of ${steps.length}: ${esc(s.title)}</div></div>`;
}
function scrTour() {
  const dash = SCREENS.find(x => x.id === 'dashboard').render({});
  const note = S.state === 'skipped'
    ? `<div class="tour-note" role="status">${ic.info}<div><b>You skipped the tour.</b> Nothing was lost. You can replay it any time from the Guide.</div><a class="btn sm" href="${o('/guide')}">Open the Guide</a></div>`
    : S.state === 'completed'
      ? `<div class="tour-note" role="status">${ic.check}<div><b>You finished the tour.</b> Your first hour article in the Guide goes further, and you can replay the tour whenever you like.</div><a class="btn sm" href="${gdPath(gdRoleSlug())}">Read the first hour</a></div>` : '';
  const over = S.state === 'skipped' || S.state === 'completed' ? '' : tourOverlay();
  return note + dash + over;
}
registerScreen({ id: 'tour', route: '/o/:org/tour', title: 'First run tour', nav: 'dashboard', roles: 'all', states: ['default', 'step-2', 'step-3', 'step-4', 'replay', 'skipped', 'completed'], sample: '/o/lumen/tour', checkRoles: ['org_admin', 'qa_lead', 'qa_engineer', 'developer', 'viewer'], render: () => scrTour() });
function tourPosition() {
  const layer = document.getElementById('tour-layer'); if (!layer) return;
  const pop = document.getElementById('tour-pop'), spot = document.getElementById('tour-spot');
  const el = document.querySelector(tourSteps()[tourIdx()].sel);
  if (el) el.scrollIntoView({ block: 'nearest' });
  const r = el && el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight, w = pop.offsetWidth, h = pop.offsetHeight;
  const seen = r && r.width > 1 && r.height > 1 && r.right > 0 && r.left < vw && getComputedStyle(el).visibility !== 'hidden' && vw > 640;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  layer.classList.toggle('no-spot', !seen);
  if (!seen) { spot.style.display = 'none'; if (vw > 640) { pop.style.left = clamp((vw - w) / 2, 16, vw) + 'px'; pop.style.top = clamp(vh / 3 - h / 2, 16, vh) + 'px'; } return; }
  spot.style.display = ''; spot.style.top = (r.top - 4) + 'px'; spot.style.left = (r.left - 4) + 'px'; spot.style.width = (r.width + 8) + 'px'; spot.style.height = (r.height + 8) + 'px';
  if (r.left < 300) { pop.style.left = (r.right + 28) + 'px'; pop.style.top = clamp(r.top - 8, 16, vh - h - 16) + 'px'; }
  else { pop.style.top = clamp(r.bottom + 16, 16, vh - h - 16) + 'px'; pop.style.left = clamp(r.right - w, 16, vw - w - 16) + 'px'; }
}
registerAfterRender('tour', () => {
  const layer = document.getElementById('tour-layer'); if (!layer) return;
  document.getElementById('app').appendChild(layer);
  tourPosition();
  document.getElementById('tour-pop').focus();
});
window.addEventListener('resize', tourPosition);
document.addEventListener('keydown', e => {
  const pop = document.getElementById('tour-pop'); if (!pop) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setState('skipped'); return; }
  if (e.key === 'Tab') {
    const f = [...pop.querySelectorAll('button')].filter(x => !x.disabled); if (!f.length) return;
    const first = f[0], last = f[f.length - 1], cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === pop)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  }
}, true);

/* ---- Sample project checklist (SCR-69) ---- */
const smpCan = () => S.role === 'org_admin' || S.role === 'qa_lead';
const smpVariant = () => ({ 'sample-none': 'none', 'sample-start': 'start', 'sample-progress': 'progress', 'sample-done': 'done', 'sample-remove': 'progress', 'sample-exists': 'exists', 'sample-loading': 'loading', 'sample-error': 'error' })[S.state] || '';
function smpPanel(v) {
  const head = (extra = '') => `<h2>Sample project</h2><span class="smp-badge">${ic.flag}Sample data</span>${extra}`;
  if (v === 'loading') return `<section class="panel smp" aria-label="Sample project" aria-busy="true"><div class="panel-body" role="status"><span class="sr-only">Loading the sample project</span><div class="sk sk-line" style="width:40%"></div><div class="sk" style="height:10px;margin-top:12px"></div><div class="sk sk-line" style="width:80%;margin-top:12px"></div></div></section>`;
  if (v === 'error') return `<section class="panel smp" aria-label="Sample project"><div class="panel-body"><div class="banner error" role="alert">${ic.alert}<div><b>Could not load the sample project.</b> The server did not answer. Your own projects are not affected.</div></div><div class="row" style="margin-top:var(--sp-3)"><button class="btn primary" data-action="retry">${ic.refresh}Try again</button></div></div></section>`;
  if (v === 'none' || v === 'exists') {
    return `<section class="panel smp" aria-labelledby="smp-h"><div class="panel-body stack"><div class="row"><h2 id="smp-h" style="flex:1;font-size:var(--fs-lg)">Learn by doing with a sample project</h2><span class="smp-badge">${ic.flag}Sample data</span></div>
      <p style="margin:0;max-width:70ch">This adds one project with example bugs, a test suite, test cases, a run and a release. A short checklist then teaches the main loop, and each step ticks off as you do it. The sample is tagged Sample, it never counts toward your plan limits and you can remove it in one step.</p>
      ${v === 'exists' ? `<div class="banner error" role="alert">${ic.alert}<div><b>A sample project already exists.</b> There can be only one (409 <span class="mono">sample_exists</span>). Open the one you have instead.</div></div>` : ''}
      <div class="row">${smpCan() ? (v === 'exists' ? `<a class="btn primary" href="${o('/projects/WEB')}">Open the sample project</a>` : `<a class="btn primary" href="${o('/projects/WEB?state=sample-start')}">${ic.plus}Create sample project</a>`) : `<span class="small muted">An Org Admin or a QA Lead can create the sample project. You can read the guide while you wait.</span>`}<a class="btn" href="${o('/guide/test-a-web-app')}">How to test a web app</a>${v === 'none' ? `<button class="btn ghost" type="button" data-action="smp-dismiss" aria-describedby="smp-h">Dismiss</button>` : ''}</div></div></section>`;
  }
  const done = SMP_STATE_DONE[v] || [], n = SMP_STEPS.length, complete = done.length === n;
  const items = SMP_STEPS.map(s => { const d = done.includes(s.key); return `<li class="${d ? 'done' : ''}"><span class="smp-mark" aria-hidden="true">${d ? ic.check : ''}</span><div class="grow"><h3>${s.title} <span class="smp-state">${d ? 'Done' : 'To do'}</span></h3><p>${s.text}</p></div>${d ? '' : `<a class="btn sm" href="${o(s.path)}">${s.cta}</a>`}</li>`; }).join('');
  const dlg = S.state === 'sample-remove' && smpCan() ? setDialog({ id: 'smp-rm', title: 'Remove the sample project?', cls: 'sheet-md', body: `<ul class="set-list"><li>The sample project is deleted with its example bugs, suite, cases, runs and release.</li><li>Your own projects and work are not touched.</li><li>This cannot be undone. You can add the sample again later.</li></ul>`, foot: `<button class="btn" data-action="set-close">Keep it</button><button class="btn danger-solid" data-action="set-close">Remove sample project</button>` }) : '';
  return `<details class="panel smp ${complete ? 'complete' : ''}" open><summary><h2>Sample project</h2><span class="smp-badge">${ic.flag}Sample data</span><span class="smp-chev" aria-hidden="true">${ic.chev}</span></summary><div class="smp-body">
    <p class="small muted" style="margin:0">Example data to learn with. Nothing here is real, and it never counts toward your plan limits.</p>
    <div class="smp-bar"><b id="smp-txt" role="status">${done.length} of ${n} steps done</b><div class="smp-track" role="progressbar" aria-label="Sample project progress" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done.length}"><i style="width:${100 * done.length / n}%"></i></div></div>
    ${complete ? `<div class="banner ok" role="status">${ic.check}<div><b>Checklist complete.</b> You have been through the main loop. ${smpCan() ? 'Remove the sample when you are ready, and create your own project.' : 'Ask an Org Admin or a QA Lead when you want your own project.'}</div></div>` : ''}
    <ol class="smp-list" aria-label="Checklist steps">${items}</ol>
    <div class="smp-foot"><span class="grow small muted">Steps tick off by themselves when you do them. <button class="btn ghost sm" type="button" data-action="smp-tick">Design preview: tick the next step</button></span>${smpCan() ? `<a class="btn danger" href="${o('/projects/WEB?state=sample-remove')}">Remove sample project</a>` : ''}</div></div></details>${dlg}`;
}
/* D-113: the offer is dismissible; the dashboard of a workspace with no project (state "empty") shows it too. The choice lives for the page only in the prototype. */
let SMP_DISMISSED = false;
const smpWrap = (html, withDialog = true) => {
  const v = smpVariant(); if (!v || ['loading', 'error'].includes(S.state)) return html;
  if (v === 'none' && SMP_DISMISSED) return html;
  const i = html.indexOf('<section'); const panel = smpPanel(v);
  return i < 0 ? panel + html : html.slice(0, i) + panel + html.slice(i);
};
rpOverride('project-overview', { states: ['default', 'empty', 'loading', 'error', 'sample-none', 'sample-start', 'sample-progress', 'sample-done', 'sample-remove', 'sample-exists', 'sample-loading', 'sample-error'], wrap: smpWrap });
{
  const dashBase = SCREENS.find(x => x.id === 'dashboard');
  rpOverride('dashboard', { states: [...dashBase.states, 'sample-none', 'sample-progress', 'sample-done', 'sample-remove'], wrap: html => {
    if (S.state === 'empty') {
      const at = html.indexOf('<div class="panel"><div class="state-box">');
      return SMP_DISMISSED || at < 0 ? html : html.slice(0, at) + `<div class="smp-slot" style="margin-bottom:var(--sp-4)">${smpPanel('none')}</div>` + html.slice(at);
    }
    return ['sample-none', 'sample-progress', 'sample-done', 'sample-remove'].includes(S.state) ? smpWrap(html) : html;
  } });
}
registerActions((el, e) => ({
  'gd-clear': () => { const q = document.getElementById('gd-q'); if (q) { q.value = ''; } if (S.state === 'results' || S.state === 'no-results') setState('default'); else { document.getElementById('gd-results').innerHTML = gdHome(); if (q) q.focus(); } },
  'gd-vote': () => setState(el.dataset.v),
  'gd-jump': () => { const t = document.getElementById(el.dataset.target); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: S.motion === 'reduced' ? 'auto' : 'smooth', block: 'start' }); } },
  'tour-next': () => { const n = tourSteps().length, i = tourIdx(); setState(i >= n - 1 ? 'completed' : tourState(i + 1)); },
  'tour-back': () => setState(tourState(Math.max(0, tourIdx() - 1))),
  'tour-skip': () => setState('skipped'),
  'smp-dismiss': () => {
    SMP_DISMISSED = true;
    const panel = el.closest('.smp'), slot = el.closest('.smp-slot');
    (slot || panel).remove();
    toast('Sample project hidden. You can add it again from the Guide.');
    const next = document.querySelector('#main .state-box .btn, #main .state-box a') || document.getElementById('main');
    if (next) next.focus();
  },
  'smp-tick': () => {
    const li = document.querySelector('.smp-list li:not(.done)'); if (!li) { toast('Every step is done'); return; }
    li.classList.add('done'); li.querySelector('.smp-mark').innerHTML = ic.check; li.querySelector('.smp-state').textContent = 'Done'; const b = li.querySelector('.btn'); if (b) b.remove();
    const n = SMP_STEPS.length, d = document.querySelectorAll('.smp-list li.done').length;
    document.getElementById('smp-txt').textContent = `${d} of ${n} steps done`;
    const bar = document.querySelector('.smp-track'); bar.setAttribute('aria-valuenow', d); bar.firstElementChild.style.width = (100 * d / n) + '%';
    if (d === n) document.querySelector('.smp').classList.add('complete');
  },
}));
document.addEventListener('input', e => {
  if (e.target.id !== 'gd-q') return;
  const r = document.getElementById('gd-results'); if (!r) return;
  const q = e.target.value.trim(); r.innerHTML = q ? gdResults(q) : gdHome();
});
