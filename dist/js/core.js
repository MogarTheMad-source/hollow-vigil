'use strict';

const W = 640, H = 360;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
ctx.imageSmoothingEnabled = false;

// A touchscreen laptop still has a mouse and a keyboard: treat it as a computer.
const TOUCH_UI = (function () {
  const touch = (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0) ||
    (typeof window !== 'undefined' && 'ontouchstart' in window);
  if (!touch) return false;
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const fine = window.matchMedia('(any-pointer: fine)').matches;
  return coarse && !fine;
})();

// ---------------- math ----------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, t, s) => (v < t ? Math.min(v + s, t) : Math.max(v - s, t));
const chance = p => Math.random() < p;

// ---- New Game+ helpers (js/ngplus.js owns the save state)
// The bonus is added to the base chance at roll time, so a saved base is never
// changed, and one roll can never receive it twice.
function ngLevelNow() {
  try {
    const ng = (typeof window !== 'undefined') ? window.__ng : null;
    if (ng && ng.worldLevel) return Math.max(0, ng.worldLevel() | 0);
    const s = (ng && ng.state) ? ng.state() : null;
    return s ? Math.max(0, s.level | 0) : 0;
  } catch (e) { return 0; }
}
function ngPersonalLevel() {
  try {
    const ng = (typeof window !== 'undefined') ? window.__ng : null;
    return (ng && ng.level) ? Math.max(0, ng.level() | 0) : 0;
  } catch (e) { return 0; }
}
function ngEventBonus() { return Math.min(0.03, ngLevelNow() * 0.005); }
function ngChance(base) { return Math.min(1, Math.max(0, Number(base) || 0) + ngEventBonus()); }
function ngBossMult() { return Math.pow(1.03, ngLevelNow()); }
function ngBossTier() { return Math.min(20, ngLevelNow()); }
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const sign = v => (v < 0 ? -1 : 1);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------------- input ----------------
const keys = {};
const just = {};
const mouse = { x: 0, y: 0, down: false, justDown: false, wheel: 0 };

window.addEventListener('keydown', e => {
  if (!e.repeat) just[e.code] = true;
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; });

