# Trade Me Listing Checker

A small tool for NZ buyers to sanity-check a Trade Me listing before they bid or buy. Paste in the title, description, price, category, and (optionally) the seller's feedback stats, and it flags patterns commonly associated with counterfeit goods or scam listings.

It works in two stages. A free, local pattern-matching pass runs first and catches the obvious stuff: language that hedges around brand names ("compatible with", "inspired by", "generic"), vague sourcing ("overseas warehouse", "direct import" with no mention of condition or local stock), thin or templated descriptions, and seller feedback that doesn't match the price of the item (new account, low review count, high-value listing). If none of the pattern rules found anything high severity, the listing text is sent to an AI model with a narrow, factual prompt asking it to point out anything specific and grounded in the text, with no speculation beyond what's actually written.

The result is a report: a risk level (low / medium / high), each finding with the exact listing text that triggered it kept separate from what it might mean, whether the AI second opinion ran (and why not, if it didn't), and a checklist and seller questions based on what was found. A low result is always presented as "nothing found in what you entered", never as a verification.

Alongside the checker there are short guides: buying advice, common red flags, how the checker works, about, and a privacy page.

![Checker home page](docs/screenshots/home.png)

![A high risk report, with each finding next to the listing text that triggered it](docs/screenshots/report.png)

## Why

I bought a supplement online where the listing used real brand product photos but the title just said "Generic." It turned out to be a random knockoff powder, not the actual product. When I tried to dispute it, I found out the seller was covered because the word "Generic" was technically disclosed in the title, even though the photos were misleading. That's the loophole: sellers can use branded images to catch your eye, then bury a disclaimer word in the title so they're legally in the clear if you complain.

This tool exists to catch that kind of thing before you buy, not after. The point isn't just spotting scams, it's spotting the loopholes sellers use to stay technically honest while still being misleading, a single disclosed word protecting a seller even when the overall listing is designed to deceive. That's why the pattern rules weigh the gap between what's shown and what's said (branded photos next to a hedge-word title, a product name buried in the description that doesn't match the images, price far below what the real item usually costs), not just a keyword search for "scam."

Trade Me doesn't do this kind of check itself, and most of these tells are pattern-based enough that they don't need an LLM call at all. Keeping the pattern matching local and free, and only reaching for the AI model on ambiguous cases, keeps the tool cheap to run and fast for the common case.

## Stack

Node.js and Express on the backend, plain HTML, CSS and vanilla JS (ES modules, no build step) on the frontend, no framework. The AI API key lives in `.env` and is never touched by the frontend.

The server sends a strict Content Security Policy (no inline scripts or styles), and the frontend never uses `innerHTML` for anything that can contain listing or model text, since imported listings are written by someone else.

## Not intended for public deployment

This is a portfolio project, not a live service. It defaults to binding to `127.0.0.1`, so running it locally never exposes it to anything outside your own machine, on purpose. `/api/check` can trigger a paid AI API call, and an endpoint like that being reachable from the internet with no one watching it is how a demo project turns into a surprise bill.

There's rate limiting on that endpoint as a second layer of defense, and the AI call only fires when the free pattern rules haven't already found something conclusive, but neither of those is a substitute for just not exposing it. If you genuinely want to run this somewhere reachable, you'd need to set `HOST` to something other than `127.0.0.1` and think through rate limits, spending caps on the AI provider account, and probably some form of access control first.

## Running it locally

```
npm install
cp .env.example .env   # add your AI_API_KEY
npm start
```

Then open `http://localhost:3000`.

`npm install` also downloads a Chromium build for Playwright (used by the link import below), which is a few hundred MB and can take a minute the first time.

Run the tests with `npm test` (64 tests). That covers the pattern rules, request validation, the second opinion's failure handling, URL validation and the HTTP routes (security headers, pages, 404s), all offline.

