// I-45: every state of the Audit log area (SCR-34), for the axe scan and the layout check.
//   auditStates(page, BASE, scan)         as the Org Admin of Lumen
//   auditDeniedState(page, BASE, scan)    as a person without audit.read (SCR-77 inside the shell)
//     scan(name, { popup, shot }): runs the scan (axe) or the layout audit for one state; the options are ignored by axe
// States: default, filters in the address (rows), filters in the address (nothing matches), the filter sheet (under 768 px), exporting
// (the export held back), the cut notice (a stand in answer with X-Truncated: true). Routes are removed before the function returns.
const AREA = '/o/lumen/settings/audit';
const EXPORT = /\/api\/v1\/orgs\/[^/]+\/audit-events\/export/;

async function open(page, BASE, query = '') {
  await page.goto(`${BASE}${AREA}${query}`);
  await page.waitForSelector('.set-detail[data-area="audit"] .panel');
  await page.waitForSelector('.set-detail[data-area="audit"] table.t tbody tr, .set-detail[data-area="audit"] .state-box');
  await page.waitForLoadState('networkidle');
}

export async function auditStates(page, BASE, scan) {
  const cors = { 'access-control-allow-origin': BASE, 'access-control-allow-credentials': 'true', 'access-control-expose-headers': 'X-Request-ID, X-Truncated' };
  const narrow = page.viewportSize().width < 768;
  const panel = '.set-detail[data-area="audit"]';
  try {
    await open(page, BASE);
    await page.waitForSelector(`${panel} table.t tbody tr`);
    await scan('audit log: every filter at rest', { shot: 'settings-audit-filters' });

    // Filters in the address come back as the chosen values and a filtered list
    await open(page, BASE, '?source=ui&ai=no&entity=org');
    if (!narrow) {
      const chosen = await page.evaluate(() => ['Source', 'AI', 'Record'].map((l) => document.querySelector(`select[aria-label="${l}"]`).value));
      if (chosen.join() !== 'ui,no,org') throw new Error(`the address did not set the filters: ${chosen.join()}`);
    }
    await scan('audit log: filters read from the address', { shot: 'settings-audit-address' });

    await open(page, BASE, '?source=mcp&ai=yes&q=nothing-like-this');
    await page.waitForSelector(`${panel} >> text=No events match these filters`);
    await scan('audit log: nothing matches the filters', { shot: 'settings-audit-nomatch' });

    if (narrow) {
      await open(page, BASE, '?source=ui');
      await page.click(`${panel} button:has-text("Filters")`);
      await page.waitForSelector('.sheet[role="dialog"]');
      await scan('audit log: the filter sheet', { popup: '.sheet', margin: 0, shot: 'settings-audit-sheet' });
      await page.keyboard.press('Escape');
      await page.waitForSelector('.sheet', { state: 'detached' });
    }

    // Exporting: the answer is held back so the busy button can be seen, then let through (a real file is downloaded)
    await open(page, BASE);
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route(EXPORT, async (route) => {
      if (route.request().method() === 'OPTIONS') return route.continue();
      await held;
      return route.continue();
    });
    try {
      await page.click(`${panel} button:has-text("Export CSV")`);
      await page.waitForSelector(`${panel} button:has-text("Exporting")`);
      await scan('audit log: exporting', { shot: 'settings-audit-exporting' });
    } finally {
      release();
    }
    await page.waitForSelector('text=Exported to CSV');
    await page.unroute(EXPORT);

    // The cut notice: a stand in answer that says the file was cut
    await page.route(EXPORT, (route) => route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': 'authorization,content-type,x-request-id', 'access-control-allow-methods': 'GET,OPTIONS' } })
      : route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/csv; charset=utf-8', 'x-truncated': 'true' }, body: 'time,actor\r\n' }));
    await page.click(`${panel} button:has-text("Export CSV")`);
    await page.waitForSelector('[data-testid="audit-truncated"]');
    await scan('audit log: the export was cut at 50,000 rows', { shot: 'settings-audit-truncated' });
  } finally {
    await page.unroute(EXPORT).catch(() => {});
  }
}

/** Sets the date range of the open Audit log: the date fields are inline from 768 px and inside the filter sheet below it (the sheet is closed again). */
export async function setAuditDates(page, from, to) {
  const narrow = page.viewportSize().width < 768;
  if (narrow) {
    await page.click('.set-detail[data-area="audit"] button:has-text("Filters")');
    await page.waitForSelector('.sheet[role="dialog"]');
  }
  if (from !== null) await page.fill('input[aria-label="From date"]', from);
  if (to !== null) await page.fill('input[aria-label="To date"]', to);
  if (narrow) {
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet', { state: 'detached' });
  }
}

export async function auditDeniedState(page, BASE, scan) {
  await page.goto(`${BASE}${AREA}`);
  await page.waitForSelector('text=You do not have access to Audit log');
  await page.waitForLoadState('networkidle');
  await scan('audit log: denied', { shot: 'settings-audit-denied' });
}
