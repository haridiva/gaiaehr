// Retro RPG health-education reel: a pure function of time. window.seek(t) paints frame t.
// Everything comes from timeline.json (written by tools/plan.py from spec.json).
import * as M from './lib/motion.js';
import { blit, sprite, PAL } from './lib/pixel.js';
import { overworld, portrait, portraitFx } from './lib/chars.js';
import { snap, quantizeCanvas, NESPLUS, WHITE_IDX } from './lib/palette.js';
import { drawRoom, propList, drawProp, TW, WORLD_W, WORLD_H } from './lib/rooms.js';
import { propSprite } from './lib/props.js';

const { W, H, clamp, lerp, prog, E, hash01 } = M;
const TL = await (await fetch('timeline.json')).json();

// ------------------------------------------------------------------ layout (1080x1920)
const SCALE = 5, CROP_Y = 16;                       // world rows 16..160 are shown (wall top cropped)
const GW = { x: 60, y: 200, w: WORLD_W * SCALE, h: (WORLD_H - CROP_Y) * SCALE };   // 960 x 720
const HUD = { x: 60, y: 70, w: 960, h: 112 };
const DLG = { x: 40, y: 940, w: 1000, h: 590 };
const TEXT_R = 960;                                  // keep text clear of the platform buttons
const F = {
  title: (s) => `${s}px PixelTitle`,
  body: (s, w = 600) => `${w} ${s}px PixelBody`,
  cjk: (s) => `${s}px PixelCJK`,
};
const COL0 = {
  winTop: '#5098ed', winBot: '#5098ed', border: '#ffffff', edge: '#1d2470', text: '#ffffff', shadow: '#1d2a6b',
  en: '#fff2a8', es: '#b8f7cf', zh: '#ffd0ea', gold: '#ffd84a', red: '#ff5a5a',
};
const COL = Object.fromEntries(Object.entries(COL0).map(([k, v]) => [k, snap(v)]));

// ------------------------------------------------------------------ helpers
function px(ctx) { ctx.imageSmoothingEnabled = false; }
function win(ctx, x, y, w, h, opts = {}) {
  // FF-style window: dark edge, white border, blue gradient, stepped corners
  const r = 10;
  ctx.fillStyle = opts.edge || COL.edge;
  ctx.fillRect(x + r, y, w - 2 * r, h); ctx.fillRect(x, y + r, w, h - 2 * r);
  ctx.fillRect(x + r / 2, y + r / 2, w - r, h - r);
  ctx.fillStyle = opts.border || COL.border;
  ctx.fillRect(x + 4 + r / 2, y + 4, w - 8 - r, h - 8); ctx.fillRect(x + 4, y + 4 + r / 2, w - 8, h - 8 - r);
  ctx.fillStyle = snap(opts.top || COL.winTop);
  ctx.fillRect(x + 10 + r / 2, y + 10, w - 20 - r, h - 20); ctx.fillRect(x + 10, y + 10 + r / 2, w - 20, h - 20 - r);
}
function shadowText(ctx, s, x, y, font, color, align = 'left', sh = 3) {
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COL.shadow; ctx.fillText(s, x + sh, y + sh);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
const isCJK = (s) => /[　-鿿＀-￯]/.test(s);
function wrap(ctx, s, font, maxW) {
  ctx.font = font;
  if (!s) return [];
  const out = [];
  if (isCJK(s)) {
    let line = '';
    for (const ch of s) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = /[，。！？、：；）]/.test(ch) ? '' : ''; if (/[，。！？、：；）]/.test(ch)) { out[out.length - 1] += ch; continue; } }
      line += ch;
    }
    if (line) out.push(line);
    return out;
  }
  let line = '';
  for (const w of s.split(/\s+/)) {
    const tryL = line ? line + ' ' + w : w;
    if (ctx.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL;
  }
  if (line) out.push(line);
  return out;
}
// typewriter: show the first n characters across wrapped lines
function typed(lines, n) {
  const out = []; let left = n;
  for (const l of lines) { const arr = [...l]; if (left <= 0) break; out.push(arr.slice(0, left).join('')); left -= arr.length + 1; }
  return out;
}
const chars = (s) => [...(s || '')].length;

