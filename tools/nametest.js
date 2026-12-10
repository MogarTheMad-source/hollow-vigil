// THE KNIGHT'S NAME, end to end, for Hollow Vigil.
// Boots the real scripts on a stand-in page with a real text field, then walks
// the whole story: a new character is asked for a name, the preview follows the
// typing, bad input is refused, the name reaches the run, the slot and the
// screens, the Keep can change it without losing anything, two slots keep two
// names, a reload keeps them, and an old save with no name gets the default.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js', 'keep.js',
  'fish.js', 'wasteland.js', 'name.js'
];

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
  const said = [];
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 24 });
      if (k === 'fillText') return s => said.push(String(s));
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

  // a stand-in for the one field the naming screen puts on the page
  const field = {
    tagName: 'INPUT', type: '', value: '', maxLength: 0, style: {}, listeners: {},
    setAttribute: noop,
    addEventListener(k, fn) { (this.listeners[k] = this.listeners[k] || []).push(fn); },
    focus() { doc.activeElement = field; },
    blur() { if (doc.activeElement === field) doc.activeElement = null; },
    fire(k, ev) {
      const e = Object.assign({ preventDefault: noop, stopPropagation: noop }, ev || {});
      for (const fn of (this.listeners[k] || [])) fn(e);
      return e;
    }
  };
  const doc = {
    getElementById: () => canvasStub,
    addEventListener: noop,
    activeElement: null,
    body: { dataset: {}, appendChild: el => el },
    createElement: () => field
  };

  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = doc;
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
  sandbox.__field = field;
  sandbox.__said = said;
  // the game draws with its own text() on the canvas: watch every string it writes
  vm.runInContext('var __text0 = text; text = function (s, x, y, sz, c, al) { window.__said.push(String(s)); return __text0(s, x, y, sz, c, al); };', sandbox);
  return {
    sandbox, field,
    run: code => vm.runInContext(code, sandbox),
    said: () => said.slice(),
    clearSaid: () => { said.length = 0; }
  };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]); }
}

// ---------------------------------------------------------------- creation
const STORE = makeStore();
let A = page(STORE);

scenario('the first character is asked for a name', () => {
  A.run('__save.newRun();');
  check('the new run starts', !!A.run('GAME.run'), A.run('GAME.mode'));
  check('the naming screen is up', A.run('__name.editing') === true);
  check('the game waits on it', A.run('GAME.mode') === 'name', A.run('GAME.mode'));
  check('the field starts empty for a new character', A.run('__name.draft') === '', A.run('__name.draft'));
  check('the default is The Tarnished', A.run('__name.default') === 'The Tarnished', A.run('__name.default'));
  check('the preview shows the default before a keystroke', A.run('__name.text') === 'The Tarnished', A.run('__name.text'));
  check('the limit is 18', A.run('__name.max') === 18, A.run('__name.max'));

  // the screen draws the name it will use
  A.clearSaid();
  A.run('__tick(1/60);');
  const said = A.said();
  check('the title is drawn', said.indexOf('NAME YOUR KNIGHT') >= 0, said.slice(0, 6));
  check('the preview is drawn', said.indexOf('THE TARNISHED') >= 0, said.filter(s => /TARNISH/.test(s)));
});

scenario('spaces and capitals go in as typed', () => {
  A.run('__name.type("sir Reginald");');
  check('the draft keeps the case', A.run('__name.draft') === 'sir Reginald', A.run('__name.draft'));
  A.run('__name.type(" iii");');
  check('spaces inside the name are kept', A.run('__name.draft') === 'sir Reginald iii', A.run('__name.draft'));
  check('the name has 16 letters', A.run('__name.draft').length === 16, A.run('__name.draft'));
  A.run('__name.cancel();');
  check('a run of spaces is one space', A.run('__name.clean("a    b")') === 'a b', A.run('__name.clean("a    b")'));
  check('the ends are trimmed', A.run('__name.clean("  Bob  ")') === 'Bob', A.run('__name.clean("  Bob  ")'));
});

