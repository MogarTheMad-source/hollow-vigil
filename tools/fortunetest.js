// THE FORTUNE TELLER, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the room, the
// figure, the three readings, the progress-aware cards, the rare lines, the
// recognition, the token, the journal, the way out, the save and the pad.
// Run: node tools/fortunetest.js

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
  'concert.js', 'secret.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js', 'fortune.js',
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

const OPEN = 'startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);'
  + '__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false;'
  + '__fortune.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';

const AT_SEER = 'GAME.player.x = 436 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2);';
// turn the pages of the first talk until the table opens
const INTRO_DONE = 'for (let i = 0; i < 14 && !__fortune.menu && __fortune.panel; i++) { __t(20); just.Enter = true; __tick(1/60); }';

// ---------------------------------------------------------------- the roll
scenario('the room is one in a hundred', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is one percent', A.run('__fortune.chance') === 0.01, A.run('__fortune.chance'));
  A.run('var R = Math.random; Math.random = () => 0.004; var yes = __fortune.roll(); Math.random = () => 0.5; var no = __fortune.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the fortune teller', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
  check('the other rooms keep their odds', A.run('__aquarium.chance === 0.01 && __disco.chance === 0.005 && __devroom.chance === 0.001 && __poker.chance === 0.01 && __concert.chance === 0.01'));
  check('the ordinary rooms are still about half the levels', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));
});

// ---------------------------------------------------------------- the room
scenario('the door opens on a small round chamber', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('the room opens', A.run('__secret.active') === true && A.run('__fortune.active') === true, A.run('__secret.active'));
  check('the room is the fortune teller', A.run('GAME.level.def.name') === 'The Fortune Teller', A.run('GAME.level.def.name'));
  check('the chamber is small and round', A.run('GAME.level.width') >= 700 && A.run('GAME.level.width') <= 900, A.run('GAME.level.width'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.seer).length') === 1);
  check('nothing in the room can hurt the knight', A.run('GAME.enemies.length') === 0 && A.run('GAME.boss') === null && A.run('!GAME.level.hz'));
  check('the discovery is in the journal', A.run('__journal.has("seer")') === true);
  check('the token is not given yet', A.run('__fortune.token') === false && A.run('__journal.entries.find(e => e.id === "seer-token").check(GAME)') === false);
  A.run(AT_SEER);
  check('the table offers a seat', /SIT AT THE TABLE/.test(A.run('__fortune.promptText')), A.run('__fortune.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E opens the first talk', A.run('GAME.mode') === 'fortune' && A.run('__fortune.panel') !== null, A.run('GAME.mode'));
  check('she asks the knight to come closer', /Come closer, traveler/.test(A.run('__fortune.panel.pages[0]')), A.run('__fortune.panel.pages[0]'));
  check('the first talk has eight lines', A.run('__fortune.panel.pages.length') === 8, A.run('__fortune.panel.pages.length'));
  check('she has seen what lies ahead', /I have seen what lies ahead/.test(A.run('__fortune.panel.pages[4]')), A.run('__fortune.panel.pages[4]'));
  check('the knight asks for the exit', /nearest exit/.test(A.run('__fortune.panel.pages[5]')), A.run('__fortune.panel.pages[5]'));

  const B = page(makeStore());
  B.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false; __fortune.roll = () => false; __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('an ordinary door stays an ordinary room', B.run('__secret.active') === true && B.run('__fortune.active') === false, B.run('__secret.active'));
  check('the ordinary room keeps its stranger', B.run('__secret.npc') !== null, B.run('__secret.npc'));
});

// ---------------------------------------------------------------- the menu
scenario('three readings, and the way out', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(AT_SEER);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(INTRO_DONE);
  check('the first talk ends at the table', A.run('__fortune.menu') !== null && A.run('__fortune.panel') === null, A.run('__fortune.menu'));
  check('past, present, future and leave', A.run('__fortune.menu.options.join(",")') === 'past,present,future,token,leave', A.run('__fortune.menu.options'));
  A.run('__t(20); just.ArrowDown = true; __tick(1/60);');
  check('the arrows move the choice', A.run('__fortune.menu.sel') === 1, A.run('__fortune.menu.sel'));
  A.run('__t(20); just.ArrowUp = true; __tick(1/60);');
  check('and back', A.run('__fortune.menu.sel') === 0);
  A.run('just.Enter = true; __tick(1/60);');
  check('the past opens a reading', A.run('__fortune.panel') !== null && A.run('__fortune.panel.title') === 'THE PAST', A.run('__fortune.panel'));
  check('the reading is one page', A.run('__fortune.panel.pages.length') === 1);
  check('the reading is spoken by her', /THE FORTUNE TELLER:/.test(A.run('__fortune.panel.pages[0]')), A.run('__fortune.panel.pages[0]'));
  A.run('__t(20); just.Enter = true; __tick(1/60);');
  check('a reading goes back to the table', A.run('__fortune.menu') !== null, A.run('__fortune.menu'));
  A.run('__t(20); just.ArrowDown = true; __tick(1/60); __t(20); just.ArrowDown = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the future opens a reading', A.run('__fortune.panel') !== null && A.run('__fortune.panel.title') === 'THE FUTURE', A.run('__fortune.panel'));
  A.run('__t(20); just.Enter = true; __tick(1/60);');
  A.run('__t(20); just.ArrowDown = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the present opens a reading', A.run('__fortune.panel') !== null && A.run('__fortune.panel.title') === 'THE PRESENT', A.run('__fortune.panel'));
  A.run('__t(20); just.Enter = true; __tick(1/60);');
  check('the table is still open', A.run('__fortune.menu') !== null);
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('Esc leaves the table', A.run('GAME.mode') === 'play' && A.run('__fortune.menu') === null, A.run('GAME.mode'));
  check('the knight can sit again', /SIT AT THE TABLE/.test(A.run('__fortune.promptText')), A.run('__fortune.promptText'));
});

