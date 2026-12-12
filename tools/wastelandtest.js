// THE WASTELAND, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser store and drives the whole
// event: the 1% roll, the blast, the level, the raiders, the Raider King and
// his five attacks, the T-45 armor and both bonuses, the journal, the save and
// the exact return to the campaign.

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
  'fish.js', 'wasteland.js', 'devmenu.js'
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

const STORE = makeStore();

// ---------------------------------------------------------------- the roll
scenario('the wasteland is a 1% roll of its own', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('the chance is one in a hundred', A.run('__wasteland.chance') === 0.01, A.run('__wasteland.chance'));
  check('the other events keep their odds', A.run('__west.chance') === 0.03 && A.run('__hell.chance') === 0.01 && A.run('__fish.chance') === 0.001);
  check('no wasteland on a normal load', A.run('__wasteland.active') === false);

  // a plan that hit brings the event, a plan that missed does not
  A.run('GAME.run.wastePlan = { hit: false }; loadLevel(3, true);');
  check('a missed roll leaves the campaign alone', A.run('__wasteland.active') === false);
  check('the campaign level is still loaded', A.run('GAME.level.def.name') === A.run('LEVELS[3].name'), A.run('GAME.level.def.name'));

  A.run('GAME.run.wastePlan = { hit: true }; GAME.run.wasteDone = false; loadLevel(3, true);');
  check('a hit opens the wasteland', A.run('__wasteland.active') === true);
  check('the level is the wasteland', A.run('GAME.level.def.name') === 'The Wasteland', A.run('GAME.level.def.name'));

  // the roll itself: a number under the chance hits
  const B = page(makeStore());
  B.run('startNewGame(); var R = Math.random; Math.random = () => 0.005; loadLevel(2, true); Math.random = R;');
  check('a roll of 0.005 enters', B.run('__wasteland.active') === true);
  const C = page(makeStore());
  C.run('startNewGame(); var R2 = Math.random; Math.random = () => 0.5; loadLevel(2, true); Math.random = R2;');
  check('a roll of 0.5 does not', C.run('__wasteland.active') === false);
});

// ---------------------------------------------------------------- the blast and the level
scenario('the blast, the ground and the raiders', () => {
  const A = page(STORE);
  A.run('startNewGame(); __wasteland.enter();');
  check('the blast starts', A.run('__wasteland.blast') >= 0, A.run('__wasteland.blast'));
  check('the knight is held for a moment', A.run('GAME.player.iframes') > 1);
  A.run('for (let i = 0; i < 240; i++) __tick(1/60);');
  check('the blast clears', A.run('__wasteland.blast') === -1, A.run('__wasteland.blast'));

  const lv = A.run('({ w: GAME.level.width, arena: GAME.level.arenaStart, grounds: GAME.level.grounds.length, plats: GAME.level.plats.length, props: GAME.level.props.length, glow: GAME.level.glow.length })');
  check('the level is wide', lv.w >= 3000, lv.w);
  check('the road is broken into pieces', lv.grounds >= 6, lv.grounds);
  check('there are ledges and alternate paths', lv.plats >= 12, lv.plats);
  check('there are ruins, wrecks and signs', lv.props >= 18, lv.props);
  check('there is a green glow', lv.glow >= 2, lv.glow);

  check('raiders hold the road', A.run('__wasteland.raiders') >= 9, A.run('__wasteland.raiders'));
  const kinds = A.run('GAME.enemies.filter(e => e.raider).map(e => e.raider)');
  check('three kinds of raider', new Set(kinds).size === 3, kinds);
  check('some patrol', A.run('GAME.enemies.filter(e => e.raider && e.patrol).length') === kinds.length);

  // a raider walks its beat when the knight is far away
  const x0 = A.run('GAME.enemies[0].x');
  A.run('GAME.player.x = 60; for (let i = 0; i < 120; i++) __tick(1/60);');
  check('a raider patrols', A.run('GAME.enemies[0].x') !== x0, [x0, A.run('GAME.enemies[0].x')]);

  // the raiders attack on sight
  A.run('GAME.player.x = GAME.enemies[0].x - 40; GAME.player.y = GAME.level.groundY - 40; for (let i = 0; i < 90; i++) __tick(1/60);');
  check('a raider closes in', A.run('Math.abs(GAME.enemies[0].x - GAME.player.x) < 120'), A.run('Math.abs(GAME.enemies[0].x - GAME.player.x)'));
});

