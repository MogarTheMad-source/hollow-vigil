// THE SKELETON POKER GAME, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the whole event:
// the hand evaluator, the 1% roll, the ordinary rooms beside it, the table,
// discards, winning, losing, the one payout, leaving midway, the door back to
// the exact spot, the journal, the pad and a save.
// Run: node tools/pokertest.js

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
  'concert.js', 'secret.js', 'poker.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js',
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
  // __t(n) is n frames of 1/60: __tick itself takes the delta, not a count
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

// card ids: 0..51, suit first, then rank 2..14
const card = (rank, suit) => suit * 13 + (rank - 2);
const hand = arr => arr.map(([r, s]) => card(r, s));

// ---------------------------------------------------------------- the evaluator
scenario('every poker hand is ranked correctly', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  const ev = ids => A.run('__poker.eval(' + JSON.stringify(ids) + ')');

  const royal = ev(hand([[14, 3], [13, 3], [12, 3], [11, 3], [10, 3]]));
  check('royal flush', royal.cat === 8 && royal.royal === true && /ROYAL/.test(royal.name), royal);
  const sf = ev(hand([[9, 1], [8, 1], [7, 1], [6, 1], [5, 1]]));
  check('straight flush', sf.cat === 8 && sf.royal === false, sf);
  const quads = ev(hand([[7, 0], [7, 1], [7, 2], [7, 3], [2, 0]]));
  check('four of a kind', quads.cat === 7, quads);
  const house = ev(hand([[5, 0], [5, 1], [5, 2], [9, 0], [9, 1]]));
  check('full house', house.cat === 6, house);
  const flush = ev(hand([[14, 0], [11, 0], [8, 0], [5, 0], [2, 0]]));
  check('flush', flush.cat === 5, flush);
  const straight = ev(hand([[9, 0], [8, 1], [7, 2], [6, 3], [5, 0]]));
  check('straight', straight.cat === 4, straight);
  const wheel = ev(hand([[14, 0], [2, 1], [3, 2], [4, 3], [5, 0]]));
  check('the wheel A-2-3-4-5 is a straight', wheel.cat === 4 && wheel.tie[0] === 5, wheel);
  const trips = ev(hand([[8, 0], [8, 1], [8, 2], [13, 0], [3, 1]]));
  check('three of a kind', trips.cat === 3, trips);
  const two = ev(hand([[12, 0], [12, 1], [6, 0], [6, 1], [2, 2]]));
  check('two pair', two.cat === 2, two);
  const pair = ev(hand([[11, 0], [11, 1], [9, 0], [4, 1], [2, 2]]));
  check('one pair', pair.cat === 1, pair);
  const high = ev(hand([[14, 0], [13, 1], [9, 2], [5, 3], [3, 0]]));
  check('high card', high.cat === 0, high);

  // the comparisons
  const bt = (a, b) => A.run('__poker.better(' + JSON.stringify(a) + ',' + JSON.stringify(b) + ')');
  check('a full house beats a flush', bt(house, flush) === true);
  check('a flush beats a straight', bt(flush, straight) === true);
  check('four of a kind beats a full house', bt(quads, house) === true);
  check('a straight flush beats four of a kind', bt(sf, quads) === true);
  check('a royal flush beats a straight flush', bt(royal, sf) === true);
  check('the same hand is not better', bt(flush, flush) === false);
  const pairK = ev(hand([[13, 0], [13, 1], [9, 0], [4, 1], [2, 2]]));
  check('a higher pair wins', bt(pairK, pair) === true && bt(pair, pairK) === false);
  const kicker = ev(hand([[11, 2], [11, 3], [14, 0], [4, 1], [2, 2]]));
  check('the kicker breaks a pair', bt(kicker, pair) === true);
  const high2 = ev(hand([[14, 1], [13, 2], [9, 3], [6, 0], [3, 1]]));
  check('the second card breaks high card', bt(high2, high) === true, [high2, high]);
});

