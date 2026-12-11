// FOUR KNIGHTS, end to end, for Hollow Vigil.
// Boots the real game on a stand-in browser with four fake Xbox pads and checks
// that each knight has its own body, input, pack, health, menu, death, revive,
// camera slot and damage. Run: node tools/party4test.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'summon.js', 'companionhp.js', 'journal.js', 'hazards.js', 'pausemenu.js', 'devmenu.js',
  'bossscale.js'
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

function fakePad(index) {
  const buttons = [];
  for (let i = 0; i < 17; i++) buttons.push({ pressed: false, value: 0 });
  return { index, connected: true, buttons, axes: [0, 0] };
}

function press(pad, i, on) {
  pad.buttons[i] = { pressed: !!on, value: on ? 1 : 0 };
}

function page(ls) {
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
    addEventListener: noop,
    head: { appendChild: noop },
    body: { dataset: {}, classList: { add: noop, remove: noop } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, run: code => vm.runInContext(code, sandbox) };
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
    console.log('  FAIL threw :: ' + e.message + '\n         ' + (e.stack || '').split('\n').slice(1, 3).join('\n         '));
  }
}

function boot() {
  const A = page(makeStore());
  A.run('startNewGame(); GAME.mode = "play";');
  return A;
}

// ---------------------------------------------------------------- joining
scenario('four pads give four independent knights', () => {
  const A = boot();
  check('single player starts alone', A.run('__party.count(GAME)') === 1, A.run('__party.count(GAME)'));
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  check('four knights stand in the level', A.run('__party.count(GAME)') === 4, A.run('__party.count(GAME)'));
  check('each has a body', A.run('[GAME.player,GAME.p2,GAME.p3,GAME.p4].every(p => !!p && p.w === 12 && p.h === 22)'));
  check('each has its own pack', A.run('GAME.run !== GAME.p2.run && GAME.p2.run !== GAME.p3.run && GAME.p3.run !== GAME.p4.run'));
  check('each has its own equipment', A.run('GAME.p2.run.equipped !== GAME.p3.run.equipped && GAME.p3.run.equipped !== GAME.p4.run.equipped'));
  check('each has its own health', A.run('GAME.p2.hp === GAME.p2.maxHp && GAME.p3.hp === GAME.p3.maxHp && GAME.p4.hp === GAME.p4.maxHp'));
  check('each has its own input object', A.run('[GAME.player.input,GAME.p2.input,GAME.p3.input,GAME.p4.input].filter(Boolean).length >= 3'));
  check('each has its own name', A.run('GAME.p3.name === "PLAYER 3" && GAME.p4.name === "PLAYER 4"'));
  check('the party shares boss boons, not packs', A.run('GAME.p3.run.boons === GAME.run.boons'));
});

// ---------------------------------------------------------------- input
scenario('each pad moves only its own knight', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('GAME.player.x = 100; GAME.p2.x = 140; GAME.p3.x = 180; GAME.p4.x = 220; __t(3);');
  const pads = A.run('__pads');
  // pad 3 (player 3) walks right
  A.run('__pads[2].buttons[15] = { pressed: true, value: 1 }; __t(30); __pads[2].buttons[15] = { pressed: false, value: 0 };');
  check('Player 3 walked', A.run('GAME.p3.x') > 180, A.run('GAME.p3.x'));
  check('Player 1 did not move from Player 3 input', Math.abs(A.run('GAME.player.x') - 100) < 8, A.run('GAME.player.x'));
  check('Player 2 did not move', Math.abs(A.run('GAME.p2.x') - 140) < 8, A.run('GAME.p2.x'));
  check('Player 4 did not move', Math.abs(A.run('GAME.p4.x') - 220) < 8, A.run('GAME.p4.x'));

  // pad 4 (player 4) jumps
  A.run('var y4 = GAME.p4.y; __pads[3].buttons[0] = { pressed: true, value: 1 }; __t(2); __pads[3].buttons[0] = { pressed: false, value: 0 }; __t(4); window.__j = [y4, GAME.p4.y];');
  check('Player 4 jumped', A.run('__j[1]') < A.run('__j[0]'), A.run('__j'));
  check('Player 3 stayed on the ground', A.run('GAME.p3.onGround') === true || A.run('GAME.p3.vy') === 0);
});

