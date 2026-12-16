// browser tests for the frontend, run with `npm run test:e2e`. these use the
// Chromium that `npm install` downloads for the importer. set
// PLAYWRIGHT_CHROMIUM_PATH to use a different Chromium binary.
//
// /api/check is stubbed per test with page.route so every result state,
// including hostile content, can be rendered without an AI key or network
delete process.env.AI_API_KEY;

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { app } = require('../../server');

let server;
let base;
let browser;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  );
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
});

async function openChecker(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('dialog', (dialog) => {
    problems.push(`dialog: ${dialog.message()}`);
    dialog.dismiss();
  });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  return { page, context, problems };
}

function stubCheck(page, result, status = 200) {
  return page.route('**/api/check', (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(result) }),
  );
}

async function submit(page, title = 'Test listing') {
  await page.fill('#title', title);
  await page.click('#submit-button');
}

const XSS = '<img src=x onerror="window.__pwned=1">';

test('hostile listing and AI text renders as plain text, never as HTML', async () => {
  const { page, context, problems } = await openChecker();
  await stubCheck(page, {
    riskLevel: 'medium',
    triggered: [
      {
        id: 'templated-description',
        severity: 'medium',
        message: `description looks templated: leftover placeholder text ("[${XSS}]")`,
        evidence: [{ field: 'description', match: `[${XSS}]`, context: `Buy [${XSS}] now` }],
      },
      { id: `<script>window.__pwned=2</script>`, severity: 'high', message: XSS },
    ],
    secondOpinion: { concernLevel: 'medium', notes: `${XSS} notes` },
    secondOpinionStatus: 'used',
    missingFields: [],
  });
  await submit(page);
  await page.waitForSelector('#verdict-title');

  assert.equal(await page.locator('#report img, #report script').count(), 0);
  assert.equal(await page.evaluate(() => window.__pwned), undefined);
  assert.ok((await page.locator('.evidence mark').first().textContent()).includes('<img'));
  assert.ok((await page.locator('.opinion__notes').textContent()).includes('<img'));
  assert.deepEqual(problems, []);
  await context.close();
});

test('the real API renders a high-risk report with evidence and focuses the verdict', async () => {
  const { page, context, problems } = await openChecker();
  await page.fill('#title', 'Wireless earbuds – Generic');
  await page.fill('#description', 'Ships from overseas warehouse.');
  await page.click('#submit-button');
  await page.waitForSelector('#verdict-title');

  assert.match(await page.locator('.risk-badge').textContent(), /High risk/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'verdict-title');
  assert.match(await page.locator('.evidence mark').first().textContent(), /Generic/);
  assert.match(await page.locator('.opinion__state').textContent(), /Not requested/);
  assert.ok((await page.locator('.questions li').count()) > 0);
  await page.waitForFunction(() => /High risk/.test(document.getElementById('live-status').textContent));
  assert.deepEqual(problems, []);
  await context.close();
});

for (const [level, expected] of [
  ['high', /High risk/],
  ['medium', /Medium risk/],
  ['low', /Low risk/],
]) {
  test(`renders the ${level} risk state`, async () => {
    const { page, context } = await openChecker();
    const triggered = level === 'low' ? [] : [{ id: 'hedge-language', severity: level, message: 'x', evidence: [] }];
    await stubCheck(page, { riskLevel: level, triggered, secondOpinion: null, secondOpinionStatus: 'skipped', missingFields: [] });
    await submit(page);
    await page.waitForSelector('#verdict-title');
    assert.match(await page.locator('.risk-badge').textContent(), expected);
    assert.equal(await page.locator(`.verdict--${level}`).count(), 1);
    await context.close();
  });
}

