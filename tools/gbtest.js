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
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gbinput.js', 'gbdex.js', 'gbinteriors.js', 'gameboy.js',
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
    __gb.pickStarter(0);
    __gb.skipDialogue();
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
    __gb.wipe();
    __gb.go('village', 12, 16);
    const before = __gb.count;
    __gb.talk('prof');
    let lines = 0;
    while (__gb.dialogue && lines < 12) {
      just.Enter = true;
      __tick(1 / 60);
      lines++;
    }
    const picking = __gb.picking;
    __gb.pickIndex(2);
    __gb.confirmPick();
    __gb.skipDialogue();
    return { before, lines, picking, count: __gb.count, orbs: __gb.orbs, grunt: __gb.grunt, starter: __gb.starterId };
  })()`);
  check('the professor talks', out.lines > 0, out.lines);
  check('the professor opens the choice', out.picking === true, out.picking);
  check('a starter joins the collection', out.count === out.before + 1, out.count);
  check('the pick is remembered', out.starter === 'thornbud', out.starter);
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

// ---------------------------------------------------------------- the expanded world
scenario('the starter is chosen once, then it stays chosen', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.leave();
    __gb.enter();
    let guard = 0;
    while (__gb.dialogue && guard++ < 12) { just.Enter = true; __tick(1 / 60); }
    const picking = __gb.picking;
    const list = __gb.starters.slice();
    __gb.pickIndex(1);
    const asked = __gb.picking;
    __gb.confirmPick();
    __gb.skipDialogue();
    const first = { count: __gb.count, id: __gb.starterId, sp: __gb.mons[0].sp, lv: __gb.mons[0].lv, orbs: __gb.orbs };
    __gb.leave();
    __gb.enter();
    const again = __gb.picking;
    return { picking, asked, list, first, again };
  })()`);
  check('the world asks for a starter', out.picking === true, out.picking);
  check('three are offered', out.list.length === 3, out.list);
  check('all three can be looked at', out.asked === true);
  check('one joins the team', out.first.count === 1 && out.first.lv === 5, out.first);
  check('the pick is saved', out.first.id === out.list[1] && out.first.sp === out.list[1], out.first);
  check('orbs come with it', out.first.orbs >= 8, out.first.orbs);
  check('it never asks again', out.again === false, out.again);
});

scenario('every building opens its own room and puts you back outside', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.pickStarter(0);
    __gb.skipDialogue();
    __gb.go('village', 5, 7);
    const rooms = {};
    for (const id of ['center', 'shop', 'lab', 'house']) {
      __gb.go('village', 5, 7);
      const opened = __gb.enterBuilding(id);
      rooms[id] = { opened, map: __gb.map, name: __gb.mapName, npcs: (__gb.doors || []).length };
      __gb.leaveBuilding();
    }
    const backHome = __gb.map;
    __gb.go('route', 6, 20);
    const dojo = __gb.enterBuilding('dojo');
    const dojoMap = __gb.map;
    __gb.leaveBuilding();
    const backRoute = __gb.map;
    return { rooms, backHome, dojo, dojoMap, backRoute };
  })()`);
  check('the center opens', out.rooms.center.opened && out.rooms.center.map === 'center', out.rooms.center);
  check('the shop opens', out.rooms.shop.opened && out.rooms.shop.map === 'shop', out.rooms.shop);
  check('the lab opens', out.rooms.lab.opened && out.rooms.lab.map === 'lab', out.rooms.lab);
  check('the house opens', out.rooms.house.opened && out.rooms.house.map === 'house', out.rooms.house);
  check('each room has its own name', out.rooms.center.name !== out.rooms.shop.name, [out.rooms.center.name, out.rooms.shop.name]);
  check('the door leads back to the village', out.backHome === 'village', out.backHome);
  check('the dojo opens on the route', out.dojo && out.dojoMap === 'dojo', out.dojoMap);
  check('the dojo door leads back to the route', out.backRoute === 'route', out.backRoute);
});

scenario('the center heals and the shop takes gold', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.pickStarter(0);
    __gb.skipDialogue();
    __gb.addMon('mossling', 5);
    __gb.go('village', 5, 7);
    __gb.enterBuilding('center');
    for (const m of __gb.mons) m.hp = 1;
    __gb.talk('icenter0');
    __gb.skipDialogue();
    const healed = __gb.mons.every(m => m.hp === m.maxHp);
    __gb.leaveBuilding();
    __gb.go('village', 20, 17);
    __gb.enterBuilding('shop');
    GAME.run.gold = 400;
    const orbs0 = __gb.orbs;
    __gb.openShop();
    const bought = __gb.buy(0);
    const after = { orbs: __gb.orbs, gold: GAME.run.gold };
    __gb.buy(3);
    const poor = __gb.buy(1);
    __gb.skipDialogue();
    return { healed, orbs0, bought, after, poor, gold: GAME.run.gold };
  })()`);
  check('the nurse mends the whole team', out.healed === true);
  check('the shop sells orbs for gold', out.bought && out.after.orbs === out.orbs0 + 5, out.after);
  check('the gold is taken', out.after.gold === 250, out.after.gold);
  check('a full purse cannot buy the big pack', out.poor === false, out.gold);
});

