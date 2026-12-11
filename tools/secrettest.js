// HIDDEN ROOMS, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser store and drives the whole
// sequence: the crack, the entry point, the room, the exit, the return, the
// second visit, a second room, a save and reload, and the campaign transition
// that must not fire.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'concert.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js', 'keep.js',
  'fish.js', 'wasteland.js'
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
// a hidden room can roll into the concert hall, which is still a room
const ROOM_NAMES = ['The Hidden Room', 'The Last Show on Earth'];

// ---------------------------------------------------------------- the crack
scenario('the crack is a 45% roll of its own', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the chance is 45 in 100', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));
  A.run('var R = Math.random; Math.random = () => 0.9; loadLevel(2, true); Math.random = R;');
  check('a roll of 0.9 hides nothing', A.run('__secret.doors.length') === 0, A.run('__secret.doors'));
  A.run('var R2 = Math.random; Math.random = () => 0.2; delete GAME.run.secretMap; delete GAME.run.secretRolled; loadLevel(2, true); Math.random = R2;');
  check('a roll of 0.2 hides a crack', A.run('__secret.doors.length') >= 1, A.run('__secret.doors'));
});

// ---------------------------------------------------------------- entry and exit
scenario('the entry point is kept and the way out goes back to it', () => {
  const A = page(STORE);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; GAME.cam.x = 380; GAME.player.hp = 55; __tick(1/60); __secret.addDoor(712);');
  const where = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x, cam: Math.round(GAME.cam.x) })');
  A.run('just.KeyE = true; __tick(1/60);');
  check('the crack opens the room', A.run('__secret.active') === true);
  check('the entry point is written down', JSON.stringify(A.run('__secret.back')) !== 'null');
  const b = A.run('__secret.back');
  check('the same level is remembered', b.level === where.level && b.index === where.index, [b, where]);
  check('the exact spot is remembered', Math.abs(b.x - where.x) < 1 && Math.abs(b.y - (A.run('GAME.level.groundY - 40'))) < 400, b);
  check('the camera is remembered', Math.abs(b.cam - where.cam) < 2, [b.cam, where.cam]);

  const room = A.run('({ name: GAME.level.def.name, gate: GAME.level.gate.x, open: GAME.level.gateOpen, index: GAME.levelIndex })');
  check('a room is not a campaign level', ROOM_NAMES.indexOf(room.name) >= 0, room.name);
  check('a room has no campaign gate', room.gate < 0 && room.open === false, room);
  check('the level counter stays put', room.index === where.index, room.index);

  // the old bug: the gate walk and the transition itself
  check('the transition refuses while the room is open', A.run('nextLevel(GAME)') === false);
  check('the room is still open', A.run('__secret.active') === true && ROOM_NAMES.indexOf(A.run('GAME.level.def.name')) >= 0, A.run('GAME.level.def.name'));

  // the way out
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  const after = A.run('({ active: __secret.active, level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), cam: Math.round(GAME.cam.x), mode: GAME.mode })');
  check('E at the door leaves', after.active === false, after);
  check('the same level is back', after.level === where.level && after.index === where.index, [after, where]);
  check('the knight stands where he stood', Math.abs(after.x - where.x) < 2, [where.x, after.x]);
  check('the camera is back where it was', Math.abs(after.cam - b.cam) < 2, [b.cam, after.cam]);
  check('the game is playing again', after.mode === 'play', after.mode);
});

// ---------------------------------------------------------------- the room keeps its rewards
scenario('a room pays once, however often it is visited', () => {
  const A = page(STORE);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __secret.addDoor(712);');
  // a merchant, so the sale can be tested too
  A.run('var R = Math.random; Math.random = () => 0.3; just.KeyE = true; __tick(1/60); Math.random = R;');
  check('the merchant is in the room', A.run('__secret.npc') && A.run('__secret.npc.role') === 'shop', A.run('__secret.npc'));
  const inv0 = A.run('GAME.run.inventory.length');
  const gold0 = A.run('GAME.run.gold = 5000; GAME.run.gold');
  A.run('GAME.player.x = 560 - 6; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the chest gives an item', A.run('GAME.run.inventory.length') === inv0 + 1, [inv0, A.run('GAME.run.inventory.length')]);
  check('the chest is marked open', A.run('__secret.chest.opened') === true);
  A.run('GAME.player.x = 300; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the merchant sells one thing', A.run('__secret.npc.sold') === true);
  const inv1 = A.run('GAME.run.inventory.length');
  const gold1 = A.run('GAME.run.gold');
  check('the sale took gold', gold1 < gold0, [gold0, gold1]);

  // out and back in
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('out of the room', A.run('__secret.active') === false);
  A.run('GAME.player.x = 712; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the same room opens again', A.run('__secret.active') === true);
  check('the chest is still open', A.run('__secret.chest.opened') === true);
  check('the merchant is still sold out', A.run('__secret.npc.sold') === true);
  A.run('GAME.player.x = 560 - 6; just.KeyE = true; __tick(1/60);');
  check('no second item from the chest', A.run('GAME.run.inventory.length') === inv1, [inv1, A.run('GAME.run.inventory.length')]);
  A.run('GAME.player.x = 300; just.KeyE = true; __tick(1/60);');
  check('no second sale', A.run('GAME.run.inventory.length') === inv1);
  check('the gold did not move again', A.run('GAME.run.gold') === gold1, [gold1, A.run('GAME.run.gold')]);
});

