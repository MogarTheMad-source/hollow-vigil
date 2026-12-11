// FIVE NIGHTS AT FREDDY'S: LOCKED IN, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser with a fake sound card and
// fake pads, then drives the whole event: the 1% roll inside the hidden rooms,
// the locked door, the random animatronic, all five fights, the fall, the
// reward, the unlocked exit, the exact return to the campaign, co-op and two
// visits in a row.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'fnaf.js', 'concert.js', 'secret.js', 'journal.js', 'hazards.js', 'summon.js', 'pausemenu.js',
  'keep.js', 'fish.js', 'wasteland.js', 'bossscale.js', 'tuning.js'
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

function fakePad(index) {
  const buttons = [];
  for (let i = 0; i < 17; i++) buttons.push({ pressed: false, value: 0 });
  return { index, connected: true, buttons, axes: [0, 0] };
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
    addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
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
    console.log('  FAIL threw :: ' + e.message + '\n         ' + (e.stack || '').split('\n').slice(1, 3).join('\n         '));
  }
}

function boot() {
  const A = page(makeStore());
  A.run('startNewGame(); loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 600; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = GAME.player.maxHp; __tick(1/60);');
  return A;
}

function enter(A, id) {
  A.run('__fnaf.forceRoom();' + (id ? '__fnaf.forceBoss("' + id + '");' : '') +
    '__secret.addDoor(GAME.player.x + 10); just.KeyE = true; __tick(1/60);');
}

// ---------------------------------------------------------------- the roll
scenario('the pizzeria is a 1% roll of the ordinary hidden rooms', () => {
  const A = boot();
  check('the chance is 1 in 100', A.run('__fnaf.chance') === 0.01, A.run('__fnaf.chance'));
  A.run('var R = Math.random; Math.random = () => 0.005; window.__roll1 = __fnaf.roll(); Math.random = () => 0.5; window.__roll2 = __fnaf.roll(); Math.random = R;');
  check('a roll under 1% opens it', A.run('__roll1') === true);
  check('a roll over 1% does not', A.run('__roll2') === false);
  A.run('GAME.boss = { dead: false }; window.__roll3 = __fnaf.roll(); GAME.boss = null;');
  check('an active boss blocks the room', A.run('__roll3') === false);
  check('the campaign still has its thirteen levels', A.run('LEVELS.length') === 13, A.run('LEVELS.length'));
});

// ---------------------------------------------------------------- entry and lock
scenario('the door slams and the exit stays locked', () => {
  const A = boot();
  const before = A.run('({ x: GAME.player.x, cam: Math.round(GAME.cam.x), index: GAME.levelIndex, level: GAME.level.def.name, boss: GAME.boss })');
  A.run('__fnaf.forceBoss("freddy"); __fnaf.forceRoom(); __secret.addDoor(GAME.player.x + 10); just.KeyE = true; __tick(1/60);');
  check('the hidden room is the pizzeria', A.run('GAME.level.def.name') === "FREDDY FAZBEAR'S PIZZA", A.run('GAME.level.def.name'));
  check('the room is active', A.run('__secret.active') === true && A.run('__fnaf.active') === true);
  check('the level counter stays put', A.run('GAME.levelIndex') === before.index);
  check('the entrance is behind the knight', A.run('GAME.player.x') < 300);
  check('the exit is locked', A.run('__fnaf.unlocked') === false);

  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('E at the locked door does nothing', A.run('__secret.active') === true && A.run('GAME.level.def.name') === "FREDDY FAZBEAR'S PIZZA");
  check('the return point is still written down', A.run('__secret.back') !== null);
  check('the door message was shown', A.run('GAME.banner && /LOCKED/.test(GAME.banner.text)') === true, A.run('GAME.banner'));

  // a walk into the office wakes the selected animatronic
  A.run('GAME.player.x = 2150; GAME.player.y = GAME.level.groundY - 40; GAME.player.iframes = 0; __t(3);');
  check('one animatronic is awake', !!A.run('GAME.boss') && A.run('GAME.boss.fnafId') === 'freddy', A.run('GAME.boss && GAME.boss.fnafId'));
  check('the boss is the selected one', A.run('GAME.boss.name') === 'FREDDY FAZBEAR', A.run('GAME.boss && GAME.boss.name'));
});

