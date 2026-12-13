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

scenario('boot + title', () => {
  check('game object exposed', !!game());
  check('starts on title', game().mode === 'title', game().mode);
  run('__tick(1/60); __tick(1/60);');
  check('title renders without error', true);
});

scenario('new game', () => {
  run('__pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true;');   // the events have their own scenarios
  run('just.Enter = true; __tick(1/60);');
  const g = game();
  check('mode is play', g.mode === 'play', g.mode);
  check('level 0 loaded', g.levelIndex === 0);
  check('13 levels defined', run('LEVEL_TOTAL') === 13, run('LEVEL_TOTAL'));
  check('starter kit equipped', !!g.run.equipped.weapon && !!g.run.equipped.armor);
  check('player has full hp', g.player.hp === g.player.maxHp, [g.player.hp, g.player.maxHp]);
  check('3 flasks', g.run.flasks === 3 && g.run.maxFlasks === 3);
  check('boss not spawned yet', !g.boss);
});

scenario('movement + jumping', () => {
  const startX = game().player.x;
  run('keys.KeyD = true; for (let i = 0; i < 90; i++) __tick(1/60); keys.KeyD = false;');
  check('player ran right', game().player.x > startX + 80, [startX, game().player.x]);
  // level 1 now has ledges over the courtyard: jump from a clear patch of floor
  run('__game.player.x = 60; __game.player.y = __game.level.groundY - __game.player.h; __game.player.vx = 0; __game.player.vy = 0;');
  run('keys.Space = true; just.Space = true; for (let i = 0; i < 12; i++) __tick(1/60); keys.Space = false;');
  check('player left the ground', game().player.y < game().level.groundY - 60, game().player.y);
  run('for (let i = 0; i < 90; i++) __tick(1/60);');
  check('player landed on a surface', game().player.onGround === true, [game().player.y, game().player.onGround]);
});

scenario('combat: kills an enemy and pays gold', () => {
  run(`(() => {
    const g = __game;
    const e = g.enemies[0];
    g.player.x = e.x - 20; g.player.y = e.y; g.player.face = 1;
    g.player.stam = 100;
    const goldBefore = g.run.gold;
    for (let i = 0; i < 180; i++) {
      g.player.face = e.x > g.player.x ? 1 : -1;
      just.KeyJ = true;
      __tick(1/60);
    }
    globalThis.__combat = { goldBefore, goldAfter: g.run.gold, alive: !e.dead };
  })()`);
  const c = sandbox.__combat;
  check('enemy took damage', !c.alive, c);
  check('gold awarded', c.goldAfter > c.goldBefore, c);
});

scenario('chest loot', () => {
  run(`(() => {
    const g = __game;
    const c = g.level.chests.find(ch => !ch.opened);
    g.player.x = c.x - 4; g.player.y = c.y - 8; g.player.vx = 0; g.player.vy = 0;
    const before = g.run.inventory.length;
    just.KeyE = true;
    __tick(1/60);
    globalThis.__chest = { before, after: g.run.inventory.length, opened: c.opened, item: c.item && c.item.name };
  })()`);
  const c = sandbox.__chest;
  check('chest opened', c.opened, c);
  check('item added to inventory', c.after === c.before + 1, c);
});

scenario('build menu + equip', () => {
  run(`(() => {
    const g = __game;
    g.run.inventory.push(makeItem('weapon', 6, 0));
    const before = g.stats.dmg;
    just.Tab = true; __tick(1/60);
    const modeOpen = g.mode;
    const w = g.run.inventory.filter(i => i.kind === 'weapon').pop();
    equipItem(g, w);
    just.Tab = true; __tick(1/60);
    globalThis.__build = { modeOpen, modeAfter: g.mode, before, after: g.stats.dmg, name: w.name };
  })()`);
  const b = sandbox.__build;
  check('build menu opens', b.modeOpen === 'build', b);
  check('build menu closes', b.modeAfter === 'play', b);
  check('equipping changes damage', b.after !== b.before, b);
});

