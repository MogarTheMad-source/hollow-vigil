// NEW GAME+, end to end, for Hollow Vigil.
// Boots the real game and checks the cycle maths, boss scaling for campaign and
// optional bosses, the event chance bonus and its cap, the victory choice, the
// reset of campaign progress, kept permanent unlocks, saved cycles and slots.
// Run: node tools/ngtest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'bosshud.js', 'weaponskin.js',
  'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'rift.js', 'past.js', 'terminator.js',
  'valhalla.js', 'quips.js', 'helmets.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js',
  'coop.js', 'party4.js', 'hazards.js', 'summon.js', 'companionhp.js', 'journal.js', 'bard.js',
  'pirates.js', 'ngplus.js', 'bossscale.js'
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
  removeItem: k => { delete lsData[k]; },
  get length() { return Object.keys(lsData).length; },
  key: i => Object.keys(lsData)[i] || null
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
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------- checks
scenario('a fresh profile starts at New Game+ 0', () => {
  check('level is 0', run('__ng.state().level') === 0);
  check('no cycle is unlocked', run('__ng.state().unlocked') === 0);
  check('boss multiplier is 1', near(run('ngBossMult()'), 1));
  check('event bonus is 0', near(run('ngEventBonus()'), 0));
  check('a 1% event is still 1%', near(run('ngChance(0.01)'), 0.01));
  check('13 campaign bosses, not 14', run('LEVEL_TOTAL') === 13 && run('LEVELS.length') === 13);
});

scenario('the cycle multiplier is cumulative 3%', () => {
  const want = [1, 1.03, 1.0609, 1.092727, 1.12550881, 1.1592740743];
  for (let n = 0; n < want.length; n++) {
    run('__ng.setLevel(' + n + ')');
    const got = run('ngBossMult()');
    check('cycle ' + n + ' is ' + want[n].toFixed(6) + 'x', Math.abs(got - want[n]) < 1e-9, got);
  }
  run('__ng.setLevel(0)');
});

scenario('every boss is built with the multiplier, without touching its definition', () => {
  run('__ng.setLevel(2)');
  const mult = Math.pow(1.03, 2);
  const campaign = run('createBoss(LEVELS[3].boss, 3)');
  check('campaign boss hp scales', near(campaign.hp, 470 * mult), [campaign.hp, 470 * mult]);
  check('campaign boss damage scales', near(campaign.dmg, 20 * mult), [campaign.dmg, 20 * mult]);
  check('the boss keeps its name and pattern', campaign.name === 'The Frost Revenant' && campaign.ai === 'brute', [campaign.name, campaign.ai]);
  check('the level definition keeps base numbers', run('LEVELS[3].boss.hp') === 470 && run('LEVELS[3].boss.dmg') === 20);

  const ev = run('createBoss({ name: "Event Boss", ai: "caster", hp: 100, dmg: 10, w: 40, h: 40, x: 0, y: 0, color: "#fff" }, 2)');
  check('optional event boss hp scales', near(ev.hp, 100 * mult), ev.hp);
  check('optional event boss damage scales', near(ev.dmg, 10 * mult), ev.dmg);
  check('optional boss pattern is unchanged', ev.ai === 'caster' && ev.name === 'Event Boss');

  const old = run('createBoss(LEVELS[0].boss, 0)');
  run('__ng.setLevel(4)');
  const again = run('createBoss(LEVELS[0].boss, 0)');
  check('an old boss object is not changed later', near(old.maxHp, 280 * Math.pow(1.03, 2)) && near(again.maxHp, 280 * Math.pow(1.03, 4)));
  run('__ng.setLevel(0)');
  const plain = run('createEnemy("husk", 0, 0, 4).maxHp');
  run('__ng.setLevel(6)');
  const plainHigh = run('createEnemy("husk", 0, 0, 4).maxHp');
  check('common enemies never receive boss scaling', plain === plainHigh, [plain, plainHigh]);
  run('__ng.setLevel(0)');
});

