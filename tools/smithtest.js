// THE BLACKSMITH'S EXCLUSIVE WEAPONS, end to end, for Hollow Vigil.
// Boots the real scripts and drives each weapon through the real combat code:
// the V key starts the ability, the normal attack uses the weapon's own damage,
// the cooldown gates a second use, and every effect is measured on a real enemy.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'keymap.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js',
  'smithweapons.js', 'keep.js'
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
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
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

function arena(A, base, opts) {
  const o = opts || {};
  A.run(`(() => {
    startNewGame();
    GAME.mode = 'play';
    GAME.level.chests = [];
    GAME.boss = null;
    GAME.enemies = [];
    GAME.stats.crit = 0;
    const p = GAME.player;
    p.x = 200; p.y = GAME.level.groundY - p.h; p.vx = 0; p.vy = 0; p.onGround = true;
    p.state = 'idle'; p.face = 1; p.hp = p.maxHp;
    const it = __smith.make('${base}');
    GAME.run.inventory = [it];
    GAME.run.equipped.weapon = it;
    refreshStats();
    const n = ${o.enemies || 1};
    for (let i = 0; i < n; i++) {
      const e = createEnemy('brute', 225 + i * 70, GAME.level.groundY, 0);
      e.hp = 99999; e.maxHp = 99999; e.speed = 0; e.dmg = 0; e.h = ${o.tall ? 90 : 36}; e.w = ${o.tall ? 54 : 28};
      e.y = GAME.level.groundY - e.h;
      ${o.goblin ? 'e.goblin = true;' : ''}
      GAME.enemies.push(e);
    }
    if (${o.boss ? 'true' : 'false'}) {
      GAME.boss = createBoss({ name: 'Test Warden', ai: 'slam', hp: 99999, dmg: 4, w: 46, h: 62, x: 420, y: 226, color: '#888' }, 0);
      GAME.boss.cool = 0; GAME.boss.dmg = 0;
    }
    return true;
  })()`);
}

function ability(A, base) {
  return A.run(`(() => {
    const p = GAME.player;
    const before = GAME.enemies.reduce((n, e) => n + e.hp, 0) + (GAME.boss && !GAME.boss.dead ? GAME.boss.hp : 0);
    const hp0 = p.hp;
    just.KeyB = true;
    __tick(1/60);
    just.KeyB = false;
    for (let i = 0; i < 70; i++) __tick(1/60);
    const after = GAME.enemies.reduce((n, e) => n + e.hp, 0) + (GAME.boss && !GAME.boss.dead ? GAME.boss.hp : 0);
    return {
      before, after, dealt: before - after, hp0, hp: p.hp,
      cd: __smith.cooldown(p, '${base}'), state: p.state,
      foresight: p.foresight || 0,
      boss: GAME.boss ? { cool: GAME.boss.cool, rootT: GAME.boss.rootT || 0, slowT: GAME.boss.slowT || 0 } : null
    };
  })()`);
}

// ---------------------------------------------------------------- the shop
const SHOP = makeStore();
const shopPage = page(SHOP);

scenario('the smith has a 4-6 blade rotation and keeps Godsbane', () => {
  const A = shopPage;
  A.run('__save.create(1); __save.loadSlot(1); GAME.mode = "title"; GAME.level = null; __keep.open();');
  const first = A.run('__keep.smithStock()');
  check('four to six exclusive weapons', first.length >= 4 && first.length <= 6, first.length);
  check('every row is unique', new Set(first.map(x => x.base)).size === first.length);
  check('Godsbane is permanent stock', A.run('__keep.godsbanePrice') === 1000000);
  check('Godsbane is not in the rotation', first.every(x => x.base !== 'godsbane'));
  check('all names and prices are present', first.every(x => x.name && x.price > 0 && x.dmg > 0 && x.ability));
});

scenario('a purchase is fixed, unique and survives rotation', () => {
  const A = shopPage;
  A.run('GAME.run.gold = 2000000; __keep.openPanel("smith"); __keep.smithIndex = 1;');
  const row = A.run('__keep.smithStock()[0]');
  A.run('__keep.buySmith(1);');
  const after = A.run('({ gold: GAME.run.gold, n: GAME.run.inventory.filter(it => it && it.base === "' + row.base + '").length, owned: __keep.smithOwns("' + row.base + '") })');
  check('the price is paid once', after.gold === 2000000 - row.price, after);
  check('the weapon enters the pack once', after.n === 1, after);
  check('the weapon is permanently owned', after.owned === true);
  const again = A.run('__keep.buySmith(1)');
  check('a second purchase is refused', again === false);
  check('no duplicate was made', A.run('GAME.run.inventory.filter(it => it && it.base === "' + row.base + '").length') === 1);

  const before = A.run('__keep.smithStock().map(x => x.base).join(",")');
  A.run('__keep.close(); __keep.open();');
  const next = A.run('__keep.smithStock().map(x => x.base).join(",")');
  check('the next visit has a fresh selection', next !== before, [before, next]);
  check('the bought weapon is still owned', A.run('__save.loadSlot(1); __keep.smithOwns("' + row.base + '")') === true);
  check('the bought weapon is still in the pack', A.run('GAME.run.inventory.filter(it => it && it.base === "' + row.base + '").length') === 1);
});

