// THE SKELETON BARD, end to end, for Hollow Vigil.
// Boots the real game on a stand-in browser and checks the 1% roll, the spot,
// every musical reaction, the journal entry, saves and that the bard never
// touches the boss, the damage, the targets or the fight itself.
// Run: node tools/bardtest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'bosshud.js', 'weaponskin.js',
  'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'rift.js', 'past.js', 'terminator.js',
  'valhalla.js', 'quips.js', 'helmets.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js',
  'coop.js', 'party4.js', 'hazards.js', 'summon.js', 'companionhp.js', 'journal.js', 'bard.js'
];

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
    appendChild: noop, addEventListener: noop, setAttribute: noop, focus: noop,
    parentNode: null, cloneNode: function () { return fakeEl(this.id); }
  };
}
const sandbox = {};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
sandbox.removeEventListener = noop;
sandbox.document = {
  getElementById: id => (id === 'game' ? canvasStub : fakeEl(id)),
  createElement: tag => fakeEl(tag),
  querySelector: () => null,
  addEventListener: noop,
  head: { appendChild: noop },
  body: { dataset: {}, classList: { add: noop, remove: noop }, appendChild: noop }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.clearTimeout = clearTimeout;
sandbox.setInterval = setInterval;
sandbox.clearInterval = clearInterval;
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
sandbox.__pads = [];
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
vm.createContext(sandbox);
for (const f of FILES) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
function tick(n = 1) { for (let i = 0; i < n; i++) run('__tick(1/60);'); }

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw :: ' + e.message + '\n         ' + (e.stack || '').split('\n').slice(1, 3).join('\n         '));
  }
}

function boot() {
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.boss = createBoss(GAME.level.boss, 0); window.__boss = GAME.boss;');
}
function startBard() {
  const ok = run('__bard.start(GAME)');
  run('__bard.state.walk = 0.001;');
  tick(2);                             // the walk ends, the march starts
  return ok;
}

// ---------------------------------------------------------------- the roll
scenario('the event is registered as a 1% boss encounter', () => {
  boot();
  check('the chance is exactly 1%', run('__bard.chance') === 0.01, run('__bard.chance'));
  check('no bard before a boss', run('__bard.active') === false);
  check('the journal has the entry', run('__journal.entries.some(e => e.id === "skeletonbard")') === true);
  const entry = run('(() => { const e = __journal.entries.find(x => x.id === "skeletonbard"); return { cat: e.cat, title: e.title, text: e.text }; })()');
  check('it sits in Discoveries', entry.cat === 'discoveries', entry.cat);
  check('it has the right title', entry.title === 'THE SKELETON BARD', entry.title);
  check('it has the right description', entry.text.indexOf('sad violin music') > 0, entry.text.slice(0, 40));
});

scenario('the roll is 1% and has no pity', () => {
  boot();
  run('window.__r = Math.random; Math.random = () => 0.5;');
  check('a high roll leaves the fight alone', run('__bard.roll(GAME)') === false);
  run('Math.random = () => 0.004;');
  check('a low roll brings the bard', run('__bard.roll(GAME)') === true);
  run('Math.random = window.__r;');
  check('the boss is still the same boss', run('GAME.boss === __boss') === true);
});

scenario('he walks in and takes a spot out of the fight', () => {
  boot();
  startBard();
  const s = run('(() => { const b = __bard.state; return { active: b.active, x: b.x, y: b.y, mood: b.mood, arena: GAME.level.arenaStart }; })()');
  check('the bard is present', s.active === true, s);
  check('he stands at the arena edge, not in the middle', s.x < s.arena + 160 && s.x > s.arena - 140, s);
  check('he has a floor under him', s.y <= run('GAME.level.groundY'), s);
  check('the march has started', s.mood === 'dramatic', s.mood);
  check('he is not an enemy', run('GAME.enemies.indexOf(__bard.state)') === -1);
  check('he has no health to take', run('typeof __bard.state.hp') === 'undefined');
  check('the journal saw him', run('GAME.run.bardSeen') === true);
});

