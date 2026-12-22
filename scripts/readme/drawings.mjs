// The drawings used by scripts/readme.mjs: what's for sale, and the kea on security.

export const n = v => +v.toFixed(2);
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const box = (x, y, w, h, fill, more = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${more}/>`;
export const shape = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d, colour, width, more = '') => shape(d, 'none', `stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}`);
export const dot = (x, y, r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${fill}" ${more}/>`;
export const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
export const at = (x, y, what, more = '') => `<g transform="translate(${n(x)} ${n(y)})${more ? ` ${more}` : ''}">${what}</g>`;

// ─── For sale ─────────────────────────────────────────────────────────────────
// Each one is 190 by 140. `back` is the photo's background, left out of the scan
const daisy = (x, y) => [0, 72, 144, 216, 288].map(a => dot(x, y - 6, 4, '#ffffff', `transform="rotate(${a} ${x} ${y})"`)).join('') + dot(x, y, 3.4, '#f2c14e');
export const PHOTOS = {
  tub: { back: '#f6d9c4', shadow: [95, 128, 58, 7], item:
    box(48, 34, 94, 92, '#2f3b4d', 'rx="9"') + box(44, 14, 102, 24, '#e4572e', 'rx="6"')
    + [52, 64, 76, 88, 100, 112, 124, 136].map(x => box(x, 16, 3, 20, '#b8401d')).join('')
    + box(48, 56, 94, 48, '#ffffff') + shape('M62 90l12 -24h42l12 24z', '#e4572e') + dot(95, 79, 8, '#ffffff') },
  bag: { back: '#d5e4ea', shadow: [95, 130, 62, 6], item:
    line('M66 58q0 -44 29 -44t29 44', '#7a3f22', 7) + shape('M40 54h110l10 74h-130z', '#b5653a') + shape('M40 54h110l3 24q-58 26 -116 0z', '#d08050')
    + box(84, 76, 22, 18, '#f2c14e', 'rx="4"') + box(91, 82, 8, 7, '#7a3f22') + line('M40 118h110', '#e0a070', 2, 'stroke-dasharray="5 5"') },
  phone: { back: '#e6e0f2', shadow: [95, 131, 40, 5], item:
    box(62, 8, 66, 122, '#20242c', 'rx="11"') + box(67, 15, 56, 108, '#5a7fd6', 'rx="6"')
    + shape('M67 90l18 -24 14 16 10 -10 14 18v27a6 6 0 0 1 -6 6h-44a6 6 0 0 1 -6 -6z', '#f2c14e') + dot(107, 40, 9, '#ffffff') + box(85, 18, 20, 5, '#20242c', 'rx="2.5"') },
  shoe: { back: '#d9edd8', shadow: [95, 122, 76, 6], item:
    shape('M22 98q-4 -30 6 -50q14 10 28 0q30 32 70 34q42 2 44 24v8h-148z', '#e8483f') + shape('M20 104h152q4 14 -8 16h-134q-12 0 -10 -16z', '#ffffff')
    + line('M62 60l-12 14M74 70l-12 14M88 78l-10 14', '#ffffff', 5) + shape('M96 104q10 -20 44 -18q-16 6 -20 18z', '#ffffff') + box(24, 112, 146, 3, '#c9ccd0') },
  watch: { back: '#efe3c6', item:
    shape('M74 4h42l5 32h-52zM74 136h42l5 -32h-52z', '#5b3a29') + dot(95, 70, 43, '#c9962f') + dot(95, 70, 35, '#fffdf5')
    + Array.from({ length: 12 }, (_, i) => box(93.5, 39, 3, 7, '#33302a', `transform="rotate(${i * 30} 95 70)"`)).join('')
    + line('M95 70V48M95 70l15 9', '#33302a', 4) + box(137, 65, 8, 10, '#c9962f', 'rx="2"') },
  pot: { back: '#f3d3dc', shadow: [92, 128, 54, 6], item:
    line('M136 62q30 -4 26 26t-34 22', '#3d8f86', 9) + shape('M48 92q-24 0 -36 -36l10 -4q8 18 30 16z', '#4fb0a5') + oval(92, 88, 50, 40, '#4fb0a5')
    + shape('M58 54q34 -22 68 0z', '#3d8f86') + dot(92, 36, 7, '#f2c14e') + daisy(70, 84) + daisy(92, 96) + daisy(114, 84) + shape('M112 48l9 -4 2 9z', '#f3d3dc') },
};
export const photo = ({ back, shadow, item }) => box(0, 0, 190, 140, back) + (shadow ? `<g opacity=".13">${oval(...shadow, '#000000')}</g>` : '') + item;

// The same drawing in shades of scanner green
const greener = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const light = 0.3 * r + 0.6 * g + 0.1 * b;
  return `#${[0.02 + light * 0.13, 0.09 + light * 0.45, 0.05 + light * 0.24].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
};
export const inGreen = ({ item }) => item.replace(/#[0-9a-f]{6}/g, greener);

// ─── Security ─────────────────────────────────────────────────────────────────
// A kea in a long coat and shades, standing on 0,0. The head and beak move on their own
export const kea = shape('M52 -20l34 26 -10 8 -40 -14z', '#5c6b26') + line('M56 -14l24 20M50 -8l22 14', '#3d4a17', 2)
  + shape('M-34 0q-10 -50 6 -76q14 -22 38 -14q34 12 46 52q8 26 -6 38z', '#14181a') + shape('M10 -84q30 14 42 50q6 22 -2 34h-22q12 -40 -18 -84z', '#23292c')
  + shape('M8 -62q26 10 34 40q-22 4 -34 -10z', '#7d8f33') + line('M14 -46q12 4 20 14M14 -34q10 4 18 10', '#56651f', 2.5)
  + shape('M-28 -4h14v10h-20zM8 -4h14v10h-20z', '#8d9499')
  + `<g class="head">${oval(-14, -100, 30, 28, '#7d8f33')}${line('M-2 -118q8 6 10 16M-10 -122q10 4 14 10M8 -100q2 8 -2 14', '#56651f', 2.5)}`
  + `<g class="beak">${shape('M-38 -92q-12 4 -20 14q14 4 28 -4z', '#4a5157')}</g>`
  + shape('M-36 -110q-26 -2 -38 20q-6 14 0 30q6 -16 18 -22q14 -2 22 -10z', '#6a737a') + line('M-40 -106q-20 2 -28 18', '#98a2a9', 3)
  + shape('M-42 -114h32q2 18 -14 18t-18 -18z', '#050708') + line('M-12 -110l26 -4', '#050708', 4) + shape('M-36 -110l8 0 -6 9z', '#7dffb0')
  + `</g>${shape('M-32 -76q16 14 44 2l8 -18 10 12 -14 30q-30 12 -54 -8z', '#0b0e10')}${line('M-32 -76q16 14 44 2l8 -18', '#3a4449', 2)}`;
