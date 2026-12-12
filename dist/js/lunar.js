/* Hollow Vigil: THE GREAT LUNAR CHEESE CRISIS.
   One hidden room in one hundred thousand is not a room. It is a door made of
   cheese, and behind it the Moon is losing its cheese fields to a gang of
   luchadors. Bigfoot is already there. He has a machete.

   This is an urban legend: no pity timer, no forced trigger, no advert. The
   roll runs last in js/secret.js, so every room above it keeps its exact odds.

   The level is a complete secret adventure: low gravity, craters, cheese
   fields, camps, a processing plant, a wrestling ring, a boss and a way home.
   It borrows the campaign's combat, party, saves and gear, and it gives all of
   that back untouched when the knight leaves. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof createBoss !== 'function') return;
  if (typeof drawBoss !== 'function' || typeof BOSS_AI !== 'object' || !BOSS_AI) return;
  if (typeof loadLevel !== 'function' || typeof rect !== 'function') return;

  const CHANCE = 0.00001;        // exactly 0.001%, one eligible roll in 100,000
  const NAME = 'THE LUNAR CHEESE FIELDS';
  const GROUND = 300;
  const WIDTH = 4200;
  const ARENA = 3580;
  const EXIT_X = 54;
  const DONE_KEY = 'hv-lunar-v1';

  let inRoom = false;
  let room = null;
  let roomRef = null;
  let back = null;
  let members = [];
  let bigfoot = null;
  let foes = [];
  let stage = 'none';
  let done = false;              // this visit: Rey is down and the lander is open
  let lander = null;             // the lander parked on a campaign level
  let bossSeen = false;
  let reyDeath = null;
  let prize = null;
  let forced = false;            // a test asks the next room roll to hit
  let disabled = false;
  let talkQ = [];
  let talkT = 0;
  let talkLine = '';
  let talkWho = 'BIGFOOT';
  let bark = null;
  let barkT = 0;
  let hurtCool = 0;
  const TALK_TIME = 3;           // one line of Bigfoot's box, then the next
  let bfShownHp = 0;             // the bar eases toward the true health
  let returnT = -1;              // the victory beat before the door home
  let leaving = false;           // the room may only be left once
  let journalTried = false;
  let music = { ctx: null, on: false, timer: null, step: 0, next: 0 };

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.4, color: c || '#ffd76a' };
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function profile() {
    const s = store();
    if (!s) return {};
    try { return JSON.parse(s.getItem(DONE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function markProfile() {
    const s = store();
    if (!s) return;
    const p = profile();
    p.done = true;
    p.at = Date.now();
    p.count = (p.count || 0) + 1;
    try { s.setItem(DONE_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ }
  }

  // ---------------------------------------------------------------- the roll
  function roll() {
    if (disabled) return false;
    if (forced) { forced = false; return true; }
    // an active fight is never interrupted by a room, this one included
    if (GAME && GAME.boss && !GAME.boss.dead) return false;
    registerJournal();
    return Math.random() < CHANCE;
  }

  // ---------------------------------------------------------------- the moon
  function makeLevel(g) {
    const floors = [
      [0, 320], [372, 740], [792, 1180], [1232, 1600], [1652, 2040],
      [2092, 2440], [2492, 2860], [2912, 3240], [3292, 3540], [ARENA, WIDTH]
    ];
    const grounds = floors.map(f => ({ x: f[0], y: GROUND, w: f[1] - f[0], h: 74, g: true }));
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }];
    for (const f of grounds) plats.push(f);
    // cheese shelves, catwalks and the camp stages
    const ledges = [
      [430, 238, 96], [700, 208, 74], [880, 226, 92], [1090, 190, 80],
      [1320, 246, 90], [1510, 206, 86], [1740, 232, 104], [1980, 198, 82],
      [2180, 240, 96], [2320, 186, 76], [2560, 226, 92], [2760, 184, 80],
      [2980, 240, 96], [3180, 202, 84], [3380, 232, 80],
      [3680, 226, 110], [3900, 226, 110]
    ];
    for (const l of ledges) plats.push({ x: l[0], y: l[1], w: l[2], h: 12, oneway: true });
    plats.push({ x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true });

    return {
      index: g.levelIndex,
      def: {
        name: NAME,
        sky: ['#04050c', '#0d1020'],
        far: '#0b0e1a', mid: '#141a2c',
        stone: '#c9b26a', stoneDark: '#5a4c26', top: '#ffe9a8',
        accent: '#ffd76a'
      },
      width: WIDTH, arenaStart: ARENA, arenaW: WIDTH - ARENA,
      groundY: GROUND, gravity: GRAV * 0.42,
      plats, grounds, deco: [],
      spawn: { x: 96, y: GROUND - 40 },
      ember: { x: 1600, y: GROUND - 24, used: false },
      chests: [],
      gate: { x: -4000, y: GROUND - 78 },
      gateOpen: false,
      boss: {
        name: 'REY MYSTERIO', ai: 'rey', color: '#c9ccd6',
        hp: 360 + g.levelIndex * 14, dmg: 17 + g.levelIndex,
        w: 38, h: 56, x: ARENA + 320, y: GROUND - 56, rey: true
      },
      secretExit: { x: EXIT_X, y: GROUND - 78 },
      lunar: true,
      vats: [
        { x: 1150, y: GROUND - 12, w: 74, h: 12, dmg: 11 },
        { x: 2432, y: GROUND - 10, w: 58, h: 10, dmg: 9 },
        { x: 2878, y: GROUND - 12, w: 70, h: 12, dmg: 12 },
        { x: 3450, y: GROUND - 10, w: 46, h: 10, dmg: 12 }
      ]
    };
  }

  const LUCH = {
    blue: { w: 20, h: 30, hp: 46, dmg: 9, speed: 74, color: '#3a6ad8', accent: '#8fd0ff', mask: '#1a2a6a', gold: 6 },
    red: { w: 26, h: 34, hp: 78, dmg: 14, speed: 46, color: '#c83232', accent: '#ff9a6a', mask: '#5a1010', gold: 9 },
    green: { w: 22, h: 30, hp: 56, dmg: 11, speed: 54, color: '#2f8a52', accent: '#9fe86a', mask: '#124a26', gold: 7 },
    purple: { w: 20, h: 28, hp: 50, dmg: 12, speed: 92, color: '#7a3ab8', accent: '#d8a0ff', mask: '#34145a', gold: 8 }
  };

  function makeFoe(kind, x, g) {
    const t = LUCH[kind] || LUCH.blue;
    const hp = Math.round(t.hp * (1 + g.levelIndex * 0.12));
    return {
      type: 'lunar', lunar: true, kind,
      x, y: GROUND - t.h, w: t.w, h: t.h, vx: 0, vy: 0, face: -1,
      hp, maxHp: hp, dmg: t.dmg * (1 + g.levelIndex * 0.06),
      speed: t.speed, color: t.color, accent: t.accent, mask: t.mask,
      gold: t.gold, state: 'idle', t: 0, cool: rand(0.5, 1.6), onGround: false,
      iframes: 0, hurt: 0, dead: false, fired: false, wind: 0.4,
      anim: rand(0, 6), level: g.levelIndex, aggro: false
    };
  }

  function spawnFoes(g) {
    const list = [
      ['blue', 520], ['red', 580],
      ['green', 1000], ['blue', 1060],
      ['purple', 1460], ['green', 1520], ['blue', 1580],
      ['red', 2080], ['purple', 2140],
      ['green', 2520], ['purple', 2580],
      ['blue', 2960], ['red', 3020],
      ['purple', 3220], ['green', 3300], ['blue', 3380]
    ];
    const out = [];
    for (const [kind, x] of list) out.push(makeFoe(kind, x, g));
    return out;
  }

  // ---------------------------------------------------------------- in and out
  function begin(g, r) {
    if (!g || !g.player || !g.level || !g.level.lunar) return false;
    roomRef = r || {};
    room = g.level;
    inRoom = true;
    // every visit is the whole event. A saved victory opens the journal and
    // stops a second wheel, but it must never empty the fields or skip Rey.
    done = false;
    stage = 'arrive';
    bossSeen = false;
    reyDeath = null;
    prize = null;
    talkQ = []; talkT = 0; talkLine = ''; bark = null; barkT = 0;
    hurtCool = 0;
    returnT = -1;
    leaving = false;
    bfShownHp = 0;
    registerJournal();

    members = [];
    if (window.__party) {
      for (const w of [2, 3, 4]) {
        const p = window.__party.playerOf(g, w);
        if (!p) continue;
        members.push({ p, x: p.x, y: p.y });
        p.x = 118 + (w - 1) * 24;
        p.y = GROUND - 40;
        p.vx = 0; p.vy = 0; p.state = 'idle';
        p.iframes = Math.max(p.iframes || 0, 1.2);
        p.safeX = p.x; p.safeY = p.y;
      }
    }

    bigfoot = {
      x: 168, y: GROUND - 48, w: 30, h: 48, vx: 0, vy: 0, face: 1,
      onGround: false, swing: 0, cool: 0, anim: 0, step: 0, mark: null,
      // he is not a boss, but he is in the fight: his own health, his own bar
      hp: 520 + (g.levelIndex || 0) * 30, maxHp: 520 + (g.levelIndex || 0) * 30,
      hurt: 0, down: 0
    };
    bfShownHp = bigfoot.maxHp;

    foes = spawnFoes(g);
    g.enemies = foes.slice();
    g.level.boss = {
      name: 'REY MYSTERIO', ai: 'rey', color: '#c9ccd6',
      hp: 360 + g.levelIndex * 14, dmg: 17 + g.levelIndex,
      w: 38, h: 56, x: ARENA + 320, y: GROUND - 56, rey: true
    };
    g.level.arenaStart = ARENA;
    banner('THE MOON', 'THE CHEESE FIELDS ARE DRYING UP  ·  SOMETHING IS OUT HERE', '#ffd76a');
    say('level');
    talk([
      'Knight. Good. You are awake.',
      'We are on the Moon. The cheese fields are dying. I have been holding the line alone.',
      'The masks did it. Luchadors. A whole gang of them, and their champion is worse.',
      'Help me save the cheese. I will explain the rest while we walk. Keep up.'
    ]);
    return true;
  }

  function stop() {
    if (!inRoom) return;
    const g = GAME;
    if (g && members.length) {
      for (const m of members) {
        const p = m.p;
        if (!p) continue;
        p.x = m.x; p.y = m.y;
        p.vx = 0; p.vy = 0; p.state = 'idle';
        p.safeX = p.x; p.safeY = p.y;
        p.iframes = Math.max(p.iframes || 0, 1.2);
      }
    }
    stopMusic();
    inRoom = false;
    room = null;
    roomRef = null;
    bigfoot = null;
    foes = [];
    members = [];
    stage = 'none';
    bossSeen = false;
    reyDeath = null;
    prize = null;
    talkQ = []; talkT = 0; talkLine = '';
    bark = null; barkT = 0;
    returnT = -1;
    leaving = false;
    bfShownHp = 0;
    if (g) g.fogActive = false;
  }

  function canLeave() {
    if (!done) return false;
    if (reyDeath && reyDeath.t < 1.6) return false;
    return true;
  }

  function bump() {
    banner('THE LANDER IS SEALED', 'THE FIELDS ARE STILL DYING  ·  FIND THE ONE IN THE MASK', '#ff8a5c');
    say('miss');
    if (GAME) GAME.shake = Math.max(GAME.shake || 0, 4);
  }

  // ---------------------------------------------------------------- talking
  function talk(lines) {
    if (!lines || !lines.length) return;
    talkQ = lines.slice();
    talkLine = talkQ.shift();
    talkT = TALK_TIME;          // the timer starts with the line, not after it
    talkWho = 'BIGFOOT';
  }

  function quip(line, time) {
    bark = line;
    barkT = time || 3.2;
  }

  function stageTalk(x) {
    if (done) return;
    if (x > 690 && stage === 'arrive') {
      stage = 'fields';
      quip('SEE THE TRENCHES? THE CHEESE USED TO GROW TALLER THAN ME.', 4);
    } else if (x > 1420 && stage === 'fields') {
      stage = 'camp';
      quip('THEIR CAMP. THEY STEAL THE WHEELS AND USE THEM AS FURNITURE. FURNITURE.', 4.5);
    } else if (x > 2360 && stage === 'camp') {
      stage = 'plant';
      quip('THE PROCESSING PLANT. IF THEY DRY THE LAST VAT, THE FIELDS NEVER COME BACK.', 4.5);
    } else if (x > 3200 && stage === 'plant') {
      stage = 'arena';
      quip('THAT IS THEIR RING. THAT IS WHERE THE CHAMPION WAITS. BREATHE. THEN HIT HIM.', 4.5);
    }
  }

  // ---------------------------------------------------------------- the lander
  // The event is found, not built: on one rare level load a Lunar Lander is
  // already parked on the road. The knight boards it and the Moon begins. It
  // is not a secret door and it is not a room the knight can walk out of.
  function nearLander(g) {
    if (!lander || lander.used) return false;
    for (const p of [g.player, g.p2, g.p3, g.p4]) {
      if (!p || p.dead) continue;
      if (Math.abs((p.x + p.w / 2) - lander.x) < 90) return true;
    }
    return false;
  }

  function spawnLander(g) {
    if (!g || !g.player || !g.level || inRoom) return null;
    const grounds = (g.level.grounds || []).filter(s => s && s.w > 140);
    if (!grounds.length) return null;
    const px = g.player.x + g.player.w / 2;
    const ahead = px + (g.player.face >= 0 ? 250 : -250);
    let seg = grounds[0];
    let best = Infinity;
    for (const s of grounds) {
      const d = Math.abs((s.x + s.w / 2) - ahead);
      if (d < best) { best = d; seg = s; }
    }
    let x = clamp(ahead, seg.x + 56, seg.x + seg.w - 130);
    if (Math.abs(x - px) < 100) x = clamp(x + 170, seg.x + 56, seg.x + seg.w - 130);
    // never park on top of a hidden door: E must board the lander, not a room
    for (let i = 0; i < 6; i++) {
      const door = (g.level.secretDoors || []).some(d => d && Math.abs(d.x - x) < 130);
      if (!door) break;
      x = clamp(x + (i % 2 ? -180 : 180) * (1 + (i >> 1)), seg.x + 56, seg.x + seg.w - 130);
    }
    lander = { x: Math.round(x), ground: seg.y, used: false };
    banner('A LUNAR LANDER', 'THE CHEESE CRISIS IS CALLING  ·  BOARD IT', '#ffd76a');
    say('level');
    return lander;
  }

  function board(g) {
    if (inRoom || !lander || lander.used || !g || !g.level) return false;
    if (!window.__secret || typeof window.__secret.enterKind !== 'function') return false;
    lander.used = true;
    // a hidden room: the campaign leaves no door behind, the lander is gone
    const ok = window.__secret.enterKind('lunar', { hidden: true });
    if (!ok) lander.used = false;
    return !!ok;
  }

  function drawLanderCraft(g, cx, ground, open, label) {
    const x = Math.round(cx - g.cam.x);
    if (x < -120 || x > W + 120) return;
    const y = Math.round(ground);
    const blink = Math.sin(g.time * 4) > 0;
    // legs and pads
    rect(x - 30, y - 22, 4, 22, '#8a8f9c');
    rect(x + 26, y - 22, 4, 22, '#8a8f9c');
    rect(x - 36, y - 4, 12, 4, '#5a6070');
    rect(x + 24, y - 4, 12, 4, '#5a6070');
    // the gold descent stage
    rect(x - 27, y - 36, 54, 16, '#b89a4a');
    rect(x - 25, y - 35, 50, 3, '#ffe9a8');
    for (let i = 0; i < 4; i++) rect(x - 22 + i * 13, y - 32, 2, 10, '#8a6a2a');
    // the cabin
    rect(x - 18, y - 60, 36, 26, '#d8dde8');
    rect(x - 15, y - 57, 30, 20, '#c0c8d8');
    rect(x - 10, y - 54, 10, 8, '#6ad8ff');
    rect(x - 8, y - 52, 6, 4, '#e8fbff');
    // the hatch: green when it is time to go home
    rect(x + 4, y - 52, 9, 15, open === undefined ? '#8a4a4a' : (open ? '#9fe0bc' : '#8a4a4a'));
    rect(x + 6, y - 49, 5, 9, open ? '#e8fff4' : '#5a2a2a');
    // antenna and beacon
    rect(x - 1, y - 72, 2, 12, '#8a8f9c');
    ctx.globalAlpha = blink ? 0.9 : 0.3;
    rect(x - 3, y - 76, 6, 5, '#ff6a6a');
    ctx.globalAlpha = 1;
    if (label) text(label, x, y - 88, 6, open === undefined ? '#ffd76a' : (open ? '#9fe0bc' : '#ffb0a0'), 'center');
  }

  function drawLanderPrompt(g) {
    if (!lander || !nearLander(g) || inRoom || g.mode !== 'play') return;
    const s = 'E  ·  BOARD THE LUNAR LANDER';
    const w = textWidth(s, 7) + 14;
    const x = clamp(lander.x - g.cam.x - w / 2, 6, W - w - 6);
    const y = lander.ground - 112;
    rect(x, y, w, 18, 'rgba(14,12,6,0.84)');
    rect(x, y, 2, 18, '#ffd76a');
    text(s, x + 7, y + 5, 7, '#ffe9b8');
  }

  // ---------------------------------------------------------------- the fight
  function hitPlayers(g, box, dmg, mult, src) {
    for (const q of playersInHit(g, box)) damagePlayer(g, dmg * (mult || 1), src, q);
    // the big man is in the fight too: a blow that reaches him costs him health
    const bf = bigfoot;
    if (bf && !done && bf.down <= 0) {
      const bx = bf.x + 3, by = bf.y + 4, bw = bf.w - 6, bh = bf.h - 4;
      if (box.x < bx + bw && box.x + box.w > bx && box.y < by + bh && box.y + box.h > by) {
        hurtBigfoot(g, dmg * (mult || 1), src);
      }
    }
  }

  function hurtBigfoot(g, dmg) {
    const bf = bigfoot;
    if (!bf || bf.down > 0 || bf.hp <= 0) return false;
    const n = Math.max(1, Math.round(dmg));
    bf.hp = Math.max(0, bf.hp - n);
    bf.hurt = 0.22;
    try { floatText(g, bf.x + bf.w / 2, bf.y - 6, '-' + n, '#ffd76a', 7); } catch (e) { /* no world */ }
    if (bf.hp <= 0) {
      bf.down = 3.4;
      bf.hurt = 0.4;
      spark(g, bf.x + bf.w / 2, bf.y + 20, 18, '#ffd76a', 150, 0.7);
      say('miss');
      banner('BIGFOOT IS WINDED', 'HE IS NOT OUT  ·  COVER HIM', '#ff9a6a');
    }
    return true;
  }

  function luchadorAI(g, e, dt) {
    if (e.dead) return;
    const p = nearestPlayer(g, e.x + e.w / 2);
    if (!p || p.dead) { e.vx = approach(e.vx, 0, 300 * dt); return; }
    if (e.iframes > 0) e.iframes -= dt;
    if (e.hurt > 0) e.hurt -= dt;
    e.t += dt;
    e.anim += dt;

    const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
    const dy = (p.y + p.h) - (e.y + e.h);
    const adx = Math.abs(dx);
    if (adx > 520 && !e.aggro) { e.vx = approach(e.vx, 0, 300 * dt); return; }
    e.aggro = true;
    if (e.state === 'idle') {
      e.face = sign(dx);
      e.vx = approach(e.vx, e.face * e.speed, 420 * dt);
      e.cool -= dt;
      if (e.cool <= 0) {
        if (e.kind === 'green' && adx > 110) e.next = 'chair';
        else if (e.kind === 'purple' && adx > 60) e.next = 'leap';
        else if (e.kind === 'red' && adx > 64) e.next = 'charge';
        else e.next = 'swing';
        e.dur = 0.3;
        e.fired = false;
        e.state = 'tell';
        e.t = 0;
      }
    } else if (e.state === 'tell') {
      e.face = sign(dx);
      e.vx = approach(e.vx, 0, 600 * dt);
      if (e.t >= e.dur) {
        e.state = e.next;
        e.t = 0;
        e.fired = false;
        if (e.state === 'leap') {
          e.vy = -330;
          e.vx = e.face * 150;
        }
        if (e.state === 'chair') say('swing');
      }
    } else if (e.state === 'swing') {
      e.vx = e.face * 70;
      if (!e.fired && e.t > 0.14) {
        e.fired = true;
        const box = e.face > 0
          ? { x: e.x + e.w - 6, y: e.y + 4, w: 40, h: e.h - 6 }
          : { x: e.x - 34, y: e.y + 4, w: 40, h: e.h - 6 };
        hitPlayers(g, box, e.dmg, 1, e.x + e.w / 2);
        say('hit');
      }
      if (e.t > 0.5) { e.state = 'rec'; e.t = 0; e.dur = 0.5; }
    } else if (e.state === 'charge') {
      // the big red mask lowers a shoulder and runs through the knight
      if (e.t < 0.36) e.vx = e.face * 330;
      else e.vx = approach(e.vx, 0, 900 * dt);
      if (!e.fired && e.t > 0.1) {
        e.fired = true;
        hitPlayers(g, { x: e.x - 8, y: e.y + 6, w: e.w + 16, h: e.h - 8 }, e.dmg, 1.15, e.x + e.w / 2);
        g.shake = 6;
        say('hit');
      }
      if (e.t > 0.62) { e.state = 'rec'; e.t = 0; e.dur = 0.7; }
    } else if (e.state === 'leap') {
      if (!e.fired && e.onGround && e.t > 0.16 && Math.abs(dy) < 40) {
        e.fired = true;
        hitPlayers(g, { x: e.x - 18, y: e.y + e.h - 30, w: e.w + 36, h: 34 }, e.dmg, 1.1, e.x + e.w / 2);
        g.shake = 5;
      }
      if (e.onGround && e.t > 0.32) { e.state = 'rec'; e.t = 0; e.dur = 0.6; }
    } else if (e.state === 'chair') {
      e.vx = 0;
      if (!e.fired && e.t > 0.18) {
        e.fired = true;
        const ang = Math.atan2((p.y + p.h / 2) - (e.y + 10), (p.x + p.w / 2) - (e.x + e.w / 2));
        for (let i = -1; i <= 1; i++) {
          proj(g, {
            x: e.x + e.w / 2, y: e.y + 8,
            vx: Math.cos(ang + i * 0.2) * 180, vy: Math.sin(ang + i * 0.2) * 180 - 40,
            r: 6, dmg: e.dmg * 0.8, color: '#a8763a', team: 'enemy', life: 2.4,
            kind: 'orb', solid: true, homing: 0, grav: 300, t: 0, dead: false
          });
        }
        say('cast');
      }
      if (e.t > 0.65) { e.state = 'rec'; e.t = 0; e.dur = 0.7; }
    } else if (e.state === 'rec') {
      e.vx = approach(e.vx, 0, 500 * dt);
      if (e.t >= e.dur) {
        e.state = 'idle'; e.t = 0;
        e.cool = rand(0.7, 1.6) * (e.kind === 'purple' ? 0.6 : 1);
      }
    }
  }

  // ---------------------------------------------------------------- Rey
  // Rey is a flyer, not a wall of health. Every move has a cue, a travel path
  // and a recovery. The ring ropes and the cheese shelves are part of the
  // fight: he runs to them, leaves them and dives back in.
  const REY_MOVES = [
    'kick', 'dash', 'rana', 'chair', 'dropkick', 'crossbody',
    'legdrop', 'springboard', 'toprope', 'moonsault', '619'
  ];
  const REY_TELL = {
    kick: 0.24, dash: 0.28, rana: 0.3, chair: 0.28, dropkick: 0.3,
    crossbody: 0.26, legdrop: 0.32, springboard: 0.24, toprope: 0.34,
    moonsault: 0.3, '619': 0.42
  };
  const REY_REC = {
    kick: 0.34, dash: 0.46, rana: 0.52, chair: 0.66, dropkick: 0.48,
    crossbody: 0.42, legdrop: 0.58, springboard: 0.44, toprope: 0.62,
    moonsault: 0.5, '619': 0.95
  };
  const REY_CHAIN = {
    kick: 'rana', dash: 'dropkick', dropkick: 'springboard',
    crossbody: 'legdrop', springboard: 'moonsault', moonsault: 'legdrop',
    rana: 'toprope', legdrop: '619', toprope: 'crossbody', chair: 'dash'
  };

  function reyCX(b) { return b.x + b.w / 2; }

  // the rope he runs to is the one on his side of the knight, so the spring
  // carries him back into the ring instead of into the back wall
  function reyRope(b, p) {
    const ropes = [ARENA + 26, ARENA + 430, WIDTH - 46];
    const pc = p.x + p.w / 2, bc = reyCX(b);
    let pick = null;
    if (pc > bc) {
      for (const rx of ropes) if (rx < pc - 24) pick = rx;
    } else {
      for (const rx of ropes) if (rx > pc + 24) { pick = rx; break; }
    }
    if (pick == null) {
      let best = ropes[0];
      for (const rx of ropes) if (Math.abs(rx - bc) < Math.abs(best - bc)) best = rx;
      pick = best;
    }
    return clamp(pick, ARENA + 20, WIDTH - 60);
  }

  function reyRopeNear(p) {
    const pc = p.x + p.w / 2;
    return Math.abs(pc - (ARENA + 30)) < 95 || Math.abs(pc - (ARENA + 430)) < 95 ||
      Math.abs(pc - (WIDTH - 46)) < 95;
  }

  // the highest shelf over the ring is a top rope he can actually stand on
  function reyLedge(g, b, p) {
    let best = null, score = 1e9;
    for (const pl of g.level.plats || []) {
      if (!pl.oneway) continue;
      if (pl.x + pl.w < ARENA - 20 || pl.x > WIDTH + 20) continue;
      if (pl.y < 140 || pl.y > GROUND - 30) continue;
      const d = Math.abs((pl.x + pl.w / 2) - (p.x + p.w / 2)) + Math.abs(pl.y - (b.y + b.h)) * 0.4;
      if (d < score) { score = d; best = pl; }
    }
    return best;
  }

  function reyPick(g, b, p) {
    const adx = Math.abs((p.x + p.w / 2) - reyCX(b));
    const above = (p.y + p.h) < b.y - 20;
    let name;
    if (reyRopeNear(p) && b.rey619Cool <= 0 && adx > 80 && Math.random() < 0.55) return '619';
    // a knight who is already in hit-stun or winding up a swing is a target
    if (adx < 135 && Math.random() < 0.5 && (p.state === 'hurt' || p.state === 'attack')) {
      return p.state === 'hurt' && Math.random() < 0.55 ? 'rana' : 'kick';
    }
    if (above) {
      name = Math.random() < 0.65 ? 'toprope' : 'springboard';
    } else if (adx < 82) {
      const r = Math.random();
      name = r < 0.38 ? 'kick' : r < 0.56 ? 'rana' : r < 0.72 ? 'dropkick' : r < 0.86 ? 'chair' : 'dash';
    } else if (adx < 215) {
      const r = Math.random();
      name = r < 0.25 ? 'dash' : r < 0.44 ? 'dropkick' : r < 0.62 ? 'crossbody'
        : r < 0.78 ? 'springboard' : r < 0.9 ? 'moonsault' : 'toprope';
    } else {
      const r = Math.random();
      name = r < 0.3 ? 'springboard' : r < 0.52 ? 'toprope' : r < 0.7 ? 'dash'
        : r < 0.85 ? 'crossbody' : r < 0.94 ? 'moonsault' : 'chair';
    }
    if (name === b.lastMove) {
      const alt = adx < 90 ? ['kick', 'chair', 'dash']
        : adx < 200 ? ['crossbody', 'springboard', 'dash']
          : ['toprope', 'springboard', 'moonsault'];
      name = alt[(Math.random() * alt.length) | 0];
    }
    return name;
  }

  function reyQueue(g, b, p) {
    if ((b.chain || 0) >= 2) return;
    if (Math.random() > (b.enraged ? 0.62 : 0.45)) return;
    const next = REY_CHAIN[b.move];
    if (!next) return;
    if (next === '619' && (b.rey619Cool > 0 || !reyRopeNear(p))) return;
    b.queue = [next];
  }

  function reyStart(g, b, name) {
    if (REY_MOVES.indexOf(name) < 0) name = 'kick';
    b.next = name; b.move = name; b.lastMove = name;
    b.state = 'tell'; b.t = 0; b.fired = false;
    b.grab = false; b.slam = false; b.hung = false; b.hangT = 0;
    b.dropping = false; b.ledgeY = null; b.springX = 0;
    b.spin = 0; b.chain = b.chain || 0; b.pose = 'tell';
    b.dur = Math.max(0.2, REY_TELL[name] * (b.enraged ? 0.78 : 1));
  }

  function reyRec(g, b) {
    b.state = 'rec'; b.t = 0;
    b.dur = REY_REC[b.move] || 0.45;
    b.pose = b.onGround ? 'ground' : 'dive';
    b.vy = Math.min(b.vy, 0);
    b.vx *= 0.45;
    if (b.onGround) spark(g, reyCX(b), b.y + b.h, 7, '#d8c890', 90, 0.3);
  }

  function reyHold(g, b, dt) {
    // cancel the gravity that updateBoss adds after this function returns
    b.vy = -(g.level.gravity || GRAV) * dt;
  }

  // aim the landing, not the launch: the knight's current spot is the target,
  // and the flight time keeps the arc inside the ring and on the screen
  function reyAim(dx, flight, max) {
    return clamp(dx / (flight || 0.7), -max, max);
  }

  // a small lead punishes a straight run without homing onto the knight
  function reyTarget(p) {
    return p.x + p.w / 2 + clamp((p.vx || 0) * 0.16, -36, 36);
  }

  function reyDive(b, dt, after, extra) {
    if (b.t > after) b.vy += (extra || 850) * dt;
  }

  // the camera does not move up: keep every leap under the boss bar so the
  // wind-up and the landing stay readable
  function reyJump(g, b, want) {
    const grav = g.level.gravity || GRAV;
    const room = Math.max(30, b.y - 112);
    const cap = Math.sqrt(2 * grav * room);
    b.vy = -Math.max(120, Math.min(want, cap));
  }

  function reyLaunch(g, b, p) {
    b.t = 0; b.fired = false; b.grab = false; b.slam = false;
        b.hung = false; b.hangT = 0; b.dropping = false;
    const name = b.next || 'kick';
    if (name === 'kick') {
      b.state = 'kick'; b.pose = 'kick'; b.vx = b.face * 150;
    } else if (name === 'dash') {
      b.state = 'dash'; b.pose = 'dash'; b.vx = b.face * 620; say('swing');
    } else if (name === 'rana') {
      b.state = 'rana'; b.pose = 'rana'; reyJump(g, b, 430); b.vx = b.face * 330; say('jump');
    } else if (name === 'chair') {
      b.state = 'chair'; b.pose = 'chair'; b.vx = 0; say('swing');
    } else if (name === 'dropkick') {
      const dx = reyTarget(p) - reyCX(b);
      b.state = 'dropkick'; b.pose = 'dropkick'; reyJump(g, b, 340);
      b.vx = reyAim(dx, 0.7, 380);
      if (Math.abs(b.vx) < 45) b.vx = b.face * 45;
      say('jump');
    } else if (name === 'crossbody') {
      const dx = reyTarget(p) - reyCX(b);
      b.state = 'crossbody'; b.pose = 'crossbody'; reyJump(g, b, 330);
      b.vx = reyAim(dx, 0.7, 360);
      if (Math.abs(b.vx) < 45) b.vx = b.face * 45;
      say('jump');
    } else if (name === 'legdrop') {
      b.state = 'legdrop'; b.pose = 'rise'; reyJump(g, b, 360); b.vx = b.face * 150; say('jump');
    } else if (name === 'springboard') {
      b.state = 'springrun'; b.pose = 'run';
      b.springX = reyRope(b, p); b.vx = 0;
    } else if (name === 'toprope') {
      const led = reyLedge(g, b, p);
      b.state = 'toprope'; b.pose = 'rise';
      b.ledgeY = led ? led.y : null;
      b.ledgeX = led ? led.x : null;
      b.ledgeW = led ? led.w : 0;
      const tx = led ? (led.x + led.w / 2 - b.w / 2) : (reyTarget(p) - b.w / 2);
      reyJump(g, b, 360);
      b.vx = clamp((tx - b.x) * 2.4, -320, 320);
      say('jump');
    } else if (name === 'moonsault') {
      b.state = 'moonsault'; b.pose = 'flip'; reyJump(g, b, 340); b.vx = -b.face * 220; say('jump');
    } else if (name === '619') {
      b.state = 'run619'; b.pose = 'run';
      b.springX = reyRope(b, p);
      b.rey619Cool = 9;
      b.vx = 0;
      if (!b.said619) {
        b.said619 = true;
        quip('619! HE IS GOING TO THE ROPES. DO NOT BE THERE.', 3.6);
      }
    } else {
      b.state = 'kick'; b.pose = 'kick'; b.vx = b.face * 150;
    }
  }

  function reyAI(g, b, dt) {
    const p = nearestPlayer(g, b.x + b.w / 2) || g.player;
    if (!p || p.dead) { b.vx = approach(b.vx, 0, 500 * dt); return; }
    if (b.rey619Cool > 0) b.rey619Cool -= dt;
    if (b.staggerCool > 0) b.staggerCool -= dt;
    if (b.lastHp === undefined) b.lastHp = b.hp;

    if (!b.reyStarted) {
      b.reyStarted = true;
      bossSeen = true;
      // the walk is over: no more story box over the fight
      talkQ = []; talkLine = ''; talkT = 0;
      banner('REY MYSTERIO', 'THE CHAMPION OF THE CHEESE FIELDS  ·  THE 619 IS NOT A SUGGESTION', '#e8f0ff');
      quip('THAT MASK. I KNOW THAT MASK. WATCH THE ROPES.', 4.5);
      startMusic();
      say('boss');
      g.shake = 10;
    }

    // a real counter-hit during the wind-up breaks the next link. The short
    // stagger can never loop because it has its own cooldown. Only a knight's
    // blow counts: Bigfoot's machete must not stun-lock the champion.
    const playerHit = !!b.lastPlayerHit;
    b.lastPlayerHit = null;
    if (playerHit && b.staggerCool <= 0 && b.state === 'tell') {
      b.state = 'stagger'; b.t = 0; b.vx = 0; b.vy = 0;
      b.queue = []; b.chain = 0; b.spin = 0; b.pose = 'stagger';
      b.staggerCool = 1.25;
      floatText(g, reyCX(b), b.y - 10, 'STAGGER', '#ffe9a8', 7);
      spark(g, reyCX(b), b.y + 10, 8, '#ffe9a8', 90, 0.3);
    }
    b.lastHp = b.hp;

    if (b.hp < b.maxHp * 0.5 && !b.phase2) {
      b.phase2 = true;
      b.state = 'idle'; b.t = 0; b.cool = 0.2;
      banner('THE MASK COMES OFF THE ROPES', 'REY IS DONE PLAYING', '#ff8a6a');
      quip('HE STOPPED SMILING. THAT IS BAD.', 3);
      spark(g, reyCX(b), b.y + b.h / 2, 24, '#ffffff', 190, 0.7);
    }

    // safety net: a bad landing must never put the champion under the Moon
    if (b.y > GROUND + 96 || b.x < ARENA - 40 || b.x > WIDTH + 40) {
      b.x = clamp(reyCX(p) + (reyCX(b) < reyCX(p) ? -70 : 70), ARENA + 20, WIDTH - b.w - 20);
      b.y = GROUND - b.h; b.vx = 0; b.vy = 0;
      b.state = 'idle'; b.t = 0; b.cool = 0.25;
      b.onGround = true; b.queue = []; b.chain = 0; b.spin = 0; b.pose = 'idle';
      spark(g, reyCX(b), b.y + b.h, 10, '#d8c890', 100, 0.35);
    }

    // a dive is aimed at the floor, not at a cheese shelf: if one of the
    // one-way ledges catches him, he rolls off and keeps the landing honest
    const dives = ['dropkick', 'crossbody', 'springboard', 'moonsault', 'topdive', 'spring619', 'legdrop'];
    if (b.state !== 'toprope' && dives.indexOf(b.state) >= 0 && b.onGround &&
      b.y + b.h < GROUND - 2 && b.t > 0.1) {
      b.onGround = false; b.y += 4; b.vy = Math.max(b.vy, 220);
    }

    const dx = reyCX(p) - reyCX(b);
    const adx = Math.abs(dx);

    if (b.state === 'idle') {
      b.face = sign(dx);
      b.pose = 'idle';
      b.spin *= Math.max(0, 1 - dt * 14);
      if (b.onGround) b.vx = approach(b.vx, b.face * (b.enraged ? 128 : 94), 760 * dt);
      else b.vx = approach(b.vx, b.face * 70, 300 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        const wall = b.x < ARENA + 54 || b.x + b.w > WIDTH - 54;
        if (wall && adx < 100 && Math.random() < 0.55) {
          b.state = 'repos'; b.t = 0; b.face = sign(dx);
          reyJump(g, b, 400); b.vx = b.face * 380; b.pose = 'flip';
          b.onGround = false; b.fired = false; b.spin = 0;
          say('jump');
        } else {
          reyStart(g, b, reyPick(g, b, p));
        }
      }
    } else if (b.state === 'tell') {
      if (b.t < b.dur * 0.6) b.face = sign(dx);
      b.vx = approach(b.vx, 0, 1200 * dt);
      b.pose = b.next === 'springboard' || b.next === 'toprope' || b.next === '619' ? 'crouch' : 'tell';
      if (b.t >= b.dur) reyLaunch(g, b, p);
    } else if (b.state === 'kick') {
      b.pose = 'kick';
      b.vx = b.face * 150;
      if (!b.fired && b.t > 0.09) {
        const box = b.face > 0
          ? { x: b.x + b.w - 6, y: b.y + 8, w: 50, h: 40 }
          : { x: b.x - 44, y: b.y + 8, w: 50, h: 40 };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 0.95, reyCX(b));
          spark(g, reyCX(b) + b.face * 18, b.y + 16, 8, '#e8f0ff', 110, 0.3);
          say('hit');
        }
      }
      if (b.t > 0.4) reyRec(g, b);
    } else if (b.state === 'dash') {
      b.pose = 'dash';
      if (b.t < 0.4) b.vx = b.face * 620;
      else b.vx = approach(b.vx, 0, 1200 * dt);
      if (!b.fired && b.t > 0.05) {
        const box = { x: b.x - 20, y: b.y + 6, w: b.w + 40, h: b.h - 6 };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.08, reyCX(b));
          g.shake = 4;
          spark(g, reyCX(b), b.y + 12, 9, '#e8f0ff', 120, 0.3);
          say('hit');
        }
      }
      if (b.t > 0.64) reyRec(g, b);
    } else if (b.state === 'chair') {
      b.pose = 'chair';
      b.vx = approach(b.vx, 0, 800 * dt);
      if (!b.fired && b.t > 0.18) {
        b.fired = true;
        const n = b.enraged ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = Math.atan2((p.y + p.h / 2) - (b.y + 12), (p.x + p.w / 2) - (b.x + b.w / 2)) + (i - (n - 1) / 2) * 0.22;
          proj(g, {
            x: b.x + b.w / 2, y: b.y + 10, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210 - 30,
            r: 7, dmg: b.dmg * 0.65, color: '#c89a5a', team: 'enemy', life: 2.8,
            kind: 'orb', solid: true, homing: 0, grav: 260, t: 0, dead: false
          });
        }
        say('cast');
      }
      if (b.t > 0.92) reyRec(g, b);
    } else if (b.state === 'rana') {
      b.pose = 'rana';
      b.spin += b.face * dt * 11;
      if (!b.grab && b.t > 0.1) {
        const box = { x: b.x - 20, y: b.y + 2, w: b.w + 40, h: b.h + 4 };
        if (playersInHit(g, box).length) {
          b.grab = true; b.fired = true;
          hitPlayers(g, box, b.dmg, 0.7, reyCX(b));
          b.vx = -b.face * 260; b.vy = -220; b.face = -b.face;
          spark(g, reyCX(b), b.y + 18, 14, '#e8f0ff', 150, 0.4);
          say('hit');
        }
      }
      if (b.grab && !b.slam && b.t > 0.42) {
        b.slam = true; b.vx = 0; b.vy = 280;
        const box = { x: b.x - 20, y: b.y + b.h - 22, w: b.w + 40, h: 34 };
        hitPlayers(g, box, b.dmg, 0.85, reyCX(b));
        g.shake = 8;
        spark(g, reyCX(b), b.y + b.h, 18, '#e8f0ff', 170, 0.5);
      }
      if (b.onGround && b.t > 0.35) reyRec(g, b);
      else if (b.t > 1.3) reyRec(g, b);
    } else if (b.state === 'dropkick') {
      b.pose = 'dropkick';
      reyDive(b, dt, 0.22, 850);
      if (!b.fired && b.t > 0.06) {
        const box = { x: b.x - 12, y: b.y + 6, w: b.w + 34, h: 38 };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.15, reyCX(b));
          g.shake = 6;
          spark(g, reyCX(b) + b.face * 24, b.y + 20, 12, '#e8f0ff', 140, 0.35);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.2) reyRec(g, b);
      else if (b.t > 1.4) reyRec(g, b);
    } else if (b.state === 'crossbody') {
      b.pose = 'crossbody';
      reyDive(b, dt, 0.22, 850);
      if (!b.fired && b.t > 0.08) {
        const box = { x: b.x - 10, y: b.y, w: b.w + 20, h: b.h };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.05, reyCX(b));
          g.shake = 5;
          spark(g, reyCX(b), b.y + 18, 10, '#e8f0ff', 120, 0.35);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.2) reyRec(g, b);
      else if (b.t > 1.4) reyRec(g, b);
    } else if (b.state === 'legdrop') {
      if (!b.hung) {
        b.pose = 'rise';
        b.vx = approach(b.vx, b.face * 120, 260 * dt);
        if (b.t > 0.15 && (b.vy >= -20 || b.t > 1.05)) {
          b.hung = true; b.hangT = 0; b.pose = 'ropetop';
        }
      } else if (!b.dropping) {
        b.pose = 'ropetop';
        b.hangT += dt;
        reyHold(g, b, dt);
        if (b.hangT >= 0.22) {
          b.dropping = true; b.vy = 620; b.vx = b.face * 150;
          b.spin = 0; say('swing');
        }
      }
      if (b.dropping) {
        b.pose = 'legdrop';
        b.vx = approach(b.vx, 0, 200 * dt);
        if (!b.fired && b.vy > 80) {
          const box = { x: b.x - 8, y: b.y + b.h - 26, w: b.w + 16, h: 36 };
          if (playersInHit(g, box).length) {
            b.fired = true;
            hitPlayers(g, box, b.dmg, 1.2, reyCX(b));
            g.shake = 8;
            spark(g, reyCX(b), b.y + b.h, 16, '#e8f0ff', 160, 0.45);
            say('hit');
          }
        }
        if (b.onGround && b.t > 0.3) reyRec(g, b);
      }
      if (b.t > 1.7) reyRec(g, b);
    } else if (b.state === 'springrun') {
      b.pose = 'run';
      const tx = b.springX || reyRope(b, p);
      b.face = sign(tx - reyCX(b));
      b.vx = b.face * 480;
      if (Math.abs(reyCX(b) - tx) < 28 || b.t > 0.55) {
        b.state = 'springboard'; b.t = 0; b.fired = false;
        b.face = sign(reyCX(p) - reyCX(b));
        reyJump(g, b, 330);
        b.vx = reyAim(reyTarget(p) - reyCX(b), 0.55, 420);
        if (Math.abs(b.vx) < 140) b.vx = b.face * 140;
        b.pose = 'dive'; b.spin = -b.face * 0.35;
        spark(g, reyCX(b), b.y + 8, 10, '#ffd76a', 130, 0.35);
        say('jump');
      }
    } else if (b.state === 'springboard') {
      b.pose = 'dive';
      reyDive(b, dt, 0.22, 850);
      if (!b.fired && b.t > 0.08) {
        const box = { x: b.x - 8, y: b.y + 2, w: b.w + 16, h: b.h - 2 };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.1, reyCX(b));
          g.shake = 6;
          spark(g, reyCX(b), b.y + 20, 14, '#e8f0ff', 150, 0.4);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.25) reyRec(g, b);
      else if (b.t > 1.5) reyRec(g, b);
    } else if (b.state === 'toprope') {
      if (!b.hung) {
        b.pose = 'rise';
        if (b.ledgeY != null && b.ledgeX != null && b.vy <= 0 &&
          b.y + b.h <= b.ledgeY + 3 && reyCX(b) > b.ledgeX - 10 && reyCX(b) < b.ledgeX + b.ledgeW + 10) {
          b.y = b.ledgeY - b.h; b.vy = 0; b.vx = 0;
          b.hung = true; b.hangT = 0; b.onGround = true; b.pose = 'ropetop';
        } else if (b.ledgeY == null && b.t > 0.34) {
          b.hung = true; b.hangT = 0;
        } else if (b.t > 0.95) {
          b.hung = true; b.hangT = 0;
        }
      }
      if (b.hung) {
        b.pose = 'ropetop';
        b.hangT += dt;
        reyHold(g, b, dt);
        if (b.hangT >= 0.3) {
          b.state = 'topdive'; b.t = 0; b.fired = false;
          b.face = sign(reyCX(p) - reyCX(b));
          b.vy = 520; b.vx = b.face * 300;
          b.spin = -b.face * 0.4; b.pose = 'dive';
          say('swing');
        }
      }
    } else if (b.state === 'topdive') {
      b.pose = 'dive';
      if (!b.fired && b.t > 0.02) {
        const box = { x: b.x - 8, y: b.y + 2, w: b.w + 16, h: b.h };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.3, reyCX(b));
          g.shake = 8;
          spark(g, reyCX(b), b.y + 20, 16, '#e8f0ff', 170, 0.45);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.15) reyRec(g, b);
      else if (b.t > 1.3) reyRec(g, b);
    } else if (b.state === 'moonsault') {
      b.pose = 'flip';
      b.spin += dt * 9;
      if (b.t < 0.2) b.vx = -b.face * 200;
      else b.vx = reyAim(reyTarget(p) - reyCX(b), 0.45, 360);
      reyDive(b, dt, 0.2, 850);
      if (!b.fired && b.t > 0.16) {
        const box = { x: b.x - 8, y: b.y + 2, w: b.w + 16, h: b.h };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.1, reyCX(b));
          g.shake = 6;
          spark(g, reyCX(b), b.y + 20, 14, '#e8f0ff', 150, 0.4);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.25) reyRec(g, b);
      else if (b.t > 1.5) reyRec(g, b);
    } else if (b.state === 'run619') {
      b.pose = 'run';
      const tx = b.springX || reyRope(b, p);
      b.face = sign(tx - reyCX(b));
      b.vx = b.face * 520;
      if (Math.abs(reyCX(b) - tx) < 28 || b.t > 0.5) {
        b.state = 'spring619'; b.t = 0; b.fired = false;
        b.face = sign(reyCX(p) - reyCX(b));
        reyJump(g, b, 340);
        b.vx = reyAim(reyTarget(p) - reyCX(b), 0.45, 470);
        if (Math.abs(b.vx) < 180) b.vx = b.face * 180;
        b.pose = '619'; b.spin = 0;
        spark(g, reyCX(b), b.y + 8, 14, '#ffd76a', 160, 0.4);
        say('jump');
      }
    } else if (b.state === 'spring619') {
      b.pose = '619';
      reyDive(b, dt, 0.18, 900);
      if (!b.fired && b.t > 0.1) {
        const box = { x: b.x - 24, y: b.y + 4, w: b.w + 48, h: b.h - 2 };
        if (playersInHit(g, box).length) {
          b.fired = true;
          hitPlayers(g, box, b.dmg, 1.35, reyCX(b));
          g.shake = 12;
          floatText(g, reyCX(p), p.y - 12, '619!', '#ffd76a', 12);
          spark(g, reyCX(b), b.y + 20, 22, '#ffd76a', 200, 0.55);
          say('hit');
        }
      }
      if (b.onGround && b.t > 0.3) reyRec(g, b);
      else if (b.t > 1.3) reyRec(g, b);
    } else if (b.state === 'repos') {
      b.pose = 'flip';
      b.spin += dt * 8;
      if (b.t < 0.16) b.vx = b.face * 380;
      if (b.onGround && b.t > 0.25) {
        b.state = 'idle'; b.t = 0; b.cool = 0.3; b.spin = 0; b.pose = 'idle';
      }
    } else if (b.state === 'stagger') {
      b.pose = 'stagger';
      b.vx = approach(b.vx, 0, 1400 * dt);
      b.spin *= Math.max(0, 1 - dt * 16);
      if (b.t > 0.3) {
        b.state = 'idle'; b.t = 0; b.cool = 0.22; b.chain = 0;
      }
    } else if (b.state === 'rec') {
      b.pose = b.onGround ? 'ground' : 'dive';
      b.vx = approach(b.vx, 0, 900 * dt);
      b.spin *= Math.max(0, 1 - dt * 10);
      if (b.t >= b.dur) {
        if (b.queue && b.queue.length && (b.chain || 0) < 2) {
          const next = b.queue.shift();
          b.chain = (b.chain || 0) + 1;
          reyStart(g, b, next);
          b.dur = Math.max(0.17, b.dur * 0.62);   // faster, but still cued
        } else {
          b.state = 'idle'; b.t = 0; b.chain = 0; b.queue = [];
          b.cool = rand(0.32, 0.95) * (b.enraged ? 0.55 : 1);
        }
      }
    } else {
      b.state = 'idle'; b.t = 0; b.pose = 'idle';
    }

    // a finished move earns a follow-up while the knight is still close
    if (b.state === 'rec' && b.t < 0.02) reyQueue(g, b, p);
  }

  BOSS_AI.rey = reyAI;

  // ---------------------------------------------------------------- the prize
  function wheel(uid) {
    return {
      uid: typeof uid === 'number' ? uid : (typeof ITEM_UID === 'number' ? ITEM_UID++ : 950000 + ((Math.random() * 9000) | 0)),
      kind: 'relic', rarity: 4, base: 'moonwheel',
      name: 'LUNAR CHEESE WHEEL',
      effect: 'jump3', v: 2,
      desc: 'TRIPLE JUMP · 2 EXTRA JUMPS IN THE AIR',
      special: true, lunar: true
    };
  }

  if (window.__itemDefs) window.__itemDefs.register({
    id: 'moonwheel', kind: 'relic', name: 'Lunar Cheese Wheel', source: 'LUNAR CHEESE CRISIS',
    desc: 'Triple jump. Two extra jumps in the air.', make: () => wheel()
  });

  function wheelCopy(it) {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : it.uid + ((Math.random() * 9000) | 0)),
      kind: it.kind, rarity: it.rarity, base: it.base, name: it.name,
      effect: it.effect, v: it.v, desc: it.desc, special: true, lunar: true
    };
  }

  function runsOf(g) {
    const out = [];
    const push = r => { if (r && out.indexOf(r) < 0) out.push(r); };
    if (window.__party && window.__party.runOf) {
      for (const p of [g.player, g.p2, g.p3, g.p4]) {
        if (!p) continue;
        push(window.__party.runOf(g, p));
      }
    }
    push(g.run);
    return out;
  }

  function grant(g) {
    if (!g) return null;
    const first = wheel();
    let given = 0;
    for (const run of runsOf(g)) {
      if (!run.inventory) run.inventory = [];
      run.lunarDone = true;
      if (run.inventory.some(it => it && it.base === 'moonwheel')) continue;
      const copy = given === 0 ? first : wheelCopy(first);
      run.inventory.push(copy);
      if (run.equipped && typeof relicList === 'function' && relicList(run).length < relicSlotsFor(run)) {
        setEquippedRelics(run, relicList(run).concat([copy]));
      } else if (run.equipped && !run.equipped.relic) run.equipped.relic = copy;
      given++;
    }
    try { refreshStats(); } catch (e) { /* older build */ }
    try { if (window.__party && window.__party.refresh) window.__party.refresh(); } catch (e) { /* older build */ }
    return first;
  }

  function finish(g, b) {
    if (!b || b.dead) return;
    b.dead = true;
    b.hp = 0;
    g.bossDefeated = true;
    g.fogActive = false;
    g.shake = 16;
    reyDeath = { t: 0, x: b.x, y: b.y, face: b.face, color: b.color };
    done = true;
    stage = 'won';
    returnT = 0;                 // the door home is on a clock now
    if (roomRef) roomRef.cleared = true;
    if (g.level) {
      g.level.gateOpen = true;
      g.level.arenaStart = WIDTH + 9999;
      g.level.boss = null;
      g.level.cheeseSaved = true;
    }
    g.boss = null;
    prize = grant(g);
    markProfile();
    stopMusic();
    say('bossdie');
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 70, '#ffe9a8', 280, 1.6);
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 34, '#ffffff', 200, 1.2);
    for (const p of [g.player, g.p2, g.p3, g.p4]) {
      if (!p || p.dead) continue;
      p.iframes = Math.max(p.iframes || 0, 2.4);
    }
    banner('THE FIELDS ARE SAVED', 'REY MYSTERIO IS DOWN  ·  LUNAR CHEESE WHEEL TAKEN  ·  THE DOOR HOME IS OPEN', '#9fe0bc');
    talk([
      'You did it. The fields will grow again.',
      'I have seen a lot of strange things on this rock. You are near the top.',
      'Take the wheel. It is the oldest one here, and it still has some bounce in it.',
      'The door home is behind you. Come back if the cheese ever needs you. I will be here.'
    ]);
  }

  // ---------------------------------------------------------------- the clock
  function tick(g, dt) {
    if (!inRoom || g.level !== room) return;
    if (hurtCool > 0) hurtCool -= dt;
    if (talkT > 0) {
      talkT -= dt;
      if (talkT <= 0) {
        // the next line takes over; the last one leaves an empty box
        if (talkQ.length) { talkLine = talkQ.shift(); talkT = TALK_TIME; }
        else { talkLine = ''; talkT = 0; }
      }
    }
    if (barkT > 0) { barkT -= dt; if (barkT <= 0) bark = null; }
    if (bigfoot) {
      if (bigfoot.hurt > 0) bigfoot.hurt -= dt;
      bfShownHp += (bigfoot.hp - bfShownHp) * Math.min(1, dt * 8);
    }

    if (reyDeath) {
      reyDeath.t += dt;
    }

    const p = g.player;
    if (!p) return;

    // the victory beat: once Rey is down and the last words are said, the
    // event ends itself. The door home stays open for anyone who walks to it.
    if (returnT >= 0 && done && !leaving) {
      returnT += dt;
      const quiet = !talkLine && !talkQ.length;
      if ((returnT > 2 && quiet) || returnT > 17) {
        leaving = true;
        if (g.mode === 'play' && !p.dead && window.__secret && window.__secret.leave) {
          window.__secret.leave();
        } else {
          leaving = false;             // a death screen or a menu owns the frame
        }
        return;
      }
    }

    stageTalk(p.x);

    // the boss music follows the fight, and the arena keeps its own silence
    if (!done && g.boss && g.boss.rey && !music.on) startMusic();

    // the cheese vats and the graters
    if (!p.dead && hurtCool <= 0) {
      for (const v of room.vats || []) {
        if (p.x + p.w > v.x && p.x < v.x + v.w && p.y + p.h > v.y - 4) {
          damagePlayer(g, v.dmg, v.x + v.w / 2, p);
          hurtCool = 0.75;
          floatText(g, p.x + p.w / 2, p.y - 8, 'HOT CHEESE', '#ffd76a', 7);
          break;
        }
      }
    }
    updateBigfoot(g, dt);
  }

  function updateBigfoot(g, dt) {
    const bf = bigfoot;
    if (!bf) return;
    bf.anim += dt;
    if (bf.cool > 0) bf.cool -= dt;
    const wasSwing = bf.swing;
    if (bf.swing > 0) bf.swing = Math.max(0, bf.swing - dt);

    // a winded big man takes a knee, then gets back into the fight
    if (bf.down > 0) {
      bf.down -= dt;
      bf.vx = approach(bf.vx, 0, 900 * dt);
      bf.vy += (g.level.gravity || GRAV) * dt;
      moveEntity(bf, dt, g.level.plats);
      if (bf.down <= 0) {
        bf.down = 0;
        bf.hp = Math.round(bf.maxHp * 0.55);
        bf.cool = 1;
        spark(g, bf.x + bf.w / 2, bf.y + 20, 20, '#9fe86a', 170, 0.8);
        floatText(g, bf.x + bf.w / 2, bf.y - 10, 'BACK UP', '#9fe86a', 8);
        say('pickup');
      }
      return;
    }

    const knight = nearestPlayer(g, bf.x) || g.player;
    if (!knight || knight.dead) return;

    // the machete finds the closest mask, or the champion
    let prey = null;
    let best = 120;
    for (const e of g.enemies) {
      if (!e || e.dead || !e.lunar) continue;
      const d = Math.abs((e.x + e.w / 2) - (bf.x + bf.w / 2));
      if (d < best) { best = d; prey = e; }
    }
    const boss = g.boss && !g.boss.dead ? g.boss : null;
    if (!prey && boss && Math.abs((boss.x + boss.w / 2) - (bf.x + bf.w / 2)) < 100) prey = boss;

    // he stays with the knight, but steps in when a mask is close
    const target = (prey && Math.abs((prey.x + prey.w / 2) - (knight.x + knight.w / 2)) < 150) ? prey : knight;
    const dx = (target.x + target.w / 2) - (bf.x + bf.w / 2);
    const dy = target.y - bf.y;
    const adx = Math.abs(dx);
    bf.face = dx < 0 ? -1 : 1;

    // a crater is not a wall: he hops it, and if he ever misses, he walks back
    // in from the knight's side rather than being lost below the Moon
    if (bf.y > GROUND + 90) {
      bf.x = clamp(knight.x + (bf.face > 0 ? -40 : 40), 24, g.level.width - 40);
      bf.y = Math.max(40, knight.y - 12);
      bf.vx = 0; bf.vy = 0; bf.onGround = false;
      spark(g, bf.x + bf.w / 2, bf.y + bf.h / 2, 14, '#ffd76a', 120, 0.5);
    }

    if (adx > 54) bf.vx = approach(bf.vx, bf.face * 96, 700 * dt);
    else bf.vx = approach(bf.vx, 0, 900 * dt);

    let gap = false;
    if (bf.onGround && adx > 54) {
      const look = bf.x + bf.w / 2 + bf.face * 26;
      gap = !(g.level.grounds || []).some(s => look > s.x - 2 && look < s.x + s.w + 2);
    }
    if (bf.onGround && (gap || dy < -54 || (adx > 90 && bf.vx * bf.face < 20))) {
      bf.vy = -330;
      bf.onGround = false;
    }
    if (prey && bf.cool <= 0 && bf.onGround) {
      bf.cool = 1.05;
      bf.swing = 0.3;
      bf.face = prey.x < bf.x ? -1 : 1;
      bf.mark = prey;              // the swing keeps the target it started on
      say('swing');
    }
    if (wasSwing > 0.16 && bf.swing <= 0.16) {
      const hit = bf.mark;
      bf.mark = null;
      if (hit && !hit.dead && Math.abs((hit.x + hit.w / 2) - (bf.x + bf.w / 2)) < 150) {
        if (hit.rey) damageBoss(g, hit, 8 + g.levelIndex, bf.x, false);
        else damageEnemy(g, hit, 13 + g.levelIndex * 2, bf.x, false);
        say('hit');
        spark(g, hit.x + hit.w / 2, hit.y + 12, 8, '#ffe9a8', 110, 0.3);
      }
    }

    bf.vy += (g.level.gravity || GRAV) * dt;
    moveEntity(bf, dt, g.level.plats);
    bf.x = clamp(bf.x, 24, g.level.width - 40);
  }

  // ---------------------------------------------------------------- the art
  function stars(g) {
    // a fixed field: the sky must not twinkle differently every frame
    let seed = 1337;
    for (let i = 0; i < 90; i++) {
      seed = (seed * 16807 + 11) % 2147483647;
      const x = (seed % 2000) / 2000 * W;
      seed = (seed * 16807 + 11) % 2147483647;
      const y = (seed % 1000) / 1000 * 220;
      const s = i % 17 === 0 ? 2 : 1;
      ctx.globalAlpha = 0.25 + (i % 5) * 0.12;
      rect(Math.round(x), Math.round(y), s, s, i % 9 === 0 ? '#ffe9a8' : '#dfe8ff');
    }
    ctx.globalAlpha = 1;
  }

  function earth() {
    const x = W - 128, y = 78;
    const glow = ctx.createRadialGradient(x, y, 8, x, y, 66);
    glow.addColorStop(0, 'rgba(120,190,255,0.35)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 70, y - 70, 140, 140);
    rect(x - 24, y - 24, 48, 48, '#3c7ac8');
    rect(x - 20, y - 22, 40, 44, '#4a90d8');
    rect(x - 12, y - 18, 16, 12, '#7fc07a');
    rect(x + 2, y - 2, 14, 18, '#7fc07a');
    rect(x - 18, y + 12, 12, 8, '#e8f0ff');
    ctx.globalAlpha = 0.2;
    rect(x - 24, y - 24, 48, 48, '#bfe8ff');
    ctx.globalAlpha = 1;
  }

  function cheeseHill(g, wx, w, h, shade) {
    const x = Math.round(wx - g.cam.x * 0.55);
    if (x + w < -20 || x > W + 20) return;
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(x, GROUND);
    ctx.lineTo(x + w * 0.18, GROUND - h * 0.72);
    ctx.lineTo(x + w * 0.36, GROUND - h * 0.5);
    ctx.lineTo(x + w * 0.52, GROUND - h);
    ctx.lineTo(x + w * 0.68, GROUND - h * 0.56);
    ctx.lineTo(x + w * 0.84, GROUND - h * 0.8);
    ctx.lineTo(x + w, GROUND);
    ctx.closePath();
    ctx.fill();
    // the holes that make it cheese and not a hill
    for (let i = 0; i < 4; i++) {
      const hx = x + w * (0.22 + i * 0.18);
      const hy = GROUND - h * (0.28 + (i % 3) * 0.16);
      rect(Math.round(hx), Math.round(hy), 5, 4, '#c9a24a');
    }
  }

  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#04050c');
    grd.addColorStop(0.55, '#0a0d1a');
    grd.addColorStop(1, '#141426');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    stars();
    earth();

    // the cheese horizon, dry and cracked
    cheeseHill(g, 120, 520, 120, '#6a5824');
    cheeseHill(g, 700, 620, 90, '#7a662a');
    cheeseHill(g, 1380, 760, 150, '#6a5824');
    cheeseHill(g, 2200, 680, 110, '#7a662a');
    cheeseHill(g, 2950, 820, 140, '#6a5824');
    cheeseHill(g, 3760, 640, 100, '#7a662a');
    rect(0, GROUND - 4, W, 4, '#8a7434');

    // the giant wheels, stacked where the fields were richest
    for (const w of [{ x: 980, r: 34 }, { x: 1980, r: 26 }, { x: 3160, r: 38 }, { x: 3540, r: 24 }]) {
      const x = Math.round(w.x - g.cam.x);
      if (x < -80 || x > W + 80) continue;
      const y = GROUND - w.r * 0.5;
      ctx.fillStyle = '#a8863a';
      ctx.beginPath();
      ctx.arc(x, y, w.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      rect(x - w.r * 0.8, y - 2, w.r * 1.6, 3, '#7a5e22');
      ctx.globalAlpha = 1;
      for (const h of [[-0.4, -0.2, 5], [0.2, -0.4, 4], [0.1, 0.3, 6], [-0.2, 0.5, 3]]) {
        rect(Math.round(x + h[0] * w.r), Math.round(y + h[1] * w.r), h[2], h[2], '#6a4e18');
      }
      rect(x - 2, y - w.r - 3, 4, 6, '#c8a850');
    }

    // cut wedges and cheese spires in the middle distance
    for (const c of [{ x: 420, h: 34 }, { x: 1560, h: 46 }, { x: 2620, h: 30 }, { x: 3380, h: 44 }]) {
      const x = Math.round(c.x - g.cam.x * 0.8);
      if (x < -60 || x > W + 60) continue;
      const y = GROUND;
      ctx.fillStyle = '#8a7030';
      ctx.beginPath();
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x, y - c.h);
      ctx.lineTo(x + 18, y);
      ctx.closePath();
      ctx.fill();
      rect(x - 12, y - c.h * 0.5, 5, 4, '#5a4418');
      rect(x + 2, y - c.h * 0.3, 4, 3, '#5a4418');
      rect(x - 1, y - c.h, 2, 7, '#c8a850');
    }

    // craters on the horizon
    for (const cx of [330, 1120, 1980, 2680, 3480]) {
      const x = Math.round(cx - g.cam.x * 0.45);
      if (x < -80 || x > W + 80) continue;
      ctx.globalAlpha = 0.5;
      rect(x - 34, GROUND - 9, 68, 6, '#2a2416');
      rect(x - 26, GROUND - 6, 52, 4, '#1a1610');
      ctx.globalAlpha = 1;
    }

    // far domes and antennas
    for (const s of [{ x: 620, k: 0 }, { x: 1780, k: 1 }, { x: 2620, k: 0 }, { x: 3340, k: 1 }]) {
      const x = Math.round(s.x - g.cam.x * 0.72);
      if (x < -180 || x > W + 140) continue;
      const y = GROUND;
      if (s.k === 0) {
        ctx.fillStyle = '#232a3c';
        ctx.beginPath();
        ctx.arc(x, y, 54, Math.PI, 0);
        ctx.fill();
        rect(x - 54, y - 2, 108, 4, '#39435c');
        rect(x - 8, y - 58, 16, 10, '#4a556e');
        ctx.globalAlpha = 0.5;
        rect(x - 2, y - 80, 3, 22, '#6a7898');
        ctx.globalAlpha = 1;
        rect(x - 4, y - 82, 7, 4, '#ff6a5a');
      } else {
        for (let i = 0; i < 3; i++) {
          const bx = x + i * 26;
          rect(bx, y - 34, 22, 34, '#2a3042');
          rect(bx + 4, y - 28, 14, 18, '#1a1f2c');
          rect(bx - 2, y - 38, 26, 5, '#3a4358');
        }
      }
    }

    // the camp: tents and a small ring
    for (const c of [{ x: 1240, n: 3 }, { x: 2290, n: 2 }]) {
      const x = Math.round(c.x - g.cam.x);
      if (x < -240 || x > W + 160) continue;
      for (let i = 0; i < c.n; i++) {
        const tx = x + i * 74;
        ctx.fillStyle = i % 2 ? '#7a2a2a' : '#2a3a6a';
        ctx.beginPath();
        ctx.moveTo(tx, GROUND);
        ctx.lineTo(tx + 34, GROUND - 40);
        ctx.lineTo(tx + 68, GROUND);
        ctx.closePath();
        ctx.fill();
        rect(tx + 32, GROUND - 44, 2, 10, '#8a7a5a');
        rect(tx + 29, GROUND - 46, 6, 3, '#ffd76a');
        rect(tx + 22, GROUND - 16, 22, 16, '#141018');
      }
      // a string of small flags
      for (let i = 0; i < 8; i++) {
        rect(x + i * 26, GROUND - 58 + (i % 3), 2, 12, '#8a6a4a');
        rect(x + i * 26 - 4, GROUND - 58 + (i % 3), 10, 5, i % 2 ? '#c83232' : '#2f8a52');
      }
    }

    // the processing plant
    const px = Math.round(2760 - g.cam.x);
    if (px > -400 && px < W + 200) {
      rect(px, GROUND - 96, 240, 96, '#2a3244');
      rect(px, GROUND - 100, 240, 6, '#46506a');
      for (let i = 0; i < 4; i++) {
        rect(px + 16 + i * 56, GROUND - 82, 36, 30, '#161d2a');
        rect(px + 22 + i * 56, GROUND - 76, 24, 16, '#3a6a7a');
      }
      rect(px + 18, GROUND - 36, 204, 26, '#1a2230');
      for (let i = 0; i < 5; i++) rect(px + 24 + i * 40, GROUND - 30, 28, 6, '#6a7a4a');
      // three silos and their pipes
      for (let i = 0; i < 3; i++) {
        const sx = px + 260 + i * 46;
        rect(sx, GROUND - 74, 30, 74, '#5a6478');
        rect(sx, GROUND - 78, 34, 6, '#8a96aa');
        rect(sx + 6, GROUND - 66, 18, 5, '#3a4358');
        rect(sx + 10, GROUND - 84, 10, 8, '#7a6a3a');
      }
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) {
        const sx = px + 274 + i * 46;
        const puffs = 3 + (i % 2);
        for (let k = 0; k < puffs; k++) {
          const yy = GROUND - 90 - k * 16 - (g.time * 12 + i * 9) % 14;
          rect(sx, Math.round(yy), 10 + k * 3, 8, '#5a6478');
        }
      }
      ctx.globalAlpha = 1;
    }

    // the wrestling ring, the champion's stage
    const rx = Math.round(ARENA - g.cam.x);
    if (rx < W + 200 && rx > -400) {
      for (let i = 0; i < 4; i++) {
        const x = rx + 30 + i * 130;
        rect(x, GROUND - 92, 8, 92, '#8a2a2a');
        rect(x - 2, GROUND - 96, 12, 6, '#ffd76a');
      }
      for (let i = 0; i < 3; i++) {
        rect(rx + 30, GROUND - 86 + i * 16, 400, 3, i % 2 ? '#e8e0d0' : '#c83232');
      }
      rect(rx + 30, GROUND - 8, 400, 8, '#5a2a2a');
      text('LUCHA DE QUESO', rx + 230, GROUND - 108, 8, '#ffd76a', 'center');
    }

    // the cheese field rows: dry stubble, or green shoots after the rescue
    for (let x = 0; x < WIDTH; x += 44) {
      const sx = Math.round(x - g.cam.x);
      if (sx < -60 || sx > W + 60) continue;
      if (done) {
        if (x % 88 === 0) {
          rect(sx + 4, GROUND - 12, 2, 12, '#6aa84a');
          rect(sx + 9, GROUND - 16, 2, 16, '#8ac85a');
          rect(sx + 14, GROUND - 10, 2, 10, '#6aa84a');
          ctx.globalAlpha = 0.10 + Math.sin(g.time * 2 + x) * 0.04;
          rect(sx, GROUND - 20, 22, 20, '#ffe9a8');
          ctx.globalAlpha = 1;
        }
      } else if (x % 88 === 0) {
        rect(sx, GROUND - 8, 20, 8, '#b89a4a');
        rect(sx + 3, GROUND - 12, 14, 5, '#d8b85a');
        rect(sx + 6, GROUND - 10, 3, 3, '#8a6a2a');
      }
    }
  }

  function drawVats(g) {
    for (const v of g.level.vats || []) {
      const x = Math.round(v.x - g.cam.x);
      if (x < -100 || x > W + 100) continue;
      const y = v.y;
      rect(x - 3, y - 4, v.w + 6, 6, '#4a3a1a');
      rect(x, y, v.w, v.h, '#8a7a1a');
      rect(x + 2, y + 2, v.w - 4, v.h - 4, '#c8b83a');
      const bub = Math.sin(g.time * 5 + v.x) * 1.5;
      rect(x + 8, y + 1 + bub, 6, 3, '#ffe9a8');
      rect(x + v.w - 18, y + 2 - bub, 5, 3, '#ffe9a8');
      ctx.globalAlpha = 0.14;
      rect(x - 4, y - 18, v.w + 8, 20, '#ffd76a');
      ctx.globalAlpha = 1;
    }
  }

  function drawExit(g) {
    // the same lander that brought the knight here is the way home
    const open = canLeave();
    drawLanderCraft(g, EXIT_X, GROUND, open, open ? 'HOME' : 'SEALED');
    const x = Math.round(EXIT_X - g.cam.x);
    if (x < -80 || x > W + 80) return;
    if (open) {
      ctx.globalAlpha = 0.35 + Math.sin(g.time * 3) * 0.1;
      rect(x - 22, GROUND - 78, 44, 78, '#9fe0bc');
      ctx.globalAlpha = 1;
      text('HOME', x, GROUND - 40, 7, '#0a2a1a', 'center');
    } else {
      for (let i = 0; i < 5; i++) rect(x - 24 + i * 10, GROUND - 58, 5, 56, '#4a3a1a');
      rect(x - 2, GROUND - 36, 6, 12, '#c83232');
      text('SEALED', x, GROUND - 46, 6, '#ffb0a0', 'center');
    }
  }

  function drawLuchador(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const col = hurt ? '#ffffff' : e.color;
    const acc = hurt ? '#ffffff' : e.accent;
    const bob = e.state === 'idle' ? Math.sin(e.anim * 5) * 1 : 0;
    ctx.save();
    ctx.translate(x + (e.face > 0 ? 0 : e.w), y + bob);
    if (e.face < 0) ctx.scale(-1, 1);
    // cape
    rect(-3, 6, 5, 18, e.mask);
    // legs and boots
    rect(3, e.h - 9, 6, 9, '#141018');
    rect(e.w - 9, e.h - 9, 6, 9, '#141018');
    rect(2, e.h - 3, 8, 3, acc);
    rect(e.w - 10, e.h - 3, 8, 3, acc);
    // body and belt
    rect(2, 10, e.w - 4, e.h - 18, col);
    rect(2, e.h - 14, e.w - 4, 4, '#ffd76a');
    rect(e.w / 2 - 3, e.h - 14, 6, 4, '#141018');
    // arms
    const reach = e.state === 'swing' ? 7 : 0;
    rect(e.w - 3 + reach, 12, 5, 13, col);
    rect(-3, 12, 5, 13, col);
    rect(e.w - 4 + reach, 24, 6, 4, acc);
    rect(-4, 24, 6, 4, acc);
    // mask
    rect(3, 0, e.w - 6, 12, e.mask);
    rect(5, 3, e.w - 10, 6, col);
    rect(6, 4, 3, 3, '#0a0c12');
    rect(e.w - 9, 4, 3, 3, '#0a0c12');
    rect(7, 5, 1, 1, '#ffffff');
    rect(e.w - 8, 5, 1, 1, '#ffffff');
    // the mouth hole and the laces
    rect(e.w / 2 - 2, 9, 4, 2, '#e0b088');
    rect(e.w / 2 - 1, 0, 2, 3, '#ffd76a');
    if (e.kind === 'red') rect(e.w / 2 - 5, -4, 10, 4, acc);
    if (e.kind === 'green') {
      rect(e.w + 2, 18, 3, 12, '#8a6a3a');
      rect(e.w + 6, 16, 8, 8, '#c8a05a');
    }
    if (e.kind === 'purple') {
      ctx.globalAlpha = 0.3;
      rect(-6, 8, e.w + 12, e.h - 6, acc);
      ctx.globalAlpha = 1;
    }
    if (e.state === 'tell' || e.state === 'swing') {
      ctx.globalAlpha = 0.22;
      rect(e.w - 2, 8, 22, e.h - 6, '#ff5c3d');
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    const frac = clamp(e.hp / e.maxHp, 0, 1);
    if (frac < 1) {
      rect(x, y - 6, e.w, 2, '#12141a');
      rect(x, y - 6, e.w * frac, 2, '#d24a4a');
    }
  }

  function drawBigfoot(g) {
    const bf = bigfoot;
    if (!bf) return;
    const x = Math.round(bf.x - g.cam.x), y = Math.round(bf.y);
    const walk = Math.abs(bf.vx) > 10 && bf.onGround;
    const step = walk ? Math.sin(bf.anim * 12) : 0;
    const slash = bf.swing > 0;
    ctx.save();
    ctx.translate(x + (bf.face > 0 ? 0 : bf.w), y);
    if (bf.face < 0) ctx.scale(-1, 1);
    // legs
    rect(4, 32, 9, 16 + step * 2, '#3a2a1a');
    rect(17, 32, 9, 16 - step * 2, '#3a2a1a');
    rect(2, 45, 12, 4, '#241a10');
    rect(16, 45, 13, 4, '#241a10');
    // the body, a walking haystack
    rect(2, 10, 26, 26, '#5a4026');
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 9; i++) rect(3 + (i * 7) % 23, 12 + (i * 5) % 22, 3, 6, i % 2 ? '#6a4c2e' : '#4a3420');
    ctx.globalAlpha = 1;
    rect(2, 10, 26, 3, '#6a4c2e');
    // arms, one with the machete
    rect(-4, 14, 7, 20, '#4a3420');
    const arm = slash ? -16 : 0;
    rect(25, 14 + arm, 7, 20, '#4a3420');
    rect(29, 30 + arm, 4, 4, '#8a6a4a');
    if (slash) {
      ctx.save();
      ctx.translate(30, 32 + arm);
      ctx.rotate(-0.9);
      rect(0, 0, 26, 3, '#d8e0ec');
      rect(0, 1, 26, 1, '#ffffff');
      rect(-3, 0, 5, 4, '#6a4a2a');
      ctx.restore();
      ctx.globalAlpha = 0.28;
      rect(20, 6, 34, 30, '#ffd76a');
      ctx.globalAlpha = 1;
    } else {
      rect(28, 30, 3, 18, '#d8e0ec');
    }
    // head and face
    rect(6, 0, 18, 14, '#4a3420');
    rect(4, 2, 3, 8, '#3a2818');
    rect(23, 2, 3, 8, '#3a2818');
    rect(8, 3, 14, 9, '#6a4c2e');
    rect(9, 5, 4, 3, '#0a0c10');
    rect(17, 5, 4, 3, '#0a0c10');
    rect(10, 6, 1, 1, '#ffe9a8');
    rect(18, 6, 1, 1, '#ffe9a8');
    rect(12, 9, 7, 2, '#241a10');
    rect(14, 10, 3, 1, '#e8e0d0');
    ctx.restore();

    if (bark && x > -60 && x < W + 60) {
      const words = String(bark).split(' ');
      const lines = [];
      let line = '';
      for (const wd of words) {
        const next = line ? line + ' ' + wd : wd;
        if (textWidth(next, 6) > 210) { lines.push(line); line = wd; if (lines.length > 1) break; }
        else line = next;
      }
      if (line && lines.length < 2) lines.push(line);
      const w = Math.min(222, Math.max.apply(null, lines.map(l => textWidth(l, 6)).concat([80])) + 12);
      const h = 8 + lines.length * 9;
      const bx = clamp(x - w / 2 + 15, 6, W - w - 6);
      rect(bx, y - h - 10, w, h, 'rgba(8,10,16,0.9)');
      rect(bx, y - h - 10, 2, h, '#ffd76a');
      for (let i = 0; i < lines.length; i++) text(lines[i], bx + 6, y - h - 6 + i * 9, 6, '#ffe9b8');
      rect(x + 12, y - 10, 4, 4, '#ffd76a');
    }
  }

  function drawRey(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const col = hurt ? '#ffffff' : b.color;
    const dark = '#1a1f2c';
    const gold = '#ffd76a';
    const pose = b.pose || b.state;
    const air = !b.onGround;
    const lean = pose === 'dash' ? 8 : pose === 'dive' || pose === 'crossbody' ? -6
      : pose === 'legdrop' ? 5 : pose === 'crouch' ? 4 : 0;
    const tilt = pose === 'crossbody' || pose === 'dive' ? b.face * 1.1
      : pose === 'dropkick' ? -b.face * 0.55
        : pose === '619' ? b.face * 0.35 : 0;
    const bob = pose === 'idle' ? Math.sin(b.anim * 6) * 2 : 0;

    // speed lines make a leap read as a leap, even at a glance
    if (air && Math.abs(b.vx) > 150) {
      ctx.globalAlpha = 0.3;
      for (let i = 0; i < 3; i++) {
        rect(x + (b.face > 0 ? -12 - i * 8 : b.w + 12 + i * 8), y + 12 + i * 9, 12, 2, '#bfe8ff');
      }
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(x + (b.face > 0 ? 0 : b.w), y + bob);
    if (b.face < 0) ctx.scale(-1, 1);
    ctx.translate(b.w / 2, b.h / 2);
    ctx.rotate((b.spin || 0) + tilt);
    ctx.translate(-b.w / 2, -b.h / 2);
    ctx.scale(b.w / 32, b.h / 48);
    // cape and legs
    rect(-5, 10 + lean, 7, 24, '#7a1a2a');
    rect(4, 34, 8, 14, dark);
    rect(20, 34, 8, 14, dark);
    rect(2, 44, 12, 4, '#e8e8f0');
    rect(18, 44, 12, 4, '#e8e8f0');
    rect(4, 38, 8, 3, gold);
    rect(20, 38, 8, 3, gold);
    // body
    rect(3, 12 + lean, 26, 24, col);
    rect(3, 12 + lean, 26, 3, '#ffffff');
    rect(6, 30, 20, 5, gold);
    rect(11, 30, 10, 5, dark);
    text('619', 16, 31, 5, gold, 'center');
    // arms: a forearm leads a kick, a crossbody opens both arms wide
    const punch = pose === 'kick' || pose === 'dash' || pose === 'dropkick' || pose === '619' ? 9 : 0;
    rect(-2, 15 + lean, 6, 16, col);
    rect(28 + punch, 15 + lean, 6, 16, col);
    rect(-3, 29 + lean, 7, 5, '#c83232');
    rect(29 + punch, 29 + lean, 7, 5, '#c83232');
    if (pose === 'crossbody') {
      rect(-9, 14 + lean, 9, 4, col);
      rect(32, 14 + lean, 9, 4, col);
      rect(-11, 13 + lean, 4, 6, '#c83232');
      rect(39, 13 + lean, 4, 6, '#c83232');
    }
    if (pose === 'ropetop' || pose === 'rise') {
      rect(2, -10 + lean, 6, 13, col);
      rect(24, -10 + lean, 6, 13, col);
      rect(1, -13 + lean, 8, 5, '#c83232');
      rect(23, -13 + lean, 8, 5, '#c83232');
    }
    if (pose === 'dropkick') {
      rect(27, 31, 12, 6, dark);
      rect(37, 29, 7, 10, '#e8e8f0');
      rect(27, 39, 12, 6, dark);
      rect(37, 37, 7, 10, '#e8e8f0');
    }
    if (pose === 'legdrop') {
      rect(11, 44, 8, 16, dark);
      rect(9, 59, 12, 5, '#e8e8f0');
      rect(11, 45, 8, 3, gold);
    }
    if (pose === '619') {
      rect(28, 26, 15, 6, dark);
      rect(41, 24, 7, 10, '#e8e8f0');
    }
    // mask: silver, black cross, white eyes
    rect(6, 1 + lean, 20, 14, col);
    rect(6, 1 + lean, 20, 2, '#ffffff');
    rect(14, 1 + lean, 4, 14, dark);
    rect(6, 7 + lean, 20, 3, dark);
    rect(8, 4 + lean, 5, 4, '#e8f0ff');
    rect(19, 4 + lean, 5, 4, '#e8f0ff');
    rect(10, 5 + lean, 2, 2, '#0a0c12');
    rect(20, 5 + lean, 2, 2, '#0a0c12');
    rect(12, 12 + lean, 8, 2, '#e0b088');
    // the championship belt
    rect(4, 22 + lean, 24, 5, '#8a6a2a');
    rect(12, 20 + lean, 8, 8, gold);
    rect(14, 22 + lean, 4, 4, '#fff0b0');
    if (b.enraged) {
      ctx.globalAlpha = 0.22 + Math.sin(g.time * 8) * 0.08;
      rect(-8, -2 + lean, 48, 50, '#ff5c3d');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawReyFall(g) {
    if (!reyDeath) return;
    const t = Math.min(1, reyDeath.t / 1.1);
    const x = Math.round(reyDeath.x - g.cam.x);
    const y = Math.round(reyDeath.y + 30 * t);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, reyDeath.t - 2.4) / 0.6);
    ctx.translate(x + 16, y + 28);
    ctx.rotate(-1.4 * t);
    rect(-16, -22, 32, 44, '#c9ccd6');
    rect(-12, -34, 24, 14, '#c9ccd6');
    rect(-8, -30, 16, 3, '#1a1f2c');
    rect(-14, 18, 28, 4, '#ffd76a');
    ctx.restore();
  }

  function drawBigfootBar(g) {
    const bf = bigfoot;
    if (!bf || done) return;
    // the same three-pixel bar a companion wears, from companionhp.js
    const bar = window.__companion && window.__companion.bar;
    if (typeof bar !== 'function') return;
    const w = 26;
    const x = Math.round(bf.x + bf.w / 2 - w / 2 - g.cam.x);
    const y = Math.round(bf.y - 14);
    if (x < -60 || x > W + 60) return;
    const f = clamp(bfShownHp / bf.maxHp, 0, 1);
    bar(x, y, w, f, '#9fe86a');
    if (bf.hurt > 0) rect(x - 1, y - 1, w + 2, 5, 'rgba(255,120,90,0.28)');
    text('BIGFOOT', x + w / 2, y - 9, 6, bf.down > 0 ? '#ffb0a0' : '#c8e8b0', 'center');
    if (bf.down > 0) text('WINDED', x + w / 2, y + 6, 6, '#ff9a6a', 'center');
  }

  function drawDialog(g) {
    if (!talkLine) return;
    const h = 48;
    const y0 = 152;             // below the banner and the boss plate, above the fight
    rect(8, y0, W - 16, h, 'rgba(6,8,14,0.9)');
    rect(8, y0, 3, h, '#ffd76a');
    rect(8, y0, W - 16, 1, 'rgba(255,215,106,0.45)');
    // a very small sasquatch portrait
    rect(18, y0 + 4, 18, 18, '#4a3420');
    rect(21, y0 + 7, 4, 4, '#0a0c10');
    rect(29, y0 + 7, 4, 4, '#0a0c10');
    rect(24, y0 + 14, 8, 2, '#241a10');
    text(talkWho, 44, y0 + 4, 7, '#ffd76a');
    const words = String(talkLine).split(' ');
    let line = '';
    let row = 0;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (textWidth(test, 7) > W - 90) {
        text(line, 44, y0 + 19 + row * 13, 7, '#f0e6d0');
        line = w;
        row++;
        if (row > 1) break;
      } else line = test;
    }
    if (row <= 1 && line) text(line, 44, y0 + 19 + row * 13, 7, '#f0e6d0');
  }

  function prompt(g) {
    if (!inRoom || !g || !g.player) return '';
    if (talkLine) return '';          // let Bigfoot finish before the interface talks
    const cx = g.player.x + g.player.w / 2;
    if (cx < 130) return canLeave() ? 'E  ·  BOARD THE LANDER HOME' : 'THE LANDER IS SEALED';
    if (bigfoot && Math.abs(cx - (bigfoot.x + bigfoot.w / 2)) < 40) return 'E  ·  TALK TO BIGFOOT';
    return '';
  }

  // ---------------------------------------------------------------- music
  function audio() {
    if (music.ctx) return music.ctx;
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      music.ctx = new C();
      if (music.ctx.state === 'suspended' && music.ctx.resume) music.ctx.resume();
    } catch (e) { music.ctx = null; }
    return music.ctx;
  }

  function tone(ac, freq, at, dur, type, vol) {
    try {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, at);
      g.gain.setValueAtTime(vol || 0.03, at);
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(at); o.stop(at + dur + 0.02);
    } catch (e) { /* audio is a luxury */ }
  }

  const BASS = [110, 110, 146.8, 110, 98, 98, 130.8, 98];
  const LEAD = [440, 523.3, 587.3, 523.3, 392, 466.2, 523.3, 466.2];

  function beat(i, at) {
    const ac = music.ctx;
    if (!ac) return;
    // a low timbale-ish pulse and a brass stab, then a two-note chant
    tone(ac, BASS[i % BASS.length], at, 0.2, 'triangle', 0.045);
    if (i % 2 === 0) tone(ac, 70, at, 0.12, 'sine', 0.06);
    if (i % 4 === 2) tone(ac, LEAD[i % LEAD.length], at, 0.16, 'square', 0.018);
    if (i % 8 === 6) tone(ac, LEAD[(i + 1) % LEAD.length] * 1.5, at + 0.1, 0.14, 'square', 0.014);
  }

  function startMusic() {
    if (music.on) return;
    const ac = audio();
    if (!ac) return;
    music.on = true;
    music.step = 0;
    music.next = ac.currentTime + 0.08;
    if (!music.timer && typeof setInterval === 'function') {
      music.timer = setInterval(function () {
        if (!music.on) return;
        const c = music.ctx;
        if (!c) return;
        let guard = 0;
        while (music.next < c.currentTime + 0.24 && guard++ < 24) {
          beat(music.step, music.next);
          music.step++;
          music.next += 0.19;
        }
      }, 45);
    }
  }

  function stopMusic() {
    music.on = false;
    if (music.timer) { clearInterval(music.timer); music.timer = null; }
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
    if (!inRoom) {
      if (lander && !lander.used) {
        drawLanderCraft(g, lander.x, lander.ground);
        drawLanderPrompt(g);
      }
      return;
    }
    drawReyFall(g);
    drawVats(g);
    drawExit(g);
    drawBigfoot(g);
    drawBigfootBar(g);
    drawDialog(g);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.lunar) { drawLuchador(g, e); return; }
    return baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.rey) { drawRey(g, b); return; }
    return baseDrawBoss(g, b);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (inRoom && b && b.rey) { finish(g, b); return; }
    return baseBossDie(g, b);
  };

  const baseCreateBoss = createBoss;
  createBoss = function (d, level) {
    const b = baseCreateBoss(d, level);
    if (d && d.rey) {
      b.rey = true;
      b.phase2 = false;
      b.reyStarted = false;
      b.queue = [];
      b.chain = 0;
      b.lastHp = b.hp;
      b.lastMove = '';
      b.rey619Cool = 0;
      b.staggerCool = 0;
      b.spin = 0;
      b.pose = 'idle';
      b.move = '';
      b.said619 = false;
    }
    return b;
  };

  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (inRoom && e && e.lunar) luchadorAI(g, e, dt);
    return baseUpdateEnemy(g, e, dt);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    // E at the parked lander starts the whole event. Read the key before the
    // game update, which clears the frame's input at its end.
    if (g && g.player && !inRoom && g.mode === 'play' &&
      typeof K !== 'undefined' && K.interact && K.interact() && nearLander(g)) {
      if (board(g)) {
        try { endFrameInput(); } catch (e) { /* no input */ }
        baseUpdate(dt);
        return;
      }
    }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (!inRoom) return;
    tick(g, dt);
    // E at the big man replays a line or two
    if (typeof K !== 'undefined' && K.interact && K.interact() && bigfoot) {
      const cx = g.player.x + g.player.w / 2;
      if (Math.abs(cx - (bigfoot.x + bigfoot.w / 2)) < 40) {
        talk(done
          ? ['The fields are green. The lander is open. I am not going anywhere.', 'If you see another cheese shortage, you know where to find me.']
          : ['I do not have a plan. I have a machete and a direction. That has worked before.', 'HIT THE MASKED ONES. I WILL HIT THE OTHER MASKED ONES.']);
      }
    }
  };

  // the Moon is not a campaign level: loading one ends the trip
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inRoom) stop();
    lander = null;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.player || inRoom) return;
    if (g.mode !== 'play') return;
    if (i < 1) return;
    if (typeof LEVELS !== 'undefined' && g.level && g.level.def &&
      !LEVELS.some(d => d.name === g.level.def.name)) return;
    if (!g.run.lunarPlan) {
      g.run.lunarPlan = {
        hit: Math.random() < CHANCE,
        at: 1 + Math.floor(Math.random() * 12),
        fired: false
      };
    }
    const plan = g.run.lunarPlan;
    if (!plan.hit || plan.fired || plan.at !== i) return;
    // one event at a time: try the next level if another world owns this one
    const busy = (window.__secret && window.__secret.active) ||
      (window.__rift && window.__rift.active) || (window.__past && window.__past.active) ||
      (window.__ufo && window.__ufo.active) || (window.__hunter && window.__hunter.active) ||
      (window.__pirates && window.__pirates.active) || (window.__hell && window.__hell.active) ||
      (window.__dragon && window.__dragon.active);
    if (busy) { plan.at = i + 1; return; }
    plan.fired = true;
    spawnLander(g);
  };

  // ---------------------------------------------------------------- journal
  function registerJournal() {
    if (journalTried) return;
    try {
      if (window.__journal && window.__journal.register) {
        journalTried = true;
        window.__journal.register({
          id: 'lunar', cat: 'events', art: 'chest', tint: '#ffd76a',
          title: 'THE LUNAR CHEESE CRISIS',
          text: 'I went to the Moon. Bigfoot was there, with a machete. A gang of luchadors was drying out the cheese fields, so we fought through craters and a processing plant and a wrestling ring. I beat Rey Mysterio. I have a wheel of cheese that lets me jump three times. Nobody will believe this. I barely do.',
          check: () => !!window.__lunar && window.__lunar.done
        });
      }
    } catch (e) { /* the book can arrive later */ }
  }

  // ---------------------------------------------------------------- export
  window.__lunar = {
    chance: CHANCE,
    name: NAME,
    disabled: false,
    force: false,
    get active() { return inRoom; },
    get stage() { return stage; },
    get lander() { return lander ? { x: lander.x, ground: lander.ground, used: !!lander.used } : null; },
    get plan() {
      const p = GAME && GAME.run && GAME.run.lunarPlan;
      return p ? { hit: !!p.hit, at: p.at, fired: !!p.fired } : null;
    },
    spawn: () => spawnLander(GAME),
    board: () => board(GAME),
    get boss() { return GAME && GAME.boss && GAME.boss.rey ? GAME.boss : null; },
    get bosses() { return !!bossSeen; },
    get rey() {
      const b = GAME && GAME.boss && GAME.boss.rey ? GAME.boss : null;
      if (!b) return null;
      return {
        state: b.state, move: b.move || '', pose: b.pose || '', air: !b.onGround,
        x: b.x, y: b.y, vx: b.vx, vy: b.vy, spin: b.spin || 0,
        queue: (b.queue || []).slice(), chain: b.chain || 0,
        hp: b.hp, maxHp: b.maxHp, phase2: !!b.phase2
      };
    },
    reyMoves: () => REY_MOVES.slice(),
    forceReyMove(name) {
      const g = GAME;
      const b = g && g.boss && g.boss.rey ? g.boss : null;
      if (!inRoom || !b || b.dead) return false;
      reyStart(g, b, name);
      return true;
    },
    get done() { return !!(done || profile().done || (GAME && GAME.run && GAME.run.lunarDone)); },
    get prize() { return prize; },
    get bigfoot() { return bigfoot ? { x: Math.round(bigfoot.x), y: Math.round(bigfoot.y), swing: +bigfoot.swing.toFixed(2), cool: +bigfoot.cool.toFixed(2), ground: !!bigfoot.onGround } : null; },
    get bigfootBar() {
      return bigfoot ? { hp: Math.round(bigfoot.hp), max: bigfoot.maxHp, shown: +bfShownHp.toFixed(1), down: +bigfoot.down.toFixed(2) } : null;
    },
    get talkLine() { return talkLine; },
    get talkLeft() { return (talkLine ? 1 : 0) + talkQ.length; },
    get returnIn() { return returnT; },
    hurtBigfoot(n) { return GAME && bigfoot ? hurtBigfoot(GAME, n === undefined ? 40 : n, bigfoot.x) : false; },
    talk: lines => talk(lines),
    get foes() { return (GAME && GAME.enemies ? GAME.enemies : []).filter(e => e.lunar && !e.dead).length; },
    get back() {
      return back ? { index: back.index, x: back.x, y: back.y, cam: back.cam, level: back.level, bossDefeated: back.bossDefeated } : null;
    },
    level: makeLevel,
    drawBackground: g => drawBg(g || GAME),
    begin: (g, r) => { back = back || null; return begin(g || GAME, r); },
    stop: () => stop(),
    canLeave: () => canLeave(),
    bump: () => bump(),
    prompt: g => prompt(g || GAME),
    roll: () => roll(),
    forceRoom: () => { forced = true; },
    setBack: b => { back = b || null; },
    wheel: () => wheel(),
    gift: () => { const g = GAME; return g ? grant(g) : null; },
    equip(who) {
      const g = GAME;
      if (!g || !g.run) return false;
      const run = (who && window.__party && window.__party.runOf) ? window.__party.runOf(g, g['p' + who] || g.player) : g.run;
      const it = run.inventory.find(x => x && x.base === 'moonwheel');
      if (!it) return false;
      if (typeof relicList === 'function' && relicList(run).indexOf(it) < 0) {
        const list = relicList(run);
        if (list.length >= relicSlotsFor(run)) list.pop();
        list.push(it);
        setEquippedRelics(run, list);
      } else {
        run.equipped.relic = it;
      }
      refreshStats();
      return true;
    },
    finish() {
      const g = GAME;
      if (!g || !inRoom) return false;
      const b = g.boss || (g.level && g.level.boss);
      if (!b) return false;
      if (!g.boss && g.level.boss) {
        g.boss = createBoss(g.level.boss, g.levelIndex);
        g.boss.rey = true;
      }
      finish(g, g.boss);
      return true;
    },
    enter(which) {
      const g = GAME;
      if (!g || !g.player) return false;
      if (!window.__secret || typeof window.__secret.enterKind !== 'function') return false;
      forced = true;
      return !!window.__secret.enterKind('lunar', { hidden: true });
    }
  };
})();
