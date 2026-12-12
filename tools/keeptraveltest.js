// THE HOLLOW KEEP as a pause-menu home base, for Hollow Vigil.
// Steps out of a live level with the pause menu, changes gear at the Keep, and
// comes back to the same room, the same foes and the same party. Checks keys,
// pointer taps, the controller and a reloaded page.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'gamepad.js', 'pausemenu.js', 'keep.js'
];

function makeStore(seed) {
  const data = Object.assign({}, seed || {});
  const api = {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    key(i) { return Object.keys(data)[i]; },
    clear() { for (const k of Object.keys(data)) delete data[k]; }
  };
  Object.defineProperty(api, 'length', { get() { return Object.keys(data).length; } });
  return api;
}

function padState() {
  const buttons = [];
  for (let i = 0; i < 16; i++) buttons.push({ pressed: false, value: 0 });
  return { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
}

function page(ls, pad) {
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
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => (pad ? [pad] : []) };
  sandbox.document = {
    getElementById: () => canvasStub,
    addEventListener: noop,
    createElement: () => ({}),
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
}

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (info === undefined ? '' : ' :: ' + JSON.stringify(info))); }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) { failures++; console.log('  FAIL threw :: ' + e.message + '\n' + (e.stack || '').split('\n')[1]); }
}

const STORE = makeStore();

function start(level, slot) {
  const A = page(STORE);
  A.run(`__save.create(${slot || 1}); __save.loadSlot(${slot || 1}); loadLevel(${level | 0}, true); GAME.mode = 'play'; refreshStats();`);
  return A;
}

function pause(A) {
  A.run('just.Escape = true; __tick(1/60);');
}

function mark(A) {
  A.run(`window.__mark = { level: GAME.level, enemy: GAME.enemies[0] || null, run: GAME.run,
    player: GAME.player, x: GAME.player.x, y: GAME.player.y, hp: GAME.player.hp, mp: GAME.player.mp,
    items: GAME.run.inventory.length, enemies: GAME.enemies.length, gold: GAME.run.gold };`);
}

// ---------------------------------------------------------------- pause row
scenario('the pause menu offers the Keep on every level', () => {
  const A = start(0, 1);
  for (const lv of [0, 4, 9, 12]) {
    A.run(`loadLevel(${lv}, true); GAME.mode = 'play'; GAME.player.hp = 90; refreshStats();`);
    pause(A);
    const out = A.run('({ mode: GAME.mode, can: __pausemenu.canKeep, opts: __pausemenu.options(), box: __pausemenu.keepBox, dead: GAME.player && GAME.player.dead, boss: !!GAME.boss, level: !!GAME.level })');
    check('level ' + (lv + 1) + ' keeps the pause', out.mode === 'paused', out);
    check('level ' + (lv + 1) + ' shows the Keep row', out.can === true && out.opts.indexOf('keep') >= 0, out);
    check('level ' + (lv + 1) + ' keeps the old rows', out.opts[0] === 'resume' && out.opts[1] === 'menu', out.opts);
    check('level ' + (lv + 1) + ' has a big tap box', out.box.w >= 140 && out.box.h >= 18, out.box);
    A.run('GAME.mode = "play";');
  }

  // and the door really works on an early and a late level
  for (const lv of [0, 12]) {
    A.run(`loadLevel(${lv}, true); GAME.mode = 'play'; refreshStats();`);
    pause(A);
    A.run('just.KeyK = true; __tick(1/60);');
    check('level ' + (lv + 1) + ' travels for real', A.run('GAME.mode') === 'keep');
    A.run('just.KeyR = true; __tick(1/60);');
    check('level ' + (lv + 1) + ' comes back', A.run('GAME.mode === "play" && GAME.levelIndex === ' + lv));
  }
});

scenario('an active boss closes the door, a fallen one opens it', () => {
  const A = start(3, 2);
  A.run('GAME.boss = { dead: false, name: "TEST KING" }; GAME.mode = "play";');
  pause(A);
  check('the boss locks the Keep', A.run('__pausemenu.canKeep') === false);
  check('the row is not offered to the pad', A.run('__pausemenu.options().indexOf("keep")') < 0);
  A.run('just.KeyK = true; __tick(1/60);');
  check('K does nothing during the fight', A.run('GAME.mode') === 'paused', A.run('GAME.mode'));
  A.run('GAME.boss.dead = true;');
  check('a finished fight unlocks it', A.run('__pausemenu.canKeep') === true);
  A.run('GAME.player.dead = true;');
  check('a dying knight cannot travel', A.run('__pausemenu.canKeep') === false);
});