// ---------------------------------------------------------------- reactions
scenario('the music answers real damage events', () => {
  boot();
  startBard();
  const b = run('__boss');
  run('damageBoss(GAME, __boss, 20, GAME.player.x, false, GAME.player);');
  check('damaging the boss plays the march', run('__bard.mood') === 'dramatic', run('__bard.mood'));

  run('GAME.player.iframes = 0; damagePlayer(GAME, 12, 0, GAME.player);');
  check('getting hit switches to sad violin', run('__bard.mood') === 'sad', run('__bard.mood'));
  check('the bard lowers his head', run('__bard.state.mood') === 'sad');

  run('damageBoss(GAME, __boss, 15, GAME.player.x, false, GAME.player);');
  check('hitting back returns the march', run('__bard.mood') === 'dramatic', run('__bard.mood'));

  run('var before = __boss.hp; damageBoss(GAME, __boss, 10, 0, false, null);');
  check('a companion hit counts as boss damage', run('__bard.mood') === 'dramatic');
  check('the companion hit went through normally', run('__boss.hp') < run('before'), [run('before'), run('__boss.hp')]);
});

scenario('heavy blows, near death and the half-health anthem', () => {
  boot();
  startBard();
  run('GAME.player.iframes = 0; GAME.player.hp = Math.round(GAME.player.maxHp * 0.62); damagePlayer(GAME, Math.round(GAME.player.maxHp * 0.25), 0, GAME.player);');
  check('a heavy hit starts the sad solo', run('__bard.mood') === 'sad', run('__bard.mood'));
  check('the hit is marked heavy', run('__bard.state.heavy') === true);

  run('GAME.player.iframes = 0; GAME.player.hp = 8; damagePlayer(GAME, 3, 0, GAME.player);');
  check('a near-lethal hit gets the suspense flourish', run('__bard.mood') === 'suspense', run('__bard.mood'));

  run('__boss.hp = Math.round(__boss.maxHp * 0.54); __boss.iframes = 0; damageBoss(GAME, __boss, Math.round(__boss.maxHp * 0.1), 0, false, GAME.player);');
  check('half health starts the battle anthem', run('__bard.mood') === 'intense', run('__bard.mood'));
  check('the anthem is remembered', run('__bard.state.phase2') === true);
});

scenario('victory, the fanfare and the exit', () => {
  boot();
  startBard();
  run('bossDie(GAME, __boss);');
  check('the boss still dies as usual', run('__boss.dead') === true);
  check('the bard plays the fanfare', run('__bard.mood') === 'victory', run('__bard.mood'));
  run('for (let i = 0; i < 420; i++) __tick(1/60);');
  check('he leaves after the fanfare', run('__bard.active') === false, run('__bard.mood'));
});

scenario('a knight dies and the bard plays a funeral', () => {
  boot();
  startBard();
  // a 1% death roll can open Valhalla; this check wants an ordinary death
  run('var r = Math.random; Math.random = () => 0.9; playerDie(GAME); Math.random = r;');
  check('the run ends as usual', run('GAME.mode') === 'dead', run('GAME.mode'));
  check('the funeral melody starts', run('__bard.mood') === 'funeral', run('__bard.mood'));
});

scenario('the bard never changes the fight', () => {
  boot();
  const before = run('(() => ({ hp: __boss.hp, max: __boss.maxHp, dmg: __boss.dmg, enemies: GAME.enemies.length, mode: GAME.mode }))()');
  startBard();
  tick(30);
  const after = run('(() => ({ hp: __boss.hp, max: __boss.maxHp, dmg: __boss.dmg, enemies: GAME.enemies.length, mode: GAME.mode }))()');
  check('boss health is unchanged', after.hp === before.hp && after.max === before.max, [before, after]);
  check('boss damage is unchanged', after.dmg === before.dmg, [before.dmg, after.dmg]);
  check('no extra enemy appeared', after.enemies === before.enemies, [before.enemies, after.enemies]);
  check('the fight is still in play', after.mode === 'play', after.mode);
  check('the boss still targets the knight', run('nearestPlayer(GAME, GAME.player.x) === GAME.player') === true);
});

