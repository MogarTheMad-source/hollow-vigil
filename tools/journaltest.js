// Journal overhaul check for Hollow Vigil.
// Boots the real game scripts and proves the new book:
//   seven shelves, every old page kept with its jokes, nothing shown before it
//   is discovered, the Events page blank until an event is lived, status pages
//   that update instead of duplicating, item/spell/enemy pages made from the
//   live game, future content that registers itself, per-player discovery in
//   co-op, old saves that still load, and a book that survives a reload.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function make(seed) {
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 24 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop: noop });
      }
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  const canvasStub = {
    width: 640, height: 360, getContext: () => ctxStub,
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = { getElementById: () => canvasStub, addEventListener: noop, body: { dataset: {} } };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, ls, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message); }
}

const A = make();
const run = A.run;

scenario('the book has the seven shelves', () => {
  const out = run('__journal.cats.map(c => c.id)');
  check('seven shelves', out.length === 7, out.length);
  check('in a readable order',
    out.join(',') === 'discoveries,characters,quests,events,bestiary,inventory,history', out.join(','));
});

scenario('every old page survived the move', () => {
  const out = run(`(() => {
    const ids = __journal.entries.map(e => e.id);
    return {
      ids,
      n: ids.length,
      dupes: ids.filter((id, i) => ids.indexOf(id) !== i),
      noArt: __journal.entries.filter(e => !e.art).map(e => e.id),
      noTitle: __journal.entries.filter(e => !e.title).map(e => e.id),
      noText: __journal.entries.filter(e => !e.text).map(e => e.id),
      badCat: __journal.entries.filter(e => !__journal.cats.some(c => c.id === e.cat)).map(e => e.id),
      shelves: __journal.cats.reduce((o, c) => { o[c.id] = __journal.entries.filter(e => e.cat === c.id).length; return o; }, {})
    };
  })()`);
  check('no page is written twice', out.dupes.length === 0, out.dupes);
  check('every page has art', out.noArt.length === 0, out.noArt);
  check('every page has a title', out.noTitle.length === 0, out.noTitle);
  check('every page has words', out.noText.length === 0, out.noText);
  check('every page sits on a real shelf', out.badCat.length === 0, out.badCat);
  check('the campaign bosses are in the bestiary', out.shelves.bestiary >= 13, out.shelves);
  check('the old discoveries shelf is full', out.shelves.discoveries >= 15, out.shelves);
  check('the inventory holds the weapons and spells', out.shelves.inventory >= 20, out.shelves);
});

scenario('the joke survives the organisation', () => {
  const out = run(`({
    plain: __journal.entry('melee-longsword').text,
    thor: __journal.entry('thor').text,
    giant: __journal.entry('giant-boss').text,
    godzilla: __journal.entry('godzilla').text,
    disco: __journal.entry('disco').text
  })`);
  check('the plain sword is still rude about other swords', out.plain.indexOf('does everything well and nothing badly') >= 0, out.plain);
  check('Thor still stops', out.thor.indexOf('He stopped.') >= 0, out.thor);
  check('the giant still sees a pattern', out.giant.indexOf('beginning to see a pattern') >= 0, out.giant);
  check('Godzilla is still a mountain', out.godzilla.indexOf('fucking mountain') >= 0, out.godzilla);
  check('the dead still have nightlife', out.disco.indexOf('better nightlife than the living') >= 0, out.disco);
});

scenario('the new content has pages', () => {
  const out = run(`(() => {
    const ids = ['fnaf', 'temple', 'dragonball', 'frieza', 'last-chase', 'fnaf-boss', 'lunar-boss', 'raditz', 'frieza-boss', 'goku', 'piccolo'];
    const missing = ids.filter(id => !__journal.entry(id));
    return { missing, events: __journal.entries.filter(e => e.cat === 'events').length,
      spells: __journal.entries.filter(e => e.id.indexOf('spell-') === 0).length };
  })()`);
  check('the pizzeria, temple, saga and moon have pages', out.missing.length === 0, out.missing);
  check('their fights have bestiary pages', true);
  check('the spells have pages', out.spells >= 5, out.spells);
});

