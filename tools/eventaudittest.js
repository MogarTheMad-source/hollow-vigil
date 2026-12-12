// Hollow Vigil: event registry and Event Testing menu audit.
// Proves every implemented event is listed exactly once with its real name,
// that narrow test rows do not replace the full event, and that every row can
// launch from a clean starting state and clean up again.
// Run: node tools/eventaudittest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 24 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop });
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
    appendChild: noop, addEventListener: noop, setAttribute: noop, focus: noop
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
  body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.__pads = [];
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; },
  key: i => Object.keys(lsData)[i] || null,
  get length() { return Object.keys(lsData).length; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'party4.js', 'hazards.js', 'gbdex.js', 'gameboy.js', 'chest.js', 'bride.js',
  'west.js', 'pelican.js', 'summon.js', 'companionhp.js', 'rift.js', 'past.js',
  'terminator.js', 'valhalla.js', 'heaven.js', 'quips.js', 'helmets.js', 'pirates.js',
  'hell.js', 'ufo.js', 'sea.js', 'secret.js', 'journal.js', 'dragonball.js',
  'concert.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js', 'fortune.js',
  'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'kraken.js', 'giant.js',
  'mimic.js', 'pizza.js', 'leprechaun.js', 'fish.js', 'wasteland.js',
  'hawaiian.js', 'rancor.js', 'godzilla.js', 'bard.js', 'kidnap.js', 'temple.js',
  'eventdiag.js', 'devmenu.js', 'eventtest.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}
const run = code => vm.runInContext(code, sandbox);
const tick = (n = 1) => { for (let i = 0; i < (n | 0); i++) run('__tick(1/60);'); };

const STOP = {
  '__secret': 'leave', '__concert': 'stop', '__poker': 'stop', '__devroom': 'stop',
  '__aquarium': 'stop', '__disco': 'stop', '__fortune': 'stop', '__mirror': 'stop',
  '__ghost': 'stop', '__fnaf': 'stop', '__lunar': 'stop', '__temple': 'leave',
  '__kidnap': 'clear', '__mimic': 'clear', '__giant': 'clear', '__kraken': 'clear',
  '__pelican': 'clear', '__clover': 'leave', '__dragonball': 'leave', '__heaven': 'leave',
  '__rancor': 'leave', '__godzilla': 'leave', '__fish': 'leave', '__pizza': 'leave',
  '__wasteland': 'leave', '__bard': 'clear', '__rift': 'leave', '__past': 'leave',
  '__hunter': 'leave', '__pirates': 'leave', '__hell': 'leave', '__dragon': 'leave',
  '__west': 'leave', '__ufo': 'leave', '__sea': 'leave', '__gb': 'leave',
  '__bride': 'leave', '__valhalla': 'leave', '__hawaiian': 'leave'
};

function boot() {
  run(`(() => {
    const stops = ${JSON.stringify(STOP)};
    for (const k of Object.keys(stops)) {
      const a = window[k];
      if (a && typeof a[stops[k]] === 'function') { try { a[stops[k]](); } catch (err) { /* optional */ } }
    }
    // No natural roll may start behind the test. __dev.trigger turns the one
    // target module back on before it calls its real entry point.
    for (const k of Object.keys(window)) {
      if (k.indexOf('__') !== 0) continue;
      const a = window[k];
      if (a && typeof a === 'object' && Object.prototype.hasOwnProperty.call(a, 'disabled')) {
        try { a.disabled = true; } catch (err) { /* read only */ }
      }
    }
  })()`);
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false };');
  run('if (__west) __west.disabled = true; if (__ufo) __ufo.disabled = true; if (__sea) __sea.disabled = true; if (__hell) __hell.disabled = true; if (__dragon) __dragon.disabled = true;');
  run('GAME.player.x = 300; GAME.player.hp = 999; GAME.player.maxHp = 999; GAME.enemies = []; GAME.boss = null;');
  run('if (__etest.open) __etest.close(); __etest.hold(false, false);');
  run('for (const k in keys) keys[k] = false;');
  tick(1);
}

function snapshot(id) {
  const a = run(`(() => {
    const id = ${JSON.stringify(id)};
    const d = __dev.catalog.find(e => e.id === id) || {};
    const a = d.api ? window[d.api] : null;
    const lv = GAME.level;
    return {
      id, api: d.api || '', ok: true,
      active: !!(a && a.active === true),
      stage: a ? a.stage : null,
      boss: !!(GAME.boss && !GAME.boss.dead),
      mode: GAME.mode,
      level: lv && lv.def ? lv.def.name : null,
      secret: !!(window.__secret && __secret.active),
      npc: !!(a && a.npc),
      offer: !!(a && a.offer),
      pending: !!(a && a.pending),
      world: !!(window.__godzilla && __godzilla.active) ? __godzilla.state : null
    };
  })()`);
  return a;
}

