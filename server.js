require('dotenv').config({ quiet: true });
const express = require('express');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const path = require('path');
const { checkListing } = require('./services/checkListing');
const { validateListing } = require('./services/validateListing');
const { importListing } = require('./services/tradeMeImport');
const secondOpinion = require('./services/secondOpinion');

// a genuinely unexpected error (not an Express route rejection, something
// truly uncaught, a timer callback, an event handler) would otherwise crash
// the whole process and take every other in-flight request down with it.
// log it and keep running instead, one bad request shouldn't kill the server
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});

const app = express();
const port = process.env.PORT || 3000;

// this is a portfolio project, not a live service, so it binds to localhost only
// unless someone deliberately opts into exposing it. that keeps a paid API call
// from ever being reachable by anyone but you without a conscious decision to change it
const host = process.env.HOST || '127.0.0.1';

// the link importer renders Trade Me pages in a headless browser, which their
// robots.txt disallows (see the README). it stays available for local use, but
// can be switched off entirely with LISTING_IMPORT=off, and the UI hides it when it is
function isImportEnabled() {
  return (process.env.LISTING_IMPORT || 'on').toLowerCase() !== 'off';
}

// Express advertises itself in every response by default, nothing needs that
app.disable('x-powered-by');

// a strict content security policy is the second line of defence behind the
// frontend never using innerHTML for listing text: even if something did slip
// through, inline scripts and event handlers simply won't run. the only third
// party origins are Google Fonts
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// gzip the HTML/CSS/JS and JSON responses, cheap to add and shrinks what actually
// goes over the wire, mostly noticeable on a slow connection
app.use(compression());

// a listing is never going to be more than a few KB of text, so cap the body well
// below that to make large-payload requests cheap to reject
app.use(express.json({ limit: '20kb' }));

// an hour of caching means a repeat visit doesn't even need the conditional GET
// round trip for the CSS/JS, cheap since none of this changes between deploys
// of the same running process
// `extensions` lets the content pages live at /advice, /red-flags etc. without
// a router for each one
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', extensions: ['html'] }));

// nothing fancy, just enough visibility to see what's hitting the server and how
// long it took, which matters once a route is calling out to an external API
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
});

// bounds how often any one IP can trigger a check, which matters because a check
// can end up calling a paid AI API. generous enough for someone testing a
// handful of listings, tight enough that a spam loop doesn't run up a bill.
// this counter lives in memory, so it only works as intended while this runs as
// a single process, if this ever ran as multiple instances behind a load balancer
// each one would count separately and the effective limit would multiply
const checkLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too many checks from this address, try again later' },
});

// lets the page tell people up front whether the AI second opinion and the
// link importer are available, rather than finding out after submitting.
// exposes two booleans and nothing else, never the key or the model
app.get('/api/status', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ aiConfigured: secondOpinion.isConfigured(), importEnabled: isImportEnabled() });
});

app.post('/api/check', checkLimiter, async (req, res) => {
  // req.body can be anything a client sends, validateListing rejects anything
  // that isn't a plain object with sensible values before a rule ever sees it
  const { listing, errors } = validateListing(req.body);
  if (errors) {
    return res.status(400).json({ error: errors[0].field ? `${errors[0].field} ${errors[0].message}` : errors[0].message, fields: errors });
  }

  const result = await checkListing(listing);
  res.json(result);
});

// each import launches a real headless browser, which is far more expensive than
// a normal request, so this gets a much tighter limit than /api/check
const importLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too many imports from this address, try again later' },
});

// a URL can't be anywhere near this long, rejecting early keeps a giant string
// away from the URL parser
const MAX_URL_LENGTH = 500;

const IMPORT_ERROR_STATUS = {
  'invalid-url': 400,
  busy: 503,
  redirected: 422,
  'fetch-failed': 422,
};

app.post('/api/import', (req, res, next) => {
  if (!isImportEnabled()) {
    return res.status(404).json({ error: 'listing import is turned off on this server' });
  }
  next();
}, importLimiter, async (req, res) => {
  const url = req.body?.url;

  if (typeof url !== 'string' || !url.trim()) {
    return res.status(400).json({ error: 'a listing url is required' });
  }
  if (url.length > MAX_URL_LENGTH) {
    return res.status(400).json({ error: 'that does not look like a valid URL' });
  }

  const result = await importListing(url.trim());

  if (result.error) {
    return res.status(IMPORT_ERROR_STATUS[result.code] || 422).json({ error: result.error, code: result.code });
  }

  res.json(result);
});

// unknown API routes get JSON, unknown pages get the designed 404 page
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'not found' });
});

app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// keep error details out of the response and log them server-side instead.
// entity.too.large and entity.parse.failed come from express.json() rejecting a
// bad request body, anything else reaching here is an actual bug, not the
// client's fault, so it gets a 500 rather than being lumped in as a 400
app.use((err, req, res, next) => {
  // body-parser errors carry the raw request body on them, which is listing
  // text, so those only log their type. everything else logs in full
  if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') {
    console.error(`Rejected request body: ${err.type}`);
  } else {
    console.error(err);
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'listing is too large' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'could not parse request body as JSON' });
  }
  res.status(500).json({ error: 'something went wrong processing that request' });
});

// only listen when run directly, so tests can require the app and start it on
// a random port of their own
if (require.main === module) {
  app.listen(port, host, () => {
    console.log(`Trade Me Listing Checker running on http://${host}:${port}`);
    if (!secondOpinion.isConfigured()) {
      console.warn('AI_API_KEY is not set, the second opinion fallback will be skipped on every check');
    }
  });
}

module.exports = { app };
