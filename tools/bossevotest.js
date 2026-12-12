// NG+ boss evolution checks for the thirteen campaign bosses.
// Run: node tools/bossevotest.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const frames = n => Math.round(n * 60);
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
sandbox.Peer = function () { this.on = noop; this.connect = () => ({ on: noop, send: noop, close: noop, open: true }); };
vm.createContext(sandbox);

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js',
  'coop.js', 'party4.js', 'hazards.js', 'summon.js', 'ngplus.js',
  'campaignboss.js', 'bossevolution.js', 'bossscale.js'
];
for (const f of FILES) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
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
function near(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps; }

run('startNewGame(); GAME.mode = "play"; GAME.player.hp = 100000; GAME.player.maxHp = 100000;');

const names = run('LEVELS.map(l => l.boss.name)');

scenario('the table has exactly the thirteen campaign bosses', () => {
  const rows = run('__bossEvo.rows.map(r => ({ name: r.name, n: r.moves.length }))');
  check('there are thirteen rows', rows.length === 13, rows.length);
  for (let i = 0; i < 13; i++) {
    check((i + 1) + '. ' + names[i] + ' is in the table', rows[i].name === names[i], rows[i]);
    check((i + 1) + '. ' + names[i] + ' has twenty moves', rows[i].n === 20, rows[i].n);
  }
  const counts = run('__bossEvo.rows.map(r => [0,1,10,20,21].map(t => __bossEvo.movesFor(r.index,t).length))');
  check('NG+0 has original moves only', counts.every(x => x[0] === 0), counts);
  check('cycle one adds one move', counts.every(x => x[1] === 1), counts);
  check('cycle ten has ten moves', counts.every(x => x[2] === 10), counts);
  check('cycle twenty has twenty moves', counts.every(x => x[3] === 20), counts);
  check('cycle twenty-one keeps twenty moves', counts.every(x => x[4] === 20), counts);
  const unique = run(`__bossEvo.rows.map(r => {
    const names = r.moves.map(m => m.name);
    return { total: names.length, unique: new Set(names).size };
  })`);
  check('every boss has twenty distinct move names', unique.every(x => x.total === 20 && x.unique === 20), unique);
});

scenario('campaign and optional bosses are kept separate', () => {
  run('__ng.setLevel(20)');
  const out = run(`(function () {
    const main = createBoss(getLevel(0).boss, 0);
    const event = createBoss({ name: 'Optional Test', ai: 'brute', hp: 400, dmg: 20, w: 44, h: 60, x: 0, y: 0, color: '#fff' }, 7);
    const sameStats = createBoss({ name: LEVELS[12].boss.name, ai: LEVELS[12].boss.ai, hp: 1250, dmg: 32, w: 56, h: 66, x: 0, y: 0, color: '#fff' }, 12);
    return {
      mainCampaign: !!main.campaign, mainEvo: !!main.evo, mainMoves: main.ngMoves.length,
      eventEvo: !!event.evo, eventCampaign: !!event.campaign,
      cloneEvo: !!sameStats.evo, cloneCampaign: !!sameStats.campaign
    };
  })()`);
  check('a main boss gets the evolved set', out.mainCampaign && out.mainEvo && out.mainMoves === 20, out);
  check('an optional boss gets no evolution', !out.eventEvo && !out.eventCampaign, out);
  check('a same-stat event boss is not caught by its name', !out.cloneEvo && !out.cloneCampaign, out);
});

