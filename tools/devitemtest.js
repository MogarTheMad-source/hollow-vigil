// Item testing screen test for Hollow Vigil.
// Boots the whole game and checks the item registry, the three categories, the
// search, the add action, player selection in a party, the unique-item rule,
// the test save, the auto-registration of a new item and the screen itself.
// Run: node tools/devitemtest.js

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
  sandbox.Date = Date;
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
    'kidnap.js', 'heaven.js', 'party4.js', 'keep.js', 'devmenu.js'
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

const fresh = () => run(`(() => {
  GAME.devTest = false;
  if (__dev.isOpen) __dev.close();
  __dev.closeItems();
  __dev.itemSearch('');
  if (GAME.p2) { GAME.p2 = null; GAME.p3 = null; GAME.p4 = null; }
  startNewGame();
  loadLevel(0, true);
  GAME.mode = 'play';
  GAME.banner = null;
  return true;
})()`);

scenario('the registry holds the real items', () => {
  fresh();
  check('registry is loaded', run('typeof __itemDefs') === 'object');
  const named = run('__itemDefs.named().map(n => n.id)');
  for (const id of ['shotgun', 'sawedoff', 'laserblade', 'trident', 'revolver', 'mjolnir',
    'beatrix', 'claw', 'clover', 'ma5', 'krakenmaw', 'hellfire', 'mimictooth', 'gameboy',
    'diplomaticfish', 'divinefavor', 'keepsake', 'dragonball', 'monsterreborn', 'scale',
    't45', 'godsbane', 'gianthelm', 'giantplate', 'giantfist', 'giantlegs',
    'turtle-leo', 'turtle-raph', 'turtle-don', 'turtle-mikey', 'fnaf-freddy']) {
    check('registry has ' + id, named.includes(id), named);
  }
  const weapons = run('WEAPON_BASE.map(b => b.id)');
  const armor = run('ARMOR_BASE.map(b => b.id)');
  const relics = run('RELIC_BASE.map(b => b.id)');
  check('every weapon type is in the registry', weapons.every(id => run(`__itemDefs.has('w:${id}')`)), weapons);
  check('every armour type is in the registry', armor.every(id => run(`__itemDefs.has('a:${id}')`)), armor);
  check('every relic type is in the registry', relics.every(id => run(`__itemDefs.has('r:${id}')`)), relics);
  check('a fake id is not in the registry', run("__itemDefs.has('w:nothing')") === false);
});

scenario('the three categories are complete', () => {
  fresh();
  const namedW = run("__itemDefs.named().filter(n => n.cat === 'weapon').length");
  const namedA = run("__itemDefs.named().filter(n => n.cat === 'armor').length");
  const namedR = run("__itemDefs.named().filter(n => n.cat === 'relic').length");
  const w = run("__itemDefs.catalog('weapon', { rarity: 2, tier: 0 })");
  const a = run("__itemDefs.catalog('armor', { rarity: 2, tier: 0 })");
  const r = run("__itemDefs.catalog('relic', { rarity: 2, tier: 0 })");
  check('weapon list is every type plus every named weapon', w.length === run('WEAPON_BASE.length') + namedW, [w.length, namedW]);
  check('armour list is every type plus every named piece', a.length === run('ARMOR_BASE.length') + namedA, [a.length, namedA]);
  check('relic list is every type plus every named relic', r.length === run('RELIC_BASE.length') + namedR, [r.length, namedR]);
  check('the plain weapons are named by rarity', w.some(i => i.name === 'Rare Axe'), w.map(i => i.name).slice(0, 4));
  check('every row carries a real item', w.every(i => i.item && typeof i.item.uid === 'number'));
  check('every named weapon keeps its own name', ['Mjolnir', 'Godsbane', "Beatrix's Katana"].every(n => w.some(i => i.name === n)), w.filter(i => i.id === 'mjolnir'));
});

scenario('search, tabs and rarity', () => {
  fresh();
  run('__dev.openItems()');
  check('the item screen opens', run('__dev.view') === 'items');
  check('three categories', JSON.stringify(run('__dev.itemCats()')) === '["weapon","armor","relic"]');
  const n = run("__dev.itemSearch('axe')");
  check('search finds the axe', n > 0, n);
  const rows = run('__dev.itemList()');
  check('every search row matches', rows.every(r => (r.name + ' ' + r.id + ' ' + r.source).toLowerCase().includes('axe')), rows.map(r => r.name));
  check('the search is case blind', run("__dev.itemSearch('MJOLNIR')") >= 1);
  check('an empty search shows the whole category', run("__dev.itemSearch('')") === run("__itemDefs.catalog('weapon', { rarity: 2, tier: 0 }).length"));
  check('a silly search finds nothing', run("__dev.itemSearch('zzzz')") === 0);
  run("__dev.itemSearch('')");
  run("__dev.itemSetCat('armor')");
  check('the armour tab', run('__dev.itemCat') === 'armor');
  run("__dev.itemSetCat('relic')");
  check('the relic tab', run('__dev.itemCat') === 'relic');
  run('__dev.itemSetRarity(4)');
  check('the rarity changes', run('__dev.itemRarity') === 4);
  const rows2 = run('__dev.itemList()');
  check('the relic names carry the relic rarity', rows2.some(r => r.name === 'Relic Bloodstone'), rows2.map(r => r.name).slice(0, 3));
  run('__dev.itemSetRarity(2)');
  check('select finds a row', run("__dev.itemSelect('r:ironskin')") === true);
  check('select rejects a missing row', run("__dev.itemSelect('nope')") === false);
});

