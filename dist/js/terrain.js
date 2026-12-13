/* Hollow Vigil: extra platforming terrain.
   Mario-3 style brick blocks, step stacks and floating ledges on top of
   the level generator. Everything added here is a one-way platform, so
   it never blocks a run or traps the knight. */
(function () {
  'use strict';
  if (typeof getLevel !== 'function' || typeof mulberry32 !== 'function') return;

  const CLEAR = 90;      // keep this much open space around a checkpoint, chest or the gate
  const STEP_H = 14;     // thickness of every added platform

  function xHit(a, b, pad) { return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad; }
  function yHit(a, b, pad) { return a.y < b.y + b.h + pad && a.y + a.h > b.y - pad; }

  // can the knight jump from a surface below and land on this one?
  function reachable(p, list) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const rise = s.y - p.y;              // how far up the landing is
      if (rise < 6 || rise > 46) continue; // a jump lifts the feet about 49px
      const gap = Math.max(s.x - (p.x + p.w), p.x - (s.x + s.w), 0);
      if (gap <= 60) return true;
    }
    return false;
  }

  function clear(p, lv, keep, list) {
    if (p.x < 150 || p.x + p.w > lv.arenaStart - 70) return false;
    if (p.x + p.w > lv.width - 140) return false;
    for (let i = 0; i < keep.length; i++) {
      const cx = keep[i];
      if (p.x < cx + CLEAR && p.x + p.w > cx - CLEAR) return false;
    }
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      if (q.wall || q.g) continue; // the floor under a platform is not a clash
      if (xHit(p, q, 18) && yHit(p, q, 6)) return false;
    }
    return true;
  }

  function add(out, p, lv, keep, base) {
    const list = base.concat(out);
    if (!clear(p, lv, keep, list)) return false;
    if (!reachable(p, list)) return false;
    out.push(p);
    return true;
  }

  // ---------------------------------------------------------------- shapes
  // three steps and a wide lookout at the top
  function stairs(out, x, lv, keep, base) {
    const mark = out.length;
    const ys = [284, 266, 248, 230];
    const ws = [46, 40, 34, 72];
    let sx = x;
    for (let k = 0; k < ys.length; k++) {
      const p = { x: Math.round(sx), y: ys[k], w: ws[k], h: STEP_H, oneway: true, kind: 'step' };
      if (!add(out, p, lv, keep, base)) { out.length = mark; return false; }
      sx += ws[k] + 6;
    }
    return true;
  }

  // a row of single bricks to hop across
  function bricks(out, x, lv, keep, base) {
    const mark = out.length;
    const ws = [30, 30, 30];
    let sx = x;
    for (let k = 0; k < ws.length; k++) {
      const p = { x: Math.round(sx), y: 260, w: ws[k], h: STEP_H, oneway: true, kind: 'brick' };
      if (!add(out, p, lv, keep, base)) { out.length = mark; return false; }
      sx += ws[k] + 44;
    }
    return true;
  }

  // a block with a second block hanging over its edge
  function tower(out, x, lv, keep, base) {
    const mark = out.length;
    const low = { x: Math.round(x), y: 260, w: 54, h: STEP_H, oneway: true, kind: 'brick' };
    if (!add(out, low, lv, keep, base)) return false;
    const high = { x: Math.round(x) + 28, y: 222, w: 40, h: STEP_H, oneway: true, kind: 'hang' };
    if (!add(out, high, lv, keep, base)) { out.length = mark; return false; }
    return true;
  }

  // one flat ledge above the path
  function ledge(out, x, lv, keep, base, rng) {
    const w = 56 + Math.round((rng ? rng() : 0.5) * 40);
    const y = rng && rng() < 0.5 ? 268 : 258;
    const p = { x: Math.round(x), y, w, h: STEP_H, oneway: true, kind: 'ledge' };
    return add(out, p, lv, keep, base);
  }

  // a stone in the middle of a pit
  function pitStone(out, lv, rng, keep, base) {
    const gs = lv.grounds.slice().sort((a, b) => a.x - b.x);
    const pits = [];
    for (let k = 0; k + 1 < gs.length; k++) {
      const gap = gs[k + 1].x - (gs[k].x + gs[k].w);
      if (gap >= 18 && gap <= 40) pits.push({ x: gs[k].x + gs[k].w, w: gap });
    }
    if (!pits.length) return false;
    const pit = pits[Math.floor(rng() * pits.length)];
    const w = Math.min(26, Math.max(16, Math.round(pit.w - 8)));
    const p = {
      x: Math.round(pit.x + (pit.w - w) / 2), y: 286, w, h: STEP_H,
      oneway: true, kind: 'stone'
    };
    return add(out, p, lv, keep, base);
  }

  // ---------------------------------------------------------------- per level
  function extras(lv, index) {
    const rng = mulberry32(7070 + index * 311);
    const out = [];
    const base = lv.plats.slice();
    const keep = [lv.spawn.x + 10, lv.ember.x, lv.gate.x];
    for (let i = 0; i < lv.chestSpots.length; i++) keep.push(lv.chestSpots[i].x);

    const target = 12 + Math.floor(rng() * 5);   // 12..16 platforms
    const span = Math.max(160, lv.arenaStart - 520);
    let guard = 0;
    while (out.length < target && guard++ < 220) {
      const x = Math.round(150 + rng() * span);
      const roll = rng();
      if (roll < 0.28) stairs(out, x, lv, keep, base);
      else if (roll < 0.52) bricks(out, x, lv, keep, base);
      else if (roll < 0.7) tower(out, x, lv, keep, base);
      else if (roll < 0.86) ledge(out, x, lv, keep, base, rng);
      else pitStone(out, lv, rng, keep, base);
    }
    // fill any shortfall with plain ledges at three heights, still checked for reach
    const wide = Math.max(200, lv.arenaStart - 260);
    let fill = 0;
    while (out.length < target && fill++ < 900) {
      const p = {
        x: Math.round(150 + rng() * wide),
        y: [284, 276, 268][fill % 3],
        w: 44 + (fill % 4) * 6,
        h: STEP_H, oneway: true, kind: 'ledge'
      };
      add(out, p, lv, keep, base);
    }
    return out;
  }

  const EXTRA = {};
  const baseGetLevel = getLevel;
  getLevel = function (i) {
    const lv = baseGetLevel(i);
    if (!lv.__hvExtra) {
      lv.__hvExtra = true;
      EXTRA[i] = extras(lv, i);
      lv.plats = lv.plats.concat(EXTRA[i]);
    }
    return lv;
  };

  window.__terrain = {
    plats: i => (EXTRA[i] || []).slice(),
    count: i => (EXTRA[i] || []).length
  };
})();