// ------------------------------------------------------------------ background
const bgCv = document.createElement('canvas'); bgCv.width = 216; bgCv.height = 384;
const bgx = bgCv.getContext('2d');
function background(ctx, t, mood) {
  const pal = {
    panic: ['#ffd9c7', '#ffbca0'], sad: ['#dfe3ff', '#c4ccff'], calm: ['#d9f7ea', '#bdeed8'],
    victory: ['#fff1b8', '#ffe48a'], ending: ['#ffe3f0', '#ffc8e2'],
  }[mood] || ['#fff0d6', '#ffdcae'];
  const A = snap(pal[0]), B = snap(pal[1]);
  bgx.fillStyle = A; bgx.fillRect(0, 0, 216, 384);
  // 16x16 checker tiles scrolling one pixel at a time (whole pixels only)
  // a quiet solid backdrop with a slow tiled border band at the very bottom (NES-style, uncluttered)
  const off = Math.floor(t * 8) % 16;
  bgx.fillStyle = B;
  for (let x = -16; x < 216 + 16; x += 16) { bgx.fillRect(x + off, 372, 8, 12); bgx.fillRect(x + off + 8, 0, 8, 8); }
  // twinkling 3x3 plus-shaped stars (blink on/off, no transparency)
  bgx.fillStyle = '#ffffff';
  for (let i = 0; i < 18; i++) {
    if (Math.floor(t * 2 + i * 0.37) % 3 === 0) continue;
    const x = Math.floor(hash01(i, 3) * 210), y = Math.floor((hash01(i, 5) * 384 + t * 8 * (1 + (i % 3))) % 384);
    bgx.fillRect(x, y - 1, 1, 3); bgx.fillRect(x - 1, y, 3, 1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bgCv, 0, 0, W, H);
}

// ------------------------------------------------------------------ world state
const CAST = TL.cast;
const charOf = (id) => ({ id, ...(CAST[id] || CAST[Object.keys(CAST)[0]]) });

function sceneAt(t) {
  for (const s of TL.scenes) if (t >= s.t0 && t < s.t1) return s;
  return null;
}
function stepsUntil(sc, t) { return sc.steps.filter((st) => st.t0 <= t); }

function worldState(sc, t) {
  const actors = {};
  for (const [id, a] of Object.entries(sc.actors || {})) actors[id] = { id, x: a.x, y: a.y, dir: a.dir || 'down', hidden: !!a.hidden, moving: false, hold: a.hold || null };
  let props = propList(sc.room.props, TL.props_custom);
  const fx = [];                     // active persistent effects
  let hp = sc.hp ?? null;
  for (const st of stepsUntil(sc, t)) {
    const a = st.who ? actors[st.who] : null;
    if (st.k === 'move' && a) {
      const p = clamp((t - st.t0) / Math.max(0.01, st.t1 - st.t0));
      const pts = st.path; // [[x,y],...] including start
      const segs = pts.length - 1;
      const lens = []; let tot = 0;
      for (let i = 0; i < segs; i++) { const l = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]); lens.push(l); tot += l; }
      let d = p * tot, i = 0;
      while (i < segs - 1 && d > lens[i]) { d -= lens[i]; i++; }
      const f = lens[i] ? d / lens[i] : 1;
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1] || pts[i];
      a.x = lerp(x0, x1, clamp(f)); a.y = lerp(y0, y1, clamp(f));
      if (p < 1) {
        a.moving = true;
        a.dir = Math.abs(x1 - x0) > Math.abs(y1 - y0) ? (x1 > x0 ? 'right' : 'left') : (y1 > y0 ? 'down' : 'up');
      } else if (st.face) a.dir = st.face;
      else if (segs) { const [xa, ya] = pts[segs - 1], [xb, yb] = pts[segs]; a.dir = Math.abs(xb - xa) > Math.abs(yb - ya) ? (xb > xa ? 'right' : 'left') : (yb > ya ? 'down' : yb < ya ? 'up' : a.dir); }
      if (st.run) a.run = p < 1;
    }
    if (st.k === 'face' && a) a.dir = st.dir;
    if (st.k === 'show' && a) a.hidden = false;
    if (st.k === 'hide' && a) a.hidden = true;
    if (st.k === 'hold' && a) a.hold = st.item || null;
    if (st.k === 'hp') hp = st.value;
    if (st.k === 'prop') {
      if (st.op === 'swap') props = props.map((o) => (o.p === st.name ? { ...o, p: st.to } : o));
      if (st.op === 'remove') props = props.filter((o) => o.p !== st.name);
      if (st.op === 'add') props = props.concat(propList([{ p: st.p, x: st.x, y: st.y }], TL.props_custom));
    }
    if (st.k === 'fx') {
      if (st.on === false) { for (let i = fx.length - 1; i >= 0; i--) if (fx[i].fx === st.fx && (!st.at || JSON.stringify(fx[i].at) === JSON.stringify(st.at))) fx.splice(i, 1); }
      else fx.push({ ...st, since: st.t0 });
    }
  }
  return { actors, props, fx, hp };
}

function resolveAt(at, ws) {
  if (Array.isArray(at)) return [at[0] * TW + 8, at[1] * TW + 8];
  if (typeof at === 'string') {
    if (ws.actors[at]) { const a = ws.actors[at]; return [a.x * TW + 8, a.y * TW]; }
    const o = ws.props.find((p) => p.p === at || p.p.startsWith(at));
    if (o) return [o.px + o.w / 2, o.py + o.h / 2];
  }
  return [96, 80];
}

// ------------------------------------------------------------------ emotes (pixel bubbles)
const EMOTE = {
  '!': ['.WWWWW.', 'WWWRWWW', 'WWWRWWW', 'WWWRWWW', 'WWWWWWW', 'WWWRWWW', '.WWWWW.', '...WW..', '...W...'],
  '?': ['.WWWWW.', 'WWUUUWW', 'WWWWUWW', 'WWWUUWW', 'WWWUWWW', 'WWWWWWW', '.WWUWW.', '...WW..', '...W...'],
  '!?': ['.WWWWWWW.', 'WRWWUUUWW', 'WRWWWWUWW', 'WRWWWUUWW', 'WWWWWUWWW', 'WRWWWWWWW', '.WWWWUWW.', '....WW...', '....W....'],
  vein: ['R.R.R', 'RRRRR', '.....', 'RRRRR', 'R.R.R'],
  '...': ['.WWWWWWW.', 'WWWWWWWWW', 'WDWDWDWWW', 'WWWWWWWWW', '.WWWWWWW.', '...WW....', '...W.....'],
  note: ['...DDD', '...D.D', '...D.D', '.DDD..', 'DDDD..', '.DD...'],
  drop: ['..Q..', '.QQQ.', 'QQWQQ', 'QQQQQ', '.QQQ.'],
  idea: ['.YYY.', 'YYWYY', 'YYYYY', '.YYY.', '.GGG.', '..G..'],
  heart: ['.RR.RR.', 'RRRRRRR', 'RWRRRRR', '.RRRRR.', '..RRR..', '...R...'],
  x: ['R...R', '.R.R.', '..R..', '.R.R.', 'R...R'],
  ok: ['....L', '...L.', 'L.L..', '.L...'],
};
function drawEmote(ctx, e, x, y, age) {
  const rows = EMOTE[e]; if (!rows) return;
  const s = sprite(`emote:${e}`, rows);
  const hop = age < 0.1 ? 3 : age < 0.2 ? -1 : 0;   // appear, hop, settle (whole pixels)
  blit(ctx, s, Math.round(x - s.width / 2 + 1), Math.round(y - s.height + hop - 2));
}

