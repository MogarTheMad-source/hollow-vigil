// THE OTHER KNIGHT, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the room, the
// reflection, the tricks it plays, the talk, the secret, the shard, the
// journal, the way out, the save and both sets of controls.
// Run: node tools/mirrortest.js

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
  'concert.js', 'secret.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js', 'fortune.js', 'mirror.js',
  'companionhp.js', 'summon.js', 'journal.js', 'bride.js', 'hazards.js',
  'pausemenu.js', 'keep.js',
  'fish.js', 'wasteland.js', 'devmenu.js'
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

const QUIET_ROOMS = '__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false; __fortune.roll = () => false;';

function open(extra) {
  return 'startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);'
    + QUIET_ROOMS + (extra || '') + '__mirror.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';
}

const AT_MIRROR = 'GAME.player.x = 430 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2);';
// one press: wait out the panel lock, then press
const PUSH = '__t(20); just.Enter = true; __tick(1/60);';
const PUSH_N = n => new Array(n).fill(PUSH).join('');

// ---------------------------------------------------------------- the roll
scenario('the mirror is one room in two hundred', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is half a percent', A.run('__mirror.chance') === 0.005, A.run('__mirror.chance'));
  A.run('var R = Math.random; Math.random = () => 0.004; var yes = __mirror.roll(); Math.random = () => 0.5; var no = __mirror.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the mirror', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
  check('the other rooms keep their odds', A.run('__aquarium.chance === 0.01 && __disco.chance === 0.005 && __fortune.chance === 0.01 && __devroom.chance === 0.001 && __poker.chance === 0.01 && __concert.chance === 0.01'));
  check('the ordinary rooms are still about half the levels', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));

  const B = page(makeStore());
  B.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run(QUIET_ROOMS + ' __mirror.roll = () => false; __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('an ordinary door stays an ordinary room', B.run('__secret.active') === true && B.run('__mirror.active') === false, B.run('__secret.active'));
  check('the ordinary room keeps its stranger', B.run('__secret.npc') !== null, B.run('__secret.npc'));
});

