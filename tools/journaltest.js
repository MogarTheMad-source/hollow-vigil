// Journal structure check for Hollow Vigil.
// Boots the real game scripts twice (once with an old journal in the browser
// store) and proves the book stays organised: thirteen campaign bosses and
// nothing else in the main list, every optional fight in its own section, no
// duplicate pages, hidden pages that stay hidden, and progress that loads.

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
const runA = A.run;

scenario('the book has the nine sections', () => {
  const out = runA('__journal.cats.map(c => c.id)');
  check('nine sections', out.length === 9, out.length);
  check('in the right order', out.join(',') === 'main,eventbosses,weapons,enemies,companions,unlocks,sidequests,events,discoveries', out.join(','));
});

scenario('the old index pages live in the book', () => {
  const out = runA(`(() => {
    const inCat = id => __journal.entries.filter(e => e.cat === id);
    const ids = __journal.entries.map(e => e.id);
    return {
      unlocks: inCat('unlocks').map(e => e.id),
      enemies: inCat('enemies').map(e => e.id),
      melee: inCat('weapons').filter(e => e.id.indexOf('melee-') === 0).length,
      friends: inCat('companions').filter(e => e.ref).map(e => e.id),
      rewards: inCat('weapons').filter(e => !e.ref).length,
      dupes: ids.filter((id, i) => ids.indexOf(id) !== i),
      cats: __journal.cats.map(c => c.id)
    };
  })()`);
  check('seven helmets, the token, the shard, the keepsake and the record', out.unlocks.length === 11, out.unlocks);
  check('four enemies', out.enemies.join(',') === 'husk,cultist,bat,brute', out.enemies);
  check('fourteen melee types', out.melee === 14, out.melee);
  check('four vigil helpers', out.friends.length === 4, out.friends);
  check('the named finds are still there', out.rewards === 15, out.rewards);
  check('no duplicate pages after the merge', out.dupes.length === 0, out.dupes);
  check('no old rewards section is left', out.cats.indexOf('rewards') < 0, out.cats);
});

scenario('the main menu no longer lists the indexes', () => {
  const out = runA(`(() => ({
    rows: __menu.menu.map(r => r.id),
    unlocks: __journal.entries.filter(e => e.cat === 'unlocks').length
  }))()`);
  check('six rows', out.rows.length === 6, out.rows);
  check('no index rows are left', ['unlocks', 'weapons', 'enemies', 'bosses', 'friends'].every(id => out.rows.indexOf(id) < 0), out.rows);
  check('play, keep, continue, journal, knight, controls', out.rows.join(',') === 'play,keep,continue,journal,knight,controls', out.rows);
  check('the unlocks are readable in the book', out.unlocks === 11, out.unlocks);
});

scenario('the main list is the thirteen campaign bosses', () => {
  const out = runA(`(() => {
    const main = __journal.entries.filter(e => e.cat === 'main');
    return {
      n: main.length,
      ids: main.map(e => e.id),
      titles: main.map(e => e.title),
      levels: LEVELS.map(l => l.boss.name.toUpperCase())
    };
  })()`);
  check('exactly thirteen', out.n === 13, out.n);
  check('one page per level, in order', out.ids.join(',') === out.titles.map((t, i) => 'main-' + i).join(','), out.ids);
  check('the names are the campaign bosses', JSON.stringify(out.titles) === JSON.stringify(out.levels), out.titles);
});

scenario('no optional boss sits in the main list', () => {
  const out = runA(`(() => {
    const banned = ['blackbeard', 'thor', 'odin', 'dragon', 'queen', 'aquaman', 'gym', 'billy',
      'clover-king', 'hellwarden', 't1000', 'bride-vernita', 'bride-oren', 'bride-budd', 'bride-elle', 'bride-bill'];
    const main = __journal.entries.filter(e => e.cat === 'main').map(e => e.id);
    const bad = banned.filter(id => main.indexOf(id) >= 0);
    const names = __journal.entries.filter(e => e.cat === 'main').map(e => e.title);
    const borrowed = ['THOR', 'ODIN', 'KING CLOVER', 'THE HELL WARDEN', 'BLACKBEARD', 'BILLY THE KID'].filter(n => names.indexOf(n) >= 0);
    return { bad, borrowed };
  })()`);
  check('no optional page in the main list', out.bad.length === 0, out.bad);
  check('no optional boss name in the main list', out.borrowed.length === 0, out.borrowed);
});

scenario('every optional boss has its own section', () => {
  const out = runA(`(() => {
    const ev = ['blackbeard', 'thor', 'odin', 'dragon', 'queen', 'aquaman', 'gym', 'billy', 'clover-king', 'hellwarden', 't1000'];
    const side = ['bride-meet', 'bride-road', 'bride-vernita', 'bride-oren', 'bride-budd', 'bride-elle', 'bride-bill', 'bride-done'];
    const cat = id => { const e = __journal.entries.filter(x => x.id === id)[0]; return e ? e.cat : null; };
    return { ev: ev.filter(id => cat(id) !== 'eventbosses'), side: side.filter(id => cat(id) !== 'sidequests') };
  })()`);
  check('random event bosses are in their section', out.ev.length === 0, out.ev);
  check('the bride quest is in side quests', out.side.length === 0, out.side);
});