// ---------------------------------------------------------------- the cards
scenario('the cards are real, and they follow the journal', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('she has a deep deck', A.run('__fortune.cards.length') >= 25, A.run('__fortune.cards.length'));
  // every card names something the game really has
  const known = A.run('JSON.stringify(__journal.entries.map(e => e.id))');
  const ids = JSON.parse(known);
  const helmets = A.run('JSON.stringify(__helmets.list.map(h => h.id))');
  const helmIds = JSON.parse(helmets);
  const alias = {
    valhalla: 'valhallahall', hell: 'hellplace', hoard: 'hoardplace', sea: 'seaplace',
    concert: 'lastshow', clover: 'clover-rainbow', silver: 't1000',
    kraken: 'kraken-boss', giant: 'giant-boss', bride: 'bride-meet', mimic: 'mimic-king',
    thorns: 'thorns', discocrown: 'disco'
  };
  const cards = A.run('__fortune.cards');
  const missing = cards.filter(id => {
    const real = alias[id] || id;
    return ids.indexOf(real) < 0 && helmIds.indexOf(real) < 0;
  });
  check('every card names real content', missing.length === 0, missing);
  // nothing seen: the past has nothing to say, the future has plenty
  A.run('__journal.reset();');
  check('a fresh knight has no past', A.run('__fortune.read("past").id') === 'empty', A.run('__fortune.read("past")'));
  check('a fresh knight has a full future', A.run('__fortune.unseen.length') >= 25, A.run('__fortune.unseen.length'));
  // one discovery seen: the past uses it, the future skips it
  A.run('__journal.record("aquarium");');
  check('the past uses what he has done', A.run('__fortune.read("past").id') === 'aquarium', A.run('__fortune.read("past")'));
  check('the future skips what he has found', A.run('__fortune.unseen.indexOf("aquarium") < 0'));
  // everything seen but one: the future must be that one
  A.run('window.__realHas = __journal.has; __journal.has = (id) => id !== "kraken-boss";');
  A.run('Object.defineProperty(__helmets, "owned", { get: () => ["vigil", "thorns", "disco"] });');
  const f = A.run('__fortune.read("future")');
  check('the future is the last thing left', f.id === 'kraken', f);
  check('the future speaks of the sea', /sea will call your name/.test(f.text), f.text);
  check('the future is not a promise of an event', !/will happen|guaranteed|100%/.test(f.text), f.text);
  // everything seen: broad, still mysterious
  A.run('__journal.has = () => true;');
  const b = A.run('__fortune.read("future")');
  check('a full journal gets a broad reading', b.id === 'broad', b);
  check('the broad reading is still a riddle', b.text.length > 20, b.text);
  // the present reads the run
  const p = A.run('__fortune.read("present")');
  check('the present is about this run', A.run('__fortune.present.indexOf(__fortune.read("present").id) >= 0'), p);
  A.run('GAME.player.hp = 10;');
  const hurt = A.run('var R = Math.random; Math.random = () => 0; var h = __fortune.read("present"); Math.random = R; h;');
  check('a hurt knight is told to drink', hurt.id === 'hurt', hurt);
});

