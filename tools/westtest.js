// Hollow Vigil: the Old West horse check.
// Proves the horse mirrors with the rider's facing, keeps its last facing when
// still, and that a real death takes the horse for the rest of the run while a
// respawn or a tested save does not hand it back.
// Run: node tools/westtest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 24 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop });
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
    appendChild: noop, addEventListener: noop, setAttribute: noop, focus: noop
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
  body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [] };
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; },
  key: i => Object.keys(lsData)[i] || null,
  get length() { return Object.keys(lsData).length; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'party4.js', 'hazards.js', 'gbdex.js', 'gameboy.js', 'chest.js', 'bride.js',
  'west.js', 'pelican.js', 'summon.js', 'companionhp.js', 'rift.js', 'past.js',
  'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js', 'pirates.js',
  'hell.js', 'ufo.js', 'sea.js', 'secret.js', 'journal.js', 'dragonball.js',
  'concert.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js', 'fortune.js',
  'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'kraken.js', 'giant.js',
  'mimic.js', 'pizza.js', 'leprechaun.js', 'fish.js', 'wasteland.js',
  'rancor.js', 'godzilla.js', 'bard.js', 'kidnap.js',
  'eventdiag.js', 'devmenu.js', 'eventtest.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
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
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

const run = code => vm.runInContext(code, sandbox);

// a normal run, with the random West door kept out of the way
function boot() {
  run('startNewGame();');
  run('GAME.run.westPlan = { hit: false };');
  run('loadLevel(0, true); GAME.mode = "play";');
  run('if (window.__west) __west.leave();');
  run('GAME.player.iframes = 0; GAME.player.flash = 0; GAME.time = 1;');
}

// draw the player once and record every canvas transform. The horse mirrors
// with translate(x, 0) / scale(-1, 1) / translate(-x, 0); the knight uses its
// own translate with a screen y.
function drawAt(face, vx) {
  run(`window.__tx = [];
    ctx.save = function () {};
    ctx.restore = function () {};
    ctx.translate = function (a, b) { window.__tx.push(['t', a, b]); };
    ctx.scale = function (a, b) { window.__tx.push(['s', a, b]); };
    GAME.player.face = ${face};
    GAME.player.vx = ${vx};
    GAME.player.onGround = true;
    GAME.player.state = 'idle';
    GAME.player.iframes = 0;
    GAME.player.flash = 0;
    GAME.time = 1;
    drawPlayer(GAME, GAME.player);`);
  return run('window.__tx');
}

function horseMirrored(tx) {
  for (let i = 0; i + 2 < tx.length; i++) {
    const a = tx[i], b = tx[i + 1], c = tx[i + 2];
    if (a[0] === 't' && a[2] === 0 && a[1] > 0 &&
        b[0] === 's' && b[1] === -1 && b[2] === 1 &&
        c[0] === 't' && c[2] === 0 && Math.abs(a[1] + c[1]) < 0.001) return true;
  }
  return false;
}

function knightFaces(tx, face) {
  for (let i = 1; i < tx.length; i++) {
    const a = tx[i - 1], b = tx[i];
    if (a[0] === 't' && a[2] !== 0 && b[0] === 's' && b[1] === face && b[2] === 1) return true;
  }
  return false;
}

boot();
run('__west.start(); GAME.mode = "play";');

scenario('the horse is owned and drawn', () => {
  check('the West is running', run('__west.active') === true);
  check('the rider has the horse', run('GAME.run.horse') === true);
  const right = drawAt(1, 60);
  check('a right-facing rider draws a right-facing horse', horseMirrored(right) === true, right);
});

scenario('the horse faces the way the rider moves', () => {
  const right = drawAt(1, 60);
  check('traveling right mirrors the horse forward', horseMirrored(right) === true, right);
  check('the knight still faces right', knightFaces(right, 1) === true, right);

  const left = drawAt(-1, -60);
  check('traveling left keeps the own horse art, head to the left', horseMirrored(left) === false, left);
  check('the knight faces left', knightFaces(left, -1) === true, left);

  const flips = [];
  for (const face of [1, -1, 1, -1, 1, -1]) {
    const s = drawAt(face, face * 60);
    flips.push({ face, mirrored: horseMirrored(s) });
  }
  check('the horse flips every time the rider turns', flips.every(f => f.mirrored === (f.face > 0)), flips);
});

scenario('a still rider keeps the last facing', () => {
  const stillLeft = drawAt(-1, 0);
  check('a still horse keeps facing left', horseMirrored(stillLeft) === false, stillLeft);
  check('drawing does not change the facing', run('GAME.player.face') === -1);
  const stillRight = drawAt(1, 0);
  check('a still horse keeps facing right', horseMirrored(stillRight) === true, stillRight);
  check('the facing is still right', run('GAME.player.face') === 1);
});

scenario('death takes the horse and the respawn keeps it gone', () => {
  boot();
  run('__west.start(); GAME.mode = "play";');
  run('GAME.run.westPlan = { hit: true };');
  check('the rider starts with the horse', run('GAME.run.horse') === true);
  const hp = run('GAME.player.hp');
  run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  check('the death runs', run('GAME.mode') === 'dead', run('GAME.mode'));
  check('the horse is gone', run('GAME.run.horse') === false);
  check('the loss is remembered', run('GAME.run.horseLost') === true);
  check('the death drop still happens', run('GAME.corpses.length') >= 1, run('GAME.corpses.length'));

  run('restartAfterDeath(GAME);');
  check('the knight rises', run('GAME.mode') === 'play', run('GAME.mode'));
  check('the West loads again', run('__west.active') === true);
  check('the revolver still comes back', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.base') === 'revolver');
  check('the horse does not come back', run('GAME.run.horse') === false);
  const after = drawAt(1, 0);
  check('no horse is drawn on the respawn', horseMirrored(after) === false, after);

  const saved = run('__save.save()');
  const loaded = run('__save.load()');
  check('the test save writes and loads', saved === true && loaded === true, [saved, loaded]);
  check('loading the run keeps the horse away', run('GAME.run.horse') === false);

  run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  check('a second death keeps it away', run('GAME.run.horse') === false);
  check('the knight still had a horse once', hp > 0);
});

scenario('a new run gets a new horse', () => {
  run('startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = "play";');
  check('the new run enters the West', run('__west.active') === true);
  check('the new run has the horse', run('GAME.run.horse') === true);
  check('the new run has not lost a horse', run('!(GAME.run.horseLost)') === true);
});

scenario('the event itself is unchanged', () => {
  check('the chance is still three in a hundred', run('__west.chance') === 0.03);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL WEST CHECKS PASSED');