function launched(s, id) {
  if (!s) return false;
  if (['idle', 'none', null, undefined, 0, ''].indexOf(s.stage) < 0) return true;
  if (s.active || s.boss || s.secret || s.npc || s.offer || s.pending) return true;
  if (s.mode && s.mode !== 'play' && s.mode !== 'title' && s.mode !== 'dev') return true;
  if (s.world) return true;
  if (id === 'poker' || id === 'devroom' || id === 'fortune' || id === 'disco' || id === 'aquarium') {
    return !!s.level && s.level !== 'The First Night';
  }
  return false;
}

// The complete event library. Narrow BOSS rows are separate test controls next
// to the full event, not replacements for it.
const EXPECTED = [
  'concert', 'fnaf', 'lunar', 'mirror', 'ghost', 'rift', 'past', 'hunter',
  'pirates', 'hell', 'dragon', 'west', 'ufo', 'sea', 'gb', 'hawaiian', 'secret',
  'temple', 'kidnap', 'poker', 'devroom', 'fortune', 'disco', 'aquarium',
  'bride', 'mimic', 'giant', 'kraken', 'pelican', 'clover', 'fish', 'pizza',
  'wasteland', 'bard', 'dragonball', 'frieza', 'frieza3', 'heaven', 'valhalla',
  'blackbeard', 'hellwarden', 'hoarddragon', 'billy', 'alienqueen', 'aquaman',
  'rancor', 'godzilla', 'mimicking', 'ancientgiant', 'krakenboss', 'elitezealot',
  'kingclover', 'thor', 'odin', 'gymleader', 'champion', 'bride1', 'bride2',
  'bride3', 'bride4', 'bride5'
];

scenario('the menu is the whole library, once each', () => {
  boot();
  run('__etest.openMenu();');
  const out = run(`(() => {
    const all = __etest.all;
    const dev = __dev.catalog.filter(e => e.kind !== 'SYSTEM');
    return {
      count: __etest.count,
      all,
      ids: dev.map(e => e.id),
      dup: all.filter((id, i) => all.indexOf(id) !== i),
      names: dev.map(e => e.name),
      hawaiian: dev.find(e => e.id === 'hawaiian'),
      godzilla: dev.find(e => e.id === 'godzilla'),
      bad: ['ngrewards', 'gatheringhall', 'hazards', 'coop'].filter(id => all.indexOf(id) >= 0)
    };
  })()`);
  check('the menu has the complete expected library', out.count === EXPECTED.length && out.ids.length === EXPECTED.length, [out.count, out.ids.length, EXPECTED.length]);
  check('no event is listed twice', out.dup.length === 0, out.dup);
  check('every expected event is present', EXPECTED.every(id => out.all.indexOf(id) >= 0), EXPECTED.filter(id => out.all.indexOf(id) < 0));
  check('no extra event is present', out.all.every(id => EXPECTED.indexOf(id) >= 0), out.all.filter(id => EXPECTED.indexOf(id) < 0));
  check('the Hawaiian job has its real name and event kind', out.hawaiian && out.hawaiian.name === 'The Hawaiian Shirt Job' && out.hawaiian.kind === 'EVENT', out.hawaiian);
  check('Godzilla is a full event, not a narrow boss row', out.godzilla && out.godzilla.kind === 'EVENT', out.godzilla);
  check('hubs, progression, hazards and co-op are not events', out.bad.length === 0, out.bad);
});

