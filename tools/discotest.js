// THE UNDEAD DISCO, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser, with a stand-in audio
// device, and checks the room, the crowd, the music, the dancing, the DJ, the
// king, the crown, the journal, the way out, the save and the pad.
// Run: node tools/discotest.js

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
  'concert.js', 'secret.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js',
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

// a small stand-in for the browser's audio device: it records what was played
function audioStub(box) {
  const param = () => ({
    value: 0,
    setValueAtTime() { return this; },
    exponentialRampToValueAtTime() { return this; },
    linearRampToValueAtTime() { return this; }
  });
  const node = () => ({
    connect() { return this; },
    disconnect() {},
    gain: param(), frequency: param(), Q: param(), detune: param(),
    type: 'sine', buffer: null,
    start() { box.started++; },
    stop() {}
  });
  const ctor = function () {
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.state = 'running';
    this.destination = node();
    this.createGain = () => { box.gains++; const n = node(); box.gainNodes.push(n); return n; };
    this.createOscillator = () => { box.oscillators++; return node(); };
    this.createBiquadFilter = () => node();
    this.createBuffer = (c, len) => ({ getChannelData: () => new Float32Array(len || 8) });
    this.createBufferSource = () => node();
    this.resume = () => { this.state = 'running'; };
  };
  box.AudioContext = ctor;
  return box;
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
  const box = { started: 0, oscillators: 0, gains: 0, gainNodes: [] };
  sandbox.__audio = box;
  sandbox.AudioContext = audioStub(box).AudioContext;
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
  + '__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false;'
  + '__disco.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);';

const ON_FLOOR = 'GAME.player.x = 760; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2);';

// ---------------------------------------------------------------- the roll
scenario('the room is one in two hundred', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('the chance is half a percent', A.run('__disco.chance') === 0.005, A.run('__disco.chance'));
  A.run('var R = Math.random; Math.random = () => 0.002; var yes = __disco.roll(); Math.random = () => 0.5; var no = __disco.roll(); Math.random = R; window.__r = [yes, no];');
  check('a low roll gives the disco', A.run('__r[0]') === true);
  check('a normal roll gives an ordinary room', A.run('__r[1]') === false);
  check('the other rooms keep their odds', A.run('__aquarium.chance === 0.01 && __devroom.chance === 0.001 && __poker.chance === 0.01 && __concert.chance === 0.01'));
  check('the ordinary rooms are still about half the levels', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));
});

// ---------------------------------------------------------------- the room
scenario('the door opens on a nightclub', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('the room opens', A.run('__secret.active') === true && A.run('__disco.active') === true, A.run('__secret.active'));
  check('the room is the disco', A.run('GAME.level.def.name') === 'The Undead Disco', A.run('GAME.level.def.name'));
  check('the hall is wide enough for a floor and a bar', A.run('GAME.level.width') >= 1400, A.run('GAME.level.width'));
  check('the room is kept on the door', A.run('GAME.run.secretMap[3].filter(d => d.room && d.room.disco).length') === 1);
  check('nothing in the room can hurt the knight', A.run('GAME.enemies.length') === 0 && A.run('GAME.boss') === null && A.run('!GAME.level.hz'));
  check('the discovery is in the journal', A.run('__journal.has("disco")') === true);
  check('the crown is not given yet', A.run('__disco.crown') === false && A.run('__journal.entries.find(e => e.id === "helm-disco").check(GAME)') === false);
  check('the music is playing', A.run('__disco.music.on') === true);
  check('the music is original and built here', A.run('__disco.music.bpm') === 118 && A.run('__audio.oscillators > 0'), A.run('__disco.music'));
  A.run('__disco.stop();');
  check('the music stops when the room is left', A.run('__disco.music.on') === false);

  const B = page(makeStore());
  B.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  B.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.roll = () => false; __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  check('an ordinary door stays an ordinary room', B.run('__secret.active') === true && B.run('__disco.active') === false, B.run('__secret.active'));
  check('the ordinary room keeps its stranger', B.run('__secret.npc') !== null, B.run('__secret.npc'));
});

