// I-41: every state of the Members area (SCR-19), its dialogs and the deactivated screen (SCR-77), for the axe scan and the layout check.
//   membersStates(page, BASE, scan, { call, person, asPerson, shots })
//     page      the Org Admin's page (the owner of the workspace)
//     scan      scan(name, { popup, shot }): runs the scan (axe) or the layout audit for one state; the options are ignored by axe
//     call      call(method, path, body) on the Lumen workspace, as the Org Admin: returns { status, json } (path after /orgs/<id>)
//     person    { email, membershipId, userId }: a viewer who belongs to Lumen only, created by the caller and removed by the caller
//     asPerson  asPerson() returns { page, done }: the person's own page (signed in) and a function that gives the Org Admin page back
// The fixture person is deactivated and promoted in turn; both are undone before the function returns (also when a step throws).
async function open(page, BASE, find) {
  await page.goto(`${BASE}/o/lumen/settings/members`);
  await page.waitForSelector('table.t tbody tr');
  await page.waitForSelector('text=Pending invitations');
  await page.waitForLoadState('networkidle');
  if (find) {
    await page.fill('#m-q', find);
    await page.locator('table.t tbody tr', { hasText: find }).first().waitFor();
    // only the people table (the first one): the pending invitations table below it has other rows
    await page.waitForFunction((f) => [...document.querySelector('table.t').querySelectorAll('tbody tr')].every((r) => r.textContent.includes(f)), find);
  }
}
async function close(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
}

export async function membersStates(page, BASE, scan, { call, person, asPerson }) {
  const must = async (promise, what) => {
    const r = await promise;
    if (r.status >= 300) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.json?.error?.code ?? '')}`);
    return r;
  };
  try {
    // The deactivate confirmation, on the row of the fixture person
    await open(page, BASE, person.email);
    await page.locator('table.t tbody tr', { hasText: person.email }).locator('button[aria-label^="Deactivate "]').click();
    await page.waitForSelector('.modal');
    await scan('deactivate member confirmation', { popup: '.modal', shot: 'members-deactivate' });
    await close(page);

    // Transfer ownership while no other Org Admin exists: the dialog says so and cannot be sent
    await page.fill('#m-q', '');
    await page.getByRole('button', { name: 'Transfer ownership' }).first().click();
    await page.waitForSelector('.modal');
    await scan('transfer ownership: no one to transfer to', { popup: '.modal', shot: 'members-transfer-none' });
    await close(page);

    // A deactivated row (greyed, a Deactivated badge, Reactivate), and the list filtered to it
    await must(call('POST', `/members/${person.membershipId}/deactivate`), 'deactivate the fixture person');
    await open(page, BASE, person.email);
    await scan('members: a deactivated row', { shot: 'members-deactivated-row' });
    await page.fill('#m-q', '');
    await page.selectOption('#m-s', 'deactivated');
    await page.locator('table.t tbody tr', { hasText: person.email }).first().waitFor();
    await scan('members: filtered to deactivated people', { shot: 'members-filter-deactivated' });
    await page.selectOption('#m-s', 'all');

    // The deactivated person's own screen: SCR-77, deactivated variant, sign out only
    const own = await asPerson();
    try {
      await own.page.goto(`${BASE}/o/lumen/dashboard`);
      await own.page.waitForSelector('text=Your account is deactivated in this workspace');
      await own.page.waitForLoadState('networkidle');
      await scan('deactivated person: the workspace is closed', { shot: 'members-deactivated-screen', on: own.page });
    } finally {
      await own.done();
    }
    await must(call('POST', `/members/${person.membershipId}/reactivate`), 'reactivate the fixture person');

    // Transfer ownership with a target: a second Org Admin exists, the owner types the word and a wrong password
    await must(call('PATCH', `/members/${person.membershipId}`, { role: 'org_admin' }), 'make the fixture person an Org Admin');
    await open(page, BASE);
    await page.getByRole('button', { name: 'Transfer ownership' }).first().click();
    await page.waitForSelector('.modal');
    await page.waitForSelector('#tr-to option', { state: 'attached' }); // an option is never "visible" to Playwright
    await scan('transfer ownership dialog', { popup: '.modal', shot: 'members-transfer' });
    await page.fill('#tr-word', 'transfer');
    await page.fill('#tr-pass', 'Not-the-right-password-1');
    await page.click('.modal button:has-text("Transfer ownership")');
    await page.waitForSelector('.modal .banner.error');
    await scan('transfer ownership: wrong password', { popup: '.modal', shot: 'members-transfer-error' });
    await close(page);
  } finally {
    // Undo in a fixed order, whatever happened: active again, a viewer again
    await call('POST', `/members/${person.membershipId}/reactivate`);
    await call('PATCH', `/members/${person.membershipId}`, { role: 'viewer' });
  }
}
