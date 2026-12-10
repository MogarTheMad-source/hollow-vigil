// Game Boy check for Hollow Vigil.
// Boots the real game, opens the handheld from the pack, walks the world,
// catches a creature, beats trainers and the grunt, summons a creature in
// Hollow Vigil, and reloads the page to prove the collection is kept.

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
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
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
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}

const A = boot();
const run = A.run;
const fresh = () => run(`(() => {
  __gb.disabled = false;
  __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
  __secret.disabled = true; __journal.disabled = true;
  __pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true;
  startNewGame();
  GAME.run.riftPlan = { hit: false, at: 0, fired: false };
  GAME.run.pastPlan = { hit: false, at: 0, fired: false };
  GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
  GAME.run.piratePlan = { hit: false, at: 0, fired: false };
  GAME.mode = 'play';
  return true;
})()`);

scenario('the relic comes from the same chest roll and opens from the pack', () => {
  fresh();
  const out = run(`(() => {
    loadLevel(2, true);
    GAME.mode = 'build';
    const gb = { uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy', name: 'GAME BOY', effect: 'none', v: 0, desc: 'X' };
    GAME.run.inventory.push(gb);
    const before = { level: GAME.level.def.name, x: GAME.player.x, hp: GAME.player.hp, enemies: GAME.enemies.length };
    equipItem(GAME, gb);
    return {
      open: __gb.active, map: __gb.map, name: __gb.mapName, mode: GAME.mode,
      kept: GAME.run.inventory.some(it => it === gb),
      equipped: GAME.run.equipped.relic === gb,
      same: GAME.level.def.name === before.level && GAME.player.x === before.x &&
        GAME.player.hp === before.hp && GAME.enemies.length === before.enemies,
      chance: __gb.chance
    };
  })()`);
  check('the old 1% chance is unchanged', out.chance === 0.01, out.chance);
  check('equipping it opens Mossbell Village', out.open === true && out.name === 'MOSSBELL VILLAGE', out.name);
  check('the relic stays in the pack and in the hand', out.kept === true && out.equipped === true);
  check('the platformer level is not touched', out.same === true, out.mode);
  const again = run(`(() => {
    __gb.leave();
    GAME.mode = 'build';
    const it = GAME.run.inventory.filter(x => x && x.base === 'gameboy')[0];
    equipItem(GAME, it);
    const open = __gb.active;
    __gb.leave();
    return open;
  })()`);
  check('the same relic opens it again', again === true);
});

scenario('you can walk in four directions and walls stop you', () => {
  const out = run(`(() => {
    __gb.go('village', 12, 16);
    for (let i = 0; i < 10 && __gb.dialogue; i++) { just.Enter = true; __tick(1 / 60); }
    const x0 = __gb.hero.x;
    keys.KeyD = true; for (let i = 0; i < 24; i++) __tick(1 / 60); keys.KeyD = false;
    const x1 = __gb.hero.x;
    keys.KeyA = true; for (let i = 0; i < 12; i++) __tick(1 / 60); keys.KeyA = false;
    const x2 = __gb.hero.x;
    keys.KeyW = true; for (let i = 0; i < 12; i++) __tick(1 / 60); keys.KeyW = false;
    const up = __gb.hero;
    __gb.go('village', 5, 8);
    keys.KeyW = true; for (let i = 0; i < 90; i++) __tick(1 / 60); keys.KeyW = false;
    const wall = __gb.hero;
    return { x0, x1, x2, dir: up.dir, upY: up.y, wallY: wall.y };
  })()`);
  check('right walks right', out.x1 > out.x0, [out.x0, out.x1]);
  check('left walks back', out.x2 < out.x1, [out.x1, out.x2]);
  check('up faces up and moves up', out.dir === 'up', out.dir);
  check('the house wall stops the walk', out.wallY > 218, out.wallY);
});

