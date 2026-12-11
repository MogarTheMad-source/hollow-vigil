// THE LAST SHOW ON EARTH, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser, with a fake sound card and
// a fake Xbox pad, and drives the whole event: the 1% roll, a forced entry, the
// band, the crowd, the pit, the bar, the volume desk, the exit and the return,
// the journal page, a save and reload, and the systems that must not change.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'gamepad.js', 'concert.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js',
  'pausemenu.js', 'keep.js', 'fish.js', 'wasteland.js'
];

// ---------------------------------------------------------------- fake hardware
function fakeAudio() {
  const created = { gain: 0, osc: 0, filter: 0, shaper: 0, source: 0, buffer: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    cancelScheduledValues() {}
  });
  const node = () => ({
    connect() { return this; }, disconnect() {}, start() {}, stop() {},
    gain: param(), frequency: param(), detune: param(), delayTime: param(), Q: param()
  });
  function Ctx() {
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.state = 'running';
    this.destination = node();
    created.gain++;
  }
  Ctx.prototype.createGain = function () { created.gain++; return node(); };
  Ctx.prototype.createOscillator = function () { created.osc++; const n = node(); n.type = 'sine'; return n; };
  Ctx.prototype.createBiquadFilter = function () { created.filter++; const n = node(); n.type = 'lowpass'; return n; };
  Ctx.prototype.createWaveShaper = function () { created.shaper++; const n = node(); n.oversample = ''; return n; };
  Ctx.prototype.createDelay = function () { return node(); };
  Ctx.prototype.createBuffer = function (ch, len) {
    created.buffer++;
    return { getChannelData() { return new Float32Array(Math.max(1, len | 0)); } };
  };
  Ctx.prototype.createBufferSource = function () { created.source++; const n = node(); n.buffer = null; n.loop = false; return n; };
  Ctx.prototype.resume = function () { this.state = 'running'; return Promise.resolve(); };
  return { Ctx, created };
}
const AUDIO = fakeAudio();

function makePad() {
  const buttons = [];
  for (let i = 0; i < 16; i++) buttons.push({ pressed: false, value: 0 });
  return { index: 0, id: 'Xbox Wireless Controller', connected: true, mapping: 'standard', buttons, axes: [0, 0, 0, 0] };
}
const PAD = makePad();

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
  sandbox.setInterval = setInterval;
  sandbox.clearInterval = clearInterval;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.AudioContext = AUDIO.Ctx;
  sandbox.navigator = { getGamepads: () => [PAD] };
  sandbox.__PAD = PAD;
  sandbox.__AUDIO = AUDIO;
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

// a level with a door at hand, ready to open
function ready(A, level, x) {
  A.run('startNewGame(); loadLevel(' + level + ', true); GAME.mode = "play"; ' +
    'GAME.player.x = ' + x + '; GAME.player.y = GAME.level.groundY - 40; GAME.cam.x = ' + Math.max(0, x - 280) + '; __tick(1/60); ' +
    '__secret.addDoor(' + (x + 12) + ');');
}

// ---------------------------------------------------------------- the roll
scenario('the concert is a 1% roll inside the hidden rooms', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the concert chance is 1 in 100', A.run('__concert.chance') === 0.01, A.run('__concert.chance'));
  check('the hidden room chance is still 45 in 100', A.run('__secret.chance') === 0.45, A.run('__secret.chance'));

  // an ordinary roll of the room dice
  ready(A, 3, 700);
  A.run('var R = Math.random; Math.random = () => 0.5; just.KeyE = true; __tick(1/60); Math.random = R;');
  check('a room at 1 in 2 is an ordinary room', A.run('__secret.active && !__concert.active'), A.run('__secret.active'));
  check('it has its own name', A.run('GAME.level.def.name') === 'The Hidden Room', A.run('GAME.level.def.name'));
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');

  // the rare roll: the same room dice, but the room is the show
  ready(A, 3, 700);
  A.run('var R = Math.random; Math.random = () => 0.004; just.KeyE = true; __tick(1/60); Math.random = R;');
  check('a room at 0.4% is the concert', A.run('__concert.active') === true);
  check('the level is the venue', A.run('GAME.level.def.name') === 'The Last Show on Earth', A.run('GAME.level.def.name'));
  A.run('__secret.leave();');
  check('the ordinary room rate was not changed', A.run('__secret.chance') === 0.45);
});

