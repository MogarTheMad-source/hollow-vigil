// Universal summon test for Hollow Vigil.
// One panel for companions and caught creatures, driven by keyboard, pad and
// touch, with Player 1 and Player 2 keeping their own call.
// Run: node tools/summontest.js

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
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'art3.js', 'itemart.js', 'terrain.js', 'packs.js',
  'shop.js', 'bosshud.js', 'weaponskin.js', 'keymap.js', 'menu.js', 'runs.js',
  'theme.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js',
  'hazards.js', 'gbdex.js', 'gameboy.js', 'chest.js', 'bride.js', 'summon.js'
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}

const run = code => vm.runInContext(code, sandbox);
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };
const key = (name, n = 1) => {
  run(`just.${name} = true;`);
  tick(n);
  run(`just.${name} = false;`);
};
const probe = () => run('__summon.probe()');

// a real pad, so the D-pad and RB are tested the way a player holds them
const pad = { connected: true, id: 'Xbox Controller', index: 0, mapping: 'standard', axes: [0, 0],
  buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
sandbox.__pads.push(pad);
function pressBtn(i) { pad.buttons[i].pressed = true; pad.buttons[i].value = 1; }
function releaseBtn(i) { pad.buttons[i].pressed = false; pad.buttons[i].value = 0; }
function tapBtn(i) { tick(2); pressBtn(i); tick(1); releaseBtn(i); tick(2); }

// a stand-in for the hoard dragon: this file tests the panel, not the fight
const MOCK_DRAGON = `
  window.__dragon = {
    friend: true, used: false, ally: null,
    summon() { if (!this.ally) this.ally = { x: GAME.player.x - 26, y: GAME.player.y, w: 16, h: 16 }; return true; },
    dismiss() { this.ally = null; return true; }
  };
`;

function boot() {
  run('startNewGame(); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  run('if (window.__gb) __gb.wipe();');
  run(MOCK_DRAGON);
  run('GAME.player.x = 420;');
  tick(4);
  run('__summon.reset();');
}

// ---------------------------------------------------------------- keyboard
scenario('the keyboard: Q opens, Q scrolls, E chooses, R calls, F sends home', () => {
  boot();
  run('window.__bride.setCompanion(true);');
  tick(2);
  const list = run('__summon.list');
  check('both companions are listed', list.length === 2 && list[0] === 'dragon', list);
  check('nothing is called at the start', probe().active === '', probe());

  run('GAME.run.flasks = 3; GAME.player.hp = 20;');
  key('KeyQ');
  let p = probe();
  check('Q opens the panel', p.open === true, p);
  check('the game pauses while it is open', p.mode === 'summon', p);
  check('Q does not drink a flask', run('GAME.run.flasks') === 3, run('GAME.run.flasks'));

  key('KeyQ');
  p = probe();
  check('Q scrolls to the next summon', p.pick === 'beatrix', p);

  key('KeyQ');
  p = probe();
  check('Q wraps around the list', p.pick === 'dragon', p);

  key('KeyE');
  p = probe();
  check('E closes the panel', p.open === false && p.mode === 'play', p);
  check('E keeps the choice', run('__summon.chosen') === 'dragon', run('__summon.chosen'));
  check('E summons nothing', p.active === '' && run('window.__dragon.ally') === null, p);

  key('KeyR');
  p = probe();
  check('R calls the chosen summon', p.active === 'dragon' && !!run('window.__dragon.ally'), p);

  key('KeyF');
  p = probe();
  check('F sends it home', p.active === '' && run('window.__dragon.ally') === null, p);

  key('KeyR');
  check('R calls it back', probe().active === 'dragon', probe());

  // escape leaves the body alone
  key('KeyQ');
  check('the panel opens again', probe().open === true);
  key('Escape');
  p = probe();
  check('Escape closes the panel', p.open === false && p.mode === 'play', p);
  check('Escape leaves the summoned body alone', p.active === 'dragon' && !!run('window.__dragon.ally'), p);

  // a held Q keeps stepping without closing or racing off the list
  key('KeyR');                                    // it is already out, so this sends it home
  run('__summon.dismiss();');
  key('KeyQ');
  run('just.KeyQ = true; keys.KeyQ = true;');
  tick(60);
  run('just.KeyQ = false; keys.KeyQ = false;');
  p = probe();
  check('a held Q keeps the panel open', p.open === true, p);
  check('a held Q lands on a real summon', run('__summon.list').indexOf(p.pick) >= 0, p);
  key('Escape');
});

// ---------------------------------------------------------------- pad
scenario('the pad: D-pad UP opens and scrolls, RB calls, B closes', () => {
  boot();
  run('window.__bride.setCompanion(true);');
  tick(2);
  tapBtn(12);
  let p = probe();
  check('D-pad UP opens the panel', p.open === true && p.mode === 'summon', p);
  tapBtn(12);
  p = probe();
  check('D-pad UP scrolls the summons', p.pick === 'beatrix', p);
  tapBtn(12);
  check('D-pad UP comes back around', probe().pick === 'dragon', probe());
  tapBtn(13);
  check('D-pad down scrolls back', probe().pick === 'beatrix', probe());
  tapBtn(5);                                       // RB
  p = probe();
  check('RB calls the highlighted summon', p.active === 'beatrix' && !!run('__bride.ally'), p);
  tapBtn(1);                                       // B closes
  p = probe();
  check('B closes the panel and the call stays', p.open === false && p.mode === 'play' && p.active === 'beatrix', p);
  run('__summon.dismiss();');
  tapBtn(5);
  p = probe();
  check('RB also calls from play', p.active === 'beatrix', p);
});

// ---------------------------------------------------------------- creatures
scenario('caught creatures join the same list', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("emberling", 9); __gb.addMon("mossling", 6);');
  tick(2);
  const list = run('__summon.list');
  const rows = run('__summon.rosterFor(1)');
  check('the companions and the creatures share one list', list.length === 4 && list[0] === 'dragon', list);
  const creates = rows.filter(r => r.kind === 'creature');
  check('the creature rows are the caught ones', creates.length === 2 && creates[0].lv === 9, creates);
  check('a creature shows its name, level and ability',
    creates[0].kind === 'creature' && !!creates[0].label && !!creates[0].ability, creates[0]);

  key('KeyQ');                                     // open on the dragon
  key('KeyQ');                                     // dragon -> beatrix
  key('KeyQ');                                     // beatrix -> first creature
  const picked = probe().pick;
  check('Q reaches a creature', picked.indexOf('gb:') === 0, picked);
  key('KeyE');
  check('E chooses it without calling', probe().active === '' && !run('__gb.ally'), probe());
  key('KeyR');
  const p = probe();
  check('R calls the creature', p.active === picked && !!run('__gb.allyOf(1)'), p);
  check('the creature is a real body in the world',
    run('!!window.__summon.body("' + picked + '")') === true, p);
  run('GAME.enemies = [createEnemy("husk", GAME.player.x + 50, GAME.level.groundY, 0)];');
  const hp = run('GAME.enemies[0].hp');
  tick(120);
  check('the creature fights for the knight', run('GAME.enemies.length === 0 || GAME.enemies[0].hp < ' + hp) === true,
    run('GAME.enemies.length ? GAME.enemies[0].hp : 0'));

  // one body at a time: a companion send the creature home, and back
  run('__summon.summon("dragon");');
  tick(2);
  check('a companion replaces the creature cleanly', run('!__gb.allyOf(1)') === true && !!run('window.__dragon.ally'));
  check('only one body is active', probe().active === 'dragon', probe());
  run('__summon.summon("' + picked + '");');
  tick(2);
  check('the creature comes back and the companion goes', run('!window.__dragon.ally') === true && !!run('__gb.allyOf(1)'));

  // a dismissed creature stays in the collection
  const before = run('__gb.count');
  key('KeyF');
  check('F sends the creature home', run('!__gb.allyOf(1)') === true, probe());
  check('the collection keeps it', run('__gb.count') === before, run('__gb.count'));
  check('it is still selectable', run('__summon.list').indexOf(picked) >= 0, run('__summon.list'));
});

scenario('an evolved creature is shown as what it is now', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("emberling", 9);');
  tick(2);
  const id = run('__summon.list.filter(x => x.indexOf("gb:") === 0)[0]');
  const old = run('__gb.monInfo(' + id.slice(3) + ')');
  run('__gb.levelUp(20); __gb.evolveNow();');
  const now = run('__gb.monInfo(' + id.slice(3) + ')');
  check('the creature evolved', now.sp !== old.sp, [old.sp, now.sp]);
  const row = run('__summon.rosterFor(1).filter(r => r.id === "' + id + '")[0]');
  check('the list shows the evolved name', row.label === now.name, [row.label, now.name]);
  check('the list shows the evolved level and health', row.lv === now.lv && row.hp === now.hp, row);
  check('the evolved ability is shown', row.ability === now.abilityText, [row.ability, now.abilityText]);
  run('__summon.select("' + id + '"); __summon.summon("' + id + '");');
  check('the evolved form answers', run('__gb.allyOf(1)').sp === now.sp, run('__gb.allyOf(1)'));
});

