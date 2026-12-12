// Firearm progression and Odin buff test for Hollow Vigil.
// Run: node tools/firearmodin.js
// Every check operates on the real game functions from js/.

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
  'theme.js', 'gamepad.js', 'rift.js', 'firearms.js', 'terminator.js',
  'west.js', 'spells.js', 'valhalla.js', 'save.js', 'coop.js', 'party4.js',
  'hazards.js', 'summon.js', 'ngplus.js', 'bossscale.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}
// An event module may drop the sixth argument. The last wrapper must keep the
// attacker for the Odin check underneath it.
vm.runInContext('(function(){ const b = damageBoss; damageBoss = function (g, b2, dmg, sx, crit) { return b(g, b2, dmg, sx, crit); }; })();', sandbox, { filename: 'event-wrapper-stub.js' });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'hitcontext.js'), 'utf8'), sandbox, { filename: 'hitcontext.js' });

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
  run('try { __coop.leave(); } catch (e) {} __ng.reset(); __ng.setLevel(' + (level || 0) + '); startNewGame(); GAME.mode = "play";');
}
function equip(base, dmg, rarity, firearm) {
  return run(`(() => {
    const it = { uid: 700000 + (${rarity} * 10) + ${dmg}, kind: 'weapon', rarity: ${rarity},
      base: '${base}', name: 'TEST ${base} ${rarity}', dmg: ${dmg}, spd: 1, reach: 1 };
    ${firearm ? "it.firearm = true;" : ""}
    GAME.run.inventory.push(it);
    GAME.run.equipped.weapon = it;
    GAME.run.ma5Mag = 32;
    GAME.run.ma5Reload = 0;
    GAME.player.stam = 100;
    GAME.player.state = 'idle';
    refreshStats();
    return it;
  })()`);
}
function lastShot() {
  const n = run('GAME.projectiles.length');
  if (!n) return null;
  return run(`GAME.projectiles[${n - 1}]`);
}
function shootOnce(p2) {
  return run(`(() => {
    GAME.projectiles = [];
    const p = ${p2 ? 'GAME.p2' : 'GAME.player'};
    p.stam = 100; p.state = 'idle';
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    ${p2 ? '' : '__guns.shoot(); return GAME.projectiles.length ? GAME.projectiles[GAME.projectiles.length - 1] : null;'}
  })()`);
}
function firearmDamage(p2, coefficient, pellets) {
  return run(`__guns.damageFor(${p2 ? 'GAME.p2' : 'GAME.player'}, ${coefficient}, ${pellets || 1})`);
}
function firearmTotal(p2, coefficient, pellets) {
  return firearmDamage(p2, coefficient, pellets) * (pellets || 1);
}
function meleeDamage() {
  return run('playerDamage(GAME, false, GAME.player).dmg');
}
function killBosses(n) {
  return run(`(() => {
    for (let i = 0; i < ${n}; i++) {
      GAME.bossDefeated = false;
      GAME.level.gateOpen = false;
      GAME.boss = createBoss(GAME.level.boss, GAME.levelIndex);
      GAME.boss.state = 'idle';
      bossDie(GAME, GAME.boss);
    }
    return __ng.state().bosses;
  })()`);
}

scenario('melee keeps its old boss bonus and firearms add exactly 0.3 per boss', () => {
  fresh(0);
  equip('ma5', 18, 4, true);
  const melee0 = meleeDamage();
  const firearm0 = firearmDamage(false, 0.62);
  check('melee starts at its normal value', melee0 === 21, { melee0 });
  check('MA5 starts at its normal shot damage', firearm0 === 13, { firearm0 });

  const wins1 = killBosses(1);
  const melee1 = meleeDamage();
  const firearm1 = firearmDamage(false, 0.62);
  check('one boss gives melee its old +1', melee1 === melee0 + 1, { melee0, melee1 });
  check('one boss gives MA5 exactly +0.3', near(firearm1, firearm0 + 0.3), { firearm0, firearm1 });
  check('the profile recorded one win', wins1 === 1, wins1);

  killBosses(19);
  const melee20 = meleeDamage();
  const firearm20 = firearmDamage(false, 0.62);
  check('twenty bosses keep the melee rule', melee20 === melee0 + 20, { melee0, melee20 });
  check('twenty bosses give MA5 exactly +6', near(firearm20, firearm0 + 6), { firearm0, firearm20 });
  check('the profile recorded twenty wins', run('__ng.state().bosses') === 20);
});