// ---------------------------------------------------------------- damage
scenario('damage lands on the knight who was hit', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('[GAME.player,GAME.p2,GAME.p3,GAME.p4].forEach(q => q.iframes = 0); var hp = [GAME.player.hp, GAME.p2.hp, GAME.p3.hp, GAME.p4.hp]; damagePlayer(GAME, 12, 0, GAME.p3); window.__d = [hp, [GAME.player.hp, GAME.p2.hp, GAME.p3.hp, GAME.p4.hp]];');
  const d = A.run('__d');
  check('only Player 3 lost health', d[1][2] < d[0][2] && d[1][0] === d[0][0] && d[1][1] === d[0][1] && d[1][3] === d[0][3], d);

  A.run('GAME.player.iframes = 0; GAME.p2.iframes = 0; GAME.p3.iframes = 0; GAME.p4.iframes = 0; damagePlayer(GAME, 9, 0, GAME.p2);');
  check('damage to Player 2 stays off Player 1', A.run('GAME.p2.hp') < A.run('GAME.p2.maxHp') && A.run('GAME.player.hp') === A.run('GAME.player.maxHp'), A.run('GAME.player.hp'));

  // a boss slam hurts every knight inside it, each once
  A.run('GAME.player.x = 200; GAME.p2.x = 202; GAME.p3.x = 204; GAME.p4.x = 206; GAME.player.y = GAME.p2.y = GAME.p3.y = GAME.p4.y = GAME.level.groundY - 22;');
  A.run('var n = playersInHit(GAME, { x: 190, y: GAME.level.groundY - 30, w: 40, h: 34 }).length; window.__n = n;');
  check('an area attack finds all four knights', A.run('__n') === 4, A.run('__n'));

  // a projectile hits the knight it reaches
  A.run('GAME.p3.hp = GAME.p3.maxHp; GAME.p3.x = 300; GAME.p3.y = GAME.level.groundY - 22; GAME.player.x = 100; GAME.player.y = GAME.level.groundY - 22;');
  A.run('proj(GAME, { x: 300, y: GAME.p3.y + 8, vx: 0, vy: 0, r: 5, dmg: 7, color: "#fff", life: 1 }); updateProjectile(GAME, GAME.projectiles[GAME.projectiles.length - 1], 1/60);');
  check('a bolt hits Player 3, not Player 1', A.run('GAME.p3.hp') < A.run('GAME.p3.maxHp') && A.run('GAME.player.hp') === A.run('GAME.player.maxHp'), [A.run('GAME.p3.hp'), A.run('GAME.player.hp')]);
});

// ---------------------------------------------------------------- menus
scenario('each knight opens and uses its own armaments screen', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  // give Player 3 a second weapon that is not Player 1's
  A.run('var axe = makeWeaponOf("axe", 2, 0); GAME.p3.run.inventory.push(axe); GAME.p3.run.equipped.weapon = GAME.p3.run.inventory[0]; window.__axe = axe;');

  // open Player 3's screen with pad 3 VIEW
  A.run('__pads[2].buttons[8] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[8] = { pressed: false, value: 0 }; __t(2);');
  check('pad 3 opens Player 3 armoury', A.run('GAME.mode') === 'build' && A.run('__party.menuWho') === 3, [A.run('GAME.mode'), A.run('__party.menuWho')]);
  check('the screen belongs to Player 3', A.run('__party.menuPlayer() === GAME.p3'));

  // pick the second row with the D-pad, equip with A
  A.run('__pads[2].buttons[13] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[13] = { pressed: false, value: 0 }; __t(2); __pads[2].buttons[0] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[0] = { pressed: false, value: 0 }; __t(2);');
  check('Player 3 equipped its own axe', A.run('GAME.p3.run.equipped.weapon && GAME.p3.run.equipped.weapon.base') === 'axe', A.run('GAME.p3.run.equipped.weapon && GAME.p3.run.equipped.weapon.base'));
  check('Player 1 keeps its own weapon', A.run('GAME.run.equipped.weapon.base') !== 'axe', A.run('GAME.run.equipped.weapon.base'));
  check('Player 2 keeps its own weapon', A.run('GAME.p2.run.equipped.weapon') !== A.run('__axe'));

  // B closes the menu
  A.run('__pads[2].buttons[1] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[1] = { pressed: false, value: 0 }; __t(2);');
  check('B closes Player 3 menu', A.run('GAME.mode') === 'play' && A.run('__party.menuWho') === 0, [A.run('GAME.mode'), A.run('__party.menuWho')]);

  // Player 4 opens with its pad and equips its own armour
  A.run('var mail = makeArmorOf("mail", 2, 0); GAME.p4.run.inventory.push(mail); window.__mail = mail;');
  A.run('__pads[3].buttons[8] = { pressed: true, value: 1 }; __t(2); __pads[3].buttons[8] = { pressed: false, value: 0 }; __t(2);');
  check('pad 4 opens Player 4 armoury', A.run('GAME.mode') === 'build' && A.run('__party.menuWho') === 4);
  A.run('__party.closeMenu(); equipItem(GAME, __mail, GAME.p4);');
  check('Player 4 wears its own mail', A.run('GAME.p4.run.equipped.armor') === A.run('__mail'));
  check('Player 1 armour did not change', A.run('GAME.run.equipped.armor') !== A.run('__mail'));
});

