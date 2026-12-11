// THE UNDERGROUND AQUARIUM, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the room, the
// tanks, the fish, the dialogue, the recruitment, the companion, the blessing,
// the health and the defeat, the journal, the way out, the save and the pad.
// Run: node tools/aquariumtest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js',
  'sea.js', 'gameboy.js',
  'concert.js', 'secret.js', 'poker.js', 'devroom.js', 'aquarium.js',
  'companionhp.js', 'summon.js', 'journal.js', 'bride.js', 'hazards.js',
  'pausemenu.js', 'keep.js',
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
  sandbox.document = {
    getElementById: () => canvasStub, addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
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

const STORE = makeStore();
const OPEN = 'startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);'
  + '__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';

// walk to the fish and open the first page
const TO_FISH = 'GAME.player.x = __aquarium.fish.x - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2); just.KeyE = true; __tick(1/60);';

// ---------------------------------------------------------------- the roll
scenario('the room is one in a hundred', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is one in a hundred', A.run('__aquarium.chance') === 0.01, A.run('__aquarium.chance'));
  A.run('var R = Math.random; Math.random = () => 0.005; var yes = __aquarium.roll(); Math.random = () => 0.5; var no = __aquarium.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the aquarium', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
});

scenario('the room takes the door and nothing else', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('the room opens', A.run('__secret.active') === true && A.run('__aquarium.active') === true, A.run('__secret.active'));
  check('the room is the aquarium', A.run('GAME.level.def.name') === 'The Underground Aquarium', A.run('GAME.level.def.name'));
  check('the hall is long enough for three sections', A.run('GAME.level.width') >= 1600, A.run('GAME.level.width'));
  check('no merchant and no chest', A.run('__secret.npc') === null && A.run('__secret.chest') === null, A.run('__secret.npc'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.aqua).length') === 1);
  check('the discovery is in the journal', A.run('__journal.has("aquarium")') === true);
  check('the companion is not unlocked yet', A.run('__aquarium.owned') === false && A.run('__journal.has("finnegan")') === false);

  const B = page(makeStore());
  B.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('an ordinary door stays an ordinary room', B.run('__secret.active') === true && B.run('__aquarium.active') === false, B.run('__secret.active'));
  check('the ordinary room keeps its stranger', B.run('__secret.npc') !== null, B.run('__secret.npc'));
});

// ---------------------------------------------------------------- the hall
scenario('the tanks and the plaques', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('four tanks have a plaque', A.run('__aquarium.plaques.length') === 4, A.run('__aquarium.plaques'));
  check('every tank names its fish', A.run('__aquarium.plaques.filter(t => /^TANK/.test(t) && t.length > 12).length') === 4, A.run('__aquarium.plaques'));
  A.run('GAME.player.x = 331 - 8; __t(2);');
  check('the prompt offers the plaque', /PLAQUE/.test(A.run('__aquarium.promptText')), A.run('__aquarium.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the plaque opens', A.run('GAME.mode') === 'aquarium' && A.run('__aquarium.panel') !== null, A.run('__aquarium.panel'));
  check('the plaque is about a fish', /FISH/.test(A.run('__aquarium.panel.title')), A.run('__aquarium.panel.title'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('the plaque closes', A.run('GAME.mode') === 'play' && A.run('__aquarium.panel') === null, A.run('GAME.mode'));
  check('the room counts it as read', A.run('__aquarium.room.plaques') === 1, A.run('__aquarium.room'));
  // the fish swim in their tanks
  const f0 = A.run('JSON.stringify(__aquarium.fish)');
  A.run('__t(60);');
  check('the free fish moves', A.run('JSON.stringify(__aquarium.fish)') !== f0);
});

// ---------------------------------------------------------------- the fish
scenario('the strange fish talks', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(TO_FISH);
  check('E meets the fish', A.run('GAME.mode') === 'aquarium' && A.run('__aquarium.panel') !== null, A.run('GAME.mode'));
  check('the fish is met', A.run('__aquarium.fish.met') === true && A.run('__aquarium.room.met') === true);
  check('the first line is the knight', /strange little bastard/.test(A.run('__aquarium.panel.pages[0]')), A.run('__aquarium.panel.pages[0]'));
  check('there are five lines', A.run('__aquarium.panel.pages.length') === 5, A.run('__aquarium.panel.pages.length'));
  A.run('__t(20); just.Enter = true; __tick(1/60);');
  check('Enter turns the page', A.run('__aquarium.panel.page') === 1, A.run('__aquarium.panel.page'));
  A.run('just.Enter = true; __tick(1/60);');
  check('a quick second press is ignored', A.run('__aquarium.panel.page') === 1, A.run('__aquarium.panel.page'));
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the last page closes the talk', A.run('__aquarium.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  // he follows the knight around the hall
  const before = A.run('__aquarium.fish.x');
  A.run('GAME.player.x = 700; __t(80);');
  check('the fish follows the knight', Math.abs(A.run('__aquarium.fish.x') - 708) < 200, [before, A.run('__aquarium.fish.x')]);
  check('the fish has rare lines', A.run('__aquarium.quips.length') === 5 && A.run('__aquarium.quips').indexOf('THE DOORS ARE MANY.') >= 0, A.run('__aquarium.quips'));
});

scenario('the knight can take the fish along, or not', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(TO_FISH);
  // the first talk runs its five pages, then the question can be asked
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the first talk closes', A.run('__aquarium.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('GAME.player.x = __aquarium.fish.x - 8; __t(2);');
  check('the prompt offers to ask him', /COME ALONG/.test(A.run('__aquarium.promptText')), A.run('__aquarium.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the question opens', A.run('__aquarium.panel.choice') === true, A.run('__aquarium.panel'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('Esc leaves him in the pool', A.run('__aquarium.owned') === false && A.run('GAME.run.finnegan') !== true, A.run('__aquarium.owned'));
  check('he can be asked again', /COME ALONG/.test(A.run('__aquarium.promptText')), A.run('__aquarium.promptText'));
  // ask again and accept
  A.run('just.KeyE = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the last page takes him along', A.run('__aquarium.owned') === true && A.run('GAME.run.finnegan') === true, A.run('__aquarium'));
  check('the room remembers', A.run('__aquarium.room.took') === true);
  check('the journal has him as a companion', A.run('__journal.has("finnegan")') === true);
  check('the journal keeps the discovery', A.run('__journal.has("aquarium")') === true);
  check('the knight is back in play', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('the fish still swims with him in the hall', A.run('__aquarium.fish.met') === true);
});

// ---------------------------------------------------------------- the companion
scenario('Finnegan leaves with the knight', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __t(12); GAME.cam.x = 60;');
  const before = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold })');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('__aquarium.unlock();');
  A.run('GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  const after = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold })');
  check('the knight is back where he stepped in', after === before, [JSON.parse(before), JSON.parse(after)]);
  check('the level did not advance', JSON.parse(after).index === JSON.parse(before).index);
  check('the room is closed', A.run('__secret.active') === false && A.run('__aquarium.active') === false);
  check('the fish was called out', A.run('GAME.run.pal') === 'finnegan', A.run('GAME.run.pal'));
  check('the friend has a body', A.run('__aquarium.ally') !== null);
  check('he has his own health bar', A.run('__companion.info("finnegan")') !== null || A.run('__companion.list().some(e => e.id === "finnegan")') === true);
  check('the summon panel lists him', A.run('__summon.rosterFor(1).some(r => r.id === "finnegan")') === true, A.run('__summon.list'));
  // he follows the knight (on solid ground of the level he came from)
  A.run('var gs = GAME.level.grounds.filter(s => s.w > 320)[0]; window.__gx = gs.x + 60; GAME.player.x = __gx; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(40);');
  check('the fish keeps up', Math.abs(A.run('__aquarium.ally.x') - A.run('__gx')) < 120, A.run('__aquarium.ally'));
  A.run('window.__gx2 = __gx + 240; GAME.player.x = __gx2; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(80);');
  check('the fish is not left behind', Math.abs(A.run('__aquarium.ally.x') - A.run('__gx2')) < 160, A.run('__aquarium.ally'));
  // and he can be sent home and called again
  A.run('__summon.summon("finnegan", 1);');
  check('the summon sends him home', A.run('__aquarium.ally') === null, A.run('__aquarium.ally'));
  A.run('__summon.summon("finnegan", 1);');
  check('the summon calls him back', A.run('__aquarium.ally') !== null && A.run('GAME.run.pal') === 'finnegan');
});

scenario('the blessing mends, slowly', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run('__aquarium.unlock(); GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60); __t(10);');
  check('the fish is out', A.run('__aquarium.ally') !== null);
  A.run('GAME.enemies = []; GAME.projectiles = []; GAME.level.hz = null; GAME.player.vy = 0;');
  A.run('GAME.player.hp = GAME.player.maxHp; GAME.player.iframes = 0;');
  const full = A.run('GAME.player.hp');
  A.run('__aquarium.healAt(0); __t(3);');
  check('a whole knight is not healed', A.run('GAME.player.hp') === full, A.run('GAME.player.hp'));
  check('the blessing waits while he is whole', A.run('__aquarium.blessing') > 1, A.run('__aquarium.blessing'));
  A.run('GAME.player.hp = 40; __aquarium.healAt(0); __t(3);');
  const hp = A.run('GAME.player.hp');
  check('the blessing mends the knight', hp > 40, [40, hp]);
  check('the mend is modest', hp - 40 <= A.run('GAME.player.maxHp') * 0.09, [40, hp, A.run('GAME.player.maxHp')]);
  check('the blessing goes on a cooldown', A.run('__aquarium.blessing') > 12, A.run('__aquarium.blessing'));
  A.run('GAME.player.hp = 40; __t(120);');
  check('no second mend inside the cooldown', A.run('GAME.player.hp') <= 41, A.run('GAME.player.hp'));
});

scenario('the fish can go down, and stays down for the run', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run('__aquarium.unlock(); GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60); __t(10);');
  A.run('__companion.list();');
  check('his health is recorded', A.run('__companion.maxHp("finnegan")') === 120, A.run('__companion.maxHp("finnegan")'));
  A.run('__companion.hurt("finnegan", 999);');
  check('the fish goes down', A.run('__companion.down("finnegan")') === true, A.run('__companion.info("finnegan")'));
  A.run('__t(90);');
  check('his body is gone', A.run('__aquarium.ally') === null, A.run('__aquarium.ally'));
  A.run('window.__try = __summon.summon("finnegan", 1);');
  check('a down fish cannot be called this run', A.run('__try') === false && A.run('GAME.run.pal') !== 'finnegan', A.run('GAME.run.pal'));
  check('he is still in the collection', A.run('__aquarium.owned') === true);
  // a new run brings him back
  A.run('startNewGame();');
  check('a new run has him ready again', A.run('__aquarium.owned') === true && A.run('__companion.down("finnegan")') === false);
});

