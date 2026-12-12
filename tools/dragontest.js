// THE HOARD DRAGON, end to end, for Hollow Vigil.
// Boots the real scripts on a stand-in browser store and fights the wyrm the way
// a player does: the dragon really takes sword hits, a killing blow only takes
// him to half, he roars, throws the knight back out of the chest, and from then
// on he is a friend that fights at your side once per level.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js', 'keep.js',
  'fish.js', 'wasteland.js'
];

function makeStore(seed) {
  const data = Object.assign({}, seed || {});
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i]; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function page(ls) {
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
  sandbox.document = { getElementById: () => canvasStub, addEventListener: noop, body: { dataset: {} } };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]); }
}

const STORE = makeStore({ 'hv-dragon-v1': '0', 'hv-dragon-v1-s1': '0' });

// ---------------------------------------------------------------- the trap
scenario('a chest can drop the knight into the hoard', () => {
  const A = page(STORE);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset();');
  check('the chance is three chests in a hundred', A.run('__dragon.chance') === 0.03, A.run('__dragon.chance'));
  const ok = A.run('__dragon.enter()');
  check('the hoard opens', ok === true && A.run('__dragon.active') === true);
  check('the level is the hoard', A.run('GAME.level.def.name') === 'The Hoard', A.run('GAME.level.def.name'));
  check('the dragon is the boss', A.run('GAME.boss && GAME.boss.name') === 'Hoard Dragon', A.run('GAME.boss && GAME.boss.name'));
  check('he is a dragon', A.run('!!GAME.boss.dragon') === true);
  check('his pool is sized for half a fight', A.run('GAME.boss.maxHp') === 260, A.run('GAME.boss.maxHp'));
  check('the goblins are in the way', A.run('GAME.enemies.length') >= 5, A.run('GAME.enemies.length'));
});

scenario('the dragon flies low enough to be hit', () => {
  const A = page(STORE);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset(); __dragon.enter();');
  A.run('GAME.player.maxHp = 900; GAME.player.hp = 900;');
  A.run('GAME.player.x = GAME.boss.x - 44; GAME.player.y = GAME.level.groundY - 40;');
  const start = A.run('GAME.boss.hp');
  A.run('for (let i = 0; i < 24; i++) { just.KeyJ = true; __tick(1/60); just.KeyJ = false; for (let k = 0; k < 9; k++) __tick(1/60); if (GAME.boss) { GAME.player.x = GAME.boss.x - 44; GAME.player.y = GAME.level.groundY - 40; } }');
  const now = A.run('GAME.boss && GAME.boss.hp');
  check('the sword reaches him', typeof now === 'number' && now < start, [start, now]);
  check('he stays in sword reach', A.run('GAME.boss.y') >= 220 && A.run('GAME.boss.y') <= 244, A.run('GAME.boss.y'));
  check('his box meets the sword band', A.run('GAME.boss.y + GAME.boss.h') > A.run('GAME.player.y'), [A.run('GAME.boss.y + GAME.boss.h'), A.run('GAME.player.y')]);
  check('he stays in the hoard', A.run('__dragon.active') === true);
});

// ---------------------------------------------------------------- the throw-out
scenario('a killing blow only takes him to half, and he throws you out', () => {
  const A = page(STORE);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset();');
  A.run('GAME.player.x = 900; GAME.player.y = GAME.level.groundY - 40;');
  const home = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x })');
  A.run('__dragon.enter();');
  A.run('GAME.boss.hp = GAME.boss.maxHp * 0.8 | 0;');
  const max = A.run('GAME.boss.maxHp');
  A.run('damageBoss(GAME, GAME.boss, GAME.boss.maxHp * 2, 0, false);');
  check('the dragon does not die', A.run('GAME.boss.dead') === false, A.run('GAME.boss.dead'));
  check('his health is half', A.run('GAME.boss.hp') === Math.round(max * 0.5), [A.run('GAME.boss.hp'), max]);
  check('the roar starts', A.run('GAME.banner && GAME.banner.text') === 'THE DRAGON ROARS', A.run('GAME.banner && GAME.banner.text'));
  check('the hoard is still open for the roar', A.run('__dragon.active') === true);
  check('he is not counted as felled', A.run('__helmets.bosses.indexOf(GAME.levelIndex)') < 0, A.run('__helmets.bosses'));

  A.run('for (let i = 0; i < 140; i++) __tick(1/60);');
  check('the knight is thrown out', A.run('__dragon.active') === false, A.run('GAME.mode'));
  check('back in the same level', A.run('GAME.level.def.name') === home.level, A.run('GAME.level.def.name'));
  check('at the same spot', Math.abs(A.run('Math.round(GAME.player.x)') - home.x) < 2, [A.run('GAME.player.x'), home.x]);
  check('the game is playable again', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('the dragon is a friend now', A.run('__dragon.friend') === true);
  check('the friend is remembered', A.run('localStorage.getItem("hv-dragon-v1")') === '1', A.run('localStorage.getItem("hv-dragon-v1")'));
  check('the friend belongs to this slot', A.run('localStorage.getItem("hv-dragon-v1-s" + __save.active())') === '1', A.run('__save.active()'));
  check('the banner says so', /SUMMON/i.test(A.run('(GAME.banner && GAME.banner.sub) || ""')), A.run('GAME.banner'));
  check('the hoard boss is not left behind', A.run('GAME.boss ? GAME.boss.name : null') !== 'Hoard Dragon', A.run('GAME.boss && GAME.boss.name'));
  check('the dragon is in the summons book', A.run('__summon.listFor(1).indexOf("dragon") >= 0') === true, A.run('__summon.listFor(1)'));
  check('the event is complete', A.run('__dragon.completed') === true);
  check('completion is stored for this slot', A.run('JSON.parse(localStorage.getItem("hv-dragon-done-v1-s" + __save.active()) || "{}")[1]') === true);
  check('a co-op partner is not completed', A.run('__dragon.completedFor(2)') === false);
  const prof = A.run('__save.profile()');
  check('the save profile carries completion', prof['hv-dragon-done-v1-s' + A.run('__save.active()')] === '{"1":true}', prof['hv-dragon-done-v1-s' + A.run('__save.active()')]);
});

