// Heaven: the death roll, the sanctuary, the three trials, the relic, the way
// back, and the promise that Valhalla and Hell keep their own odds.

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
  const store = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  vm.createContext(sandbox);
  // heaven sits before valhalla on purpose: valhalla and hell take a death first
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'heaven.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'mimic.js', 'leprechaun.js',
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js', 'godzilla.js',
    'devmenu.js'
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
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 8).join('\n         ') : e));
  }
}

function fresh() {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__realRandom = Math.random;');
  return page;
}

// roll a fixed list of randoms, then a quiet miss
function seq(page, list) {
  page.run(`(function () {
    const q = ${JSON.stringify(list)};
    let i = 0;
    Math.random = () => (i < q.length ? q[i++] : 0.9);
  })()`);
}

function unhook(page) {
  page.run('Math.random = window.__realRandom;');
}

// ---------------------------------------------------------------- odds
scenario('the chance is one death in two hundred', () => {
  const page = fresh();
  check('the heaven chance', page.run('__heaven.chance') === 0.005);
  check('divine favor is not a sure thing', page.run('__heaven.favorChance') > 0 && page.run('__heaven.favorChance') < 1);
  check('valhalla keeps its two rates', page.run('__valhalla.RATE_DEATH === 0.01 && __valhalla.RATE_BOSS === 0.15'));
  check('hell keeps its rate', page.run('__hell.chance') === 0.01);
  check('the king of monsters keeps both rates',
    page.run('__godzilla.chance === 0.01 && __godzilla.hellChance === 0.05'));
  check('heaven is not active before a death', page.run('__heaven.active') === false);
});

scenario('only a death opens heaven', () => {
  const page = fresh();
  seq(page, [0.9, 0.9, 0.001]);
  page.run('for (let i = 0; i < 5; i++) __tick(1 / 60);');
  check('walking around does not open it', page.run('__heaven.active') === false);
  unhook(page);

  const p2 = boot();
  p2.run('window.__realRandom = Math.random;');
  seq(p2, [0.9, 0.9, 0.001]);
  p2.run('for (let i = 0; i < 5; i++) __tick(1 / 60);');
  check('the title screen cannot open it', p2.run('__heaven.active') === false);
  unhook(p2);
});

scenario('a death in two hundred opens the gates of heaven', () => {
  const page = fresh();
  const before = page.run('({ level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, deaths: GAME.deaths, corpses: GAME.corpses.length })');
  seq(page, [0.9, 0.9, 0.001]);   // hell misses, valhalla misses, heaven takes it
  page.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  unhook(page);
  const out = page.run(`({
    active: __heaven.active,
    level: GAME.level.def.name,
    enemies: GAME.enemies.length,
    boss: !!GAME.boss,
    mode: GAME.mode,
    dead: GAME.player.dead,
    hp: GAME.player.hp > 0,
    index: GAME.levelIndex,
    deaths: GAME.deaths,
    corpses: GAME.corpses.length,
    stage: __heaven.stage
  })`);
  check('the knight is in heaven', out.active === true);
  check('the sanctuary is the level', out.level === 'The Celestial Sanctuary', out.level);
  check('nothing to fight in heaven', out.enemies === 0 && out.boss === false);
  check('the knight is alive and in play', out.mode === 'play' && out.dead === false && out.hp === true);
  check('no corpse and no death counted', out.deaths === before.deaths && out.corpses === 0);
  check('the campaign level is remembered', out.index === before.level, out.index + '/' + before.level);
  check('the arrival scene is running', out.stage === 'arrive' || out.stage === 'explore', out.stage);

  // the greeter waits after the light
  page.run('__heaven.skipCine();');
  check('the greeter opens the trials', page.run('__heaven.ui') === 'talk');
  page.run('for (let i = 0; i < 6; i++) { just.Enter = true; __tick(1 / 60); just.Enter = false; }');
  check('the angel has explained the trials', page.run('__heaven.met') === true);
  check('there is no penalty and no clock', page.run('__heaven.ui') === null);
});

// ---------------------------------------------------------------- trials
scenario('trial one: the candles can be watched and answered', () => {
  const page = fresh();
  page.run('__realRandom = Math.random; __heaven.enter(); __heaven.skipCine();');
  check('the trial opens', page.run('__heaven.open(1)') === true);
  check('the candles are on the table', page.run('__heaven.ui') === 'candles');
  page.run('for (let i = 0; i < 60 * 6; i++) __tick(1 / 60);');
  check('the watching finishes', page.run('__heaven.watch') === 1);

  const wrong = page.run('__heaven.answer(0)');
  check('a fast-burning candle is refused', wrong === false);
  check('the trial stays open', page.run('__heaven.ui') === 'candles');
  check('and it is not solved', page.run('__heaven.solved[0]') === false);

  page.run('__heaven.answer(1)');
  check('a second wrong answer is still free', page.run('__heaven.solved[0]') === false);
  const ok = page.run('__heaven.answer(2)');
  check('the slowest candle is right', ok === true);
  check('trial one is passed', page.run('__heaven.solved[0]') === true);
  check('watching again is allowed', page.run('__heaven.open(1)') === false);
});

