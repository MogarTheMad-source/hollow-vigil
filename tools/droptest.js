// Death drop and recovery for Hollow Vigil.
// Boots the real game, kills the knight, and checks that permanent profile
// items stay in the pack while ordinary gear still drops, once.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'save.js', 'coop.js', 'party4.js',
  'secret.js', 'journal.js', 'hazards.js', 'summon.js', 'pausemenu.js', 'keep.js',
  'fish.js', 'ghost.js', 'wasteland.js', 'bossscale.js', 'tuning.js'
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
  sandbox.clearInterval = clearInterval;
  sandbox.setInterval = setInterval;
  sandbox.__slotsNoReload = true;
  sandbox.localStorage = ls;
  sandbox.__pads = [fakePad(0), fakePad(1), fakePad(2), fakePad(3)];
  sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => sandbox.__pads, userAgent: 'node' };
  vm.createContext(sandbox);
  for (const f of FILES) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  sandbox.__t = function (n) { for (let i = 0; i < n; i++) sandbox.__tick(1 / 60); };
  return { sandbox, store: ls, run: code => vm.runInContext(code, sandbox) };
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

const NORMAL = `
  GAME.run.inventory.push(
    { uid: 71001, kind: 'weapon', rarity: 2, base: 'axe', name: 'Rare Axe', dmg: 15, spd: 0.9, reach: 1.02 },
    { uid: 71002, kind: 'armor', rarity: 2, base: 'scale', name: 'Scale Mail', armor: 7, mana: 0, spd: 1 },
    { uid: 71003, kind: 'relic', rarity: 3, base: 'ironskin', name: 'Iron Sigil', effect: 'armor', v: 5 }
  );
`;

function boot() {
  const A = page(makeStore());
  A.run('startNewGame(); GAME.mode = "play"; loadLevel(2, true);');
  return A;
}

scenario('permanent items are classified, plain event gear is not', () => {
  const A = boot();
  const out = A.run(`({
    t45: itemPermanent({ base: 't45', kind: 'armor' }),
    keepsake: itemPermanent({ base: 'keepsake', kind: 'relic' }),
    fish: itemPermanent({ base: 'diplomaticfish', kind: 'relic' }),
    ball: itemPermanent({ base: 'dragonball', kind: 'special' }),
    godsbane: itemPermanent({ base: 'godsbane', kind: 'weapon' }),
    favor: itemPermanent({ base: 'divinefavor', kind: 'relic' }),
    giant: itemPermanent({ base: 'giantplate', kind: 'armor', giant: true }),
    ma5: itemPermanent({ base: 'ma5', kind: 'weapon' }),
    shotgun: itemPermanent({ base: 'shotgun', kind: 'weapon' }),
    laser: itemPermanent({ base: 'laserblade', kind: 'weapon' }),
    clover: itemPermanent({ base: 'sword', kind: 'weapon', clover: true }),
    axe: itemPermanent({ base: 'axe', kind: 'weapon' })
  })`);
  check('T-45 is permanent', out.t45 === true, out);
  check('the keepsake is permanent', out.keepsake === true, out);
  check('the fish is permanent', out.fish === true, out);
  check('the Dragon Ball is permanent', out.ball === true, out);
  check('Godsbane is permanent', out.godsbane === true, out);
  check('Divine Favor is permanent', out.favor === true, out);
  check('the stone set is permanent', out.giant === true, out);
  check('the MA5 is still a normal drop', out.ma5 === false, out);
  check('the shotgun is still a normal drop', out.shotgun === false, out);
  check('the laser blade is still a normal drop', out.laser === false, out);
  check('the clover sword is still a normal drop', out.clover === false, out);
  check('a plain axe is a normal drop', out.axe === false, out);
});

