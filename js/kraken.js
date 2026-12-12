/* Hollow Vigil: the Kraken.
   One run in a hundred grows a drowned whirlpool on the road. Step into it
   and the knight is pulled into a storm at sea: survive the tentacles, then
   put the Kraken back under the waves and take its jaw. The run resumes where
   the knight left it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof createBoss !== 'function' || typeof updateBoss !== 'function') return;

  const CHANCE = 0.01;
  const STORM_NAME = 'The Drowned Storm';
  const SURVIVE_TIME = 23;
  const EMERGE_TIME = 3.0;
  const DEATH_TIME = 3.4;
  const CLEAR_TIME = 2.2;
  const LEAVE_TIME = 2.2;

  let stage = 'none';   // none | omen | survive | emerge | fight | dying | clearing | loot | leaving
  let portal = null;    // { x, y, t } in the normal level
  let back = null;      // where and how the knight left the road
  let bubble = null;    // { text, t }
  let hazards = [];
  let loot = null;      // { x, y, opened }
  let bolt = 0;         // lightning flash
  let boltT = 4;
  let rainHard = 0;
  let survT = 0;
  let phaseT = 0;       // emerge / dying / clearing / leaving timer
  let gap = 1.7;
  let nextHz = 1.4;
  let deathT = 0;
  let fade = 0;
  let grab = null;      // { x, t, hold }
  let introDone = false;
  let lineT = 0;
  let lineStep = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.8, color: c || '#7fd8e8' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function mainLevel(i) {
    return typeof LEVELS !== 'undefined' && !!LEVELS[i] && !!LEVELS[i].name;
  }

  function isArena(lv) {
    return !!(lv && lv.def && lv.def.name === STORM_NAME);
  }

  // ---------------------------------------------------------------- placement
  function spotFor(lv) {
    const segs = (lv.grounds && lv.grounds.length ? lv.grounds : lv.plats) || [];
    const spawn = lv.spawn ? lv.spawn.x : 60;
    const end = (lv.arenaStart || lv.width) - 300;
    for (const pl of segs) {
      if (!pl || pl.wall || pl.oneway) continue;
      if (pl.w < 240) continue;
      const lo = Math.max(pl.x + 110, spawn + 320);
      const hi = Math.min(pl.x + pl.w - 110, end);
      if (hi - lo < 50) continue;
      return { x: Math.round(lo + (hi - lo) * 0.45), y: pl.y };
    }
    return null;
  }

  function placePortal(g) {
    const lv = g && g.level;
    if (!lv || isArena(lv)) return false;
    const spot = spotFor(lv);
    if (!spot) return false;
    portal = { x: spot.x, y: spot.y, t: 0 };
    stage = 'omen';
    return true;
  }

  // ---------------------------------------------------------------- the storm level
  function stormLevel(g) {
    const groundY = 300;
    const width = 1400;
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      { x: 0, y: groundY, w: width, h: 74, g: true },
      { x: width, y: -400, w: 80, h: H + 800, wall: true }
    ];
    for (const px of [260, 620, 960]) {
      plats.push({ x: px, y: 258, w: 92, h: 12, oneway: true });
    }
    return {
      index: g.levelIndex,
      def: {
        name: STORM_NAME,
        sky: ['#0a1620', '#16323c'],
        far: '#0b1e26', mid: '#123540',
        stone: '#5a4632', stoneDark: '#33271a', top: '#8a6e4a',
        accent: '#7fd8e8'
      },
      width, groundY,
      plats, grounds: [plats[1]], deco: [],
      arenaStart: width + 900,   // the road boss never spawns in the storm
      spawn: { x: 120, y: groundY - 40 },
      ember: { x: 170, y: groundY - 24, used: false },
      chests: [],
      gate: { x: 52, y: groundY - 78 },
      gateOpen: false,
      boss: null
    };
  }

  function clearHazards() { hazards = []; grab = null; }

  function enterStorm(g) {
    if (!g || stage === 'survive' || stage === 'emerge' || stage === 'fight') return false;
    if (!g.run || !g.player || !g.level) return false;
    if (isArena(g.level)) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, gateOpen: g.level.gateOpen,
      x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = stormLevel(g);
    g.level = lv;
    g.levelIndex = back.index;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 2;
    p.safeX = p.x;
    p.safeY = p.y;
    p.grabbed = 0;
    g.cam.x = 0;
    g.shake = 9;
    g.run.kraken = 'active';
    g.run.krakenSeen = true;
    g.run.krakenSurvived = false;
    g.run.krakenBoss = false;
    stage = 'survive';
    survT = SURVIVE_TIME;
    gap = 1.7;
    nextHz = 2.2;
    hazards = [];
    loot = null;
    grab = null;
    bubble = null;
    lineT = 1.6;
    lineStep = 0;
    portal = null;
    rainHard = 0;
    fade = 0;
    introDone = false;
    bolt = 0.8;
    boltT = 2.2;
    banner('THE DROWNED STORM', 'THE ROAD IS GONE  ·  HOLD ON', '#7fd8e8');
    note('kraken-seen');
    say('boss');
    return true;
  }

  function leaveStorm(g) {
    if (!g || !back) return false;
    const s = back;
    back = null;
    stage = 'none';
    clearHazards();
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = (s.enemies || []).filter(e => e && !e.dead);
    g.corpses = s.corpses || [];
    g.projectiles = [];
    g.particles = [];
    p.dead = false;
    p.grabbed = 0;
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.6;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    g.shake = 0;
    g.mode = 'play';
    bubble = null;
    g.run.kraken = 'won';
    banner('THE STORM LETS GO', 'BACK ON THE ROAD ABOVE', '#7fd8e8');
    fade = 0;
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- reward
  function mawItem() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'krakenmaw',
      name: "Kraken's Maw", dmg: 26, spd: 0.95, reach: 1.35,
      kraken: true, desc: 'Black brine and old teeth. It still remembers the deep.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'krakenmaw', kind: 'weapon', name: "Kraken's Maw", source: 'THE KRAKEN',
    desc: 'Black brine and old teeth. It still remembers the deep.', make: mawItem
  });

  function giveMaw(g) {
    if (!g || !g.run || loot && loot.opened === 'taken') return false;
    if (g.run.krakenMaw) return false;
    g.run.krakenMaw = true;
    if (loot) loot.opened = 'taken';
    const have = g.run.inventory.some(it => it && it.base === 'krakenmaw');
    const maw = have ? null : mawItem();
    if (maw) g.run.inventory.push(maw);
    if (maw) equipItem(g, maw);
    refreshStats();
    g.run.boons.hp += 8;
    g.run.boons.dmg += 1;
    refreshStats();
    if (g.player) {
      g.player.hp = g.player.maxHp;
      g.player.mp = g.player.maxMp;
    }
    note('kraken-maw');
    try { if (window.__save && window.__save.save) window.__save.save(); } catch (e) { /* no save */ }
    banner("KRAKEN'S MAW", 'A WEAPON FROM THE DEEP  ·  THE STORM OPENS', '#7fd8e8');
    spark(g, loot ? loot.x : g.player.x, loot ? loot.y : g.player.y, 30, '#7fd8e8', 220, 1.0);
    say('pickup');
    phaseT = LEAVE_TIME;
    stage = 'leaving';
    return true;
  }

  // ---------------------------------------------------------------- hazards
  function partyAlive(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function hitPlayer(g, dmg, srcX, p) {
    if (!p || p.dead) return;
    damagePlayer(g, dmg, srcX, p);
  }

  function onDeck(p) {
    return p.y + p.h >= 290;
  }

  function spawnStrike(x) {
    hazards.push({ type: 'strike', x: clamp(x, 80, GAME.level.width - 80), t: 0, warn: 0.62, hit: false });
  }

  function spawnSweep() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x = dir > 0 ? 40 : GAME.level.width - 40;
    hazards.push({ type: 'sweep', dir, x, t: 0, warn: 0.7, hit: false });
  }

  function spawnWave(dir, strong) {
    hazards.push({
      type: 'wave', dir: dir || (Math.random() < 0.5 ? 1 : -1),
      x: dir > 0 ? 20 : GAME.level.width - 20, t: 0, warn: 0.55,
      speed: strong ? 430 : 330, hit: false
    });
  }

  function spawnGrab(g) {
    const p = g.player;
    hazards.push({ type: 'grab', x: p.x + p.w / 2 + (p.face > 0 ? 26 : -26), t: 0, warn: 0.7, hit: false });
  }

  function stepSurvive(g, dt) {
    survT -= dt;
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    if (lineT > 0) {
      lineT -= dt;
      if (lineT <= 0 && lineStep === 0) {
        bubble = { text: "That's not a wave.", t: 3.4 };
        lineStep = 1;
        lineT = 0;
      }
    }
    if (survT <= 0) {
      stage = 'emerge';
      phaseT = EMERGE_TIME;
      clearHazards();
      g.run.krakenSurvived = true;
      note('kraken-survive');
      const b = startBoss(g);
      banner('SOMETHING IS RISING', 'IT IS BIGGER THAN THE SHIP', '#7fd8e8');
      bubble = { text: "Oh, you've got to be kidding me.", t: 4.0 };
      say('boss');
      return;
    }
    nextHz -= dt;
    if (nextHz <= 0) {
      nextHz = gap + rand(-0.2, 0.3);
      gap = Math.max(0.7, gap - 0.035);
      const r = Math.random();
      const p = g.player;
      if (r < 0.4) spawnStrike(p.x + p.w / 2 + rand(-130, 130));
      else if (r < 0.62) spawnSweep();
      else if (r < 0.8) spawnWave(Math.random() < 0.5 ? 1 : -1, false);
      else if (r < 0.92) spawnGrab(g);
      else spawnStrike(p.x + p.w / 2 + rand(-60, 60));
      say('cast');
    }
    stepHazards(g, dt);
  }

  function stepHazards(g, dt) {
    const list = partyAlive(g);
    for (const h of hazards) {
      h.t += dt;
      if (h.type === 'strike') {
        if (!h.hit && h.t >= h.warn) {
          h.hit = true;
          g.shake = Math.max(g.shake, 7);
          spark(g, h.x, g.level.groundY - 6, 16, '#8fd8e8', 160, 0.5);
          // the strike falls on every knight standing in it, each with its own hurt
          for (const p of list) {
            if (!p || p.dead || !onDeck(p)) continue;
            if (Math.abs((p.x + p.w / 2) - h.x) < 42) hitPlayer(g, 16 + (g.levelIndex || 0), h.x, p);
          }
          say('hit');
        }
      } else if (h.type === 'sweep') {
        if (h.t >= h.warn) {
          h.x += h.dir * 620 * dt;
          for (const p of list) {
            if (!p || p.dead || !onDeck(p)) continue;
            if (h.hitP && h.hitP.indexOf(p) >= 0) continue;
            if (Math.abs((p.x + p.w / 2) - h.x) < 26) {
              h.hitP = h.hitP || [];
              h.hitP.push(p);
              h.hit = true;
              hitPlayer(g, 13 + (g.levelIndex || 0), h.x, p);
              p.vx = h.dir * 220;
            }
          }
        }
      } else if (h.type === 'wave') {
        if (h.t >= h.warn) {
          h.x += h.dir * h.speed * dt;
          for (const p of list) {
            if (!p || p.dead || !onDeck(p)) continue;
            if (h.hitP && h.hitP.indexOf(p) >= 0) continue;
            if (Math.abs((p.x + p.w / 2) - h.x) < 22) {
              const low = p.y + p.h > g.level.groundY - 22;
              if (!low) continue;
              h.hitP = h.hitP || [];
              h.hitP.push(p);
              h.hit = true;
              hitPlayer(g, 12 + (g.levelIndex || 0), h.x, p);
              p.vx = h.dir * 260;
            }
          }
        }
      } else if (h.type === 'grab') {
        if (!h.hit && h.t >= h.warn) {
          h.hit = true;
          for (const p of list) {
            if (!p || p.dead || !onDeck(p)) continue;
            if (Math.abs((p.x + p.w / 2) - h.x) >= 34) continue;
            grab = { x: p.x, t: 0, hold: 1.15, p: p };
            p.grabbed = 1;
            hitPlayer(g, 9, h.x, p);
            say('hurt');
            break;
          }
        }
      }
    }
    hazards = hazards.filter(h => {
      if (h.type === 'strike') return h.t < h.warn + 0.5;
      if (h.type === 'sweep') return h.x > 20 && h.x < g.level.width - 20 && h.t < 4;
      if (h.type === 'wave') return h.x > 10 && h.x < g.level.width - 10 && h.t < 4;
      if (h.type === 'grab') return h.t < h.warn + 0.5;
      return false;
    });

    if (grab) {
      grab.t += dt;
      grab.hold -= dt;
      const held = grab.p && !grab.p.dead ? grab.p : null;
      if (!held) {
        grab = null;
      } else {
        held.x = grab.x;
        held.vx = 0;
        const keys = (typeof inputOf === 'function') ? inputOf(held) : (typeof K !== 'undefined' ? K : null);
        if (keys && (keys.jump() || keys.light() || keys.heavy() || keys.roll())) grab.hold = 0;
        if (grab.hold <= 0) {
          held.grabbed = 0;
          held.iframes = Math.max(held.iframes, 1.0);
          held.vy = -180;
          grab = null;
        }
      }
    }
  }

  // ---------------------------------------------------------------- the boss
  function startBoss(g) {
    const lv = 1 + (g.levelIndex || 0) * 0.075;
    const def = {
      name: 'The Kraken', ai: 'kraken', color: '#7fd8e8',
      hp: Math.round(720 * lv), dmg: 18 + Math.floor((g.levelIndex || 0) * 1.3),
      w: 250, h: 180, x: g.level.width - 420, y: g.level.groundY - 180
    };
    const b = createBoss(def, g.levelIndex);
    b.kraken = true;
    b.rise = EMERGE_TIME;
    b.attack = 'crush';
    b.state = 'intro';
    b.phase = 1;
    g.boss = b;
    g.bossIntro = 0;
    g.fogActive = false;
    g.run.krakenBoss = true;
    note('kraken-emerge');
    return b;
  }

  function targetX(b) {
    const p = GAME && GAME.player;
    return p ? p.x + p.w / 2 : b.x - 200;
  }

  function pickAttack(b) {
    const deck = ['crush', 'tidal', 'barrage', 'spit'];
    let a = deck[Math.floor(Math.random() * deck.length)];
    let guard = 0;
    while (a === b.attack && guard++ < 6) a = deck[Math.floor(Math.random() * deck.length)];
    b.attack = a;
    b.dur = b.enraged ? 0.42 : (a === 'tidal' ? 0.58 : 0.55);
    b.did = false;
    b.fired = 0;
    setBoss(b, 'tell');
    say('cast');
  }

  function krakenAI(g, b, dt) {
    const p = g.player;
    if (b.rise > 0) {
      b.rise -= dt;
      b.vx = 0;
      if (b.rise <= 0) {
        setBoss(b, 'idle');
        b.cool = 0.8;
        b.rise = 0;
        banner('THE KRAKEN', 'TERROR OF THE DROWNED DEPTHS', '#7fd8e8');
        say('boss');
      }
      return;
    }
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    if (!b.enraged && b.hp <= b.maxHp * 0.5) {
      b.enraged = true;
      b.phase = 2;
      g.shake = 13;
      rainHard = 1;
      spark(g, b.x + b.w / 2, b.y + 60, 50, '#7fd8e8', 260, 1.0);
      banner('ABYSSAL FURY', 'THE DEEP IS ANGRY NOW', '#ff8a3d');
      say('boss');
    }
    if (!p || p.dead) return;
    if (b.state === 'idle') {
      b.cool -= dt;
      if (b.cool <= 0) pickAttack(b);
    } else if (b.state === 'tell') {
      if (b.t >= (b.dur || 0.55)) setBoss(b, 'act');
    } else if (b.state === 'act') {
      runAttack(g, b);
    } else if (b.state === 'rec') {
      if (b.t > (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.4, 0.75) : rand(0.85, 1.3);
      }
    }
  }

  function runAttack(g, b) {
    const p = g.player;
    const fast = b.enraged;
    const x = clamp(targetX(b), 80, g.level.width - 120);
    if (b.attack === 'crush') {
      if (!b.did && b.t > 0.26) {
        b.did = true;
        g.shake = 10;
        spark(g, x, g.level.groundY - 8, 18, '#7fd8e8', 170, 0.5);
        for (const q of partyAlive(g)) {
          if (q && onDeck(q) && Math.abs((q.x + q.w / 2) - x) < 48) hitPlayer(g, b.dmg, x, q);
        }
        say('hit');
        if (fast) spawnWave(x > g.level.width / 2 ? -1 : 1, true);
      }
      if (b.t > (fast ? 0.5 : 0.62)) { setBoss(b, 'rec'); b.dur = 0.45; }
    } else if (b.attack === 'tidal') {
      if (!b.fired && b.t > 0.12) {
        b.fired = 1;
        spawnWave(x > g.level.width / 2 ? -1 : 1, fast);
        say('cast');
      }
      if (b.t > (fast ? 0.55 : 0.7)) { setBoss(b, 'rec'); b.dur = 0.45; }
    } else if (b.attack === 'barrage') {
      const at = fast ? [0.12, 0.4, 0.68] : [0.15, 0.5, 0.85];
      const offs = [-95, 0, 95];
      for (let i = 0; i < at.length; i++) {
        if (!b['did' + i] && b.t > at[i]) {
          b['did' + i] = true;
          const sx = clamp(x + offs[i], 80, g.level.width - 100);
          spawnStrike(sx);
          say('cast');
        }
      }
      if (b.t > 1.1) { setBoss(b, 'rec'); b.dur = 0.5; }
    } else if (b.attack === 'spit') {
      const at = fast ? [0.1, 0.3, 0.5] : [0.12, 0.38];
      for (let i = 0; i < at.length; i++) {
        if (!b['did' + i] && b.t > at[i]) {
          b['did' + i] = true;
          const sx = b.x + 60, sy = b.y + 70;
          const tx = p ? p.x + p.w / 2 + rand(-26, 26) : b.x - 300;
          const ty = p ? p.y + 10 : g.level.groundY - 20;
          const dx = tx - sx, dy = ty - sy;
          const hyp = Math.max(1, Math.hypot(dx, dy));
          proj(g, {
            x: sx, y: sy, vx: dx / hyp * 300, vy: dy / hyp * 300,
            r: 7, dmg: b.dmg * 0.7, color: '#2a8a9a', team: 'enemy',
            life: 4, solid: false, kind: 'krakenspit'
          });
          say('cast');
        }
      }
      if (b.t > 0.8) { setBoss(b, 'rec'); b.dur = 0.5; }
    } else {
      setBoss(b, 'rec');
      b.dur = 0.4;
    }
  }

  // ---------------------------------------------------------------- update hooks
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.kraken) { if (!b.dead) krakenAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit) {
    if (b && b.kraken && (b.rise > 0 || b.dead || b.state === 'intro')) return;
    baseDamageBoss(g, b, dmg, srcX, crit);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.kraken) {
      if (b.dead) return;
      b.dead = true;
      b.hp = 0;
      stage = 'dying';
      deathT = DEATH_TIME;
      bubble = null;
      clearHazards();
      g.projectiles = [];
      g.shake = 16;
      g.bossDefeated = false;
      g.fogActive = false;
      if (g.run) { g.run.kraken = 'won'; g.run.krakenBeaten = true; }
      note('kraken-boss');
      banner('THE KRAKEN SINKS', 'THE STORM IS LOSING ITS GRIP', '#7fd8e8');
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 70, '#7fd8e8', 300, 1.6);
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 30, '#ffffff', 200, 1.0);
      say('bossdie');
      return;
    }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    if (stage === 'survive' || stage === 'emerge' || stage === 'fight') {
      if (g && g.run) g.run.kraken = 'failed';
    }
    basePlayerDie(g);
  };

  // the grabbed knight is held in place until the grip breaks
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    baseUpdatePlayer(g, dt, who);
    const p = who || (g && g.player);
    if (who && who !== g.player) return;
    if (grab && p && !p.dead) {
      p.x = grab.x;
      p.vx = 0;
    }
  };

  function step(g, dt) {
    if (!g || !g.player || !g.level) return;
    if (bolt > 0) bolt -= dt;
    boltT -= dt;
    if (boltT <= 0) {
      boltT = rainHard ? rand(2.5, 5) : rand(4, 8);
      bolt = 0.9;
      if (stage === 'survive' || stage === 'fight' || stage === 'emerge') say('thunder');
    }
    if (portal && stage === 'omen') portal.t += dt;

    if (stage === 'survive') stepSurvive(g, dt);
    else if (stage === 'emerge') {
      phaseT -= dt;
      if (g.boss) g.boss.rise = Math.max(0, g.boss.rise);
      if (phaseT <= 0 && g.boss) {
        g.boss.rise = 0;
        setBoss(g.boss, 'idle');
        g.boss.cool = 0.9;
        stage = 'fight';
        banner('THE KRAKEN', 'TERROR OF THE DROWNED DEPTHS', '#7fd8e8');
        say('boss');
      }
    } else if (stage === 'fight') {
      if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    } else if (stage === 'dying') {
      deathT -= dt;
      if (deathT <= 0) {
        if (g.boss) g.boss = null;
        stage = 'clearing';
        phaseT = CLEAR_TIME;
        loot = { x: g.player ? g.player.x : 400, y: g.level.groundY, opened: false };
        rainHard = 0;
        banner('THE CLOUDS BREAK', 'SOMETHING IS LEFT ON THE DECK', '#7fd8e8');
      }
    } else if (stage === 'clearing') {
      phaseT -= dt;
      if (phaseT <= 0) stage = 'loot';
      if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    } else if (stage === 'loot') {
      if (loot && loot.opened !== 'taken' && g.player) {
        const d = Math.abs((g.player.x + g.player.w / 2) - loot.x);
        if (d < 70) {
          loot.near = true;
          if (typeof K !== 'undefined' && K.interact()) giveMaw(g);
        } else loot.near = false;
      }
    } else if (stage === 'leaving') {
      phaseT -= dt;
      fade = Math.min(1, fade + dt / LEAVE_TIME);
      if (phaseT <= 0) leaveStorm(g);
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'play' && g.player && g.level) {
      if (stage === 'omen' && portal && !isArena(g.level) && typeof K !== 'undefined' && K.interact()) {
        const p = g.player;
        if (Math.abs((p.x + p.w / 2) - portal.x) < 90 && Math.abs((p.y + p.h) - portal.y) < 80) {
          enterStorm(g);
          endFrameInput();
          baseUpdate(dt);
          return;
        }
      }
    }
    baseUpdate(dt);
    const h = GAME;
    if (h && h.player && h.level && (stage === 'survive' || stage === 'emerge' || stage === 'fight' ||
      stage === 'dying' || stage === 'clearing' || stage === 'loot' || stage === 'leaving')) {
      step(h, dt);
    }
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (back && (stage === 'survive' || stage === 'emerge' || stage === 'fight')) {
      if (GAME && GAME.run) GAME.run.kraken = 'failed';
    }
    if (GAME && GAME.run && GAME.run.kraken === 'dormant' &&
        typeof GAME.run.krakenLevel === 'number' && i > GAME.run.krakenLevel) {
      GAME.run.kraken = 'missed';
    }
    stage = 'none';
    portal = null;
    back = null;
    hazards = [];
    loot = null;
    grab = null;
    bubble = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level || !mainLevel(i)) return;
    if (g.run.kraken === undefined) {
      const hit = Math.random() < ngChance(CHANCE);
      g.run.kraken = hit ? 'dormant' : 'none';
      if (hit) {
        const total = typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13;
        g.run.krakenLevel = 1 + Math.floor(Math.random() * Math.max(1, total - 3));
      }
    }
    if (g.run.kraken === 'dormant' && g.run.krakenLevel === i) placePortal(g);
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    stage = 'none';
    portal = null;
    back = null;
    hazards = [];
    loot = null;
    grab = null;
    bubble = null;
    fade = 0;
    baseStartNewGame();
  };

  // ---------------------------------------------------------------- art
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  function stormSky(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#07131b');
    grd.addColorStop(0.45, '#123540');
    grd.addColorStop(0.72, '#1d4c56');
    grd.addColorStop(1, '#0a1c22');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // heavy clouds, stacked in bands
    for (let band = 0; band < 3; band++) {
      for (let i = 0; i < 6; i++) {
        const x = ((i * 173 - g.cam.x * (0.06 + band * 0.04) + band * 90) % (W + 300)) - 150;
        const y = 4 + band * 22 + (i % 3) * 10;
        const w = 180 + (i % 4) * 50;
        ctx.globalAlpha = 0.55 - band * 0.1;
        rect(x, y, w, 30 - band * 4, band === 0 ? '#101c24' : band === 1 ? '#16262f' : '#1c303a');
        rect(x + 30, y - 8, w - 80, 12, band === 0 ? '#1a2a33' : '#22343e');
      }
    }
    ctx.globalAlpha = 1;

    // a cold glow on the horizon
    const hz = ctx.createLinearGradient(0, 210, 0, 300);
    hz.addColorStop(0, 'rgba(127,216,232,0)');
    hz.addColorStop(1, 'rgba(127,216,232,0.16)');
    ctx.fillStyle = hz;
    ctx.fillRect(0, 210, W, 90);

    // far wrecks: a broken hull, ribs and a leaning mast
    for (let i = 0; i < 4; i++) {
      const x = i * 310 - (g.cam.x * 0.3) % 310;
      if (x < -200 || x > W + 200) continue;
      const h = 54 + (i % 3) * 18;
      rect(x, 300 - h, 6, h, '#0a1a20');
      rect(x - 26, 300 - 26, 70, 10, '#0c2028');
      rect(x - 30, 300 - 34, 8, 18, '#0a1a20');
      for (let k = 0; k < 4; k++) rect(x - 22 + k * 16, 300 - 24, 3, 14, '#0a1a20');
      rect(x + 30, 300 - h - 10, 4, 26, '#0a1a20');
    }

    // the sea: layered hills of water, in front of the wrecks
    for (let layer = 0; layer < 4; layer++) {
      const base = 262 + layer * 10;
      ctx.globalAlpha = 0.92;
      const col = layer === 0 ? '#1a4a54' : layer === 1 ? '#143a44' : layer === 2 ? '#0e2b33' : '#0a2028';
      for (let x = -20; x < W + 20; x += 6) {
        const t = g.time * (0.7 + layer * 0.25) + x * 0.03 + layer;
        const y = base + Math.sin(t) * 4 + Math.sin(t * 2.3) * 2;
        rect(x, y, 6, 8, col);
        if (layer < 2 && Math.sin(t) > 0.85) rect(x, y - 1, 4, 1, '#bfeef6');
      }
    }
    ctx.globalAlpha = 1;
    // foam lines
    for (let i = 0; i < 26; i++) {
      const x = ((i * 91 + g.time * 18) % (W + 40)) - 20;
      const y = 268 + (i % 4) * 8;
      ctx.globalAlpha = 0.22;
      rect(x, y, 9, 2, '#cfeef4');
    }
    ctx.globalAlpha = 1;

    // a bolt when the sky opens
    if (bolt > 0.55) {
      const bx = 120 + ((g.time * 37) % (W - 240));
      ctx.globalAlpha = 0.7;
      let px = bx, py = 0;
      for (let i = 0; i < 8; i++) {
        const nx = px + (i % 2 ? 10 : -8);
        const ny = py + 18;
        rect(Math.min(px, nx), py, 3, ny - py, '#e8f8ff');
        px = nx; py = ny;
      }
      ctx.globalAlpha = 1;
    }

    // rain: slanted lines
    const n = rainHard ? 90 : 55;
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < n; i++) {
      const x = ((i * 71 + g.time * 320 * (1 + (i % 3) * 0.2)) % (W + 80)) - 40;
      const y = ((i * 53 + g.time * 520) % (H + 40));
      rect(x, y, 1, 7, '#9fc8d4');
    }
    ctx.globalAlpha = 1;

    // lightning
    if (bolt > 0.5) {
      ctx.globalAlpha = Math.min(0.16, bolt * 0.18);
      ctx.fillStyle = '#e8f8ff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function deckArt(g) {
    // wet planks over the stone floor
    const y = g.level.groundY;
    const x0 = g.cam.x;
    for (let x = Math.floor(x0 / 42) * 42; x < x0 + W + 42; x += 42) {
      rect(x, y, 40, 46, '#4a3a28');
      rect(x, y, 40, 3, '#6a5238');
      rect(x + 2, y + 8, 36, 1, '#3a2c1e');
      rect(x + 8, y + 20, 24, 1, '#3a2c1e');
    }
    rect(x0 - 2, y, W + 4, 4, '#7a5c3a');
    // a broken rail along the back of the deck
    for (let x = Math.floor(x0 / 96) * 96; x < x0 + W + 96; x += 96) {
      rect(x, y - 26, 5, 26, '#3a2c1e');
      rect(x, y - 26, 5, 2, '#5a4632');
    }
    rect(x0 - 2, y - 22, W + 4, 3, '#4a3a28');
    rect(x0 - 2, y - 22, W + 4, 1, '#6a5238');
    // foam washing over the boards
    for (let i = 0; i < 8; i++) {
      const x = x0 + ((i * 131 + g.time * 24) % (W + 60)) - 30;
      ctx.globalAlpha = 0.10;
      rect(x, y + 30 + (i % 3) * 7, 50, 3, '#bfeef6');
    }
    ctx.globalAlpha = 1;
  }

  function drawPortal(g) {
    if (!portal || stage !== 'omen' || isArena(g.level)) return;
    withCam(g, () => {
      const x = Math.round(portal.x), y = Math.round(portal.y);
      // a tear in the air, with a turning mouth of water at its foot
      ctx.globalAlpha = 0.55;
      rect(x - 46, y - 150, 92, 150, '#08141a');
      ctx.globalAlpha = 0.3;
      rect(x - 40, y - 150, 8, 150, '#2a8a9a');
      rect(x + 32, y - 150, 8, 150, '#2a8a9a');
      ctx.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const rr = 34 - i * 6;
        ctx.globalAlpha = 0.4 - i * 0.06;
        ctx.fillStyle = i % 2 ? '#5fc8d8' : '#2a8a9a';
        ctx.beginPath();
        ctx.ellipse(x, y - 6 + i * 2, rr, 9 - i, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 12; i++) {
        const a = portal.t * 1.6 + i * 0.55;
        const rx = x + Math.cos(a) * (28 - i * 1.6);
        const ry = y - 8 + Math.sin(a) * (9 - i * 0.5);
        rect(rx, ry, 3, 2, '#9fe8f4');
      }
      rect(x - 2, y - 130, 4, 100, 'rgba(127,216,232,0.22)');
      rect(x - 30, y - 150, 60, 2, 'rgba(127,216,232,0.25)');
      // the rain that follows it
      ctx.globalAlpha = 0.4;
      for (let i = 0; i < 20; i++) {
        const rx = x - 40 + (i * 29 + g.time * 160) % 80;
        const ry = y - 130 + (i * 41 + g.time * 260) % 130;
        rect(rx, ry, 1, 6, '#9fc8d4');
      }
      ctx.globalAlpha = 1;
      const d = Math.abs((g.player.x + g.player.w / 2) - x);
      if (d < 90) text(TOUCH_UI ? 'ENTER THE STORM' : 'E  ENTER THE STORM', x, y - 116, 7, '#bff2fa', 'center');
      else text('THE RAIN IS WARM HERE', x, y - 116, 6, '#6a8f9a', 'center');
    });
  }

  function krakenArt(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const rise = b.rise > 0 ? b.rise / EMERGE_TIME : 0;
    const sink = stage === 'dying' ? (1 - deathT / DEATH_TIME) : 0;
    const dy = Math.round(rise * 90 + sink * 50);
    const hurt = b.hurt > 0;
    const stone = hurt ? '#ffffff' : '#25606a';
    const light = hurt ? '#ffffff' : '#3f8a94';
    const dark = hurt ? '#ffffff' : '#13343c';
    const deep = hurt ? '#ffffff' : '#0a2228';
    const glow = b.enraged ? '#ffb36a' : '#d8fbff';
    const cx = x + b.w / 2;
    ctx.save();
    ctx.translate(0, dy);

    // the shadow of the thing under the water
    ctx.globalAlpha = 0.3;
    rect(x - 90, y + 30, b.w + 180, 150, '#06141a');
    ctx.globalAlpha = 1;

    // the mantle: a wet dome, wider at the bottom
    rect(x + 70, y - 26, b.w - 140, 26, light);
    rect(x + 44, y - 8, b.w - 88, 26, stone);
    rect(x + 22, y + 14, b.w - 44, 34, stone);
    rect(x + 8, y + 44, b.w - 16, 60, stone);
    rect(x + 2, y + 96, b.w - 4, 40, dark);
    rect(x + 70, y - 26, b.w - 140, 4, '#6ab8c2');
    rect(x + 30, y + 16, b.w - 60, 4, '#6ab8c2');
    // mantle spots
    for (let i = 0; i < 7; i++) {
      rect(x + 40 + (i * 53) % (b.w - 90), y + 30 + (i * 31) % 70, 8, 5, dark);
    }

    // the head: brow, sockets, eyes, beak
    rect(x + 26, y + 62, b.w - 52, 58, dark);
    rect(x + 40, y + 52, b.w - 80, 14, deep);
    rect(x + 34, y + 76, 74, 34, deep);
    rect(x + b.w - 108, y + 76, 74, 34, deep);
    const open = rise <= 0 ? 1 : Math.max(0, 1 - rise * 1.4);
    if (open > 0) {
      const h = Math.max(2, Math.round(18 * open));
      const ey = y + 84 + (17 - h / 2);
      rect(x + 42, ey, 58, h, glow);
      rect(x + b.w - 100, ey, 58, h, glow);
      rect(x + 60, ey, 12, h, '#101c20');
      rect(x + b.w - 82, ey, 12, h, '#101c20');
      ctx.globalAlpha = 0.18;
      rect(x + 34, ey - 4, 74, h + 8, glow);
      rect(x + b.w - 108, ey - 4, 74, h + 8, glow);
      ctx.globalAlpha = 1;
    }
    // the beak, a dark hook with teeth
    rect(x + 96, y + 112, b.w - 192, 14, deep);
    rect(x + 108, y + 126, b.w - 216, 22, '#0a1418');
    rect(x + 118, y + 130, b.w - 236, 14, '#050c10');
    for (let i = 0; i < 7; i++) {
      rect(x + 112 + i * 18, y + 126, 8, 9, light);
      rect(x + 112 + i * 18, y + 146, 8, 8, light);
    }
    // suckers on the head's sides
    for (let i = 0; i < 4; i++) {
      rect(x + 6, y + 92 + i * 14, 10, 6, light);
      rect(x + b.w - 16, y + 92 + i * 14, 10, 6, light);
    }

    // the tentacles that hold the ship: six chains, in front of the deck
    for (let i = 0; i < 6; i++) {
      const baseX = x - 60 + i * (b.w / 5);
      const sway = Math.sin(b.anim * 1.4 + i * 1.3) * 16;
      for (let k = 0; k < 8; k++) {
        const w = 20 - k * 2;
        const tx = baseX + sway * (k / 8) + Math.sin(b.anim * 2 + i + k) * 4;
        const ty = y + 150 + k * 13;
        rect(tx, ty, w, 15, k % 2 ? stone : dark);
        if (k % 3 === 0) rect(tx + 4, ty + 4, 5, 4, light);
      }
    }
    ctx.restore();
    if (b.enraged && !b.dead) {
      ctx.globalAlpha = 0.10 + Math.sin(g.time * 6) * 0.04;
      rect(x - 30, y, b.w + 60, 180, '#ff7a4a');
      ctx.globalAlpha = 1;
    }
  }

  function drawHazards(g) {
    withCam(g, () => {
      const lv = g.level;
      for (const h of hazards) {
        if (h.type === 'strike') {
          const k = clamp(h.t / h.warn, 0, 1);
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = '#2a8a9a';
          ctx.beginPath();
          ctx.ellipse(h.x, lv.groundY - 2, 34, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          rect(h.x - 20, lv.groundY - 8, 40, 2, '#7fd8e8');
          if (h.hit) {
            const drop = Math.min(1, (h.t - h.warn) * 6);
            const top = lv.groundY - 10 - 150 * drop;
            for (let k2 = 0; k2 < 9; k2++) {
              const w = 30 - k2 * 2.4;
              const tx = h.x + Math.sin(h.t * 9 + k2 * 0.7) * (3 + k2) - w / 2;
              const ty = top + k2 * 17 * drop;
              rect(tx, ty, w, 18, k2 % 2 ? '#25606a' : '#13343c');
              rect(tx + 2, ty, w - 4, 2, '#3f8a94');
              if (k2 % 2 === 0) rect(tx + w / 2 - 2, ty + 6, 5, 4, '#7fd8e8');
            }
            ctx.globalAlpha = 0.3;
            rect(h.x - 26, lv.groundY - 8, 52, 6, '#bff2fa');
            ctx.globalAlpha = 1;
          } else {
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = '#0a2228';
            ctx.beginPath();
            ctx.ellipse(h.x, lv.groundY - 2, 30, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.4 + k * 0.3;
            ctx.strokeStyle = '#7fd8e8';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(h.x, lv.groundY - 2, 30, 7, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
            rect(h.x - 1, lv.groundY - 60, 2, 56, 'rgba(127,216,232,0.18)');
          }
        } else if (h.type === 'sweep') {
          ctx.globalAlpha = h.t < h.warn ? 0.2 : 0.6;
          rect(h.dir > 0 ? h.x - 50 : h.x - 6, lv.groundY - 46, 56, 46, '#25606a');
          rect(h.dir > 0 ? h.x - 50 : h.x - 6, lv.groundY - 46, 56, 4, '#7fd8e8');
          ctx.globalAlpha = 1;
          if (h.t < h.warn) {
            const a = 1 - h.t / h.warn;
            ctx.globalAlpha = 0.25 + a * 0.3;
            rect(40, lv.groundY - 40, lv.width - 80, 3, '#7fd8e8');
            ctx.globalAlpha = 1;
          }
        } else if (h.type === 'wave') {
          const k = h.t < h.warn ? h.t / h.warn : 1;
          if (h.t < h.warn) {
            ctx.globalAlpha = 0.2 + k * 0.3;
            rect(h.dir > 0 ? 20 : lv.width - 30, lv.groundY - 70, 10, 70, '#bff2fa');
            ctx.globalAlpha = 1;
          } else {
            for (let i = 0; i < 5; i++) {
              rect(h.x - 12 + i * 4, lv.groundY - 46 + i * 2, 20 - i * 3, 46, i % 2 ? '#5fc8d8' : '#2a8a9a');
            }
            rect(h.x - 14, lv.groundY - 48, 26, 4, '#d8fbff');
          }
        } else if (h.type === 'grab') {
          const k = clamp(h.t / h.warn, 0, 1);
          ctx.globalAlpha = 0.25 + k * 0.3;
          ctx.fillStyle = '#7fd8e8';
          ctx.beginPath();
          ctx.ellipse(h.x, lv.groundY - 4, 22 + k * 6, 6 + k * 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          if (!h.hit) text('!', h.x, lv.groundY - 34, 10, '#d8fbff', 'center');
        }
      }
      if (grab) {
        for (let i = 0; i < 4; i++) {
          const w = 12 - i * 2;
          rect(grab.x + 4 - w / 2, lv.groundY - 12 - i * 12, w, 14, i % 2 ? '#25606a' : '#13343c');
        }
        text('GRABBED  ·  BREAK FREE', grab.x, lv.groundY - 70, 7, '#ffb0a4', 'center');
      }
    });
  }

  function drawLoot(g) {
    if (!loot || loot.opened === 'taken') return;
    withCam(g, () => {
      const x = Math.round(loot.x), y = Math.round(loot.y);
      // a soft light on the wet boards
      ctx.globalAlpha = 0.22 + Math.sin(g.time * 3) * 0.05;
      ctx.fillStyle = '#7fd8e8';
      ctx.beginPath();
      ctx.ellipse(x, y - 4, 52, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // a low plinth of wreck stone
      rect(x - 26, y - 10, 52, 8, '#2a3a3a');
      rect(x - 22, y - 14, 44, 5, '#3f5a5a');
      // the maw itself: a dark jaw with two rows of teeth
      rect(x - 26, y - 26, 52, 10, '#13343c');
      rect(x - 26, y - 26, 52, 2, '#2a6a72');
      rect(x - 22, y - 30, 44, 5, '#0a2228');
      for (let i = 0; i < 6; i++) {
        rect(x - 22 + i * 8, y - 32, 4, 5, '#d8e8e8');
        rect(x - 22 + i * 8, y - 18, 4, 5, '#d8e8e8');
      }
      rect(x + 24, y - 24, 10, 5, '#0a2228');
      rect(x + 32, y - 22, 6, 3, '#5fc8d8');
      if (loot.near) text(TOUCH_UI ? "TAKE KRAKEN'S MAW" : "E  TAKE KRAKEN'S MAW", x, y - 48, 7, '#d8fbff', 'center');
    });
  }

  function drawBubble(g) {
    if (!bubble || bubble.t <= 0 || !g.player) return;
    const p = g.player;
    const w = Math.max(120, textWidth(bubble.text, 6) + 16);
    const x = p.x + 6 - g.cam.x;
    const y = p.y - 28;
    rect(x - w / 2, y - 12, w, 16, 'rgba(9,11,17,0.9)');
    rect(x - w / 2, y - 12, 2, 16, '#7fd8e8');
    text(bubble.text, x, y - 8, 6, '#d8fbff', 'center');
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!isArena(g.level)) {
      baseDrawBackground(g);
      if (stage === 'omen' && g.level) {
        // a warning sky over the road
        ctx.globalAlpha = 0.6;
        for (let i = 0; i < 4; i++) {
          const x = ((i * 210 - g.cam.x * 0.2) % (W + 260)) - 130;
          rect(x, 0, 260, 34, '#1a2830');
          rect(x + 40, 24, 180, 18, '#152028');
        }
        ctx.globalAlpha = 1;
        if (bolt > 0.5) {
          ctx.globalAlpha = Math.min(0.12, bolt * 0.14);
          ctx.fillStyle = '#e8f8ff';
          ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1;
        }
      }
      return;
    }
    stormSky(g);
    deckArt(g);
  };

  const baseDrawGate = drawGate;
  drawGate = function (g, open) {
    if (!isArena(g.level)) { baseDrawGate(g, open); return; }
    const x = Math.round(g.level.gate.x), y = Math.round(g.level.gate.y);
    rect(x - 6, y - 46, 60, 124, '#12262c');
    rect(x - 2, y - 42, 52, 116, '#1b3c44');
    rect(x - 2, y - 42, 52, 2, '#2a6a72');
    for (let i = 0; i < 5; i++) rect(x + 6, y - 34 + i * 20, 36, 1, '#2a4a52');
    rect(x + 18, y - 50, 12, 4, '#3f6a74');
    text('NO WAY BACK', x + 24, y + 82, 6, '#3f6a74', 'center');
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.kraken) {
      if (b.dead && stage !== 'dying') return;
      krakenArt(g, b);
      return;
    }
    baseDrawBoss(g, b);
  };

  const baseDrawProjectiles = drawProjectiles;
  drawProjectiles = function (g) {
    baseDrawProjectiles(g);
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead || pr.kind !== 'krakenspit') continue;
      const x = Math.round(pr.x - g.cam.x), y = Math.round(pr.y);
      rect(x - 7, y - 7, 14, 14, '#0a2a30');
      rect(x - 5, y - 5, 10, 10, '#2a8a9a');
      rect(x - 2, y - 3, 4, 4, '#d8fbff');
      ctx.globalAlpha = 0.25;
      rect(x - 11, y - 11, 22, 22, '#5fc8d8');
      ctx.globalAlpha = 1;
    }
  };

  // the maw in the knight's hand
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead || !g.run || !g.run.equipped) return;
    const w = g.run.equipped.weapon;
    if (!w || w.base !== 'krakenmaw') return;
    const L = Math.max(18, 24 * (g.stats.reach || 1));
    let rot = -1.2;
    let hx = 10, hy = 12;
    if (p.state === 'attack') {
      const prog = clamp(p.t / p.dur, 0, 1);
      rot = lerp(-1.5, 1.2, prog);
      hx = 9;
    }
    ctx.save();
    ctx.translate(Math.round(p.x) + (p.face > 0 ? 0 : p.w), Math.round(p.y));
    ctx.scale(p.face, 1);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(rot);
    // the dark jaw
    rect(2, -3, 4, 6, '#0a2228');
    rect(4, -4, L, 8, '#13343c');
    rect(4, -4, L, 2, '#2a6a72');
    for (let i = 0; i < 5; i++) {
      rect(7 + i * 5, -6, 3, 4, '#d8e8e8');
      rect(7 + i * 5, 3, 3, 4, '#d8e8e8');
    }
    // a wet, living sheen
    ctx.globalAlpha = 0.28;
    rect(4, -5, L, 10, '#5fc8d8');
    ctx.globalAlpha = 1;
    if (p.state === 'attack') {
      ctx.globalAlpha = 0.2;
      rect(4, -8, L + 4, 16, '#7fd8e8');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.restore();
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level || !g.player) return;
    if (g.mode !== 'play' && g.mode !== 'paused') return;
    if (isArena(g.level)) {
      drawHazards(g);
      drawLoot(g);
      if (fade > 0) {
        ctx.globalAlpha = fade * 0.9;
        ctx.fillStyle = '#e8f8ff';
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    }
    drawPortal(g);
    drawBubble(g);
    // the storm flash over the play area, but never over the HUD
    if (isArena(g.level) && bolt > 0.6) {
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  };

  // ---------------------------------------------------------------- test hooks
  window.__kraken = {
    chance: CHANCE,
    get stage() { return stage; },
    get active() { return !!(back || (GAME && GAME.level && isArena(GAME.level))); },
    get portal() { return portal ? { x: portal.x, y: portal.y } : null; },
    get seen() { return !!(GAME && GAME.run && GAME.run.krakenSeen); },
    get survived() { return !!(GAME && GAME.run && GAME.run.krakenSurvived); },
    get bossSeen() { return !!(GAME && GAME.run && GAME.run.krakenBoss); },
    get beaten() { return !!(GAME && GAME.run && GAME.run.krakenBeaten); },
    get maw() { return !!(GAME && GAME.run && GAME.run.krakenMaw); },
    get boss() { return !!(GAME && GAME.boss && GAME.boss.kraken && !GAME.boss.dead); },
    get hazards() { return hazards.map(h => h.type); },
    get grabbed() { return !!grab; },
    get loot() { return loot ? { x: loot.x, opened: loot.opened } : null; },
    get arena() { return !!(GAME && GAME.level && isArena(GAME.level)); },
    place() { return placePortal(GAME); },
    enter() { return enterStorm(GAME); },
    attack(name) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.kraken || b.dead) return false;
      b.rise = 0; b.state = 'tell'; b.attack = name; b.t = 0; b.dur = 0.02;
      b.did = false; b.fired = 0;
      for (let i = 0; i < 3; i++) { b['did' + i] = false; }
      return true;
    },
    calm() { nextHz = 999; return true; },
    clearHazards() { clearHazards(); return true; },
    spawn(type) {
      const g = GAME;
      if (!g || !g.player) return false;
      if (type === 'strike') spawnStrike(g.player.x + 20);
      else if (type === 'sweep') spawnSweep();
      else if (type === 'wave') spawnWave(1, false);
      else if (type === 'grab') spawnGrab(g);
      return true;
    },
    tick(n, dt) { for (let i = 0; i < (n || 1); i++) update(dt || 1 / 60); },
    hurt(n) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.kraken || b.dead) return false;
      b.rise = 0; b.state = 'idle';
      damageBoss(g, b, n || 100, b.x, false);
      return true;
    },
    take() { return giveMaw(GAME); },
    leave() { return leaveStorm(GAME); },
    clear() {
      stage = 'none'; portal = null; back = null; hazards = []; loot = null; grab = null;
      if (GAME && GAME.run) {
        GAME.run.kraken = 'none'; GAME.run.krakenSeen = false; GAME.run.krakenSurvived = false;
        GAME.run.krakenBoss = false; GAME.run.krakenBeaten = false; GAME.run.krakenMaw = false;
      }
    }
  };
})();
