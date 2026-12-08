// App shell and shared components (I-28: REQ-067, REQ-068, REQ-071, REQ-072).
//   1. landmarks and slots: header, sidebar, nav, main and the search landmark exist; the AI icon, bell and org logo slots are in the top bar
//   2. the sidebar follows the role: the Org Admin sees Members and AI usage, a Viewer sees neither and has no Report bug button
//   3. the bell opens a sheet that traps Tab, closes on Escape and gives focus back to the bell, at 1440 and at 390
//   4. at 390 the navigation drawer takes focus, traps Tab, closes on Escape and gives focus back to the menu button
//   5. every control of the top bar and sidebar is at least 44 px at 390
//   6. severity and priority: every badge shows its word, text 4.5:1 on its own background and border 3:1 on the surface, in all three
//      themes in light and dark; the AI gradient is painted only by AI elements
// Usage (from e2e/, stack up, baseline seeded): node scripts/check-shell-flow.mjs [--base http://localhost:3000] [--api http://localhost:8000]
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
const BASE = arg('--base', `http://localhost:${process.env.QAP_FRONTEND_PORT || 3001}`);
const API = arg('--api', 'http://localhost:8000');
const envFile = resolve(root, '.env');
const PW = process.env.SEED_USER_PASSWORD
  || (existsSync(envFile) ? (readFileSync(envFile, 'utf8').match(/^SEED_USER_PASSWORD=(.*)$/m)?.[1] ?? '').trim() : '');
if (!PW) { console.error('SEED_USER_PASSWORD missing'); process.exit(2); }

const failures = [];
let checks = 0;
const expect = (ok, what) => { checks++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const browser = await chromium.launch();
async function signedIn(email, viewport) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'light' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  const res = await page.request.post(`${BASE}/api/session/login`, { data: { email, password: PW } });
  if (!res.ok()) throw new Error(`sign in as ${email} failed with ${res.status()}`);
  const { access_token: token } = await res.json();
  return { ctx, page, token };
}
const putPrefs = (page, token, data) => page.request.put(`${API}/api/v1/auth/me/preferences`, { headers: { Authorization: `Bearer ${token}` }, data });
const inside = (page, selector) => page.evaluate((s) => !!document.activeElement?.closest(s), selector);
const names = (page, selector) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => (e.textContent ?? '').trim()), selector);

async function viewerEmail(adminToken) {
  const get = async (path) => (await fetch(`${API}/api/v1${path}`, { headers: { Authorization: `Bearer ${adminToken}` } })).json();
  const orgs = await get('/orgs');
  const org = orgs.find((o) => o.org.slug === 'lumen').org;
  const members = (await get(`/orgs/${org.id}/members?page_size=100`)).items;
  return members.find((m) => m.role === 'viewer' && m.user.email.endsWith('@lumenfreight.test'))?.user.email;
}

// Opens a popup with `open`, checks the trap, Escape and the return of focus
async function popupRules(page, label, openSelector, popupSelector) {
  const opener = page.locator(openSelector).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector(popupSelector, { state: 'visible' });
  await page.waitForFunction((s) => s !== '.sidebar' || document.body.classList.contains('nav-open'), popupSelector);
  await page.waitForTimeout(150);
  expect(await inside(page, popupSelector), `${label}: focus moves into the popup`);
  let trapped = true;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    if (!(await inside(page, popupSelector))) trapped = false;
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Shift+Tab');
    if (!(await inside(page, popupSelector))) trapped = false;
  }
  expect(trapped, `${label}: Tab and Shift+Tab stay inside the popup`);
  await page.keyboard.press('Escape');
  await page.waitForFunction((s) => (s === '.sidebar' ? !document.body.classList.contains('nav-open') : !document.querySelector(s)), popupSelector);
  await page.waitForTimeout(250);
  const back = await page.evaluate((s) => document.activeElement === document.querySelector(s), openSelector);
  expect(back, `${label}: Escape closes it and focus returns to the control that opened it`);
}

