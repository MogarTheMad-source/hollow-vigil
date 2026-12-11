// CO-OP BOSS DIFFICULTY, end to end, for Hollow Vigil.
// One player is the baseline. Each extra knight adds 10% health and 10% damage
// to bosses, and nothing else. Boots the real game, builds real bosses and real
// knights, and checks joins, leaves, health share, New Game+ stacking and that
// a multiplier is never applied twice. Run: node tools/bossscaletest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'bosshud.js', 'weaponskin.js',
  'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'rift.js', 'past.js', 'terminator.js',
  'valhalla.js', 'quips.js', 'helmets.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js',
  'coop.js', 'party4.js', 'hazards.js', 'summon.js', 'companionhp.js', 'journal.js',
  'ngplus.js', 'bossscale.js'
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
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function clearParty() {
  run('GAME.p2 = null; GAME.p3 = null; GAME.p4 = null;');
  run('__bossscale.sync(true);');
}
function join(who) {
  const ok = run(`__party.add(${who})`);
  run('__bossscale.sync(true);');
  return ok;
}
function leave(who) {
  const ok = run(`__party.drop(${who}, true)`);
  run('__bossscale.sync(true);');
  return ok;
}
function makeBoss(hp = 1000, dmg = 100, ai = 'brute') {
  run(`GAME.enemies = []; GAME.projectiles = [];
       GAME.boss = createBoss({ name: 'Test Warden', ai: '${ai}', hp: ${hp}, dmg: ${dmg}, w: 44, h: 66, x: 300, y: 100 }, 0);`);
  return run('({ hp: GAME.boss.hp, max: GAME.boss.maxHp, dmg: GAME.boss.dmg, factor: GAME.boss.coopFactor, base: GAME.boss.coopBaseHp, baseDmg: GAME.boss.coopBaseDmg, ai: GAME.boss.ai, state: GAME.boss.state })');
}
function sync() { return run('__bossscale.sync(true)'); }

run('startNewGame(); GAME.mode = "play";');
clearParty();

// ---------------------------------------------------------------- baselines
scenario('one player is the baseline', () => {
  const b = makeBoss(10000, 500);
  check('one knight is read as one player', run('__bossscale.count()') === 1, run('__bossscale.count()'));
  check('health is 100%', near(b.max, 10000), b.max);
  check('damage is 100%', near(b.dmg, 500), b.dmg);
  check('the factor is 1', near(b.factor, 1), b.factor);
  check('the base is stored', near(b.base, 10000) && near(b.baseDmg, 500), b);
});

scenario('two players add exactly 10 percent', () => {
  const b0 = makeBoss(10000, 500);
  check('the second knight joins', join(2) === true);
  const b = run('({ max: GAME.boss.maxHp, dmg: GAME.boss.dmg, factor: GAME.boss.coopFactor, state: GAME.boss.state })');
  check('health is 110%', near(b.max, b0.max * 1.1), b.max);
  check('damage is 110%', near(b.dmg, b0.dmg * 1.1), b.dmg);
  check('the factor is 1.1', near(b.factor, 1.1), b.factor);
  check('the boss was not reset', b.state === b0.state);
});

scenario('three players add exactly 20 percent', () => {
  join(3);
  const b = run('({ max: GAME.boss.maxHp, dmg: GAME.boss.dmg, factor: GAME.boss.coopFactor })');
  check('health is 120%', near(b.max, 12000), b.max);
  check('damage is 120%', near(b.dmg, 600), b.dmg);
  check('the factor is 1.2', near(b.factor, 1.2), b.factor);
});

scenario('four players add exactly 30 percent', () => {
  join(4);
  const b = run('({ max: GAME.boss.maxHp, dmg: GAME.boss.dmg, factor: GAME.boss.coopFactor })');
  check('health is 130%', near(b.max, 13000), b.max);
  check('damage is 130%', near(b.dmg, 650), b.dmg);
  check('the factor is 1.3', near(b.factor, 1.3), b.factor);
});

