// The states of the Ask QA Pilot panel (SCR-23) and the proposal card (SCR-24), reached in a signed in page of an Org Admin. The AI
// endpoints are answered by the browser (page.route), so every state is the same on every run and no AI call is counted. Used by
// check-app-layout.mjs, check-app-axe.mjs and capture-ask-parity.mjs: `visit(name, slug)` is called once per state.
const LONG = 'Offline queue shows a stale count after the sync of a very long running delivery route. ';
const UNBROKEN = `carrierreference${'x'.repeat(90)}`;
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function card(n, status = 'pending') {
  return {
    id: uuid(n), user_id: uuid(900), feature: 'ask', action_type: 'create_bug', title: `Create bug: ${LONG.trim()}`,
    payload: { project_id: uuid(901), title: `${LONG.trim()} ${UNBROKEN}`, severity: 'medium', description: LONG.repeat(2).trim() },
    why: 'You asked me to report the stale count you described in this chat.', inputs_used: ['search_bugs', 'WEB-12'], confidence: 'medium', status,
    expires_at: new Date(Date.now() + 12 * 60_000).toISOString(), confirmed_at: null, result_entity_type: null, result_entity_id: null,
    ai_usage_id: uuid(902), failure_code: status === 'failed' ? 'invalid_transition' : null, created_at: new Date().toISOString(),
  };
}
const answer = (proposals) => ({
  reply: `There are 3 open critical bugs. ${LONG}${UNBROKEN}`,
  sources: [{ type: 'bug', id: uuid(1), key: 'WEB-12', label: LONG.trim() }, { type: 'release', id: uuid(2), key: 'WEB 2.4.0', label: 'WEB 2.4.0' }, { type: 'run', id: uuid(3), key: 'R-31', label: 'Smoke' }],
  proposals, why: 'Read from the workspace with the tools.', inputs_used: ['search_bugs'], confidence: 'medium', usage_id: uuid(902), provider: 'mock', fallback: false,
});
const envelope = (code, message, details = {}) => ({ error: { code, message, details } });

function reply(route, status, body) {
  const origin = route.request().headers().origin ?? '*';
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  return route.fulfill({ status, headers, contentType: 'application/json', body: body === null ? '' : JSON.stringify(body) });
}

const CHAT = '**/api/v1/orgs/*/ai/chat';
const PROPOSALS = '**/api/v1/orgs/*/ai/proposals/**';
const PROJECT = `**/api/v1/orgs/*/projects/${uuid(901)}`;
const SETUP = '**/api/v1/orgs/*/ai/setup';
const INSTRUCTIONS = '**/api/v1/orgs/*/ai/instructions**';

