# Listing Checker overhaul: audit, design and roadmap

This document records what the redesign found, what it changed and why, and
what's recommended next. It separates confirmed findings (checked in the code
or by running it) from recommendations.

## 1. Audit of the original app

### What it did well (kept)

- Clean separation: rules in `rules/patterns.js`, the decision in
  `services/checkListing.js`, the AI call isolated in `services/secondOpinion.js`.
- Rules are pure functions, defensive about input types, with bounded regexes.
- AI is a fallback, not the engine. It only runs when no rule is high severity,
  with a narrow prompt, a JSON schema and a 15 second timeout.
- Importer has a strict URL allowlist, an https-only rule, a redirect check and
  closes the browser in `finally`.
- Localhost-only binding by default, rate limits on both endpoints, 20 KB body
  limit, error details kept out of responses.
- 22 unit tests, all passing before any change.

### Confirmed problems

| # | Finding | Severity | Fixed |
|---|---------|----------|-------|
| 1 | **Stored XSS via imported listings.** `script.js` rendered `finding.message` and the AI `notes` with `innerHTML`. The templated-description rule quotes up to 60 characters of the listing inside `[...]`, so a Trade Me description containing `[<img src=x onerror=...>]` would run script in the buyer's page after import. AI notes can also echo listing text. | High | Yes: all rendering uses text nodes, plus a strict CSP with no inline script. Browser test injects payloads into every field. |
| 2 | **Empty submissions returned "low risk".** The form had `novalidate` and nothing checked that a title or description existed, so an empty check came back looking like reassurance. | High (product) | Yes: client and server validation. |
| 3 | **AI unavailable looked like a clean result.** `secondOpinion` was `null` for "not configured", "failed" and "not needed", and the UI showed nothing in all three cases. | Medium | Yes: `secondOpinionStatus` is returned and always shown. |
| 4 | **Dependency vulnerabilities.** `npm audit` reported 5 (1 critical, 3 high) in transitive dependencies of Express and compression. | Medium | Yes: `npm audit fix`, lockfile only, 0 remaining. |
| 5 | No security headers (CSP, nosniff, frame protection), `X-Powered-By` exposed. | Medium | Yes. |
| 6 | No server-side type or range validation beyond the body size limit. Out-of-range values were silently ignored. | Medium | Yes: `services/validateListing.js`, per-field 400 errors. |
| 7 | Body-parser errors were logged with `console.error(err)`, which includes the raw request body (listing text). | Low | Yes: only the error type is logged for those. |
| 8 | Importer had no global concurrency cap (only per-IP), and downloaded images, fonts and media it never uses. | Low | Yes: max 2 concurrent browsers, those resources blocked. |
| 9 | Invalid import URLs returned 422, not 400. Rule IDs were shown to users ("Hedge Language"). | Low | Yes. |
| 10 | README said the AI runs "if the pattern rules come back inconclusive"; it actually runs whenever nothing is high severity, including when nothing was found. | Docs | Yes. |

### Noted, deliberately not changed

- **`percentPositive` is collected but no rule uses it.** Adding a rule would
  change results, which is out of scope for a UI overhaul. See roadmap.
- **Rule thresholds and severities** are unchanged. The only rule change is
  additive: each result now carries `evidence` (and vague sourcing carries
  `missing`), so the UI can show the listing's own words. `message` and
  `severity` are identical, and all original tests pass unmodified.
- **`uncaughtException` handler keeps the process alive** after an unknown
  error. Acceptable for a local tool; a supervised deployment should exit and
  restart instead.
- **Rate limits are in memory**, so they only hold for a single process. Fine
  for the intended local use.

### The importer and Trade Me's robots.txt

The importer renders listing pages in a headless browser, which Trade Me's
robots.txt disallows. The README already documented this as a knowing choice.
This overhaul does not expand it. Instead:

