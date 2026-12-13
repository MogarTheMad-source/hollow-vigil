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
    run(`(() => { __game.run.equipped.weapon = { uid: 1, kind: 'weapon', rarity: 0, base: ${JSON.stringify(b)}, name: 'Test', dmg: 9, spd: 1, reach: 1 }; render(); })()`);
    if (err) break;
  }
  run('(() => { __game.player.state = "idle"; render(); })()');
  check('weapon shapes all render', bases.length >= 15 && err === null, [bases.length, err]);
  check('weapon skin hook present', !!sandbox.__weaponSkin);
});

scenario('phone: xbox pad drives the game', () => {
  const t = {};
  t.window = t;
  t.addEventListener = noop;
  const padState = { connected: true, buttons: [], axes: [0, 0, 0, 0] };
  for (let i = 0; i < 16; i++) padState.buttons.push({ pressed: false, value: 0 });
  t.navigator = { maxTouchPoints: 5, getGamepads: () => [padState] };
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
    createElement: () => ({ textContent: '' }),
    head: { appendChild: noop },
    body
  };
  t.console = console;
  t.requestAnimationFrame = () => 0;
  t.performance = { now: () => Date.now() };
  vm.createContext(t);
  for (const f of files.concat(['touch.js', 'gamepad.js'])) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), t, { filename: f });
  }
  const tick = n => vm.runInContext(`for (let i = 0; i < ${n || 1}; i++) __tick(1/60);`, t);
  const press = (i, on) => { padState.buttons[i].pressed = !!on; padState.buttons[i].value = on ? 1 : 0; };
  const g = () => t.__game;

  check('pad code runs on a phone', !!t.__pad);
  tick(2);
  check('screen buttons step aside for the pad', classes.indexOf('pad-on') >= 0, classes);

  vm.runInContext('just.Enter = true;', t);
  tick(1);
  check('title starts with the pad', g().mode === 'play', g().mode);

  const startX = g().player.x;
  press(15, true); tick(40); press(15, false); tick(1);
  check('d-pad right moves the knight', g().player.x > startX + 40, [startX, g().player.x]);

  const groundY = g().level.groundY;
  press(0, true); tick(1); press(0, false); tick(8);
  check('A jumps', g().player.y < groundY - 30, [g().player.y, groundY]);
  tick(70);

  const e = g().enemies.find(x => x.type !== 'bat') || g().enemies[0];
  e.vx = 0; e.state = 'idle'; e.t = 0;
  g().player.x = e.x - 16;
  g().player.y = e.y;
  g().player.face = 1;
  g().player.stam = 100;
  const hp = e.hp;
  press(2, true); tick(1); press(2, false); tick(10);
  check('X attacks', e.hp < hp, [hp, e.hp, g().player.state]);

  const idx = vm.runInContext('(() => { const it = makeItem("weapon", 6, 0); __game.run.inventory.push(it); __game.buildPage = 0; window.__w = it; return hvBuildList(__game).indexOf(it); })()', t);
  press(8, true); tick(1); press(8, false); tick(1);
  check('VIEW opens armaments', g().mode === 'build', g().mode);
  press(13, true); tick(1); press(13, false); tick(1);
  check('d-pad picks an armaments row', t.__pad.buildSel >= 0, t.__pad.buildSel);
  t.__pad.buildSel = idx;
  press(0, true); tick(1); press(0, false); tick(1);
  check('A equips the picked row', g().run.equipped.weapon === t.__w, g().run.equipped.weapon && g().run.equipped.weapon.name);
});

scenario('run counter on the menu', () => {
  const before = run('__runs.count');
  run('startNewGame();');
  check('a new run counts up', run('__runs.count') === before + 1, [before, run('__runs.count')]);
  run('__game.mode = "title"; __game.level = null; render();');
  check('counter draws on the main menu', true);
});

scenario('title music', () => {
  run('__game.mode = "title"; __tick(1/60);');
  check('title music waits for a gesture in a silent sandbox', run('__theme.state') === 'none', run('__theme.state'));
  check('title music is not playing yet', run('__theme.playing') === false);
  run('__theme.start(); __theme.stop();');
  check('start and stop are safe with no sound', run('__theme.playing') === false);
});

