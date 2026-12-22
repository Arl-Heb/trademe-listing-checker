// Draws the listing scanner at the top of the README, and writes the results under it.
// Run with: node scripts/readme.mjs
// Every listing on the belt goes through the real rules in rules/patterns.js, and whatever they flag is what
// lights up red. The wording of the results is the app's own, from public/js/content.js.
// GitHub doesn't run scripts in a README, so it's all CSS animation inside pictures.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import patterns from '../rules/patterns.js';
import { n, esc, box, shape, line, at, PHOTOS, photo, inGreen, kea } from './readme/drawings.mjs';

const { FINDINGS, RISK_COPY } = await import(`data:text/javascript;base64,${readFileSync('public/js/content.js').toString('base64')}`);
mkdirSync('readme', { recursive: true });
const file = name => readFileSync(`scripts/readme/${name}`);
const SCANS = JSON.parse(file('scans.json'));   // each photo as 18 rows of 32 letters, 1 dark to 4 bright
const font = (name, src, more = '') => `@font-face{font-family:'${name}';${more}src:url(data:font/woff2;base64,${file(src).toString('base64')}) format('woff2')}`;
const TERMINAL = `${font('VT323', 'vt323.woff2')}text{font-family:'VT323',Menlo,Consolas,monospace;white-space:pre}`;
const RAIN = `${font('DotGothic16', 'dotgothic16.woff2')}.rain text{font-family:'DotGothic16','VT323',monospace}`;
const CARD = `${font('Schibsted Grotesk', 'schibsted-grotesk.woff2', 'font-weight:400 900;')}.card text{font-family:'Schibsted Grotesk',Arial,sans-serif;font-weight:500}.card .bold{font-weight:800}`;
const wide = (words, size) => words.length * size * 0.4;   // every VT323 letter is 0.4 wide

const G = { night: '#020604', dark: '#02180c', dim: '#0b5c33', mid: '#1fae60', bright: '#3dff8f', pale: '#b6ffd2', white: '#d8ffe6', red: '#ff3b4e' };
const text = (x, y, words, size, fill, more = '') => `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" fill="${fill}" ${more}>${esc(words)}</text>`;
const MIDDLE = 'text-anchor="middle"';
// a glow without a blur filter, which would be slow over the rain
const glowing = (x, y, words, size) => text(x, y, words, size, G.bright, `${MIDDLE} opacity=".14" stroke="${G.bright}" stroke-width="16" stroke-linejoin="round"`)
  + text(x, y, words, size, G.bright, `${MIDDLE} opacity=".28" stroke="${G.bright}" stroke-width="7" stroke-linejoin="round"`) + text(x, y, words, size, G.white, MIDDLE);

// ─── Listings on the belt ─────────────────────────────────────────────────────
// `lines` is how the words are split up on the card
const daysAgo = days => new Date(Date.now() - (days + 0.1) * 864e5).toISOString();
const LISTINGS = [
  { slug: 'generic', photo: 'tub', title: 'Whey protein 2kg (generic)', description: 'Scoop included', price: 39,
    lines: [['Whey protein', '2kg (generic)'], ['Scoop included']], finds: 'hedge-language', found: '"generic" in the title', says: 'Generic WHAT, exactly?' },
  { slug: 'style-of', photo: 'bag', title: 'Handbag, style of Paris', description: 'Fits a pie', price: 85,
    lines: [['Handbag,', 'style of Paris'], ['Fits a pie']], finds: 'hedge-language', found: '"style of" in the title', says: 'So... not from Paris.' },
  { slug: 'new-seller', photo: 'phone', title: 'Phone, big screen', description: '', price: 900, sellerFeedback: { reviewCount: 2, memberSince: daysAgo(9) },
    lines: [['Phone,', 'big screen'], ['2 reviews', 'joined 9 days ago']], finds: 'seller-feedback', found: '2 reviews on a $900 item', says: 'Nine days old? Cute.' },
  { slug: 'overseas', photo: 'shoe', title: 'Running shoes, all sizes', description: 'Ships from overseas warehouse', price: 60,
    lines: [['Running shoes,', 'all sizes'], ['Ships from overseas', 'warehouse']], finds: 'vague-sourcing', found: '"overseas warehouse"', says: 'Overseas WHERE?' },
  { slug: 'blank', photo: 'watch', title: "Men's watch", description: 'A lovely [insert item name]', price: 120,
    lines: [["Men's watch"], ['A lovely', '[insert item name]']], finds: 'templated-description', found: '"[insert item name]"', says: 'Ooh, a lovely blank.' },
  { slug: 'nothing', photo: 'pot', title: "Nan's teapot", description: 'Chip on the lid. Pick up Timaru', price: 12,
    lines: [["Nan's teapot"], ['Chip on the lid', 'Pick up Timaru']], finds: null, found: "in the words. it can't see the photos.", says: 'Still ask about that chip.' },
];

