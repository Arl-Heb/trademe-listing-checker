// validates and normalises a listing coming in from /api/check before any rule
// sees it. the rules already tolerate junk (they treat anything odd as blank),
// so this isn't about keeping them from crashing, it's about two things the
// rules can't do on their own:
//
//   1. refusing an empty submission, which would otherwise come back as "low
//      risk" and read like reassurance about a listing nobody actually described
//   2. giving the person a specific, per-field reason when a value is out of
//      range, instead of quietly ignoring it
//
// limits match the maxlength attributes on the form so the two never disagree.

const LIMITS = {
  title: 200,
  description: 5000,
  category: 100,
};

// a sanity ceiling, not a business rule. stops "1e308" style values from being
// treated as a real price
const MAX_PRICE = 10_000_000;
const MAX_REVIEW_COUNT = 10_000_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isBlank(value) {
  return value === undefined || value === null || value === '';
}

function readText(body, field, errors) {
  const value = body[field];
  if (isBlank(value)) return '';
  if (typeof value !== 'string') {
    errors.push({ field, message: 'must be text' });
    return '';
  }
  const trimmed = value.trim();
  if (trimmed.length > LIMITS[field]) {
    errors.push({ field, message: `must be ${LIMITS[field]} characters or fewer` });
  }
  return trimmed;
}

// accepts a number or a numeric string (older clients and curl users send
// strings), anything else is an error rather than a silent blank
function readNumber(value, field, errors, { min, max, integer = false }) {
  if (isBlank(value)) return undefined;
  const num = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    errors.push({ field, message: 'must be a number' });
    return undefined;
  }
  if (num < min || num > max) {
    errors.push({ field, message: `must be between ${min} and ${max}` });
    return undefined;
  }
  if (integer && !Number.isInteger(num)) {
    errors.push({ field, message: 'must be a whole number' });
    return undefined;
  }
  return num;
}

function readDate(value, field, errors) {
  if (isBlank(value)) return undefined;
  if (typeof value !== 'string' || !ISO_DATE.test(value) || Number.isNaN(new Date(value).getTime())) {
    errors.push({ field, message: 'must be a date in YYYY-MM-DD format' });
    return undefined;
  }
  if (new Date(value).getTime() > Date.now()) {
    errors.push({ field, message: 'cannot be in the future' });
    return undefined;
  }
  return value;
}

function validateListing(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: [{ field: null, message: 'listing must be a JSON object' }] };
  }

  const errors = [];
  const listing = {
    title: readText(body, 'title', errors),
    description: readText(body, 'description', errors),
  };

  const category = readText(body, 'category', errors);
  if (category) listing.category = category;

  const price = readNumber(body.price, 'price', errors, { min: 0, max: MAX_PRICE });
  if (price !== undefined) listing.price = price;

  const feedback = body.sellerFeedback;
  if (!isBlank(feedback)) {
    if (typeof feedback !== 'object' || Array.isArray(feedback)) {
      errors.push({ field: 'sellerFeedback', message: 'must be an object' });
    } else {
      const normalised = {
        percentPositive: readNumber(feedback.percentPositive, 'percentPositive', errors, { min: 0, max: 100 }),
        reviewCount: readNumber(feedback.reviewCount, 'reviewCount', errors, {
          min: 0,
          max: MAX_REVIEW_COUNT,
          integer: true,
        }),
        memberSince: readDate(feedback.memberSince, 'memberSince', errors),
      };
      // only keep the object if something in it survived, an all-blank feedback
      // object means the same thing as no feedback at all
      if (Object.values(normalised).some((value) => value !== undefined)) {
        listing.sellerFeedback = normalised;
      }
    }
  }

  if (!listing.title && !listing.description && errors.length === 0) {
    errors.push({ field: 'title', message: 'add at least a listing title or description to check' });
  }

  return errors.length > 0 ? { errors } : { listing };
}

// lists the things the analysis didn't have to work with. these are reported to
// the person as gaps in coverage, never as evidence against the listing
function findMissingFields(listing) {
  const missing = [];
  if (!listing.title) missing.push('title');
  if (!listing.description) missing.push('description');
  if (listing.price === undefined) missing.push('price');
  if (!listing.category) missing.push('category');
  if (!listing.sellerFeedback) missing.push('sellerFeedback');
  return missing;
}

module.exports = { validateListing, findMissingFields, LIMITS };
