// Xbox controller test for Hollow Vigil.
// Boots the game with a fake standard pad and drives every mapped control.
// Run: node tools/padtest.js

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
  width: 640, height: 360,
  getContext: () => ctxStub,
  addEventListener: noop,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};

const body = {
  dataset: {},
  classList: { add: noop, remove: noop }
};

const sandbox = {};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
sandbox.removeEventListener = noop;
sandbox.document = {
  getElementById: id => (id === 'game' ? canvasStub : null),
  addEventListener: noop,
  head: { appendChild: noop },
  body
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads };
const lsData = {};
// a player who used the first controller build: the old default map is stored
lsData['hv-pad-v1'] = JSON.stringify({ jump: 0, roll: 1, light: 2, heavy: 3, cast: 4, flask: 5, interact: 6, build: 8, pause: 9 });
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'art.js', 'art2.js', 'weaponskin.js', 'art3.js', 'itemart.js', 'packs.js', 'shop.js',
  'keymap.js', 'menu.js', 'runs.js', 'gamepad.js', 'save.js', 'journal.js', 'spells.js',
  'pausemenu.js', 'tuning.js', 'chest.js', 'hazards.js', 'level1.js', 'bride.js', 'summon.js',
  'name.js', 'padmap.js', 'padtype.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
const game = () => sandbox.__game;
const player = () => game().player;
const tick = (n = 1) => { for (let i = 0; i < n; i++) run('__tick(1/60);'); };

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('  ok   ' + name);
  else {
    failures++;
    console.log('  FAIL ' + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : ''));
  }
}
function scenario(name, fn) {
  console.log('\n' + name);
  try { fn(); } catch (e) {
    failures++;
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n         ') : e));
  }
}

// ---- the fake pad
run(`
  window.__pads = [];
  window.__fake = {
    connected: true, id: 'Xbox Controller', index: 0, mapping: 'standard',
    axes: [0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  };
`);
const pad = sandbox.__fake;
run('__pads.push(__fake);');

function press(i) { pad.buttons[i].pressed = true; pad.buttons[i].value = 1; }
function release(i) { pad.buttons[i].pressed = false; pad.buttons[i].value = 0; }
function tapButton(i, warm = 8) {
  tick(2);
  press(i); tick(1); release(i); tick(warm);
}
function holdStick(x) { pad.axes[0] = x; }

scenario('controller detection and defaults', () => {
  tick(2);
  check('pad is seen', run('__pad.connected') === true);
  const d = run('({ ...__pad.defaults })');
  check('A is jump', d.jump === 0, d.jump);
  check('X is attack', d.light === 2, d.light);
  check('B is roll', d.roll === 1, d.roll);
  check('Y is cast', d.cast === 3, d.cast);
  check('LT is the item', d.flask === 6, d.flask);
  check('RT keeps heavy attack', d.heavy === 7, d.heavy);
  check('an old saved map is upgraded', run('__pad.map.cast') === 3 && run('__pad.map.flask') === 6, run('__pad.map'));
});

scenario('A starts the game from the title', () => {
  tapButton(0);
  check('mode is play', game().mode === 'play', game().mode);
  check('the knight exists', !!player());
  tick(40);
});

scenario('left stick moves with intensity', () => {
  const p = player();
  p.x = 300; p.vx = 0; p.state = 'idle';
  holdStick(-0.5); tick(8);
  check('half stick walks left', p.vx < -20, Math.round(p.vx));
  check('half stick is slower than full speed', Math.abs(p.vx) < 124 * 0.9, Math.round(p.vx));
  check('facing left', p.face === -1, p.face);
  holdStick(1); tick(8);
  check('full stick walks right fast', p.vx > 90, Math.round(p.vx));
  check('facing right', p.face === 1, p.face);
  holdStick(0.1); tick(20);
  check('drift inside the deadzone stops', Math.abs(p.vx) < 1, p.vx);
  holdStick(0); tick(20);
  check('neutral stick stops', Math.abs(p.vx) < 1, p.vx);
  check('standing still', p.state === 'idle', p.state);
});

scenario('A jumps', () => {
  const p = player();
  p.x = 120; p.y = game().level.groundY - p.h; p.vy = 0; p.onGround = true; p.state = 'idle';
  tick(4);
  press(0); tick(1); release(0); tick(4);
  check('knight leaves the ground', p.vy < 0 || p.y < game().level.groundY - p.h, Math.round(p.vy));
  tick(60);
});