scenario('a second knight sees the same stock and the same purchase', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1); GAME.mode = "title"; GAME.level = null; __keep.open();');
  const first = A.run('__keep.smithStock().map(x => x.base).join(",")');
  A.run('GAME.p2 = createPlayer(GAME);');
  const second = A.run('__keep.smithStock().map(x => x.base).join(",")');
  check('Player 2 sees the same rows', first === second, [first, second]);
  const base = A.run('__keep.smithStock()[0].base');
  A.run('GAME.run.gold = 999999; __keep.buySmith(1);');
  check('one purchase enters the shared pack once', A.run('GAME.run.inventory.filter(it => it && it.base === "' + base + '").length') === 1);
  check('Player 2 can use the bought blade', A.run('__smith.owns("' + base + '")') === true);
});

scenario('saving inside the Keep does not reroll the stock', () => {
  const A = shopPage;
  const before = A.run('__keep.smithStock().map(x => x.base).join(",")');
  A.run('__save.saveKeep(); __tick(1/60);');
  const after = A.run('__keep.smithStock().map(x => x.base).join(",")');
  check('the stock is unchanged by a save', after === before, [before, after]);
});

scenario('a purchase survives a reload and a new run', () => {
  const A = shopPage;
  const bought = A.run('__smith.owned()[0]');
  A.run('__keep.close();');
  const B = page(SHOP);
  B.run('__save.loadSlot(1); __keep.open();');
  check('completion is owned after a reload', B.run('__keep.smithOwns("' + bought + '")') === true);
  B.run('GAME.mode = "play"; startNewGame();');
  check('the permanent blade returns on a new run', B.run('GAME.run.inventory.filter(it => it && it.base === "' + bought + '").length') === 1);
});

// ---------------------------------------------------------------- every weapon
scenario('all nineteen weapons have a real appearance and a normal attack', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  const data = A.run('__smith.bases().map(base => ({ base, d: __smith.data(base) }))');
  check('nineteen registered', data.length === 19, data.length);
  const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'weaponskin.js'), 'utf8');
  for (const row of data) {
    check(row.base + ' has a weapon case', source.indexOf("case '" + row.base + "':") >= 0);
  }
  check('the shovel case is a shovel', source.indexOf("case 'shovel':") >= 0 && source.indexOf("rect(sx, -5, 10, 10") >= 0);
  for (const row of data) {
    arena(A, row.base);
    const out = A.run(`(() => {
      const p = GAME.player;
      p.face = 1;
      just.KeyJ = true; __tick(1/60); just.KeyJ = false;
      for (let i = 0; i < 30; i++) __tick(1/60);
      const e = GAME.enemies[0];
      return { hit: e.hp < 99999, last: p.lastAttack ? p.lastAttack.dmg : 0, state: p.state };
    })()`);
    check(row.base + ' normal attack hits', out.hit === true, out);
    check(row.base + ' base damage is ' + row.d.dmg, row.d.dmg === A.run('__smith.make("' + row.base + '").dmg'));
  }
});

