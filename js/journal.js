/* Hollow Vigil: the Knight's Journal.
   The knight writes down what happens to him, in his own words. Entries are
   recorded by the game itself: each one has a check that reads the state of an
   existing event, boss or item. Nothing here gives rewards, changes odds or
   touches combat. The journal is kept in this browser and survives new runs. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;

  const STORE = 'hv-journal-v1';

  const CATS = [
    { id: 'events', label: 'RANDOM EVENTS' },
    { id: 'bosses', label: 'BOSSES' },
    { id: 'companions', label: 'COMPANIONS' },
    { id: 'discoveries', label: 'DISCOVERIES' },
    { id: 'rewards', label: 'REWARDS' },
    { id: 'strange', label: 'STRANGE' }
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

  // ---------------------------------------------------------------- entries
  const ENTRIES = [
    // ---- random events
    {
      id: 'pirates', cat: 'events', title: 'TAKEN BY PIRATES',
      text: 'Kidnapped by pirates. Their captain had a beard like a burnt hedge and the manners to match. I took his ship apart, plank by plank.',
      check: g => { const p = seam('__pirates'); return !!(p && p.active); }
    },
    {
      id: 'valhalla', cat: 'events', title: 'THE HALL OF THE SLAIN',
      text: 'Died, woke up in a hall of heroes, and was told to prove myself. The mead was warm. The company was loud. The ceiling was very high.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage); }
    },
    {
      id: 'hell', cat: 'events', title: 'A TRIP TO HELL',
      text: 'Visited Hell. The decor was red, the neighbours were loud, and the exit was guarded. Worse than the brochures promised.',
      check: g => { const h = seam('__hell'); return !!(h && h.active); }
    },
    {
      id: 'hoard', cat: 'events', title: 'THE CHEST OPENED BACK',
      text: 'Opened a chest. It opened back. Now I am standing in a world of gold with goblins and a very large lizard. Apparently this is my job now.',
      check: g => { const d = seam('__dragon'); return !!(d && d.active); }
    },
    {
      id: 'ufo', cat: 'events', title: 'A LIGHT TOOK ME',
      text: 'A light took me off the road. Grey things with big eyes looked at me the way a farmer looks at a sick goat. I objected with a sword.',
      check: g => { const u = seam('__ufo'); return !!(u && u.active); }
    },
    {
      id: 'rift', cat: 'events', title: 'THE SKY TORE OPEN',
      text: 'The sky tore open and something with too many arms came through. I closed it the only way I know. With violence and bad language.',
      check: g => { const r = seam('__rift'); return !!(r && r.active); }
    },
    {
      id: 'past', cat: 'events', title: 'THE PAST',
      text: 'Walked into the past. The air was thick, the beasts were bigger, and nobody had invented manners yet. I fit right in.',
      check: g => { const p = seam('__past'); return !!(p && p.active); }
    },
    {
      id: 'hunter', cat: 'events', title: 'SOMETHING METAL',
      text: 'Something made of metal is walking behind me. It does not get tired. It does not get bored. It does not take a hint. Rude.',
      check: g => { const h = seam('__hunter'); return !!(h && h.active); }
    },
    {
      id: 'west', cat: 'events', title: 'THE OLD WEST',
      text: 'Woke up in the Old West. Sand, sun, and a man who shoots first and apologises never. I bought a hat. It helped.',
      check: g => { const w = seam('__west'); return !!(w && w.active); }
    },
    {
      id: 'sea', cat: 'events', title: 'A FALL UNDER THE SEA',
      text: 'Fell in a pit and landed under the sea. Mermaids. A man with a trident and a bad attitude. My boots are still wet.',
      check: g => { const s = seam('__sea'); return !!(s && s.active); }
    },
    {
      id: 'gameboy', cat: 'events', title: 'THE SMALL MACHINE',
      text: 'Found a small machine in a chest. It pulled me inside and made me fight a gym leader. I caught a monster. Do not ask me to explain.',
      check: g => { const b = seam('__gb'); return !!(b && b.active); }
    },
    {
      id: 'secret', cat: 'events', title: 'A CRACK IN THE WALL',
      text: 'Found a crack in a wall. Behind it: a chest, a stranger, and advice I did not ask for. The chest was worth it.',
      check: g => { const s = seam('__secret'); return !!(s && s.active); }
    },

    // ---- bosses
    {
      id: 'blackbeard', cat: 'bosses', title: 'BLACKBEARD',
      text: 'Blackbeard is dead. His ship is quiet. His crew is quieter. I kept the money and left the hat.',
      check: g => bossDead(g, 'Blackbeard')
    },
    {
      id: 'thor', cat: 'bosses', title: 'THOR',
      text: 'Thor hit me with a hammer the size of a door. I hit him back. He stopped. The hall went very quiet after that.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage === 'thor-done'); }
    },
    {
      id: 'odin', cat: 'bosses', title: 'ODIN',
      text: 'Odin watched me beat his champion, then fought me himself. He lost. Badly. I did not gloat. Much.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage === 'odin-done'); }
    },
    {
      id: 'dragon', cat: 'bosses', title: 'THE HOARD DRAGON',
      text: 'The hoard dragon and I came to an understanding. The understanding was: I leave, it lives. It remembers me now.',
      check: g => { const d = seam('__dragon'); return !!(d && d.friend); }
    },
    {
      id: 'queen', cat: 'bosses', title: 'THE ALIEN QUEEN',
      text: 'The alien queen is dead. Her children are dead. The ship is quiet and smells of acid. I am keeping the sword.',
      check: g => bossDead(g, 'The Alien Queen')
    },
    {
      id: 'aquaman', cat: 'bosses', title: 'AQUAMAN',
      text: 'Aquaman fell. I took his trident. He will not need it where he is going, and I needed it where I was standing.',
      check: g => bossDead(g, 'Aquaman')
    },
    {
      id: 'gym', cat: 'bosses', title: 'THE GYM LEADER',
      text: 'Beat the gym leader. He gave me a badge and a look that said "never come back". I took both.',
      check: g => bossDead(g, 'Gym Leader')
    },
    {
      id: 'billy', cat: 'bosses', title: 'BILLY THE KID',
      text: 'Billy the Kid is dead. He was fast. I was faster. The desert keeps its secrets and I keep my hat.',
      check: g => bossDead(g, 'Billy the Kid')
    },

    // ---- companions
    {
      id: 'dragonfriend', cat: 'companions', title: 'THE DRAGON',
      text: 'The dragon follows me now. It burns what I point at. I have decided to like it. It has decided to tolerate me.',
      check: g => { const d = seam('__dragon'); return !!(d && d.friend); }
    },
    {
      id: 'doc', cat: 'companions', title: 'DOC HOLLIDAY',
      text: 'Doc Holliday rides with me. He coughs, he shoots, he complains. Good company, for a dying man with a gun.',
      check: g => { const w = seam('__west'); return !!(w && w.doc); }
    },
    {
      id: 'monster', cat: 'companions', title: 'THE MONSTER',
      text: 'I keep a monster in my pack. It eats nothing, says nothing, and heals me when things die. Do not ask how. It works.',
      check: g => { const b = seam('__gb'); return !!(b && b.monster); }
    },

    // ---- discoveries
    {
      id: 'hoardplace', cat: 'discoveries', title: 'THE WORLD IN THE CHEST',
      text: 'There is a world inside the chests. Gold, bones, and a dragon. I have a map now. It is in my head and it is not for sale.',
      check: g => { const d = seam('__dragon'); return !!(d && d.active); }
    },
    {
      id: 'valhallahall', cat: 'discoveries', title: 'THE HALL ITSELF',
      text: 'The hall of Valhalla is real. Long tables, broken shields, and heroes who never stop talking about themselves.',
      check: g => { const v = seam('__valhalla'); return !!(v && v.stage); }
    },
    {
      id: 'hellplace', cat: 'discoveries', title: 'THE CORRIDORS BELOW',
      text: 'Hell has corridors. Long ones. Something with a chainsaw lives at the end of them. I did not stay for tea.',
      check: g => { const h = seam('__hell'); return !!(h && h.active); }
    },
    {
      id: 'seaplace', cat: 'discoveries', title: 'THE DROWNED KINGDOM',
      text: 'Under the sea there is a drowned kingdom with a lift. The lift works. The king does not. I used both.',
      check: g => { const s = seam('__sea'); return !!(s && s.active); }
    },
    {
      id: 'routeone', cat: 'discoveries', title: 'ROUTE ONE',
      text: 'Route One is green and loud and full of small monsters. I caught one. It is mine now. I have no idea what it eats.',
      check: g => { const b = seam('__gb'); return !!(b && b.active); }
    },
    {
      id: 'hiddenroom', cat: 'discoveries', title: 'THE ROOM IN THE WALL',
      text: 'The walls have rooms in them. Small ones. Warm ones. Somebody left a chest and a chair and a stranger with opinions.',
      check: g => { const s = seam('__secret'); return !!(s && s.active); }
    },

    // ---- rewards
    {
      id: 'lasersword', cat: 'rewards', title: 'THE LASER SWORD',
      text: 'Took a laser sword from the alien queen. It hums. It cuts. It is better than mine, and mine was expensive.',
      check: g => hasBase(g, 'laserblade')
    },
    {
      id: 'trident', cat: 'rewards', title: 'THE TRIDENT',
      text: 'Aquaman\'s trident. Three points, no mercy. The sea gave it up and the sea can have it back when I am dead.',
      check: g => hasBase(g, 'trident')
    },
    {
      id: 'revolver', cat: 'rewards', title: 'THE REVOLVER',
      text: 'A revolver. Six shots, one hand, no manners. The West taught me and I paid attention.',
      check: g => hasBase(g, 'revolver')
    },
    {
      id: 'mjolnir', cat: 'rewards', title: 'MJOLNIR',
      text: 'I am carrying Mjolnir. Yes, that one. No, I will not give it back. He can come and ask for it.',
      check: g => hasBase(g, 'mjolnir')
    },
    {
      id: 'crown', cat: 'rewards', title: 'A CROWN',
      text: 'Won a crown. It is heavy, it is gold, and it does nothing at all. I wear it anyway. It suits me.',
      check: g => { const h = seam('__helmets'); return !!(h && h.owned && h.owned.length); }
    },

    // ---- strange
    {
      id: 'firstdeath', cat: 'strange', title: 'THE FIRST DEATH',
      text: 'Died for the first time today. It was less dramatic than the stories say. The walk back was longer than the dying.',
      check: g => !!(g && g.deaths > 0)
    },
    {
      id: 'keeper', cat: 'strange', title: 'THE KEEPER',
      text: 'A keeper appeared by the gate and sold me a sword for gold. He knew my name. I did not ask how. I paid and left.',
      check: g => { const s = seam('__shop'); return !!(s && s.keeper); }
    },
    {
      id: 't1000', cat: 'strange', title: 'THE THING THAT FOLLOWS',
      text: 'It came through a tear and it has not stopped since. Bullets annoy it. Swords annoy it. I am running out of ideas.',
      check: g => { const h = seam('__hunter'); return !!(h && h.active); }
    },

    // ---- the bride (secret questline)
    {
      id: 'bride-meet', cat: 'events', title: 'THE BRIDE',
      text: 'A woman in a yellow tracksuit asked me to help her kill five people. She did not say please. I said yes anyway.',
      check: g => { const b = seam('__bride'); return !!(b && b.met); }
    },
    {
      id: 'bride-road', cat: 'events', title: 'THE ROAD HOME',
      text: 'Left the hunt for a while. She understood. She is waiting somewhere with a sword and no patience.',
      check: g => { const b = seam('__bride'); return !!(b && b.met && !b.done && b.stage > 0); }
    },
    {
      id: 'bride-vernita', cat: 'bosses', title: 'VERNITA GREEN',
      text: 'Killed a housewife in her own kitchen. She started it. The cereal was already on the table.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 1); }
    },
    {
      id: 'bride-oren', cat: 'bosses', title: 'O-REN ISHII',
      text: 'Fought a woman with a sword in a garden of blue leaves. She was very polite about the whole thing. I was not.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 2); }
    },
    {
      id: 'bride-budd', cat: 'bosses', title: 'BUDD',
      text: 'A man in a trailer with a shotgun and no manners. He is dead now. The trailer is quiet.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 3); }
    },
    {
      id: 'bride-elle', cat: 'bosses', title: 'ELLE DRIVER',
      text: 'A one-eyed woman with a bad temper and a taste for poison. She tried it on me. I objected with a sword.',
      check: g => { const b = seam('__bride'); return !!(b && b.stage >= 4); }
    },
    {
      id: 'bride-bill', cat: 'bosses', title: 'BILL',
      text: 'The last one. He talked for a while, then he stopped talking. The house is very quiet now.',
      check: g => { const b = seam('__bride'); return !!(b && b.done); }
    },
    {
      id: 'bride-companion', cat: 'companions', title: 'BEATRIX',
      text: 'She fights beside me now. She does not talk much. She does not miss.',
      check: g => { const b = seam('__bride'); return !!(b && b.companion); }
    },
    {
      id: 'bride-katana', cat: 'rewards', title: "THE BRIDE'S KATANA",
      text: 'Her katana. Sharp, light, and very rude to armour. It cuts better than it talks.',
      check: g => !!(g && g.run && g.run.inventory && g.run.inventory.some(it => it && it.beatrix))
    },
    {
      id: 'bride-done', cat: 'strange', title: 'FIVE NAMES',
      text: 'Five names, five fights, one long night. I got a sword, a friend, and a story nobody will believe.',
      check: g => { const b = seam('__bride'); return !!(b && b.done); }
    },

    // ---- the leprechaun king (secret event)
    {
      id: 'clover-rainbow', cat: 'events', title: 'THE END OF THE RAINBOW',
      text: 'Found the end of a rainbow. Naturally, there was gold. Naturally, nobody was guarding it. I had a bad feeling and no manners, so I went for it.',
      check: g => { const c = seam('__clover'); return !!(c && c.active); }
    },
    {
      id: 'clover-ambush', cat: 'events', title: 'LITTLE GREEN BASTARDS',
      text: 'Tried to take a pot of gold. Six small men in green took offence. They hit like wasps and shouted like drunks. I am still finding coins in my boots.',
      check: g => { const c = seam('__clover'); return !!(c && c.active && c.stage === 'ambush'); }
    },
    {
      id: 'clover-king', cat: 'bosses', title: 'KING CLOVER',
      text: 'Killed their king. He threw the pot at me, then the coins, then his dignity. Lord of the Crooked Gold. He was furious, greedy, and very loud about both.',
      check: g => { const c = seam('__clover'); return !!(c && c.king); }
    },
    {
      id: 'clover-blade', cat: 'rewards', title: 'CROOKED GOLD',
      text: 'A golden sword with a crooked edge. It cuts well enough. It also feels like stolen money, because it is.',
      check: g => !!(g && g.run && g.run.inventory && g.run.inventory.some(it => it && it.clover))
    },
    {
      id: 'clover-charm', cat: 'rewards', title: 'THE LUCKY CHARM',
      text: 'A small four-leaf clover on a string. Supposedly it brings luck. Supposedly the last owner was a king. He is dead, so I have doubts.',
      check: g => { const c = seam('__clover'); return !!(c && c.charm); }
    },
    {
      id: 'clover-pal', cat: 'companions', title: 'THE SMALL THIEF',
      text: 'One of the little green men follows me now. He does not fight. He steals. Coins find their way out of dead men\'s pockets and into mine. I have decided not to ask.',
      check: g => { const c = seam('__clover'); return !!(c && c.pal); }
    }
  ];

  const BY_ID = {};
  for (const e of ENTRIES) BY_ID[e.id] = e;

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
    try { s.setItem(STORE, JSON.stringify({ v: 1, seen })); } catch (e) { /* private mode */ }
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
  const CX = 30, CY = 62, CW = 148, CH = 26;
  const LX = 190, LY = 62, LW = 186, RH = 15, VISIBLE = 13;
  const DX = 390, DY = 62, DW = 220;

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
      if (x >= CX - 6 && x <= CX + CW && y >= ry - 4 && y <= ry + 18) return i;
    }
    return -1;
  }

  function entryAt(x, y) {
    const rows = list();
    for (let i = 0; i < VISIBLE; i++) {
      const idx = scroll + i;
      if (idx >= rows.length) break;
      const ry = LY + i * RH;
      if (x >= LX - 6 && x <= LX + LW && y >= ry - 3 && y <= ry + 12) return idx;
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
    const g = GAME;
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
        rect(CX - 8, ry - 4, CW + 8, 22, 'rgba(232,189,99,0.12)');
        rect(CX - 8, ry - 4, 2, 22, '#e8bd63');
      }
      text(CATS[i].label, CX, ry, 7, on ? '#ffe6a8' : '#9aa3b2');
      text(countIn(CATS[i].id) + '/' + totalIn(CATS[i].id), CX + CW - 4, ry, 7,
        on ? '#e8bd63' : '#5f6879', 'right');
    }

    // entry list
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
        rect(LX - 8, ry - 3, LW + 12, 13, 'rgba(232,189,99,0.10)');
        rect(LX - 8, ry - 3, 2, 13, '#e8bd63');
      }
      text(known ? e.title : '???', LX, ry, 7, known ? (on ? '#ffe6a8' : '#c8d0e0') : '#4a5262');
      if (known) rect(LX + LW - 4, ry + 1, 3, 3, '#7fd2a0');
    }
    if (rows.length > VISIBLE) {
      text((scroll + 1) + '-' + Math.min(rows.length, scroll + VISIBLE) + ' OF ' + rows.length,
        LX + LW, LY + VISIBLE * RH + 2, 6, '#5f6879', 'right');
    }

    // detail
    const e = rows[sel];
    rect(DX - 10, DY - 10, DW + 10, PH - 96, 'rgba(0,0,0,0.3)');
    rect(DX - 10, DY - 10, 1, PH - 96, 'rgba(232,189,99,0.25)');
    if (!e) {
      text('NOTHING HERE', DX, DY, 8, '#5f6879');
    } else if (!seen[e.id]) {
      text('???', DX, DY, 14, '#4a5262');
      text('THE KNIGHT HAS NOT WRITTEN THIS YET.', DX, DY + 26, 7, '#5f6879');
      const lines = wrap('HE WILL KNOW IT WHEN IT HAPPENS TO HIM.', DW - 6, 7);
      for (let i = 0; i < lines.length; i++) text(lines[i], DX, DY + 44 + i * 11, 7, '#4a5262');
    } else {
      const tl = wrap(e.title, DW - 6, 10);
      for (let i = 0; i < tl.length; i++) text(tl[i], DX, DY + i * 14, 10, '#f0cd7c');
      const top = DY + tl.length * 14 + 8;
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
    open: openJournal,
    close: closeJournal,
    get isOpen() { return open; },
    get seen() { return Object.keys(seen); },
    get total() { return ENTRIES.length; },
    get found() { return totalSeen(); },
    get toast() { return toast ? toast.title : null; },
    reset: () => { seen = {}; save(); }
  };
})();