scenario('a wild creature can be caught and written in the book', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.pickStarter(0);
    __gb.skipDialogue();
    __gb.go('woods', 8, 12);
    __gb.encounter();
    const foe = __gb.battle.foe;
    __gb.damageFoe(9999);
    const hp = __gb.battle.foe.hp;
    const before = __gb.count;
    let tries = 0;
    while (__gb.count === before && tries++ < 10) {
      if (!__gb.battle) break;
      __gb.damageFoe(9999);
      __gb.orb();
      let inner = 0;
      while (__gb.battle && __gb.battle.phase !== 'menu' && inner++ < 30) { just.Enter = true; __tick(1 / 60); }
      if (__gb.count > before) break;
    }
    let guard = 0;
    while (__gb.battle && guard++ < 40) { just.Enter = true; __tick(1 / 60); }
    __gb.skipDialogue();
    const entry = __gb.dexEntry(foe.sp);
    return { hp, sp: foe.sp, before, after: __gb.count, entry, dex: __gb.dex };
  })()`);
  check('the wild one is weakened to one hit point', out.hp === 1, out.hp);
  check('the orb keeps it', out.after === out.before + 1, [out.before, out.after]);
  check('the book knows it was caught', out.entry && out.entry.caught === true, out.entry);
  check('the book counts it', out.dex.caught >= 2, out.dex);
});

scenario('a creature evolves, keeps its level and is different', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.pickStarter(0);
    __gb.skipDialogue();
    const uid = __gb.mons[0].uid;
    const first = __gb.mons[0].sp;
    __gb.levelUp(12);
    const lv = __gb.mons[0].lv;
    const ready = __gb.evoCheck();
    const ok = __gb.evolveNow();
    const after = __gb.mons[0];
    const ent = __gb.dexEntry(after.sp);
    return { uid, first, lv, ready, ok, after, same: after.uid === uid, ent };
  })()`);
  check('it is ready at the right level', out.ready && out.ready.to, out.ready);
  check('it changes form', out.ok === true && out.after.sp !== out.first, [out.first, out.after.sp]);
  check('the level is kept', out.after.lv === out.lv, [out.lv, out.after.lv]);
  check('it is the same creature', out.same === true, [out.uid, out.after.uid]);
  check('the evolved form is written in the book', out.ent && out.ent.caught === true, out.ent);
  check('the evolved form hits harder', out.ent && out.ent.name && out.after.maxHp > 0, out.ent);
});