// ---------------------------------------------------------------- rare lines
scenario('some things are said only once in a while', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(AT_SEER);
  check('there are rare moments', A.run('__fortune.rare.length') === 2);
  check('one of them knows the knight', /been here before/.test(A.run('__fortune.rare[0].join(" ")')), A.run('__fortune.rare[0]'));
  check('one of them is watching', /Someone is watching you/.test(A.run('__fortune.rare[1].join(" ")')), A.run('__fortune.rare[1]'));
  A.run('just.KeyE = true; __tick(1/60); __fortune.closePanel(); __t(20);');
  A.run('var R = Math.random; Math.random = () => 0.01; just.KeyE = true; __tick(1/60); Math.random = R;');
  check('a rare moment can open', A.run('__fortune.panel') !== null && A.run('__fortune.panel.pages.length') >= 3, A.run('__fortune.panel'));
  check('it is one of the two', /been here before|Someone is watching/.test(A.run('__fortune.panel.pages.join(" ")')), A.run('__fortune.panel.pages'));
  check('it is not a claim about the real world', !/camera|webcam|internet|browser/i.test(A.run('__fortune.panel.pages.join(" ")')), A.run('__fortune.panel.pages'));
});

// ---------------------------------------------------------------- she remembers
scenario('she remembers a returning traveler', () => {
  const store = makeStore();
  const A = page(store);
  A.run(OPEN);
  A.run(AT_SEER);
  A.run('just.KeyE = true; __tick(1/60);');
  check('the first visit is counted', A.run('__fortune.visits') === 1, A.run('__fortune.visits'));
  A.run('__fortune.closePanel(); GAME.player.x = 40; __t(2); just.KeyE = true; __tick(1/60);');
  check('the knight can leave', A.run('__secret.active') === false);
  // come back through another door
  A.run('__fortune.force(); __secret.addDoor(712); GAME.player.x = 690; __t(2); just.KeyE = true; __tick(1/60);');
  check('the room opens again', A.run('__fortune.active') === true);
  A.run(AT_SEER);
  A.run('var R = Math.random; Math.random = () => 0.2; just.KeyE = true; __tick(1/60); Math.random = R;');
  check('the second visit is counted', A.run('__fortune.visits') === 2, A.run('__fortune.visits'));
  check('she knows the knight came back', /traveler returns|survived what I saw|path has changed|door was waiting/.test(A.run('__fortune.panel.pages.join(" ")')), A.run('__fortune.panel.pages'));
});