scenario('X attacks', () => {
  const p = player();
  p.stam = 100; p.state = 'idle'; p.t = 0; p.onGround = true;
  tapButton(2);
  check('attack started', p.attackType === 'light' || p.state === 'attack', p.state);
});

scenario('B rolls', () => {
  const p = player();
  p.stam = 100; p.state = 'idle'; p.t = 0;
  tapButton(1);
  check('roll started', p.state === 'roll', p.state);
});

scenario('Y casts a spell', () => {
  const p = player();
  game().run.spells = 1; p.spell = 0; p.mp = 99; p.stam = 100; p.state = 'idle';
  tapButton(3);
  check('cast started', p.state === 'cast', p.state);
  check('mana spent', p.mp < 99, p.mp);
});

scenario('LT uses the flask', () => {
  const p = player();
  game().run.flasks = 3;
  p.maxHp = 100; p.hp = 40; p.state = 'idle';
  const before = p.hp;
  tapButton(6);
  check('knight healed', p.hp > before, p.hp);
  check('one flask used', game().run.flasks === 2, game().run.flasks);
});

scenario('RT keeps the heavy attack', () => {
  const p = player();
  p.stam = 100; p.state = 'idle'; p.t = 0;
  tapButton(7);
  check('heavy attack started', p.attackType === 'heavy' || p.state === 'attack', p.state);
  tick(30);
});

scenario('MENU pauses and the pause rows work', () => {
  const p = player();
  p.state = 'idle'; p.t = 0;
  tapButton(9);
  check('game is paused', game().mode === 'paused', game().mode);
  run('__pad.pauseSel = 0;');
  const before = run('__pad.pauseSel');
  press(13); tick(1); release(13); tick(6);   // D-pad down
  check('D-pad moves the pause row', run('__pad.pauseSel') !== before, run('__pad.pauseSel'));
  tapButton(0);                                // A on MAIN MENU
  check('A leaves to the title menu', game().mode === 'title', game().mode);
});

scenario('the title menu takes the D-pad and A', () => {
  run("localStorage.removeItem('hv-save-v1');");
  press(13); tick(1); release(13); tick(6);    // down to THE KEEP
  press(13); tick(1); release(13); tick(6);    // down to CONTINUE (no save)
  tapButton(0);
  check('A on CONTINUE opens the save files', game().mode === 'slots', game().mode);
  run('__save.closeSlots();');
  tick(1);
  press(12); tick(1); release(12); tick(6);    // back up to THE KEEP
  press(12); tick(1); release(12); tick(6);    // back up to PLAY
  tapButton(0);
  check('A on PLAY starts the game', game().mode === 'play', game().mode);
  tick(20);
});

scenario('VIEW opens the armaments and LB / RB change tabs', () => {
  tapButton(8);
  check('armaments open', game().mode === 'build', game().mode);
  const first = game().buildTab;
  tapButton(5);                                // RB
  check('RB goes to the next tab', game().buildTab !== first, game().buildTab);
  tapButton(4);                                // LB
  check('LB goes back a tab', game().buildTab === first, game().buildTab);
  press(13); tick(1); release(13); tick(4);    // D-pad down picks a row
  check('D-pad picks a row', run('__pad.buildSel') === 0, run('__pad.buildSel'));
  const mode = game().mode;
  tapButton(2); tapButton(3); tapButton(6);    // X, Y, LT must do nothing here
  check('X / Y / LT do not start a fight in the menu', game().mode === mode && (!player() || player().state !== 'attack'), player() && player().state);
  tapButton(1);                                // B closes
  check('B leaves the armaments', game().mode === 'play', game().mode);
});

scenario('the journal takes the D-pad and B', () => {
  run('__journal.open();');
  check('journal open', game().mode === 'journal');
  press(13); tick(1); release(13); tick(4);
  press(15); tick(1); release(15); tick(4);
  check('journal still open after the D-pad', run('__journal.isOpen') === true);
  tapButton(1);
  check('B closes the journal', run('__journal.isOpen') === false && game().mode !== 'journal', game().mode);
});

scenario('X hits a boss with the pad', () => {
  run('GAME.mode = "play"; __dragon.disabled = true;');
  run('const b = createBoss({ name: "TEST", ai: "brute", color: "#f00", hp: 500, dmg: 5, w: 22, h: 34, x: 345, y: 260 }, 0); GAME.boss = b; GAME.bossIntro = 0;');
  const g = game();
  const p = player();
  const a = g.level.arenaStart + 20;
  p.x = a; p.y = 278; p.face = 1; p.stam = 100; p.state = 'idle';
  g.boss.x = a + 30; g.boss.y = 264;
  tick(2);
  p.x = a; p.y = 278; p.face = 1; p.state = 'idle';
  g.boss.x = a + 30; g.boss.y = 264;
  const hp = g.boss.hp;
  tapButton(2);
  check('the boss loses health', g.boss.hp < hp, { before: hp, after: g.boss.hp });
  run('GAME.boss = null;');
});

