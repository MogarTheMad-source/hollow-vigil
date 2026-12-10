/* Hollow Vigil: the GAME BOY.
   One chest in a hundred holds a small handheld. Equip it from the pack and
   the knight is pulled into a top-down world of tall grass, a village, a cave
   and a gang of thieves. Weaken a wild creature, throw an orb, and keep it.
   Beat the Cinder Grunt and the creatures can be called out in Hollow Vigil
   itself: in levels, boss fights and every random event.

   This file is the whole handheld game. It never touches the platformer level
   you came from: it only pauses it, so no save or fight is lost. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;
  if (typeof openChest !== 'function' || typeof equipItem !== 'function') return;

  const CHANCE = 0.01;              // one chest in a hundred, unchanged
  const STORE = 'hv-gb-mons-v1';    // the permanent collection
  const T = 32;                     // tile size
  const SPEED = 104;

  // ---------------------------------------------------------------- colour
  const C = {
    grass: '#7cc45e', grass2: '#6cb250', grass3: '#9ad97a', tuft: '#4f8f3f',
    tall: '#4f9a44', tall2: '#6bbd52', tall3: '#3f7f38',
    path: '#e3d3a2', path2: '#cdbd8a', path3: '#b7a674',
    water: '#4f9fd6', water2: '#8fd4f2',
    tree: '#2f6f3a', tree2: '#3f8c49', trunk: '#7a5230',
    wall: '#d8c9a8', wall2: '#b9a583', roof: '#b04a3a', roof2: '#8a3428',
    door: '#7a5230', door2: '#a8763f',
    rock: '#7d8494', rock2: '#5a6170', rock3: '#3f4552',
    cave: '#6a7182', cave2: '#4a5160', cave3: '#333846',
    ink: '#20242c', cream: '#f6f1d8', cream2: '#e8e0c0',
    paper: '#fbf6e2', panel: '#141a16'
  };

  // ---------------------------------------------------------------- moves
  const MOVES = {
    tackle: { name: 'TACKLE', power: 8, type: 'normal' },
    ember: { name: 'EMBER', power: 13, type: 'fire' },
    spark: { name: 'SPARK', power: 12, type: 'electric' },
    vine: { name: 'VINE LASH', power: 12, type: 'grass' },
    bubble: { name: 'BUBBLE', power: 12, type: 'water' },
    rocktoss: { name: 'ROCK TOSS', power: 15, type: 'stone' },
    gust: { name: 'GUST', power: 11, type: 'flying' },
    shade: { name: 'SHADE', power: 12, type: 'dark', drain: 0.4 },
    clamp: { name: 'IRON CLAMP', power: 14, type: 'steel' },
    growl: { name: 'GROWL', power: 0, type: 'normal', buff: true },
    mend: { name: 'MEND', power: 0, type: 'grass', heal: 0.32 }
  };

  // ---------------------------------------------------------------- creatures
  // Original designs. shape picks the drawing, mark picks the crest, ability
  // picks what the creature does when it is called out in Hollow Vigil.
  const SPECIES = {
    emberling: {
      name: 'EMBERLING', type: 'fire', hp: 8, atk: 14, def: 6, spd: 11,
      body: '#f08a4a', dark: '#a8441c', light: '#ffd06a', belly: '#ffe4c0',
      shape: 'round', mark: 'flame', moves: ['ember', 'tackle', 'growl'], ability: 'flame',
      note: 'A coal with legs. It purrs like a kettle.'
    },
    sparkit: {
      name: 'SPARKIT', type: 'electric', hp: 6, atk: 13, def: 5, spd: 15,
      body: '#f7d94a', dark: '#b08a12', light: '#fff6b0', belly: '#fff6c8',
      shape: 'spiky', mark: 'bolt', moves: ['spark', 'tackle', 'growl'], ability: 'bolt',
      note: 'Its ears click before a storm.'
    },
    mossling: {
      name: 'MOSSLING', type: 'grass', hp: 10, atk: 11, def: 8, spd: 8,
      body: '#7fd06a', dark: '#3f8a3a', light: '#c8f06a', belly: '#e8ffd0',
      shape: 'round', mark: 'leaf', moves: ['vine', 'tackle', 'mend'], ability: 'lash',
      note: 'Sleeps in the sun, wakes up hungry.'
    },
    dewdrop: {
      name: 'DEWDROP', type: 'water', hp: 9, atk: 10, def: 9, spd: 10,
      body: '#6ac8f0', dark: '#2a7aa8', light: '#d8f6ff', belly: '#e8fbff',
      shape: 'tear', mark: 'fin', moves: ['bubble', 'tackle', 'mend'], ability: 'heal',
      note: 'Carries a little rain wherever it goes.'
    },
    pebblit: {
      name: 'PEBBLIT', type: 'stone', hp: 14, atk: 10, def: 14, spd: 5,
      body: '#a8a08e', dark: '#6a6356', light: '#d8d0bc', belly: '#c0b8a4',
      shape: 'rock', mark: 'rock', moves: ['rocktoss', 'tackle', 'growl'], ability: 'guard',
      note: 'Mostly a rock. Completely loyal.'
    },
    zephyroo: {
      name: 'ZEPHYROO', type: 'flying', hp: 7, atk: 13, def: 5, spd: 16,
      body: '#9ad0e8', dark: '#4a7a98', light: '#e8f8ff', belly: '#f4fcff',
      shape: 'bird', mark: 'wind', moves: ['gust', 'tackle', 'growl'], ability: 'dive',
      note: 'Rides the updraught above the road.'
    },
    nocturne: {
      name: 'NOCTURNE', type: 'dark', hp: 8, atk: 14, def: 6, spd: 12,
      body: '#8a7ac8', dark: '#4a3a7a', light: '#d0c0ff', belly: '#e0d8ff',
      shape: 'ghost', mark: 'wisp', moves: ['shade', 'tackle', 'mend'], ability: 'drain',
      note: 'Follows you at the edge of the lamplight.'
    },
    ironmaw: {
      name: 'IRONMAW', type: 'steel', hp: 13, atk: 15, def: 12, spd: 6,
      body: '#9aa8b8', dark: '#5a6878', light: '#d8e4f0', belly: '#c0ccd8',
      shape: 'armor', mark: 'jaw', moves: ['clamp', 'tackle', 'growl'], ability: 'slam',
      note: 'A hinge with an opinion.'
    }
  };

  const TYPE_CHART = {
    fire: { grass: 2, water: 0.5, stone: 0.5, steel: 2 },
    water: { fire: 2, stone: 2, grass: 0.5 },
    grass: { water: 2, stone: 2, fire: 0.5, flying: 0.5 },
    electric: { water: 2, flying: 2, stone: 0.5 },
    stone: { fire: 2, electric: 2, flying: 0.5, steel: 0.5 },
    flying: { grass: 2, stone: 0.5, electric: 0.5 },
    dark: { dark: 0.5, steel: 0.5 },
    steel: { stone: 2, fire: 0.5 }
  };

  const ABILITY_TEXT = {
    flame: 'THROWS FIRE AT A FOE',
    bolt: 'CALLS LIGHTNING ON TWO FOES',
    lash: 'LASHES A FOE WITH VINES',
    heal: 'MENDS YOUR WOUNDS',
    guard: 'STANDS IN FRONT AND TAKES HITS',
    dive: 'DIVES ON A FOE FROM ABOVE',
    drain: 'DRAINS A FOE AND MENDS YOU',
    slam: 'SLAMS A FOE HARD'
  };

  // ---------------------------------------------------------------- creature data
  const state = {
    v: 1, mons: [], orbs: 8, potions: 2, seen: {}, taken: {}, trainers: {},
    grunt: false, champion: false, summon: null, wins: 0, losses: 0,
    starter: false, pos: null, legacy: {}
  };
  let nextUid = 1;

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  function maxHpOf(sp, lv) {
    const s = SPECIES[sp] || SPECIES.emberling;
    return 16 + s.hp + lv * 4;
  }

  function makeMon(sp, lv) {
    const level = clamp(lv | 0, 1, 30);
    const hp = maxHpOf(sp, level);
    return { uid: nextUid++, sp: SPECIES[sp] ? sp : 'emberling', lv: level, xp: 0, hp, maxHp: hp };
  }

  function fixMon(m) {
    if (!m || !SPECIES[m.sp]) return null;
    const lv = clamp(m.lv | 0, 1, 30);
    const hp = clamp(Number(m.hp) || 0, 0, maxHpOf(m.sp, lv));
    return {
      uid: typeof m.uid === 'number' ? m.uid : nextUid++,
      sp: m.sp, lv, xp: Math.max(0, Number(m.xp) || 0),
      hp: hp || (m.hp === 0 ? 0 : maxHpOf(m.sp, lv)),
      maxHp: maxHpOf(m.sp, lv)
    };
  }

  function loadState() {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(STORE);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      const list = Array.isArray(d.mons) ? d.mons : [];
      state.mons = list.map(fixMon).filter(Boolean);
      for (const m of state.mons) if (m.uid >= nextUid) nextUid = m.uid + 1;
      state.orbs = clamp(Number(d.orbs) || 0, 0, 99);
      state.potions = clamp(Number(d.potions) || 0, 0, 99);
      state.seen = d.seen && typeof d.seen === 'object' ? d.seen : {};
      state.taken = d.taken && typeof d.taken === 'object' ? d.taken : {};
      state.trainers = d.trainers && typeof d.trainers === 'object' ? d.trainers : {};
      state.legacy = d.legacy && typeof d.legacy === 'object' ? d.legacy : {};
      state.grunt = !!d.grunt;
      state.champion = !!d.champion;
      state.starter = !!d.starter;
      state.wins = Number(d.wins) || 0;
      state.losses = Number(d.losses) || 0;
      state.summon = typeof d.summon === 'number' ? d.summon : null;
      if (d.pos && typeof d.pos.map === 'string') state.pos = d.pos;
    } catch (e) { /* keep the defaults */ }
  }

  function saveState() {
    const s = store();
    if (!s) return false;
    try {
      s.setItem(STORE, JSON.stringify(state));
      return true;
    } catch (e) { return false; }
  }

  loadState();

  // the page's install banner belongs to the main screen, not the handheld
  try {
    if (typeof document !== 'undefined' && document.head && document.head.appendChild) {
      const st = document.createElement('style');
      st.textContent = 'body.hv-gb #install,body.hv-gb #hint{display:none!important}body.hv-gb .pad{display:none!important}';
      document.head.appendChild(st);
    }
  } catch (e) { /* no page */ }

  function addMon(sp, lv) {
    if (!SPECIES[sp]) return null;
    if (state.mons.length >= 30) return null;
    const m = makeMon(sp, lv);
    state.mons.push(m);
    state.seen[sp] = true;
    // the first creature caught becomes the one the panel points at
    if (!state.summon) state.summon = m.uid;
    saveState();
    return m;
  }

  function monByUid(uid) {
    for (const m of state.mons) if (m.uid === uid) return m;
    return null;
  }

  function firstAlive() {
    for (const m of state.mons) if (m.hp > 0) return m;
    return null;
  }

  function healAll() {
    for (const m of state.mons) m.hp = m.maxHp;
    saveState();
  }

  // old saves may hold a monster relic from the first version of this event
  function syncLegacy(g) {
    if (!g || !g.run || !g.run.inventory) return;
    const map = { sproutle: 'mossling', emberpup: 'emberling', bubbler: 'dewdrop' };
    for (const it of g.run.inventory) {
      if (!it || it.base !== 'monster' || !it.name) continue;
      const key = String(it.name).toLowerCase().split(' ')[0];
      if (map[key] && !state.legacy[key]) {
        addMon(map[key], 5);
        state.legacy[key] = true;
        saveState();
      }
    }
  }

  // ---------------------------------------------------------------- maps
  function grid(w, h, ch) {
    const t = new Array(w * h);
    for (let i = 0; i < t.length; i++) t[i] = ch;
    return { w, h, t, npcs: [], items: [], warps: [], doors: [], name: '', id: '', table: null };
  }
  function tileAt(m, x, y) {
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return '#';
    return m.t[y * m.w + x];
  }
  function put(m, x, y, ch) {
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    m.t[y * m.w + x] = ch;
  }
  function fill(m, x, y, w, h, ch) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(m, x + i, y + j, ch);
  }
  function border(m, ch) {
    for (let x = 0; x < m.w; x++) { put(m, x, 0, ch); put(m, x, m.h - 1, ch); }
    for (let y = 0; y < m.h; y++) { put(m, 0, y, ch); put(m, m.w - 1, y, ch); }
  }
  function house(m, x, y, w, h) {
    fill(m, x, y, w, h, 'B');
    put(m, x + ((w / 2) | 0), y + h - 1, 'D');
  }

  const SOLID = { '#': 1, 'B': 1, '~': 1, 'R': 1, 'S': 1, 'D': 1, ' ': 1 };

  function buildVillage() {
    const m = grid(26, 20, '.');
    border(m, '#');
    fill(m, 12, 2, 2, 17, '=');
    fill(m, 3, 9, 21, 2, '=');
    house(m, 3, 3, 5, 4);
    house(m, 18, 3, 5, 4);
    house(m, 4, 13, 5, 4);
    house(m, 18, 13, 5, 4);
    fill(m, 7, 7, 3, 2, '~');
    m.id = 'village';
    m.name = 'MOSSBELL VILLAGE';
    m.spawn = { tx: 12, ty: 16 };
    m.npcs = [
      npc('prof', 10, 4, 'down', 'prof', 'PROFESSOR ALDER', scriptProf),
      npc('healer', 20, 11, 'down', 'healer', 'MARROW THE HEALER', scriptHealer),
      npc('rin', 6, 8, 'down', 'trainer', 'ACE RIN', scriptRin),
      npc('kid', 15, 6, 'left', 'kid', 'PIP', scriptKid),
      npc('elder', 21, 7, 'down', 'village', 'OLD HALLOW', scriptElder)
    ];
    m.items = [item('sign', 14, 11, 'sign', 'A wooden sign: "SOUTH ROAD · TALL GRASS · DAMP HOLLOW CAVE"')];
    m.warps = [{ x: 12, y: 18, w: 2, h: 1, to: 'route', tx: 21, ty: 2 }];
    return m;
  }

  function buildRoute() {
    const m = grid(44, 28, '.');
    border(m, '#');
    fill(m, 21, 1, 2, 14, '=');
    fill(m, 6, 14, 37, 2, '=');
    fill(m, 4, 6, 5, 3, ',');
    fill(m, 11, 9, 6, 4, ',');
    fill(m, 25, 5, 6, 4, ',');
    fill(m, 28, 18, 7, 5, ',');
    fill(m, 14, 20, 6, 3, ',');
    fill(m, 34, 20, 4, 3, ',');
    fill(m, 8, 22, 4, 3, ',');
    fill(m, 17, 3, 4, 3, '~');
    fill(m, 34, 6, 6, 5, '=');
    // trees, kept off the road
    let seed = 7;
    const rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 70; i++) {
      const x = 1 + Math.floor(rnd() * (m.w - 2));
      const y = 1 + Math.floor(rnd() * (m.h - 2));
      if (tileAt(m, x, y) !== '.') continue;
      if (y >= 13 && y <= 16) continue;
      if (x >= 20 && x <= 23 && y < 15) continue;
      if (x >= 33 && x <= 40 && y >= 5 && y <= 11) continue;
      put(m, x, y, '#');
    }
    // a camp at the halfway point
    house(m, 4, 17, 4, 3);
    house(m, 10, 17, 4, 3);
    put(m, 42, 13, 'R');
    put(m, 42, 15, 'R');
    put(m, 42, 14, 'D');
    m.id = 'route';
    m.name = 'ROUTE ONE';
    m.spawn = { tx: 21, ty: 2 };
    m.table = { mons: ['emberling', 'mossling', 'sparkit', 'dewdrop', 'zephyroo'], lv: [3, 6], rate: 0.15 };
    m.npcs = [
      npc('tavi', 14, 17, 'up', 'trainer', 'WING TAVI', scriptTavi),
      npc('odd', 31, 12, 'down', 'trainer', 'CAVE ODD', scriptOdd),
      npc('gym', 37, 9, 'down', 'gym', 'GYM LEADER', scriptGym),
      npc('sable', 9, 20, 'down', 'healer', 'WARDEN SABLE', scriptHealer)
    ];
    m.items = [
      item('orbcache', 26, 22, 'orb', 'A tin box of spare orbs.'),
      item('orbsign', 19, 13, 'sign', 'ORBS ARE THROWN AT WEAK CREATURES. WEAKEN FIRST.')
    ];
    m.warps = [{ x: 21, y: 1, w: 2, h: 1, to: 'village', tx: 12, ty: 17 }];
    m.doors = [{ tx: 42, ty: 14, to: 'cave', tx: 2, ty: 11, label: 'DAMP HOLLOW CAVE' }];
    return m;
  }

  function buildCave() {
    const m = grid(30, 22, 'R');
    fill(m, 2, 2, 25, 18, 'c');
    fill(m, 6, 6, 4, 2, '~');
    fill(m, 15, 14, 5, 2, '~');
    put(m, 1, 11, 'D');
    let seed = 19;
    const rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 45; i++) {
      const x = 3 + Math.floor(rnd() * 23);
      const y = 3 + Math.floor(rnd() * 16);
      if (tileAt(m, x, y) !== 'c') continue;
      if (x > 22 && y > 12) continue;
      put(m, x, y, 'S');
    }
    m.id = 'cave';
    m.name = 'DAMP HOLLOW CAVE';
    m.spawn = { tx: 2, ty: 11 };
    m.table = { mons: ['pebblit', 'nocturne', 'ironmaw', 'sparkit'], lv: [5, 8], rate: 0.1 };
    m.npcs = [
      npc('grunt', 26, 16, 'left', 'grunt', 'CINDER GRUNT', scriptGrunt),
      npc('miner', 8, 16, 'right', 'village', 'LOST MINER', scriptMiner)
    ];
    m.items = [item('cavec', 24, 5, 'orb', 'A crate of orbs the gang left behind.')];
    m.doors = [{ tx: 1, ty: 11, to: 'route', tx: 41, ty: 14, label: 'ROUTE ONE' }];
    return m;
  }

  const MAP_BUILD = { village: buildVillage, route: buildRoute, cave: buildCave };
  const MAPS = {};
  function getMap(id) {
    if (!MAPS[id]) MAPS[id] = (MAP_BUILD[id] || buildVillage)();
    return MAPS[id];
  }

  function npc(id, tx, ty, dir, kind, name, script) {
    return { id, x: tx * T + 16, y: ty * T + 26, dir, kind, name, script, tx, ty };
  }
  function item(id, tx, ty, kind, msg) {
    return { id, x: tx * T + 16, y: ty * T + 26, kind, msg, tx, ty };
  }

  // ---------------------------------------------------------------- heroes and foes
  const TRAINERS = {
    rin: { name: 'ACE RIN', team: [['mossling', 4], ['dewdrop', 4]], reward: { orbs: 2 }, line: 'Two of mine against all of yours. Ready?' },
    tavi: { name: 'WING TAVI', team: [['zephyroo', 5], ['emberling', 5]], reward: { orbs: 2 }, line: 'The wind says you are slow.' },
    odd: { name: 'CAVE ODD', team: [['pebblit', 6], ['nocturne', 6]], reward: { orbs: 2, potions: 1 }, line: 'Rock and shadow. Try to move.' },
    gym: { name: 'GYM LEADER', team: [['dewdrop', 8], ['sparkit', 8], ['ironmaw', 9]], reward: { orbs: 4, potions: 2 }, line: 'A badge is not given. It is taken.' },
    grunt: { name: 'CINDER GRUNT', team: [['nocturne', 8], ['ironmaw', 9], ['emberling', 10]], reward: { orbs: 3 }, line: 'You followed me down here? Then lose here.' }
  };

  // ---------------------------------------------------------------- runtime
  let inGb = false;
  let map = null;
  let hero = { x: 0, y: 0, dir: 'down', moving: false, anim: 0 };
  let cam = { x: 0, y: 0 };
  let dlg = null;
  let menuOpen = false;
  let menuView = 'root';
  let menuSel = 0;
  let battle = null;
  let ally = null;
  let collOpen = false;
  let csel = 0;
  let listStart = 0;
  let travel = 0;
  let encT = 0;
  let t = 0;
  let disabled = false;
  let touchA = false, touchB = false, touchDir = null;
  let lastSync = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }
  function banner(g, title, sub, color) {
    if (g) g.banner = { text: title, sub: sub || '', t: 3.4, color: color || '#9fe86a' };
  }

  function setBody(mode) {
    try {
      const b = (typeof document !== 'undefined') ? document.body : null;
      if (!b) return;
      if (b.dataset) b.dataset.mode = mode;
      if (b.classList) b.classList[mode === 'gb' ? 'add' : 'remove']('hv-gb');
    } catch (e) { /* no page */ }
  }

  function setMap(id, tx, ty, keepPos) {
    map = getMap(id);
    const sp = map.spawn || { tx: 2, ty: 2 };
    const px = (typeof tx === 'number') ? tx : sp.tx;
    const py = (typeof ty === 'number') ? ty : sp.ty;
    hero.x = px * T + 16;
    hero.y = py * T + 26;
    hero.dir = 'down';
    hero.moving = false;
    travel = 0;
    encT = 0.4;
    cam.x = clamp(hero.x - W / 2, 0, Math.max(0, map.w * T - W));
    cam.y = clamp(hero.y - H / 2, 0, Math.max(0, map.h * T - H));
    state.pos = { map: map.id, tx: px, ty: py };
    if (!keepPos) saveState();
  }

  function enterGb(g) {
    if (inGb || !g || !g.level || !g.player) return false;
    if (disabled) return false;
    if (g.player.dead) return false;
    syncLegacy(g);
    inGb = true;
    g.mode = 'gb';
    setBody('gb');
    battle = null;
    dlg = null;
    menuOpen = false;
    menuView = 'root';
    const p = state.pos || { map: 'village', tx: 12, ty: 16 };
    setMap(p.map, p.tx, p.ty, true);
    say('level');
    if (!state.starter) {
      startDlg('THE SMALL MACHINE', [
        'The screen swallows you whole.',
        'Tall grass, a dirt road, a village ahead.',
        'A gang called the Cinder Grunt took the road.',
        'Find them. Catch what you can. Come back stronger.',
        'ARROWS move  ·  ENTER talk  ·  ESC menu'
      ], null);
    } else if (state.grunt) {
      startDlg('THE SMALL MACHINE', ['The road is quiet now.', 'Your creatures are waiting in the pack.']);
    }
    return true;
  }

  function leaveGb(g) {
    if (!inGb) return false;
    state.pos = { map: map ? map.id : 'village', tx: Math.round((hero.x - 16) / T), ty: Math.round((hero.y - 26) / T) };
    saveState();
    inGb = false;
    battle = null;
    dlg = null;
    menuOpen = false;
    map = null;
    if (g) {
      g.mode = 'play';
      if (g.player) g.player.iframes = Math.max(g.player.iframes || 0, 0.8);
      banner(g, 'THE SCREEN DIMS',
        state.grunt ? 'PRESS V TO CALL A CREATURE  ·  ALL OF THEM ARE KEPT' : 'YOUR CREATURES ARE KEPT  ·  EQUIP THE GAME BOY AGAIN',
        '#9fe86a');
    }
    setBody('play');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- input
  function aPressed() {
    return !!(just.Enter || just.KeyE || just.KeyZ || just.Space || touchA);
  }
  function bPressed() {
    return !!(just.Escape || just.KeyX || just.Backspace || touchB);
  }
  function padState() {
    return (typeof window !== 'undefined' && window.__pad && window.__pad.state) ? window.__pad.state : null;
  }
  function heldLeft() {
    const p = padState();
    return !!(keys.KeyA || keys.ArrowLeft || (p && p.left));
  }
  function heldRight() {
    const p = padState();
    return !!(keys.KeyD || keys.ArrowRight || (p && p.right));
  }
  function heldUp() {
    const p = padState();
    return !!(keys.KeyW || keys.ArrowUp || (p && p.up));
  }
  function heldDown() {
    const p = padState();
    return !!(keys.KeyS || keys.ArrowDown || (p && p.down));
  }

  function readTouch() {
    touchA = false;
    touchB = false;
    touchDir = null;
    if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return;
    const ax = 560, ay = 300, bx = 490, by = 300, dx = 88, dy = 292;
    const inC = function (x, y, cx, cy, r) { return Math.hypot(x - cx, y - cy) <= r; };
    if (mouse.justDown) {
      if (inC(mouse.x, mouse.y, ax, ay, 32)) touchA = true;
      else if (inC(mouse.x, mouse.y, bx, by, 26)) touchB = true;
    }
    if (mouse.down) {
      const ox = mouse.x - dx, oy = mouse.y - dy;
      if (Math.hypot(ox, oy) < 58) {
        if (Math.abs(ox) > Math.abs(oy)) touchDir = ox > 0 ? 'right' : 'left';
        else touchDir = oy > 0 ? 'down' : 'up';
      }
    }
  }

  function tappedAnywhere() {
    return !!(typeof TOUCH_UI !== 'undefined' && TOUCH_UI && mouse.justDown &&
      Math.hypot(mouse.x - 88, mouse.y - 292) > 64);
  }

  // ---------------------------------------------------------------- overworld
  function solidPixels(x, y) {
    if (!map) return true;
    return !!SOLID[tileAt(map, Math.floor(x / T), Math.floor(y / T))];
  }

  function blockedAt(x, y) {
    if (!map) return true;
    const l = x - 6, r = x + 6, tp = y - 11, bt = y + 1;
    if (solidPixels(l, tp) || solidPixels(r, tp) || solidPixels(l, bt) || solidPixels(r, bt)) return true;
    for (const n of map.npcs) {
      if (Math.abs(n.x - x) < 17 && Math.abs(n.y - y) < 15) return true;
    }
    for (const it of map.items) {
      if (it.kind !== 'orb' && it.kind !== 'sign') continue;
      if (Math.abs(it.x - x) < 15 && Math.abs(it.y - y) < 13) return true;
    }
    return false;
  }

  function tryMove(dx, dy) {
    let moved = 0;
    if (dx) {
      const nx = hero.x + dx;
      if (!blockedAt(nx, hero.y)) { hero.x = nx; moved += Math.abs(dx); }
    }
    if (dy) {
      const ny = hero.y + dy;
      if (!blockedAt(hero.x, ny)) { hero.y = ny; moved += Math.abs(dy); }
    }
    hero.moving = moved > 0;
    if (moved > 0) {
      hero.anim += moved;
      travel += moved;
      if (travel > 16) { travel = 0; onStep(); }
    }
    return moved;
  }

  function movePlayer(dt) {
    let dx = 0, dy = 0;
    if (touchDir === 'left' || heldLeft()) dx -= 1;
    if (touchDir === 'right' || heldRight()) dx += 1;
    if (touchDir === 'up' || heldUp()) dy -= 1;
    if (touchDir === 'down' || heldDown()) dy += 1;
    if (!dx && !dy) { hero.moving = false; return; }
    const len = Math.hypot(dx, dy);
    dx /= len; dy /= len;
    hero.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    tryMove(dx * SPEED * dt, dy * SPEED * dt);
  }

  function feetTile() {
    return { tx: Math.floor(hero.x / T), ty: Math.floor((hero.y - 2) / T) };
  }

  function onStep() {
    encT = Math.max(0, encT - 0.016);
    if (!map || !map.table || battle || dlg || menuOpen) return;
    const ft = feetTile();
    const ch = tileAt(map, ft.tx, ft.ty);
    if (map.id === 'cave') {
      if (ch === 'c') encounter(map.table.rate * 0.75);
    } else if (ch === ',') {
      encounter(map.table.rate);
    }
  }

  function encounter(rate) {
    if (encT > 0 || battle || !map || !map.table) return false;
    if (!firstAlive()) { startDlg('EMPTY HANDS', ['You have no creature to send out.', 'Talk to Professor Alder in the village.']); return false; }
    encT = 1.2;
    const tab = map.table;
    const sp = tab.mons[Math.floor(Math.random() * tab.mons.length)];
    const lv = tab.lv[0] + Math.floor(Math.random() * (tab.lv[1] - tab.lv[0] + 1));
    state.seen[sp] = true;
    return startBattle('wild', [makeMon(sp, lv)], {});
  }

  function checkWarp() {
    if (!map || !map.warps) return;
    for (const w of map.warps) {
      const ft = feetTile();
      if (ft.tx >= w.x && ft.tx < w.x + w.w && ft.ty >= w.y && ft.ty < w.y + w.h) {
        setMap(w.to, w.tx, w.ty);
        say('jump');
        return;
      }
    }
  }

  function closestObj() {
    if (!map) return null;
    let best = null, bd = 46;
    for (const n of map.npcs) {
      const d = Math.hypot(n.x - hero.x, n.y - 12 - hero.y);
      if (d < bd) { bd = d; best = n; }
    }
    for (const it of map.items) {
      const d = Math.hypot(it.x - hero.x, it.y - 12 - hero.y);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  function closestDoor() {
    if (!map || !map.doors) return null;
    for (const d of map.doors) {
      if (Math.hypot((d.tx * T + 16) - hero.x, (d.ty * T + 26) - hero.y) < 48) return d;
    }
    return null;
  }

  function interact() {
    if (dlg) { nextDlg(); return true; }
    if (menuOpen) return true;
    const door = closestDoor();
    if (door) {
      setMap(door.to, door.tx, door.ty);
      say('jump');
      return true;
    }
    const obj = closestObj();
    if (!obj) return false;
    if (obj.kind === 'orb' || obj.kind === 'sign') {
      if (obj.kind === 'orb') {
        if (state.taken[obj.id]) { startDlg('EMPTY', ['Nothing left in here.']); return true; }
        state.taken[obj.id] = true;
        state.orbs = Math.min(99, state.orbs + (obj.id === 'cavec' ? 5 : 3));
        saveState();
        startDlg('ORBS', ['You found 3 orbs.'], null);
      } else {
        startDlg('A SIGN', [obj.msg]);
      }
      return true;
    }
    if (obj.script) obj.script();
    return true;
  }

  function nearestObjOf(id) {
    if (!map) return null;
    for (const n of map.npcs) if (n.id === id) return n;
    return null;
  }

  function faceNpc(id) {
    const n = nearestObjOf(id);
    if (n) { hero.x = n.x; hero.y = n.y + 28; }
    return n;
  }

  // ---------------------------------------------------------------- dialogue
  function startDlg(name, lines, cb) {
    dlg = { name: name || '', lines: lines || [], i: 0, cb: cb || null };
    menuOpen = false;
    say('swing');
  }
  function nextDlg() {
    if (!dlg) return;
    dlg.i++;
    if (dlg.i >= dlg.lines.length) {
      const cb = dlg.cb;
      dlg = null;
      if (cb) cb();
    } else {
      say('swing');
    }
  }

  // ---------------------------------------------------------------- scripts
  function scriptProf() {
    const g = GAME;
    if (!state.starter) {
      startDlg('PROFESSOR ALDER', [
        'A knight, pulled through a little screen. How wonderful.',
        'The Cinder Grunt took the south road and sealed the cave.',
        'Take this Mossling. It is small. It is stubborn.',
        'Here are orbs. Weaken a wild creature, then throw one.',
        'And knight: bring every creature home with you.'
      ], function () {
        const m = addMon('mossling', 5);
        state.starter = true;
        state.orbs = Math.min(99, state.orbs + 8);
        saveState();
        banner(g, 'MOSSLING JOINS YOU', 'ORBS ' + state.orbs + '  ·  TALK TO IT IN THE MENU', '#9fe86a');
        say('pickup');
      });
      return;
    }
    startDlg('PROFESSOR ALDER', [
      'The cave is south, past the tall grass.',
      'Catch a few creatures before you go in.',
      'The Grunt has three. One of yours is not enough.'
    ]);
  }

  function scriptHealer() {
    healAll();
    startDlg('MARROW THE HEALER', ['Every creature is mended.', 'No coin. Just bring them back alive.']);
    say('flask');
  }

  function scriptKid() {
    startDlg('PIP', [
      'The grass moves when something is inside.',
      'Hit it first. If it is weak, the orb sticks.',
      'Press ESC in there. The menu has everything.'
    ]);
  }

  function scriptElder() {
    startDlg('OLD HALLOW', [
      'The Grunt wears red and talks too much.',
      'His creatures are dark and heavy. Sparkit cuts both.',
      'Trainers will fight you if you talk to them. Nobody makes you.'
    ]);
  }

  function scriptMiner() {
    startDlg('LOST MINER', ['I heard the Grunt behind the water.', 'He has a whole team. Go in strong.']);
  }

  function scriptRin() {
    if (state.trainers.rin) { startDlg('ACE RIN', ['Good fight. Come back when mine are stronger.']); return; }
    startDlg('ACE RIN', ['Two of mine. No running from a trainer.', 'Ready?'], function () {
      startBattle('trainer', TRAINERS.rin.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: 'rin', name: TRAINERS.rin.name, reward: TRAINERS.rin.reward });
    });
  }
  function scriptTavi() {
    if (state.trainers.tavi) { startDlg('WING TAVI', ['You are faster than the wind now.']); return; }
    startDlg('WING TAVI', ['I fly. You walk. Let us see which wins.'], function () {
      startBattle('trainer', TRAINERS.tavi.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: 'tavi', name: TRAINERS.tavi.name, reward: TRAINERS.tavi.reward });
    });
  }
  function scriptOdd() {
    if (state.trainers.odd) { startDlg('CAVE ODD', ['The cave likes you. Keep it.']); return; }
    startDlg('CAVE ODD', ['Rock and shadow. Try to move.'], function () {
      startBattle('trainer', TRAINERS.odd.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: 'odd', name: TRAINERS.odd.name, reward: TRAINERS.odd.reward });
    });
  }
  function scriptGym() {
    if (state.champion) { startDlg('GYM LEADER', ['The badge is yours. Do not make me say it twice.']); return; }
    startDlg('GYM LEADER', ['A badge is not given. It is taken.', 'Three of mine. Show me something.'], function () {
      startBattle('trainer', TRAINERS.gym.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: 'gym', name: TRAINERS.gym.name, reward: TRAINERS.gym.reward });
    });
  }
  function scriptGrunt() {
    if (state.grunt) { startDlg('CINDER GRUNT', ['The road is yours, knight. I am done here.']); return; }
    if (!firstAlive()) { startDlg('CINDER GRUNT', ['No creature? Then go home, little knight.']); return; }
    startDlg('CINDER GRUNT', [
      'You followed me down here?',
      'The cave is mine now. Every creature in it too.',
      'Then lose here, where nobody can see.'
    ], function () {
      startBattle('grunt', TRAINERS.grunt.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: 'grunt', name: TRAINERS.grunt.name, reward: TRAINERS.grunt.reward });
    });
  }

  // ---------------------------------------------------------------- battles
  function statsOf(mon) {
    const s = SPECIES[mon.sp];
    return { atk: s.atk + mon.lv * 1.4, def: s.def + mon.lv * 1.1, spd: s.spd + mon.lv * 0.7 };
  }
  function myMon() {
    return battle ? monByUid(battle.active) : null;
  }
  function foeMon() {
    return battle ? battle.foes[battle.fi] : null;
  }

  function calcDamage(a, d, mv) {
    const sa = statsOf(a), sd = statsOf(d);
    const chart = TYPE_CHART[mv.type] || {};
    const mult = chart[SPECIES[d.sp].type] || 1;
    const base = (mv.power + sa.atk * 0.6) * (62 / (62 + sd.def)) * mult;
    const dmg = Math.max(1, Math.round(base * (0.88 + Math.random() * 0.24)));
    return { dmg: dmg, mult: mult };
  }

  function startBattle(kind, foes, opts) {
    if (!firstAlive() || !foes || !foes.length) return false;
    battle = {
      kind: kind, foes: foes, fi: 0, active: firstAlive().uid, opts: opts || {},
      phase: 'intro', msg: '', msgT: 0, sel: 0, queue: [], qi: 0, after: null,
      foeHurt: 0, mineHurt: 0, result: null, resultText: '', overT: 0, caught: false, t: 0
    };
    battle.msg = kind === 'wild'
      ? 'A WILD ' + SPECIES[foes[0].sp].name + ' BLOCKS THE PATH!'
      : (opts.name || 'A TRAINER') + ' WANTS TO BATTLE!';
    encT = 1.4;
    say('boss');
    return true;
  }

  function actions() {
    const b = battle;
    const m = myMon();
    if (!b || !m) return [];
    const ids = SPECIES[m.sp].moves;
    const out = [];
    for (const id of ids) out.push({ kind: 'move', id: id, label: MOVES[id].name });
    if (b.kind === 'wild') out.push({ kind: 'orb', label: 'THROW ORB  (' + state.orbs + ')' });
    out.push({ kind: 'potion', label: 'POTION  (' + state.potions + ')' });
    if (b.kind === 'wild') out.push({ kind: 'run', label: 'RUN' });
    out.push({ kind: 'none', label: 'LOOK AT THE FOE' });
    return out;
  }

  function queueLines(lines, after) {
    const b = battle;
    if (!b) return;
    b.queue = lines;
    b.qi = 0;
    b.after = after || null;
    if (!lines.length) { afterQueue(); return; }
    b.phase = 'msg';
    b.msg = lines[0];
    b.msgT = 0;
  }

  function afterQueue() {
    const b = battle;
    if (!b) return;
    if (b.after) {
      const fn = b.after;
      b.after = null;
      fn();
      return;
    }
    if (b.phase === 'msg') { b.phase = 'menu'; b.sel = 0; b.msg = 'WHAT WILL ' + SPECIES[myMon().sp].name + ' DO?'; }
  }

  function enemyAct(lines) {
    const b = battle;
    const foe = b.foes[b.fi];
    const mine = myMon();
    if (!foe || !mine || foe.hp <= 0) return;
    const ids = SPECIES[foe.sp].moves;
    let id = ids[Math.floor(Math.random() * ids.length)];
    let mv = MOVES[id];
    if (mv.heal && foe.hp < foe.maxHp * 0.55) {
      const h = Math.max(3, Math.round(foe.maxHp * 0.3));
      foe.hp = Math.min(foe.maxHp, foe.hp + h);
      lines.push(SPECIES[foe.sp].name + ' USED ' + mv.name + '.');
      lines.push('IT RECOVERED ' + h + ' HP.');
      return;
    }
    if (mv.heal || mv.buff) id = 'tackle';
    mv = MOVES[id];
    const r = calcDamage(foe, mine, mv);
    mine.hp = Math.max(0, mine.hp - r.dmg);
    b.mineHurt = 0.4;
    lines.push(SPECIES[foe.sp].name + ' USED ' + mv.name + '.');
    if (r.mult > 1) lines.push('IT IS SUPER EFFECTIVE!');
    lines.push('YOU TOOK ' + r.dmg + ' DAMAGE.');
    say('hurt');
    if (mv.drain && foe.hp > 0) {
      const h = Math.max(1, Math.round(r.dmg * mv.drain));
      foe.hp = Math.min(foe.maxHp, foe.hp + h);
      lines.push('IT DRAINED ' + h + ' HP.');
    }
  }

  function catchChance(foe) {
    const left = foe.hp / Math.max(1, foe.maxHp);
    return clamp(0.12 + (1 - left) * 0.78, 0.12, 0.93);
  }

  function resolve() {
    const b = battle;
    if (!b || b.phase !== 'menu') return;
    const mine = myMon();
    const foe = foeMon();
    if (!mine || !foe) return;
    const list = actions();
    const a = list[Math.min(b.sel, list.length - 1)];
    if (!a) return;
    const lines = [];
    let skipFoe = false;
    const fname = SPECIES[foe.sp].name;

    if (a.kind === 'move') {
      const mv = MOVES[a.id];
      if (mv.heal) {
        const h = Math.max(2, Math.round(mine.maxHp * mv.heal));
        mine.hp = Math.min(mine.maxHp, mine.hp + h);
        lines.push(SPECIES[mine.sp].name + ' USED ' + mv.name + '.');
        lines.push('RECOVERED ' + h + ' HP.');
        say('flask');
      } else if (mv.buff) {
        lines.push(SPECIES[mine.sp].name + ' USED ' + mv.name + '.');
        lines.push('THE FOE FLINCHED.');
        say('swing');
      } else {
        const r = calcDamage(mine, foe, mv);
        foe.hp = Math.max(0, foe.hp - r.dmg);
        b.foeHurt = 0.4;
        lines.push(SPECIES[mine.sp].name + ' USED ' + mv.name + '.');
        if (r.mult > 1) lines.push('IT IS SUPER EFFECTIVE!');
        else if (r.mult < 1) lines.push('IT IS NOT VERY EFFECTIVE.');
        lines.push(fname + ' TOOK ' + r.dmg + ' DAMAGE.');
        if (mv.drain) {
          const h = Math.max(1, Math.round(r.dmg * mv.drain));
          mine.hp = Math.min(mine.maxHp, mine.hp + h);
          lines.push('DRAINED ' + h + ' HP.');
        }
        say('hit');
      }
    } else if (a.kind === 'orb') {
      if (b.kind !== 'wild') {
        lines.push('YOU CANNOT CATCH ANOTHER TRAINER\'S CREATURE.');
        skipFoe = true;
      } else if (state.orbs <= 0) {
        lines.push('NO ORBS LEFT.');
        skipFoe = true;
      } else {
        state.orbs--;
        saveState();
        if (Math.random() < catchChance(foe)) {
          state.seen[foe.sp] = true;
          addMon(foe.sp, foe.lv);
          b.caught = true;
          skipFoe = true;
          lines.push('YOU THREW AN ORB.');
          lines.push('GOTCHA! ' + fname + ' IS YOURS TO KEEP.');
          say('pickup');
        } else {
          lines.push('YOU THREW AN ORB.');
          lines.push(fname + ' BROKE FREE!');
          say('miss');
        }
      }
    } else if (a.kind === 'potion') {
      if (state.potions <= 0) {
        lines.push('NO POTIONS LEFT.');
        skipFoe = true;
      } else if (mine.hp >= mine.maxHp) {
        lines.push('ALREADY AT FULL HEALTH.');
        skipFoe = true;
      } else {
        state.potions--;
        mine.hp = Math.min(mine.maxHp, mine.hp + 24);
        saveState();
        lines.push('YOU USED A POTION.');
        lines.push('RESTORED 24 HP.');
        say('flask');
      }
    } else if (a.kind === 'run') {
      if (Math.random() < 0.72) {
        b.result = 'FLED';
        queueLines(['YOU GOT AWAY CLEAN.'], function () { finishBattle('fled'); });
        return;
      }
      lines.push('YOU COULD NOT GET AWAY.');
    } else {
      lines.push(fname + ' IS ' + SPECIES[foe.sp].type.toUpperCase() + ' TYPE.');
      lines.push('HP ' + foe.hp + ' / ' + foe.maxHp + '.');
      skipFoe = true;
    }

    if (!skipFoe && !b.caught && foe.hp > 0 && mine.hp > 0) enemyAct(lines);

    let after = null;
    if (b.caught) {
      after = function () { finishBattle('caught'); };
    } else if (foe.hp <= 0) {
      lines.push(fname + ' FAINTED!');
      if (b.fi + 1 < b.foes.length) {
        b.fi++;
        const nx = b.foes[b.fi];
        lines.push(b.opts.name || 'THE FOE');
        lines.push('SENT OUT ' + SPECIES[nx.sp].name + '!');
      } else {
        after = function () { finishBattle('win'); };
      }
    } else if (mine.hp <= 0) {
      lines.push(SPECIES[mine.sp].name + ' FAINTED!');
      const nx = nextAlive(0);
      if (nx) {
        b.active = nx.uid;
        lines.push(SPECIES[nx.sp].name + ' STEPS IN!');
        b.mineHurt = 0;
      } else {
        after = function () { finishBattle('lose'); };
      }
    }
    queueLines(lines, after);
  }

  function nextAlive(fromIdx) {
    for (const m of state.mons) if (m.hp > 0) return m;
    return null;
  }

  function finishBattle(kind) {
    const b = battle;
    if (!b) return;
    const mine = myMon();
    const foe = b.foes[b.fi] || b.foes[b.foes.length - 1];

    if (kind === 'win') {
      state.wins++;
      const gain = 10 + foe.lv * 5;
      if (mine) {
        mine.xp += gain;
        let ups = 0;
        while (mine.lv < 30 && mine.xp >= mine.lv * 18) {
          mine.xp -= mine.lv * 18;
          mine.lv++;
          const old = mine.maxHp;
          mine.maxHp = maxHpOf(mine.sp, mine.lv);
          mine.hp = Math.min(mine.maxHp, mine.hp + (mine.maxHp - old) + 6);
          ups++;
        }
        if (ups) b.resultText = SPECIES[mine.sp].name + ' GREW TO LV ' + mine.lv + '!';
      }
      if (b.opts.trainer) {
        const id = b.opts.trainer;
        state.trainers[id] = true;
        const rw = b.opts.reward || {};
        if (rw.orbs) state.orbs = Math.min(99, state.orbs + rw.orbs);
        if (rw.potions) state.potions = Math.min(99, state.potions + rw.potions);
        if (id === 'grunt') state.grunt = true;
        if (id === 'gym') state.champion = true;
      }
      b.result = 'WIN';
      b.phase = 'over';
      b.overT = 1.8;
      saveState();
      say('bossdie');
      return;
    }
    if (kind === 'lose') {
      state.losses++;
      b.result = 'BLACKOUT';
      b.resultText = 'YOUR CREATURES WAKE UP IN THE VILLAGE.';
      b.phase = 'over';
      b.overT = 2.1;
      saveState();
      say('die');
      return;
    }
    if (kind === 'caught') {
      b.result = 'CAUGHT';
      b.resultText = 'THE COLLECTION GROWS.';
      b.phase = 'over';
      b.overT = 1.5;
      saveState();
      say('pickup');
      return;
    }
    b.result = 'FLED';
    b.phase = 'over';
    b.overT = 0.9;
  }

  function closeBattle() {
    const b = battle;
    const wasGrunt = !!(b && b.opts && b.opts.trainer === 'grunt' && b.result === 'WIN');
    const lose = !!(b && b.result === 'BLACKOUT');
    battle = null;
    encT = 1.2;
    if (lose) {
      healAll();
      setMap('village', 12, 15);
      startDlg('MARROW THE HEALER', ['They carried you back up the road.', 'Every creature is mended. The Grunt is still down there.']);
    }
    if (wasGrunt) {
      startDlg('CINDER GRUNT', [
        'The Grunt is beaten. The cave falls quiet.',
        'A voice from the screen: "Well done, knight."',
        'Your creatures can leave this world with you now.',
        'In Hollow Vigil, press V to call one.'
      ]);
      saveState();
      if (GAME) banner(GAME, 'CREATURES ANSWER YOU', 'PRESS V IN HOLLOW VIGIL TO SUMMON ONE', '#9fe86a');
    }
  }

  function tickBattle(g, dt) {
    const b = battle;
    if (!b) return;
    b.t += dt;
    if (b.foeHurt > 0) b.foeHurt -= dt;
    if (b.mineHurt > 0) b.mineHurt -= dt;

    if (TOUCH_UI && mouse.justDown) {
      // tap a command row, or tap the message box to move on
      if (b.phase === 'menu') {
        const row = Math.floor((mouse.y - 248) / 12);
        if (mouse.x > 398 && mouse.x < 628 && row >= 0 && row < actions().length) {
          b.sel = row;
          resolve();
          return;
        }
      } else if (b.phase !== 'over') {
        advanceMsg();
        return;
      }
    }

    if (b.phase === 'intro') {
      b.msgT += dt;
      if (b.msgT > 0.9 || aPressed() || tappedAnywhere()) {
        b.phase = 'menu';
        b.sel = 0;
        b.msg = 'WHAT WILL ' + SPECIES[myMon().sp].name + ' DO?';
      }
      return;
    }

    if (b.phase === 'msg') {
      b.msgT += dt;
      if (b.msgT > 1.05 || aPressed() || tappedAnywhere()) advanceMsg();
      return;
    }

    if (b.phase === 'menu') {
      const n = actions().length;
      if (just.ArrowUp || just.KeyW) { b.sel = (b.sel + n - 1) % n; say('swing'); }
      if (just.ArrowDown || just.KeyS) { b.sel = (b.sel + 1) % n; say('swing'); }
      if (aPressed()) { resolve(); return; }
      return;
    }

    if (b.phase === 'over') {
      b.overT -= dt;
      if (b.overT <= 0 || aPressed()) closeBattle();
    }
  }

  function advanceMsg() {
    const b = battle;
    if (!b) return;
    b.qi++;
    if (b.qi < b.queue.length) {
      b.msg = b.queue[b.qi];
      b.msgT = 0;
      return;
    }
    afterQueue();
  }

  // ---------------------------------------------------------------- collection
  function openCollection(g) {
    if (!g || inGb || g.mode !== 'play' || collOpen) return false;
    syncLegacy(g);
    collOpen = true;
    csel = clamp(csel, 0, Math.max(0, state.mons.length - 1));
    say('cast');
    return true;
  }
  function closeCollection() {
    collOpen = false;
    say('miss');
  }

  function summonUid(uid) {
    if (!state.grunt) return false;
    const mon = monByUid(uid);
    if (!mon) return false;
    const g = GAME;
    if (!g || !g.player || inGb) return false;
    state.summon = uid;
    saveState();
    const p = g.player;
    ally = {
      uid: mon.uid, sp: mon.sp, lv: mon.lv,
      x: p.x - 26, y: p.y - 4, face: p.face || 1,
      hpMax: 20 + mon.lv * 5, hp: 20 + mon.lv * 5,
      cd: 1.1, t: 0, tank: SPECIES[mon.sp].ability === 'guard',
      beams: [], down: 0, guardT: 2.5, hurt: 0
    };
    banner(g, SPECIES[mon.sp].name + ' ANSWERS', 'IT FIGHTS AT YOUR SIDE  ·  V TO CHANGE', '#9fe86a');
    say('cast');
    spark(g, p.x + p.w / 2, p.y + p.h / 2, 16, SPECIES[mon.sp].light, 120, 0.5);
    return true;
  }

  function dismissAlly() {
    if (!ally) return false;
    const g = GAME;
    if (g && g.player) spark(g, ally.x, ally.y - 10, 10, '#9fe86a', 90, 0.4);
    ally = null;
    state.summon = null;
    saveState();
    if (g) banner(g, 'CREATURE DISMISSED', 'PRESS V TO CALL ANOTHER', '#8c929e');
    return true;
  }

  function toggleSummon() {
    if (!state.grunt || !state.mons.length) return false;
    const mon = state.mons[clamp(csel, 0, state.mons.length - 1)];
    if (!mon) return false;
    if (ally && ally.uid === mon.uid) return dismissAlly();
    return summonUid(mon.uid);
  }

  function tickCollection(g) {
    const n = Math.max(1, state.mons.length);
    if (just.ArrowUp || just.KeyW) { csel = (csel + n - 1) % n; say('swing'); }
    if (just.ArrowDown || just.KeyS) { csel = (csel + 1) % n; say('swing'); }
    if (TOUCH_UI && mouse.justDown) {
      const row = Math.floor((mouse.y - 55) / 23);
      if (mouse.x > 50 && mouse.x < 366 && row >= 0 && row < Math.min(10, n)) {
        const idx = clamp(listStart + row, 0, n - 1);
        if (idx === csel) toggleSummon();
        else { csel = idx; say('swing'); }
        return;
      }
    }
    if (just.Enter || just.KeyE || just.Space) {
      if (state.grunt) toggleSummon();
      else say('miss');
      return;
    }
    if (just.Escape || just.KeyV || just.KeyX) closeCollection();
  }

  // ---------------------------------------------------------------- ally combat
  function nearestTarget(g) {
    let best = null, bd = 340;
    const p = g.player;
    if (!p) return null;
    if (g.boss && !g.boss.dead) {
      const b = g.boss;
      const d = Math.hypot((b.x + b.w / 2) - (p.x + 6), (b.y + b.h / 2) - (p.y + 8));
      if (d < 520) return { kind: 'boss', obj: b, x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }
    for (const e of g.enemies) {
      if (!e || e.dead) continue;
      const d = Math.hypot((e.x + e.w / 2) - (p.x + 6), (e.y + e.h / 2) - (p.y + 8));
      if (d < bd) { bd = d; best = { kind: 'enemy', obj: e, x: e.x + e.w / 2, y: e.y + e.h / 2 }; }
    }
    return best;
  }

  function hurtTarget(g, tgt, dmg, color) {
    if (!tgt) return;
    if (tgt.kind === 'boss') {
      if (typeof damageBoss === 'function') damageBoss(g, tgt.obj, dmg, tgt.obj.x + tgt.obj.w / 2, false);
    } else if (typeof damageEnemy === 'function') {
      damageEnemy(g, tgt.obj, dmg, tgt.obj.x + tgt.obj.w / 2, false);
    }
    spark(g, tgt.x, tgt.y, 10, color || '#ffd06a', 140, 0.4);
  }

  function fireAbility(g) {
    const mon = monByUid(ally.uid);
    if (!mon) { ally = null; return; }
    const ab = SPECIES[mon.sp].ability;
    const lv = mon.lv;
    const p = g.player;

    if (ab === 'heal') {
      if (p.hp < p.maxHp) {
        const h = 4 + Math.round(lv * 0.9);
        if (typeof healPlayer === 'function') healPlayer(g, h);
        spark(g, p.x + p.w / 2, p.y + p.h / 2, 12, '#9fe8ff', 90, 0.5);
        ally.cd = 3.6;
      } else ally.cd = 1.2;
      return;
    }
    if (ab === 'guard') {
      ally.cd = 2.6;
      ally.guardT = 2.6;
      spark(g, ally.x, ally.y - 10, 8, '#9ad0ff', 70, 0.5);
      return;
    }
    const tgt = nearestTarget(g);
    if (!tgt) { ally.cd = 0.6; return; }

    if (ab === 'bolt') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.1), '#fff6a0');
      let second = null, bd = 150;
      for (const e of g.enemies) {
        if (!e || e.dead || e === tgt.obj) continue;
        const d = Math.hypot(e.x + e.w / 2 - tgt.x, e.y + e.h / 2 - tgt.y);
        if (d < bd) { bd = d; second = { kind: 'enemy', obj: e, x: e.x + e.w / 2, y: e.y + e.h / 2 }; }
      }
      if (second) hurtTarget(g, second, 2 + Math.round(lv * 0.6), '#fff6a0');
      ally.beams.push({ x1: ally.x, y1: ally.y - 12, x2: tgt.x, y2: tgt.y, t: 0.28, color: '#fff6a0', kind: 'bolt' });
      ally.cd = 2.9;
    } else if (ab === 'flame') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.3), '#ffb35c');
      ally.beams.push({ x1: ally.x, y1: ally.y - 12, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#ffb35c', kind: 'line' });
      ally.cd = 2.7;
    } else if (ab === 'lash') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.2), '#9fe86a');
      ally.beams.push({ x1: ally.x, y1: ally.y - 10, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#9fe86a', kind: 'line' });
      ally.cd = 3.0;
    } else if (ab === 'dive') {
      hurtTarget(g, tgt, 5 + Math.round(lv * 1.5), '#d8f6ff');
      ally.beams.push({ x1: ally.x, y1: ally.y - 30, x2: tgt.x, y2: tgt.y, t: 0.22, color: '#d8f6ff', kind: 'line' });
      ally.cd = 3.3;
    } else if (ab === 'drain') {
      hurtTarget(g, tgt, 3 + Math.round(lv * 1.0), '#c0a8ff');
      const h = 2 + Math.round(lv * 0.3);
      if (p.hp < p.maxHp && typeof healPlayer === 'function') healPlayer(g, h);
      ally.beams.push({ x1: ally.x, y1: ally.y - 10, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#c0a8ff', kind: 'line' });
      ally.cd = 3.0;
    } else {
      hurtTarget(g, tgt, 6 + Math.round(lv * 1.8), '#ffd06a');
      ally.beams.push({ x1: ally.x, y1: ally.y - 8, x2: tgt.x, y2: tgt.y, t: 0.3, color: '#ffd06a', kind: 'line' });
      ally.cd = 4.0;
      if (g.shake !== undefined) g.shake = Math.min(9, g.shake + 3);
    }
    say('cast');
  }

  function tickAlly(g, dt) {
    if (!ally) return;
    const p = g.player;
    if (!p || p.dead || !g.level) return;
    for (let i = ally.beams.length - 1; i >= 0; i--) {
      ally.beams[i].t -= dt;
      if (ally.beams[i].t <= 0) ally.beams.splice(i, 1);
    }
    ally.t += dt;
    if (ally.hurt > 0) ally.hurt -= dt;
    if (ally.down > 0) {
      ally.down -= dt;
      if (ally.down <= 0) { ally.hp = ally.hpMax; ally.down = 0; }
      return;
    }
    const tx = p.x + (p.face >= 0 ? 26 : -10);
    const ty = p.y - 2;
    ally.x = lerp(ally.x, tx, 1 - Math.pow(0.002, dt));
    ally.y = lerp(ally.y, ty, 1 - Math.pow(0.002, dt));
    ally.face = p.face || 1;
    if (ally.tank) {
      ally.guardT -= dt;
      if (ally.guardT <= 0) { ally.guardT = 3.2; spark(g, ally.x, ally.y - 10, 6, '#9ad0ff', 60, 0.4); }
    }
    ally.cd -= dt;
    if (ally.cd <= 0) fireAbility(g);
  }

  // ---------------------------------------------------------------- drawing: help
  function box(x, y, w, h, fill, border) {
    rect(x, y, w, h, fill || C.paper);
    rect(x, y, w, 2, border || C.ink);
    rect(x, y + h - 2, w, 2, border || C.ink);
    rect(x, y, 2, h, border || C.ink);
    rect(x + w - 2, y, 2, h, border || C.ink);
  }

  function wrap(s, width) {
    const words = String(s).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > width) { if (line) out.push(line); line = w; }
      else line = (line ? line + ' ' : '') + w;
    }
    if (line) out.push(line);
    return out;
  }

  function drawCreature(spId, x, y, size, opt) {
    const s = SPECIES[spId] || SPECIES.emberling;
    const hurt = !!(opt && opt.hurt);
    const flip = !!(opt && opt.flip);
    const u = size / 16;
    const px = function (a, b, w, h, c) {
      if (w <= 0 || h <= 0) return;
      let dx = a;
      if (flip) dx = 16 - a - w;
      rect(x + dx * u, y + b * u, Math.max(1, w * u), Math.max(1, h * u), hurt ? '#ffffff' : c);
    };
    const body = s.body, dark = s.dark, light = s.light, belly = s.belly;
    const ink = hurt ? '#ffffff' : C.ink;

    if (s.shape === 'round' || s.shape === 'tear') {
      px(5, 4, 6, 1, dark); px(4, 5, 8, 2, dark);
      px(3, 7, 10, 6, dark);
      px(4, 13, 8, 2, dark); px(5, 15, 2, 1, dark); px(9, 15, 2, 1, dark);
      px(5, 5, 6, 8, body); px(4, 7, 8, 5, body);
      px(6, 11, 4, 3, belly);
      px(1, 8, 2, 3, dark); px(13, 8, 2, 3, dark);
      if (s.mark === 'flame') {
        px(7, 0, 2, 3, light); px(6, 2, 4, 2, s.body); px(8, -1, 2, 2, light);
      } else if (s.mark === 'leaf') {
        px(8, 0, 3, 3, light); px(10, 1, 2, 2, s.body); px(8, 3, 1, 2, '#3f8a3a');
      } else if (s.mark === 'fin') {
        px(7, 1, 2, 4, light); px(9, 2, 2, 2, dark);
      }
      px(6, 8, 2, 2, ink); px(10, 8, 2, 2, ink);
      px(6, 8, 1, 1, hurt ? '#ffffff' : C.cream);
    } else if (s.shape === 'spiky') {
      px(4, 3, 3, 3, dark); px(9, 3, 3, 3, dark);
      px(3, 5, 10, 2, dark); px(4, 7, 8, 7, dark);
      px(5, 14, 2, 1, dark); px(9, 14, 2, 1, dark);
      px(5, 6, 6, 7, body); px(6, 12, 4, 2, belly);
      px(1, 2, 2, 5, light); px(13, 2, 2, 5, light);
      px(7, 0, 2, 3, light); px(8, 1, 2, 2, s.body);
      px(6, 9, 2, 2, ink); px(10, 9, 2, 2, ink);
      px(12, 13, 2, 1, light); px(13, 12, 1, 2, light);
    } else if (s.shape === 'rock') {
      px(3, 6, 10, 8, dark); px(2, 8, 12, 5, dark);
      px(4, 7, 8, 6, body); px(5, 12, 6, 2, belly);
      px(1, 9, 2, 4, dark); px(13, 9, 2, 4, dark);
      px(4, 5, 3, 1, light); px(9, 6, 2, 1, light);
      px(6, 9, 2, 2, ink); px(10, 9, 2, 2, ink);
      px(6, 14, 4, 1, dark);
    } else if (s.shape === 'bird') {
      px(2, 5, 4, 5, dark); px(10, 5, 4, 5, dark);
      px(1, 3, 3, 4, light); px(12, 3, 3, 4, light);
      px(5, 6, 6, 6, body); px(6, 11, 4, 2, belly);
      px(6, 3, 4, 3, body);
      px(9, 4, 3, 1, light);
      px(7, 5, 2, 2, ink); px(9, 5, 2, 2, ink);
      px(9, 6, 2, 1, '#f0a03a');
      px(5, 12, 2, 3, dark); px(9, 12, 2, 3, dark);
      px(4, 7, 1, 3, light); px(11, 7, 1, 3, light);
    } else if (s.shape === 'ghost') {
      px(5, 3, 6, 2, dark); px(4, 5, 8, 7, dark);
      px(5, 4, 6, 7, body);
      px(3, 7, 2, 4, dark); px(11, 7, 2, 4, dark);
      px(5, 12, 2, 3, dark); px(8, 12, 2, 2, dark); px(11, 12, 2, 3, dark);
      px(6, 6, 4, 3, belly);
      px(6, 7, 2, 2, '#f4ffe0'); px(10, 7, 2, 2, '#f4ffe0');
      px(6, 7, 1, 1, ink); px(10, 7, 1, 1, ink);
      px(7, 0, 2, 3, light); px(8, 1, 1, 1, '#f4ffe0');
    } else {
      px(3, 4, 10, 2, dark); px(2, 6, 12, 7, dark);
      px(3, 5, 10, 7, body);
      px(4, 8, 8, 3, belly);
      px(1, 7, 2, 4, dark); px(13, 7, 2, 4, dark);
      px(4, 12, 2, 3, dark); px(10, 12, 2, 3, dark);
      px(6, 6, 2, 2, ink); px(10, 6, 2, 2, ink);
      px(6, 11, 4, 1, ink);
      px(5, 4, 1, 1, light); px(10, 4, 1, 1, light);
      px(7, 12, 2, 2, '#f4e0c0');
    }
  }

  function drawHero(x, y, dir, frame, small) {
    const u = small ? 1 : 1;
    const f = frame || 0;
    const skin = '#e8c09a', cap = '#e05a4a', coat = '#4a7ac8', dark = '#2a4a88', boot = '#3a3a4a';
    const w = 14, h = 22;
    // shadow
    rect(x + 2, y + h - 2, 10, 2, 'rgba(0,0,0,0.18)');
    // legs
    rect(x + 4, y + 15, 2 + (f ? 1 : 0), 6, boot);
    rect(x + 8 - (f ? 1 : 0), y + 15, 2, 6, boot);
    // body
    rect(x + 3, y + 8, 8, 8, coat);
    rect(x + 3, y + 8, 8, 2, dark);
    // arms
    rect(x + 1, y + 9, 2, 5, coat);
    rect(x + 11, y + 9, 2, 5, coat);
    // head
    rect(x + 4, y + 3, 6, 5, skin);
    rect(x + 3, y + 1, 8, 3, cap);
    if (dir === 'up') {
      rect(x + 3, y + 3, 8, 3, cap);
      rect(x + 4, y + 6, 6, 2, '#8a3a30');
    } else if (dir === 'left' || dir === 'right') {
      const ex = dir === 'right' ? x + 8 : x + 5;
      rect(x + 3, y + 1, 8, 3, cap);
      rect(dir === 'right' ? x + 10 : x + 3, y + 2, 3, 2, cap);
      rect(ex, y + 5, 1, 2, C.ink);
      rect(x + 4, y + 9, 6, 2, dark);
    } else {
      rect(x + 3, y + 1, 8, 3, cap);
      rect(x + 2, y + 3, 3, 2, cap);
      rect(x + 5, y + 5, 1, 2, C.ink);
      rect(x + 8, y + 5, 1, 2, C.ink);
      rect(x + 4, y + 9, 6, 2, dark);
    }
    // satchel
    rect(x + 11, y + 10, 2, 3, '#8a6136');
  }

  function drawNpc(n, x, y) {
    const pal = {
      prof: { cap: '#e8e8e0', coat: '#f4f4ec', skin: '#e8c09a' },
      healer: { cap: '#8fd0a0', coat: '#4f9a74', skin: '#e8c09a' },
      trainer: { cap: '#e05a4a', coat: '#4a7ac8', skin: '#e8c09a' },
      gym: { cap: '#ffd76a', coat: '#2a4a88', skin: '#e8c09a' },
      grunt: { cap: '#8a2a3a', coat: '#3a2a34', skin: '#d8b090' },
      kid: { cap: '#8a7ac8', coat: '#c8b48a', skin: '#e8c09a' },
      village: { cap: '#a8a08e', coat: '#7a8a6a', skin: '#e8c09a' }
    };
    const p = pal[n.kind] || pal.village;
    rect(x + 2, y + 20, 10, 2, 'rgba(0,0,0,0.18)');
    rect(x + 4, y + 15, 2, 6, '#3a3a4a');
    rect(x + 8, y + 15, 2, 6, '#3a3a4a');
    rect(x + 3, y + 8, 8, 8, p.coat);
    rect(x + 3, y + 8, 8, 2, p.coat);
    rect(x + 1, y + 9, 2, 5, p.coat);
    rect(x + 11, y + 9, 2, 5, p.coat);
    rect(x + 4, y + 3, 6, 5, p.skin);
    rect(x + 3, y + 1, 8, 3, p.cap);
    rect(x + 5, y + 5, 1, 2, C.ink);
    rect(x + 8, y + 5, 1, 2, C.ink);
    if (n.kind === 'grunt') {
      rect(x + 3, y, 2, 2, '#8a2a3a');
      rect(x + 9, y, 2, 2, '#8a2a3a');
    }
    if (n.kind === 'healer' || n.kind === 'gym') {
      rect(x + 6, y + 11, 2, 3, '#f4f4ec');
      rect(x + 5, y + 12, 4, 1, '#f4f4ec');
    }
    if (n.state === 1) text('!', x + 7, y - 10, 8, '#ffd06a', 'center');
  }

  // ---------------------------------------------------------------- drawing: map
  function drawTile(ch, sx, sy, m, tx, ty) {
    const seed = (tx * 7 + ty * 13) % 5;
    if (ch === '.' || ch === ',' || ch === '#' || ch === 'D' || ch === 'B') {
      rect(sx, sy, T, T, C.grass);
      rect(sx, sy, T, 3, C.grass3);
      rect(sx + (seed * 4), sy + 9 + seed, 4, 2, C.grass2);
      rect(sx + 18 - seed * 2, sy + 22, 3, 2, C.grass2);
      if (ch === '.') {
        rect(sx + 8 + seed, sy + 14, 2, 5, C.tuft);
        rect(sx + 6 + seed, sy + 18, 2, 2, C.tuft);
        rect(sx + 10 + seed, sy + 18, 2, 2, C.tuft);
        if (seed === 3) rect(sx + 22, sy + 8, 2, 2, '#ffe08a');
      }
    }
    if (ch === ',') {
      rect(sx, sy, T, T, '#4a8a3c');
      rect(sx, sy, T, 3, '#5aa04a');
      for (let k = 0; k < 7; k++) {
        const bx = sx + 2 + k * 4;
        const hh = 12 + (k % 3) * 4;
        rect(bx, sy + T - 4 - hh, 2, hh + 4, C.tall3);
        rect(bx + 1, sy + T - 6 - hh, 1, hh + 2, C.tall2);
      }
      rect(sx, sy + T - 3, T, 3, '#3f7a34');
    }
    if (ch === '=') {
      rect(sx, sy, T, T, C.path);
      rect(sx, sy, T, 2, C.path2);
      rect(sx + 4 + seed * 3, sy + 7, 4, 3, C.path3);
      rect(sx + 20 - seed * 2, sy + 20, 5, 3, C.path2);
      if (seed === 1) rect(sx + 12, sy + 13, 3, 2, '#a89660');
    }
    if (ch === '~') {
      rect(sx, sy, T, T, C.water);
      rect(sx, sy, T, 3, C.water2);
      const w = Math.sin((t * 2 + tx) * 1.4) * 4;
      rect(sx + 6 + w, sy + 12, 12, 2, C.water2);
      rect(sx + 14 - w, sy + 22, 9, 2, '#7fc4e8');
    }
    if (ch === '#') {
      // a tree
      rect(sx + 13, sy + 18, 6, 14, C.trunk);
      rect(sx + 4, sy + 2, 24, 18, C.tree);
      rect(sx + 7, sy + 0, 18, 6, C.tree2);
      rect(sx + 8, sy + 8, 12, 8, C.tree2);
      rect(sx + 6, sy + 16, 20, 4, C.tree);
    }
    if (ch === 'B' || ch === 'D') {
      const up = m ? tileAt(m, tx, ty - 1) : '#';
      rect(sx, sy, T, T, C.wall);
      rect(sx, sy, T, 2, C.wall2);
      for (let by = sy + 6; by < sy + T; by += 8) rect(sx, by, T, 1, 'rgba(120,100,70,0.18)');
      if (up !== 'B' && up !== 'D') {
        rect(sx - 1, sy - 2, T + 2, 13, C.roof);
        rect(sx - 1, sy - 2, T + 2, 3, C.roof2);
        rect(sx, sy + 9, T, 3, C.roof2);
      }
      if (seed === 2) {
        rect(sx + 8, sy + 14, 10, 9, '#8ab0e8');
        rect(sx + 8, sy + 14, 10, 2, '#5a8ac8');
      }
      if (ch === 'D') {
        rect(sx + 7, sy + 8, 18, 24, C.door2);
        rect(sx + 7, sy + 8, 18, 3, C.door);
        rect(sx + 23, sy + 20, 2, 2, '#ffd76a');
      }
    }
    if (ch === 'R') {
      rect(sx, sy, T, T, C.rock3);
      rect(sx + 2, sy + 2, 28, 26, C.rock);
      rect(sx + 4, sy + 4, 10, 8, C.rock2);
      rect(sx + 18, sy + 14, 9, 10, C.rock2);
      rect(sx + 2, sy + 28, 28, 4, C.rock3);
    }
    if (ch === 'c') {
      rect(sx, sy, T, T, C.cave);
      rect(sx, sy, T, 2, C.cave2);
      rect(sx + 6 + seed * 2, sy + 10, 6, 2, C.cave2);
      rect(sx + 18 - seed, sy + 22, 5, 2, C.cave3);
      if (seed === 0) rect(sx + 13, sy + 15, 3, 2, '#8a90a0');
    }
    if (ch === 'S') {
      rect(sx, sy, T, T, C.cave);
      rect(sx + 2, sy + 2, T - 4, T - 6, C.cave2);
      rect(sx + 8, sy + 4, 12, 6, C.rock);
      rect(sx + 5, sy + 9, 18, 19, C.rock2);
      rect(sx + 9, sy + 14, 10, 12, C.rock);
      rect(sx + 4, sy + 28, 22, 4, C.cave3);
    }
  }

  function drawMap() {
    if (!map) return;
    const ox = Math.round(cam.x), oy = Math.round(cam.y);
    const x0 = Math.max(0, Math.floor(ox / T));
    const y0 = Math.max(0, Math.floor(oy / T));
    const x1 = Math.min(map.w - 1, Math.ceil((ox + W) / T));
    const y1 = Math.min(map.h - 1, Math.ceil((oy + H) / T));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        drawTile(tileAt(map, x, y), x * T - ox, y * T - oy, map, x, y);
      }
    }
    // map edge shade
    if (map.id === 'cave') {
      const vg = ctx.createRadialGradient(W / 2, H / 2, 90, W / 2, H / 2, 340);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
    // items and people, sorted so feet overlap correctly
    const draws = [];
    for (const it of map.items) {
      draws.push({ y: it.y, fn: function () { drawMapItem(it, it.x - ox, it.y - oy); } });
    }
    for (const n of map.npcs) {
      n.state = 0;
      if (n.id === 'prof' && !state.starter) n.state = 1;
      if (n.id === 'grunt' && !state.grunt) n.state = 1;
      if (n.id === 'gym' && !state.champion) n.state = 1;
      if (TRAINERS[n.id] && !state.trainers[n.id] && n.id !== 'grunt' && n.id !== 'gym') n.state = 1;
      draws.push({ y: n.y, fn: function () { drawNpc(n, n.x - ox - 8, n.y - oy - 22); } });
    }
    draws.push({ y: hero.y, fn: function () {
      const frame = hero.moving ? (Math.floor(hero.anim / 6) % 2) : 0;
      drawHero(hero.x - ox - 7, hero.y - oy - 22, hero.dir, frame);
    } });
    draws.sort(function (a, b) { return a.y - b.y; });
    for (const d of draws) d.fn();
  }

  function drawMapItem(it, x, y) {
    if (it.kind === 'sign') {
      rect(x - 1, y - 26, 3, 14, C.trunk);
      rect(x - 12, y - 38, 26, 14, C.door2);
      rect(x - 12, y - 38, 26, 2, C.door);
      rect(x - 8, y - 34, 18, 2, '#e8dcc0');
      rect(x - 8, y - 30, 14, 2, '#e8dcc0');
      return;
    }
    if (it.kind === 'orb') {
      if (state.taken[it.id]) { rect(x - 8, y - 12, 16, 11, '#4a3a2a'); return; }
      rect(x - 10, y - 14, 20, 14, C.door);
      rect(x - 10, y - 14, 20, 3, C.door2);
      rect(x - 3, y - 8, 6, 4, '#ffd76a');
      rect(x - 1, y - 9, 2, 2, '#fff6c0');
    }
  }

  // ---------------------------------------------------------------- drawing: overlays
  function drawHudGb() {
    if (!map) return;
    rect(0, 0, W, 15, 'rgba(10,18,12,0.72)');
    text(map.name, 8, 3, 7, '#d8f0c0');
    text('ORBS ' + state.orbs, W - 8, 3, 7, '#ffd76a', 'right');
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      text('ENTER = A   ESC = B', 8, H - 13, 6, 'rgba(216,236,198,0.75)');
    } else {
      text('ENTER TALK  ·  ESC MENU  ·  WASD MOVE', 8, H - 13, 6, 'rgba(216,236,198,0.75)');
    }
  }

  function drawDlg() {
    const d = dlg;
    if (!d) return;
    const h = 86, y = H - h - 4;
    box(8, y, W - 16, h, C.paper, C.ink);
    rect(8, y, W - 16, 18, C.cream2);
    rect(8, y + 17, W - 16, 2, C.ink);
    text(d.name, 18, y + 4, 8, C.ink);
    const line = d.lines[d.i] || '';
    const parts = wrap(line, 58);
    for (let i = 0; i < Math.min(3, parts.length); i++) {
      text(parts[i], 18, y + 24 + i * 12, 8, C.ink);
    }
    if (Math.floor(t * 3) % 2 === 0) text('\u25BC', W - 26, y + h - 16, 8, C.ink);
  }

  function drawMenu() {
    if (!menuOpen) return;
    const items = ['CREATURES  ' + state.mons.length, 'OBJECTIVE', 'POWER OFF', 'CLOSE'];
    box(18, 22, 180, 92, C.paper, C.ink);
    for (let i = 0; i < items.length; i++) {
      const y = 30 + i * 20;
      if (i === menuSel && menuView === 'root') rect(22, y - 2, 172, 17, 'rgba(60,80,50,0.18)');
      text((i === menuSel && menuView === 'root' ? '\u25B6 ' : '  ') + items[i], 26, y, 8, C.ink);
    }
    if (menuView === 'party') {
      box(206, 22, W - 224, 250, C.paper, C.ink);
      text('CREATURES  ' + state.mons.length + ' / 30', 218, 30, 9, C.ink);
      if (!state.mons.length) text('NONE YET. TALK TO THE PROFESSOR.', 218, 52, 7, C.ink);
      for (let i = 0; i < Math.min(8, state.mons.length); i++) {
        const m = state.mons[i], s = SPECIES[m.sp];
        const y = 52 + i * 26;
        drawCreature(m.sp, 216, y - 4, 20, {});
        text(s.name, 242, y, 8, C.ink);
        text('LV ' + m.lv, 380, y, 7, C.ink);
        text('HP ' + m.hp + '/' + m.maxHp, 430, y, 7, C.ink);
        text(s.type.toUpperCase(), 520, y, 7, s.dark);
      }
      if (state.mons.length > 8) text('+ ' + (state.mons.length - 8) + ' MORE IN THE PANEL (V)', 218, 252, 7, C.ink);
    }
    if (menuView === 'obj') {
      box(206, 22, W - 224, 120, C.paper, C.ink);
      const lines = state.grunt
        ? ['THE GRUNT IS BEATEN.', 'Your creatures can leave with you.', 'Press V in Hollow Vigil to call one.']
        : ['FIND THE CINDER GRUNT.', 'He is at the back of Damp Hollow Cave.', 'Catch creatures. Beat trainers. Go in strong.'];
      for (let i = 0; i < lines.length; i++) text(lines[i], 218, 34 + i * 15, 8, C.ink);
    }
    text('ESC = BACK   ENTER = PICK', W - 24, H - 22, 7, 'rgba(20,40,24,0.75)', 'right');
  }

  function drawTouchPad() {
    if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return;
    const x = 88, y = 292;
    rect(x - 42, y - 14, 84, 28, 'rgba(10,20,12,0.34)');
    rect(x - 14, y - 42, 28, 84, 'rgba(10,20,12,0.34)');
    text('\u25C0', x - 34, y - 8, 12, '#d8f0c0');
    text('\u25B6', x + 22, y - 8, 12, '#d8f0c0');
    text('\u25B2', x - 4, y - 38, 10, '#d8f0c0');
    text('\u25BC', x - 4, y + 24, 10, '#d8f0c0');
    rect(534, 274, 52, 52, 'rgba(226,90,74,0.82)');
    text('A', 560, 292, 12, '#fff4e0', 'center');
    rect(468, 280, 44, 40, 'rgba(30,50,36,0.72)');
    text('B', 490, 292, 10, '#e8f0d8', 'center');
  }

  // ---------------------------------------------------------------- drawing: battle
  function drawBattle(g) {
    const b = battle;
    if (!b) return;
    const place = map ? map.name : '';
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#cfe8f4');
    grad.addColorStop(0.45, '#e8f0c8');
    grad.addColorStop(1, '#cfe3a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // distant hills
    for (let i = 0; i < 4; i++) {
      rect(i * 180 - 40, 74, 150, 50, '#b8d8a0');
      rect(i * 180 - 40, 74, 150, 5, '#c8e4b0');
    }
    rect(0, 196, W, H - 196, '#c2dc9a');
    // platforms
    for (let i = 0; i < 5; i++) {
      rect(430 - (130 - i * 16) / 2, 188 + i * 4, 130 - i * 16, 4, '#a8c882');
      rect(108 - (150 - i * 18) / 2, 224 + i * 4, 150 - i * 18, 4, '#a8c882');
    }

    const mine = myMon();
    const foe = foeMon();
    if (foe) {
      drawCreature(foe.sp, 400, 96 - (b.foeHurt > 0 ? 2 : 0), 96, { hurt: b.foeHurt > 0, flip: true });
    }
    if (mine) {
      drawCreature(mine.sp, 60, 126, 104, { hurt: b.mineHurt > 0 });
    }

    // who and where
    const label = b.kind === 'wild' ? 'A WILD CREATURE' : (b.opts.name || 'A TRAINER') + '  \u00B7  ' + place;
    text(label, W / 2, 6, 7, '#4a5a40', 'center');

    // foe panel
    if (foe) {
      box(20, 16, 244, 48, C.paper, C.ink);
      const s = SPECIES[foe.sp];
      text(s.name, 28, 20, 9, C.ink);
      text('LV ' + foe.lv, 224, 21, 7, C.ink, 'right');
      text(s.type.toUpperCase(), 28, 31, 6, s.dark);
      bar(28, 39, 172, 8, foe.hp, foe.maxHp, foe.hp / foe.maxHp > 0.4 ? '#5fb85a' : '#c85a4a', '#d8d0b0');
      text(foe.hp + '/' + foe.maxHp, 224, 50, 6, C.ink, 'right');
      if (b.foes.length > 1) {
        for (let i = 0; i < b.foes.length; i++) rect(28 + i * 9, 52, 6, 3, i > b.fi ? '#a8a08e' : (i === b.fi ? C.ink : '#4a4a4a'));
      }
    }
    // mine panel
    if (mine) {
      box(376, 148, 244, 52, C.paper, C.ink);
      const s = SPECIES[mine.sp];
      text(s.name, 384, 153, 9, C.ink);
      text('LV ' + mine.lv, 548, 154, 7, C.ink, 'right');
      bar(384, 168, 190, 9, mine.hp, mine.maxHp, mine.hp / mine.maxHp > 0.35 ? '#5fb85a' : '#c85a4a', '#d8d0b0');
      text(mine.hp + ' / ' + mine.maxHp, 576, 182, 7, C.ink, 'right');
      text(s.type.toUpperCase(), 384, 181, 6, s.dark);
    }

    // message window
    box(12, 236, 378, 112, C.paper, C.ink);
    const lines = wrap(b.msg || '', 46);
    for (let i = 0; i < Math.min(5, lines.length); i++) text(lines[i], 24, 248 + i * 15, 8, C.ink);
    if (b.phase === 'msg' && Math.floor(t * 3) % 2 === 0) text('\u25BC', 372, 326, 8, C.ink);

    if (b.phase === 'menu') {
      box(396, 236, 232, 112, C.cream2, C.ink);
      text('ORBS ' + state.orbs + '  POTIONS ' + state.potions, 620, 240, 6, '#6a7458', 'right');
      const list = actions();
      for (let i = 0; i < list.length; i++) {
        const y = 252 + i * 12;
        if (i === b.sel) rect(400, y - 2, 224, 12, 'rgba(60,80,50,0.22)');
        text((i === b.sel ? '\u25B6 ' : '  ') + list[i].label, 402, y, 7, C.ink);
      }
    }

    if (b.phase === 'over') {
      rect(0, 0, W, H, 'rgba(18,26,18,0.42)');
      box(140, 110, W - 280, 104, C.paper, C.ink);
      const title = b.result === 'WIN' ? 'YOU WIN!' : b.result === 'BLACKOUT' ? 'BLACKED OUT' : b.result === 'CAUGHT' ? 'CAUGHT!' : 'GOT AWAY';
      text(title, W / 2, 126, 18, C.ink, 'center');
      const sub = b.resultText || (b.kind === 'wild' ? 'THE WILD ' + SPECIES[b.foes[b.fi].sp].name + ' IS SAFE.' : 'THEY WILL REMEMBER YOU.');
      const parts = wrap(sub, 46);
      for (let i = 0; i < Math.min(2, parts.length); i++) text(parts[i], W / 2, 156 + i * 14, 8, C.ink, 'center');
      text('ENTER', W / 2, 190, 7, '#4a5a40', 'center');
    }
  }

  // ---------------------------------------------------------------- drawing: collection
  function drawCollection() {
    const g = GAME;
    rect(0, 0, W, H, 'rgba(6,10,8,0.86)');
    box(38, 24, W - 76, H - 48, 'rgba(16,22,18,0.96)', '#9fe86a');
    text('CREATURE COLLECTION', 54, 34, 13, '#9fe86a');
    text(state.mons.length + ' CAUGHT   ·   ORBS ' + state.orbs, W - 54, 38, 7, '#8fbf8a', 'right');

    // list
    const n = state.mons.length;
    if (!n) {
      text('NO CREATURES YET.', 60, 100, 10, '#c8d8c0');
      text('Equip the GAME BOY in the pack and catch one.', 60, 118, 7, '#8fbf8a');
    }
    const rows = Math.min(10, n);
    const start = Math.max(0, Math.min(csel - 5, Math.max(0, n - rows)));
    listStart = start;
    for (let i = 0; i < rows; i++) {
      const idx = start + i;
      const m = state.mons[idx];
      if (!m) continue;
      const y = 58 + i * 23;
      const cur = idx === csel;
      if (cur) { rect(50, y - 3, 316, 21, 'rgba(159,232,106,0.12)'); rect(50, y - 3, 2, 21, '#9fe86a'); }
      drawCreature(m.sp, 56, y - 2, 18, {});
      text(SPECIES[m.sp].name, 80, y, 8, cur ? '#eaffd0' : '#c8d8c0');
      text('LV ' + m.lv, 214, y, 7, '#9fbf9a');
      text('HP ' + m.hp + '/' + m.maxHp, 260, y, 7, m.hp > 0 ? '#9fbf9a' : '#c86a5a');
      if (ally && ally.uid === m.uid) text('OUT', 350, y, 6, '#9fe86a', 'right');
      else if (state.summon === m.uid) text('READY', 350, y, 6, '#ffd76a', 'right');
    }

    // details
    const sel = state.mons[clamp(csel, 0, Math.max(0, n - 1))];
    if (sel) {
      drawCreature(sel.sp, 404, 62, 72, {});
      text(SPECIES[sel.sp].name, 404, 142, 10, '#eaffd0');
      text('LV ' + sel.lv + '   ' + SPECIES[sel.sp].type.toUpperCase(), 404, 156, 7, '#8fbf8a');
      const note = wrap(SPECIES[sel.sp].note, 30);
      for (let i = 0; i < Math.min(3, note.length); i++) text(note[i], 404, 172 + i * 11, 7, '#c8d8c0');
      text('CALLED OUT:', 404, 210, 7, '#8fbf8a');
      const lines = wrap(ABILITY_TEXT[SPECIES[sel.sp].ability] || '', 26);
      for (let i = 0; i < lines.length; i++) text(lines[i], 404, 222 + i * 10, 7, '#ffd76a');
      text('HP ' + sel.hp + ' / ' + sel.maxHp, 404, 254, 7, '#c8d8c0');
    }

    // footer
    if (!state.grunt) {
      text('SUMMONING IS LOCKED  ·  BEAT THE CINDER GRUNT IN THE GAME BOY', W / 2, H - 44, 7, '#c8a45a', 'center');
    } else {
      text('ENTER  SUMMON OR DISMISS   ·   V / ESC  CLOSE', W / 2, H - 44, 7, '#9fe86a', 'center');
    }
    text('Your creatures are kept when you close the game.', W / 2, H - 31, 6, '#6f8f72', 'center');
    if (g && g.mode !== 'play') text('', 0, 0, 6, '#000');
  }

  function drawSummonHud(g) {
    if (!g || g.mode !== 'play' || !state.mons.length) return;
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      const w = 148;
      rect(8, H - 26, w, 16, 'rgba(8,14,10,0.62)');
      text('CREATURES  ' + state.mons.length, 14, H - 22, 7, '#9fe86a');
      return;
    }
    const mon = monByUid(state.summon);
    if (!state.grunt) {
      text('V  CREATURES  ·  ' + state.mons.length + ' CAUGHT  ·  SUMMON LOCKED', 14, H - 12, 6, '#8a9a7a');
      return;
    }
    if (!mon) {
      text('V  CALL A CREATURE  ·  ' + state.mons.length + ' CAUGHT', 14, H - 12, 6, '#9fe86a');
      return;
    }
    const s = SPECIES[mon.sp];
    text('V  ' + s.name + ' LV ' + mon.lv + (ally ? '  ·  AT YOUR SIDE' : '  ·  READY'), 14, H - 12, 6, '#9fe86a');
  }

  function drawAlly(g) {
    if (!ally || ally.down > 0) return;
    for (const bm of ally.beams) {
      if (bm.kind === 'bolt') {
        const steps = 6;
        for (let i = 0; i < steps; i++) {
          const f = i / steps;
          const x = lerp(bm.x1, bm.x2, f) + (i % 2 ? 5 : -5);
          const y = lerp(bm.y1, bm.y2, f);
          rect(x, y, 2, 2, bm.color);
        }
      } else {
        const dx = bm.x2 - bm.x1, dy = bm.y2 - bm.y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const steps = Math.min(18, Math.floor(len / 8));
        for (let i = 0; i < steps; i++) {
          const f = i / steps;
          rect(bm.x1 + dx * f, bm.y1 + dy * f, 2, 2, bm.color);
        }
      }
    }
    const bob = Math.round(Math.sin(g.time * 5) * 1.5);
    drawCreature(ally.sp, ally.x - 13, ally.y - 30 + bob, 26, { hurt: ally.hurt > 0, flip: ally.face < 0 });
  }

  // ---------------------------------------------------------------- tick
  function tickGb(g, dt) {
    t += dt;
    if (!map) return;
    readTouch();

    if (battle) { tickBattle(g, dt); return; }

    if (dlg) {
      if (aPressed() || tappedAnywhere()) nextDlg();
      return;
    }

    if (menuOpen) {
      if (bPressed()) {
        if (menuView !== 'root') menuView = 'root';
        else menuOpen = false;
        say('miss');
        return;
      }
      if (menuView === 'root') {
        if (just.ArrowUp || just.KeyW) { menuSel = (menuSel + 3) % 4; say('swing'); }
        if (just.ArrowDown || just.KeyS) { menuSel = (menuSel + 1) % 4; say('swing'); }
        if (aPressed()) {
          if (menuSel === 0) { menuView = 'party'; say('swing'); }
          else if (menuSel === 1) { menuView = 'obj'; say('swing'); }
          else if (menuSel === 2) { leaveGb(g); return; }
          else { menuOpen = false; say('miss'); }
        }
      } else if (aPressed() || just.Enter) {
        menuView = 'root';
      }
      return;
    }

    if (bPressed() || just.KeyM) {
      menuOpen = true;
      menuView = 'root';
      menuSel = 0;
      say('swing');
      return;
    }

    if (aPressed() || just.KeyE) {
      if (interact()) return;
    }

    movePlayer(dt);
    checkWarp();
    if (!map) return;
    if (encT > 0) encT -= dt;

    // camera
    const targetX = clamp(hero.x - W / 2, 0, Math.max(0, map.w * T - W));
    const targetY = clamp(hero.y - H / 2, 0, Math.max(0, map.h * T - H));
    cam.x = lerp(cam.x, targetX, 1 - Math.pow(0.0005, dt));
    cam.y = lerp(cam.y, targetY, 1 - Math.pow(0.0005, dt));
  }

  function tickPlayerAlly(g, dt) {
    if (!ally) return;
    if (g.mode !== 'play') return;
    tickAlly(g, dt);
  }

  function drawGb() {
    if (battle) {
      drawBattle(GAME);
      return;
    }
    drawMap();
    drawHudGb();
    if (menuOpen) drawMenu();
    if (dlg) drawDlg();
    drawTouchPad();
  }

  // ---------------------------------------------------------------- main-game hooks
  function gameboyItem() {
    return {
      uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy',
      name: 'GAME BOY', effect: 'none', v: 0,
      desc: 'EQUIP TO ENTER  ·  YOUR CREATURES WAIT INSIDE'
    };
  }

  function syncRelic(g) {
    if (!g || !g.run || !g.run.inventory) return;
    if (!g.run.gbFound) return;
    for (const it of g.run.inventory) if (it && it.base === 'gameboy') return;
    g.run.inventory.push(gameboyItem());
  }

  // the event APIs live on window with a double underscore: __dragon, __rift...
  function eventBusy() {
    const names = ['dragon', 'pirates', 'hell', 'rift', 'past', 'hunter', 'ufo', 'sea',
      'valhalla', 'pizza', 'kraken', 'pelican', 'mimic', 'giant', 'leprechaun',
      'clover', 'bride', 'wasteland', 'rancor', 'godzilla', 'heaven'];
    for (const n of names) {
      const e = window['__' + n];
      if (!e) continue;
      if (e.active === true) return true;
      if (typeof e.stage === 'string' && e.stage && e.stage !== 'none' && e.stage !== 'idle') return true;
    }
    return false;
  }

  const baseOpenChest = openChest;
  openChest = function (g, c) {
    if (c && c.opened) return;          // an empty chest is not a new chance
    const hit = !!(g && g.run && !inGb && !g.run.gbFound && Math.random() < CHANCE);
    baseOpenChest(g, c);
    if (!hit || !g || !g.player || !g.run || g.mode !== 'play' || inGb || !g.level) return;
    if (disabled) return;
    if (eventBusy()) return;
    g.run.gbFound = true;
    g.run.inventory.push(gameboyItem());
    banner(g, 'A GAME BOY', 'OPEN THE PACK [TAB] AND EQUIP IT', '#9fe86a');
    say('pickup');
  };

  const baseEquipItem = equipItem;
  equipItem = function (g, it) {
    const open = !!(it && it.base === 'gameboy' && g && !inGb &&
      (g.mode === 'play' || g.mode === 'build' || g.mode === 'paused'));
    baseEquipItem(g, it);
    if (!open) return;
    enterGb(g);
  };

  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX) {
    const p = g && g.player;
    if (ally && !inGb && ally.tank && ally.hp > 0 && ally.down <= 0 && p && !p.dead) {
      const d = Math.hypot(ally.x - (p.x + 6), ally.y - (p.y + 10));
      if (d < 150) {
        const rest = Math.max(1, Math.round(dmg * 0.55));
        ally.hp = Math.max(0, ally.hp - Math.max(0, dmg - rest));
        ally.hurt = 0.2;
        floatText(g, ally.x, ally.y - 26, 'GUARD', '#9ad0ff', 7);
        if (ally.hp <= 0) {
          ally.down = 12;
          floatText(g, ally.x, ally.y - 30, 'DOWN', '#c8a45a', 7);
        }
        return baseDamagePlayer(g, rest, srcX);
      }
    }
    return baseDamagePlayer(g, dmg, srcX);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!inGb) drawAlly(g);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inGb) leaveGb(GAME);
    baseLoadLevel(i, fresh);
    if (ally) { ally.x = GAME.player ? GAME.player.x - 26 : ally.x; ally.y = GAME.player ? GAME.player.y - 4 : ally.y; }
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inGb) {
      g.time += dt;
      if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
      tickGb(g, dt);
      if (inGb) setBody('gb');
      endFrameInput();
      return;
    }

    if (collOpen) {
      tickCollection(g);
      endFrameInput();
      return;
    }

    if (g && g.run && (g.mode === 'play' || g.mode === 'build' || g.mode === 'paused')) {
      const now = g.time;
      if (now - lastSync > 1) {
        lastSync = now;
        syncRelic(g);
        syncLegacy(g);
      }
    }

    if (g && g.mode === 'play' && !g.player.dead) {
      if (just.KeyV) { openCollection(g); endFrameInput(); return; }
      if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI && mouse.justDown &&
        mouse.y > H - 30 && mouse.x < 170) {
        openCollection(g);
        endFrameInput();
        return;
      }
    }

    baseUpdate(dt);
    if (g && g.mode === 'play') tickPlayerAlly(g, dt);
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if (inGb) {
      drawGb();
      return;
    }
    baseRender();
    if (collOpen) drawCollection();
    drawSummonHud(g);
  };

  // ---------------------------------------------------------------- test api
  window.__gb = {
    get chance() { return CHANCE; },
    get active() { return inGb; },
    get map() { return map ? map.id : null; },
    get mapName() { return map ? map.name : null; },
    get hero() { return { x: Math.round(hero.x), y: Math.round(hero.y), dir: hero.dir }; },
    get mons() { return state.mons.map(function (m) { return { uid: m.uid, sp: m.sp, lv: m.lv, hp: m.hp, maxHp: m.maxHp }; }); },
    get count() { return state.mons.length; },
    get orbs() { return state.orbs; },
    get potions() { return state.potions; },
    get grunt() { return state.grunt; },
    get champion() { return state.champion; },
    get unlocked() { return !!state.grunt; },
    get found() { return !!(GAME.run && GAME.run.gbFound); },
    get summonUid() { return state.summon; },
    get summonName() { const m = monByUid(state.summon); return m ? SPECIES[m.sp].name : null; },
    get ally() { return ally ? { sp: ally.sp, lv: ally.lv, hp: ally.hp, tank: ally.tank } : null; },
    get battle() {
      if (!battle) return null;
      const foe = battle.foes[battle.fi];
      return {
        kind: battle.kind, phase: battle.phase, fi: battle.fi, foes: battle.foes.length,
        foe: foe ? { sp: foe.sp, lv: foe.lv, hp: foe.hp, maxHp: foe.maxHp } : null,
        mine: (function () { const m = myMon(); return m ? { sp: m.sp, lv: m.lv, hp: m.hp, maxHp: m.maxHp } : null; })(),
        result: battle.result
      };
    },
    get dialogue() { return dlg ? { name: dlg.name, line: dlg.lines[dlg.i], i: dlg.i } : null; },
    get collectionOpen() { return collOpen; },
    get species() { return Object.keys(SPECIES).map(function (k) { return SPECIES[k].name; }); },
    get disabled() { return disabled; },
    set disabled(v) { disabled = !!v; },

    enter: function () { return enterGb(GAME); },
    leave: function () { return leaveGb(GAME); },
    menu: function (on) { menuOpen = on !== false; menuView = 'root'; menuSel = 0; },
    talk: function (id) { return !!faceNpc(id) && interact(); },
    go: function (id, tx, ty) { if (!inGb) enterGb(GAME); setMap(id, tx, ty); return !!map; },
    encounter: function () { encT = 0; return encounter(1); },
    starter: function () { if (!state.starter) { const m = addMon('mossling', 5); state.starter = true; state.orbs += 8; saveState(); return m; } return null; },
    heal: function () { healAll(); return state.mons.length; },
    damageFoe: function (n) {
      if (!battle) return false;
      const foe = battle.foes[battle.fi];
      if (!foe) return false;
      foe.hp = Math.max(1, foe.hp - (n || 1));
      battle.foeHurt = 0.3;
      return foe.hp;
    },
    faintFoe: function () {
      if (!battle) return false;
      battle.foes[battle.fi].hp = 0;
      battle.foeHurt = 0.3;
      return true;
    },
    winNow: function () {
      if (!battle) return false;
      for (const f of battle.foes) f.hp = 0;
      finishBattle('win');
      return true;
    },
    loseNow: function () {
      if (!battle) return false;
      for (const m of state.mons) m.hp = 0;
      finishBattle('lose');
      return true;
    },
    choose: function (i) {
      if (!battle) return false;
      if (battle.phase === 'intro') battle.phase = 'menu';
      battle.sel = clamp(i | 0, 0, actions().length - 1);
      resolve();
      return true;
    },
    advance: function () { if (battle && battle.phase === 'msg') advanceMsg(); return true; },
    closeBattle: function () { if (battle) closeBattle(); return true; },
    orb: function () {
      if (!battle) return false;
      if (battle.phase === 'intro') battle.phase = 'menu';
      const list = actions();
      for (let i = 0; i < list.length; i++) if (list[i].kind === 'orb') { battle.sel = i; resolve(); return true; }
      return false;
    },
    run: function () {
      if (!battle) return false;
      if (battle.phase === 'intro') battle.phase = 'menu';
      const list = actions();
      for (let i = 0; i < list.length; i++) if (list[i].kind === 'run') { battle.sel = i; resolve(); return true; }
      return false;
    },
    fight: function (id) {
      const def = TRAINERS[id];
      if (!def) return false;
      return startBattle(id === 'grunt' ? 'grunt' : 'trainer',
        def.team.map(function (x) { return makeMon(x[0], x[1]); }),
        { trainer: id, name: def.name, reward: def.reward });
    },
    openPanel: function () { return openCollection(GAME); },
    closePanel: function () { closeCollection(); },
    pick: function (i) { csel = clamp(i | 0, 0, Math.max(0, state.mons.length - 1)); return true; },
    summon: function () { return toggleSummon(); },
    summonUid: function (uid) { return summonUid(uid); },
    dismiss: function () { return dismissAlly(); },
    forceGrunt: function () { state.grunt = true; saveState(); return true; },
    addMon: function (sp, lv) { return addMon(sp, lv); },
    speciesList: function () { return Object.keys(SPECIES); },
    storeKey: STORE,
    pos: function () { return map ? { map: map.id, tx: Math.floor(hero.x / T), ty: Math.floor(hero.y / T) } : null; },
    probe: function () {
      const tgt = (typeof nearestTarget === 'function' && GAME && GAME.player) ? nearestTarget(GAME) : null;
      return {
        mode: GAME ? GAME.mode : null, cd: ally ? ally.cd : null, down: ally ? ally.down : null,
        ally: ally ? ally.sp : null, target: tgt ? tgt.kind : null,
        boss: GAME && GAME.boss ? GAME.boss.hp : null, enemies: GAME ? GAME.enemies.length : 0
      };
    }
  };
})();
