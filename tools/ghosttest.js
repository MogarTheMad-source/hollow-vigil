// THE LONELY GHOST, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser and checks the room, the
// ghost, the talk, the story, the keepsake, the journal, the way out, the save
// and both sets of controls.
// Run: node tools/ghosttest.js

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
  'mirror.js', 'ghost.js',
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

const QUIET_ROOMS = '__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false;'
  + ' __aquarium.roll = () => false; __disco.roll = () => false; __fortune.roll = () => false;'
  + ' __mirror.roll = () => false;';

function open(extra) {
  return 'startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);'
    + QUIET_ROOMS + (extra || '') + '__ghost.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';
}

const AT_GHOST = 'GAME.player.x = __ghost.chair - 12; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(3);';
const PUSH = '__t(20); just.Enter = true; __tick(1/60);';
const PUSH_N = n => new Array(n).fill(PUSH).join('');

// ---------------------------------------------------------------- the roll
scenario('the ghost is one room in a hundred', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is one percent', A.run('__ghost.chance') === 0.01, A.run('__ghost.chance'));
  A.run('var R = Math.random; Math.random = () => 0.009; var yes = __ghost.roll(); Math.random = () => 0.02; var no = __ghost.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the ghost', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
  check('the other rooms keep their odds', A.run('__aquarium.chance === 0.01 && __disco.chance === 0.005 && __fortune.chance === 0.01 && __devroom.chance === 0.001 && __poker.chance === 0.01 && __mirror.chance === 0.005 && __concert.chance === 0.01'));
  check('the ordinary rooms are still about half the levels', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));
});

// ---------------------------------------------------------------- the room
scenario('the door opens on a forgotten chamber', () => {
  const A = page(makeStore());
  A.run(open());
  check('the room opens', A.run('__secret.active') === true && A.run('__ghost.active') === true, A.run('__secret.active'));
  check('the room is the lonely ghost', A.run('GAME.level.def.name') === 'The Lonely Ghost', A.run('GAME.level.def.name'));
  check('the room is small', A.run('GAME.level.width') >= 700 && A.run('GAME.level.width') <= 900, A.run('GAME.level.width'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.ghost).length') === 1);
  check('nothing in the room can hurt the knight', A.run('GAME.enemies.length') === 0 && A.run('GAME.boss') === null && A.run('!GAME.level.hz'));
  check('there is no timer and no gate', A.run('GAME.level.gateOpen === false && !GAME.level.boss'));
  check('the exit door is there', A.run('GAME.level.secretExit.x') === 54, A.run('GAME.level.secretExit.x'));
  check('the journal is still hidden', A.run('__journal.has("lonelyghost")') === false);
  A.run('render();');
  check('the room draws without a throw', true);
});

// ---------------------------------------------------------------- the ghost
scenario('the ghost sits in the chair and turns to look', () => {
  const A = page(makeStore());
  A.run(open());
  A.run('GAME.player.x = 120; __t(60);');
  check('it watches the fire when he is far away', A.run('__ghost.look') < -0.2, A.run('__ghost.look'));
  A.run('GAME.player.x = __ghost.chair + 40; __t(60);');
  check('it turns toward him when he comes near', A.run('__ghost.look') > 0.2, A.run('__ghost.look'));
  A.run('GAME.player.x = __ghost.chair - 120; __t(60);');
  check('and the other way when he stands on the other side', A.run('__ghost.look') < 0, A.run('__ghost.look'));
  check('it is never a boss and never attacks', A.run('GAME.enemies.length === 0 && __ghost.peaceful === false'));
  A.run('GAME.player.x = __ghost.chair - 12; __t(3);');
  check('there is a prompt near it', /GHOST/.test(A.run('__ghost.promptText')) || /APPROACH/.test(A.run('__ghost.promptText')), A.run('__ghost.promptText'));
});

// ---------------------------------------------------------------- the intro
scenario('the knight asks who it is', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_GHOST);
  check('the prompt asks him to approach', /APPROACH THE GHOST/.test(A.run('__ghost.promptText')), A.run('__ghost.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E opens the talk', A.run('GAME.mode') === 'ghost' && A.run('__ghost.panel') !== null, A.run('GAME.mode'));
  const pg = A.run('__ghost.panel');
  check('it starts with the exact line', /GHOST: Oh\.\.\./.test(pg.pages[0]), pg.pages[0]);
  check('the intro has the whole exchange', pg.pages.length === 9, pg.pages.length);
  check('it says how long it has waited', /three hundred and forty-seven years/i.test(A.run('__ghost.dialogue.join(" ")')), A.run('__ghost.dialogue'));
  check('the knight answers as the knight', /KNIGHT:/.test(pg.pages[2]), pg.pages[2]);

  A.run(PUSH_N(9));
  A.run(PUSH);
  check('the talk closes after the last line', A.run('__ghost.panel') === null && A.run('GAME.mode') === 'play', [A.run('__ghost.panel'), A.run('GAME.mode')]);
  check('it remembers the meeting', A.run('__ghost.met') === true && A.run('__ghost.visits') === 1);
  check('the discovery goes in the journal now', A.run('__journal.has("lonelyghost")') === true);
  const text = A.run('__journal.entries.find(e => e.id === "lonelyghost").text');
  check('the journal text is the one asked for', /harder encounters to walk away from/.test(text) && /several centuries/.test(text), text.slice(0, 40));
  check('the story is not forced on him', A.run('__ghost.storyHeard') === false && A.run('__ghost.stage') === 'story');
});

