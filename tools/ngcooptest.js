// Co-op New Game+ compatibility test for Hollow Vigil.
// The host's cycle drives the world and boss tier. Each character keeps its
// own cycle, relic slots, gear and save. Run: node tools/ngcooptest.js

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
  querySelector: () => null,
  addEventListener: noop,
  head: { appendChild: noop },
  body: { dataset: {}, classList: { add: noop, remove: noop }, appendChild: noop }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.clearTimeout = clearTimeout;
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [], userAgent: 'node' };
sandbox.Peer = function () {
  this.on = (event, fn) => { this['_' + event] = fn; };
  this.connect = () => ({ on: noop, send: noop, close: noop, open: true });
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'party4.js', 'hazards.js', 'summon.js', 'ngplus.js', 'bossscale.js'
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
    console.log('  FAIL threw :: ' + e.message + '\n         ' + (e.stack || '').split('\n').slice(1, 3).join('\n         '));
  }
}
const run = code => vm.runInContext(code, sandbox);
const near = (a, b) => Math.abs(a - b) < 1e-9;

function fresh(level) {
  run('__ng.setLevel(' + level + '); startNewGame(); GAME.mode = "play";');
}

scenario('a character unlocks one relic slot per owned cycle', () => {
  for (let n = 0; n <= 3; n++) {
    fresh(n);
    const out = run('({ slots: relicSlotsFor(GAME.run), runNg: GAME.run.ng, ng: __ng.level() })');
    check('NG+' + n + ' has ' + Math.min(4, n + 1) + ' slot(s)', out.slots === Math.min(4, n + 1), out);
    check('the run records its own cycle', out.runNg === n && out.ng === n, out);
  }
  fresh(10);
  check('NG+10 keeps four slots', run('relicSlotsFor(GAME.run)') === 4);
});

scenario('four relics equip together and the extra one replaces the last slot', () => {
  fresh(3);
  const out = run(`(() => {
    const made = ['heartstone','bloodstone','emberheart','ironskin','holloweye'].map((id, i) => makeRelicOf(id, 0));
    for (const it of made) { GAME.run.inventory.push(it); equipItem(GAME, it); }
    return {
      count: relicList(GAME.run).length,
      first: GAME.run.equipped.relic && GAME.run.equipped.relic.base,
      last: relicList(GAME.run)[3] && relicList(GAME.run)[3].base,
      maxHp: GAME.player.maxHp,
      slots: relicSlotsFor(GAME.run)
    };
  })()`);
  check('four relics fit at NG+3', out.slots === 4 && out.count === 4, out);
  check('the extra relic replaces the last slot', out.last === 'holloweye', out);
  check('only the HP relic adds ordinary health', out.maxHp === 200, out);
});

scenario('all host and guest cycles keep their own side', () => {
  const combos = [[0, 0], [10, 0], [0, 10], [3, 1], [20, 0], [0, 20]];
  for (const [host, guest] of combos) {
    fresh(guest);
    run('__coop.setHostWorld(' + host + ');');
    const out = run(`(() => {
      const b = createBoss(LEVELS[0].boss, 0);
      return { world: __ng.worldLevel(), personal: __ng.level(), tier: b.ngTier,
        slots: relicSlotsFor(GAME.run), hp: b.maxHp };
    })()`);
    check('host NG+' + host + ' / guest NG+' + guest + ' uses the host world', out.world === host, out);
    check('host NG+' + host + ' / guest NG+' + guest + ' keeps the guest cycle', out.personal === guest, out);
    check('host NG+' + host + ' / guest NG+' + guest + ' uses the host boss tier', out.tier === Math.min(20, host), out);
    check('host NG+' + host + ' / guest NG+' + guest + ' keeps guest relic slots', out.slots === Math.min(4, guest + 1), out);
  }
  run('__coop.setHostWorld(null);');
});

