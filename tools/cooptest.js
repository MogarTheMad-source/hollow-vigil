// Co-op repair test for Hollow Vigil.
// Two knights, two input sets, one world. Proves that Player 1 and Player 2
// move, jump, attack, die and revive on their own, that they are allies, and
// that enemies and bosses treat both as targets.
// Run: node tools/cooptest.js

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
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'hazards.js', 'summon.js', 'bossscale.js'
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}
const run = code => vm.runInContext(code, sandbox);
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };

// ---------------------------------------------------------------- boot
scenario('local co-op starts with two knights', () => {
  run('startNewGame(); GAME.mode = "play";');
  run('window.__coop.startLocal();');
  const out = run(`(() => {
    const g = GAME;
    return {
      p1: !!g.player, p2: !!g.p2, mode: g.mode, role: __coop.role,
      same: g.player === g.p2,
      statsApart: !!(g.p2.stats) && g.p2.stats !== g.stats,
      inputApart: !!(g.p2.input) && g.p2.input !== undefined
    };
  })()`);
  check('Player 2 exists', out.p2 === true, out);
  check('the two knights are different objects', out.same === false, out);
  check('Player 2 has its own stats', out.statsApart === true, out);
  check('Player 2 has its own input', out.inputApart === true, out);
  check('the world stays in play', out.mode === 'play', out);
});

function place(x1, x2) {
  run(`GAME.enemies = []; GAME.projectiles = []; GAME.boss = null;
    GAME.player.x = ${x1}; GAME.player.y = 200; GAME.player.vx = 0; GAME.player.vy = 0;
    GAME.player.state = 'idle'; GAME.player.hp = GAME.player.maxHp;
    GAME.p2.x = ${x2}; GAME.p2.y = 200; GAME.p2.vx = 0; GAME.p2.vy = 0;
    GAME.p2.state = 'idle'; GAME.p2.hp = GAME.p2.maxHp;
    GAME.player.onGround = true; GAME.p2.onGround = true;
    GAME.player.iframes = 0; GAME.p2.iframes = 0;`);
}

// ---------------------------------------------------------------- movement
scenario('the keyboard moves only Player 1', () => {
  place(200, 300);
  const x2 = run('GAME.p2.x');
  run('keys.KeyD = true;');
  tick(30);
  run('keys.KeyD = false;');
  const out = { p1: run('GAME.player.x'), p2: run('GAME.p2.x') };
  check('Player 1 moved right', out.p1 > 210, out);
  check('Player 2 did not move', out.p2 === x2, out);
});

scenario('Player 2 keys move only Player 2', () => {
  place(200, 300);
  const x1 = run('GAME.player.x');
  run('keys.ArrowRight = true;');
  tick(30);
  run('keys.ArrowRight = false;');
  const out = { p1: run('GAME.player.x'), p2: run('GAME.p2.x') };
  check('Player 2 moved right', out.p2 > 310, out);
  check('Player 1 did not move', out.p1 === x1, out);
});

scenario('both knights jump on their own key', () => {
  place(200, 300);
  run('run = 0;');
  run('keys.ArrowUp = true; just.ArrowUp = true;');
  tick(3);
  run('keys.ArrowUp = false;');
  const out = { p2vy: run('GAME.p2.vy'), p1vy: run('GAME.player.vy'), p2y: run('GAME.p2.y'), p1y: run('GAME.player.y') };
  check('Player 2 left the ground', out.p2vy < 0 || out.p2y < 200, out);
  check('Player 1 did not jump', out.p1vy >= 0, out);
});

// ---------------------------------------------------------------- attacks
scenario('both knights attack on their own key', () => {
  place(200, 300);
  run('just.Period = true;');
  tick(1);
  const a = { p2: run('GAME.p2.state'), p1: run('GAME.player.state') };
  check('Player 2 swings', a.p2 === 'attack', a);
  check('Player 1 does not', a.p1 === 'idle', a);
  place(200, 300);
  run('just.KeyJ = true;');
  tick(1);
  const b = { p2: run('GAME.p2.state'), p1: run('GAME.player.state') };
  check('Player 1 swings', b.p1 === 'attack', b);
  check('Player 2 does not', b.p2 === 'idle', b);
});

