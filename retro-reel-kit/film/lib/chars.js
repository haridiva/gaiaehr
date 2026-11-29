// chars.js: character generator. A character is a small JSON config (assets/characters.json);
// from it this module builds (1) a 16x24 overworld sprite in 4 directions x 3 frames and
// (2) a 40x40 dialogue portrait in every emotion. Outline is automatic (pixel.js).
import { sprite, fromRows, toRows, stamp, put, ellipse, rect, line, mirror, shade, tint, PAL } from './pixel.js';

export const SKIN = {
  light: ['#ffd9b8', '#eaa982'], medium: ['#f2bf8f', '#cf8f62'],
  tan: ['#d99a66', '#ad6d43'], dark: ['#a86a42', '#7d4a2c'],
};

// Emotion ids (Indonesian, lowercase, no spaces) used in spec.json and in asset file names.
export const EMOTIONS = ['normal', 'senang', 'tertawa', 'marah', 'kesal', 'sedih', 'takut', 'kaget',
  'bingung', 'lega', 'panik', 'bangga', 'malu', 'serius'];

// ----------------------------------------------------------------- overworld templates
// S skin, s skin shade, E eye, M mouth, C cloth, c cloth shade, X collar/inner, P pants, B shoes
const HEAD_DOWN = [
  '................',
  '................',
  '.....SSSSSS.....',
  '....SSSSSSSS....',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '...SSESSSSESS...',
  '...SSESSSSESS...',
  '...sSSSSSSSSs...',
  '....sSSMMSSs....',
  '.....ssSSss.....',
  '.......ss.......',
];
const BODY_DOWN = [
  '.....CCXXCC.....',
  '....CCCXXCCC....',
  '...cCCCCCCCCc...',
  '...cCCCCCCCCc...',
  '...cCCCCCCCCc...',
  '...SCCCCCCCCS...',
  '....CCCCCCCC....',
  '.....PPPPPP.....',
];
const LEGS_DOWN = {
  idle: ['.....PP..PP.....', '.....PP..PP.....', '.....BB..BB.....', '................'],
  walk1: ['.....PP..PP.....', '.....BB..PP.....', '..........BB....', '................'],
  walk2: ['.....PP..PP.....', '.....PP..BB.....', '.....BB.........', '................'],
};
const HEAD_SIDE = [
  '................',
  '................',
  '.....SSSSSS.....',
  '....SSSSSSSS....',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '...SESSSSSSSS...',
  '...SESSSSSSSS...',
  '..SSSSSSSSSSs...',
  '...SMSSSSSSs....',
  '....ssSSSss.....',
  '.......ss.......',
];
const BODY_SIDE = [
  '......CCCC......',
  '.....CCCCCC.....',
  '.....CCcCCC.....',
  '.....CCcCCC.....',
  '.....CCcCCC.....',
  '.....CCSCCC.....',
  '.....CCCCCC.....',
  '......PPPP......',
];
const LEGS_SIDE = {
  idle: ['......PPPP......', '......PPPP......', '.....BBBBB......', '................'],
  walk1: ['.....PP..PP.....', '....PP....PP....', '...BB.....BB....', '................'],
  walk2: ['......PPPP......', '......PPP.......', '.....BBBB.......', '................'],
};