// ---------------------------------------------------------------- the roll
scenario('one room in a hundred, and the ordinary rooms do not change', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  check('the chance is one in a hundred', A.run('__poker.chance') === 0.01, A.run('__poker.chance'));

  A.run('var R = Math.random; Math.random = () => 0.005; var yes = __poker.roll(); Math.random = () => 0.5; var no = __poker.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the poker game', A.run('__r[0]') === true);
  check('a higher roll does not', A.run('__r[1]') === false);

  // a made room, the concert disabled so the roll under it can be seen
  A.run('__concert.roll = () => false; var R2 = Math.random; Math.random = () => 0.004; __secret.addDoor(712); just.KeyE = true; __tick(1/60); Math.random = R2;');
  check('the room is a poker room', A.run('__poker.room !== null') === true && A.run('__secret.active') === true, A.run('__poker.room'));
  check('a poker room has no merchant and no chest', A.run('__secret.npc') === null && A.run('__secret.chest') === null, A.run('__secret.npc'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.poker).length') === 1, A.run('GAME.run.secretMap[3]'));

  // one roll per door: the room never changes its mind
  A.run('var R4 = Math.random; Math.random = () => 0.5; for (var i = 0; i < 10; i++) __tick(1/60); Math.random = R4;');
  check('a made poker room stays a poker room', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.poker).length') === 1);

  // the same roll above the line leaves a room a normal one
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('the room closes', A.run('__secret.active') === false);
  A.run('var R3 = Math.random; Math.random = () => 0.5; __secret.addDoor(1400); GAME.player.x = 1400; __tick(1/60); just.KeyE = true; __tick(1/60); Math.random = R3;');
  check('an ordinary door still opens an ordinary room', A.run('__secret.active') === true && A.run('__poker.room === null') === true, A.run('__secret.active'));
  check('the ordinary room keeps its keeper', A.run('__secret.npc') !== null, A.run('__secret.npc'));
});