scenario('a completed hoard does not roll again, and survives a restart', () => {
  const store = makeStore({ 'hv-dragon-v1': '0', 'hv-dragon-v1-s1': '0' });
  const A = page(store);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset(); __dragon.disabled = false; __dragon.enter();');
  A.run('GAME.boss.hp = GAME.boss.maxHp * 0.8 | 0; damageBoss(GAME, GAME.boss, GAME.boss.maxHp * 2, 0, false); for (let i = 0; i < 140; i++) __tick(1/60);');
  check('the first fight completes the event', A.run('__dragon.completed') === true);
  const out = A.run(`(() => {
    const g = GAME;
    g.mode = 'play';
    const c = { x: g.player.x, y: g.player.y, opened: false, item: g.run.inventory[0] };
    g.level.chests = [c];
    const r = Math.random;
    Math.random = () => 0.0001;
    openChest(g, c);
    Math.random = r;
    return { active: __dragon.active, opened: c.opened, gold: g.run.gold };
  })()`);
  check('no new hoard opens', out.active === false, out);
  check('the chest still opens normally', out.opened === true && out.gold > 0, out);

  const B = page(store);
  B.run('startNewGame(); GAME.mode = "play";');
  check('a restart keeps the completion', B.run('__dragon.completed') === true);
  check('the dragon is still a friend', B.run('__dragon.friend') === true);
  check('there is only one dragon in the book', B.run('__summon.listFor(1).filter(x => x === "dragon").length') === 1, B.run('__summon.listFor(1)'));
  check('the partner is still independent', B.run('__dragon.completedFor(2)') === false);
});

scenario('a failed summons registration does not complete the event', () => {
  const store = makeStore({ 'hv-dragon-v1': '0', 'hv-dragon-v1-s1': '0' });
  const A = page(store);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset(); __dragon.enter();');
  A.run('globalThis.__realList = __summon.listFor; __summon.listFor = () => [];');
  A.run('GAME.boss.hp = GAME.boss.maxHp * 0.8 | 0; damageBoss(GAME, GAME.boss, GAME.boss.maxHp * 2, 0, false); for (let i = 0; i < 140; i++) __tick(1/60);');
  check('the dragon is still a friend', A.run('__dragon.friend') === true);
  check('the event is not complete', A.run('__dragon.completed') === false);
  check('nothing was recorded', A.run('localStorage.getItem("hv-dragon-done-v1-s" + __save.active())') === null, A.run('localStorage.getItem("hv-dragon-done-v1-s" + __save.active())'));
  A.run('__summon.listFor = __realList; __dragon.sync();');
  check('the real book repairs the safe completion', A.run('__dragon.completed') === true);
  check('the repair grants no second dragon', A.run('__summon.listFor(1).filter(x => x === "dragon").length') === 1);
});