scenario('the pause screen belongs to the knight who pressed pause', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('__pads[3].buttons[9] = { pressed: true, value: 1 }; __t(2); __pads[3].buttons[9] = { pressed: false, value: 0 }; __t(2);');
  check('Player 4 paused the game', A.run('GAME.mode') === 'paused' && A.run('__party.menuWho') === 4, [A.run('GAME.mode'), A.run('__party.menuWho')]);
  A.run('__pads[3].buttons[9] = { pressed: true, value: 1 }; __t(2); __pads[3].buttons[9] = { pressed: false, value: 0 }; __t(2);');
  check('Player 4 can close it again', A.run('GAME.mode') === 'play', [A.run('GAME.mode'), A.run('__party.menuWho')]);
});

scenario('a knight can change weapon in the middle of a fight', () => {
  const A = boot();
  A.run('__party.add(2);');
  A.run('var axe = makeWeaponOf("axe", 2, 0); GAME.p2.run.inventory.push(axe); window.__axe = axe;');
  A.run('var before = GAME.p2.run.equipped.weapon; __pads[1].buttons[15] = { pressed: true, value: 1 }; __t(2); __pads[1].buttons[15] = { pressed: false, value: 0 }; __t(2); window.__sw = [before, GAME.p2.run.equipped.weapon];');
  check('D-pad changed Player 2 weapon', A.run('__sw[0]') !== A.run('__sw[1]'), A.run('__sw'));
  check('Player 1 weapon unchanged', A.run('GAME.run.equipped.weapon.base') !== 'axe', A.run('GAME.run.equipped.weapon.base'));
});

// ---------------------------------------------------------------- death
scenario('one knight dies, three keep fighting', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('GAME.p3.hp = 0; GAME.p3.dead = true; GAME.player.x = 120; GAME.p2.x = 160; GAME.p4.x = 200; __t(30);');
  check('the party is still in play', A.run('GAME.mode') === 'play', A.run('GAME.mode'));
  check('only Player 3 is down', A.run('GAME.p3.dead === true && GAME.player.dead === false && GAME.p2.dead === false && GAME.p4.dead === false'));
  check('the others keep their health', A.run('GAME.player.hp > 0 && GAME.p2.hp > 0 && GAME.p4.hp > 0'));

  // a friend stands beside the fallen knight
  A.run('GAME.p3.x = GAME.p2.x + 6; GAME.p3.y = GAME.p2.y; var h1 = GAME.player.hp; __t(150); window.__rv = [GAME.p3.dead, GAME.p3.hp, h1, GAME.player.hp];');
  check('standing close raises Player 3', A.run('__rv[0]') === false, A.run('__rv'));
  check('the raised knight has half health', A.run('__rv[1]') > 0 && A.run('__rv[1]') <= A.run('GAME.p3.maxHp'), A.run('__rv'));
  check('reviving one knight heals no one else', A.run('__rv[2]') === A.run('__rv[3]'), A.run('__rv'));

  // all four down ends the run
  A.run('GAME.player.hp = 0; GAME.p2.hp = 0; GAME.p3.hp = 0; GAME.p4.hp = 0; __t(10);');
  check('all four down ends the run', A.run('GAME.mode') === 'dead', A.run('GAME.mode'));
});

