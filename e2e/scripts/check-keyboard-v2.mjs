// Keyboard walk for the version 2 prototype (design/reference/approved-v2.html), Stage 7 step 5a.
// For key screens: every interactive element is reachable by Tab, in a sensible order, with a visible focus indicator,
// and no keyboard trap. For overlays (dialogs, the AI panel, the tour): focus moves in, Tab stays inside a modal,
// Escape closes it and focus returns to the control that opened it.
// One page at a time, one browser. Usage (from e2e/): node scripts/check-keyboard-v2.mjs [--widths=1440,390] [--only=name,name]
import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { requireChecked } from './lib/require-checked.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = pathToFileURL(resolve(root, 'design/reference/approved-v2.html')).href;
const arg = (name, dflt) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1].split(',') : dflt; };
const WIDTHS = arg('widths', ['1440', '390']).map(Number), ONLY = arg('only', null);
const q = (path, o = {}) => `${html}#${path}?${new URLSearchParams({ clean: '1', role: 'qa_lead', mode: 'light', ...o })}`;
const failures = [], notes = [];
let walks = 0, overlays = 0;

const SEL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=tab], [role=button], [tabindex="0"]';

const tagCandidates = SEL => {
  const shown = el => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  const seenRadio = new Set(); let n = 0; const out = [];
  document.querySelectorAll('[data-kw]').forEach(e => e.removeAttribute('data-kw'));
  const scope = document.querySelector('.modal-back .modal') || (window.innerWidth <= 1023 && document.body.classList.contains('ai-open') ? document.getElementById('ai-drawer') : null) || document; /* a modal dialog traps focus: only its controls count */
  for (const el of scope.querySelectorAll(SEL)) {
    if (el.disabled || el.getAttribute('tabindex') === '-1' || el.closest('[inert], [hidden], [aria-hidden="true"]')) continue;
    if (!shown(el)) continue;
    const det = el.closest('details:not([open])'); if (det && !(el.tagName === 'SUMMARY' && el.parentElement === det)) continue; /* collapsed content is not focusable */
    if (el.type === 'radio') { const k = el.name; if (seenRadio.has(k)) continue; seenRadio.add(k); }
    el.setAttribute('data-kw', String(n)); out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].slice(0, 2).join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`); n++;
  }
  return out;
};
const probe = () => {
  const e = document.activeElement;
  if (!e || e === document.body || e === document.documentElement) return null;
  const s = getComputedStyle(e);
  const i = e.getAttribute('data-kw');
  return { i: i === null ? -1 : Number(i), vis: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none',
    name: `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${[...e.classList].slice(0, 2).join('.')}`, inDialog: !!e.closest('[role=dialog], .modal, .menu') };
};

const browser = await chromium.launch();
const open = async (width, url, setup) => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await page.waitForSelector('#main', { timeout: 5000 }); await page.waitForTimeout(60);
  if (setup) await setup(page);
  return { ctx, page, errors };
};

// ---- walk: every element reachable, order, focus visible, no early cycle ----
const walk = async (label, width, url, setup) => {
  const { ctx, page, errors } = await open(width, url, setup);
  try {
    const cands = await page.evaluate(tagCandidates, SEL);
    await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0, 0); });
    const reached = new Set(), order = []; let back = 0, invisible = [], extra = 0, cycled = false, last = -1, stopAt = ''; const seenAll = new Set();
    const max = Math.min(cands.length * 2 + 20, 700);
    for (let k = 0; k < max; k++) {
      await page.keyboard.press('Tab');
      const p = await page.evaluate(probe);
      if (!p) { stopAt = `focus left the page after ${k} presses`; break; } // focus left the document (to the browser UI): the loop is complete
      const key = p.name + ':' + p.i;
      if (seenAll.has(key) && p.i !== -1) { cycled = true; break; }
      seenAll.add(key + ':' + k * (p.i === -1 ? 1 : 0));
      if (p.i >= 0) { reached.add(p.i); if (p.i < last) back++; last = p.i; order.push(p.i); } else extra++;
      if (!p.vis) invisible.push(p.name);
      if (reached.size === cands.length && k > cands.length + 2) break;
    }
    walks++;
    const missing = cands.map((c, i) => reached.has(i) ? null : c).filter(Boolean);
    if (missing.length) failures.push(`${label}/${width}: ${missing.length} of ${cands.length} elements not reached by Tab, first: ${missing.slice(0, 3).join(' | ')}${cycled ? ' (focus cycled early: keyboard trap?)' : ''}${stopAt ? ' (' + stopAt + ')' : ''}`);
    if (back > 4) failures.push(`${label}/${width}: tab order jumps backwards ${back} times`);
    if (invisible.length) failures.push(`${label}/${width}: no visible focus indicator on ${[...new Set(invisible)].slice(0, 3).join(', ')} (${invisible.length} stops)`);
    if (errors.length) failures.push(`${label}/${width}: console error ${errors[0]}`);
    notes.push(`${label}/${width}: ${cands.length} interactive, ${reached.size} reached, ${back} backward jumps, ${extra} extra stops`);
  } catch (e) { failures.push(`${label}/${width}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
};

