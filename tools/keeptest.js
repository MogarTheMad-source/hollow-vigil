// THE HOLLOW KEEP, end to end, for Hollow Vigil.
// Boots the real game scripts on a stand-in browser store, opens the Keep on a
// save slot, and uses every arch the way a player would: the smith, the book,
// the trophies, the friends, the keeper's stall, the training post, and the
// gate that leads back onto the road. Then it reloads the page and checks that
// each slot kept its own Keep.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
  'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
  'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js', 'pausemenu.js',
  'ngplus.js', 'smithweapons.js', 'keep.js', 'ngrewards.js', 'gatheringhall.js'
];

// a localStorage that behaves like the real one: it can list its own keys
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
    width: 640, height: 360, getContext: () => ctxStub,
    addEventListener: noop, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
  };
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.addEventListener = noop;
  sandbox.removeEventListener = noop;
  sandbox.document = { getElementById: () => canvasStub, addEventListener: noop, body: { dataset: {} } };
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

function fresh(n) {
  const A = page(STORE);
  A.run(`__save.create(${n});`);
  return A;
}

// ---------------------------------------------------------------- the hall
scenario('the hall exists and the menu reaches it', () => {
  const A = fresh(1);
  const info = A.run('({ stations: __keep.stations(), has: !!window.__keep, rows: __menu.menu.map(m => m.id) })');
  check('seven arches', info.stations.length === 7, info.stations);
  check('every arch is one of the seven', info.stations.join(',') ===
    'gate,smith,journal,trophy,gathering,merchant,training', info.stations);
  check('the menu offers the keep', info.rows.indexOf('keep') >= 0, info.rows);

  A.run('GAME.mode = "title"; GAME.level = null; __menu.open("keep");');
  const open = A.run('({ mode: GAME.mode, isOpen: __keep.isOpen, station: __keep.station })');
  check('the menu opens the keep', open.mode === 'keep' && open.isOpen === true, open);
  check('the knight starts at the gate', open.station === 'gate', open.station);
  const hall = A.run('({ name: GAME.level && GAME.level.def.name, width: GAME.level && GAME.level.width, player: !!GAME.player, floor: GAME.level && GAME.level.groundY })');
  check('the hall loads its own floor', hall.name === 'THE HOLLOW KEEP' && hall.width > 2000 && hall.player === true, hall);

  A.run('__tick(1/60)');
  check('the hall draws without a level', A.run('GAME.mode === "keep"'));
});