scenario('an older saved campaign boss can be upgraded in place', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const b = createBoss(getLevel(0).boss, 0);
    b.state = 'idle'; b.t = 0; b.cool = 0; b.evoCool = 0; b.evoUsed = {};
    delete b.evo; delete b.evoMoves; b.ngMoves = [];
    updateBoss(GAME, b, 1 / 60);
    return { evo: !!b.evo, moves: b.evoMoves.length, tier: b.ngTier };
  })()`);
  check('a pre-evolution boss gets the table on its next update', out.evo && out.moves === 20 && out.tier === 20, out);
});

scenario('all thirteen bosses advance from NG+0 to NG+20 and stop there', () => {
  for (let i = 0; i < 13; i++) {
    const out = run(`(function () {
      const lv = getLevel(${i});
      __ng.setLevel(0);
      const b0 = createBoss(lv.boss, ${i});
      __ng.setLevel(1);
      const b1 = createBoss(lv.boss, ${i});
      __ng.setLevel(10);
      const b10 = createBoss(lv.boss, ${i});
      __ng.setLevel(20);
      const b20 = createBoss(lv.boss, ${i});
      __ng.setLevel(21);
      const b21 = createBoss(lv.boss, ${i});
      return {
        a: [b0.ngTier, b0.ngMoves.length], b: [b1.ngTier, b1.ngMoves.length],
        c: [b10.ngTier, b10.ngMoves.length], d: [b20.ngTier, b20.ngMoves.length],
        e: [b21.ngTier, b21.ngMoves.length]
      };
    })()`);
    check((i + 1) + '. ' + names[i] + ' NG+0 is original', out.a[0] === 0 && out.a[1] === 0, out.a);
    check((i + 1) + '. ' + names[i] + ' NG+1 adds one', out.b[0] === 1 && out.b[1] === 1, out.b);
    check((i + 1) + '. ' + names[i] + ' NG+10 has ten', out.c[0] === 10 && out.c[1] === 10, out.c);
    check((i + 1) + '. ' + names[i] + ' NG+20 has twenty', out.d[0] === 20 && out.d[1] === 20, out.d);
    check((i + 1) + '. ' + names[i] + ' NG+21 keeps twenty', out.e[0] === 20 && out.e[1] === 20, out.e);
  }
  run('__ng.setLevel(0)');
});

scenario('every evolved attack runs and returns to a playable state', () => {
  const total = run(`(function () {
    __ng.setLevel(20);
    let seed = 4321;
    Math.random = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const p = GAME.player;
    p.maxHp = 100000; p.hp = 100000; p.dead = false; p.iframes = 0;
    const result = [];
    for (let level = 0; level < LEVELS.length; level++) {
      const lv = getLevel(level);
      GAME.level = lv; GAME.levelIndex = level;
      GAME.enemies = []; GAME.projectiles = []; GAME.time = 0;
      const b = createBoss(lv.boss, level);
      GAME.boss = b;
      const specs = b.evo.moves.slice();
      let ran = 0, returned = 0, effects = 0, stuck = 0, tells = 0, minTell = 99;
      const stuckSpecs = [];
      for (const spec of specs) {
        b.x = lv.arenaStart + 260; b.y = lv.groundY - b.h;
        b.vx = 0; b.vy = 0; b.hp = b.maxHp; b.dead = false;
        b.state = 'idle'; b.t = 0; b.cool = 0; b.evoCool = 0;
        b.evoUsed = {}; b.evoChain = 0; b.evoQueued = false;
        b.ngMove = null; b.ngTell = null; b.ngFx = [];
        p.x = lv.arenaStart + 220; p.y = lv.groundY - p.h; p.vx = 0; p.vy = 0;
        p.hp = p.maxHp; p.dead = false; p.iframes = 0;
        GAME.projectiles = []; GAME.enemies = [];
        const ok = __bossEvo.force(GAME, b, spec.id);
        if (!ok) { stuck++; continue; }
        if (b.ngTell) tells++;
        minTell = Math.min(minTell, b.dur || 0);
        let sawEffect = false;
        let back = false;
        const startX = b.x;
        for (let f = 0; f < 420; f++) {
          GAME.time += 1 / 60;
          updateBoss(GAME, b, 1 / 60);
          if (GAME.projectiles.length || GAME.enemies.length || b.ngFx.length || Math.abs(b.x - startX) > 1) sawEffect = true;
          if (f > 8 && b.state === 'idle') { back = true; break; }
        }
        ran++;
        if (sawEffect) effects++;
        if (back) returned++;
        if (!back) { stuck++; stuckSpecs.push(spec.id + ':' + spec.name + ':' + b.state); }
      }
      result.push({ level: level, name: b.name, ran: ran, returned: returned, effects: effects, stuck: stuck, stuckSpecs: stuckSpecs, tells: tells, minTell: minTell });
    }
    return result;
  })()`);
  for (const r of total) {
    check((r.level + 1) + '. ' + r.name + ' all twenty attacks execute', r.ran === 20, r);
    check((r.level + 1) + '. ' + r.name + ' all return to idle', r.returned === 20, r);
    check((r.level + 1) + '. ' + r.name + ' all leave a visible hit/effect', r.effects === 20, r);
    check((r.level + 1) + '. ' + r.name + ' every attack has a readable tell', r.tells === 20 && r.minTell >= 0.5, r);
  }
});

scenario('the live boss chooses new attacks and still uses original attacks', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    let seed = 918273;
    Math.random = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const lv = getLevel(9);
    GAME.level = lv; GAME.levelIndex = 9; GAME.enemies = []; GAME.projectiles = []; GAME.time = 0;
    const p = GAME.player;
    p.maxHp = 1000000; p.hp = 1000000; p.dead = false; p.iframes = 999999;
    p.x = lv.arenaStart + 320; p.y = lv.groundY - p.h; p.vx = 0; p.vy = 0;
    const b = createBoss(lv.boss, 9); GAME.boss = b;
    b.state = 'idle'; b.t = 0; b.cool = 0; b.evoCool = 0;
    const seen = {};
    for (let f = 0; f < 1500; f++) {
      GAME.time += 1 / 60;
      p.hp = p.maxHp;
      updateBoss(GAME, b, 1 / 60);
      if (b.ngMove) seen['new:' + b.ngMove.id] = 1;
      if (['slam','charge','fan','orb','rain','dive','burst','slash','dash','summon'].indexOf(b.state) >= 0) seen['old:' + b.state] = 1;
    }
    const used = Object.keys(b.evoUsed || {}).length;
    const olds = Object.keys(seen).filter(k => k.indexOf('old:') === 0).length;
    const news = Object.keys(seen).filter(k => k.indexOf('new:') === 0).length;
    return { used, olds, news, state: b.state, last: b.evoLast, moves: b.ngMoves.length };
  })()`);
  check('the boss used several evolved attacks in a live run', out.used >= 4 && out.news >= 4, out);
  check('the original moves still happen', out.olds >= 2, out);
  check('the boss is not left in an evolved state', out.state.indexOf('ng:') !== 0, out);
});