- The UI labels it **Experimental**, explains the robots.txt position next to
  the field, and links to the limits on How it works.
- `LISTING_IMPORT=off` disables the endpoint and hides the import UI.
- It is lighter on Trade Me (no images, fonts or media) and capped at two
  concurrent browsers.
- It reports exactly which fields it found, and never implies it captured
  photos.

**Recommendation:** move to Trade Me's official API
(developer.trademe.co.nz, "Retrieve the details of a single listing"), which
needs a registered application and OAuth consumer keys. A browser-side
bookmarklet that reads the page the user already has open is the other
compliant option, with no server fetch at all. Either should replace the
headless importer before this runs anywhere but locally.

## 2. Design direction

### Problems with the original design

- A 760px single column made the product feel like a form, not a tool.
- Dark navy with coral read as a developer demo; low contrast between card
  layers made hierarchy rely on borders.
- Import and manual entry were two unrelated boxes divided by "or fill it in
  yourself".
- Results were a badge plus a list of messages with rule IDs, with no
  separation between what was observed and what it might mean.

### New identity

A marketplace look that feels familiar to Trade Me buyers without copying
Trade Me's logo or trade dress: a cool light-grey page, white listing-style
cards, a confident blue for anything clickable, a deep blue hero with a big
link bar (like a marketplace search bar), and a warm yellow used only as a
highlighter. Every page keeps the "not affiliated with Trade Me" line.

| Token | Value | Use |
|-------|-------|-----|
| Page | `#f3f5f7` | page background |
| Surface | `#ffffff` | header, footer, panels, cards |
| Sunken | `#eef1f4` | secondary blocks |
| Ink / Ink 2 / Ink 3 | `#15191e` / `#3d4651` / `#5b6571` | text (all ≥ 5:1 on the page colour) |
| Marketplace blue | `#0067b1` | links, primary buttons, focus ring (5.9:1 on white) |
| Hero blue | `#0a4a82` | hero band and call-to-action band |
| Yellow | `#ffb238` / `#ffe3a3` | wordmark, hero rule, evidence highlighting only |
| High | `#b3261e` on `#fdeeed` | high risk only |
| Medium | `#8a4a00` on `#fff4e0` | medium risk only |
| Low | `#1b6e3f` on `#e8f5ed` | low risk only |
| Control line | `#8a94a1` | input borders (3.1:1, meets WCAG 1.4.11) |

**Type.** One family, Figtree: a friendly geometric sans in the same spirit
as marketplace UIs, extra-bold for headings, with tabular figures for prices
and counts.

**Spacing and layout.** 4px base scale (4 to 128). 1160px container. Home
opens with the hero link bar, then the details form beside a sticky
"what it looks for / can't do" aside, then the report in two columns
(findings plus a sticky next-steps column). Guides use a sticky table of
contents beside a 720px reading column. Everything collapses to one column
below 1024px with the aside content moved below, not hidden.

**Components.** Buttons are 48px high (56px in the link bar), 8px radius,
primary solid blue, secondary outlined, quiet text-only. Inputs are 48px with
a $ affix for price and a live character count on the description. Tags mark
"Optional", "Experimental", "Imported" and "Edited". Cards are used for
interactive or grouped content only.

### Main flow

