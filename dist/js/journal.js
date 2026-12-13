  /* Hollow Vigil: the Knight's Journal.
   The knight writes down what happens to him, in his own words. Entries are
   recorded by the game itself: each one has a check that reads the state of an
   existing event, boss, item or quest. Nothing here gives rewards, changes odds
   or touches combat. The journal is kept in this browser, one book per save
   slot, and survives new runs.

   The book has seven shelves: DISCOVERIES, CHARACTERS, QUESTS, EVENTS,
   BESTIARY, INVENTORY and ADVENTURE HISTORY. Every page is hidden until it is
   earned. The Events shelf is completely blank until the player lives an event:
   it never shows a slot, a question mark, a count or any sign of how many more
   exist. That silence is part of the game.

   Content registers itself. An event, boss, item, spell, quest or place may call
   __journal.register({ id, cat, title, text, check }) and the page appears on the
   right shelf. Items in a pack and spells in a run are read straight from the
   live game, so new loot and new spells need no entry here at all. The few
   reference pages (the fourteen melee types and the rarities) are knowledge the
   knight starts with; they are readable from the first minute and carry no
   spoilers. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;

  const STORE = 'hv-journal-v1';

  // The seven shelves a player can browse. Every page belongs to one of them,
  // including pages that content registers later, so a new event, boss, item,
  // spell or place never needs a change to this list.
  const CATS = [
    { id: 'discoveries', label: 'DISCOVERIES' },
    { id: 'characters', label: 'CHARACTERS' },
    { id: 'quests', label: 'QUESTS' },
    { id: 'events', label: 'EVENTS' },
    { id: 'bestiary', label: 'BESTIARY' },
    { id: 'inventory', label: 'INVENTORY' },
    { id: 'history', label: 'ADVENTURE HISTORY' }
  ];

  // ---------------------------------------------------------------- helpers
  function seam(name) {
    return (typeof window !== 'undefined' && window[name]) ? window[name] : null;
  }

  function bossDead(g, name) {
    return !!(g && g.boss && g.boss.dead && g.boss.name === name);
  }

  function hasBase(g, base) {
    if (!g || !g.run || !g.run.inventory) return false;
    for (const it of g.run.inventory) if (it && it.base === base) return true;
    return false;
  }

  function hasItem(g, flag) {
    if (!g || !g.run || !g.run.inventory) return false;
    for (const it of g.run.inventory) if (it && it[flag]) return true;
    return false;
  }

  // ---------------------------------------------------------------- reference data
  // The old index pages read their numbers from the live tables, so the book can
  // never drift from the game. These pages are always readable, they show the
  // live unlock state, and they never add to the written count.
  const TOTAL_BOSSES = (typeof LEVEL_TOTAL === 'number') ? LEVEL_TOTAL : 13;

  const AI_NAME = {
    brute: 'BRUTE', caster: 'CASTER', flyer: 'FLYER', duelist: 'DUELIST',
    summoner: 'SUMMONER', lord: 'LORD'
  };

  const MELEE_NOTE = {
    longsword: 'The plain one. It does everything well and nothing badly. I keep coming back to it.',
    cleaver: 'Heavy, ugly, and honest about it. It opens armour the way a key opens a door.',
    rapier: 'Light and quick. It rewards a man who does not stand still.',
    hammer: 'Slow as a sermon and twice as heavy. What it hits does not get up.',
    scythe: 'Long reach, wide swing. Good for a crowd. Bad for a narrow hall.',
    spear: 'The oldest answer to a longer reach: a longer stick with a point.',
    axe: 'A working tool that learned a second job. It bites deep and comes back slow.',
    greataxe: 'Two hands, one idea. The idea is that everything in front of me should stop.',
    mace: 'No edge, no problem. It does not need to cut what it can crush.',
    flail: 'A weight on a chain. It goes around shields and finds the ribs behind them.',
    katana: 'Fast, fine, and sharp enough to make a man polite. My favourite kind of argument.',
    daggers: 'Two short blades. You have to be close, and you have to be quick, and I am both.',
    halberd: 'Axe, spear and hook on one shaft. It keeps the world at a distance.',
    greatsword: 'The long answer. Heavy, wide, and it ends most conversations in one swing.'
  };

  const MELEE_TINT = {
    longsword: '#c8d0e0', cleaver: '#b8a08a', rapier: '#e0e8f0', hammer: '#8a8a98',
    scythe: '#9aa1bb', spear: '#c8bca4', axe: '#a88a6a', greataxe: '#8a7a66',
    mace: '#a0a0b0', flail: '#8a8a98', katana: '#e8d76a', daggers: '#c0c8d8',
    halberd: '#a8b0c0', greatsword: '#d8e0f0'
  };

  const MELEE = (typeof WEAPON_BASE !== 'undefined' ? WEAPON_BASE : []).map(w => ({
    id: w.id, name: w.name, dmg: w.dmg, spd: w.spd, reach: w.reach,
    tint: MELEE_TINT[w.id] || '#c8d0e0',
    text: MELEE_NOTE[w.id] || 'A blade I have carried and used.'
  }));

  const ENEMY_NOTE = {
    husk: 'WALKS AT YOU AND SWINGS', cultist: 'KEEPS ITS DISTANCE AND CASTS',
    bat: 'FLIES, DIVES FROM ABOVE', brute: 'SLOW, SLAMS AND SENDS WAVES OUT'
  };

  function enemyStats(id) {
    const t = (typeof ENEMY_TYPES !== 'undefined') ? ENEMY_TYPES[id] : null;
    if (!t) return '';
    return 'HP ' + t.hp + '  ·  DMG ' + t.dmg + '  ·  SPEED ' + t.speed + '  ·  GOLD ' + t.gold;
  }

  function helmetOwned(id) {
    const h = seam('__helmets');
    return !!(h && h.owned && h.owned.indexOf(id) >= 0);
  }

  function helmetStatus(id, how) {
    const h = seam('__helmets');
    if (h && helmetOwned(id)) return h.equipped === id ? 'WORN NOW' : 'OWNED · NOT WORN';
    return 'LOCKED · ' + how;
  }

  // a helmet page: helm-rift holds the id rift, so the page can put it on
  function pageHelm(e) {
    if (!e || typeof e.id !== 'string' || e.id.indexOf('helm-') !== 0) return null;
    return e.id.slice(5);
  }

  // wearing one from its own page: the same store the KNIGHT page writes
  function equipPage() {
    const rows = list();
    const id = pageHelm(rows[sel]);
    const h = seam('__helmets');
    if (!id || !h) return false;
    if (!helmetOwned(id)) { try { sfx('miss'); } catch (e) { /* no audio */ } return false; }
    if (h.equipped === id) return true;
    h.equip(id);
    return true;
  }

  function recordLines() {
    const h = seam('__helmets');
    const r = seam('__runs');
    const s = seam('__save');
    const owned = (h && h.owned) ? h.owned.length : 0;
    const total = (h && h.list) ? h.list.length : 6;
    const bosses = (h && h.bosses) ? h.bosses.length : 0;
    const runs = (r && r.count) || 0;
    let save = 'NONE';
    try {
      const i = (s && s.info) ? s.info() : null;
      if (i) save = 'LEVEL ' + (i.level + 1) + ' · ' + i.gold + ' GOLD';
    } catch (e) { save = 'NONE'; }
    const ng = seam('__ng');
    const st = (ng && ng.state) ? ng.state() : { level: 0, clears: 0 };
    const bonus = Math.min(0.03, st.level * 0.005) * 100;
    // no denominators: the book never tells a player how much is left undone
    return [
      'HELMETS ' + owned + '  ·  BOSSES ' + bosses + '  ·  RUNS ' + runs,
      'SAVED GAME ' + save,
      'NEW GAME+ ' + st.level + '  ·  CAMPAIGNS ' + st.clears +
        '  ·  BOSSES ' + (Math.pow(1.03, st.level) * 100).toFixed(1) + '%  ·  EVENTS +' + bonus.toFixed(1)
    ];
  }

  // the thirteen campaign bosses, in level order
  const MAIN = (typeof LEVELS !== 'undefined' && LEVELS.length) ? LEVELS : [];

  function mainBeaten(i) {
    const h = seam('__helmets');
    if (h && h.bosses && h.bosses.indexOf(i) >= 0) return true;
    // the same frame as the kill, before the helmet store is read again
    const g = GAME;
    return !!(g && g.bossDefeated && g.levelIndex === i && g.boss && !g.boss.warden &&
      MAIN[i] && g.boss.name === MAIN[i].boss.name);
  }

  function mainEntry(i, art, text) {
    const def = MAIN[i];
    const b = def ? def.boss : null;
    return {
      id: 'main-' + i, cat: 'main', art,
      title: b ? b.name.toUpperCase() : 'BOSS ' + (i + 1),
      text,
      stats: b ? ('HP ' + b.hp + '  ·  DMG ' + b.dmg + '  ·  ' + (AI_NAME[b.ai] || String(b.ai).toUpperCase())) : '',
      check: () => mainBeaten(i)
    };
  }

  // ---------------------------------------------------------------- artwork
  // Every drawing works on a 32 by 32 grid, so one routine serves the small
  // list icon and the big illustration. p(x, y, w, h, colour) fills a block.
  const ART = {
    knight(p) {
      p(10, 2, 12, 3, '#c8d0e0'); p(7, 5, 18, 15, '#9aa1bb');
      p(8, 8, 16, 3, '#e8bd63'); p(9, 12, 14, 5, '#10141c');
      p(11, 13, 4, 2, '#8fe8ff'); p(17, 13, 4, 2, '#8fe8ff');
      p(14, 20, 4, 6, '#6a7284'); p(9, 25, 14, 5, '#3f4659');
    },
    godzilla(p) {
      // a hill with a tail, plates down the back, and two lit eyes
      p(4, 26, 26, 6, '#1a1a16');
      p(9, 8, 12, 18, '#2a2a24');
      p(11, 4, 8, 6, '#2a2a24');
      p(12, 6, 2, 2, '#ffb03d'); p(17, 6, 2, 2, '#ffb03d');
      p(10, 10, 10, 2, '#3a3a32');
      p(22, 18, 3, 10, '#2a2a24'); p(26, 22, 3, 6, '#2a2a24');
      p(4, 12, 5, 14, '#2a2a24');
      p(7, 8, 2, 3, '#6a7a86'); p(7, 12, 2, 4, '#6a7a86'); p(7, 17, 2, 3, '#6a7a86');
      p(6, 24, 4, 3, '#c8c2a8'); p(15, 24, 4, 3, '#c8c2a8');
      p(12, 18, 6, 1, '#3a3a32');
    },
    heaven(p) {
      // two gold gates, a high light, and the cloud sea under them
      p(0, 27, 32, 5, '#ffffff');
      p(3, 9, 26, 18, '#f4ecd8');
      p(6, 6, 20, 4, '#ffe9a8');
      p(8, 12, 6, 15, '#e8bd63'); p(18, 12, 6, 15, '#e8bd63');
      p(9, 13, 4, 13, '#fff6e2'); p(19, 13, 4, 13, '#fff6e2');
      p(14, 14, 4, 11, '#fffbe8');
      p(13, 1, 6, 5, '#fffbe8'); p(11, 3, 10, 2, '#fff3c4');
      p(2, 24, 6, 3, '#e0d6be'); p(24, 24, 6, 3, '#e0d6be');
      p(9, 27, 14, 3, '#f6f0c8');
    },
    favor(p) {
      // a golden blessing: a halo over a quiet flame
      p(9, 3, 14, 2, '#ffe9a8'); p(8, 5, 2, 3, '#ffd76a'); p(22, 5, 2, 3, '#ffd76a');
      p(12, 8, 8, 10, '#ffd76a'); p(10, 12, 12, 6, '#fff3c4');
      p(15, 9, 2, 8, '#fffbe8');
      p(14, 18, 4, 5, '#c8a03a'); p(11, 23, 10, 2, '#e8bd63');
      p(4, 21, 5, 2, '#fff3c4'); p(23, 21, 5, 2, '#fff3c4');
      p(7, 27, 18, 2, '#d8c8a4');
    },
    trial(p) {
      // three candles of three heights on a marble step
      p(2, 26, 28, 4, '#e0d2b4');
      p(5, 13, 6, 13, '#f6ecd2'); p(7, 9, 2, 5, '#ffd76a');
      p(13, 9, 6, 17, '#f6ecd2'); p(15, 5, 2, 5, '#ffd76a');
      p(21, 17, 6, 9, '#f6ecd2'); p(23, 13, 2, 5, '#ffd76a');
      p(4, 12, 8, 1, '#e8c86a'); p(12, 8, 8, 1, '#e8c86a'); p(20, 16, 8, 1, '#e8c86a');
    },
    scale(p, tint) {
      // one heavy plate, ridged
      const c = tint || '#5a7a7a';
      p(6, 6, 20, 22, c);
      p(6, 6, 20, 3, '#9ab0b0');
      p(8, 10, 16, 2, '#3a5252');
      p(8, 15, 16, 2, '#3a5252');
      p(8, 20, 16, 2, '#3a5252');
      p(6, 26, 20, 2, '#2a3a3a');
      p(10, 2, 4, 5, '#9ab0b0'); p(18, 2, 4, 5, '#9ab0b0');
    },
    claw(p, tint) {
      // a heavy curved claw with three points
      const c = tint || '#e8dcc0';
      p(6, 20, 16, 6, '#6a4a34');
      p(8, 16, 12, 5, '#8a6a4a');
      p(10, 10, 8, 7, c);
      p(9, 6, 3, 6, c); p(14, 4, 3, 8, c); p(19, 6, 3, 6, c);
      p(9, 6, 1, 4, '#ffffff'); p(14, 4, 1, 5, '#ffffff');
      p(6, 24, 20, 3, '#4a3222');
      p(12, 18, 4, 4, '#3a2a1e');
    },
    fish(p, tint) {
      const body = tint || '#a8ecff';
      p(5, 12, 16, 8, body); p(7, 10, 12, 3, body); p(7, 19, 12, 2, body);
      p(2, 8, 4, 7, body); p(2, 16, 4, 7, body); p(4, 12, 3, 7, '#0d1418');
      p(8, 14, 3, 3, '#0d1418'); p(9, 15, 1, 1, '#ffffff');
      p(13, 12, 6, 1, '#e6faff'); p(14, 22, 6, 2, '#3f7f92');
      p(21, 5, 2, 2, body); p(23, 3, 2, 2, body);
    },
    wasteland(p) {
      // a dead city and the small sun that ended it
      p(1, 22, 30, 8, '#4a3a2a');
      p(2, 16, 5, 7, '#3a3028'); p(8, 12, 4, 11, '#3a3028');
      p(13, 18, 6, 5, '#3a3028'); p(20, 14, 4, 9, '#3a3028');
      p(25, 19, 5, 4, '#3a3028');
      p(3, 18, 1, 2, '#241e18'); p(9, 14, 1, 2, '#241e18');
      p(21, 16, 1, 2, '#241e18'); p(26, 20, 1, 2, '#241e18');
      p(17, 3, 6, 5, '#ffd9a0'); p(15, 6, 10, 3, '#e0a060');
      p(18, 8, 4, 6, '#c88a4a'); p(19, 14, 2, 8, '#a07a4a');
      p(12, 9, 3, 2, '#c88a4a'); p(25, 8, 3, 2, '#c88a4a');
      p(9, 24, 2, 2, '#c8e06a'); p(23, 25, 2, 2, '#c8e06a');
    },
    raiderking(p) {
      // the helmet of a walking tank, with the visor lit
      p(7, 4, 18, 4, '#8a8a76');
      p(6, 8, 20, 14, '#6a6a5a');
      p(8, 11, 16, 4, '#1a1a14');
      p(8, 11, 16, 2, '#c8e06a');
      p(9, 16, 3, 3, '#3a3a30'); p(13, 16, 3, 3, '#3a3a30');
      p(17, 16, 3, 3, '#3a3a30'); p(21, 16, 2, 3, '#3a3a30');
      p(5, 22, 22, 3, '#3a3a30');
      p(4, 25, 6, 4, '#6a6a5a'); p(22, 25, 6, 4, '#6a6a5a');
      p(9, 25, 14, 3, '#8a5a2a');
      p(8, 1, 3, 4, '#8a8a76'); p(14, 0, 3, 5, '#8a8a76'); p(20, 1, 3, 4, '#8a8a76');
    },
    skull(p) {
      p(8, 5, 16, 13, '#e0d6c0'); p(10, 18, 12, 5, '#e0d6c0');
      p(11, 9, 4, 5, '#1a1410'); p(17, 9, 4, 5, '#1a1410');
      p(14, 15, 4, 3, '#1a1410'); p(12, 23, 2, 4, '#c8bca4');
      p(15, 23, 2, 4, '#c8bca4'); p(18, 23, 2, 4, '#c8bca4');
    },
    forge(p) {
      p(6, 20, 20, 4, '#6a6a76'); p(9, 16, 14, 4, '#8a8a98');
      p(12, 12, 8, 4, '#5a5a66'); p(14, 6, 4, 6, '#ff8a3d');
      p(12, 3, 8, 3, '#ffd76a'); p(4, 24, 24, 3, '#3a3a44');
    },
    ice(p) {
      p(14, 3, 4, 26, '#a8ecff'); p(8, 9, 16, 3, '#d6f8ff');
      p(10, 16, 12, 3, '#8fd8ff'); p(6, 22, 20, 3, '#6fb8d8');
      p(15, 5, 2, 8, '#ffffff');
    },
    beast(p) {
      p(6, 8, 20, 14, '#8a6a3a'); p(8, 4, 5, 6, '#e0c8a0');
      p(19, 4, 5, 6, '#e0c8a0'); p(10, 12, 4, 3, '#ffd76a');
      p(18, 12, 4, 3, '#ffd76a'); p(12, 18, 8, 3, '#3a2410');
      p(13, 21, 2, 4, '#e0c8a0'); p(17, 21, 2, 4, '#e0c8a0');
    },
    bishop(p) {
      p(12, 4, 8, 16, '#d8c39a'); p(14, 2, 4, 4, '#e8bd63');
      p(9, 20, 14, 4, '#b0a08c'); p(8, 24, 16, 5, '#8a7a66');
      p(14, 10, 4, 6, '#3a2a18'); p(15, 8, 2, 2, '#e8bd63');
    },
    marshal(p) {
      p(8, 6, 16, 12, '#c8c8d4'); p(10, 10, 12, 3, '#2a2a34');
      p(14, 2, 4, 5, '#ff5c4d'); p(6, 18, 20, 4, '#9a9aa8');
      p(12, 22, 8, 6, '#7a7a88');
    },
    bone(p) {
      p(6, 20, 18, 4, '#e0d6c0'); p(4, 18, 4, 8, '#e0d6c0');
      p(22, 18, 4, 8, '#e0d6c0'); p(18, 6, 10, 10, '#e8bd63');
      p(20, 8, 6, 6, '#a8862e');
    },
    storm(p) {
      p(14, 2, 6, 10, '#8fd8ff'); p(8, 10, 12, 4, '#d6f0ff');
      p(12, 14, 8, 6, '#8fd8ff'); p(10, 20, 8, 4, '#d6f0ff');
      p(8, 24, 6, 5, '#8fd8ff');
    },
    flame(p) {
      p(12, 4, 8, 8, '#ffd76a'); p(8, 10, 16, 10, '#ff8a3d');
      p(6, 18, 20, 8, '#ff5c2b'); p(10, 24, 12, 4, '#8a2410');
      p(14, 12, 4, 8, '#fff2c0');
    },
    obsidian(p) {
      p(9, 3, 14, 5, '#3a3352'); p(7, 8, 18, 12, '#241a35');
      p(10, 11, 12, 3, '#c48dff'); p(14, 20, 4, 7, '#1a1428');
      p(10, 24, 12, 5, '#2a2240');
    },
    wing(p) {
      p(4, 8, 10, 4, '#e2f0ff'); p(18, 8, 10, 4, '#e2f0ff');
      p(6, 12, 8, 4, '#c0d6e6'); p(18, 12, 8, 4, '#c0d6e6');
      p(13, 6, 6, 16, '#eaf6ff'); p(14, 22, 4, 6, '#c0d6e6');
    },
    crown(p) {
      p(6, 12, 20, 10, '#e8bd63'); p(6, 8, 4, 6, '#ffd76a');
      p(14, 5, 4, 9, '#ffd76a'); p(22, 8, 4, 6, '#ffd76a');
      p(10, 16, 3, 3, '#ff5c4d'); p(19, 16, 3, 3, '#5aa8ff');
    },
    pirate(p) {
      p(4, 8, 24, 4, '#1a1a22'); p(8, 4, 16, 5, '#2a2a34');
      p(10, 12, 12, 10, '#e0d6c0'); p(12, 15, 3, 3, '#1a1410');
      p(18, 15, 3, 3, '#1a1410'); p(12, 22, 8, 3, '#e0d6c0');
    },
    hammer(p) {
      p(6, 6, 20, 8, '#8a8a98'); p(8, 4, 16, 3, '#c8c8d4');
      p(14, 14, 4, 14, '#6a4a2a'); p(12, 26, 8, 3, '#4a3018');
    },
    raven(p) {
      p(10, 8, 12, 10, '#2a2a34'); p(6, 12, 6, 4, '#1a1a22');
      p(20, 12, 6, 4, '#1a1a22'); p(13, 10, 3, 3, '#e8bd63');
      p(16, 16, 4, 3, '#e8bd63'); p(12, 18, 8, 8, '#1a1a22');
    },
    dragon(p) {
      p(8, 8, 16, 12, '#4a7a3a'); p(6, 4, 5, 6, '#6a9a4a');
      p(21, 4, 5, 6, '#6a9a4a'); p(11, 12, 4, 3, '#ffd76a');
      p(18, 12, 4, 3, '#ffd76a'); p(12, 18, 8, 4, '#2a4a1a');
      p(14, 22, 4, 5, '#4a7a3a');
    },
    alien(p) {
      p(11, 4, 10, 8, '#9fe8c8'); p(8, 10, 16, 10, '#7fd0b0');
      p(10, 13, 4, 5, '#0a1a14'); p(18, 13, 4, 5, '#0a1a14');
      p(12, 21, 8, 5, '#5aa88a'); p(14, 24, 4, 3, '#0a1a14');
    },
    trident(p) {
      p(14, 6, 4, 22, '#e8bd63'); p(8, 4, 3, 10, '#ffd76a');
      p(14, 2, 4, 10, '#ffd76a'); p(21, 4, 3, 10, '#ffd76a');
      p(8, 12, 16, 3, '#e8bd63');
    },
    badge(p) {
      p(10, 8, 12, 12, '#ffd06a'); p(12, 10, 8, 8, '#8a6a1a');
      p(14, 12, 4, 4, '#ffd06a'); p(8, 20, 16, 4, '#c8a03a');
    },
    gun(p) {
      p(6, 12, 20, 5, '#8a8a98'); p(8, 17, 6, 8, '#6a4a2a');
      p(14, 17, 4, 5, '#4a4a56'); p(22, 10, 4, 3, '#c8c8d4');
      p(6, 12, 4, 5, '#c8c8d4');
    },
    clover(p) {
      p(12, 4, 8, 8, '#6fbf5a'); p(4, 12, 8, 8, '#6fbf5a');
      p(20, 12, 8, 8, '#6fbf5a'); p(12, 20, 8, 8, '#6fbf5a');
      p(14, 14, 4, 4, '#3a7a2a'); p(15, 22, 2, 8, '#3a7a2a');
    },
    demon(p) {
      p(10, 6, 12, 12, '#7a1e14'); p(6, 2, 5, 8, '#e8d6b0');
      p(21, 2, 5, 8, '#e8d6b0'); p(12, 10, 3, 3, '#ffd76a');
      p(18, 10, 3, 3, '#ffd76a'); p(12, 18, 8, 4, '#3a0c08');
      p(13, 22, 2, 4, '#e8d6b0'); p(17, 22, 2, 4, '#e8d6b0');
    },
    robot(p) {
      p(8, 6, 16, 12, '#b8bcc8'); p(10, 10, 12, 4, '#ff3b2b');
      p(10, 18, 12, 6, '#8a8e9a'); p(6, 8, 3, 8, '#6a6e7a');
      p(23, 8, 3, 8, '#6a6e7a'); p(13, 20, 6, 2, '#3a3e4a');
    },
    bride(p) {
      p(12, 4, 8, 7, '#e8c8a0'); p(10, 11, 12, 10, '#e8d76a');
      p(8, 12, 3, 8, '#e8d76a'); p(21, 12, 3, 8, '#e8d76a');
      p(11, 21, 4, 7, '#1a1a22'); p(17, 21, 4, 7, '#1a1a22');
      p(13, 7, 2, 2, '#1a1410'); p(18, 7, 2, 2, '#1a1410');
    },
    sword(p, tint) {
      const c = tint || '#c8d0e0';
      p(14, 3, 4, 18, c); p(12, 21, 8, 3, '#8a6a3a');
      p(14, 24, 4, 6, '#4a3018'); p(15, 5, 2, 12, '#ffffff');
    },
    road(p) {
      p(4, 24, 24, 4, '#8a7a5a'); p(10, 18, 4, 6, '#8a7a5a');
      p(18, 12, 4, 6, '#8a7a5a'); p(6, 6, 6, 6, '#3a5a2a');
      p(20, 4, 6, 8, '#3a5a2a');
    },
    doc(p) {
      p(6, 8, 20, 4, '#2a2a34'); p(10, 4, 12, 5, '#3a3a44');
      p(10, 12, 12, 6, '#e8c8a0'); p(12, 14, 2, 2, '#1a1410');
      p(18, 14, 2, 2, '#1a1410'); p(20, 18, 6, 4, '#8a8a98');
    },
    ship(p) {
      p(4, 18, 24, 6, '#6a4a2a'); p(6, 24, 20, 3, '#3a2a18');
      p(14, 4, 3, 14, '#4a3018'); p(17, 6, 8, 8, '#e0d6c0');
      p(8, 8, 6, 8, '#c8bca4');
    },
    hall(p) {
      p(4, 12, 24, 4, '#6a4a2a'); p(6, 16, 4, 10, '#4a3018');
      p(22, 16, 4, 10, '#4a3018'); p(10, 8, 12, 4, '#8a6a3a');
      p(12, 20, 8, 6, '#e8bd63');
    },
    portal(p) {
      p(8, 4, 16, 4, '#ff5c2b'); p(6, 8, 4, 16, '#ff5c2b');
      p(22, 8, 4, 16, '#ff5c2b'); p(8, 24, 16, 4, '#ff5c2b');
      p(12, 10, 8, 12, '#8a2410'); p(14, 12, 4, 8, '#ffd76a');
    },
    chest(p) {
      p(5, 12, 22, 12, '#8a5a2a'); p(5, 10, 22, 4, '#a87a3a');
      p(13, 14, 6, 6, '#e8bd63'); p(15, 16, 2, 3, '#3a2a18');
      p(5, 24, 22, 3, '#5a3a18');
    },
    mimic(p) {
      p(4, 9, 24, 15, '#6a4322'); p(4, 7, 24, 4, '#8a5a2a');
      p(4, 24, 24, 4, '#3a2412');
      p(7, 15, 18, 8, '#150d07');
      for (let i = 0; i < 5; i++) { p(8 + i * 4, 15, 2, 3, '#f4ecd8'); p(8 + i * 4, 20, 2, 3, '#f4ecd8'); }
      p(14, 18, 6, 4, '#c8515a');
      p(4, 10, 2, 6, '#6d7482'); p(26, 10, 2, 6, '#6d7482');
      p(9, 8, 4, 2, '#ffd76a'); p(19, 8, 4, 2, '#ffd76a');
      p(1, 17, 3, 2, '#f4ecd8'); p(28, 17, 3, 2, '#f4ecd8');
    },
    mimic_pal(p) {
      p(8, 13, 16, 10, '#6a4322'); p(8, 11, 16, 3, '#8a5a2a');
      p(8, 22, 16, 3, '#3a2412'); p(10, 17, 12, 4, '#150d07');
      for (let i = 0; i < 3; i++) p(11 + i * 4, 16, 2, 3, '#f4ecd8');
      p(12, 12, 3, 2, '#ffd76a'); p(18, 12, 3, 2, '#ffd76a');
    },
    mimic_tooth(p) {
      p(10, 5, 12, 15, '#ffd76a'); p(12, 8, 8, 10, '#ffe9a8');
      p(13, 13, 6, 10, '#e8bd63'); p(15, 22, 2, 4, '#c9971f');
      p(11, 5, 10, 2, '#fff4cc');
    },
    giant(p) {
      p(4, 18, 24, 8, '#5a5b4a'); p(8, 12, 16, 6, '#6d6e5a');
      p(6, 20, 20, 4, '#4a4b3a'); p(10, 8, 12, 4, '#8a8b74');
      p(8, 6, 6, 4, '#8a8b74'); p(18, 6, 6, 4, '#8a8b74');
      p(11, 9, 3, 2, '#e8e0a0'); p(18, 9, 3, 2, '#e8e0a0');
      p(13, 14, 6, 3, '#3f4034'); p(7, 16, 4, 4, '#5a7a3a');
      p(22, 15, 4, 5, '#5a7a3a');
    },
    giant_armor(p) {
      p(9, 4, 14, 6, '#8a8b74'); p(8, 10, 16, 10, '#a4a58c');
      p(10, 12, 12, 6, '#8a8b74'); p(12, 13, 8, 2, '#6d6e5a');
      p(6, 12, 3, 8, '#6d6e5a'); p(23, 12, 3, 8, '#6d6e5a');
      p(11, 21, 4, 6, '#8a8b74'); p(17, 21, 4, 6, '#8a8b74');
      p(9, 5, 4, 2, '#d8e0b0'); p(19, 5, 3, 2, '#d8e0b0');
    },
    kraken(p) {
      p(5, 12, 22, 12, '#13343c'); p(8, 6, 16, 8, '#25606a');
      p(10, 3, 12, 5, '#3f8a94'); p(4, 22, 24, 4, '#0a2228');
      p(9, 10, 5, 3, '#d8fbff'); p(18, 10, 5, 3, '#d8fbff');
      p(11, 11, 2, 2, '#101c20'); p(20, 11, 2, 2, '#101c20');
      p(12, 17, 8, 3, '#0a1418');
      p(2, 24, 4, 5, '#25606a'); p(26, 24, 4, 5, '#25606a');
      p(7, 26, 3, 4, '#13343c'); p(22, 26, 3, 4, '#13343c');
    },
    pelican(p) {
      p(4, 14, 24, 8, '#5a6a5a'); p(8, 8, 16, 8, '#6a7a68');
      p(10, 4, 12, 6, '#7a8a76'); p(4, 14, 24, 2, '#8a9a86');
      p(6, 22, 6, 4, '#8fe8ff'); p(20, 22, 6, 4, '#8fe8ff');
      p(12, 10, 8, 4, '#2a3a3a'); p(13, 11, 6, 2, '#8fe8ff');
      p(4, 18, 5, 6, '#3a4a3a');
    },
    chief(p) {
      p(9, 4, 14, 8, '#3a6a3a'); p(8, 12, 16, 10, '#4a7a4a');
      p(10, 14, 12, 6, '#2a5a2a'); p(11, 6, 10, 3, '#ffd76a');
      p(6, 12, 3, 7, '#4a7a4a'); p(23, 12, 3, 7, '#4a7a4a');
      p(11, 22, 4, 6, '#2a4a2a'); p(17, 22, 4, 6, '#2a4a2a');
      p(24, 14, 6, 2, '#3a4a4a'); p(28, 14, 2, 2, '#8fe8ff');
    },
    zealot(p) {
      p(10, 4, 12, 8, '#5a4a8a'); p(8, 2, 16, 4, '#8a7aff');
      p(11, 8, 4, 2, '#8fe8ff'); p(18, 8, 4, 2, '#8fe8ff');
      p(8, 12, 16, 12, '#5a4a8a'); p(6, 12, 4, 6, '#8a7aff');
      p(22, 12, 4, 6, '#8a7aff'); p(11, 24, 4, 6, '#2a1a4a');
      p(18, 24, 4, 6, '#2a1a4a'); p(26, 10, 3, 16, '#d8c8ff');
      p(25, 8, 5, 3, '#ffffff');
    },
    ma5(p) {
      p(3, 12, 22, 4, '#3a4a4a'); p(3, 12, 22, 1, '#5a6a6a');
      p(6, 16, 5, 6, '#2a3a3a'); p(13, 16, 4, 5, '#2a3a3a');
      p(23, 11, 6, 3, '#2a3a3a'); p(27, 11, 2, 2, '#8fe8ff');
      p(8, 9, 8, 3, '#4a5a5a'); p(16, 10, 4, 2, '#8fe8ff');
    },
    kraken_maw(p) {
      p(4, 12, 22, 4, '#13343c'); p(4, 12, 22, 1, '#2a6a72');
      p(6, 8, 3, 4, '#d8e8e8'); p(11, 8, 3, 4, '#d8e8e8'); p(16, 8, 3, 4, '#d8e8e8');
      p(6, 16, 3, 4, '#d8e8e8'); p(11, 16, 3, 4, '#d8e8e8'); p(16, 16, 3, 4, '#d8e8e8');
      p(2, 13, 3, 2, '#0a2228'); p(25, 13, 3, 2, '#0a2228');
      p(9, 13, 12, 2, '#5fc8d8');
    },
    ufo(p) {
      p(6, 14, 20, 5, '#9aa1bb'); p(10, 10, 12, 5, '#c8d0e0');
      p(12, 12, 8, 3, '#8fe8ff'); p(10, 19, 3, 3, '#ffd76a');
      p(19, 19, 3, 3, '#ffd76a'); p(14, 22, 4, 4, 'rgba(143,232,255,0.5)');
    },
    rift(p) {
      p(14, 2, 4, 28, '#c48dff'); p(10, 6, 4, 8, '#8a5ac8');
      p(18, 12, 4, 8, '#8a5ac8'); p(12, 20, 3, 6, '#e0c8ff');
      p(6, 10, 3, 4, '#5a3a8a'); p(23, 16, 3, 4, '#5a3a8a');
    },
    rex(p) {
      p(6, 8, 18, 10, '#6a8a4a'); p(20, 12, 6, 6, '#7a9a5a');
      p(22, 14, 3, 2, '#1a1410'); p(8, 18, 6, 8, '#5a7a3a');
      p(16, 18, 4, 8, '#5a7a3a'); p(10, 4, 4, 5, '#4a6a2a');
    },
    wave(p) {
      p(4, 18, 24, 4, '#5aa8ff'); p(6, 14, 8, 4, '#8fd8ff');
      p(16, 12, 10, 4, '#8fd8ff'); p(4, 22, 24, 4, '#3a78c8');
      p(8, 26, 16, 3, '#2a5a98');
    },
    handheld(p) {
      p(8, 4, 16, 24, '#c8c8d4'); p(10, 8, 12, 10, '#3a5a2a');
      p(11, 20, 4, 4, '#2a2a34'); p(17, 20, 3, 3, '#ff5c4d');
      p(17, 24, 3, 3, '#5aa8ff');
    },
    door(p) {
      p(8, 4, 16, 24, '#4a3018'); p(10, 6, 12, 20, '#2a1a0c');
      p(18, 14, 3, 3, '#e8bd63'); p(6, 26, 20, 3, '#6a4a2a');
    },
    stage(p) {
      // a low stage, two spots, and a singer leaning into the mic
      p(1, 26, 30, 6, '#241726'); p(3, 20, 26, 5, '#3a2432');
      p(9, 9, 14, 11, '#160b16'); p(9, 10, 2, 8, '#ff3d6a');
      p(20, 10, 2, 8, '#ff3d6a');
      p(13, 13, 6, 7, '#2c1030'); p(14, 10, 4, 4, '#c89878');
      p(14, 7, 2, 4, '#ff3d6a'); p(18, 14, 6, 2, '#c8c8d4');
      p(24, 14, 2, 8, '#2a2028');
      p(6, 3, 1, 9, '#e8bd63'); p(25, 4, 1, 8, '#e8bd63');
      p(2, 24, 4, 2, '#0d0b12'); p(26, 24, 4, 2, '#0d0b12');
    },
    rainbow(p) {
      p(4, 10, 24, 3, '#ff5c4d'); p(6, 14, 20, 3, '#ffd34d');
      p(8, 18, 16, 3, '#6fbf5a'); p(10, 22, 12, 3, '#5aa8ff');
      p(4, 26, 6, 4, '#c8c8d4'); p(22, 26, 6, 4, '#c8c8d4');
    },
    grass(p) {
      p(4, 24, 24, 4, '#3a5a2a'); p(8, 16, 3, 8, '#6fbf5a');
      p(14, 12, 3, 12, '#6fbf5a'); p(20, 18, 3, 6, '#6fbf5a');
      p(11, 20, 3, 4, '#8fd86a');
    },
    coin(p) {
      p(10, 8, 12, 16, '#e8bd63'); p(12, 10, 8, 12, '#a8862e');
      p(14, 12, 4, 8, '#ffd76a'); p(8, 24, 16, 3, '#8a6a1e');
    },
    orb(p) {
      // a small orange ball with stars in it, and no explanation at all
      p(9, 7, 14, 18, '#ffb23d'); p(7, 11, 18, 10, '#ffb23d');
      p(6, 13, 20, 6, '#ffd76a'); p(9, 9, 4, 3, '#fff0c0');
      p(12, 12, 2, 2, '#c8401a'); p(17, 12, 2, 2, '#c8401a');
      p(14, 15, 2, 2, '#c8401a'); p(19, 17, 2, 2, '#c8401a');
      p(10, 18, 2, 2, '#c8401a'); p(9, 25, 14, 2, '#a8641a');
    },
    ember(p) {
      p(14, 6, 4, 10, '#ffd76a'); p(11, 12, 10, 8, '#ff8a3d');
      p(9, 18, 14, 6, '#ff5c2b'); p(6, 24, 20, 3, '#3a3a44');
      p(15, 8, 2, 6, '#fff2c0');
    }
  };

  function drawArt(kind, x, y, size, lit, tint) {
    const u = size / 32;
    const p = (a, b, w, h, c) => rect(x + a * u, y + b * u, w * u, h * u, c);
    rect(x - 1, y - 1, size + 2, size + 2, '#05060a');
    rect(x, y, size, size, '#120f0c');
    if (!lit) {
      // a hooded shape and a question mark: no spoilers
      p(10, 8, 12, 6, '#1b1b24'); p(8, 14, 16, 14, '#1b1b24');
      p(12, 12, 8, 4, '#0d0d14');
      text('?', x + size / 2, y + size / 2 - size * 0.22, Math.max(7, Math.round(size * 0.5)), '#3a3f4d', 'center');
      rect(x, y, size, 1, 'rgba(232,189,99,0.18)');
      return;
    }
    const f = ART[kind] || ART.skull;
    f(p, tint);
    rect(x, y, size, 1, 'rgba(232,189,99,0.35)');
    rect(x, y + size - 1, size, 1, 'rgba(0,0,0,0.6)');
  }

  // ---------------------------------------------------------------- entries
  const ENTRIES = [
    // ---- the thirteen campaign bosses
    mainEntry(0, 'knight', 'The first gate had a keeper. He had a big axe and a small imagination. I took the gate and left him the axe.'),
    mainEntry(1, 'skull', 'A pile of bones that stood up and objected. I put it back down, in a tidier pile.'),
    mainEntry(2, 'forge', 'It was made of the foundry and it hit like the foundry. I cooled it down the hard way.'),
    mainEntry(3, 'ice', 'Something cold that would not stay dead. It is staying dead now. I checked twice.'),
    mainEntry(4, 'beast', 'The orchard grew a beast. I pruned it. The trees did not thank me.'),
    mainEntry(5, 'bishop', 'A drowned man in a wet hat, still preaching. I ended the sermon.'),
    mainEntry(6, 'marshal', 'A soldier who never lost. He has now. He took it badly.'),
    mainEntry(7, 'bone', 'He sold bones. He is bones. The market is closed.'),
    mainEntry(8, 'storm', 'It called the storm down on me. I called it something worse. The storm stopped.'),
    mainEntry(9, 'flame', 'A king of hot rock. I put him out like a campfire and walked on.'),
    mainEntry(10, 'obsidian', 'My reflection, but ruder. It broke. I did not.'),
    mainEntry(11, 'wing', 'A winged thing made of window. It sang. Then it shattered. I kept a piece.'),
    mainEntry(12, 'crown', 'The throne was empty and the king was hollow. Now both are. The vigil is over.'),

    // ---- random event bosses
    {
      id: 'blackbeard', cat: 'eventbosses', art: 'pirate', title: 'BLACKBEARD',
      text: 'Blackbeard is dead. His ship is quiet. His crew is quieter. I kept the money and left the hat.',
      check: g => bossDead(g, 'Blackbeard')
    },
    {
      id: 'thor', cat: 'eventbosses', art: 'hammer', title: 'THOR',
      text: 'Thor hit me with a hammer the size of a door. I hit him back. He stopped. The hall went very quiet after that.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage === 'thor-done'); }
    },
    {
      id: 'odin', cat: 'eventbosses', art: 'raven', title: 'ODIN',
      text: 'Odin watched me beat his champion, then fought me himself. He lost. Badly. I did not gloat. Much.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage === 'odin-done'); }
    },
    {
      id: 'dragon', cat: 'eventbosses', art: 'dragon', title: 'THE HOARD DRAGON',
      text: 'The hoard dragon and I came to an understanding. The understanding was: I leave, it lives. It remembers me now.',
      check: g => { const d = seam('__dragon'); return !!(d && d.friend); }
    },
    {
      id: 'queen', cat: 'eventbosses', art: 'alien', title: 'THE ALIEN QUEEN',
      text: 'The alien queen is dead. Her children are dead. The ship is quiet and smells of acid. I am keeping the sword.',
      check: g => bossDead(g, 'The Alien Queen')
    },
    {
      id: 'rancor', cat: 'eventbosses', art: 'claw', title: 'THE RANCOR',
      text: 'The Rancor is dead. It took a long time and most of my flasks. It fell in its own pit, which feels right. I took a claw on the way out.',
      check: g => { const r = seam('__rancor'); return !!(r && r.done); }
    },
    {
      id: 'aquaman', cat: 'eventbosses', art: 'trident', title: 'AQUAMAN',
      text: 'Aquaman fell. I took his trident. He will not need it where he is going, and I needed it where I was standing.',
      check: g => bossDead(g, 'Aquaman')
    },
    {
      id: 'gym', cat: 'eventbosses', art: 'badge', title: 'THE GYM LEADER',
      text: 'Beat the gym leader. He gave me a badge and a look that said "never come back". I took both.',
      check: g => { const b = seam('__gb'); return bossDead(g, 'Gym Leader') || !!(b && b.champion); }
    },
    {
      id: 'billy', cat: 'eventbosses', art: 'gun', title: 'BILLY THE KID',
      text: 'Billy the Kid is dead. He was fast. I was faster. The desert keeps its secrets and I keep my hat.',
      check: g => bossDead(g, 'Billy the Kid')
    },
    {
      id: 'clover-king', cat: 'eventbosses', art: 'clover', title: 'KING CLOVER',
      text: 'Killed their king. He threw the pot at me, then the coins, then his dignity. Lord of the Crooked Gold. He was furious, greedy, and very loud about both.',
      check: g => { const c = seam('__clover'); return !!(c && c.king); }
    },
    {
      id: 'mimic-king', cat: 'eventbosses', art: 'mimic', title: 'THE MIMIC KING',
      text: 'Found a treasure chest following me today. Turns out it had teeth. Killed the bastard. Kept his kid. The kid seems useful.',
      check: g => { const m = seam('__mimic'); return !!(m && m.king); }
    },
    {
      id: 'giant-boss', cat: 'eventbosses', art: 'giant', title: 'THE ANCIENT GIANT',
      text: 'Thought I found a mountain. Turns out it was a sleeping giant. Woke him up. He was understandably upset. Took his clothes afterward. I\'m beginning to see a pattern.',
      check: g => { const gi = seam('__giant'); return !!(gi && gi.beaten); }
    },
    {
      id: 'pelican-zealot', cat: 'eventbosses', art: 'zealot', title: 'THE ELITE ZEALOT',
      text: 'A Covenant commander with a sword of light and a shield that laughed at my first ten hits. The green soldier and I put it down together. It did not laugh after that.',
      check: g => { const p = seam('__pelican'); return !!(p && p.beaten); }
    },
    {
      id: 'kraken-boss', cat: 'eventbosses', art: 'kraken', title: 'THE KRAKEN',
      text: 'Found myself in the middle of a storm. Something grabbed my leg. Then another something grabbed the boat. There was a giant squid. Killed it. Took its teeth. Lovely vacation.',
      check: g => { const k = seam('__kraken'); return !!(k && k.beaten); }
    },
    {
      id: 'hellwarden', cat: 'eventbosses', art: 'demon', title: 'THE HELL WARDEN',
      text: 'The gate at the end of hell had a keeper. It had a hammer, a temper and a great many teeth. I took its gate, its hammer and its blade, and left it the teeth.',
      check: g => !!(g && g.run && g.run.hellWarden)
    },
    {
      id: 't1000', cat: 'eventbosses', art: 'robot', title: 'THE SILVER MAN',
      text: 'It came through a tear and it has not stopped since. Bullets annoy it. Swords annoy it. I am running out of ideas.',
      check: g => { const h = seam('__hunter'); return !!(h && h.active); }
    },
    {
      id: 'raiderking', cat: 'eventbosses', art: 'raiderking', title: 'THE RAIDER KING',
      text: 'The king of the wastes wore a tank like a coat. He hit me with a fist the size of a door, then with the ground itself. I hit him back until the tank was mine. It fits.',
      check: g => !!(g && g.run && g.run.t45)
    },

    // ---- side quests: the bride's list
    {
      id: 'bride-meet', cat: 'sidequests', art: 'bride', title: 'THE BRIDE',
      text: 'A woman in a yellow tracksuit asked me to help her kill five people. She did not say please. I said yes anyway.',
      check: g => { const b = seam('__bride'); return !!(b && b.met); }
    },
    {
      id: 'bride-road', cat: 'sidequests', art: 'road', title: 'THE ROAD HOME',
      text: 'Left the hunt for a while. She understood. She is waiting somewhere with a sword and no patience.',
      check: g => { const b = seam('__bride'); return !!(b && b.met && !b.done && b.stage > 0); }
    },
    {
      id: 'bride-vernita', cat: 'sidequests', art: 'bride', title: 'VERNITA GREEN',
      text: 'Killed a housewife in her own kitchen. She started it. The cereal was already on the table.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 1); }
    },
    {
      id: 'bride-oren', cat: 'sidequests', art: 'sword', tint: '#8fe8ff', title: 'O-REN ISHII',
      text: 'Fought a woman with a sword in a garden of blue leaves. She was very polite about the whole thing. I was not.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 2); }
    },
    {
      id: 'bride-budd', cat: 'sidequests', art: 'gun', title: 'BUDD',
      text: 'A man in a trailer with a shotgun and no manners. He is dead now. The trailer is quiet.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 3); }
    },
    {
      id: 'bride-elle', cat: 'sidequests', art: 'sword', tint: '#c48dff', title: 'ELLE DRIVER',
      text: 'A one-eyed woman with a bad temper and a taste for poison. She tried it on me. I objected with a sword.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 4); }
    },
    {
      id: 'bride-bill', cat: 'sidequests', art: 'bride', title: 'BILL',
      text: 'The last one. He talked for a while, then he stopped talking. The house is very quiet now.',
      check: g => { const b = seam('__bride'); return !!(b && b.done); }
    },
    {
      id: 'bride-done', cat: 'sidequests', art: 'sword', tint: '#e8d76a', title: 'FIVE NAMES',
      text: 'Five names, five fights, one long night. I got a sword, a friend, and a story nobody will believe.',
      check: g => { const b = seam('__bride'); return !!(b && b.done); }
    },

    // ---- companions
    {
      id: 'dragonfriend', cat: 'companions', art: 'dragon', title: 'THE DRAGON',
      text: 'The dragon follows me now. It burns what I point at. I have decided to like it. It has decided to tolerate me.',
      check: g => { const d = seam('__dragon'); return !!(d && d.friend); }
    },
    {
      id: 'doc', cat: 'companions', art: 'doc', title: 'DOC HOLLIDAY',
      text: 'Doc Holliday rides with me. He coughs, he shoots, he complains. Good company, for a dying man with a gun.',
      check: g => { const w = seam('__west'); return !!(w && w.doc); }
    },
    {
      id: 'monster', cat: 'companions', art: 'beast', title: 'THE MONSTER',
      text: 'I keep a monster in my pack. It eats nothing, says nothing, and heals me when things die. Do not ask how. It works.',
      check: g => { const b = seam('__gb'); return !!(b && b.monster); }
    },
    {
      id: 'bride-companion', cat: 'companions', art: 'bride', title: 'BEATRIX',
      text: 'She fights beside me now. She does not talk much. She does not miss.',
      check: g => { const b = seam('__bride'); return !!(b && b.companion); }
    },
    {
      id: 'clover-pal', cat: 'companions', art: 'clover', title: 'THE SMALL THIEF',
      text: 'One of the little green men follows me now. He does not fight. He steals. Coins find their way out of dead men\'s pockets and into mine. I have decided not to ask.',
      check: g => { const c = seam('__clover'); return !!(c && c.pal); }
    },
    {
      id: 'mimic-pal', cat: 'companions', art: 'mimic_pal', title: 'THE MIMIC KID',
      text: 'The king had a small one. It follows me now, digs up coins and looks at me with those little gold eyes. It has not bitten me. Yet.',
      check: g => { const m = seam('__mimic'); return !!(m && m.pal); }
    },
    {
      id: 'finnegan', cat: 'companions', art: 'fish', tint: '#7fe8ff', title: 'FINNEGAN',
      text: 'He followed me out of the aquarium in a bubble of his own water. He does not fight. He mends me a little when I am hurt. He says the water remembers. I have decided not to ask what it remembers.',
      check: g => { const a = seam('__aquarium'); return !!(a && a.owned); }
    },

    // ---- friends and companions: the vigil's helpers (was the menu's FRIENDS page)
    {
      id: 'vigil-keeper', cat: 'companions', art: 'knight', ref: true, title: 'THE VIGIL KEEPER',
      text: 'You. The one who keeps getting up. Die and your gear waits where you fell.',
      status: () => 'ALWAYS WITH YOU',
      check: () => true
    },
    {
      id: 'ember', cat: 'companions', art: 'ember', ref: true, title: 'THE EMBER',
      text: 'A lit waypoint in each level. It refills your flasks: three of 48 HP.',
      status: () => 'ONE IN EVERY LEVEL',
      check: () => true
    },
    {
      id: 'chest', cat: 'companions', art: 'chest', ref: true, title: 'THE CHEST',
      text: 'Three per level, free to open. Gear and gold, if you live to reach them.',
      status: () => 'THREE IN EVERY LEVEL',
      check: () => true
    },
    {
      id: 'corpse', cat: 'companions', art: 'skull', ref: true, title: 'YOUR CORPSE',
      text: 'Your old body, lying where you died. Walk to it and take every item back.',
      status: () => 'NOTHING IS LOST FOR GOOD',
      check: () => true
    },

    // ---- weapons: the fourteen melee types and the five rarities
    //      (was the menu's WEAPONS page; always readable, never counted)
    ...MELEE.map(w => ({
      id: 'melee-' + w.id, cat: 'weapons', art: 'sword', tint: w.tint, ref: true,
      title: w.name.toUpperCase(),
      text: w.text,
      stats: () => 'DMG ' + w.dmg + '  ·  SPD ' + w.spd.toFixed(2) + '  ·  REACH ' + w.reach.toFixed(2),
      check: () => true
    })),
    {
      id: 'rarities', cat: 'weapons', art: 'coin', ref: true, title: 'THE SIX RARITIES',
      text: 'A drop is one type at one rarity. Rarity multiplies damage. You start with the Chipped Blade: damage 6. Gear is never lost on death. Mythic is not a drop: only a named blade carries it.',
      status: () => ['WORN ×1.00  ·  FINE ×1.22  ·  RARE ×1.50', 'CURSED ×1.86  ·  RELIC ×2.25  ·  MYTHIC ×3.20'],
      check: () => true
    },
    {
      id: 'godsbane', cat: 'weapons', art: 'sword', tint: '#ff8a2b', title: 'GODSBANE',
      text: 'The smith of the Hollow Keep forged it to kill a god, and it worked. He will not say which god. It hangs warm by the forge, and it is the only Mythic blade in the world.',
      stats: () => 'DMG 1,500  ·  SPD 0.95  ·  REACH 1.12  ·  MYTHIC  ·  1,000,000 GOLD',
      check: g => hasBase(g, 'godsbane')
    },

    // ---- weapons: the named finds from the events
    {
      id: 'lasersword', cat: 'weapons', art: 'sword', tint: '#8fe8ff', title: 'THE LASER SWORD',
      text: 'Took a laser sword from the alien queen. It hums. It cuts. It is better than mine, and mine was expensive.',
      check: g => hasBase(g, 'laserblade')
    },
    {
      id: 'trident', cat: 'weapons', art: 'trident', title: 'THE TRIDENT',
      text: 'Aquaman\'s trident. Three points, no mercy. The sea gave it up and the sea can have it back when I am dead.',
      check: g => hasBase(g, 'trident')
    },
    {
      id: 'revolver', cat: 'weapons', art: 'gun', title: 'THE REVOLVER',
      text: 'A revolver. Six shots, one hand, no manners. The West taught me and I paid attention.',
      check: g => hasBase(g, 'revolver')
    },
    {
      id: 'mjolnir', cat: 'weapons', art: 'hammer', title: 'MJOLNIR',
      text: 'I am carrying Mjolnir. Yes, that one. No, I will not give it back. He can come and ask for it.',
      check: g => hasBase(g, 'mjolnir')
    },
    {
      id: 'crown', cat: 'weapons', art: 'crown', title: 'A CROWN',
      text: 'Won a crown. It is heavy, it is gold, and it does nothing at all. I wear it anyway. It suits me.',
      check: g => { const h = seam('__helmets'); return !!(h && h.owned && h.owned.length); }
    },
    {
      id: 'bride-katana', cat: 'weapons', art: 'sword', tint: '#e8d76a', title: "THE BRIDE'S KATANA",
      text: 'Her katana. Sharp, light, and very rude to armour. It cuts better than it talks.',
      check: g => hasItem(g, 'beatrix')
    },
    {
      id: 'rancor-claw', cat: 'weapons', art: 'claw', tint: '#ff9a5c', title: "RANCOR'S CLAW",
      text: 'A claw the length of my arm, still heavy with the thing it came from. Slow to lift, and it ends fights in one or two swings.',
      check: g => hasItem(g, 'rancor')
    },
    {
      id: 'clover-blade', cat: 'weapons', art: 'sword', tint: '#e8bd63', title: 'CROOKED GOLD',
      text: 'A golden sword with a crooked edge. It cuts well enough. It also feels like stolen money, because it is.',
      check: g => hasItem(g, 'clover')
    },
    {
      id: 'clover-charm', cat: 'weapons', art: 'clover', title: 'THE LUCKY CHARM',
      text: 'A small four-leaf clover on a string. Supposedly it brings luck. Supposedly the last owner was a king. He is dead, so I have doubts.',
      check: g => { const c = seam('__clover'); return !!(c && c.charm); }
    },
    {
      id: 'mimic-hoard', cat: 'weapons', art: 'mimic_tooth', title: "THE KING'S TOOTH",
      text: 'Took a golden tooth from the hoard. It is too big for my mouth and too soft to cut with. I keep it anyway. Some things you keep because you won.',
      check: g => { const m = seam('__mimic'); return !!(m && m.hoard); }
    },
    {
      id: 'giant-armor', cat: 'weapons', art: 'giant_armor', title: "THE GIANT'S ARMOR",
      text: 'Stone armor from the mountain that walked. Helm, chest, gauntlets and legs. Too big for me. I took it anyway. It fits better than it should.',
      check: g => hasItem(g, 'giant')
    },
    {
      id: 'pelican-ma5', cat: 'weapons', art: 'ma5', title: 'MA5 ASSAULT RIFLE',
      text: 'A rifle from a war I do not understand. Thirty-two rounds, a light that shows where it points, and a kick like a mule. The green soldier gave it to me without a word.',
      check: g => hasItem(g, 'pelican')
    },
    {
      id: 'kraken-maw', cat: 'weapons', art: 'kraken_maw', title: "KRAKEN'S MAW",
      text: 'A jaw of black brine, still wet, still warm. It cuts like the sea hates what it touches. I took its teeth. It is becoming a habit.',
      check: g => hasItem(g, 'kraken')
    },
    {
      id: 'hellfire', cat: 'weapons', art: 'sword', tint: '#ff8a3d', title: 'THE HELLFIRE BLADE',
      text: 'The warden\'s blade. It is warm to the touch and it hums when it cuts. I earned it in the worst place I have ever been.',
      check: g => hasBase(g, 'hellfire')
    },

    // ---- random events
    {
      id: 'pirates', cat: 'events', art: 'ship', title: 'TAKEN BY PIRATES',
      text: 'Kidnapped by pirates. Their captain had a beard like a burnt hedge and the manners to match. I took his ship apart, plank by plank.',
      check: g => { const p = seam('__pirates'); return !!(p && p.active); }
    },
    {
      id: 'valhalla', cat: 'events', art: 'hall', title: 'THE HALL OF THE SLAIN',
      text: 'Died, woke up in a hall of heroes, and was told to prove myself. The mead was warm. The company was loud. The ceiling was very high.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage); }
    },
    {
      id: 'hell', cat: 'events', art: 'portal', title: 'A TRIP TO HELL',
      text: 'Visited Hell. The decor was red, the neighbours were loud, and the exit was guarded. Worse than the brochures promised.',
      check: g => { const h = seam('__hell'); return !!(h && h.active); }
    },
    {
      id: 'hoard', cat: 'events', art: 'chest', title: 'THE CHEST OPENED BACK',
      text: 'Opened a chest. It opened back. Now I am standing in a world of gold with goblins and a very large lizard. Apparently this is my job now.',
      check: g => { const d = seam('__dragon'); return !!(d && d.active); }
    },
    {
      id: 'ufo', cat: 'events', art: 'ufo', title: 'A LIGHT TOOK ME',
      text: 'A light took me off the road. Grey things with big eyes looked at me the way a farmer looks at a sick goat. I objected with a sword.',
      check: g => { const u = seam('__ufo'); return !!(u && u.active); }
    },
    {
      id: 'rift', cat: 'events', art: 'rift', title: 'THE SKY TORE OPEN',
      text: 'The sky tore open and something with too many arms came through. I closed it the only way I know. With violence and bad language.',
      check: g => { const r = seam('__rift'); return !!(r && r.active); }
    },
    {
      id: 'past', cat: 'events', art: 'rex', title: 'THE PAST',
      text: 'Walked into the past. The air was thick, the beasts were bigger, and nobody had invented manners yet. I fit right in.',
      check: g => { const p = seam('__past'); return !!(p && p.active); }
    },
    {
      id: 'hunter', cat: 'events', art: 'robot', title: 'SOMETHING METAL',
      text: 'Something made of metal is walking behind me. It does not get tired. It does not get bored. It does not take a hint. Rude.',
      check: g => { const h = seam('__hunter'); return !!(h && h.active); }
    },
    {
      id: 'west', cat: 'events', art: 'doc', title: 'THE OLD WEST',
      text: 'Woke up in the Old West. Sand, sun, and a man who shoots first and apologises never. I bought a hat. It helped.',
      check: g => { const w = seam('__west'); return !!(w && w.active); }
    },
    {
      id: 'sea', cat: 'events', art: 'wave', title: 'A FALL UNDER THE SEA',
      text: 'Fell in a pit and landed under the sea. Mermaids. A man with a trident and a bad attitude. My boots are still wet.',
      check: g => { const s = seam('__sea'); return !!(s && s.active); }
    },
    {
      id: 'wasteland', cat: 'events', art: 'wasteland', title: 'THE WASTELAND',
      text: 'Found a wasteland full of lunatics. Watched a miniature sun rise in the distance. Got attacked by raiders. Their leader was wearing an entire walking tank. Killed him. Took the tank. Honestly, not the worst day.',
      check: g => { const w = seam('__wasteland'); return !!(g && g.run && (g.run.wasteland || (w && w.active))); }
    },
    {
      id: 'gameboy', cat: 'events', art: 'handheld', title: 'THE SMALL MACHINE',
      text: 'Found a small machine in a chest. It pulled me into a green world of tall grass and monsters. I caught some. Do not ask me to explain.',
      check: g => { const b = seam('__gb'); return !!(b && (b.active || b.found || b.count > 0)); }
    },
    {
      id: 'secret', cat: 'events', art: 'door', title: 'A CRACK IN THE WALL',
      text: 'Found a crack in a wall. Behind it: a chest, a stranger, and advice I did not ask for. The chest was worth it.',
      check: g => { const s = seam('__secret'); return !!(s && s.active); }
    },
    {
      id: 'clover-rainbow', cat: 'events', art: 'rainbow', title: 'THE END OF THE RAINBOW',
      text: 'Found the end of a rainbow. Naturally, there was gold. Naturally, nobody was guarding it. I had a bad feeling and no manners, so I went for it.',
      check: g => { const c = seam('__clover'); return !!(c && c.active); }
    },
    {
      id: 'clover-ambush', cat: 'events', art: 'clover', title: 'LITTLE GREEN BASTARDS',
      text: 'Tried to take a pot of gold. Six small men in green took offence. They hit like wasps and shouted like drunks. I am still finding coins in my boots.',
      check: g => { const c = seam('__clover'); return !!(c && c.active && c.stage === 'ambush'); }
    },
    {
      id: 'godzilla', cat: 'events', art: 'godzilla', title: 'THE KING OF MONSTERS',
      text: 'I was walking peacefully when a fucking mountain started chasing me. It destroyed half the countryside. I ran. I am not ashamed. Some things are above my pay grade.',
      check: g => {
        const gz = seam('__godzilla');
        return !!(gz && (gz.active || (g && g.run && (g.run.godzillaSeen || g.run.godzillaDone))));
      }
    },
    {
      id: 'godzilla-scale', cat: 'events', art: 'scale', tint: '#5a7a7a', title: "GODZILLA'S SCALE",
      text: 'A plate the size of a door, off the back of the mountain. I carry a strip of it now. It is heavier than it looks and it stops a blade dead.',
      check: g => hasItem(g, 'godzilla')
    },
    {
      id: 'heaven', cat: 'events', art: 'heaven', tint: '#ffe9a8', title: 'THE CELESTIAL SANCTUARY',
      text: 'Apparently, even death has its benefits. Woke up in Heaven. Angels were singing, the clouds were beautiful, and nobody tried to kill me. Had to solve three bloody puzzles to get through the front door. Got a blessing out of it, though. Might consider coming back. Preferably without dying.',
      check: g => {
        const hv = seam('__heaven');
        return !!(hv && (hv.active || (g && g.run && g.run.heavenSeen)));
      }
    },
    {
      id: 'heaven-trials', cat: 'events', art: 'trial', title: 'WISDOM HAS OPENED THE GATES',
      text: 'Three trials: three candles, a riddle about a map, and three angels arguing about doors. The doubter told the truth by accident, which I have decided not to think about. The gates opened and nobody hit me. I could get used to this.',
      check: g => { const hv = seam('__heaven'); return !!(hv && hv.completed); }
    },
    {
      id: 'divine-favor', cat: 'events', art: 'favor', tint: '#ffd76a', title: 'DIVINE FAVOR',
      text: 'A blessing from the other side, worn as a relic. It is warm, it is quiet, and it has one promise in it. When death comes knocking, the heavens may answer the door instead.',
      check: g => { const hv = seam('__heaven'); return !!(hv && hv.favor); }
    },
    {
      id: 'stepped-on', cat: 'events', art: 'skull', title: 'STEPPED ON',
      text: 'The mountain stepped on me. I woke in hell again. The Warden asked what did it. I told him. He did not know the name. I do not think he gets out much.',
      check: g => !!(g && g.run && g.run.steppedOn)
    },
    {
      id: 'rancor-pit', cat: 'events', art: 'skull', title: 'THE RANCOR PIT',
      text: 'Fell into a pit. Found myself in some underground creature arena. There was a giant monster waiting for me. Killed it. Took one of its claws. Starting to think people need better security around their holes.',
      check: g => { const r = seam('__rancor'); return !!(r && (r.active || (g && g.run && g.run.rancorSeen))); }
    },
    {
      id: 'pizza-run', cat: 'events', art: 'chest', title: 'PIZZA TIME',
      text: 'Got hired to deliver a pizza to four giant turtles living in the sewers. Nearly lost the entire order several times. They tipped me with weapons. Honestly, best delivery job I\'ve ever had.',
      check: g => { const pz = seam('__pizza'); return !!(pz && (pz.active || (g && g.run && g.run.pizzaSeen))); }
    },
    {
      id: 'pizza-win', cat: 'events', art: 'chest', title: 'TIP WELL EARNED',
      text: 'The box arrived intact. Four turtles, one pizza, no complaints. They paid me in steel and told me to come back. I may have found a second job.',
      check: g => { const pz = seam('__pizza'); return !!(pz && pz.won); }
    },
    {
      id: 'pizza-lose', cat: 'events', art: 'skull', title: 'THE ORDER WAS LOST',
      text: 'The pizza did not survive the street. The turtles were polite about it, which was worse. No tip. No weapon. I walked home with an empty box and a lesson.',
      check: g => { const pz = seam('__pizza'); return !!(pz && pz.failed); }
    },
    {
      id: 'mimic-stalk', cat: 'events', art: 'chest', title: 'THE CHEST THAT FOLLOWED',
      text: 'Found a chest with no owner. It was gone when I turned around, then it was behind me again. Either I am losing my mind, or that treasure has legs.',
      check: g => { const m = seam('__mimic'); return !!(m && m.seen); }
    },
    {
      id: 'giant-seen', cat: 'events', art: 'giant', title: 'THE STRANGE MOUNTAIN',
      text: 'Found a mountain with a face in it. The mountain was breathing. I told myself it was the wind. The wind did not have a nose.',
      check: g => { const gi = seam('__giant'); return !!(gi && gi.seen); }
    },
    {
      id: 'pelican-abduct', cat: 'events', art: 'pelican', title: 'THE FLYING METAL CARRIAGE',
      text: 'Got abducted by a flying metal carriage. Ended up defending some enormous spaceship with a green armored soldier. He barely spoke. Good fighter, though. Took his rifle. I think he likes me.',
      check: g => { const p = seam('__pelican'); return !!(p && p.seen); }
    },
    {
      id: 'pelican-chief', cat: 'events', art: 'chief', title: 'THE GREEN SOLDIER',
      text: 'A soldier in green armor, with a gold face and a rifle that never stops. He says little. He shoots a great deal. I have decided to trust him.',
      check: g => { const p = seam('__pelican'); return !!(p && p.chiefSeen); }
    },
    {
      id: 'kraken-seen', cat: 'events', art: 'kraken', title: 'THE DROWNED STORM',
      text: 'The road turned to water. The rain came up from below. I stepped into a hole in the world and the world was an ocean.',
      check: g => { const k = seam('__kraken'); return !!(k && k.seen); }
    },
    {
      id: 'kraken-survive', cat: 'events', art: 'kraken', title: 'WHAT THE WATER SENT',
      text: 'The water threw arms at me. Big ones. I cut what I could and jumped the rest. The sea kept coming and I kept standing.',
      check: g => { const k = seam('__kraken'); return !!(k && k.survived); }
    },
    {
      id: 'kraken-emerge', cat: 'events', art: 'kraken', title: 'IT CAME UP',
      text: 'The whole sea stood up. Eyes like lamps, a beak like a door. It looked at me the way a man looks at a snack.',
      check: g => { const k = seam('__kraken'); return !!(k && k.bossSeen); }
    },
    {
      id: 'giant-wake', cat: 'events', art: 'giant', title: 'THE MOUNTAIN STOOD UP',
      text: 'Touched the mountain. The mountain stood up. The birds left in a hurry. I should have followed them.',
      check: g => { const gi = seam('__giant'); return !!(gi && gi.awake); }
    },

    // ---- secrets and discoveries
    {
      id: 'fish', cat: 'discoveries', art: 'fish', tint: '#a8ecff', title: 'THE DIPLOMATIC FISH',
      text: 'Met a strange man who told me life has many doors. Then he gave me a fish. Apparently, monsters respect diplomacy now. I have questions.',
      status: () => {
        const r = (typeof GAME !== 'undefined' && GAME.run) ? GAME.run : null;
        const n = (r && r.peace) ? r.peace.length : 0;
        return n ? ['KINGS PARLEYED: ' + n + '  ·  NOT ONE BLOW STRUCK'] : ['A PERMANENT RELIC  ·  WEAR IT TO TALK'];
      },
      check: () => { const f = seam('__fish'); return !!(f && f.owned()); }
    },
    {
      id: 'hoardplace', cat: 'discoveries', art: 'chest', title: 'THE WORLD IN THE CHEST',
      text: 'There is a world inside the chests. Gold, bones, and a dragon. I have a map now. It is in my head and it is not for sale.',
      check: g => { const d = seam('__dragon'); return !!(d && d.active); }
    },
    {
      id: 'valhallahall', cat: 'discoveries', art: 'hall', title: 'THE HALL ITSELF',
      text: 'The hall of Valhalla is real. Long tables, broken shields, and heroes who never stop talking about themselves.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage); }
    },
    {
      id: 'hellplace', cat: 'discoveries', art: 'portal', title: 'THE CORRIDORS BELOW',
      text: 'Hell has corridors. Long ones. Something with a chainsaw lives at the end of them. I did not stay for tea.',
      check: g => { const h = seam('__hell'); return !!(h && h.active); }
    },
    {
      id: 'seaplace', cat: 'discoveries', art: 'wave', title: 'THE DROWNED KINGDOM',
      text: 'Under the sea there is a drowned kingdom with a lift. The lift works. The king does not. I used both.',
      check: g => { const s = seam('__sea'); return !!(s && s.active); }
    },
    {
      id: 'routeone', cat: 'discoveries', art: 'grass', title: 'ROUTE ONE',
      text: 'Route One is green and loud and full of small monsters. I caught one. It is mine now. I have no idea what it eats.',
      check: g => { const b = seam('__gb'); return !!(b && b.active); }
    },
    {
      id: 'hiddenroom', cat: 'discoveries', art: 'door', title: 'THE ROOM IN THE WALL',
      text: 'The walls have rooms in them. Small ones. Warm ones. Somebody left a chest and a chair and a stranger with opinions.',
      check: g => { const s = seam('__secret'); return !!(s && s.active); }
    },
    {
      id: 'lastshow', cat: 'discoveries', art: 'stage', title: 'THE LAST SHOW ON EARTH',
      text: "Found a hidden door behind a suspicious-looking wall. Expected treasure. Found a punk rock concert instead. Loud guitars, questionable beer, and a room full of people throwing themselves at each other. Didn't fight a single monster. Best bloody discovery yet.",
      check: g => { const c = seam('__concert'); return !!(c && c.seen); }
    },
    {
      id: 'poker', cat: 'discoveries', art: 'skull', tint: '#ffd76a', title: 'THE SKELETON POKER GAME',
      text: 'Found a hidden room containing four skeletons playing poker. They invited me to join. Won a ridiculous amount of gold. They accused me of cheating despite being dead and having no idea how cards work. Good evening overall.',
      check: g => { const p = seam('__poker'); return !!(p && p.seen); }
    },
    {
      id: 'devroom', cat: 'discoveries', art: 'fish', tint: '#8fe8ff', title: "THE DEVELOPER'S ROOM",
      text: "Found a hidden door leading somewhere that shouldn't exist. Floating objects, unfinished creatures, strange messages and a fish I've apparently met before. I'm starting to think someone is building this world around me. I have questions. The fish has no answers.",
      check: g => { const d = seam('__devroom'); return !!(d && d.seen); }
    },
    {
      id: 'aquarium', cat: 'discoveries', art: 'wave', tint: '#7fe8ff', title: 'THE UNDERGROUND AQUARIUM',
      text: "Found an underground aquarium filled with strange fish. One of them started following me around. It talks. I don't know why I'm surprised anymore. Took the little bastard with me. His name is Finnegan.",
      check: g => {
        const a = seam('__aquarium');
        return !!(a && (a.seen || (g && g.run && g.run.aquaSeen)));
      }
    },
    {
      id: 'firstdeath', cat: 'discoveries', art: 'skull', title: 'THE FIRST DEATH',
      text: 'Died for the first time today. It was less dramatic than the stories say. The walk back was longer than the dying.',
      check: g => !!(g && g.deaths > 0)
    },
    {
      id: 'disco', cat: 'discoveries', art: 'crown', title: 'THE UNDEAD DISCO',
      text: 'Found a hidden room full of skeletons dancing under magical lights. Apparently, the dead have better nightlife than the living. Joined them for a while. Acquired a ridiculous crown. I should probably stop asking questions.',
      check: g => { const d = seam('__disco'); return !!(d && (d.seen || (g && g.run && g.run.discoSeen))); }
    },
    {
      id: 'seer', cat: 'discoveries', art: 'skull', tint: '#c9a0ff', title: 'THE FORTUNE TELLER',
      text: 'Found a fortune teller in a hidden chamber. Claimed to know my future. Spoke in riddles about gods, monsters, doors and things yet to come. Not particularly helpful. Unfortunately, some of it sounded convincing.',
      check: g => { const f = seam('__fortune'); return !!(f && (f.seen || (g && g.run && g.run.seerSeen))); }
    },
    {
      id: 'otherknight', cat: 'discoveries', art: 'knight', tint: '#bfe8ff', title: 'THE OTHER KNIGHT',
      text: "Found a mirror in a hidden room. It showed my reflection. At first, everything seemed normal. Then it started moving without me. It knew things I hadn't said. I left before it got any worse. I'm not particularly interested in meeting myself.",
      check: g => { const m = seam('__mirror'); return !!(m && (m.seen || (g && g.run && g.run.mirrorSeen))); }
    },
    {
      id: 'lonelyghost', cat: 'discoveries', art: 'skull', tint: '#cfe4ff', title: 'THE LONELY GHOST',
      text: "Found a ghost sitting alone in an abandoned room. Apparently, it has been waiting for someone for several centuries. We talked for a while. It gave me a small keepsake and thanked me for listening. Strange. I've fought monsters, gods, and things that shouldn't exist. Somehow, this was one of the harder encounters to walk away from.",
      check: g => { const gh = seam('__ghost'); return !!(gh && gh.met); }
    },
    {
      id: 'skeletonbard', cat: 'discoveries', art: 'skull', tint: '#e8bd63', title: 'THE SKELETON BARD',
      text: "A skeleton bard appeared during a boss fight and decided to provide musical accompaniment. Apparently, my performance was worthy of an epic soundtrack until I got hit. Then he started playing sad violin music. I'm beginning to think he was making fun of me.",
      check: g => { const b = seam('__bard'); return !!(b && (b.seen || (g && g.run && g.run.bardSeen))); }
    },
    {
      id: 'keeper', cat: 'discoveries', art: 'coin', title: 'THE KEEPER',
      text: 'A keeper appeared by the gate and sold me a sword for gold. He knew my name. I did not ask how. I paid and left.',
      check: g => { const s = seam('__shop'); return !!(s && s.keeper); }
    },

    // ---- unlocks: the six helmets and the record (was the menu's UNLOCKS page)
    {
      id: 'helm-vigil', cat: 'unlocks', art: 'knight', ref: true, title: 'VIGIL HELM',
      text: 'The one I woke up in. It fits, which is more than I can say for the rest of this place.',
      status: () => helmetStatus('vigil', 'YOURS FROM THE START'),
      check: () => helmetOwned('vigil')
    },
    {
      id: 'helm-rift', cat: 'unlocks', art: 'rift', ref: true, title: 'RIFT VISOR',
      text: 'Glass from the tear. I pulled it out of a world that should not have been there, and it has not stopped humming.',
      status: () => helmetStatus('rift', 'WIN THE RIFT EVENT'),
      check: () => helmetOwned('rift')
    },
    {
      id: 'helm-tyrant', cat: 'unlocks', art: 'rex', ref: true, title: 'TYRANT CREST',
      text: 'A bone from the far past, worn as a crown. The thing it came from was bigger than the door I found it behind.',
      status: () => helmetStatus('tyrant', 'PUT DOWN THE TYRANT KING'),
      check: () => helmetOwned('tyrant')
    },
    {
      id: 'helm-silver', cat: 'unlocks', art: 'robot', ref: true, title: 'SILVER SKULL',
      text: 'It fits too well. I try not to think about why a machine would have a head my size.',
      status: () => helmetStatus('silver', 'PUT DOWN THE SILVER MAN'),
      check: () => helmetOwned('silver')
    },
    {
      id: 'helm-winged', cat: 'unlocks', art: 'wing', ref: true, title: 'WINGED HELM',
      text: 'From the hall of the slain. The heroes there had no use for it. They were already dead, and loud about it.',
      status: () => helmetStatus('winged', 'REACH VALHALLA'),
      check: () => helmetOwned('winged')
    },
    {
      id: 'seer-token', cat: 'unlocks', art: 'coin', tint: '#c9a0ff', ref: true, title: "THE SEER'S TOKEN",
      text: 'A small pendant shaped like a closed eye. The fortune teller said it does nothing. She was right, and I wear it anyway.',
      status: () => { const f = seam('__fortune'); return (f && f.token) ? 'OWNED · WORN ALWAYS' : 'LOCKED · TAKE IT FROM THE FORTUNE TELLER'; },
      check: () => { const f = seam('__fortune'); return !!(f && f.token); }
    },
    {
      id: 'shattered-reflection', cat: 'unlocks', art: 'rift', tint: '#bfe8ff', ref: true, title: 'SHATTERED REFLECTION',
      text: 'A piece of the mirror, worn at the collar. It shows a knight that is always a half-step late. It changes nothing. That is not the same as doing nothing.',
      status: () => { const m = seam('__mirror'); return (m && m.shard) ? 'OWNED · WORN ALWAYS' : 'LOCKED · TAKE IT FROM THE MIRROR'; },
      check: () => { const m = seam('__mirror'); return !!(m && m.shard); }
    },
    {
      id: 'forgotten-keepsake', cat: 'unlocks', art: 'coin', tint: '#cfe4ff', title: 'THE FORGOTTEN KEEPSAKE',
      text: "A small token belonging to someone who waited a very long time. It carries no great power, only the memory of someone who didn't want to be forgotten.",
      status: () => {
        const gh = seam('__ghost');
        if (gh && gh.keepsake) return gh.carried ? 'CARRIED · +15% FLASK HEALING' : 'OWNED · IN THE KEEP';
        return 'LOCKED · LISTEN TO THE GHOST';
      },
      check: () => { const gh = seam('__ghost'); return !!(gh && gh.keepsake); }
    },
    {
      id: 'helm-disco', cat: 'unlocks', art: 'crown', ref: true, title: 'DISCO CROWN',
      text: 'A small ball of mirrors, worn as a crown. The king of the disco gave it to me because I danced. It does nothing at all, which is the whole point.',
      status: () => helmetStatus('disco', 'TAKE IT FROM THE DISCO KING'),
      check: () => helmetOwned('disco')
    },
    {
      id: 'helm-thorns', cat: 'unlocks', art: 'crown', ref: true, title: 'CROWN OF THORNS',
      text: 'Thirteen kings paid for this. It is the last helmet, and the only one that is not given. It is taken.',
      status: () => {
        const h = seam('__helmets');
        if (h && helmetOwned('thorns')) return h.equipped === 'thorns' ? 'WORN NOW' : 'OWNED';
        const bosses = (h && h.bosses) ? h.bosses.length : 0;
        return 'LOCKED · ' + bosses + ' OF ' + TOTAL_BOSSES + ' KINGS BEATEN';
      },
      check: () => helmetOwned('thorns')
    },
    {
      id: 'record', cat: 'unlocks', art: 'crown', ref: true, title: 'THE RECORD',
      text: 'What this browser has earned, kept between visits: the helmets I own, the kings I have beaten, the runs I have started, and the game I left saved. It saves at each level and at an ember: S on the pause screen.',
      status: () => recordLines(),
      check: () => true
    },

        // ---- enemies: the four kinds that roam the levels (was the menu's ENEMIES page)
    {
      id: 'husk', cat: 'enemies', art: 'skull', ref: true, title: 'HUSK',
      text: 'WALKS AT YOU AND SWINGS. Every level adds +9% damage and +2% speed to them. The last level is 3× harder than the first.',
      stats: () => enemyStats('husk'),
      check: () => true
    },
    {
      id: 'cultist', cat: 'enemies', art: 'demon', ref: true, title: 'CULTIST',
      text: 'KEEPS ITS DISTANCE AND CASTS. Close the gap before it finishes the words.',
      stats: () => enemyStats('cultist'),
      check: () => true
    },
    {
      id: 'bat', cat: 'enemies', art: 'raven', ref: true, title: 'BAT',
      text: 'FLIES, DIVES FROM ABOVE. Fast and weak. Watch the ceiling.',
      stats: () => enemyStats('bat'),
      check: () => true
    },
    {
      id: 'brute', cat: 'enemies', art: 'beast', ref: true, title: 'BRUTE',
      text: 'SLOW, SLAMS AND SENDS WAVES OUT. Roll through the wave, then hit back.',
      stats: () => enemyStats('brute'),
      check: () => true
    }
  ];

  // ---------------------------------------------------------------- the new shelves
  // The book had nine sections that mixed places, fights, loot and the old menu
  // index pages. The words are all kept, but each page now goes on one of seven
  // shelves a player can browse: what he found, who he met, what he was asked to
  // do, what happened, what he fought, what he carries, and how far he has come.
  const CAT_MAP = {
    main: 'bestiary', eventbosses: 'bestiary', enemies: 'bestiary',
    weapons: 'inventory', companions: 'characters', unlocks: 'history',
    sidequests: 'quests', events: 'events', discoveries: 'discoveries'
  };
  // pages whose shelf is not the one their old section gives them
  const SHELF = {
    'bride-meet': 'characters', 'bride-companion': 'characters',
    'doc': 'characters', 'finnegan': 'characters', 'dragonfriend': 'characters',
    'monster': 'characters', 'clover-pal': 'characters', 'mimic-pal': 'characters',
    'keeper': 'characters',
    'bride-road': 'quests', 'bride-done': 'quests', 'heaven-trials': 'quests',
    'pizza-run': 'quests',
    'firstdeath': 'history', 'stepped-on': 'history',
    'pizza-win': 'history', 'pizza-lose': 'history',
    'divine-favor': 'inventory', 'godzilla-scale': 'inventory'
  };
  // Game knowledge, not a discovery: a player may read these from the first
  // minute. Everything else stays hidden until it happens to him.
  const ALWAYS = {};
  for (const e of ENTRIES) {
    if (e.id.indexOf('melee-') === 0 || e.id === 'rarities' ||
      e.id === 'vigil-keeper' || e.id === 'ember' || e.id === 'chest' ||
      e.id === 'corpse') ALWAYS[e.id] = true;
  }
  // The item each page is about. An acquired item never makes a second page.
  const BASE_OF = {
    'godsbane': 'godsbane', 'lasersword': 'laserblade', 'trident': 'trident',
    'revolver': 'revolver', 'mjolnir': 'mjolnir', 'bride-katana': 'beatrix',
    'rancor-claw': 'rancor', 'clover-blade': 'clover', 'mimic-hoard': 'mimictooth',
    'pelican-ma5': 'ma5', 'kraken-maw': 'krakenmaw', 'hellfire': 'hellfire',
    'fish': 'diplomaticfish', 'divine-favor': 'divinefavor',
    'godzilla-scale': 'godzilla', 'forgotten-keepsake': 'keepsake'
  };

  const BY_ID = {};
  const CLAIMED = {};                 // item base -> the page that owns it
  for (const e of ENTRIES) {
    const shelf = SHELF[e.id] || CAT_MAP[e.cat];
    e.cat = CATS.some(c => c.id === shelf) ? shelf : 'discoveries';
    if (!ALWAYS[e.id]) e.ref = false;
    if (BASE_OF[e.id]) { e.base = BASE_OF[e.id]; CLAIMED[e.base] = e.id; }
    BY_ID[e.id] = e;
  }

  // A living status for the pages that change while the story moves.
  const STATE = {
    'bride-meet': () => { const b = seam('__bride'); return b && b.done ? 'COMPLETED' : 'IN PROGRESS'; },
    'bride-road': () => 'IN PROGRESS',
    'bride-vernita': () => 'TARGET DOWN',
    'bride-oren': () => 'TARGET DOWN',
    'bride-budd': () => 'TARGET DOWN',
    'bride-elle': () => 'TARGET DOWN',
    'bride-bill': () => 'COMPLETED',
    'bride-done': () => 'COMPLETED',
    'heaven-trials': () => 'COMPLETED',
    'pizza-run': () => {
      const pz = seam('__pizza');
      if (pz && pz.won) return 'DELIVERED';
      if (pz && pz.failed) return 'FAILED';
      return 'IN PROGRESS';
    },
    'fnaf': () => { const f = seam('__fnaf'); return f && f.unlocked ? 'SURVIVED' : 'IN PROGRESS'; },
    'temple': () => { const t = seam('__temple'); return t && (t.won || t.done) ? 'ESCAPED' : 'IN PROGRESS'; },
    'dragonball': () => { const d = seam('__dragonball'); return d && d.part1 ? 'COMPLETED' : 'IN PROGRESS'; }
  };
  for (const id in STATE) if (BY_ID[id]) BY_ID[id].state = STATE[id];

  // the reward or outcome a page should show, where the fight gave one
  const REWARD = {
    'bride-done': 'BEATRIX FIGHTS BESIDE YOU',
    'giant-boss': 'THE ANCIENT STONE ARMOUR',
    'kraken-boss': "KRAKEN'S MAW",
    'hellwarden': 'THE HELLFIRE BLADE',
    'fnaf-boss': 'ONE OF FIVE PIZZERIA RELICS',
    'lunar-boss': 'THE MOON CHEESE WHEEL',
    'raditz': 'ONE DRAGON BALL',
    'frieza-boss': 'A SPELL, IF YOU WON',
    'mimic-king': "THE KING'S TOOTH",
    'gym': 'A BADGE AND A STORY'
  };
  for (const id in REWARD) if (BY_ID[id] && !BY_ID[id].reward) BY_ID[id].reward = REWARD[id];

  function addEntry(e) {
    if (!e || !e.id || BY_ID[e.id]) return null;
    if (!CATS.some(c => c.id === e.cat)) e.cat = 'discoveries';
    e.title = String(e.title || e.name || e.id).toUpperCase();
    e.text = String(e.text || e.desc || 'The knight has nothing to say about this yet. That is unlike him.');
    e.art = e.art || 'knight';
    e.ref = !!e.ref;
    if (!e.reward && REWARD[e.id]) e.reward = REWARD[e.id];
    ENTRIES.push(e);
    BY_ID[e.id] = e;
    if (e.base) CLAIMED[e.base] = e.id;
    return e;
  }

  // ---- pages for content that had none
  // The pizzeria, the temple, the Saiyan saga and the lunar crisis all existed
  // in the game and never reached the book. Each one now has an event page, and
  // the fights they contain have a bestiary page.
  addEntry({
    id: 'fnaf', cat: 'events', art: 'stage', title: 'THE OLD PIZZERIA',
    text: 'A hidden door opened on a restaurant that should have been demolished years ago. The door slammed behind me. Five broken entertainers wanted a word. I gave them one, with a sword. The place still smells of old pizza and bad wiring.',
    check: g => {
      const f = seam('__fnaf');
      return !!(f && (f.active || f.cleared || (g && g.run && (g.run.fnafSeen || g.run.fnafDone))));
    }
  });
  addEntry({
    id: 'temple', cat: 'events', art: 'door', title: 'THE TEMPLE TRAP',
    text: 'A stone door stood open in a corridor, which should have been the first warning. Inside: a quiet hall, an altar, and then a boulder the size of a house. I ran. The temple did not offer a second opinion.',
    check: g => {
      const t = seam('__temple');
      return !!(t && (t.active || t.won || t.done));
    }
  });
  addEntry({
    id: 'dragonball', cat: 'events', art: 'orb', title: 'THE SAIYAN CRATER',
    text: 'An orange seam opened in the air and spat me into a crater. A man with a tail was arguing with two strangers about his brother, and then the brother arrived. I helped. A good man died anyway. I kept the orange ball because he asked me to, and because it is the only thing left.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(d.active || f.saga_started || f.part_1_completed); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'frieza', cat: 'events', art: 'orb', title: 'THE TYRANT',
    text: 'The orange ball brought company: a pale tyrant with a tail and very good manners about murder. He took the ball. I took exception. The crater got a second crater.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_2_completed || f.part_2_victory || f.part_2_defeat); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'last-chase', cat: 'events', art: 'orb', title: 'THE LAST CHASE',
    text: 'The tyrant came back for the ball and me. He brought a laser, a temper and a family resemblance. I brought a knight, a sword and bad language. One of us left. I am writing this, so it was me.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_3_completed || f.part_3_failed); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'fnaf-boss', cat: 'bestiary', art: 'robot', title: 'THE ANIMATRONICS',
    text: 'A bear, a rabbit, a chicken, a fox and one more bear that had been left to think about what it did. They are machines, but they move like they are angry. The gold one does not blink. I checked.',
    stats: 'FIVE FIGHTS  ·  ONE RESTAURANT  ·  NO REFUNDS',
    check: g => { const f = seam('__fnaf'); return !!(f && (f.cleared || (g && g.run && g.run.fnafDone))); }
  });
  addEntry({
    id: 'lunar-boss', cat: 'bestiary', art: 'alien', title: 'REY MYSTERIO',
    text: 'A luchador on the Moon, guarding a cheese field. He did not speak. He did not need to. He threw me into a crater and I threw him out of it. The mask stays on the Moon.',
    check: g => {
      const l = seam('__lunar');
      if (!l) return false;
      try { return !!(l.bosses || l.done); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'raditz', cat: 'bestiary', art: 'alien', title: 'RADITZ',
    text: 'A tall man with a tail and a scanner, looking for his brother. He found him. Then he found me. He was winning until the good man held him still. I do not like fights that end like that.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_1_completed || f.saga_started); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'frieza-boss', cat: 'bestiary', art: 'alien', title: 'FRIEZA',
    text: 'A tyrant who talks like a landlord and fights like a star. He has more forms than a bad contract and no patience for either. I put him down. He was surprised, which was the best part.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_2_victory || f.part_3_completed); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'goku', cat: 'characters', art: 'knight', tint: '#ffb35c', title: 'THE MAN WITH THE TAIL',
    text: 'He fights like a storm and apologises like a farmer. He died saving a world that was not his. I keep his orange ball. If he comes back, he can have it. I will pretend I was keeping it safe.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_1_completed || f.saga_started); } catch (e) { return false; }
    }
  });
  addEntry({
    id: 'piccolo', cat: 'characters', art: 'demon', tint: '#6fbf5a', title: 'THE GREEN MAN',
    text: 'A green stranger with a cape and a plan that involved dying. It worked. I do not trust plans that involve dying, but I have used one or two myself.',
    check: g => {
      const d = seam('__dragonball');
      if (!d) return false;
      try { const f = d.flags || {}; return !!(f.part_1_completed || f.saga_started); } catch (e) { return false; }
    }
  });

  // the hall between the roads has a page of its own; the smith has a name
  addEntry({
    id: 'hollow-keep', cat: 'discoveries', art: 'hall', title: 'THE HOLLOW KEEP',
    text: 'A hall between the roads, with a gate at one end and a forge at the other. Everyone here is polite, helpful and dead. There is a room that is only my book. I have questions about the architect.',
    check: () => false
  });
  addEntry({
    id: 'blacksmith', cat: 'characters', art: 'forge', title: 'THE BLACKSMITH',
    text: 'A dead smith with a live forge. He made Godsbane to kill a god, and it worked. Now he wants a great deal of gold to make another. I respect a man who knows what his work is worth.',
    check: () => false
  });

  // ---- spells and abilities
  const SPELL_NOTE = {
    bolt: 'Emberbolt. A small hot argument, thrown from the hand. It has never won a debate, but it has ended several.',
    nova: 'Ash Nova. Everything close to me gets hot at once. My eyebrows have not forgiven me.',
    ward: 'Grave Ward. A cold ring that tells the dead to wait their turn. They usually listen.',
    frost: 'Frost Lance. Three shards of winter in a tight fan. Good for a crowd. Bad for the carpets.',
    chain: 'Storm Chain. Lightning that invites its friends. It picks the nearest three and argues with all of them.',
    siphon: 'Blood Siphon. I take a little from everything near me and keep it. The knight\'s version of a group meal.',
    kamehameha: 'Kamehameha. A blue wave that starts in my hands and ends the conversation. It cost a good man his life to teach me.',
    galick: 'Galick Gun. Purple, loud and rude. A prince taught me by trying to use it on me. I learn quickly when I have to.'
  };
  const spellList = (typeof SPELLS !== 'undefined' && Array.isArray(SPELLS)) ? SPELLS : [];
  spellList.forEach((sp, i) => {
    addEntry({
      id: 'spell-' + sp.id, cat: 'inventory', art: 'ember', tint: sp.color || '#ffb35c',
      title: sp.name, text: SPELL_NOTE[sp.id] || ('A spell called ' + sp.name + '. It costs ' + sp.cost + ' mana and does what it says. Mostly.'),
      stats: 'COST ' + sp.cost + ' MANA' + (sp.dmg ? '  ·  DMG ' + sp.dmg : ''),
      check: g => !!(g && g.run && g.run.spells > i)
    });
  });
  addEntry({
    id: 'spell-kamehameha', cat: 'inventory', art: 'wave', tint: '#8fe8ff', title: 'KAMEHAMEHA',
    text: SPELL_NOTE.kamehameha, stats: 'A BLUE BEAM  ·  LEARNED FROM THE MAN WITH THE TAIL',
    check: g => { const d = seam('__dragonball'); try { return !!(d && d.flags && d.flags.kamehameha); } catch (e) { return false; } }
  });
  addEntry({
    id: 'spell-galick', cat: 'inventory', art: 'wave', tint: '#c48dff', title: 'GALICK GUN',
    text: SPELL_NOTE.galick, stats: 'A PURPLE BEAM  ·  LEARNED FROM A PRINCE',
    check: g => { const d = seam('__dragonball'); try { return !!(d && d.flags && d.flags.galick_gun); } catch (e) { return false; } }
  });

  // ---- a new level, enemy, spell or item joins the book by itself
  const FOE_TEXT = {
    husk: 'WALKS AT YOU AND SWINGS. Every level adds +9% damage and +2% speed to them. The last level is 3× harder than the first.',
    cultist: 'KEEPS ITS DISTANCE AND CASTS. Close the gap before it finishes the words.',
    bat: 'FLIES, DIVES FROM ABOVE. Fast and weak. Watch the ceiling.',
    brute: 'SLOW, SLAMS AND SENDS WAVES OUT. Roll through the wave, then hit back.'
  };
  const FOE_ART = { husk: 'skull', cultist: 'demon', bat: 'raven', brute: 'beast' };
  function met(g, type) {
    if (!g) return false;
    if (Array.isArray(g.enemies)) {
      for (const e of g.enemies) if (e && !e.dead && (e.type === type || e.kind === type)) return true;
    }
    return false;
  }
  for (const id of ['husk', 'cultist', 'bat', 'brute']) {
    const e = BY_ID[id];
    if (!e) continue;
    e.text = FOE_TEXT[id];
    e.check = g => met(g, id);
    e.ref = false;
  }
  const FOES = (typeof ENEMY_TYPES !== 'undefined' && ENEMY_TYPES) ? ENEMY_TYPES : {};
  for (const id in FOES) {
    if (BY_ID[id] || BY_ID['foe-' + id]) continue;
    const f = FOES[id] || {};
    addEntry({
      id: 'foe-' + id, cat: 'bestiary', art: 'beast', title: f.name || id,
      text: 'A thing I met in the dark. It had a temper and a shape. The shape is in the bestiary now, which is the safest place for it.',
      stats: 'HP ' + (f.hp || '?') + '  ·  DMG ' + (f.dmg || '?') + '  ·  SPEED ' + (f.speed || '?'),
      check: g => met(g, id)
    });
  }
  // a level added to the campaign gets its own page, in level order
  for (let i = 0; i < MAIN.length; i++) {
    if (BY_ID['main-' + i]) continue;
    addEntry(mainEntry(i, 'skull', 'A gate I have not opened yet. When I do, the page will say what it cost.'));
  }

  // ---------------------------------------------------------------- future content
  // Any content may call __journal.register({...}) with an id and a check. The
  // page is built here and sorted onto the right shelf, so new content never
  // needs the book to be redesigned.
  function register(entry) {
    if (!entry || !entry.id || BY_ID[entry.id]) return false;
    const e = {
      id: String(entry.id),
      cat: CATS.some(c => c.id === entry.cat) ? entry.cat : 'discoveries',
      art: entry.art || 'knight',
      tint: entry.tint,
      title: String(entry.title || entry.name || entry.id).toUpperCase(),
      text: String(entry.text || entry.desc || 'The knight has nothing to say about this yet. That is unlike him.'),
      stats: entry.stats,
      reward: entry.reward,
      ref: false,
      check: (typeof entry.check === 'function') ? entry.check : null,
      state: (typeof entry.state === 'function') ? entry.state : null
    };
    ENTRIES.push(e);
    BY_ID[e.id] = e;
    if (e.check && typeof GAME !== 'undefined' && GAME) {
      try { if (e.check(GAME)) record(e.id, true); } catch (err) { /* not yet */ }
    }
    return true;
  }

  // ---------------------------------------------------------------- storage
  // One record per page: when it was first written, in what order, which knight
  // found it, the last status, and whether the player has read it. A number is
  // an old record from the first book and still loads.
  let seen = {};
  let seq = 0;

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function load() {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(STORE);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      const src = d.seen && typeof d.seen === 'object' ? d.seen : d;
      const old = [];
      for (const id in src) {
        if (!BY_ID[id]) continue;
        const v = src[id];
        // the first book wrote a number: the moment the page was written
        if (typeof v === 'number') { old.push([id, v]); continue; }
        if (!v || typeof v !== 'object') continue;
        const t = typeof v.t === 'number' ? v.t : Date.now();
        seen[id] = {
          t,
          seq: typeof v.seq === 'number' ? v.seq : 0,
          by: typeof v.by === 'string' ? v.by : 'P1',
          also: Array.isArray(v.also) ? v.also.slice(0, 4) : [],
          run: typeof v.run === 'number' ? v.run : 0,
          status: typeof v.status === 'string' ? v.status : '',
          read: v.read !== false
        };
        if (seen[id].seq > seq) seq = seen[id].seq;
      }
      // older pages keep their order: the clock was the only order they had
      old.sort((a, b) => a[1] - b[1]);
      for (const pair of old) {
        seen[pair[0]] = { t: pair[1], seq: ++seq, by: 'P1', also: [], run: 0, status: '', read: true };
      }
    } catch (e) { /* a broken journal starts empty */ }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(STORE, JSON.stringify({ v: 3, seen })); } catch (e) { /* private mode */ }
  }

  load();

  function reload() {
    seen = {};
    seq = 0;
    load();
  }

  // ---------------------------------------------------------------- recording
  let toast = null;           // { title, t }
  let toastQueue = [];

  // which knights are standing here: a shared discovery belongs to all of them
  function whoNow(g) {
    const names = [];
    if (g) {
      for (let i = 1; i <= 4; i++) {
        const p = (i === 1) ? g.player : g['p' + i];
        if (p) names.push('P' + i);
      }
    }
    return names.length ? names.join(' + ') : 'P1';
  }

  function runNo() {
    try { const r = seam('__runs'); return (r && r.count) ? r.count : 0; } catch (e) { return 0; }
  }

  // the words that say what a page has become
  function statusOf(e, g) {
    if (!e) return 'DISCOVERED';
    try { if (typeof e.state === 'function') return String(e.state(g) || '').toUpperCase(); } catch (err) { /* old page */ }
    if (e.cat === 'bestiary') {
      const weak = e.id === 'husk' || e.id === 'cultist' || e.id === 'bat' ||
        e.id === 'brute' || e.id.indexOf('foe-') === 0;
      return weak ? 'ENCOUNTERED' : 'DEFEATED';
    }
    if (e.cat === 'quests') return 'IN PROGRESS';
    if (e.cat === 'characters') return 'MET';
    if (e.cat === 'inventory') return 'ACQUIRED';
    if (e.cat === 'history') return 'RECORDED';
    if (e.cat === 'discoveries') return 'FOUND';
    return 'DISCOVERED';
  }

  // status changes update the page; they never make a second one
  function record(id, quiet, by, status) {
    const e = BY_ID[id];
    if (!e || e.ref) return false;
    const st = status || statusOf(e, GAME);
    const who = by || whoNow(GAME);
    const rec = seen[id];
    if (rec) {
      // a page that is already written only changes when its outcome changes,
      // and only then does the book touch the browser store
      let changed = false;
      if (st && rec.status !== st) { rec.status = st; changed = true; }
      if (by && by !== rec.by && rec.also.indexOf(by) < 0) { rec.also.push(by); changed = true; }
      if (changed) save();
      return false;
    }
    seen[id] = { t: Date.now(), seq: ++seq, by: who, also: [], run: runNo(), status: st, read: false };
    save();
    // loot and old records are marked NEW in the book, not announced mid-fight.
    // A busy fight must not bury the screen in banners either.
    const loud = e.cat !== 'inventory' && e.cat !== 'history';
    if (!quiet && loud && !(window.__journal && window.__journal.isOpen)) {
      if (toastQueue.length < 4) toastQueue.push(e.title);
      if (!toast) nextToast();
    }
    return true;
  }

  function nextToast() {
    const t = toastQueue.shift();
    toast = t ? { title: t, t: 2.8 } : null;
  }

  function has(id) {
    return !!seen[id];
  }

  // counts say what the knight has written. They never say what is left.
  function countIn(cat) {
    let n = 0;
    for (const e of ENTRIES) {
      if (e.cat !== cat) continue;
      if (e.ref) {
        let ok = false;
        try { ok = !!e.check(GAME); } catch (err) { ok = false; }
        if (ok) n++;
      } else if (seen[e.id]) n++;
    }
    return n;
  }

  function totalIn(cat) {
    let n = 0;
    for (const e of ENTRIES) if (e.cat === cat) n++;
    return n;
  }

  function totalSeen() {
    let n = 0;
    for (const e of ENTRIES) if (seen[e.id]) n++;
    return n;
  }

  function writable() {
    let n = 0;
    for (const e of ENTRIES) if (!e.ref) n++;
    return n;
  }

  // ---------------------------------------------------------------- items
  // A new weapon, armour piece, relic or card joins the book the moment it
  // reaches a pack. The page reads the item itself, so future items need no
  // hand-written entry.
  function packOf(g, p) {
    const pa = seam('__party');
    if (pa && pa.runOf) { try { return pa.runOf(g, p); } catch (e) { /* no party */ } }
    return (p === g.player) ? g.run : null;
  }

  function ownedBase(g, base) {
    if (!g) return false;
    for (let i = 1; i <= 4; i++) {
      const p = (i === 1) ? g.player : g['p' + i];
      if (!p) continue;
      const run = packOf(g, p);
      if (!run || !Array.isArray(run.inventory)) continue;
      for (const it of run.inventory) if (it && it.base === base) return true;
    }
    return false;
  }

  function itemArt(it) {
    if (it.kind === 'armor') return 'scale';
    if (it.kind === 'relic') return 'coin';
    if (it.card) return 'chest';
    return 'sword';
  }

  function itemTint(it) {
    try { return RARITY[clamp(it.rarity | 0, 0, RARITY.length - 1)].color; } catch (e) { return '#c8d0e0'; }
  }

  function itemStats(it) {
    const rarity = (typeof RARITY !== 'undefined' && RARITY[it.rarity]) ? RARITY[it.rarity].name.toUpperCase() + '  ·  ' : '';
    if (it.kind === 'weapon') return rarity + 'DMG ' + it.dmg + '  ·  SPD ' + it.spd + '  ·  REACH ' + it.reach;
    if (it.kind === 'armor') return rarity + 'ARM ' + it.armor + (it.hp ? '  ·  HP +' + it.hp : '') + (it.mana ? '  ·  MANA +' + it.mana : '') + (it.type ? '  ·  ' + it.type : '');
    return rarity + String(it.desc || it.special || 'A RELIC').toUpperCase();
  }

  function itemPage(it) {
    if (!it || !it.base) return null;
    return addEntry({
      id: 'item-' + it.base, cat: 'inventory', art: itemArt(it), tint: itemTint(it),
      title: it.name || it.base,
      text: 'Found a ' + (it.name || it.base) + (it.desc ? '. ' + it.desc : '') +
        '. It is in my pack now. I did not ask it to follow me, but here we are.',
      stats: itemStats(it),
      base: it.base,
      check: g => ownedBase(g, it.base)
    });
  }

  function syncItems(g) {
    for (let i = 1; i <= 4; i++) {
      const p = (i === 1) ? g.player : g['p' + i];
      if (!p) continue;
      const run = packOf(g, p);
      if (!run || !Array.isArray(run.inventory)) continue;
      const tag = 'P' + i;
      for (const it of run.inventory) {
        if (!it || !it.base) continue;
        if (typeof isStarterItem === 'function' && isStarterItem(it)) continue;
        if (it.starter === true) continue;
        if (CLAIMED[it.base]) { record(CLAIMED[it.base], true, tag, 'ACQUIRED'); continue; }
        const id = 'item-' + it.base;
        if (!BY_ID[id] && !itemPage(it)) continue;
        record(id, true, tag, 'ACQUIRED');
      }
    }
  }

  // A spell added by another file, or learned late, still gets its page.
  function syncSpells(g) {
    if (!Array.isArray(SPELLS) || !g || !g.run) return;
    const n = Math.max(0, g.run.spells | 0);
    for (let i = 0; i < n && i < SPELLS.length; i++) {
      const sp = SPELLS[i];
      if (!sp || !sp.id) continue;
      const id = 'spell-' + sp.id;
      if (!BY_ID[id]) {
        addEntry({
          id, cat: 'inventory', art: 'ember', tint: sp.color || '#ffb35c',
          title: sp.name || sp.id,
          text: SPELL_NOTE[sp.id] || ('A spell called ' + (sp.name || sp.id) + '. It costs ' + (sp.cost || 0) + ' mana and does what it says. Mostly.'),
          stats: 'COST ' + (sp.cost || 0) + ' MANA' + (sp.dmg ? '  ·  DMG ' + sp.dmg : ''),
          check: gg => !!(gg && gg.run && gg.run.spells > i)
        });
      }
      record(id, true, whoNow(g), 'LEARNED');
    }
  }

  // A creature the book has never seen gets a page on sight. Future enemies
  // need no list in this file.
  function syncEnemies(g) {
    if (!g || !Array.isArray(g.enemies)) return;
    for (const foe of g.enemies) {
      if (!foe || !foe.type || foe.dead) continue;
      const id = BY_ID[foe.type] ? foe.type : 'foe-' + foe.type;
      if (!BY_ID[id]) {
        addEntry({
          id, cat: 'bestiary', art: 'beast', title: foe.name || foe.type,
          text: 'A thing I met in the dark. It had a temper and a shape. The shape is in the bestiary now, which is the safest place for it.',
          stats: 'HP ' + (foe.maxHp || foe.hp || '?') + '  ·  DMG ' + (foe.dmg || '?'),
          check: gg => met(gg, foe.type)
        });
      }
      // a new kind of enemy is a page, not an announcement in the middle of a fight
      record(id, true, whoNow(g), 'ENCOUNTERED');
    }
  }

  // ---------------------------------------------------------------- the watcher
  // Read the live game after it has run. It never changes the game, never rolls
  // a die and never gives a reward. Only real state makes a page.
  function watch(g) {
    if (!g || !g.run) return;
    if (window.__journal && window.__journal.disabled) return;
    for (const e of ENTRIES) {
      if (seen[e.id] || e.ref || !e.check) continue;
      let hit = false;
      try { hit = !!e.check(g); } catch (err) { hit = false; }
      if (hit) record(e.id);
    }
    syncItems(g);
    syncSpells(g);
    syncEnemies(g);
    // a page whose outcome changed says so in place
    for (const id in seen) {
      const e = BY_ID[id];
      if (!e || !e.state) continue;
      let st = '';
      try { st = String(e.state(g) || '').toUpperCase(); } catch (err) { st = ''; }
      if (st && st !== seen[id].status) { seen[id].status = st; save(); }
    }
  }

  // ---------------------------------------------------------------- the screen
  let open = false;
  let cat = 0;
  let sel = 0;
  let scroll = 0;
  let returnMode = 'title';

  const PX = 16, PY = 12, PW = 608, PH = 336;
  const CX = 30, CY = 62, CW = 162, CH = 25;
  const LX = 210, LY = 62, LW = 162, RH = 16, VISIBLE = 12;
  const DX = 392, DY = 62, DW = 216;
  const ART_BIG = 64, ART_SMALL = 14;

  // Only pages the knight has actually written, plus the few knowledge pages
  // that are his from the first minute. Nothing else is shown: no placeholders,
  // no question marks, no empty slots, no count of what is still out there.
  function list() {
    const out = [];
    for (const e of ENTRIES) {
      if (e.cat !== CATS[cat].id) continue;
      if (!e.ref && !seen[e.id]) continue;
      out.push(e);
    }
    out.sort((a, b) => {
      // what the knight found comes first; the pages he knew from the start wait
      if (!!a.ref !== !!b.ref) return a.ref ? 1 : -1;
      const sa = seen[a.id] ? seen[a.id].seq : 0;
      const sb = seen[b.id] ? seen[b.id].seq : 0;
      return sa - sb;
    });
    return out;
  }

  // a long name is cut to fit its row, so it never sits under the NEW tag
  function fitText(s, max, size) {
    const str = String(s);
    if (typeof textWidth !== 'function') return str;
    if (textWidth(str, size) <= max) return str;
    let cut = str;
    while (cut.length > 3 && textWidth(cut + '..', size) > max) cut = cut.slice(0, -1);
    return cut + '..';
  }

  function wrap(s, max, size) {
    const words = String(s).split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, size) : test.length * 4;
      if (width > max && line) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function catAt(x, y) {
    for (let i = 0; i < CATS.length; i++) {
      const ry = CY + i * CH;
      if (x >= CX - 6 && x <= CX + CW && y >= ry - 4 && y <= ry + 17) return i;
    }
    return -1;
  }

  function entryAt(x, y) {
    const rows = list();
    for (let i = 0; i < VISIBLE; i++) {
      const idx = scroll + i;
      if (idx >= rows.length) break;
      const ry = LY + i * RH;
      if (x >= LX - 6 && x <= LX + LW && y >= ry - 3 && y <= ry + 13) return idx;
    }
    return -1;
  }

  function openJournal() {
    if (open) return;
    returnMode = (GAME.mode === 'keep') ? 'keep'
      : (GAME.mode === 'play' || GAME.mode === 'paused' || GAME.mode === 'build') ? 'paused' : 'title';
    open = true;
    cat = 0;
    sel = 0;
    scroll = 0;
    GAME.mode = 'journal';
    try { document.body.dataset.mode = 'journal'; } catch (e) { /* ignore */ }
    // read the live game first: a helmet earned this moment is already a page
    if (GAME && GAME.run) { try { watch(GAME); } catch (e) { /* not in play */ } }
    // the install button sits over the page corner: move it out of the way
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'hidden'; } catch (e) { /* ignore */ }
    try { sfx('cast'); } catch (e) { /* no audio */ }
  }

  function closeJournal() {
    if (!open) return;
    open = false;
    GAME.mode = returnMode;
    try { document.body.dataset.mode = returnMode; } catch (e) { /* ignore */ }
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    try { sfx('miss'); } catch (e) { /* no audio */ }
  }

  function moveSel(d) {
    const rows = list();
    if (!rows.length) return;
    sel = (sel + d + rows.length) % rows.length;
    if (sel < scroll) scroll = sel;
    if (sel >= scroll + VISIBLE) scroll = sel - VISIBLE + 1;
    try { sfx('swing'); } catch (e) { /* no audio */ }
  }

  function moveCat(d) {
    cat = (cat + d + CATS.length) % CATS.length;
    sel = 0;
    scroll = 0;
    try { sfx('swing'); } catch (e) { /* no audio */ }
  }

  function updateJournal() {
    if (just.ArrowUp) moveSel(-1);
    if (just.ArrowDown) moveSel(1);
    if (just.ArrowLeft) moveCat(-1);
    if (just.ArrowRight) moveCat(1);
    if (just.Escape || just.Backspace || just.KeyJ) { closeJournal(); return; }
    // an owned helmet page puts the helmet on the knight
    if (just.Enter || just.Space || just.KeyE) { equipPage(); return; }
    if (mouse.justDown) {
      const c = catAt(mouse.x, mouse.y);
      if (c >= 0) { cat = c; sel = 0; scroll = 0; try { sfx('swing'); } catch (e) {} return; }
      const rows = list();
      const i = entryAt(mouse.x, mouse.y);
      if (i >= 0) {
        const again = i === sel;                 // a tap on the open page wears it
        sel = i;
        if (again && typeof TOUCH_UI !== 'undefined' && TOUCH_UI) equipPage();
        else { try { sfx('swing'); } catch (e) { /* no audio */ } }
        return;
      }
      // a page up or a page down for a long list on a small screen
      if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI && rows.length > VISIBLE &&
        mouse.y >= LY + VISIBLE * RH - 8 && mouse.y <= LY + VISIBLE * RH + 10) {
        if (mouse.x <= LX + LW / 2) {
          scroll = Math.max(0, scroll - VISIBLE);
          sel = Math.max(0, sel - VISIBLE);
        } else {
          scroll = Math.min(Math.max(0, rows.length - VISIBLE), scroll + VISIBLE);
          sel = Math.min(rows.length - 1, sel + VISIBLE);
        }
        try { sfx('swing'); } catch (e) { /* no audio */ }
        return;
      }
      if (mouse.x >= DX - 10 && mouse.x <= DX + DW && mouse.y >= DY + 186 && mouse.y <= DY + 216) {
        equipPage();
        return;
      }
      if (mouse.x >= PX + PW - 92 && mouse.x <= PX + PW - 16 && mouse.y >= PY + PH - 28 && mouse.y <= PY + PH - 8) {
        closeJournal();
        return;
      }
    }
  }

  function knightName() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    const s = (nm && nm.text) ? String(nm.text) : 'THE KNIGHT';
    return s.toUpperCase();
  }

  function drawJournal() {
    rect(0, 0, W, H, 'rgba(4,5,9,0.92)');
    rect(PX, PY, PW, PH, 'rgba(12,10,8,1)');
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.55)');
    rect(PX, PY + PH - 1, PW, 1, 'rgba(0,0,0,0.85)');
    rect(PX, PY, 1, PH, 'rgba(232,189,99,0.2)');
    rect(PX + PW - 1, PY, 1, PH, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    // header: the book belongs to the knight who keeps it
    const who = knightName();
    const head = who + "'S JOURNAL";
    text(head, PX + 18, PY + 10, textWidth(head, 18) > 340 ? 12 : 18, '#f0cd7c');
    text('WRITTEN BY ' + who + ', AGAINST HIS WILL', PX + 18, PY + 32, 6, '#8b93a6');
    const got = totalSeen();
    text(got + (got === 1 ? ' ENTRY' : ' ENTRIES') + ' WRITTEN', PX + PW - 18, PY + 12, 8, '#e8bd63', 'right');
    rect(PX + 18, PY + 42, PW - 36, 1, 'rgba(232,189,99,0.3)');

    // categories
    for (let i = 0; i < CATS.length; i++) {
      const ry = CY + i * CH;
      const on = i === cat;
      if (on) {
        rect(CX - 8, ry - 4, CW + 8, 21, 'rgba(232,189,99,0.12)');
        rect(CX - 8, ry - 4, 2, 21, '#e8bd63');
      }
      text(CATS[i].label, CX, ry, 7, on ? '#ffe6a8' : '#9aa3b2');
      const n = countIn(CATS[i].id);
      if (n > 0) text(String(n), CX + CW - 4, ry + 1, 6, on ? '#e8bd63' : '#5f6879', 'right');
    }

    // entry list: only what the knight has written
    const rows = list();
    if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
    if (sel < scroll) scroll = sel;
    if (rows.length === 0) {
      // The Events page holds nothing until the knight lives one. No list, no
      // slots, no question marks, no counts, no sign that more exist.
      if (CATS[cat].id === 'events') {
        text('EVENTS', LX + 14, PY + 116, 24, '#f0cd7c');
      } else {
        text('NOTHING WRITTEN YET', LX + 14, PY + 116, 11, '#6f7a90');
        text('HE WRITES IT DOWN WHEN IT HAPPENS TO HIM.', LX + 14, PY + 138, 7, '#4a5262');
      }
    } else {
      rect(LX - 8, LY - 8, LW + 12, VISIBLE * RH + 12, 'rgba(0,0,0,0.25)');
      for (let i = 0; i < VISIBLE; i++) {
        const idx = scroll + i;
        if (idx >= rows.length) break;
        const e = rows[idx];
        const ry = LY + i * RH;
        const on = idx === sel;
        if (on) {
          rect(LX - 8, ry - 3, LW + 12, 14, 'rgba(232,189,99,0.10)');
          rect(LX - 8, ry - 3, 2, 14, '#e8bd63');
        }
        drawArt(e.art, LX, ry - 1, ART_SMALL, true, e.tint);
        const rec = seen[e.id];
        const hid = pageHelm(e);
        const h = hid ? seam('__helmets') : null;
        const wornHere = !!(h && h.equipped === hid);
        const reserve = (rec && !rec.read) ? 12 : wornHere ? 34 : 12;
        text(fitText(e.title, LW - ART_SMALL - reserve, 7), LX + ART_SMALL + 6, ry, 7, on ? '#ffe6a8' : '#c8d0e0');
        if (rec && !rec.read) {
          // a small gold mark: the detail page spells NEW out
          rect(LX + LW - 5, ry + 3, 4, 4, '#ffe6a8');
        } else if (wornHere) {
          text('WORN', LX + LW - 9, ry + 1, 6, '#e8bd63', 'right');
        }
      }
      if (rows.length > VISIBLE) {
        text((scroll + 1) + '-' + Math.min(rows.length, scroll + VISIBLE) + ' OF ' + rows.length,
          LX + LW, LY + VISIBLE * RH + 2, 6, '#5f6879', 'right');
        // touch players get a page up and a page down
        if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
          text('▲', LX + 4, LY + VISIBLE * RH - 1, 7, '#8b93a6');
          text('▼', LX + LW - 8, LY + VISIBLE * RH - 1, 7, '#8b93a6');
        }
      }

      // detail page: big drawing on the left, words on the right
      const e = rows[sel];
      rect(DX - 10, DY - 10, DW + 10, PH - 96, 'rgba(0,0,0,0.3)');
      rect(DX - 10, DY - 10, 1, PH - 96, 'rgba(232,189,99,0.25)');
      drawArt(e.art, DX, DY, ART_BIG, true, e.tint);
      const tw = DW - ART_BIG - 10;
      const tl = wrap(e.title, tw, 10);
      for (let i = 0; i < tl.length; i++) text(tl[i], DX + ART_BIG + 10, DY + 4 + i * 13, 10, '#f0cd7c');
      const catLabel = (CATS.find(c => c.id === e.cat) || CATS[0]).label;
      text(catLabel, DX + ART_BIG + 10, DY + 6 + tl.length * 13, 6, '#8b93a6');
      const rec = seen[e.id];
      if (rec && !rec.read) {
        text('NEW', DX + DW - 26, DY + 2, 7, '#ffe6a8');
        rec.read = true;
        save();
      }
      const top = DY + ART_BIG + 16;
      let lines = wrap(e.text, DW - 6, 7);
      let size = 7, step = 11, room = 8;
      if (lines.length > 8) { lines = wrap(e.text, DW - 6, 6); size = 6; step = 9; room = 10; }
      for (let i = 0; i < lines.length && i < room; i++) {
        text(lines[i], DX, top + i * step, size, '#c8d0e0');
      }
      if (lines.length > room) text('..', DX, top + room * step, size, '#8b93a6');
      const st = (typeof e.stats === 'function') ? e.stats() : e.stats;
      let statLines = 0;
      if (st) {
        const sl = wrap(st, DW - 4, 6).slice(0, 2);
        statLines = sl.length;
        for (let i = 0; i < sl.length; i++) text(sl[i], DX, DY + 176 + i * 9, 6, '#ffd76a');
      }
      const lineY = DY + 178 + statLines * 9;
      if (e.ref) {
        const note = (typeof e.status === 'function') ? e.status() : 'REFERENCE PAGE · ALWAYS IN THE BOOK';
        const arr = Array.isArray(note) ? note : [note];
        for (let i = 0; i < arr.length; i++) text(arr[i], DX, lineY + i * 10, 6, '#e8bd63');
        // an owned helmet is a cosmetic: wear it from here
        const hid = pageHelm(e);
        if (hid && helmetOwned(hid)) {
          const h = seam('__helmets');
          const worn = h && h.equipped === hid;
          const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
          if (!worn) {
            text(touch ? 'TAP THE PAGE TO WEAR IT' : hvKey('enter') + ' TO WEAR IT',
              DX, lineY + 28, 6, '#ffe6a8');
          }
        }
      } else {
        const when = rec ? rec.t : Date.now();
        const d = new Date(when);
        const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const status = (rec && rec.status) || statusOf(e, GAME);
        text('STATUS  ·  ' + status, DX, lineY, 7, '#7fd2a0');
        text('FOUND BY ' + ((rec && rec.by) || 'P1') + '  ·  ENTRY ' + ((rec && rec.seq) || 1), DX, lineY + 11, 6, '#8b93a6');
        text('WRITTEN ' + stamp + (rec && rec.run ? '  ·  RUN ' + rec.run : ''), DX, lineY + 21, 6, '#5f6879');
        const reward = e.reward ? ('REWARD  ·  ' + e.reward) : '';
        if (reward) text(fitText(reward, DW - 4, 6), DX, lineY + 31, 6, '#e8bd63');
      }
    }

    // footer
    rect(PX + 18, PY + PH - 40, PW - 36, 1, 'rgba(120,132,156,0.2)');
    text((typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'TAP A SECTION OR A PAGE' : hvKey('updown') + ' MOVE     ' + hvKey('back') + ' CLOSE', PX + 18, PY + PH - 32, 6, '#6f7a90');
    text(got + (got === 1 ? ' ENTRY' : ' ENTRIES') + '  ·  KEPT IN THIS BROWSER', PX + PW - 100, PY + PH - 32, 6, '#6f7a90', 'right');
    rect(PX + PW - 92, PY + PH - 28, 76, 20, 'rgba(232,189,99,0.12)');
    rect(PX + PW - 92, PY + PH - 28, 76, 1, 'rgba(232,189,99,0.5)');
    text('CLOSE  ' + hvKey('back'), PX + PW - 54, PY + PH - 22, 7, '#e8bd63', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;

    if (open && g.mode !== 'journal') open = false;   // another screen took over

    if (g.mode === 'journal') {
      updateJournal();
      endFrameInput();
      return;
    }

    // open from the pause screen with J
    if (g.mode === 'paused' && g.level && typeof just !== 'undefined' && just.KeyJ) {
      openJournal();
      endFrameInput();
      return;
    }

    baseUpdate(dt);

    // read the game after it has run, so a death or a boss kill is seen
    if (GAME && GAME.mode === 'play') watch(GAME);
    if (toast) {
      toast.t -= dt;
      if (toast.t <= 0) nextToast();
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (g.mode === 'journal') { drawJournal(); return; }
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) return;
    if (g.mode === 'paused' && g.level) {
      text('PRESS J FOR THE JOURNAL', W / 2, 252, 7, '#8b93a6', 'center');
    }
    if (toast && g.mode === 'play') {
      const w = Math.max(textWidth('JOURNAL UPDATED', 6), textWidth(toast.title, 7)) + 20;
      rect(W - w - 10, 10, w, 26, 'rgba(9,11,17,0.92)');
      rect(W - w - 10, 10, w, 1, 'rgba(232,189,99,0.6)');
      text('JOURNAL UPDATED', W - w / 2 - 10, 14, 6, '#8b93a6', 'center');
      text(toast.title, W - w / 2 - 10, 22, 7, '#ffe6a8', 'center');
    }
  };

  window.__journal = {
    entries: ENTRIES,
    cats: CATS,
    record,
    discover: (id, by) => record(id, false, by),
    has,
    register,
    open: openJournal,
    close: closeJournal,
    reload,
    sync: () => { if (GAME && GAME.run) watch(GAME); },
    state: id => (seen[id] ? seen[id].status : 'UNDISCOVERED'),
    entry: id => BY_ID[id] || null,
    get isOpen() { return open; },
    get seen() { return Object.keys(seen); },
    get book() { return JSON.parse(JSON.stringify(seen)); },
    get total() { return ENTRIES.length; },
    get written() { return writable(); },
    get found() { return totalSeen(); },
    get toast() { return toast ? toast.title : null; },
    get cat() { return CATS[cat] ? CATS[cat].id : null; },
    get sel() { return sel; },
    set cat(v) {
      const i = CATS.findIndex(c => c.id === v);
      if (i >= 0) { cat = i; sel = 0; scroll = 0; }
    },
    counts: () => CATS.map(c => ({ id: c.id, got: countIn(c.id), total: totalIn(c.id) })),
    reset: () => { seen = {}; seq = 0; save(); }
  };
})();