scenario('the pad works inside a random event (the hoard)', () => {
  const g = game();
  run('__dragon.disabled = false; __dragon.reset();');
  run('__dragon.enter();');
  tick(80);
  const b = g.boss;
  if (!b) { check('hoard dragon exists', false); return; }
  const p = player();
  p.x = b.x - 30; p.y = 278; p.face = 1; p.stam = 100; p.state = 'idle';
  const hp = b.hp;
  tapButton(2);
  check('the dragon loses health', b.hp < hp, { before: hp, after: b.hp });
  run('__dragon.leave();');
});

scenario('the keyboard still works and wins over the stick', () => {
  const p = player();
  tick(20);
  p.x = 300; p.vx = 0; p.state = 'idle';
  holdStick(0);
  run('keys.KeyD = true;');
  tick(6);
  check('D walks right', p.vx > 60, Math.round(p.vx));
  run('keys.KeyD = false;');
  tick(10);
  holdStick(-0.7);
  run('keys.KeyD = true;');
  tick(6);
  check('a held key beats the stick', p.vx > 0, Math.round(p.vx));
  run('keys.KeyD = false;');
  holdStick(0);
  tick(10);
});

scenario('a held button fires once, not every frame', () => {
  const p = player();
  p.stam = 100; p.state = 'idle'; p.t = 0;
  press(2); tick(1);
  const first = p.state;
  tick(30);                 // button still held, attack is over
  const after = p.state;
  release(2); tick(6);
  check('the swing started once', first === 'attack' && after !== 'attack', { first, after });
});

scenario('D-pad swaps the spell and the summon, Y+X calls it', () => {
  run('startNewGame(); __game.mode = "play"; loadLevel(0, true); __game.mode = "play";');
  tick(4);
  const s0 = player().spell;
  tapButton(13, 2);                       // D-pad down
  check('D-pad down changes the spell', player().spell !== s0, { s0, now: player().spell });

  // the hoard makes the dragon a friend, and the bride can be a companion
  // the hoard makes the dragon a friend once it has had enough of you
  run('__dragon.enter();');
  run('__game.boss.hp = __game.boss.maxHp * 0.49; for (let i = 0; i < 110; i++) __tick(1/60);');
  run('if (window.__bride) window.__bride.setCompanion(true);');
  tick(2);
  check('the dragon is a friend', run('__dragon.friend') === true, { active: run('__dragon.active') });
  const list = run('__summon.list');
  check('the summons are listed', list.length >= 1 && list.indexOf('dragon') >= 0, list);

  const n0 = run('__summon.pick');
  tapButton(12, 2);                       // D-pad up opens the panel
  check('D-pad up opens the summon panel', run('__summon.open') === true, run('__game.mode'));
  tapButton(12, 2);                       // a second press scrolls the list
  const n1 = run('__summon.pick');
  if (list.length > 1) check('D-pad up scrolls the summons', n1 !== n0, { n0, n1, list });
  else check('D-pad up keeps the only summon', n1 === 0, n1);
  run('__summon.closePanel();');
  check('the panel closes clean', run('__game.mode') === 'play', run('__game.mode'));

  run('__summon.pick = __summon.list.indexOf("dragon");');
  run('__game.projectiles.length = 0;');
  press(3); press(2); tick(1); release(3); release(2); tick(2);   // Y+X
  check('Y+X calls the dragon', !!run('__dragon.ally'));
  check('the summon is spent', run('__dragon.used') === true);
  check('Y+X casts no spell', game().projectiles.length === 0, game().projectiles.length);

  // Y on its own still casts
  run('__game.player.mp = 60; __game.player.state = "idle"; __game.player.t = 0; __game.player.spell = 0; __game.projectiles.length = 0;');
  tapButton(3, 30);
  check('Y alone still casts', player().mp < 60, { mp: player().mp, proj: game().projectiles.length });
});