// ---------------------------------------------------------------- the story
scenario('he can sit and listen, and leave when he wants', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_GHOST);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(PUSH_N(9) + PUSH);
  A.run('__t(24); just.KeyE = true; __tick(1/60);');
  check('a second talk starts the story', A.run('__ghost.panel') !== null && A.run('__ghost.panel.id') === 'story', A.run('__ghost.panel'));
  const n = A.run('__ghost.panel.pages.length');
  check('the story is long enough to be a story', n >= 14, n);
  check('it begins with him sitting down', /sit down/i.test(A.run('__ghost.panel.pages[0]')));

  // leave in the middle
  A.run(PUSH_N(4));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('ESC leaves the story', A.run('__ghost.panel') === null && A.run('GAME.mode') === 'play');
  check('the place in the story is kept', A.run('__ghost.storyAt') >= 4, A.run('__ghost.storyAt'));
  check('the story does not count as heard yet', A.run('__ghost.storyHeard') === false);

  A.run('__t(20); just.KeyE = true; __tick(1/60);');
  const pg = A.run('__ghost.panel');
  check('coming back continues the story', pg.id === 'story' && /picks up the story/i.test(pg.pages[0]), pg.pages[0]);
  check('the lines he already heard do not come back', pg.pages.length < n, [pg.pages.length, n]);

  // read the rest to the end
  A.run(PUSH_N(pg.pages.length) + PUSH);
  check('the story is heard at the end', A.run('__ghost.storyHeard') === true && A.run('__ghost.stage') === 'gift');
  check('the hardest line is in it', /never made it home/.test(A.run('__ghost.story.join(" ")')), 'missing');
  check('the good parts are in it', /remember the good parts/.test(A.run('__ghost.story.join(" ")')));
});

// ---------------------------------------------------------------- the keepsake
scenario('it offers the keepsake, once, after the story', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_GHOST);
  A.run('just.KeyE = true; __tick(1/60);');
  A.run(PUSH_N(9) + PUSH);
  A.run('__t(24); just.KeyE = true; __tick(1/60);');
  const n = A.run('__ghost.panel.pages.length');
  A.run(PUSH_N(n) + PUSH);
  check('the offer comes after the story', A.run('__ghost.stage') === 'gift');
  A.run('__t(24); just.KeyE = true; __tick(1/60);');
  check('the ghost holds something out', A.run('__ghost.panel.id') === 'gift' && A.run('__ghost.panel.choice') === true, A.run('__ghost.panel'));
  check('nothing is given before the last page', A.run('__ghost.carried') === false);

  // decline first
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('ESC refuses it', A.run('__ghost.carried') === false && A.run('__ghost.keepsake') === false);
  check('the offer is still there later', A.run('__ghost.stage') === 'gift');

  // take it
  A.run('__t(20); just.KeyE = true; __tick(1/60);');
  const m = A.run('__ghost.panel.pages.length');
  A.run(PUSH_N(m));
  const item = A.run('__ghost.item');
  check('the keepsake is taken', !!item && item.base === 'keepsake', item);
  check('it has its own name and description', item && item.name === 'The Forgotten Keepsake' && /healing/.test(item.desc), item);
  check('it is a relic in the pack', A.run('__ghost.carried') === true && A.run('GAME.run.inventory.filter(i => i.base === "keepsake").length') === 1);
  check('it is saved for good', A.run('__ghost.keepsake') === true && JSON.parse(A.sandbox.localStorage.getItem('hv-ghost-v1')).gift === 1);
  check('the journal records it', A.run('__journal.has("forgotten-keepsake")') === true);
  check('the exact description is in the book', /didn't want to be forgotten/.test(A.run('__journal.entries.find(e => e.id === "forgotten-keepsake").text')));

  // and it can never be given twice
  A.run('__ghost.give(); __ghost.give();');
  check('a second gift is not added', A.run('GAME.run.inventory.filter(i => i.base === "keepsake").length') === 1);

  // the panel returns to the talk, then the final words
  const f = A.run('__ghost.panel');
  check('the last words follow the gift', f && f.id === 'final', f && f.id);
  A.run(PUSH_N(A.run('__ghost.panel.pages.length')) + PUSH);
  check('the ghost is at peace', A.run('__ghost.peaceful') === true && A.run('__ghost.stage') === 'settled');
  check('it does not disappear', A.run('__ghost.active') === true && A.run('GAME.level.def.name') === 'The Lonely Ghost');
});

