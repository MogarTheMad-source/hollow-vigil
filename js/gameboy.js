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
  const GBIN = (typeof window !== 'undefined' && window.__GBIN) ? window.__GBIN : null;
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

  // ---------------------------------------------------------------- the catalogue
  // The long roster lives in js/gbdex.js: 158 base species, their evolutions,
  // 40 moves and four extra types. It is merged once, so every function in this
  // file keeps reading the same SPECIES, MOVES and TYPE_CHART objects.
  const DEX = (typeof window !== 'undefined' && window.__GBDEX) ? window.__GBDEX : null;
  if (DEX) {
    const dm = DEX.MOVES || {};
    for (const k in dm) if (!MOVES[k]) MOVES[k] = dm[k];
    Object.assign(SPECIES, DEX.SPECIES || {});
    const chart = DEX.TYPE_CHART || {};
    for (const k in chart) TYPE_CHART[k] = Object.assign({}, TYPE_CHART[k] || {}, chart[k]);
  }

  // The eight creatures from the first build of this world grow up too: one new
  // form each, so every creature that could be caught before has a future.
  const LEGACY = [
    ['emberling', 'emberlord', 'EMBERLORD', 'demon', 'flame', 'A furnace with a crown. It no longer purrs; it roars.'],
    ['sparkit', 'voltlynx', 'VOLTLYNX', 'quadruped', 'bolt', 'Storms follow it across the meadow like dogs.'],
    ['mossling', 'mosswarden', 'MOSSWARDEN', 'tree', 'leaf', 'Older than the wood. It counts the seasons by its rings.'],
    ['dewdrop', 'deepweller', 'DEEPWELLER', 'serpent', 'fin', 'A river that learned a name and kept it.'],
    ['pebblit', 'pebblord', 'PEBBLORD', 'golem', 'gem', 'A hillside stood up. It is in no hurry.'],
    ['zephyroo', 'skyroo', 'SKYROO', 'bird', 'wing', 'It has not landed since the day it grew up.'],
    ['nocturne', 'gloamking', 'GLOAMKING', 'ghost', 'mask', 'The dark puts on a face when it wants to be polite.'],
    ['ironmaw', 'ironwrought', 'IRONWROUGHT', 'robot', 'rune', 'A hinge that became a knight, one dent at a time.']
  ];
  for (const row of LEGACY) {
    const base = SPECIES[row[0]];
    if (!base || SPECIES[row[1]]) continue;
    SPECIES[row[1]] = {
      name: row[2], type: base.type,
      hp: base.hp + 6, atk: base.atk + 6, def: base.def + 5, spd: base.spd + 4,
      body: base.body, dark: base.dark, light: base.light, belly: base.belly,
      shape: row[3], mark: row[4], moves: base.moves.slice(0, 3), ability: base.ability,
      note: row[5], habitat: 'ruins', rarity: 3, art: 'dex', from: row[0]
    };
    base.evo = [{ to: row[1], lv: 18 }];
  }
  // The book's own pass ran before these forms existed, so repeat it here:
  // every creature ends with a body and crest of its own.
  if (DEX && DEX.MARKS) {
    const crestKeys = Object.keys(DEX.MARKS);
    const usedPairs = {};
    for (const id in SPECIES) {
      const s = SPECIES[id];
      let pair = s.shape + '|' + s.mark;
      if (usedPairs[pair]) {
        for (let i = 0; i < crestKeys.length; i++) {
          const alt = s.shape + '|' + crestKeys[i];
          if (!usedPairs[alt]) { s.mark = crestKeys[i]; pair = alt; break; }
        }
      }
      usedPairs[pair] = id;
    }
  }

  const OLD_WILD = { emberling: 'meadow', sparkit: 'meadow', mossling: 'forest', dewdrop: 'water', pebblit: 'cave', zephyroo: 'mountain', nocturne: 'cave', ironmaw: 'ruins' };
  for (const id in OLD_WILD) {
    const s = SPECIES[id];
    if (!s) continue;
    if (!s.habitat) s.habitat = OLD_WILD[id];
    if (!s.rarity) s.rarity = 2;
    // one drawing pipeline for every creature: the old eight included
    if (DEX) s.art = 'dex';
  }

  // ---------------------------------------------------------------- creature data
  const state = {
    v: 2, mons: [], orbs: 8, potions: 2, seen: {}, caught: {}, taken: {}, trainers: {},
    grunt: false, champion: false, summon: null, summon2: null, summon3: null, summon4: null, wins: 0, losses: 0,
    starter: false, pos: null, returnPos: null, legacy: {}
  };
  let nextUid = 1;

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  const MAXLV = 30;                  // the last level a creature can reach
  function maxHpOf(sp, lv) {
    const s = SPECIES[sp] || SPECIES.emberling;
    return 16 + s.hp + clamp(lv | 0, 1, MAXLV) * 4;
  }

  // the XP a creature must earn to reach the next level
  function xpNeed(lv) { return clamp(lv | 0, 1, MAXLV) * 18; }

  function makeMon(sp, lv, owner) {
    const level = clamp(lv | 0, 1, MAXLV);
    const hp = maxHpOf(sp, level);
    const spId = SPECIES[sp] ? sp : 'emberling';
    return {
      uid: nextUid++, sp: spId, lv: level, xp: 0, xpNext: xpNeed(level),
      hp, maxHp: hp, owner: whoN(owner || 1), ability: SPECIES[spId].ability || null, waitEvo: 0
    };
  }

  function fixMon(m) {
    if (!m || !SPECIES[m.sp]) return null;
    const lv = clamp(m.lv | 0, 1, MAXLV);
    const hp = clamp(Number(m.hp) || 0, 0, maxHpOf(m.sp, lv));
    return {
      uid: typeof m.uid === 'number' ? m.uid : nextUid++,
      sp: m.sp, lv, xp: Math.max(0, Number(m.xp) || 0), xpNext: lv >= MAXLV ? 0 : xpNeed(lv),
      hp: hp || (m.hp === 0 ? 0 : maxHpOf(m.sp, lv)),
      maxHp: maxHpOf(m.sp, lv),
      owner: whoN(Number(m.owner) || 1),
      waitEvo: Math.max(0, Number(m.waitEvo) || 0),
      ability: typeof m.ability === 'string' ? m.ability : (SPECIES[m.sp].ability || null)
    };
  }

  // the permanent world unlock: the boss fell, so the doorway stays open.
  // It lives in the run, which means it is saved with its own slot.
  function travelOpen(g) {
    const game = g || GAME;
    if (state.grunt) return true;
    return !!(game && game.run && (game.run.gbTravel || game.run.gbBoss));
  }

  function markTravel(g) {
    const game = g || GAME;
    if (!game || !game.run) return false;
    game.run.gbTravel = true;
    try { if (window.__save && window.__save.save) window.__save.save(); } catch (e) { /* no save */ }
    return true;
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
      state.caught = d.caught && typeof d.caught === 'object' ? d.caught : {};
      state.trainers = d.trainers && typeof d.trainers === 'object' ? d.trainers : {};
      state.legacy = d.legacy && typeof d.legacy === 'object' ? d.legacy : {};
      state.grunt = !!d.grunt;
      state.champion = !!d.champion;
      state.starter = typeof d.starter === 'string' ? d.starter : !!d.starter;
      if (d.returnPos && typeof d.returnPos.map === 'string') state.returnPos = d.returnPos;
      state.wins = Number(d.wins) || 0;
      state.losses = Number(d.losses) || 0;
      state.summon = typeof d.summon === 'number' ? d.summon : null;
      state.summon2 = typeof d.summon2 === 'number' ? d.summon2 : null;
      state.summon3 = typeof d.summon3 === 'number' ? d.summon3 : null;
      state.summon4 = typeof d.summon4 === 'number' ? d.summon4 : null;
      if (d.pos && typeof d.pos.map === 'string') state.pos = d.pos;
      if (state.grunt && GAME && GAME.run) GAME.run.gbTravel = true;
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

  function addMon(sp, lv, owner) {
    if (!SPECIES[sp]) return null;
    if (state.mons.length >= 30) return null;
    const m = makeMon(sp, lv, owner);
    state.mons.push(m);
    state.seen[sp] = true;
    state.caught[sp] = true;
    // catching a creature never calls it: the summon panel does that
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

  const SOLID = { '#': 1, 'B': 1, '~': 1, 'R': 1, 'S': 1, 'D': 1, ' ': 1, 'W': 1, 'T': 1, 'd': 1 };

  // ---------------------------------------------------------------- wild pools
  // Every base creature belongs to one place. Rarity turns into weight, so a
  // common one is seen often and a legendary almost never. The two starters you
  // did not pick are left out of every pool: they are not found in the grass.
  function pool(habitat, rareOnly) {
    const out = [];
    const chosen = (state && typeof state.starter === 'string') ? state.starter : '';
    const skip = (DEX && DEX.STARTERS) ? DEX.STARTERS : [];
    for (const id in SPECIES) {
      const s = SPECIES[id];
      if (!s || s.from) continue;
      if (skip.indexOf(id) >= 0) continue;
      if (habitat && s.habitat !== habitat) continue;
      const r = s.rarity || 2;
      if (rareOnly) { if (r < 4) continue; }
      const w = rareOnly ? 1 : (r <= 1 ? 6 : r === 2 ? 4 : r === 3 ? 2 : r === 4 ? 1 : 0);
      if (!w) continue;
      for (let i = 0; i < w; i++) out.push(id);
    }
    void chosen;
    return out.length ? out : ['emberling'];
  }

  function pickWild(tab) {
    const list = tab.mons || [];
    const rare = tab.rare || [];
    if (rare.length) {
      const odds = state.grunt ? 0.07 : 0.02;
      if (Math.random() < odds) return rare[Math.floor(Math.random() * rare.length)];
    }
    if (!list.length) return 'emberling';
    return list[Math.floor(Math.random() * list.length)];
  }

  function buildVillage() {
    const m = grid(26, 20, '.');
    border(m, '#');
    fill(m, 12, 2, 2, 17, '=');
    fill(m, 3, 9, 21, 2, '=');
    house(m, 3, 3, 5, 4);
    house(m, 18, 3, 5, 4);
    house(m, 4, 13, 5, 4);
    house(m, 18, 13, 5, 4);
    house(m, 14, 13, 4, 3);
    fill(m, 7, 7, 3, 2, '~');
    fill(m, 6, 11, 4, 2, ',');
    put(m, 0, 10, '=');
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
    m.table = { mons: pool('town'), lv: [2, 4], rate: 0.1 };
    m.warps = [
      { x: 12, y: 18, w: 2, h: 1, to: 'route', tx: 21, ty: 2 },
      { x: 0, y: 10, w: 1, h: 1, to: 'woods', tx: 2, ty: 12 }
    ];
    // every house in the village has a door you can walk through
    m.doors = [
      { tx: 5, ty: 6, to: 'center', into: true, label: 'CREATURE CENTER' },
      { tx: 20, ty: 6, to: 'lab', into: true, label: 'RESEARCH LAB' },
      { tx: 6, ty: 16, to: 'house', into: true, label: 'A HOUSE' },
      { tx: 20, ty: 16, to: 'shop', into: true, label: 'THE ORB SHOP' },
      { tx: 16, ty: 15, to: 'link', into: true, label: 'THE LINK STATION' }
    ];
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
    put(m, 42, 21, '=');
    put(m, 43, 21, 'D');
    put(m, 41, 21, '=');
    m.id = 'route';
    m.name = 'ROUTE ONE';
    m.spawn = { tx: 21, ty: 2 };
    m.table = { mons: pool('meadow'), rare: pool('meadow', 4), lv: [3, 6], rate: 0.15 };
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
    m.doors = [
      { tx: 42, ty: 14, to: 'cave', tx: 2, ty: 11, label: 'DAMP HOLLOW CAVE' },
      { tx: 6, ty: 19, to: 'dojo', into: true, label: 'THE DOJO' },
      { tx: 12, ty: 19, to: 'house2', into: true, label: 'A SMALL HOUSE' },
      { tx: 43, ty: 21, to: 'peaks', tx: 2, ty: 11, label: 'ASHEN PEAKS' }
    ];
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
    m.table = { mons: pool('cave'), rare: pool('cave', 4), lv: [5, 8], rate: 0.1 };
    m.npcs = [
      npc('grunt', 26, 16, 'left', 'grunt', 'CINDER GRUNT', scriptGrunt),
      npc('miner', 8, 16, 'right', 'village', 'LOST MINER', scriptMiner)
    ];
    m.items = [item('cavec', 24, 5, 'orb', 'A crate of orbs the gang left behind.')];
    m.doors = [{ tx: 1, ty: 11, to: 'route', tx: 41, ty: 14, label: 'ROUTE ONE' }];
    return m;
  }

  // two more wild places, so the woods and the mountain have their own creatures
  function buildWoods() {
    const m = grid(30, 24, '.');
    border(m, '#');
    fill(m, 1, 11, 28, 2, '=');
    fill(m, 14, 3, 2, 9, '=');
    fill(m, 14, 18, 2, 5, '=');
    fill(m, 4, 4, 6, 4, ',');
    fill(m, 18, 5, 6, 4, ',');
    fill(m, 6, 16, 7, 4, ',');
    fill(m, 20, 15, 5, 4, ',');
    fill(m, 22, 8, 4, 3, '~');
    let seed = 31;
    const rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 90; i++) {
      const x = 1 + Math.floor(rnd() * (m.w - 2));
      const y = 1 + Math.floor(rnd() * (m.h - 2));
      if (tileAt(m, x, y) !== '.') continue;
      if (y >= 10 && y <= 12) continue;
      if (x >= 13 && x <= 16) continue;
      put(m, x, y, '#');
    }
    m.id = 'woods';
    m.name = 'MOSSBELL WOODS';
    m.spawn = { tx: 2, ty: 12 };
    m.table = { mons: pool('forest'), rare: pool('forest', 4), lv: [4, 8], rate: 0.16 };
    m.water = { mons: pool('water'), lv: [4, 9] };
    m.npcs = [npc('elm', 8, 9, 'down', 'village', 'WOODWARDEN ELM', scriptWoods)];
    m.items = [
      item('pond', 21, 10, 'pond', 'THE POND'),
      item('woodsign', 4, 12, 'sign', 'MOSSBELL WOODS. STAY ON THE PATH. THE GRASS BITES.')
    ];
    m.doors = [{ tx: 1, ty: 12, to: 'village', tx: 2, ty: 10, label: 'MOSSBELL VILLAGE' }];
    return m;
  }

  function buildPeaks() {
    const m = grid(26, 22, '.');
    border(m, '#');
    fill(m, 1, 10, 24, 2, '=');
    fill(m, 12, 3, 2, 8, '=');
    fill(m, 12, 17, 2, 4, '=');
    fill(m, 4, 4, 5, 4, 'R');
    fill(m, 18, 4, 5, 5, 'R');
    fill(m, 4, 15, 4, 4, 'R');
    fill(m, 19, 14, 4, 4, 'R');
    let seed = 53;
    const rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 40; i++) {
      const x = 1 + Math.floor(rnd() * (m.w - 2));
      const y = 1 + Math.floor(rnd() * (m.h - 2));
      if (tileAt(m, x, y) !== '.') continue;
      if (y >= 9 && y <= 12) continue;
      if (x >= 11 && x <= 14) continue;
      put(m, x, y, 'S');
    }
    m.id = 'peaks';
    m.name = 'ASHEN PEAKS';
    m.spawn = { tx: 2, ty: 11 };
    m.table = { mons: pool('mountain'), rare: pool('mountain', 4), lv: [7, 12], rate: 0.15 };
    m.npcs = [npc('scout', 9, 11, 'down', 'village', 'SCOUT BRISK', scriptScout)];
    m.items = [item('peaksign', 3, 10, 'sign', 'ASHEN PEAKS. STRONG CREATURES LIVE UP HERE. SO DO STORMS.')];
    m.doors = [{ tx: 1, ty: 11, to: 'route', tx: 42, ty: 21, label: 'ROUTE ONE' }];
    return m;
  }

  // the six interiors come from js/gbinteriors.js as plain data
  const INTERIOR_IDS = { center: 1, shop: 1, lab: 1, house: 1, house2: 1, dojo: 1, link: 1 };
  const ROLE_SCRIPT = {
    nurse: scriptCenter, clerk: scriptClerk, prof: scriptLab,
    keeper: scriptKeeper, kid: scriptKidHome, npc: scriptNeighbour, trainer: scriptDojo
  };

  function buildInterior(id) {
    const src = (typeof window !== 'undefined' && window.__GBMAPS) ? window.__GBMAPS[id] : null;
    if (!src) {
      const m = grid(13, 9, '=');
      border(m, 'B');
      put(m, 6, 8, 'D');
      m.id = id; m.name = 'A ROOM';
      m.exit = { tx: 6, ty: 8 }; m.spawn = { tx: 6, ty: 7 };
      m.npcs = []; m.items = [];
      m.doors = [{ tx: 6, ty: 8, home: true, label: 'OUTSIDE' }];
      return m;
    }
    const m = src({ grid: grid, put: put, fill: fill, border: border });
    m.npcs = (m.npcs || []).map(function (n, i) {
      return npc('i' + id + i, n.tx, n.ty, n.dir, n.role, n.name, ROLE_SCRIPT[n.role] || scriptNeighbour);
    });
    m.items = (m.items || []).map(function (it, i) {
      return item(id + '_s' + i, it.tx, it.ty, 'sign', it.msg);
    });
    // indoors: stone wall around the room and a board floor inside
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1) put(m, x, y, 'W');
        else if (tileAt(m, x, y) === 'B') put(m, x, y, 'T');
        else if (tileAt(m, x, y) === '=' || tileAt(m, x, y) === '.') put(m, x, y, 'I');
      }
    }
    put(m, m.exit.tx, m.exit.ty, 'd');
    m.doors = [{ tx: m.exit.tx, ty: m.exit.ty, home: true, label: 'OUTSIDE' }];
    m.table = null;
    return m;
  }

  const MAP_BUILD = { village: buildVillage, route: buildRoute, cave: buildCave, woods: buildWoods, peaks: buildPeaks };
  const MAPS = {};
  function getMap(id) {
    if (!MAPS[id]) {
      if (MAP_BUILD[id]) MAPS[id] = MAP_BUILD[id]();
      else if (INTERIOR_IDS[id]) MAPS[id] = buildInterior(id);
      else MAPS[id] = buildVillage();
    }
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
  // One creature body for each knight. Co-op players never share a summon:
  // each of the four knights keeps its own creature and its own output id.
  const allies = { 1: null, 2: null, 3: null, 4: null };
  function whoN(who) { return clamp(who | 0, 1, 4); }
  function allyOf(who) { return allies[whoN(who)]; }
  function setAlly(who, v) { allies[whoN(who)] = v; }
  function summonKey(who) { const w = whoN(who); return w === 1 ? 'summon' : ('summon' + w); }
  function playerFor(g, who) {
    if (!g) return null;
    const w = whoN(who);
    const party = window.__party;
    if (party && party.playerOf) return party.playerOf(g, w);
    if (w === 1) return g.player || null;
    return g['p' + w] || null;
  }
  let collOpen = false;
  let csel = 0;
  let listStart = 0;
  let travel = 0;
  let encT = 0;
  let fade = 0;
  let shopOpen = false;
  let shopSel = 0;
  let starterOpen = false;
  let starterSel = 0;
  let starterAsk = false;
  let evoBox = null;
  let pendingEvo = null;
  let gbToast = null;                // a level-up or travel notice inside the handheld
  let dexSel = 0;
  let dexTop = 0;
  let shopMsg = '';
  let shopMsgT = 0;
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
    cam.x = map.w * T <= W ? (map.w * T - W) / 2 : clamp(hero.x - W / 2, 0, map.w * T - W);
    cam.y = map.h * T <= H ? (map.h * T - H) / 2 : clamp(hero.y - H / 2, 0, map.h * T - H);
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
    if (GBIN) GBIN.reset();
    if (!state.starter) {
      startDlg('THE SMALL MACHINE', [
        'The screen swallows you whole.',
        'Tall grass, a dirt road, a village ahead.',
        'Three small creatures are waiting in a room with no door.',
        'One of them is yours. Pick well.',
        'ARROWS / PAD move  ·  ENTER / A talk  ·  ESC / B menu'
      ], function () { openStarter(); });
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
        travelOpen(g)
          ? 'PRESS V TO CALL A CREATURE  ·  GAME BOY IN THE PAUSE MENU RETURNS YOU'
          : 'YOUR CREATURES ARE KEPT  ·  EQUIP THE GAME BOY AGAIN',
        '#9fe86a');
    }
    setBody('play');
    say('level');
    return true;
  }

  // ---------------------------------------------------------------- input
  function aPressed() {
    return !!(just.Enter || just.KeyE || just.KeyZ || just.Space || touchA || (GBIN && GBIN.just('a')));
  }
  function bPressed() {
    return !!(just.Escape || just.KeyX || just.Backspace || touchB || (GBIN && GBIN.just('b')));
  }
  function menuPressed() {
    return !!(just.KeyM || (GBIN && (GBIN.just('start') || GBIN.just('select'))));
  }
  // menu steps: a key fires once, a pad repeats after a short wait
  function navUp() { return !!(just.ArrowUp || just.KeyW || (GBIN && GBIN.repeat('up'))); }
  function navDown() { return !!(just.ArrowDown || just.KeyS || (GBIN && GBIN.repeat('down'))); }
  function navLeft() { return !!(just.ArrowLeft || just.KeyA || (GBIN && GBIN.repeat('left'))); }
  function navRight() { return !!(just.ArrowRight || just.KeyD || (GBIN && GBIN.repeat('right'))); }
  function padState() {
    return (typeof window !== 'undefined' && window.__pad && window.__pad.state) ? window.__pad.state : null;
  }
  function heldLeft() {
    const p = padState();
    return !!(keys.KeyA || keys.ArrowLeft || (p && p.left) || (GBIN && GBIN.down('left')));
  }
  function heldRight() {
    const p = padState();
    return !!(keys.KeyD || keys.ArrowRight || (p && p.right) || (GBIN && GBIN.down('right')));
  }
  function heldUp() {
    const p = padState();
    return !!(keys.KeyW || keys.ArrowUp || (p && p.up) || (GBIN && GBIN.down('up')));
  }
  function heldDown() {
    const p = padState();
    return !!(keys.KeyS || keys.ArrowDown || (p && p.down) || (GBIN && GBIN.down('down')));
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
    const sp = pickWild(tab);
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
      if (door.home) {
        // back out the way you came in, standing on the same doorstep
        const b = state.returnPos || { map: 'village', tx: 12, ty: 15 };
        setMap(b.map, b.tx, b.ty);
      } else {
        const ft = feetTile();
        // the hero is already on the doorstep: come back to this same tile
        state.returnPos = { map: map.id, tx: ft.tx, ty: ft.ty };
        saveState();
        if (door.into) setMap(door.to);
        else setMap(door.to, door.tx, door.ty);
      }
      fade = 0.34;
      say('jump');
      return true;
    }
    const obj = closestObj();
    if (!obj) return false;
    if (obj.kind === 'pond') {
      if (!firstAlive()) { startDlg('EMPTY HANDS', ['You have no creature to send out.']); return true; }
      const wtab = (map && map.water) ? map.water : { mons: pool('water'), lv: [4, 9] };
      const wsp = wtab.mons[Math.floor(Math.random() * wtab.mons.length)];
      const wlv = wtab.lv[0] + Math.floor(Math.random() * (wtab.lv[1] - wtab.lv[0] + 1));
      state.seen[wsp] = true;
      startDlg('THE POND', ['Something ripples under the surface.', 'You call your creature to the edge.'], function () {
        startBattle('wild', [makeMon(wsp, wlv)], {});
      });
      return true;
    }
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
        'But first: three creatures are waiting. One of them is yours.',
        'Look at all three. Then choose. You cannot have two.'
      ], function () { openStarter(); });
      void g;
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

  // ---------------------------------------------------------------- the keepers
  const SHOP = [
    { name: '5 ORBS', gold: 150, give: function () { state.orbs = Math.min(99, state.orbs + 5); } },
    { name: '12 ORBS', gold: 320, give: function () { state.orbs = Math.min(99, state.orbs + 12); } },
    { name: '2 POTIONS', gold: 200, give: function () { state.potions = Math.min(99, state.potions + 2); } },
    { name: 'FULL HEAL', gold: 80, give: function () { healAll(); } }
  ];

  function goldOf() {
    return (GAME && GAME.run && GAME.run.gold) ? Math.max(0, Math.round(GAME.run.gold)) : 0;
  }

  function spendGold(n) {
    if (!GAME || !GAME.run) return false;
    if (goldOf() < n) return false;
    GAME.run.gold -= n;
    try { if (window.__save && window.__save.save) window.__save.save(); } catch (e) { /* no save */ }
    return true;
  }

  function scriptCenter() {
    healAll();
    say('flask');
    startDlg('NURSE WREN', [
      'Every creature on your list is mended.',
      'No coin. A hurt creature is a locked door.',
      'Come back whenever the road is unkind.'
    ]);
  }

  function scriptClerk() {
    shopOpen = true;
    shopSel = 0;
    say('pickup');
  }

  function scriptLab() {
    const first = state.mons[0];
    const sp = first ? SPECIES[first.sp] : null;
    const lines = [
      'PROFESSOR ALDER, at your service.',
      'A creature grows with every fight.',
      'At the right level it can change shape. We call it evolution.',
      'If it asks and you say later, it will ask again next level.',
      'Habitats matter: woods, caves, mountains and water keep different creatures.'
    ];
    if (first && sp) {
      const ev = nextEvo(first);
      if (ev) lines.push(sp.name + ' WILL CHANGE AT LV ' + ev.lv + '.');
      else lines.push(sp.name + ' HAS REACHED ITS LAST FORM.');
    }
    startDlg('PROFESSOR ALDER', lines);
  }

  function scriptKeeper() {
    if (state.taken.homeGift) { startDlg('KEEPER MOSS', ['The kettle is on. Sit a while.']); return; }
    state.taken.homeGift = true;
    state.potions = Math.min(99, state.potions + 2);
    saveState();
    startDlg('KEEPER MOSS', [
      'You are the one from the small machine?',
      'Take these two potions. The cave is not gentle.',
      'My boy went up the peaks and came back with a bird that talks. Imagine.'
    ], null);
  }

  function scriptKidHome() {
    startDlg('TILLY', [
      'The peak creatures are stronger but they are not unfair.',
      'Bring something that hits water hard.',
      'And if a big rock looks at you, that is a creature. Run or catch it.'
    ]);
  }

  function scriptNeighbour() {
    startDlg('OLD BRAMBLE', [
      'Before the Grunt, before the machine, this was just a road.',
      'Everything with a name came from somewhere.',
      'The book in your menu remembers all of them. Even the ones you only saw.'
    ]);
  }

  function scriptDojo() {
    if (!firstAlive()) { startDlg('DOJO MASTER', ['No creature, no lesson.']); return; }
    const lv = Math.max(3, Math.round(teamLevel()));
    const picks = pool('meadow');
    const a = picks[Math.floor(Math.random() * picks.length)];
    const b = picks[Math.floor(Math.random() * picks.length)];
    startDlg('DOJO MASTER', [
      'Training is free. Losing is also free.',
      'Two of mine, level ' + lv + '. No orbs change hands.',
      'Ready?'
    ], function () {
      startBattle('trainer', [makeMon(a, lv), makeMon(b, lv)], { name: 'DOJO MASTER', reward: {} });
    });
  }

  function scriptWoods() {
    startDlg('WOODWARDEN ELM', [
      'The woods keep their own creatures. So does the pond.',
      'Stand at the water and press the talk button. Something will answer.',
      'Nothing here is a copy of anything else. Look closely.'
    ]);
  }

  function scriptScout() {
    startDlg('SCOUT BRISK', [
      'Rare things live high up. I have seen three and caught none.',
      'Since the Grunt fell, the rare ones come out more often.',
      'Bring orbs. Bring many.'
    ]);
  }

  function teamLevel() {
    if (!state.mons.length) return 5;
    let n = 0;
    for (const m of state.mons) n += m.lv;
    return n / state.mons.length;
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
      partySel: 0, partyTop: 0, forced: false,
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
    if (state.mons.length > 1) out.push({ kind: 'switch', label: 'CREATURES  (' + aliveCount() + '/' + state.mons.length + ')' });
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
    } else if (a.kind === 'switch') {
      openBattleParty(false);
      return;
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
      if (aliveOther(mine.uid)) after = function () { openBattleParty(true); };
      else after = function () { finishBattle('lose'); };
    }
    queueLines(lines, after);
  }

  function nextAlive(fromIdx) {
    for (const m of state.mons) if (m.hp > 0) return m;
    return null;
  }

  function aliveOther(uid) {
    for (const m of state.mons) if (m.hp > 0 && m.uid !== uid) return m;
    return null;
  }

  function aliveCount() {
    let n = 0;
    for (const m of state.mons) if (m.hp > 0) n++;
    return n;
  }

  // ---------------------------------------------------------------- switching
  // A switch costs the turn: the new creature takes the enemy's answer. HP,
  // level and every spent resource travel with the creature untouched.
  function partyRows() { return Math.min(5, Math.max(1, state.mons.length)); }

  function battleTopRow() {
    const b = battle;
    const n = state.mons.length;
    const rows = partyRows();
    const top = clamp(b ? b.partyTop : 0, 0, Math.max(0, n - rows));
    if (!b) return top;
    if (b.partySel < top) b.partyTop = b.partySel;
    else if (b.partySel >= top + rows) b.partyTop = b.partySel - rows + 1;
    return clamp(b.partyTop, 0, Math.max(0, n - rows));
  }

  function openBattleParty(forced) {
    const b = battle;
    if (!b) return false;
    b.phase = 'party';
    b.forced = !!forced;
    const rows = partyRows();
    let first = -1;
    for (let i = 0; i < state.mons.length; i++) {
      const m = state.mons[i];
      if (m.hp <= 0) continue;
      if (!forced && m.uid === b.active) continue;
      first = i;
      break;
    }
    b.partySel = first >= 0 ? first : 0;
    b.partyTop = clamp(b.partySel - rows + 1, 0, Math.max(0, state.mons.length - rows));
    b.msg = forced ? 'WHO STEPS IN?' : 'CHOOSE A CREATURE.';
    b.msgT = 0;
    say('swing');
    return true;
  }

  function battleSwitchTo(uid) {
    const b = battle;
    if (!b) return false;
    const next = monByUid(uid);
    const old = myMon();
    const foe = foeMon();
    if (!next || !old || next.hp <= 0) return false;
    if (next.uid === old.uid) return false;
    b.active = next.uid;
    b.mineHurt = 0;
    b.forced = false;
    const lines = ['COME BACK, ' + SPECIES[old.sp].name + '!', 'GO! ' + SPECIES[next.sp].name + '!'];
    if (foe && foe.hp > 0) enemyAct(lines);
    let after = null;
    if (next.hp <= 0) {
      lines.push(SPECIES[next.sp].name + ' FAINTED!');
      if (aliveOther(next.uid)) after = function () { openBattleParty(true); };
      else after = function () { finishBattle('lose'); };
    }
    queueLines(lines, after);
    say('swing');
    return true;
  }

  function pickPartyMember(idx) {
    const b = battle;
    const m = state.mons[clamp(idx | 0, 0, Math.max(0, state.mons.length - 1))];
    if (!b || !m) return false;
    if (m.hp <= 0) {
      b.msg = SPECIES[m.sp].name + ' HAS NO STRENGTH LEFT.';
      b.msgT = 0;
      say('miss');
      return false;
    }
    if (m.uid === b.active) {
      b.msg = b.forced ? 'THAT CREATURE IS DOWN.' : (SPECIES[m.sp].name + ' IS ALREADY OUT.');
      b.msgT = 0;
      say('miss');
      return false;
    }
    if (b.forced) {
      b.active = m.uid;
      b.mineHurt = 0;
      b.forced = false;
      queueLines(['GO! ' + SPECIES[m.sp].name + '!'], null);
      say('swing');
      return true;
    }
    return battleSwitchTo(m.uid);
  }

  function cancelBattleParty() {
    const b = battle;
    if (!b || b.forced) return false;
    b.phase = 'menu';
    b.forced = false;
    b.sel = 0;
    b.msg = 'WHAT WILL ' + SPECIES[myMon().sp].name + ' DO?';
    b.msgT = 0;
    say('miss');
    return true;
  }

  // every win feeds the creature that fought. The bar and the level-up
  // message read the same numbers that are written to the save.
  function awardXp(mon, amount) {
    if (!mon) return { gain: 0, levels: 0, capped: false };
    const gain = Math.max(0, Math.round(amount || 0));
    let levels = 0;
    let capped = false;
    mon.xp = Math.max(0, (mon.xp | 0) + gain);
    while (mon.lv < MAXLV && mon.xp >= xpNeed(mon.lv)) {
      mon.xp -= xpNeed(mon.lv);
      mon.lv++;
      const old = mon.maxHp;
      mon.maxHp = maxHpOf(mon.sp, mon.lv);
      mon.hp = Math.min(mon.maxHp, mon.hp + (mon.maxHp - old) + 6);
      levels++;
      if (mon.waitEvo && mon.lv > mon.waitEvo) mon.waitEvo = 0;
    }
    if (mon.lv >= MAXLV) { mon.xp = 0; if (levels) capped = true; }
    mon.xpNext = mon.lv >= MAXLV ? 0 : xpNeed(mon.lv);
    if (levels) {
      gbToast = {
        text: SPECIES[mon.sp].name + ' REACHED LV ' + mon.lv + (capped ? '  ·  MAX LEVEL' : ''),
        sub: 'HP ' + mon.hp + ' / ' + mon.maxHp + '  ·  ATK ' + SPECIES[mon.sp].atk + '  ·  DEF ' + SPECIES[mon.sp].def,
        t: 3.2, uid: mon.uid
      };
    }
    return { gain, levels, capped };
  }

  function finishBattle(kind) {
    const b = battle;
    if (!b) return;
    const mine = myMon();
    const foe = b.foes[b.fi] || b.foes[b.foes.length - 1];

    if (kind === 'win') {
      state.wins++;
      const bossFight = !!(b.opts.trainer === 'grunt' || b.opts.trainer === 'gym');
      const gain = 10 + foe.lv * 5 + (bossFight ? 40 : 0);
      if (mine) {
        const got = awardXp(mine, gain);
        b.xpGain = got.gain;
        b.levelUps = got.levels;
        b.resultText = got.levels
          ? (SPECIES[mine.sp].name + ' GREW TO LV ' + mine.lv + '!' +
            (mine.lv >= MAXLV ? '  MAX LEVEL.' : '  ' + mine.xp + ' / ' + xpNeed(mine.lv) + ' XP.'))
          : (SPECIES[mine.sp].name + ' GAINED ' + got.gain + ' XP  ·  ' +
            (mine.lv >= MAXLV ? 'MAX LEVEL' : mine.xp + ' / ' + xpNeed(mine.lv)));
        if (got.levels) {
          const ev = evoReady(mine);
          if (ev) pendingEvo = { uid: mine.uid, to: ev.to };
        }
      }
      if (b.opts.trainer) {
        const id = b.opts.trainer;
        state.trainers[id] = true;
        const rw = b.opts.reward || {};
        if (rw.orbs) state.orbs = Math.min(99, state.orbs + rw.orbs);
        if (rw.potions) state.potions = Math.min(99, state.potions + rw.potions);
        if (id === 'grunt') {
          state.grunt = true;
          markTravel(GAME);
        }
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
        'In Hollow Vigil, press Q for your summons, or V for the collection.',
        'The door between the worlds is open. Use the GAME BOY in the pause screen.'
      ]);
      saveState();
      markTravel(GAME);
      if (GAME) banner(GAME, 'CREATURES ANSWER YOU', 'PRESS V IN HOLLOW VIGIL  ·  THE WORLDS ARE LINKED', '#9fe86a');
    }
    if (pendingEvo) {
      const pe = pendingEvo;
      pendingEvo = null;
      openEvo(pe.uid, pe.to);
    }
  }

  function tickBattle(g, dt) {
    const b = battle;
    if (!b) return;
    b.t += dt;
    if (b.foeHurt > 0) b.foeHurt -= dt;
    if (b.mineHurt > 0) b.mineHurt -= dt;

    if (TOUCH_UI && mouse.justDown) {
      // tap a party row, or tap the message box to move on
      if (b.phase === 'party') {
        const row = Math.floor((mouse.y - 250) / 15);
        if (mouse.x > 396 && mouse.x < 628 && row >= 0 && row < partyRows()) {
          battle.partySel = battleTopRow() + row;
          pickPartyMember(battle.partySel);
        }
        return;
      }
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

    if (b.phase === 'party') {
      const n = state.mons.length;
      if (navUp()) { b.partySel = (b.partySel + n - 1) % n; say('swing'); }
      if (navDown()) { b.partySel = (b.partySel + 1) % n; say('swing'); }
      if (aPressed()) { pickPartyMember(b.partySel); return; }
      if (bPressed()) { cancelBattleParty(); return; }
      return;
    }

    if (b.phase === 'menu') {
      const n = actions().length;
      if (navUp()) { b.sel = (b.sel + n - 1) % n; say('swing'); }
      if (navDown()) { b.sel = (b.sel + 1) % n; say('swing'); }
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

  function summonUid(uid, who) {
    // a caught creature is yours at once. The boss only opens the door between
    // the worlds; it never keeps a creature in its ball.
    // a creature that went down in this run waits for the next one
    if (window.__companion && window.__companion.down && window.__companion.down('gb:' + uid)) return false;
    const mon = monByUid(uid);
    if (!mon) return false;
    const g = GAME;
    const w = whoN(who);
    const p = playerFor(g, w);
    if (!g || !p || inGb) return false;
    state[summonKey(w)] = uid;
    saveState();
    setAlly(w, {
      uid: mon.uid, sp: mon.sp, lv: mon.lv, who: w, owner: mon.owner,
      x: p.x - 26, y: p.y - 4, face: p.face || 1,
      hpMax: creatureHp(mon.lv), hp: creatureHp(mon.lv),
      cd: 1.1, t: 0, tank: SPECIES[mon.sp].ability === 'guard',
      beams: [], down: 0, guardT: 2.5, hurt: 0
    });
    banner(g, SPECIES[mon.sp].name + ' ANSWERS', 'IT FIGHTS AT YOUR SIDE', '#9fe86a');
    say('cast');
    spark(g, p.x + p.w / 2, p.y + p.h / 2, 16, SPECIES[mon.sp].light, 120, 0.5);
    return true;
  }

  // a creature that fights in the world needs enough health to stay a while
  function creatureHp(lv) { return 36 + (lv | 0) * 7; }

  function dismissAlly(who) {
    const w = whoN(who);
    const ally = allyOf(w);
    if (!ally) return false;
    const g = GAME;
    spark(g, ally.x, ally.y - 10, 10, '#9fe86a', 90, 0.4);
    setAlly(w, null);
    state[summonKey(w)] = null;
    saveState();
    banner(g, 'CREATURE DISMISSED', w === 1 ? 'R CALLS ANOTHER  ·  V TO BROWSE' : ('PLAYER ' + w + ' CAN CALL ANOTHER'), '#8c929e');
    return true;
  }

  // the collection panel's ENTER: one system, so it goes through the panel's list
  function toggleSummon(who) {
    if (!state.mons.length) return false;
    const w = whoN(who);
    const mon = state.mons[clamp(csel, 0, state.mons.length - 1)];
    if (!mon) return false;
    if (window.__summon && window.__summon.summonCreature) {
      return !!window.__summon.summonCreature(mon.uid, w);
    }
    const ally = allyOf(w);
    if (ally && ally.uid === mon.uid) return dismissAlly(w);
    return summonUid(mon.uid, w);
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
      toggleSummon();
      return;
    }
    if (just.Escape || just.KeyV || just.KeyX) closeCollection();
  }

  // ---------------------------------------------------------------- ally combat
  function nearestTarget(g, who) {
    let best = null, bd = 340;
    const p = playerFor(g, who);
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

  function hurtTarget(g, tgt, dmg, color, who) {
    if (!tgt) return;
    const obj = tgt.obj;
    const wasAlive = !!(obj && !obj.dead);
    if (tgt.kind === 'boss') {
      if (typeof damageBoss === 'function') damageBoss(g, obj, dmg, obj.x + obj.w / 2, false);
    } else if (typeof damageEnemy === 'function') {
      damageEnemy(g, obj, dmg, obj.x + obj.w / 2, false);
    }
    spark(g, tgt.x, tgt.y, 10, color || '#ffd06a', 140, 0.4);
    // the creature that lands the last blow learns from it, in Hollow Vigil too
    if (wasAlive && obj && obj.dead) {
      const ally = allyOf(who || 1);
      const mon = ally ? monByUid(ally.uid) : null;
      if (mon) {
        const got = awardXp(mon, tgt.kind === 'boss' ? 70 + mon.lv * 4 : 10 + mon.lv * 2);
        mon.hp = Math.max(0, Math.min(mon.maxHp, mon.hp));
        saveState();
        if (got.levels) {
          if (ally) { ally.lv = mon.lv; ally.hpMax = creatureHp(mon.lv); }
          if (g) banner(g, SPECIES[mon.sp].name + ' GREW TO LV ' + mon.lv,
            'HP ' + mon.hp + '/' + mon.maxHp + '  ·  ' + (mon.lv >= MAXLV ? 'MAX LEVEL' : (mon.xp + ' / ' + xpNeed(mon.lv) + ' XP')),
            '#9fe86a');
        } else if (g && typeof floatText === 'function') {
          floatText(g, obj.x + obj.w / 2, obj.y - 14, '+' + got.gain + ' XP', '#9fe86a', 7);
        }
      }
    }
  }

  function fireAbility(g, who) {
    const w = whoN(who);
    const ally = allyOf(w);
    if (!ally) return;
    const mon = monByUid(ally.uid);
    if (!mon) { setAlly(w, null); return; }
    const ab = SPECIES[mon.sp].ability;
    const lv = mon.lv;
    const p = playerFor(g, w);
    if (!p) return;

    if (ab === 'heal') {
      if (p.hp < p.maxHp) {
        const h = 4 + Math.round(lv * 0.9);
        if (w === 1 && typeof healPlayer === 'function') healPlayer(g, h);
        else if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + h);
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
    const tgt = nearestTarget(g, w);
    if (!tgt) { ally.cd = 0.6; return; }

    if (ab === 'bolt') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.1), '#fff6a0', w);
      let second = null, bd = 150;
      for (const e of g.enemies) {
        if (!e || e.dead || e === tgt.obj) continue;
        const d = Math.hypot(e.x + e.w / 2 - tgt.x, e.y + e.h / 2 - tgt.y);
        if (d < bd) { bd = d; second = { kind: 'enemy', obj: e, x: e.x + e.w / 2, y: e.y + e.h / 2 }; }
      }
      if (second) hurtTarget(g, second, 2 + Math.round(lv * 0.6), '#fff6a0', w);
      ally.beams.push({ x1: ally.x, y1: ally.y - 12, x2: tgt.x, y2: tgt.y, t: 0.28, color: '#fff6a0', kind: 'bolt' });
      ally.cd = 2.9;
    } else if (ab === 'flame') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.3), '#ffb35c', w);
      ally.beams.push({ x1: ally.x, y1: ally.y - 12, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#ffb35c', kind: 'line' });
      ally.cd = 2.7;
    } else if (ab === 'lash') {
      hurtTarget(g, tgt, 4 + Math.round(lv * 1.2), '#9fe86a', w);
      ally.beams.push({ x1: ally.x, y1: ally.y - 10, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#9fe86a', kind: 'line' });
      ally.cd = 3.0;
    } else if (ab === 'dive') {
      hurtTarget(g, tgt, 5 + Math.round(lv * 1.5), '#d8f6ff', w);
      ally.beams.push({ x1: ally.x, y1: ally.y - 30, x2: tgt.x, y2: tgt.y, t: 0.22, color: '#d8f6ff', kind: 'line' });
      ally.cd = 3.3;
    } else if (ab === 'drain') {
      hurtTarget(g, tgt, 3 + Math.round(lv * 1.0), '#c0a8ff', w);
      const h = 2 + Math.round(lv * 0.3);
      if (p.hp < p.maxHp && typeof healPlayer === 'function') {
        if (w === 1) healPlayer(g, h);
        else p.hp = Math.min(p.maxHp, p.hp + h);
      }
      ally.beams.push({ x1: ally.x, y1: ally.y - 10, x2: tgt.x, y2: tgt.y, t: 0.25, color: '#c0a8ff', kind: 'line' });
      ally.cd = 3.0;
    } else {
      hurtTarget(g, tgt, 6 + Math.round(lv * 1.8), '#ffd06a', w);
      ally.beams.push({ x1: ally.x, y1: ally.y - 8, x2: tgt.x, y2: tgt.y, t: 0.3, color: '#ffd06a', kind: 'line' });
      ally.cd = 4.0;
      if (g.shake !== undefined) g.shake = Math.min(9, g.shake + 3);
    }
    say('cast');
  }

  function tickAlly(g, dt, who) {
    const w = whoN(who);
    const ally = allyOf(w);
    if (!ally) return;
    if (ally.dead) return;                 // a defeated creature fights no more
    const p = playerFor(g, w);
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
    if (ally.cd <= 0) fireAbility(g, w);
  }

  // ---------------------------------------------------------------- starters
  function starters() {
    const list = (DEX && DEX.STARTERS) ? DEX.STARTERS.slice(0, 3) : ['mossling', 'emberling', 'dewdrop'];
    return list.filter(function (id) { return !!SPECIES[id]; });
  }

  function openStarter() {
    starterOpen = true;
    starterSel = 0;
    starterAsk = false;
    say('level');
  }

  function chooseStarter(id) {
    if (!SPECIES[id] || state.starter) return false;
    const m = addMon(id, 5);
    if (!m) return false;
    state.starter = id;
    state.orbs = Math.min(99, state.orbs + 8);
    state.potions = Math.min(99, state.potions + 2);
    saveState();
    starterOpen = false;
    starterAsk = false;
    banner(GAME, SPECIES[id].name + ' IS YOURS', 'ORBS 8  ·  POTIONS 2  ·  THE OTHER TWO STAY WILD', '#9fe86a');
    say('pickup');
    startDlg('PROFESSOR ALDER', [
      'A good choice. It chose you back, which is rarer.',
      'Weaken a wild one before you throw. A fainted creature stays wild.',
      'The other two will not come to you. That is what a first choice means.'
    ]);
    return true;
  }

  function tickStarter() {
    const n = starters().length;
    if (!n) { starterOpen = false; return; }
    if (navLeft()) { starterSel = (starterSel + n - 1) % n; starterAsk = false; say('swing'); }
    if (navRight()) { starterSel = (starterSel + 1) % n; starterAsk = false; say('swing'); }
    if (bPressed()) {
      if (starterAsk) { starterAsk = false; say('miss'); }
      return;
    }
    if (!aPressed()) return;
    if (!starterAsk) { starterAsk = true; say('swing'); return; }
    chooseStarter(starters()[starterSel]);
  }

  function statBar(x, y, w, v, max, col) {
    rect(x, y, w, 5, 'rgba(20,32,20,0.16)');
    rect(x, y, Math.max(2, Math.round(w * Math.min(1, v / max))), 5, col);
  }

  // one XP bar, drawn the same way in the collection, the party and the battle
  function drawXpBar(x, y, w, mon, opts) {
    const o = opts || {};
    if (!mon) return null;
    const maxed = mon.lv >= MAXLV;
    const need = xpNeed(mon.lv);
    const ratio = maxed ? 1 : clamp((mon.xp | 0) / Math.max(1, need), 0, 1);
    const h = o.h || 6;
    rect(x, y, w, h, o.track || 'rgba(20,32,20,0.20)');
    rect(x, y, Math.max(2, Math.round(w * ratio)), h, maxed ? (o.max || '#8a9a6a') : (o.color || '#5fb85a'));
    if (o.label !== false) {
      const label = maxed ? 'MAX LEVEL' : (mon.xp + ' / ' + need + ' XP  ·  ' + Math.round(ratio * 100) + '%');
      text(label, o.right ? x + w : x + w, y - (o.above || 10), o.size || 6, o.text || '#4a5a3a', 'right');
    }
    return { maxed, need, ratio };
  }

  function drawStarter() {
    if (!starterOpen) return;
    rect(0, 0, W, H, '#f4ecc8');
    for (let y = 0; y < H; y += 8) rect(0, y, W, 3, 'rgba(120,140,90,0.10)');
    text('CHOOSE YOUR FIRST CREATURE', W / 2, 14, 13, C.ink, 'center');
    text('THREE WERE LEFT FOR YOU. ONE WILL WALK OUT OF HERE.', W / 2, 33, 7, '#4a5a3a', 'center');
    const list = starters();
    for (let i = 0; i < list.length; i++) {
      const id = list[i], s = SPECIES[id];
      if (!s) continue;
      const x = 18 + i * 206, y = 46, w = 190, h = 226;
      const on = i === starterSel;
      box(x, y, w, h, on ? '#fffaf0' : C.paper, C.ink);
      if (on) {
        rect(x - 3, y - 3, w + 6, 3, '#e0a63a');
        rect(x - 3, y + h, w + 6, 3, '#e0a63a');
        rect(x - 3, y - 3, 3, h + 6, '#e0a63a');
        rect(x + w, y - 3, 3, h + 6, '#e0a63a');
      }
      drawCreature(id, x + 55, y + 8, 80, {});
      text(s.name, x + w / 2, y + 94, 10, s.dark, 'center');
      rect(x + 26, y + 110, w - 52, 12, s.body);
      text(String(s.type).toUpperCase(), x + w / 2, y + 112, 7, '#fffaf0', 'center');
      const note = wrap(s.note || '', 28).slice(0, 3);
      for (let k = 0; k < note.length; k++) text(note[k], x + 9, y + 130 + k * 9, 6, C.ink);
      statBar(x + 36, y + 168, 96, s.hp, 20, '#c05a5a'); text('HP', x + 10, y + 167, 6, C.ink);
      statBar(x + 36, y + 179, 96, s.atk, 20, '#c07a3a'); text('ATK', x + 8, y + 178, 6, C.ink);
      statBar(x + 36, y + 190, 96, s.def, 20, '#4a7ac8'); text('DEF', x + 8, y + 189, 6, C.ink);
      statBar(x + 36, y + 201, 96, s.spd, 20, '#4a9a5a'); text('SPD', x + 8, y + 200, 6, C.ink);
      const ev = s.evo && s.evo[0];
      text(ev ? 'GROWS AT LV ' + ev.lv : 'LAST FORM', x + w / 2, y + h - 14, 6, '#5a6a4a', 'center');
    }
    if (starterAsk) {
      const s = SPECIES[list[starterSel]] || {};
      rect(84, 284, 472, 34, '#fffaf0');
      rect(84, 284, 472, 2, '#e0a63a');
      rect(84, 316, 472, 2, '#e0a63a');
      text('TAKE ' + (s.name || 'IT') + '?    A = YES    B = LOOK AGAIN', W / 2, 294, 8, C.ink, 'center');
    } else {
      text('\u25C0   LEFT / RIGHT   \u25B6', W / 2, 288, 8, C.ink, 'center');
      text('A = CHOOSE    ' + (GBIN ? GBIN.label() : 'KEYS'), W / 2, 304, 7, '#4a5a3a', 'center');
    }
  }

  // ---------------------------------------------------------------- evolution
  function evoReady(mon) {
    const s = mon ? SPECIES[mon.sp] : null;
    if (!s || !s.evo || !s.evo.length) return null;
    for (const e of s.evo) {
      if (!SPECIES[e.to]) continue;
      if (mon.lv >= e.lv && mon.waitEvo !== e.lv) return e;
    }
    return null;
  }

  function nextEvo(mon) {
    const s = mon ? SPECIES[mon.sp] : null;
    if (!s || !s.evo || !s.evo.length) return null;
    let pick = null;
    for (const e of s.evo) {
      if (!SPECIES[e.to]) continue;
      if (!pick || e.lv < pick.lv) pick = e;
    }
    return pick;
  }

  function openEvo(uid, to) {
    if (!monByUid(uid) || !SPECIES[to]) return false;
    evoBox = { uid: uid, to: to, phase: 'ask', t: 0 };
    say('level');
    return true;
  }

  // the chosen one changes shape: same body, same level, new name and numbers
  function evolveMon(uid, to) {
    const m = monByUid(uid);
    if (!m || !SPECIES[to] || to === m.sp) return false;
    m.sp = to;
    m.maxHp = maxHpOf(to, m.lv);
    m.hp = Math.min(m.maxHp, Math.max(1, m.hp + 4));
    m.waitEvo = 0;
    state.seen[to] = true;
    state.caught[to] = true;
    saveState();
    return true;
  }

  function tickEvo() {
    const e = evoBox;
    if (!e) return;
    e.t += 0.016;
    if (e.phase === 'ask') {
      if (bPressed()) {
        const m = monByUid(e.uid);
        if (m) { m.waitEvo = (nextEvo(m) || {}).lv || 0; saveState(); }
        evoBox = null;
        startDlg('PROFESSOR ALDER', ['Later, then. It will ask again when it is ready.']);
        return;
      }
      if (aPressed()) { e.phase = 'anim'; e.t = 0; say('bossdie'); }
      return;
    }
    if (e.phase === 'anim') {
      if (e.t > 1.15) {
        evolveMon(e.uid, e.to);
        e.phase = 'done';
        e.t = 0;
        say('pickup');
      }
      return;
    }
    if (e.phase === 'done' && e.t > 0.8 && (aPressed() || bPressed())) {
      const m = monByUid(e.uid);
      evoBox = null;
      if (m) banner(GAME, SPECIES[m.sp].name + ' HAS EVOLVED', 'NEW FORM  ·  NEW MOVES  ·  SAME FRIEND', '#9fe86a');
    }
  }

  function drawEvo() {
    const e = evoBox;
    if (!e) return;
    const m = monByUid(e.uid);
    if (!m) { evoBox = null; return; }
    const oldS = SPECIES[m.sp], newS = SPECIES[e.to];
    rect(0, 0, W, H, '#101a12');
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W, y = (i * 53 + Math.floor(e.t * 40)) % H;
      rect(x, y, 2, 2, 'rgba(159,232,106,0.25)');
    }
    const cx = W / 2 - 70, cy = 52;
    if (e.phase === 'ask') {
      drawCreature(m.sp, cx, cy, 140, {});
      text('WHAT?', W / 2, 6, 11, '#9fe86a', 'center');
      text(oldS.name + ' IS READY TO CHANGE.', W / 2, 208, 10, C.cream, 'center');
      text('IT WILL BECOME ' + newS.name + '.', W / 2, 226, 8, '#cfe8b8', 'center');
      text('A = EVOLVE    B = LATER', W / 2, 254, 9, '#ffd76a', 'center');
    } else if (e.phase === 'anim') {
      const flash = Math.floor(e.t * 14) % 2 === 0;
      const grow = Math.min(1, e.t / 1.15);
      const size = Math.round(140 + grow * 12);
      ctx.globalAlpha = flash ? 0.20 : 0.10;
      rect(cx - 16, cy - 16, 172, 172, '#ffffff');
      ctx.globalAlpha = 1;
      drawCreature(m.sp, cx - (size - 140) / 2, cy, size, { hurt: flash });
      text(oldS.name + ' IS EVOLVING...', W / 2, 214, 10, C.cream, 'center');
    } else {
      drawCreature(m.sp, cx, cy, 140, {});
      text(newS.name + '!', W / 2, 208, 14, '#cfe86a', 'center');
      text('TYPE ' + String(newS.type).toUpperCase() + '  ·  ATK ' + newS.atk + '  ·  DEF ' + newS.def, W / 2, 230, 7, '#cfe8b8', 'center');
      text('A = CONTINUE', W / 2, 254, 8, '#ffd76a', 'center');
    }
  }

  // ---------------------------------------------------------------- encyclopedia
  function dexIds() { return Object.keys(SPECIES); }
  function dexKnown(id) { return !!(state.seen[id] || state.caught[id]); }

  function dexCounts() {
    let seen = 0, caught = 0;
    for (const id in SPECIES) {
      if (state.seen[id] || state.caught[id]) seen++;
      if (state.caught[id]) caught++;
    }
    return { seen: seen, caught: caught, total: dexIds().length };
  }

  function tickDex() {
    const ids = dexIds();
    if (navUp()) { dexSel = (dexSel + ids.length - 1) % ids.length; say('swing'); }
    if (navDown()) { dexSel = (dexSel + 1) % ids.length; say('swing'); }
    const rows = 9;
    if (dexSel < dexTop) dexTop = dexSel;
    if (dexSel >= dexTop + rows) dexTop = dexSel - rows + 1;
    if (bPressed() || menuPressed()) { menuView = 'root'; say('miss'); }
  }

  function drawDex() {
    const ids = dexIds();
    const c = dexCounts();
    box(14, 14, W - 28, H - 34, C.paper, C.ink);
    text('ENCYCLOPEDIA', 26, 20, 11, C.ink);
    text('SEEN ' + c.seen + '   CAUGHT ' + c.caught + '   OF ' + c.total, W - 28, 22, 7, '#4a5a3a', 'right');
    const rows = 9;
    for (let i = 0; i < rows; i++) {
      const idx = dexTop + i;
      const id = ids[idx];
      if (!id) break;
      const s = SPECIES[id];
      const y = 42 + i * 26;
      const on = idx === dexSel;
      if (on) rect(22, y - 3, 300, 24, 'rgba(60,80,50,0.16)');
      const known = dexKnown(id);
      drawCreature(id, 26, y - 2, 20, { silhouette: !known });
      text(known ? s.name : '???', 52, y + 2, 8, known ? C.ink : '#8a9078');
      text('#' + String(idx + 1).padStart(3, '0'), 288, y + 4, 6, '#8a9078', 'right');
      text(known ? String(s.type).toUpperCase() : '?', 296, y + 4, 6, known ? s.dark : '#8a9078');
    }
    text('UP / DOWN   B = BACK', 26, H - 46, 6, '#6a7a5a');
    // detail
    const id = ids[dexSel];
    const s = SPECIES[id];
    const dx = 344, dw = W - dx - 22;
    box(dx, 40, dw, H - 82, '#fffaf0', C.ink);
    if (!s) return;
    const known = dexKnown(id);
    drawCreature(id, dx + dw / 2 - 44, 50, 88, { silhouette: !known });
    text(known ? s.name : 'UNKNOWN', dx + dw / 2, 146, 11, known ? s.dark : '#8a9078', 'center');
    if (!known) {
      text('NOT YET SEEN.', dx + dw / 2, 172, 8, '#8a9078', 'center');
      text('FIND IT IN THE WILD.', dx + dw / 2, 188, 7, '#8a9078', 'center');
      return;
    }
    const type = String(s.type).toUpperCase();
    rect(dx + 16, 160, 74, 13, s.body);
    text(type, dx + 53, 162, 7, '#fffaf0', 'center');
    text('NO. ' + (dexSel + 1), dx + dw - 16, 162, 7, '#6a7a5a', 'right');
    text('HABITAT ' + String(s.habitat || 'unknown').toUpperCase(), dx + 16, 180, 6, C.ink);
    text('CAUGHT ' + (state.caught[id] ? 'YES' : 'NO'), dx + dw - 16, 180, 6, state.caught[id] ? '#3a7a3a' : '#8a6050', 'right');
    text('HP ' + s.hp + '  ATK ' + s.atk + '  DEF ' + s.def + '  SPD ' + s.spd, dx + 16, 192, 6, C.ink);
    const note = wrap(s.note || '', 40).slice(0, 3);
    for (let i = 0; i < note.length; i++) text(note[i], dx + 16, 206 + i * 9, 6, '#3a4a3a');
    const ev = nextEvo({ sp: id, lv: 99 });
    if (ev) {
      const tgt = SPECIES[ev.to];
      text('EVOLVES TO ' + (tgt ? tgt.name : '?') + ' AT LV ' + ev.lv, dx + 16, 240, 6, '#7a5a1a');
    } else if (s.evo && s.evo.length) {
      text('EVOLUTION READY', dx + 16, 240, 6, '#7a5a1a');
    } else {
      text('NO EVOLUTION', dx + 16, 240, 6, '#6a7a5a');
    }
    const mv = (s.moves || []).map(function (k) { return MOVES[k] ? MOVES[k].name : k; }).join('  ·  ');
    text('MOVES', dx + 16, 254, 6, '#6a7a5a');
    text(mv.slice(0, 40), dx + 16, 264, 6, C.ink);
  }

  // ---------------------------------------------------------------- the orb shop
  function tickShop() {
    if (shopMsgT > 0) shopMsgT -= 0.016;
    if (navUp()) { shopSel = (shopSel + SHOP.length - 1) % SHOP.length; say('swing'); }
    if (navDown()) { shopSel = (shopSel + 1) % SHOP.length; say('swing'); }
    if (bPressed()) { shopOpen = false; say('miss'); return; }
    if (!aPressed()) return;
    const it = SHOP[shopSel];
    if (!it) return;
    if (!spendGold(it.gold)) {
      shopMsg = 'NOT ENOUGH GOLD. YOU HAVE ' + goldOf() + '.';
      shopMsgT = 2.2;
      say('miss');
      return;
    }
    it.give();
    saveState();
    shopMsg = 'BOUGHT ' + it.name + '.  GOLD ' + goldOf();
    shopMsgT = 2.2;
    say('pickup');
  }

  function drawShop() {
    if (!shopOpen) return;
    rect(0, 0, W, H, 'rgba(10,18,12,0.55)');
    box(150, 52, W - 300, 232, C.paper, C.ink);
    text('THE ORB SHOP', 168, 62, 11, C.ink);
    text('GOLD ' + goldOf(), W - 168, 64, 8, '#7a5a1a', 'right');
    for (let i = 0; i < SHOP.length; i++) {
      const it = SHOP[i], y = 92 + i * 34;
      if (i === shopSel) rect(160, y - 4, W - 320, 28, 'rgba(60,80,50,0.16)');
      text((i === shopSel ? '\u25B6 ' : '  ') + it.name, 176, y, 9, C.ink);
      text(it.gold + ' G', W - 176, y, 8, goldOf() >= it.gold ? '#3a7a3a' : '#a04a3a', 'right');
    }
    text('ORBS ' + state.orbs + '   POTIONS ' + state.potions, 168, 250, 7, '#4a5a3a');
    text(shopMsgT > 0 ? shopMsg : 'A = BUY    B = LEAVE', W / 2, 268, 7, shopMsgT > 0 ? '#7a5a1a' : '#6a7a5a', 'center');
  }

  function drawFade() {
    if (fade <= 0) return;
    const a = Math.min(0.85, fade * 2.4);
    rect(0, 0, W, H, 'rgba(0,0,0,' + a.toFixed(2) + ')');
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
    if (s.art === 'dex' && DEX && typeof DEX.draw === 'function') { DEX.draw(s, x, y, size, opt || {}); return; }
    if (opt && opt.silhouette) {
      // an entry that has not been seen yet: only a shadow is known
      const u = size / 16;
      const px2 = function (a, b, w, h, c) { rect(x + a * u, y + b * u, w * u, h * u, c); };
      px2(4, 3, 8, 3, '#20242c');
      px2(3, 5, 10, 8, '#20242c');
      px2(5, 13, 6, 3, '#20242c');
      return;
    }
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
    if (ch === 'I') {
      // an indoor floor: boards, not grass
      rect(sx, sy, T, T, '#6a4a32');
      rect(sx, sy, T, 2, '#7d5a3d');
      for (let k = 0; k < 3; k++) rect(sx, sy + 9 + k * 8, T, 1, '#553a26');
      rect(sx + 4 + seed * 5, sy + 12, 4, 1, '#7d5a3d');
    }
    if (ch === 'W') {
      // an indoor wall: cut stone blocks
      rect(sx, sy, T, T, '#4a4550');
      rect(sx, sy, T, 3, '#5d5866');
      for (let by = sy + 8; by < sy + T; by += 9) {
        rect(sx, by, T, 1, '#3a3540');
        rect(sx + ((by % 18 === 0) ? 10 : 22), by - 8, 1, 8, '#3a3540');
      }
    }
    if (ch === 'T') {
      // an indoor counter: a lit top and a dark front
      rect(sx, sy, T, T, '#4a3020');
      rect(sx, sy + 4, T, 12, '#8a5a34');
      rect(sx, sy + 4, T, 3, '#a8763f');
      rect(sx + 2, sy + 18, T - 4, 2, '#3a2418');
      rect(sx + 6 + seed * 3, sy + 24, 5, 2, '#3a2418');
    }
    if (ch === 'd') {
      // the way out of a room
      rect(sx, sy, T, T, '#3a3540');
      rect(sx + 4, sy + 2, 24, T - 2, '#6a4a2a');
      rect(sx + 4, sy + 2, 24, 3, '#8a6238');
      rect(sx + 8, sy + 8, 16, 10, '#7d5a34');
      rect(sx + 24, sy + 16, 2, 2, '#ffd76a');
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
    text('GOLD ' + goldOf(), W - 8, 3 + 11, 6, '#e8bd63', 'right');
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      text('TAP = A   B = BACK', 8, H - 13, 6, 'rgba(216,236,198,0.75)');
    } else {
      const pad = GBIN ? GBIN.label() : 'KEYS';
      text('ENTER/E = A  ·  ESC/B = B  ·  WASD MOVE  ·  ' + pad, 8, H - 13, 6, 'rgba(216,236,198,0.75)');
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
    const items = ['CREATURES  ' + state.mons.length, 'ENCYCLOPEDIA', 'OBJECTIVE', 'RETURN TO HOLLOW VIGIL', 'CLOSE'];
    box(18, 22, 180, 112, C.paper, C.ink);
    text('GOLD ' + goldOf(), 26, 122, 6, '#7a5a1a');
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
        text('LV ' + m.lv, 356, y, 7, C.ink);
        text(m.lv >= MAXLV ? 'MAX LEVEL' : ('XP ' + m.xp + '/' + xpNeed(m.lv)), 548, y, 6, '#4a5a3a', 'right');
        rect(356, y + 9, 96, 3, 'rgba(40,60,40,0.18)');
        rect(356, y + 9, Math.max(1, Math.round(96 * (m.lv >= MAXLV ? 1 : clamp(m.xp / xpNeed(m.lv), 0, 1)))), 3, m.lv >= MAXLV ? '#8a9a6a' : '#5fb85a');
        text('HP ' + m.hp + '/' + m.maxHp, 472, y, 6, C.ink);
        text(String(s.type).toUpperCase(), 592, y, 6, s.dark, 'right');
        const mv = (s.moves || []).map(function (k) { return MOVES[k] ? MOVES[k].name : k; }).join(' ');
        text(mv.slice(0, 30), 242, y + 10, 5, '#6a7a5a');
        const ev = nextEvo(m);
        text(ev ? 'LV ' + ev.lv + ' FORM' : 'FINAL FORM', 548, y + 10, 5, '#7a5a1a', 'right');
      }
      if (state.mons.length > 8) text('+ ' + (state.mons.length - 8) + ' MORE IN THE PANEL (V)', 218, 252, 7, C.ink);
    }
    if (menuView === 'dex') {
      drawDex();
    }
    if (menuView === 'obj') {
      box(206, 22, W - 224, 120, C.paper, C.ink);
      const lines = state.grunt
        ? ['THE GRUNT IS BEATEN.', 'Your creatures can leave with you.', 'Press V in Hollow Vigil to call one.']
        : ['FIND THE CINDER GRUNT.', 'He is at the back of Damp Hollow Cave.', 'Catch creatures. Beat trainers. Go in strong.'];
      for (let i = 0; i < lines.length; i++) text(lines[i], 218, 34 + i * 15, 8, C.ink);
    }
    if (menuView !== 'dex') text('B / ESC = BACK    A / ENTER = PICK', W - 24, H - 22, 7, 'rgba(20,40,24,0.75)', 'right');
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
      box(376, 140, 244, 62, C.paper, C.ink);
      const s = SPECIES[mine.sp];
      text(s.name, 384, 145, 9, C.ink);
      text('LV ' + mine.lv, 612, 146, 7, C.ink, 'right');
      bar(384, 158, 214, 9, mine.hp, mine.maxHp, mine.hp / mine.maxHp > 0.35 ? '#5fb85a' : '#c85a4a', '#d8d0b0');
      text('HP ' + mine.hp + ' / ' + mine.maxHp, 384, 170, 6, C.ink);
      text(s.type.toUpperCase(), 612, 170, 6, s.dark, 'right');
      drawXpBar(384, 182, 214, mine, { h: 4, color: '#4f9ac8', track: 'rgba(40,60,60,0.2)', text: '#4a5a3a', above: 10 });
    }

    // message window
    box(12, 236, 378, 112, C.paper, C.ink);
    const lines = wrap(b.msg || '', 46);
    for (let i = 0; i < Math.min(5, lines.length); i++) text(lines[i], 24, 248 + i * 15, 8, C.ink);
    if (b.phase === 'msg' && Math.floor(t * 3) % 2 === 0) text('\u25BC', 372, 326, 8, C.ink);

    if (b.phase === 'party') {
      box(396, 236, 232, 112, C.cream2, C.ink);
      const top = battleTopRow();
      const rows = partyRows();
      text(b.forced ? 'CHOOSE A CREATURE' : ('SWITCH  ' + aliveCount() + '/' + state.mons.length), 400, 240, 6, '#6a7458');
      if (state.mons.length > rows) text((top + 1) + '-' + (top + rows), 620, 240, 5, '#6a7458', 'right');
      for (let i = 0; i < rows; i++) {
        const idx = top + i;
        const m = state.mons[idx];
        if (!m) continue;
        const y = 250 + i * 15;
        const cur = idx === b.partySel;
        const here = m.uid === b.active;
        const down = m.hp <= 0;
        if (cur) rect(398, y - 3, 228, 14, 'rgba(60,80,50,0.22)');
        drawCreature(m.sp, 400, y - 4, 15, down ? { silhouette: true } : {});
        text((cur ? '\u25B6 ' : '  ') + SPECIES[m.sp].name, 419, y, 6, down ? '#9a8a7a' : C.ink);
        text('LV ' + m.lv, 522, y, 5, down ? '#9a8a7a' : '#6a7458');
        text(down ? 'DOWN' : (here ? 'OUT' : 'HP ' + m.hp + '/' + m.maxHp), 620, y, 6, down ? '#a85a4a' : (here ? '#4a7a4a' : C.ink), 'right');
      }
      text(b.forced ? 'A = SEND OUT' : 'A = SWITCH   B = BACK', 620, 336, 5, '#6a7458', 'right');
    }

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
      text(m.lv >= MAXLV ? 'MAX' : (m.xp + '/' + xpNeed(m.lv)), 296, y, 6, '#8fbf8a', 'right');
      rect(214, y + 9, 82, 2, 'rgba(0,0,0,0.5)');
      rect(214, y + 9, Math.max(1, Math.round(82 * (m.lv >= MAXLV ? 1 : clamp(m.xp / xpNeed(m.lv), 0, 1)))), 2, m.lv >= MAXLV ? '#a8b88a' : '#7fd06a');
      text('HP ' + m.hp + '/' + m.maxHp, 306, y, 6, m.hp > 0 ? '#9fbf9a' : '#c86a5a');
      if (allyOf(1) && allyOf(1).uid === m.uid) text('OUT', 350, y, 6, '#9fe86a', 'right');
      else if (state.summon === m.uid) text('READY', 350, y, 6, '#ffd76a', 'right');
    }

    // details
    const sel = state.mons[clamp(csel, 0, Math.max(0, n - 1))];
    if (sel) {
      drawCreature(sel.sp, 404, 62, 72, {});
      text(SPECIES[sel.sp].name, 404, 142, 10, '#eaffd0');
      text('LV ' + sel.lv + '  ·  ' + SPECIES[sel.sp].type.toUpperCase() + (sel.owner > 1 ? '  ·  P' + sel.owner : ''), 404, 156, 7, '#8fbf8a');
      drawXpBar(404, 169, 190, sel, { color: '#8fe86a', track: 'rgba(0,0,0,0.45)', label: false });
      text((sel.lv >= MAXLV ? 'MAX LEVEL' : (sel.xp + ' / ' + xpNeed(sel.lv) + ' XP')), 404, 179, 6, '#9fbf9a');
      const note = wrap(SPECIES[sel.sp].note, 30);
      for (let i = 0; i < Math.min(2, note.length); i++) text(note[i], 404, 193 + i * 10, 6, '#c8d8c0');
      text('CALLED OUT:', 404, 214, 6, '#8fbf8a');
      const lines = wrap(ABILITY_TEXT[SPECIES[sel.sp].ability] || '', 26);
      for (let i = 0; i < Math.min(2, lines.length); i++) text(lines[i], 404, 225 + i * 9, 6, '#ffd76a');
      text('HP ' + sel.hp + ' / ' + sel.maxHp, 404, 252, 7, '#c8d8c0');
    }

    // footer
    text('ENTER  SUMMON OR DISMISS   ·   V / ESC  CLOSE', W / 2, H - 44, 7, '#9fe86a', 'center');
    if (!travelOpen(GAME)) {
      text('TRAVEL LOCKED  ·  BEAT THE CINDER GRUNT TO LINK THE WORLDS',
        W - 54, 50, 5, '#c8a45a', 'right');
    }
    text('Your creatures are kept when you close the game.', W / 2, H - 31, 6, '#6f8f72', 'center');
    if (g && g.mode !== 'play') text('', 0, 0, 6, '#000');
  }

  function drawAlly(g, who) {
    const ally = allyOf(who);
    if (!ally || ally.down > 0 || ally.dead) return;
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
  // the pause menu's door back into the handheld. It never needs the item
  // again, and it only exists once the first event boss has fallen.
  function travelFromMenu(g) {
    const game = g || GAME;
    if (!game || !game.run || !game.player || game.player.dead) return false;
    if (inGb) return false;
    if (!travelOpen(game)) return false;
    if (game.mode !== 'play' && game.mode !== 'paused') return false;
    return enterGb(game);
  }

  function tickGb(g, dt) {
    t += dt;
    if (gbToast) { gbToast.t -= dt; if (gbToast.t <= 0) gbToast = null; }
    if (GBIN) GBIN.poll();
    if (fade > 0) fade = Math.max(0, fade - dt * 2.4);
    if (shopMsgT > 0) shopMsgT -= dt;
    if (!map) return;
    readTouch();

    if (evoBox) { tickEvo(); return; }
    if (starterOpen) { tickStarter(); return; }
    if (shopOpen) { tickShop(); return; }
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
        if (navUp()) { menuSel = (menuSel + 4) % 5; say('swing'); }
        if (navDown()) { menuSel = (menuSel + 1) % 5; say('swing'); }
        if (aPressed()) {
          if (menuSel === 0) { menuView = 'party'; say('swing'); }
          else if (menuSel === 1) { menuView = 'dex'; dexSel = 0; dexTop = 0; say('swing'); }
          else if (menuSel === 2) { menuView = 'obj'; say('swing'); }
          else if (menuSel === 3) { leaveGb(g); return; }
          else { menuOpen = false; say('miss'); }
        }
      } else if (menuView === 'dex') {
        tickDex();
      } else if (aPressed()) {
        menuView = 'root';
      }
      return;
    }

    if (bPressed() || menuPressed()) {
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
    const targetX = map.w * T <= W ? (map.w * T - W) / 2 : clamp(hero.x - W / 2, 0, map.w * T - W);
    const targetY = map.h * T <= H ? (map.h * T - H) / 2 : clamp(hero.y - H / 2, 0, map.h * T - H);
    cam.x = lerp(cam.x, targetX, 1 - Math.pow(0.0005, dt));
    cam.y = lerp(cam.y, targetY, 1 - Math.pow(0.0005, dt));
  }

  function tickPlayerAlly(g, dt) {
    if (g.mode !== 'play') return;
    for (const w of [1, 2, 3, 4]) if (playerFor(g, w)) tickAlly(g, dt, w);
  }

  function drawGbToast() {
    if (!gbToast) return;
    const a = clamp(gbToast.t / 0.5, 0, 1);
    const w = 360, x = (W - w) / 2, y = 22;
    ctx.globalAlpha = a;
    box(x, y, w, 40, 'rgba(12,22,12,0.96)', '#9fe86a');
    text('LEVEL UP!', x + w / 2, y + 6, 9, '#cfe86a', 'center');
    text(gbToast.text, x + w / 2, y + 18, 8, '#eaffd0', 'center');
    if (gbToast.sub) text(gbToast.sub, x + w / 2, y + 29, 6, '#9fbf9a', 'center');
    ctx.globalAlpha = 1;
  }

  function drawGb() {
    if (battle) {
      drawBattle(GAME);
      drawFade();
      return;
    }
    rect(0, 0, W, H, '#0b0f0a');
    drawMap();
    drawHudGb();
    drawGbToast();
    if (menuOpen) drawMenu();
    if (dlg) drawDlg();
    drawTouchPad();
    if (shopOpen) drawShop();
    if (starterOpen) drawStarter();
    if (evoBox) drawEvo();
    drawFade();
  }

  // ---------------------------------------------------------------- main-game hooks
  function gameboyItem() {
    return {
      uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy',
      name: 'GAME BOY', effect: 'none', v: 0,
      desc: 'EQUIP TO ENTER  ·  YOUR CREATURES WAIT INSIDE'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'gameboy', kind: 'relic', name: 'Game Boy', source: 'THE GAME BOY',
    desc: 'EQUIP TO ENTER  ·  YOUR CREATURES WAIT INSIDE', make: gameboyItem
  });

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
    const hit = !!(g && g.run && !inGb && !g.run.gbFound && Math.random() < ngChance(CHANCE));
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
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const who = (g && window.__party && window.__party.whoOf) ? window.__party.whoOf(g, p)
      : ((g && g.p2 && p === g.p2) ? 2 : 1);
    const ally = allyOf(who);
    if (ally && !inGb && ally.tank && ally.hp > 0 && ally.down <= 0 && p && !p.dead) {
      const d = Math.hypot(ally.x - (p.x + 6), ally.y - (p.y + 10));
      if (d < 150) {
        const rest = Math.max(1, Math.round(dmg * 0.55));
        ally.hp = Math.max(0, ally.hp - Math.max(0, dmg - rest));
        ally.hurt = 0.2;
        floatText(g, ally.x, ally.y - 26, 'GUARD', '#9ad0ff', 7);
        if (ally.hp <= 0) {
          if (window.__companion && window.__companion.ko) window.__companion.ko('gb:' + ally.uid);
          else ally.down = 12;          // an older build keeps the short rest
        }
        return baseDamagePlayer(g, rest, srcX, target);
      }
    }
    return baseDamagePlayer(g, dmg, srcX, target);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (inGb) return;
    const who = (g && window.__party && window.__party.whoOf) ? window.__party.whoOf(g, p)
      : ((g && g.p2 && p === g.p2) ? 2 : 1);
    if (who) drawAlly(g, who);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inGb) leaveGb(GAME);
    baseLoadLevel(i, fresh);
    for (const w of [1, 2, 3, 4]) {
      const a = allyOf(w);
      if (!a) continue;
      const p = playerFor(GAME, w);
      if (p) { a.x = p.x - 26; a.y = p.y - 4; }
    }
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
        if (state.grunt && g.run) g.run.gbTravel = true;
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
  };

  // ---------------------------------------------------------------- test api
  window.__gb = {
    get chance() { return CHANCE; },
    get active() { return inGb; },
    get map() { return map ? map.id : null; },
    get mapName() { return map ? map.name : null; },
    get hero() { return { x: Math.round(hero.x), y: Math.round(hero.y), dir: hero.dir }; },
    get mons() {
      return state.mons.map(function (m) {
        return {
          uid: m.uid, sp: m.sp, lv: m.lv, hp: m.hp, maxHp: m.maxHp,
          xp: m.xp, xpNeed: xpNeed(m.lv), owner: m.owner || 1, max: m.lv >= MAXLV
        };
      });
    },
    get count() { return state.mons.length; },
    get orbs() { return state.orbs; },
    get potions() { return state.potions; },
    get grunt() { return state.grunt; },
    get champion() { return state.champion; },
    get unlocked() { return travelOpen(GAME); },
    get travel() { return !!(GAME && GAME.run && GAME.run.gbTravel); },
    get toast() { return gbToast ? { text: gbToast.text, sub: gbToast.sub, t: gbToast.t } : null; },
    get maxLevel() { return MAXLV; },
    xpNeed: function (lv) { return xpNeed(lv); },
    get found() { return !!(GAME.run && GAME.run.gbFound); },
    get summonUid() { return state.summon; },
    get summonName() { const m = monByUid(state.summon); return m ? SPECIES[m.sp].name : null; },
    get ally() { const a = allyOf(1); return a ? { sp: a.sp, lv: a.lv, hp: a.hp, tank: a.tank } : null; },
    get ally2() { const a = allyOf(2); return a ? { sp: a.sp, lv: a.lv, hp: a.hp, tank: a.tank } : null; },
    get outUid() { return state.summon; },
    get out2() { return state.summon2; },
    get out3() { return state.summon3; },
    get out4() { return state.summon4; },
    ally3: function () { const a = allyOf(3); return a ? { uid: a.uid, sp: a.sp, lv: a.lv, hp: a.hp, tank: a.tank } : null; },
    ally4: function () { const a = allyOf(4); return a ? { uid: a.uid, sp: a.sp, lv: a.lv, hp: a.hp, tank: a.tank } : null; },
    allyOf: function (who) {
      const a = allyOf(who);
      return a ? { uid: a.uid, sp: a.sp, lv: a.lv, hp: a.hp, tank: a.tank, x: a.x, y: a.y } : null;
    },
    // the body itself, for the health books: a copy would lose every change
    allyRef: function (who) { return allyOf(who); },
    icon: function (sp, x, y, size) { if (SPECIES[sp]) drawCreature(sp, x, y, size, {}); },
    monInfo: function (uid) {
      const m = monByUid(uid);
      if (!m) return null;
      const s = SPECIES[m.sp];
      return {
        uid: m.uid, sp: m.sp, name: s.name, lv: m.lv, hp: m.hp, maxHp: m.maxHp,
        xp: m.xp, xpNeed: xpNeed(m.lv), owner: m.owner || 1, max: m.lv >= MAXLV,
        type: s.type, ability: s.ability, abilityText: ABILITY_TEXT[s.ability] || s.ability,
        evo: s.evo || null
      };
    },
    get battle() {
      if (!battle) return null;
      const foe = battle.foes[battle.fi];
      return {
        kind: battle.kind, phase: battle.phase, fi: battle.fi, foes: battle.foes.length,
        foe: foe ? { sp: foe.sp, lv: foe.lv, hp: foe.hp, maxHp: foe.maxHp } : null,
        mine: (function () { const m = myMon(); return m ? { sp: m.sp, lv: m.lv, hp: m.hp, maxHp: m.maxHp } : null; })(),
        result: battle.result,
        actions: actions().map(function (a) { return a.kind; })
      };
    },
    get battleParty() {
      if (!battle) return null;
      const top = battleTopRow();
      return {
        open: battle.phase === 'party', forced: !!battle.forced, sel: battle.partySel, top: top,
        active: battle.active, msg: battle.msg, rows: partyRows(),
        mons: state.mons.map(function (m) {
          return { uid: m.uid, sp: m.sp, name: SPECIES[m.sp].name, lv: m.lv, hp: m.hp, maxHp: m.maxHp, active: m.uid === battle.active };
        })
      };
    },
    openBattleParty: function (forced) { return openBattleParty(!!forced); },
    pickParty: function (i) { if (!battle) return false; return pickPartyMember(i); },
    partyAt: function (i) { if (battle) battle.partySel = clamp(i | 0, 0, Math.max(0, state.mons.length - 1)); return battle ? battle.partySel : null; },
    cancelParty: function () { return cancelBattleParty(); },
    damageMine: function (n) {
      const m = myMon();
      if (!m) return null;
      m.hp = Math.max(0, m.hp - (n || 1));
      battle.mineHurt = 0.3;
      return m.hp;
    },
    setHp: function (uid, hp) {
      const m = monByUid(uid);
      if (!m) return null;
      m.hp = clamp(hp | 0, 0, m.maxHp);
      return m.hp;
    },
    get dialogue() { return dlg ? { name: dlg.name, line: dlg.lines[dlg.i], i: dlg.i } : null; },
    get collectionOpen() { return collOpen; },
    get species() { return Object.keys(SPECIES).map(function (k) { return SPECIES[k].name; }); },
    get disabled() { return disabled; },
    set disabled(v) { disabled = !!v; },

    enter: function () { return enterGb(GAME); },
    leave: function () { return leaveGb(GAME); },
    enterMenu: function () { return travelFromMenu(GAME); },
    unlockTravel: function () { state.grunt = true; markTravel(GAME); saveState(); return true; },
    awardXp: function (uid, n) {
      const m = monByUid(uid);
      if (!m) return null;
      const got = awardXp(m, n);
      saveState();
      return { xp: m.xp, lv: m.lv, need: xpNeed(m.lv), levels: got.levels };
    },
    xp: function (uid) {
      const m = monByUid(uid);
      return m ? { lv: m.lv, xp: m.xp, need: xpNeed(m.lv), max: m.lv >= MAXLV, owner: m.owner || 1 } : null;
    },
    world: function () {
      return {
        map: map ? map.id : null, pos: state.pos ? { map: state.pos.map, tx: state.pos.tx, ty: state.pos.ty } : null,
        grunt: state.grunt, champion: state.champion, travel: travelOpen(GAME),
        trainers: Object.keys(state.trainers || {}).filter(function (k) { return state.trainers[k]; }),
        taken: Object.keys(state.taken || {}).filter(function (k) { return state.taken[k]; }).length
      };
    },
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
    // the Gathering Hall draws its own room under the collection screen
    drawOverlay: function () { if (collOpen) drawCollection(); },
    pick: function (i) { csel = clamp(i | 0, 0, Math.max(0, state.mons.length - 1)); return true; },
    summon: function () { return toggleSummon(); },
    summonUid: function (uid, who) { return summonUid(uid, who); },
    dismiss: function (who) { return dismissAlly(who); },
    forceGrunt: function () { state.grunt = true; saveState(); return true; },
    addMon: function (sp, lv) { return addMon(sp, lv); },
    speciesList: function () { return Object.keys(SPECIES); },
    moves: function () { return Object.keys(MOVES); },
    speciesDump: function () {
      return Object.keys(SPECIES).map(function (id) {
        const s = SPECIES[id];
        return { id: id, name: s.name, type: s.type, shape: s.shape, mark: s.mark, habitat: s.habitat || null, from: s.from || null, evo: s.evo || null, moves: (s.moves || []).slice(), art: s.art || null };
      });
    },
    get gold() { return goldOf(); },
    get starterId() { return typeof state.starter === 'string' ? state.starter : null; },
    get picking() { return starterOpen; },
    get starterList() { return starters(); },
    get starters() { return starters(); },
    get dex() { return dexCounts(); },
    get speciesCount() { return Object.keys(SPECIES).length; },
    get baseCount() { return Object.keys(SPECIES).filter(function (k) { return !SPECIES[k].from; }).length; },
    get shopState() { return { open: shopOpen, sel: shopSel, msg: shopMsg, items: SHOP.map(function (s) { return { name: s.name, gold: s.gold }; }) }; },
    get evo() { return evoBox ? { uid: evoBox.uid, to: evoBox.to, phase: evoBox.phase } : null; },
    get doors() { return map && map.doors ? map.doors.map(function (d) { return { tx: d.tx, ty: d.ty, to: d.to || null, home: !!d.home }; }) : []; },
    openStarter: function () { openStarter(); return true; },
    wipe: function () {
      state.mons = []; state.seen = {}; state.caught = {}; state.taken = {}; state.trainers = {};
      state.orbs = 8; state.potions = 2; state.grunt = false; state.champion = false;
      state.summon = null; state.summon2 = null; state.summon3 = null; state.summon4 = null;
      state.wins = 0; state.losses = 0; state.starter = false;
      state.pos = null; state.returnPos = null; state.legacy = {};
      setAlly(1, null); setAlly(2, null); setAlly(3, null); setAlly(4, null);
      dlg = null; menuOpen = false; battle = null; shopOpen = false; starterOpen = false; evoBox = null;
      saveState();
      return true;
    },
    skipDialogue: function () { dlg = null; starterOpen = false; starterAsk = false; shopOpen = false; evoBox = null; return true; },
    get dialogueOpen() { return !!dlg; },
    pickStarter: function (i) { return chooseStarter(starters()[clamp(i | 0, 0, starters().length - 1)]); },
    pickIndex: function (i) { starterSel = clamp(i | 0, 0, starters().length - 1); starterAsk = true; return true; },
    confirmPick: function () { return chooseStarter(starters()[starterSel]); },
    openShop: function () { shopOpen = true; shopSel = 0; return true; },
    buy: function (i) {
      shopSel = clamp(i | 0, 0, SHOP.length - 1);
      const it = SHOP[shopSel];
      if (!it || !spendGold(it.gold)) return false;
      it.give();
      saveState();
      return true;
    },
    atDoor: function () { const d = closestDoor(); return d ? (d.to || 'home') : null; },
    enterBuilding: function (id) {
      if (!map) return false;
      const d = (map.doors || []).filter(function (x) { return x.to === id; })[0];
      if (!d) return false;
      state.returnPos = { map: map.id, tx: Math.floor(hero.x / T), ty: Math.floor((hero.y - 2) / T) };
      if (d.into) setMap(d.to);
      else setMap(d.to, d.tx, d.ty);
      return map.id === id;
    },
    leaveBuilding: function () { return interact(); },
    dexSelAt: function (i) { dexSel = clamp(i | 0, 0, dexIds().length - 1); return true; },
    dexEntry: function (id) {
      const s = SPECIES[id];
      if (!s) return null;
      return { name: s.name, type: s.type, habitat: s.habitat || null, evo: s.evo || null, seen: !!state.seen[id], caught: !!state.caught[id] };
    },
    evoCheck: function () {
      for (const m of state.mons) { const e = evoReady(m); if (e) return { uid: m.uid, to: e.to }; }
      return null;
    },
    openEvoFor: function () {
      for (const m of state.mons) { const e = evoReady(m); if (e) return openEvo(m.uid, e.to); }
      return false;
    },
    evolveNow: function () {
      for (const m of state.mons) { const e = evoReady(m); if (e) return evolveMon(m.uid, e.to); }
      return false;
    },
    levelUp: function (n) {
      const m = state.mons[0];
      if (!m) return null;
      m.lv = clamp(m.lv + (n || 1), 1, 30);
      m.maxHp = maxHpOf(m.sp, m.lv);
      m.hp = m.maxHp;
      if (m.waitEvo && m.lv > m.waitEvo) m.waitEvo = 0;
      saveState();
      return m.lv;
    },
    panelMons: function () {
      return state.mons.map(function (m) {
        const s = SPECIES[m.sp];
        return { uid: m.uid, sp: m.sp, name: s.name, lv: m.lv, xp: m.xp, type: s.type, evo: s.evo || null };
      });
    },
    storeKey: STORE,
    pos: function () { return map ? { map: map.id, tx: Math.floor(hero.x / T), ty: Math.floor(hero.y / T) } : null; },
    probe: function () {
      const tgt = (typeof nearestTarget === 'function' && GAME && GAME.player) ? nearestTarget(GAME) : null;
      return {
        mode: GAME ? GAME.mode : null, cd: allyOf(1) ? allyOf(1).cd : null, down: allyOf(1) ? allyOf(1).down : null,
        ally: allyOf(1) ? allyOf(1).sp : null, target: tgt ? tgt.kind : null,
        boss: GAME && GAME.boss ? GAME.boss.hp : null, enemies: GAME ? GAME.enemies.length : 0
      };
    }
  };
})();
