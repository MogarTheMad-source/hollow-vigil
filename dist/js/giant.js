/* Hollow Vigil: The Sleeping Giant.
   A rare secret: once a run, there is a one in a hundred chance that a level
   carries an odd mountain. It breathes. Birds sit on it. Small stones fall off
   it. Touch it and the mountain stands up.

   The mound is a landmark in the real level, not a separate world. The fight
   happens where it was found, and when the giant falls the level goes on as
   before. Nothing here touches the thirteen campaign levels or their bosses. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof createBoss !== 'function' || typeof updateBoss !== 'function') return;

  const CHANCE = 0.01;          // one run in a hundred
  const WAKE_TIME = 3.0;        // the mountain stands up
  const DEATH_TIME = 3.2;       // the giant comes apart
  const FURY_AT = 0.5;

  const LINES = [
    "THAT'S AN AWFULLY STRANGE MOUNTAIN.",
    'WAIT. MOUNTAINS DON\'T BREATHE.',
    'WELL, THIS IS PROBABLY A TERRIBLE IDEA.'
  ];

  const LABEL = {
    fist: 'MOUNTAIN FIST', stomp: 'EARTHQUAKE STOMP',
    rocks: 'ROCKFALL', sweep: 'GIANT SWEEP'
  };

  const ARMOR = [
    { base: 'gianthelm', name: "GIANT'S HELM", armor: 9, spd: 1.00, mana: 0, part: 'HELMET' },
    { base: 'giantplate', name: "GIANT'S CUIRASS", armor: 16, spd: 0.94, mana: 0, part: 'CHEST' },
    { base: 'giantfist', name: "GIANT'S GAUNTLETS", armor: 7, spd: 1.03, mana: 0, part: 'GAUNTLETS' },
    { base: 'giantlegs', name: "GIANT'S GREAVES", armor: 10, spd: 1.02, mana: 0, part: 'LEGS' }
  ];

  let stage = 'none';          // none | dormant | wake | fight | dying | remains
  let mound = null;            // { x, y, t }
  let bubble = null;           // { text, t }
  let wakeT = 0;
  let deathT = 0;
  let linesShown = 0;
  let lineCool = 1.2;
  let birds = false;
  let pebbles = [];
  let pebbleT = 3;
  let rumbleT = 4;
  let remains = null;          // { x, y, t }
  let sweep = null;            // { x, hit }
  let fist = null;             // { x, t }
  let stompT = 0;
  let rockMarks = [];
  let shocks = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.8, color: c || '#c8d0a0' };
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
  function spotFor(lv) {
    const segs = (lv.grounds && lv.grounds.length ? lv.grounds : lv.plats) || [];
    const spawn = lv.spawn ? lv.spawn.x : 60;
    const end = (lv.arenaStart || lv.width) - 300;
    for (const pl of segs) {
      if (!pl || pl.wall || pl.oneway) continue;
      if (pl.w < 260) continue;
      const lo = Math.max(pl.x + 110, spawn + 260);
      const hi = Math.min(pl.x + pl.w - 110, end);
      if (hi - lo < 60) continue;
      return { x: Math.round(hi - Math.min(130, (hi - lo) * 0.35)), y: pl.y };
    }
    return null;
  }

  function placeMound(g) {
    const spot = spotFor(g.level);
    if (!spot) return false;
    mound = { x: spot.x, y: spot.y, t: 0 };
    stage = 'dormant';
    linesShown = 0;
    bubble = null;
    lineCool = 2;
    birds = false;
    pebbles = [];
    pebbleT = 2.4;
    rumbleT = 4;
    return true;
  }

  // ---------------------------------------------------------------- the boss
  function giantDef(g) {
    const lv = 1 + (g.levelIndex || 0) * 0.06;
    return {
      name: 'The Ancient Giant', ai: 'giant', color: '#9aa87e',
      hp: Math.round(760 * lv), dmg: 17 + g.levelIndex,
      w: 180, h: 250, x: (mound ? mound.x : 500) - 90, y: (mound ? mound.y : 300) - 250
    };
  }

  function disturb(g) {
    if (stage !== 'dormant' || !mound || !g || !g.run) return false;
    if (g.boss && !g.boss.dead) return false;
    stage = 'wake';
    wakeT = WAKE_TIME;
    g.run.giant = 'awake';
    g.run.giantSeen = true;
    const d = giantDef(g);
    g.boss = createBoss(d, g.levelIndex);
    g.boss.giant = true;
    g.boss.wake = WAKE_TIME;
    g.boss.phase = 1;
    g.boss.state = 'intro';
    g.bossIntro = 0;
    g.fogActive = false;
    g.shake = 12;
    // the small things run from the mountain
    g.enemies = [];
    g.projectiles = [];
    mound = null;
    bubble = null;
    banner('THE MOUNTAIN IS BREATHING', 'IT HAS BEEN AWAKE FOR A LONG TIME', '#c8d0a0');
    note('giant-seen');
    note('giant-wake');
    say('boss');
    return true;
  }

  function giantParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function giantAI(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const lv = g.level;
    if (b.wake > 0) {
      b.wake -= dt;
      b.vx = 0;
      if (b.wake <= 0) {
        setBoss(b, 'idle');
        b.cool = 0.7;
        banner('THE ANCIENT GIANT', 'THE MOUNTAIN THAT WALKS', '#c8d0a0');
        g.shake = 10;
        say('boss');
      }
      return;
    }
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;

    if (b.phase === 1 && b.hp <= b.maxHp * FURY_AT) {
      b.phase = 2;
      b.enraged = true;
      g.shake = 13;
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 50, '#d8e0b0', 260, 1.0);
      banner('ANCIENT FURY', 'THE MOUNTAIN IS ANGRY NOW', '#ff8a3d');
      say('boss');
    }

    if (!p || p.dead) { b.vx = 0; return; }
    const fast = b.phase === 2;

    if (b.state === 'idle') {
      b.vx = 0;
      b.cool -= dt;
      if (b.cool <= 0) pickAttack(b);
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t >= (b.dur || 0.6)) setBoss(b, 'act');
    } else if (b.state === 'act') {
      runAttack(g, b, fast);
    } else if (b.state === 'rec') {
      if (b.t > (b.dur || 0.6)) {
        setBoss(b, 'idle');
        b.cool = fast ? rand(0.45, 0.8) : rand(0.95, 1.5);
      }
    }

    // the arena reacts to him
    if (fast && !b.dead && b.state !== 'act' && Math.random() < dt * 0.5) {
      spark(g, b.x + rand(10, b.w - 10), b.y + rand(20, b.h - 30), 2, '#b8a888', 40, 0.4);
    }
  }

  function targetX(b) {
    const p = GAME && GAME.player;
    return p ? p.x + p.w / 2 : b.x - 200;
  }

  function pickAttack(b) {
    const deck = ['fist', 'stomp', 'rocks', 'sweep'];
    let a = deck[Math.floor(Math.random() * deck.length)];
    let guard = 0;
    while (a === b.attack && guard++ < 6) a = deck[Math.floor(Math.random() * deck.length)];
    b.attack = a;
    b.dur = b.enraged ? 0.4 : (a === 'fist' ? 0.62 : a === 'sweep' ? 0.58 : 0.55);
    b.did = false;
    b.fired = 0;
    fist = a === 'fist' ? { x: clamp(targetX(b), b.x - 260, b.x + 100), t: 0 } : null;
    setBoss(b, 'tell');
    say('cast');
  }

  function rockShot(g, b, fast) {
    const p = g.player;
    const sx = b.x + 24, sy = b.y + 70;
    const tx = p.x + p.w / 2 + rand(-20, 20);
    const dx = tx - sx;
    const t = clamp(Math.abs(dx) / 260, 0.6, 1.4);
    proj(g, {
      x: sx, y: sy, vx: dx / t, vy: -240 - Math.random() * 40,
      r: 8, dmg: b.dmg * 0.72, color: '#9a8f7a', team: 'enemy',
      life: 4, solid: false, kind: 'giantrock', grav: 520
    });
    say('throw');
  }

  function fistImpact(g, b, x, fast) {
    const lv = g.level;
    g.shake = 11;
    spark(g, x, lv.groundY - 6, 26, '#b8a888', 190, 0.6);
    const hit = { x: x - 34, y: lv.groundY - 78, w: 68, h: 78 };
    for (const q of giantParty(g)) {
      if (q && !q.dead && overlap(hit, q)) damagePlayer(g, b.dmg * 1.15, x, q);
    }
    const n = fast ? 4 : 3;
    shocks += n;
    for (let k = 0; k < n; k++) {
      proj(g, {
        x: x, y: lv.groundY - 10, vx: (k % 2 === 0 ? 1 : -1) * (150 + Math.floor(k / 2) * 70),
        vy: 0, r: 9, dmg: b.dmg * 0.72, color: '#b8a888', team: 'enemy',
        life: 1.5, kind: 'giantshock', solid: false
      });
    }
    say('boss');
  }

  function stompImpact(g, b, fast) {
    const lv = g.level;
    g.shake = 13;
    spark(g, b.x + b.w / 2, lv.groundY - 4, 34, '#b8a888', 210, 0.8);
    for (const p of giantParty(g)) {
      if (!p || p.dead || !p.onGround) continue;
      const near = Math.abs((p.x + p.w / 2) - (b.x + b.w / 2)) < 260;
      if (near) damagePlayer(g, b.dmg * 1.0, b.x + b.w / 2, p);
    }
    const n = fast ? 6 : 4;
    shocks += n;
    for (let k = 0; k < n; k++) {
      proj(g, {
        x: b.x + b.w / 2, y: lv.groundY - 10,
        vx: (k % 2 === 0 ? 1 : -1) * (95 + Math.floor(k / 2) * 50), vy: 0,
        r: 9, dmg: b.dmg * 0.62, color: '#b8a888', team: 'enemy',
        life: 1.8, kind: 'giantshock', solid: false
      });
    }
    say('boss');
  }

  function sweepHit(g, b) {
    if (!sweep || sweep.hit) return;
    for (const p of giantParty(g)) {
      if (!p || p.dead || !overlap(sweep, p)) continue;
      damagePlayer(g, b.dmg * 0.9, b.x, p);
      spark(g, p.x + 6, p.y + 10, 10, '#b8a888', 140, 0.4);
    }
    sweep.hit = true;
  }

  function runAttack(g, b, fast) {
    const lv = g.level;
    const t = b.t;
    if (b.attack === 'fist') {
      if (!fist) fist = { x: clamp(g.player.x + g.player.w / 2, b.x - 260, b.x + 100), t: 0 };
      if (t > 0.34 && !b.did) {
        b.did = true;
        fistImpact(g, b, fist.x, fast);
      }
      if (t > 0.9) { fist = null; setBoss(b, 'rec'); b.dur = 0.7; }
      return;
    }
    if (b.attack === 'stomp') {
      if (t > 0.22 && !b.did) { b.did = true; stompImpact(g, b, fast); }
      if (t > 0.75) { setBoss(b, 'rec'); b.dur = 0.6; }
      return;
    }
    if (b.attack === 'rocks') {
      const marks = fast ? [0.1, 0.26, 0.42, 0.58] : [0.14, 0.38, 0.62];
      while (b.fired < marks.length && t >= marks[b.fired]) { rockShot(g, b, fast); b.fired++; }
      if (t > (fast ? 0.95 : 1.0)) { setBoss(b, 'rec'); b.dur = 0.6; }
      return;
    }
    // the sweep: one long low band in front of him, once
    if (!sweep) sweep = { x: b.x - 380, y: lv.groundY - 38, w: 380, h: 38, hit: false, t: 0 };
    if (t > 0.08 && t < 0.5) sweepHit(g, b);
    if (t > 0.75) { sweep = null; setBoss(b, 'rec'); b.dur = 0.6; }
  }

  // ---------------------------------------------------------------- rewards
  function stoneItem(a) {
    return {
      uid: ITEM_UID++, kind: 'armor', rarity: 4, base: a.base,
      name: a.name, armor: a.armor, spd: a.spd, mana: a.mana || 0,
      giant: true, permanent: true, piece: a.part,
      desc: 'Ancient stone ' + a.part.toLowerCase() + '. It smells of rain and deep time.'
    };
  }
  if (window.__itemDefs) {
    for (const a of ARMOR) {
      (function (piece) {
        window.__itemDefs.register({
          id: piece.base, kind: 'armor', name: piece.name, source: 'THE ANCIENT GIANT',
          desc: 'Ancient stone ' + piece.part.toLowerCase() + '. It smells of rain and deep time.',
          make: () => stoneItem(piece)
        });
      })(a);
    }
  }

  function giveArmor(g) {
    if (!remains || remains.opened || !g || !g.run) return false;
    remains.opened = true;
    if (g.run.giantArmor) return false;
    g.run.giantArmor = true;
    let added = 0;
    for (const a of ARMOR) {
      let have = null;
      for (const it of g.run.inventory) if (it && it.base === a.base) have = it;
      if (have) continue;
      g.run.inventory.push(stoneItem(a));
      added++;
    }
    note('giant-armor');
    // the suit is permanent: write it before the banner, so the save is not missed
    try { if (window.__save && window.__save.save) window.__save.save(); } catch (e) { /* no save */ }
    banner('THE ANCIENT STONE ARMOR', added + ' PIECES  ·  HELM  ·  CHEST  ·  GAUNTLETS  ·  LEGS', '#d8e0b0');
    spark(g, remains.x, remains.y - 16, 30, '#d8e0b0', 180, 0.9);
    g.shake = 5;
    say('pickup');
    return added > 0;
  }

  // ---------------------------------------------------------------- update
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.giant) { if (!b.dead) giantAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.giant && (b.wake > 0 || b.dead)) return;
    if (b && b.giant) b.hurtPulse = 0.1;
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.giant) {
      if (b.dead) return;
      b.dead = true;
      b.hp = 0;
      deathT = DEATH_TIME;
      stage = 'dying';
      g.shake = 15;
      g.bossDefeated = false;
      if (g.run) { g.run.giant = 'won'; g.run.giantBeaten = true; }
      note('giant-boss');
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 70, '#d8e0b0', 300, 1.6);
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 200, 1.0);
      banner('THE MOUNTAIN FALLS', 'STONE REMEMBERS  ·  SOMETHING IS LEFT INSIDE IT', '#d8e0b0');
      say('bossdie');
      return;
    }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (stage === 'wake' || stage === 'fight') {
      if (game.run) game.run.giant = 'failed';
    }
    basePlayerDie(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (GAME && GAME.run && GAME.run.giant === 'dormant' &&
        typeof GAME.run.giantLevel === 'number' && i > GAME.run.giantLevel) {
      GAME.run.giant = 'missed';
    }
    stage = 'none';
    mound = null;
    remains = null;
    bubble = null;
    fist = null;
    sweep = null;
    pebbles = [];
    deathT = 0;
    wakeT = 0;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level) return;
    if (!mainLevel(i)) return;
    if (g.run.giant === undefined) {
      const hit = Math.random() < ngChance(CHANCE);
      g.run.giant = hit ? 'dormant' : 'none';
      if (hit) {
        const total = typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13;
        g.run.giantLevel = 1 + Math.floor(Math.random() * Math.max(1, total - 2));
      }
    }
    if (g.run.giant === 'dormant' && g.run.giantLevel === i) placeMound(g);
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    stage = 'none';
    mound = null;
    remains = null;
    bubble = null;
    fist = null;
    sweep = null;
    pebbles = [];
    deathT = 0;
    wakeT = 0;
    baseStartNewGame();
  };

  function lineCheck(g, dt) {
    if (!mound || stage !== 'dormant') return;
    const d = Math.abs((g.player.x + g.player.w / 2) - mound.x);
    lineCool -= dt;
    if (lineCool > 0 || bubble) return;
    const need = [430, 300, 190];
    if (linesShown < 3 && d < need[linesShown]) {
      bubble = { text: LINES[linesShown], t: 3.6 };
      if (linesShown === 0 && g.run) g.run.giantSeen = true;
      linesShown++;
      lineCool = 1.6;
      note('giant-seen');
      if (linesShown === 2) say('miss');
    }
  }

  function dormantUpdate(g, dt) {
    if (!mound) return;
    mound.t += dt;
    lineCheck(g, dt);
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    if (!birds && Math.abs(g.player.x - mound.x) < 230) {
      birds = true;
      for (let i = 0; i < 2; i++) spark(g, mound.x - 26 + i * 22, mound.y - 96, 5, '#3a3a44', 90, 0.7);
      say('swing');
    }
    pebbleT -= dt;
    if (pebbleT <= 0) {
      pebbleT = 3.6 + Math.random() * 3;
      pebbles.push({ x: mound.x + rand(-60, 60), y: mound.y - rand(70, 110), vy: 0, life: 2 });
      say('hit');
    }
    for (const pb of pebbles) {
      pb.vy += 420 * dt;
      pb.y += pb.vy * dt;
      pb.life -= dt;
      if (pb.y >= mound.y - 4) { pb.y = mound.y - 4; pb.vy = 0; pb.life = Math.min(pb.life, 0.4); }
    }
    pebbles = pebbles.filter(p => p.life > 0);
    rumbleT -= dt;
    if (rumbleT <= 0 && Math.abs(g.player.x - mound.x) < 330) {
      rumbleT = 5 + Math.random() * 3;
      g.shake = Math.max(g.shake, 1.6);
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const pre = GAME;
    if (pre && pre.mode === 'play' && pre.player && pre.level) {
      if (stage === 'dormant' && mound && !pre.boss &&
          Math.abs((pre.player.x + pre.player.w / 2) - mound.x) < 105 &&
          Math.abs((pre.player.y + pre.player.h) - mound.y) < 90 &&
          K.interact()) {
        disturb(pre);
      }
      if (stage === 'remains' && remains && !remains.opened && K.interact()) {
        const p = pre.player;
        if (Math.abs((p.x + p.w / 2) - remains.x) < 62 && Math.abs((p.y + p.h / 2) - (remains.y - 20)) < 80) {
          giveArmor(pre);
        }
      }
    }
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player || !g.level) return;
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    if (stage === 'dormant') dormantUpdate(g, dt);
    if (stage === 'wake') {
      wakeT -= dt;
      g.shake = Math.max(g.shake, 3);
      if (wakeT <= 0) stage = 'fight';
      return;
    }
    if (stage === 'fight') {
      if (!g.boss || (g.boss.dead && stage === 'fight')) { /* handled by dying */ }
      return;
    }
    if (stage === 'dying') {
      deathT -= dt;
      if (deathT <= 0) {
        const b = g.boss;
        remains = { x: b ? b.x + b.w / 2 : 500, y: g.level.groundY, opened: false, t: 0 };
        g.boss = null;
        g.fogActive = false;
        stage = 'remains';
        banner('THE GIANT IS STONE AGAIN', 'PRESS E TO TAKE THE ARMOR FROM THE RUINS', '#d8e0b0');
        say('chest');
      }
      return;
    }
    if (stage === 'remains' && remains) remains.t += dt;
  };

  // ---------------------------------------------------------------- art
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  function moundArt(m) {
    const bob = Math.sin(m.t * 0.8) * 1.6;
    ctx.save();
    ctx.translate(0, bob);
    ctx.globalAlpha = 0.32;
    rect(-112, 2, 224, 6, '#000000');
    ctx.globalAlpha = 1;
    // a broad, uneven hill: no two shoulders the same
    rect(-118, -20, 236, 20, '#3f4034');
    rect(-108, -44, 212, 26, '#4a4b3a');
    rect(-98, -62, 184, 20, '#525340');
    rect(-82, -86, 168, 26, '#5c5d4a');
    rect(-64, -106, 140, 22, '#666754');
    rect(-38, -122, 94, 18, '#70715d');
    rect(-16, -134, 44, 14, '#7a7b66');
    // rough edges and boulders
    rect(-112, -16, 34, 10, '#4a4b3a');
    rect(84, -22, 30, 12, '#4a4b3a');
    rect(-94, -8, 22, 8, '#565744');
    rect(70, -6, 26, 6, '#565744');
    // cracks down the slope
    rect(-66, -84, 2, 24, '#3a3b30');
    rect(-32, -112, 2, 20, '#3a3b30');
    rect(38, -92, 2, 34, '#3a3b30');
    rect(64, -62, 2, 26, '#3a3b30');
    rect(12, -70, 22, 2, '#3a3b30');
    // moss, ferns and vines
    for (let i = 0; i < 12; i++) {
      const mx = -92 + (i * 41) % 180;
      const my = -110 + (i * 29) % 84;
      rect(mx, my, 14, 3, '#5a7a3a');
      rect(mx + 5, my + 3, 4, 3, '#6f8f44');
    }
    for (let i = 0; i < 4; i++) {
      rect(-88 + i * 52, -30, 2, 12 + (i % 2) * 6, '#4a6a30');
    }
    // the face, half lost in the rock: shut eyes, a nose, a mouth, a beard of moss
    rect(-46, -98, 30, 6, '#33342a');
    rect(16, -98, 30, 6, '#33342a');
    rect(-42, -95, 22, 2, '#8a8b74');
    rect(20, -95, 22, 2, '#8a8b74');
    rect(-6, -92, 10, 18, '#4a4b3a');
    rect(-4, -90, 6, 14, '#565744');
    rect(-26, -72, 52, 3, '#33342a');
    rect(-18, -69, 36, 3, '#4a4b3a');
    rect(-24, -66, 48, 5, '#5a7a3a');
    rect(-14, -78, 28, 3, '#5a7a3a');
    // old standing stones on the summit (a crown if you look twice)
    rect(-30, -140, 7, 10, '#6d6e5a');
    rect(-18, -146, 7, 16, '#787a64');
    rect(10, -142, 6, 12, '#6d6e5a');
    // birds
    if (!birds) {
      for (let i = 0; i < 2; i++) {
        const bx = -46 + i * 34, by = -126 + i * 5;
        rect(bx, by, 6, 4, '#2a2a30');
        rect(bx + 6, by - 2, 2, 2, '#2a2a30');
        rect(bx + 2, by + 4, 1, 3, '#3a3a44');
      }
    }
    // falling pebbles
    for (const pb of pebbles) {
      const sx = (pb.x - (mound ? mound.x : 0)), sy = pb.y - (mound ? mound.y : 0);
      rect(sx, sy, 3, 3, '#6d6e5a');
    }
    // the slow breath moves dust off the stone
    ctx.globalAlpha = 0.22 + 0.1 * Math.sin(m.t * 0.8);
    rect(-80, -26, 158, 2, '#d8e0c0');
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function giantArt(b) {
    const hurt = b.hurt > 0;
    const stone = hurt ? '#ffffff' : '#72766a';
    const light = hurt ? '#ffffff' : '#8b8f80';
    const dark = hurt ? '#ffffff' : '#4b4f46';
    const deep = hurt ? '#ffffff' : '#32362e';
    const moss = hurt ? '#ffffff' : '#4e6a33';
    const eye = b.enraged ? '#ff6a3d' : '#e8e0a0';
    const open = b.wake > 0 ? Math.max(0, 1 - b.wake / WAKE_TIME) : 1;
    const t = b.anim || 0;
    const breath = Math.sin(t * 0.7) * 1.5;

    // feet
    rect(18, 232, 54, 18, dark);
    rect(108, 232, 54, 18, dark);
    rect(10, 244, 66, 6, deep);
    rect(104, 244, 66, 6, deep);
    // legs
    rect(28, 180, 34, 56, stone);
    rect(116, 180, 34, 56, stone);
    rect(28, 180, 6, 56, deep);
    rect(116, 180, 6, 56, deep);
    rect(30, 204, 30, 4, deep);
    rect(118, 196, 30, 4, deep);
    // torso
    rect(18, 86 + breath, 144, 100, stone);
    rect(18, 86 + breath, 144, 5, light);
    rect(18, 180, 144, 6, deep);
    // chest cracks and old carvings
    rect(52, 96, 3, 44, deep);
    rect(86, 110, 3, 34, deep);
    rect(120, 100, 3, 50, deep);
    rect(60, 120, 28, 4, deep);
    rect(96, 140, 32, 4, deep);
    rect(30, 150, 20, 3, deep);
    // moss on the body
    for (let i = 0; i < 7; i++) {
      const mx = 24 + (i * 31) % 128;
      const my = 100 + (i * 27) % 70;
      rect(mx, my, 14, 4, moss);
      rect(mx + 5, my + 4, 4, 3, '#6f8f44');
    }
    // shoulders and arms
    rect(0, 92 + breath, 24, 60, dark);
    rect(156, 92 + breath, 24, 60, dark);
    rect(0, 92 + breath, 24, 4, light);
    rect(156, 92 + breath, 24, 4, light);
    // forearms: pose changes with the attack
    const fistUp = b.state === 'tell' && b.attack === 'fist';
    const sweepNow = b.state === 'act' && b.attack === 'sweep';
    if (sweepNow) {
      const len = Math.min(340, Math.max(0, (b.t - 0.08) / 0.42 * 380));
      rect(0 - len, 120, len + 20, 26, stone);
      rect(0 - len, 120, len + 20, 4, light);
      rect(-len - 24, 114, 28, 34, dark);
    } else {
      const ly = fistUp ? -18 : 0;
      rect(-8, 146 + ly, 26, 66, stone);
      rect(-8, 146 + ly, 26, 4, light);
      rect(-14, 204 + ly, 34, 26, dark);
      rect(162, 146, 26, 66, stone);
      rect(162, 146, 26, 4, light);
      rect(160, 204, 34, 26, dark);
    }
    // the head, a boulder with a face
    rect(52, 30 + breath, 76, 58, stone);
    rect(52, 30 + breath, 76, 4, light);
    rect(56, 22 + breath, 68, 10, dark);
    // brow
    rect(58, 48 + breath, 24, 4, deep);
    rect(98, 48 + breath, 24, 4, deep);
    // eyes: they open as he wakes
    if (open > 0) {
      const eh = Math.max(1, Math.round(5 * open));
      rect(62, 54 + breath, 16, eh, '#1a1a14');
      rect(102, 54 + breath, 16, eh, '#1a1a14');
      if (open > 0.4) {
        rect(66, 55 + breath, 8, Math.max(1, eh - 2), eye);
        rect(106, 55 + breath, 8, Math.max(1, eh - 2), eye);
      }
    }
    // nose and mouth cracks
    rect(84, 56 + breath, 12, 18, dark);
    rect(84, 58 + breath, 12, 3, light);
    rect(70, 80 + breath, 40, 4, deep);
    rect(76, 84 + breath, 3, 6, deep);
    rect(86, 84 + breath, 3, 6, deep);
    rect(96, 84 + breath, 3, 6, deep);
    // beard of moss and vines
    rect(62, 84 + breath, 56, 12, moss);
    rect(68, 96 + breath, 44, 6, '#4a6a30');
    for (let i = 0; i < 5; i++) rect(66 + i * 11, 96 + breath, 2, 12 + (i % 3) * 4, '#4a6a30');
    // crown shards
    rect(60, 18 + breath, 8, 12, light);
    rect(78, 12 + breath, 10, 18, light);
    rect(98, 16 + breath, 8, 14, light);
    rect(114, 20 + breath, 6, 10, light);

    // the fist and the long arm that carries it
    if (fist && (b.state === 'tell' || b.state === 'act')) {
      const fx = fist.x - b.x;
      const fall = b.state === 'act' ? clamp((0.34 - b.t) / 0.34, 0, 1) : 1;
      const fy = 258 - fall * 96;
      ctx.globalAlpha = 0.22;
      rect(fx - 44, 250, 88, 9, '#000000');
      ctx.globalAlpha = 1;
      const sx = 14, sy = 112;
      const steps = 7;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const ax = sx + (fx - 8 - sx) * k;
        const ay = sy + (fy - 34 - sy) * k;
        const w = 40 - i * 3;
        rect(ax - w / 2, ay - w / 2, w, w, i % 2 ? stone : dark);
        rect(ax - w / 2, ay - w / 2, w, 4, light);
      }
      rect(fx - 42, fy - 42, 84, 46, dark);
      rect(fx - 42, fy - 42, 84, 6, stone);
      rect(fx - 34, fy - 30, 17, 14, deep);
      rect(fx - 8, fy - 30, 17, 14, deep);
      rect(fx + 18, fy - 30, 17, 14, deep);
      rect(fx - 42, fy - 5, 84, 7, deep);
    }
    if (b.state === 'tell' && b.attack === 'stomp') {
      // one foot comes up
      rect(96, 210, 64, 32, stone);
      rect(96, 210, 64, 4, light);
    }
  }

  function drawGiant(g, b) {
    const cx = b.x + b.w / 2;
    const ground = g.level.groundY;
    let s = 1;
    let dy = 0;
    if (b.wake > 0) {
      const k = 1 - b.wake / WAKE_TIME;
      s = 0.72 + 0.28 * k;
      dy = (1 - k) * 70;
    }
    if (stage === 'dying' && deathT > 0) {
      s = Math.max(0.55, 0.55 + 0.45 * (deathT / DEATH_TIME));
      dy = (1 - deathT / DEATH_TIME) * 90;
    }
    s *= 0.68;   // keep his face below the boss plate, not behind it
    ctx.save();
    // scale from the feet up, so he never floats
    ctx.translate(Math.round(cx), Math.round(ground + dy));
    ctx.scale(s, s);
    ctx.translate(-Math.round(cx), -Math.round(ground + dy));
    ctx.save();
    ctx.translate(Math.round(b.x), Math.round(b.y));
    giantArt(b);
    ctx.restore();
    // labels at the point of danger
    if (b.state === 'tell') {
      let lx = cx, ly = b.y + 16;
      if (b.attack === 'fist' && fist) { lx = fist.x; ly = ground - 108; }
      else if (b.attack === 'stomp') { lx = cx; ly = ground - 120; }
      else if (b.attack === 'sweep') { lx = b.x - 60; ly = ground - 80; }
      text(LABEL[b.attack] || '', lx, ly, 8, '#e8e0a0', 'center');
    }
    ctx.restore();
  }

  function drawWarnings(g) {
    const b = g.boss;
    if (!b || !b.giant || b.dead) return;
    if (b.state === 'tell' && b.attack === 'fist' && fist) {
      ctx.globalAlpha = 0.4 + 0.3 * Math.sin(b.t * 22);
      ctx.strokeStyle = '#e8e0a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fist.x, g.level.groundY - 8, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (b.state === 'tell' && b.attack === 'stomp') {
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(b.t * 20);
      rect(b.x + b.w / 2 - 150, g.level.groundY - 8, 300, 8, '#e8e0a0');
      ctx.globalAlpha = 1;
    }
    if (b.state === 'tell' && b.attack === 'sweep') {
      ctx.globalAlpha = 0.16 + 0.12 * Math.sin(b.t * 22);
      rect(b.x - 380, g.level.groundY - 42, 380, 42, '#e8e0a0');
      ctx.globalAlpha = 1;
    }
    if (b.state === 'act' && b.attack === 'sweep' && sweep) {
      ctx.globalAlpha = 0.22;
      rect(sweep.x, g.level.groundY - 44, 380, 40, '#e8e0a0');
      ctx.globalAlpha = 1;
    }
  }

  function drawRemains(g) {
    if (!remains) return;
    withCam(g, () => {
      const x = Math.round(remains.x), y = Math.round(remains.y);
      ctx.globalAlpha = 0.35;
      rect(x - 70, y - 6, 140, 6, '#000000');
      ctx.globalAlpha = 1;
      // the fallen giant: a long shoulder slab, a broken arm, and his cracked head
      rect(x - 96, y - 14, 44, 14, '#4a4b3a');
      rect(x - 100, y - 26, 34, 14, '#5a5b4a');
      rect(x - 92, y - 34, 22, 10, '#6d6e5a');
      rect(x - 58, y - 30, 70, 30, '#5a5b4a');
      rect(x - 52, y - 44, 58, 18, '#6d6e5a');
      rect(x - 44, y - 52, 40, 10, '#787a64');
      rect(x - 30, y - 56, 18, 6, '#8a8b74');
      // ribs of old stone
      for (let i = 0; i < 4; i++) rect(x - 46 + i * 12, y - 40, 5, 18, '#4a4b3a');
      // the head, thrown clear, still crowned
      rect(x + 18, y - 34, 40, 32, '#6d6e5a');
      rect(x + 22, y - 40, 32, 8, '#787a64');
      rect(x + 26, y - 46, 7, 8, '#5a5b4a');
      rect(x + 38, y - 48, 7, 10, '#5a5b4a');
      rect(x + 24, y - 28, 9, 5, '#2e332c');
      rect(x + 40, y - 28, 9, 5, '#2e332c');
      rect(x + 26, y - 18, 24, 4, '#4e6a33');
      rect(x + 30, y - 12, 16, 3, '#3f4034');
      // rubble and moss
      for (let i = 0; i < 8; i++) {
        const rx = x - 110 + (i * 31) % 210;
        const ry = y - 8 - (i % 3) * 7;
        rect(rx, ry, 9, 7, i % 2 ? '#4a4b3a' : '#5a5b4a');
        rect(rx + 1, ry, 4, 2, '#6d6e5a');
      }
      for (let i = 0; i < 4; i++) rect(x - 66 + i * 24, y - 12, 10, 3, '#4e6a33');
      if (!remains.opened) {
        hvGlow(x - 6, y - 34, 90, '#d8e0b0', 0.24);
        for (let i = 0; i < 4; i++) {
          const px = x - 30 + i * 18;
          rect(px - 2, y - 48 + (i % 2) * 4, 12, 14, 'rgba(232,224,176,0.25)');
          rect(px, y - 46 + (i % 2) * 4, 8, 10, '#c9c9b0');
          rect(px + 1, y - 44 + (i % 2) * 4, 6, 2, '#e8e0b0');
        }
      }
    });
  }

  // The mound is painted over the terrain but behind the knight: it reads as
  // a real hill in the level, and the player always walks in front of it.
  const baseDrawMoundPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (mound && stage === 'dormant' && g && g.level) {
      const sx = mound.x - g.cam.x;
      if (sx > -260 && sx < W + 260) {
        ctx.save();
        ctx.translate(Math.round(sx), Math.round(mound.y));
        moundArt(mound);
        ctx.restore();
      }
    }
    baseDrawMoundPlayer(g, p);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.giant) {
      if (b.dead && stage !== 'dying') return;
      drawGiant(g, b);
      drawWarnings(g);
      return;
    }
    baseDrawBoss(g, b);
  };

  const baseDrawProjectiles = drawProjectiles;
  drawProjectiles = function (g) {
    baseDrawProjectiles(g);
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead) continue;
      if (pr.kind === 'giantrock') {
        rect(Math.round(pr.x - 8), Math.round(pr.y - 8), 16, 16, '#8a8b74');
        rect(Math.round(pr.x - 6), Math.round(pr.y - 6), 6, 4, '#a4a58c');
        rect(Math.round(pr.x + 1), Math.round(pr.y + 2), 4, 4, '#5a5b4a');
      } else if (pr.kind === 'giantshock') {
        const f = 1 - (pr.life || 0) / 1.6;
        ctx.globalAlpha = 0.75 - f * 0.4;
        rect(Math.round(pr.x - 10), Math.round(pr.y - 8), 20, 12, '#b8a888');
        rect(Math.round(pr.x - 6), Math.round(pr.y - 14), 12, 8, '#d8d0b0');
        ctx.globalAlpha = 1;
      }
    }
  };

  // stone plates on the knight when a giant piece is worn
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    const ar = g && g.run && g.run.equipped && g.run.equipped.armor;
    if (!ar || !ar.giant) return;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (ar.base === 'gianthelm' || ar.base === 'giantplate') {
      rect(x - 3, y - 6, 18, 8, '#72766a');
      rect(x - 2, y - 5, 16, 2, '#8b8f80');
      rect(x - 1, y - 9, 3, 4, '#6d6e5a');
      rect(x + 10, y - 9, 3, 4, '#6d6e5a');
    }
    if (ar.base === 'giantplate' || ar.base === 'giantfist') {
      rect(x - 4, y + 5, 20, 11, '#72766a');
      rect(x - 3, y + 6, 18, 2, '#8b8f80');
      rect(x - 3, y + 13, 18, 2, '#4b4f46');
      rect(x - 7, y + 6, 5, 7, '#6d6e5a');
      rect(x + 14, y + 6, 5, 7, '#6d6e5a');
    }
    if (ar.base === 'giantlegs') {
      rect(x - 3, y + 15, 8, 8, '#72766a');
      rect(x + 8, y + 15, 8, 8, '#72766a');
      rect(x - 3, y + 22, 8, 2, '#4b4f46');
      rect(x + 8, y + 22, 8, 2, '#4b4f46');
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level) return;
    if (g.mode !== 'play' && g.mode !== 'paused') return;

    if (stage === 'dormant' && mound) {
      const sx = mound.x - g.cam.x;
      if (sx > -120 && sx < W + 120) {
        const d = g.player ? Math.abs((g.player.x + g.player.w / 2) - mound.x) : 999;
        if (d < 120) {
          text(TOUCH_UI ? 'DISTURB THE MOUNTAIN' : 'E  DISTURB THE MOUNTAIN', sx, mound.y - 164, 7, '#e8e0a0', 'center');
        }
        if (bubble && bubble.t > 0 && g.player) {
          const w = Math.max(110, textWidth(bubble.text, 6) + 16);
          const bx = g.player.x + 6 - g.cam.x;
          const by = g.player.y - 28;
          rect(bx - w / 2, by - 12, w, 16, 'rgba(9,11,17,0.9)');
          rect(bx - w / 2, by - 12, 2, 16, '#d8e0b0');
          text(bubble.text, bx, by - 8, 6, '#e8e0a0', 'center');
        }
      }
    }

    if (stage === 'fight' && g.boss && g.boss.giant && g.boss.wake <= 0) {
      // the boss plate already names him; keep the sky clear
    }
    if (stage === 'remains') drawRemains(g);
  };

  // ---------------------------------------------------------------- test hooks
  window.__giant = {
    chance: CHANCE,
    get stage() { return stage; },
    get seen() { return !!(GAME && GAME.run && GAME.run.giantSeen); },
    get awake() { return !!(GAME && GAME.run && (GAME.run.giant === 'awake' || GAME.run.giant === 'won')); },
    get beaten() { return !!(GAME && GAME.run && GAME.run.giantBeaten); },
    get armor() { return !!(GAME && GAME.run && GAME.run.giantArmor); },
    get mound() { return mound ? { x: mound.x, y: mound.y } : null; },
    get bossHp() { return GAME && GAME.boss && GAME.boss.giant ? GAME.boss.hp : -1; },
    get phase() { return GAME && GAME.boss && GAME.boss.giant ? GAME.boss.phase : 0; },
    get remains() { return remains ? { x: remains.x, y: remains.y, opened: remains.opened } : null; },
    get sweep() { return sweep ? { x: sweep.x, w: sweep.w, hit: sweep.hit } : null; },
    get shocks() { return shocks; },
    place() {
      const g = GAME;
      if (!g || !g.run) return false;
      g.run.giant = 'dormant';
      g.run.giantLevel = g.levelIndex;
      return placeMound(g);
    },
    disturb() { return disturb(GAME); },
    tick(n, dt) { for (let i = 0; i < (n || 1); i++) update(dt || 1 / 60); },
    attack(name) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.giant) return false;
      b.wake = 0; b.reveal = 0;
      b.attack = name; b.dur = 0.02; b.did = false; b.fired = 0;
      fist = name === 'fist' ? { x: clamp(targetX(b), b.x - 260, b.x + 100), t: 0 } : null;
      sweep = null;
      setBoss(b, 'tell');
      return true;
    },
    hurt(n) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.giant) return false;
      damageBoss(g, b, n || 100, b.x, false);
      return true;
    },
    collect() { return giveArmor(GAME); },
    unlockArmor() { return giveArmor(GAME); },
    clear() {
      if (GAME && GAME.run) { GAME.run.giant = 'none'; GAME.run.giantSeen = false; GAME.run.giantBeaten = false; GAME.run.giantArmor = false; }
      mound = null;
      stage = 'none';
    }
  };
})();