// ---------------------------------------------------------------- one trip
scenario('travel saves the exact road and returns to it', () => {
  const A = start(6, 3);
  A.run(`(() => {
    const p = GAME.player, lv = GAME.level;
    p.x = lv.spawn.x + 240; p.y = p.y - 30; p.hp = 63; p.mp = 41;
    GAME.run.gold = 321;
    GAME.run.inventory.push(makeItem('weapon', 6, 0.5));
    GAME.run.inventory[GAME.run.inventory.length - 1].uid = 99999;
    GAME.run.equipped.weapon = GAME.run.inventory[GAME.run.inventory.length - 1];
    GAME.corpses = [{ level: 2, x: 400, y: 280, items: [], gold: 5 }];
    GAME.enemies[0].hp = 17;
    lv.ember.used = true;
    lv.chests[0].opened = true;
    GAME.cam.x = 140;
    GAME.mode = 'play';
    return true;
  })()`);
  mark(A);
  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  const keep = A.run('({ mode: GAME.mode, open: __keep.isOpen, returning: __keep.returning, level: GAME.level, gold: GAME.run.gold, items: GAME.run.inventory.length })');
  check('K travels to the Keep', keep.mode === 'keep' && keep.open === true, keep);
  check('the Keep knows it owes a return', keep.returning === true && keep.level && keep.level.def.name === 'THE HOLLOW KEEP', keep);
  check('the pack and gold come along', keep.gold === 321 && keep.items === A.run('__mark.items'), keep);

  A.run('GAME.run.gold += 9;');
  A.run('__keep.cycleWeapon(1);');
  const swapped = A.run('GAME.run.equipped.weapon && GAME.run.equipped.weapon.uid');
  A.run('just.KeyR = true; __tick(1/60);');
  const back = A.run(`(() => ({
    mode: GAME.mode, level: GAME.level === __mark.level, samePlayer: GAME.player === __mark.player,
    x: GAME.player.x, y: GAME.player.y, hp: GAME.player.hp, mp: GAME.player.mp,
    gold: GAME.run.gold, run: GAME.run === __mark.run, items: GAME.run.inventory.length,
    enemies: GAME.enemies.length, enemy: GAME.enemies[0] === __mark.enemy, enemyHp: GAME.enemies[0].hp,
    corpses: GAME.corpses.length, cam: GAME.cam.x, ember: GAME.level.ember.used, chest: GAME.level.chests[0].opened,
    open: __keep.isOpen, returning: __keep.returning, dead: GAME.player.dead,
    weapon: GAME.run.equipped.weapon && GAME.run.equipped.weapon.uid
  }))()`);
  check('R returns to play', back.mode === 'play' && back.open === false && back.returning === false, back);
  check('the same level comes back', back.level === true, back);
  check('the same spot comes back', back.x === A.run('__mark.x') && back.y === A.run('__mark.y'), back);
  check('health and mana are untouched', back.hp === 63 && back.mp === 41, back);
  check('the live run is the same object', back.run === true && back.gold === 330, back);
  check('no item was duplicated', back.items === A.run('__mark.items'), back);
  check('the foes are the same foes', back.enemies === A.run('__mark.enemies') && back.enemy === true && back.enemyHp === 17, back);
  check('the room keeps its state', back.corpses === 1 && back.cam === 140 && back.ember === true && back.chest === true, back);
  check('the knight is alive and in play', back.dead === false, back);
  check('the gear chosen at the Keep comes home', back.weapon === swapped, { back, swapped });
});

// ---------------------------------------------------------------- repeats
scenario('repeated trips never duplicate a thing', () => {
  const A = start(2, 4);
  A.run('GAME.run.gold = 24;');
  mark(A);
  for (let i = 0; i < 3; i++) {
    pause(A);
    A.run('just.KeyK = true; __tick(1/60); just.KeyK = true; __tick(1/60);');
    const twice = A.run('__keep.visit()');
    check('trip ' + (i + 1) + ' ignores a second door', twice === false && A.run('GAME.mode') === 'keep');
    A.run('__keep.returnToGame();');
    const out = A.run('({ mode: GAME.mode, enemies: GAME.enemies.length, items: GAME.run.inventory.length, gold: GAME.run.gold, level: GAME.levelIndex })');
    check('trip ' + (i + 1) + ' comes home clean',
      out.mode === 'play' && out.enemies === A.run('__mark.enemies') && out.items === A.run('__mark.items') && out.gold === 24,
      out);
  }
});