scenario('the professor hands over a creature and orbs', () => {
  const out = run(`(() => {
    __gb.go('village', 12, 16);
    const before = __gb.count;
    __gb.talk('prof');
    let lines = 0;
    while (__gb.dialogue && lines < 12) {
      just.Enter = true;
      __tick(1 / 60);
      lines++;
    }
    return { before, lines, count: __gb.count, orbs: __gb.orbs, grunt: __gb.grunt };
  })()`);
  check('the professor talks', out.lines > 0, out.lines);
  check('a starter joins the collection', out.count === out.before + 1, out.count);
  check('orbs come with it', out.orbs >= 8, out.orbs);
  check('summoning is still locked', out.grunt === false);
});

scenario('a wild creature fights, weakens and is caught', () => {
  const out = run(`(() => {
    __gb.go('route', 21, 9);
    __gb.heal();
    const before = __gb.count;
    __gb.encounter();
    const b0 = __gb.battle;
    __gb.choose(0);
    const b1 = __gb.battle;
    const phases = [b1 && b1.phase];
    for (let i = 0; i < 12 && __gb.battle && __gb.battle.phase !== 'menu'; i++) { __gb.advance(); phases.push(__gb.battle && __gb.battle.phase); }
    __gb.damageFoe(999);
    const rnd = Math.random;
    Math.random = () => 0.01;
    __gb.orb();
    Math.random = rnd;
    for (let i = 0; i < 8 && __gb.battle && __gb.battle.phase !== 'over'; i++) __gb.advance();
    const b2 = __gb.battle;
    const count = __gb.count;
    __gb.closeBattle();
    return { kind: b0 && b0.kind, foeHp0: b0 && b0.foe.hp, foeHp1: b1 && b1.foe.hp, result: b2 && b2.result, before, count, phases, b2, probe: __gb.probe() };
  })()`);
  check('a wild battle opens', out.kind === 'wild', out.kind);
  check('a move damages the foe', out.foeHp1 < out.foeHp0, [out.foeHp0, out.foeHp1]);
  if (out.result !== 'CAUGHT') console.log('  debug ' + JSON.stringify({ phases: out.phases, b2: out.b2, probe: out.probe }));
  check('the orb catches it', out.result === 'CAUGHT', out.result);
  check('it joins the collection', out.count === out.before + 1, out.count);
});

scenario('trainers are optional and the grunt is the goal', () => {
  const out = run(`(() => {
    __gb.heal();
    const orbsBefore = __gb.orbs;
    __gb.fight('tavi');
    const trainerFight = !!__gb.battle;
    __gb.winNow();
    __gb.closeBattle();
    const orbsAfter = __gb.orbs;
    const locked = __gb.unlocked;
    __gb.fight('grunt');
    const gruntFight = !!__gb.battle;
    __gb.winNow();
    const unlocked = __gb.unlocked;
    __gb.closeBattle();
    __gb.leave();
    return { trainerFight, orbsBefore, orbsAfter, locked, gruntFight, unlocked, mode: GAME.mode, map: __gb.map };
  })()`);
  check('a trainer battle starts', out.trainerFight === true);
  check('the trainer pays in orbs', out.orbsAfter > out.orbsBefore, [out.orbsBefore, out.orbsAfter]);
  check('the grunt battle starts', out.gruntFight === true);
  check('the grunt unlocks summoning', out.locked === false && out.unlocked === true);
  check('the handheld lets you go home', out.mode === 'play' && out.map === null, out.mode);
});

scenario('the collection panel summons a creature in Hollow Vigil', () => {
  const out = run(`(() => {
    const panel = __gb.openPanel();
    const open = __gb.collectionOpen;
    __gb.pick(0);
    const summoned = __gb.summon();
    __gb.closePanel();
    return { panel, open, summoned, ally: __gb.ally, closed: __gb.collectionOpen };
  })()`);
  check('the panel opens in the main game', out.panel === true && out.open === true);
  check('a creature is called out', out.summoned === true && !!out.ally, out.ally);
  check('the panel closes again', out.closed === false);
});