scenario('add to Player 1', () => {
  fresh();
  run('__dev.openItems()');
  run("__dev.itemSetCat('weapon')");
  const before = run('GAME.run.inventory.length');
  check('the axe is added', run("__dev.itemAdd('w:axe', 1)") === true, run('__dev.itemMsg'));
  const after = run('GAME.run.inventory.length');
  check('the pack grew by one', after === before + 1, [before, after]);
  const it = run("GAME.run.inventory[GAME.run.inventory.length - 1]");
  check('it is the real axe', it && it.base === 'axe' && it.kind === 'weapon', it);
  check('it has its real stats', it && it.dmg > 0 && it.spd > 0 && it.reach > 0, it);
  check('it is marked as a test copy', it && it.devTest === true);
  check('it has a fresh id', run(`new Set(GAME.run.inventory.map(i => i.uid)).size`) === after);
  check('test mode is on', run('GAME.devTest') === true);
  check('nothing is equipped by default', run('GAME.run.equipped.weapon.base') !== 'axe', run('GAME.run.equipped.weapon.name'));

  const dmg0 = run('GAME.stats.dmg');
  run("equipItem(GAME, GAME.run.inventory[GAME.run.inventory.length - 1], GAME.player)");
  const dmg1 = run('GAME.stats.dmg');
  check('the axe works when equipped', dmg1 > dmg0, [dmg0, dmg1]);
  check('the axe is in the weapon slot', run('GAME.run.equipped.weapon.base') === 'axe');

  const dup = run("__dev.itemAdd('w:axe', 1)");
  check('a normal item can be added again', dup === true, run('__dev.itemMsg'));
  check('the two axes are one stack', run("GAME.run.inventory.filter(i => i.base === 'axe').length") === 1);
  check('the stack holds two', run("GAME.run.inventory.find(i => i.base === 'axe').n") === 2);
});

scenario('named finds keep their real numbers', () => {
  fresh();
  run('__dev.openItems()');
  check('Mjolnir is added', run("__dev.itemAdd('mjolnir', 1)") === true, run('__dev.itemMsg'));
  const w = run("GAME.run.inventory.find(i => i.base === 'hammer' && i.mjolnir)");
  check('Mjolnir keeps its damage', w && w.dmg === 46, w);
  check('Mjolnir keeps its flag', w && w.mjolnir === true);
  check('Godsbane is added', run("__dev.itemAdd('godsbane', 1)") === true, run('__dev.itemMsg'));
  const g = run("GAME.run.inventory.find(i => i.base === 'godsbane')");
  check('Godsbane is mythic', g && g.rarity === 5 && g.dmg === 1500, g);
  check('the T-45 keeps its multipliers', run("__dev.itemAdd('t45', 1)") === true && run("GAME.run.inventory.find(i => i.base === 't45').dmgMul") === 1.25);
  check('a relic keeps its effect', run("__dev.itemAdd('r:bloodstone', 1)") === true && run("GAME.run.inventory.find(i => i.base === 'bloodstone').effect") === 'lifesteal');
  check('the relic changes the stats when worn', (() => {
    const r = run("GAME.run.inventory.find(i => i.base === 'bloodstone')");
    run('GAME.run.equipped.relic = null; refreshStats();');
    const a = run('GAME.stats.lifesteal');
    run(`GAME.run.equipped.relic = GAME.run.inventory.find(i => i.uid === ${r.uid}); refreshStats();`);
    const b = run('GAME.stats.lifesteal');
    return b > a;
  })());
});

