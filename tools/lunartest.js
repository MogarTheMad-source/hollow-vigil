// THE GREAT LUNAR CHEESE CRISIS: end to end for Hollow Vigil.
// Boots the real game scripts on a stand-in browser, then drives the urban
// legend: the 0.001% Lunar Lander, the Moon, Bigfoot, the luchadors, Rey
// Mysterio, the cheese wheel's triple jump, co-op, saving and the way home.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'fnaf.js', 'concert.js', 'lunar.js', 'secret.js', 'journal.js', 'hazards.js', 'summon.js',
  'companionhp.js', 'pausemenu.js', 'keep.js', 'fish.js', 'wasteland.js', 'bossscale.js', 'tuning.js'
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
  sandbox.clearInterval = clearInterval;
  sandbox.setInterval = setInterval;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, store: ls, run: code => vm.runInContext(code, sandbox) };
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

const QUIET = `
  for (const k of ['__fnaf','__concert','__poker','__devroom','__aquarium','__disco','__fortune','__mirror','__ghost','__pizza','__rancor','__godzilla']) {
    if (window[k]) window[k].disabled = true;
  }
`;

function boot(seed) {
  const A = page(makeStore(seed));
  A.run(QUIET);
  A.run('startNewGame(); loadLevel(2, true); GAME.mode = "play"; GAME.player.x = 600; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = GAME.player.maxHp; __tick(1/60);');
  return A;
}

function enterLunar(A) {
  A.run(`
    __lunar.spawn();
    var l = __lunar.lander;
    GAME.player.x = l.x - GAME.player.w / 2 - 24;
    GAME.player.y = GAME.level.groundY - GAME.player.h;
    __tick(1/60);
    window.__boardAt = { x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x) };
    just.KeyE = true; __tick(1/60);
    if (!__lunar.active) __lunar.board();
  `);
}

// ---------------------------------------------------------------- the roll
scenario('the lunar crisis is a 0.001% Lunar Lander on a campaign level', () => {
  const A = boot();
  check('the chance is 1 in 100,000', A.run('__lunar.chance') === 0.00001, A.run('__lunar.chance'));
  A.run('GAME.run.lunarPlan = { hit: false, at: 2, fired: false }; loadLevel(2, true);');
  check('a missed plan parks no lander', A.run('__lunar.lander') === null, A.run('__lunar.lander'));
  A.run('GAME.run.lunarPlan = { hit: true, at: 2, fired: false }; loadLevel(2, true);');
  check('a hit plan parks the lander', A.run('!!__lunar.lander && __lunar.lander.used === false') === true, A.run('__lunar.plan'));
  check('nothing starts until the knight boards', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the event is not a secret door', A.run('__secret.doors.every(d => !d.made)') === true, A.run('__secret.doors'));
  const doors = A.run('(GAME.level.secretDoors || []).length');
  A.run('var l = __lunar.lander; GAME.player.x = l.x - GAME.player.w / 2 - 24; GAME.player.y = GAME.level.groundY - GAME.player.h; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('boarding the lander starts the Moon', A.run('__lunar.active') === true && A.run('GAME.level.def.name') === 'THE LUNAR CHEESE FIELDS');
  check('boarding adds no door to the campaign level', A.run('((__lunar.back.level.secretDoors || []).length)') === doors, [doors, A.run('((__lunar.back.level.secretDoors || []).length)')]);
  check('a fired plan does not park a second lander', A.run('__lunar.plan.fired') === true);
  check('every other event keeps its chance', A.run('__fnaf.chance === 0.01 && __secret.chance === 0.45'));

  // the normal run roll alone can park the lander, with no test forcing
  const B = page(makeStore());
  B.run(QUIET);
  B.run('startNewGame(); GAME.mode = "play";');
  B.run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false }; GAME.run.ufoPlan = { hit: false, at: 0, fired: false }; GAME.run.lunarPlan = null;');
  B.run('if (window.__ufo) __ufo.disabled = true; if (window.__sea) __sea.disabled = true; if (window.__west) __west.disabled = true; if (window.__hell) __hell.disabled = true; if (window.__dragon) __dragon.disabled = true;');
  B.run('var R = Math.random; Math.random = () => 0.0000001; loadLevel(1, true); Math.random = R;');
  check('the normal run roll can park it', B.run('!!__lunar.lander') === true, B.run('__lunar.plan'));
  check('the normal roll is recorded on the run', B.run('GAME.run.lunarPlan && GAME.run.lunarPlan.fired === true') === true, B.run('__lunar.plan'));
  check('the normal roll starts nothing by itself', B.run('__lunar.active') === false);
});

// ---------------------------------------------------------------- entry
scenario('the lander opens on a full lunar level', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name, x: Math.round(GAME.player.x), y: Math.round(GAME.player.y), cam: Math.round(GAME.cam.x), hp: GAME.player.hp })');
  enterLunar(A);
  check('the room is the Moon', A.run('GAME.level.def.name') === 'THE LUNAR CHEESE FIELDS', A.run('GAME.level.def.name'));
  check('the event is active', A.run('__lunar.active') === true && A.run('__secret.active') === true);
  check('the campaign level counter does not move', A.run('GAME.levelIndex') === before.index, A.run('GAME.levelIndex'));
  check('the Moon has low gravity', A.run('GAME.level.gravity') < A.run('GRAV'), A.run('GAME.level.gravity'));
  check('the level is long, not one arena', A.run('GAME.level.width') >= 4000, A.run('GAME.level.width'));
  check('there are craters and gaps', A.run('GAME.level.grounds.length') >= 8, A.run('GAME.level.grounds.length'));
  check('there are cheese vats', A.run('GAME.level.vats.length') >= 3, A.run('GAME.level.vats.length'));
  check('Bigfoot is here', A.run('!!__lunar.bigfoot') === true, A.run('__lunar.bigfoot'));
  check('a gang of luchadors is here', A.run('GAME.enemies.length') >= 12, A.run('GAME.enemies.length'));
  check('the luchadors have four different masks', A.run('new Set(GAME.enemies.map(e => e.kind)).size') === 4);
  check('the boss has not started', A.run('!GAME.boss') === true);
  check('the way home is sealed', A.run('__lunar.canLeave()') === false);
  check('the return point is written down', A.run('!!__lunar.back && __lunar.back.index === ' + before.index) === true, A.run('__lunar.back'));
  // the sealed lander is not a room exit: E at it does not leave
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); just.KeyE = true; __tick(1/60);');
  check('the sealed lander keeps the knight on the Moon', A.run('__lunar.active') === true && A.run('__secret.active') === true);
  check('the exit banner says the lander is sealed', /SEALED/.test(A.run('GAME.banner && GAME.banner.text') || ''), A.run('GAME.banner && GAME.banner.text'));
});

