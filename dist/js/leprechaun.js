/* Hollow Vigil: The End of the Rainbow.
   A rare secret event: once a run, there is a one in a hundred chance that a
   rainbow ends in the world. A pot of gold waits under it. Touch the gold and
   six small green men take offence. Cut them down and their king arrives:
   King Clover, Lord of the Crooked Gold, with a pot, a temper and five ways to
   use both. Win and he drops a golden sword, a lucky charm and a small thief
   who follows you around.

   Nothing here changes the main levels: the rainbow is a prop on the ground and
   the fight happens in its own arena, the same way the hoard does it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const CHANCE = 0.01;          // one run in a hundred
  const CHARM_MULT = 1.15;      // the charm is a small nudge, never a flood
  const CHARM_STORE = 'hv-clover-charm-v1';
  const PAL_STORE = 'hv-clover-pal-v1';

  const LABEL = {
    gold: 'GOLD RUSH', pot: 'POT SHOT', storm: 'SHAMROCK STORM'
  };

  const QUIPS = [
    'ALL MINE!', 'THIEF!', 'MINE MINE MINE!', 'YE CANNOT AFFORD IT!',
    'I FOUND IT FIRST!', 'PUT IT BACK!', 'CROOKED? I PREFER RICH.'
  ];
  const PIXIE_LINES = ['MINE!', 'GERROFF!', 'THE KING SEES YE!', 'NO TOUCHING!'];

  let inEvent = false;
  let stage = 'none';           // none | ambush | clover | won
  let back = null;              // the world we came from
  let spawnT = 0;               // countdown to the king
  let leaveT = 0;               // countdown out after the win
  let potFlash = 0;
  let quip = null;              // { text, t, x, y }
  let quipT = 0;
  let pal = null;               // the companion in the world
  let stealT = 4;
  let palQuip = null;
  let charm = readFlag(CHARM_STORE);
  let hasPal = readFlag(PAL_STORE);

  // ---------------------------------------------------------------- helpers
  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function readFlag(key) {
    const s = store();
    if (!s) return false;
    try { return s.getItem(key) === '1'; } catch (e) { return false; }
  }

  function writeFlag(key, v) {
    const s = store();
    if (!s) return;
    try { s.setItem(key, v ? '1' : '0'); } catch (e) { /* private mode */ }
  }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.2, color: c || '#ffd34d' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function luck() { return charm ? CHARM_MULT : 1; }

  // ---------------------------------------------------------------- the rainbow
  function rainbowSpot(g) {
    const lv = g.level;
    let best = null;
    for (const pl of lv.plats || []) {
      if (!pl || pl.wall || pl.oneway || !pl.g) continue;
      if (!best || pl.w > best.w) best = pl;
    }
    const ground = best || { x: 0, y: lv.groundY || 300, w: lv.width || 640 };
    // keep it clear of the boss arena and of the last chest
    const x = clamp(Math.round(ground.x + ground.w * 0.56), ground.x + 80, (lv.arenaStart || lv.width) - 220);
    return { x, y: ground.y };
  }

  function placeRainbow(g) {
    if (!g || !g.level) return null;
    if (g.level.rainbow) return g.level.rainbow;
    const spot = rainbowSpot(g);
    g.level.rainbow = { x: spot.x, y: spot.y, taken: false, t: 0 };
    return g.level.rainbow;
  }

  // ---------------------------------------------------------------- the arena
  function rainbowLevel() {
    const groundY = 300;
    const width = 1500;
    const ground = { x: 0, y: groundY, w: width, h: 80, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 300, y: 252, w: 96, h: 14, oneway: true },
      { x: 560, y: 230, w: 90, h: 14, oneway: true },
      { x: 820, y: 252, w: 96, h: 14, oneway: true },
      { x: 1080, y: 230, w: 90, h: 14, oneway: true },
      { x: width, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 120; x < width; x += 210) {
      deco.push({ x, type: 'arch', h: 90 + (x % 60), w: 30 });
    }
    return {
      index: GAME.levelIndex,
      def: {
        name: 'The End of the Rainbow',
        sky: ['#1b3a24', '#08130c'],
        far: '#143120', mid: '#1d4028',
        stone: '#2f4a2c', stoneDark: '#1a2c19', top: '#4f7a3a',
        accent: '#ffd34d'
      },
      width, arenaStart: width, arenaW: 0, groundY,
      plats, grounds: [ground], deco,
      spawn: { x: 70, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: null,
      pot: { x: 150, y: groundY }
    };
  }

  function makePixie(lv, g, x, kind) {
    const e = createEnemy('husk', x, lv.groundY, g.levelIndex);
    e.leppy = true;
    e.kind2 = kind;
    e.w = 16; e.h = 26;
    e.y = lv.groundY - e.h;
    e.hp = Math.round(36 + g.levelIndex * 4);
    e.maxHp = e.hp;
    e.dmg = 5.5 + g.levelIndex * 0.6;
    e.speed = 96 + g.levelIndex * 1.5;
    e.gold = 12 + g.levelIndex * 2;
    e.color = '#3f7a3a';
    e.accent = '#9be37a';
    e.state = 'idle';
    e.t = 0;
    e.hop = 0;
    e.cool = 0.5 + Math.random() * 0.7;
    e.face = -1;
    e.fired = false;
    return e;
  }

  function pixies(lv, g) {
    const spots = [360, 470, 600, 740, 880];
    const list = [];
    for (let i = 0; i < spots.length; i++) list.push(makePixie(lv, g, spots[i], i % 3 === 2 ? 'caster' : 'melee'));
    return list;
  }

  function enterEvent(g) {
    if (inEvent || !g || !g.level || !g.player || !g.run) return false;
    if (window.__clover && window.__clover.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = rainbowLevel();
    g.level = lv;
    g.enemies = pixies(lv, g);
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
    p.iframes = 1.4;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 6;
    g.mode = 'play';
    inEvent = true;
    stage = 'ambush';
    spawnT = 0;
    leaveT = 0;
    pal = null;
    quip = null;
    potFlash = 1.2;
    banner("THAT'S ME GOLD!", 'FIVE SMALL GREEN MEN TAKE OFFENCE', '#ffd34d');
    say('boss');
    note('clover-rainbow');
    note('clover-ambush');
    return true;
  }

  function leaveEvent(g, kind) {
    if (!inEvent) return false;
    const s = back;
    inEvent = false;
    stage = 'none';
    back = null;
    spawnT = 0;
    leaveT = 0;
    quip = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = (s.enemies || []).filter(e => !e.dead);
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      if (p) {
        p.dead = false;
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
      g.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
    }
    g.shake = 0;
    g.mode = 'play';
    if (kind === 'won') {
      banner('THE RAINBOW LETS YOU GO', 'THE GOLD IS YOURS  ·  SO IS THE THIEF', '#ffd34d');
      say('level');
    } else {
      banner('THE GOLD IS GONE', 'THE RAINBOW FOLDS UP BEHIND YOU', '#8b93a6');
      say('die');
    }
    return true;
  }

  // a death in the arena is a real death: stand the knight back at the rainbow
  function backOut(g) {
    const s = back;
    inEvent = false;
    stage = 'none';
    back = null;
    spawnT = 0;
    leaveT = 0;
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
    if (p) { p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0; }
    g.cam.x = s.cam;
  }

  // ---------------------------------------------------------------- rewards
  function crookedGoldItem() {
    return {
      uid: 900003, kind: 'weapon', rarity: 4, base: 'sword',
      name: 'Crooked Gold', dmg: 30, spd: 1.1, reach: 1.12, clover: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'clover', kind: 'weapon', name: 'Crooked Gold', source: 'THE CLOVER KING',
    desc: 'A golden sword with a crooked edge. It feels like stolen money, because it is.', make: crookedGoldItem
  });

  function giveRewards(g) {
    if (!g || !g.run) return;
    if (g.run.cloverDone) return;
    g.run.cloverDone = true;
    let owned = null;
    for (const it of g.run.inventory) if (it && it.clover) owned = it;
    if (!owned) {
      owned = crookedGoldItem();
      g.run.inventory.push(owned);
      const cur = g.run.equipped.weapon;
      // take it in hand only when it is better than what the knight carries
      if (!cur || (cur.dmg || 0) < owned.dmg) g.run.equipped.weapon = owned;
    }
    charm = true;
    writeFlag(CHARM_STORE, true);
    hasPal = true;
    writeFlag(PAL_STORE, true);
    try { refreshStats(); } catch (e) { /* ignore */ }
    note('clover-blade');
    note('clover-charm');
    note('clover-pal');
  }

  // ---------------------------------------------------------------- king clover
  function cloverDef(g, lv) {
    return {
      name: 'King Clover', ai: 'clover', color: '#6fbf5a',
      hp: Math.round(340 + g.levelIndex * 38),
      dmg: 13 + g.levelIndex,
      w: 56, h: 78,
      // he arrives near the knight, not at the far end of the field
      x: clamp((g.player ? g.player.x : 600) + 380, 720, lv.width - 140),
      y: lv.groundY - 78
    };
  }

  function spawnClover(g) {
    const lv = g.level;
    g.boss = createBoss(cloverDef(g, lv), g.levelIndex);
    g.boss.clover = true;
    g.boss.dodgeCool = 0;
    g.boss.attack = 'gold';
    g.bossIntro = 1.5;
    g.fogActive = false;
    stage = 'clover';
    spawnT = 0;
    quipT = 5;
    banner("YOU DARE TOUCH THE KING'S FORTUNE?", 'KING CLOVER  ·  LORD OF THE CROOKED GOLD', '#ff8a3d');
    say('boss');
  }

  function pickAttack(b) {
    const fast = b.phase === 2;
    const deck = ['gold', 'pot', 'storm'];
    let pick2 = deck[Math.floor(Math.random() * deck.length)];
    let guard = 0;
    while (pick2 === b.attack && guard++ < 6) pick2 = deck[Math.floor(Math.random() * deck.length)];
    b.attack = pick2;
    b.fired = 0;
    setBoss(b, 'tell');
    if (fast && Math.random() < 0.25) b.attack2 = true;
    say('cast');
  }

  function goldFan(g, b, fast) {
    const p = g.player;
    const sx = b.x + b.w / 2, sy = b.y + 34;
    const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
    const n = fast ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const a = ang + (k - (n - 1) / 2) * 0.16;
      proj(g, {
        x: sx, y: sy, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205,
        r: 4, dmg: b.dmg * 0.5, color: '#ffd34d', life: 4, solid: true, kind: 'coin'
      });
    }
    spark(g, sx, sy, 6, '#ffd34d', 70, 0.3);
    say('swing');
  }

  function potShot(g, b) {
    const p = g.player;
    const sx = b.x + b.w / 2, sy = b.y + 10;
    const dx = (p.x + p.w / 2) - sx;
    const t = clamp(Math.abs(dx) / 190, 0.5, 1.5);
    proj(g, {
      x: sx, y: sy,
      vx: dx / t, vy: -190,
      r: 12, dmg: b.dmg * 1.15, color: '#8a6a3a',
      life: 4, solid: true, kind: 'pot', grav: 380
    });
    say('throw');
  }

  function storm(g, b, fast) {
    const lv = g.level;
    const n = fast ? 5 : 4;
    for (let k = 0; k < n; k++) {
      const fromLeft = k % 2 === 0;
      proj(g, {
        x: fromLeft ? 640 : lv.width - 200,
        y: 150 + k * 32,
        vx: (fromLeft ? 1 : -1) * 62,
        vy: 0,
        r: 8, dmg: b.dmg * 0.55, color: '#6fbf5a',
        life: 6, solid: false, kind: 'clover'
      });
    }
    say('cast');
  }

  function runAttack(g, b, dt, fast) {
    const t = b.t;
    if (b.attack === 'gold') {
      const marks = fast ? [0.04, 0.26, 0.48] : [0.04, 0.34];
      while (b.fired < marks.length && t >= marks[b.fired]) { goldFan(g, b, fast); b.fired++; }
      if (t > 0.95) setBoss(b, 'rest');
    } else if (b.attack === 'pot') {
      if (!b.fired && t > 0.12) { potShot(g, b); b.fired = 1; }
      if (t > 0.85) setBoss(b, 'rest');
    } else {
      if (!b.fired && t > 0.1) { storm(g, b, fast); b.fired = 1; }
      if (t > 0.9) setBoss(b, 'rest');
    }
  }

  function cloverAI(g, b, dt) {
    const lv = g.level;
    const p = g.player;
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    if (b.dodgeCool > 0) b.dodgeCool -= dt;

    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      b.enraged = true;
      g.shake = 11;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 40, '#ffd34d', 240, 0.8);
      floatText(g, b.x + b.w / 2, b.y - 16, 'FOUR-LEAF FURY', '#ffd34d', 9);
      banner('NO! NOT ME PRECIOUS GOLD!', 'FOUR-LEAF FURY  ·  HE IS FASTER NOW', '#ff5c4d');
      say('boss');
    }

    const fast = b.phase === 2;
    if (!p || p.dead) { b.vx = 0; } else if (b.state === 'intro') {
      if (b.t > 1.4) { setBoss(b, 'idle'); b.cool = 0.8; }
    } else if (b.state === 'idle') {
      const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
      b.face = dx < 0 ? -1 : 1;
      b.vx = 0;
      if (Math.abs(dx) > 190) b.vx = b.face * (fast ? 96 : 62);
      if (b.t > (fast ? 0.42 : 0.7)) pickAttack(b);
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t > (fast ? 0.34 : 0.5)) { setBoss(b, 'act'); }
    } else if (b.state === 'act') {
      runAttack(g, b, dt, fast);
    } else {
      if (b.t > (fast ? 0.26 : 0.46)) setBoss(b, 'idle');
    }

    b.vy += GRAV * dt;
    moveEntity(b, dt, lv.plats);
    b.x = clamp(b.x, 700, lv.width - 100);
    if (b.y > lv.groundY - b.h) { b.y = lv.groundY - b.h; b.vy = 0; }

    // he talks. he cannot help it.
    quipT -= dt;
    if (quipT <= 0 && !p.dead) {
      quipT = (fast ? 7 : 9) + Math.random() * 4;
      quip = { text: QUIPS[Math.floor(Math.random() * QUIPS.length)], t: 2.4, x: b.x + b.w / 2, y: b.y - 34 };
    }
  }

  // ---------------------------------------------------------------- pixie ai
  function pixieAI(g, e, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, e.x) : g.player) || g.player;
    if (e.hurt > 0) e.hurt -= dt;
    if (e.iframes > 0) e.iframes -= dt;
    e.t += dt;
    e.anim += dt;
    e.vy += GRAV * dt;

    if (!p || p.dead) {
      e.vx = approach(e.vx, 0, 300 * dt);
      moveEntity(e, dt, g.level.plats);
      return;
    }

    const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
    const adx = Math.abs(dx);
    e.face = dx < 0 ? -1 : 1;

    if (e.kind2 === 'caster') {
      e.cool -= dt;
      if (e.state === 'cast') {
        e.vx = 0;
        if (e.t > 0.3 && !e.fired) {
          e.fired = true;
          const sx = e.x + e.w / 2, sy = e.y + 8;
          const a = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          proj(g, {
            x: sx, y: sy, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
            r: 4, dmg: e.dmg * 0.8, color: '#ffd34d', life: 3, solid: true, kind: 'coin'
          });
          say('cast');
        }
        if (e.t > 0.75) { e.state = 'idle'; e.t = 0; e.fired = false; e.cool = Math.max(1.1, 2.4 - g.levelIndex * 0.04); }
      } else {
        e.vx = adx > 240 ? e.face * e.speed : (adx < 150 ? -e.face * e.speed : 0);
        if (e.cool <= 0 && adx < 400) { e.state = 'cast'; e.t = 0; e.fired = false; }
      }
    } else if (e.state === 'wind') {
      e.vx = 0;
      if (e.t > 0.3) { e.state = 'lunge'; e.t = 0; e.vx = e.face * 300; e.fired = false; say('swing'); }
    } else if (e.state === 'lunge') {
      if (!e.fired && overlap({ x: e.x, y: e.y, w: e.w, h: e.h }, p)) {
        e.fired = true;
        damagePlayer(g, e.dmg, e.x + e.w / 2, p);
      }
      if (e.t > 0.2) { e.state = 'rest'; e.t = 0; }
    } else if (e.state === 'rest') {
      e.vx = approach(e.vx, 0, 420 * dt);
      if (e.t > 0.32) { e.state = 'idle'; e.t = 0; }
    } else {
      e.vx = adx > 34 ? e.face * e.speed : 0;
      // a hop, so they are hard to hit and easy to laugh at
      if (e.onGround && Math.random() < dt * 1.6) e.vy = -175;
      if (adx < 44 && Math.abs((p.y + p.h) - (e.y + e.h)) < 34) { e.state = 'wind'; e.t = 0; }
    }

    e.x += e.vx * dt;
    e.x = clamp(e.x, 4, g.level.width - 24);
    e.vx = approach(e.vx, 0, 700 * dt);
    moveEntity(e, dt, g.level.plats);
  }

  // ---------------------------------------------------------------- companion
  function updatePal(g, dt) {
    if (!hasPal || inEvent || !g || g.mode !== 'play' || !g.player || !g.level) { pal = null; return; }
    const p = g.player;
    const side = p.face > 0 ? -1 : 1;
    const tx = p.x + side * 26;
    const ty = p.y + 10;
    if (!pal) pal = { x: tx, y: ty, face: p.face, t: 0, hop: 0 };
    pal.t += dt;
    pal.face = p.face;
    pal.x = lerp(pal.x, tx, 1 - Math.pow(0.004, dt));
    pal.y = lerp(pal.y, ty, 1 - Math.pow(0.004, dt));
    pal.hop = Math.max(0, pal.hop - dt);
    if (pal.hop <= 0 && Math.random() < dt * 0.8) pal.hop = 0.35;

    stealT -= dt;
    if (stealT <= 0) {
      stealT = 5 + Math.random() * 3;
      let best = null, bd = 1e9;
      for (const e of g.enemies || []) {
        if (!e || e.dead) continue;
        const d = Math.abs(e.x - p.x);
        if (d < 320 && d < bd) { bd = d; best = e; }
      }
      if (best) {
        const amt = 2 + Math.floor(Math.random() * 4) + Math.floor(g.levelIndex / 3);
        g.run.gold += amt;
        floatText(g, best.x + best.w / 2, best.y - 10, '+' + amt + 'g', '#ffd34d', 7);
        palQuip = { text: 'MINE NOW!', t: 1.1 };
        say('pickup');
      }
    }
    if (palQuip) { palQuip.t -= dt; if (palQuip.t <= 0) palQuip = null; }
  }

  // ---------------------------------------------------------------- the pot
  function checkPot(g) {
    const r = g && g.level && g.level.rainbow;
    if (!r || r.taken || inEvent || g.mode !== 'play' || !g.player) return;
    const p = g.player;
    const d = Math.abs((p.x + p.w / 2) - r.x);
    if (!g.run.cloverSeen && d < 300) {
      g.run.cloverSeen = true;
      note('clover-rainbow');
      banner('THE END OF THE RAINBOW', 'THERE IS A POT UNDER IT  ·  NOBODY IS WATCHING', '#7bd88f');
      say('level');
    }
    if (d < 42 && typeof K !== 'undefined' && K.interact && K.interact()) {
      r.taken = true;
      g.run.clover = 'taken';
      enterEvent(g);
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (e && e.leppy) { pixieAI(g, e, dt); return; }
    baseUpdateEnemy(g, e, dt);
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.clover) { cloverAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.clover && !b.dead && b.state !== 'intro' && !(b.dodgeCool > 0)) {
      const chance2 = b.phase === 2 ? 0.28 : 0.22;
      if (Math.random() < chance2) {
        // Lucky Charm: a green blur and he is somewhere else
        b.dodgeCool = b.phase === 2 ? 1.8 : 2.6;
        const dir = Math.random() < 0.5 ? -1 : 1;
        b.x = clamp(b.x + dir * 130, 700, g.level.width - 100);
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 14, '#7bd88f', 150, 0.45);
        floatText(g, b.x + b.w / 2, b.y - 10, 'NOPE!', '#7bd88f', 8);
        say('roll');
        return;
      }
    }
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.clover) {
      if (b.dead) return;
      b.dead = true;
      g.bossDefeated = true;
      g.shake = 14;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#ffd34d', 260, 1.5);
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 190, 1.1);
      say('bossdie');
      giveRewards(g);
      note('clover-king');
      banner('THE RAINBOW WAS NEVER YOURS', 'THE COINS ARE YOURS  ·  THE KING IS NOT', '#ffd34d');
      leaveT = 3.2;
      return;
    }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inEvent) {
      backOut(game);
      if (game.run) game.run.clover = 'failed';
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    // leaving the level with the pot untouched means the chance is spent
    if (GAME && GAME.run && GAME.run.clover === 'rainbow' &&
        typeof GAME.run.rainbowLevel === 'number' && i > GAME.run.rainbowLevel) {
      GAME.run.clover = 'missed';
    }
    inEvent = false;
    stage = 'none';
    back = null;
    spawnT = 0;
    leaveT = 0;
    quip = null;
    pal = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level) return;
    if (g.run.clover === undefined) {
      const hit = Math.random() < (CHANCE * luck()) + ngEventBonus();
      g.run.clover = hit ? 'rainbow' : 'none';
      g.run.cloverRolls = (g.run.cloverRolls || 0) + 1;
      if (hit) {
        // the rainbow waits somewhere later in the run, not under your boots
        const levels = Math.max(2, (typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13) - 1);
        g.run.rainbowLevel = 1 + Math.floor(Math.random() * levels);
        g.run.cloverSeen = false;
      }
    }
    if (g.run.clover === 'rainbow' && g.run.rainbowLevel === g.levelIndex) placeRainbow(g);
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    inEvent = false;
    stage = 'none';
    back = null;
    spawnT = 0;
    leaveT = 0;
    quip = null;
    pal = null;
    baseStartNewGame();
  };

  const baseUpdate = update;
  update = function (dt) {
    const pre = GAME;
    if (pre && pre.mode === 'play' && pre.player && !inEvent) checkPot(pre);
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player) return;
    updatePal(g, dt);
    if (quip) { quip.t -= dt; if (quip.t <= 0) quip = null; }
    if (potFlash > 0) potFlash -= dt;
    if (!inEvent) return;
    if (g.mode !== 'play') return;

    if (stage === 'ambush') {
      let alive = 0;
      for (const e of g.enemies) if (e && e.leppy && !e.dead) alive++;
      if (!alive) {
        stage = 'wait';
        spawnT = 1.5;
        g.shake = 8;
        banner('THE PIXIES ARE DOWN', 'SOMETHING BIGGER WANTS A WORD', '#7bd88f');
        say('bossdie');
      }
    } else if (stage === 'wait') {
      spawnT -= dt;
      if (spawnT <= 0) spawnClover(g);
    } else if (stage === 'clover') {
      if (!g.boss || g.boss.dead) {
        if (leaveT <= 0 && g.boss && g.boss.dead) leaveT = 3.2;
      }
      if (leaveT > 0) {
        leaveT -= dt;
        if (leaveT <= 0) leaveEvent(g, 'won');
      }
    } else if (stage === 'won') {
      if (leaveT > 0) { leaveT -= dt; if (leaveT <= 0) leaveEvent(g, 'won'); }
    }
  };

  // ---------------------------------------------------------------- art
  // the game draws the world through a camera: put world art back in it
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  function drawPot(x, y, scale) {
    const s = scale || 1;
    const w = 20 * s, h = 13 * s;
    rect(x - w / 2, y - h, w, h, '#2a2418');
    rect(x - w / 2 + 2, y - h + 2, w - 4, 2, '#6b5530');
    rect(x - w / 2, y - h - 2, w, 3, '#ffd34d');
    // the lip and the coins
    rect(x - w / 2 - 2, y - h - 4, w + 4, 2, '#6b5530');
    for (let i = 0; i < 5; i++) rect(x - w / 2 + 3 + i * (w - 6) / 4, y - h - 5, 2, 2, '#ffe9a8');
    rect(x - w / 2 - 3 * s, y - h + 2, 3 * s, 5 * s, '#4a3a22');
    rect(x + w / 2, y - h + 2, 3 * s, 5 * s, '#4a3a22');
  }

  // sx lets the caller pass a screen position: the level art covers the
  // background layer, so the bow is painted over the world
  function drawBow(r, sx) {
    const cx = (typeof sx === 'number' ? sx : r.x), base = r.y + 4;
    const cols = ['#ff5c4d', '#ff9a3d', '#ffd34d', '#6fbf5a', '#5aa8ff', '#b07cff'];
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.1 * Math.sin(r.t * 2);
    ctx.lineWidth = 6;
    for (let i = 0; i < cols.length; i++) {
      ctx.strokeStyle = cols[i];
      ctx.beginPath();
      ctx.arc(cx, base, 118 - i * 7, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // the beam of light and the glitter
    ctx.globalAlpha = 0.16;
    rect(cx - 10, base - 130, 20, 130, '#ffe9a8');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      const a = r.t * 1.4 + i * 1.26;
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(a * 2);
      rect(cx - 20 + Math.cos(a) * 22, base - 26 + Math.sin(a) * 14, 2, 2, '#ffe9a8');
    }
    ctx.globalAlpha = 1;
  }

  function drawPixie(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const w = e.w, h = e.h;
    const hop = e.onGround ? 0 : Math.abs(e.vy) * 0.01;
    const flash = e.hurt > 0;
    const body = flash ? '#ffffff' : '#2f6b3a';
    rect(x + 3, y + 16 - hop, w - 6, h - 18, body);
    rect(x + 3, y + 16 - hop, 3, h - 18, '#1f4a27');
    // belt
    rect(x + 3, y + h - 8, w - 6, 2, '#3a2c14');
    rect(x + w / 2 - 1, y + h - 9, 3, 4, '#ffd34d');
    // head
    rect(x + 4, y + 4 - hop, w - 8, 12, '#e8c9a0');
    rect(x + 4, y + 12 - hop, w - 8, 5, '#f0f0e8');
    rect(x + 6, y + 8 - hop, 2, 2, '#1a1612');
    rect(x + w - 8, y + 8 - hop, 2, 2, '#1a1612');
    // hat
    rect(x + 2, y + 3 - hop, w - 4, 3, '#1f4a27');
    rect(x + 5, y - 4 - hop, w - 10, 8, '#2f6b3a');
    rect(x + 5, y + 1 - hop, w - 10, 2, '#ffd34d');
    // the shillelagh or the coin
    if (e.kind2 === 'caster') {
      const weave = Math.sin(e.anim * 8) * 2;
      rect(x + w / 2 - 2, y + 10 + weave, 4, 4, '#ffd34d');
    } else {
      const lift = e.state === 'wind' ? -6 : e.state === 'lunge' ? 2 : 0;
      rect(x + (e.face > 0 ? w : -6), y + 14 + lift, 6, 2, '#c8a04a');
    }
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.22;
      rect(x - 3, y - 8, w + 6, h + 10, '#ffd34d');
      ctx.globalAlpha = 1;
    }
  }

  function drawClover(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y), w = b.w, h = b.h;
    const flash = b.hurt > 0;
    const bob = Math.round(Math.sin(b.anim * 3) * 1);
    const tell = b.state === 'tell';
    const lift = tell ? 8 : 0;
    if (b.phase === 2 && typeof hvGlow === 'function') hvGlow(x + w / 2, y + h / 2, 48, '#ffd34d', 0.2);
    ctx.globalAlpha = 0.28;
    rect(x + 4, y + h - 3, w - 8, 3, '#000000');
    ctx.globalAlpha = 1;

    const coat = flash ? '#ffffff' : '#2f6b3a';
    const dark = flash ? '#e8e8e8' : '#1f4a27';
    // legs and boots
    rect(x + 12, y + h - 18, 10, 14, '#20301f');
    rect(x + w - 22, y + h - 18, 10, 14, '#20301f');
    rect(x + 7, y + h - 6, 18, 6, '#3a2c14');
    rect(x + w - 25, y + h - 6, 18, 6, '#3a2c14');
    // coat
    rect(x + 8, y + 26 + bob, w - 16, h - 46, coat);
    rect(x + 8, y + 26 + bob, 4, h - 46, dark);
    rect(x + w - 12, y + 26 + bob, 4, h - 46, dark);
    // belt and buckle
    rect(x + 8, y + h - 31, w - 16, 5, '#3a2c14');
    rect(x + w / 2 - 5, y + h - 33, 10, 9, '#ffd34d');
    rect(x + w / 2 - 2, y + h - 31, 4, 5, '#3a2c14');
    // arms
    rect(x + 2, y + 34 + bob - lift, 7, 20, coat);
    rect(x + w - 9, y + 34 + bob - lift, 7, 20, coat);
    // head and beard
    rect(x + w / 2 - 11, y + 8 + bob, 22, 20, '#e8c9a0');
    rect(x + w / 2 - 10, y + 21 + bob, 20, 12, '#f4f4ec');
    rect(x + w / 2 - 6, y + 15 + bob, 3, 2, '#1a1612');
    rect(x + w / 2 + 3, y + 15 + bob, 3, 2, '#1a1612');
    rect(x + w / 2 - 2, y + 18 + bob, 4, 3, '#c98a6a');
    // hat, band and crown
    rect(x + w / 2 - 13, y + 5 + bob, 26, 4, dark);
    rect(x + w / 2 - 8, y - 5 + bob, 16, 12, coat);
    rect(x + w / 2 - 8, y + 3 + bob, 16, 2, '#ffd34d');
    rect(x + w / 2 - 9, y - 12 + bob, 18, 5, '#ffd34d');
    rect(x + w / 2 - 9, y - 16 + bob, 4, 6, '#ffd34d');
    rect(x + w / 2 - 2, y - 18 + bob, 4, 8, '#ffd34d');
    rect(x + w / 2 + 5, y - 16 + bob, 4, 6, '#ffd34d');
    rect(x + w / 2 - 10, y - 9 + bob, 3, 2, '#ff5c4d');
    rect(x + w / 2 + 7, y - 9 + bob, 3, 2, '#5aa8ff');

    // the pot comes out for the throw
    if (b.attack === 'pot' && (b.state === 'tell' || b.state === 'act')) {
      const px = x + w / 2 - 10, py = y - 28 + lift;
      drawPot(px + 10, py + 14, 1);
    }
    if (tell) {
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(b.t * 26);
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      text(LABEL[b.attack] || '', x + w / 2, y - 26, 7, '#ffd34d', 'center');
    }
  }

  function drawPal(g) {
    if (!pal || !g.player || inEvent) return;
    const x = Math.round(pal.x), y = Math.round(pal.y);
    const jump = pal.hop > 0 ? -Math.round(Math.sin((0.35 - pal.hop) / 0.35 * Math.PI) * 4) : 0;
    const f = pal.face;
    rect(x + 2, y + 10 + jump, 12, 10, '#2f6b3a');
    rect(x + 2, y + 18 + jump, 12, 3, '#3a2c14');
    rect(x + 4, y + 3 + jump, 8, 8, '#e8c9a0');
    rect(x + 4, y + 9 + jump, 8, 3, '#f0f0e8');
    rect(x + 2, y + 2 + jump, 12, 3, '#1f4a27');
    rect(x + 5, y - 3 + jump, 6, 6, '#2f6b3a');
    rect(x + 5, y + 1 + jump, 6, 1, '#ffd34d');
    rect(x + (f > 0 ? 11 : 3), y + 6 + jump, 2, 2, '#1a1612');
    if (palQuip) text(palQuip.text, x + 8, y - 12, 6, '#ffd34d', 'center');
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.leppy) { drawPixie(e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.clover) { drawClover(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    drawPal(g);
    baseDrawPlayer(g, p);
  };

  const baseDrawProjectiles = drawProjectiles;
  drawProjectiles = function (g) {
    baseDrawProjectiles(g);
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead) continue;
      if (pr.kind === 'clover') {
        // three little leaves that spin
        const a = (pr.t || 0) * 5;
        for (let i = 0; i < 3; i++) {
          const ang = a + i * 2.09;
          rect(Math.round(pr.x - 2 + Math.cos(ang) * 5), Math.round(pr.y - 2 + Math.sin(ang) * 5), 4, 4, '#9be37a');
        }
        rect(Math.round(pr.x - 1), Math.round(pr.y - 1), 2, 2, '#ffd34d');
      } else if (pr.kind === 'pot') {
        rect(Math.round(pr.x - 9), Math.round(pr.y - 7), 18, 13, '#4a3a22');
        rect(Math.round(pr.x - 10), Math.round(pr.y - 9), 20, 3, '#ffd34d');
      } else if (pr.kind === 'coin') {
        ctx.globalAlpha = 0.5;
        rect(Math.round(pr.x - 6), Math.round(pr.y - 6), 12, 12, '#ffd34d');
        ctx.globalAlpha = 1;
      }
    }
  };

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    if (!inEvent) return;
    // the rainbow behind the arena, for the mood
    const cx = 420, base = 300;
    const cols = ['#ff5c4d', '#ff9a3d', '#ffd34d', '#6fbf5a', '#5aa8ff', '#b07cff'];
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 16;
    for (let i = 0; i < cols.length; i++) {
      ctx.strokeStyle = cols[i];
      ctx.beginPath();
      ctx.arc(cx, base, 300 - i * 16, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = (typeof GAME === 'object' && GAME) ? GAME : null;
    if (!g || !g.level) return;

    // the rainbow in a normal level
    const r = g.level.rainbow;
    if (r && !r.taken && !inEvent && g.mode === 'play') {
      r.t = (r.t || 0) + 1 / 60;
      const sx = r.x - g.cam.x;
      if (sx > -170 && sx < W + 170) drawBow(r, sx);
      withCam(g, () => drawPot(r.x, r.y + 4, 1));
      const p = g.player;
      const d = p ? Math.abs((p.x + p.w / 2) - r.x) : 999;
      if (d < 110) {
        text(TOUCH_UI ? 'TAKE THE GOLD' : 'E  TAKE THE GOLD', sx, r.y - 66, 7, '#ffe9a8', 'center');
      }
    }

    // inside the arena: the pot, the title, the shouting
    if (inEvent && g.mode === 'play') {
      if (g.level.pot) {
        withCam(g, () => {
          drawPot(g.level.pot.x, g.level.pot.y, 1.4);
          if (potFlash > 0) {
            ctx.globalAlpha = Math.min(1, potFlash);
            rect(g.level.pot.x - 26, g.level.pot.y - 40, 52, 44, '#ffd34d');
            ctx.globalAlpha = 1;
          }
        });
      }
      if (g.boss && g.boss.clover && !g.boss.dead) {
        text('KING CLOVER  ·  LORD OF THE CROOKED GOLD', W / 2, 52, 7, '#ffd34d', 'center');
      }
      if (quip && quip.t > 0) {
        const w = Math.max(70, textWidth(quip.text, 7) + 16);
        rect(quip.x - w / 2, quip.y - 10, w, 15, 'rgba(9,11,17,0.88)');
        rect(quip.x - w / 2, quip.y - 10, 2, 15, '#ffd34d');
        text(quip.text, quip.x, quip.y - 7, 7, '#ffe9a8', 'center');
      }
    }
  };

  // ---------------------------------------------------------------- test hooks
  window.__clover = {
    chance: CHANCE,
    charmMult: CHARM_MULT,
    force: false,
    get active() { return inEvent; },
    get stage() { return stage; },
    get charm() { return charm; },
    get pal() { return hasPal; },
    get seen() { return !!(GAME && GAME.run && GAME.run.cloverSeen); },
    get king() { return !!(GAME && GAME.run && GAME.run.cloverDone); },
    get rainbow() { return !!(GAME && GAME.level && GAME.level.rainbow); },
    roll() { return Math.random() < (CHANCE * luck()) + ngEventBonus(); },
    place() { return placeRainbow(GAME); },
    start() { return enterEvent(GAME); },
    leave() { return leaveEvent(GAME, 'won'); },
    pot() { return GAME && GAME.level ? GAME.level.rainbow || null : null; },
    pixies() { return (GAME.enemies || []).filter(e => e && e.leppy && !e.dead).length; },
    clear() { for (const e of GAME.enemies || []) if (e && e.leppy) e.dead = true; },
    bossHp() { return GAME.boss && GAME.boss.clover ? GAME.boss.hp : -1; },
    hurt(n) { const b = GAME.boss; if (b && b.clover) damageBoss(GAME, b, n || 100, b.x, false); },
    reward() { giveRewards(GAME); },
    giveCharm(v) { charm = v !== false; writeFlag(CHARM_STORE, charm); },
    givePal(v) { hasPal = v !== false; writeFlag(PAL_STORE, hasPal); },
    reset() {
      charm = false; writeFlag(CHARM_STORE, false);
      hasPal = false; writeFlag(PAL_STORE, false);
    }
  };
})();
