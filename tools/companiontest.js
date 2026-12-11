// Companion health test for Hollow Vigil.
// Every fighting companion has its own health, takes real damage, can be
// defeated for the run, comes back in the next run, and still fights as hard
// as it did before.
// Run: node tools/companiontest.js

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
  addEventListener: noop,
  head: { appendChild: noop },
  body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.__pads = [];
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'hazards.js', 'gbdex.js', 'gameboy.js', 'chest.js', 'bride.js', 'west.js',
  'pelican.js', 'summon.js', 'companionhp.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

const run = code => vm.runInContext(code, sandbox);
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };
const info = id => run('__companion.info("' + id + '")');
const bodyOf = id => run('window.__summon.body("' + id + '", 1)');

function boot() {
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  run('if (window.__gb) __gb.wipe();');
  run('if (window.__dragon) __dragon.reset(); if (window.__bride) __bride.setCompanion(false);');
  run('GAME.player.x = 420; GAME.player.hp = 999; GAME.player.maxHp = 999;');
  run('GAME.enemies = []; GAME.projectiles = []; GAME.boss = null;');
  run('__summon.reset(); __companion.reset();');
  tick(45);
}

// ---------------------------------------------------------------- the bar
scenario('a companion has its own health and a bar of its own', () => {
  boot();
  run('GAME.run.doc = true;');
  run('__summon.select("doc"); __summon.summon("doc");');
  tick(2);
  const d = info('doc');
  check('Doc Holliday has health', !!d && d.hp === d.max && d.max > 0, d);
  check('his body stands in the world', !!bodyOf('doc'));
  const list = run('__companion.list()');
  check('the status list shows the body and its health', list.length === 1 && list[0].hp === d.max, list);
  check('the summon chip can read the health', run('__summon.hp("doc")').hp === d.hp, run('__summon.hp("doc")'));
  check('the panel shows him as a companion with health',
    run('__summon.rosterFor(1).filter(r => r.id === "doc")[0].down') === false);
});

scenario('an enemy bolt hits the companion and the bar drops', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc");');
  tick(45);
  const before = info('doc');
  run('const a = __west.ally; proj(GAME, {x: a.x + 4, y: a.y + 6, vx: 0, vy: 0, r: 5, dmg: 30, team: "enemy", life: 1, solid: false});');
  tick(2);
  const after = info('doc');
  check('the bolt takes health away', after.hp < before.hp, [before, after]);
  check('the bolt is spent on the companion', run('GAME.projectiles.filter(p => !p.dead).length') === 0,
    run('GAME.projectiles.length'));
  check('the health never goes below zero', after.hp >= 0, after);
});

scenario('an enemy in reach hurts the companion, and a boss can too', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc");');
  tick(45);
  const before = info('doc');
  run('GAME.enemies = [createEnemy("husk", __west.ally.x, __west.ally.y + 26, 0)];');
  tick(90);
  check('a husk beside the companion hurts him', info('doc').hp < before.hp, [before, info('doc')]);

  boot();
  run('GAME.player.x = GAME.level.arenaStart + 90;');
  run('GAME.run.doc = true; __summon.summon("doc");');
  tick(45);
  const b2 = info('doc');
  // a boss at rest in the arena: its body reaches the companion beside the knight
  run('GAME.boss = createBoss({name: "B", ai: "brute", x: GAME.level.arenaStart + 40, y: GAME.level.groundY - 60, w: 40, h: 50, hp: 9999, dmg: 30, color: "#fff"}, 0);');
  run('GAME.boss.state = "intro"; GAME.boss.t = 0;');
  tick(120);
  check('a boss beside the companion hurts him', info('doc').hp < b2.hp, [b2, info('doc')]);
});

// ---------------------------------------------------------------- defeat
scenario('a companion reaches zero, goes down and stays down for the run', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc");');
  tick(45);
  const d = info('doc');
  run('__companion.hurt("doc", ' + (d.max + 10) + ');');
  check('the books say he is down', run('__companion.down("doc")') === true);
  check('his mark is on the ground', run('__companion.falling.length') === 1, run('__companion.falling'));
  tick(90);
  check('the body leaves the fight', !bodyOf('doc'), bodyOf('doc'));
  check('the run remembers the defeat', run('GAME.run.palDown["doc"]') === 1);

  run('__summon.select("doc");');
  const called = run('__summon.summon("doc")');
  check('the panel refuses to call him again', called === false && !bodyOf('doc'), called);
  check('the refusal explains the run', /DOWN/i.test(String(run('__summon.notice'))), run('__summon.notice'));

  const rows = run('__summon.rosterFor(1)');
  check('the panel still lists him, marked down', rows.some(r => r.id === 'doc' && r.down === true), rows);
});

