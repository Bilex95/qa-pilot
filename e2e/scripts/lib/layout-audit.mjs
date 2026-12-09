// The in page layout audit of scripts/check-app-layout.mjs, in its own module so a static fixture page can run the SAME code in the negative
// tests (scripts/tests/test_negative_checks.py, via e2e/scripts/check-fixture.mjs). check-app-layout.mjs imports it and passes it to
// page.evaluate; it must stay one self contained function (no closure over module variables).

// Runs inside the page. Returns a list of problems.
export const audit = ({ checkTargets, popupSelector, margin }) => {
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
  const out = [];
  const visible = (e) => {
    if (e.closest('.sr-only, .skip, nextjs-portal')) return false;
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const fits = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= W + 1; };
  const contained = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX) && fits(p)) return true;
    }
    return false;
  };
  const name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} "${(e.innerText || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 28)}"`;

  const over = document.documentElement.scrollWidth - W;
  if (over > 0) out.push(`page scrolls sideways by ${over}px`);
  const all = [...document.querySelectorAll('body *')].filter(visible);
  for (const e of all) {
    if (fits(e) || contained(e)) continue;
    const parent = e.parentElement;
    if (parent && parent !== document.body && !fits(parent) && !contained(parent)) continue;
    const r = e.getBoundingClientRect();
    out.push(`outside the screen: ${name(e)} spans ${Math.round(r.left)} to ${Math.round(r.right)} of ${W}`);
  }
  for (const e of all) {
    const s = getComputedStyle(e);
    if (!e.innerText || !e.innerText.trim()) continue;
    if (s.textOverflow === 'ellipsis') continue; // deliberate truncation (rule 4)
    if (!['hidden', 'clip'].includes(s.overflowX) && !['hidden', 'clip'].includes(s.overflowY)) continue;
    if (e.closest('.sk, .progress, .track')) continue;
    if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push(`text clipped: ${name(e)}`);
  }
  for (const e of all) {
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`text smaller than 12px: ${name(e)}`);
  }
  if (checkTargets) {
    const inSentence = (a) => a.tagName === 'A' && getComputedStyle(a).display === 'inline' && a.closest('p, li, .hint, .sub, .banner, .err');
    for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="tab"], [role="menuitem"]')) {
      if (!visible(e) || e.type === 'hidden' || inSentence(e) || e.closest('nextjs-portal')) continue;
      const r = e.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) out.push(`tap target ${Math.round(r.width)}x${Math.round(r.height)}: ${name(e)}`);
    }
  }
  if (popupSelector) {
    const pops = [...document.querySelectorAll(popupSelector)].filter(visible);
    if (!pops.length) out.push(`popup ${popupSelector} did not open`);
    for (const p of pops) {
      const r = p.getBoundingClientRect();
      if (r.left < margin || r.top < margin - 1 || r.right > W - margin || r.bottom > H - margin) {
        out.push(`popup cut off or touching the edge: ${name(p)} at ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} in ${W}x${H}`);
      }
    }
  }
  return out;
};

// BL-085, D-155: the audit above forgives anything inside a sideways scroll box, so a long unbroken name can stretch a table and no
// check fails. This one looks at the scroll boxes themselves. Runs inside the page, self contained. Where the design wants no sideways
// scroll (the stacked layout at 640 px and below, and 1280 px and above) a visible box whose content is wider than the box FAILS.
// `exceptions` are CSS selectors of boxes that are deliberately sideways scrollers (D-155, SIDEWAYS_BY_DESIGN below); a box labelled
// "scrolls sideways" counts too.
// Returns { checked, skipped, problems }: `checked` is how many boxes were measured, so a run that found no box can be told from a clean one.
export const SIDEWAYS_BY_DESIGN = ['.tabs', '.views', '.board'];
export const scrollBoxes =({ exceptions }) => {
  const W = document.documentElement.clientWidth;
  const result = { checked: 0, skipped: 0, problems: [] };
  const stacked = W <= 640 || W >= 1280; // the widths where the design says a table never scrolls sideways
  const name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  const sample = (e) => (e.innerText || '').trim().split(/\s+/).sort((a, b) => b.length - a.length)[0]?.slice(0, 30) ?? '';
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('.sr-only, nextjs-portal')) continue;
    const s = getComputedStyle(e);
    if (!['auto', 'scroll'].includes(s.overflowX)) continue;
    const r = e.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
    if (!stacked) { result.skipped++; continue; }
    if ((exceptions || []).some((sel) => e.matches(sel)) || /scrolls sideways/i.test(e.getAttribute('aria-label') || '')) { result.skipped++; continue; }
    result.checked++;
    const over = e.scrollWidth - e.clientWidth;
    if (over > 1) result.problems.push(`${name(e)} needs a sideways scroll (${over}px wider than its box, longest word "${sample(e)}"): long text must wrap`);
  }
  return result;
};
