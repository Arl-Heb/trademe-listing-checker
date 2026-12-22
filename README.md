<p align="center">
<a href="#run-it-yourself"><picture><source media="(max-width: 768px)" srcset="./readme/m-scanner.svg"><img src="./readme/scanner.svg" width="100%" alt="Anything to declare? Listings ride a conveyor belt through a scanner and turn into green code. A kea in sunglasses keeps watch while the suspicious words light up red."></picture></a>
</p>

# Trade Me Listing Checker

Paste in a Trade Me listing and it points out the wording that should make you stop and ask before you buy. Everything on the belt went through the real rules.

**Press a listing** to see why it got pulled over.

<!-- results: written by scripts/readme.mjs -->
<details>
<summary><picture><img src="./readme/ask-generic.svg" height="62" align="middle" alt="Whey protein: generic"></picture></summary>
<br>

<picture><img src="./readme/generic.svg" width="640" alt="High risk: disclaimer wording. The kea says: Generic WHAT, exactly?"></picture>

A single word like "generic", "replica" or "compatible with" can technically disclose that an item isn't the branded product, while the photos and the rest of the listing suggest it is. If you complain later, the seller may point to that word.

**What it doesn't mean.** It doesn't prove the listing is misleading. Honest sellers use "compatible with" for genuine accessories, such as a charger made for a particular phone.

**What to ask the seller**

- Is this the original branded product, or an unbranded or compatible version?
- Are the photos of the actual item I would receive?

</details>

<details>
<summary><picture><img src="./readme/ask-new-seller.svg" height="62" align="middle" alt="Phone: 2 reviews"></picture></summary>
<br>

<picture><img src="./readme/new-seller.svg" width="640" alt="High risk: limited seller track record. The kea says: Nine days old? Cute."></picture>

A new account, or very few reviews on an expensive item, means there is little history to judge the seller by. That matters more as the price goes up.

**What it doesn't mean.** Every seller starts somewhere. A new seller can be completely genuine. There is simply less evidence either way.

**What to ask the seller**

- Can you share extra photos of the item, including any serial number or label?

</details>

<details>
<summary><picture><img src="./readme/ask-overseas.svg" height="62" align="middle" alt="Running shoes: overseas warehouse"></picture></summary>
<br>

<picture><img src="./readme/overseas.svg" width="640" alt="High risk: unclear sourcing. The kea says: Overseas WHERE?"></picture>

Phrases like "overseas warehouse" or "direct import" describe how an item travels without saying what it is or what condition it's in. On their own they're common, but with nothing else to go on you don't know what you're buying or when it will arrive.

**What it doesn't mean.** Importing isn't a problem in itself. Many legitimate sellers ship from overseas. It's the lack of detail around it that's worth checking.

**What to ask the seller**

- Where is the item right now, and where will it ship from?
- How long will delivery take to reach me?

</details>

<details>
<summary><picture><img src="./readme/ask-blank.svg" height="62" align="middle" alt="Men's watch: [insert item name]"></picture></summary>
<br>

<picture><img src="./readme/blank.svg" width="640" alt="High risk: templated description. The kea says: Ooh, a lovely blank."></picture>

Leftover placeholders, odd gaps where words were removed, or a description made entirely of stock phrases suggest the text wasn't written for this specific item. That makes it harder to know exactly what you're getting.

**What it doesn't mean.** Some sellers reuse descriptions across genuine listings. It tells you the description is thin, not that the item is fake.

**What to ask the seller**

- Can you confirm the exact brand and model number?
- Can you send a photo of the product label?

</details>

<details>
<summary><picture><img src="./readme/ask-nothing.svg" height="62" align="middle" alt="Nan's teapot: nothing flagged"></picture></summary>
<br>

<picture><img src="./readme/nothing.svg" width="640" alt="Nothing found, which is not the same as safe. The kea says: Still ask about that chip."></picture>

None of the patterns the checker looks for appeared in the details provided. That is not a verification: the checker can't see the photos, inspect the item or confirm who the seller is.

