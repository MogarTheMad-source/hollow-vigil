// Dragon Ball saga, Part 1 test for Hollow Vigil.
// Boots every game script, then checks the whole episode:
//   1. the roll is one in a hundred and only once a run,
//   2. the episode plays: arrival, fight, Piccolo's charge, the sacrifice,
//      the ending, and the exact return to the spot the knight left,
//   3. one Dragon Ball is awarded, exactly once, and it does nothing,
//   4. the story flags are saved and survive a new run and a save/load,
//   5. Part 2 is pending but cannot start in the same run.
// Run: node tools/dragonsaga.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot() {
  const ctxStub = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({ width: String(s).length * 6 });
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
    getElementById: id => (id === 'game' ? canvasStub : null),
    querySelector: () => null,
    addEventListener: noop,
    body: { dataset: {}, appendChild: noop, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const store = {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: i => Object.keys(store)[i] || null
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'heaven.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'mimic.js', 'leprechaun.js',
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js',
    'godzilla.js', 'fish.js', 'wasteland.js', 'concert.js', 'poker.js', 'devroom.js', 'aquarium.js',
    'disco.js', 'fortune.js', 'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'bard.js',
    'dragonball.js', 'devmenu.js', 'eventdiag.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, store, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
const pct = v => (v * 100).toFixed(2) + '%';
const near = (v, t, tol) => Math.abs(v - t) <= tol;

const page = boot();
const run = page.run;

run(`__journal.disabled = true;`);

console.log('\nTHE EVENT IS REGISTERED');
const reg = run(`(() => ({
  dev: __dev.events.map(e => e.id),
  panel: __evd.list.map(e => e.id),
  chance: (__evd.list.find(e => e.id === 'dragonball') || {}).chance,
  api: typeof __dragonball
}))()`);
check('the dev menu lists the event', reg.dev.indexOf('dragonball') >= 0, reg.dev);
check('the diagnostic lists the event', reg.panel.indexOf('dragonball') >= 0, reg.panel);
check('the diagnostic shows 1%', reg.chance === 0.01, reg.chance);
check('the module is loaded', reg.api === 'object', reg.api);

console.log('\nTHE ROLL: 1% AND ONCE A RUN (2000 runs)');
const rates = run(`(() => {
  const N = 2000;
  let hit = 0, missing = 0, rolls = 0;
  for (let i = 0; i < N; i++) {
    startNewGame();
    GAME.mode = 'play';
    loadLevel(1, true);
    if (GAME.run.dragon === undefined) missing++;
    else if (GAME.run.dragon === 'waiting') hit++;
    GAME.run.dragonRolls = GAME.run.dragonRolls || 0;
    rolls += GAME.run.dragonRolls;
    // a second level load in the same run must never roll again
    loadLevel(2, true);
    GAME.run.dragonRolls = GAME.run.dragonRolls || 0;
  }
  return { N, hit, missing, rolls };
})()`);
check('the roll exists on every run', rates.missing === 0, rates.missing);
check('about 1% of runs place the tear', near(rates.hit / rates.N, 0.01, 0.008), pct(rates.hit / rates.N));
check('one roll for the whole run', rates.rolls === rates.N, rates.rolls);

console.log('\nTHE EPISODE PLAYS');
const play = run(`(() => {
  __dragonball.reset();
  startNewGame();
  GAME.mode = 'play';
  loadLevel(1, true);
  // stand on the tear, with no boss up: the event must open
  __dragonball.place();
  const rift = GAME.level.dragonRift;
  GAME.player.x = rift.x;
  GAME.player.y = rift.y - 40;
  const placed = !!rift;
  just.KeyE = true;
  update(1 / 60);
  const entered = __dragonball.active;
  const name = GAME.level.def.name;
  const panel = GAME.mode;
  // walk the arrival dialogue
  let guard = 0;
  while (__dragonball.plot.panel === 'intro' && guard++ < 40) __dragonball.next();
  const fight = __dragonball.plot.stage;
  const boss = !!(GAME.boss && GAME.boss.raditz);
  const bossHp = GAME.boss ? GAME.boss.maxHp : -1;
  // hit him down to the break point
  GAME.player.maxHp = 99999; GAME.player.hp = 99999;
  damageBoss(GAME, GAME.boss, 99999, GAME.boss.x, false);
  update(1 / 60);
  const phase1 = { stage: __dragonball.plot.stage, panel: __dragonball.plot.panel, hp: GAME.boss ? Math.round(GAME.boss.hp) : -1 };
  guard = 0;
  while (__dragonball.plot.panel === 'cut1' && guard++ < 40) __dragonball.next();
  const charging = __dragonball.plot.stage;
  const chargeTime = __dragonball.plot.chargeTime;
  // survive the charge
  for (let i = 0; i < Math.ceil(chargeTime * 60) + 10; i++) update(1 / 60);
  const beamStage = { stage: __dragonball.plot.stage, panel: __dragonball.plot.panel };
  guard = 0;
  while (__dragonball.plot.panel === 'cut2' && guard++ < 40) __dragonball.next();
  for (let i = 0; i < 150; i++) update(1 / 60);
  const grief = { stage: __dragonball.plot.stage, panel: __dragonball.plot.panel, raditzDead: !!(GAME.boss && GAME.boss.dead) };
  guard = 0;
  while (__dragonball.plot.panel === 'grief' && guard++ < 40) __dragonball.next();
  const endPanel = __dragonball.plot.panel;
  const endText = (__dragonball.panelText || []).join(' ');
  guard = 0;
  while (__dragonball.plot.panel === 'ending' && guard++ < 60) __dragonball.next();
  return { placed, entered, name, panel, fight, boss, bossHp, phase1, charging, chargeTime, beamStage, grief, endPanel, endText,
    active: __dragonball.active, mode: GAME.mode, has: __dragonball.has(), owned: __dragonball.owned,
    flags: __dragonball.flags, eligible: __dragonball.part2Eligible, item: __dragonball.item };
})()`);
check('the tear is placed on the level', play.placed === true);
check('walking into the tear opens the episode', play.entered === true);
check('the episode opens on its own title screen', play.panel === 'dragonball');
check('the arrival becomes a fight', play.fight === 'fight', play.fight);
check('Raditz is the boss', play.boss === true);
check('the fight stops at the break point, not a kill', play.phase1.stage === 'cut1' && play.phase1.hp > 0, play.phase1);
check('the cut leads to the charge', play.charging === 'charge', play.charging);
check('Piccolo needs time', play.chargeTime === 24, play.chargeTime);
check('the charge ends in the sacrifice', play.beamStage.panel === 'cut2', play.beamStage);
check('Raditz dies to the beam', play.grief.raditzDead === true && play.grief.panel === 'grief', play.grief);
check('the episode is called complete', (play.endText || '').indexOf('EPISODE 1 COMPLETE') >= 0, play.endText);
check('the ending says to be continued', play.endText.indexOf('TO BE CONTINUED') >= 0, play.endText);
check('the knight comes back to play', play.active === false && play.mode === 'play', { active: play.active, mode: play.mode });
check('the orb is in the pack', play.has === true && play.owned === true);
check('one orb, with no numbers', play.item && play.item.base === 'dragonball' &&
  play.item.dmg === undefined && play.item.armor === undefined && play.item.effect === undefined, play.item && play.item.name);
check('Part 2 is pending', play.flags.part_2_pending === true && play.flags.part_2_completed === false, play.flags);
check('Part 2 cannot start in this run', play.eligible === false, play.eligible);

console.log('\nTHE RETURN IS EXACT');
const back = run(`(() => {
  __dragonball.reset();
  startNewGame();
  GAME.mode = 'play';
  loadLevel(1, true);
  const before = {
    index: GAME.levelIndex, name: GAME.level.def.name,
    x: Math.round(GAME.player.x), y: Math.round(GAME.player.y),
    cam: Math.round(GAME.cam.x), hp: GAME.player.hp,
    enemies: GAME.enemies.length
  };
  const levelRef = GAME.level;
  const opened = __dragonball.start();
  // run the whole episode without the fight: the story's own turns
  let guard = 0;
  while (__dragonball.plot.panel === 'intro' && guard++ < 40) __dragonball.next();
  GAME.player.maxHp = 99999; GAME.player.hp = 99999;
  damageBoss(GAME, GAME.boss, 99999, GAME.boss.x, false);
  update(1 / 60);
  guard = 0;
  while (__dragonball.plot.panel === 'cut1' && guard++ < 40) __dragonball.next();
  for (let i = 0; i < 24 * 60 + 10; i++) update(1 / 60);
  guard = 0;
  while (__dragonball.plot.panel === 'cut2' && guard++ < 40) __dragonball.next();
  for (let i = 0; i < 150; i++) update(1 / 60);
  guard = 0;
  while (__dragonball.plot.panel === 'grief' && guard++ < 40) __dragonball.next();
  guard = 0;
  while (__dragonball.plot.panel === 'ending' && guard++ < 60) __dragonball.next();
  update(1 / 60);
  return {
    opened,
    sameLevel: GAME.level === levelRef,
    after: {
      index: GAME.levelIndex, name: GAME.level.def.name,
      x: Math.round(GAME.player.x), y: Math.round(GAME.player.y),
      cam: Math.round(GAME.cam.x), hp: Math.round(GAME.player.hp),
      enemies: GAME.enemies.length
    },
    before
  };
})()`);
check('the episode opens from a level', back.opened === true);
check('the level object is the same one', back.sameLevel === true);
check('same level index and name', back.after.index === back.before.index && back.after.name === back.before.name, back);
check('same spot', back.after.x === back.before.x && back.after.y === back.before.y, { before: back.before, after: back.after });
check('same camera', back.after.cam === back.before.cam, { before: back.before.cam, after: back.after.cam });
check('same enemies', back.after.enemies === back.before.enemies, { before: back.before.enemies, after: back.after.enemies });
check('same hit points (the trip is no free heal)', back.after.hp === Math.round(back.before.hp), { before: back.before.hp, after: back.after.hp });

console.log('\nTHE ORB IS AWARDED ONCE AND DOES NOTHING');
const orb = run(`(() => {
  const countBalls = () => (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length;
  const first = countBalls();
  __dragonball.give();
  __dragonball.give();
  const after = countBalls();
  const it = __dragonball.item;
  const before = { dmg: GAME.stats.dmg, armor: GAME.stats.armor, hp: GAME.player.maxHp };
  equipItem(GAME, it);
  const afterStats = { dmg: GAME.stats.dmg, armor: GAME.stats.armor, hp: GAME.player.maxHp };
  return {
    first, after, before, afterStats,
    equipped: Object.keys(GAME.run.equipped).filter(k => GAME.run.equipped[k] === it),
    keepsake: itemKeepsake(it),
    sellable: __dragonball.sellable(),
    fields: { dmg: it.dmg, armor: it.armor, effect: it.effect, v: it.v, use: it.use },
    flags: __dragonball.flags,
    stored: JSON.parse(localStorage.getItem('hv-dragonball-v1') || 'null')
  };
})()`);
check('the story awards one orb', orb.first === 1, orb.first);
check('a second award adds nothing', orb.after === 1, { first: orb.first, after: orb.after });
check('the orb has no combat numbers', orb.fields.dmg === undefined && orb.fields.armor === undefined &&
  orb.fields.effect === undefined && orb.fields.v === undefined && orb.fields.use === undefined, orb.fields);
check('the orb cannot be equipped', orb.equipped.length === 0, orb.equipped);
check('the orb changes no stat', orb.before.dmg === orb.afterStats.dmg && orb.before.armor === orb.afterStats.armor &&
  orb.before.hp === orb.afterStats.hp, { before: orb.before, after: orb.afterStats });
check('the shop will not buy the orb', orb.keepsake === true && orb.sellable === false, { keepsake: orb.keepsake, sellable: orb.sellable });
check('the flags have every required name',
  orb.flags.saga_started === true && orb.flags.part_1_completed === true && orb.flags.ball_owned === true &&
  orb.flags.part_2_pending === true && orb.flags.part_2_completed === false &&
  orb.flags.part_3_pending === false && orb.flags.part_3_completed === false, orb.flags);
check('the flags are written to the save profile', !!(orb.stored && orb.stored.part_1_completed === true), orb.stored);

console.log('\nTHE STORY SURVIVES A NEW RUN, A DEATH AND A RELOAD');
const survive = run(`(() => {
  const countBalls = () => (GAME.run.inventory || []).filter(it => it && it.base === 'dragonball').length;
  const runsBefore = __runs.count;
  startNewGame();                       // a new run, same slot
  const newRun = { balls: countBalls(), flags: __dragonball.flags, runs: __runs.count, eligible: __dragonball.part2Eligible };
  // die: the pack drops, the orb must not drop with it
  GAME.player.hp = 0; GAME.player.dead = true;
  playerDie(GAME);
  const corpses = GAME.corpses.map(c => (c.items || []).filter(it => it && it.base === 'dragonball').length);
  const afterDeath = { balls: countBalls(), mode: GAME.mode, corpses };
  restartAfterDeath(GAME);
  const afterRise = { balls: countBalls(), mode: GAME.mode };
  // save and load the slot
  const saved = __save.save();
  const loaded = __save.load();
  const afterLoad = { balls: countBalls(), flags: __dragonball.flags, owned: __dragonball.owned };
  // a completed story never rolls again
  let rerolls = 0;
  for (let i = 0; i < 200; i++) { startNewGame(); if (GAME.run.dragon !== undefined) rerolls++; }
  return { runsBefore, newRun, afterDeath, afterRise, saved, loaded, afterLoad, rerolls };
})()`);
check('a new run keeps the flags', survive.newRun.flags.part_1_completed === true, survive.newRun.flags);
check('a new run keeps the orb', survive.newRun.balls === 1, survive.newRun.balls);
check('the next run arms Part 2', survive.newRun.eligible === true, { runs: survive.newRun.runs, flags: survive.newRun.flags });
check('death drops no orb', survive.afterDeath.corpses.every(n => n === 0), survive.afterDeath);
check('rising again returns the orb', survive.afterRise.balls === 1, survive.afterRise);
check('the save writes and loads', survive.saved === true && survive.loaded === true);
check('a loaded save keeps the orb and the flags', survive.afterLoad.balls === 1 && survive.afterLoad.flags.part_1_completed === true &&
  survive.afterLoad.owned === true, survive.afterLoad);
check('a completed Part 1 never rolls again', survive.rerolls === 0, survive.rerolls);

console.log('\nTHE EVENT HOLDS ITS PLACE');
const rules = run(`(() => {
  __dragonball.reset();
  startNewGame();
  GAME.mode = 'play';
  loadLevel(1, true);
  __dragonball.place();
  const rift = GAME.level.dragonRift;
  GAME.player.x = rift.x; GAME.player.y = rift.y - 40;
  // a boss in the lane refuses the trip
  GAME.boss = createBoss(GAME.level.boss, 0);
  just.KeyE = true;
  update(1 / 60);
  const blocked = !__dragonball.active && !rift.taken;
  // with the boss gone, the tear works
  GAME.boss = null;
  just.KeyE = true;
  update(1 / 60);
  const open = __dragonball.active;
  // a death inside is a real death, back in the passage
  GAME.player.hp = 0; GAME.player.dead = true;
  playerDie(GAME);
  const died = { active: __dragonball.active, mode: GAME.mode, index: GAME.levelIndex };
  return { blocked, open, died };
})()`);
check('a live boss blocks the trip', rules.blocked === true);
check('the tear opens when the lane is clear', rules.open === true);
check('dying in the crater is a real death at home', rules.died.active === false && rules.died.mode === 'dead', rules.died);

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all Dragon Ball saga checks passed');