scenario('the knight walks the hall and talks to its keepers', () => {
  const A = page(STORE);
  A.run('__keep.open()');
  const start = A.run('({ x: GAME.player.x, cam: GAME.cam.x, floor: GAME.level.groundY, station: __keep.station })');
  check('the knight stands by the gate', start.station === 'gate', start);
  A.run('for (let i = 0; i < 10; i++) __tick(1/60);');
  check('the knight lands on the floor', Math.abs(A.run('GAME.level.groundY - (GAME.player.y + GAME.player.h)')) < 1, A.run('GAME.player.y'));

  const walk = (key, want, max) => {
    A.run('keys.' + key + ' = true;');
    let ok = false;
    for (let i = 0; i < max; i++) {
      A.run('__tick(1/60);');
      if (A.run('__keep.station') === want) { ok = true; break; }
    }
    A.run('keys.' + key + ' = false;');
    return ok;
  };
  check('walking right reaches the smith', walk('ArrowRight', 'smith', 320), A.run('__keep.station'));
  const moved = A.run('({ x: GAME.player.x, cam: GAME.cam.x })');
  check('the knight really moved', moved.x > start.x + 200, [start.x, moved.x]);
  check('the camera followed', moved.cam > start.cam, [start.cam, moved.cam]);
  check('walking on reaches the book', walk('ArrowRight', 'journal', 320), A.run('__keep.station'));
  check('walking left walks back', walk('ArrowLeft', 'smith', 320), A.run('__keep.station'));

  // the far door is the way back, and the wall stops the knight
  check('walking right reaches the door out', walk('ArrowRight', 'training', 900), A.run('__keep.station'));
  A.run('keys.ArrowRight = true; for (let i = 0; i < 600; i++) __tick(1/60); keys.ArrowRight = false;');
  check('the far wall holds the knight', A.run('GAME.player.x') <= A.run('GAME.level.width - 30'), A.run('GAME.player.x'));

  // a keeper is spoken to with the game\'s own banner dialogue
  A.run('__keep.station = "merchant"; __tick(1/60);');
  check('the keeper is in reach', A.run('__keep.station') === 'merchant', A.run('__keep.station'));
  A.run('just.KeyE = true; __tick(1/60);');
  check('E opens the talk', A.run('__keep.talking') === 'merchant', A.run('__keep.talking'));
  check('the line comes on the banner', /WAYFARER/.test(A.run('GAME.banner && GAME.banner.text')), A.run('GAME.banner'));
  A.run('just.Enter = true; __tick(1/60);');
  check('the talk moves to the next line', A.run('__keep.talking') === 'merchant' && A.run('GAME.banner && GAME.banner.sub').length > 10, A.run('GAME.banner'));
  A.run('just.Enter = true; __tick(1/60);');
  check('the talk ends at the stall', A.run('__keep.panel') === 'merchant' && A.run('__keep.talking') === null, A.run('__keep.panel'));
  A.run('just.Escape = true; __tick(1/60);');
  check('escape closes the panel, not the keep', A.run('__keep.panel') === null && A.run('__keep.isOpen') === true);

  // a tap on the keeper the knight stands beside starts the same talk
  const tap = A.run('({ x: __keep.folkAt("trophy") - GAME.cam.x, y: GAME.level.groundY - 40 })');
  A.run('__keep.station = "trophy"; __tick(1/60);');
  const spot = A.run('({ x: __keep.folkAt("trophy") - GAME.cam.x, y: GAME.level.groundY - 40 })');
  A.run(`mouse.x = ${spot.x}; mouse.y = ${spot.y}; mouse.justDown = true; __tick(1/60);`);
  check('a tap starts the talk too', A.run('__keep.talking') === 'trophy', A.run('__keep.talking'));
  A.run('just.Enter = true; __tick(1/60);');
  A.run('just.Enter = true; __tick(1/60);');
  check('the tap talk opens the Trophy Room too', A.run('__ngrewards.active') === true && A.run('GAME.mode') === 'trophy', A.run('GAME.mode'));
  A.run('__ngrewards.exit();');
});

scenario('every arch opens and closes again', () => {
  const A = page(STORE);
  A.run('__keep.open()');
  for (const id of A.run('__keep.stations()')) {
    A.run(`__keep.openPanel("${id}"); __tick(1/60);`);
    if (id === 'journal') {
      check('the book opens from its room', A.run('GAME.mode') === 'journal' && A.run('__journal.isOpen') === true);
      A.run('__journal.close(); __tick(1/60);');
      check('the book closes back into the keep', A.run('GAME.mode') === 'keep', A.run('GAME.mode'));
    } else if (id === 'trophy') {
      const p = A.run('({ panel: __keep.panel, mode: GAME.mode, active: __ngrewards.active })');
      check('trophy walks into its room', p.panel === null && p.mode === 'trophy' && p.active === true, p);
      A.run('just.Escape = true; __tick(1/60);');
      check('escape returns to the keep hall', A.run('GAME.mode') === 'keep' && A.run('__ngrewards.active') === false, A.run('GAME.mode'));
    } else if (id === 'gathering') {
      const p = A.run('({ panel: __keep.panel, mode: GAME.mode, active: __gatheringhall.active })');
      check('the gathering hall is walked into', p.panel === null && p.mode === 'gatheringhall' && p.active === true, p);
      A.run('just.Escape = true; __tick(1/60);');
      check('escape returns to the keep hall', A.run('GAME.mode') === 'keep' && A.run('__gatheringhall.active') === false, A.run('GAME.mode'));
    } else {
      const p = A.run('({ panel: __keep.panel, mode: GAME.mode })');
      check(id + ' opens', p.panel === id && p.mode === 'keep', p);
      A.run('__tick(1/60)');
      A.run('just.Escape = true; __tick(1/60);');
      check(id + ' closes', A.run('__keep.panel') === null, A.run('__keep.panel'));
    }
  }
});