// ---------------------------------------------------------------- the king
scenario('the Raider King and his five attacks', () => {
  const A = page(STORE);
  A.run('startNewGame(); __wasteland.enter(); GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const b = A.run('GAME.boss && ({ name: GAME.boss.name, ai: GAME.boss.ai, w: GAME.boss.w, h: GAME.boss.h, hp: GAME.boss.hp, king: !!GAME.boss.raiderking })');
  check('the king appears', !!b, b);
  check('he is the Raider King', b && b.name === 'The Raider King', b && b.name);
  check('he is bigger than a raider', b && b.w >= 80 && b.h >= 90, b && [b.w, b.h]);
  check('he has his own health bar', A.run('GAME.boss && GAME.boss.maxHp') === 720, A.run('GAME.boss && GAME.boss.maxHp'));
  check('he is not one of the thirteen', A.run('LEVELS.some(l => l.boss && l.boss.name === "The Raider King")') === false);
  check('the thirteen are still thirteen', A.run('LEVEL_TOTAL') === 13 && A.run('LEVELS.length') === 13);

  // the intro ends and he starts to move
  A.run('for (let i = 0; i < 120; i++) __tick(1/60);');
  check('the king is awake', A.run('GAME.boss.state') !== 'intro', A.run('GAME.boss.state'));

  // a clean boss, ready to be pushed into one attack
  A.run('function forceKing(next){ var b = GAME.boss; b.state = "idle"; b.t = 0; b.did = false; b.fired = 0; b.cool = 0; b.vx = 0; b.vy = 0; b.onGround = true; b.y = GAME.level.groundY - b.h; b.next = next; b.dur = 0.01; b.state = "tell"; b.t = 0; }');

  // power fist: a warning, then a hit in front
  A.run('forceKing("fist"); GAME.player.hp = GAME.player.maxHp; GAME.player.iframes = 0; GAME.player.x = GAME.boss.x + (GAME.boss.face > 0 ? 30 : -30); GAME.player.y = GAME.level.groundY - 40; for (let i = 0; i < 40; i++) __tick(1/60);');
  check('the power fist lands', A.run('GAME.player.hp') < A.run('GAME.player.maxHp'), [A.run('GAME.player.hp'), A.run('GAME.player.maxHp')]);

  // wasteland charge: a fast rush
  A.run('forceKing("charge"); for (let i = 0; i < 6; i++) __tick(1/60);');
  check('the charge starts', A.run('GAME.boss.state') === 'charge', A.run('GAME.boss.state'));
  check('the charge is fast', Math.abs(A.run('GAME.boss.vx')) > 300, A.run('GAME.boss.vx'));

  // ground breaker: a slam, then a shockwave both ways
  const waves = A.run('(function(){ GAME.player.x = GAME.level.arenaStart + 10; GAME.projectiles = []; forceKing("slam"); for (var i = 0; i < 120; i++) { __tick(1/60); var w = GAME.projectiles.filter(function(p){ return p.kind === "wave"; }); if (w.length) return w.map(function(p){ return Math.sign(p.vx); }); } return []; })()');
  check('the ground breaks in two waves', waves.length >= 2 && waves.indexOf(-1) >= 0 && waves.indexOf(1) >= 0, waves);

  // scrap barrage: heavy pieces thrown
  A.run('GAME.player.x = GAME.level.arenaStart + 10; GAME.projectiles = []; forceKing("barrage"); for (let i = 0; i < 45; i++) __tick(1/60);');
  const scrap = A.run('({ fired: GAME.boss.fired, live: GAME.projectiles.filter(p => p.kind === "scrap").length })');
  check('the scrap flies', scrap.fired >= 3 && scrap.live >= 1, scrap);

  // overdrive at half health
  A.run('GAME.boss.hp = GAME.boss.maxHp * 0.45; GAME.boss.enraged = false; __tick(1/60);');
  check('overdrive at half health', A.run('GAME.boss.enraged') === true);
  check('the second phase starts', A.run('GAME.boss.phase') === 2, A.run('GAME.boss.phase'));
  check('the banner says overdrive', /OVERDRIVE/.test(A.run('GAME.banner && GAME.banner.text') || ''), A.run('GAME.banner && GAME.banner.text'));

  // the armor is durable, not unfair
  check('the king can be hurt', A.run('(function(){ var hp = GAME.boss.hp; damageBoss(GAME, GAME.boss, 40, 0, false); return GAME.boss.hp === hp - 40; })()') === true);
});

// ---------------------------------------------------------------- the reward
scenario('the T-45 armor and both bonuses', () => {
  const A = page(STORE);
  A.run('startNewGame(); __wasteland.enter(); GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  A.run('for (let i = 0; i < 90; i++) __tick(1/60);');
  const before = A.run('({ boons: JSON.stringify(GAME.run.boons), helmets: __helmets.bosses.length, main: __journal.entries.filter(e => e.cat === "bestiary" && e.id.indexOf("main-") === 0 && __journal.has(e.id)).length })');
  A.run('damageBoss(GAME, GAME.boss, 99999, 0, false);');
  check('the king falls', A.run('GAME.boss.dead') === true);
  check('no campaign boons from him', A.run('JSON.stringify(GAME.run.boons)') === before.boons, [before.boons, A.run('JSON.stringify(GAME.run.boons)')]);
  check('no campaign helmet from him', A.run('__helmets.bosses.length') === before.helmets, [before.helmets, A.run('__helmets.bosses.length')]);
  check('no campaign journal page from him', A.run('__journal.entries.filter(e => e.cat === "bestiary" && e.id.indexOf("main-") === 0 && __journal.has(e.id)).length') === before.main);
  check('the way home opens', A.run('GAME.level.gateOpen') === true);
  check('the armor is in the pack', !!A.run('__wasteland.armor'));
  const it = A.run('__wasteland.armor');
  check('it is one complete set', it.kind === 'armor' && it.base === 't45', it);
  check('it is the highest tier', it.rarity === 4, it.rarity);
  check('it carries both bonuses', it.dmgMul === 1.25 && it.armorMul === 1.25, it);
  check('the reward is announced', /T-45/.test(A.run('GAME.banner && (GAME.banner.text + " " + GAME.banner.sub)') || ''), A.run('GAME.banner && (GAME.banner.text + " " + GAME.banner.sub)'));
  check('the unlock is written down', A.run('localStorage.getItem("hv-t45-v1")') === '1');
  check('the run remembers it', A.run('GAME.run.t45') === true);

  // the numbers, through the real stat system
  const stats = A.run(`(function(){
    var run = GAME.run;
    var plain = computeStats(run);
    var livePlain = GAME.stats.dmg;
    var suit = run.inventory.filter(function(i){ return i.base === 't45'; })[0];
    run.equipped.armor = suit;
    refreshStats();
    var withSuit = computeStats(run);
    return { plainDmg: plain.dmg, plainArmor: plain.armor, dmg: withSuit.dmg, armor: withSuit.armor, live: GAME.stats.dmg, liveArmor: GAME.stats.armor, livePlain: livePlain };
  })()`);
  check('damage is 25% higher', stats.dmg === Math.round(stats.plainDmg * 1.25), stats);
  check('armor is 25% higher', stats.armor === Math.round(14 * 1.25), stats);
  check('the live stats use it', stats.live === stats.dmg + (stats.livePlain - stats.plainDmg) && stats.liveArmor === stats.armor, stats);
  check('it does not make the knight invincible', stats.armor < 40 && stats.dmg < 60, stats);

  // equip and unequip
  A.run('GAME.mode = "build"; just.KeyR = true; __tick(1/60);');
  check('R puts the suit away', A.run('__wasteland.wearing') === false);
  check('it stays in the pack', !!A.run('__wasteland.armor'));
  A.run('__wasteland.equip();');
  check('it can be worn again', A.run('__wasteland.wearing') === true);

  // a replay cannot grant a second suit
  A.run('GAME.boss.dead = false; GAME.boss.hp = 100; damageBoss(GAME, GAME.boss, 99999, 0, false);');
  check('still one suit', A.run('GAME.run.inventory.filter(i => i.base === "t45").length') === 1);
  check('a replay pays gold instead', A.run('GAME.run.gold') > 0, A.run('GAME.run.gold'));
});

// ---------------------------------------------------------------- the return
scenario('the knight comes back to the exact spot', () => {
  const A = page(STORE);
  A.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 640; GAME.player.y = GAME.level.groundY - 40; GAME.run.gold = 77; __tick(1/60);');
  const before = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x, gold: GAME.run.gold, enemies: GAME.enemies.length })');
  A.run('__wasteland.enter();');
  check('the wasteland is a different place', A.run('GAME.level.def.name') === 'The Wasteland');
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); for (let i = 0; i < 90; i++) __tick(1/60); damageBoss(GAME, GAME.boss, 99999, 0, false);');
  A.run('GAME.player.x = __wasteland.exitX; GAME.player.y = GAME.level.groundY - 40; __tick(1/60);');
  const after = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: GAME.player.x, gold: GAME.run.gold, active: __wasteland.active, enemies: GAME.enemies.length })');
  check('the event is over', after.active === false);
  check('the same level is back', after.level === before.level && after.index === before.index, [before, after]);
  check('the knight stands where he stood', Math.abs(after.x - before.x) < 1, [before.x, after.x]);
  check('the gold is kept', after.gold >= before.gold, [before.gold, after.gold]);
  check('the campaign enemies are back', after.enemies === before.enemies, [before.enemies, after.enemies]);
  check('the boss is not left behind', A.run('GAME.boss') === null || A.run('GAME.boss.raiderking') !== true);

  // dying out there is a normal death, on the campaign spot
  const B = page(STORE);
  B.run('startNewGame(); loadLevel(3, true); GAME.mode = "play"; GAME.player.x = 640; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); __wasteland.enter(); GAME.player.iframes = 0; GAME.player.hp = 1; damagePlayer(GAME, 999, 0); __tick(1/60);');
  check('death returns to the campaign', B.run('__wasteland.active') === false);
  check('the death happens on the right level', B.run('GAME.levelIndex') === 3, B.run('GAME.levelIndex'));
});