scenario('trial two: the riddle takes any number of tries', () => {
  const page = fresh();
  page.run('__heaven.enter(); __heaven.skipCine(); __heaven.open(2);');
  check('the riddle opens', page.run('__heaven.ui') === 'riddle');
  check('a kingdom is wrong', page.run('__heaven.answer("A KINGDOM")') === false);
  check('a river is wrong', page.run('__heaven.answer("A RIVER")') === false);
  check('it stays open', page.run('__heaven.ui') === 'riddle');
  check('the map is right', page.run('__heaven.answer("A MAP")') === true);
  check('trial two is passed', page.run('__heaven.solved[1]') === true);
});

scenario('trial three: one door is the only answer', () => {
  const page = fresh();
  page.run('__heaven.enter(); __heaven.skipCine(); __heaven.open(3);');
  check('the judgment opens', page.run('__heaven.ui') === 'doors');
  check('door one is refused', page.run('__heaven.answer(0)') === false);
  check('door two is refused', page.run('__heaven.answer(1)') === false);
  check('the puzzle is still open', page.run('__heaven.ui') === 'doors');
  check('door three is the way', page.run('__heaven.answer(2)') === true);
  check('trial three is passed', page.run('__heaven.solved[2]') === true);
});

scenario('all three trials open the gates and give the blessing', () => {
  const page = fresh();
  page.run('__heaven.enter(); __heaven.skipCine(); __heaven.solve(1); __heaven.solve(2); __heaven.solve(3);');
  const out = page.run(`({
    done: __heaven.completed, gates: __heaven.gates, stage: __heaven.stage,
    ui: __heaven.ui,
    journal: ['heaven', 'heaven-trials', 'divine-favor'].map(id => __journal.has(id))
  })`);
  check('the gates are open', out.gates === true && out.done === true);
  check('the closing words are spoken', out.ui === 'talk');
  check('the arrival is in the book', out.journal[0] === true, out.journal);

  page.run('for (let i = 0; i < 7; i++) { just.Enter = true; __tick(1 / 60); just.Enter = false; }');
  const after = page.run(`({
    favor: __heaven.favor,
    count: GAME.run.inventory.filter(it => it && it.divine).length,
    journal: ['heaven', 'heaven-trials', 'divine-favor'].map(id => __journal.has(id)),
    ui: __heaven.ui
  })`);
  check('the finale closes cleanly', after.ui === null);
  check('the relic is in the pack', after.favor === true && after.count === 1, after);
  check('the book remembers it', after.journal.join(',') === 'true,true,true', after.journal);
  check('the sanctuary stays open to explore', page.run('__heaven.active') === true && page.run('__heaven.completed') === true);

  const again = page.run('__heaven.giveRelic()');
  check('no duplicate blessing', again === false);
  check('still one relic', page.run('GAME.run.inventory.filter(it => it && it.divine).length') === 1);
});

// ---------------------------------------------------------------- the relic
scenario('Divine Favor saves the knight once, and only once', () => {
  const page = fresh();
  page.run(`__heaven.giveRelic();
    const r = GAME.run.inventory.filter(it => it && it.divine)[0];
    GAME.run.equipped.relic = r;
    refreshStats();`);
  check('the relic is equipped', page.run('GAME.run.equipped.relic && GAME.run.equipped.relic.divine') === true);
  check('it is described in the knight\'s words',
    page.run('GAME.run.equipped.relic.desc') === 'Blessed by the heavens. Once per journey, divine protection may intervene when death comes knocking.');

  // the blessing answers
  page.run('Math.random = () => 0.0001; GAME.player.hp = 4; GAME.player.iframes = 0; damagePlayer(GAME, 999, 0); Math.random = window.__realRandom;');
  const saved = page.run('({ hp: GAME.player.hp, max: GAME.player.maxHp, used: __heaven.favorUsed, dead: GAME.player.dead })');
  check('the knight is left alive', saved.dead === false && saved.hp > 0, saved);
  check('barely alive, not healed whole', saved.hp < saved.max * 0.3, saved.hp);
  check('the favor is spent', saved.used === true);

  // the second lethal blow is real
  page.run('GAME.player.iframes = 0; GAME.player.hp = 4; damagePlayer(GAME, 999, 0);');
  check('it cannot save him twice', page.run('GAME.player.hp') <= 0);

  const p2 = fresh();
  p2.run('GAME.player.hp = 4; GAME.player.iframes = 0; damagePlayer(GAME, 999, 0);');
  check('without the relic a lethal blow kills', p2.run('GAME.player.hp') <= 0);

  const p3 = fresh();
  p3.run('__heaven.giveRelic(); GAME.run.equipped.relic = GAME.run.inventory.filter(it => it && it.divine)[0]; refreshStats();');
  check('it can be taken off', p3.run('GAME.run.equipped.relic = null; refreshStats(); GAME.run.equipped.relic') === null);
});

