'use strict';

/* Hollow Vigil — visual layer, part 1.
   Loaded after the game scripts so these drawing functions replace the plain
   originals. Nothing here touches game logic or collision. */

// ---------------------------------------------------------------- colour
function hvRgb(hex) {
  if (!hex || hex[0] !== '#') return [255, 255, 255];
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function hvHex(r, g, b) {
  const p = v => { const s = Math.max(0, Math.min(255, Math.round(v))).toString(16); return s.length < 2 ? '0' + s : s; };
  return '#' + p(r) + p(g) + p(b);
}
function hvShade(hex, amt) {
  const c = hvRgb(hex);
  const m = v => (amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  return hvHex(m(c[0]), m(c[1]), m(c[2]));
}
function hvMix(a, b, t) {
  const A = hvRgb(a), B = hvRgb(b);
  return hvHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function hvRgba(hex, a) {
  const c = hvRgb(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
function hvRand(a, b) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul((b | 0) + 0x9e3779b9, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function hvGlow(x, y, r, color, alpha) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, hvRgba(color, alpha));
  gr.addColorStop(0.45, hvRgba(color, alpha * 0.32));
  gr.addColorStop(1, hvRgba(color, 0));
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = prev;
}
function hvShadowBlob(x, y, rx, ry, a) {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = a;
  ctx.fillStyle = '#04050a';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = prev;
}

// ---------------------------------------------------------------- pixel font
const HV_FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..##.', '..##.'],
  ',': ['.....', '.....', '.....', '.....', '..##.', '..#..', '.#...'],
  ':': ['.....', '..##.', '..##.', '.....', '..##.', '..##.', '.....'],
  ';': ['.....', '..##.', '..##.', '.....', '..##.', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '\\': ['#....', '#....', '.#...', '..#..', '...#.', '....#', '....#'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '#.##.', '#.##.'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  '·': ['.....', '.....', '.....', '..##.', '..##.', '.....', '.....'],
  '—': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '×': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....'],
  '↓': ['..#..', '..#..', '..#..', '#####', '.###.', '..#..', '.....'],
  '↑': ['.....', '..#..', '.###.', '#####', '..#..', '..#..', '..#..'],
  '▶': ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  '◀': ['....#', '...##', '..###', '.####', '..###', '...##', '....#']
};

function hvScale(size) {
  return Math.max(1, Math.min(7, Math.floor((size || 7) / 7)));
}

function textWidth(s, size) {
  s = String(s == null ? '' : s);
  return s.length ? (s.length * 6 - 1) * hvScale(size) : 0;
}

// Crisp bitmap text. Rows are merged into runs so one glyph costs ~10 rects.
function text(s, x, y, size, color, align) {
  s = String(s == null ? '' : s);
  const sc = hvScale(size);
  const w = textWidth(s, size);
  let cx = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const cy = Math.round(y);
  for (let i = 0; i < s.length; i++) {
    let ch = s[i];
    if (ch === '\t') continue;
    let g = HV_FONT[ch];
    if (!g) g = HV_FONT[ch.toUpperCase()];
    if (!g) { cx += 6 * sc; continue; }
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      let c = 0;
      while (c < 5) {
        if (row[c] === '#') {
          let e = c;
          while (e < 5 && row[e] === '#') e++;
          if (sc >= 2) rect(cx + (c * sc) + 1, cy + r * sc + 1, (e - c) * sc, sc, 'rgba(0,0,0,0.5)');
          rect(cx + c * sc, cy + r * sc, (e - c) * sc, sc, color);
          c = e;
        } else c++;
      }
    }
    cx += 6 * sc;
  }
}

// ---------------------------------------------------------------- ambience
const HV_AMBIENCE = [
  { k: 'ash', c: '#d6dded', n: 24, s: 14 },
  { k: 'drop', c: '#8fd8d0', n: 16, s: 62 },
  { k: 'ember', c: '#ff9a4d', n: 30, s: 24 },
  { k: 'snow', c: '#e6f6ff', n: 42, s: 26 },
  { k: 'spore', c: '#c8f06a', n: 24, s: 10 },
  { k: 'bubble', c: '#67e0d2', n: 18, s: 20 },
  { k: 'spark', c: '#ffd9a0', n: 22, s: 34 },
  { k: 'dust', c: '#e6c27a', n: 26, s: 9 },
  { k: 'rain', c: '#a8c8ff', n: 38, s: 300 },
  { k: 'ember', c: '#ff5c2b', n: 38, s: 30 },
  { k: 'void', c: '#c48dff', n: 22, s: 13 },
  { k: 'glass', c: '#eaf6ff', n: 24, s: 20 },
  { k: 'ash', c: '#ffd76a', n: 30, s: 16 }
];

function hvAmbience(g) {
  const a = HV_AMBIENCE[g.levelIndex % HV_AMBIENCE.length];
  const t = g.time;
  const seed = g.levelIndex * 17 + 3;
  ctx.globalAlpha = 1;
  for (let i = 0; i < a.n; i++) {
    const r1 = hvRand(i + seed, 11), r2 = hvRand(i + seed, 29), r3 = hvRand(i + seed, 47);
    let x, y, w2 = 1, h2 = 1;
    if (a.k === 'rain') {
      x = (r1 * (W + 60) + t * 42) % (W + 60) - 30;
      y = (r2 * (H + 80) + t * a.s) % (H + 80) - 40;
      w2 = 1; h2 = 5;
    } else if (a.k === 'drop') {
      x = r1 * W;
      y = (r2 * H + t * a.s) % H;
      w2 = 1; h2 = 3;
    } else {
      x = (r1 * (W + 40) + Math.sin(t * 0.6 + i) * 12 + t * (a.k === 'ember' ? 6 : 3)) % (W + 40) - 20;
      y = (r2 * H - t * a.s * (0.3 + r3 * 0.7)) % (H + 30);
      if (y < -10) y += H + 30;
      if (a.k === 'snow' || a.k === 'spore') w2 = 1, h2 = 1;
    }
    const flick = 0.35 + 0.5 * Math.abs(Math.sin(t * 2.2 + i * 1.7));
    ctx.globalAlpha = 0.18 + flick * 0.5;
    rect(x, y, w2, h2, a.c);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- wall props
function hvTorch(x, y, accent, t, seed) {
  const fl = Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 13.7 + seed * 2) * 0.5;
  hvGlow(x, y - 6, 54 + fl * 6, accent, 0.20);
  // bracket
  rect(x - 1, y - 2, 2, 12, '#2a2118');
  rect(x - 4, y + 9, 8, 2, '#3a2d20');
  // bowl
  rect(x - 3, y - 4, 6, 3, '#4b3a28');
  rect(x - 3, y - 4, 6, 1, '#7d6242');
  // flame
  rect(x - 2, y - 9 + fl, 4, 6, '#ff8a3d');
  rect(x - 1, y - 13 + fl, 2, 6, '#ffcf80');
  rect(x - 1, y - 15 + fl * 1.4, 1, 3, '#fff4d0');
  ctx.globalAlpha = 0.25 + Math.abs(fl) * 0.2;
  rect(x - 4, y - 20, 8, 20, hvRgba(accent, 0.35));
  ctx.globalAlpha = 1;
}

function hvBanner(x, y, accent, t, seed) {
  const sway = Math.sin(t * 1.3 + seed) * 2;
  const w = 16, h = 54;
  // rod
  rect(x - 9, y - 3, 18, 2, '#241c14');
  rect(x - 9, y - 3, 18, 1, '#453522');
  rect(x - 9, y - 1, 18, 1, 'rgba(0,0,0,0.4)');
  for (let r = 0; r < h; r += 2) {
    const k = r / h;
    const off = Math.round(Math.sin(k * 2.4 + t * 1.1 + seed) * 1.6 + sway * k);
    const wid = Math.round(w * (1 - k * 0.16));
    if (k > 0.78 && Math.sin(r * 1.7 + seed) > 0.45) continue; // tattered hem
    const cloth = hvMix(accent, '#0f0c14', 0.80 - k * 0.06);
    rect(x - wid / 2 + off, y + r, wid, 2, cloth);
    rect(x - wid / 2 + off, y + r, 1, 2, hvMix(accent, '#0f0c14', 0.58));
    if (r % 10 === 0) rect(x - wid / 2 + off, y + r, wid, 1, 'rgba(0,0,0,0.3)');
  }
  // sigil
  const off2 = Math.round(sway * 0.8);
  rect(x - 1 + off2, y + 16, 2, 12, hvRgba(accent, 0.30));
  rect(x - 6 + off2, y + 21, 12, 2, hvRgba(accent, 0.30));
  rect(x - 1 + off2, y + 14, 3, 2, hvRgba(accent, 0.45));
}

function hvWallProps(g) {
  const def = g.level.def;
  const lv = g.level;
  const t = g.time;
  // torches every ~230px along the corridor
  for (let i = 0; i < 16; i++) {
    const x = 150 + i * 232 + Math.round(hvRand(i, g.levelIndex + 1) * 90);
    if (x > lv.arenaStart - 40) break;
    if (x < g.cam.x - 80 || x > g.cam.x + W + 80) continue;
    hvTorch(x, lv.groundY - 92, def.accent, t, i);
  }
  // banners in the arena
  for (let i = 0; i < 3; i++) {
    const x = lv.arenaStart + 90 + i * 170;
    if (x < g.cam.x - 60 || x > g.cam.x + W + 60) continue;
    hvBanner(x, 70, def.accent, t, i + 4);
  }
  // hanging chains
  for (let i = 0; i < 10; i++) {
    const x = 90 + i * 260 + Math.round(hvRand(i, g.levelIndex + 9) * 120);
    if (x < g.cam.x - 40 || x > g.cam.x + W + 40) continue;
    const len = 40 + Math.round(hvRand(i, 5) * 70);
    for (let y = 24; y < 24 + len; y += 5) rect(x, y, 1, 3, 'rgba(120,132,156,0.35)');
  }
}

// ---------------------------------------------------------------- background
function hvBgLayer(g, factor, color, seed, count, minH, maxH, glowColor) {
  const lv = g.level, def = lv.def;
  const cam = g.cam.x * factor;
  for (let i = 0; i < count; i++) {
    const r1 = hvRand(i + seed, g.levelIndex + 2), r2 = hvRand(i + seed, 71), r3 = hvRand(i + seed, 113);
    const x = Math.round(i * (1500 / count) + r1 * 180 - cam);
    if (x < -220 || x > W + 220) continue;
    const w = 54 + Math.round(r2 * 58);
    const h = minH + Math.round(r3 * (maxH - minH));
    const y = lv.groundY - h;
    // column
    rect(x, y + 18, w, h - 18, color);
    rect(x, y + 18, 3, h - 18, hvShade(color, 0.08));
    rect(x + w - 3, y + 18, 3, h - 18, hvShade(color, -0.25));
    // arch head
    const steps = Math.max(3, Math.round(w / 8));
    for (let s2 = 0; s2 < steps; s2++) {
      const inset = Math.round((s2 / steps) * (w / 2 - 4));
      rect(x + inset, y + 18 - s2 * 3, w - inset * 2, 3, hvShade(color, 0.04));
    }
    // inner void
    rect(x + 9, y + 26, w - 18, h - 30, hvShade(color, -0.42));
    // lit window
    if (r3 > 0.55 && glowColor) {
      const wy = y + 34 + Math.round(r2 * 24);
      rect(x + 14, wy, Math.max(4, w - 28), 10, hvRgba(glowColor, 0.16));
      hvGlow(x + w / 2, wy + 5, 26, glowColor, 0.08);
    }
    // doorway shadow at the base
    rect(x + 6, lv.groundY - 30, w - 12, 30, hvShade(color, -0.5));
  }
  void def;
}

function drawBackground(g) {
  const def = g.level.def;
  const t = g.time;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, hvShade(def.sky[0], -0.35));
  sky.addColorStop(0.45, def.sky[0]);
  sky.addColorStop(0.82, hvMix(def.sky[0], def.sky[1], 0.7));
  sky.addColorStop(1, hvShade(def.sky[1], -0.15));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // celestial body
  const mx = W * 0.76 - g.cam.x * 0.03;
  const my = 74;
  hvGlow(mx, my, 120, def.accent, 0.10);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = hvMix(def.accent, def.sky[1], 0.35);
  ctx.beginPath();
  ctx.arc(mx, my, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(mx - 6, my - 5, 20, 0, Math.PI * 2);
  ctx.fillStyle = hvShade(def.accent, 0.35);
  ctx.fill();
  ctx.globalAlpha = 1;

  // stars / far dust
  for (let i = 0; i < 80; i++) {
    const r1 = hvRand(i, g.levelIndex * 5 + 7), r2 = hvRand(i, 23), r3 = hvRand(i, 41);
    const x = ((r1 * (W + 60) - g.cam.x * 0.05) % (W + 60) + W + 60) % (W + 60) - 30;
    const y = 4 + r2 * 170;
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.5 + i * 0.7));
    ctx.globalAlpha = 0.10 + tw * 0.45 * (0.4 + r3 * 0.6);
    rect(x, y, r3 > 0.85 ? 2 : 1, r3 > 0.85 ? 2 : 1, '#e8f0ff');
  }
  ctx.globalAlpha = 1;

  // hazy fog band
  const fog = ctx.createLinearGradient(0, H * 0.36, 0, H * 0.86);
  fog.addColorStop(0, hvRgba(def.sky[1], 0));
  fog.addColorStop(0.55, hvRgba(def.sky[1], 0.16));
  fog.addColorStop(1, hvRgba(def.sky[1], 0.30));
  ctx.fillStyle = fog;
  ctx.fillRect(0, H * 0.36, W, H * 0.5);

  hvBgLayer(g, 0.12, hvMix(def.far, def.sky[0], 0.58), 3, 12, 86, 158, def.accent);
  hvBgLayer(g, 0.27, hvMix(def.mid, def.sky[0], 0.30), 11, 9, 62, 126, def.accent);

  // horizon haze so the far towers sink into the distance
  const haze = ctx.createLinearGradient(0, H * 0.30, 0, H * 0.82);
  haze.addColorStop(0, hvRgba(def.sky[1], 0.05));
  haze.addColorStop(0.7, hvRgba(def.sky[1], 0.30));
  haze.addColorStop(1, hvRgba(def.sky[1], 0.46));
  ctx.fillStyle = haze;
  ctx.fillRect(0, H * 0.30, W, H * 0.56);

  // god rays from the upper right
  ctx.globalAlpha = 0.032;
  ctx.fillStyle = hvShade(def.accent, 0.2);
  for (let i = 0; i < 3; i++) {
    const x0 = 300 + i * 88;
    ctx.beginPath();
    ctx.moveTo(x0, -10);
    ctx.lineTo(x0 + 46, -10);
    ctx.lineTo(x0 - 90 + 60, H);
    ctx.lineTo(x0 - 150, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- platforms
function hvLedge(g, p, def) {
  const wood = '#4a3524';
  rect(p.x, p.y, p.w, p.h, hvShade(wood, -0.25));
  rect(p.x, p.y, p.w, 4, hvShade(wood, 0.18));
  rect(p.x, p.y, p.w, 1, hvShade(wood, 0.45));
  rect(p.x, p.y + 4, p.w, 1, hvShade(wood, -0.05));
  for (let x = p.x + 16; x < p.x + p.w - 4; x += 18) rect(x, p.y + 1, 1, p.h - 1, 'rgba(0,0,0,0.4)');
  // iron caps
  rect(p.x, p.y - 1, 4, p.h + 2, '#5b6272');
  rect(p.x, p.y - 1, 4, 1, '#9aa3b6');
  rect(p.x + p.w - 4, p.y - 1, 4, p.h + 2, '#5b6272');
  rect(p.x + p.w - 4, p.y - 1, 4, 1, '#9aa3b6');
  // chains up into the dark
  for (const cx of [p.x + 2, p.x + p.w - 2]) {
    for (let y = p.y - 14; y < p.y - 1; y += 5) rect(cx, y, 1, 3, 'rgba(150,162,184,0.4)');
  }
  // moss
  for (let x = p.x; x < p.x + p.w; x += 6) {
    const r = hvRand(Math.round(x * 0.37), Math.round(p.y));
    if (r > 0.62) rect(x, p.y + 4, 3, 1 + Math.floor(r * 4), hvRgba(def.accent, 0.22));
  }
  rect(p.x, p.y + p.h, p.w, 1, 'rgba(0,0,0,0.55)');
}

function drawPlats(g) {
  const def = g.level.def;
  for (const p of g.level.plats) {
    if (p.wall) continue;
    if (p.x + p.w < g.cam.x - 40 || p.x > g.cam.x + W + 40) continue;
    if (p.oneway) { hvLedge(g, p, def); continue; }

    rect(p.x, p.y, p.w, p.h, hvShade(def.stoneDark, -0.18));
    // brick courses
    const bh = 13, bw = 27;
    let row = 0;
    for (let by = p.y + 7; by < p.y + p.h - 2; by += bh) {
      const off = row % 2 ? 13 : 0;
      for (let bx = Math.floor((p.x - off) / bw) * bw + off; bx < p.x + p.w; bx += bw) {
        const x0 = Math.max(bx + 1, p.x);
        const x1 = Math.min(bx + bw - 1, p.x + p.w);
        if (x1 - x0 < 2) continue;
        const r = hvRand(Math.round(bx), Math.round(by));
        rect(x0, by + 1, x1 - x0, bh - 2, hvShade(def.stoneDark, -0.10 + r * 0.18));
        rect(x0, by + 1, x1 - x0, 1, hvShade(def.stoneDark, 0.12 + r * 0.10));
      }
      row++;
    }
    // top surface
    rect(p.x, p.y, p.w, 7, def.stone);
    rect(p.x, p.y, p.w, 2, hvShade(def.top, 0.22));
    rect(p.x, p.y + 6, p.w, 1, hvShade(def.stone, -0.35));
    // edge chips
    for (let x = p.x + 3; x < p.x + p.w - 2; x += 11) {
      const r = hvRand(Math.round(x), 9);
      if (r > 0.7) rect(x, p.y + 2, 3, 1, hvShade(def.top, -0.3));
      if (r > 0.94) rect(x, p.y + 3, 2, 2, hvShade(def.stone, -0.45));
    }
    // moss / hanging growth along the lip
    for (let x = p.x; x < p.x + p.w; x += 5) {
      const r = hvRand(Math.round(x * 0.29), 17);
      if (r > 0.68) {
        const len = 2 + Math.floor(r * 7);
        rect(x, p.y + 7, 2, len, hvRgba(def.accent, 0.20));
        if (r > 0.93) rect(x, p.y + 7 + len, 1, 2, hvRgba(def.accent, 0.3));
      }
    }
    // contact shadow under the lip
    rect(p.x, p.y + 7, p.w, 2, 'rgba(0,0,0,0.42)');
    // side cracks
    for (let y = p.y + 12; y < p.y + p.h - 6; y += 17) {
      const r = hvRand(Math.round(p.x), Math.round(y));
      if (r > 0.6) rect(p.x + 2 + Math.floor(r * 6), y, 1, 6, 'rgba(0,0,0,0.45)');
    }
  }
}

function drawFogWall(g) {
  const x = g.level.arenaStart - 12;
  const top = g.level.groundY - 130;
  const t = g.time;
  for (let y = top; y < g.level.groundY; y += 2) {
    const a = 0.14 + Math.sin(t * 5 + y * 0.16) * 0.08 + Math.sin(t * 2.3 + y * 0.05) * 0.05;
    ctx.globalAlpha = Math.max(0.04, a);
    rect(x - 6, y, 12, 2, '#dce8ff');
  }
  ctx.globalAlpha = 1;
  hvGlow(x, g.level.groundY - 60, 70, '#cfe2ff', 0.10);
  // rune band across the wall
  for (let y = top + 10; y < g.level.groundY - 10; y += 26) {
    ctx.globalAlpha = 0.35 + Math.sin(t * 3 + y) * 0.15;
    rect(x - 1, y, 3, 12, '#eaf3ff');
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- post
function hvPost(g) {
  const def = g.level ? g.level.def : null;
  // colour grade
  if (def) {
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = def.accent;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.26, W / 2, H * 0.52, H * 1.02);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.62, 'rgba(0,0,0,0.18)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // low health edge
  const p = g.player, run = g.run;
  if (p && run && !p.dead && g.mode === 'play') {
    const frac = p.hp / p.maxHp;
    if (frac < 0.34) {
      const pulse = 0.10 + Math.sin(g.time * 6) * 0.05;
      const low = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
      low.addColorStop(0, 'rgba(120,0,0,0)');
      low.addColorStop(1, 'rgba(150,10,10,' + (pulse + (0.34 - frac) * 0.5).toFixed(3) + ')');
      ctx.fillStyle = low;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // scanlines + grain
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.globalAlpha = 0.035;
  for (let i = 0; i < 40; i++) {
    const r1 = hvRand(i + Math.floor(g.time * 12), 3), r2 = hvRand(i, 7);
    rect(r1 * W, r2 * H, 2, 1, '#ffffff');
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- composition
function drawWorld(g) {
  drawBackground(g);

  const sx = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  const sy = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  ctx.save();
  ctx.translate(Math.round(-g.cam.x + sx), Math.round(sy));

  hvWallProps(g);
  drawPlats(g);
  if (g.fogActive && g.boss) drawFogWall(g);
  drawGate(g, g.level.gateOpen);
  for (const c of g.level.chests) drawChest(g, c);
  drawEmber(g, g.level.ember);
  for (const c of g.corpses) if (c.level === g.levelIndex) drawCorpse(g, c);
  for (const e of g.enemies) drawEnemy(g, e);
  if (g.boss) drawBoss(g, g.boss);
  drawProjectiles(g);
  drawPlayer(g, g.player);
  drawParticles(g);
  drawPrompts(g);

  ctx.restore();

  hvAmbience(g);
  hvPost(g);
}

// ---------------------------------------------------------------- HUD
let hvHudGhost = 1;

function hvBar(x, y, w, h, v, max, color, opts) {
  opts = opts || {};
  const f = clamp(v / (max || 1), 0, 1);
  rect(x - 1, y - 1, w + 2, h + 2, 'rgba(2,3,6,0.9)');
  rect(x, y, w, h, opts.track || '#171a22');
  rect(x, y, w, 1, 'rgba(0,0,0,0.55)');
  const gh = clamp(opts.ghost === undefined ? f : opts.ghost, 0, 1);
  if (gh > f) rect(x + w * f, y, w * (gh - f), h, 'rgba(255,235,210,0.55)');
  if (f > 0) {
    rect(x, y, w * f, h, color);
    rect(x, y, w * f, 1, hvRgba('#ffffff', 0.42));
    rect(x, y + h - 1, w * f, 1, hvRgba('#000000', 0.35));
    if (h > 7) rect(x, y + 2, w * f, 1, hvRgba('#ffffff', 0.14));
  }
  if (opts.ticks) {
    ctx.globalAlpha = 0.35;
    for (let i = 1; i < opts.ticks; i++) rect(x + (w / opts.ticks) * i, y, 1, h, '#05070b');
    ctx.globalAlpha = 1;
  }
  // end caps
  rect(x - 1, y - 1, 2, h + 2, hvShade(color, 0.4));
  rect(x + w - 1, y - 1, 2, h + 2, hvShade(color, -0.1));
}

function drawHUD(g) {
  const p = g.player, run = g.run;
  if (!p || !run) return;
  const hudY = TOUCH_UI ? 34 : 0;
  const accent = g.level.def.accent;

  hvHudGhost += (p.hp / p.maxHp - hvHudGhost) * 0.12;

  // ---- vitals plate
  const px = 10, py = 10 + hudY, pw = 232, ph = 66;
  rect(px, py, pw, ph, 'rgba(7,9,14,0.78)');
  rect(px, py, pw, 1, hvRgba(accent, 0.5));
  rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.7)');
  rect(px, py, 1, ph, hvRgba(accent, 0.28));
  rect(px + pw - 1, py, 1, ph, hvRgba(accent, 0.28));
  for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
    rect(cx, cy, 3, 3, hvRgba(accent, 0.55));
  }

  // hp
  const hpLow = p.hp / p.maxHp < 0.3;
  hvBar(px + 10, py + 9, 196, 13, p.hp, p.maxHp, hpLow ? '#c9352f' : '#9c2f2c', { ghost: hvHudGhost, ticks: 4 });
  const hpTxt = Math.ceil(p.hp) + ' / ' + p.maxHp;
  const htw = textWidth(hpTxt, 7);
  rect(px + 202 - htw - 8, py + 12, htw + 8, 9, 'rgba(8,4,6,0.55)');
  text(hpTxt, px + 198, py + 13, 7, '#ffeaea', 'right');

  // stamina + mana with glyphs
  rect(px + 10, py + 30, 4, 4, '#5fbf6a');
  hvBar(px + 18, py + 29, 150, 6, p.stam, p.maxStam, '#5aa85f', { track: '#131d16' });
  rect(px + 10, py + 40, 4, 4, '#4f8ce8');
  hvBar(px + 18, py + 39, 138, 6, p.mp, p.maxMp, '#4a7fd0', { track: '#101827' });

  // flasks
  for (let i = 0; i < run.maxFlasks; i++) {
    const fx = px + 12 + i * 10, fy = py + 49;
    const full = i < run.flasks;
    rect(fx + 1, fy, 4, 2, full ? '#c9a227' : '#2c2a24');
    rect(fx, fy + 2, 6, 7, full ? '#6e3a17' : '#1e1c19');
    rect(fx, fy + 2, 6, 1, full ? '#c9713a' : '#2a2824');
    rect(fx, fy + 8, 6, 1, 'rgba(0,0,0,0.5)');
    if (full) {
      rect(fx + 1, fy + 4, 4, 4, '#ffb35c');
      rect(fx + 2, fy + 4, 1, 3, '#fff0c0');
    }
  }
  text('FLASKS ' + run.flasks + '/' + run.maxFlasks, px + 18 + run.maxFlasks * 10, py + 51, 7, '#8b93a6');

  // ---- spell chip
  const sp = SPELLS[p.spell];
  if (sp) {
    const bx = 252, by = 10 + hudY, bw = 148, bh = 26;
    rect(bx, by, bw, bh, 'rgba(7,9,14,0.78)');
    rect(bx, by, bw, 1, hvRgba(sp.color, 0.65));
    rect(bx, by + bh - 1, bw, 1, 'rgba(0,0,0,0.7)');
    // rune diamond
    const cx = bx + 15, cy = by + 13;
    for (let r = 0; r < 7; r++) {
      const w2 = r < 4 ? 1 + r : 7 - r;
      rect(cx - w2 / 2, cy - 4 + r, w2, 1, sp.color);
    }
    hvGlow(cx, cy, 16, sp.color, 0.16);
    text(sp.name.toUpperCase(), bx + 28, by + 3, 14, sp.color);
    text(sp.cost + ' MP · ' + (TOUCH_UI ? 'SWAP SPELL' : 'F TO CAST'), bx + 28, by + 18, 7, '#7b8497');
  }

  // ---- run state
  const ngN = ngLevelNow();
  text('LEVEL ' + (g.levelIndex + 1) + ' / ' + LEVEL_TOTAL + (ngN > 0 ? '  ·  NG+' + ngN : ''), W - 14, 12 + hudY, 7, '#c9d2e4', 'right');
  text(run.gold + ' GOLD', W - 14, 24 + hudY, 8, '#e8bd63', 'right');
  if (g.corpses.length) {
    const tags = g.corpses.map(c => 'L' + (c.level + 1)).join(' ');
    text('GEAR AT ' + tags, W - 14, 38 + hudY, 7, '#ff9a6a', 'right');
  }
  if (!TOUCH_UI && g.mode === 'play' && !(g.boss && !g.boss.dead)) {
    text('[TAB] ARMAMENTS   [ESC] PAUSE', W - 14, H - 12, 7, 'rgba(190,202,224,0.7)', 'right');
  }

  // ---- boss bar
  if (g.boss && !g.boss.dead && g.boss.state !== 'intro') {
    const b = g.boss;
    const bw = 320, bx = W / 2 - bw / 2, by = H - 30 - (TOUCH_UI ? 62 : 0);
    rect(bx - 8, by - 22, bw + 16, 40, 'rgba(6,7,11,0.72)');
    rect(bx - 8, by - 22, bw + 16, 1, hvRgba(b.enraged ? '#ff4d3d' : b.color, 0.35));
    text(b.name.toUpperCase(), W / 2, by - 19, 8, b.enraged ? '#ffb0a4' : '#e6dced', 'center');
    hvBar(bx, by, bw, 8, b.hp, b.maxHp, b.enraged ? '#e03a2c' : '#93302c', { ticks: 5, ghost: b.hp / b.maxHp });
    if (b.enraged) {
      text('ENRAGED', W / 2, by + 12, 7, '#ff7a6a', 'center');
      ctx.globalAlpha = 0.08 + Math.sin(g.time * 5) * 0.04;
      rect(bx - 8, by - 22, bw + 16, 40, '#ff3b2b');
      ctx.globalAlpha = 1;
    }
  }
}

function drawBanner(g) {
  if (!g.banner) return;
  if (g.mode !== 'play') return;
  const b = g.banner;
  const a = clamp(b.t, 0, 1);
  ctx.globalAlpha = a;
  const tw = Math.max(textWidth(b.text, 14), b.sub ? textWidth(b.sub, 7) : 0);
  const w = tw + 52;
  const bh = b.sub ? 40 : 24;
  let y = 74 + hudShift();
  // on a small portrait phone the thumb pad starts high in the picture: fit
  // the banner in the free strip between the pads rather than under them
  const hs = (TOUCH_UI && window.__hudShift) ? window.__hudShift : null;
  const padTop = hs ? hs.padTop : 0;
  if (padTop && y - 8 + bh > padTop - 4 && hs.gapRight > hs.gapLeft) {
    const gapW = Math.max(80, hs.gapRight - hs.gapLeft - 8);
    const cx = (hs.gapLeft + hs.gapRight) / 2;
    const tSize = 12, sSize = 6;
    const fitLines = (str, size, maxW) => {
      const words = String(str).split(/\s+/).filter(Boolean);
      const out = [];
      let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (line && textWidth(test, size) > maxW) { out.push(line); line = w; }
        else line = test;
      }
      if (line) out.push(line);
      return out;
    };
    const inner = gapW - 12;
    const titleLines = fitLines(b.text, tSize, inner);
    const subLines = b.sub ? fitLines(b.sub, sSize, inner) : [];
    const maxW = Math.max(0,
      ...titleLines.map(l => textWidth(l, tSize)),
      ...subLines.map(l => textWidth(l, sSize)));
    const cbw = Math.max(50, Math.min(gapW, maxW + 14));
    const lineH = tSize + 3, subH = sSize + 4;
    const cbh = 8 + titleLines.length * lineH + subLines.length * subH;
    const top = Math.min(H - cbh - 2, Math.max(padTop + 8, 134));
    const col = b.color || '#e8bd63';
    rect(cx - cbw / 2, top, cbw, cbh, 'rgba(5,7,11,0.86)');
    rect(cx - cbw / 2, top, cbw, 1, col);
    rect(cx - cbw / 2, top, 1, cbh, hvRgba(col, 0.4));
    rect(cx + cbw / 2 - 1, top, 1, cbh, hvRgba(col, 0.4));
    let ty = top + 5;
    for (const l of titleLines) { text(l, cx, ty, tSize, col, 'center'); ty += lineH; }
    ty += 1;
    for (const l of subLines) { text(l, cx, ty, sSize, '#9aa3b2', 'center'); ty += subH; }
    ctx.globalAlpha = 1;
    return;
  }
  rect(W / 2 - w / 2, y - 8, w, bh, 'rgba(5,7,11,0.82)');
  rect(W / 2 - w / 2, y - 8, w, 1, b.color || '#e8bd63');
  rect(W / 2 - w / 2, y - 8, 1, bh, hvRgba(b.color || '#e8bd63', 0.4));
  rect(W / 2 + w / 2 - 1, y - 8, 1, bh, hvRgba(b.color || '#e8bd63', 0.4));
  for (const sx of [-1, 1]) {
    rect(W / 2 + sx * (w / 2 + 8), y + 4, 6, 1, hvRgba(b.color || '#e8bd63', 0.5));
    rect(W / 2 + sx * (w / 2 + 8), y + 4, 1, 10, hvRgba(b.color || '#e8bd63', 0.5));
  }
  text(b.text, W / 2, y, 14, b.color || '#e8bd63', 'center');
  if (b.sub) text(b.sub, W / 2, y + 18, 7, '#9aa3b2', 'center');
  ctx.globalAlpha = 1;
}

function hudShift() {
  return TOUCH_UI ? 34 : 0;
}

function drawBossIntro(g) {
  if (g.bossIntro <= 0 || !g.boss) return;
  const a = clamp(g.bossIntro / 1.8, 0, 1);
  ctx.globalAlpha = a;
  rect(0, H / 2 - 44, W, 96, 'rgba(4,5,9,0.55)');
  const bh = g.boss.enraged ? '#ff4d3d' : g.boss.color;
  rect(0, H / 2 - 38, W, 1, hvRgba(bh, 0.7));
  rect(0, H / 2 + 44, W, 1, hvRgba(bh, 0.7));
  // gothic end caps
  for (const sx of [80, W - 88]) {
    for (let i = 0; i < 8; i++) rect(sx + i, H / 2 - 38 + i, 2, 2, hvRgba(bh, 0.5));
  }
  text(g.boss.name.toUpperCase(), W / 2, H / 2 - 26, 21, '#ffd9cf', 'center');
  text('BOSS  ·  LEVEL ' + (g.levelIndex + 1), W / 2, H / 2 + 14, 7, '#d9a8a8', 'center');
  ctx.globalAlpha = 1;
}

function drawPrompts(g) {
  const p = g.player;
  if (!p || p.dead) return;
  const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
  const tag = (label, x, y, color) => {
    const w = textWidth(label, 7) + 14;
    rect(x - w / 2, y - 3, w, 13, 'rgba(4,6,10,0.8)');
    rect(x - w / 2, y - 3, w, 1, hvRgba(color, 0.8));
    text(label, x, y, 7, color, 'center');
  };
  for (const c of g.level.chests) {
    if (!c.opened && Math.abs(c.x - pcx) < 32 && Math.abs(c.y - pcy) < 46) {
      tag(TOUCH_UI ? 'USE · OPEN' : '[E] OPEN CHEST', c.x, c.y - 26, '#ffd76a');
    }
  }
  const em = g.level.ember;
  if (Math.abs(em.x - pcx) < 38 && Math.abs(em.y + 8 - pcy) < 50) {
    tag(em.used ? (TOUCH_UI ? 'USE · 25G FLASK' : '[G] BUY FLASK 25G') : (TOUCH_UI ? 'USE · REST' : '[E] REST AT EMBER'), em.x, em.y - 36, '#ffb35c');
  }
  if (g.level.gateOpen && Math.abs(g.level.gate.x - pcx) < 50) {
    tag(TOUCH_UI ? 'USE · ASCEND' : '[E] ASCEND', g.level.gate.x, g.level.gate.y - 22, '#ffd76a');
  }
}
