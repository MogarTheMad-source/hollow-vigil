/* Hollow Vigil: the abduction.
   One run in a hundred, a light takes the knight off the road.
   He wakes on a grey ship, full of grey aliens. Their queen holds the bridge.
   Beat her and the ship gives up a laser sword, then puts him back where the
   beam found him. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof createBoss !== 'function' || typeof proj !== 'function') return;

  const CHANCE = 0.01;        // one run in a hundred
  const SHIP_NAME = 'The Alien Ship';

  let inUfo = false;
  let back = null;            // where the beam took the knight
  let queen = null;           // the queen while she fights

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#9fe8c8' };
  }

  // ---------------------------------------------------------------- the ship
  function shipLevel(g) {
    const groundY = 300;
    const width = 2200;
    const arenaW = 520;
    const arenaStart = width - arenaW;
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    const floor = { x: 0, y: groundY, w: arenaStart - 40, h: 74, g: true };
    plats.push(floor);
    const arenaFloor = { x: arenaStart - 40, y: groundY, w: arenaW + 180, h: 74, g: true };
    plats.push(arenaFloor);
    for (const px of [280, 760, 1180, 1520]) {
      plats.push({ x: px, y: 258, w: 96, h: 14, oneway: true });
    }
    plats.push({ x: arenaStart + 40, y: 250, w: 100, h: 14, oneway: true });
    plats.push({ x: arenaStart + 360, y: 250, w: 100, h: 14, oneway: true });
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

    return {
      index: g.levelIndex,
      def: {
        name: SHIP_NAME,
        sky: ['#080c18', '#131a30'],
        far: '#101828', mid: '#1a2438',
        stone: '#46536b', stoneDark: '#232c3e', top: '#8fa8c8',
        accent: '#9fe8c8'
      },
      width, arenaStart, arenaW, groundY,
      plats, grounds: [floor, arenaFloor], deco: [],
      spawn: { x: 44, y: groundY - 40 },
      ember: { x: 1000, y: groundY - 24, used: false },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: {
        name: 'The Alien Queen', ai: 'lord', color: '#9fe8c8',
        hp: 620 + g.levelIndex * 40, dmg: 20 + g.levelIndex,
        w: 56, h: 66, x: arenaStart + 300, y: groundY - 66, queen: true
      }
    };
  }

  function greys(lv, g) {
    const spots = [380, 620, 880, 1120, 1360, 1540];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy(i % 3 === 2 ? 'brute' : 'husk', spots[i], lv.groundY, g.levelIndex);
      e.grey = true;
      e.hp = Math.round(e.hp * 1.15);
      e.maxHp = e.hp;
      e.gold = 7 + i;
      list.push(e);
    }
    return list;
  }

  // ---------------------------------------------------------------- the trip
  function enterUfo(g) {
    if (inUfo || !g || !g.run || !g.player || !g.level) return false;
    if (window.__ufo && window.__ufo.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = shipLevel(g);
    g.level = lv;
    g.enemies = greys(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    queen = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 8;
    inUfo = true;
    banner('A LIGHT TAKES YOU', 'A GREY SHIP  ·  KILL THE QUEEN TO GO HOME', '#9fe8c8');
    say('boss');
    return true;
  }

  function leaveUfo(g) {
    if (!inUfo) return false;
    const s = back;
    inUfo = false;
    back = null;
    queen = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = s.enemies.filter(e => !e.dead);
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      p.dead = false;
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
    p.iframes = 1.6;
    g.shake = 0;
    g.mode = 'play';
    banner('THE SHIP LETS YOU GO', 'BACK WHERE THE BEAM TOOK YOU', '#9fe8c8');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- the sword
  function laserSword() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'laserblade',
      name: 'Laser Sword', dmg: 24, spd: 1.2, reach: 1.45
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'laserblade', kind: 'weapon', name: 'Laser Sword', source: 'UFO CRASH',
    desc: 'It hums. It cuts. Taken from the alien queen.', make: laserSword
  });

  function giveSword(g) {
    if (!g || !g.run) return;
    if (g.run.inventory.some(it => it && it.base === 'laserblade')) return;
    const sword = laserSword();
    g.run.inventory.push(sword);
    g.run.equipped.weapon = sword;
    refreshStats();
  }

  // the queen never reaches the normal boss path: no crown, no keeper, no extra
  function finishQueen(g, b) {
    b.hp = 0;
    b.dead = true;
    queen = null;
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 14;
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#9fe8c8', 260, 1.5);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);
    say('bossdie');
    const run = g.run;
    run.boons.hp += 12;
    run.boons.dmg += 1;
    refreshStats();
    if (g.player) {
      g.player.hp = g.player.maxHp;
      g.player.mp = g.player.maxMp;
    }
    g.level.gateOpen = true;
    giveSword(g);
    banner('THE QUEEN FALLS', 'LASER SWORD TAKEN  ·  THE BEAM AT THE END TAKES YOU HOME', '#9fe8c8');
  }

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.queen && !b.dead && b.hp - dmg <= 0) {
      finishQueen(g, b);
      return;
    }
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  // ---------------------------------------------------------------- art
  function drawGrey(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#b9c4bd';
    const skinD = hurt ? '#ffffff' : '#93a199';
    const step = e.state === 'idle' ? Math.sin(e.anim * 8) * 1.2 : 0;
    // legs
    rect(x + 4, y + 18 + step, 3, 8, skinD);
    rect(x + 9, y + 18 - step, 3, 8, skinD);
    // thin body
    rect(x + 3, y + 8, 10, 12, skin);
    rect(x + 3, y + 8, 10, 1, '#d8e2db');
    // long arms
    rect(x + 0, y + 9, 3, 9, skinD);
    rect(x + 13, y + 9, 3, 9, skinD);
    // long neck and big head
    rect(x + 6, y + 6, 4, 3, skinD);
    rect(x + 2, y - 3, 12, 10, skin);
    rect(x + 2, y - 3, 12, 1, '#d8e2db');
    // the black eyes, tilted
    const f = e.face > 0 ? 1 : -1;
    rect(x + 4 + (f > 0 ? 0 : 4), y + 1, 3, 3, '#0a0d14');
    rect(x + 9 + (f > 0 ? 0 : 4), y + 1, 3, 3, '#0a0d14');
    rect(x + 5 + (f > 0 ? 0 : 4), y + 2, 1, 1, '#2b3a4a');
    rect(x + 10 + (f > 0 ? 0 : 4), y + 2, 1, 1, '#2b3a4a');
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.18;
      rect(x - 4, y - 6, e.w + 8, e.h + 8, '#9fe8c8');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawQueen(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const skin = hurt ? '#ffffff' : '#a9b8ae';
    const dark = hurt ? '#ffffff' : '#7d8d84';
    const robe = hurt ? '#ffffff' : '#2c3a44';
    const f = b.face || 1;

    // robe
    rect(x + 6, y + 34, 44, 32, robe);
    rect(x + 6, y + 34, 44, 3, hurt ? '#ffffff' : '#4a5c68');
    rect(x + 14, y + 40, 28, 26, hurt ? '#ffffff' : '#1e2a32');
    // shoulders and arms
    rect(x + 0, y + 26, 12, 22, skin);
    rect(x + 44, y + 26, 12, 22, skin);
    rect(x + 0, y + 26, 12, 2, dark);
    rect(x + 44, y + 26, 12, 2, dark);
    // claw hands
    rect(x - 2, y + 44, 6, 6, dark);
    rect(x + 50, y + 44, 6, 6, dark);
    // neck and huge head
    rect(x + 22, y + 20, 12, 10, skin);
    rect(x + 10, y + 2, 36, 22, skin);
    rect(x + 10, y + 2, 36, 2, '#c8d8ce');
    // black eyes
    rect(x + 15, y + 8, 8, 7, '#07090f');
    rect(x + 33, y + 8, 8, 7, '#07090f');
    rect(x + 17, y + 10, 2, 2, '#7dffe0');
    rect(x + 35, y + 10, 2, 2, '#7dffe0');
    // mouth
    rect(x + 24, y + 18, 8, 2, '#0a0d14');
    // crown of bone
    rect(x + 12, y - 2, 32, 4, hurt ? '#ffffff' : '#d8c9a8');
    for (let k = 0; k < 5; k++) {
      rect(x + 13 + k * 7, y - 8, 2, 7, hurt ? '#ffffff' : '#e8dcc0');
      rect(x + 13 + k * 7, y - 9, 2, 1, hurt ? '#ffffff' : '#fff4d8');
    }
    // green glow behind the eyes and in the hands
    if (!hurt) {
      ctx.globalAlpha = 0.22;
      rect(x + 14, y + 7, 10, 9, '#7dffe0');
      rect(x + 32, y + 7, 10, 9, '#7dffe0');
      ctx.globalAlpha = 0.16;
      rect(x - 1, y + 28, 56, 24, '#7dffe0');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, b.w, b.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawShip(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#05070f');
    grd.addColorStop(0.7, '#0d1424');
    grd.addColorStop(1, '#070a12');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // stars
    for (let i = 0; i < 60; i++) {
      const x = ((i * 197 + 31) % (W + 20)) - 10;
      const y = ((i * 71) % 210);
      ctx.globalAlpha = 0.25 + ((i * 13) % 7) * 0.09;
      rect(x - g.cam.x * 0.04 % W, y, 1, 1, '#dfe9ff');
    }
    ctx.globalAlpha = 1;

    // the planet below the ship
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#2b4a72';
    ctx.beginPath();
    ctx.arc(W * 0.24 - g.cam.x * 0.06, H + 60, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f6a8a';
    ctx.beginPath();
    ctx.arc(W * 0.24 - g.cam.x * 0.06 + 14, H + 52, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // hull ribs
    for (let i = 0; i < 10; i++) {
      const x = i * 260 - (g.cam.x * 0.5) % 260;
      rect(x, 40, 10, g.level.groundY - 40, '#131c2e');
      rect(x + 3, 40, 2, g.level.groundY - 40, '#223049');
    }
    // glowing strips
    for (let i = 0; i < 8; i++) {
      const x = i * 320 - (g.cam.x * 0.5) % 320;
      rect(x, 96, 120, 3, 'rgba(125,255,224,0.22)');
      rect(x, 104, 60, 1, 'rgba(125,255,224,0.12)');
    }
    // mist near the floor
    const fog = ctx.createLinearGradient(0, g.level.groundY - 60, 0, g.level.groundY);
    fog.addColorStop(0, 'rgba(125,255,224,0)');
    fog.addColorStop(1, 'rgba(125,255,224,0.10)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, g.level.groundY - 60, W, 60);
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inUfo) { baseDrawBackground(g); return; }
    drawShip(g);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.grey) { drawGrey(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.queen) { if (!b.dead) drawQueen(g, b); return; }
    baseDrawBoss(g, b);
  };

  // the laser sword glows in the hand, over the thin blade the game draws
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead) return;
    const w = g.run && g.run.equipped ? g.run.equipped.weapon : null;
    if (!w || w.base !== 'laserblade') return;
    const L = Math.max(14, 18 * g.stats.reach);
    let rot = -1.35;
    let hx = 11, hy = 12;
    if (p.state === 'attack') {
      const prog = clamp(p.t / p.dur, 0, 1);
      hx = 10;
      rot = lerp(-1.5, 1.35, prog);
    }
    ctx.save();
    ctx.translate(Math.round(p.x) + (p.face > 0 ? 0 : p.w), Math.round(p.y));
    ctx.scale(p.face, 1);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.28;
    rect(2, -3, L + 4, 6, '#7dffe0');
    ctx.globalAlpha = 1;
    rect(2, -2, 3, 4, '#2c3140');
    rect(4, -1, L, 2, '#c8fff0');
    rect(4, -2, L, 1, '#ffffff');
    rect(4, 1, L, 1, '#7dffe0');
    ctx.restore();
    ctx.restore();
  };

  // ---------------------------------------------------------------- hooks
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss(def, level);
    if (def && def.name === 'The Alien Queen') {
      b.queen = true;
      queen = b;
    }
    return b;
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.queen && !b.dead) {
      b.acidT = (b.acidT === undefined ? 2 : b.acidT) - dt;
      if (b.acidT <= 0 && b.state !== 'intro') {
        b.acidT = b.enraged ? 1.4 : 2.1;
        bossFan(g, b, b.enraged ? 5 : 3, 0.28, 260);
        say('cast');
      }
    }
    baseUpdateBoss(g, b, dt);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inUfo && g.mode === 'play' && g.level && g.level.gateOpen && g.player && typeof K !== 'undefined' && K.interact()) {
      const gate = g.level.gate;
      if (Math.abs(gate.x - (g.player.x + g.player.w / 2)) < 48) {
        leaveUfo(g);
        endFrameInput();
        baseUpdate(dt);
        return;
      }
    }
    baseUpdate(dt);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inUfo = false;
    back = null;
    queen = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player) return;
    // the beam only finds you on the road: level 1 may be the Old West
    if (i < 1) return;
    if (!g.run.ufoPlan) {
      g.run.ufoPlan = {
        hit: Math.random() < ngChance(CHANCE),
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = g.run.ufoPlan;
    // an "armed" plan only means something while the scheduler still holds it
    if (plan.armed && !(window.__kidnap && window.__kidnap.pending && window.__kidnap.pending.id === 'ufo')) plan.armed = false;
    if (!plan.hit || plan.fired || plan.armed || plan.at !== i) return;
    if (window.__ufo && window.__ufo.disabled) return;
    // one event at a time: wait for the next level if another world is open
    if (window.__rift && window.__rift.active) { plan.at = i + 1; return; }
    if (window.__past && window.__past.active) { plan.at = i + 1; return; }
    if (window.__hunter && window.__hunter.active) { plan.at = i + 1; return; }
    if (window.__pirates && window.__pirates.active) { plan.at = i + 1; return; }
    if (window.__hell && window.__hell.active) { plan.at = i + 1; return; }
    if (window.__dragon && window.__dragon.active) { plan.at = i + 1; return; }
    if (window.__valhalla && window.__valhalla.stage) { plan.at = i + 1; return; }
    // the roll already happened; the beam now waits for an ordinary walk
    if (window.__kidnap && window.__kidnap.arm) {
      plan.armed = true;
      if (!window.__kidnap.arm('ufo', g)) { plan.armed = false; plan.at = i + 1; }
      return;
    }
    plan.fired = true;
    enterUfo(g);
  };

  window.__ufo = {
    get chance() { return CHANCE; },
    get active() { return inUfo; },
    get plan() { return GAME.run && GAME.run.ufoPlan; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    get queen() { return !!(GAME.boss && GAME.boss.queen && !GAME.boss.dead); },
    get sword() { return !!(GAME.run && GAME.run.inventory.some(it => it && it.base === 'laserblade')); },
    enter: () => enterUfo(GAME),
    leave: () => leaveUfo(GAME)
  };
})();