When the rules don't find anything serious, the listing also goes to an AI model for a second look. If that didn't run, the report says so.

</details>
<!-- end of results -->

## Why I made it

I bought a supplement online. The photos were the real brand, but the title said "Generic", and what turned up was some random powder. When I complained, the seller was covered, because that one word was technically in the title.

So this looks for the loopholes, not just the obvious scams: the small words that keep a seller technically honest while the rest of the listing says something else.

## What you get

A risk level, the exact words that caused it, what they might mean, what they don't prove, and questions to send the seller. It never says a listing is safe, only that nothing was found in what you entered.

![A high risk report, with each finding next to the listing text that triggered it](docs/screenshots/report.png)

Four rules run first, on your own computer and for free. If they don't find anything serious, the text goes to an AI model for a second look, and it's only allowed to point at things that are actually written there.

## Run it yourself

You need Node.js. There's no live version, on purpose: checks can use a paid AI key, so it only listens on your own computer.

```
npm install
cp .env.example .env
npm start
```

Then open `http://localhost:3000`. Put your own `AI_API_KEY` in `.env` if you want the second look. Without one, the rules still work and the report says the second look didn't run.

`npm install` also downloads a copy of Chromium for the link import, which is a few hundred MB.

<details>
<summary><b>Pasting a link instead of typing</b></summary>
<br>

Paste a Trade Me listing link and it fills in the form for you. You can still change every field before checking.

![The home page, with the box for pasting a link](docs/screenshots/home.png)

Trade Me's pages are built in the browser, so this opens the page in a real headless browser and reads it. That goes against Trade Me's `robots.txt`, which asks for listing pages not to be fetched automatically. I knew that and built it anyway for my own occasional use. If you want it for more than that, use Trade Me's official API. `LISTING_IMPORT=off` in `.env` turns it off.

It only opens `https://` listing pages on `trademe.co.nz`, it's rate limited, it runs two browsers at most, and it skips images, fonts and media. It was made for normal marketplace auctions. Buy Now, Motors, Property and Jobs pages are laid out differently and may not fill in properly.

</details>

<details>
<summary><b>Putting it online</b></summary>
<br>

I wouldn't, as it is. `/api/check` can cost money every time it's called. There's rate limiting, and the AI is skipped when the rules already found something serious, but that isn't enough by itself. You'd need to set `HOST`, put a spending cap on the AI account, and add some kind of login first.

</details>

<details>
<summary><b>How it's built</b></summary>
<br>

Node.js and Express, with plain HTML, CSS and JavaScript on the front. No framework and no build step. The AI key stays on the server. Listing text is always shown as text, never as HTML, because someone else wrote it.

| Where | What |
| --- | --- |
| `server.js` | pages, security headers, rate limits |
| `rules/patterns.js` | the four rules, and how to add one |
| `services/validateListing.js` | tidies up a listing before the rules see it |
| `services/checkListing.js` | runs the rules and decides the risk level |
| `services/secondOpinion.js` | the AI second look |
| `services/tradeMeImport.js` | reads a pasted link |
| `public/` | the pages, styles and scripts |
| `docs/notes.md` | design notes and what's next |

</details>

<details>
<summary><b>Tests</b></summary>
<br>

`npm test` runs 64 tests on the rules, the server and what happens when the AI fails. `npm run test:e2e` runs 20 more in a real browser, on phone and computer sizes. Neither needs an AI key. Set `PLAYWRIGHT_CHROMIUM_PATH` to use a Chromium you already have.

GitHub runs both on every pull request, plus `npm audit`. `CHECKLIST.md` is the list to go through before merging.

</details>

<details>
<summary><b>The scanner picture</b></summary>
<br>

`node scripts/readme.mjs` draws it. The listings go through `rules/patterns.js` while it's drawn, so if a rule changes and stops catching one, the script stops and says so. The fonts are VT323, DotGothic16 and Schibsted Grotesk, all under the SIL Open Font License (copies in `scripts/readme`).

</details>

This is my own project and has nothing to do with Trade Me.
