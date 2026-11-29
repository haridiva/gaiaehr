// pixel.js: tiny pixel-art engine. Sprites are character grids + a palette; an outline is
// added automatically around every opaque pixel, so templates only hold fill colours.
// Everything is built once into offscreen canvases (cache) and drawn with smoothing off.

export const PAL = {
  K: '#2b1d3a',   // outline (deep plum, softer than black)
  W: '#ffffff', w: '#d8dcf0', G: '#8a8fa8', g: '#5d6178', D: '#3a3550',
  R: '#e8413c', r: '#a8282a', O: '#f59a3a', o: '#c06a1f', Y: '#ffd84a', y: '#d9a42a',
  L: '#7fd35a', l: '#3f9a40', T: '#2fc2b0', t: '#1f8a80', U: '#4aa0f5', u: '#2f63c0',
  V: '#a77cf0', v: '#6e4cc0', P: '#ff8fbf', p: '#d0558a', N: '#b07a4a', n: '#7a5030',
  Q: '#bfeaff', q: '#7cc4ee', B: '#5b6ee8', b: '#3a48a8', Z: '#f4e3c3', z: '#d6bf96',
  X: '#1a1a24', C: '#9be7ff', M: '#f6a0a0', I: '#c9f0d0', i: '#8ccf9c', E: '#2b1d3a',
};

const cache = new Map();

// rows: array of equal-length strings; '.' or ' ' = transparent. pal: char -> colour.
// opts.outline: colour or false. Returns an offscreen canvas with a 1px margin for the outline.
export function sprite(key, rows, pal = PAL, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const outline = opts.outline === undefined ? PAL.K : opts.outline;
  const m = outline ? 1 : 0;
  const cv = document.createElement('canvas');
  cv.width = w + 2 * m; cv.height = h + 2 * m;
  const ctx = cv.getContext('2d');
  const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] && rows[y][x] !== '.' && rows[y][x] !== ' ';
  if (outline) {
    ctx.fillStyle = outline;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) ctx.fillRect(x + m, y + m, 1, 1);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x];
    if (!solid(x, y)) continue;
    const c = pal[ch] ?? PAL[ch];
    if (!c) continue;
    ctx.fillStyle = c; ctx.fillRect(x + m, y + m, 1, 1);
  }
  cv.mw = m;
  cache.set(key, cv);
  return cv;
}

// Grid helpers for procedural sprites: a mutable char grid.
export function grid(w, h, fill = '.') { return Array.from({ length: h }, () => Array(w).fill(fill)); }
export function fromRows(rows) { return rows.map((r) => r.split('')); }
export function toRows(g) { return g.map((r) => r.join('')); }
export function put(g, x, y, ch) { if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch; }
export function stamp(g, x0, y0, rows, map = {}) {
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.' && ch !== ' ') put(g, x0 + x, y0 + y, map[ch] ?? ch); }));
}
export function ellipse(g, cx, cy, rx, ry, ch, test) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (d <= 1 && (!test || test(x, y))) put(g, x, y, ch);
  }
}
export function rect(g, x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(g, i, j, ch); }
export function line(g, x0, y0, x1, y1, ch) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let k = 0; k <= n; k++) put(g, Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), ch);
}
export function mirror(rows) { return rows.map((r) => [...r].reverse().join('')); }

// Draw a sprite canvas at pixel position (x,y = top-left of the sprite proper, excluding margin)
// on a low-res world context. flip mirrors horizontally.
export function blit(ctx, cv, x, y, { flip = false, alpha = 1, scale = 1 } = {}) {
  const m = cv.mw || 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(Math.round(x) + (cv.width - 2 * m) * scale, Math.round(y));
    ctx.scale(-scale, scale);
    ctx.drawImage(cv, -m, -m);
  } else {
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.drawImage(cv, -m, -m);
  }
  ctx.restore();
}

// Mix two hex colours.
export function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
export const shade = (hex, k = 0.28) => mixHex(hex, '#2b1d3a', k);
export const tint = (hex, k = 0.35) => mixHex(hex, '#ffffff', k);