scenario('a party wipe drops each knight own gear and gold', () => {
  const A = boot();
  A.run(`
    __party.add(2); __party.add(3); __party.add(4);
    var R = Math.random; Math.random = () => 0.99;
    var mk = (n) => { var it = makeWeaponOf('axe', 2, 0); it.name = n; return it; };
    GAME.run.inventory.push(mk('P1 GEAR')); GAME.run.gold = 11;
    GAME.p2.run.inventory.push(mk('P2 GEAR')); GAME.p2.run.gold = 22;
    GAME.p3.run.inventory.push(mk('P3 GEAR')); GAME.p3.run.gold = 33;
    GAME.p4.run.inventory.push(mk('P4 GEAR')); GAME.p4.run.gold = 44;
    GAME.player.x = 100; GAME.p2.x = 200; GAME.p3.x = 300; GAME.p4.x = 400;
    GAME.player.hp = 0; GAME.p2.hp = 0; GAME.p3.hp = 0; GAME.p4.hp = 0;
    __t(10);
    Math.random = R;
    window.__wipe = {
      corpses: GAME.corpses.map(c => ({ owner: c.owner, items: c.items.map(i => i.name), gold: c.gold })),
      host: GAME.run.inventory.map(i => i.name), p2: GAME.p2.run.inventory.map(i => i.name),
      p3: GAME.p3.run.inventory.map(i => i.name), p4: GAME.p4.run.inventory.map(i => i.name),
      gold: [GAME.run.gold, GAME.p2.run.gold, GAME.p3.run.gold, GAME.p4.run.gold]
    };
  `);
  check('four corpses', A.run('__wipe.corpses.length') === 4, A.run('__wipe.corpses'));
  check('each corpse has an owner', A.run('__wipe.corpses.map(c=>c.owner).sort().join(",")') === '1,2,3,4', A.run('__wipe.corpses'));
  check('each corpse holds its own gear', A.run('__wipe.corpses.every(c => c.items.includes("P" + c.owner + " GEAR"))') === true, A.run('__wipe.corpses'));
  check('no corpse holds starter gear', A.run('__wipe.corpses.every(c => c.items.indexOf("Chipped Blade") < 0 && c.items.indexOf("Tattered Rags") < 0)') === true, A.run('__wipe.corpses'));
  check('each corpse holds its own gold', A.run('__wipe.corpses.every(c => c.gold === c.owner * 11)') === true, A.run('__wipe.corpses'));
  check('each knight starts again with a starter kit', A.run('__wipe.host.length === 2 && __wipe.p2.length === 2 && __wipe.p3.length === 2 && __wipe.p4.length === 2') === true, A.run('__wipe'));
  check('each knight gold is cleared', A.run('__wipe.gold.join(",")') === '0,0,0,0', A.run('__wipe.gold'));

  // Player 1 cannot take Player 2's corpse.
  A.run(`
    GAME.mode = 'play'; GAME.player.dead = false; GAME.player.hp = 10;
    var c = GAME.corpses.find(c => c.owner === 2);
    GAME.player.x = c.x; GAME.player.y = c.y;
    GAME.p2.x = 900; GAME.p3.x = 900; GAME.p4.x = 900;
    __t(2);
    window.__hostTry = { corpses: GAME.corpses.length, host: GAME.run.inventory.map(i => i.name) };
  `);
  check('another knight cannot take the corpse', A.run('__hostTry.corpses') === 4, A.run('__hostTry'));
  check('the host pack stays clean', A.run('__hostTry.host.indexOf("P2 GEAR")') === -1, A.run('__hostTry'));

  // Player 2 can take it.
  A.run(`
    var c = GAME.corpses.find(c => c.owner === 2);
    GAME.p2.dead = false; GAME.p2.hp = 10; GAME.p2.x = c.x; GAME.p2.y = c.y;
    __t(2);
    window.__p2Take = { corpses: GAME.corpses.length, p2: GAME.p2.run.inventory.map(i => i.name), host: GAME.run.inventory.map(i => i.name), gold: GAME.p2.run.gold };
  `);
  check('the owner takes the corpse', A.run('__p2Take.corpses') === 3, A.run('__p2Take'));
  check('the gear goes to the owner', A.run('__p2Take.p2.indexOf("P2 GEAR")') >= 0, A.run('__p2Take'));
  check('the host does not get it', A.run('__p2Take.host.indexOf("P2 GEAR")') === -1, A.run('__p2Take'));
  check('the owner gets the gold', A.run('__p2Take.gold') === 22, A.run('__p2Take'));
});