scenario('death drops gear and restarts at level 1', () => {
  run(`(() => {
    const g = __game;
    const items = g.run.inventory.length;
    g.run.gold = 40;
    g.player.iframes = 0;
    damagePlayer(g, 9999, g.player.x - 40);
    __tick(1/60);
    globalThis.__death = {
      mode: g.mode, corpses: g.corpses.length,
      invNow: g.run.inventory.length, invBefore: items,
      gold: g.run.gold, corpseGold: g.corpses[0] && g.corpses[0].gold,
      level: g.levelIndex
    };
  })()`);
  const d = sandbox.__death;
  check('death screen shown', d.mode === 'dead', d);
  check('corpse created with gear', d.corpses === 1, d);
  check('inventory reset to starter kit', d.invNow === 2, d);
  check('gold moved to corpse', d.gold === 0 && d.corpseGold === 40, d);

  run('for (let i = 0; i < 70; i++) __tick(1/60); just.Enter = true; __tick(1/60);');
  const g = game();
  check('respawned at level 1', g.levelIndex === 0 && g.mode === 'play', [g.levelIndex, g.mode]);
  check('corpse still waiting', g.corpses.length === 1);
  check('boons persisted', g.run.boons !== undefined);
});

scenario('corpse reclaim returns every item', () => {
  run(`(() => {
    const g = __game;
    const c = g.corpses[0];
    g.player.x = c.x; g.player.y = c.y; g.player.vx = 0; g.player.vy = 0;
    const goldBefore = g.run.gold;
    __tick(1/60);
    globalThis.__reclaim = {
      corpses: g.corpses.length, inv: g.run.inventory.length,
      goldGain: g.run.gold - goldBefore
    };
  })()`);
  const r = sandbox.__reclaim;
  check('corpse consumed', r.corpses === 0, r);
  check('gear restored', r.inv >= 3, r);
  check('gold restored', r.goldGain === 40, r);
});

scenario('boss gate + boss kill + level advance', () => {
  run(`(() => {
    const g = __game;
    g.player.x = g.level.arenaStart + 140;
    g.player.y = g.level.groundY - 30;
    __tick(1/60);
    globalThis.__bossSpawn = {
      has: !!g.boss, fog: g.fogActive, name: g.boss && g.boss.name,
      hp: g.boss && g.boss.hp
    };
  })()`);
  const bs = sandbox.__bossSpawn;
  check('boss spawned in arena', bs.has, bs);
  check('fog wall active', bs.fog === true, bs);
  check('boss has health', bs.hp > 0, bs);

  run(`(() => {
    const g = __game;
    const lvlBefore = g.levelIndex;
    for (let i = 0; i < 120; i++) __tick(1/60);
    damageBoss(g, g.boss, 99999, g.player.x, false);
    __tick(1/60);
    globalThis.__bossKill = {
      lvlBefore, dead: g.boss.dead, gate: g.level.gateOpen,
      dmgBoon: g.run.boons.dmg, hpBoon: g.run.boons.hp, fog: g.fogActive
    };
  })()`);
  const bk = sandbox.__bossKill;
  check('boss dies', bk.dead, bk);
  check('exit gate opens', bk.gate === true, bk);
  check('boon granted', bk.dmgBoon >= 1 && bk.hpBoon >= 12, bk);
  check('fog wall clears', bk.fog === false, bk);

  run(`(() => {
    const g = __game;
    const before = g.levelIndex;
    nextLevel(g);
    globalThis.__next = { before, after: g.levelIndex, mode: g.mode, hp: g.player.hp, max: g.player.maxHp };
  })()`);
  const n = sandbox.__next;
  check('advanced a level', n.after === n.before + 1, n);
  check('healed on new level', n.hp === n.max, n);
});