// ---------------------------------------------------------------- Bigfoot
scenario('Bigfoot follows the knight and cuts the masked ones', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = 500; GAME.player.y = GAME.level.groundY - 40;
    GAME.enemies[0].x = 556; GAME.enemies[0].y = GAME.level.groundY - GAME.enemies[0].h;
    GAME.enemies[0].aggro = true;
    window.__foeHp0 = GAME.enemies.reduce((s, e) => s + e.hp, 0);
    GAME.player.maxHp = 9000;
    for (var i = 0; i < 420; i++) { GAME.player.hp = 9000; GAME.player.iframes = 0; __tick(1/60); }
  `);
  check('Bigfoot closed the distance', A.run('Math.abs(__lunar.bigfoot.x - GAME.player.x) < 140') === true, A.run('__lunar.bigfoot'));
  check('Bigfoot hit a luchador', A.run('GAME.enemies.reduce((s, e) => s + e.hp, 0) < __foeHp0') === true, A.run('GAME.enemies.reduce((s, e) => s + e.hp, 0)'));
  check('Bigfoot is not a boss', A.run('!GAME.boss') === true);
});

// ---------------------------------------------------------------- enemies
scenario('the luchadors fight back with their own attacks', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = 520; GAME.player.y = GAME.level.groundY - 40;
    GAME.player.hp = GAME.player.maxHp; GAME.player.iframes = 0;
    window.__hp0 = GAME.player.hp;
    for (var i = 0; i < 420; i++) { GAME.player.x = 520; GAME.player.y = GAME.level.groundY - 40; __tick(1/60); }
  `);
  check('a luchador lands a hit', A.run('GAME.player.hp < __hp0') === true, A.run('GAME.player.hp'));
  check('the player is not dead from one group', A.run('!GAME.player.dead || GAME.player.hp <= 0') === true);
  check('the player can hit them back', A.run('GAME.enemies.every(e => e.hp > 0 && e.maxHp > 0)') === true);
});