// ---------------------------------------------------------------- rarity
scenario('Mythic is a new top tier and no drop rolls it', () => {
  const A = page(STORE);
  const r = A.run('RARITY.map(x => ({ name: x.name, color: x.color }))');
  check('there are six tiers now', r.length === 6, r.length);
  check('the five old names are unchanged',
    r.slice(0, 5).map(x => x.name).join(',') === 'Worn,Fine,Rare,Cursed,Relic', r.map(x => x.name));
  check('the five old colours are unchanged',
    r.slice(0, 5).map(x => x.color).join(',') === '#9aa3b2,#7fd2a0,#6fa8ff,#c07cff,#ffc94d', r.map(x => x.color));
  check('Mythic is the top tier', r[5] && r[5].name === 'Mythic', r[5]);
  check('Mythic is orange', r[5] && r[5].color === '#ff8a2b', r[5] && r[5].color);
  check('no drop ever falls as Mythic',
    A.run('(() => { for (let i = 0; i < 900; i++) if (rollRarity(10) === 5) return false; return true; })()') === true);
  check('a rolled weapon still lands on an old tier',
    A.run('(() => { for (let i = 0; i < 60; i++) { const r = makeWeaponOf("longsword", rollRarity(0), 0).rarity; if (r >= 5) return false; } return true; })()') === true);
});

// ---------------------------------------------------------------- blacksmith
scenario('the smith will not sell a godkiller for nothing', () => {
  const S = makeStore();
  const A = page(S);
  A.run('__save.create(2); __save.loadSlot(2); __keep.open(); GAME.run.gold = 10; __keep.station = "smith"; __keep.openPanel("smith");');
  A.run('just.Enter = true; __tick(1/60);');
  const out = A.run('({ owns: __keep.owns(), gold: GAME.run.gold, carried: __keep.carried(), msg: __keep.smithMsg })');
  check('the smith refuses', out.owns === false, out);
  check('the gold is untouched', out.gold === 10, out.gold);
  check('nothing is in the pack', out.carried === false);
  check('he says what is owed', /1,000,000/.test(out.msg || ''), out.msg);
});

scenario('a million buys the mythic blade, and combat agrees', () => {
  const S = makeStore();
  const A = page(S);
  A.run('__save.create(2); __save.loadSlot(2); __keep.open(); __keep.station = "smith"; __keep.openPanel("smith");');
  const spec = A.run('({ price: __keep.godsbanePrice, dmg: __keep.godsbaneDmg, tier: __keep.godsbaneRarity, text: __keep.priceText() })');
  check('the price is exactly 1,000,000', spec.price === 1000000, spec.price);
  check('the price reads 1,000,000', spec.text === '1,000,000', spec.text);
  check('the damage is exactly 1,500', spec.dmg === 1500, spec.dmg);
  check('it is the Mythic tier', spec.tier === 5, spec.tier);

  // one coin short
  A.run('GAME.run.gold = 999999; just.Enter = true; __tick(1/60);');
  let out = A.run('({ owns: __keep.owns(), gold: GAME.run.gold, carried: __keep.carried(), msg: __keep.smithMsg })');
  check('999,999 is refused', out.owns === false && out.carried === false, out);
  check('no gold is taken when refused', out.gold === 999999, out.gold);
  check('the refusal names the price', /NOT ENOUGH GOLD/.test(out.msg) && /1,000,000/.test(out.msg), out.msg);

  // exactly a million
  A.run('GAME.run.gold = 1000000; just.Enter = true; __tick(1/60);');
  out = A.run(`({
    owns: __keep.owns(), gold: GAME.run.gold, carried: __keep.carried(),
    w: GAME.run.equipped.weapon, sale: __keep.sale,
    inv: GAME.run.inventory.filter(i => i.base === 'godsbane').length
  })`);
  check('the blade is forged', out.owns === true && out.carried === true, out);
  check('exactly a million is taken', out.gold === 0, out.gold);
  check('the blade is in the hand', out.w && out.w.name === 'Godsbane', out.w && out.w.name);
  check('the weapon carries 1,500', out.w && out.w.dmg === 1500, out.w && out.w.dmg);
  check('the weapon is Mythic', out.w && out.w.rarity === 5, out.w && out.w.rarity);
  check('its colour is orange', A.run('itemColor(GAME.run.equipped.weapon)') === '#ff8a2b');
  check('the card prints 1,500', /1500/.test(A.run('itemDesc(GAME.run.equipped.weapon)')), A.run('itemDesc(GAME.run.equipped.weapon)'));
  check('the sale talk opens', out.sale === 0, out.sale);
  check('the pack holds one blade', out.inv === 1, out.inv);

  // the smith has three more lines
  A.run('just.Enter = true; __tick(1/60);');
  check('the smith speaks first', A.run('__keep.sale') === 1, A.run('__keep.sale'));
  A.run('just.Enter = true; __tick(1/60);');
  check('then the knight', A.run('__keep.sale') === 2, A.run('__keep.sale'));
  A.run('just.Enter = true; __tick(1/60);');
  check('then the smith closes it', A.run('__keep.sale') === -1, A.run('__keep.sale'));

  // a second press cannot charge twice
  A.run('GAME.run.gold = 5000; just.Enter = true; __tick(1/60);');
  check('a second press takes no gold', A.run('GAME.run.gold') === 5000, A.run('GAME.run.gold'));
  check('still one blade in the pack', A.run('GAME.run.inventory.filter(i => i.base === "godsbane").length') === 1);
  check('the smith says it is on your back', /ALREADY ON YOUR BACK/.test(A.run('__keep.smithMsg')), A.run('__keep.smithMsg'));

  // the journal records the blade
  check('the journal has a page for it', A.run('__journal.entries.some(e => e.id === "godsbane")'));
  check('the page is written when the blade is forged', A.run('__journal.has("godsbane")') === true);

  // real combat: a swing has to carry the 1,500
  A.run('__keep.close(); __save.load();');
  const fight = A.run(`(() => {
    const g = GAME;
    if (!g.level) return { err: 'no level' };
    const e = createEnemy('grunt', g.player.x + 22, g.level.groundY, 0);
    e.hp = 999999;
    g.enemies = [e];
    g.player.face = 1;
    g.player.stam = 100;
    g.player.iframes = 0;
    const before = e.hp;
    startAttack(g, g.player, 'light');
    for (let i = 0; i < 60; i++) __tick(1 / 60);
    return { stats: g.stats.dmg, dealt: before - e.hp, hp: e.hp };
  })()`);
  check('the knight stats include 1,500', fight.stats >= 1500, fight);
  check('one swing deals at least 1,500', fight.dealt >= 1500, fight);

  // saving and loading keeps the blade and its tier
  A.run('__save.save(false);');
  const kept = A.run('(() => { __save.load(); const w = GAME.run.inventory.filter(i => i.base === "godsbane"); return { n: w.length, rarity: w[0] ? w[0].rarity : -1, dmg: w[0] ? w[0].dmg : 0, gold: GAME.run.gold }; })()');
  check('a reload keeps the blade', kept.n === 1, kept);
  check('it is still Mythic after a reload', kept.rarity === 5, kept.rarity);
  check('it still says 1,500 after a reload', kept.dmg === 1500, kept.dmg);
});

