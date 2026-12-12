// New Game+ rewards and the Trophy Room, for Hollow Vigil.
// Runs the real cycle, item and Keep code on a stand-in browser store and
// checks the relic progression, the NG+4 trophy start, cosmetics, the special
// weapon milestones, permanent restoration, save reconstruction, room growth,
// and that a higher host world gives a guest nothing.
// Run: node tools/ngrewardstest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js',
  'menu.js', 'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js',
  'helmets.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'hazards.js', 'summon.js', 'journal.js', 'ngplus.js', 'smithweapons.js', 'keep.js', 'ngrewards.js'
];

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
  width: 640, height: 360, getContext: () => ctxStub, style: {},
  addEventListener: noop, appendChild: noop,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};

function fakeEl(id) {
  return {
    id: id || '', style: {}, dataset: {}, textContent: '', innerHTML: '', value: '',
    classList: { add: noop, remove: noop, contains: () => false },
    appendChild: noop, addEventListener: noop, setAttribute: noop, focus: noop
  };
}

function makeStore() {
  const data = {};
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i] || null; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function page(ls) {
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : fakeEl(id)),
    createElement: tag => fakeEl(tag),
    querySelector: () => null,
    addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop }, appendChild: noop }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.clearTimeout = clearTimeout;
  sandbox.localStorage = ls;
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [], userAgent: 'node' };
  sandbox.__slotsNoReload = true;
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
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw :: ' + e.message + '\n         ' + (e.stack || '').split('\n').slice(1, 3).join('\n         '));
  }
}

// finish cycles 4..n in the order a player would, then build the current run
function earn(A, n) {
  A.run(`(() => {
    const at = Math.max(0, __ngrewards.completed());
    for (let i = Math.max(4, at + 1); i <= ${n}; i++) { __ng.setLevel(i); __ng.finish(); }
    startNewGame();
    GAME.mode = 'play';
  })()`);
}

function openRoom(A) {
  A.run('GAME.mode = "title"; GAME.level = null; __keep.open(); __keep.openPanel("trophy");');
}

scenario('the first three cycles remain the relic progression', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  for (let n = 0; n <= 3; n++) {
    A.run('__ng.setLevel(' + n + '); startNewGame();');
    const slots = A.run('relicSlotsFor(GAME.run)');
    check('NG+' + n + ' gives ' + Math.min(4, n + 1) + ' relic slot(s)', slots === Math.min(4, n + 1), slots);
  }
  A.run('__ng.setLevel(10); startNewGame();');
  check('NG+10 is still capped at four relic slots', A.run('relicSlotsFor(GAME.run)') === 4);
});

scenario('the Trophy Room exists empty before the first trophy', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  const st = A.run('__ngrewards.state()');
  check('no cycle is complete', st.completed === 0, st.completed);
  check('no trophy is owed yet', st.trophies.length === 0, st.trophies.length);
  check('no cosmetic is owed yet', st.cosmetics.length === 0, st.cosmetics.length);
  check('no special weapon is owed yet', st.weapons.length === 0, st.weapons.length);

  openRoom(A);
  const room = A.run('({ mode: GAME.mode, active: __ngrewards.active, panel: __keep.panel, width: __ngrewards.layout.width, empties: __ngrewards.layout.empties })');
  check('the arch walks into the room', room.mode === 'trophy' && room.active === true, room);
  check('the room is not a panel', room.panel === null, room.panel);
  check('the room is large', room.width >= 4200, room.width);
  check('six empty plinths wait', room.empties === 6, room.empties);
  check('the knight is standing in it', A.run('!!GAME.player && GAME.player.y > 0'));

  const before = A.run('GAME.player.x');
  A.run('keys.ArrowRight = true; for (let i = 0; i < 160; i++) __tick(1/60); keys.ArrowRight = false;');
  check('the knight can walk the hall', A.run('GAME.player.x') > before + 100, [before, A.run('GAME.player.x')]);
  A.run('GAME.player.x = 88; __tick(1/60);');
  check('the door is in reach', A.run('__ngrewards.atDoor') === true);
  A.run('just.KeyE = true; __tick(1/60);');
  check('E returns to the Keep hall', A.run('GAME.mode') === 'keep' && A.run('__ngrewards.active') === false, A.run('GAME.mode'));
});