// ---------------------------------------------------------------- the journal and the save
scenario('the journal and the save', () => {
  const store = makeStore();
  const A = page(store);
  A.run('startNewGame();');
  check('the event page is hidden at first', A.run('__journal.has("wasteland")') === false);
  check('the king page is hidden at first', A.run('__journal.has("raiderking")') === false);
  A.run('__wasteland.enter(); __tick(1/60);');
  check('the event page is written', A.run('__journal.has("wasteland")') === true);
  const entry = A.run('__journal.entries.filter(e => e.id === "wasteland")[0]');
  check('it sits under random events', entry.cat === 'events', entry.cat);
  check('the text is the one asked for', entry.text === 'Found a wasteland full of lunatics. Watched a miniature sun rise in the distance. Got attacked by raiders. Their leader was wearing an entire walking tank. Killed him. Took the tank. Honestly, not the worst day.', entry.text);
  check('the king page waits for the kill', A.run('__journal.has("raiderking")') === false);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); for (let i = 0; i < 90; i++) __tick(1/60); damageBoss(GAME, GAME.boss, 99999, 0, false); __tick(1/60);');
  check('the king page is written', A.run('__journal.has("raiderking")') === true);
  const king = A.run('__journal.entries.filter(e => e.id === "raiderking")[0]');
  check('the king sits under the bestiary', king.cat === 'bestiary', king.cat);
  check('the king is not a campaign boss', A.run('__journal.entries.filter(e => e.cat === "bestiary" && e.id.indexOf("main-") === 0).length') === 13);

  // a new page on the same store keeps the armor
  const B = page(store);
  B.run('startNewGame();');
  check('the armor is still unlocked', B.run('__wasteland.owned') === true);
  check('a new run has the suit', !!B.run('__wasteland.armor'));
  check('and only one', B.run('GAME.run.inventory.filter(i => i.base === "t45").length') === 1);
});