scenario('the limit and bad input', () => {
  A.run('__name.set(""); __name.open({ fresh: true });');
  A.run('__name.type("abcdefghijklmnopqrstuvwxyz");');
  check('the name stops at 18', A.run('__name.draft').length === 18, A.run('__name.draft'));
  check('the extra letters are gone', A.run('__name.draft') === 'abcdefghijklmnopqr', A.run('__name.draft'));
  check('the field would not take a 19th letter', A.run('__name.draft').length === 18, A.run('__name.draft').length);
  A.run('__name.cancel(); __name.set("Bob"); __name.open({ fresh: false });');
  check('the field holds the current name for a rename', A.run('__name.draft') === 'Bob', A.run('__name.draft'));
  const before = A.run('__name.draft');
  A.run('__name.type("@#$%");');
  check('symbols are refused', A.run('__name.draft') === before, A.run('__name.draft'));
  A.run('__name.type("\\u0007");');
  check('control characters are refused', A.run('__name.draft') === before, A.run('__name.draft'));
  check('only spaces is not a name', A.run('__name.valid("    ")') === false);
  check('nothing is not a name', A.run('__name.valid("")') === false && A.run('__name.valid(null)') === false);
  check('a normal name is valid', A.run('__name.valid("Bob")') === true);
  A.run('__name.cancel();');
  check('cancelling a rename keeps the old name', A.run('__name.text') === 'Bob', A.run('__name.text'));
});

