// THE GATHERING HALL, end to end, for Hollow Vigil.
// Opens the real Keep, walks into the hall, fills it from live unlocks, uses
// the four companion slots, keeps pets out of those slots, opens the existing
// creature PC, and checks that a reload restores the room.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gbinput.js',
  'gbdex.js', 'gbinteriors.js', 'gameboy.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js',
  'summon.js', 'pausemenu.js', 'ngplus.js', 'smithweapons.js', 'keep.js', 'ngrewards.js',
  'gatheringhall.js'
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
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]); }
}

const STORE = makeStore();
const UNLOCK = `
  window.__dragon = { friend: true, summon: () => true, dismiss: () => true };
  window.__bride = { companion: true, spawn: () => true, dismiss: () => true };
  window.__aquarium = { owned: true, summon: () => true, dismiss: () => true };
  window.__mimic = { pal: true, king: true };
  window.__fish = { owned: () => true };
  GAME.run.doc = true;
  GAME.run.chief = true;
`;

function fresh(S, n) {
  const A = page(S || STORE);
  A.run(`__save.create(${n});`);
  return A;
}

scenario('the hall is a real room inside the Keep', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open();');
  const stations = A.run('__keep.stations()');
  check('the Keep has its seven arches', stations.length === 7, stations);
  check('the companion arch is now the Gathering Hall', stations.indexOf('gathering') >= 0, stations);
  check('the old friend panel still exists for old saves', A.run('__keep.friends().length') === 0);

  const entered = A.run('__keep.openPanel("gathering")');
  const room = A.run(`({
    entered: ${entered},
    active: __gatheringhall.active,
    mode: GAME.mode,
    name: GAME.level && GAME.level.def.name,
    width: GAME.level && GAME.level.width,
    floor: GAME.level && GAME.level.groundY,
    pcX: __gatheringhall._positions.PC_X,
    fireX: __gatheringhall._positions.FIRE_X
  })`);
  check('the arch enters the room', room.entered === true && room.active === true, room);
  check('the game is in the hall', room.mode === 'gatheringhall', room.mode);
  check('the room is large and walkable', room.name === 'THE GATHERING HALL' && room.width > 2000 && room.floor === 300, room);
  check('the creature PC is at the back of the room', room.pcX > room.fireX + 800, [room.pcX, room.fireX]);
  A.run('__tick(1/60);');
  check('the room draws without a level', A.run('GAME.mode === "gatheringhall"'));
});

scenario('the room starts empty and fills from live unlocks', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open(); __keep.openPanel("gathering");');
  check('nothing is owned yet', A.run('__gatheringhall.companions().length') === 0 && A.run('__gatheringhall.pets().length') === 0);
  check('no one stands in the room', A.run('__gatheringhall.actors.length') === 0);

  A.run(UNLOCK);
  A.run('__tick(1/60);');
  const filled = A.run(`({
    friends: __gatheringhall.companions().map(c => c.id),
    pets: __gatheringhall.pets().map(p => p.id),
    actors: __gatheringhall.actors.slice()
  })`);
  check('every recruited friend appears', filled.friends.length === 5, filled.friends);
  check('the mimic and the fish are pets', filled.pets.indexOf('mimic') >= 0 && filled.pets.indexOf('diplomaticfish') >= 0, filled.pets);
  check('they stand inside the room', filled.actors.length === filled.friends.length + filled.pets.length &&
    filled.actors.every(a => a.x > 120 && a.x < 2250), filled.actors);

  A.run('__gatheringhall.registerPet({ id: "futurepet", name: "THE FUTURE PET", owned: () => true, lines: ["It arrived from a later update."] }); __tick(1/60);');
  check('a registered pet needs no room rewrite', A.run('__gatheringhall.actors.some(a => a.id === "futurepet")') === true,
    A.run('__gatheringhall.actors'));

  const before = A.run('__gatheringhall.actors.filter(a => a.kind === "pet").map(a => a.x)');
  A.run('for (let i = 0; i < 180; i++) __tick(1/60);');
  const after = A.run('__gatheringhall.actors.filter(a => a.kind === "pet").map(a => a.x)');
  check('pets move around without getting stuck', before.some((x, i) => x !== after[i]) &&
    after.every(x => x > 120 && x < 2250), [before, after]);
});

scenario('four companion slots, never a fifth', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open();');
  A.run(UNLOCK);
  A.run('__keep.openPanel("gathering");');
  A.run('__gatheringhall.toggleCompanion("dragon"); __gatheringhall.toggleCompanion("beatrix"); __gatheringhall.toggleCompanion("doc"); __gatheringhall.toggleCompanion("chief");');
  const four = A.run('__gatheringhall.lineup()');
  check('four friends answer', four.length === 4, four);
  check('the existing summon books agree', A.run('__summon.lineupFor(1).length') === 4, A.run('__summon.lineupFor(1)'));
  check('only chosen friends walk with the knight',
    A.run('__summon.allows("dragon") && __summon.allows("chief") && !__summon.allows("finnegan")'),
    A.run('({d: __summon.allows("dragon"), c: __summon.allows("chief"), f: __summon.allows("finnegan")})'));

  const fifth = A.run('__gatheringhall.toggleCompanion("finnegan")');
  check('the fifth cannot be selected', fifth.ok === false && fifth.full === true, fifth);
  check('the lineup is still four', A.run('__gatheringhall.lineup().length') === 4);
  check('the fifth is still owned and in the hall', A.run('__gatheringhall.companions().some(c => c.id === "finnegan")') &&
    A.run('__gatheringhall.actors.some(a => a.id === "finnegan")') === true);

  A.run('__gatheringhall.toggleCompanion("doc");');
  check('a friend can be removed', A.run('__gatheringhall.lineup().indexOf("doc")') < 0);
  check('removing never removes ownership', A.run('__gatheringhall.companions().some(c => c.id === "doc")') === true);
  const added = A.run('__gatheringhall.toggleCompanion("finnegan")');
  check('the empty slot takes the fifth', added.ok === true && A.run('__gatheringhall.lineup().length') === 4, added);

  const petsBefore = A.run('__gatheringhall.lineup().slice()');
  A.run('__gatheringhall.togglePet("mimic"); __gatheringhall.togglePet("mimic");');
  check('pets never consume a summon slot',
    JSON.stringify(A.run('__gatheringhall.lineup()')) === JSON.stringify(petsBefore), A.run('__gatheringhall.lineup()'));
});