The hero's link bar is the obvious first action, with "Or enter the details
yourself" right under it. A successful import scrolls to the details panel and
reports "Imported 3 of 5 details. Couldn't find: …" there, always noting that
photos aren't imported. The panel has two numbered steps: about the item, and
seller information (optional, with an explanation that leaving it blank
doesn't count against the listing). Imported values are tagged "Imported" and
switch to "Edited" when changed.

### Results

1. **Verdict** in the risk colour: level, a plain-English headline and
   summary, then facts (checks raised, AI status, details provided) and a
   standing caveat that this isn't a verification. No numerical score: there
   is no defensible methodology for one.
2. **Coverage note** listing fields that weren't provided, explicitly not
   treated as warning signs.
3. **Findings**, each with severity, a readable name, the specific message,
   "Observed in the listing" (field plus the listing's own words with the
   trigger highlighted), "Why it can matter", an expandable "What this does
   and doesn't mean", and a next step.
4. **AI second opinion**, visually distinct (dashed, "Supplementary"), always
   present with one of four states: completed, not requested, not available,
   couldn't be completed.
5. **Next steps column**: a checklist generated from the findings (general
   checks only when nothing was found), questions to ask the seller, and a
   copy-summary button that labels the text as an automated assessment.

### Motion and accessibility

Results rise in over 420ms in sequence; transitions are 150ms; everything is
disabled under `prefers-reduced-motion`. Skip link, one `h1` per page,
labelled fields with `aria-describedby` hints and errors, `aria-invalid`,
focus moved to the verdict heading after a check, a polite live region
announcing the result, visible focus rings, 44px+ touch targets on mobile.

## 3. Architecture decisions

- **No framework.** The app is five static pages and one interactive form.
  Vanilla ES modules (no build step) are enough, and keep the CSP strict.
  React or Next.js would add a build pipeline and dependencies without solving
  a real problem here.
- **No new runtime dependencies.** Security headers are set by a few lines of
  middleware rather than adding helmet. Tests use Node's runner and the
  Playwright already installed for the importer.
- **Static pages with duplicated header and footer** rather than client-side
  includes, so pages work without JS and stay crawlable. A server test checks
  every page has the same nav, footer and GitHub link.
- **API changes are additive.** `/api/check` still returns `riskLevel`,
  `triggered` and `secondOpinion` in the same shape, plus
  `secondOpinionStatus`, `missingFields` and per-finding `evidence`.

## 4. Feature evaluation

| Feature | User benefit | Complexity | Risk | Priority | Release |
|---------|--------------|------------|------|----------|---------|
| Evidence shown separately from interpretation | High: users can judge for themselves | Low | Low | P0 | **This overhaul** |
| Expandable "what this does and doesn't mean" | High: reduces false alarm | Low | Low | P0 | **This overhaul** |
| Questions to ask the seller, from findings | High: turns a warning into an action | Low | Low | P0 | **This overhaul** |
| Buyer checklist, from findings, not saved | Medium | Low | Low (no storage) | P1 | **This overhaul** |
| Copy summary, labelled as automated | Medium | Low | Low (title and findings only) | P1 | **This overhaul** |
| Guides (advice, red flags, how it works, about) | Medium: credibility, reason to return | Medium | Low (sources linked, no legal claims) | P1 | **This overhaul** |
| Official Trade Me API importer | High: compliant import | Medium (OAuth app registration) | Low | P1 | Next |
| Rule using `percentPositive` | Medium | Low | Medium: changes results, needs thresholds and tests | P2 | Next, as a separate change |
| Listing comparison (two listings side by side) | Medium | Medium | Medium: easy to imply price proves something | P2 | Later |
| Category-specific checks (electronics, cosmetics…) | Medium | High | High without evidence and test data | P3 | Later, only with real examples |
| Saved checklist progress (localStorage) | Low | Low | Low, but needs a clear storage notice | P3 | Later if asked for |
| Photo analysis | High in theory | High | High: false confidence, cost | — | Not recommended now |

## 5. Verification

- `npm test`: 64 unit and HTTP tests (pattern regression, evidence,
  validation, second opinion success/failure/malformed, risk combination,
  routes, headers, pages, anchors, 404s).
- `npm run test:e2e`: 18 browser tests (XSS rendering, all risk and AI
  states, validation, server and rate-limit errors, import states, navigation
  and footer link, mobile menu, no horizontal overflow at 360 and 768px, skip
  link, focus ring, accessible names).
- Manual browser review at 1440, 768 and 390px. No console errors.
- Contrast checked for every text and control colour pair above.