// ---------------------------------------------------------------- the five fights
scenario('all five animatronics fight with their own attacks', () => {
  const FIRST = { freddy: 'swipe', bonnie: 'double', chica: 'slam', foxy: 'charge', golden: 'vanish' };
  for (const id of ['freddy', 'bonnie', 'chica', 'foxy', 'golden']) {
    const A = boot();
    enter(A, id);
    A.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0; __t(6);');
    const boss = A.run('GAME.boss ? { ai: GAME.boss.ai, hp: GAME.boss.maxHp, dmg: GAME.boss.dmg, name: GAME.boss.name } : null');
    check(id + ' is the boss', !!boss && boss.ai === id, boss);
    check(id + ' has its own health and damage', !!boss && boss.hp > 0 && boss.dmg > 0, boss);
    A.run('GAME.player.x = GAME.boss.x - 44; GAME.player.y = GAME.level.groundY - 22; GAME.player.iframes = 0; setBoss(GAME.boss, "tell"); GAME.boss.next = "' + FIRST[id] + '"; GAME.boss.dur = 0.01;');
    A.run('window.__sawProj = false; for (let i = 0; i < 720; i++) { GAME.player.x = GAME.boss.x - 44; GAME.player.y = GAME.level.groundY - 22; GAME.player.iframes = 0; __tick(1/60); if (GAME.projectiles.length) window.__sawProj = true; }');
    check(id + ' lands attacks', A.run('GAME.player.hp') < 9000 || A.run('__sawProj') === true, A.run('({hp: GAME.player.hp, proj: __sawProj})'));
    check(id + ' keeps fighting correctly', A.run('!GAME.boss.dead') === true);
  }
});

// ---------------------------------------------------------------- the fall and the reward
scenario('a defeat unlocks the door and pays the right trophy', () => {
  const A = boot();
  const boons = A.run('JSON.stringify(GAME.run.boons)');
  enter(A, 'chica');
  A.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; __t(6);');
  check('the fight is on', !!A.run('GAME.boss'), A.run('({active:__fnaf.active,boss:!!GAME.boss,mode:GAME.mode,hp:GAME.player.hp,x:Math.round(GAME.player.x),y:Math.round(GAME.player.y),lvl:GAME.level.def.name})'));
  A.run('damageBoss(GAME, GAME.boss, 999999, 0);');
  check('the animatronic falls', A.run('GAME.boss.dead') === true);
  check('the reward is for Chica', A.run('__fnaf.reward && __fnaf.reward.fnaf') === 'chica', A.run('__fnaf.reward'));
  check('the door is still locked during the fall', A.run('__fnaf.unlocked') === false);
  A.run('__t(200);');
  check('the exit unlocks after the fall', A.run('__fnaf.unlocked') === true);
  check('the room remembers it is cleared', A.run('__fnaf.cleared') === true);
  check('the trophy is in the pack', A.run('GAME.run.inventory.some(it => it.fnaf === "chica")') === true);
  check('no campaign boons were handed out', A.run('JSON.stringify(GAME.run.boons)') === boons);
  check('the campaign boss is not marked defeated', A.run('GAME.bossDefeated') === false);
  check('the level counter never moved', A.run('GAME.levelIndex') === 2);

  A.run('var R = Math.random; Math.random = () => 0.3; __save.save(); Math.random = R;');
  check('a save with the trophy writes', A.run('JSON.stringify(__save._book()).indexOf("CHICA") >= 0') === true);
});

// ---------------------------------------------------------------- the exact return
scenario('leaving returns the exact spot, camera and level', () => {
  const A = boot();
  const before = A.run('({ level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x), boss: GAME.boss, beat: GAME.bossDefeated })');
  enter(A, 'foxy');
  A.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; __t(6);');
  A.run('damageBoss(GAME, GAME.boss, 999999, 0); __t(200);');
  check('the exit is open', A.run('__fnaf.unlocked') === true);
  check('the transition still refuses in the room', A.run('nextLevel(GAME)') === false);
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  const after = A.run('({ active: __secret.active, level: GAME.level.def.name, index: GAME.levelIndex, x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x), boss: GAME.boss, beat: GAME.bossDefeated })');
  check('the room is closed', after.active === false && A.run('__fnaf.active') === false, after);
  check('the same level is back', after.level === before.level && after.index === before.index, [before, after]);
  check('the same spot is back', Math.abs(after.x - before.x) < 2, [before.x, after.x]);
  check('the same camera is back', Math.abs(after.cam - before.cam) < 2, [before.cam, after.cam]);
  check('the campaign boss is back as it was', after.boss === before.boss && after.beat === before.beat, [before, after]);
});

