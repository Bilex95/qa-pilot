// I-40: every state of the Roles screen (SCR-31) and the role editor (SCR-32) for the axe scan.
//   rolesStates(page, BASE, scan, { custom })   as the Org Admin: the lists and grid, the editor (new, name error, a copied role, edit,
//                                               built in, read only), the delete dialog. `custom` is the name of a custom role to use.
//   rolesReadOnlyStates(page, BASE, scan)       as a QA Lead: the read only lists and the key list dialog.
// `scan(name)` runs the scan for one state. Every dialog is closed again with Escape.
async function open(page, BASE) {
  await page.goto(`${BASE}/o/lumen/settings/roles`);
  await page.waitForSelector('.set-rolelist li[data-role]');
  await page.waitForLoadState('networkidle');
}
async function close(page) {
  await page.keyboard.press('Escape');
  await page.waitForSelector('.modal', { state: 'detached' });
}

export async function rolesStates(page, BASE, scan, { custom }) {
  await open(page, BASE);
  await scan('settings roles');
  await page.getByRole('button', { name: 'New role' }).first().click();
  await page.waitForSelector('.modal.wide #re-name');
  await scan('role editor: new role');
  await page.selectOption('#re-from', { label: 'Developer' });
  await page.fill('#re-name', 'x');
  await page.click('button:has-text("Save role")');
  await page.waitForSelector('#re-name-e');
  await scan('role editor: name error, copied from Developer');
  await close(page);
  await page.getByRole('button', { name: `Duplicate ${custom}` }).click();
  await page.waitForSelector('.modal.wide #re-name');
  await scan('role editor: duplicate of a custom role');
  await close(page);
  await page.getByRole('button', { name: `Edit ${custom}` }).click();
  await page.waitForSelector('.modal.wide #re-name');
  await scan('role editor: edit a custom role');
  await close(page);
  await page.locator('.set-rolelist li[data-role] button:has-text("View")').first().click();
  await page.waitForSelector('.modal.wide');
  await scan('role editor: built in role, read only');
  await close(page);
  await page.getByRole('button', { name: `Delete ${custom}` }).click();
  await page.waitForSelector('.modal[role=dialog]');
  await scan('delete role dialog');
  await close(page);
}

export async function rolesReadOnlyStates(page, BASE, scan) {
  await open(page, BASE);
  await scan('settings roles (QA Lead, read only)');
  await page.getByRole('button', { name: 'View Viewer permissions' }).click();
  await page.waitForSelector('.modal .perm-keys li');
  await scan('role keys dialog (QA Lead)');
  await close(page);
}