// ---------------------------------------------------------------- inputs
scenario('keyboard, tap and the Return button all work', () => {
  const A = start(5, 5);
  pause(A);
  const box = A.run('__pausemenu.keepBox');
  A.run(`mouse.x = ${box.x + box.w / 2}; mouse.y = ${box.y + box.h / 2}; mouse.justDown = true; __tick(1/60);`);
  check('a tap travels to the Keep', A.run('GAME.mode') === 'keep');
  const btn = A.run('__keep.returnBtn');
  check('the Keep draws a Return button', !!btn && btn.w > 80, btn);
  A.run(`mouse.x = ${btn.x + btn.w / 2}; mouse.y = ${btn.y + btn.h / 2}; mouse.justDown = true; __tick(1/60);`);
  check('a tap on Return comes back', A.run('GAME.mode') === 'play');

  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  A.run('just.Escape = true; __tick(1/60);');
  check('Escape also comes back', A.run('GAME.mode') === 'play');

  // the door at the far end of the hall is a return the knight can walk to
  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  A.run('GAME.player.x = __keep.hall.exit - 6; __tick(1/60);');
  A.run('just.KeyE = true; __tick(1/60);');
  check('the door out also returns', A.run('GAME.mode') === 'play' && A.run('__keep.isOpen') === false, A.run('GAME.mode'));
});