scenario('a new journey carries the blessing, without a copy', () => {
  const page = fresh();
  page.run('__heaven.giveRelic(); __save.save();');
  const mark = page.run('__heaven.marked');
  check('the blessing is kept for good', mark === true);
  page.run('startNewGame();');
  check('a new run has it', page.run('GAME.run.inventory.filter(it => it && it.divine).length') === 1);
  page.run('startNewGame();');
  check('and still only one', page.run('GAME.run.inventory.filter(it => it && it.divine).length') === 1);
});

// ---------------------------------------------------------------- the return
scenario('the way back lands on the exact spot', () => {
  const page = fresh();
  page.run(`loadLevel(4, true); GAME.mode = 'play';
    GAME.player.x = 380; GAME.player.y = GAME.level.groundY - 40;
    GAME.cam.x = 120;
    window.__saved = { index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, level: GAME.level,
      enemies: GAME.enemies.length, deaths: GAME.deaths, gold: GAME.run.gold, pack: GAME.run.inventory.length };
    __heaven.enter(); __heaven.skipCine();`);
  check('heaven took over the screen', page.run('__heaven.active') === true);
  // a save made in heaven keeps the road, not the clouds
  page.run('__save.save();');
  const info = page.run('__save.info()');
  check('a save made in heaven keeps the road', info && info.level === page.run('window.__saved.index'), info);

  page.run('__heaven.solve(1); __heaven.complete(); for (let i = 0; i < 7; i++) { just.Enter = true; __tick(1/60); just.Enter = false; }');
  const left = page.run('__heaven.leave()');
  check('the knight can leave', left === true);
  const out = page.run(`({
    active: __heaven.active,
    sameLevel: GAME.level === window.__saved.level,
    index: GAME.levelIndex,
    x: Math.round(GAME.player.x), y: Math.round(GAME.player.y),
    mode: GAME.mode,
    dead: GAME.player.dead,
    hp: GAME.player.hp === GAME.player.maxHp,
    deaths: GAME.deaths,
    gold: GAME.run.gold,
    pack: GAME.run.inventory.length,
    favor: GAME.run.inventory.filter(it => it && it.divine).length,
    saved: window.__saved
  })`);
  check('the road is back', out.active === false && out.sameLevel === true);
  check('the same level and the same spot', out.index === out.saved.index && out.x === out.saved.x, out);
  check('the knight is alive and full', out.mode === 'play' && out.dead === false && out.hp === true);
  check('the death count did not move', out.deaths === out.saved.deaths);
  check('gold and gear are untouched', out.gold === out.saved.gold && out.pack === out.saved.pack + 1);
  check('the blessing came home', out.favor === 1);
});

// ---------------------------------------------------------------- the others
scenario('Valhalla and Hell still take their own deaths', () => {
  const page = fresh();
  seq(page, [0.001]);   // hell's one in a hundred answers first
  page.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  unhook(page);
  check('hell still opens', page.run('__hell.active') === true);
  check('heaven does not steal it', page.run('__heaven.active') === false);
  page.run('__hell.leave();');

  const p2 = fresh();
  seq(p2, [0.9, 0.001]);   // hell misses, valhalla's one in a hundred lands
  p2.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  unhook(p2);
  check('valhalla still opens', p2.run('__valhalla.stage') === 'thor');
  check('heaven does not steal it either', p2.run('__heaven.active') === false);
});

scenario('a plain death is still a plain death', () => {
  const page = fresh();
  seq(page, [0.9, 0.9, 0.9, 0.9]);
  page.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  unhook(page);
  const out = page.run('({ mode: GAME.mode, deaths: GAME.deaths, corpses: GAME.corpses.length, heaven: __heaven.active })');
  check('the normal death screen', out.mode === 'dead', out.mode);
  check('the death is counted', out.deaths === 1, out.deaths);
  check('the gear falls where it should', out.corpses === 1, out.corpses);
  check('heaven stays shut', out.heaven === false);
});

scenario('the developer menu knows the event', () => {
  const page = fresh();
  const out = page.run('__dev.events.filter(e => e.id === "heaven")[0]');
  check('it is listed', !!out, out);
  check('with the real odds printed', out && out.chance === '0.5% DEATH', out && out.chance);
  check('and every trial can be driven by hand',
    page.run('typeof __heaven.open === "function" && typeof __heaven.answer === "function" && typeof __heaven.solve === "function" && typeof __heaven.giveRelic === "function" && typeof __heaven.leave === "function"'));
});

scenario('every page of the book still draws', () => {
  const page = fresh();
  const out = page.run(`(function () {
    __journal.reset();
    for (const e of __journal.entries) __journal.record(e.id, true);
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    let pages = 0;
    for (const c of __journal.cats) {
      __journal.cat = c.id;
      const rows = __journal.entries.filter(e => e.cat === c.id).length;
      for (let i = 0; i < rows; i++) { render(); pages++; }
    }
    __journal.close();
    return { pages, total: __journal.total, cats: __journal.entries.filter(e => ['heaven', 'heaven-trials', 'divine-favor'].indexOf(e.id) >= 0).map(e => e.cat) };
  })()`);
  check('all pages render', out.pages === out.total, out.pages + '/' + out.total);
  check('heaven lives under events, its quest and its relic', out.cats.join(',') === 'events,quests,inventory', out.cats);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('all heaven checks passed');
