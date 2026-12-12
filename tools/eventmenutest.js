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
  'hawaiian.js', 'rancor.js', 'godzilla.js', 'bard.js', 'kidnap.js',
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

// Stop every event module that is still open, so a launch test starts from a
// clean level and cannot be refused because an earlier event is still active.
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
  })()`);
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  // no random event may be active when a test asks for one
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false };');
  run('if (window.__west) __west.disabled = true; if (window.__ufo) __ufo.disabled = true; if (window.__sea) __sea.disabled = true; if (window.__hell) __hell.disabled = true; if (window.__dragon) __dragon.disabled = true;');
  run('GAME.player.x = 300; GAME.player.hp = 999; GAME.player.maxHp = 999; GAME.enemies = []; GAME.boss = null;');
  run('if (__etest.open) __etest.close();');
  releaseAll();
  run('for (const k in keys) keys[k] = false;');
  run('__etest.hold(false, false);');
  tick(2);
}

function tapDown() { run('keys.ArrowDown = true;'); tick(1); run('keys.ArrowDown = false;'); tick(1); }
function tapUp() { run('keys.ArrowUp = true;'); tick(1); run('keys.ArrowUp = false;'); tick(1); }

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
  check('the hidden rooms are listed', ['concert', 'poker', 'devroom', 'aquarium', 'disco', 'fortune', 'mirror', 'ghost', 'fnaf'].every(id => out.all.indexOf(id) >= 0));
  check('the lunar lander is listed as a random event', out.all.indexOf('lunar') >= 0);
  check('the alternate worlds are listed', ['rift', 'past', 'west', 'ufo', 'sea', 'wasteland', 'gb'].every(id => out.all.indexOf(id) >= 0));
});

scenario('the inventory has no duplicate and no system', () => {
  boot();
  run('__etest.openMenu();');
  const out = run(`(() => {
    const cat = __dev.catalog.filter(e => e.kind !== 'SYSTEM');
    const ids = cat.map(e => e.id);
    const names = cat.map(e => e.name);
    return {
      ids, count: __etest.count, all: __etest.all,
      dupIds: ids.filter((id, i) => ids.indexOf(id) !== i),
      dupNames: names.filter((n, i) => names.indexOf(n) !== i),
      noHandle: cat.filter(e => !e.can).map(e => e.id)
    };
  })()`);
  check('no id is registered twice', out.dupIds.length === 0, out.dupIds);
  check('no display name is used twice', out.dupNames.length === 0, out.dupNames);
  check('the menu count is the unique count', out.count === out.ids.length && new Set(out.all).size === out.all.length, [out.count, out.ids.length, out.all.length]);
  check('every listed event has a launch handle', out.noHandle.length === 0, out.noHandle);
  check('the room double entries are gone', ['otherknight', 'lonelyghost', 'silverman'].every(id => !out.ids.includes(id)), out.ids);
  check('the kidnapping is listed once', out.ids.filter(id => id === 'kidnap').length === 1, out.ids);
  check('menus and systems are not listed', !out.ids.includes('keep') && !out.ids.includes('ng') && !out.ids.includes('hazards') && !out.ids.includes('coop'), out.ids);
  check('the auto-registered events keep their real names', run('["The Diplomatic Fish", "Pizza Delivery", "The Wasteland", "The Skeleton Bard"].every(n => __etest.list.some(e => e.name === n))'), run('__etest.list.map(e => e.name).filter(n => /FISH|PIZZA|WASTELAND|BARD/.test(n))'));
});

scenario('same-named encounters launch their own code', () => {
  boot();
  run('__etest.openMenu();');
  const chest = run('__etest.trigger("mimic")');
  tick(2);
  const m = run('({ stage: __mimic.stage, inEvent: __mimic.active, boss: !!(GAME.boss && GAME.boss.mimic) })');
  check('the mimic event starts the stalking chest', chest === true && m.stage === 'dormant' && m.inEvent === false && m.boss === false, m);
  run('__etest.returnToRun();');
  tick(2);

  boot();
  run('__etest.openMenu();');
  const king = run('__etest.trigger("mimicking")');
  tick(3);
  const k = run('({ inEvent: __mimic.active, boss: !!(GAME.boss && GAME.boss.mimic) })');
  check('the mimic boss starts the king fight', king === true && k.inEvent === true && k.boss === true, k);
  run('__etest.returnToRun();');
  tick(2);

  boot();
  run('__etest.openMenu();');
  const mound = run('__etest.trigger("giant")');
  tick(2);
  const g1 = run('({ stage: __giant.stage, boss: !!(GAME.boss && GAME.boss.giant) })');
  check('the giant event leaves a dormant mound', mound === true && g1.stage === 'dormant' && g1.boss === false, g1);
  run('__etest.returnToRun();');
  tick(2);

  boot();
  run('__etest.openMenu();');
  const fight = run('__etest.trigger("ancientgiant")');
  tick(3);
  const g2 = run('({ stage: __giant.stage, boss: !!(GAME.boss && GAME.boss.giant) })');
  check('the giant boss starts the fight', fight === true && g2.stage !== 'dormant' && g2.stage !== 'none', g2);
  run('__etest.returnToRun();');
  tick(2);
});

scenario('the kidnapping scheduler launches a real kidnap', () => {
  boot();
  run('__etest.openMenu();');
  const ok = run('__etest.trigger("kidnap")');
  const queued = run('__kidnap.pending');
  check('the kidnap row launches', ok === true && !!queued, { ok, queued, notice: run('__etest.notice') });
  tick(40);
  const state = run('({ pending: __kidnap.pending, safe: __kidnap.safe(), busy: __kidnap.isBusy(), ufo: !!(window.__ufo && __ufo.active), pirates: !!(window.__pirates && __pirates.active), past: !!(window.__past && __past.active) })');
  check('the real kidnap sequence starts', !!(state.pending && state.pending.phase !== 'wait') || state.ufo || state.pirates || state.past, state);
  run('__etest.returnToRun();');
  run('__kidnap.clear();');
  tick(2);
  check('the menu comes back to the run', run('__etest.open') === false && run('GAME.mode') === 'play', run('GAME.mode'));
});

scenario('search and categories narrow the list', () => {
  boot();
  run('__etest.openMenu(); __etest.search("lunar");');
  const s = run('__etest.list');
  check('search finds the lunar event', s.length === 1 && s[0].id === 'lunar', s.map(e => e.id));
  run('__etest.search(""); __etest.setCategory("ROOMS");');
  const rooms = run('__etest.list');
  check('the room category holds the nine hidden rooms', rooms.length >= 9 && rooms.every(e => e.category === 'ROOMS'), rooms.map(e => e.id));
  check('the concert is in the room category', rooms.some(e => e.id === 'concert'), rooms.map(e => e.id));
  run('__etest.setCategory("LEGENDS");');
  const legends = run('__etest.list');
  check('the lunar lander is a legend event, not a room', legends.some(e => e.id === 'lunar') && !rooms.some(e => e.id === 'lunar'), legends.map(e => e.id));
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

scenario('navigation moves exactly one event per press', () => {
  boot();
  run('__etest.openMenu();');
  const count = run('__etest.count');
  const rows = run('__etest.rows');
  check('the list is longer than the screen', count > rows, [count, rows]);

  const down = [];
  for (let i = 0; i < count + 2; i++) {
    tapDown();
    down.push(run('__etest.sel'));
  }
  const wantDown = [];
  for (let i = 0; i < count + 2; i++) wantDown.push((i + 1) % count);
  check('down steps one event at a time, to the end and round', JSON.stringify(down) === JSON.stringify(wantDown), down.slice(0, 6));
  check('the whole list was crossed', Math.max.apply(null, down) === count - 1, Math.max.apply(null, down));

  run('__etest.pick(0);');
  const up = [];
  for (let i = 0; i < count + 2; i++) {
    tapUp();
    up.push(run('__etest.sel'));
  }
  const wantUp = [];
  for (let i = 0; i < count + 2; i++) wantUp.push((count - 1 - i + count) % count);
  check('up steps one event at a time, to the start and round', JSON.stringify(up) === JSON.stringify(wantUp), up.slice(0, 6));

  const all = run('__etest.all');
  const bad = [];
  for (let i = 0; i < count; i++) {
    run('__etest.pick(' + i + ');');
    const shown = run('__etest.list[__etest.sel] && __etest.list[__etest.sel].id');
    if (shown !== all[i]) bad.push([i, shown, all[i]]);
  }
  check('every event can be selected on its own', bad.length === 0, bad.slice(0, 4));
  check('no registered event is missing', all.length === count && new Set(all).size === count, [all.length, count]);

  run('__etest.pick(0);');
  const offscreen = [];
  for (let i = 0; i < count + 1; i++) {
    const s = run('__etest.sel'), t = run('__etest.top'), r = run('__etest.rows');
    if (s < t || s >= t + r) offscreen.push([s, t, r]);
    tapDown();
  }
  check('the selected event always stays on screen', offscreen.length === 0, offscreen.slice(0, 4));
});

scenario('a held direction scrolls without skipping', () => {
  boot();
  run('__etest.openMenu(); __etest.pick(0);');
  const count = run('__etest.count');
  run('keys.ArrowDown = true;');
  const steps = [];
  let prev = run('__etest.sel');
  for (let i = 0; i < 90; i++) {
    tick(1);
    const s = run('__etest.sel');
    steps.push((s - prev + count) % count);
    prev = s;
  }
  run('keys.ArrowDown = false;');
  tick(2);
  const stopped = run('__etest.sel');
  tick(30);
  check('the held key never jumps more than one event', steps.every(d => d === 0 || d === 1), steps.slice(0, 40));
  check('the held key keeps scrolling', steps.filter(d => d === 1).length >= 4, steps.filter(d => d === 1).length);
  check('releasing the key stops the scroll at once', run('__etest.sel') === stopped);
});

scenario('one pad press moves one event', () => {
  boot();
  run('__etest.openMenu(); __etest.pick(0);');
  const count = run('__etest.count');
  press(13, true);
  tick(1);
  const first = run('__etest.sel');
  check('a short press moves one step, not two', first === 1, first);
  const steps = [];
  let prev = first;
  for (let i = 0; i < 60; i++) {
    tick(1);
    const s = run('__etest.sel');
    steps.push((s - prev + count) % count);
    prev = s;
  }
  releaseAll();
  tick(3);
  const stopped = run('__etest.sel');
  tick(30);
  check('a held D-pad never jumps more than one event', steps.every(d => d === 0 || d === 1), steps.slice(0, 40));
  check('a held D-pad keeps scrolling', steps.filter(d => d === 1).length >= 3, steps.filter(d => d === 1).length);
  check('releasing the D-pad stops the scroll', run('__etest.sel') === stopped);

  run('__etest.pick(0);');
  const taps = [];
  for (let i = 0; i < 6; i++) { press(13, true); tick(1); press(13, false); tick(1); taps.push(run('__etest.sel')); }
  check('quick pad taps step one each', taps.join(',') === '1,2,3,4,5,6', taps);

  run('__etest.pick(0);');
  pad().axes[1] = 0.9;
  tick(1);
  const stick1 = run('__etest.sel');
  tick(10);
  const stick2 = run('__etest.sel');
  pad().axes[1] = 0;
  tick(2);
  check('the stick moves one step per push', stick1 === 1 && stick2 === 1, [stick1, stick2]);
});

scenario('search and filters keep navigation intact', () => {
  boot();
  run('__etest.openMenu(); __etest.search("room"); __etest.pick(0);');
  const shown = run('__etest.shown');
  const rows = run('__etest.rows');
  const steps = [];
  for (let i = 0; i < shown + 2; i++) { tapDown(); steps.push(run('__etest.sel')); }
  const want = [];
  for (let i = 0; i < shown + 2; i++) want.push((i + 1) % shown);
  check('a filtered list steps one event at a time', JSON.stringify(steps) === JSON.stringify(want), steps.slice(0, 6));
  const off = [];
  for (let i = 0; i < shown + 1; i++) {
    const s = run('__etest.sel'), t = run('__etest.top'), r = run('__etest.rows');
    if (s < t || s >= t + r) off.push([s, t, r]);
    tapDown();
  }
  check('the filtered selection stays on screen', off.length === 0, off.slice(0, 4));
  run('__etest.search(""); __etest.setCategory("ROOMS"); __etest.pick(0);');
  const rooms = run('__etest.shown');
  for (let i = 0; i < rooms + 1; i++) tapDown();
  check('a category steps and wraps inside its own list', run('__etest.sel') === (rooms + 1) % rooms, run('__etest.sel'));
  run('__etest.setCategory("ALL"); __etest.search("");');
  check('the full list comes back after the filter', run('__etest.shown') === run('__etest.count'));
});

scenario('the highlighted event is the one that launches', () => {
  boot();
  run('__devEvents.register({ id: "zzpick", name: "ZZ PICK", kind: "EVENT", desc: "A pick test.", enter: () => { window.__zzpicked = true; }, chance: 1 });');
  run('__etest.openMenu();');
  const at = run('__etest.all.indexOf("zzpick")');
  check('the pick test event is listed', at >= 0, at);
  run('__etest.pick(' + at + ');');
  check('the highlighted row is that event', run('__etest.list[__etest.sel].id') === 'zzpick', run('__etest.list[__etest.sel].id'));
  run('just.Enter = true;');
  tick(2);
  check('the highlighted event launched', run('window.__zzpicked') === true);
  check('the history names the same event', run('__etest.history("zzpick").ok') === true);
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

scenario('the Undead Disco opens its own room, not an older made room', () => {
  boot();
  // a normal hidden room is visited first, as it can be in a real run: its
  // room stays made and kept on the level after the knight walks out
  run('__secret.enterKind("ordinary");');
  tick(2);
  const first = run('GAME.level.def.name');
  check('the first room is the ordinary hidden room', first === 'The Hidden Room', first);
  run('__secret.leave();');
  tick(2);

  run('__etest.openMenu();');
  const ok = run('__etest.trigger("disco")');
  tick(2);
  const out = run('({ level: GAME.level.def.name, active: __disco.active, secret: __secret.active, enemies: GAME.enemies.length, music: __disco.music.on, crowd: __disco.dancers, mode: GAME.mode })');
  check('the disco trigger reports success', ok === true && out.secret === true, { ok, out });
  check('the room that loads is the disco', out.level === 'The Undead Disco' && out.active === true, out);
  check('the disco environment comes with it', out.crowd >= 10 && out.enemies === 0 && run('__disco.crowd.some(c => c.style === "dj")') === true, out);
  run('render();');

  // the same trigger again, now with two made rooms on the level
  run('__etest.returnToRun();');
  tick(2);
  run('__etest.openMenu();');
  const again = run('__etest.trigger("disco")');
  tick(2);
  const out2 = run('({ level: GAME.level.def.name, active: __disco.active, music: __disco.music.on, crowd: __disco.dancers })');
  check('a second disco trigger is the disco again', again === true && out2.level === 'The Undead Disco' && out2.active === true && out2.crowd >= 10, out2);
  run('__etest.returnToRun();');
  tick(2);
});

scenario('the Aquarium and Poker open their own rooms, not an older room', () => {
  boot();
  // leave a made Poker room on the level, as a real visit can
  run('__secret.enterKind("poker");');
  tick(2);
  check('the older room is Poker', run('__poker.room !== null') === true && run('__secret.active') === true, run('__poker.room'));
  run('__secret.leave();');
  tick(2);

  run('__etest.openMenu();');
  const ok = run('__etest.trigger("aquarium")');
  tick(2);
  const a = run('({ level: GAME.level.def.name, aqua: __aquarium.active, poker: __poker.room !== null, secret: __secret.active })');
  check('the Aquarium trigger reports success', ok === true && a.secret === true, { ok, a });
  check('the Aquarium opens the Aquarium', a.level === 'The Underground Aquarium' && a.aqua === true && a.poker === false, a);
  const aEnv = run('({ fish: !!__aquarium.fish, plaques: __aquarium.plaques.length, enemies: GAME.enemies.length })');
  check('the Aquarium gameplay is present', aEnv.fish === true && aEnv.plaques === 4 && aEnv.enemies === 0, aEnv);
  run('__etest.returnToRun();');
  tick(2);

  // now leave a made Aquarium room, then test Poker
  run('__secret.enterKind("aquarium");');
  tick(2);
  check('the older room is the Aquarium', run('__aquarium.active') === true, run('GAME.level.def.name'));
  run('__secret.leave();');
  tick(2);

  run('__etest.openMenu();');
  const ok2 = run('__etest.trigger("poker")');
  tick(2);
  const p = run('({ level: GAME.level.def.name, aqua: __aquarium.active, poker: __poker.room !== null, secret: __secret.active })');
  check('the Poker trigger reports success', ok2 === true && p.secret === true, { ok: ok2, p });
  check('the Poker opens Poker', p.poker === true && p.aqua === false && p.level === 'The Hidden Room', p);
  const pEnv = run('({ seats: __poker.seats.length, room: __poker.room !== null, enemies: GAME.enemies.length })');
  check('the Poker gameplay is present', pEnv.seats === 4 && pEnv.room === true && pEnv.enemies === 0, pEnv);
  run('__etest.returnToRun();');
  tick(2);
});

scenario('natural room rolls route to the right room', () => {
  boot();
  run('window.__roomRolls = { concert: __concert.roll, poker: __poker.roll, devroom: __devroom.roll };');
  run('__concert.roll = () => false; __poker.roll = () => false; __devroom.roll = () => false; var R = Math.random; Math.random = () => 0.005; __secret.addDoor(712); GAME.player.x = 712; just.KeyE = true; __tick(1/60); Math.random = R;');
  const a = run('({ level: GAME.level.def.name, aqua: __aquarium.active, poker: __poker.room !== null, secret: __secret.active })');
  check('a natural Aquarium roll opens the Aquarium', a.level === 'The Underground Aquarium' && a.aqua === true && a.poker === false, a);
  run('__secret.leave();');
  tick(2);

  run('__poker.roll = window.__roomRolls.poker; var R2 = Math.random; Math.random = () => 0.005; __secret.addDoor(1400); GAME.player.x = 1400; just.KeyE = true; __tick(1/60); Math.random = R2;');
  const p = run('({ level: GAME.level.def.name, aqua: __aquarium.active, poker: __poker.room !== null, secret: __secret.active })');
  check('a natural Poker roll opens Poker', p.level === 'The Hidden Room' && p.poker === true && p.aqua === false, p);
  run('__secret.leave();');
  tick(2);
  run('__concert.roll = window.__roomRolls.concert; __poker.roll = window.__roomRolls.poker; __devroom.roll = window.__roomRolls.devroom;');
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL EVENT MENU CHECKS PASSED');