// ------------------------------------------------------------------ effects (world px)
const R = (i, seed) => hash01(i, seed);
function drawFx(ctx, f, ws, t) {
  const age = t - f.since;
  const [cx, cy] = resolveAt(f.at, ws);
  const n = f.size || 1;
  if (f.fx === 'fire') {
    for (let i = 0; i < 22 * n; i++) {
      const per = 0.5 + 0.4 * R(i, 1), ph = (t / per + R(i, 2)) % 1;
      const x = cx + (R(i, 3) - 0.5) * 14 * n + Math.sin(t * 9 + i) * 1.5;
      const y = cy + 6 - ph * 20 * n;
      const sz = Math.max(1, Math.round((1 - ph) * 4 * Math.sqrt(n)));
      ctx.fillStyle = ph < 0.25 ? '#fff3a0' : ph < 0.55 ? '#ffb42a' : ph < 0.8 ? '#f2552c' : '#a8282a';
      ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
    }
    for (let i = 0; i < 5; i++) { const ph = (t * 0.6 + R(i, 9)) % 1; if (ph > 0.6) continue; ctx.fillStyle = ph < 0.3 ? '#b8b2c6' : '#8e88a0'; const s = 2 * Math.round(1 + ph * 2); ctx.fillRect(cx + (R(i, 8) - 0.5) * 10 + ph * 6, cy - 14 * n - ph * 26, s, s); }
  } else if (f.fx === 'smoke') {
    for (let i = 0; i < 10 * n; i++) { const ph = (t * 0.5 + R(i, 4)) % 1; if (ph > 0.65) continue; ctx.fillStyle = ph < 0.35 ? '#b8b2c6' : '#8e88a0'; const s = 2 * Math.round(1 + ph * 2); ctx.fillRect(cx + (R(i, 5) - 0.5) * 14 + ph * 8 * Math.sin(i), cy - ph * 40, s, s); }
  } else if (f.fx === 'spark' || f.fx === 'electric') {
    const per = 0.35;
    for (let i = 0; i < 12; i++) {
      const ph = ((t + R(i, 6) * per) % per) / per;
      const ang = R(i + Math.floor((t + R(i, 6) * per) / per) * 13, 7) * M.TAU;
      ctx.fillStyle = ph < 0.5 ? '#ffffff' : '#ffd84a';
      ctx.fillRect(Math.round(cx + Math.cos(ang) * ph * 14), Math.round(cy + Math.sin(ang) * ph * 14), 2, 2);
    }
    if (f.fx === 'electric' && Math.floor(t * 10) % 2 === 0) { ctx.strokeStyle = '#fff36a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 10, cy - 8); ctx.lineTo(cx - 3, cy - 2); ctx.lineTo(cx - 6, cy + 1); ctx.lineTo(cx + 4, cy + 8); ctx.stroke(); }
  } else if (f.fx === 'spray') {
    const src = ws.actors[f.from]; if (!src) return;
    const dirx = { left: -1, right: 1, up: 0, down: 0 }[src.dir] ?? 0, diry = { up: -1, down: 1 }[src.dir] ?? 0;
    const sx = src.x * TW + 8 + dirx * 10, sy = src.y * TW + 2 + diry * 8;
    const [tx, ty] = resolveAt(f.to, ws);
    const kind = f.kind || 'water';
    const col = { water: ['#4aa0f5', '#bfeaff'], co2: ['#ffffff', '#d7f1ff'], powder: ['#ffffff', '#fff2b0'], foam: ['#ffffff', '#e8fff4'] }[kind];
    for (let i = 0; i < 40; i++) {
      const ph = (t * 2.2 + R(i, 11)) % 1;
      const x = lerp(sx, tx, ph) + (R(i, 12) - 0.5) * 8 * ph, y = lerp(sy, ty, ph) + (R(i, 13) - 0.5) * 8 * ph - Math.sin(ph * Math.PI) * 4;
      ctx.fillStyle = col[i % 2]; const s = kind === 'water' ? 2 : 2 + Math.round(ph * 3);
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
    if (kind !== 'water') { // cloud at target, growing with time
      const k = clamp(age / 1.2);
      for (let i = 0; i < 30; i++) { const a = R(i, 14) * M.TAU, r = R(i, 15) * 20 * k * (kind === 'powder' ? 1.6 : 1); const s = 4 + Math.round(R(i, 16) * 6); ctx.fillStyle = i % 4 ? '#ffffff' : '#d7f1ff'; ctx.fillRect(Math.round(tx + Math.cos(a) * r + Math.sin(t * 2 + i) * 2), Math.round(ty + Math.sin(a) * r * 0.7), s, s); }
    } else { // splash at target
      for (let i = 0; i < 10; i++) { const ph = (t * 3 + R(i, 17)) % 1; const a = -Math.PI * R(i, 18); ctx.fillStyle = '#bfeaff'; ctx.fillRect(tx + Math.cos(a) * ph * 12, ty + Math.sin(a) * ph * 12 + ph * ph * 10, 2, 2); }
    }
  } else if (f.fx === 'residue') {
    const [w, h] = [f.w || 40, f.h || 24];
    for (let i = 0; i < 60; i++) { ctx.fillStyle = i % 3 ? '#ffffff' : '#fff2b0'; ctx.fillRect(Math.round(cx - w / 2 + R(i, 19) * w), Math.round(cy - h / 2 + R(i, 20) * h), 3, 2); }
  } else if (f.fx === 'explosion') {
    if (age > 1.0) return;
    const k = E.outCubic(clamp(age / 0.6));
    for (let i = 0; i < 26; i++) { const a = R(i, 21) * M.TAU, r = k * (18 + R(i, 22) * 30); ctx.fillStyle = ['#fff3a0', '#ffb42a', '#f2552c', '#6e6680'][i % 4]; const s = Math.max(1, Math.round(6 * (1 - age))); ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.8), s, s); }
  } else if (f.fx === 'alarm') {
    /* alarm = NES colour-emphasis tint, applied in drawWorld */
  } else if (f.fx === 'stink') {
    for (let i = 0; i < 6; i++) { const ph = (t * 0.7 + R(i, 23)) % 1; if (ph > 0.7) continue; ctx.fillStyle = '#7fbf3a'; const x0 = cx + (i - 3) * 6; for (let k = 0; k < 6; k++) ctx.fillRect(Math.round(x0 + Math.sin(ph * 8 + k) * 2), Math.round(cy - ph * 30 - k * 2), 2, 2); }
  } else if (f.fx === 'bubbles') {
    for (let i = 0; i < 12; i++) { const ph = (t * 0.8 + R(i, 24)) % 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.strokeRect(Math.round(cx + (R(i, 25) - 0.5) * 60), Math.round(cy + 6 - ph * 14), 2, 2); }
  } else if (f.fx === 'sparkle') {
    for (let i = 0; i < 8; i++) { const ph = (t * 1.5 + R(i, 26)) % 1; const s = Math.round(Math.sin(ph * Math.PI) * 3); if (s <= 0) continue; const x = cx + (R(i, 27) - 0.5) * 36, y = cy + (R(i, 28) - 0.5) * 30; ctx.fillStyle = '#fff36a'; ctx.fillRect(x - s, y, 2 * s + 1, 1); ctx.fillRect(x, y - s, 1, 2 * s + 1); }
  } else if (f.fx === 'fishing') {
    const src = ws.actors[f.from]; if (!src) return;
    const [tx, ty] = resolveAt(f.to, ws);
    const hx = src.x * TW + 8 + (src.dir === 'left' ? -12 : src.dir === 'right' ? 12 : 2), hy = src.y * TW - 6;
    ctx.strokeStyle = '#7a5030'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(src.x * TW + 8, src.y * TW + 6); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo((hx + tx) / 2, Math.min(hy, ty) - 10, tx, ty); ctx.stroke();
    const bob = Math.round(Math.sin(t * 5) * 1.2);
    ctx.fillStyle = '#e8413c'; ctx.fillRect(tx - 1, ty - 2 + bob, 3, 2); ctx.fillStyle = '#fff'; ctx.fillRect(tx - 1, ty + bob, 3, 1);
  } else if (f.fx === 'puddle') {
    ctx.fillStyle = '#7cc4ee'; ctx.fillRect(Math.round(cx - 14 * n), Math.round(cy + 4), Math.round(28 * n), 4); ctx.fillRect(Math.round(cx - 10 * n), Math.round(cy + 2), Math.round(20 * n), 8);
  } else if (f.fx === 'dark') {
    /* dark = one palette level down, applied in drawWorld */
  }
}