scenario('the save slot list takes X, Y, A and B', () => {
  run('__save.create(1); GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play"; __save.save(); __save.openSlots();');
  check('the slot list opens', game().mode === 'slots', game().mode);
  tapButton(2);                                  // X: new run in the slot
  check('X asks for a new run', run('__save.confirm') === 'new:1', run('__save.confirm'));
  tapButton(1);                                  // B: no
  check('B backs out of the question', run('__save.confirm') === null, run('__save.confirm'));
  tapButton(3);                                  // Y: delete
  check('Y asks to delete the slot', run('__save.confirm') === 'delete:1', run('__save.confirm'));
  tapButton(1);
  check('B keeps the slot', run('__save.confirm') === null && run('__save.slot(1).empty') === false);
  run('__save.closeSlots();');
  tick(1);
  check('the list closes', game().mode !== 'slots', game().mode);
});

scenario('the controller map opens from the pause screen', () => {
  run('GAME.mode = "paused";');
  tapButton(8);                                  // VIEW
  check('VIEW opens the controller map', game().mode === 'padmap', game().mode);
  tapButton(0);                                  // A picks the jump row
  check('A starts a binding', run('__padmap.waiting') === true);
  tapButton(1);                                  // B cancels it
  check('B cancels the binding', run('__padmap.waiting') === false);
  tapButton(0);
  tapButton(4);                                  // LB becomes the new jump
  check('the next button is bound', run('__padmap.map.jump') === 4, run('__padmap.map.jump'));
  run('__padmap.bind("jump", 0);');              // put the default back
  check('the default is restored', run('__padmap.map.jump') === 0);
  tapButton(1);                                  // B leaves the map screen
  check('B leaves the controller map', game().mode === 'paused', game().mode);
  run('GAME.mode = "play";');
});

scenario('the name screen is fully playable with a pad', () => {
  run('__dragon.disabled = true; GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play"; __name.from("play", { fresh: true });');
  check('the name screen opens', game().mode === 'name' && run('__name.editing') === true, game().mode);
  tapButton(0);                                  // A opens the letter grid
  check('A opens the letter grid', run('__padtype.open') === true);
  check('the grid starts on the first letter', run('__padtype.cursor.row') === 0 && run('__padtype.cursor.col') === 0);
  tapButton(0);                                  // type A
  press(15); tick(1); release(15); tick(4);       // D-pad right
  tapButton(0);                                  // type B
  check('the pad types letters', run('__padtype.value') === 'AB', run('__padtype.value'));
  tapButton(2);                                  // X deletes the last letter
  check('X deletes a letter', run('__padtype.value') === 'A', run('__padtype.value'));
  tapButton(3);                                  // Y accepts
  check('Y accepts the name', run('__padtype.open') === false && run('__name.editing') === false);
  check('the new name is written', run('GAME.run.name') === 'A', run('GAME.run.name'));
  check('the game is back in play', game().mode === 'play', game().mode);
});

scenario('LB buys a flask at a burnt ember', () => {
  const g = game();
  g.mode = 'play';
  g.run.gold = 100;
  g.run.maxFlasks = 3;
  g.run.flasks = 3;
  g.level.ember.used = true;
  const p = player();
  p.x = g.level.ember.x - 6;
  p.y = g.level.groundY - p.h;
  p.state = 'idle';
  tick(2);
  tapButton(4);                                  // LB
  check('the flask is bought', g.run.maxFlasks === 4 && g.run.gold === 75, [g.run.maxFlasks, g.run.gold]);
});

scenario('a key item is used with A on the pad', () => {
  const g = game();
  run('GAME.mode = "play"; loadLevel(0, true); GAME.mode = "play";');
  run('const k = makeItem("key", 0, 0.5); if (k) { k.kind = "key"; k.name = "TEST KEY"; k.shortName = "TEST KEY"; k.effect = "ironskin"; GAME.run.inventory.push(k); }');
  run('window.__usedKey = false; __packs._realUse = __packs.useKey; __packs.useKey = () => { window.__usedKey = true; return true; };');
  tapButton(8);                                   // VIEW opens armaments
  check('armaments open', game().mode === 'build', game().mode);
  run('GAME.buildTab = "key";');
  press(13); tick(1); release(13); tick(4);        // D-pad down picks row 0
  tapButton(0);                                   // first A selects
  tapButton(0);                                   // second A uses
  check('the key item is used with A', run('window.__usedKey') === true, run('__pad.buildSel'));
  run('__packs.useKey = __packs._realUse; GAME.mode = "play";');
});

scenario('disconnect and reconnect', () => {
  run('__pads.length = 0;');
  tick(2);
  check('pad reported gone', run('__pad.connected') === false);
  run('__pads.push(__fake);');
  tick(2);
  check('pad found again', run('__pad.connected') === true);
});

console.log(failures ? '\n' + failures + ' FAILED' : '\nALL PAD CHECKS PASSED');
process.exit(failures ? 1 : 0);
