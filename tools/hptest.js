// Player health cap and relic health test for Hollow Vigil.
// Proves the 300 HP cap, the explicit relic exception, safe recalculation, and
// independent co-op health. Run: node tools/hptest.js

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
  'party4.js', 'hazards.js', 'summon.js', 'bossscale.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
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

scenario('ordinary health stops at 300', () => {
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.boons.hp = 1000; GAME.player.hp = 999; refreshStats();');
  const out = run('({ max: GAME.player.maxHp, hp: GAME.player.hp, cap: MAX_HP_CAP })');
  check('the cap is 300', out.cap === 300, out);
  check('ordinary upgrades cannot pass 300', out.max === 300, out);
  check('current health is capped too', out.hp === 300, out);

  run('GAME.run.boons.hp = 1000; GAME.player.maxHp = 500; GAME.player.hp = 500; refreshStats();');
  const old = run('({ max: GAME.player.maxHp, hp: GAME.player.hp })');
  check('an old 500 HP character becomes 300', old.max === 300 && old.hp === 300, old);
});

scenario('an explicit HP relic raises the cap', () => {
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.boons.hp = 300; refreshStats(); GAME.player.hp = GAME.player.maxHp;');
  const before = run('({ max: GAME.player.maxHp, hp: GAME.player.hp })');
  check('the base is at the cap', before.max === 300 && before.hp === 300, before);
  check('the Heartstone is a real relic with an HP effect', run("RELIC_BASE.some(b => b.id === 'heartstone' && b.effect === 'maxHp')") === true);

  run(`window.__hpRelic = makeRelicOf('heartstone', 0);
    GAME.run.inventory.push(window.__hpRelic);
    equipItem(GAME, window.__hpRelic);`);
  const worn = run('({ max: GAME.player.maxHp, hp: GAME.player.hp, relic: GAME.run.equipped.relic && GAME.run.equipped.relic.base })');
  check('the relic adds its 100 HP', worn.max === 400, worn);
  check('wearing it does not heal', worn.hp === 300, worn);
  check('the relic is equipped', worn.relic === 'heartstone', worn);

  run('GAME.player.hp = 350; refreshStats();');
  const high = run('({ max: GAME.player.maxHp, hp: GAME.player.hp })');
  check('health can use the relic room', high.max === 400 && high.hp === 350, high);

  run('GAME.run.equipped.relic = null; refreshStats();');
  const off = run('({ max: GAME.player.maxHp, hp: GAME.player.hp })');
  check('unequipping removes the bonus', off.max === 300, off);
  check('health is clamped to the new maximum', off.hp === 300, off);

  run('equipItem(GAME, window.__hpRelic);');
  const again = run('({ max: GAME.player.maxHp, hp: GAME.player.hp })');
  check('re-equipping restores the bonus', again.max === 400, again);
  check('re-equipping grants no free healing', again.hp === 300, again);
});

scenario('multiple HP relics add once per equipped item', () => {
  const out = run(`maxHpFor({ boons: { hp: 0 }, equipped: { relic: null,
    relics: [{ kind: 'relic', effect: 'maxHp', v: 20 }, { kind: 'relic', maxHp: 30 }] } })`);
  check('two explicit HP relics add together', out === 150, out);
});

scenario('ordinary equipment cannot pass the cap', () => {
  run('startNewGame(); GAME.mode = "play";');
  run(`GAME.run.boons.hp = 1000; var armor = makeArmorOf('plate', 4, 0);
    GAME.run.inventory.push(armor); equipItem(GAME, armor); refreshStats();`);
  const out = run('({ max: GAME.player.maxHp, armor: GAME.player.stats.maxHp })');
  check('armour HP stays under the cap', out.max === 300, out);
});

scenario('other relics do not touch maximum health', () => {
  run('startNewGame(); GAME.mode = "play";');
  run(`GAME.run.boons.hp = 300; refreshStats();
    window.__otherRelic = makeRelicOf('bloodstone', 0);
    GAME.run.inventory.push(window.__otherRelic);
    equipItem(GAME, window.__otherRelic);`);
  const out = run('({ max: GAME.player.maxHp, cap: MAX_HP_CAP })');
  check('a non-HP relic keeps the cap', out.max === 300 && out.cap === 300, out);
});