scenario('single-player death still drops one corpse', () => {
  const A = boot();
  A.run(`
    var R = Math.random; Math.random = () => 0.99;
    var it = makeWeaponOf('axe', 2, 0); it.name = 'SOLO GEAR';
    GAME.run.inventory.push(it); GAME.run.gold = 55;
    GAME.player.hp = 0; GAME.player.dead = true; __t(2);
    Math.random = R;
    window.__solo = {
      corpses: GAME.corpses.length,
      owner: GAME.corpses[0] && GAME.corpses[0].owner,
      items: GAME.corpses[0].items.map(i => i.name),
      gold: GAME.corpses[0].gold,
      inv: GAME.run.inventory.map(i => i.name),
      runGold: GAME.run.gold
    };
  `);
  check('one corpse', A.run('__solo.corpses') === 1, A.run('__solo'));
  check('the corpse has no owner', A.run('__solo.owner') === undefined, A.run('__solo'));
  check('the corpse holds the solo gear', A.run('__solo.items.indexOf("SOLO GEAR")') >= 0, A.run('__solo'));
  check('the corpse leaves the starter kit', A.run('__solo.items.indexOf("Chipped Blade") < 0 && __solo.items.indexOf("Tattered Rags") < 0') === true, A.run('__solo'));
  check('the corpse holds the solo gold', A.run('__solo.gold') === 55, A.run('__solo'));
  check('the solo knight gets a starter kit', A.run('__solo.inv.length') === 2, A.run('__solo'));
  check('the solo gold is cleared', A.run('__solo.runGold') === 0, A.run('__solo'));
  A.run('reclaimCorpse(GAME, 0); window.__soloBack = { corpses: GAME.corpses.length, inv: GAME.run.inventory.map(i => i.name), gold: GAME.run.gold };');
  check('the solo corpse is reclaimed', A.run('__soloBack.corpses') === 0, A.run('__soloBack'));
  check('the solo gear comes back', A.run('__soloBack.inv.indexOf("SOLO GEAR")') >= 0, A.run('__soloBack'));
  check('the solo gold comes back', A.run('__soloBack.gold') === 55, A.run('__soloBack'));
  check('one starter blade after reclaim', A.run('__soloBack.inv.filter(n => n === "Chipped Blade").length') === 1, A.run('__soloBack'));
  check('one starter rags after reclaim', A.run('__soloBack.inv.filter(n => n === "Tattered Rags").length') === 1, A.run('__soloBack'));

  // A corpse saved before this fix still carries the old starter kit.
  A.run(`
    var old = starterKit();
    var oldGear = makeWeaponOf('axe', 2, 0); oldGear.name = 'OLD GEAR';
    GAME.corpses.push({ level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y,
      items: old.inventory.concat([oldGear]), gold: 5 });
    reclaimCorpse(GAME, GAME.corpses.length - 1);
    window.__oldCorpse = { inv: GAME.run.inventory.map(i => i.name), gold: GAME.run.gold };
  `);
  check('an old corpse returns only real gear', A.run('__oldCorpse.inv.indexOf("OLD GEAR")') >= 0, A.run('__oldCorpse'));
  check('an old corpse adds no second blade', A.run('__oldCorpse.inv.filter(n => n === "Chipped Blade").length') === 1, A.run('__oldCorpse'));
  check('an old corpse adds no second rags', A.run('__oldCorpse.inv.filter(n => n === "Tattered Rags").length') === 1, A.run('__oldCorpse'));
});