scenario('the same +6 reaches all gun types and all rarities', () => {
  fresh(0);
  const guns = [
    { base: 'ma5', dmg: 18, rarity: 4, coef: 0.62, pellets: 1 },
    { base: 'shotgun', dmg: 24, rarity: 4, coef: 0.52, pellets: 6 },
    { base: 'sawedoff', dmg: 34, rarity: 4, coef: 0.62, pellets: 10 },
    { base: 'smg', dmg: 20, rarity: 0, coef: 0.52, pellets: 6 },
    { base: 'pistol', dmg: 20, rarity: 2, coef: 0.52, pellets: 6 },
    { base: 'sniper', dmg: 20, rarity: 3, coef: 0.52, pellets: 6 }
  ];
  const base = {};
  for (const g of guns) {
    equip(g.base, g.dmg, g.rarity, true);
    base[g.base] = firearmTotal(false, g.coef, g.pellets);
  }
  killBosses(20);
  for (const g of guns) {
    equip(g.base, g.dmg, g.rarity, true);
    const now = firearmTotal(false, g.coef, g.pellets);
    check(g.base + ' / rarity ' + g.rarity + ' gets +6 on the whole shot', near(now, base[g.base] + 6), { before: base[g.base], now });
  }
});

scenario('a gun found after the wins receives the whole history at once', () => {
  fresh(0);
  killBosses(20);
  equip('ma5', 18, 4, true);
  const found = firearmDamage(false, 0.62);
  check('late MA5 already has +6', near(found, 19), { found });
  equip('shotgun', 24, 4, true);
  const shotgun = firearmTotal(false, 0.52, 6);
  check('late shotgun already has +6 on the whole shot', near(shotgun, 90), { shotgun });
  check('no stored bonus was written into the gun', run('GAME.run.equipped.weapon.bonus === undefined && GAME.run.equipped.weapon.firearmBosses === undefined'));
});

scenario('NG+ keeps the lifetime firearm count', () => {
  fresh(0);
  killBosses(20);
  equip('ma5', 18, 4, true);
  const normal = firearmDamage(false, 0.62);
  for (const level of [1, 3, 10, 20]) {
    run(`__ng.setLevel(${level}); startNewGame(); GAME.mode = 'play';`);
    equip('ma5', 18, 4, true);
    const now = firearmDamage(false, 0.62);
    check('NG+' + level + ' keeps +6', near(now, normal), { normal, now });
  }
});

scenario('the firearm bonus survives save and load without duplicating', () => {
  fresh(0);
  killBosses(20);
  equip('ma5', 18, 4, true);
  const before = firearmDamage(false, 0.62);
  check('save succeeds', run('__save.saveQuiet()') === true);
  run('GAME.run = null; GAME.player = null;');
  check('load succeeds', run('__save.load()') === true);
  const after = firearmDamage(false, 0.62);
  check('loaded MA5 keeps +6 once', near(after, before), { before, after });
  check('loaded boss count is still 20', run('__ng.state().bosses') === 20);
});

scenario('Odin grants a saved per-knight 70% buff', () => {
  fresh(0);
  run('__valhalla.enter(GAME); bossDie(GAME, GAME.boss); __valhalla.stay(GAME); bossDie(GAME, GAME.boss);');
  check('the real Odin path grants the buff', run('__valhalla.buff') === 0.7, run('__valhalla.buff'));
  check('the buff is stored on the run', run('GAME.run.odinBuff') === true);
  run('loadLevel(2, false); refreshStats();');
  check('a level change keeps it', run('__valhalla.buff') === 0.7);
  equip('longsword', 40, 4, false);
  check('a weapon change keeps it', run('__valhalla.buff') === 0.7);

  const dealt = run(`(() => {
    const e = createEnemy('husk', 400, 300, 0); e.hp = 500; e.maxHp = 500;
    GAME.enemies = [e];
    damageEnemy(GAME, e, 10, 0, false, GAME.player);
    return 500 - e.hp;
  })()`);
  check('melee damage is multiplied once by 70%', dealt === 17, { dealt });
  const bossDealt = run(`(() => {
    const b = createBoss(GAME.level.boss, GAME.levelIndex); b.hp = 500; b.maxHp = 500;
    GAME.boss = b; GAME.bossDefeated = false;
    damageBoss(GAME, b, 10, 0, false, GAME.player);
    return 500 - b.hp;
  })()`);
  check('boss damage is multiplied once by 70%', bossDealt === 17, { bossDealt });
  const combined = run(`(() => {
    const b = createBoss(GAME.level.boss, GAME.levelIndex); b.hp = 500; b.maxHp = 500;
    damageBoss(GAME, b, 10, 0, false, GAME.player);
    return 500 - b.hp;
  })()`);
  check('a second hit is not double-boosted', combined === 17, { combined });

  check('save with the buff succeeds', run('__save.saveQuiet()') === true);
  run('GAME.run = null; GAME.player = null;');
  check('load with the buff succeeds', run('__save.load()') === true);
  check('the buff survives save and load', run('__valhalla.buff') === 0.7);
});

