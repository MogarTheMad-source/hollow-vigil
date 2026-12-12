/* Hollow Vigil: the Pelican.
   One run in a hundred, a UNSC dropship falls out of the sky, takes the knight
   aboard and drops him on Reach. Help the green soldier hold the line, put the
   Elite Zealot down, take the rifle, and ride home. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof createBoss !== 'function' || typeof updateBoss !== 'function') return;

  const CHANCE = 0.01;
  const ZDMG = 1.10;      // the Zealot's blows are ten percent heavier
  const ZEALOT_HP = 468;  // the shipped baseline, before the event upgrade
  const ZEALOT_DMG = 20;  // the shipped baseline, before the event upgrade
  const ZEALOT_BUFF = 1.30; // one permanent 30% step, never stacked
  const BATTLE_NAME = 'Reach: The Last Line';
  const ARRIVE_TIME = 1.7;
  const ABDUCT_TIME = 2.4;
  const INTRO_TIME = 2.6;
  const DEATH_TIME = 3.0;
  const LEAVE_TIME = 3.0;

  let stage = 'none';   // none | arrive | abduct | battle | zealot | dying | reward | leaving
  let back = null;
  let pelican = null;   // { x, y, t, hatch }
  let lift = 0;
  let arriveT = 0;
  let abductT = 0;
  let introT = 0;
  let deathT = 0;
  let leaveT = 0;
  let wave = 0;         // 0..4 waves, then the zealot
  let waveT = 0;
  let waveGap = 0;
  let chief = null;     // the ally in the field
  let chiefShot = 0;
  let bubble = null;
  let lineT = 0;
  let lineStep = 0;
  let zealot = null;
  let grenade = null;
  let shieldHit = 0;
  let rewardGiven = false;
  let covShotCount = 0;      // plasma pistol bursts, for the event tester
  let covWaveLeader = null;  // the Elite a set of Grunts follows
  let zealotFlips = 0;       // the sword phase may start only once
  let handoffDone = false;   // the rifle is a gift at the start, once per event
  let saidSky = false;       // the second line waits for the first to clear

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.8, color: c || '#8fe8ff' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function mainLevel(i) {
    return typeof LEVELS !== 'undefined' && !!LEVELS[i] && !!LEVELS[i].name;
  }

  function isBattle(lv) {
    return !!(lv && lv.def && lv.def.name === BATTLE_NAME);
  }

  // ---------------------------------------------------------------- the field
  function battleLevel(g) {
    const groundY = 300;
    const width = 1700;
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      { x: 0, y: groundY, w: width, h: 74, g: true },
      { x: width, y: -400, w: 80, h: H + 800, wall: true }
    ];
    for (const px of [250, 560, 900, 1180]) {
      plats.push({ x: px, y: 252, w: 110, h: 14, oneway: true });
    }
    plats.push({ x: 420, y: 210, w: 90, h: 12, oneway: true });
    plats.push({ x: 1040, y: 206, w: 90, h: 12, oneway: true });
    return {
      index: g.levelIndex,
      def: {
        name: BATTLE_NAME,
        sky: ['#2a3a4a', '#5a6a72'],
        far: '#3a4a52', mid: '#4a5a60',
        stone: '#5a6a6a', stoneDark: '#2e3a3c', top: '#8a9a96',
        accent: '#8fe8ff'
      },
      width, groundY,
      plats, grounds: [plats[1]], deco: [],
      arenaStart: width + 900,
      spawn: { x: 120, y: groundY - 40 },
      ember: { x: 170, y: groundY - 24, used: false },
      chests: [],
      gate: { x: 52, y: groundY - 78 },
      gateOpen: false,
      boss: null
    };
  }

  function makeChief(g) {
    const p = g.player;
    return {
      x: p.x + 40, y: p.y, w: 14, h: 24, face: 1,
      hp: 400, maxHp: 400, shootT: 0.8, anim: 0, muzzle: 0, aim: 0, tgt: null, atk: 0,
      // his own shield: a separate pool on his own body, never the Zealot's
      shield: 120, maxShield: 120, shieldT: 0, shieldFlash: 0
    };
  }

  function enterBattle(g) {
    if (!g || !g.run || !g.player || !g.level) return false;
    if (isBattle(g.level)) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, gateOpen: g.level.gateOpen,
      x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = battleLevel(g);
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
    g.cam.x = 0;
    g.shake = 8;
    chief = makeChief(g);
    // Chief says his line and puts the rifle in every knight's pack.
    handoffDone = false;
    saidSky = false;
    if (!handoffDone) { handoffDone = true; handoffRifle(g); }
    zealot = null;
    grenade = null;
    wave = 0;
    waveT = 0;
    waveGap = 1.2;
    rewardGiven = false;
    stage = 'battle';
    g.run.pelican = 'active';
    g.run.pelicanSeen = true;
    g.run.pelicanChief = true;
    banner('REACH: THE LAST LINE', 'HELP THE GREEN SOLDIER HOLD THE LINE', '#8fe8ff');
    bubble = { text: 'Here, take this.', t: 3.6 };
    note('pelican-abduct');
    note('pelican-chief');
    say('boss');
    return true;
  }

  function leaveBattle(g) {
    if (!g || !back) return false;
    const s = back;
    back = null;
    stage = 'none';
    chief = null;
    zealot = null;
    grenade = null;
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
    g.run.pelican = 'won';
    banner('THE PELICAN SETS YOU DOWN', 'BACK ON THE ROAD  ·  THE RIFLE IS YOURS', '#8fe8ff');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- the reward
  // The MA5 comes over at the start of the battle. Each knight gets their own
  // copy in their own pack; a knight who already has one keeps that exact item.
  function handoffRifle(g) {
    if (!g || !g.run) return false;
    const party = [g.player, g.p2, g.p3, g.p4].filter(Boolean);
    let gave = false;
    for (const p of party) {
      const run = p.run || g.run;
      if (!run || !run.inventory) continue;
      let rifle = run.inventory.find(it => it && it.kind === 'weapon' && it.base === 'ma5');
      if (!rifle) {
        rifle = ma5Item();
        run.inventory.push(rifle);
        gave = true;
      }
      run.ma5Mag = 32;
      run.ma5Reload = 0;
    }
    if (gave) {
      if (g.player) msg(g, 'MA5 ASSAULT RIFLE  ·  32 ROUNDS', '#8fe8ff');
      say('pickup');
    }
    return gave;
  }

  function ma5Item() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'ma5',
      firearm: true, name: 'MA5 Assault Rifle', dmg: 18, spd: 1.0, reach: 1.0,
      pelican: true, desc: 'UNSC issue. Thirty-two rounds. The green soldier did not say goodbye.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'ma5', kind: 'weapon', name: 'MA5 Assault Rifle', source: 'THE PELICAN',
    desc: 'UNSC issue. Thirty-two rounds. The green soldier did not say goodbye.', make: ma5Item
  });

  function giveReward(g) {
    if (!g || !g.run || rewardGiven) return false;
    rewardGiven = true;
    g.run.pelicanMaw = true;
    g.run.pelicanRifle = true;
    g.run.chief = true;
    g.run.chiefOn = true;
    let rifle = g.run.inventory.find(it => it && it.base === 'ma5');
    if (!rifle) {
      rifle = ma5Item();
      g.run.inventory.push(rifle);
    }
    equipItem(g, rifle);
    g.run.boons.hp += 10;
    g.run.boons.dmg += 1;
    refreshStats();
    if (g.player) {
      g.player.hp = g.player.maxHp;
      g.player.mp = g.player.maxMp;
    }
    note('pelican-ma5');
    try { if (window.__save && window.__save.save) window.__save.save(); } catch (e) { /* no save */ }
    banner('MA5 ASSAULT RIFLE', 'MASTER CHIEF CAN BE SUMMONED  ·  THE PELICAN IS WAITING', '#8fe8ff');
    say('pickup');
    return true;
  }

  // ---------------------------------------------------------------- the waves
  const COVENANT = [
    { type: 'husk', name: 'GRUNT', color: '#8a7a4a', accent: '#5a4a2a', hp: 0.8, dmg: 0.8 },
    { type: 'husk', name: 'JACKAL', color: '#6a7a5a', accent: '#3a4a2a', hp: 1.0, dmg: 0.9 },
    { type: 'brute', name: 'ELITE', color: '#5a4a8a', accent: '#2a1a4a', hp: 1.3, dmg: 1.1 }
  ];

  // The old waves held 4, 4, 5, 5 and 5 soldiers. Each one now holds four
  // more. The mixes stay inside the old three ranks, but each wave has its
  // own shape: a Grunt line, a Jackal screen, then Elites in growing numbers.
  const WAVE_MIX = [
    { grunt: 4, jackal: 4, elite: 0 },
    { grunt: 5, jackal: 3, elite: 0 },
    { grunt: 3, jackal: 3, elite: 3 },
    { grunt: 2, jackal: 3, elite: 4 },
    { grunt: 1, jackal: 3, elite: 5 }
  ];

  function waveKinds(w) {
    const mix = WAVE_MIX[w] || WAVE_MIX[WAVE_MIX.length - 1];
    const out = [];
    for (const name of ['GRUNT', 'JACKAL', 'ELITE']) {
      const n = mix[name.toLowerCase()] || 0;
      for (let i = 0; i < n; i++) out.push(COVENANT.find(k => k.name === name));
    }
    return out;
  }

  function spawnWave(g) {
    const kinds = waveKinds(wave);
    const lv = g.levelIndex || 0;
    const squad = [];
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i];
      // five columns and two ranks, all inside the deck and away from the gate
      const x = clamp(920 + (i % 5) * 130 + Math.floor(i / 5) * 70 + rand(-18, 18), 120, g.level.width - 100);
      const e = createEnemy(kind.type, x, g.level.groundY, lv);
      e.covenant = true;
      e.covName = kind.name;
      e.covType = kind.name === 'GRUNT' ? 'grunt' : (kind.name === 'JACKAL' ? 'jackal' : 'elite');
      e.covWave = wave + 1;
      e.color = kind.color;
      e.accent = kind.accent;
      e.hp = Math.round(e.hp * kind.hp * (1 + wave * 0.12));
      e.maxHp = e.hp;
      e.dmg = Math.round(e.dmg * kind.dmg);
      e.gold = 4 + wave;
      e.covCool = rand(0.5, 1.5);
      e.covAim = 0;
      e.covMood = 0;
      e.covShots = 0;
      e.covWobble = rand(0, 6);
      e.covLeader = null;
      e.covBroke = false;
      e.covFearCool = 0;
      squad.push(e);
      g.enemies.push(e);
    }
    // the Grunts follow the biggest soldier in their own wave
    covWaveLeader = squad.find(e => e.covType === 'elite') || null;
    for (const e of squad) if (e.covType === 'grunt') e.covLeader = covWaveLeader;
    wave++;
    waveT = 0;
    banner(wave <= 2 ? 'HOLD THE PERIMETER' : 'THE ASSAULT', 'WAVE ' + wave + '  ·  COVENANT INBOUND', '#8fe8ff');
    say('boss');
  }

  // ---------------------------------------------------------------- Covenant
  // A wave enemy picks a target from the whole field: either knight, and
  // Master Chief too. The nearest is usual, but not every Grunt agrees.
  function covTarget(g, e) {
    const picks = [];
    for (const p of pelicanParty(g)) {
      if (p && !p.dead) picks.push({ p: p, x: p.x + p.w / 2, kind: 'knight' });
    }
    if (chief && !chief.dead) picks.push({ p: chief, x: chief.x + chief.w / 2, kind: 'chief' });
    if (!picks.length) return null;
    picks.sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x));
    if (picks.length > 1 && Math.random() < 0.3) return picks[1];
    return picks[0];
  }

  // a green plasma pistol bolt, aimed at the chosen body
  function covShoot(g, e, tgt) {
    if (!e || e.dead || !tgt) return false;
    const sx = e.x + e.w / 2 + (e.face > 0 ? 7 : -7);
    const sy = e.y + 12;
    const tx = tgt.kind === 'chief' ? chief.x + chief.w / 2 : tgt.p.x + tgt.p.w / 2;
    const ty = tgt.kind === 'chief' ? chief.y + chief.h * 0.45 : tgt.p.y + tgt.p.h * 0.45;
    const a = Math.atan2(ty - sy, tx - sx) + rand(-0.025, 0.025);
    proj(g, {
      x: sx, y: sy, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
      r: 3, dmg: Math.max(2, Math.round(e.dmg * 0.62)),
      color: '#7dff6a', team: 'enemy', life: 2.1, solid: false,
      kind: 'covplasma', cov: true
    });
    e.muzzle = 0.14;
    e.covShots = (e.covShots || 0) + 1;
    covShotCount++;
    spark(g, sx, sy, 5, '#7dff6a', 110, 0.2);
    say('cast');
    return true;
  }

  function covStep(g, e, dt) {
    if (e.dead) return;
    if (e.iframes > 0) e.iframes -= dt;
    if (e.hurt > 0) e.hurt -= dt;
    if (e.muzzle > 0) e.muzzle -= dt;
    e.t += dt;
    e.anim += dt;
    e.vx = 0;

    const tgt = covTarget(g, e);
    if (!tgt) {
      e.vy += (g.level.gravity || GRAV) * dt;
      moveEntity(e, dt, g.level.plats);
      return;
    }
    const center = e.x + e.w / 2;
    const tx = tgt.kind === 'chief' ? chief.x + chief.w / 2 : tgt.p.x + tgt.p.w / 2;
    const dx = tx - center;
    const ad = Math.abs(dx);
    e.face = sign(dx) || e.face;

    if (e.covFearCool > 0) e.covFearCool -= dt;
    // an Elite falls, and each Grunt loses its nerve once for a moment
    if (e.covType === 'grunt' && e.covLeader && e.covLeader.dead && !e.covBroke && e.covMood <= 0 && Math.random() < 0.6) {
      e.covMood = rand(1.4, 2.8);
      e.covRegroup = 0;
      e.covBroke = true;
      e.state = 'idle';
      e.t = 0;
    }
    // a hurt Grunt may bolt for a step or two, but never in a loop
    if (e.covType === 'grunt' && e.covMood <= 0 && e.covFearCool <= 0 && e.hp < e.maxHp * 0.4 && Math.random() < 0.006) {
      e.covMood = rand(0.7, 1.3);
      e.covFearCool = 8;
    }

    if (e.covMood > 0) {
      // panic: turn, run, cower a little. It always ends, then they regroup.
      e.covMood -= dt;
      if (e.state !== 'cower') e.state = 'panic';
      e.vx = -(sign(dx) || 1) * e.speed * 1.25;
      if (e.state === 'panic' && e.t > 0.4 && Math.random() < 0.006) { e.state = 'cower'; e.t = 0; e.vx = 0; }
      if (e.state === 'cower' && e.t > 0.4) { e.state = 'panic'; e.t = 0; }
      if (e.covMood <= 0) { e.covMood = 0; e.covRegroup = 0.9; e.state = 'regroup'; e.t = 0; }
    } else if (e.covRegroup > 0) {
      // step back into the line, then fight again
      e.covRegroup -= dt;
      e.state = 'regroup';
      if (ad > 160) e.vx = (sign(dx) || 1) * e.speed * 0.9;
      e.covCool = Math.max(e.covCool, 0.2);
      if (e.covRegroup <= 0) { e.covRegroup = 0; e.state = 'idle'; e.covCool = rand(0.4, 0.9); }
    } else if (e.state === 'aim') {
      e.covAim -= dt;
      if (e.covAim <= 0) {
        covShoot(g, e, tgt);
        e.state = 'idle';
        e.t = 0;
        e.covCool = e.covType === 'grunt' ? rand(0.75, 1.5) : rand(1.0, 1.9);
      }
    } else {
      // move like the rank they are
      if (e.covType === 'grunt') {
        const want = 145 + (e.covWobble * 11) % 55;
        if (ad > want + 40) e.vx = (sign(dx) || 1) * e.speed;
        else if (ad < want - 45) e.vx = -(sign(dx) || 1) * e.speed * 0.8;
        else e.vx = (sign(dx) || 1) * e.speed * 0.22 * Math.sin(e.anim * 2.4 + e.covWobble);
        if (e.onGround && Math.random() < 0.008) e.vy = -190;    // a nervous hop
      } else if (e.covType === 'elite') {
        if (ad > 120) e.vx = (sign(dx) || 1) * e.speed;
        else if (ad < 58) e.vx = -(sign(dx) || 1) * e.speed * 0.55;
      } else {
        if (ad > 230) e.vx = (sign(dx) || 1) * e.speed;
        else if (ad < 140) e.vx = -(sign(dx) || 1) * e.speed * 0.7;
      }
      e.covCool -= dt;
      if (e.covCool <= 0 && ad < 380) {
        e.state = 'aim';
        e.t = 0;
        e.covAim = e.covType === 'grunt' ? 0.22 : 0.30;
      }
    }

    e.vy += (g.level.gravity || GRAV) * dt;
    if (e.state === 'aim' || e.state === 'regroup') e.vx *= 0.3;
    moveEntity(e, dt, g.level.plats);
    e.x = clamp(e.x, 60, g.level.width - 80);
    if (e.y > H + 240) e.dead = true;
  }

  function startZealot(g) {
    stage = 'zealot';
    introT = INTRO_TIME;
    const def = {
      name: 'Elite Zealot', ai: 'zealot', color: '#8a5aff',
      hp: Math.round(ZEALOT_HP * ZEALOT_BUFF * (1 + (g.levelIndex || 0) * 0.05)),
      dmg: Math.round((ZEALOT_DMG + Math.floor((g.levelIndex || 0) * 1.2)) * ZEALOT_BUFF),
      w: 54, h: 92, x: g.level.width - 360, y: g.level.groundY - 92
    };
    const b = createBoss(def, g.levelIndex);
    b.zealot = true;
    b.shield = 260;
    b.maxShield = 260;
    b.shieldT = 0;
    b.rise = INTRO_TIME;
    b.state = 'intro';
    b.attack = 'sword';
    b.phaseFlips = 0;
    b.rollSeen = 0;
    b.lastAttack = '';
    b.prevAttack = '';
    b.history = [];
    b.attackRead = 0;
    b.punishT = 0;
    b.lastFlasks = null;
    b.parryT = 0;
    b.hookHit = false;
    b.moveT = 0;
    b.strafe = 1;
    b.walkT = 0;
    b.chargeT = 0;
    b.lungeT = 0;
    g.boss = b;
    g.bossIntro = 0;
    g.fogActive = false;
    zealot = b;
    g.run.pelicanZealot = true;
    note('pelican-zealot');
    banner('ELITE ZEALOT', 'THE COVENANT COMMANDER HAS COME FOR THE SHIP', '#8a5aff');
    bubble = { text: 'Oh, you have got to be kidding me.', t: 4.0 };
    say('boss');
  }

  function targetX(b) {
    const p = GAME && GAME.player;
    return p ? p.x + p.w / 2 : b.x - 200;
  }

  // How far the Zealot stands from a target, in pixels.
  function zealotGap(b, p) {
    if (!p) return 999;
    return Math.abs((p.x + p.w / 2) - (b.x + b.w / 2));
  }

  // Each attack has its own wind-up, so the player can read it and answer.
  function zealotTell(a, fast) {
    const base = {
      backhand: 0.30, sword: 0.50, sweep: 0.62, lunge: 0.45,
      charge: 0.72, plasma: 0.50, grenade: 0.55, recharge: 0.70,
      // the wider deck: quick closers, a late heavy blow, and sword chains
      dash: 0.26, thrust: 0.30, combo: 0.36, feint: 0.85,
      spin: 0.56, leap: 0.60, flurry: 0.30, guard: 0.34, reposition: 0.20,
      // the six new tools: pull, ground break, blink, mines, beam, counter
      hook: 0.52, quake: 0.68, blink: 0.42, mines: 0.62, beam: 0.72,
      parry: 0.24, riposte: 0.10
    }[a] || 0.5;
    return fast ? base * 0.78 : base;
  }

  // The player's distance decides the deck: close answers, gap closers and
  // ranged pressure. Recent dodges change the weights toward late and wide
  // blows. The previous attack is removed, so a pattern cannot repeat back to
  // back and the fight cannot settle into a loop.
  function pickAttack(b, p) {
    const d = zealotGap(b, p);
    const near = d < 105, mid = d < 260;
    const rolled = (b.rollSeen || 0) > 0;
    const lowShield = b.shield < b.maxShield * 0.4;
    const read = (b.attackRead || 0) > 0;
    const punish = (b.punishT || 0) > 0;
    const deck = [];
    const add = (a, w) => {
      if (!w || w <= 0 || b.lastAttack === a) return;
      if (b.prevAttack === a) w *= 0.35;
      if (b.history && b.history.indexOf(a) >= 0) w *= 0.55;
      deck.push({ a: a, w: w });
    };
    if (near) {
      add('sword', 2.2); add('backhand', 2.4); add('combo', 2.8);
      add('thrust', 1.8); add('sweep', 1.8); add('spin', 1.2);
      add('guard', lowShield ? 1.8 : 0.6); add('reposition', 0.5);
      add('quake', 1.7); add('parry', read ? 2.8 : 0.35);
      add('blink', 0.9);
      if (b.enraged) { add('flurry', 3.4); add('spin', 1.6); add('leap', 0.8); add('quake', 1.2); }
      if (rolled) { add('spin', 2.5); add('sweep', 2.2); add('feint', 1.2); add('quake', 1.4); }
      if (punish) { add('hook', 2.4); add('quake', 1.8); add('blink', 1.6); }
    } else if (mid) {
      add('lunge', 2.4); add('dash', 2.2); add('sword', 1.2);
      add('plasma', 2.0); add('feint', 1.9); add('leap', 1.5);
      add('sweep', 1.0); add('grenade', 0.8); add('guard', 0.8);
      add('hook', 2.8); add('blink', 2.0); add('mines', 2.2); add('beam', 2.2); add('quake', 1.4);
      if (b.enraged) { add('dash', 1.6); add('plasma', 1.4); add('flurry', 1.0); add('hook', 1.2); }
      if (rolled) { add('feint', 2.8); add('dash', 1.6); add('leap', 1.5); add('mines', 1.4); }
      if (punish) { add('hook', 2.4); add('beam', 2.0); add('blink', 1.6); }
    } else {
      add('charge', 2.2); add('dash', 3.0); add('leap', 2.0);
      add('plasma', 2.2); add('grenade', 1.2); add('feint', 1.2);
      add('beam', 3.0); add('hook', 2.2); add('blink', 2.4);
      if (b.enraged) { add('dash', 2.2); add('plasma', 1.2); add('charge', 1.0); add('beam', 1.4); }
      if (rolled) { add('feint', 2.2); add('dash', 1.2); add('blink', 1.6); }
      if (punish) { add('beam', 2.4); add('hook', 2.0); add('blink', 1.8); }
    }
    let total = 0;
    for (const e of deck) total += e.w;
    let r = Math.random() * total;
    let a = deck.length ? deck[0].a : 'sword';
    for (const e of deck) { r -= e.w; if (r <= 0) { a = e.a; break; } }
    b.prevAttack = b.lastAttack;
    b.lastAttack = a;
    b.history = [a].concat((b.history || []).slice(0, 2));
    b.attack = a;
    b.dur = zealotTell(a, b.enraged);
    b.did = false;
    b.fired = 0;
    b.chargeT = 0;
    b.lungeT = 0;
    b.dashT = 0;
    b.thrustT = 0;
    b.guardT = 0;
    b.leapAir = false;
    b.leapT = 0;
    b.hit2 = false;
    b.parryT = 0;
    b.parryCounter = false;
    b.hookHit = false;
    b.blinkFrom = null;
    b.lastHit = null;
    setBoss(b, 'tell');
    say('cast');
  }

  // The feet. He closes the gap, holds sword range and circles, and steps back
  // from a corner. The speed is a walk: the pressure comes from the choices,
  // not from raw speed.
  function zealotStep(g, b, p, dt, rate) {
    if (!p || p.dead || !g.level) return;
    b.moveT -= dt;
    const d = (p.x + p.w / 2) - (b.x + b.w / 2);
    const ad = Math.abs(d);
    if (b.moveT <= 0) {
      b.moveT = rand(0.45, 0.95);
      b.strafe = Math.random() < 0.72 ? (Math.sign(d) || 1) : -(Math.sign(d) || 1);
    }
    const speed = (b.enraged ? 178 : 142) * (rate === undefined ? 1 : rate);
    let vx = 0;
    if (ad > 126) vx = (Math.sign(d) || 1) * speed;
    else if (ad < 42) vx = (Math.sign(d) || 1) * -speed * 0.55;
    else vx = b.strafe * speed * 0.5;
    if (Math.sign(vx) === Math.sign(d) && ad < 44) vx = 0;
    b.x = clamp(b.x + vx * dt, 80, g.level.width - 140);
    if (ad > 6) b.face = d > 0 ? 1 : -1;
    b.walkT = vx ? 0.2 : 0;
  }

  function pelicanParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  // A flask is a promise to stand still for a moment. The Zealot reads it.
  function partyFlasks(g) {
    let n = 0;
    for (const p of pelicanParty(g)) {
      const run = (p && p.run) || g.run;
      if (run) n += Math.max(0, Number(run.flasks) || 0);
    }
    return n;
  }

  function zealotAI(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    if (b.rise > 0) {
      b.rise -= dt;
      b.vx = 0;
      if (b.rise <= 0) {
        setBoss(b, 'idle');
        b.cool = 0.7;
        b.rise = 0;
        banner('ELITE ZEALOT', 'THE LAST STAND', '#8a5aff');
        say('boss');
      }
      return;
    }
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    if (b.shieldFlash > 0) b.shieldFlash -= dt;
    if (b.shieldT > 0) b.shieldT -= dt;
    if (!b.enraged && b.hp <= b.maxHp * 0.5) {
      b.enraged = true;
      b.phase = 2;
      b.phaseFlips = (b.phaseFlips || 0) + 1;
      zealotFlips++;
      g.shake = 12;
      spark(g, b.x + b.w / 2, b.y + 30, 40, '#8a5aff', 240, 0.9);
      banner("ZEALOT'S FURY", 'THE SWORD IS ALREADY LIT', '#ff8a3d');
      say('boss');
    }
    if (b.walkT > 0) b.walkT = Math.max(0, b.walkT - dt);
    if (!p || p.dead) return;
    // a dodge is information: it points the deck at late and wide blows
    b.rollSeen = Math.max(0, (b.rollSeen || 0) - dt);
    const nowGap = zealotGap(b, p);
    if (p.state === 'roll' && nowGap < 260) b.rollSeen = 0.9;
    else if (Math.abs(p.vx || 0) > 40 && nowGap < 170) {
      const away = Math.sign((p.x + p.w / 2) - (b.x + b.w / 2)) !== Math.sign(p.vx);
      if (away) b.rollSeen = Math.max(b.rollSeen, 0.35);
    }
    // a raised blade is a warning to the counter stance
    if (p.state === 'attack' && nowGap < 150) b.attackRead = 0.55;
    else b.attackRead = Math.max(0, (b.attackRead || 0) - dt);
    // a flask going down is the clearest opening in the fight
    const flasks = partyFlasks(g);
    if (b.lastFlasks === null || b.lastFlasks === undefined) b.lastFlasks = flasks;
    else if (flasks < b.lastFlasks) {
      b.punishT = 1.5;
      b.cool = Math.min(b.cool, 0.05);
    }
    b.lastFlasks = flasks;
    if (b.punishT > 0) b.punishT = Math.max(0, b.punishT - dt);
    if (b.state === 'idle') {
      zealotStep(g, b, p, dt, 1);          // he never waits where the player left him
      b.cool -= dt;
      if (b.cool <= 0) {
        if (b.shield < b.maxShield * 0.35 && b.shieldT <= 0 && Math.random() < 0.55) {
          b.attack = 'recharge';
          b.dur = zealotTell('recharge', b.enraged);
          b.did = false;
          b.fired = 0;
          setBoss(b, 'tell');
        } else if (Math.random() < 0.06) {
          // sometimes he resets his feet instead of swinging
          b.attack = 'reposition';
          b.dur = zealotTell('reposition', b.enraged);
          b.did = false;
          b.fired = 0;
          setBoss(b, 'tell');
        } else pickAttack(b, p);
      }
    } else if (b.state === 'tell') {
      const melee = ['sword', 'sweep', 'backhand', 'combo', 'spin', 'thrust', 'flurry'].indexOf(b.attack) >= 0;
      if (b.attack === 'charge' || b.attack === 'dash') zealotStep(g, b, p, dt, 0.12);
      else if (b.attack === 'blink' || b.attack === 'parry') { /* hold the stance */ }
      else if (b.attack === 'hook' || b.attack === 'beam' || b.attack === 'mines' || b.attack === 'quake') zealotStep(g, b, p, dt, 0.25);
      else if (melee) zealotStep(g, b, p, dt, b.enraged ? 0.55 : 0.45);
      if (b.t >= (b.dur || 0.55)) { b.vx = 0; setBoss(b, 'act'); }
    } else if (b.state === 'act') {
      runZealotAttack(g, b, dt);
    } else if (b.state === 'rec') {
      zealotStep(g, b, p, dt, 0.8);       // he repositions while he recovers
      if (b.t > (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.04, 0.14) : rand(0.14, 0.30);
      }
    }
    // a committed attack can never hold him forever
    if ((b.state === 'act' || b.state === 'tell') && b.t > (b.dur || 0.5) + 1.8) {
      b.vx = 0;
      b.lungeT = 0;
      b.chargeT = 0;
      setBoss(b, 'rec');
      b.dur = 0.5;
    }
    if (b.state !== 'act') { b.lungeT = 0; b.chargeT = 0; }
  }

  // One committed attack. Every pattern has a clear wind-up, one moment that
  // can hurt, and a recovery long enough for the player to answer it.
  function runZealotAttack(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const fast = b.enraged;
    const step = dt === undefined ? 1 / 60 : dt;
    // casting does not root him: he keeps walking while the tool is in the air
    if (b.attack === 'hook' || b.attack === 'beam' || b.attack === 'mines') zealotStep(g, b, p, step, 0.35);
    else if (b.attack === 'quake' || b.attack === 'parry' || b.attack === 'riposte') zealotStep(g, b, p, step, 0.18);

    function smite(range, mult) {
      const cx = b.x + b.w / 2;
      let hitAny = false;
      for (const q of pelicanParty(g)) {
        if (!q || q.dead) continue;
        if (Math.abs((q.x + q.w / 2) - cx) < range && Math.abs((q.y + q.h) - (b.y + b.h)) < 64) {
          // one multiplier only: the base blow is ten percent heavier
          const raw = b.dmg * mult * ZDMG;
          b.lastHit = { attack: b.attack, raw: +raw.toFixed(2), dealt: Math.round(raw) };
          damagePlayer(g, raw, cx, q);
          hitAny = true;
        }
      }
      return hitAny;
    }

    if (b.attack === 'sword') {
      if (!b.did && b.t > 0.22) {
        b.did = true;
        smite(92, 1.0);
        g.shake = 8;
        const cx = b.x + b.w / 2;
        spark(g, cx + (p && p.x < b.x ? -40 : 40), b.y + 50, 12, '#8a5aff', 160, 0.4);
        say('hit');
      }
      if (b.t > (fast ? 0.42 : 0.58)) { setBoss(b, 'rec'); b.dur = fast ? 0.3 : 0.42; }
    } else if (b.attack === 'sweep') {
      // a wide low cut: it covers both sides, but it is slow to recover
      if (!b.did && b.t > 0.3) {
        b.did = true;
        const cx = b.x + b.w / 2;
        smite(126, 1.06);
        g.shake = 10;
        spark(g, cx - 80, b.y + 66, 14, '#d8c8ff', 170, 0.45);
        spark(g, cx + 80, b.y + 66, 14, '#d8c8ff', 170, 0.45);
        say('swing');
      }
      if (b.t > (fast ? 0.62 : 0.78)) { setBoss(b, 'rec'); b.dur = fast ? 0.42 : 0.58; }
    } else if (b.attack === 'backhand') {
      // a short, quick answer for a player who stands too close
      if (!b.did && b.t > 0.12) {
        b.did = true;
        const cx = b.x + b.w / 2;
        smite(66, 0.68);
        spark(g, cx + (p && p.x < b.x ? -26 : 26), b.y + 44, 8, '#bfa8ff', 120, 0.25);
        say('hit');
      }
      if (b.t > 0.34) { setBoss(b, 'rec'); b.dur = 0.26; }
    } else if (b.attack === 'dash') {
      // a short, fast close: the answer to a knight who keeps his distance
      if (!b.did && b.t > 0.10) {
        b.did = true;
        b.dashDir = p && (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;
        b.dashT = 0.24;
        b.vx = b.dashDir * (fast ? 900 : 780);
        say('swing');
      }
      if (b.dashT > 0) {
        b.dashT -= step;
        if (Math.random() < 0.5) spark(g, b.x + b.w / 2, b.y + b.h - 6, 2, '#bfa8ff', 80, 0.16);
        if (smite(54, 0.78) || b.dashT <= 0) { b.dashT = 0; b.vx = 0; }
      }
      if (b.t > (fast ? 0.50 : 0.64)) { b.vx = 0; b.dashT = 0; setBoss(b, 'rec'); b.dur = fast ? 0.30 : 0.44; }
    } else if (b.attack === 'thrust') {
      // a quick step-in stab, shorter reach than the lunge but faster
      if (!b.did && b.t > 0.10) {
        b.did = true;
        b.thrustDir = p && (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;
        b.vx = b.thrustDir * (fast ? 560 : 470);
        b.thrustT = 0.18;
        say('swing');
      }
      if (b.thrustT > 0) {
        b.thrustT -= step;
        if (smite(80, 0.88)) { b.thrustT = 0; b.vx = 0; }
      }
      if (b.t > (fast ? 0.44 : 0.54)) { b.vx = 0; b.thrustT = 0; setBoss(b, 'rec'); b.dur = fast ? 0.30 : 0.40; }
    } else if (b.attack === 'combo') {
      // two cuts on one commitment: the second catches an early answer
      if (!b.did && b.t > 0.12) {
        b.did = true;
        smite(72, 0.62);
        spark(g, b.x + b.w / 2, b.y + 48, 9, '#bfa8ff', 130, 0.28);
        say('swing');
      }
      if (!b.hit2 && b.t > 0.34) {
        b.hit2 = true;
        g.shake = Math.max(g.shake, 9);
        smite(98, 0.95);
        spark(g, b.x + b.w / 2, b.y + 44, 12, '#d8c8ff', 160, 0.35);
        say('hit');
      }
      if (b.t > (fast ? 0.56 : 0.70)) { setBoss(b, 'rec'); b.dur = fast ? 0.30 : 0.44; }
    } else if (b.attack === 'flurry') {
      // three fast sword cuts; each one has its own small tell
      const beats = [[0.08, 58, 0.42], [0.24, 66, 0.50], [0.42, 94, 0.82]];
      for (let k = 0; k < beats.length; k++) {
        if (b.fired <= k && b.t > beats[k][0]) {
          b.fired = k + 1;
          smite(beats[k][1], beats[k][2]);
          spark(g, b.x + b.w / 2, b.y + 46 + k * 10, 8, k === 2 ? '#ffffff' : '#bfa8ff', 150, 0.26);
          if (k === 2) g.shake = Math.max(g.shake, 9);
          say(k === 2 ? 'hit' : 'swing');
        }
      }
      if (b.t > (fast ? 0.62 : 0.74)) { setBoss(b, 'rec'); b.dur = fast ? 0.26 : 0.36; }
    } else if (b.attack === 'feint') {
      // a long, patient wind-up and one heavy blow: early dodges fail
      if (!b.did && b.t > 0.34) {
        b.did = true;
        g.shake = Math.max(g.shake, 12);
        smite(114, 1.45);
        spark(g, b.x + b.w / 2, b.y + 62, 20, '#ff9ad8', 190, 0.5);
        say('hit');
      }
      if (b.t > (fast ? 0.82 : 0.98)) { setBoss(b, 'rec'); b.dur = 0.58; }
    } else if (b.attack === 'spin') {
      // a full turn: circling around him does not help
      if (!b.did && b.t > 0.26) {
        b.did = true;
        g.shake = Math.max(g.shake, 12);
        const cx = b.x + b.w / 2;
        smite(136, 1.16);
        spark(g, cx - 100, b.y + 66, 16, '#d8c8ff', 190, 0.45);
        spark(g, cx + 100, b.y + 66, 16, '#d8c8ff', 190, 0.45);
        say('swing');
      }
      if (b.t > (fast ? 0.66 : 0.80)) { setBoss(b, 'rec'); b.dur = fast ? 0.46 : 0.62; }
    } else if (b.attack === 'leap') {
      // a jump onto the knight's spot, then a landing shock
      if (!b.did && b.t > 0.18) {
        b.did = true;
        const tx = p ? p.x + p.w / 2 : b.x + b.w / 2;
        b.vx = clamp((tx - (b.x + b.w / 2)) / 0.5, -460, 460);
        b.vy = -520;
        b.onGround = false;
        b.leapAir = true;
        b.leapT = 1.0;
        say('swing');
      }
      if (b.leapAir) {
        b.leapT -= step;
        if (b.leapT < 0.7 && (b.onGround || b.y >= g.level.groundY - b.h - 1)) {
          b.leapAir = false;
          b.leapT = 0;
          b.vx = 0;
          b.vy = 0;
          g.shake = Math.max(g.shake, 13);
          smite(100, 1.2);
          spark(g, b.x + b.w / 2, g.level.groundY - 6, 26, '#8a5aff', 220, 0.55);
          say('boss');
        }
      }
      if (b.t > (fast ? 0.98 : 1.1)) { b.leapAir = false; b.vx = 0; setBoss(b, 'rec'); b.dur = 0.62; }
    } else if (b.attack === 'guard') {
      // a step back behind the shield; sometimes a counter follows
      if (!b.did && b.t > 0.06) {
        b.did = true;
        b.guardT = 0.28;
        b.vx = (p && (p.x + p.w / 2) < (b.x + b.w / 2) ? 1 : -1) * 320;
        b.shieldFlash = 0.2;
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 10, '#8fe8ff', 120, 0.3);
        say('dodge');
      }
      if (b.guardT > 0) { b.guardT -= step; if (b.guardT <= 0) b.vx = 0; }
      if (b.t > 0.34) {
        b.vx = 0;
        if (Math.random() < 0.55) {
          b.attack = 'thrust';
          b.dur = zealotTell('thrust', fast);
          b.did = false;
          b.fired = 0;
          b.hit2 = false;
          b.lastHit = null;
          setBoss(b, 'tell');
        } else { setBoss(b, 'rec'); b.dur = 0.38; }
      }
    } else if (b.attack === 'reposition') {
      // a short reset of the feet, no blow
      if (!b.did && b.t > 0.02) {
        b.did = true;
        b.vx = (p && (p.x + p.w / 2) < (b.x + b.w / 2) ? 1 : -1) * 380;
        say('dodge');
      }
      if (b.t > 0.40) { b.vx = 0; setBoss(b, 'rec'); b.dur = 0.34; }
    } else if (b.attack === 'lunge') {
      if (!b.did && b.t > 0.2) {
        b.did = true;
        const dir = p && p.x < b.x ? -1 : 1;
        b.vx = dir * (fast ? 620 : 480);
        b.lungeT = 0.32;
        say('swing');
      }
      if (b.lungeT > 0) {
        b.lungeT -= step;
        b.x += b.vx * step;
        b.x = clamp(b.x, 80, g.level.width - 140);
        if (smite(46, 0.9)) b.lungeT = 0;
      }
      if (b.t > (fast ? 0.55 : 0.75)) { b.vx = 0; b.lungeT = 0; setBoss(b, 'rec'); b.dur = 0.45; }
    } else if (b.attack === 'charge') {
      // a long committed run: it closes the room, then leaves him open
      if (!b.did && b.t > 0.34) {
        b.did = true;
        b.chargeDir = p && p.x < b.x ? -1 : 1;
        b.chargeT = 0.42;
        say('boss');
      }
      if (b.chargeT > 0) {
        b.chargeT -= step;
        b.x = clamp(b.x + b.chargeDir * 760 * step, 80, g.level.width - 140);
        if (smite(58, 1.15)) b.chargeT = 0;
        if (Math.random() < 0.4) spark(g, b.x + b.w / 2, b.y + b.h - 4, 2, '#ff9a6a', 60, 0.15);
      }
      if (b.t > (fast ? 1.05 : 1.2)) { b.chargeT = 0; b.vx = 0; setBoss(b, 'rec'); b.dur = fast ? 0.6 : 0.8; }
    } else if (b.attack === 'plasma') {
      // three plasma bolts in a fan: pressure at any range
      if (!b.fired && b.t > 0.26) {
        b.fired = 1;
        const sx = b.x + b.w / 2, sy = b.y + 28;
        const who = p || g.player;
        const tx = who ? who.x + who.w / 2 : b.x - 200;
        const ty = who ? who.y + who.h * 0.45 : b.y + 40;
        const base = Math.atan2(ty - sy, tx - sx);
        for (let i = -1; i <= 1; i++) {
          const a = base + i * 0.11;
          proj(g, {
            x: sx, y: sy, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430,
            r: 4, dmg: Math.round(b.dmg * 0.55 * ZDMG), color: '#8a5aff',
            team: 'enemy', life: 1.7, solid: false, kind: 'plasmabolt', cov: true
          });
        }
        spark(g, sx, sy, 10, '#8a5aff', 140, 0.3);
        say('cast');
      }
      if (b.t > 0.95) { setBoss(b, 'rec'); b.dur = 0.42; }
    } else if (b.attack === 'grenade') {
      if (!b.fired && b.t > 0.3) {
        b.fired = 1;
        const sx = b.x + b.w / 2, sy = b.y + 20;
        const tx = p ? p.x + p.w / 2 : b.x - 200;
        const dx = tx - sx;
        const t = 0.9;
        proj(g, {
          x: sx, y: sy, vx: dx / t, vy: -260, r: 6, dmg: 0,
          color: '#8a5aff', team: 'enemy', life: 2.2, solid: false,
          kind: 'plasmagrenade', grav: 520, fuse: 0.9
        });
        say('throw');
      }
      if (b.t > 0.9) { setBoss(b, 'rec'); b.dur = 0.45; }
    } else if (b.attack === 'hook') {
      // a long plasma hook: it drags a retreating knight back into sword range
      if (!b.did && b.t > 0.24) {
        b.did = true;
        b.hookHit = false;
        const sx = b.x + b.w / 2, sy = b.y + 34;
        const who = p || g.player;
        const tx = who ? who.x + who.w / 2 : b.x - 300;
        const ty = who ? who.y + who.h * 0.5 : b.y + 40;
        const a = Math.atan2(ty - sy, tx - sx);
        proj(g, {
          x: sx, y: sy, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760,
          r: 5, dmg: 0, color: '#c8a0ff',
          team: 'enemy', life: 0.8, solid: false, kind: 'hook', owner: b
        });
        spark(g, sx, sy, 10, '#c8a0ff', 150, 0.3);
        say('cast');
      }
      if (b.hookHit && !b.hit2 && b.t > 0.50) {
        b.hit2 = true;
        g.shake = Math.max(g.shake, 11);
        smite(88, 1.05);
        spark(g, b.x + b.w / 2, b.y + 50, 16, '#d8c8ff', 180, 0.4);
        say('hit');
      }
      if (b.t > (fast ? 0.78 : 0.92)) { setBoss(b, 'rec'); b.dur = fast ? 0.34 : 0.48; }
    } else if (b.attack === 'quake') {
      // a ground break: two low waves run out from the sword, so jump or roll
      if (!b.did && b.t > 0.34) {
        b.did = true;
        g.shake = Math.max(g.shake, 14);
        const cx = b.x + b.w / 2, gy = g.level.groundY;
        proj(g, {
          x: cx, y: gy - 10, vx: 430, vx2: -430, r: 10,
          dmg: Math.round(b.dmg * 0.85), color: '#ff9a6a', team: 'enemy',
          life: 1.2, solid: false, kind: 'shockwave', hitSet: new Set()
        });
        spark(g, cx, gy - 8, 26, '#ff9a6a', 220, 0.55);
        say('boss');
      }
      if (b.t > (fast ? 0.78 : 0.95)) { setBoss(b, 'rec'); b.dur = fast ? 0.42 : 0.60; }
    } else if (b.attack === 'blink') {
      // a short phase behind the knight, then a backstab
      if (!b.did && b.t > 0.22) {
        b.did = true;
        const who = p || g.player;
        const oldX = b.x;
        const side = who && (who.x + who.w / 2) < (b.x + b.w / 2) ? -1 : 1;
        const tx = who ? who.x + who.w / 2 + side * 64 : b.x;
        b.x = clamp(tx - b.w / 2, 80, g.level.width - 140);
        b.y = g.level.groundY - b.h;
        b.vx = 0; b.vy = 0; b.onGround = true;
        b.face = who && (who.x + who.w / 2) < (b.x + b.w / 2) ? -1 : 1;
        b.blinkFrom = oldX;
        spark(g, oldX + b.w / 2, b.y + b.h / 2, 18, '#8a5aff', 190, 0.4);
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 18, '#d8c8ff', 190, 0.4);
        say('dodge');
      }
      if (!b.hit2 && b.t > 0.42) {
        b.hit2 = true;
        g.shake = Math.max(g.shake, 10);
        smite(78, 1.0);
        spark(g, b.x + b.w / 2, b.y + 46, 14, '#d8c8ff', 170, 0.35);
        say('hit');
      }
      if (b.t > (fast ? 0.62 : 0.78)) { setBoss(b, 'rec'); b.dur = fast ? 0.30 : 0.44; }
    } else if (b.attack === 'mines') {
      // three delayed plasma mines on the ground: standing still is a mistake
      if (!b.did && b.t > 0.28) {
        b.did = true;
        const who = p || g.player;
        const cx = who ? who.x + who.w / 2 : b.x;
        const gy = g.level.groundY;
        for (const off of [-100, 0, 100]) {
          proj(g, {
            x: clamp(cx + off, 80, g.level.width - 80), y: gy - 6,
            vx: 0, vy: 0, r: 7, dmg: 0, blast: Math.round(b.dmg * 0.8),
            color: '#c8a0ff', team: 'enemy', life: 1.5, solid: false,
            kind: 'plasmamine', fuse: 0.75
          });
        }
        spark(g, cx, gy - 6, 14, '#c8a0ff', 150, 0.4);
        say('cast');
      }
      if (b.t > (fast ? 0.72 : 0.90)) { setBoss(b, 'rec'); b.dur = fast ? 0.38 : 0.52; }
    } else if (b.attack === 'beam') {
      // a charged sword beam: a precise, fast answer at long range
      if (!b.did && b.t > 0.42) {
        b.did = true;
        const sx = b.x + b.w / 2, sy = b.y + 38;
        const who = p || g.player;
        const tx = who ? who.x + who.w / 2 : b.x - 500;
        const ty = who ? who.y + who.h * 0.45 : b.y + 40;
        const a = Math.atan2(ty - sy, tx - sx);
        proj(g, {
          x: sx, y: sy, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900,
          r: 6, dmg: Math.round(b.dmg * 1.15), color: '#ff8ad8',
          team: 'enemy', life: 1.4, solid: false, kind: 'swordbeam'
        });
        spark(g, sx, sy, 16, '#ff8ad8', 190, 0.4);
        say('cast');
      }
      if (b.t > (fast ? 0.72 : 0.90)) { setBoss(b, 'rec'); b.dur = fast ? 0.38 : 0.54; }
    } else if (b.attack === 'parry') {
      // a counter stance: a predictable close swing is turned into a riposte
      if (!b.did && b.t > 0.06) {
        b.did = true;
        b.parryT = fast ? 0.30 : 0.38;
        b.guardT = b.parryT;
        b.shieldFlash = 0.2;
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 12, '#8fe8ff', 130, 0.3);
        say('dodge');
      }
      if (b.parryT > 0) b.parryT = Math.max(0, b.parryT - step);
      if (b.t > (fast ? 0.46 : 0.58)) { b.parryT = 0; setBoss(b, 'rec'); b.dur = fast ? 0.26 : 0.38; }
    } else if (b.attack === 'riposte') {
      // the answer to a parried swing
      if (!b.did && b.t > 0.08) {
        b.did = true;
        g.shake = Math.max(g.shake, 11);
        smite(92, 1.25);
        spark(g, b.x + b.w / 2, b.y + 44, 18, '#ffffff', 200, 0.4);
        say('hit');
      }
      if (b.t > (fast ? 0.30 : 0.40)) { setBoss(b, 'rec'); b.dur = fast ? 0.22 : 0.32; }
    } else if (b.attack === 'recharge') {
      if (!b.did && b.t > 0.5) {
        b.did = true;
        b.shield = Math.min(b.maxShield, b.shield + 120);
        b.shieldT = 4;
        b.recharged = true;
        spark(g, b.x + b.w / 2, b.y + 40, 24, '#8fe8ff', 180, 0.7);
        floatText(g, b.x + b.w / 2, b.y - 10, 'SHIELDS', '#8fe8ff', 8);
        say('cast');
      }
      if (b.t > 1.1) { setBoss(b, 'rec'); b.dur = 0.5; }
    } else {
      setBoss(b, 'rec');
      b.dur = 0.4;
    }
  }

  // ---------------------------------------------------------------- the ally
  // Master Chief takes plasma on his own shield and his own health. This is
  // separate from every knight's pool and from the Zealot's overshield.
  function chiefHurt(g, dmg, srcX) {
    if (!chief || chief.dead) return false;
    let n = Math.max(1, Math.round(dmg));
    if (chief.shield > 0) {
      const take = Math.min(chief.shield, n);
      chief.shield = Math.max(0, chief.shield - take);
      chief.shieldFlash = 0.2;
      chief.shieldT = 4;
      n -= take;
      floatText(g, chief.x + chief.w / 2, chief.y - 6, '-' + take, '#8fe8ff', 7);
      spark(g, chief.x + chief.w / 2, chief.y + 8, 7, '#8fe8ff', 120, 0.25);
    }
    if (n > 0) {
      chief.hp = Math.max(0, chief.hp - n);
      floatText(g, chief.x + chief.w / 2, chief.y - 6, '-' + n, '#ff8a7a', 7);
      spark(g, chief.x + chief.w / 2, chief.y + 10, 6, '#ff8a7a', 100, 0.25);
      if (chief.hp <= 0) {
        chief.dead = true;
        chief.vx = 0;
        banner('MASTER CHIEF IS DOWN', 'THE LINE IS YOURS ALONE', '#ff8a7a');
        say('die');
      }
    }
    return true;
  }

  function allyStep(g, dt) {
    if (!chief || !g.player || chief.dead) return;
    const p = g.player;
    chief.anim += dt;
    chief.atk = Math.max(0, (chief.atk || 0) - dt);
    if (chief.muzzle > 0) chief.muzzle -= dt;
    // his shield comes back after a few quiet seconds; a hit restarts the wait
    if (chief.shieldFlash > 0) chief.shieldFlash -= dt;
    if (chief.shieldT > 0) chief.shieldT -= dt;
    else if (chief.shield < chief.maxShield) {
      chief.shield = Math.min(chief.maxShield, chief.shield + 34 * dt);
    }
    const dx = (p.x + p.w / 2) - (chief.x + chief.w / 2);
    if (Math.abs(dx) > 420) {
      chief.x = p.x - (p.face >= 0 ? 34 : -34);
      chief.y = p.y;
    } else if (Math.abs(dx) > 46) {
      chief.x += Math.sign(dx) * 90 * dt;
      chief.face = Math.sign(dx);
    }
    chief.y = p.y;

    // the shot lands with the muzzle flash: raise the rifle, then fire
    if (chief.aim > 0) {
      chief.aim -= dt;
      if (chief.aim <= 0 && chief.tgt) chiefFire(g, chief.tgt);
      if (chief.aim > 0) return;
    }
    chief.shootT -= dt;
    if (chief.shootT > 0) return;
    // pick the nearest Covenant or the boss
    let best = null, bd = 460;
    for (const e of g.enemies || []) {
      if (!e || e.dead) continue;
      const d = Math.abs((e.x + e.w / 2) - (chief.x + chief.w / 2));
      if (d < bd) { bd = d; best = e; }
    }
    if (g.boss && !g.boss.dead) {
      const d = Math.abs((g.boss.x + g.boss.w / 2) - (chief.x + chief.w / 2));
      if (d < bd) { bd = d; best = g.boss; }
    }
    if (!best) { chief.tgt = null; return; }
    chief.face = best.x > chief.x ? 1 : -1;
    chief.shootT = 0.78;
    chief.aim = 0.13;
    chief.atk = 0.26;                 // raise, burst, lower
    chief.tgt = best;
  }

  function chiefFire(g, target) {
    if (!chief || !target || target.dead) return;
    chief.muzzle = 0.14;
    const sx = chief.x + chief.w / 2 + chief.face * 12;
    const sy = chief.y + 10;
    const tx = target.x + target.w / 2;
    const ty = target.y + target.h * 0.4;
    const a = Math.atan2(ty - sy, tx - sx);
    proj(g, {
      x: sx, y: sy, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760,
      r: 2, dmg: 11 + Math.floor((g.levelIndex || 0) * 0.6), color: '#8fe8ff',
      team: 'player', life: 0.9, solid: true, kind: 'ma5shot'
    });
    spark(g, sx, sy, 5, '#8fe8ff', 100, 0.14);
    say('hit');
  }

  // ---------------------------------------------------------------- hooks
  // Every Covenant soldier runs its own plasma pistol drill.
  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (e && e.covenant) { covStep(g, e, dt); return; }
    baseUpdateEnemy(g, e, dt);
  };

  // The new tools need their own timing: a mine waits, a ground wave runs
  // both ways, and a hook pulls only when it reaches a knight.
  function updateMine(g, pr, dt) {
    pr.t += dt;
    pr.life -= dt;
    pr.fuse -= dt;
    if (pr.fuse <= 0) {
      pr.dead = true;
      const box = { x: pr.x - 52, y: pr.y - 52, w: 104, h: 104 };
      for (const p of [g.player, g.p2, g.p3, g.p4]) {
        if (p && !p.dead && overlap(box, p)) damagePlayer(g, pr.blast, pr.x, p);
      }
      spark(g, pr.x, pr.y, 22, '#c8a0ff', 220, 0.5);
      g.shake = Math.max(g.shake, 8);
      say('boss');
    }
    if (pr.life <= 0) pr.dead = true;
  }

  function updateShockwave(g, pr, dt) {
    pr.t += dt;
    pr.life -= dt;
    const set = pr.hitSet || (pr.hitSet = new Set());
    for (const vx of [pr.vx, pr.vx2]) {
      const x = pr.x + vx * pr.t;
      const box = { x: x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
      for (const p of [g.player, g.p2, g.p3, g.p4]) {
        if (!p || p.dead || set.has(p) || !overlap(box, p)) continue;
        set.add(p);
        damagePlayer(g, pr.dmg, x, p);
      }
    }
    if (pr.life <= 0) pr.dead = true;
  }

  function hookPull(g, pr) {
    const q = nearestPlayer(g, pr.x);
    if (!q) return false;
    if (Math.abs((q.x + q.w / 2) - pr.x) > 70 || Math.abs((q.y + q.h / 2) - pr.y) > 90) return false;
    const owner = pr.owner;
    const dir = owner ? (Math.sign((owner.x + owner.w / 2) - (q.x + q.w / 2)) || 1) : 1;
    if (owner) q.x = clamp(owner.x + owner.w / 2 - dir * 60 - q.w / 2, 60, g.level.width - 80);
    else q.x = clamp(q.x + dir * 90, 60, g.level.width - 80);
    q.y = Math.max(g.level.groundY - q.h, q.y - 30);
    q.vy = -120;
    q.onGround = false;
    if (owner) owner.hookHit = true;
    pr.pulled = true;
    spark(g, q.x + q.w / 2, q.y + q.h / 2, 12, '#c8a0ff', 150, 0.35);
    return true;
  }

  function updateHook(g, pr, dt) {
    pr.t += dt;
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
    const q = nearestPlayer(g, pr.x);
    if (q && !q.dead && overlap(box, q)) {
      hookPull(g, pr);
      pr.dead = true;
    }
    if (pr.life <= 0) pr.dead = true;
  }

  // A plasma pistol bolt can also catch Master Chief.
  const baseUpdateProjectile = updateProjectile;
  updateProjectile = function (g, pr, dt) {
    if (pr && pr.kind === 'plasmamine') { updateMine(g, pr, dt); return; }
    if (pr && pr.kind === 'shockwave') { updateShockwave(g, pr, dt); return; }
    if (pr && pr.kind === 'hook') { updateHook(g, pr, dt); return; }
    baseUpdateProjectile(g, pr, dt);
    if (!pr || pr.dead || !pr.cov || pr.team !== 'enemy' || !chief || chief.dead) return;
    const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
    if (!overlap(box, chief)) return;
    pr.dead = true;
    spark(g, pr.x, pr.y, 6, pr.color, 110, 0.25);
    chiefHurt(g, pr.dmg, pr.x);
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.zealot) { if (!b.dead) zealotAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit, src) {
    // Older event wrappers drop the sixth argument; hitcontext keeps it here.
    const source = src || (typeof window !== 'undefined' ? window.__hitSource : null);
    if (b && b.zealot) {
      if (b.rise > 0 || b.dead || b.state === 'intro') return;
      // Only a close melee swing is parried. A shot or a spell is not.
      const melee = !!(source && (source.attackType === 'light' || source.attackType === 'heavy'));
      if (b.parryT > 0 && melee && b.state === 'act' && b.attack === 'parry' &&
          Math.abs(srcX - (b.x + b.w / 2)) < 130) {
        b.parryT = 0;
        b.parryCounter = true;
        b.attack = 'riposte';
        b.dur = zealotTell('riposte', b.enraged);
        b.t = 0;
        b.did = false;
        b.fired = 0;
        b.hit2 = false;
        b.lastHit = null;
        setBoss(b, 'tell');
        spark(g, b.x + b.w / 2, b.y + 42, 18, '#ffffff', 200, 0.35);
        floatText(g, b.x + b.w / 2, b.y - 8, 'PARRY', '#8fe8ff', 8);
        say('dodge');
        return;
      }
      if (b.shield > 0) {
        b.shield = Math.max(0, b.shield - dmg);
        b.shieldFlash = 0.16;
        b.shieldT = 4;
        floatText(g, b.x + b.w / 2, b.y - 8, String(dmg), '#8fe8ff', 8);
        spark(g, b.x + b.w / 2, b.y + 40, 8, '#8fe8ff', 130, 0.25);
        sfx('hit');
        g.shake = Math.min(7, g.shake + 2);
        return;
      }
      b.shieldT = 4;
    }
    baseDamageBoss(g, b, dmg, srcX, crit, source);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.zealot) {
      if (b.dead) return;
      b.dead = true;
      b.hp = 0;
      stage = 'dying';
      deathT = DEATH_TIME;
      g.projectiles = [];
      g.shake = 15;
      g.bossDefeated = false;
      g.fogActive = false;
      if (g.run) { g.run.pelican = 'won'; g.run.pelicanBeaten = true; }
      note('pelican-zealot');
      banner('THE ZEALOT FALLS', 'THE LINE HOLDS', '#8fe8ff');
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, '#8a5aff', 280, 1.4);
      say('bossdie');
      return;
    }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    if (stage === 'battle' || stage === 'zealot') {
      if (g && g.run) g.run.pelican = 'failed';
    }
    basePlayerDie(g);
  };

  function step(g, dt) {
    if (!g || !g.player || !g.level) return;
    if (bubble) { bubble.t -= dt; if (bubble.t <= 0) bubble = null; }
    else if (!saidSky && stage === 'battle') {
      bubble = { text: 'Well. That is a lot of sky.', t: 3.4 };
      saidSky = true;
    }
    if (stage === 'arrive') {
      arriveT -= dt;
      if (pelican) { pelican.t += dt; pelican.y = Math.min(170, -80 + (1 - arriveT / ARRIVE_TIME) * 250); }
      if (arriveT <= 0) {
        stage = 'abduct';
        abductT = ABDUCT_TIME;
        lift = 0;
        banner('UNSC PELICAN', 'REAR HATCH OPEN  ·  YOU ARE BEING TAKEN', '#8fe8ff');
        bubble = { text: 'A flying metal carriage. Wonderful.', t: 3.2 };
        say('boss');
      }
      return;
    }
    if (stage === 'abduct') {
      abductT -= dt;
      const p = g.player;
      p.vx = 0;
      p.vy = 0;
      p.state = 'idle';
      if (pelican) {
        pelican.y = Math.max(40, pelican.y - dt * 30);
        p.x = pelican.x - 44;
        p.y = pelican.y + 14;
      }
      lift = 0;
      if (abductT <= 0) enterBattle(g);
      return;
    }
    if (stage === 'battle') {
      allyStep(g, dt);
      if (g.enemies.length === 0) {
        waveGap -= dt;
        if (waveGap <= 0) {
          if (wave < 5) { spawnWave(g); waveGap = 1.6; }
          else startZealot(g);
        }
      }
      return;
    }
    if (stage === 'zealot') {
      allyStep(g, dt);
      if (introT > 0) introT -= dt;
      return;
    }
    if (stage === 'dying') {
      allyStep(g, dt);
      deathT -= dt;
      if (deathT <= 0) {
        if (g.boss) g.boss = null;
        zealot = null;
        giveReward(g);
        stage = 'reward';
        leaveT = LEAVE_TIME;
        banner('THE PELICAN RETURNS', 'THE RIFLE IS YOURS  ·  THE GREEN SOLDIER NODS', '#8fe8ff');
      }
      return;
    }
    if (stage === 'reward') {
      leaveT -= dt;
      if (leaveT <= 0) leaveBattle(g);
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player || !g.level) return;
    if (stage === 'arrive' || stage === 'abduct' || stage === 'battle' || stage === 'zealot' ||
        stage === 'dying' || stage === 'reward') step(g, dt);
    else if (stage === 'none' && g.mode === 'play' && g.run && g.run.pelican === 'dormant' &&
             g.run.pelicanLevel === g.levelIndex && !isBattle(g.level)) {
      // the dropship comes for the knight a moment after the level starts
      arriveT = ARRIVE_TIME;
      pelican = { x: g.player.x + 20, y: -80, t: 0 };
      stage = 'arrive';
      g.run.pelican = 'active';
      g.run.pelicanSeen = true;
      note('pelican-abduct');
      banner('A SHIP FALLS OUT OF THE SKY', 'IT IS COMING STRAIGHT FOR YOU', '#8fe8ff');
      say('boss');
    }
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (back && (stage === 'battle' || stage === 'zealot')) {
      if (GAME && GAME.run) GAME.run.pelican = 'failed';
    }
    if (GAME && GAME.run && GAME.run.pelican === 'dormant' &&
        typeof GAME.run.pelicanLevel === 'number' && i > GAME.run.pelicanLevel) {
      GAME.run.pelican = 'missed';
    }
    stage = 'none';
    back = null;
    pelican = null;
    chief = null;
    zealot = null;
    grenade = null;
    bubble = null;
    lift = 0;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level || !mainLevel(i)) return;
    if (g.run.pelican === undefined) {
      const hit = Math.random() < ngChance(CHANCE);
      g.run.pelican = hit ? 'dormant' : 'none';
      if (hit) {
        const total = typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13;
        g.run.pelicanLevel = 1 + Math.floor(Math.random() * Math.max(1, total - 3));
      }
    }
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    stage = 'none';
    back = null;
    pelican = null;
    chief = null;
    zealot = null;
    grenade = null;
    bubble = null;
    lift = 0;
    baseStartNewGame();
  };

  // ---------------------------------------------------------------- art
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  function drawPelican(g) {
    if (!pelican || (stage !== 'arrive' && stage !== 'abduct')) return;
    withCam(g, () => {
      const x = Math.round(pelican.x), y = Math.round(pelican.y);
      // thrusters
      ctx.globalAlpha = 0.5;
      rect(x - 40, y + 34, 10, 18, '#8fe8ff');
      rect(x + 30, y + 34, 10, 18, '#8fe8ff');
      ctx.globalAlpha = 1;
      // hull
      rect(x - 52, y - 10, 104, 34, '#5a6a5a');
      rect(x - 44, y - 22, 88, 16, '#6a7a68');
      rect(x - 30, y - 30, 60, 10, '#7a8a76');
      rect(x - 52, y - 10, 104, 4, '#8a9a86');
      rect(x - 60, y + 2, 10, 14, '#4a5a4a');
      rect(x + 50, y + 2, 10, 14, '#4a5a4a');
      // cockpit
      rect(x + 26, y - 18, 18, 10, '#2a3a3a');
      rect(x + 28, y - 16, 14, 6, '#8fe8ff');
      // rear hatch
      const open = stage === 'abduct' ? 1 : Math.min(1, pelican.t / ARRIVE_TIME);
      rect(x - 52, y + 8, 18, 16 + open * 10, '#3a4a3a');
      rect(x - 50, y + 10, 14, 12 + open * 8, open > 0.5 ? '#0a1418' : '#2a3a2a');
      // UNSC mark
      rect(x - 8, y + 2, 16, 8, '#2a3a2a');
      rect(x - 4, y + 4, 8, 4, '#8fe8ff');
      text('UNSC PELICAN', x, y - 40, 7, '#8fe8ff', 'center');
    });
  }

  function drawField(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#2a3a4a');
    grd.addColorStop(0.55, '#4a5a62');
    grd.addColorStop(1, '#2a3438');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // the Pillar of Autumn, huge on the horizon
    const ax = 380 - (g.cam.x * 0.12) % 900;
    ctx.globalAlpha = 0.55;
    rect(ax, 90, 300, 60, '#3a4a52');
    rect(ax + 40, 70, 220, 30, '#46565e');
    rect(ax + 80, 54, 140, 22, '#52626a');
    rect(ax + 120, 40, 60, 18, '#5e6e76');
    rect(ax + 290, 110, 80, 26, '#2e3e46');
    rect(ax + 20, 150, 260, 10, '#2e3e46');
    for (let i = 0; i < 8; i++) rect(ax + 30 + i * 32, 100, 10, 8, '#8fe8ff');
    ctx.globalAlpha = 1;

    // distant hills and smoke
    for (let i = 0; i < 5; i++) {
      const x = i * 260 - (g.cam.x * 0.3) % 260;
      rect(x, 220, 220, 80, '#3a4a44');
      rect(x + 40, 200, 120, 30, '#42524a');
    }
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 220 - (g.cam.x * 0.5) % 220;
      ctx.globalAlpha = 0.18;
      rect(x, 120 - (i % 2) * 30, 40, 120, '#1a2428');
      ctx.globalAlpha = 1;
    }

    // UNSC wall and sandbags on the deck line
    const y = g.level.groundY;
    for (let x = Math.floor(g.cam.x / 120) * 120; x < g.cam.x + W + 120; x += 120) {
      rect(x, y - 34, 90, 34, '#4a5a5a');
      rect(x, y - 34, 90, 3, '#6a7a76');
      rect(x + 8, y - 26, 30, 10, '#3a4a4a');
      rect(x + 50, y - 26, 30, 10, '#3a4a4a');
    }
    // wrecked warthog
    const wx = 760 - (g.cam.x * 0.9) % 1200;
    if (wx > -120 && wx < W + 120) {
      rect(wx, y - 30, 70, 22, '#4a5a3a');
      rect(wx + 8, y - 40, 40, 12, '#3a4a2a');
      rect(wx + 14, y - 38, 28, 8, '#2a3a2a');
      rect(wx + 6, y - 10, 14, 10, '#1a2420');
      rect(wx + 50, y - 10, 14, 10, '#1a2420');
      rect(wx + 66, y - 26, 18, 8, '#3a4a2a');
    }
    // crates
    for (const cx of [340, 640, 1120, 1420]) {
      const x = cx - g.cam.x;
      if (x < -60 || x > W + 60) continue;
      rect(x, y - 26, 30, 26, '#5a6a4a');
      rect(x, y - 26, 30, 3, '#7a8a6a');
      rect(x + 4, y - 18, 22, 2, '#3a4a2a');
    }
    // plasma burns
    for (let i = 0; i < 6; i++) {
      const x = ((i * 173 + g.time * 6) % (W + 40)) - 20;
      ctx.globalAlpha = 0.18;
      rect(x, y - 6, 18, 4, '#8a5aff');
      ctx.globalAlpha = 1;
    }
  }

  function drawCovenant(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const col = hurt ? '#ffffff' : (e.color || '#5a4a8a');
    const dark = hurt ? '#ffffff' : (e.accent || '#2a1a4a');
    const elite = e.type === 'brute';
    const h = e.h;
    // legs
    rect(x + 3, y + h - 10, 4, 10, dark);
    rect(x + e.w - 7, y + h - 10, 4, 10, dark);
    // body
    rect(x + 2, y + 8, e.w - 4, h - 18, col);
    rect(x + 2, y + 8, e.w - 4, 3, dark);
    // head and helmet
    rect(x + 4, y, e.w - 8, 9, col);
    rect(x + 3, y - 2, e.w - 6, 4, dark);
    rect(x + 6, y + 3, 3, 2, '#8fe8ff');
    rect(x + e.w - 9, y + 3, 3, 2, '#8fe8ff');
    // plasma pistol / rifle, and its green muzzle when it fires
    rect(x + (e.face > 0 ? e.w - 2 : -6), y + 12, 8, 3, '#3a4a5a');
    rect(x + (e.face > 0 ? e.w + 4 : -8), y + 12, 3, 3, '#7dff6a');
    if (e.muzzle > 0) {
      ctx.globalAlpha = 0.75 + Math.sin(g.time * 30) * 0.15;
      rect(x + (e.face > 0 ? e.w + 5 : -11), y + 10, 6, 6, '#b6ff9a');
      ctx.globalAlpha = 1;
    }
    if (elite) {
      rect(x + 1, y + 6, e.w - 2, 4, '#8a7aff');
      rect(x + 6, y - 4, e.w - 12, 3, '#8a7aff');
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  function drawChief(g) {
    if (!chief) return;
    const x = Math.round(chief.x), y = Math.round(chief.y);
    if (chief.dead) {
      // down on one knee, out of the fight but still on the field
      rect(x - 2, y + 16, 24, 8, '#2a4a2a');
      rect(x + 2, y + 12, 12, 6, '#3a6a3a');
      rect(x + 4, y + 11, 8, 3, '#ffd76a');
      return;
    }
    const f = chief.face || 1;
    // legs
    rect(x + 3, y + 16, 4, 8, '#2a4a2a');
    rect(x + 9, y + 16, 4, 8, '#2a4a2a');
    // body
    rect(x + 2, y + 6, 12, 12, '#3a6a3a');
    rect(x + 2, y + 6, 12, 2, '#5a8a4a');
    rect(x + 4, y + 10, 8, 4, '#2a5a2a');
    // shoulders
    rect(x, y + 6, 4, 5, '#4a7a4a');
    rect(x + 12, y + 6, 4, 5, '#4a7a4a');
    // helmet with gold visor
    rect(x + 3, y, 10, 7, '#3a6a3a');
    rect(x + 4, y + 1, 8, 3, '#ffd76a');
    rect(x + 5, y + 2, 6, 1, '#fff2b0');
    // rifle
    rect(x + (f > 0 ? 13 : -7), y + 9, 8, 3, '#3a4a4a');
    rect(x + (f > 0 ? 20 : -9), y + 9, 3, 2, '#8fe8ff');
    if (chief.muzzle > 0) {
      ctx.globalAlpha = 0.8;
      rect(x + (f > 0 ? 23 : -12), y + 8, 5, 4, '#8fe8ff');
      ctx.globalAlpha = 1;
    }
    // the overshield: a bright skin over the armour while it holds
    if (chief.shield > 0 && chief.maxShield > 0) {
      ctx.globalAlpha = 0.12 + (chief.shieldFlash > 0 ? 0.3 : 0) + Math.sin(g.time * 5) * 0.04;
      rect(x - 3, y - 3, 20, 30, '#8fe8ff');
      ctx.globalAlpha = 1;
      rect(x - 1, y - 2, 16, 1, '#d8fbff');
    }
  }

  function drawZealot(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const col = hurt ? '#ffffff' : '#5a4a8a';
    const light = hurt ? '#ffffff' : '#8a7aff';
    const dark = hurt ? '#ffffff' : '#2a1a4a';
    const rise = b.rise > 0 ? b.rise / INTRO_TIME : 0;
    const bob = (b.walkT || 0) > 0 ? Math.round(Math.sin(g.time * 14) * 2) : 0;
    ctx.save();
    ctx.translate(0, Math.round(rise * 60));
    // legs
    rect(x + 10, y + 62 + Math.max(0, bob), 12, 30, dark);
    rect(x + 32, y + 62 + Math.max(0, -bob), 12, 30, dark);
    rect(x + 6, y + 88, 18, 6, '#1a102a');
    rect(x + 30, y + 88, 18, 6, '#1a102a');
    // torso
    rect(x + 8, y + 24, 38, 42, col);
    rect(x + 8, y + 24, 38, 5, light);
    rect(x + 14, y + 34, 26, 6, dark);
    // shoulders
    rect(x, y + 22, 12, 16, light);
    rect(x + 42, y + 22, 12, 16, light);
    // head and helmet
    rect(x + 16, y + 6, 22, 18, col);
    rect(x + 14, y + 2, 26, 8, light);
    rect(x + 18, y + 12, 18, 5, '#0a1418');
    rect(x + 20, y + 13, 5, 2, '#8fe8ff');
    rect(x + 29, y + 13, 5, 2, '#8fe8ff');
    // mandibles
    rect(x + 18, y + 20, 4, 4, light);
    rect(x + 32, y + 20, 4, 4, light);
    // energy sword
    const sx = x + (b.face > 0 ? 50 : -22);
    ctx.globalAlpha = 0.4;
    rect(sx - 4, y + 30, 8, 34, '#8a5aff');
    ctx.globalAlpha = 1;
    rect(sx, y + 32, 3, 30, '#d8c8ff');
    rect(sx - 1, y + 32, 5, 3, '#ffffff');
    rect(x + (b.face > 0 ? 44 : 2), y + 40, 8, 4, '#2a1a4a');
    // shield shimmer
    if (b.shield > 0) {
      ctx.globalAlpha = 0.10 + (b.shieldFlash > 0 ? 0.25 : 0) + Math.sin(g.time * 4) * 0.03;
      rect(x - 4, y - 2, b.w + 8, b.h + 6, '#8fe8ff');
      ctx.globalAlpha = 1;
    }
    // the wind-up: the ground shows where the coming blow will land
    if (b.state === 'tell' && !b.dead) {
      const k = clamp(b.t / (b.dur || 0.5), 0, 1);
      const target = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
      const tx = target ? target.x + target.w / 2 : x;
      const ty = target ? target.y + target.h * 0.45 : y + 40;
      const col = b.attack === 'charge' || b.attack === 'dash' || b.attack === 'thrust' || b.attack === 'leap' || b.attack === 'quake' ? '#ff9a6a'
        : b.attack === 'plasma' || b.attack === 'guard' || b.attack === 'reposition' || b.attack === 'parry' ? '#8fe8ff'
          : b.attack === 'grenade' || b.attack === 'hook' || b.attack === 'mines' ? '#c8a0ff'
            : b.attack === 'feint' || b.attack === 'beam' ? '#ff8ad8'
              : b.attack === 'blink' ? '#8a5aff' : '#d8c8ff';
      const pulse = 0.22 + 0.5 * k;
      ctx.globalAlpha = pulse;
      if (b.attack === 'sweep' || b.attack === 'spin') rect(x - 100, y + 74, b.w + 200, 3, col);
      else if (b.attack === 'charge') rect(b.face > 0 ? x + b.w : x - 260, y + 70, 260, 3, col);
      else if (b.attack === 'dash') rect(b.face > 0 ? x + b.w : x - 170, y + 70, 170, 3, col);
      else if (b.attack === 'thrust') rect(b.face > 0 ? x + b.w : x - 120, y + 64, 120, 2, col);
      else if (b.attack === 'leap') {
        rect(x - 56, y + 74, b.w + 112, 3, col);
        rect(x + b.w / 2 - 1, y + 20, 2, 54, col);
      } else if (b.attack === 'quake') {
        rect(x - 180, y + 74, b.w + 360, 3, col);
        rect(x + b.w / 2 - 1, y + 20, 2, 54, col);
      } else if (b.attack === 'hook' || b.attack === 'beam') {
        ctx.strokeStyle = col;
        ctx.lineWidth = b.attack === 'beam' ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x + b.w / 2, y + 38);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      } else if (b.attack === 'mines') {
        for (const off of [-100, 0, 100]) rect(tx + off - 9, g.level.groundY - 4, 18, 3, col);
      } else if (b.attack === 'blink') {
        rect(x - 8, y + 8, b.w + 16, b.h - 16, col);
        rect(tx - 10, y + 8, 20, b.h - 16, col);
      } else if (b.attack === 'parry') {
        rect(x - 8, y + 8, b.w + 16, b.h - 16, col);
        rect(x - 2, y + 2, b.w + 4, 2, '#ffffff');
      } else if (b.attack === 'plasma' || b.attack === 'grenade') rect(x + b.w / 2 - 3, y + 28, 6, 6, col);
      else if (b.attack === 'guard' || b.attack === 'reposition') rect(x - 4, y + b.h - 18, b.w + 8, 2, col);
      else rect(x - 6, y + 2, b.w + 12, b.h - 4, col);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (b.enraged && !b.dead) {
      ctx.globalAlpha = 0.10 + Math.sin(g.time * 6) * 0.04;
      rect(x - 10, y, b.w + 20, b.h, '#ff7a4a');
      ctx.globalAlpha = 1;
    }
  }

  function drawGrenade(g) {
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead || pr.kind !== 'plasmagrenade') continue;
      const x = Math.round(pr.x), y = Math.round(pr.y);
      rect(x - 5, y - 5, 10, 10, '#3a2a5a');
      rect(x - 3, y - 3, 6, 6, '#8a5aff');
      ctx.globalAlpha = 0.3;
      rect(x - 8, y - 8, 16, 16, '#8a5aff');
      ctx.globalAlpha = 1;
    }
  }

  // a richer battlefield pass (overrides the earlier draft)
  function drawField(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1e2a36');
    grd.addColorStop(0.5, '#4a5a66');
    grd.addColorStop(1, '#2a3438');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // stars
    for (let i = 0; i < 50; i++) {
      const x = ((i * 97 - g.cam.x * 0.02) % (W + 20) + W + 20) % (W + 20) - 10;
      const y = 6 + (i * 37) % 150;
      ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(g.time * 1.2 + i));
      rect(x, y, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1, '#dce8ff');
    }
    ctx.globalAlpha = 1;

    // the Pillar of Autumn, huge on the horizon
    const ax = 250 - (g.cam.x * 0.06) % 720;
    ctx.globalAlpha = 0.96;
    rect(ax - 34, 92, 40, 44, '#24323a');
    rect(ax - 46, 100, 16, 28, '#8fe8ff');
    rect(ax - 40, 104, 8, 20, '#d8fbff');
    rect(ax, 78, 340, 64, '#1a262e');
    rect(ax + 26, 60, 280, 22, '#24323a');
    rect(ax + 70, 44, 200, 18, '#2e3e46');
    rect(ax + 120, 32, 110, 14, '#3a4a52');
    rect(ax + 336, 88, 54, 30, '#1a262e');
    rect(ax + 386, 96, 26, 16, '#141e24');
    rect(ax, 78, 340, 2, '#3a4a52');
    rect(ax, 140, 340, 2, '#0e161a');
    for (let i = 0; i < 13; i++) rect(ax + 34 + i * 24, 96, 10, 4, '#8fe8ff');
    for (let i = 0; i < 9; i++) rect(ax + 80 + i * 24, 66, 8, 3, '#5ac8e8');
    rect(ax + 150, 108, 90, 3, '#2e3e46');
    ctx.globalAlpha = 1;
    text('PILLAR OF AUTUMN', ax + 170, 158, 6, 'rgba(143,232,255,0.55)', 'center');

    // a second frigate and a Covenant phantom
    const fx = 760 - (g.cam.x * 0.10) % 900;
    ctx.globalAlpha = 0.5;
    rect(fx, 70, 120, 18, '#2e3e46');
    rect(fx + 20, 58, 70, 12, '#3a4a52');
    rect(fx + 110, 74, 24, 10, '#24323a');
    for (let i = 0; i < 4; i++) rect(fx + 24 + i * 18, 64, 6, 2, '#8fe8ff');
    ctx.globalAlpha = 1;
    const px = 980 - (g.cam.x * 0.16) % 1100;
    if (px > -80 && px < W + 80) {
      ctx.globalAlpha = 0.55;
      rect(px, 54, 70, 14, '#4a3a6a');
      rect(px + 14, 44, 40, 10, '#5a4a7a');
      rect(px + 6, 68, 10, 8, '#3a2a5a');
      rect(px + 54, 68, 10, 8, '#3a2a5a');
      rect(px + 30, 48, 10, 4, '#8a5aff');
      ctx.globalAlpha = 1;
    }

    // distant hills, smoke and fire
    for (let i = 0; i < 5; i++) {
      const x = i * 260 - (g.cam.x * 0.3) % 260;
      rect(x, 220, 220, 80, '#3a4a44');
      rect(x + 40, 200, 120, 30, '#42524a');
    }
    for (let i = 0; i < 5; i++) {
      const x = 120 + i * 220 - (g.cam.x * 0.5) % 220;
      ctx.globalAlpha = 0.16;
      rect(x, 110 - (i % 2) * 30, 40, 130, '#1a2428');
      ctx.globalAlpha = 1;
    }
    // explosions on the horizon
    for (let i = 0; i < 3; i++) {
      const ex = 300 + i * 380 - (g.cam.x * 0.4) % 1140;
      if (ex < -60 || ex > W + 60) continue;
      const f = 0.5 + 0.5 * Math.sin(g.time * 3 + i * 2.1);
      ctx.globalAlpha = 0.25 + f * 0.35;
      rect(ex, 190, 26, 16, '#ff9a4a');
      rect(ex + 6, 184, 14, 10, '#ffd76a');
      ctx.globalAlpha = 0.12 + f * 0.1;
      rect(ex - 6, 150, 38, 40, '#ff7a4a');
      ctx.globalAlpha = 1;
    }

    const y = g.level.groundY;
    // UNSC bunker and tower
    const bx = 220 - g.cam.x;
    if (bx > -160 && bx < W + 160) {
      rect(bx, y - 84, 110, 84, '#3a4a4a');
      rect(bx, y - 84, 110, 4, '#5a6a6a');
      rect(bx + 10, y - 60, 26, 60, '#1a2428');
      rect(bx + 70, y - 70, 24, 16, '#2a3a3a');
      rect(bx + 74, y - 66, 16, 8, '#8fe8ff');
      rect(bx + 96, y - 120, 3, 36, '#4a5a5a');
      ctx.globalAlpha = 0.5;
      rect(bx + 94, y - 124, 7, 4, '#8fe8ff');
      ctx.globalAlpha = 1;
      rect(bx + 30, y - 96, 2, 12, '#4a5a5a');
      rect(bx + 32, y - 96, 18, 10, '#3a5a7a');
    }
    // sandbag line and UNSC troopers
    for (const sx of [340, 700, 1100, 1460]) {
      const x = sx - g.cam.x;
      if (x < -80 || x > W + 80) continue;
      for (let i = 0; i < 3; i++) rect(x + i * 5, y - 8 - i * 5, 30 - i * 3, 5, '#6a6a4a');
      rect(x, y - 8, 34, 2, '#8a8a6a');
      rect(x + 12, y - 26, 8, 18, '#4a5a6a');
      rect(x + 13, y - 30, 6, 5, '#5a6a7a');
      rect(x + 14, y - 29, 4, 2, '#8fe8ff');
      rect(x + 20, y - 22, 8, 2, '#3a4a4a');
    }
    // wrecked warthog
    const wx = 760 - (g.cam.x * 0.9) % 1200;
    if (wx > -120 && wx < W + 120) {
      rect(wx, y - 30, 70, 22, '#4a5a3a');
      rect(wx + 8, y - 40, 40, 12, '#3a4a2a');
      rect(wx + 14, y - 38, 28, 8, '#2a3a2a');
      rect(wx + 6, y - 10, 14, 10, '#1a2420');
      rect(wx + 50, y - 10, 14, 10, '#1a2420');
      rect(wx + 66, y - 26, 18, 8, '#3a4a2a');
      ctx.globalAlpha = 0.2;
      rect(wx + 20, y - 52, 18, 14, '#1a2428');
      ctx.globalAlpha = 1;
    }
    // wrecked scorpion
    const tx = 1280 - g.cam.x;
    if (tx > -140 && tx < W + 140) {
      rect(tx, y - 34, 90, 24, '#3a4a3a');
      rect(tx + 20, y - 46, 46, 14, '#2e3a2e');
      rect(tx + 60, y - 30, 40, 8, '#2a3a2a');
      rect(tx + 8, y - 10, 18, 10, '#1a2420');
      rect(tx + 62, y - 10, 18, 10, '#1a2420');
      ctx.globalAlpha = 0.25;
      rect(tx + 30, y - 60, 20, 16, '#1a2428');
      ctx.globalAlpha = 1;
    }
    // crates
    for (const cx of [340, 640, 1120, 1420]) {
      const x = cx - g.cam.x;
      if (x < -60 || x > W + 60) continue;
      rect(x, y - 26, 30, 26, '#5a6a4a');
      rect(x, y - 26, 30, 3, '#7a8a6a');
      rect(x + 4, y - 18, 22, 2, '#3a4a2a');
    }
    // plasma burns
    for (let i = 0; i < 6; i++) {
      const x = ((i * 173 + g.time * 6) % (W + 40)) - 20;
      ctx.globalAlpha = 0.18;
      rect(x, y - 6, 18, 4, '#8a5aff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!isBattle(g.level)) { baseDrawBackground(g); return; }
    drawField(g);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.covenant) { drawCovenant(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.zealot) {
      if (b.dead && stage !== 'dying') return;
      drawZealot(g, b);
      return;
    }
    baseDrawBoss(g, b);
  };

  const baseDrawProjectiles = drawProjectiles;
  drawProjectiles = function (g) {
    baseDrawProjectiles(g);
    // the green plasma pistol blasts get a hot core and a soft bloom
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead || pr.kind !== 'covplasma') continue;
      const x = Math.round(pr.x), y = Math.round(pr.y);
      ctx.globalAlpha = 0.22 + Math.sin(g.time * 20 + pr.x) * 0.06;
      rect(x - 6, y - 6, 12, 12, '#7dff6a');
      ctx.globalAlpha = 0.65;
      rect(x - 3, y - 3, 6, 6, '#b6ff9a');
      ctx.globalAlpha = 1;
      rect(x - 1, y - 4, 2, 8, '#ffffff');
    }
    for (const pr of g.projectiles || []) {
      if (!pr || pr.dead) continue;
      if (pr.kind === 'hook') {
        const ox = pr.owner ? pr.owner.x + pr.owner.w / 2 : pr.x;
        const oy = pr.owner ? pr.owner.y + 34 : pr.y;
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = '#c8a0ff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(pr.x, pr.y); ctx.stroke();
        ctx.globalAlpha = 1;
        rect(pr.x - 4, pr.y - 4, 8, 8, '#d8c8ff');
      } else if (pr.kind === 'shockwave') {
        for (const vx of [pr.vx, pr.vx2]) {
          const x = Math.round(pr.x + vx * pr.t);
          ctx.globalAlpha = 0.55;
          rect(x - 10, pr.y - 4, 20, 8, '#ff9a6a');
          rect(x - 5, pr.y - 9, 10, 4, '#ffd0a0');
          ctx.globalAlpha = 1;
        }
      } else if (pr.kind === 'plasmamine') {
        const f = clamp(pr.fuse / 0.75, 0, 1);
        ctx.globalAlpha = 0.35 + (1 - f) * 0.45;
        rect(pr.x - 8, pr.y - 8, 16, 16, '#c8a0ff');
        rect(pr.x - 3, pr.y - 3, 6, 6, '#ffffff');
        ctx.globalAlpha = 1;
      } else if (pr.kind === 'swordbeam') {
        const a = Math.atan2(pr.vy, pr.vx);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(a);
        ctx.globalAlpha = 0.8;
        rect(-18, -3, 36, 6, '#ff8ad8');
        rect(-10, -1, 20, 2, '#ffffff');
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }
    drawGrenade(g);
  };

  const baseDrawGate = drawGate;
  drawGate = function (g, open) {
    if (!isBattle(g.level)) { baseDrawGate(g, open); return; }
    const x = Math.round(g.level.gate.x), y = Math.round(g.level.gate.y);
    rect(x - 6, y - 46, 60, 124, '#2a3a3a');
    rect(x - 2, y - 42, 52, 116, '#3a4a4a');
    rect(x - 2, y - 42, 52, 2, '#5a6a6a');
    text('NO WAY BACK', x + 24, y + 82, 6, '#5a6a6a', 'center');
  };

  // metal decks and grating instead of stone ledges
  const baseDrawPlats = drawPlats;
  drawPlats = function (g) {
    if (!isBattle(g.level)) { baseDrawPlats(g); return; }
    const y = g.level.groundY;
    rect(0, y, g.level.width, 74, '#2a3438');
    rect(0, y, g.level.width, 4, '#5a6a6a');
    rect(0, y + 4, g.level.width, 2, '#1a2428');
    for (let x = Math.floor(g.cam.x / 80) * 80; x < g.cam.x + W + 80; x += 80) {
      rect(x, y + 6, 1, 68, '#1e2a2c');
      rect(x + 4, y + 10, 30, 2, '#3a4a4a');
    }
    for (let x = Math.floor(g.cam.x / 40) * 40; x < g.cam.x + W + 40; x += 40) {
      rect(x, y + 2, 12, 2, '#c8a24a');
    }
    for (const p of g.level.plats) {
      if (p.wall || p.g) continue;
      rect(p.x, p.y, p.w, p.h, '#3a4a4a');
      rect(p.x, p.y, p.w, 2, '#7a8a86');
      rect(p.x, p.y + p.h - 2, p.w, 2, '#1a2428');
      for (let x = p.x + 6; x < p.x + p.w - 4; x += 10) rect(x, p.y + 3, 1, p.h - 5, '#2a3a3a');
      rect(p.x + 4, p.y + 2, 10, 2, '#c8a24a');
      rect(p.x + p.w - 8, p.y - 3, 3, 3, '#8fe8ff');
    }
    rect(-80, 0, 80, H, '#1a2428');
    rect(g.level.width, 0, 80, H, '#1a2428');
  };

  // UNSC props instead of torches and banners
  const baseWallProps = hvWallProps;
  hvWallProps = function (g) {
    if (!isBattle(g.level)) { baseWallProps(g); return; }
    const y = g.level.groundY, t = g.time;
    for (const x of [180, 620, 1060, 1500]) {
      if (x < g.cam.x - 60 || x > g.cam.x + W + 60) continue;
      rect(x, y - 96, 3, 96, '#3a4a4a');
      rect(x - 6, y - 100, 15, 4, '#2a3a3a');
      ctx.globalAlpha = 0.5 + Math.sin(t * 2 + x) * 0.1;
      rect(x - 4, y - 98, 11, 2, '#8fe8ff');
      ctx.globalAlpha = 1;
      hvGlow(x + 1, y - 98, 40, '#8fe8ff', 0.10);
    }
    for (const x of [380, 820, 1260]) {
      if (x < g.cam.x - 60 || x > g.cam.x + W + 60) continue;
      for (let i = 0; i < 3; i++) rect(x + i * 4, y - 10 - i * 5, 26 - i * 2, 5, '#6a6a4a');
      rect(x, y - 10, 30, 2, '#8a8a6a');
    }
    const fx = 520;
    if (fx > g.cam.x - 40 && fx < g.cam.x + W + 40) {
      rect(fx, y - 70, 2, 70, '#4a5a5a');
      rect(fx + 2, y - 68, 22, 12, '#3a5a7a');
      rect(fx + 6, y - 64, 6, 4, '#8fe8ff');
    }
    const bx = 980;
    if (bx > g.cam.x - 40 && bx < g.cam.x + W + 40) {
      rect(bx, y - 16, 10, 16, '#3a4a4a');
      ctx.globalAlpha = 0.4 + Math.abs(Math.sin(t * 3)) * 0.6;
      rect(bx + 2, y - 20, 6, 5, '#ff7a4a');
      ctx.globalAlpha = 1;
    }
  };

  // the shield bar under the boss plate
  const baseDrawHUD = drawHUD;
  drawHUD = function (g) {
    baseDrawHUD(g);
    const b = g && g.boss;
    if (!b || !b.zealot || b.dead || b.state === 'intro') return;
    const hudY = TOUCH_UI ? 34 : 0;
    const w = 452, x = W / 2 - w / 2, y = 80 + hudY + 42;
    rect(x, y, w, 8, 'rgba(6,7,11,0.8)');
    rect(x, y, w, 1, 'rgba(143,232,255,0.5)');
    const k = clamp(b.shield / b.maxShield, 0, 1);
    if (k > 0) rect(x + 2, y + 2, (w - 4) * k, 4, '#8fe8ff');
    text('SHIELDS', x + 4, y - 8, 6, '#8fe8ff');
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level || !g.player) return;
    if (g.mode !== 'play' && g.mode !== 'paused') return;
    if (isBattle(g.level)) withCam(g, () => drawChief(g));
    if (!isBattle(g.level) && chief) withCam(g, () => drawChief(g));
    drawPelican(g);
    if (stage === 'abduct' && g.player) withCam(g, () => drawPlayer(g, g.player));
    if (bubble && bubble.t > 0) {
      const p = g.player;
      const w = Math.max(120, textWidth(bubble.text, 6) + 16);
      const x = clamp(p.x + 6 - g.cam.x, w / 2 + 6, W - w / 2 - 6), y = p.y - 28;
      rect(x - w / 2, y - 12, w, 16, 'rgba(9,11,17,0.9)');
      rect(x - w / 2, y - 12, 2, 16, '#8fe8ff');
      text(bubble.text, x, y - 8, 6, '#d8fbff', 'center');
    }
  };

  // ---------------------------------------------------------------- the companion
  function chiefAlly() {
    return chief;
  }

  function toggleChief() {
    const g = GAME;
    if (!g || !g.run || !g.run.chief) return false;
    if (chief) {
      chief = null;
      g.run.chiefOn = false;
      banner('MASTER CHIEF STANDS DOWN', 'HE WILL WAIT', '#8fe8ff');
      return true;
    }
    if (!g.player) return false;
    chief = makeChief(g);
    chief.x = g.player.x - 30;
    chief.y = g.player.y;
    g.run.chiefOn = true;
    g.run.pal = 'chief';
    banner('MASTER CHIEF JOINS', 'THE GREEN SOLDIER IS WITH YOU', '#8fe8ff');
    say('pickup');
    return true;
  }

  // the ally follows in normal play too
  const baseUpdate2 = update;
  update = function (dt) {
    baseUpdate2(dt);
    const g = GAME;
    if (!g || !g.player || !g.level) return;
    if (stage === 'none' && g.mode === 'play' && !isBattle(g.level) && g.run && g.run.chief) {
      if (window.__summon ? window.__summon.allows('chief') : true) {
        // a selected Chief walks out with the others, without another toggle
        if (!chief) { chief = makeChief(g); g.run.chiefOn = true; }
        allyStep(g, dt);
      } else { chief = null; g.run.chiefOn = false; }
    }
  };

  window.__chief = {
    get unlocked() { return !!(GAME && GAME.run && GAME.run.chief); },
    get ally() { return !!chief; },
    toggle: toggleChief,
    summon: () => (chief ? true : toggleChief()),
    dismiss: () => (chief ? toggleChief() : false)
  };

  // ---------------------------------------------------------------- test hooks
  window.__pelican = {
    chance: CHANCE,
    get stage() { return stage; },
    get active() { return !!(back || (GAME && GAME.level && isBattle(GAME.level))); },
    get seen() { return !!(GAME && GAME.run && GAME.run.pelicanSeen); },
    get chiefSeen() { return !!(GAME && GAME.run && GAME.run.pelicanChief); },
    get zealotSeen() { return !!(GAME && GAME.run && GAME.run.pelicanZealot); },
    get beaten() { return !!(GAME && GAME.run && GAME.run.pelicanBeaten); },
    get rifle() { return !!(GAME && GAME.run && GAME.run.pelicanRifle); },
    get chief() { return !!(GAME && GAME.run && GAME.run.chief); },
    get ally() { return !!chief; },
    chiefAlly: () => chief,
    spawnChief() {
      const g = GAME;
      if (!g || !g.run || !g.run.chief || !g.player) return null;
      if (!chief) { chief = makeChief(g); g.run.chiefOn = true; }
      g.run.pal = 'chief';
      return chief;
    },
    dismissChief() {
      const g = GAME;
      chief = null;
      if (g && g.run) g.run.chiefOn = false;
      return true;
    },
    get wave() { return wave; },
    get wavePlan() { return WAVE_MIX.map(w => w.grunt + w.jackal + w.elite); },
    get waveMix() { return WAVE_MIX.map(w => ({ grunt: w.grunt, jackal: w.jackal, elite: w.elite })); },
    get newMoves() { return ['hook', 'quake', 'blink', 'mines', 'beam', 'parry']; },
    get zealotBaseHp() { return ZEALOT_HP; },
    get zealotBaseDmg() { return ZEALOT_DMG; },
    get zealotBuff() { return ZEALOT_BUFF; },
    get parryCounter() { const b = GAME && GAME.boss; return !!(b && b.zealot && b.parryCounter); },
    get boss() { return !!(GAME && GAME.boss && GAME.boss.zealot && !GAME.boss.dead); },
    get shield() { return GAME && GAME.boss && GAME.boss.zealot ? GAME.boss.shield : 0; },
    get zealotMaxHp() { return GAME && GAME.boss && GAME.boss.zealot ? GAME.boss.maxHp : 0; },
    get zealotState() { return GAME && GAME.boss && GAME.boss.zealot ? GAME.boss.state : null; },
    get zealotAttack() { return GAME && GAME.boss && GAME.boss.zealot ? GAME.boss.attack : null; },
    get zealotGap() { const b = GAME && GAME.boss; return b && b.zealot && GAME.player ? zealotGap(b, GAME.player) : -1; },
    get zealotPhase() { const b = GAME && GAME.boss; return b && b.zealot ? (b.phaseFlips || 0) : 0; },
    get lastHit() { const b = GAME && GAME.boss; return b && b.zealot ? b.lastHit || null : null; },
    get chiefHp() { return chief ? Math.round(chief.hp) : 0; },
    get chiefDead() { return !!(chief && chief.dead); },
    hurtChief(n) { return chief ? chiefHurt(GAME, n === undefined ? 20 : n, chief.x) : false; },
    get covShots() { return covShotCount; },
    get cov() {
      return (GAME && GAME.enemies ? GAME.enemies : []).filter(e => e && e.covenant).map(e => ({
        name: e.covName, kind: e.covType, hp: Math.round(e.hp), max: e.maxHp,
        state: e.state, mood: +(e.covMood || 0).toFixed(2), shots: e.covShots || 0,
        leaderDead: !!(e.covLeader && e.covLeader.dead)
      }));
    },
    covTarget() {
      const e = (GAME && GAME.enemies ? GAME.enemies : []).find(x => x && x.covenant && !x.dead);
      const t = e ? covTarget(GAME, e) : null;
      if (!t) return null;
      if (t.kind === 'chief') return 'chief';
      return t.p === GAME.player ? 'p1' : (t.p === GAME.p2 ? 'p2' : 'knight');
    },
    covFire() {
      let n = 0;
      for (const e of (GAME && GAME.enemies ? GAME.enemies : [])) {
        if (!e || !e.covenant || e.dead) continue;
        const t = covTarget(GAME, e);
        if (t && covShoot(GAME, e, t)) n++;
      }
      return n;
    },
    killLeader() {
      const e = (GAME && GAME.enemies ? GAME.enemies : []).find(x => x && x.covenant && x.covType === 'elite' && !x.dead);
      if (!e) return false;
      e.hp = 0;
      e.dead = true;
      return true;
    },
    // developer testing: which attack the deck would choose at this distance
    nextAttack() {
      const g = GAME, b = g && g.boss, p = g && g.player;
      if (!b || !b.zealot || b.dead || !p) return null;
      pickAttack(b, p);
      return b.attack;
    },
    get chiefShield() { return chief ? chief.shield : 0; },
    get line() { return bubble ? bubble.text : null; },
    get chiefMaxShield() { return chief ? chief.maxShield : 0; },
    get arena() { return !!(GAME && GAME.level && isBattle(GAME.level)); },
    get pelican() { return pelican ? { x: pelican.x, y: pelican.y } : null; },
    start() {
      const g = GAME;
      if (!g || !g.player) return false;
      arriveT = 0.01;
      pelican = { x: g.player.x + 20, y: 100, t: 1 };
      stage = 'arrive';
      g.run.pelican = 'active';
      g.run.pelicanSeen = true;
      return true;
    },
    enter() { return enterBattle(GAME); },
    tick(n, dt) { for (let i = 0; i < (n || 1); i++) update(dt || 1 / 60); },
    attack(name) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.zealot || b.dead) return false;
      b.rise = 0; b.state = 'tell'; b.attack = name; b.t = 0; b.dur = 0.02;
      b.did = false; b.fired = 0;
      return true;
    },
    hurt(n) {
      const g = GAME, b = g && g.boss;
      if (!b || !b.zealot || b.dead) return false;
      b.rise = 0; b.state = 'idle';
      damageBoss(g, b, n || 100, b.x, false);
      return true;
    },
    kill() {
      const g = GAME, b = g && g.boss;
      if (!b || !b.zealot || b.dead) return false;
      b.shield = 0;
      damageBoss(g, b, 99999, b.x, false);
      return true;
    },
    spawnWave() { if (GAME && stage === 'battle') spawnWave(GAME); return true; },
    zealot() { if (GAME) startZealot(GAME); return true; },
    toggleChief,
    leave() { return leaveBattle(GAME); },
    clear() {
      stage = 'none'; back = null; pelican = null; chief = null; zealot = null; bubble = null;
      if (GAME && GAME.run) {
        GAME.run.pelican = 'none'; GAME.run.pelicanSeen = false; GAME.run.pelicanChief = false;
        GAME.run.pelicanZealot = false; GAME.run.pelicanBeaten = false; GAME.run.pelicanRifle = false;
      }
    }
  };
})();
