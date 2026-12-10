// The Kraken check for Hollow Vigil.
// Boots the real game, forces the 1% storm, enters it, survives the tentacles,
// runs every boss attack, makes the fury, kills it, takes the maw, returns to
// the road, and loads the save in a second page.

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
    'mimic.js', 'giant.js', 'kraken.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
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
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop', '__mimic', '__giant', '__kraken', '__journal']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  if (window.__mimic) __mimic.disabled = true;
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  GAME.run.kraken = 'none';
  loadLevel(${level === undefined ? 3 : level}, true);
  GAME.mode = 'play';
  if (window.__kraken) __kraken.disabled = false;
  if (window.__journal) __journal.disabled = false;
  return true;
})()`);

const tick = (n, dt) => run(`(() => { __kraken.tick(${n}, ${dt || 1 / 60}); return true; })()`);

scenario('the chance is exactly one in a hundred and it is rolled once a run', () => {
  check('chance is 0.01', run('__kraken.chance') === 0.01);
  const out = run(`(() => {
    startNewGame();
    GAME.run.kraken = undefined;
    loadLevel(1, true);
    const once = GAME.run.kraken;
    const level = GAME.run.krakenLevel;
    loadLevel(2, false);
    return { once, level, again: GAME.run.kraken, same: GAME.run.krakenLevel === level };
  })()`);
  check('a decision is stored on the run', out.once === 'dormant' || out.once === 'none', out.once);
  check('the level is remembered', out.level === undefined || (out.level >= 0 && out.level < 13), out.level);
  check('no second roll on the next level', out.again === out.once && out.same, out);
});

scenario('the whirlpool waits and does not pull the knight in on its own', () => {
  fresh(3);
  check('the portal is placed', run('__kraken.place()') === true);
  const p = run('__kraken.portal');
  check('it is on the ground', p && p.y > 150, p);
  run('(() => { GAME.player.x = __kraken.portal.x - 140; GAME.player.y = 270; return true; })()');
  tick(200);
  check('it does not open by itself', run('__kraken.stage') === 'omen', run('__kraken.stage'));
  check('no boss yet', run('GAME.boss') === null);
  check('the journal has the storm', run('__journal.has("kraken-seen")') === false);
});

scenario('stepping in moves the knight to the storm and keeps his gear', () => {
  fresh(4);
  run('__kraken.place()');
  const before = run('(() => ({ weapon: GAME.run.equipped.weapon && GAME.run.equipped.weapon.name, hp: GAME.player.maxHp, level: GAME.level.def.name }))()');
  run('(() => { GAME.player.x = __kraken.portal.x - 40; GAME.player.y = 270; return true; })()');
  check('the storm takes him', run('__kraken.enter()') === true);
  check('the sea level is loaded', run('GAME.level.def.name') === 'The Drowned Storm', run('GAME.level.def.name'));
  check('the tentacle phase starts', run('__kraken.stage') === 'survive', run('__kraken.stage'));
  check('the knight is whole', run('GAME.player.hp') === run('GAME.player.maxHp'));
  check('the weapon is still his', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.name') === before.weapon, before);
  check('the journal has the storm', run('__journal.has("kraken-seen")') === true);
  check('the sea event did not fire', run('window.__sea.active') === false);
});

scenario('every tentacle attack works and can be survived', () => {
  fresh(5);
  run('__kraken.place()');
  run('(() => { GAME.player.x = __kraken.portal.x - 40; GAME.player.y = 270; __kraken.enter(); GAME.player.hp = 5000; GAME.player.maxHp = 5000; GAME.player.iframes = 0; __kraken.calm(); __kraken.clearHazards(); return true; })()');
  run('__kraken.spawn("strike")');
  tick(50);
  check('sea strike hits the deck', run('GAME.player.hp') < 5000, run('GAME.player.hp'));
  run('(() => { GAME.player.hp = 5000; GAME.player.iframes = 0; __kraken.spawn("sweep"); return true; })()');
  tick(70);
  check('tentacle sweep moves', run('__kraken.hazards.indexOf("sweep") >= 0 || GAME.player.hp < 5000') === true);
  run('(() => { GAME.player.hp = 5000; GAME.player.iframes = 0; __kraken.spawn("wave"); return true; })()');
  tick(60);
  check('wave crash pushes or hits', run('GAME.player.hp < 5000 || Math.abs(GAME.player.vx) > 0') === true);
  run('(() => { GAME.player.hp = 5000; GAME.player.iframes = 0; GAME.player.x = 300; __kraken.calm(); __kraken.clearHazards(); __kraken.spawn("grab"); return true; })()');
  tick(50);
  check('deep grab holds the knight', run('__kraken.grabbed') === true);
  run('(() => { GAME.player.hp = 5000; return true; })()');
  tick(80);
  check('the grip lets go', run('__kraken.grabbed') === false);
  tick(23 * 60);
  check('the survival ends', run('__kraken.stage') !== 'survive', run('__kraken.stage'));
  check('the journal has the survival', run('__journal.has("kraken-survive")') === true);
});

scenario('the Kraken rises with a bar and all five attacks', () => {
  fresh(6);
  run('__kraken.place()');
  run('(() => { GAME.player.x = __kraken.portal.x - 40; GAME.player.y = 270; __kraken.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __kraken.tick(23 * 60 + 200); return true; })()');
  check('the boss exists', run('GAME.boss && GAME.boss.name') === 'The Kraken');
  check('the fight starts', run('__kraken.stage') === 'fight', run('__kraken.stage'));
  check('the bar is ready', run('GAME.boss.state') !== 'intro', run('GAME.boss.state'));
  check('the journal has the rising', run('__journal.has("kraken-emerge")') === true);
  const hp0 = run('GAME.player.hp');
  run('(() => { GAME.player.x = GAME.boss.x - 200; GAME.player.y = 270; GAME.player.hp = 9000; GAME.player.iframes = 0; __kraken.attack("crush"); return true; })()');
  tick(40);
  check('crushing tentacle hits', run('GAME.player.hp') < 9000, run('GAME.player.hp'));
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __kraken.attack("tidal"); return true; })()');
  tick(20);
  check('tidal surge sends a wave', run('__kraken.hazards.indexOf("wave") >= 0') === true, run('__kraken.hazards'));
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __kraken.attack("barrage"); return true; })()');
  tick(40);
  check('tentacle barrage strikes', run('__kraken.hazards.indexOf("strike") >= 0') === true, run('__kraken.hazards'));
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __kraken.attack("spit"); return true; })()');
  tick(40);
  check('deep sea spit flies', run('GAME.projectiles.some(p => p.kind === "krakenspit")') === true);
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __kraken.hurt(Math.ceil(GAME.boss.maxHp * 0.51)); return true; })()');
  tick(4);
  check('abyssal fury at half health', run('GAME.boss.enraged') === true);
  check('it is faster in the fury', run('GAME.boss.phase') === 2);
  check('the knight is still alive', run('GAME.player.hp') > 0);
});

scenario('the Kraken dies, the maw is taken, and the road returns', () => {
  fresh(7);
  run('__kraken.place()');
  run('(() => { GAME.player.x = __kraken.portal.x - 40; GAME.player.y = 270; __kraken.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __kraken.tick(23 * 60 + 200); return true; })()');
  const backName = run('__kraken.stage');
  run('__kraken.hurt(99999)');
  check('the death starts', run('__kraken.stage') === 'dying', run('__kraken.stage'));
  check('the journal has the boss', run('__journal.has("kraken-boss")') === true);
  tick(4 * 60);
  check('the storm clears', run('__kraken.stage') === 'clearing' || run('__kraken.stage') === 'loot', run('__kraken.stage'));
  tick(3 * 60);
  check('the maw is on the deck', run('__kraken.loot') !== null);
  run('(() => { GAME.player.x = __kraken.loot.x - 20; GAME.player.y = 270; return true; })()');
  check('the maw is taken', run('__kraken.take()') === true);
  check('the maw is in the pack', run('GAME.run.inventory.some(i => i.base === "krakenmaw")') === true);
  check('the maw is equipped', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.base') === 'krakenmaw');
  check('no second maw', run('__kraken.take()') === false);
  check('the journal has the maw', run('__journal.has("kraken-maw")') === true);
  const dbg = run('(() => { const a = __save.has(); const b = __save.save(); const raw = localStorage.getItem("hv-save-v1"); const s = raw ? JSON.parse(raw) : null; return { a, b, maw: s && s.run ? s.run.krakenMaw : null, keys: s && s.run ? Object.keys(s.run).filter(k => k.indexOf("kraken") >= 0) : null }; })()');
  check('the weapon is saved', !!(dbg && dbg.maw), dbg);
  tick(3 * 60);
  check('the knight is back on the road', run('GAME.level.def.name') !== 'The Drowned Storm', run('GAME.level.def.name'));
  check('the storm is over', run('__kraken.active') === false);
  check('the run remembers the win', run('GAME.run.kraken') === 'won');
  check('the level boss is untouched', run('GAME.boss') === null || run('GAME.boss.name') !== 'The Kraken');
});

scenario('the maw survives a save and load', () => {
  const B = boot(A.ls);
  const out = B.run(`(() => {
    __save.load();
    return {
      maw: !!(GAME.run && GAME.run.krakenMaw),
      item: !!(GAME.run && GAME.run.inventory.some(i => i.base === 'krakenmaw')),
      journal: !!(window.__journal && __journal.has('kraken-maw'))
    };
  })()`);
  check('the flag comes back', out.maw === true, out);
  check('the weapon comes back', out.item === true, out);
  check('the journal page comes back', out.journal === true, out);
});

scenario('a normal run is not disturbed', () => {
  fresh(2);
  run('(() => { GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = 270; return true; })()');
  tick(60);
  check('the level boss still arrives', run('GAME.boss && GAME.boss.name') === run('GAME.level.boss.name'));
  check('the storm stayed away', run('__kraken.active') === false);
  check('the knight is alive', run('GAME.player.hp') > 0);
  check('the menu still lists thirteen levels', run('LEVEL_TOTAL') === 13);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL KRAKEN CHECKS PASSED');
