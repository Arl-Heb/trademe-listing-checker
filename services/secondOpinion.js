const AiClient = require('@anthropic-ai/sdk');

// lets the model be swapped without a code change if that's ever needed
const MODEL = process.env.AI_MODEL || 'claude-haiku-4-5';

// this call happens inline in a request a real user is sitting on, so it shouldn't
// hang anywhere near the SDK's default 10 minute timeout. 15 seconds is generous
// for a handful of short, factual bullet points
const REQUEST_TIMEOUT_MS = 15000;

// keep it short and factual, this is a fallback for cases the free rules couldn't
// call confidently, not a general chatbot. no speculation beyond the listing text.
const SYSTEM_PROMPT = `You are reviewing a single Trade Me (a New Zealand online marketplace) listing for signs of counterfeit goods or a scam. Base your assessment only on the text given below, the title, description, price, category, and seller feedback if provided. Do not assume anything that isn't stated. Do not guess at the seller's intent beyond what the wording actually supports. Keep any notes short, specific, and tied to exact phrases or facts from the listing. If nothing in the text is concerning, say so plainly and set concern_level to "none".`;

// forcing the reply into this shape means we don't have to parse free text out
// of the response, and it keeps the model from padding out its answer
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    concern_level: { type: 'string', enum: ['none', 'low', 'medium', 'high'] },
    notes: { type: 'string' },
  },
  required: ['concern_level', 'notes'],
  additionalProperties: false,
};

function buildListingSummary(listing) {
  const lines = [
    `Title: ${listing.title || '(not given)'}`,
    `Description: ${listing.description || '(not given)'}`,
    `Price (NZD): ${listing.price ?? '(not given)'}`,
    `Category: ${listing.category || '(not given)'}`,
  ];

  const feedback = listing.sellerFeedback;
  if (feedback && typeof feedback === 'object' && !Array.isArray(feedback)) {
    lines.push(
      `Seller feedback: ${feedback.percentPositive ?? '?'}% positive, ${feedback.reviewCount ?? '?'} reviews, member since ${feedback.memberSince || '?'}`,
    );
  } else {
    lines.push('Seller feedback: (not given)');
  }

  return lines.join('\n');
}

// single source of truth for "is the fallback actually usable right now", used
// both to decide whether to attempt a call and to warn once at server startup
function isConfigured() {
  return Boolean(process.env.AI_API_KEY);
}

// only instantiate the client if there's actually a key configured, so a missing
// key fails fast and quietly instead of making a doomed network call every time
function getClient() {
  if (!isConfigured()) return null;
  return new AiClient({ apiKey: process.env.AI_API_KEY });
}

const CONCERN_LEVELS = new Set(['none', 'low', 'medium', 'high']);
// the notes end up on screen, keep a ceiling on them even though max_tokens
// already bounds the response
const MAX_NOTES_LENGTH = 2000;

// the schema should guarantee this shape, but a model response is still
// external input, so check it rather than trusting it. anything off returns null
// and is treated as a failed second opinion, never as "no concerns"
function parseOpinion(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  if (!CONCERN_LEVELS.has(parsed.concern_level)) return null;
  if (typeof parsed.notes !== 'string') return null;
  return { concernLevel: parsed.concern_level, notes: parsed.notes.trim().slice(0, MAX_NOTES_LENGTH) };
}

// always resolves, never throws. the status matters as much as the opinion: the
// UI needs to tell "the AI looked and found nothing" apart from "the AI never
// looked", otherwise an outage reads like a clean bill of health.
//   { status: 'used', concernLevel, notes }
//   { status: 'not-configured' }  no AI_API_KEY on the server
//   { status: 'failed' }          outage, timeout, bad key, or a malformed reply
async function getSecondOpinion(listing, { client = getClient() } = {}) {
  if (!client) return { status: 'not-configured' };

  try {
    const response = await client.messages.create(
      {
        model: MODEL,
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        output_config: { format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
        messages: [{ role: 'user', content: buildListingSummary(listing) }],
      },
      { timeout: REQUEST_TIMEOUT_MS },
    );

    const textBlock = response?.content?.find((block) => block.type === 'text');
    const opinion = textBlock ? parseOpinion(textBlock.text) : null;
    if (!opinion) {
      console.error('Second opinion response was not in the expected shape');
      return { status: 'failed' };
    }
    return { status: 'used', ...opinion };
  } catch (err) {
    // an outage, a bad key, or a timeout shouldn't take the whole check down,
    // the pattern rules already ran and can stand on their own
    console.error('Second opinion request failed:', err.message);
    return { status: 'failed' };
  }
}

module.exports = { getSecondOpinion, isConfigured, parseOpinion, buildListingSummary };