// ---------------------------------------------------------------- the pad
scenario('the room answers the controller', () => {
  const A = page(makeStore());
  A.run(`
    window.__fake = { connected: true, id: 'Xbox Controller', index: 0, mapping: 'standard',
      axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
    __pads.push(__fake);
  `);
  const pad = A.sandbox.__fake;
  const p = i => { pad.buttons[i].pressed = true; pad.buttons[i].value = 1; };
  const r = i => { pad.buttons[i].pressed = false; pad.buttons[i].value = 0; };
  const tick = n => { for (let i = 0; i < n; i++) A.run('__tick(1/60);'); };
  const tap = (i, warm = 10) => { tick(2); p(i); tick(1); r(i); tick(warm); };

  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);
  tap(4);
  check('LB opens the hidden room', A.run('__secret.active') === true, A.run('__secret.active'));
  A.run('GAME.player.x = __aquarium.fish.x - 8; GAME.player.y = GAME.level.groundY - GAME.player.h;');
  tick(2);
  tap(4);
  check('LB talks to the fish', A.run('__aquarium.panel') !== null, A.run('__aquarium.panel'));
  tick(20);
  tap(0);
  check('A turns the page', A.run('__aquarium.panel.page') === 1, A.run('__aquarium.panel.page'));
  tick(20);
  tap(1);
  check('B closes the talk', A.run('__aquarium.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('GAME.player.x = 40;');
  tick(2);
  tap(4);
  check('LB walks out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- save and load
scenario('a saved game keeps the fish', () => {
  const store = makeStore();
  const A = page(store);
  A.run(OPEN);
  A.run('__aquarium.unlock(); GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60); __t(10);');
  const gold = A.run('GAME.run.gold');
  A.run('__save.saveSlot(1);');

  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps its gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  check('the load keeps the fish in the pack', B.run('GAME.run.finnegan') === true);
  check('the load keeps him unlocked', B.run('__aquarium.owned') === true);
  check('the load keeps the discovery', B.run('__journal.has("aquarium")') === true);
  check('the load keeps the companion page', B.run('__journal.has("finnegan")') === true);
  B.run('__t(10);');
  check('the fish is out after the load', B.run('__aquarium.ally') !== null, B.run('GAME.run.pal'));
  check('the summon panel still lists him', B.run('__summon.rosterFor(1).some(r => r.id === "finnegan")') === true);
});

// ---------------------------------------------------------------- stability
scenario('the hall draws and runs without errors', () => {
  const A = page(makeStore());
  A.run(OPEN);
  let ok = true;
  try {
    A.run('for (let i = 0; i < 300; i++) { if (i === 40) GAME.player.x = 900; if (i === 120) GAME.player.x = 1500; if (i === 200) GAME.player.x = 300; __tick(1/60); render(); }');
  } catch (e) {
    ok = false;
    check('300 frames with water and fish', false, e.message);
  }
  if (ok) check('300 frames with water and fish', true);
  A.run('__aquarium.unlock(); GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60); for (let i = 0; i < 200; i++) { __tick(1/60); render(); }');
  check('the companion draws outside the room', A.run('__aquarium.ally') !== null && A.run('GAME.mode') === 'play');
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__secret.chance') === 0.45);
  check('the other rooms keep their odds', A.run('__poker.chance') === 0.01 && A.run('__devroom.chance') === 0.001);
  check('the four friends are still there', A.run('__summon.order.slice(0, 4).join(",")') === 'dragon,beatrix,doc,chief', A.run('__summon.order'));
  check('the diplomatic fish is untouched', A.run('__fish.chance') === 0.001);
  check('a fresh run has no aquarium discovery', A.run('__journal.has("aquarium")') === false);
  check('a fresh run has no Finnegan', A.run('__journal.has("finnegan")') === false && A.run('__aquarium.owned') === false);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL UNDERGROUND AQUARIUM CHECKS PASSED'));
process.exit(failures ? 1 : 0);