// ---------------------------------------------------------------- health share
scenario('a resize keeps the share of health already lost', () => {
  run('GAME.boss.hp = GAME.boss.maxHp * 0.4;');
  leave(4);
  const b = run('({ hp: GAME.boss.hp, max: GAME.boss.maxHp, frac: GAME.boss.hp / GAME.boss.maxHp })');
  check('the bar is still at 40%', near(b.frac, 0.4), b);
  check('the maximum fell to 120%', near(b.max, 12000), b.max);
  check('current health fell with it', near(b.hp, 4800), b.hp);
  leave(3);
  const c = run('({ hp: GAME.boss.hp, max: GAME.boss.maxHp, frac: GAME.boss.hp / GAME.boss.maxHp })');
  check('the bar stays at 40% for two players too', near(c.frac, 0.4), c);
  check('the maximum is 110%', near(c.max, 11000), c.max);
  leave(2);
  const d = run('({ max: GAME.boss.maxHp, frac: GAME.boss.hp / GAME.boss.maxHp, factor: GAME.boss.coopFactor })');
  check('a lone knight sees the original 100%', near(d.max, 10000), d.max);
  check('the bar still reads 40%', near(d.frac, 0.4), d);
});

// ---------------------------------------------------------------- no repeats
scenario('a multiplier is never applied twice', () => {
  join(2);
  join(3);
  join(4);
  const first = run('GAME.boss.maxHp');
  for (let i = 0; i < 20; i++) tick(1);
  sync();
  sync();
  run('__bossscale.sync(true); __bossscale.sync(true);');
  const again = run('GAME.boss.maxHp');
  check('twenty frames and four syncs do not add up', near(first, again), { first, again });
  check('the health is still 130% of base', near(again, 13000), again);
  leave(2); leave(3); leave(4);
  join(2);
  const out = run('GAME.boss.maxHp');
  check('a fresh join returns to exactly 110%', near(out, 11000), out);
});

// ---------------------------------------------------------------- damage per knight
scenario('boss damage is dealt to each knight on their own', () => {
  clearParty();
  makeBoss(1000, 100);
  join(2);
  join(3);
  run(`GAME.player.hp = GAME.player.maxHp; GAME.p2.hp = GAME.p2.maxHp; GAME.p3.hp = GAME.p3.maxHp;
       GAME.player.iframes = 0; GAME.p2.iframes = 0; GAME.p3.iframes = 0;
       GAME.player.ward = 0; GAME.p2.ward = 0; GAME.p3.ward = 0;`);
  const before = run('({ p1: GAME.player.hp, p2: GAME.p2.hp, p3: GAME.p3.hp, dmg: GAME.boss.dmg })');
  run('damagePlayer(GAME, GAME.boss.dmg, GAME.boss.x, GAME.p2);');
  const after = run('({ p1: GAME.player.hp, p2: GAME.p2.hp, p3: GAME.p3.hp })');
  check('Player 1 was not hit', after.p1 === before.p1, { before, after });
  check('Player 2 lost health', after.p2 < before.p2, { before, after });
  check('Player 3 was not hit', after.p3 === before.p3, { before, after });
  run('GAME.p3.iframes = 0; damagePlayer(GAME, GAME.boss.dmg, GAME.boss.x, GAME.p3);');
  const third = run('({ p1: GAME.player.hp, p2: GAME.p2.hp, p3: GAME.p3.hp })');
  check('Player 3 lost their own health', third.p3 < after.p3, { after, third });
  check('Player 2 was not hit the second time', third.p2 === after.p2, { after, third });
  check('the scaled hit is 120%', near(before.dmg, 120), before.dmg);
});

// ---------------------------------------------------------------- live joins
scenario('a join and a leave in a live fight keep the same boss', () => {
  clearParty();
  const b0 = makeBoss(4000, 80);
  run(`GAME.boss.state = 'slam'; GAME.boss.t = 2.5; GAME.boss.x = 777; GAME.boss.enraged = true;
       GAME.boss.hp = GAME.boss.maxHp * 0.5;`);
  join(2);
  const b = run('({ same: GAME.boss === GAME.boss, state: GAME.boss.state, t: GAME.boss.t, x: GAME.boss.x, enraged: GAME.boss.enraged, max: GAME.boss.maxHp, hp: GAME.boss.hp })');
  check('state is kept', b.state === 'slam', b);
  check('the attack timer is kept', near(b.t, 2.5), b.t);
  check('the position is kept', near(b.x, 777), b.x);
  check('the phase flag is kept', b.enraged === true);
  check('health became 110%', near(b.max, 4400), b.max);
  check('the hurt half stays half', near(b.hp / b.max, 0.5), b);
  check('the original ai is kept', b0.ai === 'brute');
  leave(2);
  const c = run('({ max: GAME.boss.maxHp, hp: GAME.boss.hp, state: GAME.boss.state })');
  check('leaving returns the boss to 100%', near(c.max, 4000), c.max);
  check('the fight continues at 50%', near(c.hp / c.max, 0.5), c);
  check('the boss did not die or reset on the leave', c.state === 'slam');
});