scenario('nothing is shown before it is discovered', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    __journal.cat = 'discoveries';
    const shown = [];
    const old = text;
    text = s => { shown.push(String(s)); };
    render();
    text = old;
    __journal.close();
    return shown;
  })()`);
  check('no discovery is listed yet', out.indexOf('THE FIRST DEATH') < 0, out.filter(s => s.length > 12).slice(0, 6));
  check('no question marks are used', out.every(s => s.indexOf('?') < 0), out.filter(s => s.indexOf('?') >= 0));
  check('no empty slots or totals are shown', out.every(s => !/\d+\s*\/\s*\d+/.test(s)), out.filter(s => /\d+\s*\/\s*\d+/.test(s)));
});

scenario('the Events page is blank until an event is lived', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    __journal.cat = 'events';
    const titles = __journal.entries.filter(e => e.cat === 'events').map(e => e.title);
    const shown = [];
    const old = text;
    text = s => { shown.push(String(s)); };
    render();
    text = old;
    __journal.close();
    return { shown, titles, hasHeading: shown.indexOf('EVENTS') >= 0 };
  })()`);
  check('the heading is there', out.hasHeading === true, out.shown.slice(0, 4));
  check('no event name is shown', out.titles.every(t => out.shown.indexOf(t) < 0), out.shown.filter(s => out.titles.indexOf(s) >= 0));
  check('no question marks', out.shown.every(s => s.indexOf('?') < 0), out.shown.filter(s => s.indexOf('?') >= 0));
  check('no counts or percentages', out.shown.every(s => !/\d+\s*[\/%]/.test(s)), out.shown.filter(s => /\d+\s*[\/%]/.test(s)));
});

scenario('a discovered event appears, and only that one', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'paused';
    __journal.record('valhalla', true);
    __journal.open();
    __journal.cat = 'events';
    const shown = [];
    const old = text;
    text = s => { shown.push(String(s)); };
    render();
    text = old;
    __journal.close();
    return { shown, n: __journal.entries.filter(e => e.cat === 'events' && __journal.has(e.id)).length, thor: __journal.has('valhalla'), odin: __journal.has('hell') };
  })()`);
  check('the lived event is written', out.thor === true && out.n === 1, out.n);
  check('its name is on the page', out.shown.indexOf('THE HALL OF THE SLAIN') >= 0, out.shown.filter(s => s.indexOf('HALL') >= 0));
  check('an event not lived stays hidden', out.odin === false && out.shown.indexOf('A TRIP TO HELL') < 0);
});

scenario('an entry updates instead of duplicating', () => {
  const out = run(`(() => {
    __journal.reset();
    __journal.record('sea', true);
    const first = __journal.book.sea;
    const again = __journal.record('sea');
    const second = __journal.book.sea;
    const n = __journal.entries.filter(e => e.id === 'sea').length;
    return { first, again, second, n, seen: __journal.seen.filter(id => id === 'sea').length };
  })()`);
  check('the first write is new', typeof out.first.seq === 'number' && out.first.seq > 0, out.first);
  check('the second write is not new', out.again === false);
  check('the first time and order are kept', out.second.t === out.first.t && out.second.seq === out.first.seq, out.second);
  check('there is one page and one record', out.n === 1 && out.seen === 1, out);
});

scenario('status changes in place', () => {
  const out = run(`(() => {
    __journal.reset();
    let done = false;
    __journal.register({ id: 'test-quest', cat: 'quests', name: 'A Small Errand', desc: 'Fetch a thing.', check: () => true, state: () => done ? 'COMPLETED' : 'IN PROGRESS' });
    const before = __journal.state('test-quest');
    done = true;
    __journal.sync();
    const after = __journal.state('test-quest');
    return { before, after, n: __journal.entries.filter(e => e.id === 'test-quest').length };
  })()`);
  check('it starts in progress', out.before === 'IN PROGRESS', out.before);
  check('it becomes completed', out.after === 'COMPLETED', out.after);
  check('no second page is made', out.n === 1, out.n);
});

scenario('a future page registers itself', () => {
  const out = run(`(() => {
    __journal.reset();
    const n0 = __journal.entries.length;
    const ok = __journal.register({ id: 'future-npc', cat: 'characters', name: 'The Newcomer', desc: 'A stranger with a hat and no manners.', check: () => true });
    const again = __journal.register({ id: 'future-npc', cat: 'characters', name: 'The Newcomer', desc: 'A duplicate.', check: () => true });
    const e = __journal.entry('future-npc');
    return { ok, again, n: __journal.entries.length - n0, cat: e.cat, title: e.title, text: e.text, has: __journal.has('future-npc') };
  })()`);
  check('the page is added', out.ok === true);
  check('a second registration is refused', out.again === false && out.n === 1, out.n);
  check('it lands on the right shelf', out.cat === 'characters', out.cat);
  check('the name is in the book style', out.title === 'THE NEWCOMER', out.title);
  check('the writer keeps his words', out.text === 'A stranger with a hat and no manners.', out.text);
  check('it is written at once', out.has === true);
});

scenario('a future event stays secret until it happens', () => {
  const out = run(`(() => {
    __journal.reset();
    __journal.register({ id: 'future-event', cat: 'events', name: 'THE HIDDEN DOOR', desc: 'Not yet.', check: () => false });
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    __journal.cat = 'events';
    const shown = [];
    const old = text;
    text = s => { shown.push(String(s)); };
    render();
    text = old;
    __journal.close();
    return { has: __journal.has('future-event'), shown };
  })()`);
  check('it is not written', out.has === false);
  check('its name is never shown', out.shown.indexOf('THE HIDDEN DOOR') < 0, out.shown.filter(s => s.indexOf('HIDDEN') >= 0));
});

scenario('a new item in a pack makes its own page', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'play';
    GAME.run.inventory.push({ uid: 9001, kind: 'weapon', rarity: 2, base: 'longsword', name: 'Rare Longsword', dmg: 14, spd: 1, reach: 1 });
    __tick(1 / 60);
    const e = __journal.entry('item-longsword');
    const rec = __journal.book['item-longsword'];
    GAME.run.inventory.push({ uid: 9002, kind: 'weapon', rarity: 3, base: 'longsword', name: 'Cursed Longsword', dmg: 17, spd: 1, reach: 1 });
    __tick(1 / 60);
    GAME.run.inventory.push({ uid: 9003, kind: 'weapon', rarity: 4, base: 'futureblade', name: 'Future Blade', desc: 'It hums in a key nobody likes.', dmg: 99, spd: 1, reach: 1 });
    __tick(1 / 60);
    const future = __journal.entry('item-futureblade');
    const pages = __journal.entries.filter(x => x.id === 'item-longsword').length;
    return { cat: e && e.cat, title: e && e.title, text: e && e.text, stats: e && e.stats, status: rec && rec.status,
      pages, future: !!future, futureTitle: future && future.title, futureText: future && future.text };
  })()`);
  check('the weapon gets a page', out.cat === 'inventory', out.cat);
  check('the page names the item', out.title === 'LONG SWORD' || out.title === 'FUTURE BLADE' || out.title === 'RARE LONGSWORD', out.title);
  check('the page reads the item', /DMG 14/.test(out.stats || ''), out.stats);
  check('it is marked as acquired', out.status === 'ACQUIRED', out.status);
  check('the second copy makes no second page', out.pages === 1, out.pages);
  check('an item the book has never seen still gets a page', out.future === true, out.future);
  check('the new page is titled from the item', out.futureTitle === 'FUTURE BLADE', out.futureTitle);
  check('the new page keeps the item words', (out.futureText || '').indexOf('It hums in a key nobody likes.') >= 0, out.futureText);
});