scenario('a caught creature can be called before the world boss falls', () => {
  boot();
  run('__gb.wipe(); __gb.addMon("mossling", 5);');
  tick(1);
  check('the boss is still unbeaten', run('__gb.grunt') === false, run('__gb.grunt'));
  check('menu travel is still locked', run('__gb.unlocked') === false, run('__gb.unlocked'));
  check('the creature is in the ready list at once', run('__summon.list').filter(x => x.indexOf('gb:') === 0).length === 1, run('__summon.list'));
  const rows = run('__summon.rosterFor(1)');
  check('the creature is shown unlocked', rows.some(r => r.kind === 'creature' && r.locked === false), rows);
  run('__summon.summon("gb:" + __gb.mons[0].uid);');
  check('the captured creature answers', !!run('__gb.allyOf(1)') && run('__summon.active').indexOf('gb:') === 0, probe());
  run('__summon.dismiss("gb:" + __gb.mons[0].uid, 1);');
});

// ---------------------------------------------------------------- co-op
scenario('two knights, two summons', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("mossling", 6); __gb.addMon("emberling", 7);');
  tick(2);
  run('window.__coop.startLocal();');
  tick(2);
  check('Player 2 is in the world', run('!!GAME.p2') === true);

  const mine = run('__summon.list.filter(x => x.indexOf("gb:") === 0)');
  const theirs = run('__summon.listFor(2).filter(x => x.indexOf("gb:") === 0)');
  check('both players see the creatures', mine.length === 2 && theirs.length === 2, [mine, theirs]);
  check('Player 2 cannot take a companion body', run('__summon.listFor(2).indexOf("dragon")') === -1, run('__summon.listFor(2)'));

  // Player 2 opens their own panel with their own pad
  run('__summon.padUp(2);');
  let p = probe();
  check('Player 2 opens their own panel', p.open === true && p.who === 2, p);
  run('__summon.padSummon(2);');
  tick(2);
  check('Player 2 calls their own creature', run('!!__gb.allyOf(2)') === true && run('!!__gb.allyOf(1)') === false,
    [run('__gb.allyOf(1)'), run('__gb.allyOf(2)')]);
  check('Player 1 still has no summon', run('__summon.active') === '', probe());

  // Player 1's own call does not replace Player 2's
  run('__summon.closePanel(); __summon.select("dragon"); __summon.summon("dragon");');
  tick(2);
  check('Player 1 calls a companion beside Player 2', run('!!window.__dragon.ally') === true, probe());
  check('Player 2 keeps their creature', run('!!__gb.allyOf(2)') === true, run('__gb.allyOf(2)'));
  check('the two bodies are different', run('__summon.active') !== run('__summon.active2'), [run('__summon.active'), run('__summon.active2')]);

  // Player 1's panel cannot be taken over by Player 2
  run('__summon.openPanel(1);');
  run('__summon.padUp(2); __summon.padSummon(2);');
  check('Player 2 cannot drive the panel of Player 1', probe().who === 1, probe());
  run('__summon.closePanel();');

  // sending one home leaves the other
  run('__summon.dismiss(null, 2);');
  tick(2);
  check('Player 2 can send their creature home alone', run('!__gb.allyOf(2)') === true && run('!!window.__dragon.ally') === true);
});

