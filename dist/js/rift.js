/* Hollow Vigil: random events.
   Event one: the veil tears. The knight is thrown 400 years ahead,
   into a level full of the dead. Clear them all and the shotgun is yours.
   It is the only way to find the gun: chests never drop it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;

  const CHANCE = 0.15;          // one roll for the whole run
  const RIFT_TIME = 90;         // the tear closes after this long, with no gun
  const SHOT_COST = 20;

  let rift = null;              // { total, t, flash, done, warned }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub, t: 3.2, color: color || '#7fd2ff' };
  }

  // ---------------------------------------------------------------- zombies
  function spawnZombies(g) {
    const lv = g.level;
    const p = g.player;
    if (!lv || !p) return 0;
    const grounds = lv.plats.filter(q => q.g).sort((a, b) => a.x - b.x);
    if (!grounds.length) return 0;

    const count = 5 + Math.floor(lv.index / 3);
    let spawned = 0;
    for (let k = 0; k < count; k++) {
      // put two thirds of the horde ahead, the rest behind
      const wanted = p.x + (k < count * 0.66 ? 150 + k * 46 : -90 - k * 34);
      let best = null, bestD = Infinity;
      for (const gr of grounds) {
        const x = clamp(wanted, gr.x + 24, gr.x + gr.w - 24);
        const d = Math.abs(x - wanted);
        if (d < bestD) { bestD = d; best = x; }
      }
      if (best === null) continue;
      const e = createEnemy('husk', best, lv.groundY, lv.index);
      e.zombie = true;
      e.hp = e.maxHp = Math.round(62 + lv.index * 12);
      e.dmg = 13 + lv.index * 1.6;
      e.speed = 38 + lv.index;
      e.x = best;
      e.y = lv.groundY - e.h;
      g.enemies.push(e);
      spark(g, best + e.w / 2, lv.groundY - 8, 8, '#7fd2a2', 90, 0.45);
      spawned++;
    }
    return spawned;
  }

  function startRift(g) {
    const total = spawnZombies(g);
    if (!total) return;
    rift = { total: total, t: 0, flash: 0.32, done: false, warned: false };
    banner('THE VEIL TEARS', '400 YEARS AHEAD · THE DEAD ARE WAITING', '#7fd2ff');
    g.shake = 9;
    say('boss');
  }

  function closeRift(g, won) {
    if (!rift || rift.done) return;
    rift.done = true;
    if (won) {
      giveShotgun(g);
    } else {
      banner('THE RIFT CLOSES', 'THE GUN STAYS LOST', '#9aa3b2');
      say('miss');
    }
    // clear any leftovers so the level plays on normally
    for (const e of g.enemies) if (e.zombie) { e.dead = true; }
    rift = null;
  }

  function shotgunItem() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'shotgun',
      name: 'Hollow Shotgun', dmg: 24, spd: 0.62, reach: 1.0
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'shotgun', kind: 'weapon', name: 'Hollow Shotgun', source: 'THE RIFT',
    desc: 'Six pellets. Click or J to fire. The prize of the rift.', make: shotgunItem
  });

  function giveShotgun(g) {
    const run = g.run;
    if (!run) return;
    const has = run.inventory.some(it => it.base === 'shotgun');
    if (has) {
      run.gold += 60;
      banner('THE DEAD FALL', 'THE GUN IS ALREADY YOURS · +60 GOLD', '#ffd76a');
      say('pickup');
      return;
    }
    const gun = shotgunItem();
    run.inventory.push(gun);
    run.equipped.weapon = gun;
    refreshStats();
    banner('THE HOLLOW SHOTGUN', 'SIX PELLETS · CLICK OR J TO FIRE', '#ffd76a');
    say('level');
  }

  // ---------------------------------------------------------------- zombie art
  function drawZombie(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#93b081';
    const dark = hurt ? '#ffffff' : '#4c6444';
    const cloth = hurt ? '#ffffff' : '#333a30';

    rect(x + e.w / 2 - 5, y + e.h, 10, 2, 'rgba(0,0,0,0.35)');
    // legs
    const step = e.state === 'idle' ? Math.sin(e.anim * 6) * 1.5 : 0;
    rect(x + 3, y + 16 + step, 4, 10, dark);
    rect(x + 9, y + 16 - step, 4, 10, dark);
    // body
    rect(x + 3, y + 7, 10, 10, cloth);
    rect(x + 3, y + 7, 10, 2, '#454e3f');
    // head
    rect(x + 4, y, 8, 7, skin);
    rect(x + 4, y, 8, 1, '#b6d0a2');
    const eyeX = e.face > 0 ? x + 9 : x + 5;
    rect(eyeX, y + 2, 2, 2, '#d8433a');
    rect(eyeX + (e.face > 0 ? -2 : 2), y + 2, 1, 2, '#7a2f2a');
    // arms out in front
    const ax = e.face > 0 ? x + 12 : x - 6;
    rect(ax, y + 8, 8, 3, skin);
    rect(ax + (e.face > 0 ? 6 : 0), y + 9, 2, 3, dark);

    if (e.state === 'wind') {
      ctx.globalAlpha = 0.16;
      rect(x - 4, y - 2, e.w + 8, e.h + 4, '#b6ffcf');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- hooks
  // zombies are husks under the hood, so the normal enemy logic drives them
  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.zombie) { drawZombie(g, e); return; }
    baseDrawEnemy(g, e);
  };

  // the shotgun fires a spread instead of swinging
  const baseStartAttack = startAttack;
  startAttack = function (g, p, type) {
    const w = g.run && g.run.equipped ? g.run.equipped.weapon : null;
    if (!w || w.base !== 'shotgun') { baseStartAttack(g, p, type); return; }
    if (p.stam < SHOT_COST) { say('miss'); return; }
    p.stam -= SHOT_COST;
    p.state = 'attack';
    p.t = 0;
    p.dur = 0.42;
    p.attackType = 'shot';
    p.hitSet = new Set(g.enemies.concat(g.boss ? [g.boss] : []));  // no melee hit
    const cx = p.x + p.w / 2 + p.face * 12;
    const cy = p.y + p.h * 0.45;
    for (let k = 0; k < 6; k++) {
      const a = (k - 2.5) * 0.085 + rand(-0.02, 0.02);
      proj(g, {
        x: cx, y: cy,
        vx: Math.cos(a) * p.face * 430, vy: Math.sin(a) * 430,
        r: 2, dmg: Math.max(1, Math.round(g.stats.dmg * 0.52)),
        color: '#ffd76a', team: 'player', life: 0.42, solid: true, kind: 'pellet'
      });
    }
    spark(g, cx, cy, 10, '#ffd76a', 140, 0.2);
    floatText(g, cx, cy - 10, 'BOOM', '#ffd76a', 8);
    g.shake = Math.max(g.shake, 4);
    say('boss');
  };

  // one roll per run: 15% of runs get a single tear, on one level
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    rift = null;                       // a new level abandons any open tear
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player) return;
    const run = g.run;
    if (!run.riftPlan) {
      // a new run: pick if it happens and on which level (never the first)
      run.riftPlan = {
        hit: Math.random() < ngChance(CHANCE),
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = run.riftPlan;
    if (!plan.hit || plan.fired || i !== plan.at) return;
    if (g.mode !== 'play') return;
    plan.fired = true;
    startRift(g);
  };

  // clock the tear and check the horde
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (rift && (g.mode === 'dead' || g.mode === 'win')) rift = null;   // death or victory ends it
    if (rift && g.mode === 'play') {
      rift.t += dt;
      if (rift.flash > 0) rift.flash -= dt;
      let alive = 0;
      for (const e of g.enemies) if (e.zombie && !e.dead) alive++;
      if (!rift.warned && rift.t > RIFT_TIME - 10 && alive > 0) {
        rift.warned = true;
        banner('THE TEAR IS CLOSING', '10 SECONDS', '#ff9a6a');
      }
      if (alive === 0 && rift.t > 1.0) closeRift(g, true);
      else if (rift.t > RIFT_TIME) closeRift(g, false);
    }
    baseUpdate(dt);
  };

  // the flash and the glitches that sell "you are not here any more"
  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!rift || g.mode !== 'play') return;
    if (rift.flash > 0) {
      ctx.globalAlpha = Math.min(0.6, rift.flash * 1.8);
      rect(0, 0, W, H, '#dff4ff');
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 0.07;
    rect(0, 0, W, H, '#2f7f9a');
    ctx.globalAlpha = 1;
    const n = 3 + Math.floor(Math.abs(Math.sin(rift.t * 1.7)) * 4);
    for (let k = 0; k < n; k++) {
      const y = (Math.floor(rift.t * 90) * 37 + k * 71) % H;
      ctx.globalAlpha = 0.05 + 0.05 * Math.abs(Math.sin(rift.t * 3 + k));
      rect(0, y, W, 1, '#7fd2ff');
    }
    ctx.globalAlpha = 1;
  };

  window.__rift = {
    get active() { return !!rift; },
    get plan() { return GAME.run && GAME.run.riftPlan; },
    get state() { return rift; },
    get left() { return rift ? rift.total : 0; },
    start: () => startRift(GAME),
    leave: () => { if (rift) closeRift(GAME, false); },
    chance: CHANCE
  };
})();