scenario('the forge remembers per slot, not per browser', () => {
  const S = makeStore();
  const A = page(S);
  A.run('__save.create(1); __save.create(2);');
  A.run('__save.loadSlot(2); __keep.open(); GAME.run.gold = 1000000; __keep.station = "smith"; __keep.openPanel("smith"); just.Enter = true; __tick(1/60); __keep.close();');
  check('slot 2 owns the blade', A.run('__keep.owns()') === true);
  const slot2 = A.run('__save.slot(2)');
  check('the slot keeps the gold', slot2.gold === 0, slot2.gold);
  check('the slot keeps the blade', /godsbane/.test(A.run('localStorage.getItem("hv-save-v1") || ""')));
  check('the slot keeps the unlock', slot2.profile['hv-godsbane-v1-s2'] === '1', slot2.profile);

  A.run('__save.loadSlot(1); startNewGame();');
  check('slot 1 starts without it', A.run('GAME.run.inventory.some(i => i.base === "godsbane")') === false);
  A.run('__keep.open()');
  check('slot 1 must still pay', A.run('__keep.owns()') === false);
  A.run('__keep.close(); __save.loadSlot(2); startNewGame();');
  check('a fresh run of slot 2 still has it', A.run('GAME.run.inventory.some(i => i.base === "godsbane")') === true);
});

// ---------------------------------------------------------------- trophies
scenario('the trophy hall fills itself', () => {
  const A = page(STORE);
  A.run('__keep.open()');
  const before = A.run('__keep.kings()');
  check('thirteen kings are listed', before.length === 13, before.length);
  check('the hall agrees with the helmets', A.run('__keep.felled().length === __helmets.bosses.length'), A.run('__keep.felled()'));

  const was = A.run('__keep.kings().filter(k => !k.dead).length');
  A.run('__helmets.record(2);');
  const now = A.run('__keep.kings()');
  check('a new kill lights a name', now.filter(k => !k.dead).length === was - 1, was);
  check('the felled count rose', A.run('__keep.felled().length') === before.filter(k => k.dead).length + 1, A.run('__keep.felled()'));
  check('every king has a name', now.every(k => k.name && k.name.length > 2), now[0]);
  A.run('__keep.openPanel("trophy"); __tick(1/60);');
  check('the room draws', A.run('GAME.mode') === 'trophy' && A.run('__ngrewards.active') === true);
  A.run('__ngrewards.exit();');
});

