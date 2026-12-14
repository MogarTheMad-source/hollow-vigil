// THE GREAT LUNAR CHEESE CRISIS: end to end for Hollow Vigil.
// Boots the real game scripts on a stand-in browser, then drives the urban
// legend: the 0.001% Lunar Lander, the Moon, Bigfoot, the luchadors, Rey
// Mysterio, the cheese wheel's triple jump, co-op, saving and the way home.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

// One fixed seed for every stand-in browser: the level layout, the enemy moves
// and the damage rolls are then identical on every run of this test. Set
// LUNAR_SEED to check the same scenarios on another generated layout.
const SEED = Number(process.env.LUNAR_SEED) || 0x5eed1e;

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'fnaf.js', 'concert.js', 'lunar.js', 'secret.js', 'journal.js', 'hazards.js', 'summon.js',
  'companionhp.js', 'pausemenu.js', 'keep.js', 'fish.js', 'wasteland.js', 'bossscale.js', 'tuning.js'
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

function fakePad(index) {
  const buttons = [];
  for (let i = 0; i < 17; i++) buttons.push({ pressed: false, value: 0 });
  return { index, connected: true, buttons, axes: [0, 0] };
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
    width: 640, height: 360, getContext: () => ctxStub, style: {},
    addEventListener: noop, appendChild: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  function fakeEl(id) {
    return {
      id: id || '', style: {}, dataset: {}, textContent: '', innerHTML: '', value: '',
      classList: { add: noop, remove: noop, contains: () => false },
      appendChild: noop, addEventListener: noop, setAttribute: noop, focus: noop,
      parentNode: null, cloneNode: function () { return fakeEl(this.id); }
    };
  }
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : fakeEl(id)),
    createElement: tag => fakeEl(tag),
    addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.clearInterval = clearInterval;
  sandbox.setInterval = setInterval;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  vm.createContext(sandbox);
  // The game rolls Math.random for level layout, enemy AI and damage. A fixed
  // seed makes every run of this test see the same game, so a pass is a pass.
  vm.runInContext(`(function (seed) {
    var a = seed >>> 0;
    Math.random = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })(${SEED});`, sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, store: ls, run: code => vm.runInContext(code, sandbox) };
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

const QUIET = `
  for (const k of ['__fnaf','__concert','__poker','__devroom','__aquarium','__disco','__fortune','__mirror','__ghost','__pizza','__rancor','__godzilla']) {
    if (window[k]) window[k].disabled = true;
  }
`;

function boot(seed) {
  const A = page(makeStore(seed));
  A.run(QUIET);
  A.run('startNewGame(); loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 600; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = GAME.player.maxHp; __tick(1/60);');
  return A;
}

function enterLunar(A) {
  A.run(`
    __lunar.spawn();
    var l = __lunar.lander;
    GAME.player.x = l.x - GAME.player.w / 2 - 24;
    GAME.player.y = GAME.level.groundY - GAME.player.h;
    __tick(1/60);
    window.__boardAt = { x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x) };
    just.KeyE = true; __tick(1/60);
    if (!__lunar.active) __lunar.board();
  `);
}

// The Moon scenarios are split into three parts so every file stays small
// enough to upload. Run this file as usual: node tools/lunartest.js
const helpers = { check, scenario, boot, enterLunar, page, makeStore, QUIET };
for (const part of ['./lunartest-1', './lunartest-2', './lunartest-3']) require(part)(helpers);

console.log('\n' + (failures ? failures + ' LUNAR CHECKS FAILED' : 'ALL LUNAR CHECKS PASSED'));
process.exit(failures ? 1 : 0);
