/* Hollow Vigil: the hunter.
   One run in a hundred, a machine in a man's shape steps out of the dark.
   It follows the knight from level to level and it does not tire.
   Beat it and it drops a sawed-off shotgun. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;

  const CHANCE = 0.01;          // one roll for the whole run
  let hunter = null;            // the machine, while it is in this level

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub, t: 3.2, color: c || '#cfe2ff' };
  }

  function makeHunter(g, x) {
    const lv = g.level;
    const e = createEnemy('husk', x, lv.groundY, lv.index);
    e.hunter = true;
    e.w = 16;
    e.h = 28;
    e.hp = e.maxHp = Math.round(560 + lv.index * 55);
    e.dmg = 26 + lv.index * 1.6;
    e.speed = 104 + lv.index * 2;
    e.gold = 200;
    e.state = 'idle';
    e.t = 0;
    e.anim = 0;
    e.shift = 3;
    e.jumpCool = 0;
    e.face = -1;
    e.x = x;
    e.y = lv.groundY - e.h;
    return e;
  }

  function startHunter(g) {
    const lv = g.level, p = g.player;
    if (!lv || !p) return;
    const x = clamp(p.x + 340, 60, lv.width - 60);
    const e = makeHunter(g, x);
    g.enemies.push(e);
    hunter = e;
    g.shake = 8;
    banner('A SILVER MAN', 'IT WALKS THROUGH BULLETS · FIGHT OR RUN', '#cfe2ff');
    say('boss');
  }

  function sawedoffItem() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'sawedoff',
      name: 'Sawed-Off', dmg: 34, spd: 0.55, reach: 1.0
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'sawedoff', kind: 'weapon', name: 'Sawed-Off', source: 'THE HUNTER',
    desc: 'The prize of the hunter. Cast now shoots.', make: sawedoffItem
  });

  function hunterDie(g, e) {
    hunter = null;
    const run = g.run;
    if (!run) return;
    const gun = sawedoffItem();
    run.inventory.push(gun);
    run.equipped.weapon = gun;
    refreshStats();
    banner('THE MACHINE STOPS', 'SAWED-OFF TAKEN · CAST NOW SHOOTS', '#ffd76a');
    say('bossdie');
    spark(g, e.x + e.w / 2, e.y + e.h / 2, 40, '#cfe2ff', 240, 1.2);
  }

  // ---------------------------------------------------------------- the hunt
  function wallAhead(g, e) {
    const x = e.face > 0 ? e.x + e.w + 2 : e.x - 6;
    for (const p of g.level.plats) {
      if (p.oneway) continue;
      if (x > p.x && x < p.x + p.w && e.y + e.h > p.y + 2 && e.y < p.y + p.h) return true;
    }
    return false;
  }

  function hunterAI(g, e, dt) {
    if (e.iframes > 0) e.iframes -= dt;
    if (e.hurt > 0) e.hurt -= dt;
    e.t += dt;
    e.anim += dt;
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, e.x) : g.player) || g.player;
    if (!p) return;
    const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
    const dy = (p.y + p.h / 2) - (e.y + e.h / 2);
    if (Math.abs(dx) > 3) e.face = dx >= 0 ? 1 : -1;

    if (p.dead) {
      e.vx = approach(e.vx, 0, 400 * dt);
    } else if (e.state === 'idle') {
      e.vx = approach(e.vx, e.face * e.speed, 900 * dt);
      e.shift -= dt;
      if (e.shift <= 0 && Math.abs(dx) > 150) {
        // liquid metal: it does not walk when it can flow
        e.shift = 5.5;
        e.state = 'shift';
        e.t = 0;
        e.vx = 0;
        say('cast');
      } else if (Math.abs(dx) < 30 && Math.abs(dy) < 44) {
        e.state = 'wind';
        e.t = 0;
        e.vx = 0;
        say('swing');
      }
      e.jumpCool -= dt;
      if (e.onGround && e.jumpCool <= 0 && (dy < -26 || wallAhead(g, e))) {
        e.vy = -382;
        e.jumpCool = 0.75;
      }
    } else if (e.state === 'shift') {
      e.vx = 0;
      if (e.t > 0.24) {
        const side = dx >= 0 ? -1 : 1;
        e.x = clamp(p.x + side * 66, 20, g.level.width - 40);
        e.y = p.y - 2;
        e.vx = 0;
        e.vy = 0;
        spark(g, e.x + e.w / 2, e.y + e.h / 2, 16, '#cfe2ff', 150, 0.4);
        e.state = 'idle';
        e.t = 0;
      }
    } else if (e.state === 'wind') {
      e.vx = 0;
      if (e.t > 0.3) { e.state = 'slash'; e.t = 0; e.fired = false; say('swing'); }
    } else if (e.state === 'slash') {
      e.vx = e.face * 270;
      if (!e.fired && e.t > 0.05) {
        e.fired = true;
        const box = e.face > 0
          ? { x: e.x + e.w - 4, y: e.y + 2, w: 32, h: e.h }
          : { x: e.x - 28, y: e.y + 2, w: 32, h: e.h };
        const list = (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
        for (const q of list) {
          if (!q || q.dead || !overlap(box, q)) continue;
          damagePlayer(g, e.dmg, e.x + e.w / 2, q);
          spark(g, q.x + q.w / 2, q.y + q.h / 2, 12, '#ff9a6a', 160, 0.35);
        }
        g.shake = Math.max(g.shake, 5);
      }
      if (e.t > 0.22) { e.state = 'rec'; e.t = 0; }
    } else if (e.state === 'rec') {
      e.vx = approach(e.vx, 0, 700 * dt);
      if (e.t > 0.24) { e.state = 'idle'; e.t = 0; }
    }

    e.vy += GRAV * dt;
    moveEntity(e, dt, g.level.plats);
    if (e.x < 20) e.x = 20;
    if (e.y > g.level.groundY + 240) {
      // a pit is not the end of it
      e.x = clamp(p.x + 30, 20, g.level.width - 40);
      e.y = g.level.groundY - e.h;
      e.vy = 0;
      spark(g, e.x + e.w / 2, e.y + e.h / 2, 12, '#cfe2ff', 130, 0.4);
    }
  }

  // ---------------------------------------------------------------- art
  function drawHunter(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const shift = e.state === 'shift';
    const metal = hurt ? '#ffffff' : (shift ? '#eaf4ff' : '#a9b6c4');
    const metalLit = hurt ? '#ffffff' : '#dfe8f2';
    const cloth = hurt ? '#ffffff' : '#1b2433';
    const clothLit = hurt ? '#ffffff' : '#2b3749';
    const skin = hurt ? '#ffffff' : '#c8a184';
    const f = e.face > 0;
    const step = Math.round(Math.sin(e.anim * 10) * 2);

    // liquid-metal shimmer when it moves
    if (shift) {
      ctx.globalAlpha = 0.25;
      rect(x - 6, y - 4, e.w + 12, e.h + 8, '#cfe2ff');
      ctx.globalAlpha = 1;
    }

    rect(x + e.w / 2 - 9, y + e.h, 18, 2, 'rgba(0,0,0,0.36)');

    // legs, dark trousers
    rect(x + 2, y + 20 + step, 5, 8, cloth);
    rect(x + 9, y + 20 - step, 5, 8, clothLit);
    rect(x + 1, y + 26 + step, 7, 2, '#10161f');
    rect(x + 8, y + 26 - step, 7, 2, '#10161f');

    // broad torso, silver shirt
    rect(x + 1, y + 8, 14, 13, metal);
    rect(x + 1, y + 8, 14, 2, metalLit);
    rect(x + 3, y + 15, 10, 2, '#7c8794');
    rect(x + 1, y + 18, 14, 3, cloth);
    // belt and badge
    rect(x + 2, y + 16, 2, 2, '#e8bd63');
    rect(f ? x + 11 : x + 3, y + 11, 2, 2, '#e8bd63');

    // wide shoulders
    rect(x - 1, y + 7, 5, 5, metal);
    rect(x + 12, y + 7, 5, 5, metal);
    rect(x - 1, y + 7, 5, 1, metalLit);
    rect(x + 12, y + 7, 5, 1, metalLit);

    // head: square jaw, short hair, black sunglasses
    rect(x + 4, y, 9, 8, skin);
    rect(x + 4, y, 9, 2, '#4a3b2e');
    rect(x + 3, y - 1, 11, 2, '#3b2f25');
    const eyeX = f ? x + 8 : x + 4;
    rect(eyeX, y + 3, 5, 2, '#0a0c10');
    rect(eyeX + 1, y + 3, 1, 1, '#3a4a5c');

    // arm and blade
    const ax = f ? x + 14 : x - 4;
    rect(ax, y + 11, 5, 7, metal);
    if (e.state === 'wind' || e.state === 'slash') {
      const bx = f ? x + e.w + 2 : x - 12;
      rect(bx, y + 12, 12, 2, '#e6f0fa');
    }
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.18;
      rect(x - 4, y - 2, e.w + 8, e.h + 4, '#cfe2ff');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.hunter) { drawHunter(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (e && e.hunter) {
      if (!e.dead) hunterAI(g, e, dt);
      if (e.dead && !e.rewarded) { e.rewarded = true; hunterDie(g, e); }
      return;
    }
    baseUpdateEnemy(g, e, dt);
  };

  // it follows the knight from level to level until one of them falls
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    const carry = (hunter && !hunter.dead) ? hunter : null;
    hunter = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player) return;

    if (carry) {
      carry.x = clamp(g.player.x + 220, 60, g.level.width - 60);
      carry.y = g.level.groundY - carry.h;
      carry.vx = 0;
      carry.vy = 0;
      carry.state = 'idle';
      carry.t = 0;
      g.enemies.push(carry);
      hunter = carry;
      banner('IT FOLLOWS', 'THE SILVER MAN IS STILL HUNTING', '#cfe2ff');
      return;
    }

    const run = g.run;
    if (!run.hunterPlan) {
      run.hunterPlan = {
        hit: Math.random() < ngChance(CHANCE),
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = run.hunterPlan;
    if (!plan.hit || plan.fired || i !== plan.at) return;
    if (g.mode !== 'play') return;
    // one event at a time: take the next level if a tear is already open
    if (window.__rift && window.__rift.active) { plan.at = i + 1; return; }
    if (window.__past && window.__past.active) { plan.at = i + 1; return; }
    plan.fired = true;
    startHunter(g);
  };

  // death ends the hunt; the next level must not carry it
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (hunter && (g.mode === 'dead' || g.mode === 'win')) hunter = null;
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!hunter || hunter.dead || g.mode !== 'play') return;
    const cx = hunter.x + hunter.w / 2 - g.cam.x;
    if (cx < -140 || cx > W + 140) return;
    const bw = 84, bx = Math.round(cx - bw / 2), by = Math.round(hunter.y - 16);
    text('T-1000', Math.round(cx), by - 12, 7, '#cfe2ff', 'center');
    rect(bx - 1, by - 1, bw + 2, 8, 'rgba(6,8,12,0.85)');
    rect(bx, by, bw, 6, '#1a2230');
    rect(bx, by, bw * clamp(hunter.hp / hunter.maxHp, 0, 1), 6, '#9fc6e0');
  };

  // a new run forgets the machine: it must not follow into a fresh game
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    hunter = null;
    baseStartNewGame();
  };

  window.__hunter = {
    get active() { return !!hunter; },
    get state() { return hunter; },
    get plan() { return GAME.run && GAME.run.hunterPlan; },
    start: () => startHunter(GAME),
    leave: () => { if (hunter) hunter.dead = true; hunter = null; },
    chance: CHANCE
  };
})();