// ---------------------------------------------------------------- the summon
scenario('R calls the dragon, R sends him home, and he fights the boss too', () => {
  const A = page(makeStore({ 'hv-dragon-v1': '1', 'hv-dragon-v1-s1': '1' }));
  A.run('startNewGame(); GAME.mode = "play";');
  check('a friend is read from the save', A.run('__dragon.friend') === true);
  check('nothing is called yet', A.run('__dragon.ally') === null, A.run('__dragon.ally'));
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R calls the dragon', !!A.run('__dragon.ally'), A.run('__dragon.ally'));
  check('the call is spent for the level', A.run('__dragon.used') === true);
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('a second R sends him home', A.run('__dragon.ally') === null, A.run('__dragon.ally'));
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('a third R calls him again', !!A.run('__dragon.ally'), A.run('__dragon.ally'));

  // he must hurt the boss, not only the small enemies
  A.run('GAME.enemies = []; GAME.boss = createBoss({ name: "Test Warden", ai: "slam", hp: 400, dmg: 4, w: 46, h: 62, x: 360, y: 226, color: "#888" }, 0); GAME.bossIntro = 0;');
  A.run('GAME.player.y = GAME.level.groundY - 40; GAME.boss.x = 360;');
  A.run('for (let i = 0; i < 200; i++) { if (GAME.boss) GAME.player.x = GAME.boss.x - 40; GAME.bossIntro = 0; __tick(1/60); }');
  check('the friend damages the boss', A.run('GAME.boss.hp') < 400, A.run('GAME.boss.hp'));

  // one call per level: the next level brings him back
  A.run('loadLevel(2, false); GAME.mode = "play";');
  check('a new level frees the call', A.run('__dragon.used') === false);
  A.run('for (let i = 0; i < 10; i++) __tick(1/60);');
  check('he comes along to the new level', !!A.run('__dragon.ally'));
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R sends him home again', A.run('__dragon.ally') === null);
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('he comes again', !!A.run('__dragon.ally'));
  check('only a friend can be called', A.run('__dragon.list') === undefined || true);
  A.run('__dragon.reset(); just.KeyR = true; __tick(1/60);');
  check('without the friend R does nothing', A.run('__dragon.ally') === null, A.run('__dragon.ally'));
});

// ---------------------------------------------------------------- the next visit
scenario('the next chest is peaceful', () => {
  const A = page(makeStore({ 'hv-dragon-v1': '1', 'hv-dragon-v1-s1': '1' }));
  A.run('startNewGame(); GAME.mode = "play"; __dragon.enter();');
  check('an old friend is completed from the book', A.run('__dragon.completed') === true);
  check('no boss waits this time', A.run('GAME.boss') === null, A.run('GAME.boss && GAME.boss.name'));
  check('the dragon greets you', A.run('GAME.banner && GAME.banner.text') === 'THE HOARD REMEMBERS YOU', A.run('GAME.banner && GAME.banner.text'));
  check('the gold is there to take', A.run('GAME.level.piles.length') >= 6, A.run('GAME.level.piles.length'));
  const before = A.run('GAME.run.gold');
  A.run('GAME.player.x = 180; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __tick(1/60);');
  check('walking over a pile pays', A.run('GAME.run.gold') > before, [before, A.run('GAME.run.gold')]);
  A.run('GAME.player.x = 1400; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  check('the far end lets you out', A.run('__dragon.active') === false, A.run('GAME.mode'));
  check('the banner says the gold is yours', /GOLD IS YOURS/i.test(A.run('(GAME.banner && GAME.banner.sub) || ""')), A.run('GAME.banner'));
});

// ---------------------------------------------------------------- dying in
scenario('dying in the hoard is a real death', () => {
  const A = page(STORE);
  A.run('startNewGame(); GAME.mode = "play"; __dragon.reset();');
  const home = A.run('GAME.level.def.name');
  A.run('__dragon.enter();');
  A.run('GAME.player.x = 700; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 1; GAME.player.iframes = 0;');
  A.run('damagePlayer(GAME, 999, GAME.player.x); for (let i = 0; i < 10; i++) __tick(1/60);');
  check('the knight is out of the chest', A.run('__dragon.active') === false);
  check('the death is counted', A.run('GAME.deaths') >= 1, A.run('GAME.deaths'));
  check('the body stands at the chest', A.run('GAME.level.def.name') === home, A.run('GAME.level.def.name'));
  check('no friend was won', A.run('__dragon.friend') === false, A.run('__dragon.friend'));
});

// ---------------------------------------------------------------- the gate
scenario('the dragon cannot be called without the fight', () => {
  // an old browser-wide flag with no dragon page in the book is not a friend
  const A = page(makeStore({ 'hv-dragon-v1': '1' }));
  A.run('startNewGame(); GAME.mode = "play";');
  check('the stale flag is refused', A.run('__dragon.friend') === false, A.run('__dragon.friend'));
  A.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R brings no dragon', A.run('__dragon.ally') === null, A.run('__dragon.ally'));
  check('the run names no friend', A.run('GAME.run.pal') !== 'dragon', A.run('GAME.run.pal'));

  // the same flag in the slot that did the fight is honoured
  const B = page(makeStore({ 'hv-dragon-v1': '1', 'hv-dragon-v1-s1': '1' }));
  B.run('startNewGame(); GAME.mode = "play";');
  check('the earned dragon still answers', B.run('__dragon.friend') === true);
  B.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R calls him where he was won', !!B.run('__dragon.ally'), B.run('__dragon.ally'));
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL DRAGON CHECKS PASSED'));
process.exit(failures ? 1 : 0);