// ------------------------------------------------------------------ the world
const worldCv = document.createElement('canvas'); worldCv.width = WORLD_W; worldCv.height = WORLD_H;
const wctx = worldCv.getContext('2d');

function drawWorld(sc, t) {
  const ws = worldState(sc, t);
  px(wctx);
  drawRoom(wctx, sc.room, TL.props_custom);
  // depth-sorted drawables
  const items = [];
  for (const o of ws.props) items.push({ z: o.py + o.h - (o.p.match(/^(window|poster|alarm|board|exit|pipa)/) ? 200 : 0), draw: () => drawProp(wctx, o, TL.props_custom) });
  for (const a of Object.values(ws.actors)) {
    if (a.hidden) continue;
    items.push({ z: a.y * TW + 16, draw: () => {
      const walk = a.moving ? (Math.floor(t * (a.run ? 12 : 8)) % 2 ? 'walk1' : 'walk2') : 'idle';
      const s = overworld(charOf(a.id), a.dir, walk);
      const bob = a.moving && walk === 'walk1' ? -1 : 0;
      // shadow
      blit(wctx, s, a.x * TW, a.y * TW - 8 + bob);
      if (a.hold) {
        const is = propSprite(a.hold, TL.props_custom);
        if (is) { const ox = a.dir === 'left' ? -6 : a.dir === 'right' ? 12 : 10; blit(wctx, is, a.x * TW + ox, a.y * TW + 2, { flip: a.dir === 'left' }); }
      }
    } });
  }
  items.sort((a, b) => a.z - b.z).forEach((i) => i.draw());
  for (const f of ws.fx) drawFx(wctx, f, ws, t);
  // emotes + speaker marker
  for (const st of sc.steps) {
    if (st.t0 > t) continue;
    const e = st.k === 'emote' ? st.e : st.emote;
    const who = st.who;
    if (e && who && ws.actors[who] && t - st.t0 < (st.k === 'emote' ? (st.t1 - st.t0 || 1.4) : 1.6)) {
      const a = ws.actors[who]; drawEmote(wctx, e, a.x * TW + 8, a.y * TW - 10, t - st.t0);
    }
  }
  // NES+ look: lock every world pixel to the palette; alarms use colour emphasis, explosions
  // and "flash" steps use whole-palette flashes, fades step the palette down level by level.
  const alarm = ws.fx.some((f) => f.fx === 'alarm') && Math.floor(t * 1.5) % 2 === 0;   // ≤ 1.5 flashes/s (photosensitivity)
  const dark = ws.fx.some((f) => f.fx === 'dark');
  const boom = ws.fx.find((f) => f.fx === 'explosion' && t - f.since < 0.1);
  const flashStep = sc.steps.find((st) => st.flash && t >= st.t0 && t - st.t0 < 0.1);
  let fade = dark ? 1 : 0;
  const age = t - sc.t0;
  if ((sc.trans === 'fade' || sc.trans === 'iris') && age < sc.transT) fade = Math.max(fade, 4 - Math.floor((age / sc.transT) * 5));
  const nextSc = TL.scenes[TL.scenes.indexOf(sc) + 1];
  if (nextSc && (nextSc.trans === 'fade' || nextSc.trans === 'iris') && sc.t1 - t < 0.4) fade = Math.max(fade, Math.min(4, 1 + Math.floor((0.4 - (sc.t1 - t)) / 0.1)));
  quantizeCanvas(wctx, WORLD_W, WORLD_H, { fade, emphasis: alarm ? 'red' : null, flash: (boom || flashStep) ? WHITE_IDX : null });
  const cur = sc.steps.filter((s) => s.k === 'say' && s.t0 <= t && t < s.t1).pop();
  if (cur && ws.actors[cur.who] && !cur.emote) {
    const a = ws.actors[cur.who]; const b = Math.round(Math.sin(t * 6) * 1.5);
    wctx.fillStyle = '#ffd84a'; for (let i = 0; i < 3; i++) wctx.fillRect(Math.round(a.x * TW) + 5 + i, Math.round(a.y * TW) - 14 + b + i, 6 - 2 * i, 1);
  }
  return ws;
}

// ------------------------------------------------------------------ overlays in the game window
function fitLines(ctx, text, fontFn, maxW, maxLines, big, small) {
  for (let s = big; s >= small; s -= 2) { const L = wrap(ctx, text, fontFn(s), maxW); if (L.length <= maxLines) return { size: s, lines: L }; }
  return { size: small, lines: wrap(ctx, text, fontFn(small), maxW) };
}