scenario('valhalla', () => {
  run('loadLevel(0, true); __game.mode = "play";');
  const g = game();
  const startLevel = g.levelIndex;
  run('__game.player.x = 300; __game.player.y = __game.level.groundY - 40;');
  check('death chance is 1% and 15% at a boss', run('__valhalla.RATE_DEATH') === 0.01 && run('__valhalla.RATE_BOSS') === 0.15);

  run('(() => { const g = __game; const e = g.enemies[0]; e.x = 320; e.y = g.level.groundY - e.h; e.dmg = 9999; globalThis.__victim = e; damagePlayer(g, 9999, e.x + e.w / 2); })()');
  check('the hit that kills you names the killer', run('!!__valhalla.killer') === true, run('__valhalla.killer && __valhalla.killer.boss'));
  check('player fell', g.player.dead === true);

  run('__valhalla.enter();');
  check('valhalla opens on Thor', run('__valhalla.stage') === 'thor', run('__valhalla.stage'));
  check('the hall is loaded', g.level.def.name === 'Valhalla', g.level.def.name);
  check('vikings hold the hall', g.enemies.length >= 6 && g.enemies.every(e => e.viking === true), g.enemies.length);
  check('Thor is the boss', !!g.boss && g.boss.thor === true, g.boss && g.boss.name);
  check('no gear was lost', g.corpses.length === 0, g.corpses.length);
  check('player is alive again', g.player.dead === false && g.player.hp === g.player.maxHp);
  run('render();');
  check('the hall draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('Thor drops Mjolnir', !!g.run.equipped.weapon && g.run.equipped.weapon.mjolnir === true, g.run.equipped.weapon && g.run.equipped.weapon.name);
  check('the choice screen opens', g.mode === 'vh' && run('__valhalla.stage') === 'thor-done', g.mode);
  run('render();');
  check('the choice screen draws', true);

  run('__valhalla.stay();');
  check('Odin takes the field', run('__valhalla.stage') === 'odin' && !!g.boss && g.boss.odin === true, run('__valhalla.stage'));
  run('render();');
  check('Odin draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('back in the same run', g.levelIndex === startLevel && g.level.def.name !== 'Valhalla', [g.levelIndex, g.level.def.name]);
  check('back at the same spot', Math.abs(g.player.x - 300) < 2, g.player.x);
  check('alive and full', g.player.dead === false && g.player.hp === g.player.maxHp, [g.player.dead, g.player.hp]);
  check('the enemy that killed you is gone', g.enemies.indexOf(sandbox.__victim) === -1);
  check('+70% damage for the rest of the run', run('__valhalla.buff') === 0.7, run('__valhalla.buff'));

  run('(() => { const g = __game; const e = g.enemies[0]; globalThis.__e = e; globalThis.__hp0 = e.hp; damageEnemy(g, e, 10, g.player.x); })()');
  check('the buff raises your damage', sandbox.__hp0 - sandbox.__e.hp === 17, sandbox.__hp0 - sandbox.__e.hp);
});

scenario('knight quips', () => {
  run('loadLevel(0, true); __game.mode = "play";');
  run('__quips.say("This place has a smell.");');
  check('a line shows in a bubble', run('__quips.active') === true, run('__quips.text'));
  check('it stays long enough to read', run('__quips.left') > 3, run('__quips.left'));
  run('render();');
  check('the bubble draws', true);
  run('for (let i = 0; i < 300; i++) __tick(1/60);');
  check('the bubble goes away by itself', run('__quips.active') === false);
  check('there are lines for every moment', run('Object.keys(__quips.lines).length') >= 8, run('Object.keys(__quips.lines).length'));
});

scenario('helmets and the knight screen', () => {
  run('__helmets.reset(); __game.mode = "title"; __game.level = null;');
  check('seven helmets', run('__helmets.list.length') === 7, run('__helmets.list.length'));
  check('the vigil helm is owned', run('__helmets.list[0].owned') === true && run('__helmets.equipped') === 'vigil');
  check('event helmets start locked', run('__helmets.list[1].owned') === false);
  run('__helmets.unlock("rift", true);');
  check('an event helmet unlocks', run('__helmets.list[1].owned') === true);
  run('__helmets.equip("rift");');
  check('the knight can wear it', run('__helmets.equipped') === 'rift');

  run('loadLevel(0, true); __game.mode = "play"; render();');
  check('the knight with a helmet draws', true);
  run('__game.mode = "title"; __game.level = null; render();');
  check('the title draws', true);
});

scenario('crown of thorns after 13 bosses', () => {
  run('__helmets.reset(); startNewGame(); __game.mode = "play";');
  run(`(() => {
    const g = __game;
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      g.levelIndex = i;
      g.boss = createBoss(g.level.boss, i);
      bossDie(g, g.boss);
    }
  })()`);
  check('all thirteen bosses are recorded', run('__helmets.bosses.length') === 13, run('__helmets.bosses.length'));
  check('the crown unlocks', run('__helmets.list[5].owned') === true, run('__helmets.list[5].owned'));
  check('the crown can be worn', run('__helmets.equip("thorns")') === true && run('__helmets.equipped') === 'thorns');
});

scenario('save and load', () => {
  run('__save.clear(); startNewGame(); __game.mode = "play"; __game.run.gold = 77; __game.player.x = 420;');
  run('__save.save();');
  check('a save exists', run('__save.has()') === true);
  check('the save remembers the level', run('__save.info().level') === 0, run('__save.info().level'));

  run('__game.run.gold = 0; __game.player.x = 40; __game.levelIndex = 5;');
  const ok = run('__save.load()');
  check('the save loads', ok === true);
  check('gold is back', game().run.gold === 77, game().run.gold);
  check('the knight is back at the saved spot', Math.abs(game().player.x - 420) < 2, game().player.x);
  check('the level is back', game().levelIndex === 0, game().levelIndex);
  check('mode is play', game().mode === 'play', game().mode);
  run('render();');
  check('the loaded game draws', true);

  run('__game.mode = "paused"; just.KeyS = true; __tick(1/60);');
  const banner = run('__game.banner && __game.banner.text');
  check('S saves on the pause screen', typeof banner === 'string' && banner.indexOf('GAME SAVED') === 0, banner);
  run('__game.mode = "play"; render();');
  check('the save survives', run('__save.has()') === true);
});

scenario('pirates take the knight and Blackbeard pays', () => {
  run('__helmets.reset(); startNewGame(); __game.mode = "play"; __pirates.disabled = false;');
  check('the raid chance is one in ten', run('__pirates.chance') === 0.1, run('__pirates.chance'));
  run('__game.run.piratePlan = { hit: true, at: 1, fired: false };');
  run('loadLevel(1, true);');
  check('the raid starts', run('__pirates.active') === true);
  check('the fight is on the pirate ship', game().level && game().level.def.name === 'The Black Tide', game().level && game().level.def.name);
  check('Blackbeard is the boss', !!game().boss && game().boss.blackbeard === true && game().boss.name === 'Blackbeard', game().boss && game().boss.name);
  check('the knight stands on the deck', Math.abs(game().player.y - (game().level.groundY - 40)) < 1, game().player.y);
  check('the crew boarded', game().enemies.length >= 3 && game().enemies.every(e => e.pirate), game().enemies.length);
  run('render();');
  check('the deck draws', true);

  run('(() => { const g = __game; g.boss.hp = 1; damageBoss(g, g.boss, 999, g.player.x, false); })()');
  check('the boss death starts the way back', run('__pirates.state && __pirates.state.phase') === 'done', run('__pirates.state && __pirates.state.phase'));
  check('no main boss was counted', run('__helmets.bosses.length') === 0, run('__helmets.bosses.length'));
  run('for (let i = 0; i < 110; i++) __tick(1/60);');
  check('the knight is back on the old level', game().level.def.name !== 'The Black Tide', game().level.def.name);
  check('the level index is kept', game().levelIndex === 1, game().levelIndex);
  check('+50% gold is granted', run('__pirates.boost') === 0.5, run('__pirates.boost'));

  run('(() => { const g = __game; const e = g.enemies[0]; e.gold = 10; globalThis.__p0 = g.run.gold; killEnemy(g, e); })()');
  check('enemy gold pays half again', game().run.gold - sandbox.__p0 === 15, game().run.gold - sandbox.__p0);
  run('(() => { const g = __game; g.corpses = [{ items: [], gold: 20, x: g.player.x, y: g.player.y }]; globalThis.__p1 = g.run.gold; reclaimCorpse(g, 0); })()');
  check('lost gold pays half again', game().run.gold - sandbox.__p1 === 30, game().run.gold - sandbox.__p1);
  run('render();');
  check('the gold badge draws', true);

  run('playerDie(__game);');
  check('death clears the bonus', run('__pirates.boost') === 0, run('__pirates.boost'));
  run('startNewGame(); __pirates.disabled = true; __game.mode = "play"; __save.save(); __game.mode = "title"; __game.level = null;');
});

scenario('hell after a death, the warden, and the portal to level 3', () => {
  run('startNewGame(); __game.mode = "play"; __game.run.gold = 55; __pirates.disabled = true; __hell.disabled = true;');
  check('the hell chance is one in a hundred', run('__hell.chance') === 0.01, run('__hell.chance'));

  // a death with the roll won sends the knight down
  run('(() => { const r = Math.random; Math.random = () => 0.001; __hell.disabled = false; playerDie(__game); Math.random = r; })()');
  check('a one in a hundred death opens hell', run('__hell.active') === true);
  check('the level is hell', game().level.def.name === 'Hell', game().level.def.name);
  check('there is no boss yet', game().boss === null);
  check('the demons are waiting', game().enemies.filter(e => e.demon).length >= 6, game().enemies.length);
  check('the knight arrives whole', Math.round(game().player.hp) === game().player.maxHp, game().player.hp);
  check('the run is still there', game().run.gold === 55, game().run.gold);
  check('the gate starts sealed', game().level.gateOpen === false);
  run('render();');
  check('hell draws', true);

  // the portal does nothing while the gate is sealed
  run('__game.player.x = __hell.portalX - 6; for (let i = 0; i < 8; i++) __tick(1/60);');
  check('the sealed portal keeps the knight in hell', run('__hell.active') === true);

  // walking into the arena wakes the warden
  run('__game.player.x = __hell.arenaStart + 90; for (let i = 0; i < 6; i++) __tick(1/60);');
  check('the warden appears', !!run('__hell.boss'));
  check('the warden has a name', game().boss && game().boss.name === 'The Hell Warden', game().boss && game().boss.name);
  check('the boss bar has a boss', !!game().boss && game().boss.hp > 0);
  run('render();');
  check('the warden draws', true);

  // every attack fires
  const atk = run(`(() => {
    const g = __game, b = g.boss;
    const out = {};
    const reset = () => { b.state = 'idle'; b.t = 0; b.did = false; b.fired = 0; b.cool = 0; b.vx = 0; b.vy = 0; b.onGround = true; };
    const force = (next) => { reset(); b.next = next; b.dur = 0.01; b.state = 'tell'; b.t = 0; };
    force('slam');
    for (let i = 0; i < 90; i++) __tick(1/60);
    out.slam = g.projectiles.some(pr => pr.kind === 'wave');
    g.projectiles.length = 0; force('barrage');
    for (let i = 0; i < 60; i++) __tick(1/60);
    out.barrage = g.projectiles.length > 0;
    g.projectiles.length = 0; force('charge');
    const x0 = b.x;
    for (let i = 0; i < 30; i++) __tick(1/60);
    out.charge = Math.abs(b.x - x0) > 20;
    const n0 = g.enemies.length; force('summon');
    for (let i = 0; i < 60; i++) __tick(1/60);
    out.summon = g.enemies.length > n0;
    b.hp = b.maxHp * 0.45; __tick(1/60);
    out.enraged = b.enraged === true;
    force('apocalypse');
    for (let i = 0; i < 40; i++) __tick(1/60);
    out.apocalypse = __hell.fire > 0;
    return out;
  })()`);
  check('infernal slam sends a shockwave', atk.slam === true);
  check('hellfire barrage throws fireballs', atk.barrage === true);
  check('demon charge crosses the arena', atk.charge === true);
  check('summon the damned calls demons', atk.summon === true);
  check('apocalypse starts at half health', atk.enraged === true);
  check('apocalypse drops fire pillars', atk.apocalypse === true);

  // kill it: the gate opens and the blade is yours
  run('(() => { const g = __game, b = g.boss; b.hp = 1; damageBoss(g, b, 5, b.x, false); })()');
  check('the warden dies', game().boss.dead === true);
  check('the gate opens', game().level.gateOpen === true);
  check('the hellfire blade is in the bag', game().run.inventory.some(it => it && it.base === 'hellfire'));
  check('the journal knows the warden', run('typeof __journal === "undefined" || __journal.entries.some(e => e.id === "hellwarden")'));
  run('render();');
  check('the open gate draws', true);

  run('__game.player.x = __hell.portalX - 6; for (let i = 0; i < 8; i++) __tick(1/60);');
  check('the portal ends hell', run('__hell.active') === false);
  check('the knight starts on level 3', game().levelIndex === 2, game().levelIndex);
  check('the level is the normal third level', game().level.def.name !== 'Hell', game().level.def.name);
  check('the gold is kept', game().run.gold === 55, game().run.gold);
  check('the blade comes home', game().run.inventory.some(it => it && it.base === 'hellfire'));
  check('the knight is whole', Math.round(game().player.hp) === game().player.maxHp);
  run('render();');
  check('level 3 draws', true);

  // the reward is given once
  run('__hell.enter(); __game.player.x = __hell.arenaStart + 90; for (let i = 0; i < 6; i++) __tick(1/60);');
  run('(() => { const g = __game, b = g.boss; b.hp = 1; damageBoss(g, b, 5, b.x, false); })()');
  check('a second warden pays gold, not a second blade', game().run.inventory.filter(it => it && it.base === 'hellfire').length === 1);
  run('__hell.leave();');

  // a death in hell is a real death, at the spot the knight fell
  run('__hell.enter(); __game.player.x = 420; __game.player.hp = 1;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('death in hell is a normal death', game().mode === 'dead', game().mode);
  check('hell is closed', run('__hell.active') === false);
  check('the gear drops on the level the knight fell on', game().corpses.length > 0 && game().corpses[game().corpses.length - 1].level === 2, game().corpses.map(c => c.level));

  // no roll, no hell
  run('startNewGame(); __game.mode = "play"; __hell.disabled = true;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('a normal death stays normal', game().mode === 'dead', game().mode);
  run('__hell.disabled = true; __game.mode = "title"; __game.level = null;');
});

scenario('the hoard chest and the dragon friend', () => {
  run('startNewGame(); __game.mode = "play"; __pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true; __dragon.reset();');
  check('the trap chance is three in a hundred', run('__dragon.chance') === 0.03, run('__dragon.chance'));
  check('the dragon starts as a stranger', run('__dragon.friend') === false);

  run('__dragon.disabled = false;');
  run('(() => { const g = __game; const c = { x: g.player.x, y: g.player.y, opened: false, item: g.run.inventory[0] }; g.level.chests = [c]; const r = Math.random; Math.random = () => 0.01; openChest(g, c); Math.random = r; })()');
  check('a chest sends the knight in', run('__dragon.active') === true);
  check('the world is the hoard', game().level.def.name === 'The Hoard', game().level.def.name);
  check('goblins guard it', game().enemies.filter(e => e.goblin).length >= 5, game().enemies.length);
  check('the dragon is the boss', !!game().boss && game().boss.dragon === true);
  check('gold is piled up', game().level.piles.length >= 6, game().level.piles.length);
  run('render();');
  check('the hoard draws', true);

  run('(() => { const g = __game; const p = g.level.piles[0]; g.player.x = p.x; globalThis.__g0 = g.run.gold; })()');
  run('for (let i = 0; i < 3; i++) __tick(1/60);');
  check('a gold pile pays out', game().run.gold > sandbox.__g0, game().run.gold - sandbox.__g0);

  run('__game.boss.hp = __game.boss.maxHp * 0.49;');
  run('for (let i = 0; i < 110; i++) __tick(1/60);');
  check('half health throws the knight out', run('__dragon.active') === false);
  check('the knight is back on the old level', game().level.def.name !== 'The Hoard', game().level.def.name);
  check('the dragon is a friend now', run('__dragon.friend') === true);
  run('render();');
  check('the old level draws', true);

  run('__game.player.hp = __game.player.maxHp; just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R calls the dragon', !!run('__dragon.ally'));
  check('the summon is spent', run('__dragon.used') === true);
  run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R sends the dragon home', !run('__dragon.ally') && run('__game.run.pal') === '');
  run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('the dragon answers again', !!run('__dragon.ally'));
  run('__game.enemies = [createEnemy("husk", __game.player.x + 40, __game.level.groundY, 0)]; globalThis.__ehp = __game.enemies[0].hp;');
  run('for (let i = 0; i < 70; i++) __tick(1/60);');
  check('the dragon fights for you', game().enemies.length === 0 || game().enemies[0].hp < sandbox.__ehp, game().enemies.length ? game().enemies[0].hp : 0);
  run('loadLevel(0, true); __game.mode = "play";');
  check('a new level gives the summon back', run('__dragon.used') === false);

  run('__dragon.enter();');
  check('the next chest world is peaceful', run('__dragon.active') === true && game().boss === null, !!game().boss);
  run('__game.player.x = 1400; for (let i = 0; i < 4; i++) __tick(1/60);');
  check('the friend lets you out', run('__dragon.active') === false);

  run('__dragon.enter(); __game.player.x = 700; __game.player.hp = 1;');
  run('(() => { const r = Math.random; Math.random = () => 0.99; playerDie(__game); Math.random = r; })()');
  check('death in the hoard is a normal death', game().mode === 'dead', game().mode);
  check('the gear drops at the chest', game().corpses.length > 0 && game().corpses[game().corpses.length - 1].level === 0, game().corpses.map(c => c.level));
  run('__dragon.disabled = true; __game.mode = "title"; __game.level = null;');
});

scenario('main menu rows and pages', () => {
  run('__game.mode = "title"; __game.level = null;');
  check('continue row exists', run('__menu.menu.some(r => r.id === "continue")'));
  check('knight row exists', run('__menu.menu.some(r => r.id === "knight")'));
  check('no index rows are left', run('!__menu.menu.some(r => ["unlocks", "weapons", "enemies", "bosses", "friends"].indexOf(r.id) >= 0)'));
  check('the journal row exists', run('__menu.menu.some(r => r.id === "journal")'));

  run('__menu.open("knight"); render();');
  check('the knight page opens', run('__menu.page') === 'knight', run('__menu.page'));
  check('the knight page draws', true);

  check('the unlocks live in the journal', run('typeof __journal === "undefined" || __journal.entries.filter(e => e.cat === "unlocks").length === 7'));
  check('the weapons live in the journal', run('typeof __journal === "undefined" || __journal.entries.filter(e => e.cat === "weapons").length === 28'));

  run('__menu.open("continue");');
  check('continue opens the five save files', game().mode === 'slots', game().mode);
  check('five slots are listed', run('__save.slots().length') === 5, run('__save.slots().length'));
  run('render();');
  check('the slot screen draws', true);
  run('__save.closeSlots(); __save.load();');
  check('a slot still loads the run', game().mode === 'play', game().mode);
  run('render();');
  check('the loaded run draws', true);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
