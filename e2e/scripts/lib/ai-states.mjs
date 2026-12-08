// The states of the AI home (SCR-25) and Settings, AI (SCR-39), reached in a signed in page of an Org Admin. The AI endpoints are
// answered by the browser (page.route), so every state is the same on every run and no data is changed. Used by check-app-layout.mjs,
// check-app-axe.mjs and capture-ai-home-parity.mjs: `visit(name, slug, popup)` is called once per state.
const LONG = 'Offline queue shows a stale count after the sync of a very long running delivery route. ';
const UNBROKEN = `carrierreference${'x'.repeat(90)}`;
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

const health = (status) => ({
  status, provider: status === 'unknown' ? null : 'anthropic', detail_code: status === 'failing' ? 'http_401' : status === 'degraded' ? 'timeout' : null,
  fix: status === 'failing' ? 'The key was refused. Replace it in Settings, AI, then press Test connection.' : status === 'degraded' ? 'The provider did not answer in time or was busy. Nothing needs to change unless this continues.' : null,
  last_call_at: ago(1), last_test_at: ago(2),
});

const home = (over = {}) => ({
  range: '7d', ai_enabled: true,
  by_feature: [['bug_writer', 112, 80], ['explain_log', 14, 6], ['triage', 40, 31], ['duplicates', 23, 3], ['test_cases', 9, 7], ['release_summary', 2, 1], ['ask', 57, 0]]
    .map(([feature, calls, accepted]) => ({ feature, calls, accepted, edited: 2, discarded: 1 })),
  waiting: [
    { proposal_id: uuid(1), kind: 'create_bug', title: `Create bug: ${LONG.trim()} ${UNBROKEN}`, entity_type: 'project', entity_ref: 'WEB', confidence: 'medium', expires_at: new Date(Date.now() + 9 * 60_000).toISOString() },
    { proposal_id: uuid(2), kind: 'add_comment', title: 'Add a comment to WEB-12', entity_type: 'bug', entity_ref: 'WEB-12', confidence: 'high', expires_at: new Date(Date.now() + 12 * 60_000).toISOString() },
  ],
  acceptance_rate: 83, est_minutes_saved: 665, estimate_note: 'An estimate, not a measurement.',
  minutes_per_feature: [['bug_writer', 5], ['triage', 2], ['duplicates', 3], ['test_cases', 10], ['release_summary', 15], ['explain_log', 5], ['report', 20]].map(([feature, minutes]) => ({ feature, minutes })),
  usage: { used_today: 37, daily_limit: 500 }, health: health('failing'), ...over,
});

const FEATURES = ['bug_writer', 'explain_log', 'triage', 'duplicates', 'test_cases', 'release_summary', 'ask', 'report'];
const SETTINGS = { ai_enabled: true, ai_daily_limit: 500, tone: 'neutral', output_language: 'English', features: FEATURES.map((feature, i) => ({ feature, enabled: i !== 7, daily_limit: i === 0 ? 100 : null })) };
const NO_KEY = { mode: 'default', provider: null, model: null, base_url: null, key_last4: null, last_test_at: null, last_test_status: null, health: 'unknown' };
const OWN = { mode: 'own_key', provider: 'openai_compatible', model: `my-very-long-model-name-${'m'.repeat(40)}`, base_url: `https://llm.example.test/${'v1'.repeat(40)}`, key_last4: 'f4k3', last_test_at: ago(3), last_test_status: 'ok', health: 'ok' };
const DATA_SENT = FEATURES.map((feature) => ({ feature, sent_to_model: feature !== 'duplicates' && feature !== 'report', fields: feature === 'duplicates' || feature === 'report' ? [] : ['The notes you typed', 'Names of the project\'s components', 'Workspace instruction, when one is set'] }));
const LOG = {
  items: [['ok', 1, null], ['fallback', 3, 'http_503'], ['error', 2, 'http_401']].map(([status, attempts, reason], i) => ({
    id: uuid(10 + i), user_id: uuid(20 + i), user_name: i === 0 ? `Averyveryverylongunbrokenname ${'word'.repeat(20)}` : 'Sam Lee', feature: 'bug_writer', provider: 'gemini', model: 'gemini-flash-latest-preview',
    status, input_tokens: 900, output_tokens: 200, latency_ms: 1800, outcome: null, attempts, fallback_reason: reason, source: i === 2 ? 'own_key' : 'default', created_at: ago(i + 1) })),
  page: 1, page_size: 10, total: 3, health: health('failing'),
};

function reply(route, status, body) {
  const origin = route.request().headers().origin ?? '*';
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'authorization, content-type, x-request-id', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  return route.fulfill({ status, headers, contentType: 'application/json', body: body === null ? '' : JSON.stringify(body) });
}
const FAILED = { error: { code: 'internal_error', message: 'Something went wrong on our side.', details: {} } };