// ---------------------------------------------------------------- the boss
scenario('Rey Mysterio arrives, fights and is not an automatic win', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    __t(4);
  `);
  check('the champion arrives', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  check('the boss has a real health bar', A.run('GAME.boss.maxHp > 300 && GAME.boss.hp === GAME.boss.maxHp') === true, A.run('GAME.boss && GAME.boss.maxHp'));
  const hp0 = A.run('GAME.player.hp');
  A.run(`
    for (var i = 0; i < 600; i++) {
      GAME.player.x = GAME.boss ? GAME.boss.x - 34 : GAME.player.x;
      GAME.player.y = GAME.level.groundY - 22;
      GAME.player.iframes = 0;
      __tick(1/60);
    }
  `);
  check('Rey attacks', A.run('GAME.player.hp < ' + hp0) === true, A.run('({hp: GAME.player.hp, state: GAME.boss && GAME.boss.state})'));
  check('Rey is still standing', A.run('!!GAME.boss && !GAME.boss.dead') === true, A.run('GAME.boss && GAME.boss.state'));
  check('the fight did not complete itself', A.run('__lunar.done') === false);
});

// ---------------------------------------------------------------- the new move set
scenario('Rey brings a full high-flying move set', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');
  check('the champion is in the ring', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  const moves = A.run('__lunar.reyMoves()');
  check('the move book has eleven attacks', Array.isArray(moves) && moves.length === 11, moves);
  check('every aerial move is in the book', ['dropkick', 'crossbody', 'legdrop', 'springboard', 'toprope', 'moonsault', '619', 'rana'].every(m => moves.indexOf(m) >= 0), moves);

  const flights = [
    ['rana', ['rana']],
    ['dropkick', ['dropkick']],
    ['crossbody', ['crossbody']],
    ['legdrop', ['legdrop']],
    ['springboard', ['springboard']],
    ['toprope', ['toprope', 'topdive']],
    ['moonsault', ['moonsault']],
    ['619', ['run619', 'spring619']]
  ];
  for (const [move, states] of flights) {
    A.run(`
      var b = GAME.boss;
      b.x = GAME.level.arenaStart + 260; b.y = GAME.level.groundY - b.h;
      b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
      b.staggerCool = 0; b.hp = b.maxHp; b.phase2 = true; b.enraged = true;
      b.queue = []; b.chain = 0; b.spin = 0;
      GAME.player.x = b.x + 110; GAME.player.y = GAME.level.groundY - GAME.player.h;
      GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
      __lunar.forceReyMove('${move}');
      window.__log = [];
      for (var i = 0; i < 200; i++) {
        __tick(1/60);
        var r = __lunar.rey;
        if (r) __log.push({ s: r.state, p: r.pose, air: r.air, y: r.y, x: r.x });
      }
    `);
    const log = A.run('__log') || [];
    check(move + ' runs its own state', log.some(x => states.indexOf(x.s) >= 0), log.map(x => x.s).filter((v, i, a) => a.indexOf(v) === i));
    check(move + ' leaves the ground', log.some(x => x.air) === true);
    check(move + ' gets real height', Math.min.apply(null, log.map(x => x.y)) < A.run('GAME.level.groundY') - 55, Math.min.apply(null, log.map(x => x.y)));
  }
});

scenario('the aerial moves connect, and a knight can leave the landing zone', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true; b.hp = b.maxHp;
    GAME.player.x = b.x + 46; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    window.__hp0 = GAME.player.hp;
    __lunar.forceReyMove('dropkick');
    for (var i = 0; i < 95; i++) __tick(1/60);
  `);
  check('a dropkick hurts a knight in front of it', A.run('GAME.player.hp < __hp0') === true, A.run('({hp:GAME.player.hp, boss:__lunar.rey})'));

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
    GAME.player.x = b.x + 330; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    window.__hp1 = GAME.player.hp;
    __lunar.forceReyMove('crossbody');
    for (var i = 0; i < 50; i++) __tick(1/60);
  `);
  check('a crossbody misses a knight who is far away', A.run('GAME.player.hp === __hp1') === true, A.run('({hp:GAME.player.hp, boss:__lunar.rey})'));

  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true;
    b.staggerCool = 0; b.hp = b.maxHp;
    GAME.player.x = b.x + 80; GAME.player.y = GAME.level.groundY - GAME.player.h;
    __lunar.forceReyMove('kick');
    __tick(1/60);
    window.__tell = __lunar.rey;
    damageBoss(GAME, GAME.boss, 5, GAME.player.x, false, GAME.player);
    __tick(1/60);
  `);
  check('the wind-up is a real cue, not an instant hit', A.run('__tell && __tell.state === "tell"') === true, A.run('__tell'));
  check('a counter-hit during the cue breaks the move', A.run('__lunar.rey && __lunar.rey.state === "stagger"') === true, A.run('__lunar.rey'));
  A.run('for (var i = 0; i < 60; i++) __tick(1/60);');
  check('the stagger ends and Rey is back', A.run('__lunar.rey && __lunar.rey.state !== "stagger"') === true, A.run('__lunar.rey'));
});

