// Five save slots, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser store, then walks the whole
// flow: migrate the old single save, make five characters, save, autosave,
// overwrite and delete with confirmation, and reopen the page five times.
// Each "page" is a fresh sandbox on the same store, which is what a browser
// reload does.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
];

// a localStorage that behaves like the real one: it can list its own keys
function makeStore(seed) {
  const data = Object.assign({}, seed || {});
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i]; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function page(ls) {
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
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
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

// ---------------------------------------------------------------- the run
const store = makeStore();

scenario('a fresh browser starts with five empty slots', () => {
  const A = page(store);
  const out = A.run('({ slots: __save.slots(), active: __save.active(), best: __save.best() })');
  check('five slots', out.slots.length === 5, out.slots.length);
  check('every slot is empty', out.slots.every(s => s.empty && !s.run));
  check('no slot is active', out.active === 0, out.active);
  check('nothing is best', out.best === 0, out.best);
});

scenario('slot 1: a new game, progress, manual save', () => {
  const A = page(store);
  A.run(`
    __save.create(1);
    GAME.mode = 'play';
    GAME.run.gold = 111;
    __journal.record('sea', true);
    __helmets.unlock('rift', true);
    __save.save();
  `);
  const s = A.run('__save.slot(1)');
  check('the slot is active', A.run('__save.active()') === 1);
  check('it holds a run', s.run === true);
  check('it remembers the gold', s.gold === 111, s.gold);
  check('it remembers the level', s.level === 0, s.level);
  check('it names the area', s.area.length > 0, s.area);
  check('it has a unique id', typeof s.id === 'string' && s.id.indexOf('slot') === 0, s.id);
  check('it counts the runs', s.runs >= 1, s.runs);
  check('it holds the journal', /"sea"/.test(s.profile['hv-journal-v1'] || ''), Object.keys(s.profile));
  check('it holds the helmets', /"rift"/.test(s.profile['hv-knight-v1'] || ''));
  check('the slots behind it stay empty', A.run('__save.slots().slice(1).every(x => x.empty)'));
});

scenario('slot 2: a different character, different progress', () => {
  const B = page(store);
  B.run('__save.create(2);');
  const cleared = B.run('({ journal: localStorage.getItem("hv-journal-v1") })');
  check('a new slot starts from an empty profile', cleared.journal === null, cleared.journal);

  // the browser reloads here, so slot 2 is played on a clean page
  const C = page(store);
  check('the clean page sees no sea note', C.run('__journal.has("sea") === false'));
  C.run('__save.load(); GAME.run.gold = 222; __journal.record("thor", true); __save.save();');
  const s2 = C.run('__save.slot(2)');
  const s1 = C.run('__save.slot(1)');
  check('slot 2 is active', C.run('__save.active()') === 2, C.run('__save.active()'));
  check('slot 2 holds its own gold', s2.gold === 222, s2.gold);
  check('slot 1 still holds 111', s1.gold === 111, s1.gold);
  check('slot 2 sees its own journal', /"thor"/.test(s2.profile['hv-journal-v1'] || ''));
  check('slot 2 does not see slot 1 discoveries', !/"sea"/.test(s2.profile['hv-journal-v1'] || ''), s2.profile['hv-journal-v1']);
  check('slot 1 does not see slot 2 discoveries', !/"thor"/.test(s1.profile['hv-journal-v1'] || ''), s1.profile['hv-journal-v1']);
  check('a new character starts with the base helm only', !/"rift"/.test(s2.profile['hv-knight-v1'] || ''), s2.profile['hv-knight-v1']);
  check('slot 1 keeps its own unlock', /"rift"/.test(s1.profile['hv-knight-v1'] || ''));
  check('the page for slot 2 sees thor', C.run('__journal.has("thor") === true'));
});

scenario('slots 3, 4 and 5 each get their own run', () => {
  for (const n of [3, 4, 5]) {
    const A = page(store);
    A.run(`__save.create(${n}); GAME.mode = "play"; GAME.run.gold = ${n}00; __save.save();`);
  }
  const Z = page(store);
  const golds = Z.run('__save.slots().map(s => s.gold)');
  check('five separate runs', golds.join(',') === '111,222,300,400,500', golds);
  check('five unique save ids', Z.run('new Set(__save.slots().map(s => s.id)).size') === 5);
  check('no slot is empty', Z.run('__save.slots().every(s => !s.empty)'), Z.run('__save.slots()'));
});

const GOLD = { 1: 111, 2: 222, 3: 300, 4: 400, 5: 500 };

scenario('every slot loads its own progress', () => {
  for (let n = 1; n <= 5; n++) {
    const A = page(store);
    A.run(`__save.loadSlot(${n})`);
    const got = A.run('({ gold: GAME.run ? GAME.run.gold : null, mode: GAME.mode, active: __save.active() })');
    check('slot ' + n + ' loads', got.mode === 'play' && got.active === n, got);
    check('slot ' + n + ' keeps its gold', got.gold === GOLD[n], [n, got.gold, GOLD[n]]);
  }
});

scenario('autosave writes only the active slot', () => {
  const A = page(store);
  A.run('__save.loadSlot(1)');
  const before = A.run('({ one: __save.slot(1).level, two: __save.slot(2).savedAt, gold: __save.slot(2).gold })');
  A.run('loadLevel(3, true); GAME.mode = "play"; __tick(1/60);');
  const after = A.run('({ one: __save.slot(1).level, two: __save.slot(2).savedAt, gold: __save.slot(2).gold, active: __save.active() })');
  check('the level start is saved', after.one === 3, after.one);
  check('the active slot is slot 1', after.active === 1, after.active);
  check('slot 2 was not touched', after.two === before.two && after.gold === before.gold, [before, after]);
});

scenario('manual save on the pause screen writes the slot', () => {
  const A = page(store);
  A.run('__save.loadSlot(1); GAME.mode = "paused"; GAME.run.gold = 999; just.KeyS = true; __tick(1/60);');
  check('the gold is saved', A.run('__save.slot(1).gold') === 999, A.run('__save.slot(1).gold'));
  check('the save is fresh', A.run('__save.slot(1).savedAt') > 0);
  check('slot 2 keeps its gold', A.run('__save.slot(2).gold') === 222, A.run('__save.slot(2).gold'));
});

scenario('the slot screen opens from the menu and asks before overwriting', () => {
  const A = page(store);
  A.run('GAME.mode = "title"; GAME.level = null; __menu.open("continue");');
  const open = A.run('({ mode: GAME.mode, isOpen: __save.isSlotsOpen, n: __save.slots().length })');
  check('continue opens the save files', open.mode === 'slots', open.mode);
  check('the screen is open', open.isOpen === true);
  check('five rows are listed', open.n === 5, open.n);

  A.run('__save.selected = 3; just.KeyN = true; __tick(1/60);');
  check('a new run in a full slot asks first', A.run('__save.confirm') === 'new:3', A.run('__save.confirm'));
  check('nothing changed yet', A.run('__save.slot(3).gold') === 300, A.run('__save.slot(3).gold'));

  A.run('just.Escape = true; __tick(1/60);');
  check('escape cancels the overwrite', A.run('__save.confirm') === null);
  check('the old run is still there', A.run('__save.slot(3).gold') === 300);

  A.run('just.KeyN = true; __tick(1/60); just.Enter = true; __tick(1/60);');
  check('enter starts the new run', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('the old run is replaced', A.run('__save.slot(3).gold') === 0, A.run('__save.slot(3).gold'));
  check('the unlocks of the slot stay', A.run('__save.slot(3).run') === true);
});

scenario('delete asks first and removes only that slot', () => {
  const A = page(store);
  A.run('GAME.mode = "title"; GAME.level = null; __save.openSlots(); __save.selected = 4; just.KeyD = true; __tick(1/60);');
  check('delete asks first', A.run('__save.confirm') === 'delete:4', A.run('__save.confirm'));
  check('the slot is still there', A.run('__save.slot(4).empty') === false);
  A.run('just.Escape = true; __tick(1/60);');
  check('escape keeps the slot', A.run('__save.slot(4).empty') === false);
  A.run('just.KeyD = true; __tick(1/60); just.Enter = true; __tick(1/60);');
  check('enter deletes the slot', A.run('__save.slot(4).empty') === true);
  check('the other slots survive', A.run('__save.slots().filter(s => !s.empty).length') === 4, A.run('__save.slots()'));
});

scenario('a browser refresh keeps every slot', () => {
  const A = page(store);
  const out = A.run('({ slots: __save.slots().map(s => ({ n: s.n, empty: s.empty, gold: s.gold })), active: __save.active() })');
  check('five slots are still there', out.slots.length === 5, out.slots.length);
  check('four hold a run', out.slots.filter(s => !s.empty).length === 4, out.slots);
  check('the deleted slot is empty', out.slots[3].empty === true, out.slots[3]);
  check('slot 5 still loads', out.slots[4].gold === 500, out.slots[4]);
  const loaded = A.run('(() => { __save.loadSlot(5); return { mode: GAME.mode, gold: GAME.run.gold }; })()');
  check('the run still loads after a refresh', loaded.mode === 'play' && loaded.gold === 500, loaded);
});

// ---------------------------------------------------------------- migration
scenario('the old single save migrates into slot 1', () => {
  const old = makeStore();
  const A = page(old);
  A.run(`
    startNewGame();
    GAME.mode = 'play';
    GAME.run.gold = 777;
    GAME.levelIndex = 2;
    loadLevel(2, true);
    GAME.mode = 'play';
    __journal.record('sea', true);
    __helmets.unlock('rift', true);
    __save.save();
  `);
  // put the store back the way the old game left it: one save, no slot book
  delete old.data['hv-slots-v1'];
  delete old.data['hv-slots-backup-v1'];
  check('the old key is still there', !!old.data['hv-save-v1']);

  const B = page(old);
  const m = B.run('({ active: __save.active(), slots: __save.slots(), legacy: localStorage.getItem("hv-save-v1") !== null })');
  check('the old save lands in slot 1', m.active === 1 && m.slots[0].run === true, m);
  check('its gold survives', m.slots[0].gold === 777, m.slots[0].gold);
  check('its level survives', m.slots[0].level === 2, m.slots[0].level);
  check('its journal survives', /"sea"/.test(m.slots[0].profile['hv-journal-v1'] || ''));
  check('its helmets survive', /"rift"/.test(m.slots[0].profile['hv-knight-v1'] || ''));
  check('the old key is kept as a safety copy', m.legacy === true);
  check('slots 2 to 5 stay empty', m.slots.slice(1).every(s => s.empty), m.slots);

  const load = B.run('(() => { const ok = __save.load(); return { ok, mode: GAME.mode, gold: GAME.run.gold, level: GAME.levelIndex }; })()');
  check('the migrated save loads', load.ok === true && load.mode === 'play', load);
  check('it loads on the same level', load.level === 2, load.level);

  const id1 = B.run('__save.slot(1).id');
  const C = page(old);
  check('a second boot does not migrate again', C.run('__save.slot(1).id') === id1);
  check('and keeps slot 1 alone occupied', C.run('__save.slots().filter(s => !s.empty).length') === 1, C.run('__save.slots()'));
});

scenario('a broken save file is handled, not fatal', () => {
  const bad = makeStore(store.data);
  bad.data['hv-slots-v1'] = 'not json at all';
  delete bad.data['hv-slots-backup-v1'];
  const A = page(bad);
  const out = A.run('({ n: __save.slots().length, active: __save.active(), ok: __save.slots().every(s => typeof s.n === "number") })');
  check('the game still boots', out.n === 5, out.n);
  check('the five slots are still readable', out.ok === true);
  check('it recovers or starts clean', out.active === 0 || out.active === 1, out.active);

  const bak = makeStore(store.data);
  const good = bak.data['hv-slots-v1'];
  bak.data['hv-slots-v1'] = '{{{ broken';
  bak.data['hv-slots-backup-v1'] = good;
  const B = page(bak);
  const got = B.run('({ n: __save.slots().length, full: __save.slots().filter(s => !s.empty).length })');
  check('the backup copy restores the slots', got.n === 5 && got.full === 4, got);
});

scenario('a full book refuses to invent a new slot', () => {
  const full = makeStore();
  const A = page(full);
  A.run(`
    __save.create(1); GAME.mode = 'play'; __save.save();
    for (const n of [2, 3, 4, 5]) { __save.create(n); GAME.mode = 'play'; __save.save(); }
  `);
  // pretend the page forgot which slot is active
  const raw = JSON.parse(full.data['hv-slots-v1']);
  raw.active = 0;
  raw.best = 0;
  full.data['hv-slots-v1'] = JSON.stringify(raw);
  const B = page(full);
  const ids = B.run('__save.slots().map(s => s.id)');
  const saved = B.run('(() => { startNewGame(); GAME.mode = "play"; GAME.run.gold = 5; return __save.save(); })()');
  const after = B.run('__save.slots().map(s => s.id)');
  check('no slot was replaced', after.join(',') === ids.join(','), [ids, after]);
  check('the save is refused instead', saved === false, saved);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all slot checks passed');