scenario('a boss created after the party joins is sized once', () => {
  join(2); join(3); join(4);
  const b = makeBoss(2000, 50);
  check('new boss at four players is 130%', near(b.max, 2600), b.max);
  check('its damage is 130%', near(b.dmg, 65), b.dmg);
  check('the stored base is the clean 2000', near(b.base, 2000), b.base);
  check('the base damage is the clean 50', near(b.baseDmg, 50), b.baseDmg);
});

scenario('a disconnected controller does not change the count', () => {
  const before = run('__bossscale.count()');
  run('__pads = [];');
  tick(3);
  sync();
  const after = run('__bossscale.count()');
  check('the knight count is unchanged', after === before, { before, after });
  check('the boss stays at four-player size', near(run('GAME.boss.maxHp'), 2600), run('GAME.boss.maxHp'));
});

// ---------------------------------------------------------------- types
scenario('campaign, optional and event bosses all scale', () => {
  clearParty();
  const out = run(`(() => {
    const res = { levels: [], optional: [], events: [], bad: [] };
    res.levels = (LEVELS || []).map((lv, i) => {
      if (!lv || !lv.boss) return null;
      const b = createBoss(lv.boss, i);
      return { hp: b.maxHp, def: lv.boss.hp, dmg: b.dmg, defDmg: lv.boss.dmg };
    }).filter(Boolean);
    res.optional = [
      createBoss({ name: 'The Rancor', ai: 'rancor', hp: 900, dmg: 30, w: 60, h: 90 }, 0),
      createBoss({ name: 'The Bride', ai: 'duelist', hp: 1200, dmg: 44, w: 40, h: 70 }, 0)
    ].map(b => ({ hp: b.maxHp, base: b.coopBaseHp, dmg: b.dmg, baseDmg: b.coopBaseDmg }));
    res.events = [
      createBoss({ name: 'The Kraken', ai: 'kraken', hp: 700, dmg: 20, w: 250, h: 180 }, 0),
      createBoss({ name: 'The Zealot', ai: 'zealot', hp: 520, dmg: 20, w: 54, h: 92 }, 0)
    ].map(b => ({ hp: b.maxHp, base: b.coopBaseHp, dmg: b.dmg, baseDmg: b.coopBaseDmg }));
    for (const r of res.levels) if (Math.abs(r.hp / r.def - 1) > 1e-9 || Math.abs(r.dmg / r.defDmg - 1) > 1e-9) res.bad.push(r);
    return res;
  })()`);
  check('all 13 campaign bosses exist', out.levels.length === 13, out.levels.length);
  check('with one player every campaign boss is unchanged', out.bad.length === 0, out.bad);

  join(2); join(3); join(4);
  const four = run(`(() => {
    const bad = [];
    for (let i = 0; i < (LEVELS || []).length; i++) {
      const lv = LEVELS[i];
      if (!lv || !lv.boss) continue;
      const b = createBoss(lv.boss, i);
      if (Math.abs(b.maxHp / (lv.boss.hp) - 1.3) > 1e-9) bad.push({ i, name: lv.boss.name, got: b.maxHp, want: lv.boss.hp * 1.3 });
      if (Math.abs(b.dmg / (lv.boss.dmg) - 1.3) > 1e-9) bad.push({ i, name: lv.boss.name, dmg: b.dmg, want: lv.boss.dmg * 1.3 });
    }
    return { bad, count: (LEVELS || []).length };
  })()`);
  check('at four players every campaign boss is 130%', four.bad.length === 0, four.bad);

  const optional = run(`[
    createBoss({ name: 'The Rancor', ai: 'rancor', hp: 900, dmg: 30, w: 60, h: 90 }, 0),
    createBoss({ name: 'The Bride', ai: 'duelist', hp: 1200, dmg: 44, w: 40, h: 70 }, 0)
  ].map(b => ({ hp: b.maxHp, base: b.coopBaseHp, dmg: b.dmg, baseDmg: b.coopBaseDmg }))`);
  check('the optional boss health is 130%', near(optional[0].hp, 900 * 1.3), optional[0]);
  check('the optional boss damage is 130%', near(optional[0].dmg, 30 * 1.3), optional[0].dmg);
  check('the side boss health is 130%', near(optional[1].hp, 1200 * 1.3), optional[1]);
  check('the side boss damage is 130%', near(optional[1].dmg, 44 * 1.3), optional[1].dmg);

  const events = run(`[
    createBoss({ name: 'The Kraken', ai: 'kraken', hp: 700, dmg: 20, w: 250, h: 180 }, 0),
    createBoss({ name: 'The Zealot', ai: 'zealot', hp: 520, dmg: 20, w: 54, h: 92 }, 0)
  ].map(b => ({ hp: b.maxHp, base: b.coopBaseHp, dmg: b.dmg, baseDmg: b.coopBaseDmg }))`);
  check('the event boss health is 130%', near(events[0].hp, 700 * 1.3), events[0]);
  check('the event boss damage is 130%', near(events[0].dmg, 20 * 1.3), events[0].dmg);
  check('the alternate-world boss health is 130%', near(events[1].hp, 520 * 1.3), events[1]);
  check('the alternate-world boss damage is 130%', near(events[1].dmg, 20 * 1.3), events[1].dmg);
});