// ---------------------------------------------------------------- a won hand
scenario('a real hand of poker, and the jackpot once', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(4, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; GAME.cam.x = 380; __tick(1/60);');
  const before = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), cam: Math.round(GAME.cam.x), gold: GAME.run.gold })');

  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712);');
  A.run('just.KeyE = true; __tick(1/60);');
  check('the poker room opens', A.run('__secret.active') === true && A.run('__poker.room !== null') === true, A.run('__secret.active'));
  check('it is still a hidden room', A.run('GAME.level.def.name') === 'The Hidden Room');
  check('the level counter does not move', A.run('GAME.levelIndex') === before.index);
  check('the discovery is written in the journal', A.run('__journal.has("poker")') === true);

  // the dealer: the table opens from the middle of the room
  A.run('GAME.player.x = 424 - 8; __tick(1/60);');
  check('the table asks to be sat at', /SIT|TABLE/i.test(A.run('__poker.prompt(GAME)') || ''), A.run('__poker.prompt(GAME)'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E sits the knight down', A.run('GAME.mode') === 'poker', A.run('GAME.mode'));
  check('the dealer begins with the rules', A.run('__poker.stage') === 'intro', A.run('__poker.stage'));
  check('the pot is a jackpot', A.run('__poker.pot') >= 900, A.run('__poker.pot'));

  // no repeat input can skip the deal: the table is locked for a moment
  A.run('__t(3); just.KeyE = true; __tick(1/60);');
  check('a quick second press is ignored', A.run('__poker.stage') === 'intro', A.run('({ stage: __poker.stage, lock: __poker.lock })'));

  A.run('__t(30); just.KeyE = true; __tick(1/60);');
  check('E deals five cards', A.run('__poker.stage') === 'discard' && A.run('__poker.hand.length') === 5, A.run('__poker.hand'));

  // a real discard: mark the first card, walk to the draw slot, confirm
  A.run('__t(20); just.KeyE = true; __tick(1/60);');
  check('a card can be marked', A.run('__poker.discardCount') === 1, A.run('__poker.discardCount'));
  for (let i = 0; i < 5; i++) A.run('just.ArrowRight = true; __tick(1/60);');
  check('the cursor walks to the draw slot', A.run('__poker.cursor') === 5, A.run('__poker.cursor'));
  A.run('var R = Math.random; Math.random = () => 0.3; __t(30); just.KeyE = true; __tick(1/60); Math.random = R;');
  check('the draw reveals the hands', A.run('__poker.stage') === 'reveal', A.run('__poker.stage'));
  check('every card is shown', A.run('__poker.shown') === true, A.run('__poker.shown'));
  A.run('__t(80);');
  check('the result stays until it is read', A.run('__poker.stage') === 'result' || A.run('__poker.stage') === 'reveal', A.run('__poker.stage'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E stands the knight up', A.run('GAME.mode') === 'play', A.run('GAME.mode'));

  // now the guaranteed win, on a fresh table at the same room
  // (the room allows one hand only, so this page starts a new room)
  const B = page(STORE);
  B.run('startNewGame(); loadLevel(4, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  B.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60); __t(30);');
  B.run('__poker.setHand(' + JSON.stringify(hand([[14, 3], [13, 3], [12, 3], [11, 3], [10, 3]])) + ');');
  B.run('__poker.setSkeleton("dealer",' + JSON.stringify(hand([[14, 0], [9, 0], [7, 1], [5, 2], [3, 3]])) + ');');
  B.run('__poker.setSkeleton("accuser",' + JSON.stringify(hand([[13, 0], [8, 1], [6, 2], [4, 3], [2, 0]])) + ');');
  B.run('__poker.setSkeleton("quiet",' + JSON.stringify(hand([[12, 1], [10, 2], [7, 3], [6, 0], [2, 1]])) + ');');
  B.run('__poker.setSkeleton("gambler",' + JSON.stringify(hand([[11, 2], [9, 2], [8, 0], [5, 1], [4, 0]])) + ');');
  const gold0 = B.run('GAME.run.gold');
  const pot = B.run('__poker.pot');
  B.run('__poker.show();');
  const gold1 = B.run('GAME.run.gold');
  B.run('__t(2);');
  check('the knight wins with a royal flush', B.run('__poker.winner') === 'knight', B.run('__poker.winner'));
  check('the gold is paid once', gold1 === gold0 + pot, [gold0, gold1, pot]);
  check('the room remembers the win', B.run('__poker.room.paid') === true && B.run('__poker.room.won') === true, B.run('__poker.room'));
  check('the journal has the discovery', B.run('__journal.has("poker")') === true);

  // no duplicate payout, not from a second press, not from the save
  B.run('__poker.show(); __poker.show(); __t(2);');
  check('showing the result again pays nothing', B.run('GAME.run.gold') === gold1, [gold1, B.run('GAME.run.gold')]);
  B.run('GAME.mode = "play"; __poker.close(); GAME.player.x = 424 - 8; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the table stays closed after the hand', B.run('GAME.mode') === 'play', B.run('GAME.mode'));
  check('and no gold comes out of a closed table', B.run('GAME.run.gold') === gold1, [gold1, B.run('GAME.run.gold')]);

  // the door back, to the exact spot
  B.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  const after = B.run('({ active: __secret.active, level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), cam: Math.round(GAME.cam.x), gold: GAME.run.gold })');
  check('the door returns the knight', after.active === false, after);
  check('to the same level', after.level === before.level && after.index === before.index, [before, after]);
  check('the jackpot is still his', after.gold === gold1, [gold1, after.gold]);
});

// ---------------------------------------------------------------- the return spot
scenario('the door returns the knight to the exact spot', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(5, true); GAME.mode = "play"; GAME.player.x = 900; GAME.player.y = GAME.level.groundY - 40; GAME.cam.x = 640; __tick(1/60);');
  const where = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), cam: Math.round(GAME.cam.x) })');
  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(910); just.KeyE = true; __tick(1/60);');
  check('the room opened', A.run('__secret.active') === true);
  A.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60); __t(30);');
  A.run('__poker.setHand(' + JSON.stringify(hand([[14, 3], [13, 3], [12, 3], [11, 3], [10, 3]])) + '); __poker.show(); __t(90); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  const after = A.run('({ active: __secret.active, level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), cam: Math.round(GAME.cam.x), mode: GAME.mode })');
  check('the level is back', after.level === where.level && after.index === where.index, [where, after]);
  check('the knight stands where he stood', Math.abs(after.x - where.x) < 2, [where.x, after.x]);
  check('the camera is back', Math.abs(after.cam - where.cam) < 2, [where.cam, after.cam]);
  check('the game is playing', after.mode === 'play', after.mode);
  check('the level did not advance', after.index === where.index);
});

