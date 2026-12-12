/* Hollow Vigil: THE HAWAIIAN SHIRT JOB.
   A rare event, one run in a hundred. A man in a loud shirt asks for a small
   favour. Say yes and the knight steps out of the castle and into a compact
   top-down city: steal a car, survive the police, reach the portal.

   The city is its own mode and its own camera. It never changes a level, a
   boss, an enemy or a save slot. The only permanent things it leaves behind
   are the Uzi and, for a five-star exit, the bag. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function' || typeof clamp !== 'function') return;

  const CHANCE = 0.01;                 // exactly one run in a hundred
  const UZI_KEY = 'hv-hawaiian-uzi-v1';
  const BAG_KEY = 'hv-hawaiian-bag-v1';
  const OFFER = 'Hey, I need you to do a job for me.';
  const THANKS = 'Thanks, kid.';

  const CITY_W = 2300;
  const CITY_H = 1700;
  const VROADS = [
    { x: 140, h: 46 }, { x: 820, h: 34 }, { x: 1460, h: 32 }, { x: 2160, h: 50 }
  ];
  const HROADS = [
    { y: 150, h: 48 }, { y: 850, h: 36 }, { y: 1580, h: 48 }
  ];
  const BLOCKS = [
    { x: 186, y: 198, w: 600, h: 616 }, { x: 854, y: 198, w: 574, h: 616 },
    { x: 1492, y: 198, w: 618, h: 616 }, { x: 186, y: 886, w: 600, h: 646 },
    { x: 854, y: 886, w: 574, h: 646 }, { x: 1492, y: 886, w: 618, h: 646 }
  ];
  const NAMES = [
    'MOTEL', 'DINER', 'PAWN', 'LIQUOR', 'AUTO', 'HOTEL', 'GARAGE', 'ARCADE',
    'LAUNDRY', 'DELI', 'RADIO', 'PHARMACY', 'BOWL', 'TAX', 'CAFE', 'CINEMA',
    'BANK', 'CLUB', 'STORE', 'OFFICE', 'TATTOO', 'DONUT', 'HARDWARE', 'VIDEO',
    'BAKERY', 'SHOES', 'BOOKS', 'GIFTS', 'OPTICS', 'SALON', 'GROCERY', 'FISH',
    'PIZZA', 'JEWEL', 'TOOLS', 'MUSIC'
  ];
  const SHIRTS = ['#e86b6b', '#4fa8c8', '#e8c44f', '#7bc86b', '#c77bd8'];
  const CARS = ['#c84f4f', '#4f7bc8', '#d7b24f', '#5aa86b', '#b0b4bc', '#8a5a3a'];
  const PEDS = ['#d8a070', '#9a6a4a', '#e0c090', '#705040', '#c88a60'];

  let active = false;
  let city = null;
  let npc = null;                     // the offer, or the final thanks
  let offerOpen = false;
  let offerSel = 0;
  let finalBubbleT = 0;
  let offerPadL = false;
  let offerPadR = false;
  let back = null;
  let endT = 0;
  let endKind = '';
  let endBonus = false;

  function say(s) { try { sfx(s); } catch (e) { /* audio optional */ } }
  function note(s) {
    try { if (window.__evd && window.__evd.note) window.__evd.note('HAWAIIAN ' + s); } catch (e) { /* private */ }
  }
  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }
  function owned(key) {
    const s = store();
    if (!s) return false;
    try { return s.getItem(key) === '1'; } catch (e) { return false; }
  }
  function keep(key) {
    const s = store();
    if (!s) return false;
    try { s.setItem(key, '1'); return true; } catch (e) { return false; }
  }
  function padBtn(i) {
    const p = window.__pad;
    try { return !!(p && p.btn && p.btn(i)); } catch (e) { return false; }
  }
  function padConnected() {
    try { return !!(window.__pad && window.__pad.connected); } catch (e) { return false; }
  }
  function pollPad() {
    try { if (window.__pad && window.__pad.poll) window.__pad.poll(); } catch (e) { /* no pad */ }
  }
  function stickX() {
    try {
      const s = window.__pad && window.__pad.state;
      return s ? (Number(s.axisX) || 0) : 0;
    } catch (e) { return 0; }
  }
  function stickY() {
    try {
      const s = window.__pad && window.__pad.state;
      return s ? (Number(s.axisY) || 0) : 0;
    } catch (e) { return 0; }
  }
  function keyDown(code) {
    try { return !!(typeof keys !== 'undefined' && keys[code]); } catch (e) { return false; }
  }
  function keyTap(code) {
    try { return !!(typeof just !== 'undefined' && just[code]); } catch (e) { return false; }
  }
  function interactTap() {
    try { return (typeof K !== 'undefined' && K.interact) ? !!K.interact() : keyTap('KeyE'); } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- items
  function uziItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 9100),
      kind: 'weapon', rarity: 4, base: 'uzi', firearm: true,
      name: 'Uzi', dmg: 14, spd: 1.5, reach: 1.0, permanent: true,
      desc: 'Small, loud, and not at all concerned with the law.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'uzi', kind: 'weapon', name: 'Uzi', source: 'THE HAWAIIAN SHIRT JOB',
    desc: 'A small machine pistol. It came out of a very strange city.', make: uziItem
  });

  function bagItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 9101),
      kind: 'key', rarity: 4, base: 'whitepowder', n: 1, maxStack: 1,
      name: 'Bag of Fine White Powder', shortName: 'FINE WHITE POWDER', special: true, effect: 'none', v: 0, permanent: true,
      usable: false, consumed: false,
      desc: 'A silly souvenir. It does nothing at all.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'whitepowder', kind: 'key', name: 'Bag of Fine White Powder', shortName: 'FINE WHITE POWDER',
    source: 'THE HAWAIIAN SHIRT JOB', desc: 'A five-star souvenir. It does nothing at all.',
    maxStack: 1, usable: false, consumed: false,
    make: bagItem
  });

  function hasUzi(run) {
    return !!((run && run.inventory) || []).some(it => it && it.base === 'uzi');
  }
  function hasBag(run) {
    return !!((run && run.inventory) || []).some(it => it && it.base === 'whitepowder');
  }
  function ensureOwned() {
    const g = GAME;
    const run = g && g.run;
    if (!run || !run.inventory) return false;
    let gave = false;
    if (owned(UZI_KEY) && !hasUzi(run)) {
      run.inventory.push(uziItem());
      if (typeof refreshStats === 'function') refreshStats();
      gave = true;
    }
    if (owned(BAG_KEY) && !hasBag(run)) {
      run.inventory.push(bagItem());
      gave = true;
    }
    return gave;
  }

  function grantRewards(g, bonus) {
    const run = g && g.run;
    if (!run || !run.inventory) return false;
    let gave = false;
    let uzi = run.inventory.find(it => it && it.base === 'uzi') || null;
    if (!uzi) {
      uzi = uziItem();
      run.inventory.push(uzi);
      gave = true;
    }
    // a second escape never makes a second gun, but the prize is put in hand
    if (run.equipped.weapon !== uzi) {
      run.equipped.weapon = uzi;
      gave = true;
    }
    keep(UZI_KEY);
    if (bonus) {
      if (!hasBag(run)) {
        run.inventory.push(bagItem());
        keep(BAG_KEY);
        gave = true;
      }
    }
    if (typeof refreshStats === 'function') refreshStats();
    if (gave && window.__save && window.__save.save) {
      try { window.__save.save(); } catch (e) { /* save optional */ }
    }
    return gave;
  }

  // ---------------------------------------------------------------- the plan
  function rollPlan(i) {
    const g = GAME;
    if (!g || !g.run) return null;
    if (!g.run.hawaiianPlan) {
      const hit = Math.random() < CHANCE;          // the one and only roll
      const at = Math.min(12, Math.max(1, i + 1 + Math.floor(Math.random() * 3)));
      g.run.hawaiianPlan = { hit: hit, at: at, fired: false, done: false };
      note('ROLL ' + (hit ? 'HIT' : 'MISS'));
    }
    return g.run.hawaiianPlan;
  }

  function busy() {
    const list = [
      ['__ufo', 'active'], ['__pirates', 'active'], ['__past', 'active'],
      ['__rift', 'active'], ['__hunter', 'active'], ['__hell', 'active'],
      ['__dragon', 'active'], ['__valhalla', 'stage'], ['__secret', 'active'],
      ['__gb', 'active'], ['__bride', 'active'], ['__kraken', 'stage'],
      ['__pelican', 'stage'], ['__mimic', 'active'], ['__giant', 'stage'],
      ['__leprechaun', 'active'], ['__godzilla', 'active'], ['__wasteland', 'active'],
      ['__sea', 'active'], ['__west', 'active'], ['__heaven', 'active'],
      ['__poker', 'active'], ['__ghost', 'active'], ['__mirror', 'active'],
      ['__concert', 'active'], ['__fortune', 'active'], ['__disco', 'active'],
      ['__aquarium', 'active'], ['__devroom', 'active'], ['__fish', 'active']
    ];
    for (const pair of list) {
      const v = window[pair[0]];
      if (!v) continue;
      let val = null;
      try { val = v[pair[1]]; } catch (e) { continue; }
      if (typeof val === 'string') { if (val && val !== 'none' && val !== 'idle') return pair[0]; }
      else if (val) return pair[0];
    }
    return null;
  }

  function partySize(g) {
    if (!g) return 1;
    let n = 1;
    if (g.p2) n++;
    return n;
  }

  function spawnOffer(g) {
    if (!g || !g.level || !g.player || active || offerOpen) return false;
    if (g.mode !== 'play' || g.player.dead) return false;
    if (g.boss || g.fogActive || g.level.gateOpen) return false;
    if (partySize(g) > 1) return false;
    const p = g.player;
    const side = p.x > (g.level.width || W) * 0.5 ? -1 : 1;
    let nx = p.x + side * 124;
    const foot = p.y + p.h;
    // keep the man on the same solid walk as the knight, not over a pit
    const floor = (g.level.plats || []).filter(pl => !pl.oneway && !pl.wall &&
      foot >= pl.y - 5 && foot <= pl.y + 9 && p.x + p.w > pl.x && p.x < pl.x + pl.w)[0];
    if (floor) nx = clamp(nx, floor.x + 20, floor.x + floor.w - 20);
    npc = {
      x: nx, y: foot,
      side: -side, final: false, arrived: false
    };
    note('OFFER WAITING ON LEVEL ' + ((g.levelIndex | 0) + 1));
    return true;
  }

  function defer(g) {
    const plan = g && g.run && g.run.hawaiianPlan;
    if (!plan) return;
    plan.fired = false;
    plan.at = Math.min(12, (g.levelIndex | 0) + 1);
    if (plan.at <= (g.levelIndex | 0)) plan.done = true;
  }

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    npc = null;
    offerOpen = false;
    finalBubbleT = 0;
    active = false;
    city = null;
    endT = 0;
    const out = baseLoadLevel.apply(this, arguments);
    const g = GAME;
    if (!g || !g.run || !g.player || (i | 0) < 1) return out;
    const plan = rollPlan(i | 0);
    if (!plan || !plan.hit || plan.fired || plan.done || plan.at !== (i | 0)) return out;
    if (window.__hawaiian && window.__hawaiian.disabled) return out;
    const other = busy();
    if (other) {
      plan.at = Math.min(12, (i | 0) + 1);
      if (plan.at <= (i | 0)) plan.done = true;
      note('DEFERRED FOR ' + other);
      return out;
    }
    if (partySize(g) > 1) {
      plan.at = Math.min(12, (i | 0) + 1);
      if (plan.at <= (i | 0)) plan.done = true;
      note('DEFERRED FOR CO-OP');
      return out;
    }
    if (!spawnOffer(g)) {
      plan.fired = false;
      plan.at = Math.min(12, (i | 0) + 1);
      if (plan.at <= (i | 0)) plan.done = true;
      note('OFFER COULD NOT APPEAR HERE');
      return out;
    }
    plan.fired = true;
    return out;
  };

  // ---------------------------------------------------------------- offer
  function openOffer() {
    if (!npc || npc.final || active || offerOpen) return false;
    offerOpen = true;
    offerSel = 0;
    say('pickup');
    return true;
  }

  function decline() {
    if (!offerOpen) return false;
    offerOpen = false;
    orClose();
    if (npc && !npc.final) npc = null;
    const plan = GAME.run && GAME.run.hawaiianPlan;
    if (plan) plan.done = true;
    note('DECLINED');
    say('miss');
    return true;
  }

  function accept() {
    if (!offerOpen) return false;
    offerOpen = false;
    if (npc) npc = null;
    return enterCity(GAME);
  }

  function orClose() {
    try { endFrameInput(); } catch (e) { /* no input */ }
  }

  // ---------------------------------------------------------------- the city
  function nodeList() {
    const out = [];
    for (let r = 0; r < HROADS.length; r++) {
      for (let c = 0; c < VROADS.length; c++) {
        out.push({ x: VROADS[c].x, y: HROADS[r].y, r: r, c: c, id: r * VROADS.length + c });
      }
    }
    return out;
  }
  function neighbors(id) {
    const c = id % VROADS.length, r = Math.floor(id / VROADS.length);
    const out = [];
    if (c > 0) out.push(id - 1);
    if (c < VROADS.length - 1) out.push(id + 1);
    if (r > 0) out.push(id - VROADS.length);
    if (r < HROADS.length - 1) out.push(id + VROADS.length);
    return out;
  }
  function node(id) { return city.nodes[id]; }
  function nearestNode(x, y) {
    let best = 0, bd = Infinity;
    for (const n of city.nodes) {
      const d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
      if (d < bd) { bd = d; best = n.id; }
    }
    return best;
  }
  function nextNode(from, to) {
    if (from === to) return to;
    const prev = new Array(city.nodes.length).fill(-1);
    const seen = new Array(city.nodes.length).fill(false);
    const q = [from];
    seen[from] = true;
    while (q.length) {
      const at = q.shift();
      for (const n of neighbors(at)) {
        if (seen[n]) continue;
        seen[n] = true;
        prev[n] = at;
        if (n === to) {
          let step = n;
          while (prev[step] !== -1 && prev[step] !== from) step = prev[step];
          return step;
        }
        q.push(n);
      }
    }
    return from;
  }

  function building(x, y, w, h, color, name, signColor) {
    return { x: x, y: y, w: w, h: h, color: color, name: name, sign: signColor || '#f0d890' };
  }

  function makeCity() {
    const c = {
      width: CITY_W, height: CITY_H,
      nodes: nodeList(),
      buildings: [], roadsV: VROADS, roadsH: HROADS, blocks: BLOCKS,
      cars: [], traffic: [], peds: [], police: [], bullets: [],
      portal: { x: VROADS[3].x, y: HROADS[0].y, r: 34 },
      player: { x: 140, y: 1510, r: 6, hp: 100, maxHp: 100, onFoot: true, face: -Math.PI / 2 },
      car: null, stolen: false,
      wanted: 0, heatT: 0, promoteT: 0, unseenT: 0,
      t: 0, cam: { x: 0, y: 0 }, shake: 0,
      flash: 1, padY: false, toast: null, toastT: 0, crashT: 0,
      escapeArmed: false, engineT: 0, sirenT: 0, hornT: 3
    };
    const colors = ['#6e5a52', '#5a6470', '#7a5a4a', '#4f6060', '#6a5268', '#70664e'];
    let ni = 0;
    for (let b = 0; b < BLOCKS.length; b++) {
      const bl = BLOCKS[b];
      // split each large block into four readable buildings with alleys
      const gap = 12;
      const cols = 3, rows = 3;
      const bw = (bl.w - gap * (cols + 1)) / cols;
      const bh = (bl.h - gap * (rows + 1)) / rows;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const x = bl.x + gap + col * (bw + gap);
          const y = bl.y + gap + r * (bh + gap);
          const inset = ((b * 7 + r * 3 + col * 5) % 3) * 3;
          c.buildings.push(building(
            x + inset, y + inset, bw - inset, bh - inset,
            colors[(b + r * 2 + col) % colors.length],
            NAMES[ni++ % NAMES.length],
            (ni % 5 === 0) ? '#ff8fa8' : (ni % 3 === 0 ? '#7fd2ff' : '#f0d890')
          ));
        }
      }
    }
    // a car waiting at the start, and a few more around the blocks
    c.cars.push({ x: 102, y: 1434, angle: -Math.PI / 2, color: '#d7b24f', speed: 0, health: 150, maxHealth: 150, stolen: false });
    const parked = [
      [420, 1542, 0], [690, 1622, Math.PI], [805, 1110, -Math.PI / 2],
      [1110, 840, 0], [1440, 906, Math.PI / 2], [1470, 460, -Math.PI / 2],
      [1930, 820, Math.PI], [2140, 1010, -Math.PI / 2], [1760, 1600, Math.PI]
    ];
    for (let i = 0; i < parked.length; i++) {
      c.cars.push({
        x: parked[i][0], y: parked[i][1], angle: parked[i][2],
        color: CARS[i % CARS.length], speed: 0, health: 150, maxHealth: 150, stolen: false
      });
    }
    // traffic owns the road graph, so every car stays on a street
    for (let i = 0; i < 11; i++) {
      const id = (i * 5 + 3) % c.nodes.length;
      const n = c.nodes[id];
      const t = {
        x: n.x + (i % 3 - 1) * 10, y: n.y + (i % 2 ? 12 : -12),
        angle: 0, color: CARS[(i + 2) % CARS.length], speed: 62 + (i % 4) * 8,
        node: id, next: neighbors(id)[i % neighbors(id).length], car: true
      };
      c.traffic.push(t);
    }
    // pedestrians walk the block edges
    for (let i = 0; i < 26; i++) c.peds.push(makePed(i));
    c.cam.x = clamp(c.player.x - W / 2, 0, CITY_W - W);
    c.cam.y = clamp(c.player.y - H / 2, 0, CITY_H - H);
    return c;
  }

  function sidePoint(block, side, u) {
    const b = BLOCKS[block];
    u = clamp(u, 0, 1);
    if (side === 0) return { x: b.x + 10 + u * (b.w - 20), y: b.y + 8 };
    if (side === 1) return { x: b.x + b.w - 8, y: b.y + 10 + u * (b.h - 20) };
    if (side === 2) return { x: b.x + 10 + (1 - u) * (b.w - 20), y: b.y + b.h - 8 };
    return { x: b.x + 8, y: b.y + 10 + (1 - u) * (b.h - 20) };
  }

  function nextPedTarget(p) {
    p.u += 0.12 + (p.speed % 7) * 0.006;
    if (p.u > 1) { p.u = 0; p.side = (p.side + 1) % 4; }
    const t = sidePoint(p.block, p.side, p.u);
    p.tx = t.x;
    p.ty = t.y;
  }

  function makePed(i) {
    const block = i % BLOCKS.length;
    const side = i % 4;
    const u = 0.12 + ((i * 17) % 70) / 100;
    const at = sidePoint(block, side, u);
    const p = {
      x: at.x, y: at.y, color: PEDS[i % PEDS.length], shirt: SHIRTS[(i + 2) % SHIRTS.length],
      tx: at.x, ty: at.y, speed: 20 + (i % 4) * 4, flee: 0,
      block: block, side: side, u: u
    };
    nextPedTarget(p);
    return p;
  }

  function enterCity(g) {
    if (active || !g || !g.level || !g.player) return false;
    if (window.__hawaiian && window.__hawaiian.disabled) return false;
    back = {
      mode: g.mode, level: g.level, index: g.levelIndex, cam: g.cam.x,
      x: g.player.x, y: g.player.y, face: g.player.face, iframes: g.player.iframes
    };
    city = makeCity();
    active = true;
    endT = 0;
    endKind = '';
    endBonus = false;
    g.mode = 'hawaiian';
    g.banner = null;
    g.player.vx = 0;
    g.player.vy = 0;
    try { endFrameInput(); } catch (e) { /* no input */ }
    note('CITY OPEN · ' + CITY_W + 'x' + CITY_H + ' · ' + city.cars.length + ' CARS · ' + city.peds.length + ' PEOPLE');
    return true;
  }

  function circleBlocked(x, y, r) {
    if (!city) return true;
    if (x < r || y < r || x > CITY_W - r || y > CITY_H - r) return true;
    for (const b of city.buildings) {
      const cx = clamp(x, b.x, b.x + b.w);
      const cy = clamp(y, b.y, b.y + b.h);
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  function moveBody(o, dx, dy, r) {
    if (!circleBlocked(o.x + dx, o.y, r)) o.x += dx;
    else return false;
    if (!circleBlocked(o.x, o.y + dy, r)) o.y += dy;
    else return false;
    return true;
  }

  function addHeat(n) {
    if (!city) return;
    city.wanted = clamp(city.wanted + (n | 0), 0, 5);
    city.unseenT = 0;
    spawnPolice();
  }

  function spawnPolice() {
    if (!city || city.wanted <= 0) return;
    while (city.police.length < city.wanted) {
      let best = -1, bd = -1;
      for (let k = 0; k < city.nodes.length; k++) {
        const n = city.nodes[k];
        const d = Math.abs(n.x - city.player.x) + Math.abs(n.y - city.player.y);
        if (d > bd) { bd = d; best = k; }
      }
      const n = city.nodes[best];
      city.police.push({
        x: n.x + (city.police.length % 2 ? 22 : -22), y: n.y,
        angle: 0, speed: 150 + city.wanted * 13,
        node: best, target: best, shootT: 1.4, ramT: 0
      });
    }
    while (city.police.length > city.wanted) city.police.pop();
  }

  function enterCar() {
    if (!city || city.car) return false;
    const p = city.player;
    let best = null, bd = 34;
    for (const c of city.cars) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return false;
    city.car = best;
    p.onFoot = false;
    p.x = best.x;
    p.y = best.y;
    if (!best.stolen) {
      best.stolen = true;
      city.stolen = true;
      city.escapeArmed = true;
      city.wanted = Math.max(2, city.wanted);
      spawnPolice();
      city.toast = 'STOLEN CAR · GET TO THE PORTAL';
      city.toastT = 2.6;
      say('pickup');
    } else {
      city.toast = 'BACK IN THE CAR';
      city.toastT = 1.4;
    }
    return true;
  }

  function exitCar() {
    if (!city || !city.car) return false;
    const c = city.car;
    const side = c.x + Math.cos(c.angle + Math.PI / 2) * 24;
    const sideY = c.y + Math.sin(c.angle + Math.PI / 2) * 24;
    const other = c.x + Math.cos(c.angle - Math.PI / 2) * 24;
    const otherY = c.y + Math.sin(c.angle - Math.PI / 2) * 24;
    if (!circleBlocked(side, sideY, 6)) { city.player.x = side; city.player.y = sideY; }
    else if (!circleBlocked(other, otherY, 6)) { city.player.x = other; city.player.y = otherY; }
    else { city.player.x = c.x; city.player.y = c.y; }
    city.player.onFoot = true;
    city.car = null;
    return true;
  }

  function carCrash(c) {
    const impact = Math.abs(c.speed);
    c.speed = impact > 35 ? -impact * 0.14 : 0;
    city.shake = Math.max(city.shake, Math.min(7, impact * 0.04));
    if (impact > 105 && city.crashT <= 0) {
      city.crashT = 0.6;
      city.player.hp -= 3;
      city.car.health -= 4;
      say('hurt');
      if (city.player.hp <= 0) failCity('THE CAR WAS THE LAST OF YOU');
      if (city.car.health <= 0) hurtCar(0);
    }
  }

  function driveCar(dt, car) {
    const kUp = (typeof K !== 'undefined' && K.up) ? !!K.up() : (keyDown('KeyW') || keyDown('ArrowUp'));
    const kDown = (typeof K !== 'undefined' && K.down) ? !!K.down() : (keyDown('KeyS') || keyDown('ArrowDown'));
    const throttle = (kUp || padBtn(7)) ? 1 : 0;
    const brake = (kDown || padBtn(6)) ? 1 : 0;
    const hand = (keyDown('Space') || padBtn(1)) ? 1 : 0;
    let steer = 0;
    try { steer = (K.moveX && K.moveX()) || 0; } catch (e) { steer = 0; }
    if (!steer) steer = stickX();
    if (throttle) car.speed += 205 * dt;
    if (brake) car.speed -= (car.speed > 0 ? 270 : 155) * dt;
    if (!throttle && !brake) car.speed *= Math.max(0, 1 - 1.05 * dt);
    if (hand) car.speed *= Math.max(0, 1 - 3.6 * dt);
    car.speed = clamp(car.speed, -78, 238);
    const grip = clamp(Math.abs(car.speed) / 120, 0.18, 1);
    car.angle += steer * (1.35 + 0.70 * grip) * dt * (car.speed < 0 ? -1 : 1);
    const step = car.speed * dt;
    const nx = car.x + Math.cos(car.angle) * step;
    const ny = car.y + Math.sin(car.angle) * step;
    const frontX = nx + Math.cos(car.angle) * 13;
    const frontY = ny + Math.sin(car.angle) * 13;
    if (circleBlocked(nx, ny, 13) || circleBlocked(frontX, frontY, 8)) {
      carCrash(car);
    } else {
      car.x = nx;
      car.y = ny;
    }
    car.x = clamp(car.x, 14, CITY_W - 14);
    car.y = clamp(car.y, 14, CITY_H - 14);
    city.player.x = car.x;
    city.player.y = car.y;
    // the engine note is a short pulse, not a loop
    city.engineT -= dt;
    if (car.speed > 20 && city.engineT <= 0) {
      city.engineT = 0.34;
      say('engine');
    }
    // a hit on a walker is loud and costly
    for (const ped of city.peds) {
      if (Math.hypot(ped.x - car.x, ped.y - car.y) < 15 && Math.abs(car.speed) > 25) {
        hitPed(ped);
        break;
      }
    }
  }

  function hitPed(ped) {
    if (!city) return;
    const at = city.peds.indexOf(ped);
    if (at >= 0) city.peds.splice(at, 1);
    city.peds.push(makePed(at < 0 ? 0 : at + 9));
    addHeat(1);
    city.toast = 'A WITNESS CALLS IT IN';
    city.toastT = 2;
    city.shake = 8;
    say('hurt');
  }

  function onFoot(dt) {
    const p = city.player;
    let x = 0, y = 0;
    // the same movement helpers the walking knight uses, so a remapped
    // left or right key keeps working here too
    try {
      if (typeof K !== 'undefined' && K.left) {
        if (K.left()) x -= 1;
        if (K.right && K.right()) x += 1;
        if (K.up && K.up()) y -= 1;
        if (K.down && K.down()) y += 1;
      } else {
        if (keyDown('KeyA') || keyDown('ArrowLeft')) x -= 1;
        if (keyDown('KeyD') || keyDown('ArrowRight')) x += 1;
        if (keyDown('KeyW') || keyDown('ArrowUp')) y -= 1;
        if (keyDown('KeyS') || keyDown('ArrowDown')) y += 1;
      }
    } catch (e) { /* no input */ }
    const ax = stickX(), ay = stickY();
    if (Math.abs(ax) > Math.abs(x)) x = ax;
    if (Math.abs(ay) > Math.abs(y)) y = ay;
    const m = Math.hypot(x, y);
    if (m > 0.08) {
      x /= m; y /= m;
      p.face = Math.atan2(y, x);
      const s = 104 * dt;
      if (circleBlocked(p.x + x * s, p.y + y * s, p.r)) {
        // let each axis slide, so a doorway never traps the walker
        if (!circleBlocked(p.x + x * s, p.y, p.r)) p.x += x * s;
        if (!circleBlocked(p.x, p.y + y * s, p.r)) p.y += y * s;
      } else { p.x += x * s; p.y += y * s; }
    }
    p.x = clamp(p.x, 8, CITY_W - 8);
    p.y = clamp(p.y, 8, CITY_H - 8);
    // a walker near the portal has still not stolen a car
    if (!city.stolen && Math.hypot(p.x - city.portal.x, p.y - city.portal.y) < 55 && city.toastT <= 0) {
      city.toast = 'STEAL A CAR FIRST';
      city.toastT = 1.8;
    }
  }

  function updateTraffic(dt) {
    for (const t of city.traffic) {
      let target = city.nodes[t.next];
      const dx = target.x - t.x, dy = target.y - t.y;
      const d = Math.hypot(dx, dy);
      if (d < 9) {
        t.node = t.next;
        const ns = neighbors(t.node);
        let pickNext = ns[(t.node + city.traffic.length) % ns.length];
        if (pickNext === t.prev) pickNext = ns[(ns.indexOf(pickNext) + 1) % ns.length] || pickNext;
        t.prev = t.node;
        t.next = pickNext;
        target = city.nodes[t.next];
      }
      const tx = target.x - t.x, ty = target.y - t.y;
      const dist = Math.hypot(tx, ty) || 1;
      t.angle = Math.atan2(ty, tx);
      let speed = t.speed;
      const close = city.car && Math.hypot(city.car.x - t.x, city.car.y - t.y) < 48;
      if (close) speed = 0;
      for (const o of city.traffic) {
        if (o === t) continue;
        if (Math.hypot(o.x - t.x, o.y - t.y) < 32) speed = Math.min(speed, 8);
      }
      t.x += Math.cos(t.angle) * speed * dt;
      t.y += Math.sin(t.angle) * speed * dt;
      if (city.car && Math.hypot(city.car.x - t.x, city.car.y - t.y) < 22) {
        city.shake = Math.max(city.shake, 3);
        t.x -= Math.cos(t.angle) * 4;
        t.y -= Math.sin(t.angle) * 4;
        if (city.car.speed > 80) city.car.speed *= 0.7;
      }
    }
  }

  function updatePeds(dt) {
    for (const p of city.peds) {
      if (p.flee > 0) p.flee -= dt;
      let tx = p.tx, ty = p.ty;
      if (city.car && Math.hypot(city.car.x - p.x, city.car.y - p.y) < 74) {
        tx = p.x + (p.x - city.car.x);
        ty = p.y + (p.y - city.car.y);
        p.flee = 0.9;
      }
      const dx = tx - p.x, dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) {
        if (p.flee > 0) {
          p.tx = sidePoint(p.block, p.side, p.u).x;
          p.ty = sidePoint(p.block, p.side, p.u).y;
        } else {
          nextPedTarget(p);
        }
      } else {
        const s = (p.flee > 0 ? 76 : p.speed) * dt;
        p.x += dx / d * s;
        p.y += dy / d * s;
      }
      // keep walkers out of walls and cars out of them
      if (circleBlocked(p.x, p.y, 4)) {
        p.x = p.tx; p.y = p.ty;
        p.tx = clamp(p.x + 50, 16, CITY_W - 16);
        p.ty = clamp(p.y + 50, 16, CITY_H - 16);
      }
    }
  }

  function updatePolice(dt) {
    if (!city) return;
    const p = city.player;
    let near = Infinity;
    for (const cop of city.police) {
      const d = Math.hypot(cop.x - p.x, cop.y - p.y);
      near = Math.min(near, d);
      cop.shootT -= dt;
      cop.ramT = Math.max(0, cop.ramT - dt);
      if (d < 26 && !city.car && cop.ramT <= 0) {
        cop.ramT = 1.3;
        hurtPlayer(9);
      }
      if (d < 24 && city.car && cop.ramT <= 0) {
        cop.ramT = 1.2;
        hurtCar(11);
        city.car.speed *= 0.72;
        cop.speed *= -0.2;
      }
      if (city.wanted >= 3 && d < 240 && cop.shootT <= 0) {
        cop.shootT = 1.15 + Math.random() * 0.5;
        const a = Math.atan2(p.y - cop.y, p.x - cop.x);
        city.bullets.push({
          x: cop.x + Math.cos(a) * 12, y: cop.y + Math.sin(a) * 12,
          vx: Math.cos(a) * 285, vy: Math.sin(a) * 285, life: 1.1
        });
        say('shot');
      }
      // follow the street graph, not a straight line through the blocks
      if (d > 180 || !city.car) {
        if (cop.node === undefined || cop.node < 0) cop.node = nearestNode(cop.x, cop.y);
        if (cop.target === undefined || cop.target === cop.node ||
            Math.hypot(cop.x - city.nodes[cop.target].x, cop.y - city.nodes[cop.target].y) < 12) {
          cop.node = nearestNode(cop.x, cop.y);
          cop.target = nextNode(cop.node, nearestNode(p.x, p.y));
        }
        const target = city.nodes[cop.target];
        const dx = target.x - cop.x, dy = target.y - cop.y;
        const dd = Math.hypot(dx, dy) || 1;
        cop.angle = Math.atan2(dy, dx);
        const sp = 148 + city.wanted * 18;
        const nx = cop.x + Math.cos(cop.angle) * sp * dt;
        const ny = cop.y + Math.sin(cop.angle) * sp * dt;
        if (!circleBlocked(nx, ny, 11)) { cop.x = nx; cop.y = ny; }
      } else {
        const dx = p.x - cop.x, dy = p.y - cop.y;
        const dd = Math.hypot(dx, dy) || 1;
        cop.angle = Math.atan2(dy, dx);
        const sp = 152 + city.wanted * 18;
        const nx = cop.x + Math.cos(cop.angle) * sp * dt;
        const ny = cop.y + Math.sin(cop.angle) * sp * dt;
        if (!circleBlocked(nx, ny, 11)) { cop.x = nx; cop.y = ny; }
      }
    }
    if (near > 430) city.unseenT += dt;
    else city.unseenT = Math.max(0, city.unseenT - dt * 1.4);
    const loseAt = 9 + city.wanted * 1.6;
    if (city.wanted > 1 && city.unseenT > loseAt) {
      city.wanted--;
      city.unseenT = 0;
      city.police.pop();
      city.toast = 'THEY LOST THE TRAIL';
      city.toastT = 1.8;
    }
    city.promoteT += dt;
    if (city.wanted > 0 && city.wanted < 5 && city.promoteT > 8.5) {
      city.promoteT = 0;
      addHeat(1);
      city.toast = 'THE CITY CALLS IT IN';
      city.toastT = 2;
      say('siren');
    }
    while (city.police.length < city.wanted) spawnPolice();
    while (city.police.length > city.wanted) city.police.pop();
  }

  function hurtCar(n) {
    if (!city || !city.car) return;
    city.car.health -= n;
    city.player.hp -= n * 0.25;
    city.shake = Math.max(city.shake, 6);
    if (city.car.health <= 0) {
      city.toast = 'THE CAR IS DONE';
      city.toastT = 2;
      city.car = null;
      city.player.onFoot = true;
      city.player.hp -= 12;
      city.shake = 13;
      say('bossdie');
    }
    if (city.player.hp <= 0) failCity('THE NIGHT WINS');
  }

  function hurtPlayer(n) {
    if (!city || city.player.hp <= 0) return;
    city.player.hp -= n;
    city.shake = Math.max(city.shake, 5);
    if (city.player.hp <= 0) failCity('THE NIGHT WINS');
  }

  function updateBullets(dt) {
    for (const b of city.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (Math.hypot(b.x - city.player.x, b.y - city.player.y) < 11) {
        b.life = 0;
        hurtPlayer(7);
        say('hurt');
      }
      if (circleBlocked(b.x, b.y, 1)) b.life = 0;
    }
    city.bullets = city.bullets.filter(b => b.life > 0);
  }

  function checkPortal() {
    if (!city || !city.stolen || endT > 0) return;
    const d = Math.hypot(city.player.x - city.portal.x, city.player.y - city.portal.y);
    if (d < city.portal.r) completeCity();
  }

  function completeCity() {
    if (!city || endT > 0) return false;
    if (!city.stolen) return false;
    endKind = 'won';
    endBonus = city.wanted === 5;
    city.portal.locked = false;
    grantRewards(GAME, endBonus);
    endT = 2.8;
    city.escapeArmed = false;
    city.police = [];
    say('level');
    note('ESCAPED · wanted ' + city.wanted + ' · bonus ' + endBonus);
    return true;
  }

  function failCity(reason) {
    if (!city || endT > 0) return false;
    endKind = 'failed';
    endBonus = false;
    endT = 2.4;
    city.failure = reason || 'THE JOB IS OFF';
    city.police = [];
    say('die');
    note('FAILED · ' + (reason || ''));
    return true;
  }

  function leaveToVigil(ok) {
    const g = GAME;
    if (!active || !back) return false;
    const b = back;
    const finish = ok ? { x: city ? city.player.x : 0, y: city ? city.player.y : 0 } : null;
    active = false;
    city = null;
    endT = 0;
    endKind = '';
    offerOpen = false;
    g.mode = 'play';
    g.level = b.level;
    g.levelIndex = b.index;
    g.player.x = b.x;
    g.player.y = b.y;
    g.player.vx = 0;
    g.player.vy = 0;
    g.player.face = b.face;
    g.player.dead = false;
    g.player.iframes = Math.max(1.2, b.iframes || 0);
    g.player.safeX = b.x;
    g.player.safeY = b.y;
    g.cam.x = b.cam;
    g.shake = 0;
    back = null;
    try { endFrameInput(); } catch (e) { /* no input */ }
    if (ok) {
      finalBubbleT = 0;
      npc = { x: g.player.x + (g.player.face > 0 ? 62 : -62), y: g.player.y + g.player.h, final: true, arrived: true };
      note('RETURNED WITH REWARD · final NPC waiting');
    } else {
      npc = null;
      note('RETURNED EMPTY');
    }
    return true;
  }

  // ---------------------------------------------------------------- update
  function updateOffer() {
    const pl = padBtn(14), pr = padBtn(15);
    const left = keyTap('KeyA') || keyTap('ArrowLeft') || (pl && !offerPadL);
    const right = keyTap('KeyD') || keyTap('ArrowRight') || (pr && !offerPadR);
    offerPadL = pl;
    offerPadR = pr;
    if (left || right) {
      offerSel = offerSel ? 0 : 1;
      say('swing');
    }
    let click = null;
    try {
      if (mouse.justDown && mouse.y > 214 && mouse.y < 242) {
        if (mouse.x > 140 && mouse.x < 300) click = 0;
        if (mouse.x > 340 && mouse.x < 500) click = 1;
      }
    } catch (e) { /* no mouse */ }
    if (click !== null) offerSel = click;
    const yes = offerSel === 0;
    const confirm = keyTap('Enter') || keyTap('Space') || keyTap('KeyE') ||
      (window.__pad && window.__pad.btn && window.__pad.btn(0));
    if ((confirm || click !== null) && (click === null || click === offerSel)) {
      if (yes) accept(); else decline();
    }
    orClose();
  }

  function updateCity(dt) {
    const g = GAME;
    if (!city) { active = false; if (g.mode === 'hawaiian') g.mode = 'play'; return; }
    g.time += dt;
    if (endT > 0) {
      endT -= dt;
      city.t += dt;
      if (endT <= 0) leaveToVigil(endKind === 'won');
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    city.t += dt;
    city.flash = Math.max(0, city.flash - dt * 2.1);
    city.shake = Math.max(0, city.shake - dt * 24);
    city.crashT = Math.max(0, city.crashT - dt);
    if (city.toastT > 0) city.toastT -= dt;
    if (city.sirenT > 0) city.sirenT -= dt;
    if (city.sirenT <= 0 && city.wanted > 0) {
      city.sirenT = 2.3;
      say('siren');
    }
    if (city.hornT > 0) city.hornT -= dt;
    if (city.hornT <= 0) {
      city.hornT = 7 + Math.random() * 6;
      if (city.traffic.length) say('horn');
    }
    pollPad();
    const yNow = padBtn(3);
    if (interactTap() || (yNow && !city.padY)) {
      if (city.car) { exitCar(); say('swing'); }
      else if (enterCar()) { /* the toast says what changed */ }
    }
    city.padY = yNow;
    if (city.car) driveCar(dt, city.car);
    else onFoot(dt);
    updateTraffic(dt);
    updatePeds(dt);
    updatePolice(dt);
    updateBullets(dt);
    checkPortal();
    // camera follows the body, eased so a crash does not snap the view
    const tx = clamp(city.player.x - W / 2, 0, Math.max(0, CITY_W - W));
    const ty = clamp(city.player.y - H / 2, 0, Math.max(0, CITY_H - H));
    city.cam.x += (tx - city.cam.x) * Math.min(1, dt * 8);
    city.cam.y += (ty - city.cam.y) * Math.min(1, dt * 8);
    try { endFrameInput(); } catch (e) { /* no input */ }
  }

  function updateNpc(dt) {
    if (!npc || active || offerOpen) return;
    if (npc.final) {
      if (finalBubbleT > 0) finalBubbleT -= dt;
      if (GAME && GAME.player && interactTap() &&
          Math.hypot(npc.x - GAME.player.x, npc.y - (GAME.player.y + GAME.player.h)) < 58) {
        finalBubbleT = 3.4;
        say('pickup');
        note('FINAL LINE');
        try { endFrameInput(); } catch (e) { /* no input */ }
      }
      return;
    }
    const g = GAME;
    if (!g || !g.player || g.mode !== 'play') return;
    const p = g.player;
    npc.y = p.y + p.h;
    const d = npc.x - p.x;
    if (Math.abs(d) > 68) npc.x -= Math.sign(d) * 35 * dt;
    if (Math.abs(d) < 70) npc.arrived = true;
    if (interactTap() && Math.abs(d) < 66 && !p.dead) {
      openOffer();
      try { endFrameInput(); } catch (e) { /* no input */ }
    }
  }

  // ---------------------------------------------------------------- draw: city
  function drawRoad() {
    rect(0, 0, CITY_W, CITY_H, '#181b20');
    // the pavement between the buildings
    for (const b of city.blocks) {
      rect(b.x, b.y, b.w, b.h, '#6b6862');
      rect(b.x, b.y, b.w, 3, '#a19a8c');
      rect(b.x, b.y + b.h - 3, b.w, 3, '#4a4844');
      rect(b.x, b.y, 3, b.h, '#8e887d');
      rect(b.x + b.w - 3, b.y, 3, b.h, '#4a4844');
    }
    // wide and narrow streets
    for (const r of city.roadsV) rect(r.x - r.h, 0, r.h * 2, CITY_H, '#2b3037');
    for (const r of city.roadsH) rect(0, r.y - r.h, CITY_W, r.h * 2, '#2b3037');
    // curbs
    for (const r of city.roadsV) {
      rect(r.x - r.h - 2, 0, 2, CITY_H, '#b3aa98');
      rect(r.x + r.h, 0, 2, CITY_H, '#b3aa98');
    }
    for (const r of city.roadsH) {
      rect(0, r.y - r.h - 2, CITY_W, 2, '#b3aa98');
      rect(0, r.y + r.h, CITY_W, 2, '#b3aa98');
    }
    // centre dashes, cut away at every junction
    ctx.globalAlpha = 0.62;
    for (const r of city.roadsV) {
      for (let y = 12; y < CITY_H; y += 34) {
        let junction = false;
        for (const h of city.roadsH) if (Math.abs(y - h.y) < h.h + 20) junction = true;
        if (!junction) rect(r.x - 1, y, 2, 16, '#d8c88c');
      }
    }
    for (const h of city.roadsH) {
      for (let x = 12; x < CITY_W; x += 34) {
        let junction = false;
        for (const r of city.roadsV) if (Math.abs(x - r.x) < r.h + 20) junction = true;
        if (!junction) rect(x, h.y - 1, 16, 2, '#d8c88c');
      }
    }
    ctx.globalAlpha = 1;
    // crossings at each junction
    for (const r of city.roadsV) {
      for (const h of city.roadsH) {
        for (let k = -2; k <= 2; k++) {
          rect(r.x + k * 11 - 3, h.y - h.h - 13, 6, 9, '#d6d0bf');
          rect(r.x + k * 11 - 3, h.y + h.h + 4, 6, 9, '#d6d0bf');
          rect(r.x - r.h - 13, h.y + k * 11 - 3, 9, 6, '#d6d0bf');
          rect(r.x + r.h + 4, h.y + k * 11 - 3, 9, 6, '#d6d0bf');
        }
      }
    }
  }

  function drawBuildings() {
    for (const b of city.buildings) {
      if (b.x + b.w < city.cam.x - 40 || b.x > city.cam.x + W + 40 ||
          b.y + b.h < city.cam.y - 40 || b.y > city.cam.y + H + 40) continue;
      rect(b.x + 5, b.y + 6, b.w, b.h, 'rgba(4,5,8,0.32)');
      rect(b.x, b.y, b.w, b.h, '#353a42');
      rect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, b.color);
      rect(b.x + 9, b.y + 9, b.w - 18, b.h - 18, 'rgba(0,0,0,0.14)');
      // roof seams and a fire escape
      for (let y = b.y + 24; y < b.y + b.h - 16; y += 30) rect(b.x + 9, y, b.w - 18, 1, 'rgba(255,255,255,0.06)');
      for (let x = b.x + 26; x < b.x + b.w - 18; x += 38) rect(x, b.y + 9, 1, b.h - 18, 'rgba(0,0,0,0.10)');
      rect(b.x + b.w - 30, b.y + 12, 3, b.h - 24, '#474c55');
      for (let y = b.y + 26; y < b.y + b.h - 14; y += 26) rect(b.x + b.w - 36, y, 13, 3, '#6d737d');
      // windows on the street side
      const cols = Math.max(2, Math.floor((b.w - 28) / 29));
      for (let i = 0; i < cols; i++) {
        const wx = b.x + 18 + i * 28;
        for (let wy = b.y + 20; wy < b.y + b.h - 30; wy += 30) {
          const lit = ((i * 7 + wy * 3 + b.x) % 9) < 3;
          rect(wx, wy, 10, 11, lit ? '#e8c46a' : '#28323c');
          rect(wx + 1, wy + 1, 8, 2, lit ? '#fff2b0' : '#3d4a56');
        }
      }
      // the sign is the landmark: readable from the street
      const sw = Math.min(b.w - 20, Math.max(38, b.name.length * 7 + 10));
      rect(b.x + 10, b.y + b.h - 21, sw, 14, '#171a20');
      rect(b.x + 10, b.y + b.h - 21, sw, 1, b.sign);
      text(b.name, b.x + 14, b.y + b.h - 18, 7, b.sign);
    }
  }

  function drawPortal() {
    const p = city.portal;
    const pulse = 0.5 + 0.5 * Math.sin(city.t * 4);
    ctx.globalAlpha = 0.15 + pulse * 0.12;
    ctx.fillStyle = '#8fe8c8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 43 + pulse * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#bfffea';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 23 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#4fa8c8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    rect(p.x - 3, p.y - 27, 6, 6, '#e8fff8');
    rect(p.x - 7, p.y + 22, 14, 2, '#e8fff8');
    text(city.stolen ? 'ESCAPE' : 'ESCAPE?', p.x, p.y + 42, 7, '#bfffea', 'center');
  }

  function drawCarShape(c, police) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle || 0);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-15, -10, 33, 20);
    ctx.fillStyle = police ? '#e8e8e8' : c.color;
    ctx.fillRect(-16, -9, 32, 18);
    ctx.fillStyle = police ? '#202838' : 'rgba(255,255,255,0.15)';
    ctx.fillRect(-14, -7, 28, 4);
    ctx.fillStyle = '#202838';
    ctx.fillRect(1, -7, 8, 14);
    ctx.fillStyle = '#9fd8ff';
    ctx.fillRect(10, -6, 3, 12);
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(15, -8, 2, 3);
    ctx.fillRect(15, 5, 2, 3);
    if (police) {
      const on = Math.floor(city.t * 8) % 2;
      ctx.fillStyle = on ? '#ff5555' : '#3a6cff';
      ctx.fillRect(-4, -4, 9, 8);
      ctx.fillStyle = on ? '#3a6cff' : '#ff5555';
      ctx.fillRect(-4, -4, 4, 8);
    }
    ctx.restore();
  }

  function drawPed(p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    rect(x - 2, y - 6, 5, 5, '#d8b090');
    rect(x - 3, y - 1, 7, 6, p.shirt);
    rect(x - 2, y + 5, 2, 4, '#28303a');
    rect(x + 1, y + 5, 2, 4, '#28303a');
  }

  function drawWalker(p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    rect(x - 3, y - 7, 6, 5, '#d8b090');
    rect(x - 4, y - 2, 8, 8, '#d8a040');
    rect(x - 4, y - 1, 8, 2, '#4fa8c8');
    rect(x - 3, y + 6, 2, 5, '#38404e');
    rect(x + 1, y + 6, 2, 5, '#38404e');
    // a small direction mark
    rect(x + Math.cos(p.face) * 6 - 1, y - 3 + Math.sin(p.face) * 4, 2, 2, '#ffe6a8');
  }

  function drawCity() {
    const sx = city.shake > 0 ? (Math.random() - 0.5) * city.shake : 0;
    const sy = city.shake > 0 ? (Math.random() - 0.5) * city.shake : 0;
    ctx.save();
    ctx.translate(-Math.round(city.cam.x + sx), -Math.round(city.cam.y + sy));
    drawRoad();
    drawBuildings();
    drawPortal();
    const drawList = [];
    for (const t of city.traffic) drawList.push({ y: t.y, kind: 'car', v: t });
    for (const c of city.cars) drawList.push({ y: c.y, kind: 'car', v: c });
    for (const p of city.peds) drawList.push({ y: p.y, kind: 'ped', v: p });
    for (const c of city.police) drawList.push({ y: c.y, kind: 'police', v: c });
    if (city.car) drawList.push({ y: city.car.y, kind: 'car', v: city.car });
    else drawList.push({ y: city.player.y, kind: 'walker', v: city.player });
    drawList.sort((a, b) => a.y - b.y);
    for (const d of drawList) {
      if (d.kind === 'car') drawCarShape(d.v, false);
      else if (d.kind === 'police') drawCarShape(d.v, true);
      else if (d.kind === 'ped') drawPed(d.v);
      else drawWalker(d.v);
    }
    for (const b of city.bullets) { rect(b.x - 1, b.y - 1, 2, 2, '#ffe28a'); }
    ctx.restore();
    // scanline and night tint, kept light so the streets stay readable
    ctx.fillStyle = 'rgba(8,10,16,0.10)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    if (city.flash > 0) {
      ctx.globalAlpha = Math.min(0.7, city.flash);
      rect(0, 0, W, H, '#fff6d8');
      ctx.globalAlpha = 1;
    }
    drawCityHud();
    if (endT > 0) drawEnd();
  }

  function wantedStars() {
    const n = city ? city.wanted : 0;
    for (let i = 0; i < 5; i++) {
      star(40 + i * 17, 44, 6, i < n ? '#ffd76a' : 'rgba(255,255,255,0.16)');
    }
  }
  function star(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? r * 0.44 : r;
      if (!i) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawMinimap() {
    const x = W - 112, y = 8, w = 104, h = 74;
    rect(x - 2, y - 2, w + 4, h + 4, 'rgba(4,6,10,0.85)');
    rect(x, y, w, h, '#20252c');
    const sx = w / CITY_W, sy = h / CITY_H;
    for (const r of city.roadsV) rect(x + (r.x - r.h) * sx, y, r.h * 2 * sx, h, '#4b515a');
    for (const r of city.roadsH) rect(x, y + (r.y - r.h) * sy, w, r.h * 2 * sy, '#4b515a');
    rect(x + city.portal.x * sx - 2, y + city.portal.y * sy - 2, 4, 4, '#8fe8c8');
    rect(x + city.player.x * sx - 1, y + city.player.y * sy - 1, 3, 3, '#fff2c8');
    for (const c of city.police) rect(x + c.x * sx - 1, y + c.y * sy - 1, 2, 2, '#ff6a6a');
    text('MAP', x + 4, y + h - 11, 6, '#8b93a6');
  }

  function drawCityHud() {
    rect(0, 0, W, 34, 'rgba(5,7,11,0.76)');
    rect(0, 34, W, 1, '#3a4250');
    text('THE HAWAIIAN SHIRT JOB', 8, 6, 8, '#e8bd63');
    text('WANTED', 8, 22, 6, '#ff9a8a');
    wantedStars();
    // the objective and the distance, with a compass chevron
    const d = Math.round(Math.hypot(city.player.x - city.portal.x, city.player.y - city.portal.y) / 10);
    const obj = city.stolen ? 'ESCAPE PORTAL' : 'STEAL A CAR';
    text(obj + '  ' + d + 'm', W / 2, 8, 8, '#fff2c8', 'center');
    const a = Math.atan2(city.portal.y - city.player.y, city.portal.x - city.player.x);
    const ax = W / 2 + Math.cos(a) * 94, ay = 21 + Math.sin(a) * 8;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = '#8fe8c8';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
    ctx.restore();
    drawMinimap();
    // lower band: health, car, and a control reminder
    rect(0, H - 40, W, 40, 'rgba(5,7,11,0.82)');
    rect(0, H - 41, W, 1, '#3a4250');
    text('YOU', 9, H - 31, 6, '#c3cad8');
    bar(36, H - 31, 92, 7, city.player.hp, city.player.maxHp, '#c23a3a', '#2a1116');
    if (city.car) {
      text('CAR', 9, H - 20, 6, '#c3cad8');
      bar(36, H - 20, 92, 7, city.car.health, city.car.maxHealth, '#c8a03a', '#2a2211');
      text(Math.round(Math.abs(city.car.speed) * 0.45) + ' MPH', 136, H - 30, 7, '#ffd76a');
    } else {
      text('ON FOOT', 9, H - 20, 7, '#ffd76a');
    }
    const pad = padConnected();
    const guide = pad ? 'RT GO  LT BRAKE  STICK STEER  B DRIFT  Y CAR' : 'WASD DRIVE  SPACE BRAKE  E CAR';
    text(guide, W / 2, H - 28, 7, '#8b93a6', 'center');
    text(city.stolen ? '5 STARS AT THE PORTAL = BONUS' : 'A CAR IS WAITING NEAR YOU', W / 2, H - 16, 6, '#5f6879', 'center');
    if (city.toastT > 0 && city.toast) {
      const tw = Math.max(120, textWidth(city.toast, 8) + 20);
      rect(W / 2 - tw / 2, 46, tw, 18, 'rgba(6,8,12,0.9)');
      text(city.toast, W / 2, 51, 8, '#ffe0a0', 'center');
    }
  }

  function drawEnd() {
    rect(0, 0, W, H, 'rgba(4,6,10,0.72)');
    panel(116, 100, 408, 156);
    if (endKind === 'won') {
      text('THE JOB IS DONE', W / 2, 118, 16, '#e8bd63', 'center');
      text('UZI  ·  PERMANENT WEAPON', W / 2, 148, 9, '#8fe8c8', 'center');
      text(endBonus ? 'BAG OF FINE WHITE POWDER  ·  FIVE-STAR BONUS' : 'NO BONUS  ·  THE STARS WERE NOT ALL THERE',
        W / 2, 168, 7, endBonus ? '#ffd76a' : '#8b93a6', 'center');
      text('RETURNING TO HOLLOW VIGIL', W / 2, 206, 7, '#9aa3b2', 'center');
    } else {
      text('THE JOB IS OFF', W / 2, 118, 16, '#ff8a7a', 'center');
      text('NO REWARDS.', W / 2, 150, 10, '#c3cad8', 'center');
      text(city && city.failure ? city.failure : 'THE CITY KEEPS WHAT IT TAKES', W / 2, 172, 7, '#8b93a6', 'center');
      text('RETURNING TO HOLLOW VIGIL', W / 2, 206, 7, '#9aa3b2', 'center');
    }
  }

  // ---------------------------------------------------------------- draw: offer and NPC
  function drawNpc(g) {
    if (!npc || active) return;
    const sx = Math.round(npc.x - (g.cam ? g.cam.x : 0));
    const sy = Math.round(npc.y);
    if (sx < -40 || sx > W + 40) return;
    // the man: tan skin, bright shirt, dark shorts, complete calm
    rect(sx - 5, sy - 31, 11, 11, '#d8a06a');
    rect(sx - 6, sy - 26, 3, 2, '#3a2a20'); rect(sx + 4, sy - 26, 3, 2, '#3a2a20');
    rect(sx - 7, sy - 20, 15, 16, '#4fa8c8');
    rect(sx - 6, sy - 18, 4, 5, '#e86b6b'); rect(sx + 3, sy - 14, 4, 4, '#ffd75a');
    rect(sx - 4, sy - 17, 2, 2, '#fff2b0'); rect(sx + 4, sy - 9, 2, 2, '#fff2b0');
    rect(sx - 6, sy - 4, 5, 6, '#303846'); rect(sx + 1, sy - 4, 5, 6, '#303846');
    rect(sx - 8, sy + 2, 6, 2, '#222833'); rect(sx + 2, sy + 2, 6, 2, '#222833');
    rect(sx - 8, sy - 20, 2, 10, '#d8a06a'); rect(sx + 7, sy - 20, 2, 10, '#d8a06a');
    if (npc.final) {
      if (finalBubbleT > 0) {
        // the last word sits in its own panel, clear of the world's small quips
        const bw = 190;
        rect(W / 2 - bw / 2, 174, bw, 40, 'rgba(5,7,11,0.96)');
        rect(W / 2 - bw / 2, 174, bw, 1, '#e8bd63');
        rect(W / 2 - bw / 2, 213, bw, 1, '#3b4350');
        text(THANKS, W / 2, 188, 12, '#fff2c8', 'center');
      } else {
        text('[E] TALK', sx, sy - 52, 7, '#e8bd63', 'center');
      }
    } else if (!npc.arrived) {
      text('...', sx, sy - 52, 8, '#e8bd63', 'center');
    } else if (!offerOpen) {
      text('[E] TALK', sx, sy - 52, 7, '#e8bd63', 'center');
    }
  }

  function drawOffer() {
    rect(0, 0, W, H, 'rgba(4,6,10,0.66)');
    panel(84, 102, 472, 162);
    text('A MAN IN A HAWAIIAN SHIRT', W / 2, 118, 8, '#8fe8c8', 'center');
    text('"' + OFFER + '"', W / 2, 143, 11, '#fff2c8', 'center');
    text('He looks like this is an ordinary Tuesday.', W / 2, 167, 7, '#8b93a6', 'center');
    const yes = offerSel === 0;
    rect(140, 214, 160, 28, yes ? 'rgba(127,210,160,0.35)' : 'rgba(255,255,255,0.05)');
    rect(140, 214, 160, 2, yes ? '#8fe8c8' : '#3b4350');
    text('YES', 220, 222, 10, yes ? '#dfffe8' : '#9aa3b2', 'center');
    rect(340, 214, 160, 28, !yes ? 'rgba(232,93,93,0.30)' : 'rgba(255,255,255,0.05)');
    rect(340, 214, 160, 2, !yes ? '#ff8a7a' : '#3b4350');
    text('NO', 420, 222, 10, !yes ? '#ffe0dc' : '#9aa3b2', 'center');
    text('LEFT / RIGHT · ENTER', W / 2, 250, 6, '#5f6879', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (active) { updateCity(dt); return; }
    if (offerOpen) { updateOffer(dt); return; }
    if (npc && !npc.final && g && g.mode === 'play' && interactTap() &&
        Math.abs(npc.x - (g.player ? g.player.x : 0)) < 66) {
      openOffer();
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (npc && npc.final && g && g.mode === 'play' && g.player && interactTap() &&
        Math.hypot(npc.x - g.player.x, npc.y - (g.player.y + g.player.h)) < 72) {
      finalBubbleT = 3.4;
      say('pickup');
      note('FINAL LINE');
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    baseUpdate(dt);
    try { updateNpc(dt); } catch (e) { /* art and talk never stop the game */ }
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if (active && city) { drawCity(); return; }
    baseRender();
    if (g && g.level) {
      try { drawNpc(g); } catch (e) { /* art optional */ }
      if (offerOpen) drawOffer();
    }
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    baseStartNewGame.apply(this, arguments);
    ensureOwned();
  };

  // ---------------------------------------------------------------- API
  window.__hawaiian = {
    disabled: false,
    get chance() { return CHANCE; },
    get active() { return active; },
    get stage() { return active ? (endT > 0 ? endKind : 'city') : (offerOpen ? 'offer' : (npc ? (npc.final ? 'thanks' : 'waiting') : 'idle')); },
    get plan() { return GAME.run && GAME.run.hawaiianPlan; },
    get npc() { return npc ? { x: npc.x, y: npc.y, final: !!npc.final, arrived: !!npc.arrived } : null; },
    get offer() { return offerOpen; },
    get offerLine() { return OFFER; },
    get finalLine() { return THANKS; },
    get bubble() { return finalBubbleT > 0; },
    get wanted() { return city ? city.wanted : 0; },
    get stolen() { return !!(city && city.stolen); },
    get inCar() { return !!(city && city.car); },
    get city() {
      if (!city) return null;
      return {
        width: CITY_W, height: CITY_H,
        roads: VROADS.length + HROADS.length,
        blocks: BLOCKS.length,
        buildings: city.buildings.length,
        cars: city.cars.length, traffic: city.traffic.length,
        peds: city.peds.length, police: city.police.length,
        portal: { x: city.portal.x, y: city.portal.y },
        player: { x: city.player.x, y: city.player.y },
        hp: city.player.hp, carHp: city.car ? city.car.health : 0,
        speed: city.car ? city.car.speed : 0,
        time: city.t
      };
    },
    get car() { return city && city.car ? { x: city.car.x, y: city.car.y, angle: city.car.angle, speed: city.car.speed, health: city.car.health } : null; },
    spawn: function () { return spawnOffer(GAME); },
    openOffer: openOffer,
    accept: accept,
    decline: decline,
    enter: function () { return enterCity(GAME); },
    enterCar: enterCar,
    exitCar: exitCar,
    setWanted: function (n) { if (city) { city.wanted = clamp(n | 0, 0, 5); spawnPolice(); } return city ? city.wanted : 0; },
    hurt: function (n) { hurtPlayer(n | 0); return city ? city.player.hp : 0; },
    reachPortal: completeCity,
    fail: failCity,
    leave: function (ok) { return leaveToVigil(!!ok); },
    teleport: function (x, y) {
      if (!city) return false;
      city.player.x = clamp(Number(x) || 0, 8, CITY_W - 8);
      city.player.y = clamp(Number(y) || 0, 8, CITY_H - 8);
      if (city.car) { city.car.x = city.player.x; city.car.y = city.player.y; }
      return true;
    },
    giveRewards: function (bonus) { return grantRewards(GAME, !!bonus); },
    owns: function (id) { return !!(GAME.run && GAME.run.inventory.some(it => it && it.base === id)); },
    ensureOwned: ensureOwned
  };
})();