test('a low result says it is not a verification and shows general checks only', async () => {
  const { page, context } = await openChecker();
  await stubCheck(page, { riskLevel: 'low', triggered: [], secondOpinion: null, secondOpinionStatus: 'not-configured', missingFields: ['price'] });
  await submit(page);
  await page.waitForSelector('#verdict-title');
  const text = await page.locator('#report').textContent();
  assert.match(text, /not a verification/);
  assert.match(text, /General checks before buying/);
  assert.match(text, /Not included in this check: price/);
  assert.equal(await page.locator('.questions').count(), 0);
  await context.close();
});

for (const [status, expected] of [
  ['not-configured', /Not available/],
  ['failed', /Couldn’t be completed/],
  ['skipped', /Not requested/],
]) {
  test(`an AI ${status} state is shown explicitly`, async () => {
    const { page, context } = await openChecker();
    await stubCheck(page, { riskLevel: 'low', triggered: [], secondOpinion: null, secondOpinionStatus: status, missingFields: [] });
    await submit(page);
    await page.waitForSelector('#verdict-title');
    assert.match(await page.locator('.opinion__state').textContent(), expected);
    assert.match(await page.locator('.opinion__body').textContent(), /pattern checks/);
    await context.close();
  });
}

test('an empty submission shows a field error and does not call the API', async () => {
  const { page, context } = await openChecker();
  let called = false;
  await page.route('**/api/check', (route) => {
    called = true;
    route.abort();
  });
  await page.click('#submit-button');
  assert.equal(await page.getAttribute('#title', 'aria-invalid'), 'true');
  assert.equal(await page.isVisible('#title-error'), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'title');
  assert.equal(called, false);
  await page.fill('#title', 'x');
  assert.equal(await page.getAttribute('#title', 'aria-invalid'), null);
  await context.close();
});

test('an out-of-range number is caught before submitting', async () => {
  const { page, context } = await openChecker();
  await page.fill('#title', 'x');
  await page.fill('#percentPositive', '140');
  await page.click('#submit-button');
  assert.match(await page.locator('#percentPositive-error').textContent(), /between 0 and 100/);
  await context.close();
});

test('server errors and rate limits show a recoverable message and keep the details', async () => {
  const { page, context } = await openChecker();
  await stubCheck(page, { error: 'boom' }, 500);
  await submit(page, 'Keep me');
  await page.waitForSelector('#form-alert:not([hidden])');
  assert.match(await page.locator('#form-alert').textContent(), /went wrong on our side/);
  assert.equal(await page.inputValue('#title'), 'Keep me');

  await page.unroute('**/api/check');
  await stubCheck(page, { error: 'slow down' }, 429);
  await page.click('#submit-button');
  await page.waitForFunction(() => /short time/.test(document.getElementById('form-alert').textContent));
  assert.equal(await page.isVisible('#report'), false);
  await context.close();
});

test('the importer marks imported fields and reports what it could not find', async () => {
  const { page, context } = await openChecker();
  await page.route('**/api/import', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        title: 'Imported title',
        price: 45,
        importedFields: ['title', 'price'],
        missingFields: ['description', 'category', 'sellerFeedback'],
      }),
    }),
  );
  await page.fill('#import-url', 'https://www.trademe.co.nz/a/marketplace/x/listing/1');
  await page.click('#import-button');
  await page.waitForFunction(() => /Imported 2 of 5/.test(document.getElementById('import-result').textContent));
  assert.equal(await page.evaluate(() => document.activeElement.id), 'import-result');
  assert.equal(await page.inputValue('#title'), 'Imported title');
  assert.equal(await page.locator('[data-source-tag="title"]').textContent(), 'Imported');
  assert.match(await page.locator('#import-result').textContent(), /Couldn’t find: description, category, seller information/);
  await page.fill('#title', 'Corrected');
  assert.equal(await page.locator('[data-source-tag="title"]').textContent(), 'Edited');
  await context.close();
});