`npm run test:e2e` runs 20 browser tests with Playwright against the real app: every result state, XSS payloads in findings and AI notes, form validation, import states, navigation, the mobile menu and horizontal overflow at phone and tablet widths. `/api/check` is stubbed per test so no AI key is needed. Set `PLAYWRIGHT_CHROMIUM_PATH` to use a Chromium other than the one `npm install` downloads.

GitHub Actions runs both, plus `npm audit`, on every pull request. Dependency versions are pinned, so updating one is a deliberate change to `package.json`. `CHECKLIST.md` is the list to go through before merging.

## Project layout

```
server.js                      Express app: routing, security headers, rate limiting, request logging
rules/patterns.js              the pattern-matching rules (with evidence), plus how to add a new one
services/validateListing.js    validates and normalises a listing before any rule sees it
services/checkListing.js       runs the rules, decides whether to ask for a second opinion, combines a risk level
services/secondOpinion.js      the AI model call itself, isolated so the model/prompt/schema live in one place
services/tradeMeImport.js      fetches and reads a pasted listing link, see the note below
public/*.html                  checker, buying advice, red flags, how it works, about, privacy, 404
public/css/style.css           the whole design system
public/js/checker.js           import, form, validation and submit
public/js/report.js            builds the assessment report (text nodes only, never innerHTML)
public/js/content.js           plain-English wording for each rule, risk level and AI state
test/                          unit and HTTP tests (npm test), browser tests in test/e2e (npm run test:e2e)
docs/notes.md                  notes on the redesign and what is planned next
```

`services/checkListing.js` is deliberately the only place that knows how a risk level gets decided. The route handler in `server.js` just validates the request and calls it, so the same logic could be reused from a CLI or a test without dragging Express along with it.

## Importing from a listing link

You can paste a Trade Me listing URL instead of typing everything in by hand, it fills in the form for you, and every field stays editable afterwards so you can fix anything before checking.

Worth being upfront about how this works: Trade Me's listing pages are a fully client rendered Angular app, there's nothing usable in the raw HTML, so this launches a real headless browser server-side, loads the page, and reads the DOM once it's rendered. That also means it's genuinely against Trade Me's `robots.txt`, which explicitly disallows automated fetching of listing pages. I looked into this, weighed a couple of alternatives that wouldn't touch their servers at all (pasting the listing text yourself, a bookmarklet that reads the page in your own browser), and decided to build this version anyway, knowingly, not by accident. If you're forking this for something more than personal, occasional use, that tradeoff is worth reconsidering.

Because of that, the UI labels the importer as experimental and links to its limits, and it can be switched off entirely with `LISTING_IMPORT=off` in `.env`, in which case the page only offers manual entry. The compliant long-term option is Trade Me's official API, which needs a registered application.

Practically, it only ever fetches `trademe.co.nz` listing URLs (`https://` only, `/a/marketplace/.../listing/<id>` paths only, nothing else, nowhere else), it's rate limited far tighter than the regular check endpoint since spinning up a browser per request is expensive, it runs at most two browsers at once, it skips downloading images, fonts and media, and it was built and tested against marketplace auction listings specifically. Buy Now listings, and other categories like Motors, Property, or Jobs, use different page markup and may not extract as cleanly.

## Design

A marketplace look that should feel familiar to Trade Me buyers without copying Trade Me: a light-grey page, white listing-style cards, a deep blue hero with a big link bar, a confident blue for anything clickable, and yellow only as a highlighter. Red, amber and green are reserved for risk levels, so a button never reads as a verdict. Schibsted Grotesk throughout (SIL OFL), served from `public/fonts` so nothing loads from a third party. Trade Me itself uses a custom font (Story Sans) that isn't available to use. More in `docs/notes.md`.

## Status

End to end and working: import or manual entry, pattern rules and the AI fallback, an assessment report with evidence and next steps, and supporting guide pages. All 84 tests pass.

The last big round of work was a redesign of the whole front end. Along with the new look it fixed a few real problems: listing text in findings could be run as HTML (an imported description with an `<img onerror>` in it would have executed), an empty form came back as "low risk", and the AI being down looked the same as a clean result. Details and planned next steps are in `docs/notes.md`.
