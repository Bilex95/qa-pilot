/* ==========================================================================
   Part 3b: Pricing (SCR-72, public page and the in app variant), the Waitlist dialog (SCR-73) and
   Permission denied (SCR-77). The plans are fixed by D-092. Nothing can be bought: paid plans are a waitlist.
   ========================================================================== */
const WL = { plan: 'co_pilot' };
const WL_STATES = ['waitlist', 'waitlist-submitting', 'waitlist-done', 'waitlist-joined', 'waitlist-invalid', 'waitlist-consent', 'waitlist-rate', 'waitlist-error'];

function wlDialog(st) {
  if (!WL_STATES.includes(st)) return '';
  const name = WL_PLANS.find(p => p[0] === WL.plan)[1];
  if (st === 'waitlist-done' || st === 'waitlist-joined') {
    const done = st === 'waitlist-done';
    return setDialog({ id: 'wl', title: done ? 'You are on the waitlist' : 'You are already on the list', cls: 'sheet-md', body: `<div class="wl-ok" role="status">${ic.check}<div><p><b>${done ? `Thank you. You are on the waitlist for ${name}.` : `That email is already on the waitlist for ${name}.`}</b></p><p class="small">${done ? 'Nothing was charged and no payment details were asked for. We store your email and the plan only, and we send no email from this form.' : 'Nothing changed and no second entry was made. Joining again is safe.'}</p><p class="small muted">To have your entry deleted, ask the owner of the workspace you signed up from, or write to the address in the footer.</p></div></div>`, foot: `<button class="btn primary" data-action="set-close">Close</button>` });
  }
  const inv = st === 'waitlist-invalid', noC = st === 'waitlist-consent', sub = st === 'waitlist-submitting';
  const email = inv ? 'ada@lumen' : sub || noC ? 'ada@lumenfreight.test' : '';
  const banner = st === 'waitlist-rate' ? `<div class="banner error" role="alert">${ic.alert}<div><b>Too many tries from your network.</b> Wait a minute, then try again (429 <span class="mono">rate_limited</span>).</div></div>`
    : st === 'waitlist-error' ? `<div class="banner error" role="alert">${ic.alert}<div><b>We could not reach the server.</b> Nothing was saved. Check your connection and try again.</div></div>` : '';
  const body = `${banner}<div class="field ${inv ? 'invalid' : ''}"><label for="wl-email">Email</label><input class="input" id="wl-email" type="email" value="${email}" autocomplete="email" placeholder="name@example.test" ${inv ? 'aria-invalid="true" aria-describedby="wl-email-e"' : ''}${sub ? ' disabled aria-disabled="true"' : ''}>${inv ? fieldErr('wl-email-e', 'Enter an email address such as name@example.test.') : ''}</div>
    <div class="field"><label for="wl-plan">Plan you are interested in</label><select class="select" id="wl-plan"${sub ? ' disabled aria-disabled="true"' : ''}>${WL_PLANS.map(([k, l]) => `<option value="${k}" ${k === WL.plan ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field ${noC ? 'invalid' : ''}"><label class="checkbox wl-consent"><input type="checkbox" id="wl-ok" ${noC ? '' : 'checked'} ${noC ? 'aria-invalid="true" aria-describedby="wl-ok-e"' : ''}${sub ? ' disabled aria-disabled="true"' : ''}><span>I agree that QA Pilot stores my email and the plan I chose, so it can tell me when paid plans open. Nothing is charged and no payment details are asked for. I can ask for my entry to be deleted.</span></label>${noC ? fieldErr('wl-ok-e', 'Tick the box to agree, or close this window.') : ''}</div>`;
  const foot = `<button class="btn" data-action="set-close"${sub ? ' disabled aria-disabled="true"' : ''}>Cancel</button><button class="btn primary" data-action="wl-submit"${sub ? ' disabled aria-disabled="true"' : ''}>${sub ? '<span class="spinner" aria-hidden="true"></span>Joining' : 'Join the waitlist'}</button>`;
  return setDialog({ id: 'wl', title: WL.plan === 'mission_control' ? 'Talk to us about Mission Control' : `Join the waitlist for ${name}`, cls: 'sheet-md', body, foot });
}

/* ---- Pricing (SCR-72) --------------------------------------------------------------------------------------------------------- */
function planCard(p, annual, inApp) {
  const current = inApp && p.id === 'solo_flight';
  let price;
  if (p.month === null) price = `<div class="pr-amount">Talk to us</div><div class="pr-unit small muted">Pricing fits your needs</div>`;
  else if (p.month === 0) price = `<div class="pr-amount">$0</div><div class="pr-unit small muted">Free, with no card needed</div>`;
  else price = `<div class="pr-amount">$${annual ? p.year : p.month}<span class="pr-per"> per member a ${annual ? 'year' : 'month'}</span></div><div class="pr-unit small muted">${annual ? `Two months free. It is $${p.month} a member if you pay monthly.` : `Or $${p.year} a member a year, two months free.`}</div>`;
  let cta;
  if (p.id === 'solo_flight') cta = current ? `<span class="badge ready pr-cur"><span class="dot"></span>Your current plan</span>` : `<a class="btn" href="#/register">Start free</a>`;
  else if (p.id === 'mission_control') cta = `<button class="btn" type="button" data-action="pr-waitlist" data-plan="mission_control" aria-label="Talk to us about ${p.name}">Talk to us</button>`;
  else cta = `<button class="btn primary" type="button" data-action="pr-waitlist" data-plan="${p.id}" aria-label="Join the waitlist for ${p.name}">Join the waitlist</button>`;
  return `<article class="panel pr-card ${current ? 'current' : ''}" aria-labelledby="pl-${p.id}">${current ? '<div class="pr-ribbon">Current plan</div>' : ''}<h3 id="pl-${p.id}">${p.name}</h3><p class="small muted">${p.who}</p>${price}<p class="pr-limit"><b>${p.limit}</b></p><ul class="pr-points">${p.points.map(x => `<li>${ic.check}<span>${x}</span></li>`).join('')}</ul><div class="pr-cta">${cta}</div></article>`;
}
const cmpCell = v => v === true ? `<span class="pr-yes">${ic.check}<span>Included</span></span>` : v === false ? `<span class="pr-no">${ic.minus}<span>Not included</span></span>` : `<span>${v}</span>`;
function planTable(inApp) {
  const names = PLANS.map(p => p.name);
  return `<div class="table-wrap pr-cmp-wrap"><table class="t pr-cmp"><caption class="sr-only">What each plan includes</caption><thead><tr><th scope="col">Feature</th>${names.map((n, i) => `<th scope="col">${n}${inApp && i === 0 ? ' <span class="small">(your plan)</span>' : ''}</th>`).join('')}</tr></thead>${PLAN_COMPARE.map(([g, rows]) => `<tbody><tr class="pr-grp"><th scope="rowgroup" colspan="5">${g}</th></tr>${rows.map(r => `<tr><th scope="row">${r[0]}</th>${[1, 2, 3, 4].map(i => `<td data-label="${names[i - 1]}">${cmpCell(r[i])}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table></div>`;
}
function pricingContent(inApp) {
  const st = S.state, annual = st === 'annual';
  const gate = st === 'loading' ? loadingWrap('grid') : st === 'error' ? errorBox('the plans') : null;
  const toggle = `<div class="pr-bill"><span class="label" id="pr-bill-l">Show prices</span><div class="seg" role="group" aria-labelledby="pr-bill-l"><button type="button" data-action="pr-billing" data-v="monthly" aria-pressed="${!annual}">Monthly</button><button type="button" data-action="pr-billing" data-v="annual" aria-pressed="${annual}">Annual, 2 months free</button></div></div>`;
  const note = `<div class="banner info pr-note">${ic.info}<div><b>Nothing is charged.</b> Paid plans cannot be bought yet. QA Pilot has no payment provider and asks for no card. Joining the waitlist stores your email and the plan only.${annual ? ' Annual prices are shown for comparison.' : ''}</div></div>`;
  const body = gate ? gate : `${toggle}${note}<h2 class="sr-only">Plans</h2><div class="pr-grid">${PLANS.map(p => planCard(p, annual, inApp)).join('')}</div>
    <section class="pr-section" aria-labelledby="pr-cmp-h"><h2 id="pr-cmp-h">Compare the plans</h2>${planTable(inApp)}</section>
    <section class="pr-section pr-faq" aria-labelledby="pr-faq-h"><h2 id="pr-faq-h">Questions</h2>
      <details><summary>Can I pay for a plan today?</summary><p>No. Paid plans are on a waitlist and QA Pilot cannot take payment yet. Every workspace is on Solo Flight and nothing is blocked while you wait.</p></details>
      <details><summary>What does the waitlist store?</summary><p>Your email and the plan you chose, nothing else. It is kept outside any workspace, so no Org Admin can read it. You can ask for your entry to be deleted.</p></details>
      <details><summary>What happens to my work if I never upgrade?</summary><p>Nothing. The limits on this page are suggestions for now. No feature is hidden and nobody is locked out.</p></details></section>`;
  return body;
}
const prFoot = `<footer class="pr-foot"><span>QA Pilot design preview. Fictional data only.</span><span>Questions: <a href="mailto:hello@qa-pilot.test">hello@qa-pilot.test</a></span></footer>`;
registerScreen({ id: 'pricing', route: '/pricing', title: 'Pricing', roles: 'all', shell: false,
  states: ['default', 'annual', 'loading', 'error', ...WL_STATES], sample: '/pricing', checkRoles: ['viewer'],
  render: () => `<div class="pr-public"><header class="pr-top"><a class="brand" href="#/login">${brandMark}<span>QA Pilot</span></a><nav class="pr-nav" aria-label="Public pages"><a href="#/login">Sign in</a><a class="btn primary" href="#/register">Create a workspace</a>${S.clean ? '' : previewButton()}</nav></header>
    <main id="main" class="pr-main" tabindex="-1"><div class="pr-hero"><h1>Pricing</h1><p>Start free and add a paid plan when you need one. Four plans, priced per member, with two months free when billed yearly.</p></div>${pricingContent(false)}</main>${prFoot}</div>${wlDialog(S.state)}` });
registerScreen({ id: 'pricing-app', route: '/o/:org/pricing', title: 'Pricing', nav: 'settings', roles: 'all',
  states: ['default', 'annual', 'loading', 'error', 'waitlist', 'waitlist-joined'], sample: '/o/lumen/pricing', checkRoles: ['qa_lead'],
  render: () => `${pageHead('Plans and pricing', 'You are on Solo Flight. Compare the plans and join the waitlist for a paid one.', '', `<a href="${o('/settings/plan')}">Plan and usage</a> / Pricing`)}<div class="pr-app">${pricingContent(true)}</div>${wlDialog(S.state)}` });

registerActions((el, e) => ({
  'pr-billing': () => setState(el.dataset.v === 'annual' ? 'annual' : 'default'),
  'pr-waitlist': () => { WL.plan = el.dataset.plan || 'co_pilot'; setState('waitlist'); },
  'wl-submit': () => { setState('waitlist-submitting'); setTimeout(() => { if (parse().params.get('state') === 'waitlist-submitting') setState('waitlist-done'); }, 900); },
}));

/* ---- Permission denied (SCR-77) ------------------------------------------------------------------------------------------------------ */
function deniedBody() {
  const st = S.state;
  if (st === 'settings') return settingsPage('security', { allow: false });
  if (st === 'deactivated') {
    return `<div class="set-gate" role="dialog" aria-modal="true" aria-labelledby="dn-h"><div class="set-gate-in"><a class="brand" href="#/login" style="color:var(--text)">${brandMark}<span>QA Pilot</span></a>
      <div class="panel"><div class="state-box">${ic.lock.replace('<svg', '<svg class="big"')}<h1 id="dn-h">Your access to Lumen Freight is turned off</h1><p>An Org Admin deactivated your account on 14 Nov 2026, so nothing in this workspace can be opened. The server answered 403 <span class="mono">member_deactivated</span>. Nothing about the workspace was loaded.</p><p class="small muted">If this is a mistake, ask Amara Okafor, an Org Admin. Your name stays on the work you did.</p><a class="btn primary" href="#/login">${ic.logout}Sign out</a></div></div></div></div>`;
  }
  return `<div class="panel dn-card"><div class="state-box">${ic.lock.replace('<svg', '<svg class="big"')}<h1>You do not have access to this page</h1><p>This page is for an Org Admin or a QA Lead. Your role is ${ROLES[S.role]}, so it was not loaded and nothing on it was requested.</p><p class="small muted">Ask Lukas Weber (QA Lead) or Amara Okafor (Org Admin) if you need it. The server answered 403 <span class="mono">forbidden</span>.</p><div class="row"><a class="btn primary" href="${o('/dashboard')}">Back to the dashboard</a><a class="btn" href="${o('/settings')}">Go to settings</a></div></div></div>`;
}
registerScreen({ id: 'denied', route: '/o/:org/denied', title: 'Permission denied', nav: null, roles: 'all',
  states: ['default', 'settings', 'deactivated'], sample: '/o/lumen/denied', checkRoles: ['viewer'],
  render: () => deniedBody() });