// hair / headwear overlays (rows 0..13). H hair, h hair shade, A headwear, a headwear shade.
const HAIR = {
  short: {
    down: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHhHHhHHH...', '...H.......HH...', '...H........H...'],
    up: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHhhHHHH...', '...hHHHHHHHHh...', '....hhHHHHhh....'],
    side: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHhHHHHHHH...', '...H....HHHHH...', '........HHHHH...', '.........HHHh...', '..........hh....'],
  },
  spiky: {
    down: ['....H.H..H.H....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '...HHhHHHHhHH...', '...H........H...'],
    up: ['....H.H..H.H....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHhhHHHH...', '...hHHHHHHHHh...', '....hhHHHHhh....'],
    side: ['......H.H.H.....', '....HHHHHHHHH...', '....HHHHHHHHHH..', '...HHHHHHHHHHH..', '...HHhHHHHHHHH..', '...H....HHHHH...', '........HHHHH...', '.........HHHh...', '..........hh....'],
  },
  bob: {
    down: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHHhHHHHhHHH..', '..HH........HH..', '..HH........HH..', '..HH........HH..', '..Hh........hH..', '..hh........hh..'],
    up: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHhhHHHHH..', '..hHHHHHHHHHHh..', '..hhhHHHHHHhhh..'],
    side: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HhHHHHHHHHH..', '...H....HHHHHH..', '........HHHHHH..', '........HHHHHH..', '.........HHHHh..', '.........hhhhh..'],
  },
  long: {
    down: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHHhHHHHhHHH..', '..HH........HH..', '..HH........HH..', '..HH........HH..', '..HH........HH..', '..HH........HH..', '..Hh........hH..', '..hh........hh..', '..hh........hh..', '...h........h...'],
    up: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHhhHHHHH..', '..HHHHHHHHHHHH..', '..HHHHHHHHHHHH..', '..hHHHHHHHHHHh..', '..hhHHHHHHHHhh..', '...hhhhhhhhhh...'],
    side: ['', '.....HHHHHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HhHHHHHHHHH..', '...H....HHHHHH..', '........HHHHHH..', '........HHHHHH..', '........HHHHHH..', '.........HHHHH..', '.........HHHHH..', '.........HHHHh..', '..........hhhh..', '..........hhh...'],
  },
  bun: {
    down: ['......HHHH......', '.....HHhhHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHhHHhHHH...', '...H........H...', '...H........H...'],
    up: ['......HHHH......', '.....HHhhHH.....', '....HHHHHHHH....', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...HHHHhhHHHH...', '...hHHHHHHHHh...', '....hhHHHHhh....'],
    side: ['..........HHH...', '.....HHHHHHhHH..', '....HHHHHHHHH...', '...HHHHHHHHHH...', '...HHhHHHHHHH...', '...H....HHHHH...', '........HHHHH...', '.........HHHh...', '..........hh....'],
  },
  hijab: {
    down: ['', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '..AAAAAAAAAAAA..', '..AA........AA..', '..AA........AA..', '..AA........AA..', '..AAA......AAA..', '..AAAA....AAAA..', '..aAAAA..AAAAa..', '..aAAAAAAAAAAa..', '..aAAAAAAAAAAa..', '...aAAAAAAAAa...'],
    up: ['', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '..AAAAAAAAAAAA..', '..AAAAAAAAAAAA..', '..AAAAAAAAAAAA..', '..AAAAAAAAAAAA..', '..AAAAAAAAAAAA..', '..AAAAAaaAAAAA..', '..aAAAAAAAAAAa..', '..aAAAAAAAAAAa..', '..aAAAAAAAAAAa..', '...aAAAAAAAAa...'],
    side: ['', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '..AAAAAAAAAAAA..', '..A.....AAAAAA..', '........AAAAAA..', '........AAAAAA..', '.......AAAAAAA..', '......AAAAAAAa..', '....aAAAAAAAAa..', '....aAAAAAAAa...', '....aAAAAAAAa...', '.....aAAAAAa....'],
  },
  bald: {
    down: ['', '', '......SWSS......', '', '', '...H........H...', '...H........H...', '...h........h...'],
    up: ['', '', '', '', '', '...HHHHHHHHHH...', '...HHHHHHHHHH...', '...hHHHHHHHHh...', '....hhhhhhhh....'],
    side: ['', '', '.....SWSS.......', '', '', '.........HHHH...', '........HHHHH...', '.........hhh....'],
  },
};
const HELMET = {
  down: ['', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAWAAAAAA...', '..aaaaaaaaaaaa..'],
  up: ['', '.....AAAAAA.....', '....AAAAAAAA....', '...AAAAAAAAAA...', '..aaaaaaaaaaaa..'],
  side: ['', '.....AAAAAA.....', '....AAAWAAAAA...', '...AAAAAAAAAAA..', '.aaaaaaaaaaaa...'],
};
const NURSECAP = {
  down: ['......WWWW......', '.....WWRWWW.....'],
  up: ['......WWWW......', '.....WWWWWW.....'],
  side: ['......WWWW......', '.....WWRWWW.....'],
};

function applyOverlay(g, rows) {
  rows.forEach((r, y) => [...(r || '')].forEach((ch, x) => { if (ch !== '.' && ch !== ' ') put(g, x, y, ch); }));
}

export function colorsFor(c) {
  const [S, s] = SKIN[c.skin] || SKIN.medium;
  const H = c.hairColor || '#3a2b40';
  const C = c.outfitColor || '#2fc2b0';
  const outfit = c.outfit || 'scrub';
  const X = outfit === 'coat' ? (c.shirtColor || '#9be7ff') : outfit === 'scrub' ? S : outfit === 'gown' ? C : (c.collarColor || '#ffffff');
  const P = c.pantsColor || (outfit === 'scrub' ? C : outfit === 'gown' ? S : outfit === 'coat' ? '#4a5a9a' : shade(C, 0.35));
  const A = c.headColor || (c.hair === 'hijab' ? '#ff8fbf' : '#ffd84a');
  return {
    S, s, E: '#2b1d3a', M: shade(s, 0.25), H, h: shade(H, 0.3), C: outfit === 'coat' ? '#f6f7ff' : C,
    c: outfit === 'coat' ? '#c9cde6' : shade(C, 0.25), X, P, B: c.shoeColor || '#4a3b52', A, a: shade(A, 0.25),
    W: '#ffffff', R: '#e8413c', D: '#3a3550', G: '#8a8fa8', Q: '#bfeaff', Y: '#ffd84a',
  };
}

// dir: down | up | left | right ; frame: idle | walk1 | walk2
export function overworld(c, dir = 'down', frame = 'idle') {
  const key = `ow:${c.id}:${dir}:${frame}`;
  const d = dir === 'right' ? 'left' : dir;
  const side = d === 'left';
  const head = side ? HEAD_SIDE : HEAD_DOWN;
  const body = side ? BODY_SIDE : BODY_DOWN;
  const legs = (side ? LEGS_SIDE : LEGS_DOWN)[frame] || (side ? LEGS_SIDE : LEGS_DOWN).idle;
  let rows = [...head, ...body, ...legs];
  if (d === 'up') rows = rows.map((r) => r.replace(/[EM]/g, 'S'));
  const g = fromRows(rows);
  const view = side ? 'side' : d;
  const ex = c.extras || [];
  // facial extras before hair
  if (d === 'down') {
    if (ex.includes('mustache')) { put(g, 6, 9, 'H'); put(g, 7, 9, 'H'); put(g, 8, 9, 'H'); put(g, 9, 9, 'H'); }
    if (ex.includes('glasses')) { put(g, 4, 6, 'D'); put(g, 6, 6, 'D'); put(g, 9, 6, 'D'); put(g, 11, 6, 'D'); put(g, 7, 6, 'D'); put(g, 8, 6, 'D'); }
    if (ex.includes('mask')) { for (let y = 8; y <= 10; y++) for (let x = 4; x <= 11; x++) if (g[y][x] !== '.') put(g, x, y, 'Q'); }
    if (ex.includes('stethoscope')) { [[5, 12], [5, 13], [6, 14], [9, 14], [10, 13], [10, 12]].forEach(([x, y]) => put(g, x, y, 'G')); put(g, 7, 15, 'D'); }
    if (ex.includes('badge')) put(g, 10, 15, 'W');
  } else if (side) {
    if (ex.includes('mustache')) { put(g, 3, 9, 'H'); put(g, 4, 9, 'H'); }
    if (ex.includes('glasses')) { put(g, 3, 6, 'D'); put(g, 5, 6, 'D'); put(g, 6, 6, 'D'); }
    if (ex.includes('mask')) { for (let y = 8; y <= 10; y++) for (let x = 2; x <= 7; x++) if (g[y][x] !== '.') put(g, x, y, 'Q'); }
  }
  const style = HAIR[c.hair] ? c.hair : 'short';
  applyOverlay(g, HAIR[style][view]);
  if (c.hat === 'helmet') { if (style !== 'hijab') applyOverlay(g, HAIR.short[view].slice(5)); applyOverlay(g, HELMET[view]); }
  if (c.hat === 'nursecap') applyOverlay(g, NURSECAP[view]);
  const pal = colorsFor(c);
  if (c.hat === 'helmet') { pal.A = c.hatColor || '#ffd84a'; pal.a = shade(pal.A, 0.25); }
  if (c.hat === 'nursecap' && style !== 'hijab') { /* cap colours are W/R */ }
  let out = toRows(g);
  if (dir === 'right') out = mirror(out);
  return sprite(key, out, pal);
}

// ----------------------------------------------------------------- portraits (40x40)
const EYES = {
  open: ['.KK.', 'KWKK', 'KKKK', 'KKKK', '.KK.'],
  wide: ['.KKK.', 'KWWWK', 'KWKWK', 'KWWWK', '.KKK.'],
  happy: ['.....', '.KKK.', 'K...K', '.....', '.....'],
  laugh: ['.....', '.KKK.', 'KK.KK', 'K...K', '.....'],
  half: ['.....', 'KKKKK', '.KWKK', '.KKK.', '.....'],
  angryL: ['KK...', '.KKK.', 'KWKKK', '.KKK.', '.....'],
  sad: ['.....', '.KKK.', 'KWKKK', '.KKK.', '.....'],
  relief: ['.....', '.....', 'K...K', '.KKK.', '.....'],
  swirl: ['.KKK.', 'K...K', 'K.K.K', 'K..KK', '.KK..'],
  dot: ['.....', '.KK..', '.KK..', '.....', '.....'],
  side: ['.KK.', 'KKWK', 'KKKK', 'KKKK', '.KK.'],
};
const MOUTH = {
  smile_small: ['.K...K.', '..KKK..'],
  smile_open: ['.KKKKK.', '.KRRRK.', '..KKK..'],
  laugh: ['KKKKKKK', 'KWWWWWK', 'KRRRRRK', '.KRRRK.', '..KKK..'],
  grin: ['KKKKKKK', 'KWWWWWK', '.KKKKK.'],
  teeth: ['KKKKKKK', 'KWKWKWK', 'KKKKKKK'],
  frown: ['..KKK..', '.K...K.'],
  O: ['..KKK..', '.KRRRK.', '.KRRRK.', '..KKK..'],
  wavy: ['.K.K.K.', 'K.K.K.K'],
  wavy_small: ['..K.K..', '.K.K.K.'],
  wavy_open: ['.KKKKK.', 'KRKRKRK', '.KKKKK.'],
  flat: ['.KKKKK.'],
  flat_side: ['...KKK.'],
};
// brows: [dy at outer end, dy at inner end] relative to y=15; per eye (left eye inner = right side)
const BROWS = {
  flat: [0, 0], up: [-1, -1], high: [-2, -2], angry: [-1, 1], angry_soft: [-1, 0], sad: [1, -1], sad_soft: [0, -1],
};
export const EMO = {
  normal: { eyes: 'open', brows: 'flat', mouth: 'smile_small' },
  senang: { eyes: 'happy', brows: 'up', mouth: 'smile_open', blush: 1 },
  tertawa: { eyes: 'laugh', brows: 'up', mouth: 'laugh', blush: 1, fx: ['tears_joy'] },
  marah: { eyes: 'angry', brows: 'angry', mouth: 'teeth', fx: ['vein'], bg: '#ff9a8a' },
  kesal: { eyes: 'half', brows: 'angry_soft', mouth: 'flat_side', fx: ['vein'] },
  sedih: { eyes: 'sad', brows: 'sad', mouth: 'frown', fx: ['tear'], bg: '#9fc4ff' },
  takut: { eyes: 'wide', brows: 'sad', mouth: 'wavy', fx: ['gloom', 'sweat'], bg: '#c8a8ff' },
  kaget: { eyes: 'wide', brows: 'high', mouth: 'O', fx: ['shock'], bg: '#fff07a' },
  bingung: { eyes: 'mixed', brows: 'mixed', mouth: 'wavy_small', fx: ['sweat'] },
  lega: { eyes: 'relief', brows: 'sad_soft', mouth: 'smile_small', fx: ['sweat'] },
  panik: { eyes: 'swirl', brows: 'sad', mouth: 'wavy_open', fx: ['sweat', 'sweat2'], bg: '#ffb870' },
  bangga: { eyes: 'happy', brows: 'flat', mouth: 'grin', fx: ['sparkle'], bg: '#ffe48a' },
  malu: { eyes: 'side', brows: 'sad', mouth: 'wavy_small', blush: 2 },
  serius: { eyes: 'open', brows: 'angry_soft', mouth: 'flat' },
};

export function portrait(c, emo = 'normal') {
  const e = EMO[emo] ? emo : 'normal';
  const key = `pt:${c.id}:${e}`;
  const E = EMO[e];
  const g = Array.from({ length: 40 }, () => Array(40).fill('.'));
  const style = c.hair || 'short';
  const hijab = style === 'hijab';
  // bust + neck
  ellipse(g, 20, 45, 19, 12.5, 'C');
  if ((c.outfit || 'scrub') === 'coat') { rect(g, 17, 33, 7, 7, 'X'); line(g, 16, 33, 19, 39, 'c'); line(g, 24, 33, 21, 39, 'c'); }
  else if (c.outfit === 'scrub') { line(g, 17, 33, 20, 37, 'S'); line(g, 23, 33, 20, 37, 'S'); for (let y = 33; y <= 36; y++) for (let x = 18; x <= 22; x++) if (Math.abs(x - 20) < 37 - y) put(g, x, y, 'S'); }
  else if (c.outfit === 'uniform') { line(g, 15, 33, 19, 36, 'X'); line(g, 25, 33, 21, 36, 'X'); rect(g, 20, 36, 1, 4, 'c'); }
  rect(g, 16, 27, 9, 7, 's');
  // ears
  if (!hijab) { ellipse(g, 8.6, 20, 1.6, 2.6, 'S'); ellipse(g, 31.4, 20, 1.6, 2.6, 'S'); }
  // head
  ellipse(g, 20, 18.5, 11, 12.5, 'S');
  const edgeShade = () => { for (let y = 20; y < 32; y++) for (let x = 21; x < 38; x++) if (g[y][x] === 'S' && !'Ss'.includes(g[y][x + 2] || '.')) put(g, x, y, 's'); };
  edgeShade();
  // hair / headwear
  const inHead = (x, y) => ((x - 20) / 12.2) ** 2 + ((y - 17.5) / 13.4) ** 2 <= 1;
  if (style === 'hijab') {
    ellipse(g, 20, 19, 14.5, 16, 'A');
    for (let y = 26; y < 40; y++) for (let x = 0; x < 40; x++) if (((x - 20) / 18.5) ** 2 + ((y - 41) / 15) ** 2 <= 1 && y > 27) put(g, x, y, (x < 9 || x > 31) ? 'a' : 'A');
    ellipse(g, 20, 21, 9.6, 10.6, 'S', (x, y) => y >= 12);
    edgeShade();
    line(g, 9, 12, 30, 12, 'a');
  } else if (style === 'bald') {
    for (let y = 13; y <= 22; y++) for (let x = 7; x <= 33; x++) if (inHead(x, y) && (x <= 10 || x >= 30)) put(g, x, y, y > 20 ? 'h' : 'H');
    put(g, 15, 8, 'W'); put(g, 16, 8, 'W'); put(g, 14, 9, 'W');
  } else {
    const fr = (x) => 11 + ((x >> 1) % 2);
    const longSides = style === 'bob' ? 31 : style === 'long' ? 40 : 0;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const head = inHead(x, y);
      if (head && y < fr(x)) put(g, x, y, 'H');
      if (head && (x <= 10 || x >= 30) && y < 20) put(g, x, y, 'H');
      if (longSides && y >= 12 && y < longSides && ((x >= 5 && x <= 10) || (x >= 30 && x <= 35))) put(g, x, y, y > longSides - 4 ? 'h' : 'H');
    }
    if (style === 'spiky') for (let k = 0; k < 6; k++) { const x0 = 9 + k * 4; line(g, x0, 6, x0 + 2, 1, 'H'); line(g, x0 + 1, 6, x0 + 2, 2, 'H'); line(g, x0 + 3, 6, x0 + 2, 2, 'H'); }
    if (style === 'bun') ellipse(g, 20, 3, 5, 3.5, 'H');
  }
  if (c.hat === 'helmet') {
    ellipse(g, 20, 10, 13.5, 8.5, 'A', (x, y) => y <= 11);
    rect(g, 5, 11, 31, 2, 'a'); put(g, 14, 5, 'W'); put(g, 15, 5, 'W');
  }
  if (c.hat === 'nursecap') { rect(g, 13, 0, 15, 5, 'W'); rect(g, 11, 4, 19, 2, 'W'); rect(g, 20, 1, 1, 3, 'R'); rect(g, 19, 2, 3, 1, 'R'); }
  // brows
  const browC = hijab ? 'h' : 'h';
  const brow = (cx, kind, left) => {
    const [o, i] = BROWS[kind] || BROWS.flat;
    const yo = 15 + o, yi = 15 + i;
    if (left) line(g, cx - 2, yo, cx + 2, yi, browC); else line(g, cx - 2, yi, cx + 2, yo, browC);
  };
  if (E.brows === 'mixed') { brow(14, 'flat', true); brow(26, 'high', false); }
  else { brow(14, E.brows, true); brow(26, E.brows, false); }
  // eyes
  const eye = (name, cx, flip) => {
    let r = EYES[name] || EYES.open;
    if (flip) r = mirror(r);
    stamp(g, cx - Math.floor(r[0].length / 2), 17, r);
  };
  if (E.eyes === 'angry') { eye('angryL', 14, false); eye('angryL', 26, true); }
  else if (E.eyes === 'mixed') { eye('open', 14, false); eye('dot', 26, false); }
  else { eye(E.eyes, 14, false); eye(E.eyes, 26, true); }
  if ((c.extras || []).includes('glasses')) {
    for (const cx of [14, 26]) { line(g, cx - 4, 16, cx + 3, 16, 'D'); line(g, cx - 4, 22, cx + 3, 22, 'D'); line(g, cx - 4, 16, cx - 4, 22, 'D'); line(g, cx + 3, 16, cx + 3, 22, 'D'); }
    line(g, 18, 18, 22, 18, 'D');
  }
  // nose + mouth
  put(g, 20, 23, 's'); put(g, 21, 24, 's');
  const m = MOUTH[E.mouth] || MOUTH.smile_small;
  if ((c.extras || []).includes('mustache')) { rect(g, 15, 25, 11, 2, 'H'); put(g, 14, 26, 'H'); put(g, 26, 26, 'H'); }
  stamp(g, 20 - Math.floor(m[0].length / 2), 26 + ((c.extras || []).includes('mustache') ? 1 : 0), m);
  if (E.blush) { const r = E.blush > 1 ? 2.6 : 1.8; ellipse(g, 11.5, 24, r, 1, 'M'); ellipse(g, 28.5, 24, r, 1, 'M'); }
  if ((c.extras || []).includes('mask')) for (let y = 23; y <= 30; y++) for (let x = 10; x <= 30; x++) if (g[y][x] === 'S' || g[y][x] === 's' || g[y][x] === 'K' || g[y][x] === 'R' || g[y][x] === 'W' || g[y][x] === 'M') put(g, x, y, 'Q');
  if ((c.extras || []).includes('stethoscope')) { line(g, 14, 33, 16, 38, 'G'); line(g, 26, 33, 24, 38, 'G'); put(g, 20, 39, 'D'); line(g, 16, 38, 19, 39, 'G'); }
  if ((c.extras || []).includes('badge')) rect(g, 26, 35, 3, 2, 'W');
  // fx
  for (const f of E.fx || []) {
    if (f === 'vein') stamp(g, 29, 5, ['.R.R.', 'RR.RR', '.....', 'RR.RR', '.R.R.']);
    if (f === 'sweat') stamp(g, 32, 9, ['..Q..', '.QQQ.', 'QQWQQ', 'QQQQQ', '.QQQ.']);
    if (f === 'sweat2') stamp(g, 4, 11, ['.Q.', 'QQQ', 'QWQ', '.Q.']);
    if (f === 'tear') { rect(g, 12, 22, 2, 6, 'Q'); put(g, 12, 28, 'Q'); }
    if (f === 'tears_joy') { stamp(g, 8, 18, ['.Q', 'QQ', 'Q.']); stamp(g, 31, 18, ['Q.', 'QQ', '.Q']); }
    if (f === 'gloom') for (let x = 12; x <= 28; x += 3) line(g, x, hijab ? 13 : 9, x, hijab ? 15 : 13, 'v');
    if (f === 'shock') { line(g, 2, 4, 5, 7, 'Y'); line(g, 1, 10, 4, 11, 'Y'); line(g, 37, 4, 34, 7, 'Y'); line(g, 38, 10, 35, 11, 'Y'); }
    if (f === 'sparkle') stamp(g, 33, 2, ['..Y..', '..Y..', 'YYWYY', '..Y..', '..Y..']);
  }
  const hatA = c.hat === 'helmet' ? { A: c.hatColor || '#ffd84a', a: shade(c.hatColor || '#ffd84a', 0.25) } : {};
  const pal = { ...colorsFor(c), ...hatA, K: '#2b1d3a', v: '#6e4cc0', M: '#f28a9a', Q: '#9fe0ff' };
  return sprite(key, toRows(g), pal);
}
