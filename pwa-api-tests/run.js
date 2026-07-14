'use strict';

const GATEWAY   = process.env.GATEWAY_URL || 'http://api-gateway-api:3000';
const EMAIL     = 'e2e@bigd.local';
const PASSWORD  = 'E2eTest1234!';
const DOMAIN_ID = 'e2e00000-0000-0000-0000-000000000003';

// Minimal 1×1 PNG (same fixture as pwa_panel e2e tests)
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVQI12P4z8BQDwADhQGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const log  = (step, msg) => console.log(`[${step}] ${msg}`);
const fail = (step, msg) => { console.error(`[${step}] FAIL: ${msg}`); process.exit(1); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timeout = ms => AbortSignal.timeout(ms);

const run = async () => {
  // ── 1. Login (with startup retry — gateway may not be fully ready) ────────
  log('login', `POST ${GATEWAY}/api/auth/sign-in`);
  let loginRes;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      loginRes = await fetch(`${GATEWAY}/api/auth/sign-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
        signal: timeout(10_000),
      });
    } catch (err) {
      if (attempt === 10) fail('login', `gateway unreachable after 10 attempts: ${err.message}`);
      log('login', `attempt ${attempt} failed (${err.message}), retrying in 3s...`);
      await sleep(3_000);
      continue;
    }
    if (loginRes.status === 503) {
      if (attempt === 10) fail('login', `HTTP 503 after 10 attempts: ${await loginRes.text()}`);
      log('login', `attempt ${attempt} got 503 (upstream booting), retrying in 3s...`);
      await sleep(3_000);
      continue;
    }
    break;
  }
  if (!loginRes.ok) fail('login', `HTTP ${loginRes.status}: ${await loginRes.text()}`);
  const { accessToken } = await loginRes.json();
  log('login', 'OK — got accessToken');

  const authHeaders = { Authorization: `Bearer ${accessToken}` };

  // ── 2. Create PWA ─────────────────────────────────────────────────────────
  log('create', `POST ${GATEWAY}/api/pwa-apps-manager/app`);

  // Build a fresh FormData per attempt: a multipart body is a one-shot stream,
  // so reusing the same FormData across retries can send a consumed/empty body.
  const buildForm = () => {
    const imgBlob = new Blob([PNG_1X1], { type: 'image/png' });
    const form = new FormData();
    form.append('icon',              imgBlob,      'icon.png');
    form.append('gallery',           imgBlob,      'gallery.png');
    form.append('domainId',          DOMAIN_ID);
    form.append('lang',              'en');
    form.append('destinationUrl',    'https://dest.example.com');
    form.append('productUrl',        'https://product.example.com');
    form.append('name',              'API Flow Test App');
    form.append('description',       'Backend integration test');
    form.append('author',            'CI');
    form.append('rating',            '4.8');
    form.append('adsText',           'Contains ads');
    form.append('category',          'Games');
    form.append('categorySubtitle',  'Casino');
    form.append('reviewsCount',      '1000');
    form.append('reviewsCountLabel', 'reviews');
    form.append('appSize',           '12');
    form.append('appSizeLabel',      'MB');
    form.append('installCount',      '500000');
    form.append('installCountLabel', '+');
    form.append('ageLimit',          '18');
    form.append('ageLimitLabel',     '+');
    form.append('verified', 'false');
    form.append('status', 'draft');
    form.append('comments',  JSON.stringify([{ author: 'Test', text: 'Great app', rating: 5, order: 0 }]));
    form.append('tags',      JSON.stringify([{ text: 'casino' }]));
    form.append('events',    JSON.stringify(['first-open', 'reg', 'dep']));
    form.append('geos',      JSON.stringify([]));
    return form;
  };

  // Retry while pwa-manager is still settling on cold start. Two transient
  // shapes, both resolve once it boots cleanly:
  //   • 503 — gateway up before pwa-manager's gRPC server is listening
  //   • 400 "Internal server error" — gateway's mapping of a gRPC UNKNOWN,
  //     thrown when a request races pwa-manager mid-restart (auth interceptor
  //     not yet initialised). A real validation 400 has a specific message +
  //     "error":"Bad Request", so it is NOT retried.
  let createRes, createBody;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      createRes = await fetch(`${GATEWAY}/api/pwa-apps-manager/app`, {
        method: 'POST',
        headers: authHeaders,
        body: buildForm(),
        signal: timeout(15_000),
      });
    } catch (err) {
      if (attempt === 10) fail('create', `unreachable after 10 attempts: ${err.message}`);
      log('create', `attempt ${attempt} failed (${err.message}), retrying in 3s...`);
      await sleep(3_000);
      continue;
    }
    createBody = await createRes.text();
    const transient =
      createRes.status === 503 ||
      (createRes.status === 400 && createBody.includes('Internal server error'));
    if (transient) {
      if (attempt === 10) fail('create', `HTTP ${createRes.status} after 10 attempts: ${createBody}`);
      log('create', `attempt ${attempt} got ${createRes.status} (upstream settling), retrying in 3s...`);
      await sleep(3_000);
      continue;
    }
    break;
  }
  if (!createRes.ok) fail('create', `HTTP ${createRes.status}: ${createBody}`);
  const created = JSON.parse(createBody);
  const pwaId = created.id;
  if (!pwaId) fail('create', `no id in response: ${JSON.stringify(created)}`);
  log('create', `OK — pwaId=${pwaId}`);

  // ── 3. Confirm the app is created & queryable ─────────────────────────────
  // `status` is no longer part of the PWA response DTO; the domain-bind saga
  // runs async, so we just verify the app persisted and is listable.
  log('poll', 'confirming the app appears in the list (timeout 30s)');
  const TIMEOUT  = 30_000;
  const INTERVAL = 1_000;
  const deadline = Date.now() + TIMEOUT;
  let found = false;

  while (Date.now() < deadline) {
    await sleep(INTERVAL);
    const pollRes = await fetch(`${GATEWAY}/api/pwa-apps-manager/apps`, {
      headers: authHeaders,
      signal: timeout(10_000),
    });
    if (pollRes.ok) {
      const data = await pollRes.json();
      if ((data.items || []).some(p => p.id === pwaId)) {
        found = true;
        log('poll', 'app is listable');
        break;
      }
    } else {
      log('poll', `WARNING: poll returned HTTP ${pollRes.status}`);
    }
  }

  // ── 4. Cleanup (always, before potential fail) ────────────────────────────
  log('cleanup', `DELETE pwaId=${pwaId}`);
  const deleteRes = await fetch(`${GATEWAY}/api/pwa-apps-manager/app/${pwaId}`, {
    method: 'DELETE',
    headers: authHeaders,
    signal: timeout(10_000),
  });
  if (!deleteRes.ok) log('cleanup', `WARNING: DELETE returned HTTP ${deleteRes.status}`);
  else log('cleanup', 'OK');

  // ── 5. Assert ─────────────────────────────────────────────────────────────
  if (!found) {
    fail('poll', 'timeout — created app never appeared in the list');
  }

  log('poll', 'OK — app created and queryable');
  console.log('\n✓ API flow test PASSED');
  process.exit(0);
};

run().catch(err => {
  console.error('[fatal]', err);
  process.exit(1);
});