scenario('pets stay or travel without losing ownership', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open();');
  A.run(UNLOCK);
  A.run('__keep.openPanel("gathering");');
  const first = A.run('__gatheringhall.pets().find(p => p.id === "mimic").place');
  check('the mimic starts by the hearth', first === 'hall', first);
  const away = A.run('__gatheringhall.togglePet("mimic")');
  check('the mimic can travel with the knight', away.place === 'travel', away);
  check('travelling does not remove ownership', A.run('__gatheringhall.pets().some(p => p.id === "mimic")') === true);
  check('a travelling pet is not standing in the hall', A.run('__gatheringhall.actors.some(a => a.id === "mimic")') === false);
  check('and it took no companion slot', A.run('__gatheringhall.lineup().length') === 0);
  const home = A.run('__gatheringhall.togglePet("mimic")');
  check('the mimic comes back to the hearth', home.place === 'hall' &&
    A.run('__gatheringhall.actors.some(a => a.id === "mimic")') === true, home);
});

scenario('the creature PC opens the existing storage', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open();');
  A.run(UNLOCK);
  A.run('__keep.openPanel("gathering");');
  A.run('__gb.addMon("mossling", 5); __gb.addMon("emberling", 4);');
  const before = A.run('({ count: __gb.mons.length, first: __gb.mons[0] })');
  check('the collection has two creatures', before.count === 2, before);

  const opened = A.run('__gatheringhall.openPC()');
  check('the PC opens', opened === true && A.run('__gb.collectionOpen') === true, opened);
  A.run('__tick(1/60);');
  check('the same storage is shown', A.run('__gb.mons.length') === 2 && A.run('__gb.mons[0].uid') === before.first.uid);
  check('the hall is still the room behind it', A.run('__gatheringhall.active') === true);

  A.run('__gb.closePanel(); __tick(1/60);');
  check('closing the PC returns to the hall', A.run('GAME.mode') === 'gatheringhall' && A.run('__gatheringhall.pcOpen') === false, A.run('GAME.mode'));
  check('nothing was duplicated', A.run('__gb.mons.length') === 2);
});

scenario('the room and the four slots survive a reload', () => {
  const S = makeStore();
  const A = fresh(S, 1);
  A.run('__keep.open();');
  A.run(UNLOCK);
  A.run('__keep.openPanel("gathering");');
  A.run('__gatheringhall.toggleCompanion("dragon"); __gatheringhall.toggleCompanion("beatrix"); __gatheringhall.toggleCompanion("doc"); __gatheringhall.togglePet("mimic");');
  A.run('__save.saveKeep();');
  const saved = A.run('__save.currentRun()');
  check('the lineup is in the save', !!(saved && saved.run && Array.isArray(saved.run.hallLineup)), saved && saved.run && saved.run.hallLineup);
  check('the pet preference is in the save', !!(saved && saved.run && saved.run.hallPets && saved.run.hallPets.mimic === 'travel'),
    saved && saved.run && saved.run.hallPets);

  const B = page(S);
  B.run('__save.loadSlot(1); __keep.open();');
  B.run(UNLOCK);
  const back = B.run(`({
    active: __keep.isOpen,
    lineup: __gatheringhall.lineup(),
    mimic: __gatheringhall.petPlace("mimic"),
    friends: __gatheringhall.companions().map(c => c.id)
  })`);
  check('the Keep opens on the saved slot', back.active === true, back);
  check('the three chosen friends are restored', back.lineup.length === 3 &&
    back.lineup.indexOf('dragon') >= 0 && back.lineup.indexOf('doc') >= 0, back.lineup);
  check('the mimic is still travelling', back.mimic === 'travel', back.mimic);
  check('ownership is untouched', back.friends.length === 5, back.friends);
});

scenario('a guest cannot change the host collection', () => {
  const A = fresh(makeStore(), 1);
  A.run('__keep.open();');
  A.run(UNLOCK);
  A.run('__keep.openPanel("gathering");');
  const before = A.run('__summon.lineupFor(1).slice()');
  const made = A.run('__summon.setLineup(["dragon", "doc"], 2)');
  check('player 2 has no four-slot book here', Array.isArray(made) && made.length === 0, made);
  check('player 1 keeps its own lineup',
    JSON.stringify(A.run('__summon.lineupFor(1)')) === JSON.stringify(before), A.run('__summon.lineupFor(1)'));
  check('a guest still sees only its own owned book', A.run('__summon.owned("dragon") === true'));
});

if (failures) {
  console.log('\n' + failures + ' FAILED');
  process.exit(1);
}
console.log('\nALL GATHERING HALL CHECKS PASSED');
