/* Hollow Vigil: Five Nights at Freddy's — Locked In.
   One hidden room in a hundred of the ordinary ones is not a stone chamber at
   all. It is the front of an abandoned pizzeria. The knight steps in, the door
   slams, and the only way out is through whichever animatronic is awake.

   The room uses the hidden-room system in js/secret.js: the crack, the roll,
   the way back and the exact return to the campaign all belong to that file.
   This file owns the restaurant, the five fights and their rewards.

   The fight is a normal boss: the campaign's weapons, spells, companions and
   summons work, and js/bossscale.js adds the co-op health and damage. A defeat
   here never advances the campaign. The exit unlocks when the animatronic
   falls; the knight may leave whenever he is ready. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof createBoss !== 'function') return;
  if (typeof drawBoss !== 'function' || typeof render !== 'function') return;
  if (typeof proj !== 'function' || typeof BOSS_AI !== 'object' || !BOSS_AI) return;

  const CHANCE = 0.01;              // one ordinary hidden room in a hundred
  const NAME = "FREDDY FAZBEAR'S PIZZA";
  const GROUND = 300;
  const WIDTH = 2600;
  const ARENA = 1980;               // the security office: the fight starts here
  const EXIT_X = 54;
  const UNLOCK_TIME = 2.4;          // the animatronic falls, then the lock clicks

  // ---------------------------------------------------------------- the roster
  const ROSTER = [
    {
      id: 'freddy', name: 'FREDDY FAZBEAR', ai: 'freddy', color: '#8a5a2b',
      hp: 620, hpLv: 52, dmg: 20, dmgLv: 1.1, w: 44, h: 72,
      intro: 'THE BEAR ON THE STAGE IS AWAKE',
      reward: 'tophat'
    },
    {
      id: 'bonnie', name: 'BONNIE', ai: 'bonnie', color: '#6f5aa8',
      hp: 560, hpLv: 45, dmg: 18, dmgLv: 1.0, w: 38, h: 70,
      intro: 'THE RABBIT DOES NOT KNOCK',
      reward: 'pick'
    },
    {
      id: 'chica', name: 'CHICA', ai: 'chica', color: '#d8b83a',
      hp: 700, hpLv: 55, dmg: 22, dmgLv: 1.1, w: 42, h: 68,
      intro: 'THE CHICKEN IS STILL HUNGRY',
      reward: 'cupcake'
    },
    {
      id: 'foxy', name: 'FOXY', ai: 'foxy', color: '#b8402e',
      hp: 520, hpLv: 42, dmg: 19, dmgLv: 1.2, w: 36, h: 66,
      intro: 'THE PIRATE DOES NOT WAIT',
      reward: 'hook'
    },
    {
      id: 'golden', name: 'GOLDEN FREDDY', ai: 'golden', color: '#c9a83a',
      hp: 580, hpLv: 48, dmg: 21, dmgLv: 1.1, w: 42, h: 72,
      intro: 'THE EMPTY SUIT IS NOT EMPTY',
      reward: 'bowtie'
    }
  ];

  const REWARDS = {
    tophat: { base: 'holloweye', name: "FREDDY'S TOP HAT", rarity: 4, effect: 'crit', v: 0.12, desc: '12% critical hits' },
    pick: { base: 'bloodstone', name: "BONNIE'S GUITAR PICK", rarity: 3, effect: 'lifesteal', v: 0.10, desc: '10% lifesteal' },
    cupcake: { base: 'seed', name: "CHICA'S CUPCAKE", rarity: 3, effect: 'heal', v: 6, desc: '+6 hp per kill' },
    hook: { base: 'thornlet', name: "FOXY'S HOOK", rarity: 3, effect: 'thorns', v: 9, desc: 'reflect 9 damage' },
    bowtie: { base: 'holloweye', name: 'GOLDEN BOW TIE', rarity: 4, effect: 'crit', v: 0.18, desc: '18% critical hits' }
  };

  let inRoom = false;
  let roomRef = null;
  let room = null;                  // the level we are in
  let phase = 'none';               // none | intro | hunt | fight | fall | open
  let chosen = null;                // the animatronic of this visit
  let forceBoss = null;             // a test names the next one
  let force = false;                // a test asks for the roll to hit
  let defeated = false;
  let unlockT = 0;
  let doorT = 0;                    // the slam and its shake
  let death = null;                 // { b, t } the falling animatronic
  let reward = null;                // the item handed over this visit
  let announced = false;
  let members = [];                 // p2..p4 and the spots they came from
  let flicker = 0;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.4, color: color || '#ffd23d' };
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- the roll
  function roll() {
    if (window.__fnaf && window.__fnaf.disabled) return false;
    if (force) { force = false; return true; }
    // a fight already in progress may never be interrupted by this room
    if (GAME && GAME.boss && !GAME.boss.dead) return false;
    return Math.random() < ngChance(CHANCE);
  }

  function pick() {
    let id = forceBoss;
    forceBoss = null;
    if (!id) id = ROSTER[(Math.random() * ROSTER.length) | 0].id;
    for (const b of ROSTER) if (b.id === id) return id;
    return ROSTER[0].id;
  }

  function def(id, g) {
    const b = ROSTER.find(r => r.id === id) || ROSTER[0];
    return {
      name: b.name, ai: b.ai, color: b.color,
      hp: Math.round(b.hp + g.levelIndex * b.hpLv),
      dmg: Math.round(b.dmg + g.levelIndex * b.dmgLv),
      w: b.w, h: b.h,
      x: ARENA + 330, y: GROUND - b.h
    };
  }

  // ---------------------------------------------------------------- the place
  function makeLevel(g) {
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      // the stage, the kitchen pass and the security desk
      { x: 900, y: 246, w: 430, h: 12, oneway: true },
      { x: 1440, y: 262, w: 190, h: 12, oneway: true },
      { x: 2040, y: 258, w: 150, h: 12, oneway: true },
      { x: 2320, y: 238, w: 110, h: 12, oneway: true },
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: NAME,
        sky: ['#06070b', '#151018'],
        far: '#151018', mid: '#1d1520',
        stone: '#3a3240', stoneDark: '#18141c', top: '#8a7a6a',
        accent: '#ffd23d'
      },
      width: WIDTH, arenaStart: ARENA, arenaW: WIDTH - ARENA,
      groundY: GROUND, plats, grounds: [floor], deco: [],
      spawn: { x: 120, y: GROUND - 40 },
      ember: { x: -200, y: GROUND, used: true },
      chests: [],
      gate: { x: -4000, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      secretExit: { x: EXIT_X, y: GROUND - 78 },
      fnaf: true
    };
  }

  // ---------------------------------------------------------------- in and out
  function begin(g) {
    if (!g || !g.player || !g.level || !g.level.fnaf) return false;
    room = g.level;
    inRoom = true;
    defeated = false;
    unlockT = 0;
    death = null;
    reward = null;
    announced = false;
    doorT = 1.15;
    flicker = 0;
    phase = 'intro';

    // the other knights came in through the same door: walk them in from it,
    // and remember where each of them stood outside
    members = [];
    if (window.__party) {
      for (const w of [2, 3, 4]) {
        const p = window.__party.playerOf(g, w);
        if (!p) continue;
        members.push({ p, x: p.x, y: p.y, cam: 0 });
        p.x = 132 + (w - 1) * 26;
        p.y = GROUND - 40;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.iframes = Math.max(p.iframes || 0, 1.2);
        p.safeX = p.x;
        p.safeY = p.y;
      }
    }

    // a cleared room keeps its empty stage: the exit is already open
    if (roomRef && roomRef.cleared) {
      chosen = roomRef.animatronic || pick();
      g.level.arenaStart = WIDTH + 9999;
      defeated = true;
      phase = 'open';
      banner('THE PIZZERIA IS QUIET', 'THE ANIMATRONIC IS GONE  ·  THE DOOR IS OPEN', '#9fe0bc');
      say('miss');
      return true;
    }

    chosen = roomRef && roomRef.animatronic ? roomRef.animatronic : pick();
    if (roomRef) roomRef.animatronic = chosen;
    if (forceBoss) { chosen = pick(); if (roomRef) roomRef.animatronic = chosen; }
    g.level.boss = def(chosen, g);
    g.boss = null;
    g.bossDefeated = false;
    g.bossIntro = 0;
    g.fogActive = false;
    banner('THE DOORS ARE LOCKED', "YOU AREN'T GOING ANYWHERE.", '#ff5c3d');
    say('boss');
    g.shake = 7;
    return true;
  }

  function stop() {
    if (!inRoom) return;
    const g = GAME;
    // put the other knights back on the exact spots they came from
    if (g && members.length) {
      for (const m of members) {
        const p = m.p;
        if (!p) continue;
        p.x = m.x;
        p.y = m.y;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.safeX = p.x;
        p.safeY = p.y;
        p.iframes = Math.max(p.iframes || 0, 1.2);
      }
    }
    inRoom = false;
    roomRef = null;
    room = null;
    phase = 'none';
    chosen = null;
    forceBoss = null;
    defeated = false;
    unlockT = 0;
    doorT = 0;
    death = null;
    reward = null;
    announced = false;
    members = [];
  }

  function canLeave() {
    return defeated && unlockT <= 0;
  }

  function bump() {
    banner('THE DOORS ARE LOCKED', "YOU AREN'T GOING ANYWHERE. FIND WHAT IS MAKING THAT NOISE.", '#ff5c3d');
    say('miss');
    if (GAME) GAME.shake = Math.max(GAME.shake || 0, 4);
  }

  // ---------------------------------------------------------------- the reward
  function rewardFor(id) {
    const b = ROSTER.find(r => r.id === id) || ROSTER[0];
    const r = REWARDS[b.reward] || REWARDS.tophat;
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 910000 + ((Math.random() * 9000) | 0)),
      kind: 'relic', rarity: r.rarity, base: r.base, name: r.name,
      effect: r.effect, v: r.v, desc: r.desc, fnaf: id
    };
  }

  if (window.__itemDefs) {
    for (const who of ROSTER) {
      (function (r) {
        const rew = REWARDS[r.reward];
        if (!rew) return;
        window.__itemDefs.register({
          id: 'fnaf-' + r.id, kind: 'relic', name: rew.name, source: 'THE OLD PIZZERIA',
          desc: rew.desc, make: () => rewardFor(r.id)
        });
      })(who);
    }
  }

  function grant(g, it) {
    const packs = [];
    if (window.__party) {
      for (const p of [g.player, g.p2, g.p3, g.p4]) {
        if (!p || p.dead) continue;
        const run = window.__party.runOf ? window.__party.runOf(g, p) : g.run;
        if (run && run.inventory && packs.indexOf(run) < 0) packs.push(run);
      }
    }
    if (!packs.length && g.run) packs.push(g.run);
    for (const run of packs) run.inventory.push(rewardForCopy(it));
    try { refreshStats(); } catch (e) { /* older build */ }
    try { if (window.__party && window.__party.refresh) window.__party.refresh(); } catch (e) { /* older build */ }
  }

  // every knight takes their own copy, each with its own uid
  function rewardForCopy(it) {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : it.uid + Math.floor(Math.random() * 1000)),
      kind: it.kind, rarity: it.rarity, base: it.base, name: it.name,
      effect: it.effect, v: it.v, desc: it.desc, fnaf: it.fnaf
    };
  }

  // ---------------------------------------------------------------- the fall
  function fall(g, b) {
    if (!b || b.dead) return;
    b.dead = true;
    b.hp = 0;
    death = { b: b, t: 0 };
    phase = 'fall';
    g.shake = 14;
    g.fogActive = false;
    say('bossdie');
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 60, b.color, 260, 1.4);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 28, '#ffffff', 180, 1.0);
    reward = rewardFor(chosen);
    grant(g, reward);
    for (const p of [g.player, g.p2, g.p3, g.p4]) {
      if (!p || p.dead) continue;
      p.iframes = Math.max(p.iframes || 0, 2.2);
    }
  }

  function unlock(g) {
    defeated = true;
    unlockT = 0;
    phase = 'open';
    if (roomRef) roomRef.cleared = true;
    g.level.gate = { x: -4000, y: GROUND - 78 };
    g.level.gateOpen = false;
    const b = ROSTER.find(r => r.id === chosen) || ROSTER[0];
    banner('THE LOCK CLICKS OPEN', 'NEVER WORKING HERE AGAIN.  ·  YOU TAKE ' + (reward ? reward.name : b.name + ' TROPHY'), '#9fe0bc');
    say('level');
    g.shake = 0;
  }

  // ---------------------------------------------------------------- the clock
  function tick(g, dt) {
    if (!inRoom || g.level !== room) return;
    flicker += dt;
    if (doorT > 0) doorT = Math.max(0, doorT - dt);

    if (g.boss && g.boss.fnafId && !announced) {
      announced = true;
      phase = 'fight';
      const b = ROSTER.find(r => r.id === chosen) || ROSTER[0];
      banner(b.name, b.intro, b.color);
      say('boss');
    }

    if (phase === 'fall' && death) {
      death.t += dt;
      if (death.t > UNLOCK_TIME) unlock(g);
    }

    // the fight starts at the office; before it, the room is only a room
    if (!defeated && !g.boss && phase !== 'fall') {
      if (g.player && g.player.x > ARENA - 60) phase = phase === 'open' ? 'open' : 'hunt';
    }
  }

  // ---------------------------------------------------------------- the five fights
  function hurt(g, b, box, mult) {
    for (const q of playersInHit(g, box)) damagePlayer(g, b.dmg * (mult || 1), b.x + b.w / 2, q);
  }

  function frontBox(b, pad) {
    const p = pad || 0;
    return b.face > 0
      ? { x: b.x + b.w - 8, y: b.y + 10 - p, w: 54 + p, h: b.h - 14 + p }
      : { x: b.x - 54 - p, y: b.y + 10 - p, w: 54 + p, h: b.h - 14 + p };
  }

  // Freddy: slow, deliberate and heavy. A bear does not hurry.
  function aiFreddy(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    if (b.state === 'idle') {
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * 30, 200 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = adx < 110 ? 'swipe' : 'stomp';
        b.dur = b.enraged ? 0.4 : 0.6;
        setBoss(b, 'tell');
      }
    } else if (b.state === 'tell') {
      b.vx = approach(b.vx, 0, 600 * dt);
      if (b.t >= (b.dur || 0.6)) setBoss(b, b.next);
    } else if (b.state === 'swipe') {
      if (!b.did && b.t > 0.2) {
        b.did = true;
        hurt(g, b, frontBox(b), 1.2);
        g.shake = 6;
        say('hit');
        spark(g, b.x + b.w / 2 + b.face * 30, b.y + b.h / 2, 10, '#ffd23d', 140, 0.35);
      }
      if (b.t > 0.8) { setBoss(b, 'rec'); b.dur = 0.6; }
    } else if (b.state === 'stomp') {
      if (!b.did && b.t > 0.4) {
        b.did = true;
        g.shake = 10;
        say('boss');
        for (const dir of [-1, 1]) {
          proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h - 10, vx: dir * 160, vy: 0, r: 7,
            dmg: b.dmg * 0.7, color: '#ffd23d', team: 'enemy', life: 1.8,
            kind: 'wave', solid: true, homing: 0, grav: 0, t: 0, dead: false
          });
        }
        hurt(g, b, { x: b.x - 40, y: b.y + b.h - 28, w: b.w + 80, h: 36 }, 0.9);
      }
      if (b.t > 1.05) { setBoss(b, 'rec'); b.dur = 0.8; }
    } else if (b.state === 'rec') {
      b.vx = approach(b.vx, 0, 600 * dt);
      if (b.t >= (b.dur || 0.8)) {
        setBoss(b, 'idle');
        b.cool = rand(1.3, 2.2) * (b.enraged ? 0.6 : 1);
      }
    } else setBoss(b, 'idle');
  }

  // Bonnie: quick, close and never still. Hops and double swipes.
  function aiBonnie(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    if (b.state === 'idle') {
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * 40, 500 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = Math.random() < 0.5 ? 'hop' : 'double';
        b.dur = b.enraged ? 0.22 : 0.34;
        setBoss(b, 'tell');
      }
    } else if (b.state === 'tell') {
      b.vx = approach(b.vx, 0, 700 * dt);
      if (b.t >= (b.dur || 0.34)) {
        if (b.next === 'hop') {
          setBoss(b, 'hop');
          b.vy = -470;
          b.vx = b.face * 150;
          say('jump');
        } else {
          setBoss(b, 'double');
          b.vx = b.face * 250;
          say('swing');
        }
      }
    } else if (b.state === 'hop') {
      if (!b.did && b.onGround && b.t > 0.12) {
        b.did = true;
        hurt(g, b, { x: b.x - 24, y: b.y + b.h - 26, w: b.w + 48, h: 32 }, 0.9);
        g.shake = 6;
        say('hit');
      }
      if (b.onGround && b.t > 0.3) { setBoss(b, 'rec'); b.dur = 0.45; }
    } else if (b.state === 'double') {
      b.vx = approach(b.vx, b.face * 210, 500 * dt);
      if (!b.did && b.t > 0.16) {
        b.did = true;
        hurt(g, b, frontBox(b, 4), 1);
        g.shake = 5;
        say('hit');
      }
      if (b.t > 0.85) { setBoss(b, 'rec'); b.dur = 0.5; }
    } else if (b.state === 'rec') {
      b.vx = approach(b.vx, 0, 700 * dt);
      if (b.t >= (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = rand(0.45, 1.05) * (b.enraged ? 0.55 : 1);
      }
    } else setBoss(b, 'idle');
  }

  // Chica: heavy blows and a kitchen's worth of falling pans.
  function aiChica(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    if (b.state === 'idle') {
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * 24, 180 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = Math.random() < 0.55 ? 'slam' : 'rain';
        b.dur = b.enraged ? 0.45 : 0.65;
        setBoss(b, 'tell');
      }
    } else if (b.state === 'tell') {
      b.vx = approach(b.vx, 0, 600 * dt);
      if (b.t >= (b.dur || 0.65)) setBoss(b, b.next);
    } else if (b.state === 'slam') {
      if (!b.did && b.t > 0.34) {
        b.did = true;
        g.shake = 11;
        say('boss');
        hurt(g, b, { x: b.x - 52, y: b.y + 4, w: b.w + 104, h: b.h - 4 }, 1.25);
        for (let i = 0; i < 4; i++) {
          proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h - 10, vx: (i - 1.5) * 90, vy: 0, r: 7,
            dmg: b.dmg * 0.6, color: '#d8b83a', team: 'enemy', life: 1.7,
            kind: 'wave', solid: true, homing: 0, grav: 0, t: 0, dead: false
          });
        }
      }
      if (b.t > 1) { setBoss(b, 'rec'); b.dur = 0.8; }
    } else if (b.state === 'rain') {
      if (!b.did && b.t > 0.45) {
        b.did = true;
        const n = b.enraged ? 7 : 5;
        for (let i = 0; i < n; i++) {
          proj(g, {
            x: ARENA + 60 + Math.random() * (WIDTH - ARENA - 120),
            y: 30 - i * 22, vx: 0, vy: 220, r: 6,
            dmg: b.dmg * 0.6, color: '#d8b83a', team: 'enemy', life: 5,
            kind: 'fall', solid: false, homing: 0, grav: 0, t: 0, dead: false
          });
        }
        say('cast');
      }
      if (b.t > 1.1) { setBoss(b, 'rec'); b.dur = 0.7; }
    } else if (b.state === 'rec') {
      b.vx = approach(b.vx, 0, 500 * dt);
      if (b.t >= (b.dur || 0.7)) {
        setBoss(b, 'idle');
        b.cool = rand(1.2, 2) * (b.enraged ? 0.6 : 1);
      }
    } else setBoss(b, 'idle');
  }

  // Foxy: the fastest of them. Long charges, hook first.
  function aiFoxy(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    if (b.state === 'idle') {
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * 55, 420 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = 'charge';
        b.dur = b.enraged ? 0.2 : 0.32;
        setBoss(b, 'tell');
      }
    } else if (b.state === 'tell') {
      b.face = sign(dx);
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t >= (b.dur || 0.32)) {
        setBoss(b, 'charge');
        b.vx = b.face * 430;
        say('swing');
      }
    } else if (b.state === 'charge') {
      if (b.t < 0.5) b.vx = b.face * 430;
      else b.vx = approach(b.vx, 0, 900 * dt);
      if (!b.did && b.t > 0.1) {
        b.did = true;
        hurt(g, b, { x: b.x - 8, y: b.y + 8, w: b.w + 16, h: b.h - 10 }, 1.05);
        g.shake = 5;
        say('hit');
      }
      if (b.t > 0.95) { setBoss(b, 'rec'); b.dur = b.enraged ? 0.45 : 0.65; }
    } else if (b.state === 'rec') {
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t >= (b.dur || 0.65)) {
        setBoss(b, 'idle');
        b.cool = rand(0.5, 1.1) * (b.enraged ? 0.5 : 1);
      }
    } else setBoss(b, 'idle');
  }

  // Golden Freddy: no footsteps. He is somewhere else, then he is here.
  function aiGolden(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p) return;
    if (b.state === 'idle') {
      b.face = sign((p.x + p.w / 2) - (b.x + b.w / 2));
      b.vx = approach(b.vx, 0, 400 * dt);
      b.ghostT = Math.max(0, (b.ghostT || 0) - dt * 2);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = 'vanish';
        b.dur = 0.35;
        setBoss(b, 'tell');
      }
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t >= (b.dur || 0.35)) {
        setBoss(b, 'vanish');
        b.ghostT = 1;
        say('cast');
      }
    } else if (b.state === 'vanish') {
      b.vx = 0;
      if (!b.did && b.t > 0.45) {
        b.did = true;
        // step through the room and come back on the other side of the knight
        const side = p.x > b.x ? -1 : 1;
        b.x = clamp(p.x + side * rand(70, 110), ARENA + 20, WIDTH - b.w - 20);
        b.face = -side;
        spark(g, b.x + b.w / 2, b.y + b.h / 2, 22, '#c9a83a', 170, 0.6);
      }
      if (b.t > 0.7) { setBoss(b, 'appear'); b.dur = 0.25; }
    } else if (b.state === 'appear') {
      b.ghostT = Math.max(0, 1 - b.t / 0.25);
      if (b.t >= (b.dur || 0.25)) {
        setBoss(b, 'souls');
        b.ghostT = 0;
        say('boss');
      }
    } else if (b.state === 'souls') {
      b.vx = 0;
      if (!b.did && b.t > 0.2) {
        b.did = true;
        const n = b.enraged ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2)) + (i - (n - 1) / 2) * 0.32;
          proj(g, {
            x: b.x + b.w / 2, y: b.y + 18, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120,
            r: 6, dmg: b.dmg * 0.75, color: '#c9a83a', team: 'enemy', life: 4,
            kind: 'orb', solid: true, homing: 0.5, grav: 0, t: 0, dead: false
          });
        }
      }
      if (b.t > 1.05) { setBoss(b, 'rec'); b.dur = 0.75; }
    } else if (b.state === 'rec') {
      b.vx = 0;
      if (b.t >= (b.dur || 0.75)) {
        setBoss(b, 'idle');
        b.cool = rand(1, 1.7) * (b.enraged ? 0.55 : 1);
      }
    } else setBoss(b, 'idle');
  }

  BOSS_AI.freddy = aiFreddy;
  BOSS_AI.bonnie = aiBonnie;
  BOSS_AI.chica = aiChica;
  BOSS_AI.foxy = aiFoxy;
  BOSS_AI.golden = aiGolden;

  // ---------------------------------------------------------------- the boss art
  function ears(x, y, col, tall) {
    rect(x - 2, y - (tall ? 16 : 12), 8, tall ? 18 : 14, col);
    rect(x + 18, y - (tall ? 16 : 12), 8, tall ? 18 : 14, col);
    rect(x, y - (tall ? 13 : 9), 4, 10, hvShade(col, -0.25));
    rect(x + 20, y - (tall ? 13 : 9), 4, 10, hvShade(col, -0.25));
  }

  function drawFnafBoss(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const col = hurt ? '#ffffff' : b.color;
    const dark = hvShade(col, -0.3);
    const light = hvShade(col, 0.25);
    const alpha = b.ghostT > 0 ? Math.max(0.15, 1 - b.ghostT * 0.85) : 1;
    const bob = b.state === 'idle' ? Math.sin(b.anim * 4) * 1.5 : 0;
    const lean = b.state === 'tell' ? 4 : b.state === 'charge' || b.state === 'double' ? 7 : 0;

    hvShadowBlob(x + b.w / 2, y + b.h, b.w * 0.62, 4, 0.4);
    hvGlow(x + b.w / 2, y + b.h / 2, b.w * 1.7, b.enraged ? '#ff4d3d' : b.color, b.enraged ? 0.22 : 0.12);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + bob);

    // legs and feet
    rect(7, b.h - 18, 11, 18, dark);
    rect(b.w - 18, b.h - 18, 11, 18, dark);
    rect(4, b.h - 5, 17, 5, hvShade(col, -0.55));
    rect(b.w - 21, b.h - 5, 17, 5, hvShade(col, -0.55));

    // torso and belly
    rect(2, 22, b.w - 4, b.h - 40, col);
    rect(6, 30, b.w - 12, b.h - 54, hvShade(col, 0.12));
    rect(2, 22, b.w - 4, 3, light);

    // arms, with the tell and the swing in them
    const reach = b.state === 'swipe' || b.state === 'double' ? 12 : 0;
    const armY = 26 + (b.state === 'tell' ? -8 : 0);
    rect(-5 - (b.face > 0 ? reach : 0), armY, 9, 26, dark);
    rect(b.w - 4 + (b.face < 0 ? reach : 0), armY, 9, 26, dark);

    // head, muzzle and the two small eyes
    rect(b.w / 2 - 14, 0 + lean, 28, 24, col);
    rect(b.w / 2 - 14, 0 + lean, 28, 3, light);
    rect(b.w / 2 - 8, 14 + lean, 16, 8, hvShade(col, 0.22));
    rect(b.w / 2 - 9, 5 + lean, 6, 5, '#0b0c10');
    rect(b.w / 2 + 3, 5 + lean, 6, 5, '#0b0c10');
    rect(b.w / 2 - 7, 6 + lean, 2, 2, b.enraged ? '#ff2d1d' : '#ffe6b0');
    rect(b.w / 2 + 5, 6 + lean, 2, 2, b.enraged ? '#ff2d1d' : '#ffe6b0');
    rect(b.w / 2 - 4, 18 + lean, 8, 2, '#2a1a10');

    // the small hat
    if (b.fnafId === 'freddy' || b.fnafId === 'golden') {
      rect(b.w / 2 - 15, 3 + lean, 30, 4, '#141018');
      rect(b.w / 2 - 10, -9 + lean, 20, 13, '#141018');
      rect(b.w / 2 - 10, -9 + lean, 20, 2, '#3a3440');
    }

    // the rabbit's long ears
    if (b.fnafId === 'bonnie') ears(b.w / 2 - 13, 2 + lean, col, true);

    // Chica's bib and beak
    if (b.fnafId === 'chica') {
      rect(b.w / 2 - 12, 26, 24, 10, '#e8e0d0');
      text("LET'S EAT", b.w / 2, 28, 5, '#d8b83a', 'center');
      ctx.fillStyle = '#e08a1e';
      ctx.beginPath();
      ctx.moveTo(b.w / 2 - 8, 17 + lean);
      ctx.lineTo(b.w / 2 + 8, 17 + lean);
      ctx.lineTo(b.w / 2, 25 + lean);
      ctx.closePath();
      ctx.fill();
    }

    // Foxy's hook, eyepatch and torn ear
    if (b.fnafId === 'foxy') {
      rect(b.w / 2 - 15, 0, 3, 10, dark);
      rect(b.w / 2 - 9, 4, 7, 5, '#121016');
      rect(b.w / 2 + 3, 5, 6, 5, '#ff6a4a');
      const hx = b.face > 0 ? b.w + 8 : -12;
      rect(hx, 28, 3, 16, '#c8d0dc');
      rect(hx + (b.face > 0 ? 3 : -6), 42, 7, 3, '#c8d0dc');
      rect(hx + (b.face > 0 ? 5 : -8), 44, 3, 8, '#c8d0dc');
    }

    // golden: the suit flickers, and the eyes do not blink
    if (b.fnafId === 'golden') {
      const glowA = 0.25 + Math.sin(g.time * 6) * 0.12;
      hvGlow(b.w / 2, 8 + lean, 36, '#ffd76a', glowA);
      ctx.globalAlpha = alpha * (0.55 + Math.sin(g.time * 9) * 0.2);
      rect(b.w / 2 - 9, 5 + lean, 6, 5, '#0b0c10');
      rect(b.w / 2 + 3, 5 + lean, 6, 5, '#0b0c10');
      ctx.globalAlpha = alpha;
    }

    // the warning colour under a raised blow
    if (b.state === 'tell' || b.state === 'charge' || b.state === 'stomp' || b.state === 'slam') {
      ctx.globalAlpha = alpha * 0.24;
      rect(-16, b.h - 12, b.w + 32, 12, '#ff3b2b');
      ctx.globalAlpha = alpha;
    }

    ctx.restore();
  }

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.fnafId) { drawFnafBoss(g, b); return; }
    return baseDrawBoss(g, b);
  };

  // ---------------------------------------------------------------- the fall art
  function drawFallen(g) {
    if (!death) return;
    const b = death.b;
    const id = b.fnafId;
    const t = Math.min(1, death.t / 0.8);
    // every suit goes down in its own way
    const rot = id === 'bonnie' ? 0.55 * t
      : id === 'chica' ? -0.95 * t
        : id === 'foxy' ? -1.15 * t
          : id === 'golden' ? 0.15 * t
            : 0.3 * t;
    const sink = id === 'freddy' ? 0.5 : id === 'chica' ? 0.2 : 0.35;
    const x = Math.round(b.x), y = Math.round(b.y + b.h * sink * t);
    const col = b.color;
    ctx.save();
    let alpha = Math.max(0, 1 - Math.max(0, death.t - 1.8) / 0.6);
    // the golden suit is not quite here: it thins out and leaves nothing
    if (id === 'golden') alpha *= Math.max(0, 1 - death.t / 1.7) * (0.7 + Math.sin(g.time * 9) * 0.3);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(x, y);
    ctx.rotate(rot);
    rect(2, b.h * 0.35, b.w - 4, b.h * 0.6, hvShade(col, -0.3));
    rect(b.w / 2 - 14, 0, 28, 24, hvShade(col, -0.15));
    rect(b.w / 2 - 9, 5, 5, 4, '#0b0c10');
    rect(b.w / 2 + 4, 5, 5, 4, '#0b0c10');
    if (id === 'freddy' || id === 'golden') {
      // the hat lands beside the bear, not on him
      rect(b.w + 8, 6, 22, 4, '#141018');
      rect(b.w + 14, -4, 12, 10, '#141018');
    }
    if (id === 'foxy') rect(-10, 22, 3, 16, '#c8d0dc');
    if (id === 'bonnie') rect(b.w / 2 - 13, -2, 6, 16, hvShade(col, -0.1));
    ctx.restore();
  }

  // ---------------------------------------------------------------- the room art
  function checkered(g) {
    const y = GROUND;
    for (let x = 0; x < WIDTH; x += 40) {
      const sx = Math.round(x - g.cam.x);
      if (sx < -44 || sx > W + 44) continue;
      rect(sx, y, 40, 8, (x / 40) % 2 ? '#1c181c' : '#2a2428');
      rect(sx, y + 8, 40, 3, '#141014');
    }
  }

  function poster(g, wx, wy, kind) {
    const x = Math.round(wx - g.cam.x);
    if (x < -70 || x > W + 70) return;
    rect(x, wy, 44, 56, '#d8cfae');
    rect(x, wy, 44, 3, '#6a5a38');
    if (kind === 0) {
      rect(x + 10, wy + 12, 24, 26, '#8a5a2b');
      ears(x + 10, wy + 12, '#8a5a2b', false);
      rect(x + 14, wy + 20, 5, 4, '#141018');
      rect(x + 25, wy + 20, 5, 4, '#141018');
      text('FREDDY', x + 22, wy + 42, 5, '#3a2a14', 'center');
    } else if (kind === 1) {
      rect(x + 11, wy + 13, 22, 24, '#6f5aa8');
      rect(x + 13, wy + 2, 5, 14, '#6f5aa8');
      rect(x + 26, wy + 2, 5, 14, '#6f5aa8');
      rect(x + 15, wy + 20, 4, 4, '#141018');
      rect(x + 25, wy + 20, 4, 4, '#141018');
      text('BONNIE', x + 22, wy + 42, 5, '#2a2440', 'center');
    } else if (kind === 2) {
      rect(x + 10, wy + 12, 24, 24, '#d8b83a');
      rect(x + 15, wy + 20, 4, 4, '#141018');
      rect(x + 26, wy + 20, 4, 4, '#141018');
      rect(x + 17, wy + 27, 10, 5, '#e08a1e');
      text('CHICA', x + 22, wy + 42, 5, '#3a3010', 'center');
    } else {
      rect(x + 11, wy + 12, 22, 24, '#b8402e');
      rect(x + 13, wy + 2, 5, 12, '#b8402e');
      rect(x + 26, wy + 2, 5, 12, '#b8402e');
      rect(x + 15, wy + 20, 8, 4, '#141018');
      text('FOXY', x + 22, wy + 42, 5, '#3a1410', 'center');
    }
  }

  function table(g, wx, kind) {
    const x = Math.round(wx - g.cam.x);
    if (x < -80 || x > W + 80) return;
    const y = GROUND;
    rect(x, y - 26, 62, 6, '#6a5a3a');
    rect(x + 4, y - 20, 5, 20, '#4a3e2a');
    rect(x + 53, y - 20, 5, 20, '#4a3e2a');
    if (kind % 3 === 0) {
      // a hat and a plate, left where the party ended
      rect(x + 22, y - 34, 18, 3, '#c8433f');
      rect(x + 27, y - 40, 8, 7, '#c8433f');
      rect(x + 8, y - 28, 10, 2, '#d8d0c0');
    } else if (kind % 3 === 1) {
      // a paper cup and a bendy straw
      rect(x + 30, y - 34, 7, 9, '#d8d0c0');
      rect(x + 32, y - 44, 2, 10, '#c8433f');
    } else {
      // a balloon that never came down
      rect(x + 44, y - 58, 7, 9, '#c8433f');
      rect(x + 47, y - 49, 1, 23, '#8a8a7a');
    }
  }

  function arcade(g, wx) {
    const x = Math.round(wx - g.cam.x);
    if (x < -80 || x > W + 80) return;
    const y = GROUND;
    rect(x, y - 58, 40, 58, '#2a2230');
    rect(x + 3, y - 54, 34, 26, '#121018');
    rect(x + 6, y - 51, 28, 20, '#26304a');
    for (let i = 0; i < 7; i++) rect(x + 8 + (i * 11) % 24, y - 48 + ((i * 7) % 14), 3, 3, i % 2 ? '#ffd23d' : '#5aa9ff');
    rect(x + 8, y - 24, 24, 4, '#3a3240');
    rect(x + 12, y - 18, 4, 4, '#c8433f');
    rect(x + 22, y - 18, 4, 4, '#d8b83a');
    rect(x + 32, y - 18, 4, 4, '#5aa9ff');
  }

  function drawBg(g) {
    if (!inRoom) return;
    const flick = 0.5 + Math.sin(flicker * 17) * 0.18 + Math.sin(flicker * 3.1) * 0.12;
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#06070b');
    grd.addColorStop(0.55, '#131018');
    grd.addColorStop(1, '#0a090d');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // far wall panels
    for (let x = 0; x < WIDTH; x += 120) {
      const sx = Math.round(x - g.cam.x * 0.85);
      if (sx < -130 || sx > W + 130) continue;
      rect(sx, 40, 118, 220, '#1a1420');
      rect(sx, 40, 118, 2, '#2a2030');
      rect(sx + 6, 180, 106, 76, '#161018');
    }

    // the stage curtain and its dead spotlight
    const stx = Math.round(900 - g.cam.x);
    if (stx > -500 && stx < W + 60) {
      rect(stx, 90, 430, 158, '#2a0f16');
      for (let i = 0; i < 14; i++) rect(stx + i * 31, 90, 14, 158, '#3a1420');
      rect(stx, 86, 430, 8, '#6a5a3a');
      ctx.globalAlpha = 0.16 + flick * 0.1;
      rect(stx + 140, 60, 150, 200, '#ffe6b0');
      ctx.globalAlpha = 1;
      // three small stands with nothing on them
      for (let i = 0; i < 3; i++) {
        rect(stx + 70 + i * 120, 220, 52, 26, '#3a3240');
        rect(stx + 76 + i * 120, 214, 40, 6, '#4a4250');
      }
    }

    // the office at the far end
    const offx = Math.round(ARENA - g.cam.x);
    if (offx > -500 && offx < W + 80) {
      rect(offx, 70, WIDTH - ARENA, 190, '#121018');
      rect(offx + 16, 96, 120, 82, '#1c2430');
      rect(offx + 20, 100, 112, 74, '#0a0e16');
      for (let i = 0; i < 5; i++) rect(offx + 26, 108 + i * 13, 100, 2, '#2a4a5a');
      rect(offx + 16, 96, 120, 2, '#4a5a6a');
      rect(offx + 160, 150, 90, 12, '#3a3240');
      text('SECURITY', offx + 205, 138, 6, '#8a9aaa', 'center');
      ctx.globalAlpha = 0.18 + flick * 0.08;
      rect(offx, 70, WIDTH - ARENA, 190, '#ff5c3d');
      ctx.globalAlpha = 1;
    }

    // kitchen counters
    const kx = Math.round(1400 - g.cam.x);
    if (kx > -420 && kx < W + 60) {
      rect(kx, 214, 280, 86, '#26302c');
      rect(kx, 214, 280, 4, '#3e4a44');
      for (let i = 0; i < 4; i++) rect(kx + 14 + i * 68, 230, 46, 54, '#1a211e');
      rect(kx + 20, 176, 54, 26, '#3a3a44');
      rect(kx + 26, 182, 42, 14, '#141018');
      rect(kx + 120, 168, 20, 46, '#4a4a56');
    }

    // posters and arcades
    poster(g, 260, 120, 0);
    poster(g, 640, 118, 1);
    poster(g, 1180, 116, 2);
    poster(g, 1740, 120, 3);
    arcade(g, 720);
    arcade(g, 1300);
    arcade(g, 1840);

    // tables in the dining area and the party rooms
    for (let i = 0; i < 9; i++) table(g, 220 + i * 172, i);

    // ceiling lights that will not stay on
    for (let i = 0; i < 6; i++) {
      const x = Math.round(160 + i * 420 - g.cam.x * 0.9);
      if (x < -60 || x > W + 60) continue;
      rect(x, 20, 44, 5, '#3a3440');
      ctx.globalAlpha = 0.5 + flick * 0.5;
      rect(x + 6, 25, 32, 3, '#ffe6b0');
      ctx.globalAlpha = 0.05 + flick * 0.09;
      rect(x - 40, 28, 124, 120, '#ffe6b0');
      ctx.globalAlpha = 1;
    }

    // party decorations: streamers and a fallen banner
    for (let i = 0; i < 5; i++) {
      const x = Math.round(300 + i * 340 - g.cam.x);
      if (x < -60 || x > W + 60) continue;
      rect(x, 40, 2, 26, '#c8433f');
      rect(x - 8, 64, 18, 6, '#d8b83a');
      rect(x + 20, 50, 2, 20, '#5aa9ff');
    }
    const bx = Math.round(1640 - g.cam.x);
    if (bx > -160 && bx < W + 60) {
      rect(bx, 150, 130, 22, '#3a1420');
      text('HAPPY BIRTHDAY', bx + 65, 156, 6, '#d8b83a', 'center');
      rect(bx + 10, 172, 6, 4, '#3a1420');
    }

    checkered(g);
    void flick;
  }

  function drawDoor(g) {
    const x = Math.round(EXIT_X - g.cam.x);
    const y = g.level.groundY;
    const open = canLeave();
    // the entrance: glass, a red sign, and a shutter that came down
    rect(x - 38, y - 108, 76, 108, '#1c1618');
    rect(x - 32, y - 100, 64, 96, open ? '#2a2a30' : '#151218');
    if (open) {
      ctx.globalAlpha = 0.4 + Math.sin(g.time * 3) * 0.1;
      rect(x - 28, y - 94, 56, 84, '#3a4a5a');
      ctx.globalAlpha = 1;
      text('OUT', x, y - 74, 8, '#9fe0bc', 'center');
    } else {
      for (let i = 0; i < 7; i++) rect(x - 30, y - 98 + i * 14, 60, 9, '#2a2428');
      for (let i = 0; i < 7; i++) rect(x - 30, y - 98 + i * 14, 60, 2, '#3a3440');
      rect(x - 3, y - 56, 6, 12, '#c8433f');
      const shake = doorT > 0 ? Math.sin(doorT * 60) * 2 : 0;
      rect(x - 34 + shake, y - 112, 68, 14, '#3a1410');
      text('LOCKED', x + shake, y - 108, 7, '#ff6a4a', 'center');
    }
    rect(x - 44, y - 120, 88, 5, '#3a3440');
    // the note taped to the glass
    rect(x + 30, y - 84, 18, 20, '#d8cfae');
    rect(x + 33, y - 80, 12, 2, '#6a5a38');
    rect(x + 33, y - 75, 10, 2, '#6a5a38');
    rect(x + 33, y - 70, 12, 2, '#6a5a38');
  }

  function drawFront(g) {
    if (!inRoom) return;
    drawDoor(g);
    drawFallen(g);
    // the locked notice, in the corner of the glass
    if (!canLeave() && phase !== 'fall') {
      ctx.globalAlpha = 0.5 + Math.sin(g.time * 2) * 0.15;
      text('THE DOOR WILL NOT OPEN', 10, 40, 6, '#ff6a4a');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- the prompt
  function prompt(g) {
    if (!inRoom || !g || !g.player) return '';
    const cx = g.player.x + g.player.w / 2;
    if (cx < 140) return canLeave() ? 'E  ·  LEAVE THE PIZZERIA' : 'THE DOOR IS LOCKED';
    if (!defeated && !g.boss) return 'THE DOOR SLAMMED BEHIND YOU  ·  FIND THE OFFICE';
    return '';
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (inRoom) { drawBg(g); return; }
    return baseDrawBackground(g);
  };

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (inRoom) drawFront(g);
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.player) return;
    if (inRoom) tick(g, dt);
  };


  // ---------------------------------------------------------------- the boss death
  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (inRoom && b && b.fnafId) { fall(g, b); return; }
    return baseBossDie(g, b);
  };

  // the boss is made by the campaign's own trigger, so tag it for our art and AI
  const baseCreateBoss = createBoss;
  createBoss = function (d, level) {
    const b = baseCreateBoss(d, level);
    if (d && inRoom && chosen) {
      const r = ROSTER.find(x => x.id === chosen);
      if (r && d.name === r.name) {
        b.fnafId = chosen;
        b.ghostT = 0;
      }
    }
    return b;
  };

  // ---------------------------------------------------------------- the roll in the room
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inRoom) stop();
    baseLoadLevel(i, fresh);
  };

  // ---------------------------------------------------------------- export
  window.__fnaf = {
    chance: CHANCE,
    name: NAME,
    force: false,
    disabled: false,
    ids: ROSTER.map(r => r.id),
    names: ROSTER.map(r => r.name),
    rewards: Object.keys(REWARDS),
    get active() { return inRoom; },
    get phase() { return phase; },
    get id() { return chosen; },
    get boss() { return GAME && GAME.boss && GAME.boss.fnafId ? GAME.boss : null; },
    get unlocked() { return canLeave(); },
    get cleared() { return !!(roomRef && roomRef.cleared); },
    get reward() { return reward; },
    get back() { return members.map(m => ({ x: m.x, y: m.y })); },
    level: makeLevel,
    drawBackground: g => drawBg(g || GAME),
    drawFront: g => drawFront(g || GAME),
    begin: (g, r) => { roomRef = r || {}; return begin(g || GAME); },
    stop: () => stop(),
    canLeave: () => canLeave(),
    bump: () => bump(),
    prompt: g => prompt(g || GAME),
    roll: () => roll(),
    pick: () => pick(),
    forceBoss: id => { forceBoss = id; },
    forceRoom: () => { force = true; },
    forceFight: () => { force = true; },
    rewardFor: id => rewardFor(id),
    enter(which) {
      const g = GAME;
      if (!g || !g.level) return false;
      if (!window.__secret || !window.__secret.addDoor) return false;
      force = true;
      window.__secret.addDoor(which === undefined ? g.player.x - 10 : which);
      return true;
    },
    defeat() {
      const g = GAME;
      if (!g || !g.boss) return false;
      fall(g, g.boss);
      return true;
    },
    unlock() {
      const g = GAME;
      if (!g || !inRoom) return false;
      death = null;
      unlock(g);
      return true;
    },
    setBoss(id) {
      const g = GAME;
      if (!g || !g.level || !inRoom) return false;
      chosen = id;
      if (roomRef) roomRef.animatronic = id;
      g.level.boss = def(id, g);
      return true;
    }
  };
})();
