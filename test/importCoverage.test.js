const { test } = require('node:test');
const assert = require('node:assert/strict');
const { describeCoverage } = require('../services/tradeMeImport');

test('describeCoverage separates what the importer found from what it missed', () => {
  assert.deepEqual(describeCoverage({ title: 't', price: 10 }), {
    importedFields: ['title', 'price'],
    missingFields: ['description', 'category', 'sellerFeedback'],
  });
});