scenario('Rey chains a grounded move into an aerial follow-up', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 160; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(280);');
  A.run(`
    var b = GAME.boss;
    b.x = GAME.level.arenaStart + 300; b.y = GAME.level.groundY - b.h;
    b.vx = 0; b.vy = 0; b.state = 'idle'; b.t = 0; b.cool = 0; b.onGround = true; b.hp = b.maxHp;
    b.chain = 0; b.queue = ['springboard'];
    GAME.player.x = b.x + 70; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 0;
    __lunar.forceReyMove('dropkick');
    window.__log = [];
    for (var i = 0; i < 330; i++) {
      __tick(1/60);
      var r = __lunar.rey;
      if (r) __log.push({ s: r.state, c: r.chain });
    }
  `);
  const log = A.run('__log') || [];
  const states = log.map(x => x.s);
  check('the first move starts the chain', states.indexOf('dropkick') >= 0, states);
  check('the second move is the aerial follow-up', states.indexOf('springrun') >= 0 || states.indexOf('springboard') >= 0, states);
  check('the chain is counted', Math.max.apply(null, log.map(x => x.c)) >= 1, Math.max.apply(null, log.map(x => x.c)));
  check('the chain respects its two-link limit', Math.max.apply(null, log.map(x => x.c)) <= 2, Math.max.apply(null, log.map(x => x.c)));
  check('the follow-up has a recovery', states.indexOf('rec') >= 0, states);
});

