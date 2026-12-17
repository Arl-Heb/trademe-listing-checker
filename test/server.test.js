// HTTP-level tests against the real Express app on a random port. the AI key
// is removed first so no test can make a paid API call
delete process.env.AI_API_KEY;

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');

let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function post(path, body, raw = false) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw ? body : JSON.stringify(body),
  });
}

test('status reports capabilities without leaking configuration', async () => {
  const response = await fetch(`${base}/api/status`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { aiConfigured: false, importEnabled: true });
});

test('check returns a full result for a valid listing', async () => {
  const response = await post('/api/check', { title: 'Generic earbuds', description: 'earbuds', price: 20 });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.riskLevel, 'high');
  assert.equal(body.secondOpinionStatus, 'skipped');
  assert.ok(Array.isArray(body.triggered[0].evidence));
  assert.deepEqual(body.missingFields, ['category', 'sellerFeedback']);
});

test('check reports an unconfigured second opinion on a clean listing', async () => {
  const body = await (await post('/api/check', { title: 'Seiko 5 SNK809', description: 'Seiko 5, 37mm, box and papers' })).json();
  assert.equal(body.riskLevel, 'low');
  assert.equal(body.secondOpinionStatus, 'not-configured');
});

test('check rejects an empty listing instead of calling it low risk', async () => {
  const response = await post('/api/check', { title: '', description: '' });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.fields[0].field, 'title');
});

test('check rejects arrays, bad values and broken JSON', async () => {
  assert.equal((await post('/api/check', [1, 2])).status, 400);
  assert.equal((await post('/api/check', { title: 'a', price: -5 })).status, 400);
  const broken = await post('/api/check', '{"title":', true);
  assert.equal(broken.status, 400);
  assert.deepEqual(await broken.json(), { error: 'could not parse request body as JSON' });
});

test('check rejects oversized bodies', async () => {
  const response = await post('/api/check', { title: 'a', description: 'x'.repeat(30000) });
  assert.equal(response.status, 413);
});

test('import rejects invalid and off-site URLs with a 400 and never launches a browser', async () => {
  for (const url of ['', 'not a url', 'https://evil.com/a/marketplace/x/listing/1', 'http://www.trademe.co.nz/a/marketplace/x/listing/1']) {
    const response = await post('/api/import', { url });
    assert.equal(response.status, 400, url);
  }
  assert.equal((await post('/api/import', { url: `https://www.trademe.co.nz/${'a'.repeat(600)}` })).status, 400);
});

test('import can be switched off', async () => {
  process.env.LISTING_IMPORT = 'off';
  try {
    const response = await post('/api/import', { url: 'https://www.trademe.co.nz/a/marketplace/x/listing/1' });
    assert.equal(response.status, 404);
    assert.equal((await (await fetch(`${base}/api/status`)).json()).importEnabled, false);
  } finally {
    delete process.env.LISTING_IMPORT;
  }
});

test('responses carry security headers', async () => {
  const response = await fetch(`${base}/`);
  const csp = response.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /unsafe-inline/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-powered-by'), null);
});

const PAGES = ['/', '/advice', '/red-flags', '/how-it-works', '/about', '/privacy'];

test('every page is served and shares the same navigation and footer', async () => {
  for (const path of PAGES) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    for (const link of ['/advice', '/red-flags', '/how-it-works', '/about', '/#checker']) {
      assert.ok(html.includes(`href="${link}"`), `${path} links to ${link}`);
    }
    assert.ok(
      html.includes('href="https://github.com/Arl-Heb/trademe-listing-checker" target="_blank" rel="noopener noreferrer"'),
      `${path} has the GitHub link`,
    );
    assert.ok(html.includes('Not affiliated with Trade Me.'), `${path} has the disclaimer`);
    assert.ok(html.includes('href="/privacy"'), `${path} links to the privacy page`);
    assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/, `${path} loads no third-party fonts`);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${path} has exactly one h1`);
    assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=/i, `${path} has no inline styles or handlers (CSP)`);
  }
});

test('content pages only link to sections that exist', async () => {
  for (const path of PAGES) {
    const html = await (await fetch(base + path)).text();
    const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    for (const anchor of anchors) assert.ok(html.includes(`id="${anchor}"`), `${path} #${anchor}`);
  }
});

test('unknown pages get the designed 404, unknown API routes get JSON', async () => {
  const page = await fetch(`${base}/no-such-page`);
  assert.equal(page.status, 404);
  assert.match(await page.text(), /This page isn’t here/);
  const api = await fetch(`${base}/api/nope`);
  assert.equal(api.status, 404);
  assert.deepEqual(await api.json(), { error: 'not found' });
});