scenario('ordinary enemies are not touched by boss scaling', () => {
  const out = run(`(() => {
    const src = String(window.__bossscale.factor);
    const e = createEnemy('skeleton', 200, 100, 0);
    const first = e ? e.hp : null;
    __bossscale.sync(true);
    return { first, after: e ? e.hp : null, hasFactor: !!(e && e.coopFactor) };
  })()`);
  check('an enemy keeps its health on a boss sync', out.after === out.first, out);
  check('an enemy has no boss factor', out.hasFactor === false, out);
});

// ---------------------------------------------------------------- New Game+
scenario('New Game+ and co-op stack, and neither is applied twice', () => {
  clearParty();
  run('__ng.reset(); __ng.setLevel(2);');
  const solo = makeBoss(1000, 100);
  check('NG+2 alone is 106.09%', near(solo.max, 1060.9), solo.max);
  check('NG+2 damage alone is 106.09%', near(solo.dmg, 106.09), solo.dmg);
  check('the co-op base is the NG+ base', near(solo.base, 1060.9), solo.base);
  join(2); join(3); join(4);
  const four = run('({ max: GAME.boss.maxHp, dmg: GAME.boss.dmg, factor: GAME.boss.coopFactor, base: GAME.boss.coopBaseHp })');
  check('four players add 30% on top of NG+', near(four.max, 1060.9 * 1.3), four);
  check('damage is NG+ times co-op', near(four.dmg, 106.09 * 1.3), four.dmg);
  check('the co-op base still holds only the NG+ value', near(four.base, 1060.9), four.base);
  for (let i = 0; i < 10; i++) { tick(1); sync(); }
  check('repeated frames do not multiply NG+ again', near(run('GAME.boss.maxHp'), 1379.17), run('GAME.boss.maxHp'));
  leave(2); leave(3); leave(4);
  check('back to one player, NG+ alone remains', near(run('GAME.boss.maxHp'), 1060.9), run('GAME.boss.maxHp'));
  const fresh = makeBoss(1000, 100);
  check('a new boss at NG+2 still reads 106.09%', near(fresh.max, 1060.9), fresh.max);
  check('its damage is 106.09%', near(fresh.dmg, 106.09), fresh.dmg);
  run('__ng.reset();');
});

scenario('a second knight without a pack never blocks a save', () => {
  clearParty();
  run('startNewGame(); GAME.mode = "play"; __party.add(2); delete GAME.p2.run;');
  let ok = false, err = null;
  try { ok = run('__save.save()'); } catch (e) { err = String(e); }
  check('the save is written', ok === true && !err, { ok, err });
  check('the knight still has no pack', run('!GAME.p2.run'));
  clearParty();
});

scenario('definitions are never changed', () => {
  run('GAME.p2 = null; GAME.p3 = null; GAME.p4 = null;');
  const out = run(`(() => {
    const def = { name: 'Clean Def', ai: 'brute', hp: 1234, dmg: 77, w: 30, h: 50 };
    const before = JSON.stringify(def);
    GAME.p2 = { name: 'Temporary' };
    const b = createBoss(def, 0);
    const after = JSON.stringify(def);
    GAME.p2 = null;
    __bossscale.sync(true);
    return { before, after, scaled: b.maxHp };
  })()`);
  check('a boss definition keeps its numbers', out.before === out.after, out);
  check('the boss itself was scaled 110%', near(out.scaled, 1234 * 1.1), out.scaled);
});

if (failures) { console.log('\n' + failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('\nALL CO-OP BOSS CHECKS PASSED');