scenario('attack selection avoids the recent four moves when another option exists', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const b = createBoss(getLevel(0).boss, 0);
    b.hp = b.maxHp;
    b.evoUsed = {};
    b.evoLast = b.evoMoves.filter(m => !m.hp).slice(0, 4).map(m => m.id);
    const pick = __bossEvo.choose(GAME, b);
    const one = b.evoMoves.filter(m => m.cycle <= 1);
    b.evoMoves = one;
    b.evoLast = [one[0].id];
    const only = __bossEvo.choose(GAME, b);
    return { pick, recent: b.evoLast, only, oneId: one[0].id };
  })()`);
  check('a fresh move is chosen over the recent four', out.pick && out.recent.indexOf(out.pick) < 0, out);
  check('the only unlocked move is still allowed', out.only === out.oneId, out);
});

scenario('health thresholds unlock moves without repeating the transition', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const lv = getLevel(0);
    const b = createBoss(lv.boss, 0);
    b.state = 'idle'; b.t = 0; b.cool = 0;
    b.hp = b.maxHp * 0.80;
    updateBoss(GAME, b, 1 / 60);
    const low = __bossEvo.ready(GAME, b, '0:19');
    const mask80 = b.evoPhaseMask;
    b.hp = b.maxHp * 0.70;
    updateBoss(GAME, b, 1 / 60);
    const high = __bossEvo.ready(GAME, b, '0:19');
    const mask70 = b.evoPhaseMask;
    b.hp = b.maxHp * 0.24;
    updateBoss(GAME, b, 1 / 60);
    const final = __bossEvo.ready(GAME, b, '0:19');
    const mask24 = b.evoPhaseMask;
    const again = b.evoPhaseMask;
    updateBoss(GAME, b, 1 / 60);
    return { low, high, final, mask80, mask70, mask24, again, after: b.evoPhaseMask, enraged: b.enraged };
  })()`);
  check('a 25% move is locked at 80% health', out.low === false, out);
  check('the 75% threshold is marked once', out.mask80 === 0 && out.mask70 === 1, out);
  check('a 25% move is still locked at 70% health', out.high === false, out);
  check('the 25% threshold unlocks the move', out.final === true && out.mask24 === 7, out);
  check('the phase mask does not fire twice', out.again === 7 && out.after === 7, out);
  check('the original 50% enrage still happens', out.enraged === true, out);
});

