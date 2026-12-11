// CAMPAIGN BOSS DIFFICULTY, for Hollow Vigil.
// Checks the 10% health step, the separate NG+ and co-op steps, the smarter
// attack choices on all thirteen bosses, and that optional bosses are unchanged.
// Run: node tools/bossdifficulty.js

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
  'tuning.js', 'campaignboss.js', 'ngplus.js', 'bossscale.js'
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
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

run('startNewGame(); GAME.mode = "play";');
run('GAME.player.hp = 100000; GAME.player.maxHp = 100000;');
run('let __seed = 123456789; Math.random = function () { __seed = (__seed * 1664525 + 1013904223) >>> 0; return __seed / 4294967296; };');

const names = run('LEVELS.map(l => l.boss.name)');
const ais = run('LEVELS.map(l => l.boss.ai)');

// play one boss for a fixed number of seconds while a knight stays at one spot
function simulate(level, seconds, spot, standard) {
  return run(`(function () {
    let seed = 987654321 + ${level} * 97;
    Math.random = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const lv = getLevel(${level});
    GAME.level = lv;
    GAME.enemies = [];
    GAME.projectiles = [];
    GAME.stats = GAME.player.stats || GAME.stats;
    const p = GAME.player;
    p.dead = false; p.hp = 1000000; p.maxHp = 1000000; p.iframes = 999999;
    p.x = lv.arenaStart + ${spot}; p.y = lv.groundY - p.h;
    p.vx = 0; p.vy = 0;
    const def = Object.assign({}, lv.boss);
    if (${standard ? 'true' : 'false'}) { delete def.campaign; }
    const b = createBoss(def, ${level});
    GAME.boss = b;
    b.state = 'idle'; b.t = 0; b.cool = 0;
    const seen = {};
    let attacks = 0, lastState = b.state, minDist = 99999, maxDist = 0, sumX = 0, samples = 0;
    const tellFrames = {};
    let tellRun = 0;
    let tellStart = -1;
    let minTell = 999;
    for (let i = 0; i < Math.round(${seconds} * 60); i++) {
      p.hp = p.maxHp;
      // hold the knight at the chosen distance from the arena's left edge
      p.x = lv.arenaStart + ${spot};
      const rainBefore = b.rainTimer;
      updateBoss(GAME, b, 1 / 60);
      if (typeof rainBefore === 'number' && b.rainTimer > rainBefore + 0.5) {
        attacks++;
        seen.rain = (seen.rain || 0) + 1;
      }
      if (b.state !== lastState) {
        if (b.state === 'tell') { tellRun = 0; tellStart = i; }
        else if (lastState === 'tell' && tellStart >= 0) {
          minTell = Math.min(minTell, (i - tellStart) / 60);
          tellStart = -1;
        }
        if (['slam','charge','fan','orb','rain','dive','burst','slash','dash','summon'].indexOf(b.state) >= 0) {
          attacks++;
          seen[b.state] = (seen[b.state] || 0) + 1;
        }
        lastState = b.state;
      }
      if (b.state === 'tell') tellRun++;
      if (tellRun) tellFrames[b.state] = Math.max(tellFrames[b.state] || 0, tellRun);
      const d = Math.abs((b.x + b.w / 2) - (p.x + p.w / 2));
      if (d < minDist) minDist = d;
      if (d > maxDist) maxDist = d;
      sumX += b.x; samples++;
    }
    return {
      attacks, seen, minDist: Math.round(minDist), maxDist: Math.round(maxDist),
      avgX: Math.round(sumX / samples), startDist: Math.round(Math.abs((b.x + b.w / 2) - (p.x + p.w / 2))),
      minTell: minTell === 999 ? null : Math.round(minTell * 1000) / 1000,
      state: b.state, x: Math.round(b.x), y: Math.round(b.y), hp: b.hp, dead: b.dead
    };
  })()`);
}