// ---------------------------------------------------------------- more than one room
scenario('two rooms in one level, and the level goes on', () => {
  const A = page(STORE);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(4, true); GAME.mode = "play"; GAME.player.x = 500; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const n0 = A.run('__secret.doors.length');
  A.run('__secret.addDoor(512); __secret.addDoor(1400);');
  check('two more doors on the level', A.run('__secret.doors.length') === n0 + 2, A.run('__secret.doors'));
  const total = n0 + 2;
  const idx = A.run('GAME.levelIndex');
  A.run('GAME.player.x = 512; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the first room opens', A.run('__secret.active') === true);
  const firstNpc = A.run('__secret.npc && __secret.npc.id');
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 1400; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the second room opens', A.run('__secret.active') === true);
  // a room may roll into the concert hall instead of the plain hidden room
  const roomName = A.run('GAME.level.def.name');
  check('the second room is its own room', roomName === 'The Hidden Room' || roomName === 'The Last Show on Earth', roomName);
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('both doors are still there', A.run('__secret.doors.length') === total, A.run('__secret.doors'));
  check('the level is still the level', A.run('GAME.levelIndex') === idx && A.run('GAME.level.def.name') === A.run('LEVELS[4].name'));
  check('both rooms were made and kept', A.run('GAME.run.secretMap[4].filter(d => d.room && d.room.made).length') === 2, A.run('GAME.run.secretMap[4] && GAME.run.secretMap[4].filter(d => d.room && d.room.made).length'));

  // the rest of the level still runs: the boss appears and the gate works
  A.run('GAME.player.x = GAME.level.arenaStart + 90; GAME.player.y = GAME.level.groundY - 40; for (let i = 0; i < 6; i++) __tick(1/60);');
  check('the boss still comes', !!A.run('GAME.boss'), A.run('GAME.boss && GAME.boss.name'));
  A.run('damageBoss(GAME, GAME.boss, 99999, 0, false); __tick(1/60);');
  check('the boss still falls', A.run('GAME.bossDefeated') === true);
  check('the campaign gate still opens', A.run('GAME.level.gateOpen') === true);
  const before = A.run('GAME.levelIndex');
  A.run('GAME.player.x = GAME.level.gate.x; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the gate still moves the campaign on', A.run('GAME.levelIndex') === before + 1, [before, A.run('GAME.levelIndex')]);
});

// ---------------------------------------------------------------- save and reload
scenario('a save keeps the doors and the spent rooms', () => {
  const store = makeStore();
  const A = page(store);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __secret.addDoor(712);');
  A.run('just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 560 - 6; just.KeyE = true; __tick(1/60);');
  const inv = A.run('GAME.run.inventory.length');
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  const doors = A.run('JSON.stringify(GAME.run.secretMap[3] && GAME.run.secretMap[3].map(d => ({ x: d.x, opened: d.room && d.room.chest && d.room.chest.opened })))');
  check('the doors live in the run', doors && doors !== 'null', doors);

  // the same run, the same level loaded again (what a reload does)
  A.run('loadLevel(3, true); GAME.mode = "play";');
  const again = A.run('JSON.stringify(GAME.run.secretMap[3] && GAME.run.secretMap[3].map(d => ({ x: d.x, opened: d.room && d.room.chest && d.room.chest.opened })))');
  check('the doors come back in the same spots', again === doors, [doors, again]);
  check('the chest comes back open', A.run('GAME.level.secretDoors.some(d => d.room && d.room.chest && d.room.chest.opened)') === true);
  check('the level has its doors again', A.run('__secret.doors.length') >= 1, A.run('__secret.doors'));

  // a real save, then a new page on the same store and the saved run
  const doorX = A.run('GAME.level.secretDoors.filter(d => d.room && d.room.made)[0].x');
  A.run('__save.saveSlot(1);');
  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run still has the doors', B.run('__secret.doors.length') >= 1, B.run('__secret.doors'));
  B.run('GAME.player.x = ' + doorX + '; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the room opens from the save', B.run('__secret.active') === true);
  check('and the chest is still open', B.run('__secret.chest.opened') === true);
  B.run('GAME.player.x = 560 - 6; just.KeyE = true; __tick(1/60);');
  check('no free item from an old save', B.run('GAME.run.inventory.length') === inv, [inv, B.run('GAME.run.inventory.length')]);
});

// ---------------------------------------------------------------- death and the traps
scenario('nobody gets stuck in a room', () => {
  const A = page(STORE);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __secret.addDoor(712);');
  A.run('just.KeyE = true; __tick(1/60);');
  check('in the room', A.run('__secret.active') === true);
  // the exit is reachable from anywhere in the room
  const reach = A.run('(function(){ var p = GAME.player; p.x = 700; for (var i = 0; i < 300; i++) { keys.KeyA = true; __tick(1/60); } keys.KeyA = false; just.KeyE = true; __tick(1/60); return { x: Math.round(p.x), left: __secret.active }; })()');
  check('the knight can always walk to the door', reach.left === false, reach);

  // dying in the room is a normal death, back on the campaign
  const B = page(STORE);
  B.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __secret.addDoor(712);');
  B.run('just.KeyE = true; __tick(1/60); GAME.player.iframes = 0; GAME.player.hp = 1; damagePlayer(GAME, 999, 0); __tick(1/60);');
  check('death leaves the room', B.run('__secret.active') === false);
  check('death stays on the same level', B.run('GAME.levelIndex') === 2, B.run('GAME.levelIndex'));
});

// ---------------------------------------------------------------- the other systems
scenario('the rest of the game is untouched', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__west.chance') === 0.03 && A.run('__wasteland.chance') === 0.01);
  check('the keep still opens', A.run('(function(){ __keep.open(); var m = GAME.mode; __keep.close(); return m === "keep"; })()') === true);
  check('a normal level has no room by default', A.run('(function(){ __secret.disabled = true; loadLevel(1, true); var n = __secret.doors.length; __secret.disabled = false; return n === 0; })()') === true);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL HIDDEN ROOM CHECKS PASSED'));
process.exit(failures ? 1 : 0);