// ---------------------------------------------------------------- trips
scenario('the choice and the body survive a level and a reload', () => {
  boot();
  run('__gb.forceGrunt(); __gb.addMon("mossling", 8);');
  tick(2);
  const id = '__summon.list.filter(x => x.indexOf("gb:") === 0)[0]';
  run('__summon.select(' + id + '); __summon.summon(' + id + ');');
  tick(2);
  check('the creature is out', run('!!__gb.allyOf(1)') === true);
  const chosen = run('__summon.chosen');

  run('loadLevel(1, true); GAME.mode = "play";');
  tick(20);
  check('the choice stays over a level change', run('__summon.chosen') === chosen, run('__summon.chosen'));
  check('the body comes along', run('!!__gb.allyOf(1)') === true, run('__gb.allyOf(1)'));

  run('__save.save(1); __save.loadSlot(1); GAME.mode = "play";');
  tick(20);
  check('the choice survives a save and load', run('__summon.chosen') === chosen, run('__summon.chosen'));
  check('the body is back after a load', run('!!__gb.allyOf(1)') === true, run('__gb.allyOf(1)'));
  check('the creature kept its level', run('__gb.monInfo(__gb.mons[0].uid).lv') === 8, run('__gb.monInfo(__gb.mons[0].uid).lv'));
  check('the collection is not reset', run('__gb.count') === 1, run('__gb.count'));
});

console.log('\n' + (failures ? failures + ' FAILED' : 'ALL SUMMON CHECKS PASSED'));
process.exit(failures ? 1 : 0);
