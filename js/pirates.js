/* Hollow Vigil: the pirates.
   One run in ten, a level starts with the knight taken by pirates. The fight
   is on the deck of the Black Tide. Beat Blackbeard and every coin you earn
   is worth 50% more until you die. Lose, and the raid is gone. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const CHANCE = 0.10;     // one roll for the whole run
  const BOOST = 0.5;       // +50% gold after Blackbeard
  const WAIT = 1.6;        // seconds after the boss falls

  let raid = null;         // { phase: 'fight' | 'done', t }
  let back = null;         // the level we were taken from

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ffd06a' };
  }

  // ---------------------------------------------------------------- the ship
  function shipLevel(index) {
    const groundY = 300;
    const width = 1500;
    const arenaStart = 720;
    const ground = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 150, y: 262, w: 96, h: 14, oneway: true },
      { x: 296, y: 236, w: 86, h: 14, oneway: true },
      { x: 862, y: 260, w: 90, h: 14, oneway: true },
      { x: 1150, y: 232, w: 96, h: 14, oneway: true },
      { x: width + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [
      { x: 210, type: 'pillar', h: 176, w: 12 },
      { x: 690, type: 'pillar', h: 196, w: 12 },
      { x: 1240, type: 'pillar', h: 176, w: 12 }
    ];
    const boss = {
      name: 'Blackbeard', ai: 'duelist', color: '#8c2f2a',
      hp: 420 + index * 58, dmg: 18 + index * 1.6,
      w: 46, h: 64, x: arenaStart + 300, y: groundY - 64
    };
    return {
      index, width, arenaStart, arenaW: width - arenaStart, groundY,
      plats, grounds: [ground], deco,
      def: {
        name: 'The Black Tide', accent: '#ffd06a',
        sky: ['#0a1c26', '#041016'], far: '#0d2833', mid: '#173b47',
        stone: '#6b4d2f', stoneDark: '#3b2a1a', top: '#9a7448'
      },
      spawn: { x: 60, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss
    };
  }

  function crew(lv, g) {
    const list = [];
    const spots = [330, 470, 590, 660];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy(i === 2 ? 'brute' : 'husk', spots[i], lv.groundY, g.levelIndex);
      e.pirate = true;
      e.hp = Math.round(e.hp * 1.15);
      e.maxHp = e.hp;
      e.gold = 8 + g.levelIndex;
      e.color = '#24343c';
      e.accent = '#a8322e';
      list.push(e);
    }
    return list;
  }

  function startRaid(g) {
    if (raid || !g || !g.run || !g.player || !g.level) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, enemies: g.enemies, boss: g.boss,
      bossDefeated: g.bossDefeated, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = shipLevel(g.levelIndex);
    g.level = lv;
    g.enemies = crew(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = createBoss(lv.boss, g.levelIndex);
    g.boss.blackbeard = true;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 1.6;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.4;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    raid = { phase: 'fight', t: 0 };
    banner('TAKEN BY PIRATES', 'THE BLACK TIDE  ·  BLACKBEARD HOLDS THE DECK', '#ffd06a');
    say('boss');
    return true;
  }

  function finishRaid(g) {
    if (!back) { raid = null; return; }
    const s = back;
    const p = g.player;
    g.run.goldBoost = BOOST;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies.filter(e => !e.dead);
    g.projectiles = [];
    g.particles = [];
    g.corpses = s.corpses;
    p.dead = false;
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.5;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    g.shake = 0;
    g.fogActive = false;
    g.bossIntro = 0;
    g.mode = 'play';
    raid = null;
    back = null;
    banner('BLACKBEARD FALLS', '+50% GOLD UNTIL YOU DIE', '#ffd76a');
    say('bossdie');
  }

  // ---------------------------------------------------------------- gold
  function addBoost(g, delta) {
    if (!g || !g.run || delta <= 0) return;
    if (!g.run.goldBoost) return;
    g.run.gold += Math.round(delta * g.run.goldBoost);
  }

  const baseKillEnemy = killEnemy;
  killEnemy = function (g, e) {
    const before = g.run ? g.run.gold : 0;
    baseKillEnemy(g, e);
    addBoost(g, (g.run ? g.run.gold : 0) - before);
  };

  const baseOpenChest = openChest;
  openChest = function (g, c) {
    const before = g.run ? g.run.gold : 0;
    baseOpenChest(g, c);
    addBoost(g, (g.run ? g.run.gold : 0) - before);
  };

  const baseReclaim = reclaimCorpse;
  reclaimCorpse = function (g, idx) {
    const before = g.run ? g.run.gold : 0;
    baseReclaim(g, idx);
    addBoost(g, (g.run ? g.run.gold : 0) - before);
  };

  // ---------------------------------------------------------------- hooks
  // any normal level load cancels a raid, then the run may roll a new one
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    raid = null;
    back = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player || g.mode !== 'play') return;
    if (!g.run.piratePlan) {
      g.run.piratePlan = {
        hit: Math.random() < ngChance(CHANCE),
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = g.run.piratePlan;
    if (plan.armed && !(window.__kidnap && window.__kidnap.pending && window.__kidnap.pending.id === 'pirates')) plan.armed = false;
    if (window.__pirates && window.__pirates.disabled) return;   // smoke tests
    if (!plan.hit || plan.fired || plan.armed || i !== plan.at) return;
    // one event at a time
    if (window.__rift && window.__rift.active) { plan.at = i + 1; return; }
    if (window.__ufo && window.__ufo.active) { plan.at = i + 1; return; }
    if (window.__past && window.__past.active) { plan.at = i + 1; return; }
    if (window.__hunter && window.__hunter.active) { plan.at = i + 1; return; }
    if (window.__hell && window.__hell.active) { plan.at = i + 1; return; }
    if (window.__valhalla && window.__valhalla.stage) { plan.at = i + 1; return; }
    // the roll already happened; the ambush waits for an ordinary walk
    if (window.__kidnap && window.__kidnap.arm) {
      plan.armed = true;
      if (!window.__kidnap.arm('pirates', g)) { plan.armed = false; plan.at = i + 1; }
      return;
    }
    plan.fired = true;
    startRaid(g);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    baseBossDie(g, b);
    if (b && b.blackbeard && raid && raid.phase === 'fight') {
      raid.phase = 'done';
      raid.t = 0;
      for (const e of g.enemies) e.dead = true;
    }
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    raid = null;
    back = null;
    basePlayerDie(g);
    // the run object lives on through death: drop the gold bonus by hand
    if (g && g.run) delete g.run.goldBoost;
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    if (raid && raid.phase === 'done') {
      raid.t += dt;
      if (raid.t >= WAIT) finishRaid(GAME);
    }
  };

  // ---------------------------------------------------------------- drawing
  function drawSea(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0a2230');
    grd.addColorStop(0.7, '#061520');
    grd.addColorStop(1, '#020a10');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#f3e6b8';
    ctx.beginPath();
    ctx.arc(W - 120, 64, 24, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W;
      const y = (i * 53) % 210;
      ctx.globalAlpha = 0.25 + ((i * 37) % 50) / 130;
      rect(x, y, 1, 1, '#cfe6f2');
    }
    ctx.globalAlpha = 1;

    rect(0, 250, W, 60, 'rgba(12,44,60,0.6)');
    for (let row = 0; row < 5; row++) {
      const y = 256 + row * 9;
      const off = (g.time * (10 + row * 6)) % 34;
      for (let x = -34; x < W + 34; x += 34) {
        rect(x - off, y, 18, 2, 'rgba(126,200,220,' + (0.10 + row * 0.03) + ')');
      }
    }

    // masts and sails, fixed to the deck
    for (const wx of [210, 690, 1240]) {
      const x = Math.round(wx - g.cam.x);
      if (x < -80 || x > W + 80) continue;
      const top = g.level.groundY - 176;
      rect(x, top, 12, 176, '#3b2a1a');
      rect(x - 2, top, 16, 4, '#5a4227');
      rect(x - 44, top + 26, 100, 6, '#4a3520');
      rect(x - 34, top + 56, 80, 4, '#4a3520');
      ctx.globalAlpha = 0.92;
      rect(x - 26, top + 34, 64, 42, '#c9bfa4');
      rect(x - 26, top + 34, 64, 3, '#e6ddc6');
      rect(x - 26, top + 72, 64, 4, '#8f866e');
      rect(x - 18, top + 76, 8, 5, '#061520');
      rect(x + 6, top + 76, 10, 4, '#061520');
      ctx.globalAlpha = 1;
    }

    // rail along the deck
    for (let wx = 0; wx < g.level.width; wx += 64) {
      const x = Math.round(wx - g.cam.x);
      if (x < -20 || x > W + 20) continue;
      rect(x, g.level.groundY - 18, 4, 18, '#5a4227');
    }
    rect(0, g.level.groundY - 21, W, 3, '#6b4d2f');
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!raid) { baseDrawBackground(g); return; }
    drawSea(g);
  };

  function drawPirate(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#c08b63';
    const coat = hurt ? '#ffffff' : '#24343c';
    const band = hurt ? '#ffffff' : '#a8322e';
    const step = e.state === 'idle' ? Math.sin(e.anim * 6) * 1.5 : 0;
    rect(x + 3, y + 14 + step, 4, 10, '#1e2a30');
    rect(x + 9, y + 14 - step, 4, 10, '#1e2a30');
    rect(x + 2, y + 5, 12, 10, coat);
    rect(x + 2, y + 5, 12, 2, '#33474f');
    rect(x + 3, y, 10, 6, skin);
    rect(x + 2, y - 1, 12, 3, band);
    rect(x + 11, y - 1, 3, 4, band);
    const eyeX = e.face > 0 ? x + 9 : x + 5;
    rect(eyeX, y + 2, 2, 2, '#ff5c3d');
    const ax = e.face > 0 ? x + 14 : x - 4;
    rect(ax, y + 7, 6, 2, '#c8b89a');
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.16;
      rect(x - 4, y - 2, e.w + 8, e.h + 4, '#ffd0a0');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.pirate) { drawPirate(g, e); return; }
    baseDrawEnemy(g, e);
  };

  function drawBlackbeard(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const coat = hurt ? '#ffffff' : '#241d1a';
    const skin = hurt ? '#ffffff' : '#b9825f';
    const beard = hurt ? '#ffffff' : '#2b1a14';
    const hat = hurt ? '#ffffff' : '#151210';
    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + b.w / 2, y + b.h, b.w * 0.6, 4, 0.4);
    rect(x + 8, y + 44, 10, 20, '#1b1714');
    rect(x + 26, y + 44, 10, 20, '#1b1714');
    rect(x + 4, y + 18, b.w - 8, 28, coat);
    rect(x + 4, y + 18, b.w - 8, 3, '#3a302a');
    rect(x + 18, y + 20, 10, 26, '#120f0d');
    rect(x + 6, y + 40, b.w - 12, 4, '#4a3a22');
    rect(x - 2, y + 22, 8, 20, coat);
    rect(x + b.w - 6, y + 22, 8, 20, coat);
    rect(x + 13, y, 20, 18, skin);
    rect(x + 13, y, 20, 3, '#d6a07a');
    rect(x + 12, y + 11, 22, 10, beard);
    rect(x + 16, y + 18, 14, 6, beard);
    rect(x + 8, y - 6, 30, 5, hat);
    rect(x + 13, y - 13, 20, 8, hat);
    rect(x + 13, y - 5, 20, 2, '#3d332a');
    rect(x + 17, y + 6, 3, 3, '#ff5c3d');
    rect(x + 26, y + 6, 3, 3, '#ff5c3d');
    const side = b.face > 0 ? 1 : -1;
    const sx = side > 0 ? x + b.w + 2 : x - 6;
    const lift = b.state === 'tell' ? -8 : b.state === 'dash' ? 4 : 0;
    rect(sx, y + 18 + lift, 3, 22, '#c8b89a');
    rect(sx - 4, y + 38 + lift, 12, 4, '#8a6a3f');
    if (b.state === 'tell') {
      ctx.globalAlpha = 0.22;
      rect(x - 14, y + b.h - 14, b.w + 28, 14, '#ff3b2b');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.blackbeard) { drawBlackbeard(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.run || !g.run.goldBoost) return;
    if (g.mode !== 'play') return;
    const y = 54 + (typeof TOUCH_UI !== 'undefined' && TOUCH_UI ? 34 : 0);
    text('GOLD +50%', W - 14, y, 7, '#ffd06a', 'right');
  };

  // ---------------------------------------------------------------- export
  window.__pirates = {
    get active() { return !!raid; },
    get state() { return raid; },
    get plan() { return GAME.run && GAME.run.piratePlan; },
    get back() {
      return back ? { index: back.index, x: back.x, y: back.y } : null;
    },
    get boost() { return (GAME.run && GAME.run.goldBoost) || 0; },
    start: () => startRaid(GAME),
    leave: () => { if (raid) finishRaid(GAME); },
    chance: CHANCE
  };
})();