function drawBanner(ctx, st, t) {
  const age = t - st.t0, left = st.t1 - t;
  const k = Math.min(1, Math.ceil(age / 0.04) / 4);   // band opens in 4 steps
  const out = left < 0.12 ? 1 : 0;
  const style = st.style || 'info';
  const cx = GW.x + GW.w / 2, cy = GW.y + GW.h * (st.pos === 'top' ? 0.3 : 0.48);
  ctx.save();
  if (style === 'gameover' && age > 0.15) { ctx.fillStyle = snap('#2b1d3a'); for (let yy = GW.y; yy < GW.y + GW.h; yy += 10) ctx.fillRect(GW.x, yy, GW.w, 5); }
  const bandH = 300;
  const bandCol = snap({ hook: '#ff5a3c', gameover: '#2b1d3a', clear: '#ffb400', info: '#3f66e6', chapter: '#7a5cd6', wrong: '#e8413c', right: '#2fb36a' }[style] || '#3f66e6');
  if (out) { ctx.restore(); return; }
  ctx.translate(cx, cy);
  if (style === 'hook' || style === 'wrong') { const s = Math.max(0, 1 - age * 1.5) * 3; ctx.translate(5 * Math.round(Math.sin(t * 70) * s), 5 * Math.round(Math.cos(t * 55) * s)); }
  ctx.beginPath(); ctx.rect(-GW.w / 2, -150 * k - 8, GW.w, 300 * k + 16); ctx.clip();
  // burst
  if (style === 'hook' || style === 'clear') {
    // blocky speed lines (solid palette colours, step every 1/15 s)
    const ph = Math.floor(t * 15) % 2;
    ctx.fillStyle = snap(ph ? '#fff36a' : '#ffffff');
    for (let i = 0; i < 12; i++) { const yy = -340 + i * 60 + (ph ? 30 : 0); ctx.fillRect(-GW.w / 2, yy, GW.w, 10); }
  }
  ctx.fillStyle = '#2b1d3a'; ctx.fillRect(-GW.w / 2 + 6, -bandH / 2 - 6, GW.w - 12, bandH + 12);
  ctx.fillStyle = bandCol; ctx.fillRect(-GW.w / 2 + 12, -bandH / 2, GW.w - 24, bandH);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-GW.w / 2 + 12, -bandH / 2 + 10, GW.w - 24, 5); ctx.fillRect(-GW.w / 2 + 12, bandH / 2 - 15, GW.w - 24, 5);
  const main = fitLines(ctx, st.id, F.title, GW.w - 110, 2, 58, 30);
  const tc = { gameover: COL.red, clear: '#ffffff', hook: '#fff36a' }[style] || '#ffffff';
  const lh = main.size * 1.25;
  const y0 = -bandH / 2 + 30 + main.size + (2 - main.lines.length) * lh * 0.4;
  main.lines.forEach((l, i) => shadowText(ctx, l, 0, y0 + i * lh, F.title(main.size), tc, 'center', 5));
  const subs = [['en', st.en], ['es', st.es], ['zh', st.zh]].filter((x) => x[1]);
  let sy = y0 + (main.lines.length - 1) * lh + 52;
  for (const [lang, s] of subs) {
    const f = lang === 'zh' ? F.cjk(30) : F.body(30, 600);
    const L = wrap(ctx, s, f, GW.w - 120).slice(0, 1);
    L.forEach((l) => { shadowText(ctx, l, 0, sy, f, COL[lang], 'center', 2); sy += 36; });
  }
  ctx.restore();
}

function drawMenu(ctx, st, t) {
  const age = t - st.t0, left = st.t1 - t;
  if (left < 0.1) return;
  const k = Math.min(1, Math.ceil(age / 0.05) / 3);
  const opts = st.options;
  const rowH = 92, w = 640, h = 60 + opts.length * rowH;
  const x = GW.x + GW.w - w - 24, y = GW.y + GW.h - h - 24;
  ctx.save(); ctx.beginPath(); ctx.rect(x - 4, y + h - h * k - 4, w + 8, h * k + 8); ctx.clip();
  win(ctx, x, y, w, h);
  let idx = 0; for (const [ct, i] of st.cursor) if (t >= ct) idx = i;
  const sel = t >= st.selT;
  opts.forEach((o, i) => {
    const oy = y + 40 + i * rowH;
    const on = i === idx;
    const blink = sel && on && Math.floor((t - st.selT) * 12) % 2 === 0;
    if (on && blink) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 20, oy - 6, w - 40, 5); ctx.fillRect(x + 20, oy + rowH - 17, w - 40, 5); }
    const f = fitLines(ctx, o.id, (s) => F.body(s, 700), w - 130, 1, 42, 30);
    shadowText(ctx, f.lines[0], x + 92, oy + 40, F.body(f.size, 700), on ? COL.gold : '#ffffff', 'left', 3);
    const sub = [o.en, o.es].filter(Boolean).join(' · ');
    if (sub) { const sf = fitLines(ctx, sub, (s) => F.body(s, 500), w - 130, 1, 24, 16); shadowText(ctx, sf.lines[0], x + 92, oy + 72, F.body(sf.size, 500), COL.en, 'left', 2); }
    if (o.zh) { ctx.font = F.cjk(24); }
    if (on) { // pixel hand cursor
      const bx = x + 34 + Math.round(Math.sin(t * 10) * 4), by = oy + 14;
      ctx.fillStyle = '#2b1d3a'; ctx.fillRect(bx - 3, by - 3, 42, 30);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by, 24, 24); ctx.fillRect(bx + 24, by + 6, 12, 12);
      ctx.fillStyle = '#d6dcf0'; ctx.fillRect(bx, by + 18, 24, 6);
    }
  });
  ctx.restore();
}

function drawTips(ctx, st, t) {
  const age = t - st.t0, left = st.t1 - t;
  if (left < 0.1) return;
  const k = 1;
  const x = GW.x + 20, y = GW.y + 20, w = GW.w - 40, h = GW.h - 40;
  ctx.save();
  if (age < 0.15) { ctx.beginPath(); ctx.rect(x, y, w, h * Math.ceil(age / 0.05) / 3); ctx.clip(); }
  win(ctx, x, y, w, h, { top: '#4f8fe8' });
  // title
  const T = st.title || {};
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(x + 24, y + 24, w - 48, 74);
  ctx.fillStyle = '#2b1d3a'; ctx.fillRect(x + 24, y + 98, w - 48, 4);
  const tf = fitLines(ctx, T.id || 'TIPS', F.title, w - 90, 1, 34, 18);
  ctx.font = F.title(tf.size); ctx.textAlign = 'center'; ctx.fillStyle = '#2b1d3a'; ctx.fillText(tf.lines[0], x + w / 2, y + 74);
  let cy = y + 134;
  const sub = [T.en, T.es].filter(Boolean).join(' · ');
  if (sub) { const sf = fitLines(ctx, sub, (z) => F.body(z, 600), w - 80, 1, 26, 16); shadowText(ctx, sf.lines[0], x + w / 2, cy, F.body(sf.size, 600), COL.en, 'center', 2); cy += 32; }
  if (T.zh) { shadowText(ctx, T.zh, x + w / 2, cy, F.cjk(26), COL.zh, 'center', 2); cy += 32; }
  cy += 18;
  // items: Indonesian only here (big); the newest item's four languages go to the dialogue box
  const items = st.items;
  let big = 44, lay;
  const measure = () => items.map((it) => { const L = wrap(ctx, it.id, F.body(big, 700), w - 170); return { L, hh: Math.max(64, L.length * big * 1.15) + 26 }; });
  lay = measure();
  while (lay.reduce((a2, b2) => a2 + b2.hh, 0) > y + h - 24 - cy && big > 28) { big -= 2; lay = measure(); }
  items.forEach((it, i) => {
    const ti = st.itemT[i];
    if (t < ti) { cy += lay[i].hh; return; }
    const newest = i === items.length - 1 || t < st.itemT[i + 1];
    ctx.save();
    if (newest) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 28, cy - 6, 6, lay[i].hh - 8); }
    ctx.fillStyle = '#2b1d3a'; ctx.fillRect(x + 36, cy + 2, 60, 60);
    ctx.fillStyle = snap(it.bad ? '#ff5a5a' : '#2fd08a'); ctx.fillRect(x + 40, cy + 6, 52, 52);
    ctx.font = F.title(26); ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(it.icon || String(i + 1), x + 66, cy + 45);
    let yy = cy + big * 0.95;
    lay[i].L.forEach((l) => { shadowText(ctx, l, x + 116, yy, F.body(big, 700), newest ? '#ffffff' : '#e3e8ff', 'left', 3); yy += big * 1.15; });
    ctx.restore();
    cy += lay[i].hh;
  });
  ctx.restore();
}

