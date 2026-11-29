// rooms.js: tile rooms for the 192x160 px game world (12 x 10 tiles of 16 px).
// A room = { floor, wall, props: [{ p: <prop>, x: <tile>, y: <tile> }] }. Presets below; a spec
// scene may give its own "props" (and floor/wall) to override a preset.
import { propSprite, propSize } from './props.js';
import { blit } from './pixel.js';

export const TW = 16, WORLD_W = 192, WORLD_H = 160;

const FLOORS = {
  keramik: ['#f6f1e4', '#ebe3cf', '#d9ceb5'],
  mint: ['#d7f5e6', '#c2ecd6', '#a9d9bf'],
  biru: ['#dcecff', '#c8defa', '#aac6ef'],
  kayu: ['#e9b77d', '#d9a066', '#b9824c'],
  rumput: ['#8fdc72', '#7ccb62', '#5fae4c'],
  beton: ['#d6d6de', '#c4c4ce', '#a9a9b6'],
};
const WALLS = {
  krem: ['#fff2cf', '#f3dfb0', '#7fb8d9'],
  mint: ['#c9f2e2', '#a6e2cb', '#2fc2b0'],
  biru: ['#d6e6ff', '#b5ceff', '#5b6ee8'],
  pink: ['#ffe0ec', '#ffc6dc', '#e8578a'],
  kuning: ['#fff6b8', '#ffe782', '#f59a3a'],
};

// presets live in assets/rooms.json (tools/plan.py resolves them into timeline.json)

// hash for deterministic tile variation
const hv = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export function drawRoom(ctx, room, custom = {}) {
  const fl = FLOORS[room.floor] || FLOORS.keramik;
  for (let ty = 0; ty < 10; ty++) for (let tx = 0; tx < 12; tx++) {
    const x = tx * TW, y = ty * TW;
    if (room.floor === 'rumput') {
      ctx.fillStyle = fl[0]; ctx.fillRect(x, y, TW, TW);
      const h = hv(tx, ty);
      ctx.fillStyle = fl[2];
      for (let k = 0; k < 4; k++) { const px = (h >> (k * 4)) & 15, py = (h >> (k * 4 + 16)) & 15; ctx.fillRect(x + px, y + py, 1, 2); }
      if (h % 7 === 0) { ctx.fillStyle = h % 2 ? '#ffffff' : '#ffd84a'; ctx.fillRect(x + (h & 11), y + ((h >> 5) & 11), 2, 2); ctx.fillStyle = '#ff8fbf'; ctx.fillRect(x + (h & 11) + 1, y + ((h >> 5) & 11) + 1, 1, 1); }
    } else if (room.floor === 'kayu') {
      ctx.fillStyle = (ty % 2) ? fl[0] : fl[1]; ctx.fillRect(x, y, TW, TW);
      ctx.fillStyle = fl[2]; ctx.fillRect(x, y + TW - 1, TW, 1);
      if ((tx + ty) % 3 === 0) ctx.fillRect(x + ((ty * 5) % 16), y, 1, TW);
    } else {
      ctx.fillStyle = (tx + ty) % 2 ? fl[0] : fl[1]; ctx.fillRect(x, y, TW, TW);
      ctx.fillStyle = fl[2]; ctx.fillRect(x, y, TW, 1); ctx.fillRect(x, y, 1, TW);
    }
  }
  if (room.wall && room.wall !== 'none') {
    const w = WALLS[room.wall] || WALLS.krem;
    ctx.fillStyle = w[0]; ctx.fillRect(0, 0, WORLD_W, 40);
    ctx.fillStyle = w[1]; for (let x = 0; x < WORLD_W; x += 8) ctx.fillRect(x, 0, 1, 40);
    ctx.fillStyle = w[2]; ctx.fillRect(0, 38, WORLD_W, 5);
    ctx.fillStyle = '#2b1d3a'; ctx.fillRect(0, 43, WORLD_W, 1);
  } else {
    // outdoor: a fence along the top
    ctx.fillStyle = '#bfeaff'; ctx.fillRect(0, 0, WORLD_W, 10);
    for (let x = 2; x < WORLD_W; x += 10) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, 6, 5, 16); ctx.fillStyle = '#2b1d3a'; ctx.fillRect(x - 1, 6, 1, 16); ctx.fillRect(x + 5, 6, 1, 16); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 10, WORLD_W, 3); ctx.fillRect(0, 17, WORLD_W, 3);
  }
}

// draw props sorted by their bottom edge (so later rows overlap earlier ones)
export function propList(props, custom = {}) {
  return (props || []).map((o) => {
    const [w, h] = propSize(o.p, custom);
    return { ...o, px: Math.round(o.x * TW), py: Math.round(o.y * TW), w, h };
  });
}
export function drawProp(ctx, o, custom = {}, opts = {}) {
  const s = propSprite(o.p, custom);
  if (s) blit(ctx, s, o.px + (opts.dx || 0), o.py + (opts.dy || 0), { flip: !!o.flip, alpha: opts.alpha ?? 1 });
}