scenario('NG+4 starts trophies, NG+5 starts cosmetics, NG+10 starts weapons', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  earn(A, 4);
  let st = A.run('__ngrewards.state()');
  check('NG+4 leaves the first trophy', st.completed === 4 && st.trophies.length === 1, st);
  check('that trophy is for cycle 4', st.trophies[0].cycle === 4, st.trophies[0]);
  check('NG+4 leaves no cosmetic yet', st.cosmetics.length === 0, st.cosmetics);
  check('NG+4 leaves no special weapon yet', st.weapons.length === 0, st.weapons);

  earn(A, 5);
  st = A.run('__ngrewards.state()');
  check('NG+5 leaves a second trophy', st.trophies.length === 2, st.trophies.length);
  check('NG+5 leaves the first cosmetic', st.cosmetics.length === 1 && st.cosmetics[0].cycle === 5, st.cosmetics);

  earn(A, 9);
  st = A.run('__ngrewards.state()');
  check('NG+9 has trophies 4 through 9', st.trophies.length === 6, st.trophies.map(t => t.cycle));
  check('NG+9 still has one cosmetic', st.cosmetics.length === 1, st.cosmetics.length);
  check('NG+9 still has no weapon', st.weapons.length === 0, st.weapons.length);

  earn(A, 10);
  st = A.run('__ngrewards.state()');
  check('NG+10 adds the tenth trophy', st.trophies.length === 7, st.trophies.length);
  check('NG+10 adds the first special weapon', st.weapons.length === 1 && st.weapons[0].cycle === 10, st.weapons);
  check('that weapon is an existing forge blade', st.weapons[0].base === 'frostmourne', st.weapons[0].base);
  check('the weapon milestone is not also a cosmetic', st.cosmetics.length === 1, st.cosmetics.length);

  earn(A, 20);
  st = A.run('__ngrewards.state()');
  check('NG+20 adds the second special weapon', st.weapons.length === 2 && st.weapons[1].cycle === 20, st.weapons);
  check('the second is a different existing blade', st.weapons[1].base === 'yamato', st.weapons[1].base);
  check('cosmetics continue between weapons', st.cosmetics.length === 2, st.cosmetics.map(c => c.cycle));

  earn(A, 30);
  st = A.run('__ngrewards.state()');
  check('NG+30 adds the third special weapon', st.weapons.length === 3 && st.weapons[2].cycle === 30, st.weapons);
  check('the third is the next existing blade', st.weapons[2].base === 'excalibur', st.weapons[2].base);
  check('the cosmetics are 5, 15 and 25', st.cosmetics.map(c => c.cycle).join(',') === '5,15,25', st.cosmetics.map(c => c.cycle));
});

scenario('special weapons enter the pack and never leave it', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  earn(A, 30);
  let held = A.run('GAME.run.inventory.filter(it => it && it.ngReward)');
  check('all three weapons are in the pack', held.length === 3, held.length);
  check('each one is permanent', held.every(it => it.permanent === true && it.special === true), held.map(it => it.permanent));
  check('each one keeps its milestone', held.map(it => it.ngCycle).join(',') === '10,20,30', held.map(it => it.ngCycle));
  check('each one is a real weapon', held.every(it => it.kind === 'weapon' && it.dmg > 0), held.map(it => it.dmg));
  check('the milestone copy is not a second forge copy', A.run('GAME.run.inventory.filter(it => it.base === "frostmourne").length') === 1,
    A.run('GAME.run.inventory.filter(it => it.base === "frostmourne").map(it => it.name)'));

  A.run('__smith.owned(); __ngrewards.ensure(GAME.run); __ngrewards.ensure(GAME.run);');
  held = A.run('GAME.run.inventory.filter(it => it && it.ngReward)');
  check('syncing again adds no duplicate', held.length === 3, held.length);

  A.run('startNewGame();');
  held = A.run('GAME.run.inventory.filter(it => it && it.ngReward)');
  check('a new cycle restores exactly three', held.length === 3, held.length);
  check('the forge still has no second Frostmourne', A.run('GAME.run.inventory.filter(it => it.base === "frostmourne").length') === 1,
    A.run('GAME.run.inventory.filter(it => it.base === "frostmourne").map(it => it.name)'));

  A.run('GAME.run.equipped.weapon = GAME.run.inventory.find(it => it.base === "chipped");');
  check('changing equipment does not remove them',
    A.run('GAME.run.inventory.filter(it => it && it.ngReward).length') === 3);
});

