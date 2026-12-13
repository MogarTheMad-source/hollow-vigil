/* Hollow Vigil: The Mimic King.
   A rare secret: once a run, there is a one in a hundred chance that a level
   hides a chest with no owner. It follows the knight. It freezes when he looks
   at it. It blinks out and comes back. Then it stands up, opens a mouth full of
   teeth, and calls itself a king.

   The stalking happens in the real level. The fight happens in its own vault,
   the same way the hoard and the rainbow do it, so nothing in the level or in
   a save changes. Win and the king folds back into a chest; open the chest for
   gold and a trophy, and keep the small one that follows you after that. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof createBoss !== 'function' || typeof updateBoss !== 'function') return;

  const CHANCE = 0.01;          // one run in a hundred
  const STALK_TIME = 24;        // seconds of following before the reveal
  const REVEAL_TIME = 2.4;      // the king unfolds for this long
  const DEATH_TIME = 2.4;       // the king collapses into a chest
  const PAL_STORE = 'hv-mimic-pal-v1';
  const STORE_GOLD = [140, 190];// one-time hoard

  const LABEL = {
    bite: 'TREASURE BITE', spit: 'GOLD SPIT', slam: 'CHEST SLAM', tongue: 'TONGUE GRAB'
  };

  const LINES = [
    'WAS THAT CHEST MOVING?',
    "I SWEAR THAT THING WAS BEHIND ME.",
    "EITHER I'M LOSING MY MIND, OR THAT TREASURE HAS LEGS."
  ];

  let inEvent = false;
  let stage = 'none';           // none | dormant | stalk | reveal | fight | dying | chest | won
  let back = null;              // the level we came from
  let chest = null;             // the stalking chest in the level
  let revealT = 0;
  let stalkT = 0;
  let lineT = 0;
  let lineIx = 0;
  let bubble = null;            // { text, t }
  let freeze = 0;
  let lidT = 0;
  let blink = null;             // { t, phase, toX }
  let hop = 0;
  let pal = null;               // the small mimic in the world
  let palQuip = null;
  let findT = 16;
  let palItemLevel = -1;
  let hoard = null;             // the chest the king becomes
  let exitOpen = false;
  let deathT = 0;
  let pull = null;              // { t, x }
  let bannerShown = false;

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

  function hasPal() { return readFlag(PAL_STORE); }

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ffd76a' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function mainLevel(i) {
    return typeof LEVELS !== 'undefined' && !!LEVELS[i] && !!LEVELS[i].name;
  }

  // ---------------------------------------------------------------- placement
  function groundUnder(lv, x) {
    let best = null;
    for (const pl of (lv.grounds || []).concat(lv.plats || [])) {
      if (!pl || pl.wall) continue;
      if (x < pl.x || x > pl.x + pl.w) continue;
      if (!best || pl.y < best) best = pl.y;
    }
    return best;
  }

  function spotFor(lv) {
    const segs = (lv.grounds && lv.grounds.length ? lv.grounds : lv.plats) || [];
    const spawn = lv.spawn ? lv.spawn.x : 60;
    const end = (lv.arenaStart || lv.width) - 340;
    for (const pl of segs) {
      if (!pl || pl.wall || pl.oneway) continue;
      if (pl.w < 200) continue;
      const lo = Math.max(pl.x + 70, spawn + 240);
      const hi = Math.min(pl.x + pl.w - 70, end);
      if (hi - lo < 140) continue;
      return { x: Math.round(lo + (hi - lo) * 0.45), y: pl.y };
    }
    return null;
  }

  function placeChest(g) {
    const lv = g.level;
    const spot = spotFor(lv);
    if (!spot) return false;
    chest = {
      x: spot.x, y: spot.y - 24,
      home: spot.x, poked: false,
      t: 0, lid: 0, lidT: 1.5, look: 0, seen: 0,
      hop: 0, alpha: 1, teeth: 0, shake: 0
    };
    stage = 'dormant';
    return true;
  }

  // ---------------------------------------------------------------- the vault
  function vaultLevel() {
    const groundY = 300;
    const width = 1120;
    const ground = { x: 0, y: groundY, w: width, h: 80, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 330, y: 238, w: 96, h: 14, oneway: true },
      { x: 600, y: 220, w: 90, h: 14, oneway: true },
      { x: 850, y: 238, w: 96, h: 14, oneway: true },
      { x: width + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 120; x < width; x += 200) deco.push({ x, type: 'arch', h: 100 + (x % 60), w: 30 });
    return {
      index: GAME.levelIndex,
      def: {
        name: 'The Vault',
        sky: ['#241505', '#090603'],
        far: '#2a1a08', mid: '#3a2509',
        stone: '#5a4420', stoneDark: '#2a1c0a', top: '#a8823a',
        accent: '#ffd76a'
      },
      width, arenaStart: 0, arenaW: width, groundY,
      plats, grounds: [ground], deco,
      spawn: { x: 70, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 70, y: groundY - 78 },
      gateOpen: false,
      boss: null
    };
  }

  function mimicDef(g) {
    const lv = 1 + (g.levelIndex || 0) * 0.05;
    return {
      name: 'The Mimic King', ai: 'mimic', color: '#ffb648',
      hp: Math.round(470 * lv), dmg: 14 + g.levelIndex,
      w: 88, h: 96, x: 780, y: 300 - 96
    };
  }

  function enterEvent(g) {
    if (inEvent || !g || !g.run || !g.player || !g.level) return false;
    if (window.__mimic && window.__mimic.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = vaultLevel();
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = createBoss(mimicDef(g), g.levelIndex);
    g.boss.mimic = true;
    g.boss.reveal = REVEAL_TIME;
    g.boss.attack = 'bite';
    g.boss.dodgeCool = 0;
    g.boss.rainT = 7;
    g.bossIntro = 0;
    g.bossDefeated = false;
    g.fogActive = false;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.5;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 10;
    g.mode = 'play';
    inEvent = true;
    stage = 'fight';
    deathT = 0;
    hoard = null;
    exitOpen = false;
    pull = null;
    bubble = null;
    bannerShown = false;
    banner('THE MIMIC KING', 'DEVOURER OF GREEDY SOULS', '#ffb648');
    say('boss');
    return true;
  }

  function leaveEvent(g, kind) {
    if (!inEvent) return false;
    const s = back;
    inEvent = false;
    back = null;
    stage = 'none';
    hoard = null;
    exitOpen = false;
    deathT = 0;
    pull = null;
    bubble = null;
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
      banner('THE VAULT LETS YOU GO', 'THE KING IS DEAD  ·  THE SMALL ONE FOLLOWS', '#ffd76a');
      say('level');
    }
    return true;
  }

  function backOut(g) {
    const s = back;
    inEvent = false;
    stage = 'none';
    back = null;
    hoard = null;
    deathT = 0;
    pull = null;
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
  function unlockPal() {
    if (hasPal()) return false;
    writeFlag(PAL_STORE, true);
    findT = 10;
    return true;
  }

  function trophy() {
    return {
      uid: 900004, kind: 'relic', rarity: 4, base: 'mimictooth',
      name: "THE KING'S TOOTH", effect: 'none', v: 0, mimic: true,
      desc: 'A golden tooth. It does nothing but shine.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'mimictooth', kind: 'relic', name: "The King's Tooth", source: 'THE MIMIC KING',
    desc: 'A golden tooth. It does nothing but shine.', make: trophy
  });

  function openHoard(g) {
    if (!hoard || hoard.opened || !g || !g.run) return false;
    hoard.opened = true;
    if (g.run.mimicHoard) return false;
    g.run.mimicHoard = true;
    const amount = randInt(STORE_GOLD[0], STORE_GOLD[1]) + g.levelIndex * 10;
    g.run.gold += amount;
    let owned = null;
    for (const it of g.run.inventory) if (it && it.mimic) owned = it;
    if (!owned) g.run.inventory.push(trophy());
    g.run.boons.hp += 15;
    refreshStats();
    g.player.hp = Math.min(g.player.maxHp, g.player.hp + 15);
    unlockPal();
    note('mimic-hoard');
    note('mimic-pal');
    spark(g, hoard.x, hoard.y - 12, 36, '#ffd76a', 220, 1.1);
    g.shake = 6;
    banner('THE KING LEFT IT ALL BEHIND', '+' + amount + ' GOLD  ·  THE KING\'S TOOTH  ·  +15 MAX HP', '#ffd76a');
    say('pickup');
    exitOpen = true;
    return true;
  }

  // ---------------------------------------------------------------- stalking
  function wake(g) {
    if (stage !== 'dormant' || !chest) return false;
    stage = 'stalk';
    stalkT = 0;
    lineT = 2.2;
    lineIx = 0;
    lidT = 0.6;
    g.run.mimicSeen = true;
    note('mimic-stalk');
    banner('A CHEST WITH NO OWNER', 'NO DUST ON THE LID  ·  NO TRACKS IN THE DIRT', '#c8a04a');
    say('chest');
    return true;
  }

  function sayLine() {
    if (lineIx >= LINES.length) return;
    bubble = { text: LINES[lineIx], t: 3.4 };
    lineIx++;
    say('miss');
  }

  function blinkTo(g, x) {
    blink = { t: 0, phase: 'out', toX: clamp(x, 40, g.level.width - 60) };
  }

  function poke(g) {
    if (stage !== 'stalk' || !chest) return false;
    chest.teeth = 0.28;
    chest.lid = 1;
    hop = 0.5;
    freeze = 0.6;
    spark(g, chest.x, chest.y - 16, 12, '#ffd76a', 130, 0.4);
    floatText(g, chest.x, chest.y - 34, '...', '#ffd76a', 8);
    say('hit');
    if (Math.random() < 0.6) blinkTo(g, g.player.x - g.player.face * 150);
    return true;
  }

  function stalkUpdate(g, dt) {
    const p = g.player;
    if (!chest || !p) return;
    chest.t += dt;
    if (hop > 0) hop -= dt;
    if (chest.teeth > 0) chest.teeth = Math.max(0, chest.teeth - dt * 0.8);
    // a sword that lands on it gets a reaction, never a full reveal
    if (p.state === 'attack' && !chest.poked && Math.abs((p.x + p.w / 2) - chest.x) < 80) {
      chest.poked = true;
      poke(g);
    } else if (p.state !== 'attack') {
      chest.poked = false;
    }
    lidT -= dt;
    if (lidT <= 0) {
      lidT = 4 + Math.random() * 5;
      chest.lid = chest.lid > 0.5 ? 0 : 1;
      if (chest.lid > 0.5) say('chest');
    }
    if (blink) {
      blink.t += dt;
      if (blink.phase === 'out' && blink.t >= 0.25) {
        blink.phase = 'in';
        blink.t = 0;
        chest.x = blink.toX;
      } else if (blink.phase === 'in' && blink.t >= 0.3) {
        blink = null;
      }
      chest.alpha = blink ? (blink.phase === 'out' ? 1 - blink.t / 0.25 : blink.t / 0.3) : 1;
      return;
    }
    chest.alpha = 1;

    const dx = (p.x + p.w / 2) - chest.x;
    const dist = Math.abs(dx);
    const facingIt = dist < 300 && dx * p.face > 0;
    if (freeze > 0) freeze -= dt;

    if (facingIt && dist < 280) {
      // it pretends to be furniture until he looks away
      chest.lid = chest.lid > 0.5 ? 0 : chest.lid;
      freeze = Math.max(freeze, 0.4);
    } else if (freeze <= 0) {
      const stop = 112;
      if (dist > stop + 14) {
        const spd = dist > 380 ? 150 : 52;
        chest.x += Math.sign(dx) * spd * dt;
      }
    }
    chest.x = clamp(chest.x, 30, (g.level.arenaStart || g.level.width) - 80);

    if (!blink && Math.random() < dt * 0.06 && dist > 120) {
      blinkTo(g, p.x - p.face * (170 + Math.random() * 90));
      say('chest');
    }

    const gy = groundUnder(g.level, chest.x);
    if (gy !== null && gy !== undefined) chest.y = gy - 24;

    // the knight talks to himself
    if (stalkT > 3 && lineT > 0) {
      lineT -= dt;
      if (lineT <= 0) {
        sayLine();
        lineT = 7 + Math.random() * 2;
      }
    }
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }

    stalkT += dt;
    const nearGate = p.x > (g.level.arenaStart || g.level.width) - 190;
    if (stalkT >= STALK_TIME || nearGate) {
      stage = 'reveal';
      revealT = 0;
      bubble = null;
      chest.lid = 1;
      chest.teeth = 1;
      g.shake = 7;
      banner('THE CHEST TURNS AROUND', 'IT HAS BEEN WAITING FOR YOU TO LOOK AWAY', '#ff8a3d');
      say('boss');
    }
  }

  // ---------------------------------------------------------------- the king
  function mimicAI(g, b, dt) {
    const lv = g.level;
    const p = g.player;
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    if (b.rainT > 0) b.rainT -= dt;

    if (b.reveal > 0) {
      b.reveal -= dt;
      b.vx = 0;
      if (b.reveal <= 0) {
        setBoss(b, 'idle');
        b.cool = 0.7;
        bannerShown = true;
        g.shake = 9;
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 40, '#ffd76a', 230, 1.2);
        say('boss');
      }
    } else if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      b.enraged = true;
      g.shake = 12;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 46, '#ffd76a', 260, 0.9);
      banner('TREASURE FRENZY', 'THE LID OPENS  ·  THE GOLD IS ALIVE  ·  HE IS FASTER NOW', '#ff4d3d');
      say('boss');
    } else if (!p || p.dead) {
      b.vx = 0;
    } else if (b.state === 'idle') {
      const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
      b.face = dx < 0 ? -1 : 1;
      const spd = b.enraged ? 88 : 58;
      b.vx = Math.abs(dx) > 120 ? b.face * spd : 0;
      b.cool -= dt;
      if (b.cool <= 0) pickAttack(b);
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t >= (b.dur || 0.5)) setBoss(b, 'act');
    } else if (b.state === 'act') {
      runAttack(g, b, dt);
    } else {
      b.vx = approach(b.vx, 0, 700 * dt);
      if (b.t > (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.34, 0.6) : rand(0.75, 1.2);
      }
    }

    // gold rain in the frenzy
    if (b.enraged && b.reveal <= 0 && !b.dead && b.state !== 'act' && b.rainT <= 0) {
      b.rainT = 7.5;
      for (let i = 0; i < 4; i++) {
        proj(g, {
          x: 120 + Math.random() * (lv.width - 220), y: -20 - i * 22,
          vx: 0, vy: 210, r: 5, dmg: b.dmg * 0.45, color: '#ffd76a',
          team: 'enemy', life: 4, kind: 'mimicrain', solid: false
        });
      }
      say('cast');
    }

    b.vy += GRAV * dt;
    moveEntity(b, dt, lv.plats);
    if (b.y > lv.groundY - b.h) { b.y = lv.groundY - b.h; b.vy = 0; }
    b.x = clamp(b.x, 60, lv.width - 100 - b.w);
  }

  function pickAttack(b) {
    const deck = ['bite', 'spit', 'slam', 'tongue'];
    let a = deck[Math.floor(Math.random() * deck.length)];
    let guard = 0;
    while (a === b.attack && guard++ < 6) a = deck[Math.floor(Math.random() * deck.length)];
    b.attack = a;
    b.jumped = false;
    b.tongueLen = 0;
    b.dur = b.enraged ? 0.36 : (a === 'bite' ? 0.55 : a === 'slam' ? 0.45 : 0.52);
    setBoss(b, 'tell');
    say('cast');
  }

  function spit(g, b) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const sx = b.x + b.w / 2 + b.face * 10;
    const sy = b.y + 44;
    const base = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
    const n = b.enraged ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const a = base + (k - (n - 1) / 2) * 0.13;
      proj(g, {
        x: sx, y: sy, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235,
        r: 4, dmg: b.dmg * 0.62, color: '#ffd76a', team: 'enemy',
        life: 3.2, solid: true, kind: 'mimiccoin'
      });
    }
    spark(g, sx, sy, 8, '#ffd76a', 90, 0.3);
    say('swing');
  }

  function mimicParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function slamHit(g, b) {
    const lv = g.level;
    const n = b.enraged ? 4 : 2;
    for (let k = 0; k < n; k++) {
      proj(g, {
        x: b.x + b.w / 2, y: lv.groundY - 12,
        vx: (k % 2 === 0 ? 1 : -1) * (190 + Math.floor(k / 2) * 60), vy: 0,
        r: 9, dmg: b.dmg * 0.8, color: '#ffb648', team: 'enemy',
        life: 1.5, kind: 'mimicshock', solid: false
      });
    }
    const hb = { x: b.x - 40, y: b.y + b.h - 30, w: b.w + 80, h: 40 };
    for (const p of mimicParty(g)) {
      if (p && overlap(hb, p)) damagePlayer(g, b.dmg * 1.05, b.x + b.w / 2, p);
    }
    g.shake = 10;
    spark(g, b.x + b.w / 2, b.y + b.h, 26, '#ffd76a', 200, 0.6);
    say('boss');
  }

  function tongueTip(b) {
    return b.x + b.w / 2 + b.face * (b.tongueLen || 0);
  }

  function runAttack(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const t = b.t;
    if (b.attack === 'bite') {
      if (t > 0.04 && t < 0.3) b.vx = b.face * (b.enraged ? 560 : 460);
      else b.vx = approach(b.vx, 0, 900 * dt);
      const mouth = {
        x: b.face > 0 ? b.x + 6 : b.x - 52,
        y: b.y + 28, w: b.w + 46, h: 58
      };
      if (!b.did && t > 0.05 && overlap(mouth, p)) {
        b.did = true;
        damagePlayer(g, b.dmg * 1.15, b.x + b.w / 2, p);
        spark(g, p.x + 6, p.y + 10, 12, '#ff5c4d', 150, 0.4);
      }
      if (t > 0.62) setBoss(b, 'rec'), b.dur = b.enraged ? 0.3 : 0.5;
      return;
    }
    if (b.attack === 'spit') {
      b.vx = 0;
      const marks = b.enraged ? [0.08, 0.24, 0.4, 0.56] : [0.1, 0.32, 0.54];
      while (b.fired < marks.length && t >= marks[b.fired]) { spit(g, b); b.fired++; }
      if (t > 0.9) { setBoss(b, 'rec'); b.dur = 0.55; }
      return;
    }
    if (b.attack === 'slam') {
      if (!b.jumped) {
        b.jumped = true;
        b.vy = -560;
        b.vx = clamp(((p.x + p.w / 2) - (b.x + b.w / 2)) * 1.2, -240, 240);
        b.slamX = p.x + p.w / 2;
      }
      if (!b.did && b.onGround && t > 0.42) {
        b.did = true;
        b.vx = 0;
        slamHit(g, b);
      }
      if (t > 1.2) { b.jumped = false; setBoss(b, 'rec'); b.dur = 0.7; }
      return;
    }
    // tongue grab
    b.vx = 0;
    if (t < 0.1) b.tongueLen = 0;
    else if (t < 0.42) b.tongueLen = 320 * clamp((t - 0.1) / 0.28, 0, 1);
    else b.tongueLen = 320 * clamp(1 - (t - 0.42) / 0.22, 0, 1);

    if (!b.did && t > 0.14 && t < 0.44) {
      const tip = tongueTip(b);
      const box = {
        x: Math.min(b.x + b.w / 2, tip), y: b.y + 46,
        w: Math.abs(tip - (b.x + b.w / 2)), h: Math.max(16, g.level.groundY - (b.y + 46))
      };
      let hooked = null;
      for (const q of mimicParty(g)) {
        if (!q || q.dead) continue;
        if (overlap(box, q)) { hooked = q; break; }
      }
      if (hooked) {
        b.did = true;
        damagePlayer(g, b.dmg * 0.55, b.x + b.w / 2, hooked);
        pull = { t: 0.4, x: b.x + b.w / 2 - b.face * 52 };
        floatText(g, hooked.x + 6, hooked.y - 10, 'GRABBED', '#ff8a3d', 8);
        say('hit');
      }
    }
    if (t > 0.78) { setBoss(b, 'rec'); b.dur = 0.5; b.tongueLen = 0; }
  }

  // ---------------------------------------------------------------- companion
  function companionUpdate(g, dt) {
    if (!hasPal() || inEvent || !g || g.mode !== 'play' || !g.player || !g.level) { pal = null; return; }
    const p = g.player;
    const side = p.face > 0 ? 1 : -1;            // in front, so it never blocks a back-step
    const tx = p.x + side * 24 - 9;
    const ty = p.y + 12;
    if (!pal) pal = { x: tx, y: ty, face: p.face, t: 0, hop: 0, quip: null };
    pal.t += dt;
    pal.face = p.face;
    pal.x = lerp(pal.x, tx, 1 - Math.pow(0.004, dt));
    pal.y = lerp(pal.y, ty, 1 - Math.pow(0.004, dt));
    pal.hop = Math.max(0, pal.hop - dt);
    if (pal.hop <= 0 && Math.random() < dt * 0.7) pal.hop = 0.3;

    // it digs up a little money, never during a fight
    const fighting = !!(g.boss && !g.boss.dead) || g.enemies.some(e => e && !e.dead && Math.abs(e.x - p.x) < 220);
    findT -= dt;
    if (findT <= 0 && !fighting && !p.dead) {
      findT = 22 + Math.random() * 8;
      const amount = randInt(2, 7) + Math.floor((g.levelIndex || 0) / 3);
      g.run.gold += amount;
      floatText(g, pal.x + 6, pal.y - 8, '+' + amount + 'g', '#ffd76a', 7);
      spark(g, pal.x + 6, pal.y, 7, '#ffd76a', 70, 0.35);
      pal.hop = 0.35;
      pal.quip = { text: 'SHINY!', t: 1.2 };
      say('pickup');
      if (palItemLevel !== g.levelIndex && Math.random() < 0.05) {
        palItemLevel = g.levelIndex;
        const it = makeItem('relic', g.levelIndex, 0.6);
        g.run.inventory.push(it);
        banner('THE SMALL ONE FOUND SOMETHING', it.name.toUpperCase() + '  ·  ' + itemDesc(it), '#ffd76a');
        note('mimic-find');
      }
    }
    if (pal.quip) { pal.quip.t -= dt; if (pal.quip.t <= 0) pal.quip = null; }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.mimic) { if (!b.dead) mimicAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.mimic && (b.reveal > 0 || b.dead)) return;
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.mimic) {
      if (b.dead) return;
      b.dead = true;
      b.hp = 0;
      deathT = DEATH_TIME;
      stage = 'dying';
      g.shake = 14;
      g.bossDefeated = false;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#ffd76a', 280, 1.5);
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 24, '#ffffff', 190, 1.0);
      say('bossdie');
      unlockPal();
      if (g.run) g.run.mimic = 'won';
      note('mimic-king');
      note('mimic-pal');
      banner('THE MIMIC KING FALLS', 'THE TEETH GO LAST  ·  SOMETHING IS LEFT IN THE DUST', '#ffd76a');
      return;
    }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inEvent) {
      backOut(game);
      if (game.run) game.run.mimic = 'failed';
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (GAME && GAME.run && GAME.run.mimic === 'chest' &&
        typeof GAME.run.mimicLevel === 'number' && i > GAME.run.mimicLevel) {
      GAME.run.mimic = 'missed';
    }
    inEvent = false;
    stage = 'none';
    back = null;
    chest = null;
    hoard = null;
    bubble = null;
    blink = null;
    revealT = 0;
    stalkT = 0;
    deathT = 0;
    exitOpen = false;
    pull = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level) return;
    if (!mainLevel(i)) return;
    if (g.run.mimic === undefined) {
      const hit = Math.random() < ngChance(CHANCE);
      g.run.mimic = hit ? 'chest' : 'none';
      if (hit) {
        const total = typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13;
        g.run.mimicLevel = 1 + Math.floor(Math.random() * Math.max(1, total - 2));
      }
    }
    if (g.run.mimic === 'chest' && g.run.mimicLevel === i) placeChest(g);
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    inEvent = false;
    stage = 'none';
    back = null;
    chest = null;
    hoard = null;
    bubble = null;
    blink = null;
    revealT = 0;
    stalkT = 0;
    deathT = 0;
    pull = null;
    pal = null;
    baseStartNewGame();
  };

  const baseUpdate = update;
  update = function (dt) {
    const pre = GAME;
    if (pre && pre.mode === 'play' && pre.player && pre.level) {
      if (stage === 'dormant' && chest) {
        const d = Math.abs((pre.player.x + pre.player.w / 2) - chest.x);
        if (d < 290) wake(pre);
      }
      if (inEvent && hoard && !hoard.opened && K.interact()) {
        const p = pre.player;
        if (Math.abs((p.x + p.w / 2) - hoard.x) < 46 && Math.abs((p.y + p.h / 2) - (hoard.y - 10)) < 60) {
          openHoard(pre);
        }
      }
    }
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player || !g.level) return;

    companionUpdate(g, dt);
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    if (hop > 0) hop -= dt;

    if (stage === 'stalk' && !inEvent && g.mode === 'play') stalkUpdate(g, dt);

    if (stage === 'reveal' && g.mode === 'play') {
      revealT += dt;
      if (chest) { chest.shake = 3; chest.lid = 1; }
      g.shake = Math.max(g.shake, 4);
      if (Math.random() < dt * 8 && chest) {
        spark(g, chest.x + (Math.random() - 0.5) * 20, chest.y - 18, 4, '#ffd76a', 110, 0.35);
      }
      if (revealT >= 1.1) enterEvent(g);
      return;
    }

    if (!inEvent) return;
    if (g.mode !== 'play') return;

    if (pull) {
      pull.t -= dt;
      g.player.x = lerp(g.player.x, pull.x, 1 - Math.pow(0.02, dt));
      if (pull.t <= 0) pull = null;
    }

    if (stage === 'dying') {
      deathT -= dt;
      if (deathT <= 0) {
        const b = g.boss;
        hoard = { x: b ? b.x + b.w / 2 : 560, y: g.level.groundY, opened: false, t: 0 };
        stage = 'chest';
        banner('THE KING IS A CHEST AGAIN', 'PRESS E TO TAKE WHAT IT TOOK', '#ffd76a');
        say('chest');
      }
      return;
    }

    if (stage === 'chest') {
      if (hoard) hoard.t += dt;
      if (exitOpen && g.player.x > g.level.width - 90) leaveEvent(g, 'won');
    }
  };

  // ---------------------------------------------------------------- art
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  // a chest in local space, 26 wide and 24 tall, top-left at (0, 0)
  function chestArt(lid, teeth, calm) {
    const gold = '#e8bd63';
    rect(1, 10, 24, 13, '#5b3a1f');
    rect(1, 10, 24, 2, '#7d5228');
    rect(0, 21, 26, 3, '#3a2412');
    for (const bx of [5, 18]) { rect(bx, 9, 3, 15, '#6d7482'); rect(bx, 9, 3, 1, '#a8b2c2'); }
    rect(0, 16, 26, 2, gold);
    rect(11, 14, 5, 6, gold);
    rect(13, 16, 1, 2, '#3a2a12');
    // lid: it lifts at the back
    const ly = 2 - Math.round(lid * 5);
    rect(0, ly, 26, 8, '#7d5228');
    rect(0, ly, 26, 2, '#a5753c');
    rect(0, ly + 7, 26, 2, '#4a2f18');
    if (lid > 0.2) {
      rect(2, 8, 22, 3, '#150d07');
      if (teeth > 0) {
        for (let i = 0; i < 6; i++) {
          rect(3 + i * 4, 8, 2, 3, '#f4ecd8');
          rect(4 + i * 4, 11, 2, 2, '#f4ecd8');
        }
      }
      if (teeth > 0.2) rect(12, 10, 3, 2, '#ff5c4d');
    }
    if (calm && teeth <= 0) {
      // a single glint deep in the seam
      rect(12, 10, 2, 1, 'rgba(255,215,106,0.9)');
    }
  }

  function kingArt(b) {
    const hurt = b.hurt > 0;
    const wood = hurt ? '#ffffff' : '#6a4322';
    const woodD = hurt ? '#f0f0f0' : '#3f2712';
    const trim = hurt ? '#ffffff' : '#c9971f';
    const iron = hurt ? '#ffffff' : '#6d7482';
    const bone = hurt ? '#ffffff' : '#f4ecd8';
    const flesh = hurt ? '#ffffff' : '#c8515a';
    const w = b.w, h = b.h;
    const tell = b.state === 'tell';
    const act = b.state === 'act';
    const atk = b.attack;
    let open = b.enraged ? 0.55 : 0.12;
    if (b.reveal > 0) open = 1;
    else if (atk === 'bite' && (tell || act)) open = 1;
    else if (atk === 'spit' && (tell || act)) open = 0.75;
    else if (atk === 'tongue' && (tell || act)) open = 0.9;
    const lift = Math.round(open * 22);

    // feet and shadow
    ctx.globalAlpha = 0.3;
    rect(w / 2 - 34, h - 3, 68, 3, '#000000');
    ctx.globalAlpha = 1;
    rect(14, h - 14, 18, 14, woodD);
    rect(56, h - 14, 18, 14, woodD);
    rect(10, h - 5, 24, 5, '#2a1a0c');
    rect(54, h - 5, 24, 5, '#2a1a0c');

    // body
    rect(4, 40, w - 8, h - 54, wood);
    rect(4, 40, w - 8, 4, hurt ? '#ffffff' : '#8a5a2a');
    rect(4, h - 18, w - 8, 4, woodD);
    for (const bx of [18, 40, 62]) { rect(bx, 40, 4, h - 58, iron); rect(bx, 40, 4, 1, '#a8b2c2'); }
    rect(4, 62, w - 8, 4, trim);
    rect(36, 54, 16, 14, trim);
    rect(41, 58, 6, 8, '#3a2a12');

    // the mouth, behind the lid
    rect(10, 34 - lift, w - 20, 26 + lift, '#150d07');
    if (b.enraged) {
      // the golden hoard inside
      rect(12, 40, w - 24, 18, 'rgba(255,215,106,0.35)');
      for (let i = 0; i < 9; i++) {
        const gx = 14 + (i * 37) % (w - 30);
        const gy = 42 + (i * 13) % 12;
        rect(gx, gy, 3, 2, '#ffd76a');
      }
    }
    // gums and two rows of teeth
    rect(10, 34 - lift, w - 20, 4, '#7d2a30');
    for (let i = 0; i < 7; i++) {
      const tx = 14 + i * 10;
      rect(tx, 38 - lift, 5, 7, bone);
      rect(tx + 1, 45 - lift, 3, 4, bone);
      if (open > 0.4) rect(tx + 1, 48, 3, 8, bone);
    }
    if (open > 0.3) {
      ctx.globalAlpha = 0.6;
      rect(12, 40, w - 24, 2, '#c8515a');
      ctx.globalAlpha = 1;
      if (atk !== 'tongue') rect(w / 2 - 11, 52, 22, 7, flesh);
    }
    // tongue
    if (atk === 'tongue' && (tell || act)) {
      const tip = b.face > 0 ? w / 2 + (b.tongueLen || 0) : w / 2 - (b.tongueLen || 0);
      const sx = b.face > 0 ? w / 2 : w - 4;
      const ex = b.face > 0 ? tip : tip + w;
      const x0 = Math.min(sx, ex);
      const len = Math.abs(ex - sx) + 6;
      rect(x0, 58, len, 10, flesh);
      rect(x0, 58, len, 2, '#e88a92');
      rect(b.face > 0 ? tip : tip - 8, 54, 10, 16, '#e88a92');
    }
    // lid, raised at the back
    const ly = 14 - lift;
    rect(2, ly, w - 4, 22, wood);
    rect(2, ly, w - 4, 3, hurt ? '#ffffff' : '#8a5a2a');
    rect(2, ly + 19, w - 4, 3, woodD);
    rect(6, ly + 2, w - 12, 2, trim);
    for (const bx of [20, 44, 66]) rect(bx, ly, 4, 22, iron);
    // eyes on the lid
    const eye = b.enraged ? '#ff3b2b' : '#ffd76a';
    rect(24, ly + 8, 8, 5, '#120b06');
    rect(50, ly + 8, 8, 5, '#120b06');
    rect(26, ly + 9, 4, 3, eye);
    rect(52, ly + 9, 4, 3, eye);
    if (b.enraged) { rect(26, ly + 9, 4, 1, '#fff2c0'); rect(52, ly + 9, 4, 1, '#fff2c0'); }

    // claws
    const claw = act && (atk === 'bite' || atk === 'slam') ? 8 : 0;
    for (const s of [-1, 1]) {
      const cx = s > 0 ? w + 2 : -16;
      for (let i = 0; i < 4; i++) {
        rect(cx, 48 + i * 8 + claw, 14, 4, bone);
        rect(cx + (s > 0 ? 11 : 0), 50 + i * 8 + claw, 5, 3, '#c8bca4');
      }
      rect(s > 0 ? w - 2 : -2, 46, 6, 32, woodD);
    }

    // the crown: it is a king, after all
    if (b.reveal <= 0 || b.reveal < REVEAL_TIME * 0.5) {
      const cy = ly - 7;
      rect(w / 2 - 17, cy + 4, 34, 4, trim);
      for (let i = 0; i < 3; i++) {
        const sx = w / 2 - 15 + i * 12;
        rect(sx, cy - 4, 5, 9, '#ffe9a8');
        rect(sx + 1, cy - 8, 3, 5, '#ffd76a');
        rect(sx + 2, cy + 1, 1, 1, '#c8281c');
      }
    }

    if (tell) {
      ctx.globalAlpha = 0.3 + 0.25 * Math.sin(b.t * 24);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      text(LABEL[atk] || '', w / 2, -14, 8, '#ffd76a', 'center');
    }
    if (b.reveal > 0) {
      ctx.globalAlpha = 0.2 * (1 - b.reveal / REVEAL_TIME);
      rect(-20, -20, w + 40, h + 40, '#ffe9a8');
      ctx.globalAlpha = 1;
    }
  }

  function drawKing(g, b) {
    let s = 1;
    if (b.reveal > 0) s = 0.35 + 0.65 * (1 - b.reveal / REVEAL_TIME);
    if (deathT > 0) s = Math.max(0.55, 0.55 + 0.45 * (deathT / DEATH_TIME));
    const cx = b.x + b.w / 2 + (deathT > 0 ? (Math.random() - 0.5) * 4 : 0);
    const cy = b.y + b.h;
    hvShadowBlob(cx, cy, b.w * 0.6, 4, 0.4);
    if (b.enraged) hvGlow(cx, b.y + b.h / 2, b.w * 1.7, '#ffb648', 0.2);
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(s, s);
    ctx.translate(-Math.round(cx), -Math.round(cy));
    ctx.translate(Math.round(b.x), Math.round(b.y));
    kingArt(b);
    ctx.restore();
  }

  function drawStalk(g) {
    if (!chest) return;
    const sx = chest.x;
    if (sx < g.cam.x - 60 || sx > g.cam.x + W + 60) return;
    const shake = stage === 'reveal' ? (Math.random() - 0.5) * 6 : 0;
    const jump = hop > 0 ? -Math.round(Math.sin((0.5 - hop) / 0.5 * Math.PI) * 5) : 0;
    ctx.save();
    ctx.globalAlpha = chest.alpha;
    ctx.translate(Math.round(sx + shake), Math.round(chest.y + jump));
    hvShadowBlob(0, 1, 13, 2, 0.22);
    chestArt(chest.lid, chest.teeth, stage === 'stalk');
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawPal(g) {
    if (!pal || inEvent || !g.player) return;
    const x = Math.round(pal.x), y = Math.round(pal.y);
    const jump = pal.hop > 0 ? -Math.round(Math.sin((0.3 - pal.hop) / 0.3 * Math.PI) * 4) : 0;
    ctx.save();
    ctx.translate(x, y + jump);
    ctx.scale(0.55, 0.55);
    chestArt(0.35, 0.6, false);
    ctx.restore();
    if (pal.quip) text(pal.quip.text, x + 7, y - 12, 6, '#ffd76a', 'center');
  }

  function drawVault(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#221405');
    grd.addColorStop(0.6, '#3a2509');
    grd.addColorStop(1, '#090603');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.1;
    for (let i = 0; i < 7; i++) {
      const x = 40 + i * 96;
      rect(x, 60, 30, 240, '#0d0803');
      rect(x - 6, 54, 42, 8, '#5a4420');
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 24; i++) {
      const x = ((i * 173) % (W + 40)) - 20;
      const y = 230 + ((i * 37) % 70);
      rect(x, y, 4, 3, '#8a6a1e');
      rect(x + 6, y + 4, 4, 3, '#ffd76a');
    }
    // the way out
    if (exitOpen) {
      const x = g.level.width - 70 - g.cam.x;
      hvGlow(x, 270, 60, '#ffd76a', 0.25);
      rect(x - 18, 240, 36, 60, 'rgba(255,215,106,0.18)');
      rect(x - 18, 240, 36, 3, '#ffd76a');
      text('WALK RIGHT TO LEAVE', x + 4, 226, 6, '#ffe9a8', 'center');
    }
  }

  // ---------------------------------------------------------------- drawing hooks
  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!inEvent) { baseDrawBackground(g); return; }
    drawVault(g);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.mimic) {
      if (b.dead && deathT <= 0) return;
      drawKing(g, b);
      return;
    }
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
      if (pr.kind === 'mimiccoin') {
        const a = (pr.t || 0) * 9;
        ctx.save();
        ctx.globalAlpha = 0.35;
        rect(Math.round(pr.x - 6), Math.round(pr.y - 6), 12, 12, '#ffd76a');
        ctx.restore();
        rect(Math.round(pr.x - 3), Math.round(pr.y - 3 + Math.sin(a) * 1), 6, 6, '#ffd76a');
        rect(Math.round(pr.x - 1), Math.round(pr.y - 1), 2, 2, '#fff4cc');
      } else if (pr.kind === 'mimicshock') {
        const f = 1 - (pr.life || 0) / 1.5;
        ctx.globalAlpha = 0.7 - f * 0.4;
        rect(Math.round(pr.x - 8), Math.round(pr.y - 6), 16, 10, '#ffb648');
        rect(Math.round(pr.x - 4), Math.round(pr.y - 10), 8, 6, '#ffd76a');
        ctx.globalAlpha = 1;
      } else if (pr.kind === 'mimicrain') {
        rect(Math.round(pr.x - 3), Math.round(pr.y - 3), 6, 6, '#ffd76a');
        rect(Math.round(pr.x - 1), Math.round(pr.y - 1), 2, 2, '#fff4cc');
      }
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level) return;

    if (!inEvent && stage !== 'none' && g.mode === 'play') {
      withCam(g, () => drawStalk(g));
      if (bubble && bubble.t > 0 && g.player) {
        const w = Math.max(96, textWidth(bubble.text, 6) + 14);
        const x = g.player.x + 6 - g.cam.x;
        const y = g.player.y - 30;
        rect(x - w / 2, y - 12, w, 16, 'rgba(9,11,17,0.9)');
        rect(x - w / 2, y - 12, 2, 16, '#ffd76a');
        text(bubble.text, x, y - 8, 6, '#ffe9a8', 'center');
      }
    }

    if (!inEvent) return;
    if (g.mode !== 'play') return;

    if (stage === 'reveal') {
      text('THE CHEST IS OPENING', W / 2, 60, 9, '#ffd76a', 'center');
    }

    if (hoard) {
      withCam(g, () => {
        ctx.save();
        ctx.translate(Math.round(hoard.x), Math.round(hoard.y));
        if (!hoard.opened) {
          hvGlow(0, -10, 60, '#ffd76a', 0.28);
          ctx.translate(0, -24);
          chestArt(0.55, 0.8, false);
        } else {
          ctx.translate(0, -24);
          chestArt(1, 0, false);
        }
        ctx.restore();
      });
      const p = g.player;
      if (p && !hoard.opened && Math.abs((p.x + p.w / 2) - hoard.x) < 70) {
        const sx = hoard.x - g.cam.x;
        text(TOUCH_UI ? 'OPEN THE HOARD' : 'E  OPEN THE HOARD', sx, hoard.y - 62, 7, '#ffe9a8', 'center');
      }
      if (exitOpen && p && p.x > g.level.width - 150) {
        text('THE WAY OUT IS OPEN', W / 2, H - 40, 7, '#ffd76a', 'center');
      }
    }
  };

  // ---------------------------------------------------------------- test hooks
  window.__mimic = {
    chance: CHANCE,
    force: false,
    get active() { return inEvent; },
    get stage() { return stage; },
    get seen() { return !!(GAME && GAME.run && GAME.run.mimicSeen); },
    get king() { return !!(GAME && GAME.run && GAME.run.mimic === 'won'); },
    get pal() { return hasPal(); },
    get hoard() { return !!(GAME && GAME.run && GAME.run.mimicHoard); },
    get chest() { return chest ? { x: chest.x, y: chest.y, lid: chest.lid, alpha: chest.alpha } : null; },
    get bubble() { return bubble ? bubble.text : null; },
    get bossHp() { return GAME && GAME.boss && GAME.boss.mimic ? GAME.boss.hp : -1; },
    get phase() { return GAME && GAME.boss && GAME.boss.mimic ? GAME.boss.phase : 0; },
    get exit() { return exitOpen; },
    get found() { return palItemLevel; },
    place() {
      const g = GAME;
      if (!g || !g.run) return false;
      g.run.mimic = 'chest';
      g.run.mimicLevel = g.levelIndex;
      return placeChest(g);
    },
    wake() { return wake(GAME); },
    tick(n, dt) { for (let i = 0; i < (n || 1); i++) update(dt || 1 / 60); },
    poke() { return poke(GAME); },
    blink() { blinkTo(GAME, GAME.player.x - GAME.player.face * 180); return true; },
    reveal() {
      const g = GAME;
      if (!g) return false;
      stage = 'reveal';
      revealT = 1.1;
      return true;
    },
    fight() { return enterEvent(GAME); },
    quick() {
      const g = GAME;
      if (!g || !g.boss) return false;
      g.boss.reveal = 0;
      g.player.iframes = 0;
      setBoss(g.boss, 'idle');
      return true;
    },
    attack(name) {
      const g = GAME;
      if (!g || !g.boss || !g.boss.mimic) return false;
      g.boss.attack = name;
      g.boss.dur = 0.02;
      g.boss.reveal = 0;
      setBoss(g.boss, 'tell');
      return true;
    },
    hurt(n) {
      const g = GAME;
      if (!g || !g.boss || !g.boss.mimic) return false;
      damageBoss(g, g.boss, n || 100, g.boss.x, false);
      return true;
    },
    open() { return openHoard(GAME); },
    leave() { return leaveEvent(GAME, 'won'); },
    unlockPal() { return unlockPal(); },
    findNow() { findT = 0; return true; },
    resetPal() { writeFlag(PAL_STORE, false); pal = null; },
    clear() {
      if (GAME && GAME.run) { GAME.run.mimic = 'none'; GAME.run.mimicSeen = false; GAME.run.mimicHoard = false; }
      chest = null;
    }
  };
})();