// ---------------------------------------------------------------- the dev trigger
scenario('the developer trigger', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  const ev = A.run('__dev.events.filter(e => e.id === "wasteland")[0]');
  check('the dev menu lists it', !!ev, ev);
  check('it shows the real chance', ev && ev.chance === '1%', ev && ev.chance);
  A.run('__dev.trigger("wasteland");');
  check('the trigger opens the event', A.run('__wasteland.active') === true);
  check('the chance is unchanged by the trigger', A.run('__wasteland.chance') === 0.01);
});

// ---------------------------------------------------------------- the rest of the game
scenario('nothing else moved', () => {
  const A = page(STORE);
  A.run('startNewGame();');
  check('thirteen campaign bosses', A.run('LEVELS.length') === 13 && A.run('LEVEL_TOTAL') === 13);
  check('the last boss is the Hollow King', A.run('LEVELS[12].boss.name') === 'The Hollow King', A.run('LEVELS[12].boss.name'));
  check('the keep still opens', A.run('(function(){ __keep.open(); var m = GAME.mode; __keep.close(); return m === "keep"; })()') === true);
  check('the fish is still there', A.run('__fish.chance') === 0.001);
  check('the old west is still there', A.run('__west.chance') === 0.03);
  check('hell is still there', A.run('__hell.chance') === 0.01);
  check('the journal has its seven shelves', A.run('__journal.cats.length') === 7, A.run('__journal.cats.length'));
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL WASTELAND CHECKS PASSED'));
process.exit(failures ? 1 : 0);
