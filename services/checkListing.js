const patterns = require('../rules/patterns');
const secondOpinion = require('./secondOpinion');
const { findMissingFields } = require('./validateListing');

// this is the one place that decides how risky a listing looks. it's kept out of
// the route handler on purpose, so the actual logic isn't tangled up with Express
// and stays reusable if anything other than the web route ever needs it, a CLI,
// a batch script, a test.
//
// `listing` is expected to have been through validateListing already.
// `deps.getSecondOpinion` exists so tests can swap the AI call out.
async function checkListing(listing, { getSecondOpinion = secondOpinion.getSecondOpinion } = {}) {
  const triggered = patterns.runChecks(listing);

  // a high severity hit from the free rules is already a confident result, no
  // point asking for a second opinion on it. anything less than that is where
  // the rules are guessing, which is exactly the case the fallback is there for
  const hasHighSeverity = triggered.some((result) => result.severity === 'high');
  const outcome = hasHighSeverity ? { status: 'skipped' } : await getSecondOpinion(listing);

  const opinion =
    outcome.status === 'used' ? { concernLevel: outcome.concernLevel, notes: outcome.notes } : null;

  return {
    riskLevel: patterns.computeRiskLevel(triggered, opinion?.concernLevel),
    triggered,
    // kept as the same { concernLevel, notes } | null shape as before
    secondOpinion: opinion,
    // 'used' | 'skipped' | 'not-configured' | 'failed'
    secondOpinionStatus: outcome.status,
    missingFields: findMissingFields(listing),
  };
}

module.exports = { checkListing };