scenario('a summoned creature fights enemies and boss fights', () => {
  const out = run(`(() => {
    GAME.player.hp = 500; GAME.player.maxHp = 500;
    const e = createEnemy('husk', GAME.player.x + 60, GAME.level.groundY, 0);
    e.hp = 200; e.maxHp = 200;
    GAME.enemies.push(e);
    const e0 = e.hp;
    for (let i = 0; i < 130; i++) __tick(1 / 60);
    const e1 = e.hp;
    GAME.enemies = [];
    __gb.dismiss();
    __gb.summonUid(__gb.mons[0].uid);
    GAME.player.x = GAME.level.arenaStart + 120;
    GAME.player.y = GAME.level.groundY - 22;
    GAME.boss = createBoss(GAME.level.boss, GAME.levelIndex);
    GAME.boss.x = GAME.player.x + 80;
    GAME.boss.y = GAME.player.y;
    const b0 = GAME.boss.hp;
    const probes = [];
    for (let i = 0; i < 130; i++) { __tick(1 / 60); if (i % 20 === 0) probes.push(__gb.probe()); }
    const b1 = GAME.boss ? GAME.boss.hp : 0;
    return { e0, e1, b0, b1, ally: __gb.ally, mode: GAME.mode, probes };
  })()`);
  check('it hits a normal enemy', out.e1 < out.e0, [out.e0, out.e1]);
  if (!(out.b1 < out.b0)) console.log('  debug ' + JSON.stringify(out.probes));
  check('it hits a boss', out.b1 < out.b0, [out.b0, out.b1]);
  check('it stays at your side', !!out.ally);
});

scenario('closing the game keeps the collection and the save', () => {
  const out = run(`(() => {
    const saved = __save.save();
    return { saved, count: __gb.count, grunt: __gb.grunt, summon: __gb.summonName, level: GAME.levelIndex };
  })()`);
  check('the main save is written', out.saved === true);

  const B = boot(JSON.parse(JSON.stringify(A.ls)));
  const runB = B.run;
  const loaded = runB(`(() => {
    const ok = __save.load();
    return {
      ok, count: __gb.count, grunt: __gb.grunt, unlocked: __gb.unlocked,
      level: GAME.levelIndex, mons: __gb.mons, orbs: __gb.orbs
    };
  })()`);
  check('the collection survives a reload', loaded.count === out.count, loaded.count);
  check('every creature keeps its name, level and hp', loaded.mons.length === out.count && loaded.mons.every(m => m.sp && m.lv >= 1 && m.maxHp > 0), loaded.mons);
  check('the grunt win and the unlock survive', loaded.grunt === true && loaded.unlocked === true);
  check('the main save still loads', loaded.ok === true && loaded.level === out.level, loaded.level);

  const back = runB(`(() => {
    __gb.openPanel();
    const panel = __gb.collectionOpen;
    __gb.pick(0);
    const summoned = __gb.summon();
    __gb.closePanel();
    const ally = __gb.ally;
    return { panel, summoned, ally };
  })()`);
  check('you can summon again after the reload', back.summoned === true && !!back.ally, back.ally);
});

scenario('an old save that spent the relic gets it back', () => {
  const C = boot(JSON.parse(JSON.stringify(A.ls)));
  const runC = C.run;
  const out = runC(`(() => {
    startNewGame();
    GAME.mode = 'play';
    loadLevel(0, true);
    GAME.run.gbFound = true;
    GAME.run.inventory = GAME.run.inventory.filter(it => it && it.base !== 'gameboy');
    const before = GAME.run.inventory.filter(it => it && it.base === 'gameboy').length;
    for (let i = 0; i < 80; i++) __tick(1 / 60);
    const after = GAME.run.inventory.filter(it => it && it.base === 'gameboy').length;
    return { before, after, found: __gb.found };
  })()`);
  check('the old save had no handheld', out.before === 0);
  check('the repair puts one back', out.after === 1, out.after);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL CHECKS PASSED'));
process.exit(failures ? 1 : 0);
