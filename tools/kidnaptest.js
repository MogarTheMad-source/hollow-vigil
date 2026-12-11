// KIDNAPPINGS, end to end, for Hollow Vigil.
// Boots the game and checks the three existing abductions as the player meets
// them: the queue, the entrance, the world, the way home, the exact spot, the
// old odds, the safeguards, the developer force and the logs.
// Run: node tools/kidnaptest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'bosshud.js', 'weaponskin.js',
  'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'rift.js', 'valhalla.js', 'quips.js',
  'helmets.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'hazards.js', 'summon.js', 'companionhp.js', 'journal.js', 'ufo.js', 'pirates.js', 'past.js',
  'bard.js', 'kidnap.js', 'devmenu.js', 'eventdiag.js'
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

function boot(level = 1) {
  run('if (window.__rift) { __rift.disabled = true; if (__rift.active) __rift.leave(); }');
  run('startNewGame(); GAME.mode = "play";');
  // this suite tests the three kidnappings: a random rift must not take the level
  run('if (window.__rift) __rift.disabled = true; if (GAME.run) GAME.run.riftPlan = { hit: false, at: 99, fired: true };');
  if (level !== 0) run('loadLevel(' + level + ', true); GAME.mode = "play";');
  run('if (window.__rift) __rift.disabled = true; if (GAME.run && GAME.run.riftPlan) GAME.run.riftPlan = { hit: false, at: 99, fired: true };');
  run('__kidnap.clear();');
}
function stand(x) {
  // put the knight on real floor, even if the wanted x is over a pit
  run('(() => {' +
    ' const segs = GAME.level.grounds.filter(s => s.w > 60);' +
    ' let seg = segs.find(s => ' + x + ' >= s.x + 20 && ' + x + ' <= s.x + s.w - 20);' +
    ' if (!seg) { let best = Infinity; for (const s of segs) { const c = Math.abs((s.x + s.w/2) - ' + x + '); if (c < best) { best = c; seg = s; } } }' +
    ' const gx = seg ? clamp(' + x + ', seg.x + 20, seg.x + seg.w - 20) : ' + x + ';' +
    ' GAME.player.x = gx; GAME.player.y = GAME.level.groundY - GAME.player.h;' +
    ' GAME.player.vx = 0; GAME.player.vy = 0; GAME.player.onGround = true; GAME.player.dead = false;' +
    ' GAME.cam.x = Math.min(gx, GAME.level.width - 640);' +
    '})()');
}
function hurryAndFire() {
  run('__kidnap.hurry();');
  let warn = null;
  for (let i = 0; i < 40; i++) {
    tick(1);
    warn = run('__kidnap.pending && __kidnap.pending.phase');
    if (warn === 'warn') break;
  }
  tick(140);                      // the entrance finishes
  return warn;
}

// ---------------------------------------------------------------- the odds
scenario('the three registered kidnappings keep their odds', () => {
  boot(0);
  check('UFO is still 1%', run('__ufo.chance') === 0.01, run('__ufo.chance'));
  check('pirates are still 10%', run('__pirates.chance') === 0.10, run('__pirates.chance'));
  check('time travel is still 10%', run('__past.chance') === 0.10, run('__past.chance'));
  const ids = run('__dev.events.map(e => e.id)');
  check('all three are in the developer catalog', ['ufo', 'pirates', 'past'].every(id => ids.indexOf(id) >= 0), ids);
});

// ---------------------------------------------------------------- queued from the plan
scenario('a hit plan waits for an ordinary walk, then the beam takes the knight', () => {
  boot(1);
  stand(300);
  run('GAME.run.ufoPlan = { hit: true, at: 1, fired: false };');
  run('loadLevel(1, true); GAME.mode = "play";');
  stand(320);
  run('GAME.player.onGround = true;');
  const queued = run('__kidnap.pending');
  check('the plan is queued instead of firing on load', queued && queued.id === 'ufo', queued);
  check('the plan has not fired yet', run('GAME.run.ufoPlan.fired') === false);
  const warn = hurryAndFire();
  check('the entrance plays before the world changes', warn === 'warn', warn);
  check('the ship world is open', run('__ufo.active') === true);
  check('the knight is on the alien ship', run('/Alien/.test(__ufo.level)') === true, run('__ufo.level'));
  check('the plan is spent', run('GAME.run.ufoPlan.fired') === true);
  run('__ufo.leave();');
  tick(2);
  check('the knight is home', run('__ufo.active') === false);
});