scenario('an original attack can hand into a new attack', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const lv = getLevel(0);
    GAME.level = lv; GAME.levelIndex = 0; GAME.enemies = []; GAME.projectiles = []; GAME.time = 0;
    const p = GAME.player; p.x = lv.arenaStart + 230; p.y = lv.groundY - p.h; p.hp = p.maxHp = 100000; p.dead = false;
    const b = createBoss(lv.boss, 0); GAME.boss = b;
    b.hp = b.maxHp; b.x = lv.arenaStart + 260; b.y = lv.groundY - b.h;
    b.state = 'rec'; b.t = 1; b.dur = 0.1; b.evoChain = 0; b.evoCool = 0; b.cool = 0; b.evoUsed = {};
    b.campChain = 2; // let the base combo end, so the evolved queue is tested
    Math.random = function () { return 0; };
    updateBoss(GAME, b, 1 / 60);
    const queued = !!b.evoQueued;
    updateBoss(GAME, b, 1 / 60);
    return { queued, state: b.state, newMove: b.ngMove ? b.ngMove.id : null };
  })()`);
  check('a finished original recovery queues a new attack', out.queued === true, out);
  check('the queued new attack starts on the next frame', out.state === 'ng:tell' && !!out.newMove, out);
});

scenario('a new attack can hand into one original attack, with a capped chain', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const lv = getLevel(0);
    const b = createBoss(lv.boss, 0);
    GAME.level = lv; GAME.levelIndex = 0; GAME.enemies = []; GAME.projectiles = []; GAME.time = 0;
    const p = GAME.player;
    p.maxHp = 100000; p.hp = 100000; p.dead = false; p.iframes = 0;
    b.x = lv.arenaStart + 260; b.y = lv.groundY - b.h; b.state = 'idle'; b.cool = 0;
    b.evoCool = 0; b.evoUsed = {}; b.evoChain = 0;
    Math.random = function () { return 0; };
    const spec = b.evo.moves.find(m => m.follow);
    __bossEvo.force(GAME, b, spec.id);
    let sawTell = false, sawOriginal = false, maxChain = 0;
    const original = ['tell','slam','charge','slash','dash','fan','orb','rain','dive','burst','summon'];
    for (let f = 0; f < 600; f++) {
      GAME.time += 1 / 60;
      updateBoss(GAME, b, 1 / 60);
      if (b.state === 'ng:tell') sawTell = true;
      if (original.indexOf(b.state) >= 0) sawOriginal = true;
      maxChain = Math.max(maxChain, b.evoChain || 0);
    }
    return { sawTell, sawOriginal, maxChain, state: b.state };
  })()`);
  check('the evolved attack has a tell', out.sawTell === true, out);
  check('the follow-up enters an original attack state', out.sawOriginal === true, out);
  check('the combined chain never exceeds two links', out.maxChain <= 2, out);
});