scenario('a fresh run brings the companion back at full health', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc"); __companion.hurt("doc", 999);');
  tick(90);
  check('he is down in this run', run('__companion.down("doc")') === true);
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play"; GAME.run.doc = true;');
  tick(45);
  check('a new run clears the defeat', run('__companion.down("doc")') === false);
  run('__summon.summon("doc");');
  tick(45);
  const d = info('doc');
  check('he answers again at full health', !!bodyOf('doc') && d && d.hp === d.max, d);
});

scenario('a save keeps the defeat and the unlocks', () => {
  boot();
  run('GAME.run.doc = true; GAME.run.brideCompanion = true;');
  run('__summon.summon("doc"); __companion.hurt("doc", 999);');
  tick(90);
  run('__save.save(1);');
  const gold = run('GAME.run.gold');
  run('__save.loadSlot(1); GAME.mode = "play";');
  tick(45);
  check('the saved run still has the companion down', run('__companion.down("doc")') === true);
  check('the save keeps the run itself', run('!!GAME.run') === true && run('GAME.run.gold') === gold, [gold, run('GAME.run && GAME.run.gold')]);
  check('his unlock is not taken away', run('!!GAME.run.doc') === true);
});

scenario('the other companions keep fighting when one goes down', () => {
  boot();
  run('GAME.run.doc = true; __bride.setCompanion(true);');
  run('__summon.summon("beatrix");');
  tick(45);
  const b = info('beatrix');
  check('Beatrix is out with her own health', !!bodyOf('beatrix') && b.hp === b.max, b);
  run('__companion.ko("beatrix");');
  tick(90);
  check('Beatrix is down and gone', run('__companion.down("beatrix")') === true && !bodyOf('beatrix'));

  run('__summon.summon("doc");');
  tick(45);
  check('Doc can still be called', !!bodyOf('doc') === true);
  const before = info('doc');
  run('GAME.enemies = [createEnemy("husk", 620, GAME.level.groundY, 0)];');
  tick(180);
  check('Doc still fights for the knight', run('GAME.enemies.length === 0 || GAME.enemies[0].hp < GAME.enemies[0].maxHp') === true,
    run('GAME.enemies.length ? GAME.enemies[0].hp : "none"'));
  check('Doc keeps his own health while he fights', info('doc').hp <= before.hp, [before, info('doc')]);
});

// ---------------------------------------------------------------- power
scenario('the fight is not changed: Doc still shoots like Doc', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc");');
  tick(45);
  run('GAME.enemies = [createEnemy("brute", 560, GAME.level.groundY, 0)];');
  run('GAME.enemies[0].hp = 100000; GAME.enemies[0].maxHp = 100000; GAME.enemies[0].speed = 0;');
  const before = run('GAME.enemies[0].hp');
  tick(600);                                     // ten seconds: about nine shots
  const lost = before - run('GAME.enemies[0].hp');
  check('Doc still lands his shots', lost > 0, lost);
  check('his damage per shot is unchanged (16 at level 0)', lost % 16 === 0, lost);

  run('GAME.run.chief = true; __summon.summon("chief");');
  tick(45);
  const c = info('chief');
  check('Master Chief keeps his own full health', !!bodyOf('chief') && c && c.max === 400, c);

  boot();
  run('window.__dragon.setFriend(true); __summon.summon("dragon");');
  tick(45);
  const dr = info('dragon');
  check('the dragon has the largest pool', dr && dr.max >= 400, dr);
});

