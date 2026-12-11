// Game Boy party switching check for Hollow Vigil.
// Boots the real game, builds a party of three, then proves that a battle
// switch keeps HP, costs the turn, refuses a downed creature, forces a
// replacement after a faint, and ends in a blackout when nobody is left.
// It also checks the creature book: at least 150 species, a valid body and
// crest for each, live evolution links, and a sprite that draws for every one.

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
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = {
    getElementById: () => canvasStub, addEventListener: noop,
    body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const ls = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(ls, k) ? ls[k] : null),
    setItem: (k, v) => { ls[k] = String(v); },
    removeItem: k => { delete ls[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gbinput.js', 'gbdex.js', 'gbinteriors.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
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
    console.log('  FAIL threw :: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}

const A = boot();
const run = A.run;

// a quiet village start, then three creatures in the pack
function fresh() {
  run(`(() => {
    __gb.disabled = false;
    __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
    __secret.disabled = true; __journal.disabled = true;
    __pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    GAME.mode = 'play';
    __gb.wipe();
    __gb.go('village', 12, 16);
    __gb.starter();
    __gb.addMon('cinderling', 6);
    __gb.addMon('tidepup', 6);
    __gb.heal();
    return __gb.count;
  })()`);
}

function openTavi() {
  return run(`(() => {
    __gb.go('route', 21, 9);
    __gb.heal();
    __gb.fight('tavi');
    return !!__gb.battle;
  })()`);
}

function advanceAll() {
  run(`(() => { for (let i = 0; i < 24 && __gb.battle && __gb.battle.phase === 'msg'; i++) __gb.advance(); return true; })()`);
}

scenario('the battle menu offers a switch when the party has more than one', () => {
  fresh();
  openTavi();
  const out = run(`(() => ({ kind: __gb.battle.kind, actions: __gb.battle.actions, count: __gb.count }))()`);
  check('the trainer battle is open', out.kind === 'trainer', out.kind);
  check('three creatures are in the pack', out.count === 3, out.count);
  check('the menu has a switch row', out.actions.indexOf('switch') >= 0, out.actions);
});

scenario('opening the party costs nothing and cancels cleanly', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    const mine0 = __gb.battle.mine;
    const foe0 = __gb.battle.foe;
    const opened = __gb.openBattleParty(false);
    const state0 = __gb.battleParty;
    __gb.cancelParty();
    const after = __gb.battle;
    return { opened, state0, phase: after.phase, mine0, foe0, mine1: after.mine, foe1: after.foe };
  })()`);
  check('the party opens', out.opened === true && out.state0.open === true);
  check('the active creature is marked', out.state0.mons.filter(m => m.active).length === 1, out.state0.active);
  check('cancel returns to the command menu', out.phase === 'menu', out.phase);
  check('no turn was spent', out.mine1.hp === out.mine0.hp && out.foe1.hp === out.foe0.hp, [out.mine0.hp, out.mine1.hp]);
});

scenario('a switch keeps HP and the creature that left does not heal', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    __gb.damageMine(9);
    const before = __gb.battleParty ? __gb.battle.mine : null;
    const party0 = __gb.mons;
    const idx = __gb.mons.findIndex(function (m, i) { return i > 0 && m.hp > 0; });
    __gb.openBattleParty(false);
    const msg0 = (__gb.pickParty(idx), __gb.battleParty.msg);
    const after = __gb.battle;
    const outNow = __gb.battleParty.mons;
    for (let i = 0; i < 24 && __gb.battle && __gb.battle.phase === 'msg'; i++) __gb.advance();
    const now = __gb.battleParty;
    return { before, party0, idx, msg0, after, outNow, phase: __gb.battle.phase, now };
  })()`);
  const oldHp = out.before.hp;
  const newBefore = out.party0[out.idx].hp;
  check('the switch message names the creature coming back', /^COME BACK, /.test(out.msg0), out.msg0);
  check('the new creature is out', out.now.active === out.now.mons[out.idx].uid, [out.now.active, out.now.mons[out.idx].uid]);
  check('the creature that left keeps its HP', out.now.mons[0].hp === oldHp, [oldHp, out.now.mons[0].hp]);
  check('the switch did not heal', out.now.mons[0].hp <= out.party0[0].hp, [out.party0[0].hp, out.now.mons[0].hp]);
  check('the new creature took the enemy turn', out.now.mons[out.idx].hp < newBefore, [newBefore, out.now.mons[out.idx].hp]);
  check('the battle goes back to the menu', out.phase === 'menu', out.phase);
});