// ---------------------------------------------------------------- random selection
scenario('selection is random, allows duplicates and repeats a cleared room', () => {
  const A = boot();
  const seen = A.run('(() => { const out = []; for (let i = 0; i < 400; i++) out.push(__fnaf.pick()); return out; })()');
  check('all five are possible', JSON.stringify(Array.from(new Set(seen)).sort()) === JSON.stringify(['bonnie', 'chica', 'foxy', 'freddy', 'golden']), Array.from(new Set(seen)));
  check('duplicates are allowed', seen.length > new Set(seen).size);
  const A2 = boot();
  A2.run('var R = Math.random; Math.random = () => 0; window.__one = __fnaf.pick(); window.__two = __fnaf.pick(); Math.random = R;');
  check('the same pick can come twice', A2.run('__one') === A2.run('__two'), [A2.run('__one'), A2.run('__two')]);

  // a cleared room can be entered again, and it stays cleared with no boss
  A2.run('__fnaf.forceBoss("bonnie"); __fnaf.forceRoom(); __secret.addDoor(GAME.player.x + 10); just.KeyE = true; __tick(1/60);');
  A2.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; __t(6); damageBoss(GAME, GAME.boss, 999999, 0); __t(200);');
  check('the first visit is cleared', A2.run('__fnaf.cleared') === true);
  A2.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('the knight is out', A2.run('__fnaf.active') === false);
  A2.run('__secret.addDoor(GAME.player.x + 10); just.KeyE = true; __tick(1/60);');
  check('the second visit is the same room', A2.run('GAME.level.def.name') === "FREDDY FAZBEAR'S PIZZA");
  check('a cleared room has no boss', A2.run('GAME.boss') === null);
  check('a cleared room lets the knight leave at once', A2.run('__fnaf.unlocked') === true);
});

// ---------------------------------------------------------------- co-op
scenario('co-op brings every knight in and scales the boss', () => {
  const solo = boot();
  enter(solo, 'freddy');
  check('the solo pizzeria opened', solo.run('GAME.level.def.name') === "FREDDY FAZBEAR'S PIZZA", solo.run('GAME.level.def.name'));
  solo.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; __t(6);');
  const soloHp = solo.run('GAME.boss.maxHp');

  const A = boot();
  A.run('__party.add(2);');
  const p2before = A.run('({ x: Math.round(GAME.p2.x), y: Math.round(GAME.p2.y) })');
  enter(A, 'freddy');
  check('player 2 came inside', A.run('GAME.p2 && GAME.p2.x < 400') === true, A.run('GAME.p2 && GAME.p2.x'));
  check('player 2 has independent health', A.run('GAME.p2.maxHp > 0 && GAME.p2.hp > 0') === true);
  A.run('GAME.player.x = GAME.level.arenaStart + 200; GAME.player.y = GAME.level.groundY - 40; GAME.p2.x = GAME.level.arenaStart + 200; GAME.p2.y = GAME.level.groundY - 40; __t(6);');
  const coopHp = A.run('GAME.boss.maxHp');
  check('two knights raise the boss by 10%', Math.abs(coopHp / soloHp - 1.1) < 0.01, [soloHp, coopHp]);
  A.run('GAME.player.x = 2040; GAME.p2.x = 2250; GAME.p2.y = GAME.level.groundY - 22; GAME.player.iframes = 0; GAME.p2.iframes = 0; const hp2 = GAME.p2.hp; for (let i = 0; i < 500; i++) { GAME.p2.iframes = 0; GAME.p2.x = 2250; GAME.p2.y = GAME.level.groundY - 22; __tick(1/60); } window.__p2Hurt = GAME.p2.hp < hp2;');
  check('the boss hunts the second knight too', A.run('__p2Hurt') === true, A.run('GAME.p2.hp'));
  A.run('damageBoss(GAME, GAME.boss, 999999, 0); __t(200);');
  check('player 1 gets the trophy', A.run('GAME.run.inventory.some(it => it.fnaf === "freddy")') === true);
  check('player 2 gets their own trophy', A.run('GAME.p2.run && GAME.p2.run.inventory.some(it => it.fnaf === "freddy")') === true);
  A.run('GAME.player.x = 40; just.KeyE = true; __tick(1/60);');
  check('player 2 returns to the same spot', Math.abs(A.run('GAME.p2.x') - p2before.x) < 2, [p2before, A.run('({ x: GAME.p2.x, y: GAME.p2.y })')]);
});

// ---------------------------------------------------------------- nothing else
scenario('the campaign and the other hidden rooms are untouched', () => {
  const A = boot();
  check('thirteen campaign levels', A.run('LEVELS.length') === 13);
  check('the hidden room door chance is still 45 in 100', A.run('__secret.chance') === 0.45);
  A.run('__fnaf.disabled = true; __secret.addDoor(GAME.player.x + 10); just.KeyE = true; __tick(1/60);');
  check('the event can be turned off', A.run('__fnaf.active') === false);
  A.run('__fnaf.disabled = false;');
  check('the secret room still opens normally', A.run('__secret.active') === true && A.run('GAME.level.def.name') === 'The Hidden Room', A.run('GAME.level.def.name'));
  check('the room is not a campaign level', A.run('GAME.levelIndex') === 2);
  A.run('__secret.leave();');
  check('the campaign comes back', A.run('GAME.level.def.name') !== 'The Hidden Room');
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL FNAF CHECKS PASSED'));
process.exit(failures ? 1 : 0);
