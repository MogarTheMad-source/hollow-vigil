// Headless smoke test for Hollow Vigil.
// Boots the real game scripts in a stubbed canvas environment and drives
// the game loop through the systems that are easy to break.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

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
  width: 640,
  height: 360,
  getContext: () => ctxStub,
  addEventListener: noop,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};

const sandbox = {};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
sandbox.removeEventListener = noop;
sandbox.document = { getElementById: () => canvasStub, addEventListener: noop };
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = ['core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js', 'theme.js', 'valhalla.js', 'quips.js', 'helmets.js', 'save.js', 'pirates.js', 'hell.js', 'chest.js', 'hazards.js', 'level1.js', 'summon.js'];
for (const f of files) {
  const p = path.join(__dirname, '..', 'js', f);
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
const game = () => sandbox.__game;

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else {
    failures++;
    console.log('  FAIL ' + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : ''));
  }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n         ') : e));
  }
}

// The scenarios live in two modules, so each file stays small enough to upload.
//   smoke-world.js  - boot, level, movement, combat, loot, menu, death, bosses
//   smoke-events.js - music, valhalla, quips, helmets, saves, the side events
const ctx = { fs, path, vm, noop, canvasStub, sandbox, files, run, game, check, scenario };
require('./smoke-world')(ctx);
require('./smoke-events')(ctx);

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