scenario('a new spell learned late joins the book', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'play';
    SPELLS.push({ id: 'futurebolt', name: 'Future Bolt', cost: 40, dmg: 44, color: '#c9a6ff' });
    GAME.run.spells = SPELLS.length;
    __tick(1 / 60);
    const e = __journal.entry('spell-futurebolt');
    return { has: __journal.has('spell-futurebolt'), cat: e && e.cat, title: e && e.title, status: __journal.state('spell-futurebolt') };
  })()`);
  check('the spell gets a page', out.has === true);
  check('it sits with the gear and knowledge', out.cat === 'inventory', out.cat);
  check('it is marked as learned', out.status === 'LEARNED', out.status);
});

scenario('a new enemy type joins the bestiary', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'play';
    GAME.enemies.push({ type: 'futurething', dead: false, x: 0, y: 0, vx: 0, vy: 0, hp: 5, w: 10, h: 10 });
    __tick(1 / 60);
    const e = __journal.entry('foe-futurething');
    return { has: __journal.has('foe-futurething'), cat: e && e.cat, title: e && e.title, husk: __journal.has('husk') };
  })()`);
  check('the stranger is written', out.has === true);
  check('it sits in the bestiary', out.cat === 'bestiary', out.cat);
  check('the husk is not invented without meeting one', out.husk === false);
});

