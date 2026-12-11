// Hollow Vigil: event testing menu check.
// Proves the pad hold and the key hold open the real menu, that the list is
// the live registry, that search and categories work, and that a rare event
// and a normal event both launch through the real event code.
// Run: node tools/eventmenutest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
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
  'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js', 'pirates.js',
  'hell.js', 'ufo.js', 'sea.js', 'secret.js', 'journal.js', 'dragonball.js',
  'concert.js', 'poker.js', 'devroom.js', 'aquarium.js', 'disco.js', 'fortune.js',
  'mirror.js', 'ghost.js', 'fnaf.js', 'lunar.js', 'kraken.js', 'giant.js',
  'mimic.js', 'pizza.js', 'leprechaun.js', 'fish.js', 'wasteland.js',
  'rancor.js', 'godzilla.js', 'bard.js', 'kidnap.js',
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
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };

function pad() {
  if (!sandbox.__pads.length) {
    sandbox.__pads.push({
      connected: true, axes: [0, 0],
      buttons: Array.from({ length: 16 }, () => ({ pressed: false }))
    });
  }
  return sandbox.__pads[0];
}
function press(i, on) { pad().buttons[i].pressed = !!on; }
function releaseAll() { for (let i = 0; i < 16; i++) press(i, false); }

function boot() {
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  // no random event may be active when a test asks for one
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false };');
  run('if (window.__west) __west.disabled = true; if (window.__ufo) __ufo.disabled = true; if (window.__sea) __sea.disabled = true; if (window.__hell) __hell.disabled = true; if (window.__dragon) __dragon.disabled = true;');
  run('GAME.player.x = 300; GAME.player.hp = 999; GAME.player.maxHp = 999; GAME.enemies = []; GAME.boss = null;');
  run('if (__etest.open) __etest.close();');
  releaseAll();
  run('__etest.hold(false, false);');
  tick(2);
}

scenario('a short hold does not open the menu', () => {
  boot();
  press(8, true); press(9, true);
  tick(179);                       // 2.98 seconds
  check('the menu is still closed', run('__etest.open') === false);
  check('the timer is running', run('__etest.timer') > 2.9 && run('__etest.timer') < 3, run('__etest.timer'));
});

scenario('releasing one button cancels the timer', () => {
  boot();
  press(8, true); press(9, true);
  tick(120);
  press(9, false);
  tick(2);
  check('the timer is back to zero', run('__etest.timer') === 0, run('__etest.timer'));
  press(9, true);
  tick(120);
  check('a new hold starts from zero', run('__etest.open') === false && run('__etest.timer') < 2.1, run('__etest.timer'));
});

scenario('a full three-second hold opens the menu', () => {
  boot();
  press(8, true); press(9, true);
  tick(181);
  check('the menu is open', run('__etest.open') === true);
  check('the game is paused in the dev mode', run('GAME.mode') === 'dev', run('GAME.mode'));
  check('the menu has events', run('__etest.count') > 40, run('__etest.count'));
  tick(60);
  check('holding on does not open it twice', run('__etest.open') === true && run('__etest.armed') === true);
});

scenario('B closes the menu and the game resumes', () => {
  boot();
  press(8, true); press(9, true); tick(181);
  releaseAll(); tick(2);
  press(1, true); tick(1); press(1, false); tick(1);
  check('the menu is closed', run('__etest.open') === false);
  check('the game is back in play', run('GAME.mode') === 'play', run('GAME.mode'));
});

scenario('the keyboard hold opens the same menu', () => {
  boot();
  run('__etest.hold(true, true);');
  tick(179);
  check('a short key hold stays closed', run('__etest.open') === false);
  tick(3);
  check('the key hold opens it', run('__etest.open') === true);
  run('__etest.hold(false, false);');
  tick(2);
  check('the key timer clears on release', run('__etest.timer') === 0);
  run('__etest.close();');
});

scenario('the list is the live registry, not a short hand list', () => {
  boot();
  run('__etest.openMenu();');
  const out = run(`(() => {
    const all = __etest.all;
    const dev = __dev.catalog.filter(e => e.kind !== 'SYSTEM').map(e => e.id);
    const diag = __evd.list.map(e => e.id);
    const missingDev = dev.filter(id => all.indexOf(id) < 0);
    const missingDiag = diag.filter(id => all.indexOf(id) < 0);
    return { count: __etest.count, all, missingDev, missingDiag, dev: dev.length, diag: diag.length };
  })()`);
  check('the count matches the registry', out.count === out.dev + out.missingDiag.length, [out.count, out.dev, out.diag]);
  check('every registered dev event is listed', out.missingDev.length === 0, out.missingDev);
  check('every catalogue event is listed', out.missingDiag.length === 0, out.missingDiag);
  check('the rare urban legends are listed', ['lunar', 'godzilla', 'krakenboss', 'kingclover', 'rancor', 'bard'].every(id => out.all.indexOf(id) >= 0), out.all.length);
  check('the hidden rooms are listed', ['concert', 'poker', 'devroom', 'aquarium', 'disco', 'fortune', 'mirror', 'ghost', 'fnaf', 'lunar'].every(id => out.all.indexOf(id) >= 0));
  check('the alternate worlds are listed', ['rift', 'past', 'west', 'ufo', 'sea', 'wasteland', 'gb'].every(id => out.all.indexOf(id) >= 0));
});