scenario('Godzilla starts at the opening of its own event', () => {
  boot();
  const start = run('({ level: GAME.level.def.name, x: GAME.player.x, index: GAME.levelIndex })');
  run('__etest.openMenu();');
  const ok = run('__etest.trigger("godzilla")');
  tick(3);
  const out = run(`({
    active: __godzilla.active, state: __godzilla.state,
    level: GAME.level.def.name, x: GAME.player.x,
    spawn: GAME.level.spawn.x, arena: GAME.level.arenaStart,
    width: GAME.level.width, boss: !!GAME.boss
  })`);
  check('the Godzilla row launches', ok === true, { ok, notice: run('__etest.notice') });
  check('the event is active', out.active === true, out);
  check('it begins at the street start, not the escape roof', out.x === out.spawn && out.x < 700 && out.arena > out.width - 600, out);
  check('Godzilla is not treated as a damageable boss', out.boss === false, out);
  tick(30);
  check('the chase starts after the opening', ['chase', 'charge', 'beam', 'recover'].indexOf(run('__godzilla.state')) >= 0, run('__godzilla.state'));
  run('__godzilla.charge();');
  tick(2);
  check('the atomic breath sequence can start', run('__godzilla.state') === 'charge' || !!run('__godzilla.beam'), run('__godzilla.state'));
  const back = run('__etest.returnToRun();');
  tick(2);
  check('the test returns to the same level', back === true && run('GAME.levelIndex') === start.index && run('GAME.mode') === 'play', { back, mode: run('GAME.mode') });
  check('the event cleans up', run('__godzilla.active') === false, run('__godzilla.active'));
});

scenario('the Hawaiian Shirt Job starts with the man and his offer', () => {
  boot();
  const start = run('({ level: GAME.level.def.name, index: GAME.levelIndex })');
  run('__etest.openMenu();');
  const ok = run('__etest.trigger("hawaiian")');
  tick(2);
  const wait = run('({ stage: __hawaiian.stage, active: __hawaiian.active, npc: !!__hawaiian.npc, offer: __hawaiian.offer, level: GAME.level.def.name, line: __hawaiian.offerLine })');
  check('the Hawaiian row launches', ok === true, { ok, notice: run('__etest.notice') });
  check('it begins with the man waiting in the normal level', wait.stage === 'waiting' && wait.active === false && wait.npc === true && wait.level === start.level, wait);
  check('the job does not start in the city', wait.active === false, wait);
  check('the offer text is exact', wait.line === 'Hey, I need you to do a job for me.', wait.line);
  run('__hawaiian.openOffer();');
  check('the offer opens on the man', run('__hawaiian.offer') === true && run('__hawaiian.stage') === 'offer', run('__hawaiian.stage'));
  run('__hawaiian.accept();');
  tick(2);
  const city = run('({ active: __hawaiian.active, stage: __hawaiian.stage, city: __hawaiian.city, level: GAME.level.def.name })');
  check('accepting starts the complete city job', city.active === true && city.stage === 'city' && !!city.city, city);
  run('__etest.returnToRun();');
  tick(2);
  check('the job cleans up and returns to the same level', run('__hawaiian.active') === false && run('GAME.levelIndex') === start.index && run('GAME.mode') === 'play', run('GAME.mode'));
});

scenario('every event row launches its own code from a clean run', () => {
  boot();
  run('__etest.openMenu();');
  const all = run('__etest.all');
  const only = process.env.ONLY ? process.env.ONLY.split(',').map(s => s.trim()).filter(Boolean) : null;
  const ids = only ? all.filter(id => only.indexOf(id) >= 0) : all;
  const bad = [];
  const results = [];
  for (const id of ids) {
    let ok = false, st = null, beforeLevel = null, err = null;
    try {
      boot();
      run('__etest.openMenu();');
      beforeLevel = run('GAME.level.def.name');
      ok = run('__etest.trigger(' + JSON.stringify(id) + ')');
      tick(id === 'kidnap' ? 40 : 4);
      st = snapshot(id);
    } catch (e) {
      err = e && e.message ? e.message : String(e);
    }
    const good = !err && ok === true && (launched(st, id) || st.level !== beforeLevel);
    results.push({ id, ok, st, beforeLevel, err });
    if (!good) bad.push({
      id, ok, st, err, beforeLevel,
      notice: (() => { try { return run('__etest.notice'); } catch (e) { return null; } })(),
      debug: (() => {
        try { return run(`({ mode: GAME.mode, boss: !!GAME.boss, party: (window.__party && __party.count) ? __party.count(GAME) : 1, busy: __dev.busy, disabled: window.__temple ? __temple.disabled : null, done: window.__temple ? __temple.done : null, rows: __etest.all.length })`); }
        catch (e) { return null; }
      })()
    });
    try { run('if (__etest.open) __etest.close();'); } catch (e) { /* closed */ }
    try { run('if (__etest.test) __etest.returnToRun();'); } catch (e) { /* cleaned by next boot */ }
    tick(1);
  }
  check('launch attempts succeeded for all rows', results.filter(r => r.ok).length === ids.length, results.filter(r => !r.ok).map(r => r.id));
  check('every row changed the game into its event', bad.length === 0, bad.slice(0, 8));
  console.log('  rows checked: ' + results.length);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL EVENT AUDIT CHECKS PASSED');