// ---------------------------------------------------------------- exact returns
scenario('UFO returns to the exact spot and the same level state', () => {
  boot(2);
  stand(410);
  run('GAME.level.chests[0].opened = true; GAME.enemies[0].dead = true; var before = { level: GAME.level, index: GAME.levelIndex, n: GAME.enemies.filter(e => !e.dead).length, chest: GAME.level.chests[0].opened, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x }; window.__before = before;');
  const armed = run('__kidnap.arm("ufo")');
  hurryAndFire();
  check('the abduction succeeded', armed === true && run('__ufo.active') === true, [armed, run('__kidnap.pending'), run('__evd.log').slice(-3)]);
  const at = run('__kidnap.last');
  run('GAME.player.hp = 41; __ufo.leave();');
  tick(2);
  const out = run('(() => ({ level: GAME.level === __before.level, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, chest: GAME.level.chests[0].opened, n: GAME.enemies.filter(e => !e.dead).length, hp: GAME.player.hp }))()');
  check('the same level object is back', out.level === true);
  check('the same level index is back', out.index === 2, out.index);
  check('the exact abduction point is back', Math.abs(out.x - at.x) < 1 && Math.abs(out.y - at.y) < 1, [at, out]);
  check('the camera is back', Math.abs(out.cam - at.cam) < 2, [at, out]);
  check('the opened chest is still open', out.chest === true, out);
  check('the defeated enemy is still gone', out.n <= run('__before.n'), [run('__before.n'), out.n]);
  check('current health is kept, not reset', out.hp === 41, out.hp);
});

scenario('pirates return to the exact spot and the same level state', () => {
  boot(3);
  stand(520);
  run('GAME.level.chests[1].opened = true; var before = { level: GAME.level, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, chest: GAME.level.chests[1].opened }; window.__before = before;');
  const armed = run('__kidnap.arm("pirates")');
  hurryAndFire();
  check('the raid starts', armed === true && run('__pirates.active') === true, [armed, run('__kidnap.pending')]);
  check('Blackbeard is aboard', run('!!GAME.boss && GAME.boss.blackbeard') === true);
  const at = run('__kidnap.last');
  run('__pirates.leave();');
  tick(2);
  const out = run('(() => ({ level: GAME.level === __before.level, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, chest: GAME.level.chests[1].opened }))()');
  check('same level, same index', out.level && out.index === run('__before.index'), out);
  check('exact abduction point and camera', Math.abs(out.x - at.x) < 1 && Math.abs(out.y - at.y) < 1 && Math.abs(out.cam - at.cam) < 2, [at, out]);
  check('the chest is still open', out.chest === true, out);
});

scenario('time travel returns without rebuilding the level', () => {
  boot(4);
  stand(600);
  run('GAME.level.chests[0].opened = true; GAME.enemies[0].dead = true; var before = { level: GAME.level, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, chest: GAME.level.chests[0].opened, n: GAME.enemies.filter(e => !e.dead).length }; window.__before = before;');
  const armed = run('__kidnap.arm("past")');
  hurryAndFire();
  check('the past is open', armed === true && run('__past.active') === true, [armed, run('__kidnap.pending'), run('__evd.log').slice(-3)]);
  check('the car kept the campaign spot', run('__past.back && __past.back.index') === 4, run('__past.back'));
  const at = run('__kidnap.last');
  run('GAME.player.hp = 37; GAME.run.flasks = 1; __past.leave();');
  tick(2);
  const out = run('(() => ({ level: GAME.level === __before.level, index: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, cam: GAME.cam.x, chest: GAME.level.chests[0].opened, n: GAME.enemies.filter(e => !e.dead).length, hp: GAME.player.hp, flasks: GAME.run.flasks }))()');
  check('the same level object is back', out.level === true);
  check('the same level index is back', out.index === 4, out);
  check('the exact abduction point is back', Math.abs(out.x - at.x) < 1 && Math.abs(out.y - at.y) < 1, [at, out]);
  check('the camera is back', Math.abs(out.cam - at.cam) < 2, [at, out]);
  check('the opened chest is still open', out.chest === true, out);
  check('the defeated enemy is still gone', out.n <= run('__before.n'), [run('__before.n'), out.n]);
  check('health and flasks carry through', out.hp === 37 && out.flasks === 1, out);
});

// ---------------------------------------------------------------- safeguards
scenario('closed worlds that report a stage do not block the roll', () => {
  boot(2);
  stand(300);
  run('window.__kraken = { active: false, stage: "none" }; window.__giant = { stage: "none" }; window.__pelican = { active: false, stage: "none" };');
  check('closed stage worlds are not busy', run('__kidnap.isBusy()') === null, run('__kidnap.isBusy()'));
  check('the ground is open', run('__kidnap.safe()') === true, run('__evd.log').slice(-2));
});