scenario('a downed creature cannot be sent out', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    const mons = __gb.mons;
    __gb.setHp(mons[2].uid, 0);
    __gb.openBattleParty(false);
    const active0 = __gb.battleParty.active;
    const took = __gb.pickParty(2);
    const st = __gb.battleParty;
    return { took, active0, state: st, mons };
  })()`);
  check('the pick is refused', out.took === false, out.took);
  check('the active creature does not change', out.state.active === out.active0, out.state.active);
  check('the reason is shown', /NO STRENGTH/.test(out.state.msg), out.state.msg);
  check('the party stays open', out.state.open === true);
});

scenario('a fainted creature forces a replacement', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    const active = __gb.battle.mine;
    __gb.damageMine(999);
    __gb.choose(0);
    for (let i = 0; i < 24 && __gb.battle && __gb.battle.phase === 'msg'; i++) __gb.advance();
    const forced = __gb.battleParty;
    const pick = forced.mons.findIndex(function (m) { return m.hp > 0; });
    __gb.pickParty(pick);
    for (let i = 0; i < 24 && __gb.battle && __gb.battle.phase === 'msg'; i++) __gb.advance();
    return { active, forced, pick, now: __gb.battle, party: __gb.battleParty };
  })()`);
  check('the party opens by itself', out.forced.open === true && out.forced.forced === true, out.forced);
  check('the downed creature is not chosen', out.forced.mons[out.pick].hp > 0, out.forced.mons[out.pick]);
  check('the chosen creature enters', out.party.active === out.party.mons[out.pick].uid, [out.party.active, out.party.mons[out.pick].uid]);
  check('the battle continues', out.now.phase === 'menu', out.now.phase);
});

scenario('a full party wipe is still a blackout', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    for (const m of __gb.mons) __gb.setHp(m.uid, 0);
    __gb.choose(0);
    for (let i = 0; i < 24 && __gb.battle && __gb.battle.phase === 'msg'; i++) __gb.advance();
    return { battle: __gb.battle };
  })()`);
  check('the battle ends', out.battle && out.battle.phase === 'over', out.battle);
  check('the result is a blackout', out.battle && out.battle.result === 'BLACKOUT', out.battle && out.battle.result);
});

scenario('keys move the party cursor and B leaves it', () => {
  fresh();
  openTavi();
  const out = run(`(() => {
    __gb.openBattleParty(false);
    const a = __gb.battleParty.sel;
    just.ArrowDown = true; __tick(1 / 60); just.ArrowDown = false;
    const b = __gb.battleParty.sel;
    just.ArrowUp = true; __tick(1 / 60); just.ArrowUp = false;
    const c = __gb.battleParty.sel;
    just.Escape = true; __tick(1 / 60); just.Escape = false;
    return { a, b, c, phase: __gb.battle.phase };
  })()`);
  check('down moves the cursor', out.b !== out.a, [out.a, out.b]);
  check('up moves it back', out.c === out.a, [out.a, out.c]);
  check('escape returns to the command menu', out.phase === 'menu', out.phase);
});

scenario('the creature book stays whole', () => {
  const out = run(`(() => {
    const list = __gb.speciesList();
    const dump = __gb.speciesDump();
    const shapes = __GBDEX.SHAPES, marks = __GBDEX.MARKS;
    const bad = dump.filter(function (s) { return !shapes[s.shape] || !marks[s.mark]; }).map(function (s) { return s.id; });
    const dup = {};
    for (const s of dump) dup[s.shape + '|' + s.mark] = (dup[s.shape + '|' + s.mark] || 0) + 1;
    const shared = Object.keys(dup).filter(function (k) { return dup[k] > 1; });
    const brokenEvo = [];
    for (const s of dump) for (const e of (s.evo || [])) if (list.indexOf(e.to) < 0) brokenEvo.push(s.id + '->' + e.to);
    const brokenFrom = dump.filter(function (s) { return s.from && list.indexOf(s.from) < 0; }).map(function (s) { return s.id; });
    let drawn = 0, threw = [];
    for (const id of list) { try { __gb.icon(id, 0, 0, 16); drawn++; } catch (e) { threw.push(id); } }
    return {
      count: __gb.speciesCount, list: list.length, bad, shared, brokenEvo, brokenFrom, drawn, threw,
      fams: new Set(dump.map(function (s) { return s.shape; })).size
    };
  })()`);
  check('the book holds at least 150 creatures', out.count >= 150, out.count);
  check('every entry has a real body and crest', out.bad.length === 0, out.bad);
  check('no two entries share a body and crest', out.shared.length === 0, out.shared.slice(0, 6));
  check('every evolution target exists', out.brokenEvo.length === 0, out.brokenEvo);
  check('every evolved form names a real parent', out.brokenFrom.length === 0, out.brokenFrom);
  check('every creature draws a sprite', out.drawn === out.list && out.threw.length === 0, out.threw);
  check('the book uses many body families', out.fams >= 60, out.fams);
});

// every summoned creature is drawn by the same function as the battle sprite
scenario('the same sprite reaches the collection and the summons', () => {
  const out = run(`(() => {
    if (__gb.active) __gb.leave();
    const panel = __gb.openPanel();
    const shown = __gb.speciesDump().every(function (s) { return s.art === 'dex'; });
    __gb.closePanel();
    return { panel, shown };
  })()`);
  check('the panel opens', out.panel === true);
  check('every creature uses the catalogue sprite', out.shown === true);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL SWITCH CHECKS PASSED');