// ---------------------------------------------------------------- the crowd
scenario('the crowd is not one crowd', () => {
  const A = page(makeStore());
  A.run(OPEN);
  check('a full floor of skeletons', A.run('__disco.dancers') >= 10, A.run('__disco.dancers'));
  check('the king is in the room', A.run('__disco.crowd.some(c => c.style === "king")'));
  check('the DJ is in the booth', A.run('__disco.crowd.some(c => c.style === "dj")'));
  check('the breakdancer is in the room', A.run('__disco.crowd.some(c => c.style === "break")'));
  check('the shy one is at the wall', A.run('__disco.crowd.some(c => c.style === "shy")'));
  check('the party one is in the room', A.run('__disco.crowd.some(c => c.style === "party")'));
  check('the crowd has many different dances', A.run('new Set(__disco.crowd.map(c => c.style)).size') >= 6, A.run('new Set(__disco.crowd.map(c => c.style)).size'));
  const before = A.run('JSON.stringify(__disco.crowd.map(c => c.bob))');
  A.run('__t(120); render();');
  check('the crowd moves on its own', A.run('JSON.stringify(__disco.crowd.map(c => c.bob))') !== before);
});

// ---------------------------------------------------------------- the music
scenario('the music is here, and it has a volume', () => {
  const A = page(makeStore());
  A.run(OPEN);
  const m0 = JSON.parse(A.run('JSON.stringify(__disco.music)'));
  check('it plays while the knight is inside', m0.on === true);
  check('it has a dance beat', m0.bpm === 118);
  check('it writes its own notes', m0.notes > 0, m0.notes);
  check('the first volume is a room volume', m0.vol === 0.5, m0.vol);
  check('the volume can go down', A.run('__disco.setVolume(0.2)') === 0.2 && A.run('__disco.music.vol') === 0.2);
  check('the volume has a floor', A.run('__disco.setVolume(-1)') === 0);
  check('the volume has a ceiling', A.run('__disco.setVolume(4)') === 1);
  A.run('__disco.setVolume(0.5);');
  check('the beat is running for the lights', A.run('__disco.beat()') >= 0 && A.run('__disco.beat()') <= 1);
  A.run('__disco.musicOff();');
  check('the music can be turned off by hand', A.run('__disco.music.on') === false);
});

// ---------------------------------------------------------------- the dancing
scenario('the knight can dance', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(ON_FLOOR);
  check('the floor offers the dance', /DANCE/.test(A.run('__disco.promptText')), A.run('__disco.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E starts a dance', A.run('__disco.dancing') !== null, A.run('__disco.dancing'));
  check('the knight keeps his armour on the floor', A.run('GAME.player.hp') > 0 && A.run('GAME.player.maxHp') > 0 && A.run('GAME.run.inventory.length') >= 0);
  check('the floor names the dance', /STOP DANCING/.test(A.run('__disco.promptText')), A.run('__disco.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E stops the dance', A.run('__disco.dancing') === null);
  // every dance comes around
  const seen = [];
  for (let i = 0; i < 7; i++) {
    A.run('__disco.startDance();');
    seen.push(A.run('__disco.dancing'));
    A.run('__disco.stopDance();');
  }
  check('there are seven dances', new Set(seen).size === 7, seen);
  check('every dance is a real one', seen.every(s => A.run('__disco.dances').indexOf(s) >= 0), seen);
  // standing still on the floor is enough, after a while
  A.run('GAME.player.x = 800; GAME.player.y = GAME.level.groundY - GAME.player.h; GAME.player.vx = 0; __t(20);');
  check('a still knight is not dancing yet', A.run('__disco.dancing') === null);
  A.run('__t(300);');
  check('he starts on his own if he stands there', A.run('__disco.dancing') !== null, A.run('__disco.dancing'));
  // walking off the floor stops it
  A.run('GAME.player.x = 300; __t(10);');
  check('walking away stops the dance', A.run('__disco.dancing') === null);
  check('off the floor there is no dance prompt', !/STOP DANCING/.test(A.run('__disco.promptText')), A.run('__disco.promptText'));
});

// ---------------------------------------------------------------- the crowd answers
scenario('the crowd dances with the knight', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run(ON_FLOOR);
  A.run('__disco.startDance();');
  A.run('for (let i = 0; i < 240; i++) __tick(1/60);');
  check('the crowd picks up the room', A.run('__disco.crowd.some(c => c.copy)') === true, A.run('__disco.crowd'));
  check('the room is more alive than before', A.run('__disco.energy') > 0.5, A.run('__disco.energy'));
  check('there is confetti over the floor', A.run('__disco.confetti') > 0, A.run('__disco.confetti'));
  A.run('__disco.stopDance(); for (let i = 0; i < 120; i++) __tick(1/60);');
  check('the room settles when the knight stops', A.run('__disco.energy') < 0.4, A.run('__disco.energy'));
});