scenario('the controller picks the Keep and comes back', () => {
  const pad = padState();
  const A = page(STORE, pad);
  A.run('__save.create(1); __save.loadSlot(1); loadLevel(4, true); GAME.mode = "play"; refreshStats();');
  A.run('just.Escape = true; __tick(1/60);');
  check('the pad can pause', A.run('GAME.mode') === 'paused');
  const opts = A.run('__pausemenu.options()');
  const keepAt = opts.indexOf('keep');
  check('the pad sees the Keep row', keepAt >= 0, opts);
  // step down to the Keep row with the D-pad
  for (let i = 0; i < keepAt; i++) {
    pad.buttons[13].pressed = true; A.run('__tick(1/60);');
    pad.buttons[13].pressed = false; A.run('__tick(1/60);');
  }
  check('the pad highlight lands on the Keep', A.run('__pad.pauseSel') === keepAt, A.run('__pad.pauseSel'));
  pad.buttons[0].pressed = true; A.run('__tick(1/60);');
  pad.buttons[0].pressed = false; A.run('__tick(1/60);');
  check('A travels to the Keep', A.run('GAME.mode') === 'keep', A.run('GAME.mode'));
  pad.buttons[1].pressed = true; A.run('__tick(1/60);');
  pad.buttons[1].pressed = false; A.run('__tick(1/60);');
  check('B returns to the road', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

// ---------------------------------------------------------------- the hall
scenario('the hall walks on the controller and speaks with A', () => {
  const pad = padState();
  const A = page(STORE, pad);
  A.run('__save.create(1); __save.loadSlot(1); loadLevel(2, true); GAME.mode = "play"; refreshStats(); just.Escape = true; __tick(1/60); just.KeyK = true; __tick(1/60);');
  check('the pad reaches the hall', A.run('GAME.mode') === 'keep', A.run('GAME.mode'));
  check('the hall has no foes', A.run('GAME.enemies.length') === 0, A.run('GAME.enemies.length'));
  const x0 = A.run('GAME.player.x');
  pad.buttons[15].pressed = true;                       // D-pad right, held
  let x1 = x0;
  for (let i = 0; i < 90; i++) {
    A.run('__tick(1/60);');
    x1 = A.run('GAME.player.x');
    if (x1 > x0 + 80) break;
  }
  pad.buttons[15].pressed = false;
  A.run('__tick(1/60);');
  check('the D-pad walks the hall', x1 > x0 + 40, [x0, x1]);

  A.run('__keep.station = "gate"; __tick(1/60);');
  pad.buttons[0].pressed = true; A.run('__tick(1/60);'); pad.buttons[0].pressed = false; A.run('__tick(1/60);');
  check('A starts the keeper talk', A.run('__keep.talking') === 'gate', A.run('__keep.talking'));
  pad.buttons[0].pressed = true; A.run('__tick(1/60);'); pad.buttons[0].pressed = false; A.run('__tick(1/60);');
  pad.buttons[0].pressed = true; A.run('__tick(1/60);'); pad.buttons[0].pressed = false; A.run('__tick(1/60);');
  check('the talk reaches the gate', A.run('__keep.panel') === 'gate', A.run('__keep.panel'));
  A.run('just.Escape = true; __tick(1/60);');
  pad.buttons[1].pressed = true; A.run('__tick(1/60);'); pad.buttons[1].pressed = false; A.run('__tick(1/60);');
  check('B leaves the hall for the road', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
});

scenario('a hall keeper is spoken to like any other', () => {
  const A = start(4, 3);
  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  A.run('__keep.station = "journal"; __tick(1/60);');
  const out = A.run('({ talk: __keep.talking, near: __keep.station, npcs: __keep.stations() })');
  check('every keeper stands in the hall', out.npcs.length === 7, out.npcs);
  A.run('just.KeyE = true; __tick(1/60);');
  check('the scribe speaks', A.run('__keep.talking') === 'journal' && /SCRIBE/.test(A.run('GAME.banner.text')), A.run('GAME.banner'));
  A.run('just.Enter = true; __tick(1/60);');
  A.run('just.Enter = true; __tick(1/60);');
  check('the talk ends at the book', A.run('GAME.mode') === 'journal' && A.run('__journal.isOpen'), A.run('GAME.mode'));
  A.run('__journal.close(); __tick(1/60);');
  check('the hall waits behind the book', A.run('GAME.mode') === 'keep' && A.run('__keep.panel') === null, A.run('GAME.mode'));
  A.run('__keep.returnToGame();');
  check('the road is still the same road', A.run('GAME.mode === "play" && GAME.levelIndex === 4'));
});

// ---------------------------------------------------------------- co-op
scenario('the whole party travels and comes back', () => {
  const A = start(7, 1);
  A.run(`(() => {
    const p2 = createPlayer(GAME);
    p2.x = GAME.player.x - 30; p2.y = GAME.player.y; p2.hp = 55;
    p2.run = { boons: { hp: 0, mana: 0, dmg: 0 }, inventory: [makeItem('weapon', 7, 0.2)], equipped: {}, gold: 77, flasks: 2, maxFlasks: 3, spells: 1 };
    GAME.p2 = p2;
    window.__mark2 = { p2: p2, x: p2.x, hp: p2.hp, gold: p2.run.gold, items: p2.run.inventory.length };
    return true;
  })()`);
  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  check('one pause takes the party to the Keep', A.run('GAME.mode') === 'keep');
  check('Player 2 is kept, not cloned', A.run('GAME.p2 === __mark2.p2') === true);
  A.run('just.KeyR = true; __tick(1/60);');
  const out = A.run(`(() => ({
    mode: GAME.mode, same: GAME.p2 === __mark2.p2, x: GAME.p2.x, hp: GAME.p2.hp,
    gold: GAME.p2.run.gold, items: GAME.p2.run.inventory.length,
    twos: [GAME.p2, GAME.p3, GAME.p4].filter(Boolean).length
  }))()`);
  check('Player 2 comes back to the same spot', out.mode === 'play' && out.same === true && out.x === A.run('__mark2.x'), out);
  check('Player 2 keeps health and pack', out.hp === 55 && out.gold === 77 && out.items === A.run('__mark2.items'), out);
  check('no extra knight appears', out.twos === 1, out);
});

// ---------------------------------------------------------------- save
scenario('a reload in the Keep finds the road at the door', () => {
  const A = start(8, 2);
  A.run('GAME.player.x = GAME.level.spawn.x + 333; GAME.player.hp = 71; GAME.run.gold = 432; GAME.mode = "play";');
  const spot = A.run('({ x: GAME.player.x, y: GAME.player.y })');
  pause(A);
  A.run('just.KeyK = true; __tick(1/60);');
  const slot = A.run('__save.slot(2)');
  check('travel writes the spot before the door closes', slot && slot.level === 8, slot && slot.level);
  check('travel writes the purse', slot && slot.gold === 432, slot);

  const B = page(STORE);
  B.run('__save.loadSlot(2);');
  const out = B.run('({ mode: GAME.mode, level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, hp: GAME.player.hp, gold: GAME.run.gold })');
  check('the reloaded page loads the same level', out.mode === 'play' && out.level === 8, out);
  check('the reloaded page loads the same spot', out.x === Math.round(spot.x) && out.y === Math.round(spot.y), { out, spot });
  check('the reloaded page keeps health and purse', out.hp === 71 && out.gold === 432, out);
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL KEEP TRAVEL CHECKS PASSED'));
process.exit(failures ? 1 : 0);
