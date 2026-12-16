// the AI second opinion must never throw, and must report *why* it didn't
// produce an opinion, so the UI can't present an outage as a clean result
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSecondOpinion, parseOpinion } = require('../services/secondOpinion');

function fakeClient(respond) {
  return { messages: { create: async () => respond() } };
}

const listing = { title: 'Watch', description: 'A watch' };

test('parseOpinion accepts a well-formed response', () => {
  assert.deepEqual(parseOpinion('{"concern_level":"medium","notes":" a note "}'), {
    concernLevel: 'medium',
    notes: 'a note',
  });
});

test('parseOpinion rejects malformed responses', () => {
  for (const text of ['not json', '{}', 'null', '{"concern_level":"extreme","notes":"x"}', '{"concern_level":"low","notes":5}']) {
    assert.equal(parseOpinion(text), null, text);
  }
});

test('parseOpinion caps very long notes', () => {
  const parsed = parseOpinion(JSON.stringify({ concern_level: 'low', notes: 'x'.repeat(5000) }));
  assert.equal(parsed.notes.length, 2000);
});

test('reports not-configured when there is no client', async () => {
  const saved = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    assert.deepEqual(await getSecondOpinion(listing), { status: 'not-configured' });
  } finally {
    if (saved !== undefined) process.env.AI_API_KEY = saved;
  }
});

test('reports used with the parsed opinion on success', async () => {
  const client = fakeClient(() => ({ content: [{ type: 'text', text: '{"concern_level":"low","notes":"fine"}' }] }));
  assert.deepEqual(await getSecondOpinion(listing, { client }), { status: 'used', concernLevel: 'low', notes: 'fine' });
});

test('reports failed when the request throws', async () => {
  const client = fakeClient(() => {
    throw new Error('timeout');
  });
  assert.deepEqual(await getSecondOpinion(listing, { client }), { status: 'failed' });
});

test('reports failed on a malformed or empty response', async () => {
  for (const response of [{ content: [] }, { content: [{ type: 'text', text: 'oops' }] }, {}, null]) {
    const client = fakeClient(() => response);
    assert.deepEqual(await getSecondOpinion(listing, { client }), { status: 'failed' });
  }
});