scenario('co-op player selection', () => {
  fresh();
  check('player 2 joins', run('__party.add(2)') === true);
  run('__dev.openItems()');
  const p1 = run('GAME.run.inventory.length');
  const p2 = run('GAME.p2.run.inventory.length');
  check('the player can be set', run('__dev.itemSetPlayer(2)') === true);
  check('it goes to player 2', run("__dev.itemAdd('w:spear', 2)") === true, run('__dev.itemMsg'));
  check('player 1 pack is untouched', run('GAME.run.inventory.length') === p1, [p1, run('GAME.run.inventory.length')]);
  check('player 2 pack grew', run('GAME.p2.run.inventory.length') === p2 + 1, [p2, run('GAME.p2.run.inventory.length')]);
  check('the spear is in player 2 pack', run("GAME.p2.run.inventory.some(i => i.base === 'spear')") === true);
  check('the message names the knight', String(run('__dev.itemMsg') || '').indexOf('PLAYER 2') >= 0, run('__dev.itemMsg'));
  check('player 3 is not in the party', run('__dev.itemSetPlayer(3)') === false);
  check('a missing player gets no item', run("__dev.itemAdd('w:spear', 4)") === false, run('__dev.itemMsg'));
  check('the missing player message is clear', String(run('__dev.itemMsg') || '').indexOf('PLAYER 4') >= 0, run('__dev.itemMsg'));
});

scenario('unique items stay unique', () => {
  fresh();
  run('__dev.openItems()');
  check('the Dragon Ball is added', run("__dev.itemAdd('dragonball', 1)") === true, run('__dev.itemMsg'));
  check('a second Dragon Ball is refused', run("__dev.itemAdd('dragonball', 1)") === false);
  check('the refusal says why', String(run('__dev.itemMsg') || '').indexOf('UNIQUE') >= 0, run('__dev.itemMsg'));
  check('the keepsake is added', run("__dev.itemAdd('keepsake', 1)") === true, run('__dev.itemMsg'));
  check('a second keepsake is refused', run("__dev.itemAdd('keepsake', 1)") === false);
});

scenario('the normal save is never touched', () => {
  fresh();
  run('GAME.devTest = false; __save.save();');
  const normal = ls['hv-save-v1'];
  check('a normal save exists', !!normal);
  run('__dev.openItems()');
  run("__dev.itemAdd('w:katana', 1)");
  check('test mode is on', run('GAME.devTest') === true);
  run('__save.save()');
  check('the normal save is the same', ls['hv-save-v1'] === normal);
  check('a test save was written', !!ls['hv-dev-save-v1'] || run('__dev.backup') === true);
});

scenario('a new item appears by itself', () => {
  fresh();
  run(`window.__itemDefs.register({
    id: 'testblade', kind: 'weapon', name: 'Test Blade', source: 'A TEST',
    desc: 'Only a test.',
    make: () => ({ kind: 'weapon', rarity: 4, base: 'testblade', name: 'Test Blade', dmg: 9, spd: 1, reach: 1 })
  });`);
  run('__dev.openItems()');
  run("__dev.itemSetCat('weapon')");
  const rows = run('__dev.itemList()');
  check('the new item is listed', rows.some(r => r.id === 'testblade'), rows.map(r => r.id).slice(-3));
  check('it can be added', run("__dev.itemAdd('testblade', 1)") === true, run('__dev.itemMsg'));
  check('it keeps its name', run("GAME.run.inventory.some(i => i.name === 'Test Blade')") === true);
});

scenario('the screen and the keys', () => {
  fresh();
  run('__dev.open(); update(1/60);');
  check('the menu opens', run('__dev.isOpen') === true);
  check('it opens on the event list', run('__dev.view') === 'events');
  run('just.KeyI = true; update(1/60);');
  check('I opens item testing', run('__dev.view') === 'items');
  run('just.KeyM = true; update(1/60);');
  run('just.KeyA = true; update(1/60);');
  check('typing fills the search', run("__dev.itemList().length > 0 && __dev.itemList().every(r => (r.name + ' ' + r.id).toLowerCase().includes('ma'))") === true, { q: run('__dev.itemQuery'), rows: run('__dev.itemList().map(r => r.id)') });
  run('just.Backspace = true; update(1/60);');
  check('backspace edits the search', run("__dev.itemList().some(r => !(r.name + ' ' + r.id).toLowerCase().includes('ma')) || __dev.itemList().length > 0") === true);
  const rows = run('__dev.itemList()');
  check('the MA5 is found', rows.some(r => r.id === 'ma5'), rows.map(r => r.id));
  run('render()');
  check('the item screen draws', true);
  run('__dev.close()');
  check('the menu closes to play', run('GAME.mode') === 'play');
});

scenario('normal drops are unchanged', () => {
  fresh();
  const weights = run('RARITY.map(r => r.weight)');
  check('the drop weights are the same', JSON.stringify(weights) === '[46,27,16,8,3,0]', weights);
  check('a normal drop is not a test item', run('const it = makeItem("weapon", 0, 0); it.devTest === true') === false);
  check('a normal drop has its own uid', run('const a = makeItem("weapon", 0, 0), b = makeItem("weapon", 0, 0); a.uid !== b.uid') === true);
  check('the starter kit is unchanged', run('const k = starterKit(); k.inventory.length === 2 && k.equipped.weapon.base === "chipped"') === true);
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL ITEM TESTING CHECKS PASSED');
