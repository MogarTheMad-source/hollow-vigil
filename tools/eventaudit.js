// Random event audit for Hollow Vigil.
// Boots every game script, then:
//   1. triggers every registered event from a normal level and checks it comes
//      back to the same level in play mode,
//   2. samples every trigger point many times and compares the rate it sees
//      with the rate written in the code,
//   3. counts the chests in a run, to explain how often the hoard can appear.
// Run: node tools/eventaudit.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot() {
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
  const store = {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'heaven.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'mimic.js', 'leprechaun.js',
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js', 'godzilla.js',
    'fish.js', 'wasteland.js', 'concert.js', 'poker.js', 'devroom.js', 'aquarium.js',
    'disco.js', 'fortune.js', 'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'bard.js', 'dragonball.js',
    'devmenu.js', 'eventdiag.js'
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

// ---------------------------------------------------------------- 1. activation
run(`
  __west.disabled = false; __ufo.disabled = false; __sea.disabled = false;
  __gb.disabled = false; __secret.disabled = false; __journal.disabled = true;
`);

const events = run(`__dev.events`);
console.log('\nREGISTERED EVENTS: ' + events.length);
for (const e of events) console.log('  ' + e.id.padEnd(14) + e.kind.padEnd(7) + e.chance);

console.log('\nEVERY EVENT TRIGGERS AND COMES BACK');
for (const e of events) {
  const out = run(`(() => {
    __journal.disabled = true;
    // a random event must not hijack the level this test starts from
    const r = Math.random; Math.random = () => 0.9;
    startNewGame();
    Math.random = r;
    GAME.mode = 'play';
    const before = { level: GAME.levelIndex, name: GAME.level.def.name, mode: GAME.mode, items: GAME.run.inventory.length, gold: GAME.run.gold };
    __dev.trigger('${e.id}');
    const mid = {
      level: GAME.level ? GAME.level.def.name : null,
      index: GAME.levelIndex,
      mode: GAME.mode,
      test: !!GAME.devTest,
      api: (() => { const a = window['${e.id}' === 'hazards' ? '__hz' : '${e.api || ''}']; return null; })()
    };
    const r2 = Math.random; Math.random = () => 0.9;
    __dev.exit();
    Math.random = r2;
    const after = { level: GAME.levelIndex, name: GAME.level.def.name, mode: GAME.mode, items: GAME.run.inventory.length, gold: GAME.run.gold };
    GAME.devTest = false;
    return { before, mid, after };
  })()`);
  const moved = out.mid.name !== out.before.name || out.mid.mode !== out.before.mode || out.mid.index !== out.before.index;
  const back = out.after.name === out.before.name && out.after.index === out.before.index && out.after.mode === 'play';
  const marked = out.mid.test === true;
  check(e.id.padEnd(12) + ' activates', moved, out.mid);
  check(e.id.padEnd(12) + ' returns to the level', back, out.after);
  check(e.id.padEnd(12) + ' marks test mode', marked);
}

// ---------------------------------------------------------------- 2. the rates
console.log('\nRUN START PLANS (4000 starts)');
const starts = run(`(() => {
  const N = 4000;
  const keys = ['riftPlan', 'pastPlan', 'hunterPlan', 'piratePlan', 'westPlan'];
  const hits = {}; const missing = {};
  for (const k of keys) { hits[k] = 0; missing[k] = 0; }
  let brideHit = 0, brideMissing = 0;
  for (let i = 0; i < N; i++) {
    startNewGame();
    for (const k of keys) {
      const p = GAME.run[k];
      if (!p) { missing[k]++; continue; }
      if (p.hit) hits[k]++;
    }
    const b = GAME.run.bride && GAME.run.bride.plan;
    if (!b) brideMissing++; else if (b.hit) brideHit++;
  }
  return { N, hits, missing, brideHit, brideMissing };
})()`);
const runWant = { riftPlan: [0.15, 0.03], pastPlan: [0.10, 0.025], hunterPlan: [0.01, 0.008], piratePlan: [0.10, 0.025], westPlan: [0.03, 0.012] };
for (const k of Object.keys(runWant)) {
  const [want, tol] = runWant[k];
  const rate = starts.hits[k] / starts.N;
  check(k + ' ' + pct(want), starts.missing[k] === 0 && near(rate, want, tol), { rate: pct(rate), missing: starts.missing[k] });
}
check('bride 1%', starts.brideMissing === 0 && near(starts.brideHit / starts.N, 0.01, 0.008), { rate: pct(starts.brideHit / starts.N), missing: starts.brideMissing });

console.log('\nFIRST LEVEL PLANS (3000 runs, level 2)');
const level = run(`(() => {
  const N = 3000;
  let mimic = 0, giant = 0, kraken = 0, pizza = 0, clover = 0, ufo = 0, fish = 0, waste = 0, pelican = 0;
  let dragon = 0, dragonMissing = 0;
  let mimicMissing = 0, giantMissing = 0, krakenMissing = 0, pizzaMissing = 0, cloverMissing = 0;
  let ufoMissing = 0, fishMissing = 0, wasteMissing = 0, pelicanMissing = 0;
  let doors = 0;
  for (let i = 0; i < N; i++) {
    __journal.disabled = true;
    startNewGame();
    GAME.mode = 'play';
    // the fish rolls on every level load; here it must be one roll, on level 2
    if (GAME.run) GAME.run.strangerMet = false;
    loadLevel(1, true);
    if (GAME.run.mimic === undefined) mimicMissing++; else if (GAME.run.mimic === 'chest') mimic++;
    if (GAME.run.giant === undefined) giantMissing++; else if (GAME.run.giant === 'dormant') giant++;
    if (GAME.run.kraken === undefined) krakenMissing++; else if (GAME.run.kraken === 'dormant') kraken++;
    if (GAME.run.pizza === undefined) pizzaMissing++; else if (GAME.run.pizza === 'pending') pizza++;
    if (GAME.run.clover === undefined) cloverMissing++; else if (GAME.run.clover === 'rainbow' || GAME.run.clover === 'taken') clover++;
    if (!GAME.run.ufoPlan) ufoMissing++; else if (GAME.run.ufoPlan.hit) ufo++;
    if (GAME.run.strangerMet === undefined) fishMissing++; else if (GAME.run.strangerMet) fish++;
    if (!GAME.run.wastePlan) wasteMissing++; else if (GAME.run.wastePlan.hit) waste++;
    if (GAME.run.pelican === undefined) pelicanMissing++; else if (GAME.run.pelican === 'dormant') pelican++;
    if (GAME.run.dragon === undefined) dragonMissing++; else if (GAME.run.dragon === 'waiting') dragon++;
    if (GAME.level.secretDoor) doors++;
  }
  return { N, mimic, giant, kraken, pizza, clover, ufo, fish, waste, pelican, dragon, doors,
    missing: { mimicMissing, giantMissing, krakenMissing, pizzaMissing, cloverMissing, ufoMissing, fishMissing, wasteMissing, pelicanMissing, dragonMissing } };
})()`);
const lvWant = [
  ['mimic', 0.01, 0.008, 'mimicMissing'], ['giant', 0.01, 0.008, 'giantMissing'],
  ['kraken', 0.01, 0.008, 'krakenMissing'], ['pizza', 0.01, 0.008, 'pizzaMissing'],
  ['clover', 0.01, 0.008, 'cloverMissing'], ['ufo', 0.01, 0.008, 'ufoMissing'],
  ['fish', 0.001, 0.002, 'fishMissing'], ['pelican', 0.01, 0.008, 'pelicanMissing'],
  ['waste', 0.01, 0.008, 'wasteMissing'], ['dragon', 0.01, 0.008, 'dragonMissing']
];
for (const [k, want, tol, miss] of lvWant) {
  const rate = level[k] / level.N;
  const allowMissing = k === 'fish' || k === 'waste';   // no plan field by design
  const bad = !allowMissing && level.missing[miss] > 0;
  console.log('  ' + (bad ? 'MISSING PLAN ' : '') + k.padEnd(9) + pct(rate) + ' (want ' + pct(want) + ', no plan in ' + level.missing[miss] + ')');
  check(k + ' plan exists', !bad, level.missing[miss]);
  check(k + ' about ' + pct(want), near(rate, want, tol), pct(rate));
}
console.log('  wasteland hits: ' + level.waste + '  (plan: ' + (level.missing.wasteMissing === 0 ? 'yes' : 'sometimes') + ')');
check('a level in two has a secret door', near(level.doors / level.N, 0.45, 0.04), pct(level.doors / level.N));

console.log('\nCHEST EVENTS (20000 chests)');
const chests = run(`(() => {
  const N = 20000;
  let hoard = 0, gb = 0;
  for (let i = 0; i < N; i++) {
    __dragon.disabled = true;      // leave the hoard out of the way for the game boy
    __gb.disabled = false;
    startNewGame();
    GAME.mode = 'play';
    const c = { x: GAME.player.x, y: GAME.player.y, opened: false, item: GAME.run.inventory[0] };
    GAME.level.chests = [c];
    openChest(GAME, c);
    if (GAME.run.gbFound) gb++;
    __dragon.disabled = false; __gb.disabled = true;
    startNewGame();
    GAME.mode = 'play';
    const c2 = { x: GAME.player.x, y: GAME.player.y, opened: false, item: GAME.run.inventory[0] };
    GAME.level.chests = [c2];
    openChest(GAME, c2);
    if (__dragon.active) { hoard++; __dragon.leave(); }
  }
  return { N, hoard, gb };
})()`);
check('the hoard opens on 5% of chests', near(chests.hoard / chests.N, 0.05, 0.008), pct(chests.hoard / chests.N));
check('the game boy opens on 1% of chests', near(chests.gb / chests.N, 0.01, 0.005), pct(chests.gb / chests.N));

console.log('\nA CHEST CAN ONLY ROLL ONCE');
const again = run(`(() => {
  __dragon.disabled = false; __gb.disabled = true;
  startNewGame(); GAME.mode = 'play';
  const c = { x: GAME.player.x, y: GAME.player.y, opened: true, item: GAME.run.inventory[0] };
  GAME.level.chests = [c];
  const r = Math.random; let rolled = 0;
  Math.random = () => { rolled++; return 0.001; };
  for (let i = 0; i < 8; i++) openChest(GAME, c);
  Math.random = r;
  const out = { rolled, hoard: __dragon.active };
  if (__dragon.active) __dragon.leave();
  return out;
})()`);
check('an opened chest rolls nothing', again.rolled === 0 && again.hoard === false, again);

console.log('\nONE WORLD AT A TIME');
const overlap = run(`(() => {
  __dragon.disabled = false;
  startNewGame(); GAME.mode = 'play';
  __pelican.start();
  __pelican.enter();
  const c = { x: GAME.player.x, y: GAME.player.y, opened: false, item: GAME.run.inventory[0] };
  GAME.level.chests = [c];
  const R = Math.random; Math.random = () => 0.001;
  openChest(GAME, c);
  Math.random = R;
  const out = { pelican: __pelican.active, hoard: __dragon.active };
  __pelican.leave();
  if (__dragon.active) __dragon.leave();
  return out;
})()`);
check('the pelican is still open', overlap.pelican === true, overlap);
check('no hoard opens behind it', overlap.hoard === false, overlap);

console.log('\nTHE DIAGNOSTIC PANEL');
const diag = run(`(() => ({
  has: typeof __evd === 'object',
  hidden: __evd.show === false,
  rows: __evd.list.length,
  ids: __evd.list.map(e => e.id),
  chances: __evd.list.reduce((o, e) => { o[e.id] = e.chance; return o; }, {}),
  logLines: __evd.log.length
}))()`);
check('the panel exists', diag.has === true);
check('the panel is hidden by default', diag.hidden === true);
// Every registered event must have a row. The panel also lists the Bard and the
// ten hidden rooms, which the dev menu registers under other names (or not at
// all), so the check maps those names and skips the systems.
const ALIAS = {};
const RANDOM_KIND = ['WORLD', 'EVENT', 'QUEST'];   // bosses and systems are not random events
// The kidnapping is the scheduler that carries the knight to the UFO, the
// pirates or the past. Those three events have their own rows and their own
// rolls; the scheduler itself has no roll, so it has no panel row.
const NOT_RANDOM = ['kidnap'];
const missing = events.filter(e => RANDOM_KIND.indexOf(e.kind) >= 0 && NOT_RANDOM.indexOf(e.id) < 0)
  .map(e => ALIAS[e.id] || e.id).filter(id => diag.ids.indexOf(id) < 0);
check('every event is on the panel', missing.length === 0, missing);
const rooms = ['concert', 'poker', 'devroom', 'aquarium', 'disco', 'fortune', 'mirror', 'ghost', 'fnaf', 'lunar'];
check('all ten hidden rooms are on the panel', rooms.every(id => diag.ids.indexOf(id) >= 0), diag.ids);
check('the Bard is on the panel', diag.ids.indexOf('bard') >= 0, diag.ids);
check('the panel lists 39 events', diag.rows === 39, diag.rows);
const wanted = { valhalla: 0.01, hell: 0.01, heaven: 0.005, west: 0.03, fish: 0.001, sea: 0.01, dragon: 0.05, gb: 0.01, secret: 0.45, temple: 0.01 };
for (const id of Object.keys(wanted)) {
  check(id + ' shows ' + pct(wanted[id]), diag.chances[id] === wanted[id], diag.chances[id]);
}
const roomOdds = { concert: 0.01, poker: 0.01, devroom: 0.001, aquarium: 0.01, disco: 0.005, fortune: 0.01, mirror: 0.005, ghost: 0.01, fnaf: 0.01, lunar: 0.00001, bard: 0.01 };
for (const id of Object.keys(roomOdds)) {
  check(id + ' shows ' + pct(roomOdds[id]), diag.chances[id] === roomOdds[id], diag.chances[id]);
}

console.log('\nTHE PANEL COUNTS A HIDDEN ROOM');
const roomRoll = run(`(() => {
  __journal.disabled = true;
  __secret.disabled = false;
  const names = ${JSON.stringify(rooms)};
  const saved = [];
  // the room rolls are real functions on each module: stub them, so the chain
  // opens the room this test asks for and nothing depends on luck
  function stub(win) {
    for (const id of names) {
      const a = window['__' + id];
      if (!a) continue;
      if (a.force !== undefined) a.force = false;
      if (typeof a.roll === 'function') { saved.push([a, a.roll]); a.roll = () => id === win; }
    }
  }
  function restore() {
    for (const pair of saved) pair[0].roll = pair[1];
    saved.length = 0;
  }
  function open(win) {
    startNewGame(); GAME.mode = 'play';
    __evd.reset();
    stub(win);
    __secret.addDoor(GAME.player.x);
    const got = __secret.enter();
    update(1 / 60);
    const c = __evd.counters;
    const out = {};
    for (const id of names) out[id] = c[id];
    __secret.leave();
    restore();
    return { got, rooms: out };
  }
  const plain = open(null);       // every room roll misses
  const hit = open('ghost');      // the lonely ghost wins its roll
  return { plain, hit };
})()`);
check('an ordinary room opens', roomRoll.plain.got === true);
// the lunar crisis is a level event with its own plan, not one of the ten rooms
check('an ordinary room rolls every variant once',
  rooms.filter(id => id !== 'lunar').every(id => roomRoll.plain.rooms[id].rolls === 1 && roomRoll.plain.rooms[id].hits === 0),
  roomRoll.plain.rooms);
check('a room opens on its own roll', roomRoll.hit.got === true, roomRoll.hit.got);
check('the winner is counted as a hit',
  roomRoll.hit.rooms.ghost.rolls === 1 && roomRoll.hit.rooms.ghost.hits === 1,
  roomRoll.hit.rooms.ghost);
check('the rooms above the winner rolled and missed',
  roomRoll.hit.rooms.concert.rolls === 1 && roomRoll.hit.rooms.concert.hits === 0 &&
  roomRoll.hit.rooms.mirror.rolls === 1 && roomRoll.hit.rooms.mirror.hits === 0,
  { concert: roomRoll.hit.rooms.concert, mirror: roomRoll.hit.rooms.mirror });
check('a room below the winner never rolls',
  roomRoll.hit.rooms.fnaf.rolls === 0 && roomRoll.hit.rooms.lunar.rolls === 0,
  { fnaf: roomRoll.hit.rooms.fnaf, lunar: roomRoll.hit.rooms.lunar });

console.log('\nDEATH EVENTS (6000 deaths)');
const deaths = run(`(() => {
  const N = 6000;
  let hell = 0, val = 0, heav = 0, plain = 0;
  for (let i = 0; i < N; i++) {
    startNewGame(); GAME.mode = 'play';
    playerDie(GAME);
    if (__hell.active) hell++;
    else if (__valhalla.stage) val++;
    else if (__heaven.active) heav++;
    else if (GAME.mode === 'dead') plain++;
  }
  return { N, hell, val, heav, plain };
})()`);
check('hell 1% of deaths', near(deaths.hell / deaths.N, 0.01, 0.005), pct(deaths.hell / deaths.N));
check('Valhalla 1% of deaths', near(deaths.val / deaths.N, 0.01, 0.005), pct(deaths.val / deaths.N));
check('Heaven 0.5% of deaths', near(deaths.heav / deaths.N, 0.005, 0.004), pct(deaths.heav / deaths.N));
check('every death is accounted for', deaths.hell + deaths.val + deaths.heav + deaths.plain === deaths.N);

console.log('\nBOSS DEATHS CALL VALHALLA 15% (1500 boss deaths)');
const boss = run(`(() => {
  const N = 1500;
  let val = 0;
  for (let i = 0; i < N; i++) {
    startNewGame(); GAME.mode = 'play';
    GAME.boss = createBoss(GAME.level.boss, 0);
    GAME.player.iframes = 0;
    GAME.player.hp = GAME.player.maxHp;
    damagePlayer(GAME, 99999, GAME.boss.x + GAME.boss.w / 2);
    GAME.player.dead = true;
    playerDie(GAME);
    if (__valhalla.stage) val++;
  }
  return { N, val };
})()`);
check('Valhalla 15% at a boss', near(boss.val / boss.N, 0.15, 0.04), pct(boss.val / boss.N));

console.log('\nPIT EVENTS (6000 falls)');
const pits = run(`(() => {
  const N = 6000;
  let sea = 0, rancor = 0, plain = 0;
  __west.disabled = true; __ufo.disabled = true;
  for (let i = 0; i < N; i++) {
    startNewGame(); GAME.mode = 'play';
    GAME.player.dead = false;
    GAME.player.y = H + 120; GAME.player.vy = 0;
    updatePlayer(GAME, 1 / 60);
    if (__sea.active) { sea++; __sea.leave(); }
    else if (__rancor.active) { rancor++; __rancor.leave(); }
    else plain++;
  }
  return { N, sea, rancor, plain };
})()`);
check('the sea 1% of falls', near(pits.sea / pits.N, 0.01, 0.005), pct(pits.sea / pits.N));
console.log('  rancor pit: ' + pct(pits.rancor / pits.N));

console.log('\nCHESTS IN A RUN');
const count = run(`(() => {
  startNewGame();
  const per = [];
  let total = 0;
  for (let i = 0; i < 13; i++) {
    GAME.mode = 'play';
    loadLevel(i, true);
    const n = GAME.level.chests.length;
    per.push(n);
    total += n;
  }
  return { per, total };
})()`);
console.log('  chests per level: ' + count.per.join(', ') + '  total ' + count.total);
const expected = 0.05 * count.total;
console.log('  hoards per run at 5% a chest: about ' + expected.toFixed(2));
console.log('  a run with no hoard: ' + pct(Math.pow(0.95, count.total)));

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all event audit checks passed');