export async function askStates(page, base, visit) {
  const panel = page.locator('#ai-drawer');
  const open = async () => {
    await page.goto(`${base}/o/lumen/dashboard`);
    await page.waitForSelector('button[data-slot="ai-icon"]');
    await page.waitForLoadState('networkidle');
    await page.click('button[data-slot="ai-icon"]');
    await panel.waitFor();
  };
  let chat = (route) => reply(route, 200, answer([]));
  let onCard = (route) => reply(route, 404, envelope('not_found', 'Proposal not found.'));
  await page.route(CHAT, (route) => (route.request().method() === 'OPTIONS' ? reply(route, 204, null) : chat(route)));
  await page.route(PROPOSALS, (route) => (route.request().method() === 'OPTIONS' ? reply(route, 204, null) : onCard(route)));
  await page.route(PROJECT, (route) => reply(route, 200, { id: uuid(901), name: 'Driver app', key: 'MOB', description: '', archived_at: null }));
  const ask = async (text) => {
    await page.fill('#ai-q', text);
    await page.keyboard.press('Enter');
  };
  const newCard = async (n) => {
    chat = (route) => reply(route, 200, answer([card(n)]));
    await ask(`Create a bug in MOB: ${LONG.trim()}`);
    const made = panel.locator('.ai-prop').last();
    await made.locator('button:has-text("Confirm")').waitFor();
    return made;
  };
  try {
    await open();
    await page.waitForSelector('#ai-drawer .ai-starters');
    await visit('ask panel, empty chat', 'ask-panel-default');

    let release;
    chat = async (route) => { await new Promise((r) => { release = r; }); await reply(route, 200, answer([])); };
    await ask('Why is this release blocked?');
    await panel.locator('.ai-think').waitFor();
    await visit('ask panel, thinking', 'ask-panel-thinking');
    release();
    await panel.locator('.ai-sources a').first().waitFor();
    await panel.locator('.ai-msg.bot .ai-inputs summary').click();
    await visit('ask panel, answer with sources', 'ask-panel-answer');

    const first = await newCard(11);
    await first.locator('.ai-inputs summary').click();
    await first.scrollIntoViewIfNeeded();
    await visit('proposal card, pending', 'proposal-card-default');
    await first.locator('button:has-text("Edit")').click();
    await first.getByLabel('Title').waitFor();
    await visit('proposal card, editing', 'proposal-card-editing');
    await first.locator('button:has-text("Cancel")').click();
    onCard = async (route) => {
      await new Promise((r) => { release = r; });
      await reply(route, 200, { proposal: { ...card(11, 'confirmed'), result_entity_type: 'bug', result_entity_id: uuid(1) }, result: { entity_type: 'bug', id: uuid(1), count: 1 } });
    };
    await first.locator('button:has-text("Confirm")').click();
    await panel.locator('.ai-prop[data-proposal="confirming"]').waitFor();
    await visit('proposal card, confirming', 'proposal-card-confirming');
    release();
    await panel.locator('.ai-prop[data-proposal="confirmed"]').waitFor();
    await panel.locator('.ai-prop[data-proposal="confirmed"]').scrollIntoViewIfNeeded();
    await visit('proposal card, confirmed', 'proposal-card-confirmed');

    let made = await newCard(12);
    onCard = (route) => reply(route, 204, null);
    await made.locator('button:has-text("Discard")').click();
    await panel.locator('.ai-prop[data-proposal="declined"]').waitFor();
    await visit('proposal card, declined', 'proposal-card-declined');
    made = await newCard(13);
    onCard = (route) => reply(route, 410, envelope('proposal_expired', 'This proposal expired after 15 minutes. Ask again to get a new one.'));
    await made.locator('button:has-text("Confirm")').click();
    await panel.locator('.ai-prop[data-proposal="expired"]').waitFor();
    await visit('proposal card, expired', 'proposal-card-expired');
    made = await newCard(14);
    onCard = (route) => (route.request().method() === 'GET' ? reply(route, 200, card(14, 'failed'))
      : reply(route, 409, envelope('invalid_transition', 'This bug cannot move to that status from where it is now.')));
    await made.locator('button:has-text("Confirm")').click();
    await panel.locator('.ai-prop[data-proposal="failed"]').waitFor();
    await visit('proposal card, failed', 'proposal-card-failed');

    chat = (route) => reply(route, 500, envelope('internal_error', 'The server could not answer.'));
    await ask('What failed in the last run?');
    await panel.locator('.banner.error').waitFor();
    await visit('ask panel, error', 'ask-panel-error');
    chat = (route) => reply(route, 429, envelope('ai_limit_reached', 'The daily limit is used up.', { reset_at: new Date(Date.now() + 6 * 3600_000).toISOString() }));
    await ask('What failed in the last run?');
    await panel.locator('.banner.warn:has-text("daily AI limit")').waitFor();
    await visit('ask panel, limit reached', 'ask-panel-limit');

    await open();
    chat = (route) => reply(route, 403, envelope('ai_disabled', 'AI is turned off for this workspace.'));
    await ask('Anything?');
    await panel.locator('.ai-off').waitFor();
    await visit('ask panel, AI off', 'ask-panel-off');

    const saved = { text: LONG.repeat(5).trim(), set_by: 'Amara Okafor', set_at: new Date().toISOString() };
    await page.route(INSTRUCTIONS, (route) => reply(route, 200, route.request().method() === 'GET' ? { workspace: saved, personal: saved } : saved));
    await page.click('#aip-t-instructions');
    await page.waitForSelector('#ins-workspace');
    await visit('ask panel, instructions', 'ask-panel-instructions');
    await panel.locator('button:has-text("Save your instruction")').click();
    await panel.locator('.ai-saved:has-text("Saved")').waitFor();
    await panel.locator('.ai-saved:has-text("Saved")').scrollIntoViewIfNeeded();
    await visit('ask panel, instruction saved', 'ask-panel-saved');

    await page.click('#aip-t-setup');
    await panel.locator('[data-box="change"]').waitFor();
    await visit('ask panel, setup', 'ask-panel-setup');
    await page.route(SETUP, (route) => reply(route, 200, { source: 'own_key', provider: 'openai_compatible', model: `model-${UNBROKEN}`, key_last4: 'a1b2', used_today: 200, daily_limit: 200, health: 'down', who_to_ask: ['Amara Okafor'] }));
    await open();
    await page.click('#aip-t-setup');
    await panel.locator('.ai-dots').waitFor();
    await visit('ask panel, setup with own key failing', 'ask-panel-setup-failing');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
  } finally {
    for (const url of [CHAT, PROPOSALS, PROJECT, SETUP, INSTRUCTIONS]) await page.unroute(url);
  }
}