scenario('a guest pack keeps its own cycle and four slots in a lower world', () => {
  fresh(10);
  const pack = run('__coop.packOfRun()');
  check('the pack is NG+10', pack && pack.ng === 10 && pack.slots === 4, pack);
  fresh(0);
  const low = run('__coop.packOfRun()');
  check('a lower character still has one slot', low.ng === 0 && low.slots === 1, low);
  // host world at NG+0, guest character at NG+10
  run('__ng.setLevel(10); __coop.setHostWorld(0);');
  check('the world is the host cycle', run('__ng.worldLevel()') === 0);
  check('the guest keeps its own cycle', run('__ng.level()') === 10);
  const b = run('createBoss(LEVELS[0].boss, 0)');
  check('the boss uses the host tier', b.ngTier === 0 && b.ngMoves.length === 0, { tier: b.ngTier, moves: b.ngMoves });
  check('the boss keeps the host scaling', near(b.maxHp, 280), b.maxHp);
});

scenario('a high host world is not lowered for a new guest', () => {
  run('__ng.setLevel(0); __coop.setHostWorld(10);');
  const b = run('createBoss(LEVELS[0].boss, 0)');
  check('the boss uses the host NG+10 tier', b.ngTier === 10, b.ngTier);
  check('the boss lists the moves unlocked by NG+10', b.ngMoves.indexOf('volley') >= 0 && b.ngMoves.indexOf('rain') >= 0, b.ngMoves);
  check('the boss uses NG+10 health scaling', near(b.maxHp, 280 * Math.pow(1.03, 10)), b.maxHp);
  check('the guest cycle did not change', run('__ng.level()') === 0);
});

scenario('boss evolution stops at NG+20, while difficulty keeps its own curve', () => {
  run('__coop.setHostWorld(20);');
  const b20 = run('createBoss(LEVELS[0].boss, 0)');
  run('__coop.setHostWorld(21);');
  const b21 = run('createBoss(LEVELS[0].boss, 0)');
  check('NG+20 is fully evolved', b20.ngTier === 20 && b20.ngMoves.length === 4, b20.ngMoves);
  check('NG+21 keeps the NG+20 move set', b21.ngTier === 20 && b21.ngMoves.length === 4, b21.ngMoves);
  check('NG+21 is still harder by the existing scaling', b21.maxHp > b20.maxHp, { b20: b20.maxHp, b21: b21.maxHp });
});

scenario('the host knight receives the guest pack without touching the host run', () => {
  fresh(0);
  run('__coop.startLocal();');
  const guestPack = run(`(() => {
    const run = JSON.parse(JSON.stringify(GAME.run));
    run.ng = 3;
    run.boons.hp = 50;
    const w = makeWeaponOf('axe', 4, 0);
    const a = makeArmorOf('plate', 4, 0);
    const r1 = makeRelicOf('heartstone', 0);
    const r2 = makeRelicOf('ironskin', 0);
    run.inventory.push(w, a, r1, r2);
    run.equipped.weapon = w;
    run.equipped.armor = a;
    setEquippedRelics(run, [r1, r2]);
    return __coop.packOfRun(run);
  })()`);
  const before = run('({ gold: GAME.run.gold, inv: GAME.run.inventory.length, hp: GAME.run.boons.hp })');
  run('__coop.useGuestPack(' + JSON.stringify(guestPack) + ');');
  const after = run(`({
    gold: GAME.run.gold, inv: GAME.run.inventory.length, hp: GAME.run.boons.hp,
    p2Weapon: GAME.p2.equipped.weapon && GAME.p2.equipped.weapon.base,
    p2Relics: relicList({ equipped: GAME.p2.equipped }).length,
    p2Max: GAME.p2.maxHp, p2Slots: GAME.p2.slots, p2Ng: GAME.p2.ng
  })`);
  check('the host run is not overwritten', after.gold === before.gold && after.inv === before.inv && after.hp === before.hp, { before, after });
  check('the guest wears its own weapon', after.p2Weapon === 'axe', after);
  check('the guest brings both relic slots', after.p2Relics === 2 && after.p2Slots === 4, after);
  check('the guest brings its own NG+ and health', after.p2Ng === 3 && after.p2Max === 268, after);
});