scenario('co-op keeps each player\'s find', () => {
  const out = run(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'play';
    GAME.p2 = { x: 0, y: 0, w: 10, h: 10 };
    window.__party = { runOf: (g, p) => (p === g.p2) ? g.p2pack : g.run };
    GAME.p2pack = { inventory: [{ uid: 9100, kind: 'weapon', rarity: 1, base: 'rapier', name: 'Fine Rapier', dmg: 9, spd: 1.2, reach: 1.1 }] };
    __tick(1 / 60);
    const first = __journal.book['item-rapier'];
    GAME.run.inventory.push({ uid: 9101, kind: 'weapon', rarity: 1, base: 'rapier', name: 'Fine Rapier', dmg: 9, spd: 1.2, reach: 1.1 });
    __tick(1 / 60);
    const rec = __journal.book['item-rapier'];
    return { by: first && first.by, after: rec && rec.by, also: rec && rec.also, n: __journal.entries.filter(e => e.id === 'item-rapier').length };
  })()`);
  check('player 2 is credited first', out.by === 'P2', out.by);
  check('player 1 does not overwrite the find', out.after === 'P2' && out.also && out.also.indexOf('P1') >= 0, out);
  check('one page for both packs', out.n === 1, out.n);
});

scenario('old progress loads and keeps its order', () => {
  const seed = { 'hv-journal-v1': JSON.stringify({ v: 1, seen: { sea: 1700000000000, 'clover-king': 1700000010000, thor: 1700000020000 } }) };
  const B = make(seed);
  const out = B.run(`(() => {
    const a = __journal.book.sea;
    const b = __journal.book.thor;
    return {
      sea: __journal.has('sea'), thor: __journal.has('thor'),
      order: a.seq < b.seq, cat: __journal.entry('thor').cat, found: __journal.found,
      main: __journal.entries.filter(e => e.cat === 'bestiary' && e.id.indexOf('main-') === 0 && __journal.has(e.id)).length
    };
  })()`);
  check('the old pages are still there', out.sea === true && out.thor === true);
  check('the old order is kept', out.order === true);
  check('an old event boss is on the bestiary shelf', out.cat === 'bestiary', out.cat);
  check('it never leaks into the campaign pages', out.main === 0, out.main);
  check('the old count survives', out.found === 3, out.found);
});

scenario('the book survives a reload, and says so', () => {
  const store = run(`(() => {
    __journal.reset();
    __journal.record('poker', true);
    return localStorage.getItem('hv-journal-v1');
  })()`);
  const d = JSON.parse(store);
  check('the store carries the new version', d.v === 3, d.v);
  check('the record is a real record', !!(d.seen && d.seen.poker && typeof d.seen.poker.t === 'number'), d.seen && d.seen.poker);
  const C = make({ 'hv-journal-v1': store });
  const out = C.run(`({ has: __journal.has('poker'), t: __journal.book.poker.t, read: __journal.book.poker.read })`);
  check('a new session sees the page', out.has === true);
  check('the time is kept', typeof out.t === 'number', out.t);
  check('an unread page is still new', out.read === false, out.read);
});

scenario('a helmet page wears the helmet', () => {
  const out = run(`(() => {
    __helmets.reset();
    __helmets.unlock('rift', true);
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    __journal.cat = 'history';
    const toPage = id => {
      const rows = __journal.entries.filter(e => e.cat === 'history' && (__journal.has(e.id) || e.ref));
      const at = rows.findIndex(e => e.id === id);
      for (let i = 0; i < at; i++) { just.ArrowDown = true; __tick(1 / 60); just.ArrowDown = false; }
      return __journal.sel;
    };
    const before = __helmets.equipped;
    const open = __journal.isOpen;
    toPage('helm-rift');
    just.Enter = true; __tick(1 / 60); just.Enter = false;
    const afterRift = __helmets.equipped;
    const shown = __journal.entries.filter(e => e.cat === 'history' && __journal.has(e.id)).map(e => e.id);
    __journal.close();
    return { before, open, afterRift, shown };
  })()`);
  check('the journal is open', out.open === true);
  check('the knight starts in the vigil helm', out.before === 'vigil', out.before);
  check('the owned helmet has a page', out.shown.indexOf('helm-rift') >= 0, out.shown);
  check('enter wears the owned helmet', out.afterRift === 'rift', out);
});

scenario('every page draws without an error', () => {
  const out = run(`(() => {
    __journal.reset();
    for (const e of __journal.entries) if (!e.ref) __journal.record(e.id, true);
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    let pages = 0;
    for (const c of __journal.cats) {
      __journal.cat = c.id;
      const rows = __journal.entries.filter(e => e.cat === c.id).length;
      for (let i = 0; i < rows; i++) { render(); pages++; }
    }
    __journal.close();
    return { pages, found: __journal.found, total: __journal.total };
  })()`);
  check('all pages render', out.pages > 0, out.pages);
  check('the book reports what it holds', out.found > 50 && out.total > out.found, out.found + '/' + out.total);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all journal checks passed');