// ---------------------------------------------------------------- co-op and saves
scenario('co-op: every knight gets the same review', () => {
  boot();
  run('__party.add(2); __party.add(3);');
  startBard();
  run('GAME.p3.iframes = 0; var h1 = GAME.player.hp; damagePlayer(GAME, 14, 0, GAME.p3);');
  check('Player 3 taking a hit starts the sad violin', run('__bard.mood') === 'sad', run('__bard.mood'));
  check('Player 1 was not hurt by it', run('GAME.player.hp') === run('h1'));
  check('Player 3 was hurt by it', run('GAME.p3.hp') < run('GAME.p3.maxHp'));
  run('damageBoss(GAME, __boss, 12, 0, false, GAME.p2);');
  check('a hit from Player 2 counts', run('__bard.mood') === 'dramatic');
});

scenario('every arena layout gets a safe spot', () => {
  let ok = true; const rows = [];
  for (let i = 0; i < 13; i++) {
    run('__bard.clear(); loadLevel(' + i + ', true); GAME.mode = "play"; GAME.boss = createBoss(GAME.level.boss, ' + i + ');');
    startBard();
    const s = run('(() => { const b = __bard.state, lv = GAME.level; return { active: b.active, x: b.x, y: b.y, arena: lv.arenaStart, ground: lv.groundY, mood: b.mood }; })()');
    const good = s.active && s.x > s.arena - 140 && s.x < s.arena + 200 && s.y <= s.ground && s.mood === 'dramatic';
    rows.push({ level: i + 1, ...s });
    if (!good) ok = false;
  }
  check('thirteen bosses, thirteen safe corners', ok, rows.filter(r => !(r.active && r.x > r.arena - 140 && r.x < r.arena + 200 && r.mood === 'dramatic')));
});

scenario('the journal entry and save survive the run', () => {
  boot();
  startBard();
  check('the entry checks true while he is here', run('__journal.entries.find(e => e.id === "skeletonbard").check(GAME)') === true, run('__journal.entries.find(e => e.id === "skeletonbard").check(GAME)'));
  const saved = run('__save.save(true)');
  check('the run saves', saved === true);
  run('__bard.clear(); GAME.run = null;');
  check('the run loads', run('__save.load()') === true);
  check('the run remembers the bard', run('GAME.run.bardSeen') === true);
  check('the journal entry is still earned', run('__journal.entries.find(e => e.id === "skeletonbard").check(GAME)') === true);
});

scenario('a new level ends the performance', () => {
  boot();
  startBard();
  check('active on the boss level', run('__bard.active') === true);
  run('loadLevel(1, true);');
  check('inactive on the next level', run('__bard.active') === false);
});

scenario('no audio device still leaves a working event', () => {
  boot();
  check('there is no audio in this harness', run('typeof window.AudioContext') === 'undefined');
  startBard();
  check('the bard still tracks its mood', run('__bard.mood') === 'dramatic');
  check('the music engine reports no loop', run('__bard.musicOn') === false);
  run('GAME.player.iframes = 0; damagePlayer(GAME, 5, 0, GAME.player);');
  check('reactions work without sound', run('__bard.mood') === 'sad');
});

scenario('the event never blocks input', () => {
  boot();
  startBard();
  run('var x = GAME.player.x; keys.KeyD = true;');
  tick(20);
  run('keys.KeyD = false;');
  check('the knight still moves with the bard playing', run('GAME.player.x') > run('x'), [run('x'), run('GAME.player.x')]);
});

console.log('');
if (failures) { console.log('FAILED ' + failures + ' CHECK(S)'); process.exit(1); }
console.log('ALL SKELETON BARD CHECKS PASSED');