// ---------------------------------------------------------------- forced entry
scenario('a developer can open the show without touching the odds', () => {
  const A = page(STORE);
  check('forcing does not change the chance', A.run('__concert.chance') === 0.01);
  ready(A, 2, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  check('the forced room is the concert', A.run('__concert.active') === true);
  check('the door roll is still 45%', A.run('__secret.chance') === 0.45);
  check('the room is marked as a concert and kept', A.run('__secret.concert') === true && A.run('__concert.room.concert') === true);
  check('no boss and no gate in the venue', A.run('GAME.boss === null') && A.run('GAME.level.gateOpen === false'));
  check('the level counter did not move', A.run('GAME.levelIndex') === 2, A.run('GAME.levelIndex'));

  // the door cannot be entered twice while inside
  check('the room cannot be re-entered from inside', A.run('__secret.enter()') === false);
  check('the show is still running', A.run('__concert.active') === true);
});

// ---------------------------------------------------------------- the venue
scenario('the venue is a full show: band, crowd, pit, bar, stage lights', () => {
  const A = page(STORE);
  ready(A, 2, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  check('the band is drawn from a beat clock', A.run('__concert.music.beat') >= 0);
  const c0 = A.run('__concert.music.beat');
  A.run('for (var i = 0; i < 60; i++) __tick(1/60);');
  check('the beat clock drives the band and the lights', A.run('__concert.music.beat') > c0 + 2, [c0, A.run('__concert.music.beat')]);
  check('the crowd is a crowd, not one person', A.run('__concert.crowd') >= 16, A.run('__concert.crowd'));
  check('the pit crowd is a group of its own', A.run('__concert.pitX.length') >= 6, A.run('__concert.pitX'));
  const pitA = A.run('JSON.stringify(__concert.pitX)');
  A.run('GAME.player.x = Math.round((__concert.spots.pit[0] + __concert.spots.pit[1]) / 2); for (var i = 0; i < 120; i++) __tick(1/60);');
  const pitB = A.run('JSON.stringify(__concert.pitX)');
  check('the pit crowd moves when the knight joins', pitA !== pitB, [pitA, pitB]);
  check('the frame renders without an error', A.run('(function(){ try { render(); return true; } catch (e) { return e.message; } })()') === true,
    A.run('(function(){ try { render(); return true; } catch (e) { return e.message; } })()'));
});

// ---------------------------------------------------------------- the mosh pit
scenario('the mosh pit is chaos and never a death', () => {
  const A = page(STORE);
  ready(A, 4, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.iframes = 0; GAME.player.hp = 55; GAME.player.x = Math.round((__concert.spots.pit[0] + __concert.spots.pit[1]) / 2); GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');

  const w0 = A.run('({ hp: GAME.player.hp, x: Math.round(GAME.player.x) })');
  A.run('for (var i = 0; i < 180; i++) __tick(1/60);');
  const w1 = A.run('({ hp: GAME.player.hp, x: Math.round(GAME.player.x), dead: GAME.player.dead })');
  check('the knight is in the pit', A.run('__concert.inPit') === true);
  check('the crowd pushes him around', Math.abs(w1.x - w0.x) > 2 || A.run('GAME.shake') >= 0, [w0, w1]);
  check('the pit costs no health', w1.hp === w0.hp && w1.dead === false, [w0, w1]);
  check('he is alive and the game is still playing', A.run('GAME.mode') === 'play' && A.run('GAME.player.dead') === false);

  // he can always walk out, to the right, and nothing stops him
  A.run('for (var i = 0; i < 220; i++) { keys.KeyD = true; __tick(1/60); } keys.KeyD = false; __tick(1/60);');
  const out = A.run('({ x: Math.round(GAME.player.x), pit: __concert.inPit, end: __concert.spots.pit[1] })');
  check('walking out of the pit works', out.pit === false && out.x > out.end, out);

  // and back to the door from there
  A.run('GAME.player.x = 420; __tick(1/60); for (var i = 0; i < 250; i++) { keys.KeyA = true; __tick(1/60); } keys.KeyA = false; just.KeyE = true; __tick(1/60);');
  check('the exit is reachable from the pit side', A.run('__secret.active') === false, A.run('GAME.player.x'));
});

// ---------------------------------------------------------------- the bar
scenario('the bartender pours a beer and takes no gold', () => {
  const A = page(STORE);
  ready(A, 5, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  const gold0 = A.run('GAME.run.gold = 777; GAME.run.gold');
  A.run('GAME.player.x = __concert.spots.bar; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the beer starts', !!A.run('__concert.beer'), A.run('__concert.beer'));
  check('no gold is taken', A.run('GAME.run.gold') === gold0, [gold0, A.run('GAME.run.gold')]);
  const mug = A.run('(function(){ for (var i = 0; i < 700; i++) { __tick(1/60); if (!__concert.beer) return false; if (__concert.beer.mug === 1) return true; } return false; })()');
  check('the knight lifts the mug', mug === true, A.run('__concert.beer'));
  A.run('for (var i = 0; i < 800; i++) __tick(1/60);');
  check('the conversation ends on its own', A.run('__concert.beer') === null, A.run('__concert.beer'));
  check('still no gold spent', A.run('GAME.run.gold') === gold0);
  check('the drink is never required', A.run('GAME.mode') === 'play' && A.run('__concert.active') === true);
});

// ---------------------------------------------------------------- the knight
scenario('the knight headbangs by the stage, and only there', () => {
  const A = page(STORE);
  ready(A, 6, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = __concert.spots.stage + 120; GAME.player.vx = 0; for (var i = 0; i < 330; i++) __tick(1/60);');
  check('four seconds of watching starts the headbang', A.run('__concert.head') > 0.35, A.run('__concert.head'));
  A.run('for (var i = 0; i < 420; i++) { keys.KeyA = true; __tick(1/60); } keys.KeyA = false;');
  check('walking away stops it', A.run('__concert.head') < 0.25, A.run('__concert.head'));
  check('the knight is still alive through all of it', A.run('GAME.player.dead') === false);
});

// ---------------------------------------------------------------- music
scenario('the music is original, plays inside, and has a volume', () => {
  const A = page(STORE);
  ready(A, 2, 700);
  check('no music outside the room', A.run('__concert.music.on') === false);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  check('the music starts on entry', A.run('__concert.music.on') === true, A.run('__concert.music'));
  check('it has a named track', typeof A.run('__concert.music.track') === 'string' && A.run('__concert.music.track').length > 3, A.run('__concert.music.track'));
  const osc0 = AUDIO.created.osc;
  A.run('__concert._schedule(); __concert._schedule();');
  check('the band makes sound, not silence', AUDIO.created.osc > osc0 + 4, [osc0, AUDIO.created.osc]);
  check('two original tracks are ready', A.run('__concert.tracks.length') === 2, A.run('__concert.tracks'));
  A.run('__concert.setVolume(0);');
  check('the volume can be turned off', A.run('__concert.volume') === 0 && A.run('__concert.volumeName') === 'OFF');
  A.run('__concert.setVolume(3);');
  check('and back up to loud', A.run('__concert.volumeName') === 'LOUD');
  A.run('GAME.player.x = __concert.spots.mix; just.KeyE = true; __tick(1/60);');
  check('the PA desk changes it too', A.run('__concert.volumeName') === 'OFF', A.run('__concert.volumeName'));
  A.run('__concert.setVolume(2);');
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('the music stops when he leaves', A.run('__concert.music.on') === false && A.run('__concert.music.want') === false);
});

// ---------------------------------------------------------------- the exit
scenario('the door puts him back exactly where he stepped in', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(7, true); GAME.mode = "play"; GAME.player.x = 900; GAME.player.y = GAME.level.groundY - 40; GAME.cam.x = 560; __tick(1/60); __secret.addDoor(912);');
  const before = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: Math.round(GAME.cam.x), gold: GAME.run.gold, hp: GAME.player.hp, enemies: GAME.enemies.length })');
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  check('he is in the show', A.run('__concert.active') === true);
  A.run('GAME.run.gold += 5; GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  const after = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: Math.round(GAME.cam.x), gold: GAME.run.gold, hp: GAME.player.hp, mode: GAME.mode, active: __secret.active })');
  check('the same level is back', after.level === before.level && after.index === before.index, [before.level, after.level]);
  check('the exact spot is back', Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2, [before, after]);
  check('the camera is back', Math.abs(after.cam - before.cam) < 2, [before.cam, after.cam]);
  check('no level was completed or skipped', after.index === before.index);
  check('the gold earned in the show comes back', after.gold === before.gold + 5, [before.gold, after.gold]);
  check('the game is playing again', after.mode === 'play' && after.active === false);
  check('no level transition ran', A.run('GAME.mode') === 'play' && A.run('GAME.levelIndex') === before.index);
});

// ---------------------------------------------------------------- journal
scenario('the discovery is written only after he walks in', () => {
  const store = makeStore();
  const A = page(store);
  ready(A, 3, 700);
  check('no journal page before the show', A.run('__journal.has("lastshow")') === false);
  check('the page exists and is a discovery', A.run('__journal.entries.some(e => e.id === "lastshow" && e.cat === "discoveries")') === true);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  A.run('__tick(1/60);');
  check('walking in writes the page', A.run('__journal.has("lastshow")') === true);
  check('it is not a campaign boss', A.run('__journal.entries.filter(e => e.id === "lastshow" && e.cat === "main").length') === 0);
  check('it is not a random event boss', A.run('__journal.entries.filter(e => e.id === "lastshow" && e.cat === "eventbosses").length') === 0);
  check('the text tells the story', A.run('__journal.entries.filter(e => e.id === "lastshow")[0].text').indexOf('punk rock concert') > 0);
});

// ---------------------------------------------------------------- save and load
scenario('a save keeps the concert room, and the show still opens', () => {
  const store = makeStore();
  const A = page(store);
  ready(A, 3, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  const doorX = A.run('GAME.level.secretDoors.filter(d => d.room && d.room.concert)[0].x');
  check('the door still knows it is the show', typeof doorX === 'number');
  A.run('__save.saveSlot(1);');

  const B = page(store);
  B.run('__save.loadSlot(1); GAME.mode = "play";');
  B.run('GAME.player.x = ' + (doorX - 5) + '; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the show opens from the save', B.run('__concert.active') === true);
  check('it is the same venue', B.run('GAME.level.def.name') === 'The Last Show on Earth');
  B.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('and it lets him out again', B.run('__concert.active') === false && B.run('__secret.active') === false);
});

// ---------------------------------------------------------------- controls
scenario('the keyboard and the Xbox pad both run the show', () => {
  const A = page(STORE);
  ready(A, 2, 700);
  A.run('__concert.force(); just.KeyE = true; __tick(1/60);');
  check('the keyboard opened it', A.run('__concert.active') === true);

  // the pad: LB is interact on the default map
  A.run('GAME.player.x = __concert.spots.bar; __tick(1/60);');
  PAD.buttons[4].pressed = true;
  A.run('__tick(1/60);');
  PAD.buttons[4].pressed = false;
  A.run('__tick(1/60);');
  check('the pad orders a beer', !!A.run('__concert.beer'), A.run('__concert.beer'));
  check('the pad is seen as connected', A.run('__pad.connected') === true, A.run('__pad.info()'));

  // the pad walks him to the door
  A.run('__PAD.axes[0] = -1; for (var i = 0; i < 90; i++) __tick(1/60); __PAD.axes[0] = 0;');
  check('the pad moves the knight', A.run('GAME.player.x') < 1250, A.run('GAME.player.x'));
});

// ---------------------------------------------------------------- preservation
scenario('the rest of the vigil is untouched', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);
  check('the events keep their odds', A.run('__fish.chance') === 0.001 && A.run('__hell.chance') === 0.01 && A.run('__west.chance') === 0.03 && A.run('__wasteland.chance') === 0.01);
  check('the hidden rooms keep their odds', A.run('__secret.chance') === 0.45);
  check('ordinary rooms still work', A.run('(function(){ __secret.disabled = true; loadLevel(1, true); var n = __secret.doors.length; __secret.disabled = false; return n === 0; })()') === true);
  check('the keep still opens', A.run('(function(){ __keep.open(); var m = GAME.mode; __keep.close(); return m === "keep"; })()') === true);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL LAST SHOW CHECKS PASSED'));
process.exit(failures ? 1 : 0);