scenario('no page is written twice', () => {
  const out = runA(`(() => {
    const ids = __journal.entries.map(e => e.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    const noArt = __journal.entries.filter(e => !e.art).map(e => e.id);
    return { dupes, noArt, n: ids.length };
  })()`);
  check('every id is unique', out.dupes.length === 0, out.dupes);
  check('every page has art', out.noArt.length === 0, out.noArt);
});

scenario('the thirteen are written as they fall', () => {
  const out = runA(`(() => {
    __journal.disabled = false;
    __journal.reset();
    __helmets.reset();
    startNewGame();
    GAME.mode = 'play';
    const before = __journal.has('main-0');
    for (let i = 0; i < LEVELS.length; i++) { __helmets.record(i); __tick(1 / 60); }
    const main = __journal.entries.filter(e => e.cat === 'main');
    const seen = main.filter(e => __journal.has(e.id)).length;
    return { before, seen, total: main.length, all: __helmets.bosses.length };
  })()`);
  check('nothing is written before the kill', out.before === false);
  check('all thirteen are written', out.seen === 13, out.seen + '/' + out.total);
  check('the helmet store saw thirteen kills', out.all === 13, out.all);
});

scenario('an optional kill never lands in the main list', () => {
  const out = runA(`(() => {
    __journal.reset();
    __helmets.reset();
    startNewGame();
    GAME.mode = 'play';
    __gb.disabled = false;
    __gb.enter();
    __gb.starter();
    __gb.fight('gym');
    __gb.winNow();
    __gb.closeBattle();
    __gb.leave();
    __tick(1 / 60);
    const main = __journal.entries.filter(e => e.cat === 'main').filter(e => __journal.has(e.id)).length;
    return { gym: __journal.has('gym'), champ: __gb.champion, mons: __gb.count, main, cat: (__journal.entries.filter(e => e.id === 'gym')[0] || {}).cat };
  })()`);
  check('the gym leader is written', out.gym === true, out);
  check('he sits in random event bosses', out.cat === 'eventbosses', out.cat);
  check('the main list stays empty', out.main === 0, out.main);
});

scenario('undiscovered pages stay hidden', () => {
  const out = runA(`(() => {
    __journal.reset();
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    const shown = [];
    const old = text;
    text = (s) => { shown.push(String(s)); };
    render();
    text = old;
    __journal.close();
    return { shown, secret: shown.some(s => s === 'THOR' || s === 'THE HELL WARDEN' || s === 'KING CLOVER'), q: shown.filter(s => s === '???').length };
  })()`);
  check('no secret name is shown', out.secret === false);
  check('question marks stand in', out.q > 0, out.q);
});

scenario('every page draws without an error', () => {
  const out = runA(`(() => {
    __journal.reset();
    for (const e of __journal.entries) __journal.record(e.id, true);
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
    return { pages, found: __journal.found, total: __journal.total, written: __journal.written };
  })()`);
  check('all pages render', out.pages === out.total, out.pages + '/' + out.total);
  check('every writable page is written', out.found === out.written, out.found + '/' + out.written);
});

scenario('old progress loads in the new book', () => {
  const seed = { 'hv-journal-v1': JSON.stringify({ v: 1, seen: { sea: 1700000000000, 'clover-king': 1700000000000, thor: 1700000000000 } }) };
  const B = make(seed);
  const out = B.run(`(() => ({
    sea: __journal.has('sea'),
    king: __journal.has('clover-king'),
    thorCat: (__journal.entries.filter(e => e.id === 'thor')[0] || {}).cat,
    main: __journal.entries.filter(e => e.cat === 'main').filter(e => __journal.has(e.id)).length,
    found: __journal.found
  }))()`);
  check('the old entries are still there', out.sea === true && out.king === true);
  check('no old entry leaks into the main list', out.main === 0, out.main);
  check('an old event boss is in the right section', out.thorCat === 'eventbosses', out.thorCat);
  check('the count survives', out.found === 3, out.found);
});

scenario('a new record is saved for the next session', () => {
  const out = A.run(`(() => {
    __journal.reset();
    __journal.record('sea', true);
    const raw = localStorage.getItem('hv-journal-v1');
    const d = raw ? JSON.parse(raw) : null;
    return { v: d && d.v, has: !!(d && d.seen && d.seen.sea) };
  })()`);
  check('the store is written', out.has === true);
  check('the store carries a version', out.v === 2, out.v);
});

scenario('a helmet page wears the helmet', () => {
  const out = runA(`(() => {
    __helmets.reset();
    __helmets.unlock('rift', true);
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    __journal.cat = 'unlocks';
    const rows = __journal.entries.filter(e => e.cat === 'unlocks');
    const toPage = id => {
      const at = rows.findIndex(e => e.id === id);
      __journal.cat = 'unlocks';
      for (let i = 0; i < at; i++) { just.ArrowDown = true; __tick(1 / 60); just.ArrowDown = false; }
      return __journal.sel;
    };
    const before = __helmets.equipped;
    toPage('helm-rift');
    just.Enter = true; __tick(1 / 60); just.Enter = false;
    const afterRift = __helmets.equipped;
    // a locked one cannot be worn
    toPage('helm-silver');
    just.Enter = true; __tick(1 / 60); just.Enter = false;
    const afterLocked = __helmets.equipped;
    __journal.close();
    return { before, afterRift, afterLocked, owned: __helmets.owned };
  })()`);
  check('the knight starts in the vigil helm', out.before === 'vigil', out.before);
  check('enter wears the owned helmet', out.afterRift === 'rift', out);
  check('a locked helmet stays off', out.afterLocked === 'rift', out);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all journal checks passed');