scenario('all 13 levels build, spawn and render', () => {
  run(`(() => {
    const out = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      loadLevel(i, true);
      for (let f = 0; f < 3; f++) __tick(1/60);
      out.push({
        i, name: __game.level.def.name, boss: __game.level.boss.name,
        ai: __game.level.boss.ai, enemies: __game.enemies.length,
        plats: __game.level.plats.length, width: __game.level.width,
        arena: __game.level.arenaStart
      });
      globalThis.__levels = out;
    }
  })()`);
  const lv = sandbox.__levels;
  check('13 levels generated', lv.length === 13, lv.length);
  check('every level has a layout', lv.every(l => l.plats > 4 && l.arena > 1200), lv.map(l => [l.i, l.plats, l.arena]));
  check('every level has enemies', lv.every(l => l.enemies > 0), lv.map(l => [l.i, l.enemies]));
  check('every level has a named boss', lv.every(l => l.boss && l.boss.length > 3), lv.map(l => [l.i, l.boss]));
  check('boss archetypes vary', new Set(lv.map(l => l.ai)).size >= 5, [...new Set(lv.map(l => l.ai))]);
  check('backdrops are unique', new Set(lv.map(l => l.name)).size === 13);
});

scenario('final boss + victory', () => {
  run(`(() => {
    const g = __game;
    loadLevel(12, true);
    g.player.x = g.level.arenaStart + 150;
    g.player.y = g.level.groundY - 30;
    __tick(1/60);
    const boss = g.boss;
    for (let i = 0; i < 240; i++) __tick(1/60);
    damageBoss(g, boss, 999999, g.player.x, false);
    __tick(1/60);
    const gateOpen = g.level.gateOpen;
    nextLevel(g);
    globalThis.__win = { bossName: boss.name, gateOpen, mode: g.mode };
  })()`);
  const w = sandbox.__win;
  check('final boss is the Hollow King', w.bossName === 'The Hollow King', w);
  check('final gate opened', w.gateOpen, w);
  check('victory screen reached', w.mode === 'win', w);
});

scenario('survives 10s of chaotic play at level 8', () => {
  run(`(() => {
    loadLevel(7, true);
    __game.mode = 'play';
    let err = null;
    try {
      for (let i = 0; i < 600; i++) {
        keys.KeyD = i % 120 < 80;
        keys.KeyA = i % 120 >= 100;
        if (i % 25 === 0) just.KeyJ = true;
        if (i % 91 === 0) just.KeyK = true;
        if (i % 47 === 0) just.ShiftLeft = true;
        if (i % 73 === 0) just.KeyF = true;
        if (i % 200 === 0) just.Space = true;
        if (i % 33 === 0) just.KeyQ = true;
        __tick(1/60);
      }
    } catch (e) { err = String(e); }
    globalThis.__chaos = { err, mode: __game.mode, x: Math.round(__game.player.x), hp: Math.round(__game.player.hp) };
  })()`);
  const c = sandbox.__chaos;
  check('no crash during chaotic input', c.err === null, c);
  check('player still in the level', c.x > 0, c);
});

scenario('mobile: touch boot + control wiring', () => {
  const t = {};
  t.window = t;
  t.addEventListener = noop;
  t.navigator = { maxTouchPoints: 5 };
  const classes = [];
  const body = {
    dataset: {},
    classList: {
      add: c => { if (classes.indexOf(c) < 0) classes.push(c); },
      remove: c => { const i = classes.indexOf(c); if (i >= 0) classes.splice(i, 1); },
      contains: c => classes.indexOf(c) >= 0
    }
  };
  const buttons = {};
  const mkBtn = id => ({ id, addEventListener: noop, classList: { add: noop, remove: noop } });
  t.document = {
    getElementById: id => (id === 'game' ? canvasStub : (buttons[id] || (buttons[id] = mkBtn(id)))),
    querySelectorAll: () => [],
    addEventListener: noop,
    body
  };
  t.console = console;
  t.requestAnimationFrame = () => 0;
  t.performance = { now: () => Date.now() };
  vm.createContext(t);
  for (const f of files.concat(['touch.js'])) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), t, { filename: f });
  }
  check('touch mode detected', classes.indexOf('has-touch') >= 0, classes);
  check('all control buttons exist', ['btn-left', 'btn-right', 'btn-jump', 'btn-attack', 'btn-roll', 'btn-cast', 'btn-flask', 'btn-use', 'btn-menu', 'btn-pause', 'btn-spell'].every(id => !!buttons[id]), Object.keys(buttons));
  vm.runInContext('just.Enter = true; __tick(1/60);', t);
  check('mode class syncs to play', body.dataset.mode === 'play', body.dataset.mode);
  vm.runInContext('just.Tab = true; __tick(1/60);', t);
  check('mode class syncs to build', body.dataset.mode === 'build', body.dataset.mode);
  vm.runInContext('just.Tab = true; __tick(1/60); for (let i = 0; i < 30; i++) __tick(1/60);', t);
  check('mobile HUD + world render', body.dataset.mode === 'play', body.dataset.mode);
});