for (const listing of LISTINGS) {
  const results = patterns.runChecks(listing);
  if ((results[0]?.id ?? null) !== listing.finds || results.length > 1) throw new Error(`${listing.title}: expected ${listing.finds}, the rules found ${results.map(r => r.id).join(', ') || 'nothing'}`);
  listing.level = patterns.computeRiskLevel(results);
  listing.red = results.flatMap(r => r.evidence.map(e => e.match.toLowerCase()));
  listing.lines = [...listing.lines, [`$${listing.price}`]];
}

// Cuts a line of the card into plain and flagged bits. A flagged phrase can run over two lines
function flagged(listing, words) {
  const low = words.toLowerCase();
  const marks = new Uint8Array(words.length);
  const mark = (from, length) => marks.fill(1, from, from + length);
  for (const phrase of listing.red) {
    if (low.includes(phrase)) mark(low.indexOf(phrase), phrase.length);
    const both = listing.lines[1].join(' ').toLowerCase();
    const start = both.indexOf(phrase);
    const here = both.indexOf(low);
    if (start >= 0 && here >= 0 && listing.lines[1].includes(words)) for (let i = 0; i < words.length; i++) if (here + i >= start && here + i < start + phrase.length) marks[i] = 1;
  }
  const bits = [];
  for (let i = 0; i < words.length; i++) {
    if (bits.length && bits.at(-1).red === !!marks[i]) bits.at(-1).words += words[i];
    else bits.push({ words: words[i], red: !!marks[i], from: i });
  }
  return bits.filter(b => b.red);
}

// Cards are 210 by 292 and stand on 0,0
const TOP = -292;
const layout = listing => {
  let y = TOP + 176;
  const [title, small, [price]] = listing.lines;
  return [...title.map(words => { y += 24; return { words, y: y - 24, size: 29, card: 22, bold: true, fill: '#1d2430' }; }),
    ...small.map(words => { y += 21; return { words, y: y - 21, size: 23, card: 17, fill: '#5b6472' }; }),
    { words: price, y: -11, size: 31, card: 24, bold: true, fill: '#0067b1' }];
};
const card = listing => `<g class="card">${box(-105, TOP, 210, 292, '#fff', 'rx="7"')}${at(-95, TOP + 10, photo(PHOTOS[listing.photo]))}${layout(listing).map(l =>
  text(-94, l.y, l.words, l.card, l.fill, l.bold ? 'class="bold"' : '')).join('')}</g>`;