scenario('healing respects the current maximum', () => {
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.player.hp = GAME.player.maxHp - 10; healPlayer(GAME, 999);');
  const out = run('({ hp: GAME.player.hp, max: GAME.player.maxHp })');
  check('healing stops at maximum', out.hp === out.max, out);
});

scenario('saving and loading keep the relic health', () => {
  run('__save.create(1); GAME.mode = "play";');
  run(`GAME.run.boons.hp = 300;
    window.__hpRelic = makeRelicOf('heartstone', 0);
    GAME.run.inventory.push(window.__hpRelic);
    equipItem(GAME, window.__hpRelic);
    GAME.player.hp = 320;
    __save.save();`);
  run('__save.load(); GAME.mode = "play";');
  const out = run('({ max: GAME.player.maxHp, hp: GAME.player.hp, relic: GAME.run.equipped.relic && GAME.run.equipped.relic.base })');
  check('the relic survives the save', out.relic === 'heartstone', out);
  check('the saved maximum is restored', out.max === 400, out);
  check('the saved current HP is restored', out.hp === 320, out);
});

scenario('co-op health is independent', () => {
  run('startNewGame(); GAME.mode = "play"; __coop.startLocal();');
  run('GAME.run.boons.hp = 300; refreshStats(); GAME.player.hp = GAME.player.maxHp; GAME.p2.hp = GAME.p2.maxHp;');
  const base = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp })');
  check('both start at the cap', base.p1 === 300 && base.p2 === 300, base);

  run(`window.__hpRelic = makeRelicOf('heartstone', 0);
    GAME.run.inventory.push(window.__hpRelic);
    equipItem(GAME, window.__hpRelic, GAME.player);`);
  const apart = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp, p1hp: GAME.player.hp, p2hp: GAME.p2.hp })');
  check('Player 1 gains the relic health', apart.p1 === 400, apart);
  check('Player 2 does not gain it', apart.p2 === 300, apart);
  check('Player 1 is not healed by the relic', apart.p1hp === 300, apart);

  run('GAME.run.equipped.relic = null; refreshStats();');
  const back = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp, p1hp: GAME.player.hp })');
  check('removing it lowers only Player 1', back.p1 === 300 && back.p2 === 300, back);
  check('Player 1 health is clamped', back.p1hp <= 300, back);
});

scenario('four-knight packs keep their health separate', () => {
  run('startNewGame(); GAME.mode = "play"; __party.add(2); __party.add(3);');
  run('GAME.run.boons.hp = 300; refreshStats(); GAME.player.hp = GAME.player.maxHp; GAME.p2.hp = GAME.p2.maxHp; GAME.p3.hp = GAME.p3.maxHp;');
  const base = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp, p3: GAME.p3.maxHp })');
  check('three knights start at the cap', base.p1 === 300 && base.p2 === 300 && base.p3 === 300, base);

  run(`window.__hpRelic = makeRelicOf('heartstone', 0);
    GAME.p2.run.inventory.push(window.__hpRelic);
    equipItem(GAME, window.__hpRelic, GAME.p2);`);
  const out = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp, p3: GAME.p3.maxHp, p1hp: GAME.player.hp, p2hp: GAME.p2.hp, p3hp: GAME.p3.hp })');
  check('only Player 2 gains the relic health', out.p1 === 300 && out.p2 === 400 && out.p3 === 300, out);
  check('the other knights are not healed', out.p1hp === 300 && out.p3hp === 300, out);
  check('Player 2 is not healed by the relic', out.p2hp === 300, out);

  run('GAME.p2.run.equipped.relic = null; refreshStats();');
  const back = run('({ p1: GAME.player.maxHp, p2: GAME.p2.maxHp, p3: GAME.p3.maxHp })');
  check('removing Player 2 relic leaves all three at the cap', back.p1 === 300 && back.p2 === 300 && back.p3 === 300, back);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL HEALTH CAP CHECKS PASSED');
