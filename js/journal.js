/* Hollow Vigil: the Knight's Journal.
   The knight writes down what happens to him, in his own words. Entries are
   recorded by the game itself: each one has a check that reads the state of an
   existing event, boss or item. Nothing here gives rewards, changes odds or
   touches combat. The journal is kept in this browser and survives new runs.

   The book has seven sections. MAIN CAMPAIGN BOSSES holds the thirteen bosses
   of the campaign and nothing else: they are read from the helmet store, which
   records one index per level boss. Every optional fight (random events, the
   bride's list, the Hell Warden, the leprechaun king, the silver man) lives in
   RANDOM EVENT BOSSES or SIDE QUESTS. Each entry names its own art, so a new
   event only needs one entry and one small drawing. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;

  const STORE = 'hv-journal-v1';

  const CATS = [
    { id: 'main', label: 'MAIN CAMPAIGN BOSSES' },
    { id: 'eventbosses', label: 'RANDOM EVENT BOSSES' },
    { id: 'sidequests', label: 'SIDE QUESTS' },
    { id: 'companions', label: 'COMPANIONS' },
    { id: 'rewards', label: 'WEAPONS AND REWARDS' },
    { id: 'events', label: 'RANDOM EVENTS' },
    { id: 'discoveries', label: 'SECRETS AND DISCOVERIES' }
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
    return {
      id: 'main-' + i, cat: 'main', art,
      title: def ? def.boss.name.toUpperCase() : 'BOSS ' + (i + 1),
      text,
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
      id: 'aquaman', cat: 'eventbosses', art: 'trident', title: 'AQUAMAN',
      text: 'Aquaman fell. I took his trident. He will not need it where he is going, and I needed it where I was standing.',
      check: g => bossDead(g, 'Aquaman')
    },
    {
      id: 'gym', cat: 'eventbosses', art: 'badge', title: 'THE GYM LEADER',
      text: 'Beat the gym leader. He gave me a badge and a look that said "never come back". I took both.',
      check: g => bossDead(g, 'Gym Leader')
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
      id: 'hellwarden', cat: 'eventbosses', art: 'demon', title: 'THE HELL WARDEN',
      text: 'The gate at the end of hell had a keeper. It had a hammer, a temper and a great many teeth. I took its gate, its hammer and its blade, and left it the teeth.',
      check: g => !!(g && g.run && g.run.hellWarden)
    },
    {
      id: 't1000', cat: 'eventbosses', art: 'robot', title: 'THE SILVER MAN',
      text: 'It came through a tear and it has not stopped since. Bullets annoy it. Swords annoy it. I am running out of ideas.',
      check: g => { const h = seam('__hunter'); return !!(h && h.active); }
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

    // ---- weapons and rewards
    {
      id: 'lasersword', cat: 'rewards', art: 'sword', tint: '#8fe8ff', title: 'THE LASER SWORD',
      text: 'Took a laser sword from the alien queen. It hums. It cuts. It is better than mine, and mine was expensive.',
      check: g => hasBase(g, 'laserblade')
    },
    {
      id: 'trident', cat: 'rewards', art: 'trident', title: 'THE TRIDENT',
      text: 'Aquaman\'s trident. Three points, no mercy. The sea gave it up and the sea can have it back when I am dead.',
      check: g => hasBase(g, 'trident')
    },
    {
      id: 'revolver', cat: 'rewards', art: 'gun', title: 'THE REVOLVER',
      text: 'A revolver. Six shots, one hand, no manners. The West taught me and I paid attention.',
      check: g => hasBase(g, 'revolver')
    },
    {
      id: 'mjolnir', cat: 'rewards', art: 'hammer', title: 'MJOLNIR',
      text: 'I am carrying Mjolnir. Yes, that one. No, I will not give it back. He can come and ask for it.',
      check: g => hasBase(g, 'mjolnir')
    },
    {
      id: 'crown', cat: 'rewards', art: 'crown', title: 'A CROWN',
      text: 'Won a crown. It is heavy, it is gold, and it does nothing at all. I wear it anyway. It suits me.',
      check: g => { const h = seam('__helmets'); return !!(h && h.owned && h.owned.length); }
    },
    {
      id: 'bride-katana', cat: 'rewards', art: 'sword', tint: '#e8d76a', title: "THE BRIDE'S KATANA",
      text: 'Her katana. Sharp, light, and very rude to armour. It cuts better than it talks.',
      check: g => hasItem(g, 'beatrix')
    },
    {
      id: 'clover-blade', cat: 'rewards', art: 'sword', tint: '#e8bd63', title: 'CROOKED GOLD',
      text: 'A golden sword with a crooked edge. It cuts well enough. It also feels like stolen money, because it is.',
      check: g => hasItem(g, 'clover')
    },
    {
      id: 'clover-charm', cat: 'rewards', art: 'clover', title: 'THE LUCKY CHARM',
      text: 'A small four-leaf clover on a string. Supposedly it brings luck. Supposedly the last owner was a king. He is dead, so I have doubts.',
      check: g => { const c = seam('__clover'); return !!(c && c.charm); }
    },
    {
      id: 'hellfire', cat: 'rewards', art: 'sword', tint: '#ff8a3d', title: 'THE HELLFIRE BLADE',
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
      id: 'gameboy', cat: 'events', art: 'handheld', title: 'THE SMALL MACHINE',
      text: 'Found a small machine in a chest. It pulled me inside and made me fight a gym leader. I caught a monster. Do not ask me to explain.',
      check: g => { const b = seam('__gb'); return !!(b && b.active); }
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

    // ---- secrets and discoveries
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
      id: 'firstdeath', cat: 'discoveries', art: 'skull', title: 'THE FIRST DEATH',
      text: 'Died for the first time today. It was less dramatic than the stories say. The walk back was longer than the dying.',
      check: g => !!(g && g.deaths > 0)
    },
    {
      id: 'keeper', cat: 'discoveries', art: 'coin', title: 'THE KEEPER',
      text: 'A keeper appeared by the gate and sold me a sword for gold. He knew my name. I did not ask how. I paid and left.',
      check: g => { const s = seam('__shop'); return !!(s && s.keeper); }
    }
  ];

  const BY_ID = {};
  for (const e of ENTRIES) BY_ID[e.id] = e;

  // a new event can add its own page without touching this file
  function register(entry) {
    if (!entry || !entry.id || BY_ID[entry.id]) return false;
    if (!CATS.some(c => c.id === entry.cat)) entry.cat = 'events';
    ENTRIES.push(entry);
    BY_ID[entry.id] = entry;
    return true;
  }

  // ---------------------------------------------------------------- storage
  let seen = {};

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
      for (const id in src) {
        if (BY_ID[id] && typeof src[id] === 'number') seen[id] = src[id];
      }
    } catch (e) { /* a broken journal starts empty */ }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(STORE, JSON.stringify({ v: 2, seen })); } catch (e) { /* private mode */ }
  }

  load();

  // ---------------------------------------------------------------- recording
  let toast = null;           // { title, t }
  let toastQueue = [];

  function record(id, quiet) {
    const e = BY_ID[id];
    if (!e || seen[id]) return false;
    seen[id] = Date.now();
    save();
    if (!quiet) {
      toastQueue.push(e.title);
      if (!toast) nextToast();
    }
    return true;
  }

  function nextToast() {
    const t = toastQueue.shift();
    toast = t ? { title: t, t: 3.4 } : null;
  }

  function has(id) {
    return !!seen[id];
  }

  function countIn(cat) {
    let n = 0;
    for (const e of ENTRIES) if (e.cat === cat && seen[e.id]) n++;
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

  // the watcher: read the live game, never change it
  function watch(g) {
    if (!g || !g.run) return;
    if (window.__journal && window.__journal.disabled) return;
    for (const e of ENTRIES) {
      if (seen[e.id]) continue;
      let hit = false;
      try { hit = !!e.check(g); } catch (err) { hit = false; }
      if (hit) record(e.id);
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

  function list() {
    const out = [];
    for (const e of ENTRIES) if (e.cat === CATS[cat].id) out.push(e);
    return out;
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
    returnMode = (GAME.mode === 'play' || GAME.mode === 'paused' || GAME.mode === 'build') ? 'paused' : 'title';
    open = true;
    cat = 0;
    sel = 0;
    scroll = 0;
    GAME.mode = 'journal';
    try { document.body.dataset.mode = 'journal'; } catch (e) { /* ignore */ }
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
    if (mouse.justDown) {
      const c = catAt(mouse.x, mouse.y);
      if (c >= 0) { cat = c; sel = 0; scroll = 0; try { sfx('swing'); } catch (e) {} return; }
      const i = entryAt(mouse.x, mouse.y);
      if (i >= 0) { sel = i; try { sfx('swing'); } catch (e) {} return; }
      if (mouse.x >= PX + PW - 92 && mouse.x <= PX + PW - 16 && mouse.y >= PY + PH - 28 && mouse.y <= PY + PH - 8) {
        closeJournal();
        return;
      }
    }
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

    // header
    text("THE KNIGHT'S JOURNAL", PX + 18, PY + 10, 18, '#f0cd7c');
    text('WRITTEN BY THE KNIGHT, AGAINST HIS WILL', PX + 18, PY + 32, 6, '#8b93a6');
    const all = ENTRIES.length;
    const got = totalSeen();
    text(got + ' / ' + all + ' WRITTEN', PX + PW - 18, PY + 12, 8, '#e8bd63', 'right');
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
      text(countIn(CATS[i].id) + '/' + totalIn(CATS[i].id), CX + CW - 4, ry + 1, 6,
        on ? '#e8bd63' : '#5f6879', 'right');
    }

    // entry list: a small drawing, then the title
    const rows = list();
    rect(LX - 8, LY - 8, LW + 12, VISIBLE * RH + 12, 'rgba(0,0,0,0.25)');
    for (let i = 0; i < VISIBLE; i++) {
      const idx = scroll + i;
      if (idx >= rows.length) break;
      const e = rows[idx];
      const ry = LY + i * RH;
      const on = idx === sel;
      const known = !!seen[e.id];
      if (on) {
        rect(LX - 8, ry - 3, LW + 12, 14, 'rgba(232,189,99,0.10)');
        rect(LX - 8, ry - 3, 2, 14, '#e8bd63');
      }
      drawArt(e.art, LX, ry - 1, ART_SMALL, known, e.tint);
      text(known ? e.title : '???', LX + ART_SMALL + 6, ry, 7, known ? (on ? '#ffe6a8' : '#c8d0e0') : '#4a5262');
      if (known) rect(LX + LW - 4, ry + 2, 3, 3, '#7fd2a0');
    }
    if (rows.length > VISIBLE) {
      text((scroll + 1) + '-' + Math.min(rows.length, scroll + VISIBLE) + ' OF ' + rows.length,
        LX + LW, LY + VISIBLE * RH + 2, 6, '#5f6879', 'right');
    }

    // detail page: big drawing on the left, words on the right
    const e = rows[sel];
    rect(DX - 10, DY - 10, DW + 10, PH - 96, 'rgba(0,0,0,0.3)');
    rect(DX - 10, DY - 10, 1, PH - 96, 'rgba(232,189,99,0.25)');
    if (!e) {
      text('NOTHING HERE', DX, DY, 8, '#5f6879');
    } else if (!seen[e.id]) {
      drawArt(e.art, DX, DY, ART_BIG, false);
      text('???', DX + ART_BIG + 10, DY + 6, 14, '#4a5262');
      text('NOT YET WRITTEN', DX + ART_BIG + 10, DY + 26, 6, '#5f6879');
      const lines = wrap('THE KNIGHT WILL KNOW IT WHEN IT HAPPENS TO HIM.', DW - 6, 7);
      for (let i = 0; i < lines.length; i++) text(lines[i], DX, DY + ART_BIG + 16 + i * 11, 7, '#4a5262');
    } else {
      drawArt(e.art, DX, DY, ART_BIG, true, e.tint);
      const tw = DW - ART_BIG - 10;
      const tl = wrap(e.title, tw, 10);
      for (let i = 0; i < tl.length; i++) text(tl[i], DX + ART_BIG + 10, DY + 4 + i * 13, 10, '#f0cd7c');
      const catLabel = (CATS.find(c => c.id === e.cat) || CATS[0]).label;
      text(catLabel, DX + ART_BIG + 10, DY + 6 + tl.length * 13, 6, '#8b93a6');
      const top = DY + ART_BIG + 16;
      const lines = wrap(e.text, DW - 6, 7);
      for (let i = 0; i < lines.length && top + i * 11 < DY + 206; i++) {
        text(lines[i], DX, top + i * 11, 7, '#c8d0e0');
      }
      const d = new Date(seen[e.id]);
      const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      text('WRITTEN ' + stamp, DX, DY + 214, 6, '#5f6879');
    }

    // footer
    rect(PX + 18, PY + PH - 40, PW - 36, 1, 'rgba(120,132,156,0.2)');
    text('ARROWS  MOVE     ESC  CLOSE', PX + 18, PY + PH - 32, 6, '#6f7a90');
    text(got + ' OF ' + all + ' ENTRIES  ·  KEPT IN THIS BROWSER', PX + PW - 100, PY + PH - 32, 6, '#6f7a90', 'right');
    rect(PX + PW - 92, PY + PH - 28, 76, 20, 'rgba(232,189,99,0.12)');
    rect(PX + PW - 92, PY + PH - 28, 76, 1, 'rgba(232,189,99,0.5)');
    text('CLOSE  ESC', PX + PW - 54, PY + PH - 22, 7, '#e8bd63', 'center');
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
    has,
    register,
    open: openJournal,
    close: closeJournal,
    get isOpen() { return open; },
    get seen() { return Object.keys(seen); },
    get total() { return ENTRIES.length; },
    get found() { return totalSeen(); },
    get toast() { return toast ? toast.title : null; },
    get cat() { return CATS[cat] ? CATS[cat].id : null; },
    get sel() { return sel; },
    set cat(v) {
      const i = CATS.findIndex(c => c.id === v);
      if (i >= 0) { cat = i; sel = 0; scroll = 0; }
    },
    counts: () => CATS.map(c => ({ id: c.id, got: countIn(c.id), total: totalIn(c.id) })),
    reset: () => { seen = {}; save(); }
  };
})();