// The photo made out of the words the rules look for
const LETTERS = 'GENERIC0REPLICA1UNBRANDED7STYLEOF3DROPSHIP9';
const random = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function scan(name) {
  const groups = {};
  const add = (group, x, y, letter) => { ((groups[group] ??= {})[y] ??= []).push([x, letter]); };
  SCANS[name].forEach((row, r) => [...row].forEach((level, c) => {
    if (level === '.') return;
    const x = n(3 + c * 5.94);
    const y = n(7.5 + r * 7.78);
    const pick = k => LETTERS[Math.floor(random(c + r * 32, k) * LETTERS.length)];
    if (random(c, r) < 0.14) { add('flick a', x, y, pick(2)); add('flick b', x, y, pick(3)); } else add(`l${level}`, x, y, pick(1));
  }));
  return `<g opacity=".8">${inGreen(PHOTOS[name])}</g><g font-size="11" text-anchor="middle">${Object.entries(groups).map(([group, rows]) =>
    `<g class="${group}">${Object.entries(rows).map(([y, all]) => `<text x="${all.map(a => a[0]).join(' ')}" y="${y}">${all.map(a => a[1]).join('')}</text>`).join('')}</g>`).join('')}</g>`;
}
const SCAN_CSS = '.l1{fill:#17a552}.l2{fill:#2fe07c}.l3{fill:#7dffb0}.l4{fill:#f0fff5}.flick{fill:#a8ffcb;animation:flick .9s steps(1) infinite}.b{opacity:0;animation-delay:-.45s}@keyframes flick{0%{opacity:1}50%{opacity:0}}';
const redWords = (listing, l, x) => flagged(listing, l.words).map(b => box(x + wide(l.words.slice(0, b.from), l.size) - 3, l.y - l.size * 0.68, wide(b.words, l.size) + 6, l.size * 0.86, G.red)
  + text(x + wide(l.words.slice(0, b.from), l.size), l.y, b.words, l.size, '#fff')).join('');
const code = listing => box(-105, TOP, 210, 292, G.dark, `rx="7" fill-opacity=".92" stroke="${G.mid}" stroke-width="1.5"`) + at(-95, TOP + 10, scan(listing.photo))
  + layout(listing).map(l => text(-94, l.y, l.words, l.size, '#7dffb0')).join('');

// ─── Rain ─────────────────────────────────────────────────────────────────────
// The letters stay put and are painted white. Green bands with a dark tail move down over them a letter at a time,
// multiplied on top, so each column lights up from its white tip and fades out behind it.
const KANA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789';
const FALLING = ['GENERIC', 'REPLICA', 'STYLEOF', 'SIMILARTO', 'UNBRANDED', 'INSPIREDBY', 'DROPSHIP'];
function rain(w, h) {
  const cell = 20;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const word = Array.from({ length: cols }, (_, c) => (random(c, 30) < 0.32 ? FALLING[Math.floor(random(c, 31) * FALLING.length)] : null));
  const letter = (c, r) => word[c]?.[r % (word[c].length + 1)] ?? KANA[Math.floor(random(c * 31 + r, 1) * KANA.length)];
  const xs = Array.from({ length: cols }, (_, c) => c * cell + 10).join(' ');
  const letters = Array.from({ length: rows }, (_, r) => `<text x="${xs}" y="${r * cell + 17}">${Array.from({ length: cols }, (_, c) => letter(c, r)).join('')}</text>`).join('');
  const lengths = [15, 19, 24, 29];
  const bands = lengths.map((long, i) => {
    const p = long * cell;
    const stop = (row, colour) => `<stop offset="${n(row / long)}" stop-color="${colour}"/>`;
    // from the top: dark, then the tail getting brighter down to the white tip
    return `<linearGradient id="band${i}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${p}" spreadMethod="repeat">${stop(0, '#000')}${stop(long * 0.22, '#000')}${stop(long * 0.6, '#0d5a30')}${stop(long - 2.5, '#2fdc78')}${stop(long - 1.02, '#3dff8f')}${stop(long - 1, '#fff')}${stop(long - 0.001, '#fff')}<stop offset="1" stop-color="#000"/></linearGradient>`;
  }).join('');
  const css = lengths.map((long, i) => `.fall${i}{animation:fall${i} 1s steps(${long}) infinite}@keyframes fall${i}{to{transform:translateY(${long * cell}px)}}`).join('');
  const falls = Array.from({ length: cols }, (_, c) => {
    const i = Math.floor(random(c, 5) * lengths.length);
    const p = lengths[i] * cell;
    const seconds = lengths[i] / (6 + random(c, 9) * 8);
    return `<rect class="fall${i}" x="${c * cell}" y="${-p}" width="${cell}" height="${h + p + cell}" fill="url(#band${i})" style="animation-duration:${n(seconds)}s;animation-delay:${n(-seconds * random(c, 12))}s"/>`;
  }).join('');
  return { defs: bands, css, art: `<g class="rain" style="isolation:isolate">${box(0, 0, w, h, '#000')}<g font-size="18" fill="#fff" text-anchor="middle">${letters}</g><g style="mix-blend-mode:multiply">${falls}</g></g>` };
}