scenario('the room fills, grows past NG+30 and keeps drawing', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  earn(A, 35);
  const st = A.run('__ngrewards.state()');
  check('NG+35 has 32 trophies', st.trophies.length === 32, st.trophies.length);
  check('NG+35 has three special weapons', st.weapons.length === 3, st.weapons.length);
  check('NG+35 has four cosmetics', st.cosmetics.length === 4, st.cosmetics.map(c => c.cycle).join(','));

  openRoom(A);
  const room = A.run('__ngrewards.layout');
  check('every trophy has a display', room.trophies === 32, room.trophies);
  check('every weapon has a display', room.weapons === 3, room.weapons);
  check('every cosmetic has a place', room.cosmetics === 4, room.cosmetics);
  check('the hall grew with the deeds', room.width > 4200, room.width);
  check('the next weapon is shown as NG+40', room.nextWeapon === 40, room.nextWeapon);
  check('the room draws without error', A.run('(() => { __tick(1/60); return true; })()') === true);

  A.run('GAME.player.x = GAME.level.width - 80; __tick(1/60);');
  check('the far end is walkable and drawn', A.run('GAME.mode') === 'trophy' && A.run('GAME.player.x') > 1000, A.run('GAME.player.x'));
});

scenario('saving and loading rebuilds the room from the character', () => {
  const STORE = makeStore();
  const A = page(STORE);
  A.run('__save.create(1); __save.loadSlot(1);');
  earn(A, 10);
  A.run('GAME.run.flasks = 2; __save.saveKeep();');

  const B = page(STORE);
  B.run('__save.loadSlot(1);');
  const st = B.run('__ngrewards.state()');
  check('the loaded character still has ten completed cycles', st.completed === 10, st);
  check('the loaded character has seven trophies', st.trophies.length === 7, st.trophies.length);
  check('the loaded character has its cosmetic', st.cosmetics.length === 1, st.cosmetics.length);
  check('the loaded character has its special weapon', st.weapons.length === 1, st.weapons.length);
  check('the weapon is in the loaded pack', B.run('GAME.run.inventory.some(it => it && it.ngReward === "ngw-10")') === true);

  openRoom(B);
  const room = B.run('__ngrewards.layout');
  check('the room rebuilds all seven trophies', room.trophies === 7, room.trophies);
  check('the room rebuilds the weapon shrine', room.weapons === 1, room.weapons);
  check('the room rebuilds the cosmetic', room.cosmetics === 1, room.cosmetics);
  check('the room draws after a load', B.run('(() => { __tick(1/60); return GAME.mode === "trophy"; })()') === true);
});

scenario('a higher host world grants a guest no rewards', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  A.run('__ng.setWorldLevel(30);');
  let st = A.run('__ngrewards.state()');
  check('a fresh guest at host NG+30 has no trophies', st.trophies.length === 0, st.trophies.length);
  check('a fresh guest has no special weapon', st.weapons.length === 0, st.weapons.length);
  check('a fresh guest has no cosmetic', st.cosmetics.length === 0, st.cosmetics.length);

  earn(A, 4);
  A.run('__ng.setWorldLevel(30);');
  st = A.run('__ngrewards.state()');
  check('the same guest keeps only its own NG+4 trophy', st.trophies.length === 1 && st.trophies[0].cycle === 4, st.trophies);
  check('the host world adds no special weapon', st.weapons.length === 0, st.weapons);
  check('the host world adds no cosmetic', st.cosmetics.length === 0, st.cosmetics);
});

scenario('a second slot starts without the first slot trophies', () => {
  const STORE = makeStore();
  const A = page(STORE);
  A.run('__save.create(1); __save.loadSlot(1);');
  earn(A, 10);
  A.run('__save.saveKeep();');
  A.run('__save.create(2);');
  const second = A.run('__ngrewards.state()');
  check('slot 2 has no trophies from slot 1', second.trophies.length === 0, second.trophies.length);
  check('slot 2 has no weapons from slot 1', second.weapons.length === 0, second.weapons.length);
  A.run('__save.loadSlot(1);');
  check('slot 1 still has its seven trophies', A.run('__ngrewards.state().trophies.length') === 7, A.run('__ngrewards.state().trophies.length'));
});

console.log('\n' + (failures ? failures + ' FAILURE(S)' : 'ALL CHECKS PASSED'));
process.exit(failures ? 1 : 0);