test('an import error from the real server is shown in the import area', async () => {
  const { page, context } = await openChecker();
  await page.fill('#import-url', 'https://example.com/listing/1');
  await page.click('#import-button');
  await page.waitForFunction(() => /Import didn’t work/.test(document.getElementById('import-status').textContent));
  assert.equal(await page.getAttribute('#import-url', 'aria-invalid'), 'true');
  await context.close();
});

test('navigation reaches every page and the footer GitHub link is safe', async () => {
  const { page, context, problems } = await openChecker();
  for (const [label, path] of [
    ['Buying advice', '/advice'],
    ['Red flags', '/red-flags'],
    ['How it works', '/how-it-works'],
    ['About', '/about'],
  ]) {
    await page.click(`.site-nav a:text-is("${label}")`);
    await page.waitForURL(`**${path}`);
    assert.equal(await page.getAttribute(`.site-nav a[href="${path}"]`, 'aria-current'), 'page');
    assert.ok((await page.locator('h1').textContent()).length > 10);
  }
  const github = page.locator('.site-footer a[href="https://github.com/Arl-Heb/trademe-listing-checker"]');
  assert.equal(await github.getAttribute('target'), '_blank');
  assert.equal(await github.getAttribute('rel'), 'noopener noreferrer');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the mobile menu opens, closes with Escape and nothing overflows sideways', async () => {
  for (const width of [360, 768]) {
    const { page, context, problems } = await openChecker({ width, height: 800 });
    if (width < 880) {
      assert.equal(await page.isVisible('#site-nav'), false);
      await page.click('.nav-toggle');
      assert.equal(await page.isVisible('#site-nav'), true);
      await page.keyboard.press('Escape');
      assert.equal(await page.isVisible('#site-nav'), false);
      assert.equal(await page.getAttribute('.nav-toggle', 'aria-expanded'), 'false');
    }
    await submit(page, 'Generic earbuds');
    await page.waitForSelector('#verdict-title');
    for (const path of ['/', '/advice', '/red-flags', '/how-it-works', '/about']) {
      if (path !== '/') await page.goto(base + path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `${path} overflows by ${overflow}px at ${width}px`);
    }
    assert.deepEqual(problems, []);
    await context.close();
  }
});

test('keyboard users get a skip link and a visible focus ring', async () => {
  const { page, context } = await openChecker();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
  assert.equal(await page.isVisible('.skip-link'), true);
  await page.focus('#title');
  const shadow = await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow);
  assert.notEqual(shadow, 'none');
  await context.close();
});

test('form inputs all have accessible names', async () => {
  const { page, context } = await openChecker();
  const unnamed = await page.evaluate(() =>
    [...document.querySelectorAll('input, textarea, button')]
      .filter((element) => !element.labels?.length && !element.getAttribute('aria-label') && !element.textContent.trim())
      .map((element) => element.id || element.outerHTML),
  );
  assert.deepEqual(unnamed, []);
  await context.close();
});

test('malformed findings are skipped instead of breaking the report', async () => {
  const { page, context, problems } = await openChecker();
  await stubCheck(page, {
    riskLevel: 'medium',
    triggered: [null, 5, 'text', { id: 'hedge-language', severity: 'medium', message: 'ok', evidence: 'not a list' }],
    secondOpinion: { concernLevel: 'weird', notes: 42 },
    secondOpinionStatus: 'used',
    missingFields: 'price',
  });
  await submit(page);
  await page.waitForSelector('#verdict-title');
  assert.equal(await page.locator('.finding').count(), 1);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a very long unbroken string wraps instead of widening the page', async () => {
  const { page, context } = await openChecker({ width: 390, height: 800 });
  await stubCheck(page, {
    riskLevel: 'high',
    triggered: [{ id: 'templated-description', severity: 'high', message: 'x'.repeat(3000), evidence: [{ field: 'description', match: 'y'.repeat(500) }] }],
    secondOpinionStatus: 'skipped',
    missingFields: [],
  });
  await submit(page);
  await page.waitForSelector('#verdict-title');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
  await context.close();
});