// ---- overlay: focus in, trap (modal), Escape closes, focus returns ----
const overlay = async (label, width, url, openFn, { sel, trap, openerSel, setup, noReturn }) => {
  const { ctx, page } = await open(width, url, setup);
  const before = failures.length;
  try {
    await openFn(page); await page.waitForTimeout(150);
    const inside = () => page.evaluate(s => { const c = document.querySelector(s); const a = document.activeElement; return !!(c && a && c.contains(a)); }, sel);
    overlays++;
    if (!(await page.evaluate(s => !!document.querySelector(s), sel))) { failures.push(`${label}/${width}: overlay ${sel} did not open`); await ctx.close(); return; }
    if (!(await inside())) failures.push(`${label}/${width}: focus did not move into the overlay on open`);
    if (trap) {
      let out = 0;
      for (let k = 0; k < 24; k++) { await page.keyboard.press(k % 8 === 7 ? 'Shift+Tab' : 'Tab'); if (!(await inside())) { out++; } }
      for (let k = 0; k < 3; k++) { await page.keyboard.press('Shift+Tab'); if (!(await inside())) out++; }
      if (out) failures.push(`${label}/${width}: Tab left the overlay ${out} times (focus not trapped)`);
    }
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const still = await page.evaluate(s => { const c = document.querySelector(s); if (!c) return false; const st = getComputedStyle(c); const r = c.getBoundingClientRect(); return st.display !== 'none' && st.visibility !== 'hidden' && r.right > 0 && r.left < window.innerWidth; }, sel);
    if (still) failures.push(`${label}/${width}: Escape did not close the overlay`);
    else if (!noReturn) {
      const back = await page.evaluate(o => { const a = document.activeElement; if (!a || a === document.body) return 'body'; return o && a.matches(o) ? 'opener' : `${a.tagName.toLowerCase()}.${[...a.classList].slice(0, 2).join('.')}`; }, openerSel);
      if (back !== 'opener') failures.push(`${label}/${width}: focus did not return to the opener after Escape (it is on ${back})`);
    }
    if (failures.length === before) notes.push(`${label}/${width}: opens,${trap ? 'traps, ' : ''}closes on Escape${noReturn ? '' : ', returns focus'}`);
  } catch (e) { failures.push(`${label}/${width}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
};

const want = n => !ONLY || ONLY.includes(n);
for (const width of WIDTHS) {
  const nav390 = width <= 1023;
  if (want('dashboard')) await walk('walk/dashboard', width, q('/o/lumen/dashboard'));
  if (want('dashboard')) await walk('walk/dashboard-empty-sample-panel', width, q('/o/lumen/dashboard', { state: 'empty', role: 'org_admin' }));
  if (want('dashboard')) {
    // D-113: the sample project panel on the empty dashboard is dismissed by keyboard and focus lands on the next action, not on the page top.
    const { ctx, page } = await open(width, q('/o/lumen/dashboard', { state: 'empty', role: 'org_admin' }));
    overlays++;
    const btn = page.locator('[data-action="smp-dismiss"]');
    if (await btn.count() !== 1) failures.push(`dismiss-sample/${width}: the Dismiss button is missing on the empty dashboard`);
    else {
      const box = await btn.boundingBox();
      if (!box || box.height < 44 || box.width < 44) failures.push(`dismiss-sample/${width}: Dismiss target is ${box ? Math.round(box.width) + 'x' + Math.round(box.height) : 'unmeasured'}, needs 44 px`);
      await btn.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
      if (await page.locator('.smp').count()) failures.push(`dismiss-sample/${width}: the panel is still there after Enter on Dismiss`);
      const where = await page.evaluate(() => { const e = document.activeElement; return e && e !== document.body ? { inMain: !!e.closest('#main'), tag: e.tagName } : null; });
      if (!where || !where.inMain) failures.push(`dismiss-sample/${width}: focus was lost after Dismiss (${JSON.stringify(where)})`);
      else notes.push(`dismiss-sample/${width}: focus is on ${where.tag} inside the main area`);
    }
    await ctx.close();
  }
  if (want('bug-detail')) await walk('walk/bug-detail', width, q('/o/lumen/bugs/WEB-142'));
  if (want('ask-panel')) await walk('walk/ask-panel-screen', width, q('/o/lumen/ai/ask', { state: 'answer' }));
  if (want('roles')) await walk('walk/roles-grid', width, q('/o/lumen/settings/roles', { role: 'org_admin' }));
  if (want('report-editor')) await walk('walk/report-editor', width, q('/o/lumen/qa-reports/rep1', { state: 'editing' }));
  if (want('annotation')) await walk('walk/annotation-editor', width, q('/o/lumen/annotate'));
  if (want('runner')) await walk('walk/test-run-runner', width, q('/o/lumen/test-runs/run1'));
  if (want('runner')) await walk('walk/exploratory-runner', width, q('/o/lumen/exploratory/ex1'));
  if (want('pricing')) await walk('walk/pricing', width, q('/pricing', { role: 'viewer' }));
  if (want('public-report')) await walk('walk/public-report', width, q('/r/qk7f3a-demo-token'));

  if (want('overlays')) {
    await overlay('overlay/ai-panel', width, q('/o/lumen/dashboard'), p => p.click('.ai-btn'), { sel: '#ai-drawer', trap: nav390, openerSel: '.ai-btn' });
    await overlay('overlay/delete-dialog', width, q('/o/lumen/bugs/WEB-142'), p => p.click('[data-action="confirm-delete"]'), { sel: '.modal', trap: true, openerSel: '[data-action="confirm-delete"]' });
    await overlay('overlay/new-project-dialog', width, q('/o/lumen/projects'), p => p.click('[data-action="new-project"]'), { sel: '.modal', trap: true, openerSel: '[data-action="new-project"]' });
    await overlay('overlay/org-menu', width, q('/o/lumen/dashboard'), p => p.click('[data-action="org-menu"]'), { sel: '.menu', trap: false, openerSel: '[data-action="org-menu"]' });
    await overlay('overlay/preview-menu', width, `${html}#/o/lumen/dashboard?role=qa_lead`, p => p.click('[data-action="preview-menu"]'), { sel: '.menu', trap: false, openerSel: '[data-action="preview-menu"]' });
    if (nav390) await overlay('overlay/nav-drawer', width, q('/o/lumen/dashboard'), p => p.click('[data-action="open-nav"]'), { sel: '.sidebar', trap: true, openerSel: '[data-action="open-nav"]' });
    await overlay('overlay/tour', width, q('/o/lumen/tour'), async () => {}, { sel: '[role=dialog][aria-modal=true]', trap: true, noReturn: true });
    await overlay('overlay/shortcuts-dialog', width, q('/o/lumen/dashboard'), p => p.keyboard.press('Shift+?'), { sel: '.modal-back[data-kb]', trap: true, noReturn: true });
    await overlay('overlay/waitlist-dialog', width, q('/pricing', { role: 'viewer' }), async p => { await p.click('[data-action="pr-waitlist"] >> nth=0'); }, { sel: '.modal', trap: true, openerSel: '[data-action="pr-waitlist"]' });
    await overlay('overlay/roles-new-dialog', width, q('/o/lumen/settings/roles', { role: 'org_admin' }), async p => { await p.locator('text=/New role/').first().click(); }, { sel: '.modal', trap: true, openerSel: 'a, button' });
    await overlay('overlay/audit-drawer', width, q('/o/lumen/settings/audit', { role: 'org_admin' }), p => p.locator('a[aria-label^="View details"]').first().click(), { sel: '.set-drawer', trap: true, openerSel: 'a[aria-label^="View details"]' });
    await overlay('overlay/webhook-drawer', width, q('/o/lumen/settings/integrations/webhooks/wh1', { role: 'org_admin', state: 'detail' }), async () => {}, { sel: '[role=dialog]', trap: true, noReturn: true });
  }
}
await browser.close();
console.log(`walks ${walks}, overlays ${overlays}`);
for (const n of notes) console.log('  ok ', n);
if (failures.length) { console.log(`\nKEYBOARD CHECK FAILED: ${failures.length} problem(s)`); for (const f of failures) console.log(' -', f); process.exit(1); }
requireChecked(walks + overlays, 'walks and overlays');
console.log('KEYBOARD CHECK PASSED');