scenario('firearm progression and Odin stacking are applied once', () => {
  fresh(0);
  killBosses(20);
  equip('ma5', 18, 4, true);
  const shot = firearmDamage(false, 0.62);
  check('the gun has its +6 first', near(shot, 19), { shot });
  run('__valhalla.grant(GAME, GAME.player);');
  const boosted = run(`(() => {
    const b = createBoss(GAME.level.boss, GAME.levelIndex); b.hp = 500; b.maxHp = 500;
    damageBoss(GAME, b, ${shot}, 0, false, GAME.player);
    return 500 - b.hp;
  })()`);
  check('the 70% applies after the +6, exactly once', boosted === 32, { shot, boosted });
  run('__valhalla.clear(GAME, GAME.player);');
  const plain = run(`(() => {
    const b = createBoss(GAME.level.boss, GAME.levelIndex); b.hp = 500; b.maxHp = 500;
    damageBoss(GAME, b, ${shot}, 0, false, GAME.player);
    return 500 - b.hp;
  })()`);
  check('without the buff the gun returns to +6 only', near(plain, 19), { plain });
});

scenario('death removes only the dead knight\'s buff', () => {
  fresh(0);
  run('__valhalla.grant(GAME, GAME.player); __coop.startLocal(); __valhalla.grant(GAME, GAME.p2);');
  check('both knights have the buff', run('__valhalla.has(GAME, GAME.player) && __valhalla.has(GAME, GAME.p2)'));
  run('GAME.p2.hp = 1; damagePlayer(GAME, 999, 0, GAME.p2);');
  check('the dead knight loses it', run('__valhalla.has(GAME, GAME.p2)') === false);
  check('the living knight keeps it', run('__valhalla.has(GAME, GAME.player)') === true);
  const p1Dealt = run(`(() => {
    const e = createEnemy('husk', 400, 300, 0); e.hp = 500; e.maxHp = 500;
    GAME.enemies = [e];
    damageEnemy(GAME, e, 10, 0, false, GAME.player);
    return 500 - e.hp;
  })()`);
  check('p1 damage is still 70%', p1Dealt === 17, { p1Dealt });

  run('GAME.player.hp = 1; damagePlayer(GAME, 999, 0, GAME.player);');
  check('the last knight loses it on death', run('__valhalla.has(GAME, GAME.player)') === false);
  check('the flag is written off, not left stale', run('GAME.run.odinBuff') === false);
});

scenario('co-op gives each knight only their own firearm history and Odin buff', () => {
  fresh(0);
  killBosses(20);
  run('__coop.startLocal();');
  equip('ma5', 18, 4, true);
  const p1 = firearmDamage(false, 0.62);
  run(`(() => {
    const it = { uid: 880001, kind: 'weapon', rarity: 4, base: 'ma5', name: 'GUEST MA5', dmg: 18, spd: 1, reach: 1, firearm: true };
    GAME.p2.run = { ng: 0, boons: { hp: 0, mana: 0, dmg: 0 }, inventory: [it], equipped: { weapon: it, armor: null, relic: null, relics: [] }, gold: 0, flasks: 3, maxFlasks: 3, spells: 1 };
    GAME.p2.stats = computeStats(GAME.p2.run);
    GAME.p2.equipped = GAME.p2.run.equipped;
    GAME.p2.guestPack = null;
    __coop.useGuestPack({ stats: computeStats(GAME.p2.run), boons: { hp: 0, mana: 0, dmg: 0 }, bosses: 0, equipped: GAME.p2.run.equipped, maxHp: 100, maxMp: 70, ng: 0, slots: 1, odinBuff: false });
  })()`);
  const p2Zero = firearmDamage(true, 0.62);
  check('the host uses its 20 wins', near(p1, 19), { p1 });
  check('the guest uses its own 0 wins', near(p2Zero, 13), { p2Zero });

  run(`(() => {
    const pack = __coop.packOfRun(GAME.run);
    pack.bosses = 20;
    pack.odinBuff = true;
    __coop.useGuestPack(pack);
  })()`);
  check('a guest with 20 wins gets +6', near(firearmDamage(true, 0.62), 19));
  check('only the guest has the guest buff', run('__valhalla.has(GAME, GAME.p2)') === true && run('__valhalla.has(GAME, GAME.player)') === false);
  check('the host firearm keeps its own history', near(firearmDamage(false, 0.62), 19));
  const guestBossHit = run(`(() => {
    const b = createBoss(GAME.level.boss, GAME.levelIndex); b.hp = 500; b.maxHp = 500; GAME.boss = b;
    damageBoss(GAME, b, 10, 0, false, GAME.p2);
    return 500 - b.hp;
  })()`);
  check('an event-style wrapper keeps the guest as the attacker', guestBossHit === 17, { guestBossHit });
});

console.log('\n' + (failures ? failures + ' check(s) failed' : 'all checks passed'));
process.exit(failures ? 1 : 0);
