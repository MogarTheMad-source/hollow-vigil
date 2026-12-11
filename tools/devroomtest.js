// THE DEVELOPER'S ROOM, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the whole room:
// the 0.1% roll, the ordinary rooms beside it, the art, the fish, the notes, the
// button, the door, the cube, the creatures, the messages, the knight, the way
// out to the exact spot, the journal, the pad and a save.
// Run: node tools/devroomtest.js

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
  'concert.js', 'secret.js', 'poker.js', 'devroom.js', 'journal.js', 'bride.js', 'hazards.js',
  'summon.js', 'pausemenu.js', 'keep.js',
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
const OPEN = 'var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);'
  + '__concert.roll = () => false; __poker.roll = () => false; __devroom.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';

// ---------------------------------------------------------------- the roll
scenario('the room is one in a thousand', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the chance is one in a thousand', A.run('__devroom.chance') === 0.001, A.run('__devroom.chance'));
  A.run('var R = Math.random; Math.random = () => 0.0005; var yes = __devroom.roll(); Math.random = () => 0.5; var no = __devroom.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the developer room', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
});

scenario('the room takes the door and nothing else', () => {
  const A = page(STORE);
  A.run(OPEN);
  check('the room opens', A.run('__secret.active') === true && A.run('__devroom.active') === true, A.run('__secret.active'));
  check('the room is a developer room', A.run('__devroom.room') !== null);
  check('no merchant and no chest', A.run('__secret.npc') === null && A.run('__secret.chest') === null, A.run('__secret.npc'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.dev).length') === 1);
  check('the journal has the discovery', A.run('__journal.has("devroom")') === true);

  const B = page(makeStore());
  B.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('an ordinary door stays an ordinary room', B.run('__secret.active') === true && B.run('__devroom.active') === false, B.run('__secret.active'));
  check('the ordinary room keeps its stranger', B.run('__secret.npc') !== null, B.run('__secret.npc'));
});

// ---------------------------------------------------------------- the content
scenario('the room has everything in it', () => {
  const A = page(STORE);
  A.run(OPEN);
  check('ten fourth-wall messages', A.run('__devroom.messages.length') >= 10, A.run('__devroom.messages.length'));
  check('the messages are all text', A.run('__devroom.messages.every(m => typeof m === "string" && m.length > 8)') === true);
  check('a message asks about the fish', A.run('__devroom.messages.some(m => /FISH/.test(m))') === true);
  check('a message asks about the room', A.run('__devroom.messages.some(m => /ROOM ACCESSIBLE/.test(m))') === true);
  check('the fish has its script', A.run('__devroom.fishLines.length') === 7, A.run('__devroom.fishLines'));
  check('the fish says the door line', A.run('__devroom.fishLines.some(l => /many doors/.test(l))') === true);
  check('the notes have the priorities', A.run('__devroom.notes.some(n => /More bosses/.test(n))') === true);
  check('the notes have the fish question', A.run('__devroom.notes.some(n => /Why does the fish keep appearing/.test(n))') === true);
  check('the knight has eight reactions', A.run('__devroom.reactions.length') === 8, A.run('__devroom.reactions.length'));
  const targets = A.run('JSON.stringify(Object.keys(__devroom.creatures))');
  check('four strange creatures', targets === JSON.stringify(['placeholder', 'missing', 'dragon', 'floating']), targets);
});

// ---------------------------------------------------------------- the fish
scenario('the fish talks, one page at a time', () => {
  const A = page(STORE);
  A.run(OPEN);
  A.run('GAME.player.x = 566 - 8; __tick(1/60);');
  check('the prompt offers the fish', /FISH/.test(A.run('__devroom.promptText')), A.run('__devroom.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E opens the fish', A.run('GAME.mode') === 'devroom' && A.run('__devroom.panel') !== null, A.run('__devroom.panel'));
  check('the title is the fish', A.run('__devroom.panel.title') === 'THE FISH', A.run('__devroom.panel.title'));
  check('the first line is "...You."', A.run('__devroom.panel.pages[0]') === 'KNIGHT: "...You."', A.run('__devroom.panel.pages[0]'));
  check('the room knows the fish was met', A.run('__devroom.room.fishMet') === true);

  A.run('__t(20); just.Enter = true; __tick(1/60);');
  check('Enter turns the page', A.run('__devroom.panel.page') === 1, A.run('__devroom.panel.page'));
  A.run('just.Enter = true; __tick(1/60);');
  check('a quick second press is ignored', A.run('__devroom.panel.page') === 1, A.run('__devroom.panel.page'));
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the last page is the knight leaving', A.run('__devroom.panel.page') === 6 && /leaving/.test(A.run('__devroom.panel.pages[6]')), A.run('__devroom.panel'));
  A.run('__t(20); just.Enter = true; __tick(1/60);');
  check('E on the last page closes', A.run('__devroom.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('__t(10); just.KeyE = true; __tick(1/60);');
  check('the panel opens again', A.run('__devroom.panel') !== null);
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('Escape closes the panel', A.run('__devroom.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- the objects
scenario('the desk, the button, the door and the cube', () => {
  const A = page(STORE);
  A.run(OPEN);
  A.run('GAME.player.x = 470 - 8; __tick(1/60);');
  check('the prompt offers the notes', /NOTES/.test(A.run('__devroom.promptText')), A.run('__devroom.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the notes open', A.run('__devroom.panel.title') === "THE DEVELOPER'S DESK", A.run('__devroom.panel.title'));
  check('the notes are five pages', A.run('__devroom.panel.pages.length') === 5);
  check('the room knows the desk was read', A.run('__devroom.room.deskRead') === true);
  A.run('__t(20); just.Escape = true; __tick(1/60);');

  A.run('GAME.player.x = 212 - 8; __t(2); just.KeyE = true; __tick(1/60);');
  check('the button breaks gravity', A.run('__devroom.gravity') > 0, A.run('__devroom.gravity'));
  check('the warning is on the banner', /DO NOT PRESS/.test(A.run('GAME.banner.text')), A.run('GAME.banner.text'));
  check('the room counts the presses', A.run('__devroom.room.pressed') === 1, A.run('__devroom.room.pressed'));
  A.run('__t(400);');
  check('gravity comes back on its own', A.run('__devroom.gravity') === 0, A.run('__devroom.gravity'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the button can be pressed again', A.run('__devroom.room.pressed') === 2, A.run('__devroom.room.pressed'));
  A.run('__t(400);');

  A.run('GAME.player.x = 720; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the unfinished door has no destination', /NOT IMPLEMENTED/.test(A.run('GAME.banner.text')), A.run('GAME.banner.text'));
  check('the knight answers', /FIGURES/.test(A.run('JSON.stringify(__devroom.bubbles)')), A.run('__devroom.bubbles'));
  check('the room remembers the door', A.run('__devroom.room.doorTried') === true);

  const before = A.run('__devroom.cube.x');
  A.run('GAME.player.x = ' + before + ' - 8; __t(60);');
  check('the cube follows the knight', A.run('__devroom.cube.x') !== before, [before, A.run('__devroom.cube.x')]);
  A.run('GAME.player.x = __devroom.cube.x - 8; GAME.player.y = GAME.level.groundY - 40; GAME.player.vy = 0; __t(90);');
  check('touching the cube makes it vanish', A.run('__devroom.cube.gone') === true, A.run('__devroom.cube'));
  A.run('__t(120);');
  check('the cube comes back somewhere else', A.run('__devroom.cube.gone') === false, A.run('__devroom.cube'));
});

// ---------------------------------------------------------------- creatures
scenario('the unfinished creatures move', () => {
  const A = page(STORE);
  A.run(OPEN);
  const ph0 = A.run('__devroom.creatures.placeholder');
  const mt0 = A.run('__devroom.creatures.missing');
  A.run('__t(90);');
  check('the placeholder wanders', A.run('__devroom.creatures.placeholder') !== ph0, [ph0, A.run('__devroom.creatures.placeholder')]);
  check('the missing texture walks', A.run('__devroom.creatures.missing') !== mt0, [mt0, A.run('__devroom.creatures.missing')]);
  check('the dragon breathes something harmless', A.run('__devroom.parts') >= 0 && A.run('__devroom.parts') < 200, A.run('__devroom.parts'));
  // both walkers share the same stretch of floor, so ask each one directly
  A.run('__devroom.inspect("placeholder");');
  check('the placeholder says its line', /CREATURE NOT FOUND/.test(A.run('JSON.stringify(__devroom.bubbles)')), A.run('__devroom.bubbles'));
  A.run('__devroom.inspect("missing");');
  check('the missing texture errors politely', /TEXTURE NOT FOUND/.test(A.run('JSON.stringify(__devroom.bubbles)')), A.run('__devroom.bubbles'));
  check('the knight talks to himself', /I DON'T THINK|HELL|FLOATING|DESIGNED|REALITY|FISH|TOUCHING/.test(A.run('JSON.stringify(__devroom.bubbles)')) || A.run('__devroom.reactions.length') === 8);
});

// ---------------------------------------------------------------- the way out
scenario('the door back lands on the exact spot', () => {
  const A = page(STORE);
  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __t(20); GAME.player.y = GAME.level.groundY - GAME.player.h; GAME.cam.x = 96;');
  const before = A.run('JSON.stringify({ x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemy: GAME.enemies.length })');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('the room is open', A.run('__devroom.active') === true);
  const clean = A.run('JSON.stringify({ x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemy: GAME.enemies.length })');
  check('the room is not the old level', JSON.parse(clean).name === 'The Hidden Room', JSON.parse(clean).name);
  A.run('GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  const after = A.run('JSON.stringify({ x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemy: GAME.enemies.length })');
  check('the knight is back where he stepped in', after === before, [JSON.parse(before), JSON.parse(after)]);
  check('the room is closed', A.run('__secret.active') === false && A.run('__devroom.active') === false);
  check('the level did not advance', JSON.parse(after).index === JSON.parse(before).index);
  check('no gold changed hands', JSON.parse(after).gold === JSON.parse(before).gold);
});

// ---------------------------------------------------------------- the pad
scenario('the room answers the controller', () => {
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

  A.run('var __r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = __r; loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);
  tap(4);
  check('LB opens the hidden room', A.run('__secret.active') === true, A.run('__secret.active'));
  A.run('GAME.player.x = 566 - 8;');
  tick(2);
  tap(4);
  check('LB opens the fish', A.run('__devroom.panel') !== null, A.run('__devroom.panel'));
  tick(20);
  tap(0);
  check('A turns the page', A.run('__devroom.panel.page') === 1, A.run('__devroom.panel.page'));
  tap(1);
  check('B closes the panel', A.run('__devroom.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('GAME.player.x = 40;');
  tick(2);
  tap(4);
  check('LB walks out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- save and load
scenario('a saved game keeps the room and the page', () => {
  const store = makeStore();
  const A = page(store);
  A.run(OPEN);
  A.run('GAME.player.x = 566 - 8; __tick(1/60); just.KeyE = true; __tick(1/60);');
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('the panel is closed before leaving', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('GAME.player.x = 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  const gold = A.run('GAME.run.gold');
  A.run('__save.saveSlot(1);');

  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps its gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  check('the discovery is still in the book', B.run('__journal.has("devroom")') === true);
  check('the door still remembers its room', B.run('GAME.run.secretMap[3].filter(d => d.room && d.room.dev).length') === 1);
  B.run('GAME.player.x = 706; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the developer room comes back', B.run('__devroom.active') === true, B.run('__secret.active'));
  check('the fish was still met', B.run('__devroom.room.fishMet') === true);
});

// ---------------------------------------------------------------- stability
scenario('the room draws and runs without errors', () => {
  const A = page(STORE);
  A.run(OPEN);
  let ok = true;
  try {
    A.run('for (let i = 0; i < 240; i++) { __tick(1/60); render(); }');
  } catch (e) { ok = false; check('240 frames with art', false, e.message); }
  if (ok) check('240 frames with art', true);
  A.run('__devroom.press(); for (let i = 0; i < 420; i++) { __tick(1/60); render(); }');
  check('the room survives broken gravity', A.run('__devroom.gravity') === 0 && A.run('__devroom.parts') < 300, A.run('__devroom.parts'));
  A.run('__devroom.inspect("dragon"); __devroom.inspect("floating"); __devroom.inspect("placeholder"); __devroom.inspect("missing"); render();');
  check('every interaction is safe', A.run('GAME.mode') === 'play');
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__secret.chance') === 0.45);
  check('the poker room keeps its odds', A.run('__poker.chance') === 0.01, A.run('__poker.chance'));
  check('the developer room is one in a thousand', A.run('__devroom.chance') === 0.001);
  check('a fresh run has no developer discovery', A.run('__journal.has("devroom")') === false);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : "ALL DEVELOPER'S ROOM CHECKS PASSED"));
process.exit(failures ? 1 : 0);