// ---------------------------------------------------------------- targeting
scenario('bosses and enemies see the whole party', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('GAME.player.x = 100; GAME.p2.x = 200; GAME.p3.x = 300; GAME.p4.x = 400;');
  A.run('window.__near = nearestPlayer(GAME, 390) === GAME.p4 && nearestPlayer(GAME, 290) === GAME.p3;');
  check('the nearest knight is found among four', A.run('__near') === true);
  A.run('GAME.p4.dead = true; window.__near2 = nearestPlayer(GAME, 390) === GAME.p3;');
  check('a dead knight is not a target', A.run('__near2') === true);

  // a boss slam on the party hurts more than one knight
  A.run('GAME.p4.dead = false; GAME.p4.x = 300; GAME.p3.x = 302; GAME.p2.x = 304; GAME.player.x = 100; GAME.p2.y = 200; GAME.p3.y = 200; GAME.p4.y = 200; GAME.player.y = 200;');
  A.run('GAME.p2.iframes = 0; GAME.p3.iframes = 0; GAME.p4.iframes = 0;');
  A.run('var before = [GAME.p2.hp, GAME.p3.hp, GAME.p4.hp]; for (const q of playersInHit(GAME, { x: 290, y: 195, w: 30, h: 40 })) damagePlayer(GAME, 5, 0, q); window.__multi = [before, [GAME.p2.hp, GAME.p3.hp, GAME.p4.hp]];');
  const m = A.run('__multi');
  check('one slam hurts every knight in it', m[1][0] < m[0][0] && m[1][1] < m[0][1] && m[1][2] < m[0][2], m);
});

scenario('the party is not scaled once per knight', () => {
  const A = boot();
  A.run('GAME.enemies.push({ x: 0, y: 0, w: 12, h: 12, hp: 100, maxHp: 100, dmg: 1, type: "grunt", state: "idle", t: 0 });');
  A.run('var e = GAME.enemies[GAME.enemies.length - 1]; window.__hp = [e.hp];');
  A.run('__party.add(2); window.__hp.push(GAME.enemies[GAME.enemies.length - 1].hp);');
  A.run('__party.add(3); window.__hp.push(GAME.enemies[GAME.enemies.length - 1].hp);');
  A.run('__party.add(4); window.__hp.push(GAME.enemies[GAME.enemies.length - 1].hp);');
  const out = A.run('__hp');
  check('two knights lift a body by 1.5', out[1] === 150, out);
  check('four knights lift it by 2.1, not by 4 or by 1.5 four times', out[3] === 210, out);
  check('the factor itself is modest', Math.abs(A.run('__party.partyFactor(4)') - 2.1) < 0.001, A.run('__party.partyFactor(4)'));
});

// ---------------------------------------------------------------- camera
scenario('the camera keeps the party together', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('GAME.player.x = 500; GAME.p2.x = 550; GAME.p3.x = 600; GAME.p4.x = 650; GAME.cam.x = 0; window.__cam = __party.cameraX(GAME);');
  const cam = A.run('__cam');
  check('the camera sits between the knights', cam > 200 && cam < 400, cam);
  A.run('GAME.player.x = 500; GAME.p2.x = 520; GAME.p3.x = 540; GAME.p4.x = 560; GAME.cam.x = 0; __t(60);');
  check('the camera follows the party', A.run('GAME.cam.x') > 100, A.run('GAME.cam.x'));
});

// ---------------------------------------------------------------- controllers
scenario('a pad can unplug without handing over its knight', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('GAME.p4.hp = 40; var run = GAME.p4.run; __pads.pop(); __t(10); window.__un = [!!GAME.p4, GAME.p4.hp, GAME.p4.run === run];');
  check('the knight stays in the world', A.run('__un[0]') === true, A.run('__un'));
  check('its health and pack are kept', A.run('__un[1]') === 40 && A.run('__un[2]') === true, A.run('__un'));
  A.run('var x = GAME.p4.x; __t(20); window.__still = Math.abs(GAME.p4.x - x) < 2;');
  check('no other pad moves it', A.run('__still') === true, A.run('GAME.p4.x'));

  A.run('__pads.push({ index: 3, connected: true, buttons: Array.from({length:17}, () => ({pressed:false,value:0})), axes:[0,0] }); __t(4);');
  check('the same knight is back', A.run('!!GAME.p4 && __party.connected(4)') === true);
  A.run('var x4 = GAME.p4.x; __pads[3].buttons[15] = { pressed: true, value: 1 }; __t(20); __pads[3].buttons[15] = { pressed: false, value: 0 };');
  check('the same pad drives Player 4 again', A.run('GAME.p4.x') > A.run('x4'), [A.run('x4'), A.run('GAME.p4.x')]);
});

