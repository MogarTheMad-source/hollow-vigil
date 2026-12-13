/* Hollow Vigil: hazards and living terrain.
   Every main level gets a small set of obstacles that fit its theme: spikes,
   fire vents, falling rocks, swinging blades, lava pools, breakable crates,
   crumbling ledges, moving platforms and one high secret cache.
   Each hazard shows a warning before it can hurt. Nothing here blocks a boss
   arena, a door, the ember, the gate or a chest. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof drawWorld !== 'function' || typeof rect !== 'function') return;

  // level index -> theme, in the order of LEVELS
  const THEME = [
    'castle', 'crypt', 'foundry', 'ice', 'forest', 'water', 'castle',
    'market', 'cliff', 'lava', 'court', 'glass', 'throne'
  ];

  // which obstacles each theme may use
  const POOL = {
    castle: ['spike', 'crumble', 'blade', 'crate'],
    crypt: ['spike', 'rock', 'pool', 'crumble'],
    foundry: ['jet', 'pool', 'rock', 'crumble'],
    ice: ['crumble', 'rock', 'mover', 'crate'],
    forest: ['spike', 'rock', 'crate', 'mover'],
    water: ['pool', 'crumble', 'spike', 'crate'],
    market: ['crate', 'spike', 'blade', 'pool'],
    cliff: ['rock', 'mover', 'crumble', 'spike'],
    lava: ['pool', 'jet', 'rock', 'crumble'],
    court: ['blade', 'spike', 'mover', 'crate'],
    glass: ['rock', 'crumble', 'mover', 'blade'],
    throne: ['blade', 'spike', 'pool', 'jet', 'rock', 'mover']
  };

  const HURT = { spike: 1.0, jet: 1.1, rock: 1.35, blade: 1.2, pool: 0.9 };

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function box(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function isMainLevel(lv) {
    if (!lv || !lv.def || typeof LEVELS === 'undefined') return false;
    for (const d of LEVELS) if (d.name === lv.def.name) return true;
    return false;
  }

  // ---------------------------------------------------------------- decoration
  function addPlat(lv, p) {
    for (const q of lv.plats) {
      if (q.wall) continue;
      if (p.x < q.x + q.w + 8 && p.x + p.w > q.x - 8 && Math.abs(p.y - q.y) < 12) return false;
    }
    lv.plats.push(p);
    return true;
  }

  // candidate columns for the three secret steps, best first
  function cacheSpots(lv, segs, far) {
    const out = [];
    for (const s of segs) {
      for (const f of [0.5, 0.34, 0.66, 0.22, 0.78, 0.42, 0.58]) {
        const bx = Math.round(s.x + s.w * f);
        if (bx < 260 || bx + 140 > lv.arenaStart - 240) continue;
        if (!far(bx)) continue;
        out.push(bx);
      }
    }
    return out;
  }

  function decorate(g) {
    const lv = g.level;
    if (!lv || !isMainLevel(lv)) return;
    // keep the cached level clean: work on a copy of the platform list
    lv.plats = lv.plats.slice();

    const i = g.levelIndex;
    const theme = THEME[i] || 'castle';
    const hz = {
      theme,
      spikes: [], jets: [], rocks: [], blades: [], pools: [], crates: [],
      crumble: [], movers: [], seed: 4400 + i * 137
    };
    lv.hz = hz;

    const rng = typeof mulberry32 === 'function' ? mulberry32(hz.seed) : Math.random;
    const segs = (lv.grounds || [])
      .filter(s => s.w > 110 && s.x + s.w > 300 && s.x < lv.arenaStart - 260)
      .sort((a, b) => a.x - b.x);

    // keep clear of the spawn, the gate, the ember and every chest
    const far = (x) => Math.abs(x - lv.spawn.x) > 120 && Math.abs(x - lv.gate.x) > 120 &&
      Math.abs(x - lv.ember.x) > 46 && (lv.chests || []).every(c => Math.abs(c.x - x) > 60);

    // ---- pick spots along solid floor
    const spots = [];
    for (const s of segs) {
      for (const f of [0.18, 0.32, 0.46, 0.6, 0.74, 0.88]) {
        const x = Math.round(s.x + s.w * f);
        if (x < 280 || x > lv.arenaStart - 300) continue;
        if (!far(x)) continue;
        if (spots.some(o => Math.abs(o.x - x) < 96)) continue;
        spots.push({ x, s });
      }
    }
    for (let k = spots.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      const t = spots[k]; spots[k] = spots[j]; spots[j] = t;
    }

    // ---- one high secret cache first, so later props keep out of its column
    let bx = null, cacheTop = 0;
    const cands = cacheSpots(lv, segs, far);
    const rigs = [[40, 74, 108], [34, 68, 102], [46, 80, 114], [30, 62, 94]];
    outer:
    for (const rig of rigs) {
      for (const cx of cands) {
        const steps = [
          { x: cx - 92, y: lv.groundY - rig[0], w: 40, h: 12 },
          { x: cx - 40, y: lv.groundY - rig[1], w: 40, h: 12 },
          { x: cx + 12, y: lv.groundY - rig[2], w: 58, h: 12 }
        ];
        const added = [];
        let ok = true;
        for (const st of steps) {
          const p = { x: st.x, y: st.y, w: st.w, h: st.h, oneway: true, kind: 'secret' };
          if (!addPlat(lv, p)) { ok = false; break; }
          added.push(p);
        }
        if (!ok) {
          for (const p of added) {
            const at = lv.plats.indexOf(p);
            if (at >= 0) lv.plats.splice(at, 1);
          }
          continue;
        }
        bx = cx;
        cacheTop = lv.groundY - rig[2];
        lv.chests.push({
          x: bx + 40, y: cacheTop - 18, opened: false,
          secret: true,
          item: makeItem(pick(['weapon', 'armor', 'relic']), i, 1.4)
        });
        hz.cache = { x: bx + 40, y: cacheTop };
        break outer;
      }
    }

    if (hz.cache) {
      for (let k = spots.length - 1; k >= 0; k--) {
        if (Math.abs(spots[k].x - bx) < 150) spots.splice(k, 1);
      }
    }

    const pool = POOL[theme] || POOL.castle;
    const count = Math.min(spots.length, 3 + Math.floor(i * 0.55));

    for (let k = 0; k < count; k++) {
      const sp = spots[k];
      const x = sp.x;
      let type = pool[k % pool.length];
      // the first levels stay gentle: no swinging blades or fire before level 3
      if (i < 3 && (type === 'blade' || type === 'jet')) type = 'crate';
      if (type === 'spike') {
        const w = 26 + Math.round(rng() * 10);
        hz.spikes.push({ x: Math.round(x - w / 2), y: lv.groundY, w, glow: rng() * 6 });
      } else if (type === 'jet') {
        hz.jets.push({
          x: Math.round(x), y: lv.groundY,
          period: 2.9 + rng() * 1.2, t: rng() * 2, on: 1.0, warn: 0.8
        });
      } else if (type === 'rock') {
        hz.rocks.push({
          x: Math.round(x), y: lv.groundY - 190, home: lv.groundY - 190,
          state: 'wait', t: 0, vy: 0, r: 9
        });
      } else if (type === 'blade') {
        hz.blades.push({
          x: Math.round(x), y: lv.groundY - 74, len: 44,
          period: 2.6 + rng() * 0.8, phase: rng() * 6.2
        });
      } else if (type === 'pool') {
        const kind = (theme === 'lava' || theme === 'foundry' || theme === 'throne') ? 'lava' : 'poison';
        hz.pools.push({ x: Math.round(x - 18), y: lv.groundY, w: 36, kind });
      } else if (type === 'crate') {
        hz.crates.push({ x: Math.round(x - 9), y: lv.groundY - 17, w: 18, h: 17, gold: 8 + Math.round(rng() * 6) });
      } else if (type === 'mover') {
        hz.movers.push({
          x: Math.round(x - 34), y: lv.groundY - 44, w: 68, h: 12,
          oneway: true, kind: 'mover', x0: Math.round(x - 34), y0: lv.groundY - 44,
          ax: 34 + rng() * 26, ay: 0, period: 3.4 + rng() * 1.2, ph: rng() * 6.2
        });
        lv.plats.push(hz.movers[hz.movers.length - 1]);
      } else if (type === 'crumble') {
        let placed = false;
        for (const dy of [38, 54, 26]) {
          const p = {
            x: Math.round(x - 26), y: lv.groundY - dy, w: 52, h: 13,
            oneway: true, kind: 'crumble', crumble: { t: 0, wait: 0.55, gone: 0, respawn: 0 }
          };
          if (addPlat(lv, p)) { hz.crumble.push(p); placed = true; break; }
        }
        if (!placed) hz.crates.push({ x: Math.round(x - 9), y: lv.groundY - 17, w: 18, h: 17, gold: 8 + Math.round(rng() * 6) });
      }
    }

    // ---- one crumbling ledge that hides a short cut up
    if (segs.length && i >= 2) {
      const s = segs[segs.length - 1];
      const x = Math.round(s.x + s.w * 0.5);
      if (far(x)) {
        const p = {
          x, y: lv.groundY - 62, w: 56, h: 13,
          oneway: true, kind: 'crumble', crumble: { t: 0, wait: 0.5, gone: 0, respawn: 0 }
        };
        if (addPlat(lv, p)) hz.crumble.push(p);
      }
    }

    // ---- a second breakable crate on later levels
    if (i >= 4 && segs.length > 2) {
      const s = segs[Math.floor(rng() * segs.length)];
      const x = Math.round(s.x + s.w * 0.62);
      if (far(x)) hz.crates.push({ x, y: lv.groundY - 17, w: 18, h: 17, gold: 9 + Math.round(rng() * 7) });
    }

  }

  // ---------------------------------------------------------------- damage
  function partyAlive(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function hurt(g, type, x, p) {
    const t = p || g.player;
    if (!t || t.dead || t.iframes > 0 || g.mode !== 'play') return;
    const base = 6 + g.levelIndex * 0.85;
    const dmg = Math.max(3, Math.round(base * (HURT[type] || 1)));
    damagePlayer(g, dmg, x, t);
  }

  function playerBox(g) {
    const p = g.player;
    return { x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 2 };
  }

  function boxOf(p) {
    return { x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 2 };
  }

  // ---------------------------------------------------------------- step
  function step(g, dt) {
    const lv = g.level;
    const hz = lv.hz;
    if (!hz) return;
    const p = g.player;
    const players = partyAlive(g);
    if (!players.length) return;
    const pb = playerBox(g);
    const alive = !!(p && !p.dead);

    // ---- moving platforms carry every knight standing on them
    for (const m of hz.movers) {
      const nx = Math.round(m.x0 + Math.sin(g.time / m.period * 6.283 + m.ph) * m.ax);
      const ny = Math.round(m.y0 + Math.sin(g.time / m.period * 6.283 + m.ph + 1.57) * m.ay);
      const dx = nx - m.x;
      const dy = ny - m.y;
      const riders = [];
      for (const q of players) {
        if (!q || q.dead) continue;
        if (Math.abs((q.y + q.h) - m.y) <= 2 && q.x + q.w > m.x - 1 && q.x < m.x + m.w + 1) riders.push(q);
      }
      m.x = nx;
      m.y = ny;
      for (const q of riders) { q.x += dx; q.y += dy; }
    }

    // ---- crumbling ledges: shake, drop, come back
    for (const c of hz.crumble) {
      const cr = c.crumble;
      if (cr.gone > 0) {
        cr.gone -= dt;
        if (cr.gone <= 0) {
          cr.gone = 0;
          cr.t = 0;
          if (lv.plats.indexOf(c) < 0) lv.plats.push(c);
        }
        continue;
      }
      const on = players.some(q => q && !q.dead && q.onGround &&
        Math.abs((q.y + q.h) - c.y) <= 2 && q.x + q.w > c.x + 1 && q.x < c.x + c.w - 1);
      if (on) {
        cr.t += dt;
        if (cr.t >= cr.wait) {
          const at = lv.plats.indexOf(c);
          if (at >= 0) lv.plats.splice(at, 1);
          cr.gone = 4.2;
          cr.t = 0;
          for (let k = 0; k < 10; k++) {
            const r = typeof rand === 'function' ? rand(0.3, 1) : 0.6;
            spark(g, c.x + c.w * r, c.y + 4, 3, '#8b93a6', 60, 0.35);
          }
          say('swing');
        }
      } else if (cr.t > 0) {
        cr.t = Math.max(0, cr.t - dt * 1.6);
      }
    }

    // ---- spikes
    for (const s of hz.spikes) {
      const sb = { x: s.x + 2, y: s.y - 12, w: s.w - 4, h: 12 };
      for (const q of players) {
        if (!q || q.dead) continue;
        if (box(boxOf(q), sb)) hurt(g, 'spike', s.x + s.w / 2, q);
      }
    }

    // ---- lava and poison pools
    for (const pl of hz.pools) {
      const pool = { x: pl.x, y: pl.y - 7, w: pl.w, h: 8 };
      for (const q of players) {
        if (!q || q.dead) continue;
        const feet = { x: q.x + 2, y: q.y + q.h - 6, w: q.w - 4, h: 8 };
        if (box(feet, pool)) hurt(g, 'pool', pl.x + pl.w / 2, q);
      }
    }

    // ---- fire vents
    for (const j of hz.jets) {
      j.t += dt;
      const cycle = j.period;
      const t = j.t % cycle;
      const warn = t < j.warn;
      const burning = !warn && t < j.warn + j.on;
      j.state = burning ? 'on' : warn ? 'warn' : 'off';
      j.heat = burning ? 1 : warn ? t / j.warn : 0;
      if (burning) {
        const col = { x: j.x - 9, y: j.y - 84, w: 18, h: 84 };
        for (const q of players) {
          if (!q || q.dead) continue;
          if (box(boxOf(q), col)) hurt(g, 'jet', j.x, q);
        }
      }
    }

    // ---- falling rocks: shake, drop, rest
    for (const r of hz.rocks) {
      const near = players.some(q => q && !q.dead && Math.abs((q.x + q.w / 2) - r.x) < 74);
      if (r.state === 'wait') {
        r.y = r.home;
        if (near) { r.state = 'shake'; r.t = 0; }
      } else if (r.state === 'shake') {
        r.t += dt;
        if (r.t > 0.62) { r.state = 'fall'; r.vy = 40; r.t = 0; }
      } else if (r.state === 'fall') {
        r.vy += 1350 * dt;
        r.y += r.vy * dt;
        const rockBox = { x: r.x - r.r, y: r.y - r.r, w: r.r * 2, h: r.r * 2 };
        for (const q of players) {
          if (!q || q.dead) continue;
          if (box(rockBox, boxOf(q))) hurt(g, 'rock', r.x, q);
        }
        let floor = null;
        for (const q of lv.plats) {
          if (q.oneway) continue;
          if (r.x > q.x - 4 && r.x < q.x + q.w + 4 && r.y + r.r >= q.y) { floor = q.y; break; }
        }
        if (floor !== null || r.y > lv.groundY + 80) {
          r.y = floor === null ? lv.groundY : floor;
          r.state = 'rest';
          r.t = 0;
          for (let k = 0; k < 12; k++) {
            const rr = typeof rand === 'function' ? rand(0.2, 1) : 0.6;
            spark(g, r.x + (rr - 0.5) * 18, r.y, 3, '#9aa3b2', 80, 0.4);
          }
          g.shake = Math.min(8, g.shake + 3);
          say('hit');
        }
      } else if (r.state === 'rest') {
        r.t += dt;
        if (r.t > 2.6) { r.state = 'wait'; r.t = 0; r.y = r.home; r.vy = 0; }
      }
    }

    // ---- swinging blades
    for (const b of hz.blades) {
      const a = Math.sin(g.time / b.period * 6.283 + b.phase) * 0.95;
      b.ang = a;
      b.px = b.x;
      b.py = b.y - 54;
      b.tipX = b.px + Math.sin(a) * b.len;
      b.tipY = b.py + Math.cos(a) * b.len;
      {
        const mid = { x: (b.px + b.tipX) / 2, y: (b.py + b.tipY) / 2 };
        const hb = { x: mid.x - 7, y: mid.y - 7, w: 14, h: 14 };
        const tb = { x: b.tipX - 6, y: b.tipY, w: 12, h: 15 };
        for (const q of players) {
          if (!q || q.dead) continue;
          const qb = boxOf(q);
          if (box(qb, hb) || box(qb, tb)) hurt(g, 'blade', mid.x, q);
        }
      }
    }

    // ---- crates break under a blow
    if (p && p.state === 'attack' && p.t > 0.06 && p.t < 0.22) {
      const hb = typeof attackHitbox === 'function' ? attackHitbox(g, p)
        : { x: p.face > 0 ? p.x + p.w : p.x - 28, y: p.y, w: 28, h: p.h };
      for (let k = hz.crates.length - 1; k >= 0; k--) {
        const c = hz.crates[k];
        if (!box(hb, c)) continue;
        hz.crates.splice(k, 1);
        g.run.gold += c.gold;
        floatText(g, c.x + c.w / 2, c.y - 8, '+' + c.gold + 'g', '#e8bd63', 8);
        spark(g, c.x + c.w / 2, c.y + c.h / 2, 12, '#c9971f', 120, 0.4);
        g.shake = Math.min(6, g.shake + 2);
        say('hit');
      }
    }

    // a rock that lands inside a crate clears it too
    for (const r of hz.rocks) {
      if (r.state !== 'rest') continue;
      for (let k = hz.crates.length - 1; k >= 0; k--) {
        const c = hz.crates[k];
        if (Math.abs(c.x + c.w / 2 - r.x) < 14) hz.crates.splice(k, 1);
      }
    }
  }

  // ---------------------------------------------------------------- drawing
  const KIND_COLOR = {
    spike: '#c8d2e2', jet: '#ff9a3d', rock: '#8f97a8', blade: '#b8c2d4',
    poolLava: '#ff5c2b', poolPoison: '#8fd04a', crate: '#8a6420'
  };

  function drawSpike(g, s) {
    // a low warning strip that glints
    ctx.globalAlpha = 0.35 + Math.sin(g.time * 2.2 + s.glow) * 0.15;
    rect(s.x - 2, s.y - 2, s.w + 4, 2, '#ffd76a');
    ctx.globalAlpha = 1;
    const n = Math.max(2, Math.round(s.w / 9));
    for (let k = 0; k < n; k++) {
      const x = s.x + k * (s.w / n);
      rect(x, s.y - 3, s.w / n, 3, '#5b6272');
      for (let h = 0; h < 9; h++) {
        const w = Math.max(1, Math.round((9 - h) * (s.w / n) / 10));
        rect(x + (s.w / n - w) / 2, s.y - 3 - h, w, 1, h > 5 ? '#e8eefc' : KIND_COLOR.spike);
      }
    }
    rect(s.x, s.y - 1, s.w, 1, 'rgba(0,0,0,0.5)');
  }

  function drawJet(g, j) {
    const on = j.state === 'on';
    const warn = j.state === 'warn';
    const h = on ? 84 : 0;
    // vent
    rect(j.x - 11, j.y - 5, 22, 5, '#3a3038');
    rect(j.x - 9, j.y - 6, 18, 2, '#6a5a5e');
    rect(j.x - 3, j.y - 8, 6, 3, on ? '#ffb35c' : '#4a3a34');
    if (warn) {
      const k = j.heat;
      ctx.globalAlpha = 0.5 + 0.5 * k;
      rect(j.x - 8, j.y - 10 - 6 * k, 16, 6 + 6 * k, '#ff8a3d');
      ctx.globalAlpha = 1;
      for (let q = 0; q < 3; q++) {
        const px = j.x - 6 + q * 6;
        const py = j.y - 14 - ((g.time * 60 + q * 37) % 20);
        rect(px, py, 2, 2, '#ffd76a');
      }
      // floor warning ring
      ctx.globalAlpha = 0.35 + 0.25 * k;
      rect(j.x - 14, j.y - 2, 28, 2, '#ffd76a');
      ctx.globalAlpha = 1;
      return;
    }
    if (!on) {
      ctx.globalAlpha = 0.4;
      rect(j.x - 6, j.y - 8, 12, 1, '#5a4a44');
      ctx.globalAlpha = 1;
      return;
    }
    for (let y = 0; y < h; y += 3) {
      const w = Math.round(20 - y * 0.12 + Math.sin(g.time * 22 + y * 0.5) * 2);
      const c = y < h * 0.35 ? '#fff2c0' : y < h * 0.7 ? '#ffb35c' : '#ff5c2b';
      rect(j.x - w / 2, j.y - y, w, 3, c);
    }
    ctx.globalAlpha = 0.18;
    rect(j.x - 16, j.y - h, 32, h, '#ff8a3d');
    ctx.globalAlpha = 1;
  }

  function drawRock(g, r) {
    if (r.state === 'shake') {
      const k = Math.min(1, r.t / 0.62);
      ctx.globalAlpha = 0.25 + 0.35 * k;
      rect(r.x - 2, 0, 4, r.y, 'rgba(255,215,106,0.30)');
      ctx.globalAlpha = 1;
      // the stone overhead trembles and drops dust
      for (let q = 0; q < 4; q++) {
        const dx = Math.sin(g.time * 30 + q) * 2;
        rect(r.x - 10 + dx + q * 5, r.y - 10, 4, 6, KIND_COLOR.rock);
      }
      for (let q = 0; q < 3; q++) {
        const dy = (g.time * 40 + q * 13) % 26;
        rect(r.x - 6 + q * 6, r.y + dy, 2, 2, '#b8c2d4');
      }
      return;
    }
    if (r.state === 'wait') {
      ctx.globalAlpha = 0.5;
      rect(r.x - 12, r.y - 12, 24, 10, '#4a5262');
      rect(r.x - 8, r.y - 10, 16, 4, '#6a7288');
      ctx.globalAlpha = 1;
      return;
    }
    const y = r.y - r.r;
    rect(r.x - 9, y, 18, 16, KIND_COLOR.rock);
    rect(r.x - 7, y + 2, 8, 5, '#a8b2c4');
    rect(r.x + 1, y + 9, 6, 4, '#6a7288');
    if (r.state === 'fall') {
      ctx.globalAlpha = 0.25;
      rect(r.x - 7, y - 16, 14, 14, '#ff9a6a');
      ctx.globalAlpha = 1;
    }
  }

  function drawBlade(g, b) {
    const px = b.px || b.x, py = b.py || (b.y - 54);
    const tx = b.tipX || b.x, ty = b.tipY || (b.y + 8);
    // chain
    for (let t = 0; t < 1; t += 0.08) {
      rect(px + (tx - px) * t, py + (ty - py) * t, 2, 2, '#7a828f');
    }
    // warning glow along the swing
    ctx.globalAlpha = 0.16;
    rect(b.x - b.len, py + 44, b.len * 2, 6, '#ffd76a');
    ctx.globalAlpha = 1;
    // chain and blade
    const dx = tx - px, dy = ty - py;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.round(len / 3);
    for (let k = 0; k < steps; k++) {
      const x = px + dx * (k / steps);
      const y = py + dy * (k / steps);
      rect(x - 2, y - 2, 4, 4, k > steps * 0.55 ? KIND_COLOR.blade : '#8f97a8');
    }
    // a curved blade hangs from the tip
    const dir = dx >= 0 ? 1 : -1;
    for (let k = 0; k < 14; k++) {
      const w = 6 - Math.floor(k / 5);
      rect(tx - w / 2 + dir * Math.floor(k / 6), ty + k, w, 1, k < 3 ? '#e8eefc' : (k % 3 ? '#b8c2d4' : '#8f97a8'));
    }
    rect(tx - 1, ty + 14, 2, 3, '#7a828f');
    rect(px - 5, py - 3, 10, 6, '#3a3f4c');
    rect(px - 2, py - 1, 4, 2, '#ffd76a');
  }

  function drawPool(g, pl) {
    const lava = pl.kind === 'lava';
    const base = lava ? '#8a2410' : '#2e4a18';
    const hot = lava ? '#ff5c2b' : '#8fd04a';
    rect(pl.x, pl.y - 7, pl.w, 7, base);
    rect(pl.x, pl.y - 7, pl.w, 2, hot);
    const glow = 0.35 + Math.sin(g.time * 3 + pl.x) * 0.15;
    ctx.globalAlpha = glow;
    rect(pl.x - 2, pl.y - 11, pl.w + 4, 4, hot);
    ctx.globalAlpha = 1;
    for (let k = 0; k < 3; k++) {
      const bx2 = pl.x + 4 + ((g.time * 12 + k * 11) % (pl.w - 8));
      const by = pl.y - 8 - ((g.time * 20 + k * 7) % 12);
      ctx.globalAlpha = 0.7;
      rect(bx2, by, 2, 2, hot);
      ctx.globalAlpha = 1;
    }
    // warning edge
    rect(pl.x - 1, pl.y - 8, 1, 8, 'rgba(255,215,106,0.5)');
    rect(pl.x + pl.w, pl.y - 8, 1, 8, 'rgba(255,215,106,0.5)');
  }

  function drawCrate(g, c) {
    rect(c.x, c.y, c.w, c.h, KIND_COLOR.crate);
    rect(c.x, c.y, c.w, 1, '#c9971f');
    rect(c.x, c.y + c.h - 1, c.w, 1, '#4a3418');
    rect(c.x + 2, c.y + 3, c.w - 4, 1, '#6a4a22');
    rect(c.x + 2, c.y + c.h - 5, c.w - 4, 1, '#6a4a22');
    rect(c.x + 1, c.y + 7, c.w - 2, 1, '#a87c2a');
    ctx.globalAlpha = 0.3 + Math.sin(g.time * 2.4 + c.x) * 0.12;
    rect(c.x + c.w / 2 - 4, c.y - 6, 8, 1, '#ffd76a');
    ctx.globalAlpha = 1;
  }

  function drawCrumble(g, c) {
    const cr = c.crumble;
    if (cr.gone > 0) return;
    const shake = cr.t > 0 ? Math.sin(g.time * 46) * 1.6 : 0;
    ctx.save();
    ctx.translate(shake, 0);
    rect(c.x, c.y, c.w, c.h, '#4a3a34');
    rect(c.x, c.y, c.w, 3, '#6a5a4a');
    // cracks grow as it gives way
    const k = cr.wait ? Math.min(1, cr.t / cr.wait) : 0;
    const cracks = 2 + Math.round(k * 3);
    for (let q = 0; q < cracks; q++) {
      const x = c.x + 6 + (q * 9) % (c.w - 8);
      rect(x, c.y + 3, 1, 3 + Math.round(k * 5), '#1e1a18');
    }
    if (cr.t > 0) {
      ctx.globalAlpha = 0.4;
      rect(c.x, c.y - 2, c.w, 2, '#ffd76a');
      ctx.globalAlpha = 1;
      for (let q = 0; q < 3; q++) {
        const dy = (g.time * 50 + q * 17) % 22;
        rect(c.x + 8 + q * 14, c.y + c.h + dy, 2, 2, '#8b93a6');
      }
    }
    ctx.restore();
  }

  function drawMover(g, m) {
    // rails
    ctx.globalAlpha = 0.35;
    rect(m.x0 - m.ax - 2, m.y0 - 2, (m.ax * 2) + m.w + 4, 1, '#9aa3b2');
    ctx.globalAlpha = 1;
    rect(m.x, m.y, m.w, m.h, '#3a3f4c');
    rect(m.x, m.y, m.w, 2, '#c8d2e2');
    rect(m.x + 2, m.y + m.h - 2, m.w - 4, 2, '#2a2e38');
    for (let k = 6; k < m.w - 4; k += 12) rect(m.x + k, m.y + 3, 2, 2, '#ffd76a');
    // a soft glow so it reads as a machine
    ctx.globalAlpha = 0.16 + Math.sin(g.time * 3) * 0.06;
    rect(m.x - 2, m.y - 2, m.w + 4, m.h + 4, '#8fd8ff');
    ctx.globalAlpha = 1;
  }

  function drawHazards(g) {
    const hz = g.level.hz;
    if (!hz) return;
    const cam = g.cam.x;
    const on = (x, w) => x + w > cam - 60 && x - 60 < cam + W;
    for (const pl of hz.pools) if (on(pl.x, pl.w)) drawPool(g, pl);
    for (const s of hz.spikes) if (on(s.x, s.w)) drawSpike(g, s);
    for (const c of hz.crates) if (on(c.x, c.w)) drawCrate(g, c);
    for (const j of hz.jets) if (on(j.x, 24)) drawJet(g, j);
    for (const c of hz.crumble) if (on(c.x, c.w)) drawCrumble(g, c);
    for (const m of hz.movers) if (on(m.x, m.w)) drawMover(g, m);
    for (const b of hz.blades) if (on(b.x - b.len, b.len * 2)) drawBlade(g, b);
    for (const r of hz.rocks) if (on(r.x, 24)) drawRock(g, r);
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'play' && g.level && g.level.hz) step(g, dt);
    baseUpdate(dt);
  };

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!g || !g.level || !g.level.hz) return;
    if (g.mode !== 'play' && g.mode !== 'build') return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    drawHazards(g);
    ctx.restore();
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.level) return;
    if (window.__hz && window.__hz.disabled) return;
    decorate(g);
  };

  window.__hz = {
    disabled: false,
    get level() { return GAME.level ? GAME.level.hz || null : null; },
    get theme() { return GAME.level && GAME.level.hz ? GAME.level.hz.theme : null; },
    counts: () => {
      const h = GAME.level && GAME.level.hz;
      if (!h) return null;
      return {
        spikes: h.spikes.length, jets: h.jets.length, rocks: h.rocks.length,
        blades: h.blades.length, pools: h.pools.length, crates: h.crates.length,
        crumble: h.crumble.length, movers: h.movers.length, cache: !!h.cache
      };
    },
    secretChests: () => (GAME.level && GAME.level.chests ? GAME.level.chests.filter(c => c.secret).length : 0),
    hit: (type) => hurt(GAME, type || 'spike', GAME.player ? GAME.player.x : 0)
  };
})();