// ---------------------------------------------------------------- the effect
scenario('the keepsake lifts a flask a little, and no more', () => {
  const plain = page(makeStore());
  plain.run('startNewGame(); GAME.player.hp = GAME.player.maxHp - 100; GAME.run.flasks = 3; drinkFlask(GAME, GAME.player); window.__heal = GAME.player.hp;');
  const withIt = page(makeStore());
  withIt.run('startNewGame(); __ghost.give(); GAME.player.hp = GAME.player.maxHp - 100; GAME.run.flasks = 3; drinkFlask(GAME, GAME.player); window.__heal = GAME.player.hp;');
  const base = plain.run('__heal');
  const more = withIt.run('__heal');
  check('a flask works as before for a knight without it', base === plain.run('GAME.player.maxHp') - 100 + 48, base);
  check('the keepsake adds a small share', more > base, [base, more]);
  check('the lift is modest', more - base <= 10, more - base);
  check('it uses one flask as usual', withIt.run('GAME.run.flasks') === 2, withIt.run('GAME.run.flasks'));
  check('the book can see it is owned', plain.run('startNewGame(); __ghost.give(); __journal.entries.find(e => e.id === "forgotten-keepsake").check(GAME)') === true);
});

// ---------------------------------------------------------------- revisit
scenario('a later run remembers him', () => {
  const seed = makeStore({ 'hv-ghost-v1': JSON.stringify({ visits: 2, story: 1, gift: 1, storyAt: 0 }) });
  const A = page(seed);
  A.run(open());
  check('the new run starts with the keepsake', A.run('__ghost.carried') === true);
  A.run(AT_GHOST);
  A.run('just.KeyE = true; __tick(1/60);');
  const pg = A.run('__ghost.panel');
  check('it knows him', /It's you again/.test(pg.pages[0]), pg.pages[0]);
  check('the answer is the one asked for', /Still here\?/.test(pg.pages[1]), pg.pages[1]);
  check('and the old habit line', /old habits/.test(pg.pages[2]), pg.pages[2]);
  A.run(PUSH_N(pg.pages.length) + PUSH);
  A.run('__t(24); just.KeyE = true; __tick(1/60);');
  check('after that it only talks quietly', A.run('__ghost.panel') !== null);
});

// ---------------------------------------------------------------- controls
scenario('keyboard and pad both work', () => {
  const A = page(makeStore());
  A.run(open());
  A.run(AT_GHOST);
  A.run('just.KeyE = true; __tick(1/60);');
  check('keyboard opens the talk', A.run('__ghost.panel') !== null);

  const B = page(makeStore());
  B.run(open());
  B.run(AT_GHOST);
  B.run('__pad.state.interact = true; __t(3); __pad.state.interact = false; __t(20);');
  check('the pad opens the talk', B.run('__ghost.panel') !== null, B.run('GAME.mode'));
  B.run('__pad.state.jump = true; __t(3); __pad.state.jump = false; __t(20);');
  check('A turns the page', B.run('__ghost.panel') && B.run('__ghost.panel.page') === 1, B.run('__ghost.panel'));
  B.run('__pad.state.roll = true; __t(3);');
  check('B closes it', B.run('__ghost.panel') === null);

  // keyboard still leaves the room at the door
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('ESC returns to the room', A.run('__ghost.panel') === null && A.run('__secret.active') === true);
});

// ---------------------------------------------------------------- the way out
scenario('the way out gives back the exact level', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play";');
  A.run('GAME.player.x = 690; GAME.player.y = GAME.level.groundY - GAME.player.h - 4; GAME.cam.x = 260;'); 
  A.run(QUIET_ROOMS + '__ghost.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  const before = A.run('JSON.stringify({ l: GAME.level.def.name, x: 690 })');
  check('he is in the ghost room', A.run('GAME.level.def.name') === 'The Lonely Ghost', A.run('GAME.level.def.name'));
  A.run('GAME.player.x = 60; just.KeyE = true; __tick(1/60);');
  check('the door returns him to the level', A.run('GAME.level.def.name') === 'The Frozen Cloister', A.run('GAME.level.def.name'));
  check('his exact spot is given back', Math.abs(A.run('GAME.player.x') - 690) < 2, A.run('GAME.player.x'));
  check('the camera is given back', Math.abs(A.run('GAME.cam.x') - 260) < 2, A.run('GAME.cam.x'));
  check('the room is torn down', A.run('__ghost.active') === false && A.run('__secret.active') === false);
  check('the campaign has not moved on', A.run('GAME.levelIndex') === 3, A.run('GAME.levelIndex'));
  check(before !== null, true);
});

// ---------------------------------------------------------------- the dev menu
scenario('the developer menu can reach it without moving the odds', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run(QUIET_ROOMS + ' just.KeyE = true; __tick(1/60);');
  check('an ordinary door is still ordinary', A.run('__ghost.active') === false);
  const ev = A.run('__dev.events.find(e => e.id === "lonelyghost")');
  check('the event is in the menu', !!ev && ev.chance === '1% ROOM', ev && ev.chance);
  A.run('__ghost.start();');
  check('the trigger opens the room', A.run('__ghost.active') === true);
});

console.log('');
if (failures) { console.log('FAILED ' + failures + ' CHECK(S)'); process.exit(1); }
console.log('ALL LONELY GHOST CHECKS PASSED');