// ---------------------------------------------------------------- creatures
scenario('a caught creature has health, can go down and cannot be called again', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("emberling", 8);');
  tick(2);
  const id = run('"gb:" + __gb.mons[0].uid');
  run('__summon.summon(' + JSON.stringify(id) + ');');
  tick(45);
  const c = info(id);
  check('the creature is out with health', !!run('__gb.allyOf(1)') && c.hp === c.max && c.max > 0, c);
  check('its pool is the summoned body, not the collection sheet', c.max > 60, c);
  const count = run('__gb.count');
  run('__companion.hurt(' + JSON.stringify(id) + ', 999);');
  tick(90);
  check('the creature goes down', run('__companion.down(' + JSON.stringify(id) + ')') === true);
  check('the body leaves the field', run('!__gb.allyOf(1)') === true);
  check('the collection still holds it', run('__gb.count') === count, [count, run('__gb.count')]);
  check('the summon is refused for this run', run('__summon.summon(' + JSON.stringify(id) + ')') === false);
  const rows = run('__summon.rosterFor(1)');
  check('the panel marks the creature down', rows.some(r => r.id === id && r.down === true), rows);

  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  tick(45);
  check('a new run clears the creature defeat', run('__companion.down(' + JSON.stringify(id) + ')') === false);
  run('__summon.summon(' + JSON.stringify(id) + ');');
  tick(45);
  check('the creature answers again', !!run('__gb.allyOf(1)') === true);
  check('its level is untouched', run('__gb.monInfo(__gb.mons[0].uid).lv') === 8, run('__gb.monInfo(__gb.mons[0].uid)'));
});

scenario('two knights, two independent companions', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("mossling", 6); __gb.addMon("emberling", 7);');
  tick(2);
  run('window.__coop.startLocal();');
  tick(2);
  const ids = run('__gb.mons.map(m => "gb:" + m.uid)');
  run('__summon.summon(' + JSON.stringify(ids[0]) + ', 1);');
  run('__summon.summon(' + JSON.stringify(ids[1]) + ', 2);');
  tick(45);
  const one = info(ids[0]);
  const two = info(ids[1]);
  check('both creatures are out', !!run('__gb.allyOf(1)') && !!run('__gb.allyOf(2)'), [!!run('__gb.allyOf(1)'), !!run('__gb.allyOf(2)')]);
  check('each has its own health record', one && two && one.max !== two.max, [one, two]);

  run('__companion.hurt(' + JSON.stringify(ids[0]) + ', 25, 1);');
  tick(2);
  check('Player 1 takes the damage', info(ids[0]).hp < one.max, [one, info(ids[0])]);
  check('Player 2 keeps full health', info(ids[1]).hp === two.hp, [two, info(ids[1])]);

  run('__companion.hurt(' + JSON.stringify(ids[0]) + ', 999, 1);');
  tick(90);
  check('Player 1 goes down alone', run('__companion.down(' + JSON.stringify(ids[0]) + ')') === true);
  check('Player 2 still stands', !!run('__gb.allyOf(2)') === true && run('__companion.down(' + JSON.stringify(ids[1]) + ')') === false);
});

scenario('a flask mends the companion beside the knight', () => {
  boot();
  run('GAME.run.doc = true; __summon.summon("doc"); GAME.run.flasks = 2;');
  tick(45);
  run('__companion.hurt("doc", 60); GAME.player.hp = 10;');
  const before = info('doc').hp;
  run('drinkFlask(GAME, GAME.player);');
  tick(2);
  const after = info('doc').hp;
  check('the flask gives some health back to the companion', after > before, [before, after]);
  check('the flask still gives none for free', run('GAME.run.flasks') === 1, run('GAME.run.flasks'));
  check('the companion cannot be healed over its maximum', after <= info('doc').max, after);
});

scenario('the panel and the chip still work with health in place', () => {
  boot();
  run('GAME.run.doc = true;');
  tick(2);
  run('__summon.openPanel(1);');
  tick(2);
  check('the panel opens', run('__summon.probe()').open === true, run('__summon.probe()'));
  run('__summon.closePanel();');
  run('__summon.summon("doc");');
  tick(2);
  check('the call still works', run('__summon.active') === 'doc', run('__summon.probe()'));
  run('__summon.dismiss("doc");');
  tick(2);
  check('a send home is not a defeat', run('__companion.down("doc")') === false && !!run('GAME.run.doc') === true);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL COMPANION HEALTH CHECKS PASSED'));
process.exit(failures ? 1 : 0);