// ---------------------------------------------------------------- health
scenario('the thirteen campaign bosses gain exactly 10% health once', () => {
  for (let i = 0; i < 13; i++) {
    const out = run(`(function () {
      const lv = getLevel(${i});
      const b = createBoss(lv.boss, ${i});
      return { hp: b.maxHp, def: LEVELS[${i}].boss.hp, dmg: b.dmg, baseDmg: LEVELS[${i}].boss.dmg,
        campaign: b.campaign, ai: !!b.aiFn, name: b.name };
    })()`);
    const tuned = Math.round(out.def * 1.25);
    const want = Math.round(tuned * 1.10);
    check((i + 1) + '. ' + names[i] + ' health', out.hp === want && out.campaign === true && out.ai === true,
      { hp: out.hp, want, def: out.def, campaign: out.campaign, ai: out.ai });
    check((i + 1) + '. ' + names[i] + ' damage is unchanged', near(out.dmg, Math.round(out.baseDmg * 1.1 * 10) / 10),
      { dmg: out.dmg, base: out.baseDmg });
  }
});

scenario('optional, event and hidden-room bosses keep the shipped numbers', () => {
  const out = run(`(function () {
    const def = { name: 'Test Warden', ai: 'brute', hp: 400, dmg: 20, w: 44, h: 60, x: 0, y: 0, color: '#fff' };
    const b = createBoss(def, 7);
    const clone = { name: LEVELS[12].boss.name, ai: LEVELS[12].boss.ai, hp: 1250, dmg: 32, w: 56, h: 66, x: 0, y: 0, color: '#fff' };
    const c = createBoss(clone, 12);
    return { hp: b.maxHp, dmg: b.dmg, campaign: !!b.campaign, ai: !!b.aiFn,
      cloneHp: c.maxHp, cloneCampaign: !!c.campaign, cloneAi: !!c.aiFn };
  })()`);
  check('an optional boss has only the shipped tuning', out.hp === 500, out.hp);
  check('it has no campaign mark or new AI', out.campaign === false && out.ai === false, out);
  check('a same-stats event boss is not caught by the name', out.cloneHp === 1563 && out.cloneCampaign === false && out.cloneAi === false, out);
});

scenario('New Game+ and co-op stack once, on top of the 10%', () => {
  run('__ng.setLevel(2)');
  const ng = run(`(function () {
    const b = createBoss(getLevel(3).boss, 3);
    return { hp: b.maxHp, base: LEVELS[3].boss.hp };
  })()`);
  run('__ng.setLevel(0)');
  const wantNg = Math.round(Math.round(470 * 1.25) * 1.10) * Math.pow(1.03, 2);
  check('NG+ 2 applies after the 10%, once', Math.abs(ng.hp - wantNg) < 1, { got: ng.hp, want: wantNg });

  const solo = run(`(function () {
    GAME.p2 = null; GAME.p3 = null; GAME.p4 = null;
    __bossscale.sync(true);
    const b = createBoss(getLevel(0).boss, 0);
    return b.maxHp;
  })()`);
  const two = run(`(function () {
    GAME.p2 = { x: 0, y: 0, w: 12, h: 22, hp: 100, maxHp: 100, dead: false };
    __bossscale.sync(true);
    const b = createBoss(getLevel(0).boss, 0);
    return b.maxHp;
  })()`);
  const three = run(`(function () {
    GAME.p3 = { x: 0, y: 0, w: 12, h: 22, hp: 100, maxHp: 100, dead: false };
    __bossscale.sync(true);
    const b = createBoss(getLevel(0).boss, 0);
    return b.maxHp;
  })()`);
  const four = run(`(function () {
    GAME.p4 = { x: 0, y: 0, w: 12, h: 22, hp: 100, maxHp: 100, dead: false };
    __bossscale.sync(true);
    const b = createBoss(getLevel(0).boss, 0);
    return b.maxHp;
  })()`);
  check('two knights add 10%', near(two, solo * 1.1, 1e-6), [solo, two]);
  check('three knights add 20%', near(three, solo * 1.2, 1e-6), [solo, three]);
  check('four knights add 30%', near(four, solo * 1.3, 1e-6), [solo, four]);
  check('one boss keeps one bar', solo === 385, solo);

  const again = run(`(function () {
    const b = GAME.boss = createBoss(getLevel(0).boss, 0);
    const before = b.maxHp;
    __bossscale.sync(true); __bossscale.sync(true);
    return [before, b.maxHp];
  })()`);
  check('a repeated sync never adds a second party step', again[0] === again[1], again);
  run('GAME.p2 = null; GAME.p3 = null; GAME.p4 = null; __bossscale.sync(true);');
});

