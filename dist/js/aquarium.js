/* Hollow Vigil: THE UNDERGROUND AQUARIUM.

   One hidden room in a hundred is a stair down to a place under the world: a
   stone hall full of glass tanks, glowing water, coral and very strange fish.
   Nothing in here fights. The knight can read the plaques, watch the tanks and
   find the small pool at the end of the hall.

   In that pool lives Finnegan. He follows the knight when he is seen, he
   answers when he is asked, and he can be taken along. If he is, he becomes a
   friend like the others: his own health, his own bar, his own place in the
   summon panel, and one small blessing of water.

   The room is a secret room and it leaves through the secret room door: the
   level, the enemies, the camera and the exact spot come back untouched. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.01;             // one room in a hundred
  const WIDTH = 1760;              // three halls: tanks, the ancient, the pool
  const GROUND = 300;
  const POOL_X = 1448;             // the open pool at the far end
  const POOL_W = 250;
  const FIN_HOME = 1556;           // where Finnegan starts
  const KEY = 'hv-finnegan-v1';    // the permanent place in the collection
  const BLESS_COOL = 16;           // seconds between two healing bubbles
  const BLESS_HEAL = 0.08;         // a modest share of the knight's health

  const FISH_LINES = [
    'KNIGHT: "Well, aren\'t you a strange little bastard."',
    'FINNEGAN: "..."',
    'KNIGHT: "Did you just look at me?"',
    'FINNEGAN: "Indeed."',
    'KNIGHT: "Oh, you\'ve got to be kidding me."'
  ];

  const FIN_QUIPS = [
    'THE WATER REMEMBERS.',
    'YOU HAVE BEEN HERE BEFORE.',
    'INTERESTING.',
    'THE DOORS ARE MANY.',
    'I WOULD NOT OPEN THAT ONE.'
  ];

  const PLAQUES = [
    {
      x: 331, title: 'TANK ONE  ·  LANTERN FISH',
      text: 'A small fish with a lamp on its head. It is the only light in its tank, and it knows it.'
    },
    {
      x: 657, title: 'TANK TWO  ·  CRYSTAL FISH',
      text: 'Its scales are glass. When it turns, the whole tank turns with it.'
    },
    {
      x: 916, title: 'TANK THREE  ·  GHOST AND ARMOURED',
      text: 'One of them is not quite here. The other is all stone and no hurry.'
    },
    {
      x: 1299, title: 'TANK FOUR  ·  THE ANCIENT',
      text: 'Older than the hall, the plaque says. It has been watching this door for a very long time.'
    }
  ];

  // ---------------------------------------------------------------- the tanks
  const TANKS = [
    { x: 232, y: 152, w: 198, h: 94, fish: ['lantern', 'crystal'] },
    { x: 552, y: 128, w: 210, h: 118, fish: ['ghost', 'jester'] },
    { x: 822, y: 164, w: 188, h: 100, fish: ['armored', 'crystal'] },
    { x: 1146, y: 92, w: 306, h: 196, fish: ['ancient', 'ghost'] }
  ];

  let force = false;
  let seen = false;
  let room = null;
  let clock = 0;
  let panel = null;
  let lock = 0;
  let choice = false;             // the last panel page is the question
  let fish = null;                // the free fish in the room
  let ally = null;                // the companion outside the room
  let bubbles = [];               // little speech bubbles
  let fishBits = [];              // sparkles and droplets
  let tanks = [];
  let quipT = 0;
  let trailT = 0;
  let pendingOut = false;   // the fish was taken: call him once we are outside

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function clamp2(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#7fe8ff' };
  }

  // ---------------------------------------------------------------- the roll
  function roll() {
    if (force) { force = false; return true; }
    return R() < ngChance(CHANCE);
  }

  function inRoom() {
    const s = window.__secret;
    return !!(s && s.active && room && room.aqua);
  }

  function unlocked() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }

  function keep() {
    try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
  }

  function recruited() {
    return !!(GAME && GAME.run && GAME.run.finnegan);
  }

  function owned() { return unlocked() || recruited(); }

  // ---------------------------------------------------------------- the place
  function level(g) {
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 76, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: 'The Underground Aquarium',
        sky: ['#04121c', '#062033'],
        far: '#07202f', mid: '#0a2a3c',
        stone: '#16323f', stoneDark: '#0a1a24', top: '#2f5b6e',
        accent: '#7fe8ff'
      },
      width: WIDTH, arenaStart: WIDTH + 9999, arenaW: 0, groundY: GROUND,
      plats, grounds: [floor], deco: [],
      spawn: { x: 150, y: GROUND - 40 },
      ember: { x: -200, y: GROUND, used: true },
      chests: [],
      gate: { x: -4000, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      secretExit: { x: 54, y: GROUND - 78 }
    };
  }

  function newFish(kind, tank) {
    const big = kind === 'ancient';
    return {
      kind: kind,
      x: tank.x + 20 + R() * (tank.w - 40),
      y: tank.y + 20 + R() * (tank.h - 40),
      dir: R() < 0.5 ? -1 : 1,
      speed: big ? 9 : (kind === 'armored' ? 10 : kind === 'jester' ? 42 : 18),
      phase: R() * 6.28,
      alpha: 1,
      dash: 0,
      tank: tank
    };
  }

  function begin(g, r) {
    room = r || null;
    if (room) room.aqua = true;
    seen = true;
    if (g && g.run) g.run.aquaSeen = true;
    panel = null;
    choice = false;
    bubbles = [];
    fishBits = [];
    clock = 0;
    lock = 0;
    quipT = 12;
    trailT = 0;
    pendingOut = false;
    ally = null;             // the room has its own Finnegan; no second body
    tanks = [];
    for (const t of TANKS) {
      const list = [];
      for (const k of t.fish) list.push(newFish(k, t));
      tanks.push({ spec: t, fish: list });
    }
    const already = recruited();
    fish = {
      x: FIN_HOME, y: GROUND - 34, dir: -1, met: already, face: 1,
      phase: 0, glow: 0, home: !already
    };
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#16323f';
      def.stoneDark = '#0a1a24';
      def.top = '#2f5b6e';
    }
    try { window.__journal && window.__journal.record && window.__journal.record('aquarium', true); } catch (e) { /* no journal */ }
    say('level');
    return true;
  }

  function stop() {
    room = null;
    panel = null;
    choice = false;
    bubbles = [];
    fishBits = [];
    tanks = [];
    fish = null;
    lock = 0;
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    // enter the room this test just made, not an older door on the level
    if (typeof s.enterKind === 'function') return !!s.enterKind('aquarium');
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ---------------------------------------------------------------- bubbles
  function bubble(who, text, t) {
    for (const b of bubbles) if (b.who === who) { b.text = text; b.t = t || 3.4; return; }
    bubbles.push({ who: who, text: text, t: t || 3.4 });
  }

  // ---------------------------------------------------------------- the panel
  function openPanel(g, title, pages, question) {
    panel = { title: title, pages: pages.slice(), page: 0 };
    choice = !!question;
    lock = 0.24;
    if (g) g.mode = 'aquarium';
    say('pickup');
    return true;
  }

  function closePanel(g) {
    panel = null;
    choice = false;
    if (g && g.mode === 'aquarium') g.mode = 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
    say('miss');
    return true;
  }

  function pageNext(g) {
    if (!panel) return false;
    if (panel.page < panel.pages.length - 1) {
      panel.page++;
      lock = 0.18;
      say('swing');
      return true;
    }
    if (choice) return accept(g);
    return closePanel(g);
  }

  // ---------------------------------------------------------------- Finnegan
  function meetFish(g) {
    fish.met = true;
    fish.home = false;
    room.met = true;
    openPanel(g, 'THE SMALL POOL', FISH_LINES, false);
    return true;
  }

  function askFish(g) {
    if (recruited()) {
      openPanel(g, 'FINNEGAN', [
        'FINNEGAN: "The water remembers."',
        'KNIGHT: "I have a fish now."',
        'FINNEGAN: "Indeed."'
      ], false);
      return true;
    }
    openPanel(g, 'TAKE HIM ALONG?', [
      'He has followed you around the whole hall. He is still following you now.',
      'He does not look like he plans to stop.',
      'TAKE FINNEGAN WITH YOU?',
      'The water in his bubble is warm. He is waiting.'
    ], true);
    return true;
  }

  function accept(g) {
    if (!room || !room.aqua) return false;
    const g2 = g || GAME;
    room.took = true;
    if (g2 && g2.run) g2.run.finnegan = true;
    keep();
    try { window.__journal && window.__journal.record && window.__journal.record('finnegan'); } catch (e) { /* no journal */ }
    closePanel(g2);
    banner('FINNEGAN JOINS YOU', 'HE WILL FOLLOW · CALL HIM FROM THE SUMMON PANEL', '#7fe8ff');
    say('bossdie');
    try {
      spark(g2, g2.player.x + 8, g2.player.y + 8, 26, '#7fe8ff', 150, 0.9);
      spark(g2, g2.player.x + 8, g2.player.y + 8, 12, '#ffffff', 90, 0.5);
    } catch (e) { /* no world */ }
    // he swims out of the pool with the knight, and leaves the room with him
    fish.met = true;
    fish.home = false;
    pendingOut = true;
    return true;
  }

  function decline(g) {
    closePanel(g);
    banner('HE STAYS IN THE POOL', 'ASK HIM AGAIN BEFORE YOU LEAVE', '#7fe8ff');
    if (fish) { fish.home = true; fish.met = true; }
    say('miss');
    return true;
  }

  // the fish follows the knight around the hall once he has been met
  function updateFin(g, dt) {
    if (!fish) return;
    const p = g.player;
    if (!p) return;
    fish.phase += dt;
    const px = p.x + p.w / 2;
    if (!fish.met) {
      // he swims his own small circle in the pool
      fish.x = FIN_HOME + Math.sin(fish.phase * 0.7) * 40;
      fish.y = GROUND - 30 + Math.cos(fish.phase * 1.1) * 8;
      fish.dir = Math.cos(fish.phase * 0.7) > 0 ? 1 : -1;
      return;
    }
    const side = (p.face >= 0 ? -1 : 1);
    let tx = px + side * 34;
    let ty = p.y - 6;
    const still = Math.abs(p.vx) < 12;
    if (still) {
      // he swims a slow circle around the knight while he stands
      tx = px + Math.cos(fish.phase * 1.4) * 34;
      ty = p.y - 10 + Math.sin(fish.phase * 1.4) * 12;
    }
    fish.x += (tx - fish.x) * Math.min(1, dt * 3.2);
    fish.y += (ty - fish.y) * Math.min(1, dt * 3.4);
    fish.dir = (tx > fish.x + 1) ? 1 : (tx < fish.x - 1 ? -1 : fish.dir);
    // a droplet trail now and then
    trailT -= dt;
    if (trailT <= 0) {
      trailT = 0.4;
      fishBits.push({ x: fish.x + 8, y: fish.y + 14, vx: (R() - 0.5) * 8, vy: 14 + R() * 8, t: 0.8, c: '#7fe8ff' });
    }
  }

  // ---------------------------------------------------------------- plaques
  function nearest(g) {
    if (!g.player) return null;
    const px = g.player.x + g.player.w / 2;
    let best = null, bd = 1e9;
    for (const pl of PLAQUES) {
      const d = Math.abs(pl.x - px);
      if (d < 64 && d < bd) { best = { id: 'plaque:' + pl.x, x: pl.x, plaque: pl }; bd = d; }
    }
    const df = Math.abs(fish.x + 8 - px);
    if (df < 58) {
      const id = recruited() ? 'fin:talk' : (fish.met ? 'fin:ask' : 'fin:meet');
      if (df < bd) best = { id: id, x: fish.x };
    }
    return best;
  }

  function prompt(g) {
    if (!room || !room.aqua || !g.player) return '';
    const px = g.player.x + g.player.w / 2;
    if (px < 120) return 'E  ·  LEAVE';
    const t = nearest(g);
    if (!t) return 'WALK THE HALLS  ·  THE DOOR IS BEHIND YOU';
    if (t.id.indexOf('plaque:') === 0) return 'E  ·  READ THE PLAQUE';
    if (t.id === 'fin:meet') return 'E  ·  LOOK AT THE STRANGE FISH';
    if (t.id === 'fin:ask') return 'E  ·  ASK THE FISH TO COME ALONG';
    return 'E  ·  TALK TO FINNEGAN';
  }

  function interact(g) {
    if (!room || !room.aqua || panel) return false;
    const t = nearest(g);
    if (!t) return false;
    return inspect(g, t.id);
  }

  function inspect(g, id) {
    if (!room || !room.aqua) return false;
    if (typeof id === 'string' && id.indexOf('plaque:') === 0) {
      const x = Number(id.slice(7));
      const pl = PLAQUES.find(p => p.x === x);
      if (!pl) return false;
      const n = PLAQUES.indexOf(pl);
      room['read' + n] = true;
      openPanel(g, pl.title, [pl.text], false);
      return true;
    }
    if (id === 'fin:meet') return meetFish(g);
    if (id === 'fin:ask' || id === 'fin:talk') return askFish(g);
    return false;
  }

  // ---------------------------------------------------------------- the friend
  function summon() {
    const g = GAME;
    if (!g || !g.player) return null;
    if (!ally) {
      ally = { x: g.player.x - 26, y: g.player.y - 6, face: 1, t: 0, trail: 0, bless: BLESS_COOL * 0.5, noise: 0 };
      say('cast');
    }
    return ally;
  }

  function dismiss() {
    if (ally) {
      try { spark(GAME, ally.x + 8, ally.y + 8, 14, '#7fe8ff', 110, 0.5); } catch (e) { /* no world */ }
    }
    ally = null;
    return true;
  }

  function allowsMe() {
    return !!(window.__summon && window.__summon.allows && window.__summon.allows('finnegan'));
  }

  // the blessing: a bubble of clean water, once every sixteen seconds at most
  function blessing(g) {
    const p = g.player;
    if (!p || p.dead) return false;
    if (p.hp >= p.maxHp) return false;
    const add = Math.max(6, Math.round(p.maxHp * BLESS_HEAL));
    p.hp = Math.min(p.maxHp, p.hp + add);
    try {
      floatText(g, p.x + p.w / 2, p.y - 14, '+' + add, '#7fe8ff', 7);
      spark(g, p.x + p.w / 2, p.y + 6, 12, '#7fe8ff', 80, 0.5);
    } catch (e) { /* no world */ }
    bubble('fin', 'THE WATER REMEMBERS.', 2.4);
    say('pickup');
    return true;
  }

  function updateAlly(g, dt) {
    if (!allowsMe()) { ally = null; return; }
    if (!ally) summon();
    if (!ally) return;
    const p = g.player;
    if (!p) { ally = null; return; }
    ally.t += dt;
    const side = p.face >= 0 ? -1 : 1;
    const still = Math.abs(p.vx) < 12;
    let tx = p.x + p.w / 2 + side * 28;
    let ty = p.y - 8;
    if (still) {
      tx = p.x + p.w / 2 + Math.cos(ally.t * 1.3) * 26;
      ty = p.y - 10 + Math.sin(ally.t * 1.3) * 10;
    }
    ally.x += (tx - ally.x) * Math.min(1, dt * 4.2);
    ally.y += (ty - ally.y) * Math.min(1, dt * 4.2);
    ally.face = (p.x + p.w / 2) < ally.x + 8 ? -1 : 1;
    // he hides behind the knight when something is close
    const danger = (g.enemies && g.enemies.some(e => !e.dead && Math.abs(e.x - p.x) < 150)) ||
      (g.boss && !g.boss.dead && Math.abs(g.boss.x - p.x) < 200);
    if (danger) {
      ally.x += ((p.x + p.w / 2 - (p.face >= 0 ? 20 : -20)) - ally.x) * Math.min(1, dt * 2);
      ally.y += ((p.y + 2) - ally.y) * Math.min(1, dt * 2);
    }
    // small bubbles, always
    ally.trail -= dt;
    if (ally.trail <= 0) {
      ally.trail = 0.55;
      fishBits.push({ x: ally.x + 8, y: ally.y + 16, vx: (R() - 0.5) * 10, vy: 12 + R() * 10, t: 0.9, c: '#7fe8ff' });
    }
    if (ally.bless > 0) ally.bless -= dt;
    // the blessing waits for a wound, then rests
    if (ally.bless <= 0 && g.mode === 'play') {
      if (blessing(g)) ally.bless = BLESS_COOL;
      else ally.bless = 2;
    }
  }

  // ---------------------------------------------------------------- art: tanks
  function withCam(g, fn) {
    const camX = g.cam.x || 0;
    ctx.save();
    ctx.translate(-Math.round(camX), 0);
    fn();
    ctx.restore();
  }

  function tankFish(a, s, x, y, dir, alpha) {
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    const d = dir || 1;
    if (a === 'lantern') {
      rect(x - 7, y - 4, 14, 8, '#1c4a63');
      rect(x - 7, y - 4, 14, 2, '#2f7f9e');
      rect(x - d * 11, y - 2, 4, 5, '#2f7f9e');
      rect(x + d * 2, y - 2, 2, 2, '#fff2c0');
      // the lamp, on its own little stalk
      rect(x + d * 1, y - 8, 1, 4, '#2f7f9e');
      rect(x + d * 1 - 2, y - 11, 5, 4, '#ffe9a8');
      ctx.globalAlpha = 0.22;
      rect(x - 16 + d * 4, y - 20, 26, 26, '#ffe9a8');
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    } else if (a === 'crystal') {
      ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.75;
      rect(x - 7, y - 4, 12, 8, 'rgba(150,240,255,0.55)');
      rect(x - 7, y - 4, 12, 1, '#d8faff');
      rect(x - d * 11, y - 3, 4, 6, 'rgba(150,240,255,0.45)');
      rect(x - 4, y - 3, 2, 1, '#ffffff');
      rect(x + 1, y + 1, 1, 1, '#ffffff');
      rect(x + d * 3, y - 2, 2, 2, '#0a2030');
    } else if (a === 'ghost') {
      ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.5;
      rect(x - 8, y - 5, 14, 9, 'rgba(200,255,255,0.55)');
      rect(x - 8, y - 5, 14, 2, 'rgba(230,255,255,0.8)');
      rect(x - d * 12, y - 3, 4, 7, 'rgba(200,255,255,0.45)');
      rect(x + d * 2, y - 2, 2, 2, '#0a2030');
    } else if (a === 'armored') {
      rect(x - 9, y - 5, 16, 9, '#4a5a60');
      rect(x - 9, y - 5, 16, 2, '#6f8088');
      for (let i = 0; i < 3; i++) rect(x - 7 + i * 5, y - 3, 4, 3, '#5d6f76');
      rect(x - d * 12, y - 4, 4, 8, '#3a4a50');
      rect(x + d * 3, y - 3, 2, 2, '#ffd76a');
    } else if (a === 'jester') {
      rect(x - 7, y - 4, 14, 7, '#e85aa8');
      rect(x - 7, y - 4, 14, 2, '#ffd76a');
      rect(x - 3, y - 1, 4, 2, '#8fe8ff');
      rect(x - d * 11, y - 5, 4, 8, '#ffd76a');
      rect(x + d * 3, y - 3, 2, 3, '#ffffff');
      rect(x + d * 3, y - 3, 1, 1, '#1a1020');
    } else {
      // the ancient: long, slow, and far too knowing
      rect(x - 20, y - 9, 36, 18, '#28584a');
      rect(x - 20, y - 9, 36, 3, '#3f7a66');
      rect(x - 26, y - 6, 8, 12, '#28584a');
      rect(x + 12, y - 7, 6, 14, '#28584a');
      for (let i = 0; i < 4; i++) rect(x - 14 + i * 8, y + 2, 3, 2, '#7fe8ff');
      rect(x - 10, y - 6, 5, 5, '#0a1a24');
      rect(x - 9, y - 5, 3, 3, '#ffe45a');
      // a few pale whiskers
      rect(x + 18, y - 3, 8, 1, '#7fa8a0');
      rect(x + 18, y + 2, 10, 1, '#7fa89f');
    }
    ctx.globalAlpha = 1;
  }

  function drawTank(t, g) {
    const s = t.spec, x = s.x, y = s.y, w = s.w, h = s.h;
    // stone frame
    rect(x - 6, y - 6, w + 12, h + 12, '#0a1a24');
    rect(x - 6, y - 6, w + 12, 3, '#2f5b6e');
    rect(x - 6, y + h + 3, w + 12, 3, '#1b3a48');
    // water
    const grd = ctx.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, '#0d4a63');
    grd.addColorStop(0.55, '#0a3348');
    grd.addColorStop(1, '#06202e');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, w, h);
    // caustics
    ctx.globalAlpha = 0.10;
    for (let i = 0; i < 5; i++) {
      const bx = x + ((clock * 12 + i * w / 5) % w);
      rect(bx, y, 6, h, '#8fe8ff');
    }
    ctx.globalAlpha = 1;
    // water surface
    rect(x, y, w, 2, 'rgba(160,240,255,0.45)');
    // gravel and plants
    rect(x, y + h - 10, w, 10, '#12303c');
    for (let i = 0; i < 6; i++) {
      const px = x + 10 + i * (w / 6);
      const hh = 10 + ((i * 7) % 12);
      rect(px, y + h - 10 - hh, 2, hh, i % 2 ? '#1f6b52' : '#2a8a63');
    }
    // the fish
    for (const f of t.fish) {
      const bob = Math.sin(clock * 2 + f.phase) * 2;
      let a = 1;
      if (f.kind === 'ghost') a = 0.45 + Math.abs(Math.sin(clock * 0.7 + f.phase)) * 0.5;
      tankFish(f.kind, s, Math.round(f.x), Math.round(f.y + bob), f.dir, a);
    }
    // rising bubbles
    for (let i = 0; i < 6; i++) {
      const by = y + h - ((clock * 22 + i * 37) % h);
      const bx = x + 14 + ((i * 53) % (w - 28));
      ctx.globalAlpha = 0.45;
      rect(bx, by, 2, 2, '#bff4ff');
      ctx.globalAlpha = 1;
    }
    // glass sheen
    ctx.globalAlpha = 0.06;
    rect(x + 4, y + 4, w - 8, h - 8, '#ffffff');
    ctx.globalAlpha = 1;
    // the plaque under it
    rect(x + w / 2 - 34, y + h + 8, 68, 9, '#12303c');
    rect(x + w / 2 - 34, y + h + 8, 68, 1, '#2f5b6e');
    text('READ', x + w / 2, y + h + 9, 4, '#7fe8ff', 'center');
  }

  function updateTanks(dt) {
    for (const t of tanks) {
      const s = t.spec;
      for (const f of t.fish) {
        if (f.kind === 'ancient' || f.kind === 'armored') {
          f.x += f.dir * f.speed * dt;
          if (f.kind === 'ancient') f.y = s.y + s.h * 0.45 + Math.sin(clock * 0.5 + f.phase) * 6;
          else f.y = s.y + s.h - 22 + Math.sin(clock * 1.2 + f.phase) * 1.5;
        } else {
          f.x += f.dir * f.speed * dt;
          f.y += Math.sin(clock * 1.6 + f.phase) * 8 * dt;
        }
        const left = s.x + 16, right = s.x + s.w - 16;
        if (f.x < left) { f.x = left; f.dir = 1; }
        if (f.x > right) {
          f.x = right;
          f.dir = -1;
          if (f.kind === 'jester') {
            // the jester bumps the glass, every time, on purpose
            for (let i = 0; i < 4; i++) {
              fishBits.push({ x: right + 2, y: f.y + (R() - 0.5) * 10, vx: 30 + R() * 30, vy: (R() - 0.5) * 40, t: 0.35, c: '#ffd76a' });
            }
          }
        }
        f.y = clamp2(f.y, s.y + 14, s.y + s.h - 18);
      }
    }
    for (let i = fishBits.length - 1; i >= 0; i--) {
      const b = fishBits[i];
      b.t -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += (b.vy > 0 ? -30 : 30) * dt * 0.4;
      if (b.t <= 0) fishBits.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- art: hall
  function waterfall(x, top, bottom, w) {
    ctx.globalAlpha = 0.55;
    rect(x, top, w, bottom - top, '#2a7f9e');
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 5; i++) {
      const off = ((clock * 90 + i * 23) % (bottom - top));
      rect(x + 1 + (i % 3) * 3, top + off, 1, 8, '#bff4ff');
    }
    ctx.globalAlpha = 1;
    // splash
    ctx.globalAlpha = 0.5;
    rect(x - 8, bottom - 4, w + 16, 4, '#8fe8ff');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const t = (clock * 1.6 + i * 0.4) % 1;
      rect(x - 4 + i * 6, bottom - 6 - t * 8, 2, 2, 'rgba(190,245,255,0.7)');
    }
  }

  function coral(x, y, tint) {
    rect(x - 2, y - 10, 4, 10, tint);
    rect(x - 8, y - 16, 3, 9, tint);
    rect(x + 6, y - 18, 3, 11, tint);
    rect(x - 10, y - 18, 8, 3, tint);
    rect(x + 6, y - 20, 8, 3, tint);
    rect(x - 3, y - 13, 3, 3, tint);
  }

  function mushroom(x, y) {
    const pulse = 0.4 + Math.abs(Math.sin(clock * 1.8 + x)) * 0.5;
    rect(x - 1, y - 7, 2, 7, '#3f7a6a');
    rect(x - 5, y - 11, 10, 4, '#3fd6c8');
    ctx.globalAlpha = pulse * 0.4;
    rect(x - 9, y - 15, 18, 14, '#3fd6c8');
    ctx.globalAlpha = 1;
  }

  function column(x, top, bottom) {
    rect(x - 8, top, 16, bottom - top, '#14303e');
    rect(x - 8, top, 16, 2, '#2f5b6e');
    rect(x - 10, top, 20, 6, '#1b3f50');
    rect(x - 10, bottom - 6, 20, 6, '#1b3f50');
    for (let i = 0; i < 4; i++) rect(x - 6, top + 10 + i * 14, 1, 6, '#20505f');
  }

  function drawPool(g) {
    const x = POOL_X, w = POOL_W, y = GROUND - 6;
    // the basin
    rect(x - 8, y, w + 16, 12, '#0a1a24');
    rect(x - 8, y, w + 16, 2, '#2f5b6e');
    const grd = ctx.createLinearGradient(0, y, 0, GROUND + 8);
    grd.addColorStop(0, '#0e5a78');
    grd.addColorStop(1, '#08303f');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y + 3, w, 10);
    // ripples
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 4; i++) {
      const rx = x + 20 + i * 56;
      rect(rx + Math.sin(clock * 1.4 + i) * 6, y + 4, 18, 1, '#9ff0ff');
    }
    ctx.globalAlpha = 1;
    // glowing water lilies
    for (let i = 0; i < 3; i++) {
      const lx = x + 40 + i * 62;
      rect(lx, y + 2, 10, 3, '#2a8a63');
      rect(lx + 3, y + 1, 4, 1, '#7fe8ff');
    }
    // bubbles from the deep
    for (let i = 0; i < 5; i++) {
      const by = y - ((clock * 16 + i * 21) % 40);
      ctx.globalAlpha = 0.35;
      rect(x + 30 + i * 40, by, 2, 2, '#bff4ff');
      ctx.globalAlpha = 1;
    }
  }

  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#04121c');
    grd.addColorStop(0.55, '#062033');
    grd.addColorStop(1, '#03101a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    withCam(g, () => {
      // the far wall, block by block
      for (let y = 20; y < GROUND; y += 30) {
        for (let x = -20; x < WIDTH + 40; x += 64) {
          const off = (y / 30) % 2 ? 32 : 0;
          rect(x + off, y, 60, 26, '#0b2130');
          rect(x + off, y, 60, 1, '#123243');
        }
      }
      // light from the water on the ceiling
      ctx.globalAlpha = 0.10;
      for (let i = 0; i < 8; i++) {
        const bx = ((clock * 8 + i * 220) % (WIDTH + 200)) - 100;
        rect(bx, 0, 34, 70, '#7fe8ff');
      }
      ctx.globalAlpha = 1;

      // columns and arches
      for (const cx of [70, 470, 1060, 1420]) column(cx, 54, GROUND - 30);
      rect(70, 44, 400, 10, '#12303e');
      rect(70, 44, 400, 2, '#2f5b6e');
      rect(1060, 44, 360, 10, '#12303e');
      rect(1060, 44, 360, 2, '#2f5b6e');

      // the tanks and their light
      for (const t of tanks) {
        const s = t.spec;
        ctx.globalAlpha = 0.12;
        rect(s.x - 30, s.y - 10, s.w + 60, s.h + 40, '#7fe8ff');
        ctx.globalAlpha = 1;
        drawTank(t, g);
      }

      // waterfalls into the floor channels
      waterfall(492, 120, GROUND - 10, 8);
      waterfall(1082, 110, GROUND - 10, 8);
      // the channels
      rect(470, GROUND - 8, 60, 8, '#0d4a63');
      rect(1056, GROUND - 8, 60, 8, '#0d4a63');
      rect(470, GROUND - 8, 60, 1, '#4fb8d8');

      // coral and glowing mushrooms
      coral(200, GROUND - 6, '#d86a9a');
      coral(660, GROUND - 6, '#e8a04a');
      coral(930, GROUND - 6, '#7a6ae8');
      coral(1200, GROUND - 6, '#4ad8b0');
      mushroom(150, GROUND - 4);
      mushroom(600, GROUND - 4);
      mushroom(1010, GROUND - 4);
      mushroom(1290, GROUND - 4);
      mushroom(1700, GROUND - 4);

      // the stone floor, wet enough to shine
      rect(0, GROUND, WIDTH, H - GROUND, '#0d2431');
      rect(0, GROUND, WIDTH, 2, '#2f5b6e');
      for (let x = 0; x < WIDTH; x += 46) rect(x, GROUND + 2, 23, 1, 'rgba(127,232,255,0.10)');
      ctx.globalAlpha = 0.10;
      for (let i = 0; i < 14; i++) {
        const rx = i * 130 + Math.sin(clock * 0.8 + i) * 10;
        rect(rx, GROUND + 8, 40, 3, '#7fe8ff');
      }
      ctx.globalAlpha = 1;

      drawPool(g);
      text('THE UNDERGROUND AQUARIUM', 880, 20, 8, '#7fe8ff', 'center');
      text('NO MONSTERS HERE  ·  PLEASE DO NOT TAP THE GLASS', 880, 34, 5, '#4f8fa8', 'center');
    });
  }

  function drawFin(x, y, dir) {
    const d = dir || 1;
    const bob = Math.sin(clock * 2.2) * 2;
    const yy = y + bob;
    // the bubble of clean water he travels in
    ctx.globalAlpha = 0.28;
    rect(x - 3, yy - 5, 24, 26, '#7fe8ff');
    ctx.globalAlpha = 0.10;
    rect(x - 9, yy - 11, 36, 38, '#7fe8ff');
    ctx.globalAlpha = 1;
    rect(x - 1, yy - 6, 20, 1, '#bff4ff');
    // the fish: small, silver-blue, one gold eye
    rect(x + 2, yy + 4, 13, 9, '#8fd8ea');
    rect(x + 2, yy + 4, 13, 2, '#d8f7ff');
    rect(x + 1, yy + 8, 2, 3, '#6fb8cc');
    rect(x - d * 4 + (d < 0 ? 15 : 0), yy + 5, 5, 7, '#6fb8cc');
    rect(x + 6 + (d > 0 ? 6 : 0), yy + 7, 2, 2, '#ffd76a');
    // whiskers: he is a strange little bastard
    rect(x + (d > 0 ? 15 : -2), yy + 10, 4, 1, '#bff4ff');
    rect(x + (d > 0 ? 15 : -3), yy + 12, 5, 1, '#8fd8ea');
  }

  function drawFront(g) {
    withCam(g, () => {
      // Finnegan, free in the pool and then at the knight's side
      if (fish) drawFin(Math.round(fish.x), Math.round(fish.y), fish.dir);
      // droplets and sparks
      for (const b of fishBits) {
        ctx.globalAlpha = clamp2(b.t * 2, 0, 1);
        rect(b.x, b.y, 2, 2, b.c);
      }
      ctx.globalAlpha = 1;
      // the bubbles above whoever is talking
      const pos = {
        fin: fish ? { x: fish.x + 8, y: fish.y - 14 } : { x: 0, y: 0 },
        knight: { x: g.player ? g.player.x + g.player.w / 2 : 0, y: g.player ? g.player.y - 20 : 0 }
      };
      for (const b of bubbles) {
        if (b.t <= 0) continue;
        const at = pos[b.who];
        if (!at) continue;
        const w = Math.max(54, textWidth(b.text, 6) + 12);
        let x = at.x - w / 2;
        x = clamp2(x, 6 + (g.cam.x || 0), 640 + (g.cam.x || 0) - w);
        rect(x, at.y - 16, w, 16, 'rgba(6,20,28,0.92)');
        rect(x, at.y - 16, w, 1, '#7fe8ff');
        text(b.text, x + w / 2, at.y - 11, 6, '#d8faff', 'center');
      }
    });
  }

  function drawAlly(g) {
    if (!ally) return;
    const x = Math.round(ally.x - g.cam.x);
    const y = Math.round(ally.y);
    if (x < -60 || x > W + 60) return;
    const bob = Math.sin(clock * 2.4) * 2;
    ctx.globalAlpha = 0.26;
    rect(x - 4, y - 6 + bob, 24, 28, '#7fe8ff');
    ctx.globalAlpha = 0.10;
    rect(x - 10, y - 12 + bob, 36, 40, '#7fe8ff');
    ctx.globalAlpha = 1;
    // the fish inside
    const d = ally.face;
    rect(x + 2, y + 4 + bob, 13, 9, '#8fd8ea');
    rect(x + 2, y + 4 + bob, 13, 2, '#d8f7ff');
    rect(x - d * 4 + (d < 0 ? 15 : 0), y + 5 + bob, 5, 7, '#6fb8cc');
    rect(x + 6 + (d > 0 ? 6 : 0), y + 7 + bob, 2, 2, '#ffd76a');
    rect(x + (d > 0 ? 15 : -2), y + 10 + bob, 4, 1, '#bff4ff');
    // a ring of water when he is mending the knight
    if (ally.bless > BLESS_COOL - 0.9 && ally.bless <= BLESS_COOL) {
      ctx.globalAlpha = 0.5;
      rect(x - 8, y + 2 + bob, 32, 2, '#bff4ff');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- the loop
  function frame(g, dt) {
    if (!room || !room.aqua) return;
    clock += dt;
    if (lock > 0) lock -= dt;
    updateTanks(dt);
    updateFin(g, dt);
    for (let i = bubbles.length - 1; i >= 0; i--) {
      bubbles[i].t -= dt;
      if (bubbles[i].t <= 0) bubbles.splice(i, 1);
    }
    // Finnegan talks rarely, and never twice in a row
    if (fish && fish.met) {
      quipT -= dt;
      if (quipT <= 0) {
        quipT = 26 + R() * 18;
        bubble('fin', FIN_QUIPS[Math.floor(R() * FIN_QUIPS.length)], 3.2);
      }
    }
  }

  // ---------------------------------------------------------------- controls
  const padWas = {};
  function padKeys() {
    const p = window.__pad && window.__pad.state;
    if (!p) return;
    const edge = k => { const v = !!p[k]; const out = v && !padWas[k]; padWas[k] = v; return out; };
    if (edge('jump')) just.Enter = true;
    if (edge('roll')) just.Escape = true;
  }

  function readPanel(g) {
    padKeys();
    if (lock > 0) return;
    if (just.Escape || just.KeyQ) {
      if (choice) decline(g);
      else closePanel(g);
      endFrameInput();
      return;
    }
    if (just.Enter || just.Space || just.KeyE) {
      pageNext(g);
      endFrameInput();
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'aquarium' && panel) {
      clock += dt;
      if (lock > 0) lock -= dt;
      readPanel(g);
      endFrameInput();
      return;
    }
    if (g && panel) { panel = null; choice = false; if (g.mode === 'aquarium') g.mode = 'play'; }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (room && room.aqua && g.mode === 'play' && inRoom()) { frame(g, dt); return; }
    // the knight took the fish and stepped back into the world: call him once
    if (pendingOut) {
      pendingOut = false;
      if (g.run && !g.run.pal && window.__summon && window.__summon.summon) {
        window.__summon.summon('finnegan', 1);
      } else {
        banner('FINNEGAN IS IN THE SUMMON PANEL', 'CALL HIM WHEN YOU HAVE ROOM', '#7fe8ff');
      }
    }
    // outside the room: the friend keeps up, if he was called
    if (owned() && g.mode === 'play' && (g.run && g.run.pal === 'finnegan') && !inRoom()) updateAlly(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (panel && g.mode === 'aquarium') drawPanel();
    if (g.mode !== 'play') return;
    if (inRoom()) return;
    if (owned() && g.run && g.run.pal === 'finnegan') {
      drawAlly(g);
      drawAllyBubbles(g);
    }
  };

  function drawAllyBubbles(g) {
    if (!ally || !bubbles.length) return;
    const x = Math.round(ally.x - g.cam.x);
    const y = Math.round(ally.y);
    for (const b of bubbles) {
      if (b.who !== 'fin' || b.t <= 0) continue;
      const w = Math.max(50, textWidth(b.text, 6) + 12);
      let bx = x + 8 - w / 2;
      bx = clamp2(bx, 6, W - w - 6);
      rect(bx, y - 24, w, 16, 'rgba(6,20,28,0.92)');
      rect(bx, y - 24, w, 1, '#7fe8ff');
      text(b.text, bx + w / 2, y - 19, 6, '#d8faff', 'center');
    }
  }

  // ---------------------------------------------------------------- the panel
  function wrap(str, max, size) {
    const words = String(str).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, size) : test.length * 5;
      if (width > max && line) { out.push(line); line = w; }
      else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  function drawPanel() {
    if (!panel) return;
    const PW = 520, PH = 172, PX = Math.round((W - PW) / 2), PY = 86;
    rect(0, 0, W, H, 'rgba(2,10,16,0.62)');
    rect(PX, PY, PW, PH, 'rgba(6,20,28,0.97)');
    rect(PX, PY, PW, 1, '#7fe8ff');
    rect(PX, PY + PH - 1, PW, 1, '#7fe8ff');
    rect(PX, PY, 1, PH, '#7fe8ff');
    rect(PX + PW - 1, PY, 1, PH, '#7fe8ff');
    text(panel.title, PX + 16, PY + 13, 9, '#7fe8ff');
    text('THE AQUARIUM', PX + PW - 16, PY + 15, 5, '#3f7f9f', 'right');
    const page = panel.pages[panel.page] || '';
    const lines = wrap(page, PW - 40, 8);
    for (let i = 0; i < lines.length && i < 6; i++) {
      text(lines[i], PX + 18, PY + 42 + i * 17, 8, '#dff6ff');
    }
    if (choice && panel.page === panel.pages.length - 1) {
      text('E / A  TAKE HIM ALONG', PX + 18, PY + PH - 26, 7, '#ffd76a');
      text('ESC / B  LEAVE HIM', PX + PW - 18, PY + PH - 26, 7, '#8fb8c8', 'right');
    } else {
      text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#3f7f9f', 'right');
      text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#6f9fb8');
    }
  }

  // ---------------------------------------------------------------- the hooks
  window.__aquarium = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return !!(room && room.aqua && inRoom()); },
    get owned() { return owned(); },
    get recruited() { return recruited(); },
    get room() {
      return room ? {
        met: !!room.met, took: !!room.took,
        plaques: PLAQUES.filter((p, i) => room['read' + i]).length
      } : null;
    },
    get fish() {
      return fish ? { x: fish.x, y: fish.y, met: fish.met, home: fish.home, dir: fish.dir } : null;
    },
    get ally() { return ally; },
    get present() { return !!(ally && GAME && GAME.run && GAME.run.pal === 'finnegan'); },
    get blessing() { return ally ? Math.max(0, ally.bless) : 0; },
    get panel() {
      return panel ? { title: panel.title, page: panel.page, pages: panel.pages.slice(), choice: choice } : null;
    },
    get promptText() { return GAME && GAME.player ? prompt(GAME) : ''; },
    get fishLines() { return FISH_LINES.slice(); },
    get quips() { return FIN_QUIPS.slice(); },
    get plaques() { return PLAQUES.map(p => p.title); },
    get bubbles() { return bubbles.map(b => ({ who: b.who, text: b.text })); },
    roll: roll,
    level: level,
    begin: begin,
    stop: stop,
    start: start,
    force: () => { force = true; return true; },
    prompt: prompt,
    interact: interact,
    inspect: id => inspect(GAME, id),
    next: () => pageNext(GAME),
    closePanel: () => closePanel(GAME),
    accept: () => accept(GAME),
    decline: () => decline(GAME),
    talk: () => (fish && fish.met ? askFish(GAME) : meetFish(GAME)),
    // the summon system calls these
    summon: () => summon(),
    dismiss: () => dismiss(),
    allow: () => allowsMe(),
    healAt: n => {
      if (!ally) return false;
      ally.bless = n === undefined ? 0 : n;
      return true;
    },
    // developer testing: the whole recruitment with no dialogue
    unlock: () => {
      if (GAME && GAME.run) GAME.run.finnegan = true;
      keep();
      try { window.__journal && window.__journal.record && window.__journal.record('finnegan'); } catch (e) { /* no journal */ }
      if (room && room.aqua) {
        room.took = true;
        pendingOut = true;
        if (fish) { fish.met = true; fish.home = false; }
      } else if (window.__summon && window.__summon.summon) {
        window.__summon.summon('finnegan', 1);
      }
      return true;
    },
    bless: () => {
      if (!GAME || !ally) return false;
      ally.bless = 0;
      return blessing(GAME);
    },
    drawBg: drawBg,
    drawFront: drawFront,
    frame: frame
  };
})();
