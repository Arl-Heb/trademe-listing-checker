// request validation for /api/check. the main job is refusing an empty listing
// (which would otherwise come back as a reassuring "low risk") and giving a
// specific reason for any out-of-range value
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateListing, findMissingFields } = require('../services/validateListing');

test('rejects non-object bodies', () => {
  for (const body of [null, undefined, 'text', 42, ['a']]) {
    assert.ok(validateListing(body).errors, `expected errors for ${JSON.stringify(body)}`);
  }
});

test('rejects a listing with no title and no description', () => {
  const { errors } = validateListing({ title: '   ', description: '', price: 20 });
  assert.equal(errors[0].field, 'title');
});

test('accepts a description without a title', () => {
  const { listing, errors } = validateListing({ description: 'Seiko 5 watch, 37mm' });
  assert.equal(errors, undefined);
  assert.equal(listing.title, '');
});

test('trims text and normalises numeric strings', () => {
  const { listing } = validateListing({
    title: '  Watch  ',
    price: '129.50',
    sellerFeedback: { percentPositive: '99.5', reviewCount: '12', memberSince: '2020-01-02' },
  });
  assert.equal(listing.title, 'Watch');
  assert.equal(listing.price, 129.5);
  assert.deepEqual(listing.sellerFeedback, { percentPositive: 99.5, reviewCount: 12, memberSince: '2020-01-02' });
});

test('rejects over-length text fields', () => {
  const { errors } = validateListing({ title: 'x'.repeat(201) });
  assert.equal(errors[0].field, 'title');
  assert.match(errors[0].message, /200/);
});

test('rejects non-string text fields', () => {
  const { errors } = validateListing({ title: 12345, description: ['a'] });
  assert.deepEqual(
    errors.map((error) => error.field),
    ['title', 'description'],
  );
});

test('rejects out-of-range and malformed numbers', () => {
  const cases = [
    [{ title: 'a', price: -1 }, 'price'],
    [{ title: 'a', price: 'free' }, 'price'],
    [{ title: 'a', price: Infinity }, 'price'],
    [{ title: 'a', sellerFeedback: { percentPositive: 101 } }, 'percentPositive'],
    [{ title: 'a', sellerFeedback: { reviewCount: 2.5 } }, 'reviewCount'],
    [{ title: 'a', sellerFeedback: { reviewCount: -3 } }, 'reviewCount'],
  ];
  for (const [body, field] of cases) {
    const { errors } = validateListing(body);
    assert.ok(errors, `expected errors for ${JSON.stringify(body)}`);
    assert.equal(errors[0].field, field);
  }
});

test('rejects malformed and future membership dates', () => {
  assert.equal(validateListing({ title: 'a', sellerFeedback: { memberSince: 'last year' } }).errors[0].field, 'memberSince');
  assert.equal(validateListing({ title: 'a', sellerFeedback: { memberSince: { nested: 1 } } }).errors[0].field, 'memberSince');
  const nextYear = `${new Date().getFullYear() + 1}-01-01`;
  assert.match(validateListing({ title: 'a', sellerFeedback: { memberSince: nextYear } }).errors[0].message, /future/);
});

test('rejects a seller feedback value that is not an object', () => {
  assert.equal(validateListing({ title: 'a', sellerFeedback: 'great' }).errors[0].field, 'sellerFeedback');
});

test('drops an all-blank seller feedback object', () => {
  const { listing } = validateListing({ title: 'a', sellerFeedback: { percentPositive: '', reviewCount: null } });
  assert.equal(listing.sellerFeedback, undefined);
});

test('findMissingFields lists what the check did not have', () => {
  assert.deepEqual(findMissingFields({ title: 'a', description: '' }), ['description', 'price', 'category', 'sellerFeedback']);
  assert.deepEqual(
    findMissingFields({ title: 'a', description: 'b', price: 1, category: 'c', sellerFeedback: { reviewCount: 1 } }),
    [],
  );
});