scenario('a permanent item stays and never appears in the corpse', () => {
  const A = boot();
  A.run('__wasteland.give(); __ghost.give();');
  A.run(NORMAL);
  const before = A.run(`({
    t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length
  })`);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME);');
  const out = A.run(`({
    t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length,
    dropped: GAME.corpses[0].items.map(i => i.base).sort(),
    droppedT45: GAME.corpses[0].items.some(i => i.base === 't45'),
    droppedKeep: GAME.corpses[0].items.some(i => i.base === 'keepsake'),
    started: GAME.run.inventory.filter(i => isStarterItem(i)).length
  })`);
  check('the knight keeps the T-45', before.t45 === 1 && out.t45 === 1, out);
  check('the knight keeps the keepsake', before.keep === 1 && out.keep === 1, out);
  check('no permanent item is in the drop', !out.droppedT45 && !out.droppedKeep, out);
  check('the ordinary gear is in the drop', ['axe', 'scale', 'ironskin'].every(b => out.dropped.indexOf(b) >= 0), out.dropped);
  check('the starter kit comes back', out.started === 2, out);
});

scenario('respawn does not restore a second permanent copy', () => {
  const A = boot();
  A.run('__wasteland.give(); __ghost.give();');
  A.run(NORMAL);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME); GAME.mode = "play"; restartAfterDeath(GAME);');
  const out = A.run(`({
    t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length,
    level: GAME.levelIndex,
    corpses: GAME.corpses.length
  })`);
  check('one T-45, not two', out.t45 === 1, out);
  check('one keepsake, not two', out.keep === 1, out);
  check('the knight is on the first level', out.level === 0, out);
  check('the corpse still waits', out.corpses === 1, out);
});

scenario('recovery returns ordinary gear once and skips permanents', () => {
  const A = boot();
  A.run('__wasteland.give(); __ghost.give();');
  A.run(NORMAL);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME);');
  // an old corpse from before the fix may still hold a permanent item
  A.run(`GAME.corpses[0].items.push({ uid: 7300, kind: 'relic', rarity: 4, base: 'keepsake', name: 'The Forgotten Keepsake', effect: 'healing', v: 1.15 });`);
  A.run('reclaimCorpse(GAME, 0);');
  const out = A.run(`({
    axe: GAME.run.inventory.filter(i => i && i.base === 'axe').length,
    armor: GAME.run.inventory.filter(i => i && i.base === 'scale').length,
    sigil: GAME.run.inventory.filter(i => i && i.base === 'ironskin').length,
    t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length,
    corpses: GAME.corpses.length
  })`);
  check('the axe comes back once', out.axe === 1, out);
  check('the armor comes back once', out.armor === 1, out);
  check('the relic comes back once', out.sigil === 1, out);
  check('the T-45 is still one', out.t45 === 1, out);
  check('the keepsake is still one', out.keep === 1, out);
  check('the corpse is gone', out.corpses === 0, out);
  // a second recovery of the same id must not add another
  A.run(`GAME.corpses.push({ level: GAME.levelIndex, x: GAME.player.x, y: GAME.player.y, items: [{ uid: 71001, kind: 'weapon', rarity: 2, base: 'axe', name: 'Rare Axe', dmg: 15, spd: 0.9, reach: 1.02 }], gold: 0 });`);
  A.run('reclaimCorpse(GAME, GAME.corpses.length - 1);');
  check('a repeated id is not duplicated', A.run('GAME.run.inventory.filter(i => i && i.uid === 71001).length') === 1, A.run('GAME.run.inventory.filter(i => i && i.uid === 71001).length'));
});

scenario('dying twice before recovery keeps both corpses usable', () => {
  const A = boot();
  A.run(NORMAL);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME); GAME.mode = "play"; restartAfterDeath(GAME);');
  A.run(`GAME.run.inventory.push({ uid: 72001, kind: 'weapon', rarity: 2, base: 'spear', name: 'Rare Spear', dmg: 12, spd: 1.1, reach: 1.2 });`);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME);');
  check('two corpses wait', A.run('GAME.corpses.length') === 2, A.run('GAME.corpses.length'));
  A.run('for (let i = GAME.corpses.length - 1; i >= 0; i--) reclaimCorpse(GAME, i);');
  const out = A.run(`({
    axe: GAME.run.inventory.filter(i => i && i.base === 'axe').length,
    spear: GAME.run.inventory.filter(i => i && i.base === 'spear').length,
    corpses: GAME.corpses.length
  })`);
  check('the first drop is back', out.axe === 1, out);
  check('the second drop is back', out.spear === 1, out);
  check('no corpse is left', out.corpses === 0, out);
});