// ---------------------------------------------------------------- the room
scenario('the door opens on a cold stone chamber', () => {
  const A = page(makeStore());
  A.run(open());
  check('the room opens', A.run('__secret.active') === true && A.run('__mirror.active') === true, A.run('__secret.active'));
  check('the room is the other knight', A.run('GAME.level.def.name') === 'The Other Knight', A.run('GAME.level.def.name'));
  check('the room is small', A.run('GAME.level.width') >= 700 && A.run('GAME.level.width') <= 900, A.run('GAME.level.width'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.mirror).length') === 1);
  check('nothing in the room can hurt the knight', A.run('GAME.enemies.length') === 0 && A.run('GAME.boss') === null && A.run('!GAME.level.hz'));
  check('the exit door is there', A.run('GAME.level.secretExit.x') === 54, A.run('GAME.level.secretExit.x'));
  check('the discovery goes in the journal', A.run('__journal.has("otherknight")') === true);
  check('the shard is not given yet', A.run('__mirror.shard') === false && A.run('__journal.entries.find(e => e.id === "shattered-reflection").check(GAME)') === false);
  A.run(AT_MIRROR);
  check('the mirror can be looked into', /LOOK INTO THE MIRROR/.test(A.run('__mirror.promptText')), A.run('__mirror.promptText'));
});

// ---------------------------------------------------------------- the reflection
scenario('the reflection is the real knight', () => {
  const A = page(makeStore());
  A.run(open());
  A.run('render();');
  let pose = A.run('__mirror.pose');
  check('the mirror draws the knight again', pose !== null, pose);
  check('the pose is the knight', pose && pose.w === A.run('GAME.player.w') && pose.h === A.run('GAME.player.h'), pose);
  check('the pose is a copy of the live state', pose && pose.state === A.run('GAME.player.state'), [pose && pose.state, A.run('GAME.player.state')]);
  check('the pose carries the helmet he wears', pose && pose.helmet === A.run('__helmets.equipped'), pose && pose.helmet);
  check('the pose carries the weapon he holds', pose && pose.weapon === (A.run('(GAME.run.equipped && GAME.run.equipped.weapon && GAME.run.equipped.weapon.name) || null')), pose && pose.weapon);

  // the helmet changes, the mirror changes with it
  A.run('__helmets.unlock("disco", true); __helmets.equip("disco"); __t(2); render();');
  check('a new helmet shows in the mirror', A.run('__mirror.pose.helmet') === 'disco', A.run('__mirror.pose.helmet'));

  // movement and attacks are copied
  A.run('GAME.player.state = "attack"; GAME.player.t = 0.1; GAME.player.dur = 0.3; __t(2);');
  check('an attack is copied', A.run('__mirror.reflection.state') === 'attack', A.run('__mirror.reflection'));
  A.run('GAME.player.state = "idle"; GAME.player.t = 0; __t(2);');
  check('standing still is copied', A.run('__mirror.reflection.state') === 'idle', A.run('__mirror.reflection'));
  A.run('GAME.player.vx = -90; __t(1);');
  check('the mirror follows his movement', A.run('__mirror.reflection.x') === Math.round(A.run('GAME.player.x')), [A.run('__mirror.reflection.x'), A.run('GAME.player.x')]);
  check('it is not a boss and cannot hurt him', A.run('__mirror.panic') === false);
});

// ---------------------------------------------------------------- the tricks
scenario('then it does things he did not do', () => {
  const A = page(makeStore());
  A.run(open());
  check('six ways for it to be wrong', A.run('__mirror.kinds.length') === 6 && A.run('__mirror.kinds.indexOf("smile") >= 0'), A.run('__mirror.kinds'));

  A.run('__mirror.behave("delay"); __t(1);');
  check('it copies him late', A.run('__mirror.reflection.kind') === 'delay' && A.run('__mirror.reflection.delay') > 0.1, A.run('__mirror.reflection'));

  A.run('GAME.player.vx = -100; __mirror.behave("wrong"); __t(2);');
  check('it moves the wrong way for a moment', A.run('__mirror.reflection.offset') > 0, A.run('__mirror.reflection'));
  A.run('__t(95);');
  check('and then it corrects itself', A.run('__mirror.reflection.kind') === 'copy', A.run('__mirror.reflection'));

  A.run('__mirror.behave("head"); __t(1);');
  check('it turns to look at him', A.run('__mirror.reflection.eyes') === true, A.run('__mirror.reflection'));

  A.run('GAME.player.state = "idle"; __mirror.behave("attack"); __t(1);');
  check('it attacks while he stands still', A.run('__mirror.reflection.state') === 'attack' && A.run('GAME.player.state') === 'idle', [A.run('__mirror.reflection'), A.run('GAME.player.state')]);

  A.run('__mirror.behave("smile"); __t(1);');
  check('it smiles', A.run('__mirror.reflection.smile') === true, A.run('__mirror.reflection'));

  A.run('GAME.player.x = 430 - 8; __t(1); __mirror.behave("stare"); __t(1); var held = __mirror.reflection.x; GAME.player.x = 700; __t(3); window.__held = [held, __mirror.reflection.x];');
  const held = A.run('__held');
  check('it stays and watches when he walks away', A.run('__mirror.reflection.frozen') === true && held[0] === held[1], held);

  // the tricks arrive on their own, more often the longer he stays
  const B = page(makeStore());
  B.run(open());
  B.run(AT_MIRROR);
  B.run('for (let i = 0; i < 900; i++) __tick(1/60);');
  check('strange things happen without a developer', B.run('__mirror.oddCount') >= 1, B.run('__mirror.oddCount'));
  check('the room builds tension over time', B.run('__mirror.tension') > 0.2, B.run('__mirror.tension'));
  B.run('__mirror.settle(); __t(2);');
  check('and it can go quiet again', B.run('__mirror.quiet') === true && B.run('__mirror.reflection.kind') === 'copy');
});

// ---------------------------------------------------------------- the talk
scenario('the knight asks it what it is', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_MIRROR);
  A.run('just.KeyE = true; __tick(1/60);');
  check('E opens the mirror', A.run('GAME.mode') === 'mirror' && A.run('__mirror.panel') !== null, A.run('GAME.mode'));
  check('the reflection stops first', A.run('__mirror.reflection.frozen') === true);
  check('the knight speaks first', /What are you/.test(A.run('__mirror.panel.pages[0]')), A.run('__mirror.panel.pages[0]'));
  check('the reflection answers in kind', /REFLECTION: "What are you\?"/.test(A.run('__mirror.panel.pages[1]')), A.run('__mirror.panel.pages[1]'));
  check('"I\'m the one standing here."', /I'm the one standing here/.test(A.run('__mirror.panel.pages[2]')), A.run('__mirror.panel.pages[2]'));
  check('"Are you certain?"', /Are you certain/.test(A.run('__mirror.panel.pages[3]')), A.run('__mirror.panel.pages[3]'));
  check('"You always say that."', /You always say that/.test(A.run('__mirror.panel.pages[5]')), A.run('__mirror.panel.pages[5]'));
  check('it puts a hand to the glass', /ripples like water/.test(A.run('__mirror.panel.pages[6]')), A.run('__mirror.panel.pages[6]'));
  check('the glass gives a message', /THE GLASS:/.test(A.run('__mirror.panel.pages[7]')), A.run('__mirror.panel.pages[7]'));
  check('the message is one of the curated ones', A.run('__mirror.secrets.indexOf(__mirror.secret) >= 0'), A.run('__mirror.secret'));
  check('there is no explanation', !/because|explains|the reason is/i.test(A.run('__mirror.panel.pages.join(" ")')), A.run('__mirror.panel.pages'));
  A.run(PUSH);
  check('a page turns', A.run('__mirror.panel.page') === 1, A.run('__mirror.panel.page'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('Esc cancels the talk', A.run('GAME.mode') === 'play' && A.run('__mirror.panel') === null, A.run('GAME.mode'));

  // the reflection never escapes or attacks
  check('the reflection stays in the glass', A.run('GAME.enemies.length') === 0 && A.run('GAME.boss') === null);
  check('the knight is unhurt', A.run('GAME.player.hp === GAME.player.maxHp'), A.run('GAME.player.hp'));
});

// ---------------------------------------------------------------- the second look
scenario('and it remembers that he came back', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_MIRROR);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(PUSH_N(8));                       // to the offer
  A.run('__t(20); just.Escape = true; __tick(1/60);');   // leave it
  check('the talk is over', A.run('GAME.mode') === 'play' && A.run('__mirror.panel') === null, A.run('GAME.mode'));
  check('the room is counted', A.run('__mirror.visits') === 1, A.run('__mirror.visits'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('a second look opens', A.run('__mirror.panel') !== null && A.run('__mirror.panel.pages.length') === 4, A.run('__mirror.panel'));
  check('"You came back."', /You came back/.test(A.run('__mirror.panel.pages[0]')), A.run('__mirror.panel.pages[0]'));
  check('"I never left."', /I never left/.test(A.run('__mirror.panel.pages[1]')), A.run('__mirror.panel.pages[1]'));
  check('"Not yet."', /Not yet/.test(A.run('__mirror.panel.pages[2]')), A.run('__mirror.panel.pages[2]'));
  check('the glass goes still', /only a mirror again/.test(A.run('__mirror.panel.pages[3]')), A.run('__mirror.panel.pages[3]'));
  check('the mirror has settled', A.run('__mirror.quiet') === true);
});

// ---------------------------------------------------------------- the shard
scenario('the shard is offered once and saves forever', () => {
  const store = makeStore();
  const A = page(store);
  A.run(open());
  A.run(AT_MIRROR);
  const hp = A.run('GAME.player.maxHp');
  const atk = A.run('GAME.stats.atk');
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(PUSH_N(8));
  check('the shard is offered', A.run('__mirror.panel') !== null && A.run('__mirror.panel.title') === 'THE SHARD' && A.run('__mirror.panel.choice') === true, A.run('__mirror.panel'));
  check('it is only a shard', A.run('__mirror.panel.pages[0]').length > 10);
  A.run(PUSH_N(3));
  check('the shard is taken', A.run('__mirror.shard') === true, A.run('__mirror.shard'));
  check('it goes in the collection', A.run('__journal.entries.find(e => e.id === "shattered-reflection").check(GAME)') === true);
  check('it changes no numbers', A.run('GAME.player.maxHp') === hp && A.run('GAME.stats.atk') === atk, [hp, A.run('GAME.player.maxHp'), atk, A.run('GAME.stats.atk')]);
  check('the knight wears it', A.run('__mirror.shardGiven') === true);
  check('it is not a boss or a campaign entry', A.run('__journal.entries.find(e => e.id === "shattered-reflection").cat') === 'unlocks');
  A.run('just.KeyE = true; __tick(1/60);');
  check('a later look does not offer it again', !/THE SHARD/.test(A.run('__mirror.panel ? __mirror.panel.title : ""')), A.run('__mirror.panel'));

  // the shard and the discovery survive a save and a load
  const gold = A.run('GAME.run.gold');
  A.run('__mirror.closePanel(); __save.saveSlot(1);');
  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps its gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  check('the load keeps the shard', B.run('__mirror.shard') === true);
  check('the load keeps the discovery', B.run('__journal.has("otherknight")') === true);
  check('the load keeps the mirror visits', B.run('__mirror.visits') >= 1, B.run('__mirror.visits'));
});

// ---------------------------------------------------------------- the way out
scenario('the door gives the level back exactly', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __t(12); GAME.cam.x = 60;');
  const before = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length, boss: !!GAME.boss })');
  A.run(QUIET_ROOMS + ' __mirror.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('__t(30);');
  check('the chamber is open', A.run('__mirror.active') === true);
  A.run('GAME.player.x = 40; __t(2); just.KeyE = true; __tick(1/60);');
  const after = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length, boss: !!GAME.boss })');
  check('the knight is back where he stepped in', after === before, [JSON.parse(before), JSON.parse(after)]);
  check('the room is closed', A.run('__secret.active') === false && A.run('__mirror.active') === false);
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
  A.run(QUIET_ROOMS + ' __mirror.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);
  tap(4);
  check('LB opens the hidden room', A.run('__mirror.active') === true);
  A.run('GAME.player.x = 430 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h;');
  tick(3);
  tap(4);
  check('LB looks into the mirror', A.run('__mirror.panel') !== null, A.run('__mirror.panel'));
  tick(20);
  tap(0);
  check('A turns the page', A.run('__mirror.panel.page') === 1, A.run('__mirror.panel.page'));
  tick(20);
  tap(1);
  check('B closes the talk', A.run('GAME.mode') === 'play' && A.run('__mirror.panel') === null, A.run('GAME.mode'));
  A.run('GAME.player.x = 40;');
  tick(2);
  tap(4);
  check('LB walks out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- the dev menu
scenario('the developer can force it without moving the odds', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run(QUIET_ROOMS);
  const list = A.run('JSON.stringify(__dev.events.map(e => e.id))');
  check('the event is in the dev menu', list.indexOf('otherknight') >= 0, list);
  check('every trick can be forced', A.run('__mirror.kinds.every(k => __mirror.behave(k))') === true);
  A.run('__dev.trigger("otherknight"); __t(2);');
  check('the menu opens the room', A.run('__mirror.active') === true, A.run('__mirror.active'));
  check('forcing it did not change the odds', A.run('__mirror.chance') === 0.005 && A.run('__fortune.chance') === 0.01);
});

// ---------------------------------------------------------------- stability
scenario('the chamber draws and runs without errors', () => {
  const A = page(makeStore());
  A.run(open());
  let ok = true;
  try {
    A.run('for (let i = 0; i < 300; i++) { if (i === 40) GAME.player.x = 300; if (i === 110) GAME.player.x = 430; if (i === 160) __mirror.behave("smile"); if (i === 220) GAME.player.x = 700; __tick(1/60); render(); }');
  } catch (e) {
    ok = false;
    check('300 frames with the glass, candles and dust', false, e.message);
  }
  if (ok) check('300 frames with the glass, candles and dust', true);
  A.run('GAME.player.x = 430 - 8; __t(2); just.KeyE = true; __tick(1/60); render();');
  check('the panel draws', A.run('GAME.mode') === 'mirror');
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__secret.chance') === 0.45);
  check('the other rooms keep their odds', A.run('__poker.chance') === 0.01 && A.run('__devroom.chance') === 0.001 && A.run('__aquarium.chance') === 0.01 && A.run('__disco.chance') === 0.005 && A.run('__fortune.chance') === 0.01);
  check('the seven helmets are still there', A.run('__helmets.list.length') === 7);
  check('a fresh run has no mirror discovery', A.run('__journal.has("otherknight")') === false);
  check('a fresh run has no shard', A.run('__journal.entries.find(e => e.id === "shattered-reflection").check(GAME)') === false && A.run('__mirror.shard') === false);
  A.run('loadLevel(0, true);');
  check('the mirror is not a boss', A.run('GAME.boss === null && __mirror.active') === false);
});


console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL OTHER KNIGHT CHECKS PASSED'));
process.exit(failures ? 1 : 0);