// ---------------------------------------------------------------- companions
scenario('the companion hall sets the call', () => {
  const A = page(STORE);
  A.run('__keep.open()');
  A.run(`GAME.run.doc = true; window.__dragon = { friend: true, used: false, summon: () => true };`);
  A.run('__keep.openPanel("friends");');
  const list = A.run('__keep.friends()');
  check('the friends are listed', list.length === 2, list);
  check('the dragon is one of them', list.indexOf('dragon') >= 0, list);

  A.run('__keep.friendSel = 1; __tick(1/60); just.Enter = true; __tick(1/60);');
  check('enter sets the call', A.run('__summon.pick') === 1, A.run('__summon.pick'));
  A.run('__keep.friendSel = 0; __tick(1/60); just.Enter = true; __tick(1/60);');
  check('and sets it back', A.run('__summon.pick') === 0);

  // a hall with no friends is honest about it
  const B = page(STORE);
  B.run('__keep.open(); delete window.__dragon; GAME.run.doc = false; __keep.openPanel("friends"); __tick(1/60);');
  check('an empty hall says so', B.run('__keep.friends().length') === 0);
});

// ---------------------------------------------------------------- merchant
scenario("the keeper's stall sells with the run's gold", () => {
  const A = page(STORE);
  A.run('__keep.open(); GAME.run.doc = false; GAME.run.gold = 900; __keep.openPanel("merchant");');
  const stock = A.run('__keep.stock()');
  check('there are wares', stock.length >= 3, stock.length);
  const gold = A.run('GAME.run.gold');
  const pack = A.run('GAME.run.inventory.length');
  A.run('__keep.shopIndex = 0; just.Enter = true; __tick(1/60);');
  const after = A.run('({ gold: GAME.run.gold, pack: GAME.run.inventory.length, sold: __keep.stock()[0].sold })');
  check('the first ware is sold', after.sold === true, after);
  check('the gold went down', after.gold < gold, [gold, after.gold]);
  check('the pack grew', after.pack > pack, [pack, after.pack]);

  const gold2 = after.gold;
  A.run('__keep.shopIndex = 0; just.Enter = true; __tick(1/60);');
  check('a sold ware cannot be bought twice', A.run('GAME.run.gold') === gold2);

  // the stall is empty of money, not of words
  A.run('GAME.run.gold = 0; __keep.shopIndex = 1; just.Enter = true; __tick(1/60);');
  check('no gold, no ware', A.run('GAME.run.gold') === 0 && A.run('__keep.stock()[1].sold') === false);
});

// ---------------------------------------------------------------- training
scenario('the drill strikes a post and pays nothing', () => {
  const A = page(STORE);
  A.run('__keep.open(); __keep.openPanel("training");');
  const before = A.run(`({
    gold: GAME.run.gold,
    notes: __journal.found,
    pack: GAME.run.inventory.length,
    saved: __save.slot(1).savedAt,
    weapon: GAME.run.equipped.weapon.name
  })`);
  for (let i = 0; i < 4; i++) A.run('just.Enter = true; __tick(1/60);');
  const post = A.run('__keep.post');
  check('the post takes hits', post.hits === 4, post);
  check('the post loses health', post.hp < post.maxHp, post);
  check('damage is counted', post.total > 0, post.total);
  check('no gold is made', A.run('GAME.run.gold') === before.gold, [before.gold, A.run('GAME.run.gold')]);
  check('no journal page is written', A.run('__journal.found') === before.notes);
  check('no item is dropped', A.run('GAME.run.inventory.length') === before.pack);

  // testing a weapon really equips it
  A.run('GAME.run.inventory.push({ uid: 9001, kind: "weapon", rarity: 2, base: "greatsword", name: "Test Greatsword", dmg: 20, spd: 0.9, reach: 1.1 });');
  A.run('just.ArrowDown = true; __tick(1/60);');
  const now = A.run('GAME.run.equipped.weapon.name');
  check('the drill changes the weapon in hand', now !== before.weapon, [before.weapon, now]);
  check('and the stats follow', A.run('GAME.stats && GAME.stats.dmg > 0'));

  A.run('__keep.resetPost();');
  check('a fresh post is whole', A.run('__keep.post').hp === A.run('__keep.post').maxHp);
});