// ---------------------------------------------------------------- the token
scenario('the small pendant is given once', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(AT_SEER);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(INTRO_DONE);
  check('the pendant is on the table', A.run('__fortune.menu.options.indexOf("token") >= 0'), A.run('__fortune.menu.options'));
  A.run('__t(20); __fortune.select(3); just.Enter = true; __tick(1/60);');
  check('the offer opens', A.run('__fortune.panel') !== null && A.run('__fortune.panel.choice') === true, A.run('__fortune.panel'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('the pendant can be refused', A.run('__fortune.token') === false && A.run('__fortune.menu') !== null, A.run('__fortune.token'));
  A.run('__t(20); __fortune.select(3); just.Enter = true; __tick(1/60);');
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the pendant is taken', A.run('__fortune.token') === true, A.run('__fortune.token'));
  check('it is in the collection', A.run('__journal.entries.find(e => e.id === "seer-token").check(GAME)') === true);
  check('it is cosmetic only', A.run('__journal.entries.find(e => e.id === "seer-token").title') === "THE SEER'S TOKEN");
  A.run('just.KeyE = true; __tick(1/60);');
  check('the table no longer offers it', A.run('__fortune.menu.options.indexOf("token") < 0'), A.run('__fortune.menu.options'));
  check('the readings still work without it', A.run('__fortune.read("future").text.length') > 10);
});

// ---------------------------------------------------------------- the way out
scenario('the door gives the level back exactly', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __t(12); GAME.cam.x = 60;');
  const before = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length })');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false; __fortune.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('__t(30);');
  check('the chamber is open', A.run('__fortune.active') === true);
  A.run('GAME.player.x = 40; __t(2); just.KeyE = true; __tick(1/60);');
  const after = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length })');
  check('the knight is back where he stepped in', after === before, [JSON.parse(before), JSON.parse(after)]);
  check('the room is closed', A.run('__secret.active') === false && A.run('__fortune.active') === false);
  check('the level did not advance', JSON.parse(after).index === JSON.parse(before).index);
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
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false; __fortune.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);
  tap(4);
  check('LB opens the hidden room', A.run('__fortune.active') === true);
  A.run('GAME.player.x = 436 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h;');
  tick(3);
  tap(4);
  check('LB sits at the table', A.run('__fortune.panel') !== null, A.run('__fortune.panel'));
  tick(20);
  tap(0);
  check('A turns the page', A.run('__fortune.panel.page') === 1, A.run('__fortune.panel.page'));
  tick(20);
  tap(1);
  check('B goes back to the table', A.run('__fortune.panel') === null && A.run('__fortune.menu') !== null, A.run('GAME.mode'));
  tick(20);
  tap(1);
  check('B leaves the table', A.run('GAME.mode') === 'play' && A.run('__fortune.menu') === null, A.run('GAME.mode'));
  A.run('GAME.player.x = 40;');
  tick(2);
  tap(4);
  check('LB walks out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- save and load
scenario('a saved game keeps the token and the visits', () => {
  const store = makeStore();
  const A = page(store);
  A.run(OPEN);
  A.run(AT_SEER);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run('__fortune.closePanel(); __fortune.giveToken();');
  const gold = A.run('GAME.run.gold');
  A.run('__save.saveSlot(1);');
  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps its gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  check('the load keeps the token', B.run('__fortune.token') === true);
  check('the load keeps the discovery', B.run('__journal.has("seer")') === true);
  check('the load keeps the token page', B.run('__journal.entries.find(e => e.id === "seer-token").check(GAME)') === true);
  check('the load keeps the visits', B.run('__fortune.visits') >= 1, B.run('__fortune.visits'));
});

// ---------------------------------------------------------------- stability
scenario('the chamber draws and runs without errors', () => {
  const A = page(makeStore());
  A.run(OPEN);
  let ok = true;
  try {
    A.run('for (let i = 0; i < 300; i++) { if (i === 40) GAME.player.x = 300; if (i === 120) GAME.player.x = 436; if (i === 200) GAME.player.x = 600; __tick(1/60); render(); }');
  } catch (e) {
    ok = false;
    check('300 frames with candles, motes and the ball', false, e.message);
  }
  if (ok) check('300 frames with candles, motes and the ball', true);
  A.run(AT_SEER);
  A.run('just.KeyE = true; __tick(1/60); render();');
  check('the panel draws', A.run('GAME.mode') === 'fortune');
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__secret.chance') === 0.45);
  check('the other rooms keep their odds', A.run('__poker.chance') === 0.01 && A.run('__devroom.chance') === 0.001 && A.run('__aquarium.chance') === 0.01 && A.run('__disco.chance') === 0.005);
  check('the seven helmets are still there', A.run('__helmets.list.length') === 7);
  check('a fresh run has no seer discovery', A.run('__journal.has("seer")') === false);
  check('a fresh run has no token', A.run('__journal.entries.find(e => e.id === "seer-token").check(GAME)') === false && A.run('__fortune.token') === false);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL FORTUNE TELLER CHECKS PASSED'));
process.exit(failures ? 1 : 0);