try {
  // 1, 3 and the badges: the Org Admin at 1440
  const admin = await signedIn('amara@lumenfreight.test', { width: 1440, height: 900 });
  try {
    await putPrefs(admin.page, admin.token, { theme: null, color_mode: 'light', density: 'comfortable' });
    await admin.page.goto(`${BASE}/o/lumen/dashboard`);
    await admin.page.waitForSelector('.header');
    await admin.page.waitForLoadState('networkidle');
    const p = admin.page;
    const landmarks = await p.evaluate(() => ({
      header: !!document.querySelector('header.header'),
      side: !!document.querySelector('aside.sidebar[aria-label="Main navigation"]'),
      nav: !!document.querySelector('nav.nav[aria-label="Sections"]'),
      main: !!document.querySelector('main#main'),
      search: !!document.querySelector('form[role="search"]'),
      ai: !!document.querySelector('.header button[data-slot="ai-icon"][aria-label^="Ask QA Pilot "][title]'),
      bell: !!document.querySelector('.header button[data-slot="notifications"][aria-label^="Notifications"]'),
      logo: !!document.querySelector('.header [data-slot="org-logo"]'),
    }));
    for (const [k, v] of Object.entries(landmarks)) expect(v, `top bar and landmarks: ${k} is present`);
    const labels = await names(p, '.nav a');
    expect(labels.includes('Members') && labels.includes('AI usage') && labels.includes('Settings'), `Org Admin sidebar shows Members, AI usage and Settings (${labels.join(', ')})`);
    expect(await p.locator('.header a:has-text("Report bug")').count() === 1, 'Org Admin has the Report bug button');
    await popupRules(p, 'bell sheet at 1440', 'button[data-slot="notifications"]', '.sheet');
    // the AI gradient is painted only by AI elements (REQ-067)
    const stray = await p.evaluate(() => {
      const probe = document.createElement('i');
      const resolve = (token) => { probe.style.color = `var(${token})`; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; };
      const stops = [resolve('--ai-from-strong'), resolve('--ai-to-strong'), resolve('--ai-from'), resolve('--ai-to')];
      const out = [];
      for (const e of document.querySelectorAll('body *')) {
        const s = getComputedStyle(e);
        const paint = `${s.backgroundImage} ${s.borderImageSource}`;
        if (stops.some((c) => paint.includes(c)) && !e.closest('[class*="ai-"]')) out.push(`${e.tagName.toLowerCase()}.${e.className}`);
      }
      return { out, found: !!document.querySelector('.ai-btn') };
    });
    expect(stray.found && stray.out.length === 0, `the AI gradient appears only on AI elements (stray: ${stray.out.join(', ') || 'none'})`);

    // severity and priority in three themes and two modes, on the bug list
    await p.goto(`${BASE}/o/lumen/bugs`);
    await p.waitForSelector('table.t .sev-badge');
    let seen = 0;
    for (const theme of ['indigo', 'teal', 'coral']) {
      for (const mode of ['light', 'dark']) {
        await putPrefs(p, admin.token, { theme, color_mode: mode });
        await p.reload();
        await p.waitForSelector('table.t .sev-badge');
        await p.waitForFunction(([t, m]) => document.documentElement.dataset.theme === t && document.documentElement.dataset.mode === m, [theme, mode]);
        const r = await p.evaluate(() => {
          const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
          const surface = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const bg = getComputedStyle(n).backgroundColor; if (bg && !/rgba?\(.*,\s*0\)$/.test(bg) && bg !== 'transparent') return bg; } return getComputedStyle(document.body).backgroundColor; };
          const problems = [];
          const words = new Set();
          const badges = [...document.querySelectorAll('.sev-badge')];
          for (const b of badges) {
            const s = getComputedStyle(b);
            const word = (b.textContent ?? '').trim();
            words.add(word);
            if (!['Critical', 'High', 'Medium', 'Low'].includes(word)) problems.push(`badge word "${word}"`);
            if (ratio(s.color, s.backgroundColor) < 4.5) problems.push(`${word} text ${ratio(s.color, s.backgroundColor).toFixed(2)}`);
            if (ratio(s.borderTopColor, surface(b)) < 3) problems.push(`${word} border ${ratio(s.borderTopColor, surface(b)).toFixed(2)}`);
            if (parseFloat(s.borderTopWidth) < 1) problems.push(`${word} has no border`);
          }
          const tags = [...document.querySelectorAll('.pri')];
          for (const t of tags) {
            const s = getComputedStyle(t);
            if (!/^P[1-4]\b/.test((t.textContent ?? '').trim())) problems.push(`priority text "${t.textContent}"`);
            if (ratio(s.color, s.backgroundColor) < 4.5) problems.push(`${t.textContent} text ${ratio(s.color, s.backgroundColor).toFixed(2)}`);
          }
          return { badges: badges.length, tags: tags.length, words: [...words], problems };
        });
        seen += r.badges;
        expect(r.badges > 0 && r.tags > 0 && r.problems.length === 0,
          `severity and priority in ${theme} ${mode}: ${r.badges} badges (${r.words.join(', ')}), ${r.tags} priority tags, problems: ${r.problems.slice(0, 3).join('; ') || 'none'}`);
      }
    }
    expect(seen > 0, 'badges were inspected in all six themes and modes');
  } finally {
    await putPrefs(admin.page, admin.token, { theme: null, color_mode: 'system', density: 'comfortable' });
    await admin.ctx.close();
  }

  // 2: a Viewer
  {
    const adminTok = await (async () => { const a = await signedIn('amara@lumenfreight.test', { width: 800, height: 600 }); const t = a.token; await a.ctx.close(); return t; })();
    const email = await viewerEmail(adminTok);
    expect(!!email, 'the baseline seed has a Viewer');
    const viewer = await signedIn(email, { width: 1440, height: 900 });
    try {
      await viewer.page.goto(`${BASE}/o/lumen/dashboard`);
      await viewer.page.waitForSelector('.nav a');
      const labels = await names(viewer.page, '.nav a');
      expect(!labels.includes('Members') && !labels.includes('AI usage') && labels.includes('Dashboard'), `Viewer sidebar has no Members and no AI usage (${labels.join(', ')})`);
      expect(await viewer.page.locator('.header a:has-text("Report bug")').count() === 0, 'a Viewer has no Report bug button');
    } finally {
      await viewer.ctx.close();
    }
  }

  // 3, 4 and 5: touch width
  const phone = await signedIn('amara@lumenfreight.test', { width: 390, height: 844 });
  try {
    await phone.page.goto(`${BASE}/o/lumen/dashboard`);
    await phone.page.waitForSelector('.menu-toggle');
    await phone.page.waitForLoadState('networkidle');
    await popupRules(phone.page, 'bell sheet at 390', 'button[data-slot="notifications"]', '.sheet');
    await popupRules(phone.page, 'navigation drawer at 390', '.menu-toggle', '.sidebar');
    const small = await phone.page.evaluate(() => [...document.querySelectorAll('.header a, .header button, .header input, .header .org-switch')]
      .filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), n: e.getAttribute('aria-label') || e.className }; })
      .filter((s) => s.w < 44 || s.h < 44));
    expect(small.length === 0, `every top bar control is at least 44 px at 390 (too small: ${JSON.stringify(small)})`);
    await phone.page.click('.menu-toggle');
    await phone.page.waitForTimeout(300);
    const drawer = await phone.page.evaluate(() => [...document.querySelectorAll('.sidebar a')].map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(drawer.length > 0 && Math.min(...drawer) >= 44, `every drawer link is at least 44 px (smallest ${Math.min(...drawer)} of ${drawer.length})`);
    await phone.page.keyboard.press('Escape');
  } finally {
    await phone.ctx.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${checks - failures.length} of ${checks} checks passed`);
if (failures.length) { console.error(`FAILED:\n- ${failures.join('\n- ')}`); process.exit(1); }