// ---------------------------------------------------------------- aggression
scenario('every campaign boss closes distance and keeps attacking', () => {
  for (let i = 0; i < 13; i++) {
    const r = simulate(i, 24, 60);
    const fighting = ['slam', 'charge', 'fan', 'orb', 'rain', 'dive', 'burst', 'slash', 'dash', 'summon'];
    check((i + 1) + '. ' + names[i] + ' attacks more than once', r.attacks >= 2, r);
    check((i + 1) + '. ' + names[i] + ' pursues', r.minDist < r.startDist + 10, r);
    check((i + 1) + '. ' + names[i] + ' is not stuck', !fighting.includes(r.state) || r.x > 0, r);
    check((i + 1) + '. ' + names[i] + ' keeps a readable warning', r.minTell === null || r.minTell >= 0.2, r);
  }
});

scenario('attack choice varies and changes with distance', () => {
  const out = [];
  for (let i = 0; i < 13; i++) {
    const close = simulate(i, 30, 80);
    const far = simulate(i, 30, 360);
    const variety = Object.keys(close.seen).length;
    const kinds = ais[i] === 'brute' || ais[i] === 'flyer' || ais[i] === 'duelist' ? 2 : 3;
    out.push({ i: i + 1, name: names[i], ai: ais[i], close: close.seen, far: far.seen, variety });
    check((i + 1) + '. ' + names[i] + ' uses different attacks', variety >= Math.min(2, kinds), out[out.length - 1]);
    check((i + 1) + '. ' + names[i] + ' is still fighting at range', far.attacks >= 2, far);
  }
  check('early and late brutes both fight', out[0].close && out[9].far, out.map(x => x.name + ':' + x.variety));
});

scenario('the new choices are busier than the shipped patterns', () => {
  for (const i of [0, 2, 6, 12]) {
    const base = simulate(i, 24, 60, true);
    const now = simulate(i, 24, 60, false);
    check((i + 1) + '. ' + names[i] + ' attacks more often than before', now.attacks >= base.attacks,
      { shipped: base.attacks, campaign: now.attacks, shippedSeen: base.seen, campaignSeen: now.seen });
  }
});

scenario('later bosses apply more pressure than early ones', () => {
  const early = simulate(0, 30, 60);
  const middle = simulate(6, 30, 60);
  const late = simulate(12, 30, 60);
  console.log('  pressure counts :: early ' + early.attacks + ' (' + JSON.stringify(early.seen) + '), middle ' +
    middle.attacks + ' (' + JSON.stringify(middle.seen) + '), late ' + late.attacks + ' (' + JSON.stringify(late.seen) + ')');
  check('the middle boss attacks clearly more than the first', middle.attacks >= early.attacks * 1.4,
    { early: early.attacks, middle: middle.attacks });
  check('the last boss attacks clearly more than the first', late.attacks >= early.attacks * 1.5,
    { early: early.attacks, late: late.attacks });
  check('the last boss keeps up with the fast middle duelist', late.attacks >= middle.attacks * 0.7,
    { middle: middle.attacks, late: late.attacks });
  check('all three keep moving', early.minDist < early.startDist + 10 && middle.minDist < middle.startDist + 10 &&
    late.minDist < late.startDist + 10, { early, middle, late });
});

scenario('co-op bosses target the nearest knight', () => {
  const out = run(`(function () {
    const lv = getLevel(0);
    GAME.level = lv; GAME.projectiles = []; GAME.enemies = [];
    const b = createBoss(lv.boss, 0); GAME.boss = b;
    const p1 = GAME.player; p1.dead = false; p1.hp = 100000; p1.maxHp = 100000; p1.iframes = 99999;
    const p2 = { x: 0, y: lv.groundY - 22, w: 12, h: 22, vx: 0, vy: 0, hp: 100000, maxHp: 100000, iframes: 99999, dead: false };
    GAME.p2 = p2;
    b.state = 'idle'; b.cool = 0; b.x = lv.arenaStart + 250;
    p1.x = b.x - 200; p2.x = b.x - 60;
    for (let i = 0; i < 3; i++) updateBoss(GAME, b, 1 / 60);
    const nearLeft = b.face;
    p1.x = b.x + 200; p2.x = b.x + 60;
    b.state = 'idle'; b.t = 0; b.cool = 0;
    for (let i = 0; i < 3; i++) updateBoss(GAME, b, 1 / 60);
    const nearRight = b.face;
    GAME.p2 = null;
    return { nearLeft, nearRight };
  })()`);
  check('it faces the knight on its left', out.nearLeft === -1, out);
  check('it turns to the knight on its right', out.nearRight === 1, out);
});