scenario('the event bonus adds points, then stops at three', () => {
  const examples = [
    [0, 0.01, 0.01], [1, 0.01, 0.015], [1, 0.005, 0.01], [1, 0.001, 0.006],
    [1, 0.03, 0.035], [2, 0.01, 0.02], [5, 0.001, 0.026], [6, 0.01, 0.04],
    [7, 0.01, 0.04], [100, 0.5, 0.53]
  ];
  for (const [lvl, base, want] of examples) {
    run('__ng.setLevel(' + lvl + ')');
    const got = run('ngChance(' + base + ')');
    check('cycle ' + lvl + ': ' + base + ' becomes ' + want, Math.abs(got - want) < 1e-9, got);
    check('cycle ' + lvl + ' bonus is capped at 0.03', run('ngEventBonus()') <= 0.0300000001, run('ngEventBonus()'));
  }
  run('__ng.setLevel(0)');
});

scenario('a run roll uses the bonus once', () => {
  try {
    run('window.__realRandom = Math.random; Math.random = () => 0.104; __ng.reset(); __ng.setLevel(0); startNewGame(); GAME.mode = "play"; loadLevel(0, false);');
    check('at cycle 0 a 10% pirate roll at 10.4% misses', run('GAME.run.piratePlan.hit') === false, run('GAME.run.piratePlan'));
    run('__ng.setLevel(1); startNewGame(); GAME.mode = "play"; loadLevel(0, false);');
    check('at cycle 1 the same 10.4% roll hits the 10.5% chance', run('GAME.run.piratePlan.hit') === true, run('GAME.run.piratePlan'));
  } finally {
    run('Math.random = window.__realRandom;');
  }
  run('__ng.setLevel(0)');
});

scenario('clearing the last boss opens the next cycle but does not start it', () => {
  run('__ng.reset(); __ng.setLevel(0); startNewGame();');
  run('GAME.levelIndex = 12; GAME.mode = "play"; nextLevel(GAME);');
  check('the victory screen is up', run('GAME.mode') === 'win', run('GAME.mode'));
  check('the clear is recorded', run('__ng.state().clears') === 1, run('__ng.state()'));
  check('New Game+ 1 is unlocked', run('__ng.state().unlocked') === 1 && run('__ng.canStart()') === true);
  check('the cycle has not started by itself', run('__ng.state().level') === 0 && run('GAME.levelIndex') === 12);
  tick(4);
  check('the screen waits for the player', run('GAME.mode') === 'win', run('GAME.mode'));
  renderNoThrow();
});

scenario('starting New Game+ 1 resets the campaign and keeps the unlocks', () => {
  // earn a permanent record before the new cycle
  run('__helmets.unlock("rift"); __journal.record("ufo");');
  const owned = run('__helmets.owned.length');
  const written = run('__journal.found');
  run('GAME.mode = "win"; __ng.start();');
  check('cycle is 1', run('__ng.state().level') === 1, run('__ng.state()'));
  check('the road starts again at level 1', run('GAME.levelIndex') === 0 && run('GAME.mode') === 'play');
  check('the campaign run is fresh', run('GAME.run.gold') === 0 && run('GAME.corpses.length') === 0 && run('GAME.deaths') === 0);
  check('bosses are 3% tougher in the new run', near(run('createBoss(LEVELS[0].boss,0).maxHp'), 280 * 1.03));
  check('event chance is +0.5 points', near(run('ngChance(0.01)'), 0.015));
  check('helmets are kept', run('__helmets.owned.length') >= owned && run('__helmets.owned').indexOf('rift') >= 0);
  check('journal discoveries are kept', run('__journal.found') >= written && run('__journal.has("ufo")') === true);
  check('the victory screen is finished', run('GAME.mode') !== 'win');
});

scenario('cycles climb to the cap and become harder every time', () => {
  const bonuses = [];
  const mults = [];
  let base = run('__ng.state().level');
  for (let n = 1; n <= 7; n++) {
    run('__ng.finish(GAME);');
    const unlocked = run('__ng.state().unlocked');
    check('cycle ' + (base + n - 1) + ' unlock reached ' + (base + n), unlocked >= base + n, unlocked);
    check('cycle ' + (base + n - 1) + ' can start the next', run('__ng.canStart()') === true);
    run('__ng.start();');
    bonuses.push(run('ngEventBonus()'));
    mults.push(run('ngBossMult()'));
    const lvl = run('__ng.state().level');
    check('cycle ' + lvl + ' is in progress', lvl === base + n, lvl);
  }
  check('bonus climbs 0.5 points a cycle', bonuses.every((b, i) => near(b, Math.min(0.03, (base + i + 1) * 0.005))), bonuses);
  check('bonus never passes +3 points', bonuses[bonuses.length - 1] === 0.03 && bonuses[bonuses.length - 2] === 0.03, bonuses);
  check('difficulty keeps climbing past the cap', mults[mults.length - 1] > mults[mults.length - 2] && mults[mults.length - 2] > mults[0], mults);
  check('the last boss is built at the cycle multiplier', near(run('ngBossMult()'), Math.pow(1.03, run('__ng.state().level'))));
});