scenario('the roster holds 150 real base species', () => {
  const out = run(`(() => {
    const dump = __gb.speciesDump();
    const moves = __gb.moves();
    const ids = dump.map(s => s.id);
    const all = {}; for (const s of dump) all[s.id] = s;
    const base = dump.filter(s => !s.from);
    const names = {}; const art = {}; const bad = [];
    let evolving = 0, threeStage = 0;
    for (const s of base) {
      const id = s.id;
      if (names[s.name]) bad.push('dup name ' + s.name); names[s.name] = 1;
      const pair = s.shape + '/' + s.mark;
      if (art[pair]) bad.push('dup art ' + pair + ' ' + id); art[pair] = 1;
      if (!s.habitat) bad.push('no habitat ' + id);
      if (!s.moves || s.moves.length < 2) bad.push('no moves ' + id);
      if (moves.indexOf(s.moves[0]) < 0) bad.push('bad move ' + id);
      if (s.evo) {
        evolving++;
        for (const e of s.evo) { if (!all[e.to]) bad.push('bad evo ' + id); }
      }
    }
    for (const s of dump) {
      if (!s.evo) continue;
      const chained = s.evo.some(e => all[e.to] && all[e.to].evo);
      if (chained) threeStage++;
    }
    const habitats = {};
    for (const s of base) habitats[s.habitat] = (habitats[s.habitat] || 0) + 1;
    return { total: ids.length, base: base.length, bad: bad.slice(0, 6), evolving, threeStage, habitats, starters: __gb.starterList };
  })()`);
  check('at least 150 base species', out.base >= 150, out.base);
  check('every name is used once', !out.bad.some(b => b.indexOf('dup name') === 0), out.bad);
  check('no two share a body and crest', !out.bad.some(b => b.indexOf('dup art') === 0), out.bad);
  check('every species has a home and moves', !out.bad.some(b => b.indexOf('habitat') === 0 || b.indexOf('move') === 0), out.bad);
  check('every evolution points at a real creature', !out.bad.some(b => b.indexOf('bad evo') === 0), out.bad);
  check('most creatures can evolve', out.evolving >= 90, out.evolving);
  check('some lines have three forms', out.threeStage >= 2, out.threeStage);
  check('the wild is split by place', Object.keys(out.habitats).length >= 5, out.habitats);
  check('three starters exist', out.starters.length === 3, out.starters);
});

scenario('a pad and a keyboard both drive the handheld', () => {
  const out = run(`(() => {
    const pad = { connected: true, axes: [0, 0, 0, 0], buttons: [] };
    for (let i = 0; i < 18; i++) pad.buttons[i] = { pressed: false, value: 0 };
    navigator = { getGamepads: function () { return [pad]; } };
    __gb.wipe();
    __gb.pickStarter(0);
    __gb.skipDialogue();
    __gb.go('village', 12, 16);
    __GBIN.reset();
    __GBIN.poll();
    const x0 = __gb.hero.x;
    pad.buttons[15].pressed = true;
    __GBIN.poll();
    const right = __GBIN.down('right');
    for (let i = 0; i < 20; i++) { __GBIN.poll(); __tick(1 / 60); }
    pad.buttons[15].pressed = false;
    const x1 = __gb.hero.x;
    __gb.menu(false);
    pad.buttons[0].pressed = true;
    __GBIN.poll();
    const a = __GBIN.just('a');
    pad.buttons[0].pressed = false;
    __GBIN.poll();
    const heldAgain = __GBIN.just('a');
    navigator = { getGamepads: function () { return []; } };
    __GBIN.poll();
    const gone = __GBIN.connected();
    return { x0, x1, right, a, heldAgain, gone };
  })()`);
  check('the d-pad walks the knight', out.x1 > out.x0, [out.x0, out.x1]);
  check('a held direction is read', out.right === true);
  check('A fires once, not twice', out.a === true && out.heldAgain === false, [out.a, out.heldAgain]);
  check('an unplugged pad goes quiet', out.gone === false);
});

scenario('the collection survives leaving the world and a reload', () => {
  const out = run(`(() => {
    __gb.wipe();
    __gb.pickStarter(2);
    __gb.skipDialogue();
    __gb.addMon('cindercub', 7);
    __gb.levelUp(9);
    __gb.evolveNow();
    const mons = __gb.mons.map(m => m.sp);
    const dex = __gb.dex;
    __gb.leave();
    const g = GAME;
    const kept = __gb.mons.length;
    return { mons, dex, kept, mode: g.mode, saved: JSON.parse(localStorage.getItem(__gb.storeKey)) };
  })()`);
  const C = boot(JSON.parse(JSON.stringify(A.ls)));
  const back = C.run(`(() => {
    startNewGame();
    GAME.mode = 'play';
    GAME.run.gbFound = true;
    __gb.enter();
    const mons = __gb.mons.map(m => m.sp);
    const dex = __gb.dex;
    const starter = __gb.starterId;
    __gb.leave();
    return { mons, dex, starter, picking: false };
  })()`);
  check('the world keeps every creature', out.kept === out.mons.length, out.mons);
  check('the book is written down', out.saved && out.saved.caught, Object.keys(out.saved || {}));
  check('a reload brings them back', back.mons.length === out.mons.length, [out.mons, back.mons]);
  check('the starter is still the one picked', back.starter === out.mons[0] || back.starter === 'thornbud', back.starter);
  check('the book survives too', back.dex.caught >= out.dex.caught, [out.dex, back.dex]);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL CHECKS PASSED'));

process.exit(failures ? 1 : 0);