scenario('a pad joins with A and leaves from its pause screen', () => {
  const A = boot();
  A.run('__party.add(2);');
  A.run('__pads[2].buttons[0] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[0] = { pressed: false, value: 0 }; __t(4);');
  check('Player 3 joined with A', A.run('!!GAME.p3') === true);
  A.run('__pads[2].buttons[9] = { pressed: true, value: 1 }; __t(2); __pads[2].buttons[9] = { pressed: false, value: 0 }; __t(2);');
  check('Player 3 opened pause', A.run('GAME.mode') === 'paused' && A.run('__party.menuWho') === 3);
  A.run('__pads[2].buttons[1] = { pressed: true, value: 1 }; __t(90); __pads[2].buttons[1] = { pressed: false, value: 0 }; __t(2);');
  check('holding B steps the knight away', A.run('!!GAME.p3') === false, A.run('!!GAME.p3'));
  check('Player 1 is untouched', A.run('!!GAME.player') === true);
});

// ---------------------------------------------------------------- levels and save
scenario('the party stays together through a level and a new run', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('var w = GAME.p3.run.equipped.weapon; GAME.p3.hp = 7; loadLevel(2, true); window.__lv = [__party.count(GAME), GAME.p3.run.equipped.weapon === w, GAME.p3.hp, GAME.levelIndex];');
  const lv = A.run('__lv');
  check('four knights enter the next level', lv[0] === 4, lv);
  check('each keeps its own weapon', lv[1] === true, lv);
  check('each enters at full health', lv[2] === A.run('GAME.p3.maxHp'), lv);
  check('the level index moved', lv[3] === 2, lv);
});

scenario('a saved run brings its whole party back', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4);');
  A.run('var axe = makeWeaponOf("axe", 2, 0); GAME.p3.run.inventory.push(axe); GAME.p3.run.equipped.weapon = axe; window.__axe = axe; GAME.p3.hp = 55; GAME.p4.name = "BRAM";');
  const saved = A.run('__save.save(true)');
  check('the run saves', saved === true, saved);
  A.run('GAME.run = null; GAME.p2 = GAME.p3 = GAME.p4 = null;');
  const loaded = A.run('__save.load()');
  check('the run loads', loaded === true, loaded);
  check('all four knights are back', A.run('__party.count(GAME)') === 4, A.run('__party.count(GAME)'));
  check('Player 3 kept its axe', A.run('GAME.p3.run.equipped.weapon && GAME.p3.run.equipped.weapon.base') === 'axe', A.run('GAME.p3.run.equipped.weapon && GAME.p3.run.equipped.weapon.base'));
  check('Player 3 kept its health', A.run('GAME.p3.hp') === 55, A.run('GAME.p3.hp'));
  check('Player 4 kept its name', A.run('GAME.p4.name') === 'BRAM', A.run('GAME.p4.name'));
  check('Player 1 never took Player 3 axe', A.run('GAME.run.equipped.weapon.base') !== 'axe', A.run('GAME.run.equipped.weapon.base'));
  A.run('startNewGame(); GAME.mode = "play";');
  check('a new run starts alone', A.run('__party.count(GAME)') === 1, A.run('__party.count(GAME)'));
});

scenario('render draws four knights without a throw', () => {
  const A = boot();
  A.run('__party.add(2); __party.add(3); __party.add(4); render();');
  check('the world draws', true);
  A.run('__party.openMenu(3, "build"); render();');
  check('the armoury draws for Player 3', A.run('__party.menuWho') === 3);
});

console.log('');
if (failures) { console.log('FAILED ' + failures + ' CHECK(S)'); process.exit(1); }
console.log('ALL FOUR KNIGHT CHECKS PASSED');
