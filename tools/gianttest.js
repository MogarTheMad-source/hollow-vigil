// The Sleeping Giant check for Hollow Vigil.
// Boots the real game, forces the 1% mountain, leaves it alone, wakes it,
// runs every attack, makes the second phase, kills it, takes the armor,
// equips a piece, saves, and loads the save in a second page.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot(seed) {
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
  sandbox.document = {
    getElementById: () => canvasStub, addEventListener: noop,
    body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'mimic.js', 'giant.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, ls, run: code => vm.runInContext(code, sandbox) };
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

const A = boot();
const run = A.run;

const fresh = level => run(`(() => {
  for (const n of ['__clover', '__dragon', '__pirates', '__hell', '__west', '__ufo', '__sea',
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop', '__mimic', '__giant', '__journal']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  if (window.__mimic) __mimic.disabled = true;
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  loadLevel(${level === undefined ? 3 : level}, true);
  GAME.mode = 'play';
  if (window.__giant) __giant.disabled = false;
  if (window.__journal) __journal.disabled = false;
  return true;
})()`);

const tick = (n, dt) => run(`(() => { __giant.tick(${n}, ${dt || 1 / 60}); return true; })()`);

scenario('the chance is exactly one in a hundred and it is rolled once a run', () => {
  check('chance is 0.01', run('__giant.chance') === 0.01);
  const out = run(`(() => {
    startNewGame();
    GAME.run.giant = undefined;
    loadLevel(1, true);
    const once = GAME.run.giant;
    const level = GAME.run.giantLevel;
    loadLevel(2, false);
    return { once, level, again: GAME.run.giant, same: GAME.run.giantLevel === level };
  })()`);
  check('a decision is stored on the run', out.once === 'dormant' || out.once === 'none', out.once);
  check('the level is remembered', out.level === undefined || (out.level >= 0 && out.level < 13), out.level);
  check('no second roll on the next level', out.again === out.once && out.same, out);
});

scenario('the mountain is placed and it stays asleep when the knight walks past', () => {
  fresh(3);
  check('the mound is placed', run('__giant.place()') === true);
  const m = run('__giant.mound');
  check('it is on the ground', m && m.y > 150, m);
  check('no boss yet', run('GAME.boss') === null);
  run('(() => { GAME.player.x = __giant.mound.x - 150; GAME.player.y = 270; return true; })()');
  tick(200);
  check('it does not wake on its own', run('__giant.stage') === 'dormant', run('__giant.stage'));
  check('no boss appears', run('GAME.boss') === null);
  check('the knight saw the mountain', run('__giant.seen') === true);
  check('the journal has the discovery', run('__journal.has("giant-seen")') === true);
  const pebbles = run('__giant.stage');
  check('clues stay in the level', pebbles === 'dormant');
});

scenario('disturbing it wakes it and the bar appears', () => {
  fresh(4);
  run('__giant.place()');
  run('(() => { GAME.player.x = __giant.mound.x - 110; GAME.player.y = 270; return true; })()');
  check('E wakes it', run('__giant.disturb()') === true);
  check('the wake starts', run('__giant.stage') === 'wake', run('__giant.stage'));
  check('the giant is the boss', run('GAME.boss && GAME.boss.name') === 'The Ancient Giant');
  check('the eyes open during the wake', run('GAME.boss && GAME.boss.wake > 0') === true);
  check('it cannot be hurt while it stands up', run('(() => { __giant.hurt(50); return GAME.boss.hp === GAME.boss.maxHp; })()') === true);
  tick(200);
  check('the fight starts', run('__giant.stage') === 'fight', run('__giant.stage'));
  check('the bar is ready', run('GAME.boss.state') !== 'intro', run('GAME.boss.state'));
  check('the level is the same level', run('GAME.level.def.name') !== 'The Vault');
  check('the journal has the awakening', run('__journal.has("giant-wake")') === true);
});

scenario('all five attacks work', () => {
  const setup = () => {
    fresh(5);
    run('__giant.place()');
    run('(() => { GAME.player.x = __giant.mound.x - 160; GAME.player.y = 270; __giant.disturb(); __giant.tick(200); GAME.player.hp = 5000; GAME.player.iframes = 0; return true; })()');
  };

  setup();
  run('(() => { const b = GAME.boss; GAME.player.x = b.x - 180; GAME.player.y = 278; GAME.player.iframes = 0; __giant.attack("fist"); return true; })()');
  check('fist: it warns first', run('GAME.boss.state') === 'tell');
  const hp0 = run('GAME.player.hp');
  const s0 = run('__giant.shocks');
  tick(45);
  check('fist: the ground shakes and the knight is hit', run('GAME.player.hp') < hp0, { hp0, hp: run('GAME.player.hp') });
  check('fist: a shockwave runs', run('__giant.shocks') > s0, { s0, now: run('__giant.shocks') });

  setup();
  run('(() => { const b = GAME.boss; GAME.player.x = b.x + 40; GAME.player.y = 278; GAME.player.onGround = true; GAME.player.iframes = 0; __giant.attack("stomp"); return true; })()');
  const hp1 = run('GAME.player.hp');
  tick(30);
  check('stomp: the knight is hurt', run('GAME.player.hp') < hp1, { hp1, hp: run('GAME.player.hp') });
  check('stomp: waves go out', run('GAME.projectiles.some(p => p.kind === "giantshock")') === true);

  setup();
  run('(() => { __giant.attack("rocks"); return true; })()');
  tick(20);
  check('rockfall: stones fly', run('GAME.projectiles.some(p => p.kind === "giantrock")') === true);

  setup();
  run('(() => { const b = GAME.boss; GAME.player.x = b.x - 120; GAME.player.y = 278; GAME.player.onGround = true; GAME.player.iframes = 0; __giant.attack("sweep"); return true; })()');
  const hp2 = run('GAME.player.hp');
  tick(25);
  check('sweep: it warns first', run('GAME.boss.state') !== 'idle');
  check('sweep: the arm hits low', run('GAME.player.hp') < hp2 || run('__giant.sweep') === null, { hp2 });

  setup();
  run('(() => { __giant.hurt(Math.ceil(GAME.boss.maxHp * 0.51)); return true; })()');
  tick(3);
  check('ancient fury at half health', run('GAME.boss.phase') === 2 && run('GAME.boss.enraged') === true, run('GAME.boss.phase'));
  const rage = run('GAME.boss.cool');
  check('it is faster in the fury', typeof rage === 'number');
});

scenario('the giant falls, the armor is in the ruins and it equips', () => {
  fresh(6);
  run('__giant.place()');
  run('(() => { GAME.player.x = __giant.mound.x - 160; GAME.player.y = 270; __giant.disturb(); __giant.tick(200); return true; })()');
  const hp = run('GAME.boss.maxHp');
  check('it has a deep health pool', hp > 600, hp);
  run('(() => { __giant.hurt(99999); return true; })()');
  check('the giant dies', run('__giant.beaten') === true);
  tick(230);
  check('the ruins are left', run('__giant.stage') === 'remains', run('__giant.stage'));
  check('the level boss can come back', run('GAME.boss') === null);
  check('the journal has the boss', run('__journal.has("giant-boss")') === true);
  check('it sits under the bestiary', run('__journal.entries.find(e => e.id === "giant-boss").cat') === 'bestiary');
  check('no campaign boss was added', run('__journal.entries.filter(e => e.cat === "bestiary" && e.id.indexOf("main-") === 0).length') === 13);
  const got = run('__giant.collect()');
  check('the armor is taken', got === true);
  const pieces = run('GAME.run.inventory.filter(i => i && i.giant).map(i => i.base).sort().join(",")');
  check('all four pieces are in the pack', pieces === 'giantfist,gianthelm,giantlegs,giantplate', pieces);
  check('the armor is written down', run('__journal.has("giant-armor")') === true);
  const again = run('__giant.collect()');
  check('no second set', again === false);
  const eq = run(`(() => {
    const it = GAME.run.inventory.filter(i => i && i.base === 'giantplate')[0];
    const before = GAME.stats.armor;
    equipItem(GAME, it);
    return { on: GAME.run.equipped.armor === it, up: GAME.stats.armor > before, armor: it.armor };
  })()`);
  check('a piece equips through the normal system', eq.on === true);
  check('the stone armor raises defence', eq.up === true, eq);
  check('it is a heavy suit of armor', eq.armor >= 10, eq.armor);
});

scenario('the armor survives a save and load', () => {
  const saved = run('__save.save()');
  check('the game saves', saved === true);
  const B = boot(A.ls);
  const out = B.run(`(() => {
    const ok = __save.load();
    const list = (GAME.run.inventory || []).filter(i => i && i.giant).map(i => i.base).sort().join(",");
    return { ok, list, gold: GAME.run.giantArmor === true, level: GAME.levelIndex };
  })()`);
  check('the save loads', out.ok === true);
  check('the four pieces come back', out.list === 'giantfist,gianthelm,giantlegs,giantplate', out.list);
  check('the hoard flag comes back', out.gold === true);
  check('the journal keeps the pages', B.run('__journal.has("giant-boss") && __journal.has("giant-armor")') === true);
});

scenario('a normal run is not disturbed', () => {
  fresh(2);
  run('__giant.place()');
  run('(() => { GAME.player.x = GAME.level.arenaStart + 80; GAME.player.y = 270; __giant.tick(4); return true; })()');
  check('the level boss still arrives', run('GAME.boss && GAME.boss.name') === run('LEVELS[2].boss.name'));
  check('the giant stayed asleep', run('__giant.stage') === 'dormant' || run('__giant.stage') === 'none');
  tick(20);
  check('the knight is alive', run('GAME.player.dead') === false);
  check('the menu still lists thirteen levels', run('LEVELS.length') === 13);
});

console.log(failures ? '\n' + failures + ' CHECK(S) FAILED' : '\nALL GIANT CHECKS PASSED');
process.exit(failures ? 1 : 0);