scenario('save and load keep the permanent items classified', () => {
  const A = boot();
  A.run('__wasteland.give(); __ghost.give();');
  A.run(NORMAL);
  A.run('GAME.player.iframes = 0; GAME.player.hp = 0; playerDie(GAME); GAME.mode = "play"; restartAfterDeath(GAME); __save.save();');
  const B = page(A.store);
  B.run('__save.load();');
  const out = B.run(`({
    t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length,
    corpseT45: (GAME.corpses[0].items || []).some(i => i.base === 't45'),
    perm: itemPermanent(GAME.run.inventory.find(i => i && i.base === 't45'))
  })`);
  check('the T-45 loads', out.t45 === 1, out);
  check('the keepsake loads', out.keep === 1, out);
  check('the loaded gear stays classified', out.perm === true, out);
  check('the corpse still holds no permanent copy', out.corpseT45 === false, out);
});

scenario('co-op keeps each knight\'s permanents apart', () => {
  const A = boot();
  A.run('__party.add(2); GAME.mode = "play";');
  A.run(`GAME.run.inventory.push({ uid: 73001, kind: 'armor', rarity: 4, base: 't45', name: 'T-45 Power Armor', armor: 14, mana: 0, spd: 0.94, permanent: true });`);
  A.run(`GAME.p2.run.inventory.push(
    { uid: 73002, kind: 'relic', rarity: 4, base: 'keepsake', name: 'The Forgotten Keepsake', effect: 'healing', v: 1.15, permanent: true },
    { uid: 73003, kind: 'weapon', rarity: 2, base: 'bow', name: 'Rare Bow', dmg: 13, spd: 1, reach: 1.1 }
  );`);
  A.run('GAME.player.iframes = 0; GAME.p2.iframes = 0; GAME.player.hp = 0; GAME.p2.hp = 0; GAME.player.dead = true; GAME.p2.dead = true; playerDie(GAME);');
  const out = A.run(`({
    corpses: GAME.corpses.map(c => ({ owner: c.owner, bases: c.items.map(i => i.base).sort() })),
    p1t45: GAME.run.inventory.filter(i => i && i.base === 't45').length,
    p1keep: GAME.run.inventory.filter(i => i && i.base === 'keepsake').length,
    p2keep: GAME.p2.run.inventory.filter(i => i && i.base === 'keepsake').length,
    p2t45: GAME.p2.run.inventory.filter(i => i && i.base === 't45').length,
    p2bow: GAME.p2.run.inventory.filter(i => i && i.base === 'bow').length
  })`);
  check('one corpse for each knight', out.corpses.length === 2 && out.corpses[0].owner !== out.corpses[1].owner, out.corpses);
  check('neither corpse holds a permanent item', out.corpses.every(c => c.bases.indexOf('t45') < 0 && c.bases.indexOf('keepsake') < 0), out.corpses);
  check('Player 1 keeps only the T-45', out.p1t45 === 1 && out.p1keep === 0, out);
  check('Player 2 keeps only the keepsake', out.p2keep === 1 && out.p2t45 === 0, out);
  check('Player 2\'s bow was dropped', out.p2bow === 0 && out.corpses.some(c => c.owner === 2 && c.bases.indexOf('bow') >= 0), out);

  // recover Player 2's corpse only
  const idx = A.run('GAME.corpses.findIndex(c => c.owner === 2)');
  A.run(`reclaimCorpse(GAME, ${idx});`);
  check('Player 2 gets the bow back', A.run('GAME.p2.run.inventory.filter(i => i && i.base === "bow").length') === 1);
  check('Player 1 did not get it', A.run('GAME.run.inventory.filter(i => i && i.base === "bow").length') === 0);
  check('the keepsake count is unchanged', A.run('GAME.p2.run.inventory.filter(i => i && i.base === "keepsake").length') === 1);
});

console.log('');
if (failures) { console.log(failures + ' CHECK(S) FAILED'); process.exit(1); }
console.log('ALL DROP CHECKS PASSED');