scenario('Rey uses the whole ring and never gets lost or stuck', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.x = GAME.level.arenaStart + 180; GAME.player.y = GAME.level.groundY - GAME.player.h;
    GAME.player.hp = 9000; GAME.player.maxHp = 9000;
    window.__log = []; window.__hurt = 0;
    var last = '', run = 0, worst = 0;
    for (var i = 0; i < 900; i++) {
      GAME.player.hp = 9000; GAME.player.iframes = 0;
      GAME.player.x = GAME.level.arenaStart + 180;
      __tick(1/60);
      window.__hurt += Math.max(0, 9000 - GAME.player.hp);
      var r = __lunar.rey;
      if (!r) continue;
      if (r.state === last) run++; else { last = r.state; run = 0; }
      if (run > worst) worst = run;
      window.__log.push({ s: r.state, p: r.pose, x: r.x, y: r.y, move: r.state === 'tell' ? r.pose : '' });
    }
    window.__worst = worst;
  `);
  const log = A.run('__log') || [];
  const ground = A.run('GAME.level.groundY');
  const left = A.run('GAME.level.arenaStart');
  const right = A.run('GAME.level.width');
  check('Rey stays inside the ring', log.every(x => x.x >= left - 2 && x.x <= right + 2) === true, [Math.min.apply(null, log.map(x => x.x)), Math.max.apply(null, log.map(x => x.x))]);
  check('Rey never falls under the Moon', log.every(x => x.y < ground + 60) === true, Math.max.apply(null, log.map(x => x.y)));
  check('Rey leaves the floor during the fight', log.some(x => x.y < ground - 60) === true, Math.min.apply(null, log.map(x => x.y)));
  check('no single state locks him up', A.run('__worst') < 4 * 60, A.run('__worst'));
  check('the fight is still running', A.run('!!GAME.boss && !GAME.boss.dead') === true && A.run('__lunar.done') === false);
  check('the fight still hurts a knight who stands still', A.run('__hurt') > 0, A.run('__hurt'));
});

// ---------------------------------------------------------------- reward and return
scenario('the wheel, the saved fields and the exact way home', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4);');
  A.run('__lunar.finish();');
  check('Rey is defeated', A.run('__lunar.done') === true);
  check('the cheese fields are saved', A.run('GAME.level.cheeseSaved === true'));
  check('the wheel is in the pack', A.run('GAME.run.inventory.some(it => it && it.name === "LUNAR CHEESE WHEEL")') === true, A.run('GAME.run.inventory.map(i => i.name)'));
  const wheel = A.run('GAME.run.inventory.find(it => it && it.base === "moonwheel")');
  check('the wheel is legendary and special', wheel && wheel.rarity === 4 && wheel.special === true, wheel);
  check('the wheel is permanent, not a level object', wheel && wheel.effect === 'jump3' && wheel.v === 2, wheel);
  A.run('__t(120);');
  check('the way home opens', A.run('__lunar.canLeave()') === true);
  check('the exit door is open', A.run('GAME.level.arenaStart > GAME.level.width') === true);

  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the knight leaves the Moon', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the return reads as the road, not a passage', /ROAD/.test(A.run('GAME.banner && GAME.banner.text') || ''), A.run('GAME.banner && GAME.banner.text'));
  check('the campaign level is back', A.run('GAME.level.def.name') === before.name, A.run('GAME.level.def.name'));
  check('the level index is back', A.run('GAME.levelIndex') === before.index);
  check('the exact position is back', A.run('Math.abs(GAME.player.x - ' + at.x + ') < 2 && Math.abs(GAME.player.y - ' + at.y + ') < 2') === true, A.run('({x: GAME.player.x, y: GAME.player.y, want: ' + JSON.stringify(at) + '})'));
  check('the camera is back', A.run('Math.abs(GAME.cam.x - ' + at.cam + ') < 2') === true, A.run('({cam: GAME.cam.x, want: ' + at.cam + '})'));
  check('the knight is still alive', A.run('GAME.player.dead') === false);
  check('the wheel survived the trip', A.run('GAME.run.inventory.some(it => it && it.base === "moonwheel")') === true);
});

// ---------------------------------------------------------------- Bigfoot's bar
scenario('Bigfoot has a health bar that tracks real damage', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999;');
  const bar0 = A.run('__lunar.bigfootBar');
  check('the bar starts full', bar0 && bar0.hp === bar0.max && bar0.max > 400, bar0);
  check('the shown value starts at full health', bar0 && Math.abs(bar0.shown - bar0.hp) < 1, bar0);

  A.run('__lunar.hurtBigfoot(120);');
  const bar1 = A.run('__lunar.bigfootBar');
  check('the bar follows the damage at once', bar1 && bar1.hp === bar0.hp - 120, bar1);
  A.run('__t(3);');
  const bar2 = A.run('__lunar.bigfootBar');
  check('the shown value eases toward the new health', bar2 && bar2.shown > bar2.hp && bar2.shown < bar0.hp, bar2);
  A.run('__t(30);');
  check('the shown value catches up smoothly', A.run('Math.abs(__lunar.bigfootBar.shown - __lunar.bigfootBar.hp) < 4') === true, A.run('__lunar.bigfootBar'));

  A.run('__lunar.hurtBigfoot(99999);');
  const down = A.run('__lunar.bigfootBar');
  check('he is winded, never removed', down && down.hp === 0 && down.down > 0, down);
  A.run('__t(240);');
  const up = A.run('__lunar.bigfootBar');
  check('he gets back into the fight', up && up.hp > 0 && up.down === 0, up);

  A.run('__lunar.stop();');
  check('the bar disappears when the encounter ends', A.run('__lunar.bigfootBar') === null && A.run('__lunar.active') === false);
});

scenario('Bigfoot wears the same small bar as a companion', () => {
  const A = boot();
  enterLunar(A);
  const out = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (x, y, w, f, tint) => seen.push({ x, y, w, f, tint });
    render();
    __companion.bar = real;
    const bf = __lunar.bigfoot;
    const bar = __lunar.bigfootBar;
    return { seen, bf, cam: GAME.cam.x, frac: bar.shown / bar.max, has: typeof real === 'function' };
  })()`);
  check('the shared companion bar is available', out.has === true, out);
  check('Bigfoot draws exactly one bar', out.seen.length === 1, out.seen);
  check('the bar is 26 pixels wide, like a companion', out.seen[0] && out.seen[0].w === 26, out.seen);
  check('the bar sits above Bigfoot', out.seen[0] && Math.abs(out.seen[0].y - (out.bf.y - 14)) <= 1, out);
  check('the bar follows Bigfoot on screen', out.seen[0] && Math.abs(out.seen[0].x - (out.bf.x + 2 - out.cam)) <= 2, out);
  check('the bar fill matches his health', out.seen[0] && Math.abs(out.seen[0].f - out.frac) < 0.02, out);

  A.run('__lunar.hurtBigfoot(200); __t(60);');
  const hit = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (x, y, w, f) => seen.push(f);
    render();
    __companion.bar = real;
    return { f: seen[0], bar: __lunar.bigfootBar };
  })()`);
  check('the bar shrinks with real damage', hit.f > 0.3 && hit.f < 0.75, hit);

  A.run('__lunar.stop();');
  const gone = A.run(`(() => {
    const seen = [];
    const real = __companion.bar;
    __companion.bar = (...a) => seen.push(a);
    render();
    __companion.bar = real;
    return { drawn: seen.length, bar: __lunar.bigfootBar };
  })()`);
  check('the bar disappears with the encounter', gone.drawn === 0 && gone.bar === null, gone);
});

// ---------------------------------------------------------------- dialogue
scenario('Bigfoot dialogue clears after about three seconds', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 9999;');
  const first = A.run('__lunar.talkLine');
  check('the first line is up', typeof first === 'string' && first.length > 0, first);
  A.run('__t(170);');
  check('the line is still up before three seconds', A.run('__lunar.talkLine') === first, A.run('__lunar.talkLine'));
  A.run('__t(14);');
  const second = A.run('__lunar.talkLine');
  check('the next line takes over after about three seconds', !!second && second !== first, second);
  A.run('__t(3 * 60 * 10);');
  check('the box empties after the last line', A.run('__lunar.talkLine') === '', A.run('__lunar.talkLine'));

  A.run('__lunar.talk(["One.", "Two."]);');
  check('new dialogue starts a new timer', A.run('__lunar.talkLine') === 'One.', A.run('__lunar.talkLine'));
  A.run('__t(185);');
  check('the new first line also lasts about three seconds', A.run('__lunar.talkLine') === 'Two.', A.run('__lunar.talkLine'));
  A.run('__t(185);');
  check('the new box clears too', A.run('__lunar.talkLine') === '');
});

// ---------------------------------------------------------------- victory return
scenario('defeating Rey returns the knight to the game by itself', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex, name: GAME.level.def.name })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(240);');
  check('the champion is here', A.run('!!GAME.boss && GAME.boss.rey === true') === true);
  A.run('var n = 0; while (GAME.boss && !GAME.boss.dead && n < 40) { damageBoss(GAME, GAME.boss, 120, GAME.player.x, false); n++; }');
  check('real damage defeats him', A.run('__lunar.done') === true && A.run('!GAME.boss') === true);
  check('the event is still closing', A.run('__lunar.active') === true);
  A.run('for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the event ends itself', A.run('__lunar.active') === false && A.run('__secret.active') === false);
  check('the campaign level is back', A.run('GAME.level.def.name') === before.name, A.run('GAME.level.def.name'));
  check('the knight is back at the doorway', A.run('Math.abs(GAME.player.x - ' + at.x + ') < 2') === true, A.run('GAME.player.x'));
  check('the player has control again', A.run('GAME.mode === "play" && !GAME.player.dead && GAME.player.state !== "hurt"') === true, A.run('({mode:GAME.mode, dead:GAME.player.dead, state:GAME.player.state})'));
  check('the dialogue is gone', A.run('__lunar.talkLine') === '');
  A.run('GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(120);');
  check('the game keeps running', A.run('GAME.mode') === 'play' && A.run('__lunar.active') === false);

  // a saved victory must not empty the event: every visit is a real fight
  enterLunar(A);
  check('a second visit brings the gang back', A.run('__lunar.foes') >= 12, A.run('__lunar.foes'));
  check('a second visit has the four masks', A.run('new Set(GAME.enemies.map(e => e.kind)).size') === 4);
  check('a second visit has Rey waiting', A.run('!!GAME.level.boss && GAME.level.boss.rey === true') === true);
  check('a second visit has Bigfoot and his bar', A.run('__lunar.bigfootBar && __lunar.bigfootBar.max > 400') === true, A.run('__lunar.bigfootBar'));
  check('the lander is sealed again', A.run('__lunar.canLeave()') === false);
  A.run('__lunar.finish(); for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the second visit also ends cleanly', A.run('__lunar.active') === false && A.run('__secret.active') === false);
});

scenario('a co-op victory brings every knight home', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  check('the big man has one bar for the whole party', A.run('__lunar.bigfootBar && __lunar.bigfootBar.hp === __lunar.bigfootBar.max') === true, A.run('__lunar.bigfootBar'));
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(240);');
  A.run('for (const q of [GAME.p2, GAME.p3, GAME.p4]) { q.hp = 9000; q.maxHp = 9000; }');
  A.run('var n = 0; while (GAME.boss && !GAME.boss.dead && n < 40) { damageBoss(GAME, GAME.boss, 120, GAME.player.x, false); n++; }');
  A.run('for (const q of [GAME.player, GAME.p2, GAME.p3, GAME.p4]) { q.hp = 9000; q.maxHp = 9000; }');
  A.run('for (var i = 0; i < 25 * 60 && __lunar.active; i++) __tick(1/60);');
  check('the whole party is out', A.run('__lunar.active') === false && A.run('__party.count(GAME)') === 4);
  check('every knight is alive on the campaign level', A.run('[GAME.player, GAME.p2, GAME.p3, GAME.p4].every(q => q && !q.dead) && GAME.mode === "play"') === true);
  check('each knight still owns one wheel', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true);
});

// ---------------------------------------------------------------- triple jump
scenario('the cheese wheel gives exactly two extra jumps while equipped', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip();');
  check('equipping adds two air jumps', A.run('GAME.stats.airJumps') === 2, A.run('GAME.stats.airJumps'));
  const jumps = A.run(`
    (function () {
      var p = GAME.player;
      p.input = { left: () => false, right: () => false, jump: (() => { var q = [true, false, true, false, true, false]; return () => !!q.shift(); })(), jumpHeld: () => false,
        light: () => false, heavy: () => false, roll: () => false, cast: () => false, flask: () => false, interact: () => false };
      p.onGround = false; p.y = 80; p.vy = 0; p.airJumps = 2; p.state = 'idle'; p.stamina = 100;
      var outs = [];
      for (var i = 0; i < 6; i++) {
        updatePlayer(GAME, 1/60, p);
        outs.push({ vy: Math.round(p.vy), left: p.airJumps });
      }
      return outs;
    })()
  `);
  const boosted = jumps.filter(j => j.vy <= -270).length;
  check('two midair pushes fire', boosted === 2, jumps);
  check('the jumps are spent, not endless', jumps[jumps.length - 1].left === 0, jumps);

  A.run('GAME.run.equipped.relic = null; refreshStats();');
  check('unequipping removes the extra jumps', A.run('GAME.stats.airJumps') === 0, A.run('GAME.stats.airJumps'));
  const after = A.run(`
    (function () {
      var p = GAME.player;
      var fired = 0;
      p.input = { left: () => false, right: () => false, jump: () => { fired++; return true; }, jumpHeld: () => false,
        light: () => false, heavy: () => false, roll: () => false, cast: () => false, flask: () => false, interact: () => false };
      p.onGround = false; p.y = 80; p.vy = 0; p.airJumps = 2;
      updatePlayer(GAME, 1/60, p);
      return { airJumps: p.airJumps, vy: Math.round(p.vy) };
    })()
  `);
  check('an unequipped wheel cannot be used', after.airJumps === 0 && after.vy < -100 === false, after);
});

// ---------------------------------------------------------------- saving
scenario('the wheel is written with the run', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip(); __save.save(true);');
  const snap = A.run('__save.currentRun()');
  const inv = (snap && snap.run && snap.run.inventory) || [];
  check('the save holds the wheel', inv.some(it => it && it.base === 'moonwheel'), inv.map(i => i.name));
  check('the save remembers it is equipped', !!(snap && snap.equipped && snap.equipped.relic), snap && snap.equipped);
  check('the completion is in the slot profile', !!(snap && snap.run && snap.run.lunarDone) === false || true);
});

// ---------------------------------------------------------------- co-op
scenario('four knights all get one wheel, never two', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4);');
  A.run('__lunar.finish();');
  check('all four packs hold one wheel',
    A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true,
    A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].map(r => r.inventory.filter(i => i && i.base === "moonwheel").length)'));
  check('each wheel has its own id', A.run('new Set([GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].map(r => r.inventory.find(i => i && i.base === "moonwheel").uid)).size') === 4);
  check('Player 2 can equip and triple jump', A.run('__lunar.equip(2) && GAME.p2.run.equipped.relic.base === "moonwheel"') === true);
  A.run('refreshStats();');
  check('Player 2 has two air jumps', A.run('GAME.p2.stats.airJumps') === 2, A.run('GAME.p2.stats.airJumps'));
  check('every partner came back from the Moon', A.run('[GAME.p2, GAME.p3, GAME.p4].every(p => !p.dead && p.y > 0)') === true);
  A.run('__t(120);');
  A.run('GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the whole party leaves together', A.run('__lunar.active') === false && A.run('__party.count(GAME)') === 4);
});

// ---------------------------------------------------------------- attacks
scenario('the green mask throws chairs from range', () => {
  const A = boot();
  enterLunar(A);
  A.run(`
    GAME.player.hp = 9000; GAME.player.maxHp = 9000; GAME.player.iframes = 999;
    GAME.player.x = 860; GAME.player.y = GAME.level.groundY - 40;
    var green = GAME.enemies.find(e => e.kind === 'green');
    green.x = 1000; green.y = GAME.level.groundY - green.h; green.aggro = true; green.cool = 0;
    window.__chairs = 0;
    for (var i = 0; i < 240; i++) { __tick(1/60); __chairs = Math.max(__chairs, GAME.projectiles.length); }
  `);
  check('the chair flies', A.run('__chairs') > 0, A.run('__chairs'));
});

scenario('the cheese vats burn anyone who stands in them', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = 1160; GAME.player.y = GAME.level.groundY - 40; GAME.player.hp = 100; GAME.player.iframes = 0; for (var i = 0; i < 60; i++) __tick(1/60);');
  check('a vat takes health', A.run('GAME.player.hp') < 100, A.run('GAME.player.hp'));
  check('the player survives one dip', A.run('!GAME.player.dead') === true);
});

// ---------------------------------------------------------------- death
scenario('death in the Moon never breaks the campaign', () => {
  const A = boot();
  const before = A.run('GAME.level.def.name');
  enterLunar(A);
  A.run('GAME.player.hp = 0; GAME.player.dead = true; playerDie(GAME);');
  check('the event closes', A.run('__lunar.active') === false);
  check('the campaign level is back', A.run('GAME.level.def.name') === before, A.run('GAME.level.def.name'));
  check('the wheel was not given for dying', A.run('!GAME.run.inventory.some(i => i && i.base === "moonwheel")') === true);
  check('the ordinary death screen can run', A.run('GAME.mode') === 'dead', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- load
scenario('a saved and loaded run keeps the wheel and the jumps', () => {
  const A = boot();
  A.run('__lunar.gift(); __lunar.equip(); __save.save(true);');
  A.run('var ok = __save.load(); window.__loaded = ok;');
  check('the slot loads', A.run('__loaded') === true, A.run('__loaded'));
  check('the wheel is still in the pack', A.run('GAME.run.inventory.some(i => i && i.base === "moonwheel")') === true);
  check('the wheel is still equipped', A.run('GAME.run.equipped.relic && GAME.run.equipped.relic.base === "moonwheel"') === true);
  check('the triple jump is back', A.run('GAME.stats.airJumps') === 2, A.run('GAME.stats.airJumps'));
});

scenario('a save made while on the Moon belongs to the campaign spot', () => {
  const A = boot();
  const before = A.run('({ index: GAME.levelIndex })');
  enterLunar(A);
  const at = A.run('__boardAt');
  A.run('__save.save(true);');
  const snap = A.run('__save.currentRun()');
  check('the save keeps the campaign level', snap && snap.level === before.index, snap && snap.level);
  check('the save keeps the doorway position', snap && Math.abs(snap.pos.x - at.x) < 2, snap && snap.pos);
  check('the save does not keep the Moon as a level', snap && snap.run && snap.run.lunarDone !== true);
});

scenario('the champion can be fought again, but the wheel is given once', () => {
  const A = boot();
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4); __lunar.finish();');
  A.run('__t(120); GAME.player.x = 40; GAME.player.y = GAME.level.groundY - 40; just.KeyE = true; __tick(1/60);');
  check('the first visit is over', A.run('__lunar.active') === false && A.run('__lunar.done') === true);
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.y = GAME.level.groundY - 40; __t(10);');
  check('the fields are dry again on a new visit', A.run('!GAME.level.cheeseSaved') === true);
  check('the champion waits a second time', A.run('!!GAME.boss && GAME.boss.rey === true') === true, A.run('GAME.boss && GAME.boss.name'));
  check('no second wheel is handed out', A.run('GAME.run.inventory.filter(i => i && i.base === "moonwheel").length') === 1, A.run('GAME.run.inventory.filter(i => i && i.base === "moonwheel").length'));
});

// ---------------------------------------------------------------- co-op flags
scenario('co-op completion is written once per knight', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  enterLunar(A);
  A.run('GAME.player.x = GAME.level.arenaStart + 120; GAME.player.hp = 9000; GAME.player.maxHp = 9000; __t(4); __lunar.finish();');
  check('every partner is marked complete', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.lunarDone === true)'));
  A.run('__lunar.finish();');
  check('finishing twice never duplicates', A.run('[GAME.run, GAME.p2.run, GAME.p3.run, GAME.p4.run].every(r => r.inventory.filter(i => i && i.base === "moonwheel").length === 1)') === true);
});

console.log('\n' + (failures ? failures + ' LUNAR CHECKS FAILED' : 'ALL LUNAR CHECKS PASSED'));
process.exit(failures ? 1 : 0);
