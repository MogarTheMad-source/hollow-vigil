// The Pelican check for Hollow Vigil.
// Boots the real game, forces the 1% abduction, rides the dropship to Reach,
// runs the waves, fights the Zealot, takes the rifle, summons the Chief, and
// loads the save in a second page.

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
    getElementById: id => (id === 'game' ? canvasStub : null), addEventListener: noop,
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
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'firearms.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'mimic.js', 'giant.js', 'kraken.js', 'pelican.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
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
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop', '__mimic', '__giant', '__kraken', '__pelican', '__journal']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  if (window.__mimic) __mimic.disabled = true;
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  GAME.run.kraken = 'none';
  GAME.run.pelican = 'none';
  loadLevel(${level === undefined ? 3 : level}, true);
  GAME.mode = 'play';
  if (window.__pelican) __pelican.disabled = false;
  if (window.__journal) __journal.disabled = false;
  return true;
})()`);

const tick = (n, dt) => run(`(() => { __pelican.tick(${n}, ${dt || 1 / 60}); return true; })()`);

scenario('the chance is exactly one in a hundred and it is rolled once a run', () => {
  check('chance is 0.01', run('__pelican.chance') === 0.01);
  const out = run(`(() => {
    startNewGame();
    GAME.run.pelican = undefined;
    loadLevel(1, true);
    const once = GAME.run.pelican;
    const level = GAME.run.pelicanLevel;
    loadLevel(2, false);
    return { once, level, again: GAME.run.pelican, same: GAME.run.pelicanLevel === level };
  })()`);
  check('a decision is stored on the run', out.once === 'dormant' || out.once === 'none', out.once);
  check('the level is remembered', out.level === undefined || (out.level >= 0 && out.level < 13), out.level);
  // a dormant plan that is passed becomes missed; that is the same plan, not a new roll
  const samePlan = out.again === out.once || (out.once === 'dormant' && out.again === 'missed');
  check('no second roll on the next level', samePlan && out.same, out);
});

scenario('the Pelican comes on its own and takes the knight to Reach', () => {
  fresh(3);
  const before = run('(() => ({ weapon: GAME.run.equipped.weapon && GAME.run.equipped.weapon.name, level: GAME.level.def.name }))()');
  run('(() => { GAME.run.pelican = "dormant"; GAME.run.pelicanLevel = 3; loadLevel(3, true); GAME.mode = "play"; return true; })()');
  tick(2);
  check('the ship arrives', run('__pelican.stage') === 'arrive', run('__pelican.stage'));
  check('it is above the knight', run('__pelican.pelican && __pelican.pelican.y < 200') === true, run('__pelican.pelican'));
  tick(2 * 60);
  check('the hatch opens', run('__pelican.stage') === 'abduct', run('__pelican.stage'));
  tick(3 * 60);
  check('the battlefield loads', run('GAME.level.def.name') === 'Reach: The Last Line', run('GAME.level.def.name'));
  check('the battle starts', run('__pelican.stage') === 'battle', run('__pelican.stage'));
  check('the knight keeps his weapon', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.name') === before.weapon, before);
  check('Master Chief is there', run('__pelican.ally') === true);
  check('the journal has the abduction', run('__journal.has("pelican-abduct")') === true);
  check('the journal has the Chief', run('__journal.has("pelican-chief")') === true);
});

scenario('the waves come and the Zealot follows them', () => {
  fresh(4);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; return true; })()');
  check('the field is Reach', run('GAME.level.def.name') === 'Reach: The Last Line');
  run('__pelican.spawnWave()');
  check('covenant arrive', run('GAME.enemies.length') > 0, run('GAME.enemies.length'));
  check('they are marked as covenant', run('GAME.enemies.every(e => e.covenant)') === true);
  for (let i = 0; i < 4; i++) {
    run('GAME.enemies = [];');
    tick(2 * 60);
  }
  check('the Zealot comes', run('__pelican.stage') === 'zealot', run('__pelican.stage'));
  check('the boss is the Zealot', run('GAME.boss && GAME.boss.name') === 'Elite Zealot');
  check('it has shields', run('__pelican.shield') > 0, run('__pelican.shield'));
  check('the journal has the Zealot', run('__journal.has("pelican-zealot")') === true);
});

scenario('the Zealot shield, attacks, fury and death work', () => {
  fresh(5);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  const hp0 = run('GAME.boss.hp');
  const sh0 = run('__pelican.shield');
  run('__pelican.hurt(100)');
  check('the shield takes the hit', run('__pelican.shield') < sh0, { sh0, now: run('__pelican.shield') });
  check('the health is untouched', run('GAME.boss.hp') === hp0);
  run('(() => { GAME.player.x = GAME.boss.x - 40; GAME.player.y = 270; GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("sword"); return true; })()');
  tick(30);
  check('the sword hits', run('GAME.player.hp') < 9000, run('GAME.player.hp'));
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("lunge"); return true; })()');
  tick(40);
  check('the lunge closes in', run('GAME.boss.x') < run('GAME.level.width - 360') || run('GAME.player.hp') < 9000);
  run('(() => { GAME.player.hp = 9000; GAME.player.iframes = 0; __pelican.attack("grenade"); return true; })()');
  tick(30);
  check('the grenade flies', run('GAME.projectiles.some(p => p.kind === "plasmagrenade")') === true);
  run('(() => { GAME.boss.shield = 0; __pelican.hurt(Math.ceil(GAME.boss.maxHp * 0.51)); return true; })()');
  tick(4);
  check('the fury starts at half health', run('GAME.boss.enraged') === true);
  check('the knight is alive', run('GAME.player.hp') > 0);
  const hp1 = run('GAME.boss.hp');
  run('(() => { GAME.player.x = GAME.boss.x - 200; GAME.player.y = 278; GAME.player.hp = 9000; GAME.player.iframes = 3; __pelican.tick(2 * 60); return true; })()');
  check('Master Chief shoots the Zealot', run('GAME.boss.hp') < hp1, { before: hp1, after: run('GAME.boss.hp') });
  check('Master Chief survives', run('__pelican.ally') === true);
});

scenario('the Zealot falls, the rifle is taken, and the road returns', () => {
  fresh(6);
  run('(() => { __pelican.enter(); GAME.player.hp = 9000; GAME.player.maxHp = 9000; __pelican.zealot(); __pelican.tick(3 * 60); return true; })()');
  run('__pelican.kill()');
  check('the death starts', run('__pelican.stage') === 'dying', run('__pelican.stage'));
  tick(4 * 60);
  check('the reward is given', run('__pelican.rifle') === true);
  check('the rifle is in the pack', run('GAME.run.inventory.some(i => i.base === "ma5")') === true);
  check('the rifle is equipped', run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.base') === 'ma5');
  check('the journal has the rifle', run('__journal.has("pelican-ma5")') === true);
  check('the Chief is unlocked', run('__chief.unlocked') === true);
  check('the rifle is saved', run('(() => { const s = JSON.parse(localStorage.getItem("hv-save-v1")); return !!(s && s.run && s.run.pelicanRifle); })()') === true);
  tick(4 * 60);
  check('the knight is back on the road', run('GAME.level.def.name') !== 'Reach: The Last Line', run('GAME.level.def.name'));
  check('the event is over', run('__pelican.active') === false);
  check('the run remembers the win', run('GAME.run.pelican') === 'won');
  check('the level boss is untouched', run('GAME.boss') === null || run('GAME.boss.name') !== 'Elite Zealot');
});

scenario('the MA5 fires, runs dry, and reloads', () => {
  const out = run(`(() => {
    const w = GAME.run.equipped.weapon;
    if (!w || w.base !== 'ma5') return { err: 'no rifle' };
    GAME.run.ma5Mag = 32; GAME.run.ma5Reload = 0;
    GAME.player.stam = 100;
    __guns.shoot();
    const one = { mag: GAME.run.ma5Mag, shots: GAME.projectiles.filter(p => p.kind === 'pellet').length };
    for (let i = 0; i < 31; i++) { GAME.player.state = 'idle'; GAME.player.t = 0; __guns.shoot(); }
    const dry = { mag: GAME.run.ma5Mag, reload: GAME.run.ma5Reload };
    return { one, dry };
  })()`);
  check('one shot leaves the magazine', out.one && out.one.mag === 31, out);
  check('the shot is a projectile', out.one && out.one.shots > 0, out);
  check('the magazine runs dry', out.dry && out.dry.mag === 0, out);
  check('the rifle reloads itself', out.dry && out.dry.reload > 0, out);
  run('(() => { __pelican.tick(90); return true; })()');
  check('the magazine is full again', run('GAME.run.ma5Mag') === 32);
});

scenario('Master Chief can be summoned and dismissed', () => {
  const out = run(`(() => {
    const a = __chief.toggle();
    const on = __chief.ally;
    const b = __chief.toggle();
    const off = __chief.ally;
    return { a, on, b, off, list: __summon.list };
  })()`);
  check('he joins', out.a === true && out.on === true, out);
  check('he stands down', out.b === true && out.off === false, out);
  check('he is in the summon list', out.list.indexOf('chief') >= 0, out.list);
});

scenario('the rifle and the Chief survive a save and load', () => {
  const B = boot(A.ls);
  const out = B.run(`(() => {
    __save.load();
    return {
      rifle: !!(GAME.run && GAME.run.inventory.some(i => i.base === 'ma5')),
      chief: !!(GAME.run && GAME.run.chief),
      journal: !!(window.__journal && __journal.has('pelican-ma5'))
    };
  })()`);
  check('the rifle comes back', out.rifle === true, out);
  check('the Chief comes back', out.chief === true, out);
  check('the journal page comes back', out.journal === true, out);
});

scenario('a normal run is not disturbed', () => {
  fresh(2);
  run('(() => { GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = 270; return true; })()');
  tick(60);
  check('the level boss still arrives', run('GAME.boss && GAME.boss.name') === run('GAME.level.boss.name'));
  check('the Pelican stayed away', run('__pelican.active') === false);
  check('the knight is alive', run('GAME.player.hp') > 0);
  check('the menu still lists thirteen levels', run('LEVEL_TOTAL') === 13);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL PELICAN CHECKS PASSED');
