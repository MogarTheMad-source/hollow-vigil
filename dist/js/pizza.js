/* Hollow Vigil: Pizza Time.
   A rare side event. One run in a hundred, the vigil's route runs through a
   city at night and someone hands the knight a pizza box. Four large turtles
   wait at the far end of the street. The box must arrive in one piece.

   The event has its own little world: rooftops, fire escapes, gaps, moving and
   crumbling ledges, traffic, falling beams, steam vents and sewer grates. It
   borrows the real level object, so the knight walks, jumps and fights with his
   own body and his own weapon. Nothing here changes the campaign: the level we
   came from is put back exactly as it was when the knight leaves.

   Win and the turtles pay in weapons: one of four, one time only. Lose and the
   knight walks home with nothing. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof damagePlayer !== 'function') return;

  const CHANCE = 0.01;             // one run in a hundred
  const CITY_W = 3120;             // the length of the street
  const GROUND = 300;              // the street's floor
  const MAX_COND = 100;            // a fresh pizza
  const ACCEPT = 40;               // the turtles take it at this condition or above
  const HIT = 20;                  // a knock costs this much
  const HARD_HIT = 25;             // a fall or a beam costs this much
  const GRACE = 0.7;               // one knock per mistake, never per frame
  const TURTLE_X = 2900;           // where the four of them wait

  const OUT = 'hv-pizza-out-v1';

  const WEAPONS = [
    { key: 'leo', base: 'katana', name: "LEONARDO'S KATANA", short: "LEO'S KATANA", dmg: 26, spd: 1.25, reach: 1.05,
      uid: 900101, band: '#5aa9ff', line: 'FAST AND BALANCED' },
    { key: 'raph', base: 'sai', name: "RAPHAEL'S SAI", short: "RAPH'S SAI", dmg: 20, spd: 1.5, reach: 0.92,
      uid: 900102, band: '#ff5c5c', line: 'PAIRED AND QUICK' },
    { key: 'don', base: 'bo', name: "DONATELLO'S BO STAFF", short: "DON'S BO STAFF", dmg: 24, spd: 1.1, reach: 1.5,
      uid: 900103, band: '#b07aff', line: 'LONG REACH, WIDE SWEEP' },
    { key: 'mikey', base: 'nunchaku', name: "MICHELANGELO'S NUNCHAKU", short: "MIKEY'S NUNCHAKU", dmg: 22, spd: 1.35, reach: 1,
      uid: 900104, band: '#ffb03d', line: 'SPINNING AND FLUID' }
  ];

  const WIN_LINES = [
    ['MICHELANGELO', 'DUDE! THE PIZZA IS HERE!', '#ffb03d'],
    ['RAPHAEL', 'Took you long enough.', '#ff5c5c'],
    ['DONATELLO', 'Remarkable. It survived the entire delivery route.', '#b07aff'],
    ['LEONARDO', 'You have our gratitude, warrior.', '#5aa9ff'],
    ['KNIGHT', 'I crossed half a city for this. Someone better be tipping.', '#e8bd63'],
    ['MICHELANGELO', "Oh, we're tipping.", '#ffb03d']
  ];

  const LOSS_LINES = [
    ['MICHELANGELO', 'DUDE! WHAT HAPPENED TO THE PIZZA?!', '#ffb03d'],
    ['RAPHAEL', 'You had ONE job!', '#ff5c5c'],
    ['KNIGHT', 'I fought through an entire city for you.', '#e8bd63'],
    ['DONATELLO', 'Technically, the pizza is no longer structurally intact.', '#b07aff'],
    ['KNIGHT', "I'm never doing delivery work again.", '#e8bd63']
  ];

  const FLAT_LINES = [
    ['MICHELANGELO', 'DUDE! THERE IS NOTHING IN THIS BOX!', '#ffb03d'],
    ['RAPHAEL', 'You had ONE job!', '#ff5c5c'],
    ['KNIGHT', 'The street took it. Not me.', '#e8bd63'],
    ['DONATELLO', 'Technically, the pizza is no longer structurally intact.', '#b07aff'],
    ['KNIGHT', "I'm never doing delivery work again.", '#e8bd63']
  ];

  let inEvent = false;
  let phase = 'none';              // none | carry | meet | talk | choose | out
  let back = null;                 // the world we came from
  let city = null;                 // our level object while we are in it
  let cond = MAX_COND;
  let grace = 0;
  let wob = 0;
  let lost = 0;                    // metres of pizza lost, for the journal
  let lines = null;                // the scene being played
  let lineI = 0;
  let lineT = 0;
  let pickI = 0;
  let chosen = null;
  let notice = null;               // { text, t, color }
  let t = 0;
  let safe = { x: 0, y: 0 };
  let props = null;
  let reward = null;               // the item handed over this run
  let meets = 0;
  let inp = { left: false, right: false, take: false, num: [false, false, false, false], click: null };

  // ---------------------------------------------------------------- helpers
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.2, color: color || '#ffb03d' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function readOut() {
    const s = store();
    if (!s) return '';
    try { return s.getItem(OUT) || ''; } catch (e) { return ''; }
  }

  function writeOut(v) {
    const s = store();
    if (!s) return;
    try { s.setItem(OUT, v); } catch (e) { /* private mode */ }
  }

  function tier(c) {
    if (c <= 0) return { word: 'DESTROYED', color: '#ff5c5c' };
    if (c < ACCEPT) return { word: 'BADLY DAMAGED', color: '#ff8a3d' };
    if (c < 70) return { word: 'SLIGHTLY DAMAGED', color: '#ffd76a' };
    return { word: 'FRESH AND INTACT', color: '#9fe0bc' };
  }

  function run() { return GAME && GAME.run; }

  function owned(key) {
    const g = GAME;
    if (!g || !g.run || !g.run.inventory) return false;
    return g.run.inventory.some(it => it && it.turtle === key);
  }

  // ---------------------------------------------------------------- the city
  function cityLevel() {
    const def = {
      name: 'Sewer Line 7',
      sky: ['#2a1440', '#5b2a5e'],
      far: '#3a2050', mid: '#4a2a5c',
      stone: '#4b4b6b', stoneDark: '#2a2a42', top: '#8a8ab8',
      accent: '#ffb03d'
    };
    const grounds = [];
    const plats = [];
    const segs = [
      [0, 520], [580, 420], [1050, 380], [1480, 430], [1960, 700], [2760, 380]
    ];
    for (const s of segs) {
      const p = { x: s[0], y: GROUND, w: s[1], h: 74, g: true };
      grounds.push(p);
      plats.push(p);
    }
    // the four ledges of the fire escapes and the roofs
    const ledges = [
      [140, 244, 92], [248, 200, 84], [344, 158, 80],
      [620, 250, 96], [742, 214, 86],
      [1100, 246, 92], [1206, 208, 88], [1306, 166, 84],
      [1520, 252, 96], [1646, 214, 90], [1770, 176, 88],
      [2010, 246, 96], [2130, 208, 92], [2250, 170, 90],
      [2320, 150, 150], [2530, 150, 170]
    ];
    for (const l of ledges) plats.push({ x: l[0], y: l[1], w: l[2], h: 14, oneway: true });
    // a moving plank over the long gap, and a lift up the fire escape
    plats.push({ x: 2672, y: GROUND - 34, w: 62, h: 12, oneway: true, kind: 'mover', x0: 2672, y0: GROUND - 34, ax: 34, ay: 0, period: 2.8, ph: 0 });
    plats.push({ x: 1180, y: 132, w: 56, h: 12, oneway: true, kind: 'mover', x0: 1180, y0: 132, ax: 0, ay: 26, period: 3.4, ph: 1.2 });
    // two ledges that fall apart under a heavy knight
    plats.push({ x: 1444, y: 248, w: 54, h: 13, oneway: true, kind: 'crumble', crumble: { t: 0, gone: 0 } });
    plats.push({ x: 2560, y: 246, w: 54, h: 13, oneway: true, kind: 'crumble', crumble: { t: 0, gone: 0 } });
    // walls: the two ends
    plats.push({ x: -80, y: -400, w: 80, h: 900, wall: true });
    plats.push({ x: CITY_W, y: -400, w: 80, h: 900, wall: true });

    const deco = [];
    for (let x = 60; x < CITY_W; x += 180) {
      deco.push({ x: x, type: x % 360 === 60 ? 'arch' : 'pillar', h: 90 + (x % 70), w: 30 + (x % 22) });
    }
    return {
      index: GAME.levelIndex,
      def: def,
      width: CITY_W,
      arenaStart: CITY_W + 400,
      arenaW: 0,
      groundY: GROUND,
      plats: plats,
      grounds: grounds,
      deco: deco,
      spawn: { x: 60, y: GROUND - 30 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      chestSpots: [],
      enemySpawns: [],
      gate: { x: -9999, y: 0 },
      gateOpen: false,
      boss: null,
      city: true
    };
  }

  function makeProps(lv) {
    return {
      movers: (lv.plats || []).filter(pl => pl.kind === 'mover'),
      crumble: (lv.plats || []).filter(pl => pl.kind === 'crumble'),
      cars: [
        { x: 640, y: GROUND - 16, w: 46, h: 16, dir: 1, spd: 210, cool: 0.4, cx: 640, span: 300 },
        { x: 900, y: GROUND - 16, w: 40, h: 15, dir: -1, spd: 240, cool: 1.6, cx: 900, span: 320 }
      ],
      beams: [
        { x: 1600, y: 120, w: 14, h: 34, vy: 0, state: 'wait', t: 0 },
        { x: 1730, y: 120, w: 14, h: 34, vy: 0, state: 'wait', t: 0 },
        { x: 1860, y: 120, w: 14, h: 34, vy: 0, state: 'wait', t: 0 }
      ],
      vents: [
        { x: 700, y: GROUND, w: 22, h: 30, t: 0.2, period: 2.4 },
        { x: 2170, y: GROUND, w: 22, h: 30, t: 1.2, period: 2.4 }
      ],
      spikes: [
        { x: 1310, y: 160, w: 74, h: 6 },
        { x: 2256, y: 164, w: 78, h: 6 },
        { x: 2540, y: 144, w: 60, h: 6 }
      ],
      grates: [
        { x: 1466, y: GROUND, toX: 1990, t: 0 },
        { x: 2330, y: 150, toX: 2620, t: 0 }
      ],
      movers: [],
      crumble: []
    };
  }

  function cityFoes(lv) {
    const list = [];
    const spots = [[420, 'husk'], [860, 'husk'], [1150, 'bat'], [1560, 'husk'], [1700, 'husk'], [2280, 'bat'], [2650, 'husk']];
    for (const s of spots) {
      const e = createEnemy(s[1], s[0], s[1] === 'bat' ? GROUND - 90 : GROUND, GAME.levelIndex);
      e.gold = 0;
      list.push(e);
    }
    return list;
  }

  // ---------------------------------------------------------------- in and out
  function enterEvent(g, opts) {
    if (inEvent) return false;
    if (!g || !g.level || !g.player || !g.run) return false;
    if (window.__pizza && window.__pizza.disabled) return false;
    if (g.run.pizzaDone) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      hp: p.hp, mode: g.mode
    };
    city = cityLevel();
    props = makeProps(city);
    g.level = city;
    g.levelIndex = back.index;
    g.enemies = cityFoes(city);
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.x = city.spawn.x;
    p.y = city.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 4;
    g.mode = 'play';
    inEvent = true;
    phase = 'carry';
    cond = MAX_COND;
    grace = 0;
    wob = 0;
    lost = 0;
    lines = null;
    lineI = 0;
    lineT = 0;
    pickI = 0;
    chosen = null;
    meets = 0;
    safe = { x: p.x, y: p.y };
    if (g.run) g.run.pizzaSeen = true;
    banner('PIZZA TIME', 'DELIVER THE PIZZA. KEEP IT INTACT.', '#ffb03d');
    say('pickup');
    note('pizza-run');
    if (opts && opts.quiet) { /* a site test asks for no banner */ }
    return true;
  }

  function leaveEvent(g, kind) {
    if (!inEvent) return false;
    const s = back;
    inEvent = false;
    phase = 'none';
    back = null;
    city = null;
    props = null;
    lines = null;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = (s.enemies || []).filter(e => e && !e.dead);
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
        p.hp = Math.max(p.hp, s.hp || p.hp);
        p.safeX = p.x;
        p.safeY = p.y;
      }
      g.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
      g.mode = 'play';
    }
    if (kind === 'won') {
      banner('DELIVERY COMPLETE', 'THE TURTLES PAY IN STEEL', '#9fe0bc');
      say('level');
    } else if (kind === 'lost') {
      banner('DELIVERY FAILED', 'NO PIZZA  ·  NO TIP  ·  NO WEAPON', '#ff5c5c');
      say('die');
    }
    return true;
  }

  // ---------------------------------------------------------------- damage
  function knock(g, amount, why) {
    if (!inEvent || phase !== 'carry') return;
    if (grace > 0) return;
    grace = GRACE;
    cond = Math.max(0, cond - amount);
    wob = 1;
    lost += amount;
    const p = g.player;
    if (p) {
      try { floatText(g, p.x + p.w / 2, p.y - 26, why || 'THE BOX TAKES A HIT', '#ff9a5c', 7); } catch (e) { /* no text */ }
    }
    say('hit');
    if (p) g.shake = Math.max(g.shake, 4);
    if (cond <= 0) failNow(g, true);
  }

  function failNow(g, destroyed) {
    if (phase === 'talk' || phase === 'choose' || phase === 'out') return;
    phase = 'talk';
    lines = destroyed ? FLAT_LINES : LOSS_LINES;
    lineI = 0;
    lineT = 0;
    if (g.run) { g.run.pizzaFail = true; g.run.pizzaFailLevel = g.levelIndex; }
    writeOut('failed');
    note('pizza-lose');
    say('die');
  }

  function deliver(g) {
    if (phase !== 'carry') return;
    phase = 'talk';
    meets++;
    if (cond >= ACCEPT) {
      lines = WIN_LINES;
      if (g.run) g.run.pizzaWin = true;
      writeOut('won');
      note('pizza-win');
      say('level');
    } else {
      lines = LOSS_LINES;
      if (g.run) { g.run.pizzaFail = true; }
      writeOut('failed');
      note('pizza-lose');
      say('die');
    }
    lineI = 0;
    lineT = 0;
  }

  // ---------------------------------------------------------------- rewards
  function makeWeapon(w) {
    return {
      uid: w.uid, kind: 'weapon', rarity: 4, base: w.base, name: w.name,
      dmg: w.dmg, spd: w.spd, reach: w.reach, turtle: w.key, tint: w.band
    };
  }
  if (window.__itemDefs) {
    for (const w of WEAPONS) {
      (function (wp) {
        window.__itemDefs.register({
          id: 'turtle-' + wp.key, kind: 'weapon', name: wp.name, source: 'PIZZA DELIVERY',
          desc: wp.line + '. One of the four brothers gives it to you.',
          make: () => makeWeapon(wp)
        });
      })(w);
    }
  }

  function choose(i) {
    const g = GAME;
    if (phase !== 'choose' || !g || !g.run) return false;
    const w = WEAPONS[i];
    if (!w) return false;
    if (g.run.pizzaDone) return false;
    if (owned(w.key)) return false;
    const it = makeWeapon(w);
    g.run.inventory.push(it);
    g.run.pizzaDone = true;
    g.run.pizzaWeapon = w.key;
    reward = it;
    chosen = w.key;
    // it is his now: hand it over
    const cur = g.run.equipped && g.run.equipped.weapon;
    if (!cur || (cur.dmg || 0) <= it.dmg) g.run.equipped.weapon = it;
    try { refreshStats(); } catch (e) { /* older builds */ }
    note('pizza-tip');
    say('pickup');
    phase = 'out';
    drawNotice(g, 'YOU TAKE ' + w.name, '#9fe0bc');
    return true;
  }

  function cardRect(i) {
    const cw = 118, gap = 12;
    const total = WEAPONS.length * cw + (WEAPONS.length - 1) * gap;
    return { x: (W - total) / 2 + i * (cw + gap), y: 76, w: cw, h: 96 };
  }

  function takeRect() {
    return { x: W / 2 - 54, y: 182, w: 108, h: 18 };
  }

  function drawNotice(g, text, color) {
    notice = { text: text, t: 2.4, color: color || '#ffb03d' };
  }

  // ---------------------------------------------------------------- the step
  function box(g) {
    const p = g.player;
    return { x: p.x + 1, y: p.y + 2, w: p.w - 2, h: p.h - 2 };
  }

  function hits(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function stepEvent(g, dt) {
    t += dt;
    if (notice) { notice.t -= dt; if (notice.t <= 0) notice = null; }
    if (grace > 0) grace -= dt;
    if (wob > 0) wob = Math.max(0, wob - dt * 2.2);
    if (!inEvent || !g.player || !g.level || g.level !== city) return;
    const p = g.player;

    // the ground he last stood on, so a bad jump costs the pizza and not the run
    if (p.onGround) { safe.x = p.x; safe.y = p.y; }

    if (p.x > safe.x) { /* the street is a one way walk */ }

    // ---- moving planks carry the knight
    for (const m of props.movers) {
      const nx = Math.round(m.x0 + Math.sin(t / m.period * 6.283 + m.ph) * m.ax);
      const ny = Math.round(m.y0 + Math.sin(t / m.period * 6.283 + m.ph + 1.57) * m.ay);
      const dx = nx - m.x;
      const dy = ny - m.y;
      const riding = !p.dead && p.vy >= 0 && Math.abs((p.y + p.h) - m.y) <= 3 && p.x + p.w > m.x - 1 && p.x < m.x + m.w + 1;
      m.x = nx;
      m.y = ny;
      if (riding && (dx || dy)) { p.x += dx; p.y += dy; }
    }

    // ---- crumbling ledges
    for (const c of props.crumble) {
      const cr = c.crumble;
      if (cr.gone > 0) {
        cr.gone -= dt;
        if (cr.gone <= 0) { c.y = cr.home; c.crumbling = false; cr.t = 0; }
        continue;
      }
      const standing = p.onGround && Math.abs((p.y + p.h) - c.y) <= 3 && p.x + p.w > c.x && p.x < c.x + c.w;
      if (standing) {
        cr.t += dt;
        if (cr.t > 0.62) {
          cr.home = c.y;
          cr.gone = 2.4;
          c.y = -4000;
          cr.t = 0;
          say('hit');
          drawNotice(g, 'THE LEDGE GOES', '#ff9a5c');
        }
      } else {
        cr.t = Math.max(0, cr.t - dt * 0.7);
      }
    }

    // ---- cars
    for (const c of props.cars) {
      c.cool -= dt;
      if (c.cool > 0) continue;
      c.x += c.dir * c.spd * dt;
      if (c.x < c.cx - c.span) { c.x = c.cx - c.span; c.dir = 1; }
      if (c.x > c.cx + c.span) { c.x = c.cx + c.span; c.dir = -1; }
      if (hits(box(g), c)) knock(g, HIT, 'A CAR CLIPS THE BOX');
    }

    // ---- falling beams
    for (const b of props.beams) {
      if (b.state === 'wait') {
        if (Math.abs(p.x - b.x) < 90) { b.state = 'fall'; b.vy = 0; b.t = 0; }
      } else if (b.state === 'fall') {
        b.vy += 520 * dt;
        b.y += b.vy * dt;
        b.t += dt;
        if (hits(box(g), { x: b.x, y: b.y, w: b.w, h: b.h })) {
          knock(g, HARD_HIT, 'A BEAM LANDS ON THE BOX');
          b.state = 'down'; b.t = 0;
        } else if (b.y > GROUND - 10) { b.state = 'down'; b.t = 0; say('hit'); }
      } else if (b.state === 'down') {
        b.t += dt;
        if (b.t > 1.6) { b.state = 'wait'; b.y = 120; b.vy = 0; b.t = 0; }
      }
    }

    // ---- steam vents
    for (const v of props.vents) {
      v.t += dt;
      const on = Math.sin(v.t / v.period * 6.283) > 0.35;
      if (on && Math.abs(p.x + p.w / 2 - (v.x + v.w / 2)) < 18 && p.y + p.h > v.y - v.h) {
        knock(g, HIT, 'STEAM IN THE BOX');
      }
    }

    // ---- spikes
    for (const s of props.spikes) {
      if (hits(box(g), s)) knock(g, HIT, 'THE BOX MEETS STEEL');
    }

    // ---- sewer grates: a shortcut through the pipes
    for (const gr of props.grates) {
      const near = Math.abs(p.x + p.w / 2 - gr.x) < 20 && Math.abs(p.y + p.h - gr.y) < 26;
      gr.t -= dt;
      if (near && gr.t <= 0) {
        gr.t = 2.5;
        p.x = gr.toX;
        p.y = GROUND - 30;
        p.vx = 0;
        p.vy = 0;
        safe = { x: p.x, y: p.y };
        g.cam.x = clamp(p.x - W * 0.4, 0, CITY_W - W);
        drawNotice(g, 'DOWN THE SEWER  ·  UP THE OTHER SIDE', '#8fe8ff');
        say('pickup');
      }
    }

    // ---- the turtles
    if (phase === 'carry' && p.x > TURTLE_X - 70) deliver(g);

    // ---- the scene
    if (phase === 'talk') {
      lineT += dt;
      if (lineT > 1.9) {
        lineT = 0;
        lineI++;
        if (lineI >= lines.length) {
          lineI = lines.length - 1;
          if (cond >= ACCEPT) { phase = 'choose'; pickI = 0; say('swing'); }
          else { phase = 'out'; drawNotice(g, 'THE DELIVERY FAILS', '#ff5c5c'); }
        }
      }
    }

    // ---- the choice
    if (phase === 'choose') {
      const ready = g.run && !g.run.pizzaDone;
      if (ready) {
        if (inp.left) { pickI = (pickI + WEAPONS.length - 1) % WEAPONS.length; say('swing'); }
        else if (inp.right) { pickI = (pickI + 1) % WEAPONS.length; say('swing'); }
        if (inp.click) {
          for (let i = 0; i < WEAPONS.length; i++) {
            const r = cardRect(i);
            if (inp.click.x >= r.x && inp.click.x <= r.x + r.w && inp.click.y >= r.y && inp.click.y <= r.y + r.h) {
              pickI = i;
              say('swing');
            }
          }
          const tr = takeRect();
          if (inp.click.x >= tr.x && inp.click.x <= tr.x + tr.w && inp.click.y >= tr.y && inp.click.y <= tr.y + tr.h) {
            choose(pickI);
          }
        }
        if (phase === 'choose' && inp.take) {
          for (let i = 0; i < 4; i++) if (inp.num[i]) pickI = i;
          choose(pickI);
        }
        inp.take = false;
        inp.click = null;
      }
    }

    // ---- the way out
    if (phase === 'out' && (!lines || lineI >= lines.length - 1)) {
      lineT += dt;
      if (lineT > 2.2) leaveEvent(g, cond >= ACCEPT && chosen ? 'won' : 'lost');
    }
  }

  // ---------------------------------------------------------------- drawing
  function turtleArt(x, y, band, kind, bob) {
    const b = Math.round(bob);
    // legs
    rect(x + 3, y + 20 + b, 5, 6, '#2f6b34');
    rect(x + 12, y + 20 + b, 5, 6, '#2f6b34');
    // shell
    rect(x + 1, y + 7 + b, 18, 15, '#5a8a2c');
    rect(x + 3, y + 9 + b, 14, 11, '#7fbf46');
    rect(x + 6, y + 11 + b, 8, 7, '#5a8a2c');
    // arms
    rect(x - 2, y + 9 + b, 4, 9, '#3f8b40');
    rect(x + 19, y + 9 + b, 4, 9, '#3f8b40');
    // head
    rect(x + 4, y + b, 12, 9, '#4fa64a');
    rect(x + 5, y + 1 + b, 10, 3, band);
    rect(x + 3, y + 2 + b, 2, 5, band);
    rect(x + 15, y + 2 + b, 2, 5, band);
    rect(x + 7, y + 4 + b, 2, 2, '#ffffff');
    rect(x + 12, y + 4 + b, 2, 2, '#ffffff');
    // the weapon in his hands
    if (kind === 'leo') {
      rect(x + 21, y + 3 + b, 2, 18, '#d8e4f0');
      rect(x - 4, y - 6 + b, 2, 18, '#d8e4f0');
      rect(x + 20, y + 10 + b, 4, 2, '#8a94a8');
    } else if (kind === 'raph') {
      rect(x + 21, y + 6 + b, 2, 9, '#d8e4f0');
      rect(x + 19, y + 5 + b, 2, 2, '#d8e4f0');
      rect(x + 23, y + 5 + b, 2, 2, '#d8e4f0');
      rect(x - 3, y + 6 + b, 2, 9, '#d8e4f0');
    } else if (kind === 'don') {
      rect(x - 8, y - 2 + b, 2, 34, '#8a5c34');
      rect(x + 22, y - 2 + b, 2, 34, '#8a5c34');
      rect(x - 9, y - 3 + b, 4, 2, '#b07aff');
    } else {
      rect(x + 21, y + 4 + b, 2, 8, '#5a3a20');
      rect(x + 21, y + 14 + b, 2, 8, '#5a3a20');
      rect(x + 22, y + 11 + b, 1, 3, '#b8c2d4');
    }
  }

  function drawCity(g) {
    if (!inEvent || g.level !== city) return;
    const p = g.player;

    // cars
    for (const c of props.cars) {
      rect(c.x, c.y, c.w, c.h, '#c8433f');
      rect(c.x + 6, c.y - 5, c.w - 14, 6, '#e8e2d4');
      rect(c.x + 2, c.y + c.h - 3, 8, 3, '#20232c');
      rect(c.x + c.w - 10, c.y + c.h - 3, 8, 3, '#20232c');
      rect(c.x + (c.dir > 0 ? c.w - 4 : 1), c.y + 4, 3, 3, '#ffe6a8');
      // the warning stripes on the road
      for (let i = 0; i < c.span * 2; i += 26) {
        rect(c.cx - c.span + i, GROUND - 2, 13, 2, i % 52 === 0 ? '#ffb03d' : '#3a3a52');
      }
    }

    // beams
    for (const b of props.beams) {
      if (b.state === 'wait') {
        ctx.globalAlpha = 0.22 + Math.sin(t * 6) * 0.08;
        rect(b.x, 120, b.w, 34, '#ff5c5c');
        ctx.globalAlpha = 1;
        rect(b.x - 2, 112, b.w + 4, 6, '#6a6a88');
      } else {
        rect(b.x, b.y, b.w, b.h, '#8a8aa8');
        rect(b.x, b.y, b.w, 4, '#c8c8dc');
      }
    }

    // steam vents
    for (const v of props.vents) {
      const on = Math.sin(v.t / v.period * 6.283) > 0.35;
      rect(v.x, v.y - 4, v.w, 4, '#3a3a52');
      if (on) {
        ctx.globalAlpha = 0.35;
        for (let i = 0; i < 3; i++) {
          rect(v.x + 3 + i * 5, v.y - 12 - i * 7, 5, 8, '#cfd8e8');
        }
        ctx.globalAlpha = 0.18;
        rect(v.x - 4, v.y - 34, v.w + 8, 32, '#cfd8e8');
        ctx.globalAlpha = 1;
      }
    }

    // spikes
    for (const s of props.spikes) {
      for (let x = s.x; x < s.x + s.w; x += 8) {
        ctx.fillStyle = '#c8d0e0';
        ctx.beginPath();
        ctx.moveTo(x, s.y + s.h);
        ctx.lineTo(x + 4, s.y - 5);
        ctx.lineTo(x + 8, s.y + s.h);
        ctx.closePath();
        ctx.fill();
      }
    }

    // grates
    for (const gr of props.grates) {
      rect(gr.x - 11, gr.y - 6, 22, 6, '#2a2a3a');
      rect(gr.x - 9, gr.y - 5, 18, 4, '#4a4a62');
      for (let i = 0; i < 4; i++) rect(gr.x - 8 + i * 5, gr.y - 5, 1, 4, '#141420');
      ctx.globalAlpha = 0.3 + Math.sin(t * 3) * 0.1;
      rect(gr.x - 10, gr.y - 22, 20, 14, '#8fe8ff');
      ctx.globalAlpha = 1;
      text('SEWER', gr.x, gr.y - 26, 6, '#8fe8ff', 'center');
    }

    // signage
    text('PIZZA  ·  24 MIN OR FREE', 120, GROUND - 86, 7, '#ffb03d');
    text('LOWER EAST SEWER', 1100, 118, 7, '#ff8ab0');
    text('CONSTRUCTION ZONE', 1580, 96, 7, '#ff9a5c');

    // the four turtles
    if (p.x > TURTLE_X - 420) {
      const bob = Math.sin(t * 3) * 1.5;
      turtleArt(TURTLE_X, GROUND - 26, '#5aa9ff', 'leo', bob);
      turtleArt(TURTLE_X + 60, GROUND - 26, '#ff5c5c', 'raph', -bob);
      turtleArt(TURTLE_X + 120, GROUND - 26, '#b07aff', 'don', bob * 0.5);
      turtleArt(TURTLE_X + 180, GROUND - 26, '#ffb03d', 'mikey', -bob * 0.5);
    }
  }

  function pizzaBoxArt(x, y) {
    const hurt = cond < 70;
    const bad = cond < ACCEPT;
    rect(x - 8, y - 5, 16, 6, '#efe7d6');
    rect(x - 8, y - 5, 16, 1, '#fffaf0');
    rect(x - 6, y - 3, 12, 2, '#c8433f');
    rect(x - 7, y + 1, 14, 1, '#c2b6a2');
    if (hurt) {
      rect(x - 4, y - 4, 3, 1, '#b8a888');
      rect(x + 3, y + 1, 2, 1, '#b8a888');
    }
    if (bad) {
      ctx.globalAlpha = 0.9;
      rect(x - 9, y - 7, 18, 2, '#e8dcc4');       // the lid has come up
      rect(x - 4, y - 8, 3, 2, '#ffb03d');        // a topping on the move
      rect(x + 2, y - 7, 3, 1, '#c8433f');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- the scene art
  function drawScene(g) {
    if (!inEvent) return;
    const p = g.player;
    // the speech box
    if (phase === 'talk' && lines) {
      const l = lines[Math.min(lineI, lines.length - 1)];
      const bw = 420, bx = (W - bw) / 2, by = 104;
      rect(bx, by, bw, 46, 'rgba(8,10,16,0.88)');
      rect(bx, by, bw, 1, l[2]);
      rect(bx, by + 45, bw, 1, 'rgba(232,189,99,0.35)');
      text(l[0], bx + 10, by + 7, 7, l[2]);
      text(l[1], bx + 12, by + 21, 7, '#e8eadf');
      ctx.globalAlpha = 0.6;
      text('· · ·', bx + bw - 20, by + 34, 6, '#8b93a6');
      ctx.globalAlpha = 1;
    }
    // the tip
    if (phase === 'choose') {
      rect(0, 0, W, H, 'rgba(6,7,12,0.55)');
      text('CHOOSE YOUR TIP  ·  ONE ONLY', W / 2, 58, 11, '#ffb03d', 'center');
      for (let i = 0; i < WEAPONS.length; i++) {
        const w = WEAPONS[i];
        const rc = cardRect(i);
        const x = rc.x, y = rc.y, cw = rc.w;
        const on = i === pickI;
        rect(x, y, cw, 96, on ? 'rgba(38,30,16,0.95)' : 'rgba(14,16,24,0.9)');
        rect(x, y, cw, 2, on ? w.band : '#2a2f3c');
        rect(x, y + 94, cw, 2, on ? w.band : '#2a2f3c');
        text(w.short || w.name, x + cw / 2, y + 10, 6, on ? '#ffe6b0' : '#9aa3b4', 'center');
        // the weapon itself
        ctx.save();
        ctx.translate(x + cw / 2 - 16, y + 42);
        ctx.rotate(-0.5);
        if (window.hvWeaponVisual) window.hvWeaponVisual(w.base, { reach: 16, gem: w.band, accent: w.band });
        ctx.restore();
        text(w.line, x + cw / 2, y + 66, 5, '#8b93a6', 'center');
        text('DMG ' + w.dmg + '  ·  SPD ' + w.spd.toFixed(2), x + cw / 2, y + 80, 5, on ? '#ffd76a' : '#5f6a7c', 'center');
        if (owned(w.key)) text('OWNED', x + cw / 2, y + 88, 5, '#5f6a7c', 'center');
      }
      const tr = takeRect();
      rect(tr.x, tr.y, tr.w, tr.h, 'rgba(38,30,16,0.95)');
      rect(tr.x, tr.y, tr.w, 1, WEAPONS[pickI].band);
      rect(tr.x, tr.y + tr.h - 1, tr.w, 1, WEAPONS[pickI].band);
      text('TAKE IT  ·  E', tr.x + tr.w / 2, tr.y + 5, 7, '#ffe6b0', 'center');
      text('A / D  or  ← →  to look  ·  tap a card', W / 2, 206, 6, '#8b93a6', 'center');
    }
    void p;
  }

  function drawHud(g) {
    if (!inEvent || g.mode !== 'play') return;
    const tierNow = tier(cond);
    // the order
    if (phase !== 'choose') text('DELIVER THE PIZZA. KEEP IT INTACT.', W / 2, 46, 8, '#ffe6b0', 'center');
    // the box and its condition, under the flasks so nothing is covered
    const x = 10, y = 78;
    rect(x, y, 128, 26, 'rgba(9,11,17,0.62)');
    rect(x, y, 2, 26, tierNow.color);
    text('PIZZA', x + 8, y + 4, 6, '#c3cad8');
    text(tierNow.word, x + 8, y + 14, 6, tierNow.color);
    const bw = 76;
    rect(x + 8, y + 20, bw, 3, '#1a1d26');
    rect(x + 8, y + 20, Math.round(bw * (cond / MAX_COND)), 3, tierNow.color);
    if (notice) text(notice.text, W / 2, 62, 7, notice.color, 'center');
    // a small marker to the turtles
    if (phase === 'carry') {
      const far = Math.max(0, TURTLE_X - g.player.x);
      text('TURTLES  ' + Math.round(far) + 'm', W - 12, 46, 6, '#9aa3b4', 'right');
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    const here = inEvent && g.level === city;
    if (here) drawCity(g);
    baseDrawPlayer(g, p);
    // the box rides over the knight's shoulder, on top of everything he wears
    if (here && p && !p.dead) {
      pizzaBoxArt(Math.round(p.x + p.w / 2), Math.round(p.y - 7 + Math.sin(t * 8) * 0.6 - wob * 2));
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!inEvent || !g || !g.player) return;
    drawHud(g);
    drawScene(g);
  };

  // the input edge is cleared inside the frame that reads it, so take a copy first
  function grabInput() {
    inp = {
      left: !!(just.ArrowLeft || just.KeyA),
      right: !!(just.ArrowRight || just.KeyD),
      take: !!(just.KeyE || just.KeyJ || just['1'] || just['2'] || just['3'] || just['4'] ||
        (typeof K !== 'undefined' && K.confirm && K.confirm())),
      num: [!!just['1'], !!just['2'], !!just['3'], !!just['4']],
      click: (typeof mouse !== 'undefined' && mouse.justDown) ? { x: mouse.x, y: mouse.y } : null
    };
  }

  const baseUpdate = update;
  update = function (dt) {
    grabInput();
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.run) return;
    stepEvent(g, dt);
  };

  // a fall in the city costs the pizza, not the run: catch him first
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    baseUpdatePlayer(g, dt, who);
    if (who && who !== g.player) return;
    if (!inEvent || !g.level || g.level !== city) return;
    const p = who || g.player;
    if (!p) return;
    if (p.y > H + 90 || p.dead) {
      p.dead = false;
      p.hp = Math.max(1, p.hp);
      p.x = safe.x;
      p.y = safe.y;
      p.vx = 0;
      p.vy = 0;
      p.iframes = 1.2;
      knock(g, HARD_HIT, 'THE PIZZA TAKES THE FALL');
      try { say('hit'); } catch (e) { /* no audio */ }
    } else if (p.hp <= 0) {
      // nothing in this street may end the run
      p.dead = false;
      p.hp = 1;
    }
  };

  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || g.player;
    if (!inEvent || !g.level || g.level !== city) return baseDamagePlayer(g, dmg, srcX, target);
    const before = p ? p.hp : 0;
    const out = baseDamagePlayer(g, dmg, srcX, target);
    if (p && p.hp < before) {
      knock(g, HIT, 'THE BOX TAKES THE HIT');
      if (p.hp <= 0) { p.hp = 1; p.dead = false; }
    }
    return out;
  };

  // ---------------------------------------------------------------- the roll
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    inEvent = false;
    phase = 'none';
    back = null;
    city = null;
    props = null;
    lines = null;
    const wasEvent = GAME && GAME.level && GAME.level.city;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level || wasEvent) return;
    if (g.run.pizzaDone) return;
    // one roll per run, like the rainbow: it either waits on a later street or never comes
    if (g.run.pizza === undefined) {
      const out = readOut();
      if (out === 'failed' || out === 'won') { g.run.pizza = 'none'; return; }
      const hit = Math.random() < ngChance(CHANCE);
      g.run.pizza = hit ? 'pending' : 'none';
      if (hit) {
        const levels = Math.max(2, (typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13) - 2);
        g.run.pizzaLevel = 2 + Math.floor(Math.random() * levels);
      }
    }
    if (window.__pizza && window.__pizza.force) {
      window.__pizza.force = false;
      g.run.pizza = 'pending';
      g.run.pizzaLevel = i;
    }
    if (g.run.pizza === 'pending' && typeof g.run.pizzaLevel === 'number' && i >= g.run.pizzaLevel) {
      // only on a real campaign street: another event may own this level
      const real = typeof LEVELS !== 'undefined' && LEVELS.indexOf(g.level.def) >= 0;
      if (!real) return;
      g.run.pizza = 'met';
      enterEvent(g);
    }
  };

  // ---------------------------------------------------------------- export
  window.__pizza = {
    chance: CHANCE,
    accept: ACCEPT,
    force: false,
    disabled: false,
    weapons: WEAPONS.map(w => ({ key: w.key, base: w.base, name: w.name, dmg: w.dmg, spd: w.spd, reach: w.reach })),
    get active() { return inEvent; },
    get phase() { return phase; },
    get cond() { return cond; },
    get lost() { return lost; },
    get pick() { return pickI; },
    get choice() { return chosen; },
    get reward() { return reward; },
    get line() { return lines ? { who: lines[Math.min(lineI, lines.length - 1)][0], said: lines[Math.min(lineI, lines.length - 1)][1] } : null; },
    get city() { return city; },
    get turtles() { return { x: TURTLE_X, y: GROUND, count: 4, names: ['LEONARDO', 'RAPHAEL', 'DONATELLO', 'MICHELANGELO'] }; },
    get props() { return props; },
    get safe() { return { x: safe.x, y: safe.y }; },
    get done() { return !!(GAME && GAME.run && GAME.run.pizzaDone); },
    get failed() { return !!(GAME && GAME.run && GAME.run.pizzaFail); },
    get won() { return !!(GAME && GAME.run && GAME.run.pizzaWin); },
    start(opts) { return enterEvent(GAME, opts || { quiet: true }); },
    leave(kind) { return leaveEvent(GAME, kind || 'lost'); },
    knock(n) { knock(GAME, n === undefined ? HIT : n, 'TEST KNOCK'); },
    setPick(i) { pickI = ((i | 0) % WEAPONS.length + WEAPONS.length) % WEAPONS.length; },
    choose(i) { pickI = i; return choose(i); },
    deliver() { deliver(GAME); },
    fail() { failNow(GAME, false); },
    step(dt) { stepEvent(GAME, dt || 1 / 60); },
    reset() {
      inEvent = false; phase = 'none'; back = null; city = null; props = null;
      cond = MAX_COND; lines = null; lineI = 0; chosen = null; reward = null; notice = null;
    }
  };
})();