// ------------------------------------------------------------------ dialogue window
function drawDialog(ctx, sc, t) {
  win(ctx, DLG.x, DLG.y, DLG.w, DLG.h);
  let st = sc ? sc.steps.filter((s) => (s.k === 'say' || s.k === 'narrate') && s.t0 <= t).pop() : null;
  const tp = sc ? sc.steps.find((s) => s.k === 'tips' && t >= s.t0 && t < s.t1) : null;
  if (tp) {
    let i = -1; tp.itemT.forEach((ti, j) => { if (t >= ti) i = j; });
    if (i >= 0) { const it = tp.items[i]; st = { k: 'narrate', label: `★ TIPS ${i + 1}/${tp.items.length}`, t0: tp.itemT[i], typeT: Math.max(0.4, chars(it.id) / 36), id: it.id, en: it.en, es: it.es, zh: it.zh }; }
    else st = null;
  }
  if (!st && sc && sc !== TL.scenes[0]) {
    if (sc.trans === 'rewind') { shadowText(ctx, 'CONTINUE?', DLG.x + DLG.w / 2, DLG.y + 230, F.title(40), COL.gold, 'center', 4); shadowText(ctx, '▶ YA    TIDAK', DLG.x + DLG.w / 2, DLG.y + 330, F.title(26), '#ffffff', 'center', 3); }
    return;
  }
  if (!st) {
    shadowText(ctx, (TL.ep || '') + '  ' + TL.title, DLG.x + DLG.w / 2, DLG.y + 230, F.title(34), COL.gold, 'center', 4);
    if (Math.floor(t * 3) % 2 === 0) shadowText(ctx, 'PRESS START', DLG.x + DLG.w / 2, DLG.y + 330, F.title(26), '#ffffff', 'center', 3);
    return;
  }
  const typeT = st.typeT || 1;
  const frac = clamp((t - st.t0) / typeT);
  const narr = st.k === 'narrate';
  let tx = DLG.x + 290;
  if (!narr) {
    const c = charOf(st.who);
    const age = t - st.t0;
    const px0 = DLG.x + 36, py0 = DLG.y + 32, ps = 200;
    const shakeE = ['kaget', 'takut', 'panik', 'marah'].includes(st.emo) && age < 0.6 ? (Math.floor(t * 30) % 2 ? 5 : -5) : 0;
    const hop = age < 0.07 ? -10 : age < 0.14 ? 5 : 0;
    ctx.save();
    ctx.translate(px0 + ps / 2 + shakeE, py0 + ps / 2 + hop);
    ctx.fillStyle = '#2b1d3a'; ctx.fillRect(-ps / 2 - 8, -ps / 2 - 8, ps + 16, ps + 16);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-ps / 2 - 4, -ps / 2 - 4, ps + 8, ps + 8);
    const bg = ({ marah: '#ffb0a0', sedih: '#b8d2ff', takut: '#d6c2ff', kaget: '#fff39a', panik: '#ffc890', bangga: '#ffeaa0' })[st.emo] || c.bg || '#e0e8ff';
    ctx.fillStyle = snap(bg); ctx.fillRect(-ps / 2, -ps / 2, ps, ps);
    if (['kaget', 'panik', 'bangga'].includes(st.emo)) { ctx.fillStyle = '#ffffff'; const o = (Math.floor(t * 10) % 2) * 20; for (let yy = -ps / 2 + o; yy < ps / 2; yy += 40) ctx.fillRect(-ps / 2, yy, ps, 10); }
    // mouth flap while this line's voice plays (whole-frame toggles, ~8 per second, rests on pauses)
    const talking = st.vo && t >= st.vo.t0 && t < st.vo.t1 && Math.floor((t - st.vo.t0) * 8) % 2 === 0 && Math.floor((t - st.vo.t0) * 1.3) % 4 !== 3;
    const pc = portrait(c, st.emo, !!talking);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pc, 1, 1, 40, 40, -ps / 2, -ps / 2, ps, ps);
    for (const f of portraitFx(st.emo)) ctx.drawImage(f.cv, -ps / 2 + (f.x - 1) * 5, -ps / 2 + (f.y - 1) * 5, f.cv.width * 5, f.cv.height * 5);
    ctx.restore();
    // name + emotion tag
    const nf = fitLines(ctx, c.name.toUpperCase(), F.title, 230, 1, 20, 12);
    shadowText(ctx, nf.lines[0], px0 + ps / 2, py0 + ps + 40, F.title(nf.size), COL.gold, 'center', 3);
    if (st.emo && st.emo !== 'normal') {
      const lab = (st.emoLabel || st.emo).toUpperCase() + '!';
      ctx.font = F.body(24, 700); const tw = ctx.measureText(lab).width + 20;
      const bx = px0 + ps - tw + 10, by = py0 + ps - 22;
      ctx.fillStyle = '#2b1d3a'; ctx.fillRect(bx - 3, by - 3, tw + 6, 36); ctx.fillStyle = '#ffd84a'; ctx.fillRect(bx, by, tw, 30);
      ctx.textAlign = 'left'; ctx.fillStyle = '#2b1d3a'; ctx.fillText(lab, bx + 10, by + 23);
    }
  } else {
    tx = DLG.x + 50;
    shadowText(ctx, st.label || '★ NARASI', tx, DLG.y + 64, F.title(20), COL.gold, 'left', 3);
  }
  // Indonesian (main), typed
  const maxW = TEXT_R - tx;
  const top = DLG.y + (narr ? 86 : 40);
  const idF = fitLines(ctx, st.id, (s) => F.title(s), maxW, narr ? 3 : 5, 32, 24);
  const n = Math.ceil(frac * chars(st.id));
  const lh = idF.size * 1.5;
  typed(idF.lines, n).forEach((l, i) => shadowText(ctx, l, tx, top + idF.size + 6 + i * lh, F.title(idF.size), '#ffffff', 'left', 4));
  // separator + translations, typed at the same pace
  const sepY = DLG.y + 296;
  ctx.fillStyle = '#ffffff';
  for (let x = DLG.x + 40; x < DLG.x + DLG.w - 40; x += 16) ctx.fillRect(x, sepY, 8, 3);
  let y = sepY + 14;
  const tags = { en: 'EN', es: 'ES', zh: '中' };
  for (const lang of ['en', 'es', 'zh']) {
    const s = st[lang]; if (!s) continue;
    const f = lang === 'zh' ? F.cjk(30) : F.body(28, 500);
    const L = wrap(ctx, s, f, TEXT_R - (DLG.x + 110)).slice(0, 2);
    const nn = Math.ceil(frac * chars(s));
    ctx.fillStyle = COL.edge; ctx.fillRect(DLG.x + 40, y + 6, 54, 30);
    ctx.font = lang === 'zh' ? F.cjk(26) : F.title(14); ctx.textAlign = 'center'; ctx.fillStyle = COL[lang]; ctx.fillText(tags[lang], DLG.x + 67, y + (lang === 'zh' ? 31 : 28));
    typed(L, nn).forEach((l, i) => shadowText(ctx, l, DLG.x + 110, y + 30 + i * 36, f, COL[lang], 'left', 2));
    y += L.length * 36 + 12;
  }
  // "next" arrow when typed
  if (frac >= 1 && Math.floor(t * 3) % 2 === 0) { ctx.fillStyle = '#ffffff'; const ax = DLG.x + DLG.w - 70, ay = DLG.y + DLG.h - 46; ctx.fillRect(ax, ay, 24, 6); ctx.fillRect(ax + 6, ay + 6, 12, 6); }
}