scenario('leaving a room restores the exact home character', () => {
  fresh(4);
  run(`GAME.run.gold = 321; GAME.run.inventory.push(makeRelicOf('heartstone', 0));
    GAME.levelIndex = 2; __coop.rememberHome();`);
  const before = run('({ gold: GAME.run.gold, ng: GAME.run.ng, level: GAME.levelIndex, inv: GAME.run.inventory.length })');
  run('GAME.run.gold = 1; GAME.run.ng = 0; GAME.levelIndex = 0;');
  run('__coop.returnHome();');
  const after = run('({ gold: GAME.run.gold, ng: GAME.run.ng, level: GAME.levelIndex, inv: GAME.run.inventory.length })');
  check('gold comes back', after.gold === before.gold, { before, after });
  check('the personal cycle comes back', after.ng === before.ng, { before, after });
  check('the home level comes back', after.level === before.level, { before, after });
  check('the inventory comes back', after.inv === before.inv, { before, after });
});

scenario('leaving and joining again does not duplicate the character', () => {
  fresh(2);
  run(`GAME.run.gold = 88; GAME.run.inventory.push(makeRelicOf('heartstone', 0));
    __coop.rememberHome(); __coop.returnHome(); __coop.rememberHome(); __coop.returnHome();`);
  const out = run('({ gold: GAME.run.gold, ng: GAME.run.ng, inv: GAME.run.inventory.length, slots: relicSlotsFor(GAME.run) })');
  check('the second return keeps the same gold', out.gold === 88, out);
  check('the second return keeps the cycle', out.ng === 2, out);
  check('the second return does not duplicate gear', out.inv === 3, out);
  check('the second return keeps three slots', out.slots === 3, out);
});

scenario('hosting keeps the host run and its world cycle', () => {
  fresh(7);
  run('GAME.run.gold = 77; GAME.mode = "play";');
  run('__coop.host("abc");');
  const out = run('({ role: __coop.role, gold: GAME.run.gold, ng: GAME.run.ng, world: __coop.worldNg })');
  check('the host is hosting', out.role === 'host', out);
  check('hosting does not start a new run', out.gold === 77, out);
  check('the host world uses the host cycle', out.world === 7, out);
  run('__coop.leave();');
});

scenario('saving and loading keep the run cycle and all worn relics', () => {
  fresh(3);
  run(`GAME.mode = "play";
    [makeRelicOf('heartstone',0), makeRelicOf('ironskin',0), makeRelicOf('emberheart',0), makeRelicOf('swiftband',0)]
      .forEach(it => { GAME.run.inventory.push(it); equipItem(GAME, it); });
    GAME.run.gold = 456; __save.save();`);
  const saved = run('({ ng: GAME.run.ng, relics: relicList(GAME.run).length, slots: relicSlotsFor(GAME.run), gold: GAME.run.gold })');
  run('GAME.run.ng = 0; GAME.run.inventory.length = 0; GAME.run.gold = 0; __save.load();');
  const loaded = run('({ ng: GAME.run.ng, relics: relicList(GAME.run).length, slots: relicSlotsFor(GAME.run), gold: GAME.run.gold })');
  check('the save keeps NG+3 slots', saved.slots === 4 && loaded.slots === 4, { saved, loaded });
  check('the save keeps all four relics', loaded.relics === 4, loaded);
  check('the save keeps the cycle', loaded.ng === 3, loaded);
  check('the save keeps the gold', loaded.gold === 456, loaded);
});

console.log(failures ? '\nFAILED ' + failures + ' CHECK(S)' : '\nALL CO-OP NEW GAME+ CHECKS PASSED');
process.exit(failures ? 1 : 0);