// ─── Timing, in seconds ───────────────────────────────────────────────────────
const MOVE = 0.9;
const STOP = 2.7;
const LEG = MOVE + STOP;
const TOTAL = LEG * LISTINGS.length;
const READ = MOVE + 0.8;     // when the beam has crossed and the result comes up
const pct = (t, of) => `${n(Math.min(100, t / of * 100))}%`;
const frames = (name, of, list) => `@keyframes ${name}{${list.map(([t, css]) => `${pct(t, of)}{${css}}`).join('')}}`;
const run = (name, of = TOTAL) => `animation:${name} ${n(of)}s linear infinite`;
// Shows something between two times and hides it the rest of the loop
const between = (name, from, to) => frames(name, TOTAL, [[0, `opacity:${from > 0 ? 0 : 1}`], [from, 'opacity:0'], [from + 0.01, 'opacity:1'], [to, 'opacity:1'],
  ...(to < TOTAL ? [[to + 0.01, 'opacity:0'], [TOTAL, 'opacity:0']] : [])]);

// ─── The scanner ──────────────────────────────────────────────────────────────
function scanner(phone) {
  const w = phone ? 460 : 900;
  const h = phone ? 706 : 728;
  const mid = w / 2;
  const gap = phone ? 300 : 330;
  const belt = phone ? 520 : 536;          // top of the belt
  const top = belt - 312;                  // top of the opening
  const half = 152;                        // half the width of the opening
  const css = [];
  const count = LISTINGS.length;
  const wet = rain(w, h);

  // Everything on the belt moves right one place at a time. The first listing is in the scanner when nothing is animated
  const place = i => `transform:translateX(${i * gap}px)`;
  css.push(`.belt{${run('belt')}}`, frames('belt', TOTAL, LISTINGS.flatMap((_, i) => [[i * LEG, `${place(i - 1)};animation-timing-function:cubic-bezier(.45,0,.4,1)`], [i * LEG + MOVE, place(i)], [(i + 1) * LEG - 0.01, place(i)]])));
  const onBelt = (from, to, draw) => Array.from({ length: to - from + 1 }, (_, k) => k + from).map(i => at(mid - i * gap, belt, draw(((i % count) + count) % count))).join('');
  const cards = onBelt(phone ? -2 : -3, count + (phone ? 0 : 1), i => `<use href="#card${i}"/>`);
  const scans = onBelt(-1, count - 1, i => `<use href="#code${i}"/>`);
  const reds = LISTINGS.map((listing, i) => {
    if (!listing.finds) return '';
    css.push(`.red${i}{opacity:${i ? 0 : 1};${run(`red${i}`)}}`, between(`red${i}`, i * LEG + READ - 0.25, (i + 1) * LEG + MOVE));
    return `<g class="red${i}">${at(mid - i * gap, belt, layout(listing).map(l => redWords(listing, l, -94)).join(''))}</g>`;
  }).join('');
  const ribs = `<path d="M${-count * gap - 60} ${belt + 17}H${w + 60}" stroke="#1c5136" stroke-width="20" stroke-dasharray="4 26"/>`;

  // The beam crosses once at every stop
  css.push(`.beam{opacity:0;${run('beam', LEG)}}`, frames('beam', LEG, [[0, 'opacity:0;transform:none'], [MOVE, 'opacity:0;transform:none'], [MOVE + 0.01, 'opacity:1;transform:none'],
    [READ, `opacity:1;transform:translateX(${half * 2 + 70}px)`], [READ + 0.01, `opacity:0;transform:translateX(${half * 2 + 70}px)`], [LEG, `opacity:0;transform:translateX(${half * 2 + 70}px)`]]));

  // The lamp on top
  const shown = (i, from = READ) => [i * LEG + from, (i + 1) * LEG - 0.02];
  const bad = LISTINGS.map((l, i) => ({ l, i })).filter(({ l }) => l.finds);
  const lampOn = (name, which) => frames(name, TOTAL, [[0, 'opacity:0'], ...which.flatMap(({ i }) => { const [a, b] = shown(i); return [[a, 'opacity:0'], [a + 0.01, 'opacity:1'], [b, 'opacity:1'], [b + 0.01, 'opacity:0']]; }), [TOTAL, 'opacity:0']]);
  css.push(`.alarm{${run('alarm')}}`, lampOn('alarm', bad), `.clear{opacity:0;${run('clear')}}`, lampOn('clear', LISTINGS.map((l, i) => ({ l, i })).filter(({ l }) => !l.finds)),
    '.blink{animation:blink .42s steps(1) infinite}@keyframes blink{50%{opacity:.25}}');
  const lampX = mid - 108;
  const lampAt = top - 24;
  const dome = fill => shape(`M${lampX - 18} ${lampAt}v-12a18 18 0 0 1 36 0v12z`, fill);
  const lamp = dome(G.dim) + `<g class="alarm">${dome('#7a1420')}<g class="blink"><circle cx="${lampX}" cy="${lampAt - 12}" r="31" fill="${G.red}" opacity=".28"/>${dome(G.red)}</g></g><g class="clear">${dome(G.bright)}</g>` + box(lampX - 24, lampAt - 4, 48, 6, G.bright);

  // The kea leans in for a look, jumps when something comes up, and has something to say about it
  css.push('.head{transform-origin:0 -76px;transform:rotate(-9deg);' + run('head', LEG) + '}', frames('head', LEG, [[0, 'transform:rotate(-9deg)'], [0.35, 'transform:none'], [MOVE, 'transform:none'], [MOVE + 0.4, 'transform:rotate(-9deg)'], [LEG, 'transform:rotate(-9deg)']]),
    `.beak{${run('beak', LEG)}}`, frames('beak', LEG, [[0, 'transform:none'], ...[0, 1, 2, 3].flatMap(k => [[READ + 0.2 + k * 0.2, 'transform:none'], [READ + 0.3 + k * 0.2, 'transform:translate(4px,7px)']]), [READ + 1, 'transform:none'], [LEG, 'transform:none']]),
    `.jump{${run('jump')}}`, frames('jump', TOTAL, [[0, 'transform:none'], ...bad.flatMap(({ i }) => { const a = i * LEG + READ; return [[a, 'transform:none'], [a + 0.13, 'transform:translateY(-11px)'], [a + 0.27, 'transform:none']]; }), [TOTAL, 'transform:none']]));
  const keaX = mid + (phone ? 122 : 104);
  const saySize = phone ? 23 : 27;
  const says = LISTINGS.map((listing, i) => {
    const bw = wide(listing.says, saySize) + 28;
    const [from, to] = shown(i, READ + 0.15);
    css.push(`.say${i}{opacity:${i ? 0 : 1};${run(`say${i}`)}}`, frames(`say${i}`, TOTAL, [[0, 'opacity:0;transform:scale(.5)'], [from, 'opacity:0;transform:scale(.5)'], [from + 0.02, 'opacity:1;transform:scale(.6)'], [from + 0.13, 'opacity:1;transform:scale(1.06)'], [from + 0.2, 'opacity:1;transform:none'],
      [to, 'opacity:1;transform:none'], [to + 0.01, 'opacity:0;transform:none'], [TOTAL, 'opacity:0;transform:none']]));
    return at(keaX - 80, top - 82, `<g class="say${i}">${shape(`M${n(-bw)} -26h${n(bw)}v42h-8l14 14 -30 -14H${n(-bw)}z`, G.white)}${text(-bw / 2, 4, listing.says, saySize, '#04210f', MIDDLE)}</g>`);
  }).join('');

  // The terminal under the belt. Dark covers slide off to the right, so the words look typed
  const box1 = belt + 48;
  const left = phone ? 26 : 38;
  const [s1, s2, s3] = phone ? [25, 31, 25] : [28, 42, 32];
  const rows = phone ? [box1 + 31, box1 + 67, box1 + 98] : [box1 + 35, box1 + 77, box1 + 112];
  const inside = w - 24;
  const typed = (name, starts, y, size, letters) => {
    const width = wide('x'.repeat(letters), size);
    css.push(`.${name}{transform:translateX(${n(width + 20)}px);animation:${name} ${n(LEG)}s infinite}`, `@keyframes ${name}{0%{transform:none}${pct(starts, LEG)}{transform:none;animation-timing-function:steps(${letters})}${pct(starts + letters / 62, LEG)}{transform:translateX(${n(width)}px)}${pct(starts + letters / 62 + 0.01, LEG)},100%{transform:translateX(${inside}px)}}`);
    return `<rect class="${name}" x="${left - 2}" y="${n(y - size * 0.72)}" width="${inside - left}" height="${n(size)}" fill="#020c07"/>`;
  };
  css.push(`.next{opacity:0;${run('next', LEG)}}`, frames('next', LEG, [[0, 'opacity:1'], [MOVE - 0.02, 'opacity:1'], [MOVE, 'opacity:0'], [LEG, 'opacity:0']]),
    `.read{${run('read', LEG)}}`, frames('read', LEG, [[0, 'opacity:0'], [MOVE - 0.02, 'opacity:0'], [MOVE, 'opacity:1'], [LEG, 'opacity:1']]));
  const results = LISTINGS.map((listing, i) => {
    css.push(`.result${i}{opacity:${i ? 0 : 1};${run(`result${i}`)}}`, between(`result${i}`, i * LEG + MOVE, (i + 1) * LEG - 0.02));
    const heading = listing.finds ? `${RISK_COPY[listing.level].label}: ${FINDINGS[listing.finds].name}`.toUpperCase() : 'NO WARNING SIGNS FOUND';
    return `<g class="result${i}">${text(left, rows[1], heading, Math.min(s2, (inside - 2 * left + 16) / heading.length / 0.4), listing.finds ? '#ff5f6e' : '#5dffa2')}${text(left, rows[2], listing.finds ? `found: ${listing.found}` : listing.found, s3, G.pale)}</g>`;
  }).join('');
  const terminal = box(12, box1, inside, phone ? 114 : 130, '#020c07', `rx="7" stroke="#0f7a43" stroke-width="2"`)
    + `<g clip-path="url(#screen)"><g class="read">${text(left, rows[0], '> reading the fine print...', s1, G.mid)}</g>${typed('type1', MOVE + 0.05, rows[0], s1, 26)}`
    + `${results}${typed('type2', READ, rows[1], s2, 32)}${typed('type3', READ + 0.4, rows[2], s3, 38)}</g>`
    + `<g class="next">${text(left, rows[0], '> next, please', s1, G.mid)}<g class="blink">${text(left + wide('> next, please', s1), rows[0], '_', s1, G.mid)}</g></g>`;

  const L = mid - half;
  const R = mid + half;
  const lights = Array.from({ length: 7 }, (_, k) => box(L - 18, top + 26 + k * 40, 8, 20, G.dim) + box(R + 10, top + 26 + k * 40, 8, 20, G.dim)).join('');
  const defs = `<defs>${wet.defs}<clipPath id="edge"><rect width="${w}" height="${h}" rx="18"/></clipPath><clipPath id="opening"><rect x="${L}" y="${top}" width="${half * 2}" height="312"/></clipPath>`
    + `<clipPath id="outside"><path d="M0 0H${L}V${h}H0zM${R} 0H${w}V${h}H${R}z"/></clipPath><clipPath id="screen"><rect x="14" y="${box1 + 2}" width="${inside - 4}" height="${phone ? 110 : 126}"/></clipPath>`
    + `<linearGradient id="glow"><stop offset="0" stop-color="${G.bright}" stop-opacity="0"/><stop offset="1" stop-color="${G.bright}" stop-opacity=".45"/></linearGradient>`
    + `${LISTINGS.map((l, i) => `<g id="card${i}">${card(l)}</g><g id="code${i}">${code(l)}</g>`).join('')}</defs>`;
  const body = `<g clip-path="url(#edge)">${wet.art}${box(0, 0, w, phone ? 84 : 102, G.night, 'opacity=".72"')}${glowing(mid, phone ? 60 : 74, 'Anything to declare?', phone ? 52 : 84)}`
    + box(L, top, half * 2, 312, '#021008', 'opacity=".86"')
    + `<g clip-path="url(#opening)"><g class="belt">${scans}${reds}</g><g class="beam">${box(L - 70, top, 70, 312, 'url(#glow)')}${box(L, top, 3, 312, G.white)}</g></g>`
    + box(0, belt, w, 30, '#12211a') + `<g class="belt">${ribs}</g>` + box(0, belt, w, 3, G.bright) + box(0, belt + 28, w, 4, G.dim)
    + `<g clip-path="url(#outside)"><g class="belt">${cards}</g></g>`
    + shape(`M${L - 28} ${belt}V${top - 2}q0 -24 24 -24H${R + 4}q24 0 24 24V${belt}H${R}V${top}H${L}V${belt}z`, '#0d1a14', `stroke="${G.bright}" stroke-width="2.5"`)
    + lights + text(L + 16, top - 7, 'LISTING SCANNER', 19, G.bright) + lamp
    + at(keaX, top - 27, `<g class="jump">${kea}</g>`, 'scale(.84)') + says + terminal + '</g>';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<title>Anything to declare? Listings ride a conveyor belt through a scanner and turn into green code. A kea in sunglasses keeps watch while the suspicious words light up red.</title>
<style>${TERMINAL}${RAIN}${CARD}${SCAN_CSS}
${wet.css}
${css.join('\n')}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
${defs}${body}
</svg>
`;
}

// ─── Buttons, one for each kind of result ─────────────────────────────────────
const RESULTS = LISTINGS.filter((l, i) => LISTINGS.findIndex(other => other.finds === l.finds) === i);
const CHIPS = { generic: 'generic', 'new-seller': '2 reviews', overseas: 'overseas warehouse', blank: '[insert item name]', nothing: 'nothing flagged' };
const still = `${SCAN_CSS}@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
function button(listing) {
  const chip = CHIPS[listing.slug];
  const name = listing.lines[0][0].replace(/,$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="348" height="72" viewBox="0 0 348 72" role="img"><title>${esc(name)}: ${esc(chip)}</title><style>${TERMINAL}${still}</style>`
    + box(1.5, 1.5, 345, 69, G.dark, `rx="10" stroke="${G.bright}" stroke-width="2.5"`) + at(10, 6, scan(listing.photo), 'scale(.43)')
    + text(104, 30, name, 29, G.white) + box(101, 39, wide(chip, 23) + 8, 21, listing.finds ? G.red : G.dim) + text(105, 55, chip, 23, '#fff')
    + line('M318 30l8 8 8 -8', G.bright, 3) + '</svg>\n';
}

// ─── Close-ups, shown when a button is opened ─────────────────────────────────
// The beam goes back and forth, with the photo on one side of it and the code on the other
function closeUp(listing) {
  const [w, h] = [640, 236];
  const loop = 6;
  const wipe = (name, sign) => frames(name, loop, [[0, `transform:translateX(${sign * 30}px);animation-timing-function:ease-in-out`], [loop / 2, `transform:translateX(${sign * 246}px);animation-timing-function:ease-in-out`], [loop, `transform:translateX(${sign * 30}px)`]]);
  const heading = listing.finds ? RISK_COPY[listing.level].label.toUpperCase() : 'NOTHING FOUND';
  const note = listing.finds ? FINDINGS[listing.finds].name : 'Not the same as safe';
  const bw = wide(listing.says, 25) + 26;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(heading)}: ${esc(note)}. The kea says: ${esc(listing.says)}</title><style>${TERMINAL}${still}
.wipe{transform:translateX(130px);${run('wipe', loop)}}.back{transform:translateX(-130px);${run('back', loop)}}${wipe('wipe', 1)}${wipe('back', -1)}
.head{transform-origin:0 -76px;animation:nod 3s ease-in-out infinite}@keyframes nod{0%,60%{transform:none}75%,90%{transform:rotate(-8deg)}}</style>`
    + `<defs><clipPath id="edge"><rect width="${w}" height="${h}" rx="14"/></clipPath><clipPath id="photo"><rect x="16" y="16" width="277" height="204" rx="6"/></clipPath><clipPath id="side"><rect x="16" y="0" width="300" height="${h}"/></clipPath></defs>`
    + `<g clip-path="url(#edge)">${box(0, 0, w, h, '#020c07')}<g clip-path="url(#photo)">${at(16, 16, photo(PHOTOS[listing.photo]), 'scale(1.458)')}`
    + `<g class="wipe"><g clip-path="url(#side)"><g class="back">${box(16, 0, 300, h, G.dark)}${at(16, 16, scan(listing.photo), 'scale(1.458)')}</g></g>${box(14, 0, 4, h, G.white)}${box(8, 0, 16, h, G.bright, 'opacity=".25"')}</g></g>`
    + box(16, 16, 277, 204, 'none', `rx="6" stroke="${G.mid}" stroke-width="2"`)
    + text(316, 52, heading, 46, listing.finds ? '#ff5f6e' : '#5dffa2') + text(317, 82, note, 27, G.pale)
    + at(584, 266, kea, 'scale(.8)')
    + at(Math.max(317, 548 - bw), 102, shape(`M0 0h${n(bw)}v40h-8l14 14 -30 -14H0z`, G.white) + text(bw / 2, 28, listing.says, 25, '#04210f', MIDDLE))
    + `</g>${box(1, 1, w - 2, h - 2, 'none', `rx="14" stroke="${G.bright}" stroke-width="2"`)}</svg>\n`;
}

// ─── The results in the README ────────────────────────────────────────────────
const straight = words => words.replace(/[“”]/g, '"').replace(/’/g, "'");
const ANSWERS = RESULTS.map(listing => {
  const about = FINDINGS[listing.finds];
  const words = about
    ? `${straight(about.why)}\n\n**What it doesn't mean.** ${straight(about.notMeans)}\n\n**What to ask the seller**\n\n${about.questions.map(q => `- ${straight(q)}`).join('\n')}`
    : `${straight(RISK_COPY.low.summary)}\n\nWhen the rules don't find anything serious, the listing also goes to an AI model for a second look. If that didn't run, the report says so.`;
  return `<details>
<summary><picture><img src="./readme/ask-${listing.slug}.svg" height="62" align="middle" alt="${esc(listing.lines[0][0].replace(/,$/, ''))}: ${esc(CHIPS[listing.slug])}"></picture></summary>
<br>

<picture><img src="./readme/${listing.slug}.svg" width="640" alt="${esc(about ? `${RISK_COPY[listing.level].label}: ${about.name.toLowerCase()}` : 'Nothing found, which is not the same as safe')}. The kea says: ${esc(listing.says)}"></picture>

${words}

</details>
`;
}).join('\n');

writeFileSync('readme/scanner.svg', scanner(false));
writeFileSync('readme/m-scanner.svg', scanner(true));
for (const listing of RESULTS) {
  writeFileSync(`readme/ask-${listing.slug}.svg`, button(listing));
  writeFileSync(`readme/${listing.slug}.svg`, closeUp(listing));
}
const readme = readFileSync('README.md', 'utf8');
const [START, END] = ['<!-- results: written by scripts/readme.mjs -->', '<!-- end of results -->'];
if (!readme.includes(START) || !readme.includes(END)) throw new Error('README.md is missing the results markers');
writeFileSync('README.md', `${readme.split(START)[0]}${START}\n${ANSWERS}${END}${readme.split(END)[1]}`);
console.log(`Scanned ${LISTINGS.length} listings: ${LISTINGS.map(l => `${l.slug} ${l.finds ? l.level : 'clear'}`).join(', ')}`);
