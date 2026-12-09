/* Hollow Vigil: hell.
   One death in a hundred drops the knight into hell instead of the usual
   restart. It is a dark, fast, packed level: cut through the demons and find
   the portal at the far end. Step into it and you wake on level 3 with the
   run (gold, gear and boons) still yours. Fall in hell and the normal death
   takes over, with your gear left where you died. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof playerDie !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof loadLevel !== 'function') return;

  const CHANCE = 0.01;      // one death in a hundred
  const EXIT_LEVEL = 2;     // level 3
  const PORTAL_X = 1800;    // left edge of the way out

  let hell = false;         // in the pit
  let back = null;          // the level the knight fell on

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ff5c2b' };
  }

  // ---------------------------------------------------------------- the pit
  function pitLevel() {
    const groundY = 300;
    const width = 2000;
    const ground = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 260, y: 262, w: 96, h: 14, oneway: true },
      { x: 430, y: 236, w: 80, h: 14, oneway: true },
      { x: 700, y: 258, w: 104, h: 14, oneway: true },
      { x: 980, y: 240, w: 96, h: 14, oneway: true },
      { x: 1230, y: 262, w: 110, h: 14, oneway: true },
      { x: 1480, y: 238, w: 96, h: 14, oneway: true },
      { x: width + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 100; x < width; x += 170) {
      deco.push({ x, type: 'pillar', h: 120 + (x % 80), w: 26 });
    }
    return {
      index: GAME.levelIndex,
      def: {
        name: 'Hell',
        sky: ['#2a0806', '#080202'],
        far: '#1a0605', mid: '#2a0b08',
        stone: '#4a2420', stoneDark: '#2a1210', top: '#8a4a3a',
        accent: '#ff5c2b'
      },
      width, arenaStart: width, arenaW: 0, groundY,
      plats, grounds: [ground], deco,
      spawn: { x: 56, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: null
    };
  }

  function demons(lv, g) {
    const spots = [300, 420, 540, 680, 820, 980, 1140, 1320, 1500];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const kind = i % 3 === 0 ? 'brute' : i % 3 === 1 ? 'husk' : 'cultist';
      const e = createEnemy(kind, spots[i], lv.groundY, g.levelIndex);
      e.demon = true;
      e.hp = Math.round(e.hp * 1.25);
      e.maxHp = e.hp;
      e.dmg = Math.round(e.dmg * 1.2);
      e.gold = 6 + g.levelIndex;
      e.color = '#6a1812';
      e.accent = '#ff5c2b';
      list.push(e);
    }
    return list;
  }

  function startHell(g) {
    if (hell || !g || !g.run || !g.player || !g.level) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = pitLevel();
    lv.index = back.index;
    g.level = lv;
    g.enemies = demons(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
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
    p.iframes = 1.5;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    g.run.flasks = g.run.maxFlasks;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    if (g.run.goldBoost) delete g.run.goldBoost;   // the bonus ends at death
    hell = true;
    banner('YOU ARE DEAD', 'HELL  ·  FIND THE PORTAL OUT', '#ff5c2b');
    say('bossdie');
    return true;
  }

  function leaveHell(g) {
    if (!hell) return false;
    hell = false;
    back = null;
    loadLevel(EXIT_LEVEL, true);
    const p = g.player;
    if (p) p.iframes = 1.5;
    banner('OUT OF HELL', 'YOU WAKE ON LEVEL 3  ·  YOUR GEAR IS STILL YOURS', '#ffd76a');
    say('level');
    return true;
  }

  // in hell the death is real again: put the knight back on the level he fell
  // on, so the gear drops where it is reachable
  function backToFall(g) {
    const s = back;
    hell = false;
    back = null;
    if (!s) return;
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies;
    g.corpses = s.corpses;
    g.projectiles = [];
    g.particles = [];
    if (p) {
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
    }
    g.cam.x = s.cam;
  }

  // ---------------------------------------------------------------- the roll
  function canRoll() {
    if (window.__hell && window.__hell.disabled) return false;
    if (window.__pirates && window.__pirates.active) return false;
    if (window.__rift && window.__rift.active) return false;
    if (window.__past && window.__past.active) return false;
    if (window.__hunter && window.__hunter.active) return false;
    if (window.__valhalla) {
      if (window.__valhalla.stage) return false;
      if (window.__valhalla.buff > 0) return false;   // that death clears the buff
    }
    return true;
  }

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (hell) {
      backToFall(game);
      basePlayerDie(game);
      return;
    }
    if (game && game.mode === 'play' && canRoll() && Math.random() < CHANCE) {
      if (startHell(game)) return;
    }
    basePlayerDie(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    hell = false;
    back = null;
    baseLoadLevel(i, fresh);
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!hell || !g || !g.player || g.mode !== 'play') return;
    if (g.player.x + g.player.w / 2 > PORTAL_X + 45) leaveHell(g);
  };

  // ---------------------------------------------------------------- drawing
  function drawPortal(g, wx) {
    const px = Math.round(wx - g.cam.x);
    if (px < -90 || px > W + 90) return;
    const t = g.time;
    const cy = 208;
    const grd = ctx.createRadialGradient(px, cy, 8, px, cy, 92);
    grd.addColorStop(0, 'rgba(150,235,255,0.5)');
    grd.addColorStop(0.5, 'rgba(90,190,230,0.16)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(px - 92, cy - 112, 184, 224);

    ctx.save();
    ctx.translate(px, cy);
    ctx.scale(1, 2.2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(143,232,255,0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(214,248,255,0.75)';
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0.4, 0.4 + Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();

    for (let k = 0; k < 8; k++) {
      const a = t * 1.8 + k * 0.8;
      rect(px + Math.cos(a) * 24, cy + Math.sin(a * 1.2) * 62, 2, 2, '#d6f8ff');
    }

    rect(px - 44, 290, 88, 10, '#241410');
    rect(px - 44, 290, 88, 2, '#6a2a1c');
  }

  function drawPit(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1c0503');
    grd.addColorStop(0.55, '#3a0a05');
    grd.addColorStop(1, '#0a0202');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // glow off the floor
    const glow = ctx.createLinearGradient(0, 240, 0, H);
    glow.addColorStop(0, 'rgba(255,92,43,0)');
    glow.addColorStop(1, 'rgba(255,92,43,0.22)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 240, W, H - 240);

    // embers rising
    for (let i = 0; i < 34; i++) {
      const x = ((i * 137) % (W + 60)) - 30;
      const y = H - ((g.time * (14 + (i % 5) * 5) + i * 97) % (H + 60));
      rect(x, y, 2, 2, i % 3 === 0 ? '#ffb35c' : '#ff5c2b');
    }

    // cracks of fire in the far wall
    for (let i = 0; i < 6; i++) {
      const x = ((i * 211) % W) - 20;
      const h = 30 + (i % 3) * 22;
      rect(x, 210 - h, 3, h, 'rgba(255,92,43,0.22)');
      rect(x, 210 - h, 1, h, 'rgba(255,179,92,0.35)');
    }

    drawPortal(g, PORTAL_X);
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!hell) { baseDrawBackground(g); return; }
    drawPit(g);
  };

  function drawDemon(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#8a2a1e';
    const dark = hurt ? '#ffffff' : '#4a120e';
    const bone = hurt ? '#ffffff' : '#e0c8a0';
    const step = e.state === 'idle' ? Math.sin(e.anim * 7) * 1.6 : 0;
    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + e.w / 2, y + e.h, e.w * 0.55, 2.4, 0.3);
    rect(x + 2, y + 14 + step, 4, 10, dark);
    rect(x + 10, y + 14 - step, 4, 10, dark);
    rect(x + 1, y + 5, 14, 10, skin);
    rect(x + 1, y + 5, 14, 2, '#c04a2e');
    rect(x + 4, y, 8, 6, skin);
    rect(x + 3, y - 1, 3, 3, bone);
    rect(x + 10, y - 1, 3, 3, bone);
    const eye = e.face > 0 ? x + 8 : x + 5;
    rect(eye, y + 2, 3, 2, '#ffd76a');
    const ax = e.face > 0 ? x + 15 : x - 4;
    rect(ax, y + 8, 5, 2, bone);
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.18;
      rect(x - 4, y - 2, e.w + 8, e.h + 4, '#ff7043');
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
    if (e && e.demon) { drawDemon(g, e); return; }
    baseDrawEnemy(g, e);
  };

  // ---------------------------------------------------------------- export
  window.__hell = {
    get active() { return hell; },
    get chance() { return CHANCE; },
    get exitLevel() { return EXIT_LEVEL; },
    get portalX() { return PORTAL_X; },
    get back() {
      return back ? { index: back.index, x: back.x, y: back.y } : null;
    },
    enter: () => startHell(GAME),
    leave: () => leaveHell(GAME)
  };
})();
