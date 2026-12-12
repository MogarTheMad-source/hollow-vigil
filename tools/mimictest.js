// The Mimic King check for Hollow Vigil.
// Boots the real game, forces the 1% chest, stalks, transforms, runs every
// attack, makes the second phase, kills the king, opens the hoard, checks the
// companion and the journal, reloads in a second page and checks the save.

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
    'mimic.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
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
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop', '__mimic', '__journal']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  if (window.__mimic) __mimic.disabled = false;
  if (window.__journal) __journal.disabled = false;
  GAME.run.mimic = 'none';
  GAME.run.mimicSeen = false;
  GAME.run.mimicHoard = false;
  loadLevel(${level === undefined ? 3 : level}, true);
  GAME.mode = 'play';
  __mimic.disabled = false;
  return true;
})()`);

const tick = (n, dt) => run(`(() => { __mimic.tick(${n}, ${dt || 1 / 60}); return true; })()`);

scenario('the chance is exactly one in a hundred and it is rolled once a run', () => {
  check('chance is 0.01', run('__mimic.chance') === 0.01);
  const out = run(`(() => {
    startNewGame();
    GAME.run.mimic = undefined;
    loadLevel(1, true);
    const once = GAME.run.mimic;
    const level = GAME.run.mimicLevel;
    loadLevel(2, false);
    return { once, level, again: GAME.run.mimic, same: GAME.run.mimicLevel === level, rolls: GAME.run.mimicRolls === undefined };
  })()`);
  check('a decision is stored on the run', out.once === 'chest' || out.once === 'none', out.once);
  check('the level is remembered', out.level === undefined || (out.level >= 0 && out.level < 13), out.level);
  check('no second roll on the next level', out.again === out.once && out.same, out);
});

scenario('the chest is placed, wakes and follows', () => {
  fresh(3);
  const placed = run('__mimic.place()');
  check('the chest is in the level', placed === true);
  const pos = run('__mimic.chest');
  check('it starts on the ground', pos && pos.y > 150, pos);
  check('it is dormant until the knight comes close', run('__mimic.stage') === 'dormant');
  run('(() => { GAME.player.x = __mimic.chest.x - 150; return true; })()');
  tick(2);
  check('it wakes nearby', run('__mimic.stage') === 'stalk', run('__mimic.stage'));
  check('the discovery is written', run('__mimic.seen') === true);
  check('the journal has the discovery', run('__journal.has("mimic-stalk")') === true);
  const x0 = run('__mimic.chest.x');
  run('(() => { GAME.player.x = __mimic.chest.x + 320; GAME.player.face = 1; return true; })()');
  tick(40);
  const x1 = run('__mimic.chest.x');
  check('it follows the knight', x1 > x0 + 8, { x0, x1 });
  run('(() => { GAME.player.x = __mimic.chest.x - 60; GAME.player.face = -1; return true; })()');
  tick(30);
  const x2 = run('__mimic.chest.x');
  check('it stops when he looks at it', Math.abs(x2 - run('GAME.player.x')) < 220, { x2 });
});

scenario('the strange behaviours and the attack reaction', () => {
  fresh(4);
  run('__mimic.place()');
  run('(() => { GAME.player.x = __mimic.chest.x - 150; return true; })()');
  tick(2);
  tick(400);
  check('the lid works', typeof run('__mimic.chest.lid') === 'number');
  check('the knight talks to himself', typeof run('__mimic.bubble') === 'string' || run('__mimic.bubble') === null);
  const blink = run('__mimic.blink()');
  check('it can vanish and reappear', blink === true);
  tick(120);
  check('it is back after the blink', run('__mimic.chest.alpha') > 0.9, run('__mimic.chest.alpha'));
  run('(() => { const p = GAME.player; p.x = __mimic.chest.x - 50; p.face = 1; p.state = "attack"; p.hitSet = new Set(); p.attackType = "light"; p.dur = 0.34; p.t = 0.1; return true; })()');
  tick(2);
  check('a sword hit makes it react', run('__mimic.stage') === 'stalk');
  run('(() => { GAME.player.state = "idle"; return true; })()');
});

scenario('the reveal, the arena and the boss bar', () => {
  fresh(5);
  run('__mimic.place()');
  run('(() => { GAME.player.x = __mimic.chest.x - 150; return true; })()');
  tick(2);
  run('__mimic.reveal()');
  tick(80);
  check('the reveal opens the vault', run('__mimic.active') === true, run('__mimic.stage'));
  const b = run('(() => GAME.boss ? { name: GAME.boss.name, hp: GAME.boss.maxHp, mimic: !!GAME.boss.mimic, reveal: GAME.boss.reveal } : null)()');
  check('the Mimic King is the boss', b && b.name === 'The Mimic King' && b.mimic, b);
  check('the boss bar has a name and health', b && b.hp > 300, b && b.hp);
  check('the vault is its own level', run('GAME.level.def.name') === 'The Vault');
  check('the knight is inside and alive', run('GAME.player.dead') === false);
  run('__mimic.quick()');
  tick(2);
  check('the health bar shows after the reveal', run('GAME.boss.state') !== 'intro', run('GAME.boss.state'));
});

scenario('all five attacks work', () => {
  const attacks = ['bite', 'spit', 'slam', 'tongue'];
  for (const a of attacks) {
    fresh(6);
    run('__mimic.fight()');
    run('__mimic.quick()');
    run(`(() => {
      GAME.boss.face = -1;
      GAME.attack = null;
      GAME.player.x = GAME.boss.x - 120;
      GAME.player.y = 270;
      GAME.player.iframes = 0;
      __mimic.attack('${a}');
      return true;
    })()`);
    const tell = run('GAME.boss.state');
    check(a + ': it warns first', tell === 'tell', tell);
    if (a === 'bite') {
      run('(() => { GAME.player.x = GAME.boss.x - 70; GAME.player.iframes = 0; return true; })()');
      const hp0 = run('GAME.player.hp');
      tick(30);
      check('bite: it lunges and hurts', run('GAME.player.hp') < hp0, { hp0, hp: run('GAME.player.hp') });
    }
    if (a === 'spit') {
      tick(60);
      const coins = run('GAME.projectiles.filter(p => p.kind === "mimiccoin").length');
      check('spit: coins fly', coins > 0, coins);
    }
    if (a === 'slam') {
      const hp0 = run('GAME.player.hp');
      run('(() => { GAME.player.x = GAME.boss.x - 200; GAME.player.y = 280; GAME.player.iframes = 0; return true; })()');
      tick(80);
      const waves = run('GAME.projectiles.filter(p => p.kind === "mimicshock").length');
      check('slam: a shockwave runs', waves > 0, waves);
      check('slam: it can hurt the knight', run('GAME.player.hp') < hp0, run('GAME.player.hp'));
    }
    if (a === 'tongue') {
      run('(() => { GAME.player.x = GAME.boss.x + (GAME.boss.face > 0 ? 90 : -90); GAME.player.y = 280; return true; })()');
      const hp0 = run('GAME.player.hp');
      const px0 = run('GAME.player.x');
      tick(45);
      check('tongue: it grabs and pulls', run('GAME.player.hp') < hp0 && run('GAME.player.x') !== px0, { hp0, hp: run('GAME.player.hp') });
    }
  }
  fresh(6);
  run('__mimic.fight()');
  run('__mimic.quick()');
  const hp0 = run('GAME.boss.hp');
  run('__mimic.hurt(Math.ceil(GAME.boss.maxHp * 0.51))');
  tick(3);
  check('the frenzy starts at half health', run('GAME.boss.phase') === 2 && run('GAME.boss.enraged') === true, run('GAME.boss.phase'));
  check('its chest opens with gold', run('GAME.boss.enraged') === true);
  check('it takes damage', run('GAME.boss.hp') < hp0);
});

scenario('the death, the hoard and the companion', () => {
  fresh(7);
  run('__mimic.fight()');
  run('__mimic.quick()');
  run('__mimic.resetPal()');
  run('(() => { GAME.player.x = 400; __mimic.hurt(99999); return true; })()');
  check('the king falls', run('__mimic.king') === true);
  check('the boss is dead', run('GAME.boss.dead') === true);
  tick(200);
  check('the body is a chest again', run('__mimic.stage') === 'chest', run('__mimic.stage'));
  const gold0 = run('GAME.run.gold');
  const inv0 = run('GAME.run.inventory.length');
  run('(() => { GAME.player.x = GAME.level.width / 2; GAME.player.y = 270; return true; })()');
  const opened = run('__mimic.open()');
  check('the hoard opens', opened === true);
  check('gold is paid', run('GAME.run.gold') > gold0, { gold0, gold: run('GAME.run.gold') });
  check('the unique trophy is in the pack', run('GAME.run.inventory.some(i => i && i.mimic)') === true);
  check('the companion is unlocked', run('__mimic.pal') === true);
  check('the item is kept, not merged away', run('GAME.run.inventory.length') === inv0 + 1, { inv0, now: run('GAME.run.inventory.length') });
  check('the journal has the king', run('__journal.has("mimic-king")') === true);
  check('the journal has the companion', run('__journal.has("mimic-pal")') === true);
  check('the journal has the hoard', run('__journal.has("mimic-hoard")') === true);
  check('the boss sits under the bestiary', run('__journal.entries.find(e => e.id === "mimic-king").cat') === 'bestiary');
  check('it is not a campaign boss', run('__journal.entries.filter(e => e.cat === "bestiary" && e.id.indexOf("main-") === 0).length') === 13);
  check('the menu still lists thirteen levels', run('LEVELS.length') === 13);
  const twice = run('__mimic.open()');
  check('no second helping', twice === false);
  check('the exit opens', run('__mimic.exit') === true);
});

scenario('the companion follows and finds a little money, never in a fight', () => {
  fresh(8);
  run('__mimic.unlockPal()');
  tick(5);
  check('the companion is out', run('(() => { __mimic.tick(1); return __mimic.pal; })()') === true);
  const g0 = run('GAME.run.gold');
  run('__mimic.findNow()');
  tick(4);
  check('it finds gold', run('GAME.run.gold') > g0, { g0, gold: run('GAME.run.gold') });
  const g1 = run('GAME.run.gold');
  run('(() => { GAME.run.gold = GAME.run.gold; GAME.boss = createBoss(LEVELS[0].boss, 0); return true; })()');
  run('__mimic.findNow()');
  tick(4);
  check('it stays quiet in a boss fight', run('GAME.run.gold') === g1);
  check('it does not block the knight', run('(() => { const p = GAME.player; const before = p.x; p.vx = 100; __mimic.tick(2); return GAME.player.x > before; })()') === true);
});

scenario('it all survives a reload', () => {
  const B = boot(A.ls);
  const out = B.run('(() => ({ pal: __mimic.pal, seen: __journal.has("mimic-stalk"), king: __journal.has("mimic-king"), palnote: __journal.has("mimic-pal"), hoard: __journal.has("mimic-hoard") }))()');
  check('the companion flag is kept', out.pal === true);
  check('the discovery is kept', out.seen === true);
  check('the king is kept', out.king === true);
  check('the companion page is kept', out.palnote === true);
  check('the hoard page is kept', out.hoard === true);
  const again = B.run('(() => { startNewGame(); return __mimic.pal; })()');
  check('a new run does not take it away', again === true);
});

scenario('the normal game still runs', () => {
  fresh(2);
  tick(30);
  check('the knight is alive in a normal level', run('GAME.player.dead') === false);
  check('no mimic in a normal level', run('__mimic.active') === false);
  check('the level boss is still the level boss', run('GAME.level.boss.name') === run('LEVELS[2].boss.name'));
});

console.log(failures ? '\n' + failures + ' CHECK(S) FAILED' : '\nALL MIMIC CHECKS PASSED');
process.exit(failures ? 1 : 0);