export async function aiStates(page, base, visit) {
  const state = {};
  const reset = () => Object.assign(state, { home: home(), homeStatus: 200, provider: NO_KEY, health: health('unknown'), settingsStatus: 200, test: 'ok', slow: 0 });
  reset();
  const routes = [
    [/\/ai\/home(\?.*)?$/, async (r) => { if (state.slow) await new Promise((x) => setTimeout(x, state.slow)); return reply(r, state.homeStatus, state.homeStatus === 200 ? state.home : FAILED); }],
    [/\/ai\/settings$/, async (r) => { if (state.slow) await new Promise((x) => setTimeout(x, state.slow)); return reply(r, state.settingsStatus, state.settingsStatus === 200 ? SETTINGS : FAILED); }],
    [/\/ai\/provider\/test$/, async (r) => {
      if (state.test === 'slow') await new Promise((x) => setTimeout(x, 3000));
      return state.test === 'fail' ? reply(r, 422, { error: { code: 'provider_test_failed', message: 'The test failed.', details: { reason: 'http_401' } } }) : reply(r, 200, { ok: true, reason: null });
    }],
    [/\/ai\/provider$/, (r) => reply(r, 200, state.provider)],
    [/\/ai\/health$/, (r) => reply(r, 200, state.health)],
    [/\/ai\/data-sent$/, (r) => reply(r, 200, DATA_SENT)],
    [/\/ai\/usage(\?.*)?$/, (r) => reply(r, 200, LOG)],
  ];
  const handlers = routes.map(([url, handle]) => [url, (route) => (route.request().method() === 'OPTIONS' ? reply(route, 204, null) : handle(route))]);
  for (const [url, handle] of handlers) await page.route(url, handle);

  const open = async (path, ready) => {
    await page.goto(`${base}${path}`);
    await page.waitForSelector(ready);
    await page.waitForLoadState('networkidle');
  };

  await open('/o/lumen/ai', '.ai-hero');
  await visit('ai home', 'ai-home-default');
  state.home = home({ by_feature: [], waiting: [], acceptance_rate: null, est_minutes_saved: 0, health: health('unknown') });
  await open('/o/lumen/ai', 'text=No AI use yet');
  await visit('ai home: empty', 'ai-home-empty');
  state.home = home({ ai_enabled: false });
  await open('/o/lumen/ai', 'text=AI is switched off');
  await visit('ai home: AI off', 'ai-home-off');
  state.homeStatus = 500;
  await open('/o/lumen/ai', '.state-box.error');
  await visit('ai home: error', 'ai-home-error');
  reset();
  state.slow = 4000;
  await page.goto(`${base}/o/lumen/ai`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("AI home")');
  await page.waitForSelector('.sk');
  await visit('ai home: loading', 'ai-home-loading');
  await page.waitForSelector('.ai-hero');
  reset();

  await open('/o/lumen/settings/ai', '[data-panel="features"]');
  await visit('settings ai', 'settings-ai-default');
  await page.getByRole('radio', { name: /Bring your own key/ }).check();
  await page.waitForSelector('#sai-key');
  await visit('settings ai: key form', 'settings-ai-key-form');
  await page.selectOption('#sai-prov', 'openai_compatible');
  await page.getByRole('button', { name: 'Save key' }).click();
  await page.waitForSelector('#sai-base-e');
  await visit('settings ai: compatible form with errors', 'settings-ai-key-compat');

  state.provider = OWN;
  state.health = health('failing');
  await open('/o/lumen/settings/ai', 'button:has-text("Test connection")');
  await visit('settings ai: key saved, health failing', 'settings-ai-key-saved');
  state.test = 'slow';
  await page.getByRole('button', { name: 'Test connection' }).click();
  await page.waitForSelector('text=Testing the connection');
  await visit('settings ai: testing', 'settings-ai-testing');
  await page.waitForSelector('text=The connection works');
  await visit('settings ai: test ok', 'settings-ai-test-ok');
  state.test = 'fail';
  await page.getByRole('button', { name: 'Test connection' }).click();
  await page.waitForSelector('text=The test failed: http_401');
  await visit('settings ai: test failed', 'settings-ai-test-failed');
  await page.getByRole('button', { name: 'Delete key' }).click();
  await page.waitForSelector('[role=dialog]');
  await visit('settings ai: delete key dialog', 'settings-ai-delete', '[role=dialog]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role=dialog]', { state: 'detached' });

  reset();
  state.settingsStatus = 500;
  await open('/o/lumen/settings/ai', '.state-box.error');
  await visit('settings ai: error', 'settings-ai-error');
  reset();
  state.slow = 4000;
  await page.goto(`${base}/o/lumen/settings/ai`, { waitUntil: 'commit' });
  await page.waitForSelector('h1:has-text("Settings")');
  await page.waitForSelector('.sk');
  await visit('settings ai: loading', 'settings-ai-loading');
  await page.waitForSelector('[data-panel="features"]');
  reset();

  for (const [url, handle] of handlers) await page.unroute(url, handle);
}