scenario('a save carries its own cycle, and old saves start at 0', () => {
  run('__ng.reset(); __ng.setLevel(3); startNewGame();');
  check('the save records the cycle', run('__ng.state().level') === 3);
  check('saving works', run('__save.save()') === true);
  check('the slot reads New Game+ 3', run('__save.slot(1).ng') === 3, run('__save.slot(1)'));
  run('__ng.setLevel(0); __save.load();');
  check('loading brings the cycle back', run('__ng.state().level') === 3, run('__ng.state()'));
  check('loading keeps the boss scaling', near(run('createBoss(LEVELS[0].boss,0).maxHp'), 280 * Math.pow(1.03, 3)));

  // an old save has no cycle field: migration keeps it at 0
  run('__ng.reset(); startNewGame();');
  check('no record means New Game+ 0', run('__ng.state().level') === 0);
  run('delete localStorage["hv-ng-v1"]; __ng.refresh();');
  check('a migrated older profile reads as 0', run('__ng.state().level') === 0 && run('__ng.state().clears') === 0);
});

scenario('one slot cannot change another slot', () => {
  run('__ng.reset(); __ng.setLevel(2);');
  const prof = run('__save.profile()');
  check('the cycle lives in the slot profile', typeof prof['hv-ng-v1'] === 'string' && prof['hv-ng-v1'].indexOf('"level":2') >= 0, prof['hv-ng-v1']);
  const rec = run('__journal.entries.find(e => e.id === "record").status()');
  check('the journal record shows the cycle', Array.isArray(rec) && rec.join(' ').indexOf('NEW GAME+ 2') >= 0, rec);
  run('__save.applyProfile({});');
  check('another profile brings its own cycle', run('__ng.state().level') === 0, run('__ng.state()'));
  run('__save.applyProfile(' + JSON.stringify(prof) + ');');
  check('switching back restores the first profile', run('__ng.state().level') === 2, run('__ng.state()'));
  run('__ng.reset();');
});

scenario('the victory screen draws the New Game+ facts', () => {
  run('__ng.reset(); __ng.setLevel(0); startNewGame(); GAME.mode = "win";');
  check('the screen draws without error', renderNoThrow() === true);
  check('the screen state has everything it needs', run('__ng.state()').level === 0 && run('__ng.state()').clears === 0);
});

scenario('every event rolls through the bonus exactly once', () => {
  const dir = path.join(__dirname, '..', 'js');
  const eventFiles = ['rift.js', 'past.js', 'terminator.js', 'pirates.js', 'west.js', 'bride.js',
    'godzilla.js', 'ufo.js', 'mimic.js', 'giant.js', 'kraken.js', 'pizza.js', 'leprechaun.js',
    'pelican.js', 'wasteland.js', 'fish.js', 'secret.js', 'chest.js', 'gameboy.js', 'hell.js',
    'valhalla.js', 'heaven.js', 'sea.js', 'rancor.js', 'bard.js', 'concert.js', 'aquarium.js',
    'disco.js', 'fortune.js', 'mirror.js', 'ghost.js', 'poker.js', 'devroom.js'];
  let bare = [];
  let wrapped = 0;
  for (const f of eventFiles) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const bare = src.replace(/\(CHANCE \* luck\(\)\) \+ ngEventBonus\(\)/g, 'NG');
    const m = bare.match(/Math\.random\(\)\s*[<>]=?\s*CHANCE|R\(\)\s*[<>]=?\s*CHANCE|CHANCE\s*\*\s*luck\(\)/g) || [];
    if (m.length) bare.push(f + ':' + m.length);
    wrapped += (src.match(/ngChance\(CHANCE\)/g) || []).length;
  }
  check('no event roll still reads a bare CHANCE', bare.length === 0, bare);
  check('all event files call the helper', wrapped >= 30, wrapped);
});

function renderNoThrow() {
  try { run('__tick(1/60); __tick(1/60);'); return true; } catch (e) { return false; }
}

console.log(failures ? '\nFAILED ' + failures + ' CHECK(S)' : '\nALL NEW GAME+ CHECKS PASSED');
process.exit(failures ? 1 : 0);
