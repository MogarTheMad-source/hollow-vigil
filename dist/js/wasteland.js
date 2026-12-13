/* Hollow Vigil: THE WASTELAND.
   One run in a hundred, the road bends and the knight walks into the end of a
   world. A sun rises where a city used to be. Raiders hold the ruins. Their
   king wears a walking tank, and the tank is the prize.

   The event is optional and it never touches the campaign: the level, the boss,
   the enemies and the exact spot the knight stood on are put aside on entry and
   put back on the way out. The armor is a permanent unlock in the profile, so a
   new run of the same slot always has it. Nothing here changes another event,
   another boss or another reward. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const CHANCE = 0.01;          // one run in a hundred
  const T45_KEY = 'hv-t45-v1';
  const WIDTH = 3200;
  const ARENA = 2640;           // the king's yard starts here
  const EXIT_X = 3120;          // the way home
  const GROUND = 300;

  let waste = false;            // in the wasteland
  let back = null;              // the campaign, exactly as it was
  let blast = null;             // { t } the nuclear transition
  let bossSeen = false;
  let dust = [];                // drifting dust motes { x, y, v, s }
  let embers = [];              // distant explosions { x, y, t, big }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 4.2, color: c || '#c8e06a' };
  }

  function box(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ---------------------------------------------------------------- the armor
  function owned() {
    try { return localStorage.getItem(T45_KEY) === '1'; } catch (e) { return false; }
  }

  function keep() {
    try { localStorage.setItem(T45_KEY, '1'); } catch (e) { /* private mode */ }
  }

  function armorItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 7100),
      kind: 'armor', rarity: 4, base: 't45',
      name: 'T-45 Power Armor',
      armor: 14, mana: 0, spd: 0.94,
      dmgMul: 1.25, armorMul: 1.25,
      keepsake: true, permanent: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 't45', kind: 'armor', name: 'T-45 Power Armor', source: 'THE WASTELAND',
    desc: 'A walking tank. +25% damage and +25% armor while worn.', make: armorItem
  });

  function carried(g) {
    const run = g && g.run;
    if (!run || !run.inventory) return null;
    for (const it of run.inventory) if (it && it.base === 't45') return it;
    return null;
  }

  function wearing(g) {
    const a = g && g.run && g.run.equipped && g.run.equipped.armor;
    return !!(a && a.base === 't45');
  }

  // one suit, ever. a replay pays gold instead.
  function giveArmor(g, quiet) {
    if (!g || !g.run) return false;
    if (carried(g)) return false;
    const it = armorItem();
    g.run.inventory.push(it);
    g.run.t45 = true;
    keep();
    if (!quiet) {
      banner('T-45 POWER ARMOR', 'A PERMANENT SET  ·  +25% DAMAGE  ·  +25% ARMOR', '#c8e06a');
      try { spark(g, g.player.x + 6, g.player.y + 8, 30, '#c8e06a', 140, 0.9); } catch (e) { /* ignore */ }
    }
    say('pickup');
    return true;
  }

  // a new run of a slot that has the suit always has it waiting
  function ensureArmor(g) {
    if (!g || !g.run) return;
    if (!owned()) return;
    if (carried(g)) return;
    g.run.inventory.push(armorItem());
    g.run.t45 = true;
  }

  // ---------------------------------------------------------------- the level
  function raiderDef() {
    return {
      name: 'The Raider King',
      ai: 'raiderking',
      color: '#c8e06a',
      hp: 720,
      dmg: 18,
      w: 84, h: 96,
      x: ARENA + 240, y: GROUND - 96,
      raiderking: true
    };
  }

  function wasteLevel(g) {
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    const grounds = [];
    // the road, broken in four places: jump the cracks or take the ledges
    const boards = [[0, 520], [600, 980], [1060, 1500], [1580, 1980], [2060, ARENA - 40]];
    for (const b of boards) {
      const p = { x: b[0], y: GROUND, w: b[1] - b[0], h: 74, g: true };
      plats.push(p);
      grounds.push(p);
    }
    const yard = { x: ARENA - 40, y: GROUND, w: WIDTH - ARENA + 180, h: 74, g: true };
    plats.push(yard);
    grounds.push(yard);

    // collapsed overpass: a high road over the first crack
    plats.push({ x: 470, y: 214, w: 190, h: 14, oneway: true });
    plats.push({ x: 690, y: 196, w: 120, h: 14, oneway: true });
    // broken building floors
    plats.push({ x: 1120, y: 244, w: 120, h: 14, oneway: true });
    plats.push({ x: 1300, y: 206, w: 96, h: 14, oneway: true });
    plats.push({ x: 1660, y: 238, w: 130, h: 14, oneway: true });
    plats.push({ x: 1880, y: 200, w: 92, h: 14, oneway: true });
    plats.push({ x: 2180, y: 246, w: 110, h: 14, oneway: true });
    // the king's yard is flat on purpose: he is big, the fight is fair

    plats.push({ x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true });

    // props: ruins, wrecks, dead trees, signs, shelters, rubble
    const props = [
      { t: 'ruin', x: 120, w: 150, h: 150 },
      { t: 'ruin', x: 640, w: 120, h: 190 },
      { t: 'ruin', x: 1150, w: 170, h: 220 },
      { t: 'ruin', x: 1700, w: 130, h: 160 },
      { t: 'ruin', x: 2200, w: 160, h: 200 },
      { t: 'ruin', x: 2820, w: 190, h: 240 },
      { t: 'car', x: 380, flip: false },
      { t: 'car', x: 1010, flip: true },
      { t: 'car', x: 1900, flip: false },
      { t: 'car', x: 2380, flip: true },
      { t: 'tree', x: 250, h: 60 },
      { t: 'tree', x: 760, h: 74 },
      { t: 'tree', x: 1430, h: 54 },
      { t: 'tree', x: 2020, h: 66 },
      { t: 'tree', x: 2500, h: 58 },
      { t: 'sign', x: 560, text: 'LAS VEGAS 12' },
      { t: 'sign', x: 1560, text: 'NO ENTRY' },
      { t: 'shelter', x: 880 },
      { t: 'shelter', x: 2140 },
      { t: 'rubble', x: 470 },
      { t: 'rubble', x: 1240 },
      { t: 'rubble', x: 1760 },
      { t: 'rubble', x: 2320 }
    ];

    return {
      index: GAME.levelIndex,
      def: {
        name: 'The Wasteland',
        sky: ['#3a2a20', '#8a5a34'],
        far: '#4a3a2e', mid: '#5a4636',
        stone: '#6a5a4a', stoneDark: '#2e2620', top: '#a08a6a',
        accent: '#c8e06a'
      },
      width: WIDTH, arenaStart: ARENA, arenaW: WIDTH - ARENA, groundY: GROUND,
      plats, grounds, deco: [], props,
      glow: [{ x: 900, w: 120 }, { x: 1740, w: 90 }, { x: 2460, w: 110 }],
      spawn: { x: 56, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: -600, y: GROUND - 78 },
      gateOpen: false,
      boss: raiderDef()
    };
  }

  // ---------------------------------------------------------------- raiders
  function raider(kind, x, lv, g, tier) {
    const base = kind === 'brute' ? 'brute' : kind === 'gunner' ? 'cultist' : 'husk';
    const e = createEnemy(base, x, lv.groundY, g.levelIndex);
    e.raider = kind;
    const k = 1 + (tier || 0) * 0.16;
    e.hp = Math.round(e.hp * 1.15 * k);
    e.maxHp = e.hp;
    e.dmg = Math.round(e.dmg * 1.1 * k);
    e.gold = 7 + g.levelIndex + (tier || 0) * 2;
    e.color = kind === 'brute' ? '#7a6a4a' : '#6a5a44';
    e.accent = '#c8e06a';
    e.patrol = { min: x - 70, max: x + 70, dir: Math.random() < 0.5 ? -1 : 1 };
    return e;
  }

  function raiders(lv, g) {
    const spots = [
      { x: 300, kind: 'melee', tier: 0 },
      { x: 430, kind: 'gunner', tier: 0 },
      { x: 700, kind: 'melee', tier: 0 },
      { x: 860, kind: 'brute', tier: 1 },
      { x: 1180, kind: 'gunner', tier: 1 },
      { x: 1330, kind: 'melee', tier: 1 },
      { x: 1620, kind: 'brute', tier: 2 },
      { x: 1780, kind: 'gunner', tier: 2 },
      { x: 2000, kind: 'melee', tier: 2 },
      { x: 2260, kind: 'brute', tier: 3 },
      { x: 2420, kind: 'gunner', tier: 3 }
    ];
    return spots.map(s => raider(s.kind, s.x, lv, g, s.tier));
  }

  // ---------------------------------------------------------------- enter / leave
  function startWaste(g) {
    if (waste || !g || !g.run || !g.player || !g.level) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      hp: p.hp, mp: p.mp, stam: p.stam
    };
    const lv = wasteLevel(g);
    g.level = lv;
    g.enemies = raiders(lv, g);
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
    p.iframes = 2.6;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    waste = true;
    bossSeen = false;
    blast = { t: 0 };
    dust = [];
    for (let i = 0; i < 70; i++) {
      dust.push({ x: Math.random() * W, y: 60 + Math.random() * 220, v: 8 + Math.random() * 26, s: 1 + Math.random() * 2 });
    }
    embers = [];
    g.run.wasteland = true;
    addJournal();
    banner('THE WASTELAND', 'THE ROAD ENDED  ·  SOMETHING BURNED IT', '#c8e06a');
    say('bossdie');
    return true;
  }

  // put the campaign back exactly as it was
  function restoreBack(g) {
    const s = back;
    if (!s) return false;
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
      p.state = 'idle';
      p.t = 0;
      p.iframes = 1.6;
      p.safeX = p.x;
      p.safeY = p.y;
    }
    g.cam.x = s.cam;
    g.shake = 0;
    return true;
  }

  function leaveWaste(g) {
    if (!waste) return false;
    const p = g.player;
    waste = false;
    blast = null;
    dust = [];
    embers = [];
    bossSeen = false;
    restoreBack(g);
    g.mode = 'play';
    if (p) p.iframes = 1.6;
    banner('"THE ROAD IS WHERE I LEFT IT."', 'BACK ON THE CAMPAIGN  ·  NOTHING LOST', '#ffd76a');
    say('level');
    back = null;
    return true;
  }

  // dying out here is a normal death, on the spot the knight came from
  function backToCampaign(g) {
    waste = false;
    blast = null;
    dust = [];
    embers = [];
    bossSeen = false;
    restoreBack(g);
    back = null;
  }

  // ---------------------------------------------------------------- journal
  function addJournal() {
    const j = window.__journal;
    if (!j || !j.entries) return;
    if (j.entries.some(e => e && e.id === 'wasteland')) return;
    j.entries.push({
      id: 'wasteland', cat: 'events', art: 'wasteland', title: 'THE WASTELAND',
      text: 'Found a wasteland full of lunatics. Watched a miniature sun rise in the distance. Got attacked by raiders. Their leader was wearing an entire walking tank. Killed him. Took the tank. Honestly, not the worst day.',
      check: g => { const w = window.__wasteland; return !!(g && g.run && (g.run.wasteland || (w && w.active))); }
    });
    j.entries.push({
      id: 'raiderking', cat: 'eventbosses', art: 'raiderking', title: 'THE RAIDER KING',
      text: 'The king of the wastes wore a tank like a coat. He hit me with a fist the size of a door, then with the ground itself. I hit him back until the tank was mine. It fits.',
      check: g => !!(g && g.run && g.run.t45)
    });
  }

  // ---------------------------------------------------------------- the roll
  function canRoll() {
    if (window.__wasteland && window.__wasteland.disabled) return false;
    if (window.__west && window.__west.active) return false;
    if (window.__hell && window.__hell.active) return false;
    if (window.__pirates && window.__pirates.active) return false;
    if (window.__rift && window.__rift.active) return false;
    if (window.__past && window.__past.active) return false;
    if (window.__hunter && window.__hunter.active) return false;
    if (window.__ufo && window.__ufo.active) return false;
    if (window.__hoard && window.__hoard.active) return false;
    if (window.__sea && window.__sea.active) return false;
    if (window.__gb && window.__gb.active) return false;
    if (window.__valhalla && window.__valhalla.stage) return false;
    return true;
  }

  function mainLevel(g) {
    const i = g ? g.levelIndex : -1;
    if (typeof LEVELS === 'undefined' || !LEVELS[i]) return false;
    if (!g.level || !g.level.def) return false;
    return g.level.def.name === LEVELS[i].name;
  }

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    waste = false;
    back = null;
    blast = null;
    dust = [];
    embers = [];
    bossSeen = false;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g.run || !g.player) return;
    ensureArmor(g);
    if (i < 1) return;                       // never on the first level
    if (!mainLevel(g)) return;
    if (!canRoll()) return;
    if (!g.run.wastePlan) g.run.wastePlan = { hit: Math.random() < ngChance(CHANCE) };
    if (!g.run.wastePlan.hit) return;
    if (g.run.wasteDone) return;             // one visit a run
    g.run.wasteDone = true;
    startWaste(g);
  };

  const baseStartNewGame = (typeof startNewGame === 'function') ? startNewGame : null;
  if (baseStartNewGame) {
    startNewGame = function () {
      baseStartNewGame.apply(this, arguments);
      ensureArmor(GAME);
    };
  }

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (waste) {
      backToCampaign(game);
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  // ---------------------------------------------------------------- the king
  function wasteParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function kingAI(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const fast = b.enraged;
    switch (b.state) {
      case 'idle':
        b.face = sign(dx);
        b.vx = approach(b.vx, b.face * (fast ? 74 : 50), 460 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          b.face = sign(dx);
          const roll = Math.random();
          b.next = adx < 110 ? 'fist'
            : roll < 0.3 ? 'barrage'
              : roll < 0.58 ? 'charge'
                : roll < 0.8 ? 'slam' : 'fist';
          b.dur = fast ? 0.32 : 0.52;
          b.combo = fast && Math.random() < 0.45 ? 2 : 1;
          setBoss(b, 'tell');
        }
        break;
      case 'tell':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.52)) {
          if (b.next === 'fist') {
            setBoss(b, 'fist');
            b.vx = clamp(dx * 1.4, -180, 180);
          } else if (b.next === 'charge') {
            setBoss(b, 'charge');
            b.vx = b.face * (fast ? 520 : 440);
            say('swing');
          } else if (b.next === 'slam') {
            setBoss(b, 'slam');
            b.vy = -470;
            b.vx = clamp(dx * 1.2, -200, 200);
          } else {
            setBoss(b, 'barrage');
          }
        }
        break;
      case 'fist': {
        if (!b.did && b.t > 0.14) {
          b.did = true;
          const hb = { x: b.face > 0 ? b.x + b.w - 6 : b.x - 46, y: b.y + 18, w: 52, h: b.h - 26 };
          for (const q of wasteParty(g)) {
            if (q && !q.dead && overlap(hb, q)) damagePlayer(g, b.dmg * 1.15, b.x + b.w / 2, q);
          }
          g.shake = Math.max(g.shake, 7);
          spark(g, b.face > 0 ? b.x + b.w + 12 : b.x - 12, b.y + b.h * 0.55, 14, '#c8e06a', 150, 0.35);
          say('hit');
        }
        if (b.t > 0.34) {
          if (b.combo > 1) { b.combo--; b.did = false; b.t = 0; b.dur = 0.22; setBoss(b, 'tell'); }
          else { setBoss(b, 'rec'); b.dur = fast ? 0.34 : 0.6; }
        }
        break;
      }
      case 'charge':
        if (b.t < 0.62) {
          const hb = { x: b.x - 4, y: b.y, w: b.w + 8, h: b.h };
          for (const q of wasteParty(g)) {
            if (q && !q.dead && overlap(hb, q)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
          }
        } else {
          setBoss(b, 'rec');
          b.dur = fast ? 0.36 : 0.66;
          b.vx *= 0.2;
        }
        break;
      case 'slam':
        if (b.onGround && b.t > 0.2) {
          g.shake = 12;
          say('boss');
          spark(g, b.x + b.w / 2, b.y + b.h, 26, '#c8e06a', 200, 0.6);
          for (const dir of [-1, 1]) {
            g.projectiles.push({
              x: b.x + b.w / 2, y: g.level.groundY - 8,
              vx: dir * (fast ? 340 : 290), vy: 0, r: 8,
              dmg: b.dmg * 0.7, color: '#c8e06a', team: 'enemy',
              life: 2.4, kind: 'wave', solid: false, homing: 0, grav: 0, t: 0, dead: false
            });
          }
          const hb = { x: b.x - 40, y: b.y + b.h - 26, w: b.w + 80, h: 34 };
          for (const q of wasteParty(g)) {
            if (q && !q.dead && overlap(hb, q)) damagePlayer(g, b.dmg * 0.9, b.x + b.w / 2, q);
          }
          setBoss(b, 'rec');
          b.dur = fast ? 0.4 : 0.72;
        }
        break;
      case 'barrage': {
        const n = fast ? 5 : 4;
        if (b.fired < n && b.t > 0.2 + b.fired * 0.15) {
          const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h * 0.35), (p.x + p.w / 2) - (b.x + b.w / 2));
          const a = ang + (b.fired - (n - 1) / 2) * 0.1;
          g.projectiles.push({
            x: b.x + b.w / 2, y: b.y + b.h * 0.35,
            vx: Math.cos(a) * 300, vy: Math.sin(a) * 300 - 60,
            r: 6, dmg: b.dmg * 0.75, color: '#a08a6a', team: 'enemy',
            life: 3.2, kind: 'scrap', solid: true, homing: 0, grav: 260, t: 0, dead: false
          });
          say('cast');
          b.fired++;
        }
        if (b.t > 0.34 + n * 0.15) { setBoss(b, 'rec'); b.dur = fast ? 0.34 : 0.6; }
        break;
      }
      case 'rec':
        b.vx = approach(b.vx, 0, 700 * dt);
        if (b.t > (b.dur || 0.6)) {
          setBoss(b, 'idle');
          b.cool = fast ? rand(0.45, 0.95) : rand(1.0, 1.7);
        }
        break;
    }
  }
  if (typeof BOSS_AI === 'object' && BOSS_AI) BOSS_AI.raiderking = kingAI;

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.raiderking && !b.dead && !b.enraged && b.hp < b.maxHp * 0.5) {
      b.enraged = true;
      b.phase = 2;
      g.shake = 12;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 40, '#c8e06a', 240, 0.8);
      floatText(g, b.x + b.w / 2, b.y - 16, 'OVERDRIVE', '#c8e06a', 11);
      banner('OVERDRIVE', 'THE ARMOR IS RUNNING HOT', '#c8e06a');
      say('boss');
    }
    baseUpdateBoss(g, b, dt);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (!b || !b.raiderking || b.dead) { baseBossDie(g, b); return; }
    // the king is not a campaign boss: he pays no campaign boons and no helmet
    b.dead = true;
    b.hurt = 0;              // keep his paint: a dead boss is not frozen white
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 14;
    say('bossdie');
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, b.color, 260, 1.5);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);
    if (g.level) g.level.gateOpen = true;
    if (g.player) { g.player.hp = g.player.maxHp; g.player.mp = g.player.maxMp; }
    const fresh = giveArmor(g, false);
    addJournal();
    banner(fresh ? 'THE RAIDER KING FALLS' : 'THE RAIDER KING FALLS AGAIN',
      fresh ? 'T-45 POWER ARMOR TAKEN  ·  THE WAY HOME IS OPEN' : 'THE WAY HOME IS OPEN  ·  +120 GOLD',
      '#c8e06a');
    if (!fresh && g.run) g.run.gold += 120;
  };

  // ---------------------------------------------------------------- update
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!waste || !g || !g.player || !g.level) return;
    const p = g.player;
    if (g.mode !== 'play') return;
    addJournal();

    // the blast holds the knight still for a moment
    if (blast) {
      blast.t += dt;
      if (blast.t < 1.3) { p.vx = 0; p.iframes = Math.max(p.iframes, 0.2); }
      if (blast.t > 3.4) blast = null;
    }

    // createBoss copies the def, so the king mark is set here
    if (g.boss && g.boss.ai === 'raiderking' && !g.boss.raiderking) g.boss.raiderking = true;

    if (g.boss && !bossSeen) {
      bossSeen = true;
      banner('THE RAIDER KING', 'WARLORD OF THE WASTES  ·  HE WEARS THE TANK', '#c8e06a');
      say('boss');
    }

    // raiders walk their beat until they see the knight
    for (const e of g.enemies) {
      if (!e || e.dead || !e.patrol) continue;
      if (Math.abs(p.x - e.x) > 300) {
        e.vx = approach(e.vx, e.patrol.dir * 26, 120 * dt);
        if (e.x < e.patrol.min) e.patrol.dir = 1;
        if (e.x > e.patrol.max) e.patrol.dir = -1;
      }
    }

    // drifting dust
    for (const d of dust) {
      d.x += d.v * dt;
      if (d.x > W + 10) d.x = -10;
    }

    // distant explosions
    if (Math.random() < dt * 0.35) {
      embers.push({ x: 120 + Math.random() * (W - 200), y: 150 + Math.random() * 90, t: 0, big: Math.random() < 0.25 });
    }
    for (let k = embers.length - 1; k >= 0; k--) {
      embers[k].t += dt;
      if (embers[k].t > 1.6) embers.splice(k, 1);
    }

    // the way home
    const cx = p.x + p.w / 2;
    if (Math.abs(cx - EXIT_X) < 44) {
      if (g.bossDefeated || g.level.gateOpen) leaveWaste(g);
      else if (Math.random() < 0.03) floatText(g, cx, p.y - 12, 'THE KING HOLDS THE ROAD', '#c8e06a', 7);
    }
  };

  // ---------------------------------------------------------------- drawing
  function drawSkyline(g) {
    const t = g.time;
    // far ruined city
    for (let i = 0; i < 14; i++) {
      const x = i * 120 - g.cam.x * 0.12;
      if (x < -160 || x > W + 160) continue;
      const h = 60 + ((i * 37) % 90);
      const w = 46 + ((i * 23) % 34);
      ctx.globalAlpha = 0.55;
      rect(x, GROUND - 40 - h, w, h, '#3a3028');
      rect(x + 6, GROUND - 40 - h - 10, w * 0.4, 10, '#3a3028');
      // broken top
      rect(x + w * 0.6, GROUND - 40 - h + 6, w * 0.3, 8, '#2e2620');
      ctx.globalAlpha = 1;
      // dead windows
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
          if ((i + r * 3 + c) % 4 === 0) continue;
          rect(x + 8 + c * 12, GROUND - 40 - h + 12 + r * 16, 5, 7, '#241e18');
        }
      }
    }
    // near ruins
    for (let i = 0; i < 8; i++) {
      const x = i * 210 - g.cam.x * 0.3;
      if (x < -240 || x > W + 240) continue;
      const h = 90 + ((i * 53) % 70);
      ctx.globalAlpha = 0.7;
      rect(x, GROUND - 30 - h, 120, h, '#4a3c30');
      rect(x, GROUND - 30 - h, 120, 5, '#5a4a3a');
      ctx.globalAlpha = 1;
    }
    // the sun that is not a sun
    const sx = W * 0.78 - g.cam.x * 0.05;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(sx, 74, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(sx, 74, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // a thin column of smoke on the horizon
    for (let k = 0; k < 6; k++) {
      const yy = 60 - ((t * 6 + k * 18) % 90);
      ctx.globalAlpha = 0.05 + k * 0.012;
      rect(sx - 10 + Math.sin(t * 0.6 + k) * 6, yy, 22, 16, '#2a221c');
      ctx.globalAlpha = 1;
    }
  }

  function drawProp(g, pr) {
    const x = Math.round(pr.x - g.cam.x);
    if (x < -260 || x > W + 260) return;
    const gy = GROUND;
    if (pr.t === 'ruin') {
      rect(x, gy - pr.h, pr.w, pr.h, '#4a3c30');
      rect(x, gy - pr.h, pr.w, 5, '#6a5a4a');
      rect(x + pr.w - 18, gy - pr.h - 16, 18, 16, '#4a3c30');
      // broken windows
      for (let r = 0; r < Math.floor(pr.h / 34); r++) {
        for (let c = 0; c < Math.floor(pr.w / 34); c++) {
          if ((r + c) % 3 === 0) continue;
          rect(x + 10 + c * 34, gy - pr.h + 14 + r * 34, 16, 20, '#241e18');
          rect(x + 10 + c * 34, gy - pr.h + 14 + r * 34, 16, 2, '#6a5a4a');
        }
      }
      // a fallen slab
      rect(x + pr.w - 30, gy - 26, 34, 10, '#3a3028');
      // rust streaks
      rect(x + 12, gy - pr.h + 8, 2, pr.h - 20, '#7a5a3a');
    } else if (pr.t === 'car') {
      const f = pr.flip ? -1 : 1;
      rect(x, gy - 22, 54, 14, '#6a4a3a');
      rect(x + 8, gy - 32, 34, 12, '#5a3e30');
      rect(x + 12, gy - 30, 12, 8, '#2a2420');
      rect(x + 28, gy - 30, 10, 8, '#2a2420');
      rect(x, gy - 22, 54, 3, '#8a6a4a');
      // wheels
      rect(x + 6, gy - 9, 10, 9, '#1e1a16');
      rect(x + 38, gy - 9, 10, 9, '#1e1a16');
      // rust and a broken light
      rect(x + 20, gy - 20, 8, 3, '#8a5a2a');
      rect(f > 0 ? x + 50 : x + 2, gy - 20, 4, 4, '#c8b06a');
      rect(x + 44, gy - 34, 6, 6, '#3a3028');
    } else if (pr.t === 'tree') {
      rect(x + 6, gy - pr.h, 6, pr.h, '#3a2e24');
      rect(x + 2, gy - pr.h + 10, 10, 4, '#3a2e24');
      rect(x + 8, gy - pr.h - 6, 4, 10, '#3a2e24');
      rect(x - 4, gy - pr.h + 22, 12, 3, '#3a2e24');
      rect(x + 12, gy - pr.h + 16, 10, 3, '#3a2e24');
    } else if (pr.t === 'sign') {
      rect(x + 8, gy - 46, 4, 46, '#5a4a3a');
      rect(x - 6, gy - 62, 44, 18, '#6a5a44');
      rect(x - 6, gy - 62, 44, 2, '#8a7a5a');
      text(pr.text, x + 16, gy - 55, 6, '#d8c8a0', 'center');
      rect(x + 30, gy - 60, 6, 4, '#8a5a2a');
    } else if (pr.t === 'shelter') {
      // a lean-to of sheet metal and a tarp
      rect(x, gy - 40, 54, 4, '#6a5a4a');
      rect(x + 4, gy - 36, 4, 36, '#5a4a3a');
      rect(x + 46, gy - 36, 4, 36, '#5a4a3a');
      rect(x - 4, gy - 44, 62, 6, '#7a6a4a');
      rect(x + 10, gy - 36, 34, 10, '#3a3028');
      rect(x + 14, gy - 26, 26, 8, '#2a2420');
      // a small fire
      ctx.globalAlpha = 0.5 + Math.sin(g.time * 8 + pr.x) * 0.2;
      rect(x + 22, gy - 10 - Math.sin(g.time * 9) * 2, 6, 8, '#e08a3a');
      ctx.globalAlpha = 1;
    } else if (pr.t === 'rubble') {
      for (let k = 0; k < 5; k++) {
        const w = 10 + (k * 7) % 14;
        rect(x + k * 12, gy - 6 - (k % 3) * 5, w, 6 + (k % 3) * 5, k % 2 ? '#4a3c30' : '#3a3028');
      }
    }
  }

  function drawGlow(g) {
    for (const gl of g.level.glow || []) {
      const x = Math.round(gl.x - g.cam.x);
      if (x + gl.w < -60 || x > W + 60) continue;
      const grd = ctx.createRadialGradient(x + gl.w / 2, GROUND - 6, 4, x + gl.w / 2, GROUND - 6, gl.w * 0.7);
      grd.addColorStop(0, 'rgba(150,230,90,0.34)');
      grd.addColorStop(0.5, 'rgba(110,200,60,0.12)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(x - gl.w * 0.4, GROUND - 60, gl.w * 1.8, 70);
      // cracked, glowing ground
      rect(x, GROUND - 3, gl.w, 3, '#7ac83a');
      for (let k = 0; k < 4; k++) {
        const bx = x + 8 + ((g.time * 12 + k * 23) % (gl.w - 16));
        rect(bx, GROUND - 8 - ((g.time * 20 + k * 11) % 22), 2, 2, '#c8e06a');
      }
    }
  }

  function drawWaste(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#3a2a20');
    grd.addColorStop(0.55, '#8a5a34');
    grd.addColorStop(1, '#4a3424');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    drawSkyline(g);

    // the cracked earth
    rect(0, GROUND, W, H - GROUND, '#4a3a2a');
    rect(0, GROUND, W, 4, '#7a6244');
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97 - g.cam.x * 0.9) % (W + 80)) - 40;
      const y = GROUND + 10 + (i * 31) % 44;
      rect(x, y, 10 + (i % 4) * 6, 2, '#3a2c20');
    }

    // the props, in world space
    for (const pr of g.level.props || []) drawProp(g, pr);
    drawGlow(g);

    // dust in the air
    for (const d of dust) {
      ctx.globalAlpha = 0.12 + (d.s - 1) * 0.08;
      rect(d.x, d.y, d.s, d.s, '#e0c8a0');
    }
    ctx.globalAlpha = 1;

    // distant explosions
    for (const em of embers) {
      const x = Math.round(em.x - g.cam.x * 0.5);
      const k = em.t / 1.6;
      ctx.globalAlpha = Math.max(0, 0.5 - k * 0.5);
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath();
      ctx.arc(x, em.y, (em.big ? 16 : 8) * (0.4 + k), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // the way home: a vault door in the last ruin
    drawExit(g);
  }

  function drawExit(g) {
    const x = Math.round(EXIT_X - g.cam.x);
    if (x < -140 || x > W + 140) return;
    const open = !!(g.bossDefeated || (g.level && g.level.gateOpen));
    // a concrete bunker face
    rect(x - 54, GROUND - 96, 108, 96, '#4a3c30');
    rect(x - 54, GROUND - 96, 108, 5, '#6a5a4a');
    rect(x - 40, GROUND - 82, 80, 82, '#2a2420');
    // the round door
    ctx.save();
    ctx.translate(x, GROUND - 40);
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fillStyle = open ? '#1a2a2a' : '#5a5a4a';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = open ? '#8fe8ff' : '#8a7a5a';
    ctx.stroke();
    ctx.restore();
    if (open) {
      const grd = ctx.createRadialGradient(x, GROUND - 40, 4, x, GROUND - 40, 34);
      grd.addColorStop(0, 'rgba(160,240,255,0.55)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(x - 40, GROUND - 80, 80, 80);
      text('HOME', x, GROUND - 104, 7, '#8fe8ff', 'center');
    } else {
      // a heavy wheel and a rusted lock
      rect(x - 2, GROUND - 56, 4, 32, '#8a7a5a');
      rect(x - 14, GROUND - 42, 28, 4, '#8a7a5a');
      rect(x - 4, GROUND - 44, 8, 8, '#c8b06a');
    }
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!waste) { baseDrawBackground(g); return; }
    drawWaste(g);
  };

  // ---------------------------------------------------------------- raider art
  function drawRaider(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const cloth = hurt ? '#ffffff' : (e.raider === 'brute' ? '#5a4a34' : '#4a4034');
    const skin = hurt ? '#ffffff' : '#c8a078';
    const metal = hurt ? '#ffffff' : '#7a7a6a';
    const rust = hurt ? '#ffffff' : '#8a5a2a';
    const step = e.state === 'idle' ? Math.sin(e.anim * 7) * 1.5 : 0;
    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + e.w / 2, y + e.h, e.w * 0.55, 2.4, 0.3);

    if (e.raider === 'brute') {
      // heavy: tire armor, a scrap shield
      rect(x + 2, y + 16 + step, 8, 22, cloth);
      rect(x + 18, y + 16 - step, 8, 22, cloth);
      rect(x, y + 2, 28, 16, cloth);
      rect(x, y + 2, 28, 4, metal);
      rect(x + 4, y + 8, 20, 4, rust);
      rect(x + 6, y - 8, 16, 11, skin);
      rect(x + 4, y - 10, 20, 4, '#2a2420');
      rect(x + 8, y - 4, 4, 3, '#c8e06a');
      rect(x + 16, y - 4, 4, 3, '#c8e06a');
      // mask
      rect(x + 6, y - 1, 16, 3, '#3a3028');
      // shield of car door
      const sx = e.face > 0 ? x + 26 : x - 12;
      rect(sx, y + 4, 12, 22, '#6a5a44');
      rect(sx, y + 4, 12, 3, '#8a7a5a');
      rect(sx + 2, y + 10, 8, 2, rust);
      // pipe club
      const cx = e.face > 0 ? x + 30 : x - 14;
      rect(cx, y + 12, 4, 18, '#5a4a3a');
      rect(cx - 2, y + 8, 8, 6, metal);
      if (e.state === 'wind' || e.state === 'slam') rect(x - 8, y + e.h - 10, e.w + 16, 8, 'rgba(200,224,106,0.18)');
    } else if (e.raider === 'gunner') {
      // a coat, goggles, a pipe gun
      rect(x + 2, y + 12 + step, 4, 12, '#2e2a24');
      rect(x + 10, y + 12 - step, 4, 12, '#2e2a24');
      rect(x + 1, y + 4, 14, 10, cloth);
      rect(x + 1, y + 4, 14, 2, rust);
      rect(x + 4, y - 2, 8, 6, skin);
      rect(x + 3, y - 3, 10, 3, '#3a3028');
      rect(x + 4, y, 3, 2, '#c8e06a');
      rect(x + 9, y, 3, 2, '#c8e06a');
      // scarf
      rect(x + 2, y + 4, 12, 2, '#8a3a2a');
      const gx = e.face > 0 ? x + 14 : x - 10;
      rect(gx, y + 6, 10, 3, '#5a4a3a');
      rect(e.face > 0 ? gx + 8 : gx - 2, y + 5, 3, 5, metal);
      if (e.state === 'cast') {
        ctx.globalAlpha = 0.6;
        rect(e.face > 0 ? gx + 11 : gx - 4, y + 6, 4, 3, '#ffd76a');
        ctx.globalAlpha = 1;
      }
    } else {
      // melee: a hood, a mask, a machete
      rect(x + 2, y + 14 + step, 4, 10, '#2e2a24');
      rect(x + 10, y + 14 - step, 4, 10, '#2e2a24');
      rect(x + 1, y + 5, 14, 10, cloth);
      rect(x + 1, y + 5, 14, 2, rust);
      rect(x + 4, y, 8, 6, skin);
      rect(x + 3, y - 2, 10, 4, '#3a3028');
      rect(x + 5, y + 2, 6, 2, '#2a2420');
      rect(x + 6, y + 2, 2, 1, '#c8e06a');
      const ax = e.face > 0 ? x + 15 : x - 5;
      rect(ax, y + 7, 5, 2, '#b8b8a8');
      rect(e.face > 0 ? ax + 3 : ax - 1, y + 8, 2, 4, '#5a4a3a');
      if (e.state === 'wind') {
        ctx.globalAlpha = 0.18;
        rect(x - 4, y - 2, e.w + 8, e.h + 4, '#c8e06a');
        ctx.globalAlpha = 1;
      }
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.raider) { drawRaider(g, e); return; }
    baseDrawEnemy(g, e);
  };

  // ---------------------------------------------------------------- the king's art
  function drawKing(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const plate = hurt ? '#ffffff' : '#6a6a5a';
    const dark = hurt ? '#ffffff' : '#3a3a30';
    const rust = hurt ? '#ffffff' : '#8a5a2a';
    const visor = b.enraged ? '#ff5c2b' : '#c8e06a';
    const step = b.state === 'idle' ? Math.sin(b.anim * 5) * 2 : 0;

    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + b.w / 2, y + b.h, b.w * 0.8, 3.4, 0.45);

    // heat haze in overdrive
    if (b.enraged) {
      ctx.globalAlpha = 0.16 + Math.sin(g.time * 7) * 0.05;
      ctx.fillStyle = '#c8e06a';
      ctx.beginPath();
      ctx.arc(x + b.w / 2, y + b.h / 2, b.w * 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // legs: heavy, wide, plated
    rect(x + 6, y + b.h - 34 + step, 26, 34, dark);
    rect(x + b.w - 32, y + b.h - 34 - step, 26, 34, dark);
    rect(x + 4, y + b.h - 12, 30, 12, '#2a2a22');
    rect(x + b.w - 34, y + b.h - 12, 30, 12, '#2a2a22');
    rect(x + 8, y + b.h - 30, 22, 4, plate);
    rect(x + b.w - 30, y + b.h - 30, 22, 4, plate);
    // knee plates
    rect(x + 10, y + b.h - 26, 14, 8, plate);
    rect(x + b.w - 24, y + b.h - 26, 14, 8, plate);

    // torso: a barrel of plate
    rect(x + 6, y + 26, b.w - 12, b.h - 58, plate);
    rect(x + 6, y + 26, b.w - 12, 6, '#8a8a76');
    rect(x + 14, y + 40, b.w - 28, 16, dark);
    rect(x + 14, y + 40, b.w - 28, 3, rust);
    // rivets
    for (let k = 0; k < 5; k++) rect(x + 10 + k * 14, y + 30, 2, 2, '#2a2a22');
    // a scrap pauldron on one side
    rect(x - 8, y + 22, 20, 20, plate);
    rect(x - 8, y + 22, 20, 4, rust);
    rect(x + b.w - 12, y + 22, 20, 20, plate);
    rect(x + b.w - 12, y + 22, 20, 4, rust);
    // spikes on the shoulders
    for (let k = 0; k < 3; k++) {
      rect(x - 6 + k * 7, y + 14, 4, 9, '#8a8a76');
      rect(x + b.w - 8 + k * 7, y + 14, 4, 9, '#8a8a76');
    }

    // the helmet: a T-45 face
    rect(x + 20, y + 2, b.w - 40, 26, plate);
    rect(x + 20, y + 2, b.w - 40, 4, '#8a8a76');
    // the visor slit and the mouth grille
    rect(x + 26, y + 10, b.w - 52, 7, '#1a1a14');
    rect(x + 26, y + 10, b.w - 52, 2, visor);
    ctx.globalAlpha = 0.5 + Math.sin(g.time * 4) * 0.15;
    rect(x + 26, y + 10, b.w - 52, 7, visor);
    ctx.globalAlpha = 1;
    for (let k = 0; k < 4; k++) rect(x + 30 + k * 8, y + 20, 5, 5, dark);
    // a crown of scrap on the helmet
    rect(x + 18, y - 4, b.w - 36, 5, '#5a4a3a');
    for (let k = 0; k < 4; k++) rect(x + 24 + k * 12, y - 12, 4, 9, k % 2 ? '#8a5a2a' : '#8a8a76');

    // the power fist
    const fx = b.face > 0 ? x + b.w - 4 : x - 26;
    rect(fx, y + 34, 30, 22, dark);
    rect(fx, y + 34, 30, 4, plate);
    rect(fx + (b.face > 0 ? 20 : 0), y + 40, 10, 10, '#8a8a76');
    // knuckle glow
    ctx.globalAlpha = b.state === 'fist' ? 0.8 : 0.35;
    rect(fx + (b.face > 0 ? 26 : 2), y + 42, 6, 6, visor);
    ctx.globalAlpha = 1;

    // ---- warnings
    if (b.state === 'tell') {
      const k = clamp(b.t / (b.dur || 0.52), 0, 1);
      // every warning reads the same way: a lit frame and a mark over his head
      ctx.globalAlpha = 0.14 + k * 0.24;
      rect(x - 12, y - 14, b.w + 24, b.h + 18, '#c8e06a');
      ctx.globalAlpha = 1;
      const my = y - 34 - Math.sin(g.time * 12) * 2;
      rect(x + b.w / 2 - 4, my, 8, 16, '#ffd76a');
      rect(x + b.w / 2 - 4, my + 19, 8, 6, '#ffd76a');
      ctx.globalAlpha = 0.25 + k * 0.45;
      if (b.next === 'fist') {
        const hx = b.face > 0 ? x + b.w : x - 52;
        rect(hx, y + 16, 52, b.h - 24, 'rgba(200,224,106,0.22)');
        rect(b.face > 0 ? x + b.w + 40 : x - 52, y + 30, 12, 12, '#c8e06a');
      } else if (b.next === 'charge') {
        const dir = b.face;
        const sx = dir > 0 ? x + b.w : x - 210;
        for (let q = 0; q < 7; q++) rect(sx + q * 30, y + 40, 18, 8, 'rgba(200,224,106,0.4)');
        rect(dir > 0 ? x + b.w + 190 : x - 210, y + 34, 26, 20, 'rgba(255,215,106,0.6)');
      } else if (b.next === 'slam') {
        const gy = g.level.groundY;
        rect(x - 70, gy - 4, b.w + 140, 4, '#c8e06a');
        rect(x - 140, gy - 10, b.w + 280, 6, 'rgba(200,224,106,0.3)');
        for (let q = 0; q < 6; q++) {
          const ox = x - 100 + q * 40;
          rect(ox, gy - 14 - Math.sin(g.time * 16 + q) * 4, 3, 9, '#c8e06a');
        }
      } else {
        rect(x + b.w / 2 - 24, y + 14, 48, 14, 'rgba(255,215,106,0.5)');
        rect(x + b.w / 2 - 8, y + 6, 16, 10, '#ffd76a');
      }
      ctx.globalAlpha = 1;
    }
    if (b.state === 'charge') {
      ctx.globalAlpha = 0.3;
      rect(b.face > 0 ? x - 50 : x + b.w, y + 20, 50, b.h - 30, '#c8e06a');
      ctx.globalAlpha = 1;
    }
    if (b.state === 'fist') {
      ctx.globalAlpha = 0.35;
      rect(b.face > 0 ? x + b.w : x - 60, y + 20, 60, b.h - 30, '#ffffff');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.3;
      rect(x - 10, y - 16, b.w + 20, b.h + 20, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.raiderking) { drawKing(g, b); return; }
    baseDrawBoss(g, b);
  };

  // ---------------------------------------------------------------- the blast
  function drawBlast(g) {
    if (!blast) return;
    const t = blast.t;
    // the flash
    if (t < 0.55) {
      ctx.globalAlpha = Math.max(0, 1 - t / 0.55);
      ctx.fillStyle = '#fffdf0';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    // the cloud, in the distance
    const cx = W * 0.72;
    const rise = Math.min(1, t / 1.6);
    const base = 236;
    const top = base - 40 - rise * 120;
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 2.2) / 1.2);
    // stem
    for (let k = 0; k < 10; k++) {
      const yy = base - k * ((base - top) / 10);
      const w = 10 + k * 2 + Math.sin(g.time * 3 + k) * 2;
      rect(cx - w / 2, yy, w, (base - top) / 10 + 1, k % 2 ? '#e0a060' : '#c88a4a');
    }
    // cap
    for (let k = 0; k < 5; k++) {
      const r = 26 + k * 12;
      ctx.globalAlpha = Math.max(0, 0.5 - k * 0.08) * Math.max(0, 1 - Math.max(0, t - 2.2) / 1.2);
      ctx.fillStyle = k < 2 ? '#ffd9a0' : '#c88a4a';
      ctx.beginPath();
      ctx.arc(cx, top, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // the dust wave rolling out
    if (t > 0.3 && t < 2.6) {
      const k = (t - 0.3) / 2.3;
      const edge = k * (W + 200) - 100;
      ctx.globalAlpha = Math.max(0, 0.5 - k * 0.35);
      for (let i = 0; i < 9; i++) {
        const yy = 150 + i * 18;
        const w = 90 + i * 22;
        rect(edge - w, yy, w, 20, i % 2 ? '#a07a4a' : '#8a6a44');
      }
      ctx.globalAlpha = 1;
    }
    // the words
    if (t > 0.7 && t < 3.0) {
      const a = Math.min(1, (t - 0.7) / 0.4) * Math.min(1, (3.0 - t) / 0.6);
      ctx.globalAlpha = a;
      text('THE SKY CAUGHT FIRE', W / 2, 178, 13, '#fff2c0', 'center');
      text('AND THE ROAD ENDED', W / 2, 200, 8, '#e0c8a0', 'center');
      ctx.globalAlpha = 1;
    }
  }

  // the armaments screen can take the suit off again
  function stow(g) {
    if (!wearing(g)) return false;
    const other = g.run.inventory.find(i => i && i.kind === 'armor' && i.base !== 't45');
    g.run.equipped.armor = other || null;
    try { refreshStats(); } catch (e) { /* ignore */ }
    banner('THE SUIT IS STOWED', 'The plate is heavy. The knight is not.', '#c8e06a');
    say('miss');
    return true;
  }

  const baseUpdateBuild = updateBuild;
  updateBuild = function (g) {
    baseUpdateBuild(g);
    if (g && g.run && wearing(g) && typeof just !== 'undefined' && just.KeyR) stow(g);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!waste || !g || !g.level) return;
    if (blast) drawBlast(g);
    if (g.mode === 'build' && g.run && wearing(g)) {
      text('R  ·  TAKE THE SUIT OFF', W - 46, 48, 6, '#c8e06a', 'right');
    }
  };

  // ---------------------------------------------------------------- export
  window.__wasteland = {
    get chance() { return CHANCE; },
    get active() { return waste; },
    get width() { return WIDTH; },
    get arenaStart() { return ARENA; },
    get exitX() { return EXIT_X; },
    get boss() { return GAME && GAME.boss && GAME.boss.raiderking ? GAME.boss : null; },
    get raiders() { return (GAME && GAME.enemies) ? GAME.enemies.filter(e => e && e.raider).length : 0; },
    get blast() { return blast ? blast.t : -1; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get armor() { return carried(GAME); },
    get wearing() { return wearing(GAME); },
    get owned() { return owned(); },
    enter: () => startWaste(GAME),
    leave: () => leaveWaste(GAME),
    give: () => giveArmor(GAME, true),
    equip: () => {
      const g = GAME;
      const it = carried(g);
      if (!it) return false;
      g.run.equipped.armor = it;
      try { refreshStats(); } catch (e) { /* ignore */ }
      return true;
    },
    unequip: () => stow(GAME)
  };
})();