// ------------------------------------------------------------------ HUD
function drawHUD(ctx, t, hp) {
  win(ctx, HUD.x, HUD.y, HUD.w, HUD.h);
  ctx.fillStyle = '#ffd84a'; ctx.fillRect(HUD.x + 26, HUD.y + 24, 132, 40);
  ctx.font = F.title(18); ctx.textAlign = 'center'; ctx.fillStyle = '#2b1d3a'; ctx.fillText(TL.ep || 'EP', HUD.x + 92, HUD.y + 53);
  const tf = fitLines(ctx, TL.title, F.title, 560, 1, 26, 14);
  shadowText(ctx, tf.lines[0], HUD.x + 176, HUD.y + 56, F.title(tf.size), '#ffffff', 'left', 3);
  const q = fitLines(ctx, 'QUEST: ' + (TL.quest || ''), (s) => F.body(s, 600), 690, 1, 28, 18);
  shadowText(ctx, q.lines[0], HUD.x + 28, HUD.y + 96, F.body(q.size, 600), COL.gold, 'left', 2);
  if (hp !== null && hp !== undefined) {
    const hs = sprite('heart', EMOTE.heart), he = sprite('heart0', EMOTE.heart.map((r) => r.replace(/R/g, 'G').replace(/W/g, 'G')));
    for (let i = 0; i < 3; i++) { ctx.imageSmoothingEnabled = false; ctx.drawImage(i < hp ? hs : he, HUD.x + HUD.w - 200 + i * 60, HUD.y + 24, hs.width * 5, hs.height * 5); }
  }
}

// ------------------------------------------------------------------ transitions
function drawGame(ctx, sc, t) {
  const ws = drawWorld(sc, t);
  // shake from steps
  let sx = 0, sy = 0;
  for (const st of sc.steps) if (st.shake && t >= st.t0 && t - st.t0 < 0.7) { const a = st.shake * 6 * (1 - (t - st.t0) / 0.7); sx += Math.sin(t * 80) * a; sy += Math.cos(t * 67) * a; }
  win(ctx, GW.x - 14, GW.y - 14, GW.w + 28, GW.h + 28);
  ctx.save(); ctx.beginPath(); ctx.rect(GW.x, GW.y, GW.w, GW.h); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(worldCv, 0, CROP_Y, WORLD_W, WORLD_H - CROP_Y, GW.x + Math.round(sx), GW.y + Math.round(sy), GW.w, GW.h);
  // scene-in transition
  const age = t - sc.t0;
  if (sc.trans === 'rewind' && age < sc.transT) {
    const p = age / sc.transT;
    for (let i = 0; i < 7; i++) { const yy = GW.y + 5 * Math.floor(hash01(i + Math.floor(t * 15), 31) * GW.h / 5); ctx.fillStyle = i % 2 ? '#ffffff' : snap('#bfeaff'); ctx.fillRect(GW.x, yy, GW.w, 5 + (i % 3) * 5); }
    if (Math.floor(t * 4) % 2 === 0) shadowText(ctx, '◀◀ REWIND', GW.x + 40, GW.y + 80, F.title(34), '#ffffff', 'left', 4);
  }
  // overlays
  for (const st of sc.steps) {
    if (t < st.t0 || t >= st.t1) continue;
    if (st.k === 'banner') drawBanner(ctx, st, t);
    if (st.k === 'menu') drawMenu(ctx, st, t);
    if (st.k === 'tips') drawTips(ctx, st, t);
  }
  ctx.restore();
  return ws;
}