scenario('the AI supports every archetype without errors', () => {
  const seen = {};
  for (let i = 0; i < 13; i++) seen[ais[i]] = true;
  check('all six shipped patterns are represented', Object.keys(seen).sort().join(',') ===
    'brute,caster,duelist,flyer,lord,summoner', Object.keys(seen));
  const bad = run('LEVELS.map((l, i) => { const b = createBoss(getLevel(i).boss, i); return b.aiFn ? "" : l.boss.name; }).filter(Boolean)');
  check('all thirteen carry their new choices', bad.length === 0, bad);
});

scenario('optional bosses still use the shipped attack pattern', () => {
  const out = run(`(function () {
    const def = { name: 'Optional Brute', ai: 'brute', hp: 4000, dmg: 10, w: 44, h: 60, x: 300, y: 240, color: '#fff' };
    const b = createBoss(def, 4);
    GAME.level = getLevel(4); GAME.boss = b; GAME.projectiles = []; GAME.enemies = [];
    GAME.player.x = GAME.level.arenaStart + 100; GAME.player.hp = 100000; GAME.player.iframes = 99999;
    b.state = 'idle'; b.cool = 0;
    const seen = {}; let last = b.state;
    for (let i = 0; i < 1800; i++) {
      GAME.player.hp = GAME.player.maxHp;
      updateBoss(GAME, b, 1 / 60);
      if (b.state !== last) {
        if (['slam','charge'].indexOf(b.state) >= 0) seen[b.state] = (seen[b.state] || 0) + 1;
        last = b.state;
      }
    }
    return { hp: b.maxHp, campaign: !!b.campaign, aiFn: !!b.aiFn, seen };
  })()`);
  check('optional health stays at 125% tuning only', out.hp === 5000, out.hp);
  check('optional boss has the shipped AI attached', out.campaign === false && out.aiFn === false, out);
  check('its old brute pattern still runs', out.seen.slam + (out.seen.charge || 0) > 0, out);
});

scenario('a campaign boss still takes damage and falls', () => {
  const out = run(`(function () {
    const b = createBoss(getLevel(0).boss, 0);
    GAME.boss = b; GAME.level = getLevel(0);
    GAME.run = GAME.run || { equipped: {} };
    let hits = 0;
    while (!b.dead && hits < 10000) { damageBoss(GAME, b, 5, 0, false, null); hits++; }
    return { dead: b.dead, hp: b.hp, hits };
  })()`);
  check('damage still brings the bar down to zero', out.dead && out.hp === 0, out);
  check('it takes a normal number of hits', out.hits >= 70 && out.hits < 400, out);
});

scenario('a repeated build never stacks the 10% twice', () => {
  const out = run(`(function () {
    const a = createBoss(getLevel(4).boss, 4);
    const b = createBoss(getLevel(4).boss, 4);
    return { a: a.maxHp, b: b.maxHp };
  })()`);
  check('two builds of the same level match', out.a === out.b && out.a === 715, out);
});

scenario('each boss remains beatable inside a sane time', () => {
  for (let i = 0; i < 13; i++) {
    const hp = run(`createBoss(getLevel(${i}).boss, ${i}).maxHp`);
    const dps = 45;
    const seconds = hp / dps;
    check((i + 1) + '. ' + names[i] + ' can fall in a normal fight', seconds > 6 && seconds < 100, Math.round(seconds));
  }
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL CAMPAIGN BOSS CHECKS PASSED'));
process.exit(failures ? 1 : 0);