function setMousePos(e) {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
}
canvas.addEventListener('pointermove', setMousePos);
canvas.addEventListener('pointerdown', e => {
  setMousePos(e);
  mouse.down = true;
  mouse.justDown = true;
  just.MouseLeft = true;
  e.preventDefault();
});
canvas.addEventListener('pointerup', e => { mouse.down = false; e.preventDefault(); });
canvas.addEventListener('pointercancel', () => { mouse.down = false; });
window.addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('wheel', e => { mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

const K = {
  left: () => !!(keys.KeyA || keys.ArrowLeft),
  right: () => !!(keys.KeyD || keys.ArrowRight),
  up: () => !!(keys.KeyW || keys.ArrowUp),
  down: () => !!(keys.KeyS || keys.ArrowDown),
  jumpHeld: () => !!keys.Space,
  jump: () => !!just.Space,
  light: () => !!(just.KeyJ || just.MouseLeft),
  heavy: () => !!(just.KeyK),
  roll: () => !!(just.ShiftLeft || just.ShiftRight || just.KeyL),
  cast: () => !!(just.KeyC),
  flask: () => !!(just.KeyX),
  interact: () => !!(just.KeyE),
  build: () => !!(just.Tab || just.KeyI),
  pause: () => !!(just.Escape),
  confirm: () => !!(just.Enter || just.Space || just.MouseLeft),
  s1: () => !!just.Digit1,
  s2: () => !!just.Digit2,
  s3: () => !!just.Digit3,
  scrollUp: () => !!(just.ArrowUp || just.KeyW) || mouse.wheel < 0,
  scrollDown: () => !!(just.ArrowDown || just.KeyS) || mouse.wheel > 0
};

function endFrameInput() {
  for (const k in just) delete just[k];
  mouse.justDown = false;
  mouse.wheel = 0;
}

// The words on a button prompt. A pad in hand shows A, B, LB and so on; the
// keyboard shows the keys the player bound. js/gamepad.js answers this.
function hvKey(id) {
  if (window.__input && typeof window.__input.key === 'function') return window.__input.key(id);
  if (id === 'back' || id === 'cancel' || id === 'b') return 'ESC';
  if (id === 'interact') return 'E';
  if (id === 'build') return 'TAB';
  if (id === 'pause') return 'ESC';
  if (id === 'tabs' || id === 'leftright') return 'LEFT / RIGHT';
  if (id === 'updown') return 'UP / DOWN';
  if (id === 'view') return 'TAB';
  if (id === 'start') return 'ESC';
  return 'ENTER';
}

// ---------------- draw ----------------
function rect(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function text(s, x, y, size, color, align) {
  ctx.font = 'bold ' + size + 'px "Courier New", monospace';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.fillText(s, Math.round(x), Math.round(y));
}

function textWidth(s, size) {
  ctx.font = 'bold ' + size + 'px "Courier New", monospace';
  return ctx.measureText(s).width;
}

function bar(x, y, w, h, v, max, color, back) {
  rect(x - 1, y - 1, w + 2, h + 2, '#05070b');
  rect(x, y, w, h, back || '#1c2029');
  const f = clamp(v / (max || 1), 0, 1);
  if (f > 0) {
    rect(x, y, w * f, h, color);
    rect(x, y, w * f, 1, 'rgba(255,255,255,0.45)');
  }
}

function panel(x, y, w, h) {
  rect(x, y, w, h, 'rgba(8,10,14,0.92)');
  rect(x, y, w, 1, '#4a5266');
  rect(x, y + h - 1, w, 1, '#20242e');
  rect(x, y, 1, h, '#4a5266');
  rect(x + w - 1, y, 1, h, '#20242e');
}

// ---------------- audio ----------------
let AC = null;
function sfx(name) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime;
    const o = AC.createOscillator();
    const g = AC.createGain();
    o.connect(g);
    g.connect(AC.destination);
    let f = 220, d = 0.08, type = 'square', vol = 0.05, f2 = null;
    switch (name) {
      case 'swing': f = 420; f2 = 200; d = 0.07; vol = 0.028; type = 'triangle'; break;
      case 'hit': f = 170; f2 = 70; d = 0.09; vol = 0.06; break;
      case 'hurt': f = 130; f2 = 60; d = 0.16; vol = 0.07; break;
      case 'jump': f = 300; f2 = 520; d = 0.08; vol = 0.03; type = 'triangle'; break;
      case 'roll': f = 200; f2 = 90; d = 0.12; vol = 0.03; type = 'sawtooth'; break;
      case 'cast': f = 520; f2 = 880; d = 0.16; vol = 0.035; type = 'triangle'; break;
      case 'die': f = 90; f2 = 40; d = 0.7; vol = 0.08; type = 'sawtooth'; break;
      case 'boss': f = 70; f2 = 45; d = 0.6; vol = 0.07; type = 'sawtooth'; break;
      case 'chest': f = 660; f2 = 990; d = 0.14; vol = 0.04; type = 'square'; break;
      case 'pickup': f = 760; f2 = 1180; d = 0.1; vol = 0.035; type = 'triangle'; break;
      case 'flask': f = 400; f2 = 700; d = 0.2; vol = 0.04; type = 'sine'; break;
      case 'ember': f = 300; f2 = 600; d = 0.3; vol = 0.04; type = 'sine'; break;
      case 'bossdie': f = 200; f2 = 30; d = 0.9; vol = 0.09; type = 'sawtooth'; break;
      case 'level': f = 500; f2 = 750; d = 0.25; vol = 0.05; type = 'triangle'; break;
      // the card that comes back: a low rise into a bright, long shimmer
      case 'reborn': f = 160; f2 = 900; d = 0.9; vol = 0.06; type = 'sine'; break;
      case 'miss': f = 120; f2 = 80; d = 0.06; vol = 0.02; type = 'square'; break;
      case 'engine': f = 58; f2 = 74; d = 0.18; vol = 0.018; type = 'sawtooth'; break;
      case 'horn': f = 310; f2 = 290; d = 0.22; vol = 0.035; type = 'square'; break;
      case 'siren': f = 520; f2 = 760; d = 0.4; vol = 0.035; type = 'triangle'; break;
      case 'skid': f = 190; f2 = 88; d = 0.2; vol = 0.03; type = 'sawtooth'; break;
      case 'shot': f = 240; f2 = 70; d = 0.12; vol = 0.05; type = 'square'; break;
    }
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + d);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch (e) { /* audio optional */ }
}

// ---------------- particles ----------------
function spark(g, x, y, n, color, spd, life) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = rand(0.25, 1) * spd;
    g.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: life || 0.45, max: life || 0.45, color,
      size: 1 + ((Math.random() * 2) | 0), grav: 520
    });
  }
}

function floatText(g, x, y, s, color, size) {
  g.particles.push({
    x, y, vx: rand(-10, 10), vy: -46, life: 0.85, max: 0.85,
    color, text: s, size: size || 8, grav: 0
  });
}

function updateParticles(g, dt) {
  const arr = g.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life -= dt;
    if (p.life <= 0) { arr.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.grav * dt;
    p.vx *= 0.985;
  }
}

function drawParticles(g) {
  const arr = g.particles;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    const a = clamp(p.life / p.max, 0, 1);
    if (p.text) {
      ctx.globalAlpha = a;
      text(p.text, p.x, p.y, p.size, p.color, 'center');
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = a;
      rect(p.x, p.y, p.size, p.size, p.color);
      ctx.globalAlpha = 1;
    }
  }
}