// ---------------------------------------------------------------- the gate
scenario('the gate leads onto the road', () => {
  const A = page(STORE);
  A.run('__save.loadSlot(1); GAME.mode = "title"; GAME.level = null; __keep.open(); __keep.openPanel("gate");');
  check('the ledger can be read', A.run('__keep.quests') === false);
  A.run('just.KeyT = true; __tick(1/60);');
  check('T opens the ledger', A.run('__keep.quests') === true);
  A.run('__tick(1/60)');

  A.run('just.Enter = true; __tick(1/60);');
  const play = A.run('({ mode: GAME.mode, level: !!GAME.level, player: !!GAME.player, open: __keep.isOpen })');
  check('enter enters the campaign', play.mode === 'play' && play.level && play.player, play);
  check('the keep is left behind', play.open === false);
  check('the run is still the slot run', A.run('GAME.run && GAME.run.inventory.length > 0'));
});

scenario('a new vigil starts from the gate', () => {
  const A = page(STORE);
  A.run('__save.loadSlot(2); __keep.open(); GAME.run.gold = 1000000; __keep.openPanel("smith"); just.Enter = true; __tick(1/60);');
  A.run('__keep.openPanel("gate"); GAME.run.gold = 4242;');
  A.run('just.KeyN = true; __tick(1/60);');
  const out = A.run('({ mode: GAME.mode, level: GAME.levelIndex, gold: GAME.run.gold, hasBlade: GAME.run.inventory.some(i => i.base === "godsbane") })');
  check('N begins a new run at level one', out.mode === 'play' && out.level === 0, out);
  check('a new run starts with its own purse', out.gold === 0, out.gold);
  check('the forged blade comes along', out.hasBlade === true, out);
});

// ---------------------------------------------------------------- returns
scenario('a finished vigil sends the knight home', () => {
  const A = page(STORE);
  A.run('__save.loadSlot(1); GAME.mode = "win"; __tick(1/60);');
  check('the win screen is drawn', A.run('GAME.mode') === 'win');
  check('the keep is not open yet', A.run('__keep.isOpen') === false);
  A.run('just.KeyK = true; __tick(1/60);');
  const out = A.run('({ mode: GAME.mode, open: __keep.isOpen })');
  check('K returns to the keep', out.mode === 'keep' && out.open === true, out);
  check('the hall is drawn again', A.run('__tick(1/60), GAME.mode') === 'keep');
});

// ---------------------------------------------------------------- save
scenario('the keep writes its own slot and no other', () => {
  const A = page(STORE);
  A.run('__save.loadSlot(1); GAME.mode = "title"; GAME.level = null; __keep.open(); GAME.run.gold = 777; __keep.close();');
  const s1 = A.run('__save.slot(1)');
  const s3 = A.run('__save.slot(3)');
  check('slot 1 keeps the gold', s1.gold === 777, s1.gold);
  check('the level is untouched by the hall', s1.level === 0, s1.level);
  check('slot 3 is not touched', s3.gold !== 777 || s3.empty);

  // the page reloads on the same store
  const B = page(STORE);
  B.run('__keep.open()');
  check('the reloaded keep sees the gold', B.run('GAME.run.gold') === 777, B.run('GAME.run.gold'));
  check('and the slot still loads onto the road', B.run('__save.load()') === true && B.run('GAME.mode') === 'play');
});

scenario('the hall never breaks the title screen or the road', () => {
  const A = page(STORE);
  A.run('GAME.mode = "title"; GAME.level = null; __tick(1/60);');
  check('the title still runs', A.run('GAME.mode') === 'title');
  A.run('__save.loadSlot(1); __tick(1/60); __tick(1/60);');
  check('the road still runs', A.run('GAME.mode') === 'play');
  A.run('just.Escape = true; __tick(1/60);');
  check('pause still works', A.run('GAME.mode') === 'paused', A.run('GAME.mode'));
  A.run('just.Escape = true; __tick(1/60); __tick(1/60);');
  check('and play resumes', A.run('GAME.mode') === 'play');
});

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'ALL KEEP CHECKS PASSED'));
process.exit(failures ? 1 : 0);