// ------------------------------------------------------------------ ending card
function drawEnding(ctx, t) {
  const e = TL.ending, age = t - e.t0;
  win(ctx, GW.x - 14, GW.y - 14, GW.w + 28, GW.h + 28, { top: '#6a52c8' });
  const cx = GW.x + GW.w / 2;
  const k = (d) => E.outBack(clamp((age - d) / 0.35));
  ctx.save();
  const lines = [
    [0.0, 'TERIMA KASIH', F.title(44), COL.gold, 96],
    [0.15, 'SUDAH BERMAIN!', F.title(44), COL.gold, 160],
    [0.5, 'Dibuat oleh dr. Cahya', F.body(46, 700), '#ffffff', 270],
    [0.7, 'legawa.com', F.title(40), '#9be7ff', 350],
    [0.9, 'IG @bhyllabus  ·  TikTok @legawa.com', F.body(34, 600), '#ffffff', 420],
  ];
  for (const [d, s, f, c, y] of lines) { if (age < d) continue; shadowText(ctx, s, cx, GW.y + y, f, snap(c), 'center', 5); }
  // the cast waves along the bottom
  const ids = Object.keys(CAST).slice(0, 6);
  ids.forEach((id, i) => {
    const s = overworld(charOf(id), 'down', Math.floor(t * 4 + i) % 2 ? 'walk1' : 'idle');
    const x = GW.x + 120 + i * ((GW.w - 240) / Math.max(1, ids.length - 1)) - 40, y = GW.y + 470 + Math.round(Math.abs(Math.sin(t * 5 + i)) * -12);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(s, x, y, s.width * 5, s.height * 5);
  });
  const disc = TL.disclaimer || 'Konten edukasi umum. Ikuti SPO & kebijakan fasilitas kesehatan Anda.';
  const L = wrap(ctx, disc, F.body(24, 500), GW.w - 120);
  L.forEach((l, i) => shadowText(ctx, l, cx, GW.y + GW.h - 70 + i * 28 - (L.length - 1) * 28, F.body(24, 500), snap('#e6ddff'), 'center', 2));
  ctx.restore();
  // dialogue box: closing line in 4 languages
  drawDialog(ctx, { steps: [e.line] }, t);
}

// ------------------------------------------------------------------ gamepad (decor; buttons press with the action)
function padState(sc, t) {
  const st = { dir: null, a: false, b: false };
  if (!sc) return st;
  for (const s of sc.steps) {
    if (s.k === 'move' && t >= s.t0 && t < s.t1) {
      const p = s.path; const [x0, y0] = p[0], [x1, y1] = p[p.length - 1];
      st.dir = Math.abs(x1 - x0) > Math.abs(y1 - y0) ? (x1 > x0 ? 'right' : 'left') : (y1 > y0 ? 'down' : 'up');
    }
    if (s.k === 'menu') { for (const [ct, i] of s.cursor.slice(1)) if (t >= ct && t < ct + 0.15) st.dir = 'down'; if (t >= s.selT && t < s.selT + 0.18) st.a = true; }
    if ((s.k === 'say' || s.k === 'narrate') && t >= s.t0 && t < s.t0 + 0.15) st.a = true;
    if (s.k === 'fx' && s.fx === 'spray' && s.on !== false && t >= s.t0 && t < s.t0 + 0.4) st.b = true;
  }
  return st;
}
function drawPad(ctx, sc, t) {
  const st = padState(sc, t);
  const y0 = 1580;
  // body
  ctx.fillStyle = '#2b1d3a'; ctx.fillRect(60, y0, 960, 300);
  ctx.fillStyle = '#c9c3e6'; ctx.fillRect(66, y0 + 6, 948, 288);
  ctx.fillStyle = '#ddd8f5'; ctx.fillRect(66, y0 + 6, 948, 20);
  // d-pad
  const cx = 230, cy = y0 + 150, a = 46;
  const cell = (x, y, on) => { ctx.fillStyle = '#2b1d3a'; ctx.fillRect(x - a / 2 - 4, y - a / 2 - 4, a + 8, a + 8); ctx.fillStyle = on ? '#6a5a8a' : '#3f3556'; ctx.fillRect(x - a / 2, y - a / 2 + (on ? 4 : 0), a, a - (on ? 4 : 0)); };
  cell(cx, cy, false); cell(cx, cy - a, st.dir === 'up'); cell(cx, cy + a, st.dir === 'down'); cell(cx - a, cy, st.dir === 'left'); cell(cx + a, cy, st.dir === 'right');
  ctx.fillStyle = '#3f3556'; ctx.fillRect(cx - a / 2, cy - a / 2, a, a);
  // A / B
  const btn = (x, y, on, lab) => { ctx.fillStyle = '#2b1d3a'; ctx.beginPath(); ctx.arc(x, y, 44, 0, M.TAU); ctx.fill(); ctx.fillStyle = on ? '#b8283c' : '#e8413c'; ctx.beginPath(); ctx.arc(x, y + (on ? 4 : 0), 38, 0, M.TAU); ctx.fill(); if (!on) { ctx.fillStyle = '#ff8a8a'; ctx.fillRect(x - 18, y - 22, 14, 8); } shadowText(ctx, lab, x, y + 76, F.title(20), '#2b1d3a', 'center', 0); };
  btn(720, y0 + 170, st.b, 'B'); btn(840, y0 + 120, st.a, 'A');
  // start/select
  for (const [x, lab] of [[420, 'SELECT'], [560, 'START']]) { ctx.fillStyle = '#2b1d3a'; ctx.fillRect(x - 46, y0 + 216, 92, 22); ctx.fillStyle = '#7a7296'; ctx.fillRect(x - 42, y0 + 219, 84, 16); shadowText(ctx, lab, x, y0 + 268, F.title(14), '#2b1d3a', 'center', 0); }
  shadowText(ctx, 'legawa.com', 490, y0 + 80, F.title(22), '#5a4a9a', 'center', 0);
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#9d95c4'; ctx.fillRect(920 + i * 18, y0 + 210, 8, 60); }
}

// ------------------------------------------------------------------ film
M.film({
  fonts: [F.title(20), F.body(40, 400), F.body(40, 500), F.body(40, 600), F.body(40, 700), F.cjk(32)],
  samples: 1,
  draw(ctx, u, t) {
    ctx.imageSmoothingEnabled = false;
    const sc = sceneAt(t);
    const inEnd = !sc && t >= TL.ending.t0;
    const mood = inEnd ? 'ending' : (sc ? (sc.steps.filter((s) => s.mood && s.t0 <= t).pop()?.mood || sc.mood) : 'upbeat');
    background(ctx, t, mood);
    if (inEnd) { drawHUD(ctx, t, null); drawEnding(ctx, t); }
    else if (sc) {
      const ws = drawGame(ctx, sc, t);
      drawHUD(ctx, t, ws.hp);
      drawDialog(ctx, sc, t);
    }
    drawPad(ctx, sc, t);
    // AI label (always visible, left, between the dialogue box and the pad)
    shadowText(ctx, 'Dibuat dengan bantuan AI', DLG.x + 12, DLG.y + DLG.h + 34, F.body(26, 700), '#4a3a6a', 'left', 0);
  },
});
