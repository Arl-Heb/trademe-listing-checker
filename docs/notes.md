# Redesign notes

Notes from the redesign, mostly so I remember why things are the way they are.

## Fixed along the way

- **XSS through imported listings.** Findings and AI notes used to go through
  `innerHTML`. The templated-description rule quotes listing text, so a
  description with `[<img src=x onerror=...>]` would have run after an import.
  Everything is rendered with text nodes now, and there's a strict CSP on top.
- **Empty form came back as "low risk".** Now rejected on both sides.
- **AI being down looked like a pass.** `/api/check` returns
  `secondOpinionStatus` (`used`, `skipped`, `not-configured`, `failed`) and the
  report always shows it.
- `npm audit fix` cleared 5 transitive vulns (1 critical).
- Parse errors no longer log the request body (which is listing text).

## Things deliberately left alone

- Rule thresholds and severities. Rules only gained an `evidence` field.
- `percentPositive` is collected but no rule uses it yet.
- Rate limits are in memory, fine while this only runs locally.

## The importer

It still renders the page in a headless browser, which Trade Me's robots.txt
disallows. It's labelled experimental in the UI, skips images/fonts/media,
runs at most two browsers, and `LISTING_IMPORT=off` turns it off. The proper
fix is Trade Me's official API (needs a registered app), or a bookmarklet that
reads the page in your own browser.

## Design

Marketplace feel without copying Trade Me: light grey page, white cards,
blue (`#0067b1`) for links and most buttons, gold (`#ffb238`) for the header rule and the main call to action.
Red/amber/green are only ever risk levels. Schibsted Grotesk, self-hosted. Trade Me's own font (Story Sans by Klim) is custom, so this is the closest free grotesk.

No risk score on purpose. There's no honest way to turn four keyword rules
into a percentage.

## Maybe later

- Swap the importer for the official API
- A rule for low positive feedback (separate change, it'll move results)
- Compare two listings side by side
- Category-specific rules, but only with real examples to test against
