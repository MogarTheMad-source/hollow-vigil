// Developer menu test for Hollow Vigil.
// Boots the whole game, then checks the event registry, the menu, every
// trigger/exit, the separate test save, the reset, the journal/reward/ally
// actions, the auto-registration of a future event and the pad combo.
// Run: node tools/devmenutest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot(seed) {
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
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }),
    focus: noop
  };
  const el = () => ({
    style: {}, classList: { add: noop, remove: noop, contains: () => false },
    setAttribute: noop, addEventListener: noop, appendChild: noop, remove: noop,
    textContent: '', id: '', type: '', blur: noop, focus: noop
  });
  const body = {
    dataset: {},
    classList: { add: noop, remove: noop, contains: () => false },
    appendChild: noop
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: id => (id === 'game' ? canvasStub : null),
    createElement: el,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop,
    head: { appendChild: noop },
    body,
    documentElement: el(),
    fullscreenElement: null
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [] };
  sandbox.matchMedia = () => ({ matches: false, addEventListener: noop });
  sandbox.location = { href: 'http://localhost/' };
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; },
    key: i => Object.keys(ls)[i] || null,
    get length() { return Object.keys(ls).length; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'terrain.js',
    'art.js', 'art2.js', 'weaponskin.js', 'art3.js', 'itemart.js', 'packs.js', 'shop.js',
    'bosshud.js', 'touch.js', 'keymap.js', 'menu.js', 'runs.js', 'theme.js', 'pc.js',
    'gamepad.js', 'rift.js', 'past.js', 'firearms.js', 'terminator.js', 'backdrops.js',
    'spells.js', 'valhalla.js', 'quips.js', 'helmets.js', 'save.js', 'coop.js', 'hazards.js',
    'summon.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js',
    'padmap.js', 'gameboy.js', 'mimic.js', 'giant.js', 'kraken.js', 'pelican.js', 'secret.js',
    'journal.js', 'bride.js', 'pausemenu.js', 'tuning.js', 'leprechaun.js',
    'concert.js', 'fnaf.js', 'lunar.js', 'poker.js', 'devroom.js', 'aquarium.js',
    'disco.js', 'fortune.js', 'mirror.js', 'ghost.js', 'dragonball.js', 'temple.js',
    'pizza.js', 'rancor.js', 'godzilla.js', 'fish.js', 'wasteland.js', 'bard.js',
    'kidnap.js', 'heaven.js', 'hawaiian.js', 'devmenu.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, ls, run: code => vm.runInContext(code, sandbox) };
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
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

const A = boot();
const run = A.run;
const ls = A.ls;

// stop every event module that is still open, so the next trigger starts from
// a clean level. A test that only reads the registry would pass while an event
// silently refused to start, so this must be honest.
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
const fresh = (level) => run(`(() => {
  GAME.devTest = false;
  const stops = ${JSON.stringify(STOP)};
  for (const k of Object.keys(stops)) {
    const a = window[k];
    if (a && typeof a[stops[k]] === 'function') { try { a[stops[k]](); } catch (err) { /* optional */ } }
  }
  for (const n of ['__clover', '__dragon', '__pirates', '__hell', '__west', '__ufo', '__sea',
    '__secret', '__rift', '__past', '__hunter', '__valhalla', '__bride', '__gb', '__shop',
    '__mimic', '__giant', '__kraken', '__pelican', '__fish', '__pizza', '__wasteland',
    '__bard', '__temple', '__journal', '__hz']) {
    if (window[n]) window[n].disabled = true;
  }
  startNewGame();
  GAME.run.mimic = 'none';
  GAME.run.giant = 'none';
  GAME.run.kraken = 'none';
  GAME.run.pelican = 'none';
  loadLevel(${level === undefined ? 0 : level}, true);
  GAME.mode = 'play';
  return true;
})()`);

scenario('registry and normal odds', () => {
  const ids = run('__dev.events.map(e => e.id)');
  for (const id of ['rift', 'past', 'hunter', 'pirates', 'hell', 'dragon', 'west', 'ufo', 'sea',
    'gb', 'secret', 'bride', 'mimic', 'giant', 'kraken', 'pelican', 'clover', 'valhalla',
    'hazards', 'coop']) {
    check('registry has ' + id, ids.includes(id));
  }
  for (const id of ['blackbeard', 'hellwarden', 'hoarddragon', 'billy', 'alienqueen',
    'aquaman', 'mimicking', 'ancientgiant', 'krakenboss', 'elitezealot', 'kingclover', 'thor',
    'odin', 'gymleader', 'champion', 'bride1', 'bride2', 'bride3', 'bride4', 'bride5']) {
    check('registry has boss ' + id, ids.includes(id));
  }
  check('registry is complete', ids.length >= 40, ids.length);
  check('every id is unique', new Set(ids).size === ids.length, ids.filter((id, i) => ids.indexOf(id) !== i));
  const names = run('__dev.events.map(e => e.name)');
  check('every display name is used once', new Set(names).size === names.length, names.filter((n, i) => names.indexOf(n) !== i));
  check('the room double entries are gone', !ids.includes('otherknight') && !ids.includes('lonelyghost'), ids);
  check('the identical hunter boss row is gone', !ids.includes('silverman'), ids);
  check('the kidnapping is registered', ids.includes('kidnap'));
  check('the auto-registered events keep their ids', ['fish', 'pizza', 'wasteland', 'bard'].every(id => ids.includes(id)), ids);
  check('menus and systems are not events', !ids.includes('keep') && !ids.includes('ng'), ids);
  check('rift odds', run('__rift.chance') === 0.15);
  check('past odds', run('__past.chance') === 0.10);
  check('hunter odds', run('__hunter.chance') === 0.01);
  check('pirate odds', run('__pirates.chance') === 0.10);
  check('hell odds', run('__hell.chance') === 0.01);
  check('hoard odds', run('__dragon.chance') === 0.03);
  check('west odds', run('__west.chance') === 0.03);
  check('ufo odds', run('__ufo.chance') === 0.01);
  check('sea odds', run('__sea.chance') === 0.01);
  check('gb odds', run('__gb.chance') === 0.01);
  check('secret odds', run('__secret.chance') === 0.45);
  check('bride odds', run('__bride.chance') === 0.01);
  check('mimic odds', run('__mimic.chance') === 0.01);
  check('giant odds', run('__giant.chance') === 0.01);
  check('kraken odds', run('__kraken.chance') === 0.01);
  check('pelican odds', run('__pelican.chance') === 0.01);
  check('clover odds', run('__clover.chance') === 0.01);
  check('valhalla odds', run('__valhalla.RATE_DEATH') === 0.01 && run('__valhalla.RATE_BOSS') === 0.15);
});

scenario('menu opens and closes', () => {
  fresh(0);
  run('__dev.open()');
  check('menu mode', run('GAME.mode') === 'dev');
  check('menu flag', run('__dev.isOpen') === true);
  run('render()');
  check('menu draws', true);
  run('__dev.close()');
  check('menu closes to play', run('GAME.mode') === 'play');
  check('menu flag off', run('__dev.isOpen') === false);
});

scenario('every event triggers and exits', () => {
  const ids = run('__dev.events.map(e => e.id)');
  for (const id of ids) {
    fresh(0);
    const r = run(`(() => {
      let ret = false, err = null;
      try { ret = __dev.trigger(${JSON.stringify(id)}); } catch (e) { err = String(e && e.message || e); }
      const row = __dev.catalog.find(e => e.id === ${JSON.stringify(id)});
      return { ret, err, mode: GAME.mode, level: GAME.levelIndex, busy: __dev.busy, status: row && row.status, cur: __dev.current };
    })()`);
    check('trigger ' + id, r.ret === true, r);
    check('test mode ' + id, run('__dev.test') === true);
    run('__dev.exit()');
    check('exit ' + id, run('GAME.mode') === 'play');
    check('return level ' + id, run('GAME.levelIndex') === 0);
  }
});

scenario('separate test save', () => {
  run('__dev.reset()');
  fresh(0);
  run('GAME.devTest = false; __save.save()');
  const normal = ls['hv-save-v1'];
  check('normal save exists', !!normal);
  run('__dev.trigger("pelican")');
  run('__save.save()');
  check('normal save untouched', ls['hv-save-v1'] === normal);
  check('test save written', !!ls['hv-dev-save-v1']);
  run('__dev.reset()');
  check('normal save restored', ls['hv-save-v1'] === normal);
  check('test save removed', !ls['hv-dev-save-v1']);
  check('test mode off', run('__dev.test') === false);
});

scenario('reset restores permanent stores', () => {
  fresh(0);
  run('__helmets.reset(); __journal.reset()');
  const h0 = ls['hv-knight-v1'];
  const j0 = ls['hv-journal-v1'];
  run('__dev.trigger("clover")');
  run('__helmets.unlock("rift"); __journal.record(__journal.entries[0].id)');
  check('helmet store changed', ls['hv-knight-v1'] !== h0);
  check('journal store changed', ls['hv-journal-v1'] !== j0);
  run('__dev.reset()');
  check('helmet store restored', ls['hv-knight-v1'] === h0);
  check('journal store restored', ls['hv-journal-v1'] === j0);
});

scenario('journal, reward and ally actions', () => {
  fresh(0);
  run('__dev.trigger("pelican")');
  const ids = run('__dev.journalIds("pelican")');
  check('pelican has journal entries', ids.length >= 2, ids);
  const got = run('__dev.journal("pelican")');
  check('journal action records them', got.length === ids.length, got);
  const seen = run('__journal.seen');
  check('journal entries are seen', ids.every(id => seen.includes(id)), seen);

  fresh(0);
  run('__dev.trigger("clover")');
  run('__dev.reward("clover")');
  check('clover reward action', run('__clover.charm') === true || run('__clover.pal') === true);

  fresh(0);
  run('__dev.trigger("bride")');
  run('__dev.companion("bride")');
  check('bride ally action', run('__bride.companion') === true);
});

scenario('future events register automatically', () => {
  fresh(0);
  run('window.__futureEvent = { active: false, enter() { this.active = true; }, leave() { this.active = false; } };');
  run('__dev.open()');
  const ids = run('__dev.events.map(e => e.id)');
  check('auto scan finds it', ids.includes('futureEvent'));
  run('__dev.close()');
  run('__dev.trigger("futureEvent")');
  check('future event starts', run('__futureEvent.active') === true);
  run('__dev.exit()');
  check('future event exits', run('__futureEvent.active') === false);
});

scenario('pad combo opens the menu', () => {
  fresh(0);
  const mode = run(`(() => {
    const pad = { buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
    pad.buttons[4].pressed = pad.buttons[5].pressed = pad.buttons[9].pressed = true;
    navigator.getGamepads = () => [pad];
    update(1 / 60);
    return GAME.mode;
  })()`);
  check('LB+RB+Start opens', mode === 'dev');
  run('__dev.close(); navigator.getGamepads = () => [];');
});

scenario('test mode label and cleanup', () => {
  fresh(0);
  run('__dev.trigger("rift")');
  check('test mode is on', run('__dev.test') === true);
  run('render()');
  check('test render is safe', true);
  run('__dev.reset()');
  check('reset returns to title', run('GAME.mode') === 'title');
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL DEV MENU CHECKS PASSED');