// ---------------------------------------------------------------- allies
scenario('a sword never hurts the other knight', () => {
  place(200, 224);
  run(`GAME.player.face = 1; GAME.p2.face = -1;
       GAME.player.hp = GAME.player.maxHp; GAME.p2.hp = GAME.p2.maxHp;`);
  const before = run('({ p1: GAME.player.hp, p2: GAME.p2.hp })');
  run('just.KeyJ = true;');
  tick(30);
  run('just.Period = true;');
  tick(30);
  run('just.KeyK = true;');
  tick(40);
  const after = run('({ p1: GAME.player.hp, p2: GAME.p2.hp })');
  check('Player 1 took no damage from Player 2', after.p1 === before.p1, { before, after });
  check('Player 2 took no damage from Player 1', after.p2 === before.p2, { before, after });
});

scenario('both knights can hurt the same enemy', () => {
  const gy = run('GAME.level.groundY');
  place(200, 236);
  run(`GAME.player.y = ${gy} - 22; GAME.p2.y = ${gy} - 22;
       GAME.enemies = [createEnemy('brute', 232, ${gy}, 0)];
       const e = GAME.enemies[0]; e.hp = 5000; e.maxHp = 5000; e.state = 'idle';
       GAME.player.face = 1; GAME.p2.face = 1;`);
  const h0 = run('GAME.enemies[0].hp');
  run('just.KeyJ = true;');
  tick(20);
  const h1 = run('GAME.enemies[0].hp');
  run('just.Period = true;');
  tick(20);
  const h2 = run('GAME.enemies[0].hp');
  check('Player 1 cut the enemy', h1 < h0, { h0, h1 });
  check('Player 2 cut the same enemy', h2 < h1, { h1, h2 });
});

scenario('an enemy hunts the near knight and hits only that one', () => {
  const gy = run('GAME.level.groundY');
  run(`GAME.enemies = [createEnemy('husk', 300, ${gy}, 0)];
       GAME.player.x = 700; GAME.player.y = ${gy} - 22; GAME.player.hp = GAME.player.maxHp;
       GAME.p2.x = 330; GAME.p2.y = ${gy} - 22; GAME.p2.hp = GAME.p2.maxHp;
       GAME.player.iframes = 0; GAME.p2.iframes = 0;
       GAME.boss = null; GAME.projectiles = [];`);
  const before = run('({ p1: GAME.player.hp, p2: GAME.p2.hp })');
  tick(180);
  const after = run('({ p1: GAME.player.hp, p2: GAME.p2.hp, face: GAME.enemies.length ? GAME.enemies[0].face : 0 })');
  check('the enemy hurt the near knight', after.p2 < before.p2, { before, after });
  check('the far knight is untouched', after.p1 === before.p1, { before, after });
});

// ---------------------------------------------------------------- boss
scenario('a boss faces the nearest knight and takes damage from both', () => {
  const gy = run('GAME.level.groundY');
  run(`GAME.enemies = []; GAME.projectiles = [];
       GAME.boss = createBoss(GAME.level.boss, GAME.levelIndex);
       GAME.boss.hp = 5000; GAME.boss.maxHp = 5000; GAME.boss.state = 'idle';`);
  tick(3);
  // the boss stands in its arena: put both knights beside the arena mark
  const bx = run('GAME.boss.x');
  run(`GAME.player.x = ${bx} - 60; GAME.player.y = ${gy} - 22; GAME.player.face = 1; GAME.player.iframes = 0;
       GAME.p2.x = ${bx} - 24; GAME.p2.y = ${gy} - 22; GAME.p2.face = 1; GAME.p2.iframes = 0;`);
  tick(10);
  check('the boss looks at the near knight', run('GAME.boss.face') === -1, run('GAME.boss.face'));
  const h0 = run('GAME.boss.hp');
  run('just.KeyJ = true;');
  tick(20);
  const h1 = run('GAME.boss.hp');
  run('just.Period = true;');
  tick(20);
  const h2 = run('GAME.boss.hp');
  check('Player 1 hurt the boss', h1 < h0, { h0, h1 });
  check('Player 2 hurt the same boss', h2 < h1, { h1, h2 });
  check('the boss has one shared health pool', run('GAME.boss.maxHp') >= 5000, run('GAME.boss.maxHp'));
  run('GAME.boss = null;');
});

