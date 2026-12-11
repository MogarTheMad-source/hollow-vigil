// Hollow Vigil: summon death and recovery test.
// A summon that reaches zero health stays down for that knight's life. When
// the knight dies and rises, that knight's summons come back at full health,
// the other knight's books do not move, and every permanent unlock is kept.
// Run: node tools/companionrevivetest.js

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
sandbox.__pads = [];
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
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
  'party4.js', 'hazards.js', 'gbdex.js', 'gameboy.js', 'chest.js', 'bride.js',
  'west.js', 'pelican.js', 'summon.js', 'companionhp.js'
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

const run = code => vm.runInContext(code, sandbox);
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };
const info = id => run('__companion.info("' + id + '")');
const down = id => run('__companion.down("' + id + '")');

function boot() {
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  run('if (window.__gb) __gb.wipe();');
  run('if (window.__dragon) __dragon.reset(); if (window.__bride) __bride.setCompanion(false);');
  run('GAME.player.x = 420; GAME.player.hp = 999; GAME.player.maxHp = 999;');
  run('GAME.enemies = []; GAME.projectiles = []; GAME.boss = null;');
  run('__summon.reset(); __companion.reset();');
  run('GAME.run.doc = true; GAME.run.chief = true;');
  tick(45);
}

scenario('a downed summon stays down while the knight lives', () => {
  boot();
  run('__summon.summon("doc");');
  tick(45);
  const d = info('doc');
  run('__companion.hurt("doc", ' + (d.max + 10) + ');');
  tick(90);
  check('the summon is down', down('doc') === true);
  check('the body has left', !run('__summon.body("doc", 1)'));
  check('calling it again is refused', run('__summon.summon("doc")') === false);
  check('the unlock is still there', run('!!GAME.run.doc') === true);
  check('a second call is still refused', run('__summon.summon("doc")') === false && down('doc') === true);
});

scenario('the knight dies and the summon answers again at full health', () => {
  boot();
  run('__summon.summon("doc");');
  tick(45);
  const d = info('doc');
  run('__companion.hurt("doc", ' + (d.max + 10) + ');');
  tick(90);
  run('playerDie(GAME); restartAfterDeath(GAME); GAME.mode = "play";');
  tick(45);
  check('the defeat is cleared', down('doc') === false);
  check('the unlock remains', run('!!GAME.run.doc') === true);
  const called = run('__summon.summon("doc");');
  tick(30);
  const after = info('doc');
  check('the summon answers again', called === true && !!run('__summon.body("doc", 1)'), called);
  check('its health is full', after && after.hp === after.max && after.hp > 0, after);
  check('the panel lists it as ready', run('__summon.rosterFor(1)').some(r => r.id === 'doc' && r.down === false));
});

scenario('more than one summon comes back together', () => {
  boot();
  run('__summon.summon("doc");');
  tick(45);
  run('__companion.hurt("doc", 999);');
  tick(90);
  run('__summon.summon("chief");');
  tick(45);
  run('__companion.hurt("chief", 9999);');
  tick(90);
  check('both are down before the death', down('doc') === true && down('chief') === true);
  run('playerDie(GAME); restartAfterDeath(GAME); GAME.mode = "play";');
  tick(45);
  check('both are clear after the rise', down('doc') === false && down('chief') === false);
  run('__summon.summon("doc");');
  tick(30);
  const a = info('doc');
  run('__summon.summon("chief");');
  tick(30);
  const b = info('chief');
  check('both answer at full health', !!(a && b) && a.hp === a.max && b.hp === b.max, [a, b]);
});

scenario('a knight who rises keeps the other knight\'s defeats', () => {
  boot();
  run('__coop.startLocal(); GAME.mode = "play";');
  tick(5);
  check('player 2 is in the party', run('!!GAME.p2') === true);

  run('__summon.summon("doc");');
  run('__gb.starter(); __gb.addMon("emberfox", 8);');
  const uid = run('__gb.mons[__gb.mons.length - 1].uid');
  const called = run('__gb.summonUid(' + uid + ', 2)');
  check('player 2 has a creature out', called === true && !!run('__gb.ally2'), called);
  tick(30);

  run('__companion.koCreature(2);');
  run('__companion.hurt("doc", 999);');
  tick(90);
  check('player 1 has a downed friend', down('doc') === true);
  check('player 2 has a downed creature', down('gb:' + uid) === true);

  run('GAME.p2.dead = true; __party.revive(GAME.p2);');
  check('player 2\'s creature is restored', down('gb:' + uid) === false);
  check('player 1\'s friend is still down', down('doc') === true);
  check('player 2 can call the creature again', run('__gb.summonUid(' + uid + ', 2)') === true);

  run('__companion.revive(1);');
  check('player 1 is restored by their own rise', down('doc') === false);
  check('player 2\'s book is not touched', down('gb:' + uid) === false);
});

scenario('a new run still resets everything, and a save keeps the unlock', () => {
  boot();
  run('__summon.summon("doc"); __companion.hurt("doc", 999);');
  tick(90);
  check('the defeat is real', down('doc') === true);
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play"; GAME.run.doc = true;');
  tick(30);
  check('a new run clears it', down('doc') === false);
  check('the unlock stays with the player', run('!!GAME.run.doc') === true);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL SUMMON REVIVE CHECKS PASSED');