scenario('the host cycle picks the tier, not the guest character', () => {
  run('__ng.setLevel(0); __coop.setHostWorld(10)');
  const a = run('createBoss(getLevel(0).boss, 0)');
  run('__coop.setHostWorld(20)');
  const b = run('createBoss(getLevel(0).boss, 0)');
  run('__coop.setHostWorld(0)');
  const c = run('createBoss(getLevel(0).boss, 0)');
  check('host NG+10 gives ten evolved moves', a.ngTier === 10 && a.ngMoves.length === 10, [a.ngTier, a.ngMoves.length]);
  check('host NG+20 gives twenty evolved moves', b.ngTier === 20 && b.ngMoves.length === 20, [b.ngTier, b.ngMoves.length]);
  check('host NG+0 gives original moves only', c.ngTier === 0 && c.ngMoves.length === 0, [c.ngTier, c.ngMoves.length]);
  check('the guest personal cycle did not change', run('__ng.level()') === 0);
  // A guest at NG+10 in a host at NG+0, then in a host at NG+20, keeps its
  // own relic/character cycle in both fights.
  run('__ng.setLevel(10); __coop.setHostWorld(0)');
  const guestLow = run('createBoss(getLevel(0).boss, 0)');
  run('__coop.setHostWorld(20)');
  const guestHigh = run('createBoss(getLevel(0).boss, 0)');
  check('guest NG+10 in host NG+0 gets original moves', guestLow.ngTier === 0 && guestLow.ngMoves.length === 0, [guestLow.ngTier, guestLow.ngMoves.length]);
  check('the same guest in host NG+20 gets twenty moves', guestHigh.ngTier === 20 && guestHigh.ngMoves.length === 20, [guestHigh.ngTier, guestHigh.ngMoves.length]);
  check('the guest character stays NG+10', run('__ng.level()') === 10);
  run('__ng.setLevel(0); __coop.setHostWorld(null)');
});

scenario('local co-op keeps two knights in the host world', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    __coop.startLocal();
    __ng.setWorldLevel(20);
    const b = createBoss(getLevel(0).boss, 0);
    GAME.boss = b; GAME.mode = 'play';
    const p2 = GAME.p2;
    p2.x = b.x - 70; p2.y = GAME.level.groundY - p2.h; p2.hp = p2.maxHp; p2.dead = false; p2.iframes = 0;
    GAME.player.x = GAME.level.arenaStart + 80;
    b.state = 'idle'; b.t = 0; b.cool = 0; b.evoCool = 0; b.evoUsed = {};
    const before = p2.hp;
    __bossEvo.force(GAME, b, '0:1');
    for (let f = 0; f < 180; f++) { GAME.time += 1 / 60; updateBoss(GAME, b, 1 / 60); }
    return { tier: b.ngTier, moves: b.ngMoves.length, two: !!GAME.p2, before, after: p2.hp, host: __ng.level() };
  })()`);
  check('the local second knight is present', out.two === true, out);
  check('local co-op uses the host NG+20 tier', out.tier === 20 && out.moves === 20, out);
  check('the evolved attack can hit the second knight', out.after < out.before, out);
  run('__coop.leave(); __ng.setLevel(0); __coop.setHostWorld(null);');
});

scenario('a respawn starts with clean cooldowns', () => {
  const out = run(`(function () {
    __ng.setLevel(20);
    const lv = getLevel(0);
    const first = createBoss(lv.boss, 0);
    first.state = 'idle'; first.t = 0; first.evoCool = 0;
    first.evoUsed = {}; GAME.time = 0;
    __bossEvo.force(GAME, first, '0:1');
    const used = Object.keys(first.evoUsed).length;
    const second = createBoss(lv.boss, 0);
    return { used, clean: Object.keys(second.evoUsed).length, move: second.ngMove, tier: second.ngTier };
  })()`);
  check('the first fight records its used move', out.used === 1, out);
  check('a respawn has no old cooldowns or attack state', out.clean === 0 && out.move === null && out.tier === 20, out);
});

scenario('the original NG+ scaling is still one multiplier', () => {
  const out = run(`(function () {
    __ng.setLevel(0);
    const b0 = createBoss(getLevel(0).boss, 0);
    __ng.setLevel(10);
    const b10 = createBoss(getLevel(0).boss, 0);
    return { h0: b0.maxHp, h10: b10.maxHp, want: b0.maxHp * Math.pow(1.03, 10) };
  })()`);
  check('NG+10 applies exactly one 1.03^10 factor', Math.abs(out.h10 - out.want) < 1, out);
});

if (failures) {
  console.log('\n' + failures + ' BOSS EVOLUTION CHECK(S) FAILED');
  process.exit(1);
}
console.log('\nALL BOSS EVOLUTION CHECKS PASSED');