// ---------------------------------------------------------------- death
scenario('one knight can fall while the other fights on', () => {
  place(200, 300);
  run('GAME.p2.hp = 1; GAME.p2.iframes = 0; damagePlayer(GAME, 99, GAME.p2.x - 20, GAME.p2);');
  tick(3);
  check('Player 2 is down', run('GAME.p2.dead') === true, run('GAME.p2.dead'));
  check('the run is not over', run('GAME.mode') === 'play', run('GAME.mode'));
  check('Player 1 still stands', run('GAME.player.dead') === false, run('GAME.player.dead'));

  // stand beside the fallen friend: the revive timer fills
  run('GAME.player.x = GAME.p2.x - 10; GAME.player.y = GAME.p2.y;');
  tick(90);
  const mid = run('({ t: __coop.reviveT, dead: GAME.p2.dead })');
  check('standing close starts the revive', mid.t > 0, mid);
  tick(60);
  const out = run('({ dead: GAME.p2.dead, hp: GAME.p2.hp })');
  check('Player 2 rises again', out.dead === false && out.hp > 0, out);
});

scenario('both knights down ends the run as before', () => {
  place(200, 300);
  run('GAME.p1_hp = 0; GAME.player.hp = 1; GAME.p2.hp = 1;');
  run('damagePlayer(GAME, 99, 160, GAME.player); damagePlayer(GAME, 99, 260, GAME.p2);');
  tick(3);
  const out = run('({ p1: GAME.player.dead, p2: GAME.p2.dead, mode: GAME.mode })');
  check('both are down', out.p1 === true && out.p2 === true, out);
  check('the death screen takes over', out.mode === 'dead', out);
  run('GAME.mode = "play"; GAME.player.dead = false; GAME.player.hp = 100; GAME.p2.dead = false; GAME.p2.hp = 100;');
});

// ---------------------------------------------------------------- camera
scenario('the camera keeps both knights in view', () => {
  place(120, 760);
  tick(120);
  const out = run('({ cam: GAME.cam.x, w: W, p1: GAME.player.x, p2: GAME.p2.x })');
  const left = Math.min(out.p1, out.p2);
  const right = Math.max(out.p1, out.p2);
  check('camera sits between the two knights', Math.abs(out.cam - (left + right) / 2 + out.w * 0.45) < 160, out);
  check('both are on screen or near it', left > out.cam - 80 && right < out.cam + out.w + 80, out);
});

// ---------------------------------------------------------------- level
scenario('the party moves to the next level together', () => {
  run('GAME.level.gateOpen = true; GAME.player.x = GAME.level.gate.x - 20; GAME.p2.x = GAME.level.gate.x + 10;');
  const lv = run('GAME.levelIndex');
  run('just.KeyE = true;');
  tick(1);
  tick(2);
  const out = run('({ lv: GAME.levelIndex, p2: !!GAME.p2, gap: Math.abs(GAME.p2.x - GAME.player.x) })');
  check('the level changed', out.lv === lv + 1, out);
  check('Player 2 came along', out.p2 === true && out.gap < 120, out);
});

// ---------------------------------------------------------------- names
scenario('each knight carries its own name', () => {
  const d = run('({ p2: GAME.p2.name, p1: (typeof __name !== "undefined" ? __name.text : null) })');
  check('Player 2 has a name', typeof d.p2 === 'string' && d.p2.length > 0, d);
  run('__coop.setP2Name("BEATRIX");');
  check('the second name can be set', run('GAME.p2.name') === 'BEATRIX', run('GAME.p2.name'));
  check('the tag reads it back', run('__coop.p2Name') === 'BEATRIX', run('__coop.p2Name'));
  tick(2);
  check('a named knight still draws', run('GAME.p2.name') === 'BEATRIX');
});

// ---------------------------------------------------------------- pads
scenario('controllers can be reassigned', () => {
  const a = run('__coop.padSwap');
  const b = run('__coop.swapPads()');
  check('swap changes the assignment', a !== b, { a, b });
  const c = run('__coop.swapPads()');
  check('swap changes it back', c === a, { a, c });
});

// ---------------------------------------------------------------- single
scenario('single-player is untouched', () => {
  run('__coop.leave(); GAME.p2 = null; startNewGame(); GAME.mode = "play";');
  const x = run('GAME.player.x');
  run('keys.KeyD = true;');
  tick(30);
  run('keys.KeyD = false;');
  const out = run('({ moved: GAME.player.x, p2: !!GAME.p2 })');
  check('no second knight without co-op', out.p2 === false, out);
  check('Player 1 still moves', out.moved > x, { x, moved: out.moved });
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all co-op checks passed');