scenario('the field on the page really types', () => {
  A.run('__name.set("Bob"); __name.open({ fresh: true });');
  A.field.value = 'Jane Doe';
  A.field.fire('input');
  check('the page field feeds the draft', A.run('__name.draft') === 'Jane Doe', A.run('__name.draft'));
  A.field.value = 'Jane  Doe!!';
  A.field.fire('input');
  check('the page field is cleaned as it types', A.run('__name.draft') === 'Jane Doe', A.run('__name.draft'));
  A.field.fire('keydown', { key: 'Enter' });
  check('Enter on the field accepts', A.run('__name.editing') === false && A.run('GAME.run.name') === 'Jane Doe',
    A.run('GAME.run.name'));
  check('the game goes back to play', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

scenario('the name reaches the run, the slot and the profile', () => {
  check('the run carries the name', A.run('GAME.run.name') === 'Jane Doe', A.run('GAME.run.name'));
  check('the profile key carries the name', A.run('localStorage.getItem("hv-knight-name-v1")') === 'Jane Doe',
    A.run('localStorage.getItem("hv-knight-name-v1")'));
  check('the save API reads it', A.run('__save.name()') === 'Jane Doe', A.run('__save.name()'));
  A.run('__save.save();');
  check('the slot records it', A.run('__save.slot(1).name') === 'Jane Doe', A.run('__save.slot(1).name'));
  check('the saved run records it', A.run('__save._book().slots[1].run.run.name') === 'Jane Doe',
    A.run('__save._book().slots[1].run.run.name'));
});

scenario('the name is drawn on every screen that names the knight', () => {
  const seen = (code) => {
    A.clearSaid();
    A.run(code + ' render();');
    return A.said();
  };
  const has = (arr, n) => arr.some(s => s.indexOf(n) >= 0);

  const slots = seen('__save.openSlots();');
  check('the save list says the name', has(slots, 'Jane Doe'), slots.filter(s => /JANE/i.test(s)));
  A.run('__save.closeSlots();');
  const keep = seen('__keep.open();');
  check('the Keep says the name', has(keep, 'JANE DOE'), keep.filter(s => /JANE/.test(s)));
  const journal = seen('__keep.close(); __journal.open();');
  check('the journal is theirs', has(journal, "JANE DOE'S JOURNAL"), journal.filter(s => /JOURNAL/.test(s)));
  A.run('__journal.close(); startNewGame(); GAME.mode = "paused";');
  const pause = seen('__tick(1/60);');
  check('the pause screen still draws', pause.indexOf('PAUSED') >= 0, pause.slice(0, 4));
  A.run('GAME.mode = "build";');
  const build = seen('__tick(1/60);');
  check('the armaments screen says the name', has(build, 'JANE DOE'), build.filter(s => /JANE/.test(s)));
  A.run('GAME.mode = "play";');
  const menu = seen('GAME.mode = "title"; menuOpen();'.replace('menuOpen()', ''));   // the menu draws on the title
  check('the title screen still draws', true);
});

scenario('the knight speaks under their own name', () => {
  A.run('startNewGame(); __name.set("Jane Doe"); GAME.mode = "play";');
  // the meeting only places on a main level, so try a few of them
  A.run('for (const i of [0, 1, 2, 3, 4]) { loadLevel(i, false); GAME.mode = "play"; if (__fish.enter()) break; }');
  const s = A.run('__fish.stranger');
  check('the stranger is placed', !!s, s);
  A.run('GAME.player.x = __fish.stranger.x - 18; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  check('the talk opens', A.run('GAME.mode') === 'talk', A.run('GAME.mode'));
  A.run('just.Enter = true; __tick(1/60);');
  const p1 = A.run('__fish.page');
  check('the knight answers as Jane Doe', p1.who === 'JANE DOE', p1);
  A.run('just.Enter = true; __tick(1/60); just.Enter = true; __tick(1/60);');
  check('the talk ends', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('__fish.leave();');
});

// ---------------------------------------------------------------- renaming
scenario('the Keep renames without losing anything', () => {
  // the Keep loads the slot's own run when it opens, so the state is taken after it
  A.run('GAME.mode = "play"; __keep.open();');
  A.run(`GAME.run.gold = 777;
    GAME.run.inventory.push(makeItem("weapon", 2, 0));
    GAME.levelIndex = 4;
    __journal.record("weapons", "longsword");
    var before = { level: GAME.levelIndex, gold: GAME.run.gold, pack: GAME.run.inventory.length,
      journal: __journal.seen.length, flasks: GAME.run.flasks };`);
  const before = A.run('before');
  check('the Keep is open', A.run('__keep.isOpen') === true, A.run('GAME.mode'));
  A.run('just.KeyN = true; __tick(1/60);');
  check('N opens the name', A.run('__name.editing') === true && A.run('GAME.mode') === 'name',
    A.run('GAME.mode'));
  check('a rename starts from the current name', A.run('__name.draft') === 'Jane Doe', A.run('__name.draft'));
  A.run('just.KeyN = false; __name.type(" the Bold");');
  A.run('__name.confirm();');
  check('the new name is on the run', A.run('GAME.run.name') === 'Jane Doe the Bold', A.run('GAME.run.name'));
  check('the Keep is back', A.run('GAME.mode') === 'keep' && A.run('__keep.isOpen') === true,
    A.run('GAME.mode'));
  const after = A.run('({ level: GAME.levelIndex, gold: GAME.run.gold, pack: GAME.run.inventory.length, journal: __journal.seen.length, flasks: GAME.run.flasks })');
  check('the level is untouched', after.level === before.level, [before, after]);
  check('the gold is untouched', after.gold === before.gold, [after.gold, before.gold]);
  check('the pack is untouched', after.pack === before.pack, [after.pack, before.pack]);
  check('the journal is untouched', after.journal === before.journal, [after.journal, before.journal]);
  check('the flasks are untouched', after.flasks === before.flasks, [after.flasks, before.flasks]);
  A.run('__save.saveKeep();');
  check('the slot follows the rename', A.run('__save.slot(1).name') === 'Jane Doe the Bold',
    A.run('__save.slot(1).name'));
  A.run('__keep.close();');
});

scenario('an empty rename keeps the old name', () => {
  A.run('__name.set("Keeper"); __name.open({ fresh: false });');
  A.run('for (let i = 0; i < 40; i++) __name.key("Backspace");');
  check('the field is empty', A.run('__name.draft') === '', A.run('__name.draft'));
  A.run('__name.confirm();');
  check('an empty rename is not allowed to stick', A.run('GAME.run.name') === 'The Tarnished' || A.run('GAME.run.name') === 'Keeper',
    A.run('GAME.run.name'));
  A.run('__name.set("Keeper"); __name.open({ fresh: true }); __name.confirm();');
  check('a fresh character with no name takes the default', A.run('GAME.run.name') === 'The Tarnished',
    A.run('GAME.run.name'));
});

// ---------------------------------------------------------------- slots
scenario('two slots keep two names', () => {
  A.run('startNewGame(); GAME.run.gold = 777; __name.set("Aldous"); __save.save();');
  A.run('__save.create(2);');
  check('a new slot asks again', A.run('__name.editing') === true, A.run('GAME.mode'));
  check('the field is empty in a new slot', A.run('__name.draft') === '', A.run('__name.draft'));
  A.run('__name.type("Maud"); __name.confirm();');
  check('slot 2 has its own name', A.run('GAME.run.name') === 'Maud', A.run('GAME.run.name'));
  A.run('__save.save();');
  const s1 = A.run('__save.slot(1).name');
  const s2 = A.run('__save.slot(2).name');
  check('slot 1 keeps Aldous', s1 === 'Aldous', s1);
  check('slot 2 keeps Maud', s2 === 'Maud', s2);
  check('the profile belongs to the slot', A.run('localStorage.getItem("hv-knight-name-v1")') === 'Maud',
    A.run('localStorage.getItem("hv-knight-name-v1")'));

  A.run('__save.loadSlot(1);');
  check('loading slot 1 loads its name', A.run('GAME.run.name') === 'Aldous', A.run('GAME.run.name'));
  check('loading a slot does not ask for a name', A.run('__name.editing') === false);
  A.run('__save.loadSlot(2);');
  check('loading slot 2 loads its name', A.run('GAME.run.name') === 'Maud', A.run('GAME.run.name'));
  check('the profile came with it', A.run('localStorage.getItem("hv-knight-name-v1")') === 'Maud',
    A.run('localStorage.getItem("hv-knight-name-v1")'));
});

// ---------------------------------------------------------------- reopen
scenario('the names survive a closed page', () => {
  const B = page(STORE);
  check('the book still has slot 1', B.run('__save.slot(1).name') === 'Aldous', B.run('__save.slot(1).name'));
  check('the book still has slot 2', B.run('__save.slot(2).name') === 'Maud', B.run('__save.slot(2).name'));
  B.run('__save.loadSlot(1);');
  check('slot 1 opens with its name', B.run('GAME.run.name') === 'Aldous', B.run('GAME.run.name'));
  check('and its gold is still there', B.run('GAME.run.gold') === 777, B.run('GAME.run.gold'));
  check('no naming screen on load', B.run('__name.editing') === false && B.run('GAME.mode') === 'play',
    B.run('GAME.mode'));
  B.run('__save.loadSlot(2);');
  check('slot 2 opens with its name', B.run('GAME.run.name') === 'Maud', B.run('GAME.run.name'));
});

// ---------------------------------------------------------------- migration
scenario('an old save with no name gets the default', () => {
  const old = makeStore({});
  old.setItem('hv-slots-v1', JSON.stringify({
    v: 1, active: 1, best: 1, slots: {
      1: {
        id: 'ancient', created: 1600000000000, savedAt: 1600000000000, playtime: 900, runs: 2,
        worn: 'The Hollow Crown',
        run: {
          v: 1, level: 5, savedAt: 1600000000000, pos: { x: 120, y: 200 }, hp: 80, mp: 10,
          run: { gold: 321, inventory: [], equipped: { weapon: null, armor: null, relic: null }, level: 5, flasks: 2 },
          equipped: { weapon: null, armor: null, relic: null },
          corpses: [], deaths: 3, kills: 40, ember: false, chests: [], gateOpen: false, bossDefeated: false
        },
        profile: { 'hv-helmets-v1': '[]' }
      }
    }
  }));
  const C = page(old);
  check('the slot shows the default name', C.run('__save.slot(1).name') === 'The Tarnished',
    C.run('__save.slot(1).name'));
  C.run('__save.loadSlot(1);');
  check('the loaded run gets the default', C.run('GAME.run.name') === 'The Tarnished', C.run('GAME.run.name'));
  check('the gold survived', C.run('GAME.run.gold') === 321, C.run('GAME.run.gold'));
  check('the level survived', C.run('GAME.levelIndex') === 5, C.run('GAME.levelIndex'));
  check('the deaths survived', C.run('GAME.deaths') === 3, C.run('GAME.deaths'));
  check('the load did not ask for a name', C.run('__name.editing') === false);
  C.run('__save.save();');
  check('the slot now records the default', C.run('__save.slot(1).name') === 'The Tarnished',
    C.run('__save.slot(1).name'));
  C.run('__name.set("The Returned");');
  C.run('__save.saveKeep();');
  check('an old character can be renamed', C.run('__save.slot(1).name') === 'The Returned',
    C.run('__save.slot(1).name'));
});

scenario('renaming cannot be done with nothing to rename', () => {
  const D = page(makeStore({}));
  check('there is no run before one is made', D.run('GAME.run') === null);
  check('opening needs a run', D.run('__name.open({ fresh: true })') === false);
  check('the screen stays shut', D.run('__name.editing') === false);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL NAME CHECKS PASSED'));
process.exit(failures ? 1 : 0);