scenario('extra terrain, split pack and the shop', () => {
  run('loadLevel(0, true); __game.mode = "play";');
  const g = game();
  // level 1 is the hand-made fortress now, so it gets no random bricks
  const extra = run('__terrain.count(0)');
  check('level 1 uses the hand-made layout, not random extras', extra === 0, extra);
  run('loadLevel(1, true); __game.mode = "play";');
  const extra2 = run('__terrain.count(1)');
  const allOneway = run('__terrain.plats(1).every(p => p.oneway === true)');
  const inArena = run('__terrain.plats(1).some(p => p.x > __game.level.arenaStart - 70)');
  check('other levels still get random extra platforms', extra2 >= 12, extra2);
  check('extra platforms are one-way', allOneway === true, allOneway);
  check('no extra platform in the boss arena', inArena === false, inArena);
  run('loadLevel(0, true); __game.mode = "play";');
  check('platforms are in the level collision list', game().level.plats.length > 20, game().level.plats.length);

  run('just.Tab = true; __tick(1/60);');
  check('armaments open', g.mode === 'build', g.mode);
  check('four pack tabs', JSON.stringify(run('__packs.tabs')) === JSON.stringify(['weapon', 'armor', 'relic', 'key']), run('__packs.tabs'));
  run('(() => { const it = makeItem("armor", 4, 0); __game.run.inventory.push(it); window.__testArmor = it; })()');
  run('__packs.setTab("armor"); __tick(1/60);');
  const armorList = run('hvBuildList(__game).map(i => i.kind)');
  check('armor tab shows armor only', armorList.length >= 1 && armorList.every(k => k === 'armor'), armorList);
  run('equipItem(__game, window.__testArmor); __tick(1/60);');
  check('armor equips', g.run.equipped.armor === sandbox.__testArmor, g.run.equipped.armor && g.run.equipped.armor.name);
  run('just.Tab = true; __tick(1/60);');
  check('armaments close', g.mode === 'play', g.mode);

  run('(() => { __game.run.gold = 200; const k = __shop.spawn(__game); window.__keeper = k; })()');
  check('keeper stocked', run('__shop.stock.length') >= 3, run('__shop.stock.length'));
  run('__shop.open(); __tick(1/60);');
  check('shop opens and freezes', g.mode === 'shop', g.mode);
  const before = { gold: g.run.gold, inv: g.run.inventory.length };
  run('__shop.buy(0); __tick(1/60);');
  check('buy takes gold', g.run.gold < before.gold, [before.gold, g.run.gold]);
  check('buy adds the item', g.run.inventory.length === before.inv + 1, [before.inv, g.run.inventory.length]);
  run('__shop.close(); __tick(1/60);');
  check('shop closes back to play', g.mode === 'play', g.mode);
});

scenario('every weapon shape draws', () => {
  run('(() => { const g = __game; g.mode = "play"; g.player.state = "attack"; g.player.attackType = "light"; g.player.t = 0.1; g.player.dur = 0.3; })()');
  const bases = run('WEAPON_BASE.map(w => w.id).concat(["chipped", "shotgun", "sawedoff"])');
  let err = null;
  for (const b of bases) {