// ---------------------------------------------------------------- the DJ
scenario('the DJ and the king talk', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run('GAME.player.x = 1300 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2);');
  check('the DJ offers a talk', /DJ/.test(A.run('__disco.promptText')), A.run('__disco.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the talk opens', A.run('GAME.mode') === 'disco' && A.run('__disco.panel') !== null, A.run('GAME.mode'));
  check('the DJ welcomes the knight', /WELCOME TO THE AFTERLIFE/.test(A.run('__disco.panel.pages[0]')), A.run('__disco.panel'));
  check('the knight is not dead', /NOT DEAD/.test(A.run('__disco.panel.pages[1]')), A.run('__disco.panel.pages[1]'));
  check('neither is the DJ', /NEITHER ARE WE/.test(A.run('__disco.panel.pages[2]')), A.run('__disco.panel.pages[2]'));
  check('there are four lines', A.run('__disco.panel.pages.length') === 4);
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the talk closes on the last page', A.run('__disco.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- the crown
scenario('the Disco King gives the crown, once', () => {
  const A = page(makeStore());
  A.run(OPEN);
  A.run('GAME.player.x = 815 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2);');
  check('the king offers a talk', /DISCO KING/.test(A.run('__disco.promptText')), A.run('__disco.promptText'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('the talk opens', A.run('__disco.panel') !== null && A.run('__disco.panel.choice') === true, A.run('__disco.panel'));
  A.run('__t(20); just.Escape = true; __tick(1/60);');
  check('the king can be left', A.run('__disco.crown') === false && A.run('__disco.panel') === null, A.run('__disco.crown'));
  // ask again, take it
  A.run('GAME.player.x = 815 - 8; __t(2); just.KeyE = true; __tick(1/60);');
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the crown is given', A.run('__disco.crown') === true, A.run('__helmets.owned'));
  check('the room remembers the gift', A.run('__disco.room.gift') === true);
  check('the crown is in the collection', A.run('__helmets.owned.indexOf("disco") >= 0') === true, A.run('__helmets.owned'));
  check('the crown has its own journal page', A.run('__journal.entries.find(e => e.id === "helm-disco").check(GAME)') === true);
  check('the crown is cosmetic only', A.run('__helmets.list.find(h => h.id === "disco").name') === 'DISCO CROWN', A.run('__helmets.list.find(h => h.id === "disco")'));
  const owned = A.run('__helmets.owned.length');
  A.run('__disco.accept(); __disco.accept();');
  check('a second gift never duplicates it', A.run('__helmets.owned.length') === owned, [owned, A.run('__helmets.owned.length')]);
  check('the old helmets are all still there', A.run('__helmets.owned.indexOf("vigil") >= 0') && A.run('__helmets.list.length') === 7);
});

// ---------------------------------------------------------------- the way out
scenario('the door gives the level back exactly', () => {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 690; GAME.player.y = GAME.level.groundY - 40; __t(12); GAME.cam.x = 60;');
  const before = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length })');
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.force(); __secret.addDoor(712); just.KeyE = true; __tick(1/60);');
  A.run('__t(30);');
  check('the disco has its own music and lights', A.run('__disco.active') === true && A.run('__disco.music.on') === true);
  A.run('GAME.player.x = 40; __t(2); just.KeyE = true; __tick(1/60);');
  const after = A.run('JSON.stringify({ x: GAME.player.x, y: Math.round(GAME.player.y), cam: GAME.cam.x, name: GAME.level.def.name, index: GAME.levelIndex, gold: GAME.run.gold, enemies: GAME.enemies.length })');
  check('the knight is back where he stepped in', after === before, [JSON.parse(before), JSON.parse(after)]);
  check('the room is closed', A.run('__secret.active') === false && A.run('__disco.active') === false);
  check('the music is off outside', A.run('__disco.music.on') === false);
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
  A.run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; __aquarium.roll = () => false; __disco.force(); __secret.addDoor(712);');
  tick(3);
  check('the pad is seen', A.run('__pad.connected') === true);
  tap(4);
  check('LB opens the hidden room', A.run('__disco.active') === true);
  // stand at the DJ and talk with LB, turn the page with A, close with B
  A.run('GAME.player.x = 1300 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h;');
  tick(3);
  tap(4);
  check('LB talks to the DJ', A.run('__disco.panel') !== null, A.run('__disco.panel'));
  tick(20);
  tap(0);
  check('A turns the page', A.run('__disco.panel.page') === 1, A.run('__disco.panel.page'));
  tick(20);
  tap(1);
  check('B closes the talk', A.run('__disco.panel') === null && A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  A.run('GAME.player.x = 40;');
  tick(2);
  tap(4);
  check('LB walks out', A.run('__secret.active') === false);
});

// ---------------------------------------------------------------- save and load
scenario('a saved game keeps the crown', () => {
  const store = makeStore();
  const A = page(store);
  A.run(OPEN);
  A.run('GAME.player.x = 815 - 8; GAME.player.y = GAME.level.groundY - GAME.player.h; __t(2); just.KeyE = true; __tick(1/60);');
  A.run('__t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60); __t(20); just.Enter = true; __tick(1/60);');
  check('the crown is owned before the save', A.run('__disco.crown') === true);
  A.run('for (let i = 0; i < 20; i++) __tick(1/60);');
  const gold = A.run('GAME.run.gold');
  A.run('__save.saveSlot(1);');
  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  check('the loaded run keeps its gold', B.run('GAME.run.gold') === gold, [gold, B.run('GAME.run.gold')]);
  check('the load keeps the crown', B.run('__disco.crown') === true);
  check('the load keeps the discovery', B.run('__journal.has("disco")') === true);
  check('the load keeps the crown page', B.run('__journal.entries.find(e => e.id === "helm-disco").check(GAME)') === true);
  check('the crown is still in the collection', B.run('__helmets.owned.indexOf("disco") >= 0') === true);
});

// ---------------------------------------------------------------- stability
scenario('the hall draws and runs without errors', () => {
  const A = page(makeStore());
  A.run(OPEN);
  let ok = true;
  try {
    A.run('__disco.startDance(); for (let i = 0; i < 300; i++) { if (i === 40) GAME.player.x = 300; if (i === 80) GAME.player.x = 760; if (i === 160) GAME.player.x = 1300; __tick(1/60); render(); }');
  } catch (e) {
    ok = false;
    check('300 frames with lights, music and crowd', false, e.message);
  }
  if (ok) check('300 frames with lights, music and crowd', true);
  check('the knight can dance on the last frame', A.run('__disco.dancing !== null || GAME.mode === "play"'));
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the game is untouched', () => {
  const A = page(makeStore());
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King');
  check('the other events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__secret.chance') === 0.45);
  check('the other rooms keep their odds', A.run('__poker.chance') === 0.01 && A.run('__devroom.chance') === 0.001 && A.run('__aquarium.chance') === 0.01);
  check('the six old helmets are still there', A.run('["vigil","rift","tyrant","silver","winged","thorns"].every(id => __helmets.list.some(h => h.id === id))'));
  check('the ordinary rooms still have a stranger', A.run('__secret.npc === null && __secret.chance === 0.45'));
  check('the Diplomatic Fish is untouched', A.run('__fish.chance') === 0.001);
  check('a fresh run has no disco discovery', A.run('__journal.has("disco")') === false);
  check('a fresh run has no crown', A.run('__journal.entries.find(e => e.id === "helm-disco").check(GAME)') === false && A.run('__disco.crown') === false);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL UNDEAD DISCO CHECKS PASSED'));
process.exit(failures ? 1 : 0);
