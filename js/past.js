/* Hollow Vigil: random events, part two.
   A DeLorean hits the knight and throws him 66 million years back.
   Raptors hunt him. At the end of the level a T-Rex blocks the way.
   Kill it and a portal takes him home.

   "Clever girl." */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;

  const CHANCE = 0.10;          // one roll for the whole run
  const TREX_HP = 620;
  const TREX_DMG = 26;
  const BITE_REACH = 96;

  let past = null;
  let back = null;             // the exact campaign spot the car took the knight from
  // past = { phase, t, level, trex, portal, clever, carT, flash, killed }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub, t: 3.2, color: c || '#8fe0a8' };
  }

  // ---------------------------------------------------------------- cast
  function startPast(g) {
    if (past || !g || !g.level || !g.player) return false;
    const p = g.player;
    // everything the car interrupts, kept by reference so chests, corpses,
    // defeated enemies and the boss come back exactly as they were
    back = {
      level: g.level, index: g.levelIndex,
      enemies: g.enemies, boss: g.boss, bossDefeated: g.bossDefeated,
      corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    past = {
      phase: 'car', t: 0, carT: 0, flash: 0,
      level: g.levelIndex, trex: null, portal: null,
      clever: 0, raptorsLeft: 0, killed: false
    };
    banner('SOMETHING IS COMING', 'THE AIR TURNS COLD', '#a8ecff');
    say('cast');
    return true;
  }

  function beginWorld(g) {
    if (!past) return;
    past.phase = 'world';
    past.t = 0;
    past.flash = 0.5;
    g.shake = 12;

    const lv = g.level;
    const p = g.player;

    // the dead of the far future are gone; here there are only dinosaurs
    g.enemies = [];
    g.projectiles = [];

    // raptors along the way, on solid ground
    const grounds = lv.plats.filter(q => q.g).sort((a, b) => a.x - b.x);
    const count = 4 + Math.floor(lv.index / 4);
    let spawned = 0;
    for (let k = 0; k < count && grounds.length; k++) {
      const wanted = p.x + (k % 2 === 0 ? 220 + k * 70 : -110 - k * 40);
      let best = null, bestD = Infinity;
      for (const gr of grounds) {
        const x = clamp(wanted, gr.x + 26, gr.x + gr.w - 26);
        const d = Math.abs(x - wanted);
        if (d < bestD) { bestD = d; best = x; }
      }
      if (best === null) continue;
      const e = createEnemy('husk', best, lv.groundY, lv.index);
      e.raptor = true;
      e.hp = e.maxHp = Math.round(48 + lv.index * 7);
      e.dmg = 12 + lv.index * 1.2;
      e.speed = 96 + lv.index * 3;
      e.gold = 6;
      e.x = best;
      e.y = lv.groundY - e.h;
      g.enemies.push(e);
      spawned++;
    }
    past.raptorsLeft = spawned;

    // the tyrant waits at the end of the level
    const tx = clamp(lv.arenaStart + 96, 120, lv.width - 120);
    const trex = createEnemy('husk', tx, lv.groundY, lv.index);
    trex.trex = true;
    trex.w = 66;
    trex.h = 56;
    trex.hp = trex.maxHp = Math.round(TREX_HP + lv.index * 55);
    trex.dmg = TREX_DMG + lv.index * 1.4;
    trex.speed = 52;
    trex.gold = 120;
    trex.x = tx;
    trex.y = lv.groundY - trex.h;
    trex.state = 'idle';
    trex.cool = 0;
    g.enemies.push(trex);
    past.trex = trex;

    banner('66 MILLION YEARS AGO', 'THE GREEN AGE · FIND THE PORTAL', '#8fe0a8');
    say('boss');
  }

  function endPast(g) {
    if (!past) return false;
    const s = back;
    const p = g.player;
    past = null;
    back = null;
    if (s) {
      // put the same level object back: its chests, ember, gate state and
      // corpses were never rebuilt, and its defeated enemies stay defeated
      g.level = s.level;
      g.levelIndex = s.index;
      g.enemies = s.enemies.filter(e => e && !e.dead);
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      g.fogActive = false;
      g.bossIntro = 0;
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      p.t = 0;
      p.safeX = p.x;
      p.safeY = p.y;
      g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    }
    p.iframes = Math.max(p.iframes, 1.4);
    g.shake = 0;
    g.mode = 'play';
    banner('THE PORTAL CLOSES', 'BACK TO THE MAIN STORY', '#8fe0a8');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- the car
  function drawDeLorean(sx, sy, t) {
    const x = Math.round(sx), y = Math.round(sy);
    const open = t < 0.18;
    // exhaust / time fire
    ctx.globalAlpha = 0.75;
    rect(x - 26, y + 6, 22, 4, '#ff9f43');
    rect(x - 34, y + 7, 12, 2, '#ffd76a');
    ctx.globalAlpha = 1;
    // body
    rect(x, y + 4, 44, 11, '#cfd6de');
    rect(x, y + 4, 44, 3, '#eef3f8');
    rect(x + 2, y + 14, 40, 2, '#7d8590');
    // cabin
    rect(x + 12, y - 2, 20, 7, '#b9c2cc');
    rect(x + 14, y, 16, 5, '#1d2b3a');
    // gullwing doors, briefly open
    if (open) {
      rect(x + 12, y - 10, 3, 10, '#cfd6de');
      rect(x + 29, y - 10, 3, 10, '#cfd6de');
    }
    // coil glow at the back
    rect(x, y + 5, 3, 9, '#7fd2ff');
    ctx.globalAlpha = 0.5 + Math.sin(t * 40) * 0.3;
    rect(x - 2, y + 5, 2, 9, '#dff4ff');
    ctx.globalAlpha = 1;
    // wheels
    rect(x + 6, y + 15, 9, 5, '#12151b');
    rect(x + 30, y + 15, 9, 5, '#12151b');
    rect(x + 8, y + 16, 5, 3, '#3a4250');
    rect(x + 32, y + 16, 5, 3, '#3a4250');
  }

  // ---------------------------------------------------------------- dinosaur art
  function drawRaptor(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const body = hurt ? '#ffffff' : '#5f7d47';
    const belly = hurt ? '#ffffff' : '#93ae74';
    const dark = hurt ? '#ffffff' : '#33452a';
    const f = e.face > 0;

    rect(x + e.w / 2 - 9, y + e.h, 18, 2, 'rgba(0,0,0,0.32)');
    // tail
    const tw = 14;
    const tx = f ? x - 10 : x + e.w - 4;
    rect(tx, y + 8, tw, 3, body);
    rect(tx + (f ? -2 : tw), y + 10, 3, 2, body);
    // legs
    const step = e.state === 'idle' ? Math.sin(e.anim * 8) * 2 : 0;
    rect(x + 6, y + 14 + step, 3, 6, dark);
    rect(x + 13, y + 14 - step, 3, 6, dark);
    // body
    rect(x + 4, y + 7, 15, 8, body);
    rect(x + 4, y + 12, 15, 3, belly);
    // neck and head
    const hx = f ? x + 15 : x - 2;
    rect(hx, y + 2, 9, 6, body);
    rect(hx + (f ? 5 : 0), y + 4, 5, 4, belly);
    const eyeX = f ? hx + 5 : hx + 1;
    rect(eyeX, y + 3, 2, 2, '#ffe066');
    // claws
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.2;
      rect(x - 4, y, e.w + 8, e.h + 2, '#d8ffc0');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  // the tyrant, drawn in a 66 x 56 box and mirrored for the other side
  function drawTrex(g, e) {
    const hurt = e.hurt > 0;
    const body = hurt ? '#ffffff' : '#6f7f45';
    const belly = hurt ? '#ffffff' : '#aab97c';
    const dark = hurt ? '#ffffff' : '#3b4620';
    const stripe = hurt ? '#ffffff' : '#59683a';
    const bite = e.state === 'bite' ? 3 : 0;
    const wind = e.state === 'wind' ? 2 : 0;
    const ox = Math.round(e.x), oy = Math.round(e.y) + wind;
    const f = e.face > 0;
    // mirror around the middle of the body when facing left
    const R = (dx, dy, w, h, c) => {
      const px = f ? ox + dx : ox + e.w - dx - w;
      rect(px, oy + dy, w, h, c);
    };

    rect(ox + e.w / 2 - 26, oy + e.h, 52, 3, 'rgba(0,0,0,0.34)');
    // tail, sweeping back and up
    R(-26, 18, 22, 5, body);
    R(-40, 12, 16, 4, body);
    R(-50, 8, 12, 3, body);
    // far leg
    R(24, 38, 9, 16, stripe);
    R(22, 52, 13, 4, dark);
    // body
    R(2, 16, 44, 24, body);
    R(4, 32, 40, 8, belly);
    R(10, 18, 6, 12, stripe);
    R(28, 18, 6, 12, stripe);
    // near leg
    R(10, 36, 11, 18, body);
    R(7, 52, 16, 4, dark);
    R(12, 46, 3, 6, dark);
    // small arms with claws
    R(40, 26, 9, 4, body);
    R(48, 29, 2, 3, dark);
    // neck
    R(40, 8 + bite, 12, 14, body);
    // head with jaw
    R(44, 2 + bite, 20, 12, body);
    R(46, 10 + bite, 18, 4, belly);
    R(62, 6 + bite, 3, 2, '#ffe066');
    for (let i = 0; i < 4; i++) R(48 + i * 4, 12 + bite, 2, 3, '#ece7d2');
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.12;
      rect(ox - 4, oy - 4, e.w + 8, e.h + 8, '#ffd2a0');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.3;
      rect(ox, oy, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawPortal(p) {
    const cx = Math.round(p.x), cy = Math.round(p.y);
    for (let i = 0; i < 3; i++) {
      const rx = 14 + i * 5 + Math.sin(p.t * 5 + i) * 2;
      ctx.globalAlpha = 0.5 - i * 0.12;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.55, rx, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#a8ecff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 12, 22, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7fd2ff';
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // a small pixel speech bubble, in world space
  function drawBubble(g, px, py, s) {
    const size = 7;
    const w = textWidth(s, size) + 12;
    const h = 16;
    const x = Math.round(px - w / 2);
    const y = Math.round(py - h - 12);
    ctx.globalAlpha = 0.94;
    rect(x, y, w, h, '#f4f6f8');
    rect(x + 1, y + 1, w - 2, 2, '#ffffff');
    // tail
    rect(x + w / 2 - 3, y + h, 6, 2, '#f4f6f8');
    rect(x + w / 2 - 1, y + h + 2, 2, 3, '#f4f6f8');
    ctx.globalAlpha = 1;
    text(s, x + 6, y + 4, size, '#12161c', 'left');
  }

  // ---------------------------------------------------------------- ai
  function trexAI(g, e, dt) {
    if (e.iframes > 0) e.iframes -= dt;
    if (e.hurt > 0) e.hurt -= dt;
    e.t += dt;
    e.anim += dt;
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, e.x) : g.player) || g.player;
    const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
    if (Math.abs(dx) > 4) e.face = dx >= 0 ? 1 : -1;

    if (!p || p.dead) {
      e.vx = approach(e.vx, 0, 300 * dt);
    } else if (e.state === 'idle') {
      // it only hunts what it can see
      if (Math.abs(dx) > 460) e.vx = approach(e.vx, 0, 300 * dt);
      else {
        e.vx = e.face * e.speed;
        if (Math.abs(dx) < BITE_REACH && Math.abs(p.y - e.y) < 74) {
          e.state = 'wind';
          e.t = 0;
          e.vx = 0;
          say('swing');
        }
      }
    } else if (e.state === 'wind') {
      e.vx = 0;
      if (e.t > 0.55) { e.state = 'bite'; e.t = 0; e.fired = false; say('swing'); }
    } else if (e.state === 'bite') {
      e.vx = e.face * 150;
      if (!e.fired && e.t > 0.06) {
        e.fired = true;
        const box = e.face > 0
          ? { x: e.x + e.w - 4, y: e.y + 4, w: 40, h: 40 }
          : { x: e.x - 36, y: e.y + 4, w: 40, h: 40 };
        if (overlap(box, p)) {
          damagePlayer(g, e.dmg, e.x + e.w / 2, p);
          spark(g, p.x + p.w / 2, p.y + p.h / 2, 14, '#ff8a5c', 170, 0.4);
        }
        g.shake = Math.max(g.shake, 6);
      }
      if (e.t > 0.34) { e.state = 'rec'; e.t = 0; }
    } else if (e.state === 'rec') {
      e.vx = approach(e.vx, 0, 500 * dt);
      if (e.t > 0.5) { e.state = 'idle'; e.t = 0; }
    }

    e.vy += GRAV * dt;
    moveEntity(e, dt, g.level.plats);
    if (e.x < 40) e.x = 40;
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.trex) { drawTrex(g, e); return; }
    if (e && e.raptor) { drawRaptor(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (e && e.trex && !e.dead) { trexAI(g, e, dt); return; }
    baseUpdateEnemy(g, e, dt);
  };

  // no level boss while the past is open: the T-Rex is the boss here
  const baseBossTrigger = checkBossTrigger;
  checkBossTrigger = function (g) {
    if (past) return;
    baseBossTrigger(g);
  };

  // one roll per run, and the car hits on one level
  const baseLoadLevel = loadLevel;
     loadLevel = function (i, fresh) {
    past = null;
    back = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player) return;
    const run = g.run;
    if (!run.pastPlan) {
      run.pastPlan = {
        hit: Math.random() < ngChance(CHANCE),
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = run.pastPlan;
    if (plan.armed && !(window.__kidnap && window.__kidnap.pending && window.__kidnap.pending.id === 'past')) plan.armed = false;
    if (!plan.hit || plan.fired || plan.armed || i !== plan.at) return;
    if (g.mode !== 'play') return;
    // one tear at a time: if another world is open, take the next level
    if (window.__rift && window.__rift.active) { plan.at = i + 1; return; }
    if (window.__ufo && window.__ufo.active) { plan.at = i + 1; return; }
    if (window.__pirates && window.__pirates.active) { plan.at = i + 1; return; }
    if (window.__hunter && window.__hunter.active) { plan.at = i + 1; return; }
    if (window.__valhalla && window.__valhalla.stage) { plan.at = i + 1; return; }
    // the roll already happened; the car waits for an ordinary walk
    if (window.__kidnap && window.__kidnap.arm) {
      plan.armed = true;
      if (!window.__kidnap.arm('past', g)) { plan.armed = false; plan.at = i + 1; }
      return;
    }
    plan.fired = true;
    startPast(g);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (past && (g.mode === 'dead' || g.mode === 'win')) { past = null; back = null; }

    if (past && g.mode === 'play') {
      past.t += dt;
      if (past.flash > 0) past.flash -= dt;
      if (past.clever > 0) past.clever -= dt;

      if (past.phase === 'car') {
        past.carT += dt;
        if (past.carT > 0.62 && !past.hitDone) {
          past.hitDone = true;
          past.flash = 0.5;
          g.shake = 14;
          say('hit');
        }
        if (past.carT > 1.7) beginWorld(g);
      }

      if (past.phase === 'world') {
        const p = g.player;
        // first raptor close by: say the line
        if (!past.saidClever) {
          for (const e of g.enemies) {
            if (!e.raptor) continue;
            if (Math.abs(e.x - p.x) < 150 && Math.abs(e.y - p.y) < 70) {
              past.saidClever = true;
              past.clever = 4.2;
              break;
            }
          }
        }
        // the tyrant falls: a portal opens where it stood
        if (!past.killed && past.trex && past.trex.dead) {
          past.killed = true;
          past.portal = {
            x: past.trex.x + past.trex.w / 2,
            y: g.level.groundY - 44,
            t: 0
          };
          banner('THE TYRANT FALLS', 'A PORTAL OPENS · STEP INTO IT', '#a8ecff');
          say('level');
        }
        if (past.portal) {
          past.portal.t += dt;
          // give the knight a moment to see the portal before it takes him
          if (past.portal.t > 1.5 &&
              Math.abs((p.x + p.w / 2) - past.portal.x) < 34 &&
              Math.abs((p.y + p.h / 2) - past.portal.y) < 56) {
            endPast(g);
          }
        }
      }
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!past || g.mode !== 'play') return;
    const lv = g.level;

    // jungle light
    ctx.globalAlpha = 0.13;
    rect(0, 0, W, H, '#3a7a3f');
    ctx.globalAlpha = 1;

    // foreground ferns, parallax with the camera
    if (lv) {
      for (let i = 0; i < 9; i++) {
        const bx = ((i * 173) % (W + 200)) - 100 - (g.cam.x * 0.15) % 173;
        const by = lv.groundY;
        ctx.globalAlpha = 0.4;
        for (let k = -2; k <= 2; k++) {
          rect(bx + k * 7, by - 22 + Math.abs(k) * 5, 3, 22 - Math.abs(k) * 5, '#1f4426');
        }
        ctx.globalAlpha = 1;
      }
    }

    if (past.phase === 'car') {
      const sy = (lv ? lv.groundY : H - 60) - 46;
      const sx = -60 + past.carT * 760;
      drawDeLorean(sx, sy, past.carT);
      if (past.flash > 0) {
        ctx.globalAlpha = Math.min(0.9, past.flash * 1.8);
        rect(0, 0, W, H, '#dff4ff');
        ctx.globalAlpha = 1;
      }
    }

    if (past.flash > 0 && past.phase !== 'car') {
      ctx.globalAlpha = Math.min(0.7, past.flash * 1.6);
      rect(0, 0, W, H, '#dff4ff');
      ctx.globalAlpha = 1;
    }

    if (past.portal) drawPortal(past.portal);

    // tyrant health, floating over its head so it never covers the HUD
    const t = past.trex;
    if (t && !t.dead && past.phase === 'world') {
      const sx = t.x + t.w / 2 - g.cam.x;
      if (sx > -120 && sx < W + 120) {
        const bw = 76, bx = Math.round(sx - bw / 2), by = Math.round(t.y - 16);
        text('TYRANT KING', Math.round(sx), by - 12, 7, '#e8c8b0', 'center');
        rect(bx - 1, by - 1, bw + 2, 8, 'rgba(6,8,12,0.85)');
        rect(bx, by, bw, 6, '#2a1512');
        rect(bx, by, bw * clamp(t.hp / t.maxHp, 0, 1), 6, '#c04a32');
      }
    }

    // clever girl
    if (past.clever > 0 && g.player) {
      drawBubble(g, g.player.x - g.cam.x + g.player.w / 2, g.player.y - 6, 'clever girl');
    }
  };

  window.__past = {
    get active() { return !!past; },
    get state() { return past; },
    get plan() { return GAME.run && GAME.run.pastPlan; },
    start: () => startPast(GAME),
    leave: () => endPast(GAME),
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    chance: CHANCE
  };
})();