scenario('every ability uses its own damage, cooldown and one-hit rules', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  const cases = [
    ['frostmourne', 450, 0], ['yamato', 700, 0], ['excalibur', 1400, 0],
    ['dragonslayer', 1600, 0], ['chaoseater', 850, 0], ['soulcalibur', 750, 0],
    ['thunderfury', 1650, 3], ['masamune', 1350, 0], ['soulreaver', 800, 0],
    ['monado', 0, 0], ['alucard', 650, 0], ['grass', 450, 0],
    ['sandslicer', 800, 0], ['anduril', 950, 0], ['prismere', 600, 0],
    ['sting', 700, 0], ['fool', 0, 0], ['shovel', 700, 0]
  ];
  for (const row of cases) {
    const base = row[0], want = row[1], extra = row[2];
    const opts = {};
    if (base === 'thunderfury') opts.enemies = 4;
    if (base === 'prismere') opts.tall = true;
    if (base === 'sting') opts.goblin = true;
    if (base === 'grass' || base === 'sandslicer' || base === 'dragonslayer') opts.boss = true;
    if (base === 'frostmourne' || base === 'soulreaver' || base === 'alucard') opts.lowHp = true;
    arena(A, base, opts);
    if (opts.lowHp) A.run('GAME.player.hp = 40;');
    const out = ability(A, base);
    if (base === 'fool') check('fool damage is 100, 500 or 1000', [100, 500, 1000].indexOf(out.dealt) >= 0, out);
    else check(base + ' deals ' + want + ' once', out.dealt === want, out);
    check(base + ' starts a real cooldown', out.cd > 0, out.cd);
    if (opts.lowHp) check(base + ' heals from the damage', out.hp > out.hp0, [out.hp0, out.hp]);
    if (base === 'monado') check('Monado grants five seconds of foresight', out.foresight > 3.9 && out.foresight <= 5, out.foresight);
    if (opts.boss) {
      check(base + ' never roots the boss', (!out.boss || (!out.boss.rootT && !out.boss.slowT)) === true, out.boss);
      check(base + ' only briefly delays the boss', !out.boss || out.boss.cool <= 0.8, out.boss);
    }
    // a second press inside the cooldown must do nothing
    const again = A.run(`(() => {
      const before = GAME.enemies.reduce((n,e)=>n+e.hp,0) + (GAME.boss && !GAME.boss.dead ? GAME.boss.hp : 0);
      just.KeyB = true; __tick(1/60); just.KeyB = false;
      for (let i = 0; i < 12; i++) __tick(1/60);
      const after = GAME.enemies.reduce((n,e)=>n+e.hp,0) + (GAME.boss && !GAME.boss.dead ? GAME.boss.hp : 0);
      return before - after;
    })()`);
    check(base + ' cannot spam through the cooldown', again === 0, again);
  }
});

scenario('Chronicle Blade repeats the last hit at half damage', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  arena(A, 'chronicle');
  A.run('just.KeyJ = true; __tick(1/60); just.KeyJ = false; for (let i = 0; i < 45; i++) __tick(1/60); GAME.player.state = "idle";');
  const last = A.run('GAME.player.lastAttack && GAME.player.lastAttack.dmg');
  const pre = A.run('({ state: GAME.player.state, cd: GAME.player.abilityCd, dead: GAME.player.dead, stam: GAME.player.stam, x: GAME.player.x, face: GAME.player.face })');
  const out = ability(A, 'chronicle');
  check('the echo is half the previous hit', out.dealt === Math.round(last * 0.5), [last, out.dealt, out.state, out.cd, pre]);
  check('the echo starts a real cooldown', out.cd > 0, out.cd);
  check('the ability is on a keyboard key', A.run('__keys.binds.ability') === 'KeyB', A.run('__keys.binds.ability'));
  check('the ability is on the controller', fs.readFileSync(path.join(__dirname, '..', 'js', 'gamepad.js'), 'utf8').indexOf('ability: 10') >= 0);
});

scenario('the shop never rolls an exclusive weapon as ordinary loot', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  const bases = A.run('__smith.bases()');
  let found = [];
  for (let i = 0; i < 3000; i++) {
    const it = A.run('makeItem("weapon", 20, 1)');
    if (bases.indexOf(it.base) >= 0) found.push(it.base);
  }
  check('three thousand drops contain no exclusive base', found.length === 0, found.slice(0, 3));
});

scenario('the weapon catalogue keeps the exact prices and damage', () => {
  const A = page(makeStore());
  A.run('__save.create(1); __save.loadSlot(1);');
  const want = {
    frostmourne: [950, 75000], yamato: [850, 55000], excalibur: [1100, 85000],
    dragonslayer: [1000, 65000], chaoseater: [900, 45000], soulcalibur: [1050, 80000],
    thunderfury: [980, 70000], masamune: [900, 60000], soulreaver: [920, 65000],
    monado: [800, 40000], alucard: [780, 35000], grass: [620, 12000],
    sandslicer: [700, 30000], anduril: [820, 45000], prismere: [550, 8000],
    chronicle: [580, 10000], sting: [420, 3000], fool: [350, 5000], shovel: [400, 3500]
  };
  for (const base in want) {
    const d = A.run('__smith.data("' + base + '")');
    check(base + ' damage is fixed', d && d.dmg === want[base][0], d && d.dmg);
    check(base + ' price is fixed', d && d.price === want[base][1], d && d.price);
  }
  const desc = A.run('__smith.data("shovel").desc');
  check('the shovel description is exact', desc === 'Some knights will use anything.', desc);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL BLACKSMITH CHECKS PASSED'));
process.exit(failures ? 1 : 0);