scenario('search and categories narrow the list', () => {
  boot();
  run('__etest.openMenu(); __etest.search("lunar");');
  const s = run('__etest.list');
  check('search finds the lunar event', s.length === 1 && s[0].id === 'lunar', s.map(e => e.id));
  run('__etest.search(""); __etest.setCategory("ROOMS");');
  const rooms = run('__etest.list');
  check('the room category holds the ten rooms', rooms.length >= 10 && rooms.every(e => e.category === 'ROOMS'), rooms.map(e => e.id));
  check('the concert is in the room category', rooms.some(e => e.id === 'concert'), rooms.map(e => e.id));
  run('__etest.setCategory("BOSS");');
  const boss = run('__etest.list');
  check('the boss category is not empty', boss.length > 0 && boss.every(e => e.category === 'BOSS'), boss.length);
  run('__etest.setCategory("ALL"); __etest.search("");');
  check('the full list comes back', run('__etest.shown') === run('__etest.count'));
});

scenario('a normal event launches through its real code', () => {
  boot();
  run('__etest.openMenu();');
  const before = run('({ level: GAME.levelIndex, gold: GAME.run.gold, keys: Object.keys(localStorage).length })');
  const ok = run('__etest.trigger("rift")');
  tick(2);
  check('the trigger reports success', ok === true, { ok, notice: run('__etest.notice'), busy: run('__dev.busy') });
  check('the real rift is active', run('__rift.active') === true);
  check('the menu closed for the event', run('__etest.open') === false);
  check('test mode is on', run('GAME.devTest') === true);
  check('the normal save keys did not grow', run('Object.keys(localStorage).length') === before.keys, [before.keys, run('Object.keys(localStorage).length')]);
  const back = run('__etest.returnToRun()');
  tick(2);
  check('the return works', back === true && run('GAME.mode') === 'play', back);
  check('the level is the same', run('GAME.levelIndex') === before.level, [before.level, run('GAME.levelIndex')]);
  check('the gold is the same', run('GAME.run.gold') === before.gold, [before.gold, run('GAME.run.gold')]);
});

scenario('a rare event can be tested without its odds', () => {
  boot();
  run('__etest.openMenu();');
  const ok = run('__etest.trigger("lunar")');
  tick(3);
  const out = run('({ ok: __etest.history("lunar"), active: !!(window.__lunar && __lunar.active), level: GAME.level && GAME.level.def && GAME.level.def.name, mode: GAME.mode })');
  check('the lunar event launches', ok === true && out.ok.ok === true, out);
  check('the real lunar room is running', out.active === true || /LUNAR/i.test(String(out.level)), out);
  run('__etest.returnToRun();');
  tick(2);
});

scenario('a second event cannot start on top of an active one', () => {
  boot();
  run('__etest.openMenu(); __etest.trigger("rift");');
  tick(2);
  run('__etest.openMenu();');
  const second = run('__etest.trigger("past")');
  check('the second launch is refused', second === false, second);
  check('the reason is shown', /ACTIVE/.test(String(run('__etest.notice'))), run('__etest.notice'));
  check('the first event is still the only one', run('__rift.active') === true && run('__past.active') === false);
  run('__etest.returnToRun();');
  tick(2);
});

scenario('a newly registered event appears without a code change', () => {
  boot();
  run('__devEvents.register({ id: "zztest", name: "ZZ TEST EVENT", kind: "EVENT", desc: "A late arrival.", enter: () => { window.__zzran = true; }, chance: 0.5 });');
  run('__etest.openMenu();');
  check('the new event is in the list', run('__etest.all').indexOf('zztest') >= 0);
  run('__etest.search("zz test");');
  check('search finds the new event', run('__etest.list').some(e => e.id === 'zztest'));
  const ok = run('__etest.trigger("zztest")');
  check('the new event launches', ok === true && run('window.__zzran') === true, ok);
});

scenario('rewards are safe unless the developer opts in', () => {
  boot();
  run('__etest.openMenu();');
  check('the default is the safe test save', run('__etest.realRewards') === false);
  run('__etest.rewards(true);');
  check('the explicit toggle turns on', run('__etest.realRewards') === true);
  const ok = run('__etest.trigger("zztest")');
  check('a real-reward test leaves the dev save off', ok === true && run('GAME.devTest') === false, run('GAME.devTest'));
  run('__etest.rewards(false);');
  check('the safe mode comes back', run('__etest.realRewards') === false);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL EVENT MENU CHECKS PASSED');
