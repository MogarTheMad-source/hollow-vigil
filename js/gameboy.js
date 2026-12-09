/* Hollow Vigil: the GAME BOY.
   One chest in a hundred holds a small handheld. Equip it from the pack and
   the knight is pulled into a bright world of tall grass. Wild monsters live
   there: weaken one and press E to catch it. The Gym Leader waits at the end.
   Beat him, take the door back, and the monster you caught stays with you. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof openChest !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const CHANCE = 0.01;        // one chest in a hundred
  const WORLD = 'Route One';

  const MONS = [
    { name: 'Sproutle', body: '#7fd06a', dark: '#3f8a3a', mark: 'leaf' },
    { name: 'Emberpup', body: '#f0a04a', dark: '#a85a1e', mark: 'flame' },
    { name: 'Bubbler', body: '#6ac8f0', dark: '#2a7aa8', mark: 'bubble' }
  ];

  let inGb = false;           // inside the handheld
  let back = null;            // the level the knight came from
  let caught = null;          // { name, mon } once a monster is caught
  let gym = null;             // the Gym Leader while he fights
  let hint = 0;               // small banner timer for the catch hint

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#9fe86a' };
  }

  // ------------------------------------------------------------- the item
  function gameboyItem() {
    return {
      uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy',
      name: 'GAME BOY', effect: 'none', v: 0,
      desc: 'EQUIP IT TO PLAY  ·  KEEP WHAT YOU CATCH'
    };
  }

  function monsterItem() {
    if (!caught) return null;
    return {
      uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'monster',
      name: caught.name + ' the Monster', effect: 'heal', v: 6,
      desc: '+6 hp per kill  ·  YOUR MONSTER'
    };
  }

  // ------------------------------------------------------------- the world
  function worldLevel(g) {
    const groundY = 300;
    const width = 1980;
    const arenaStart = width - 420;
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    const floor = { x: 0, y: groundY, w: width, h: 74, g: true };
    plats.push(floor);
    for (const px of [240, 560, 900, 1180]) {
      plats.push({ x: px, y: 254, w: 96, h: 14, oneway: true });
    }
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });
    const grass = [];
    for (let x = 90; x < arenaStart - 120; x += 64) grass.push({ x, h: 10 + (x % 3) * 4 });
    return {
      index: g.levelIndex,
      def: {
        name: WORLD,
        sky: ['#79c8ef', '#dff3b4'],
        far: '#7fb85a', mid: '#5f9a44',
        stone: '#8aa862', stoneDark: '#4f6a38', top: '#cfe89a',
        accent: '#9fe86a'
      },
      width, arenaStart, arenaW: 380, groundY,
      plats, grounds: [floor], deco: [],
      spawn: { x: 48, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 84, y: groundY - 92 },
      gateOpen: false,
      boss: gymDef(g),
      grass
    };
  }

  function wildMons(lv, g) {
    const spots = [360, 720, 1080];
    const list = [];
    for (let i = 0; i < spots.length; i++) {
      const e = createEnemy('husk', spots[i], lv.groundY, g.levelIndex);
      e.mon = true;
      e.monName = MONS[i % MONS.length].name;
      e.monBody = MONS[i % MONS.length].body;
      e.monDark = MONS[i % MONS.length].dark;
      e.monMark = MONS[i % MONS.length].mark;
      e.hp = Math.round(e.hp * 0.9);
      e.maxHp = e.hp;
      e.gold = 6;
      list.push(e);
    }
    return list;
  }

  function gymDef(g) {
    return {
      name: 'Gym Leader', ai: 'duelist', color: '#ffd06a',
      hp: 560 + g.levelIndex * 40, dmg: 18 + g.levelIndex,
      w: 30, h: 46, x: 1620, y: 300 - 46, gym: true
    };
  }

  function enterGb(g) {
    if (inGb || !g || !g.run || !g.player || !g.level) return false;
    if (window.__gb && window.__gb.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = worldLevel(g);
    g.level = lv;
    g.enemies = wildMons(lv, g);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    gym = null;
    caught = null;
    hint = 0;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.hp = Math.max(1, p.maxHp);
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.6;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    inGb = true;
    banner('THE SCREEN LIGHTS UP', 'ROUTE ONE  ·  WEAKEN A MONSTER AND PRESS E', '#9fe86a');
    say('level');
    return true;
  }

  function leaveGb(g) {
    if (!inGb) return false;
    const s = back;
    inGb = false;
    back = null;
    gym = null;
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
    if (caught) {
      const it = monsterItem();
      if (it) {
        g.run.inventory.push(it);
        if (!g.run.equipped.relic) g.run.equipped.relic = it;
        refreshStats();
      }
      banner('BACK IN THE DARK', caught.name.toUpperCase() + ' COMES WITH YOU', '#9fe86a');
      say('pickup');
    } else {
      banner('BACK IN THE DARK', 'YOU CAUGHT NOTHING THIS TIME', '#9fe86a');
      say('level');
    }
    caught = null;
    return true;
  }

  // a death inside the screen is a real death, back at the chest
  function backToWorld(g) {
    const s = back;
    inGb = false;
    back = null;
    gym = null;
    caught = null;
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

  // ------------------------------------------------------------- the gym
  function finishGym(g, b) {
    b.hp = 0;
    b.dead = true;
    gym = null;
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 14;
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#ffd06a', 260, 1.5);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);
    say('bossdie');
    const run = g.run;
    run.boons.hp += 10;
    run.boons.dmg += 1;
    refreshStats();
    if (g.player) {
      g.player.hp = g.player.maxHp;
      g.player.mp = g.player.maxMp;
    }
    g.level.gateOpen = true;
    banner('THE BADGE IS YOURS', 'THE WAY OUT IS OPEN  ·  PRESS E AT THE DOOR', '#ffd06a');
  }

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.gym && !b.dead && b.hp - dmg <= 0) {
      finishGym(g, b);
      return;
    }
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss(def, level);
    if (def && def.name === 'Gym Leader') {
      b.gym = true;
      gym = b;
    }
    return b;
  };

  // ------------------------------------------------------------- catching
  function monNear(g) {
    const p = g.player;
    let best = null;
    let bd = 34;
    for (const e of g.enemies) {
      if (e.dead || !e.mon) continue;
      const d = Math.abs((e.x + e.w / 2) - (p.x + p.w / 2));
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function tryCatch(g) {
    if (!inGb || caught) return false;
    const p = g.player;
    const e = monNear(g);
    if (!e) return false;
    if (e.hp > e.maxHp * 0.5) {
      if (hint <= 0) {
        hint = 1.6;
        banner('IT IS STILL STRONG', 'HIT IT BELOW HALF HEALTH, THEN PRESS E', '#ffd06a');
      }
      return false;
    }
    caught = { name: e.monName, mon: e };
    e.dead = true;
    e.caught = true;
    spark(g, e.x + e.w / 2, e.y + e.h / 2, 22, '#ffffff', 150, 0.8);
    g.corpses = g.corpses || [];
    say('pickup');
    banner('GOTCHA', e.monName.toUpperCase() + ' IS YOURS TO KEEP', '#9fe86a');
    p.iframes = Math.max(p.iframes, 0.6);
    return true;
  }

  // ------------------------------------------------------------- art
  function drawMon(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const body = hurt ? '#ffffff' : e.monBody;
    const dark = hurt ? '#ffffff' : e.monDark;
    const step = e.state === 'idle' ? Math.sin(e.anim * 7) : 0;
    const bob = Math.round(step * 1.5);
    // feet
    rect(x + 3, y + 20 + bob, 5, 4, dark);
    rect(x + 10, y + 20 - bob, 5, 4, dark);
    // round body
    for (let i = 0; i < 6; i++) rect(x + 1 + (i === 0 || i === 5 ? 2 : 0), y + 6 + i * 2 + bob, 16 - (i === 0 || i === 5 ? 4 : 0), 2, body);
    // belly
    rect(x + 5, y + 12 + bob, 8, 6, '#f4f8e8');
    // eyes
    const f = e.face || 1;
    rect(f > 0 ? x + 9 : x + 3, y + 8 + bob, 3, 3, '#1a2a1a');
    rect(x + 13, y + 8 + bob, 2, 3, '#1a2a1a');
    // mark on the head
    if (e.monMark === 'leaf') {
      rect(x + 6, y + 0 + bob, 5, 3, '#3f8a3a');
      rect(x + 9, y - 2 + bob, 4, 3, '#5fbf4a');
    } else if (e.monMark === 'flame') {
      rect(x + 7, y - 1 + bob, 3, 5, '#ff8a3d');
      rect(x + 8, y - 4 + bob, 2, 4, '#ffd06a');
    } else {
      rect(x + 7, y + 0 + bob, 3, 3, '#d8f6ff');
      rect(x + 11, y + 2 + bob, 2, 2, '#d8f6ff');
    }
    // ears
    rect(x + 0, y + 4 + bob, 3, 4, dark);
    rect(x + 14, y + 4 + bob, 3, 4, dark);
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.18;
      rect(x - 3, y - 3 + bob, e.w + 6, e.h + 3, '#ffffff');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
    // catch ring when it is ready
    if (e.hp <= e.maxHp * 0.5 && !caught) {
      ctx.globalAlpha = 0.35 + Math.sin(g.time * 5) * 0.2;
      rect(x - 2, y - 5, e.w + 4, 1, '#ffffff');
      rect(x - 2, y + e.h + 2, e.w + 4, 1, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawGymLeader(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const f = b.face || 1;
    const skin = hurt ? '#ffffff' : '#e8c09a';
    const cap = hurt ? '#ffffff' : '#e05a4a';
    const coat = hurt ? '#ffffff' : '#4a7ac8';
    const dark = hurt ? '#ffffff' : '#2a4a88';
    // legs
    rect(x + 6, y + 32, 7, 14, hurt ? '#ffffff' : '#3a3a4a');
    rect(x + 17, y + 32, 7, 14, hurt ? '#ffffff' : '#3a3a4a');
    rect(x + 4, y + 44, 10, 3, hurt ? '#ffffff' : '#22222c');
    rect(x + 16, y + 44, 10, 3, hurt ? '#ffffff' : '#22222c');
    // jacket
    rect(x + 5, y + 14, 20, 20, coat);
    rect(x + 5, y + 14, 20, 3, dark);
    rect(x + 14, y + 14, 3, 20, hurt ? '#ffffff' : '#8ab0e8');
    // arms
    rect(x + 0, y + 16, 6, 14, coat);
    rect(x + 24, y + 16, 6, 14, coat);
    rect(x + 1, y + 28, 5, 5, skin);
    rect(x + 25, y + 28, 5, 5, skin);
    // head
    rect(x + 9, y + 4, 12, 10, skin);
    // cap
    rect(x + 8, y + 0, 14, 5, cap);
    rect(f > 0 ? x + 18 : x + 6, y + 4, 6, 2, cap);
    rect(x + 12, y + 1, 4, 2, hurt ? '#ffffff' : '#ffe0a0');
    // eyes
    rect(f > 0 ? x + 16 : x + 10, y + 8, 2, 2, '#1a1a22');
    rect(x + 12, y + 8, 2, 2, '#1a1a22');
    // a monster at his side
    if (!b.dead) {
      const mx = f > 0 ? x + 30 : x - 14;
      const bob = Math.round(Math.sin(g.time * 6) * 1.5);
      rect(mx, y + 30 + bob, 14, 12, hurt ? '#ffffff' : '#f0a04a');
      rect(mx + 3, y + 34 + bob, 3, 3, '#1a2a1a');
      rect(mx + 9, y + 34 + bob, 2, 3, '#1a2a1a');
      rect(mx + 4, y + 27 + bob, 3, 4, '#ff8a3d');
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, b.w, b.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawWorldBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#79c8ef');
    grd.addColorStop(0.62, '#bfe6c8');
    grd.addColorStop(1, '#7fb85a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // clouds
    for (let i = 0; i < 5; i++) {
      const x = i * 160 - (g.cam.x * 0.2) % 160;
      const y = 26 + (i % 3) * 18;
      rect(x, y, 42, 8, 'rgba(255,255,255,0.85)');
      rect(x + 8, y - 5, 24, 6, 'rgba(255,255,255,0.85)');
      rect(x + 18, y + 7, 26, 5, 'rgba(255,255,255,0.7)');
    }

    // far hills
    for (let i = 0; i < 6; i++) {
      const x = i * 150 - (g.cam.x * 0.35) % 150;
      const h = 70 + (i % 3) * 24;
      rect(x, g.level.groundY - h - 20, 110, h, '#6aa84f');
      rect(x, g.level.groundY - h - 20, 110, 4, '#8fcc6a');
    }

    // trees
    for (let i = 0; i < 7; i++) {
      const x = i * 210 - (g.cam.x * 0.65) % 210;
      if (x < -50 || x > W + 50) continue;
      rect(x + 8, g.level.groundY - 42, 6, 42, '#5a3f22');
      rect(x, g.level.groundY - 62, 24, 24, '#3f8a3a');
      rect(x + 6, g.level.groundY - 70, 14, 12, '#4f9a44');
    }

    // tall grass
    for (const t of g.level.grass || []) {
      const x = Math.round(t.x - g.cam.x);
      if (x < -20 || x > W + 20) continue;
      for (let k = 0; k < 3; k++) {
        rect(x + k * 4, g.level.groundY - t.h + k, 2, t.h, '#3f8a3a');
        rect(x + k * 4 + 1, g.level.groundY - t.h + k, 1, t.h - 2, '#5fbf4a');
      }
    }

    // the gym building
    const gx = g.level.gate.x - 40;
    const gy = g.level.groundY;
    rect(gx, gy - 110, 150, 110, '#c8b48a');
    rect(gx, gy - 110, 150, 10, '#a89068');
    rect(gx + 12, gy - 92, 40, 30, '#8ab0e8');
    rect(gx + 100, gy - 92, 34, 30, '#8ab0e8');
    rect(gx + 52, gy - 76, 46, 76, '#7a5a38');
    text('GYM', gx + 75, gy - 126, 12, '#f0f0e0', 'center');
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inGb) { baseDrawBackground(g); return; }
    drawWorldBg(g);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.mon) { if (!e.dead) drawMon(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.gym) { if (!b.dead) drawGymLeader(g, b); return; }
    baseDrawBoss(g, b);
  };

  // ------------------------------------------------------------- hooks
  const baseOpenChest = openChest;
  openChest = function (g, c) {
    const hit = !!(g && g.run && !inGb && !g.run.gbFound && Math.random() < CHANCE);
    baseOpenChest(g, c);
    if (!hit || !g || !g.player || !g.run || g.mode !== 'play' || inGb || !g.level) return;
    if (window.__gb && window.__gb.disabled) return;
    if (window.__dragon && window.__dragon.active) return;
    if (window.__pirates && window.__pirates.active) return;
    if (window.__hell && window.__hell.active) return;
    if (window.__rift && window.__rift.active) return;
    if (window.__past && window.__past.active) return;
    if (window.__hunter && window.__hunter.active) return;
    if (window.__ufo && window.__ufo.active) return;
    if (window.__sea && window.__sea.active) return;
    if (window.__valhalla && window.__valhalla.stage) return;
    g.run.gbFound = true;
    g.run.inventory.push(gameboyItem());
    banner('A GAME BOY', 'EQUIP IT IN THE PACK  ·  [TAB] THEN PICK IT', '#9fe86a');
    say('pickup');
  };

  const baseEquipItem = equipItem;
  equipItem = function (g, it) {
    const gb = it && it.base === 'gameboy' && g && g.mode === 'play' && !inGb;
    baseEquipItem(g, it);
    if (!gb) return;
    const i = g.run.inventory.indexOf(it);
    if (i >= 0) g.run.inventory.splice(i, 1);
    if (g.run.equipped.relic === it) g.run.equipped.relic = null;
    refreshStats();
    enterGb(g);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inGb) {
      backToWorld(game);
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.gym && !b.dead) {
      b.monT = (b.monT === undefined ? 2.2 : b.monT) - dt;
      if (b.monT <= 0 && b.state !== 'intro') {
        b.monT = 2.2;
        const p = g.player;
        if (p && !p.dead && g.mode === 'play') {
          const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h * 0.5), (p.x + p.w / 2) - (b.x + b.w / 2));
          proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h * 0.5,
            vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300,
            r: 5, dmg: b.dmg * 0.7, color: '#ffd06a', team: 'enemy',
            life: 3, solid: true, kind: 'mon'
          });
          spark(g, b.x + b.w / 2, b.y + b.h * 0.5, 8, '#ffd06a', 110, 0.2);
          say('cast');
        }
      }
    }
    baseUpdateBoss(g, b, dt);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inGb && g.mode === 'play' && g.player && hint > 0) hint -= dt;

    // E catches a weakened monster, or opens the door out
    if (inGb && g.mode === 'play' && g.level && g.player && typeof K !== 'undefined' && K.interact()) {
      const p = g.player;
      if (g.level.gateOpen && Math.abs(g.level.gate.x - (p.x + p.w / 2)) < 52) {
        leaveGb(g);
        endFrameInput();
        baseUpdate(dt);
        return;
      }
      if (tryCatch(g)) {
        endFrameInput();
        baseUpdate(dt);
        return;
      }
    }

    baseUpdate(dt);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inGb = false;
    back = null;
    gym = null;
    caught = null;
    baseLoadLevel(i, fresh);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!inGb || !g.player || g.mode !== 'play') return;
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) return;
    if (!caught) {
      const e = monNear(g);
      if (e) {
        const ready = e.hp <= e.maxHp * 0.5;
        text(ready ? 'E  ·  CATCH ' + e.monName.toUpperCase() : 'HIT IT BELOW HALF HEALTH', 14, H - 12, 7,
          ready ? '#eaffd0' : '#4a7a4a');
      }
    } else {
      text('CAUGHT  ·  ' + caught.name.toUpperCase(), 14, H - 12, 7, '#eaffd0');
    }
  };

  window.__gb = {
    get chance() { return CHANCE; },
    get active() { return inGb; },
    get caught() { return caught ? caught.name : null; },
    get monster() { return !!(GAME.run && GAME.run.inventory.some(it => it && it.base === 'monster')); },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    enter: () => enterGb(GAME),
    leave: () => leaveGb(GAME),
    catch: () => tryCatch(GAME)
  };
})();
