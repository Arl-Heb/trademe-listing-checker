// checkListing ties the rules and the second opinion together. the AI call is
// swapped for a stub so these run offline
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkListing } = require('../services/checkListing');

const stub = (result) => async () => result;
const clean = { title: 'Seiko 5 SNK809', description: 'Seiko 5 SNK809, 37mm, small scratch on bezel, box and papers.' };

test('a high severity finding skips the second opinion', async () => {
  let called = false;
  const result = await checkListing(
    { title: 'Generic earbuds', description: 'earbuds' },
    { getSecondOpinion: async () => { called = true; return { status: 'used', concernLevel: 'none', notes: '' }; } },
  );
  assert.equal(called, false);
  assert.equal(result.secondOpinionStatus, 'skipped');
  assert.equal(result.secondOpinion, null);
  assert.equal(result.riskLevel, 'high');
});

test('an unconfigured second opinion is reported, not hidden', async () => {
  const result = await checkListing(clean, { getSecondOpinion: stub({ status: 'not-configured' }) });
  assert.equal(result.riskLevel, 'low');
  assert.equal(result.secondOpinionStatus, 'not-configured');
  assert.equal(result.secondOpinion, null);
});

test('a failed second opinion is reported and does not change the level', async () => {
  const result = await checkListing(clean, { getSecondOpinion: stub({ status: 'failed' }) });
  assert.equal(result.secondOpinionStatus, 'failed');
  assert.equal(result.riskLevel, 'low');
});

test('a used second opinion keeps the original response shape', async () => {
  const result = await checkListing(clean, {
    getSecondOpinion: stub({ status: 'used', concernLevel: 'medium', notes: 'price is unusually low' }),
  });
  assert.deepEqual(result.secondOpinion, { concernLevel: 'medium', notes: 'price is unusually low' });
  assert.equal(result.secondOpinionStatus, 'used');
  assert.equal(result.riskLevel, 'medium');
});

test('reports which fields were missing from the check', async () => {
  const result = await checkListing(clean, { getSecondOpinion: stub({ status: 'not-configured' }) });
  assert.deepEqual(result.missingFields, ['price', 'category', 'sellerFeedback']);
});