// ---------------------------------------------------------------- a lost hand
scenario('a lost hand costs nothing but pride', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run('GAME.run.gold = 500;');
  const items0 = A.run('GAME.run.inventory.length');
  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60); __t(30);');
  A.run('__poker.setHand(' + JSON.stringify(hand([[14, 0], [12, 1], [9, 2], [5, 3], [3, 0]])) + ');');
  A.run('__poker.setSkeleton("gambler",' + JSON.stringify(hand([[13, 1], [11, 1], [10, 1], [8, 1], [6, 1]])) + ');');
  A.run('__poker.show(); __t(2);');
  check('the gambler has the flush', A.run('__poker.winner') === 'gambler', A.run('__poker.winner'));
  check('no gold is paid', A.run('GAME.run.gold') === 500, A.run('GAME.run.gold'));
  check('no gold is taken', A.run('GAME.run.gold') === 500);
  check('no item is taken', A.run('GAME.run.inventory.length') === items0, A.run('GAME.run.inventory'));
  check('the room is spent', A.run('__poker.room.finished') === true && A.run('__poker.room.paid') === false, A.run('__poker.room'));
  check('the loss is still a discovery', A.run('__journal.has("poker")') === true);
  A.run('GAME.mode = "play"; __poker.close(); GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('there is no second hand', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- leaving midway
scenario('the knight can stand up in the middle of a hand', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const gold0 = A.run('GAME.run.gold');
  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60); __t(30); just.KeyE = true; __tick(1/60);');
  check('the cards are out', A.run('__poker.stage') === 'discard', A.run('__poker.stage'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('Escape stands him up', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('the table is frozen away', A.run('__poker.active') === false);
  check('the hand is folded, not paid', A.run('__poker.room.finished') === true && A.run('__poker.room.paid') === false, A.run('__poker.room'));
  check('no gold changed hands', A.run('GAME.run.gold') === gold0, [gold0, A.run('GAME.run.gold')]);
  A.run('GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('he can walk out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- the pad
scenario('the table answers the controller', () => {
  const A = page(STORE);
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
  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);

  // LB opens the room from the crack
  tap(4);
  check('LB opens the hidden room', A.run('__secret.active') === true, A.run('__secret.active'));

  // walk to the table with the stick
  A.run('GAME.player.x = 400;');
  pad.axes[0] = 1; tick(14); pad.axes[0] = 0; tick(4);
  check('the knight is near the table', Math.abs(A.run('GAME.player.x + GAME.player.w / 2') - 424) < 90, A.run('GAME.player.x'));

  // LB is interact
  tap(4);
  check('LB sits the knight down', A.run('GAME.mode') === 'poker', A.run('GAME.mode'));
  check('the rules are on the screen', A.run('__poker.stage') === 'intro', A.run('__poker.stage'));

  // A deals and marks, the D-pad moves, B stands up
  tick(22);
  tap(0);
  check('A deals the cards', A.run('__poker.stage') === 'discard', A.run('__poker.stage'));
  tick(20);
  tap(15);
  check('the D-pad moves the cursor', A.run('__poker.cursor') === 1, A.run('__poker.cursor'));
  tap(0);
  check('A marks a card', A.run('__poker.discardCount') === 1, A.run('__poker.discardCount'));
  tap(1);
  check('B stands the knight up', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- save and load
scenario('a saved game keeps the gold and the spent room', () => {
  const store = makeStore();
  const A = page(store);
  A.run('startNewGame(); loadLevel(6, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run('__concert.roll = () => false; __poker.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60); __t(30);');
  A.run('__poker.setHand(' + JSON.stringify(hand([[14, 3], [13, 3], [12, 3], [11, 3], [10, 3]])) + '); __poker.show(); __t(2);');
  A.run('GAME.mode = "play"; __poker.close();');
  const gold = A.run('GAME.run.gold');
  const doorX = 712;
  A.run('__save.saveSlot(1);');

  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps the gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  B.run('GAME.player.x = ' + doorX + '; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the poker room comes back', B.run('__secret.active') === true && B.run('__poker.room.paid') === true, B.run('__secret.active'));
  B.run('GAME.player.x = 416; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the paid table stays closed', B.run('GAME.mode') === 'play', B.run('GAME.mode'));
  check('no second jackpot from the save', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__west.chance') === 0.03 && A.run('__wasteland.chance') === 0.01);
  check('the crack still opens rooms', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));
  check('a fresh run has no poker discovery yet', A.run('__journal.has("poker")') === false);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL SKELETON POKER CHECKS PASSED'));
process.exit(failures ? 1 : 0);