scenario('a world that fails to open leaves the knight where he stood', () => {
  boot(2);
  stand(340);
  const x = run('GAME.player.x'), y = run('GAME.player.y');
  run('__kidnap.arm("ufo"); __origEnter = __ufo.enter; __ufo.enter = function(){ return false; };');
  hurryAndFire();
  const st = run('({ active: __ufo.active, pending: __kidnap.pending, level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, mode: GAME.mode, banner: GAME.banner && GAME.banner.text })');
  check('the failed world never opens', st.active === false && st.pending === null, st);
  check('the knight stays on the same level and spot', st.level === 2 && Math.abs(st.x - x) < 1 && Math.abs(st.y - y) < 1, [x, y, st]);
  check('play carries on', st.mode === 'play', st.mode);
  check('the player is told the moment passed', typeof st.banner === 'string' && st.banner.length > 0, st.banner);
  run('__ufo.enter = __origEnter;');
});

scenario('no kidnapping in a boss fight, a menu, co-op or a second queue', () => {
  boot(2);
  stand(300);
  run('window.__kraken = { active: false, stage: "none" }; window.__giant = { stage: "none" }; window.__pelican = { active: false, stage: "none" };');
  run('GAME.boss = createBoss(GAME.level.boss, 2);');
  run('__kidnap.arm("ufo");');
  run('__kidnap.hurry();');
  tick(200);
  check('a live boss blocks the beam', run('__ufo.active') === false && run('__kidnap.pending') !== null, run('__kidnap.pending'));
  run('GAME.boss = null; GAME.mode = "paused";');
  tick(120);
  check('a menu blocks the entrance', run('__ufo.active') === false);
  run('GAME.mode = "play"; __kidnap.cancel();');
  run('__party.add(2);');
  const armed = run('__kidnap.arm("pirates")');
  check('co-op is skipped, not broken', armed === true && run('__kidnap.pending') === null, run('__kidnap.pending'));
  run('__party.drop(2, true);');
  run('__kidnap.arm("ufo");');
  check('one queue at a time', run('__kidnap.arm("pirates")') === false);
  check('the first stays queued', run('__kidnap.pending && __kidnap.pending.id') === 'ufo');
});

scenario('death does not swallow the plan', () => {
  boot(2);
  stand(300);
  run('GAME.run.ufoPlan = { hit: true, at: 2, fired: false, armed: true };');
  run('__kidnap.arm("ufo");');
  run('playerDie(GAME);');
  check('death clears the queue', run('__kidnap.pending') === null, run('__kidnap.pending'));
  check('the plan is offered again later', run('GAME.run.ufoPlan.armed') === false && run('GAME.run.ufoPlan.fired') === false, run('GAME.run.ufoPlan'));
  run('GAME.mode = "play"; loadLevel(2, true); GAME.mode = "play";');
  check('the next load can queue it again', run('__kidnap.pending && __kidnap.pending.id') === 'ufo', run('__kidnap.pending'));
});

scenario('the developer menu still forces each one immediately', () => {
  boot(2);
  run('GAME.mode = "play";');
  check('UFO force', run('__dev.trigger("ufo")') === true && run('__ufo.active') === true, run('__ufo.active'));
  check('test mode is on', run('GAME.devTest') === true);
  run('__dev.exit();');
  tick(2);
  check('exit restores play', run('GAME.mode') === 'play');
  check('pirates force', run('__dev.trigger("pirates")') === true && run('__pirates.active') === true);
  run('__dev.exit();');
  check('time travel force', run('__dev.trigger("past")') === true && run('__past.active') === true);
  run('__dev.exit();');
  tick(2);
});

scenario('the developer log records the whole trip', () => {
  boot(2);
  stand(300);
  run('window.__evd.reset();');
  run('__kidnap.arm("ufo");');
  hurryAndFire();
  run('__ufo.leave();');
  tick(2);
  const lines = run('__evd.log');
  const has = s => lines.some(l => l.indexOf(s) >= 0);
  check('queue is logged', has('KIDNAP UFO ABDUCTION — roll hit'), lines.slice(-8));
  check('entrance is logged', has('entrance sequence'), lines.slice(-8));
  check('world load is logged', has('world loaded'), lines.slice(-8));
  check('return is logged', has('completed · returned to level'), lines.slice(-8));
});

scenario('a queue never fires while another world is open', () => {
  boot(2);
  stand(300);
  run('__kidnap.arm("ufo");');
  run('__kidnap.hurry();');
  tick(3);
  // the entrance is already playing; a second arm must not start anything
  check('second kidnapping refused', run('__kidnap.arm("pirates")') === false);
  tick(140);
  check('the first still lands', run('__ufo.active') === true);
  check('the second is still not in the world', run('__pirates.active') === false);
  run('__ufo.leave();');
  tick(2);
});

console.log('');
if (failures) { console.log('FAILED ' + failures + ' CHECK(S)'); process.exit(1); }
console.log('ALL KIDNAPPING CHECKS PASSED');
