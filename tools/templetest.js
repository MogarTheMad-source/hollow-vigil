// The Temple Trap: the 1% door, the chase, the boulder, the way out and the
// card that returns the dead. Run: node tools/templetest.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

const FILES = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'keymap.js', 'gamepad.js', 'firearms.js', 'spells.js', 'rift.js', 'save.js', 'coop.js', 'party4.js',
  'summon.js', 'companionhp.js', 'journal.js', 'hazards.js', 'pausemenu.js', 'devmenu.js',
  'bossscale.js', 'godzilla.js', 'temple.js'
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

function page() {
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
  sandbox.localStorage = makeStore();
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

function fresh() {
  const A = page();
  A.run('startNewGame(); GAME.mode = "play"; window.__realRandom = Math.random; window.__godzilla.disabled = true;');
  return A;
}

// ---------------------------------------------------------------- the roll
scenario('one run in a hundred, through a door in the level', () => {
  const A = fresh();
  check('the chance is one in a hundred', A.run('__temple.chance') === 0.01);

  A.run('Math.random = () => 0.5; for (let i = 0; i < 4; i++) __tick(1/60); Math.random = window.__realRandom;');
  check('a miss places no door', A.run('__temple.door') === null);

  const B = fresh();
  B.run('window.__godzilla.disabled = true;');
  const before = B.run(`(function () {
    const g = GAME;
    return { level: g.levelIndex, x: Math.round(g.player.x), gold: g.run.gold,
      inv: g.run.inventory.length, hp: g.player.hp, flasks: g.run.flasks,
      weapon: g.run.equipped.weapon && g.run.equipped.weapon.uid };
  })()`);
  B.run('Math.random = () => 0.0001; __tick(1/60); Math.random = window.__realRandom;');
  const door = B.run('__temple.door');
  check('a hit places the door', !!door, door);
  check('the door is ahead of the knight', door && door.x > before.x + 100, door);
  check('the door is on this level', door && door.level === 0, door);

  // walk to the door, press E, and the temple begins
  B.run(`(function () {
    const g = GAME, p = g.player, d = g.run.templePlan;
    p.x = d.x - p.w / 2; p.y = g.level.groundY - p.h - 2; p.vx = 0; p.vy = 0;
    just.KeyE = true;
    __tick(1/60);
    just.KeyE = false;
  })()`);
  check('entering the temple starts the event', B.run('__temple.active') === true);
  check('the level is the temple', B.run('GAME.level.def.name') === 'The Temple Trap', B.run('GAME.level.def.name'));
  check('the run is the same run', B.run('GAME.run.gold') === before.gold && B.run('GAME.run.inventory.length') === before.inv,
    { gold: B.run('GAME.run.gold'), inv: B.run('GAME.run.inventory.length'), before });
  check('the equipment is kept', B.run('GAME.run.equipped.weapon.uid') === before.weapon);
  check('health is kept', B.run('GAME.player.hp') === before.hp, { hp: B.run('GAME.player.hp'), before });
  check('flasks are kept', B.run('GAME.run.flasks') === before.flasks);
  check('the door is used once', B.run('GAME.run.templePlan.used') === true);
  check('the same door never opens twice', B.run('__temple.start()') === false);
  B.run('GAME.mode = "play";');
});

// ---------------------------------------------------------------- explore
scenario('a quiet hall, then a distant rumble', () => {
  const A = fresh();
  A.run('__temple.start();');
  check('the event opens in exploration', A.run('__temple.phase') === 'explore');
  check('the boulder is not rolling yet', A.run('__temple.boulder') === null);
  A.run('__t(2);');
  check('the knight still has time', A.run('__temple.phase') === 'explore');
  const room = A.run(`(function () {
    const l = GAME.level;
    return { gaps: l.gaps.length, plats: l.plats.length, hall: l.hall, exit: l.exit.x, width: l.width, enemies: GAME.enemies.length };
  })()`);
  check('the temple has a hall', room.hall >= 700, room);
  check('the corridor is broken by gaps', room.gaps >= 8, room);
  check('there is an exit', room.exit > 3000, room);
  check('there are no enemies in the temple', room.enemies === 0, room);
  check('no boss is here', A.run('GAME.boss') === null);

  // walk on: the trap begins
  const rumble = A.run(`(function () {
    const g = GAME;
    g.player.x = g.level.hall - 100;
    const seen = [];
    for (let i = 0; i < 160; i++) {
      __tick(1/60);
      if (g.banner && /RUMBLE/.test(g.banner.text)) seen.push(g.banner.text);
      if (__temple.phase === 'chase') break;
    }
    return { seen: seen, phase: __temple.phase, boulder: __temple.boulder };
  })()`);
  check('a distant rumble warns the knight', rumble.seen.length > 0, rumble);
  check('the trap springs', rumble.phase === 'chase', rumble);
  check('the boulder is in the corridor', !!rumble.boulder, rumble);
});

// ---------------------------------------------------------------- pursuit
scenario('the boulder follows, and standing still is death', () => {
  const A = fresh();
  A.run('__temple.start(); __temple.spring();');
  const stand = A.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 1000; p.y = g.level.groundY - p.h; p.vx = 0;
    const a = g.player.x - __temple.boulder.x;
    for (let i = 0; i < 90; i++) __tick(1/60);
    const b = g.player.x - (__temple.boulder ? __temple.boulder.x : g.player.x);
    return { a: Math.round(a), b: Math.round(b), mode: g.mode, active: __temple.active };
  })()`);
  check('it closes on a knight who stands still', stand.b < stand.a - 60, stand);

  const B = fresh();
  B.run('__temple.start(); __temple.spring();');
  const runAway = B.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 1000; p.y = g.level.groundY - p.h;
    __temple.setGap(300);
    const a = p.x - __temple.boulder.x;
    for (let i = 0; i < 240; i++) {
      p.x += 2.1; p.y = g.level.groundY - p.h; p.vy = 0; p.onGround = true;
      __tick(1/60);
      if (!__temple.active || g.mode !== 'play') break;
    }
    const b = __temple.boulder ? g.player.x - __temple.boulder.x : 0;
    return { a: Math.round(a), b: Math.round(b), active: __temple.active, gap: Math.round(g.player.x - (__temple.boulder ? __temple.boulder.x : 0)) };
  })()`);
  check('a running knight keeps ground', runAway.active === true && runAway.b > 140, runAway);

  const C = fresh();
  C.run('__temple.start(); __temple.spring();');
  const caught = C.run(`(function () {
    const g = GAME;
    __temple.setGap(50);
    __tick(1/60);
    return { active: __temple.active, mode: g.mode, dead: g.player.dead,
      level: g.level.def.name, corpses: g.corpses.length, card: __temple.cardOf() };
  })()`);
  check('being caught is death', caught.mode === 'dead' && caught.dead === true, caught);
  check('the death is on the real level', caught.level !== 'The Temple Trap', caught);
  check('the drop is a normal corpse', caught.corpses === 1, caught);
});

// ---------------------------------------------------------------- hazards
scenario('the temple fights back', () => {
  const A = fresh();
  A.run('__temple.start(); __temple.spring();');
  const vents = A.run(`(function () {
    const g = GAME, p = g.player;
    const v = g.level.vents[0];
    p.x = v.x - p.w / 2; p.y = g.level.groundY - p.h; p.hp = p.maxHp; p.iframes = 0;
    let hurt = false;
    for (let i = 0; i < 400; i++) {
      __temple.setGap(500);
      p.x = v.x - p.w / 2; p.y = g.level.groundY - p.h; p.vy = 0;
      __tick(1/60);
      if (g.player.hp < g.player.maxHp) { hurt = true; break; }
    }
    return { hurt: hurt, phase: __temple.props.vents[0].phase, vents: g.level.vents.length };
  })()`);
  check('the floor vents light up', vents.phase === 'fire' || vents.hurt, vents);
  check('fire from the floor hurts', vents.hurt === true, vents);

  const B = fresh();
  B.run('__temple.start(); __temple.spring();');
  const stone = B.run(`(function () {
    const g = GAME;
    return {
      zones: g.level.zones.length,
      slabs: g.level.slabs.length,
      slabsOn: g.level.plats.filter(p => p.slab).length
    };
  })()`);
  check('stone falls from the ceiling', stone.zones > 0, stone);
  check('cracked slabs bridge some gaps', stone.slabs > 0 && stone.slabsOn === stone.slabs, stone);

  // a slab gives way
  const drop = B.run(`(function () {
    const g = GAME, p = g.player;
    const s = g.level.slabs[0];
    p.x = s.x + 4; p.y = s.y - p.h - 1; p.vx = 0; p.vy = 0; p.onGround = true;
    for (let i = 0; i < 70; i++) { __temple.setGap(600); p.x = s.x + 4; p.y = s.y - p.h - 1; __tick(1/60); }
    return { left: g.level.plats.filter(q => q.slab).length, total: g.level.slabs.length, fell: __temple.props.slabs[0].fell };
  })()`);
  check('a cracked slab falls under the knight', drop.fell === true && drop.left < drop.total, drop);
});

// ---------------------------------------------------------------- the exit
scenario('the escape, the card and the way home', () => {
  const A = fresh();
  const before = A.run(`(function () {
    const g = GAME;
    return { level: g.levelIndex, name: g.level.def.name, x: Math.round(g.player.x), y: Math.round(g.player.y),
      inv: g.run.inventory.length, gold: g.run.gold };
  })()`);
  A.run('__temple.start(); __temple.spring();');
  check('the card is not yours yet', A.run('__temple.cardOf()') === null);
  const end = A.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.level.exit.x + 4; p.y = g.level.groundY - p.h; p.vy = 0;
    __tick(1/60);
    return { won: __temple.won, cine: __temple.cine, phase: __temple.phase };
  })()`);
  check('the exit ends the chase', end.won === true, end);
  check('the escape plays a scene', end.cine !== null, end);
  check('the card is already in the pack', A.run('__temple.cardOf() !== null') === true);
  A.run('__temple.skipCine(); __t(30);');
  const out = A.run(`(function () {
    const g = GAME, p = g.player, c = __temple.cardOf();
    return {
      active: __temple.active, level: g.levelIndex, name: g.level.def.name,
      x: Math.round(p.x), y: Math.round(p.y), mode: g.mode,
      card: c ? { name: c.name, desc: c.desc, kind: c.kind, special: c.special, base: c.base } : null,
      done: !!g.run.templeDone, wins: __temple.wins, inv: g.run.inventory.length
    };
  })()`);
  check('the event ends', out.active === false, out);
  check('the knight is back on his own level', out.level === before.level && out.name === before.name, { out, before });
  check('he is at the exact spot', Math.abs(out.x - before.x) <= 2 && Math.abs(out.y - before.y) <= 20, { out, before });
  check('the campaign is still playing', out.mode === 'play', out);
  check('the card is in the pack', !!out.card, out);
  check('the card is called Monster Reborn', out.card && out.card.name === 'Monster Reborn', out.card);
  check('the card says what it does', out.card && /returning the dead to the living/.test(out.card.desc) &&
    /works on you too/.test(out.card.desc) && /Don't ask questions/.test(out.card.desc), out.card);
  check('it is a special item', out.card && out.card.kind === 'special' && out.card.special === true, out.card);
  check('the run remembers the escape', out.done === true && out.wins === 1, out);
  check('nothing else was added', out.inv === before.inv + 1, { out, before });
  check('the gold is untouched', A.run('GAME.run.gold') === before.gold);
  check('the card has a picture', A.run('typeof itemIcon === "function"') === true);
  const icon = A.run('(function () { try { itemIcon(__temple.cardOf(), 0, 0, 16); return true; } catch (e) { return String(e); } })()');
  check('the picture draws', icon === true, icon);
});

// ---------------------------------------------------------------- the card
scenario('death with the card: full health, full flasks, one card gone', () => {
  const A = fresh();
  A.run('__temple.giveCard();');
  A.run('GAME.player.hp = 12; GAME.run.flasks = 0; GAME.player.iframes = 0;');
  const before = A.run('({ cards: GAME.run.inventory.filter(i => i && i.card).length, flasks: GAME.run.flasks })');
  const out = A.run(`(function () {
    const g = GAME, p = g.player;
    __temple.hurt(9999);
    return {
      alive: !p.dead, hp: p.hp, maxHp: p.maxHp, flasks: g.run.flasks, maxFlasks: g.run.maxFlasks,
      mode: g.mode, cards: g.run.inventory.filter(i => i && i.card).length,
      fx: __temple.rebornFx, banner: g.banner ? g.banner.text : null, corpses: g.corpses.length
    };
  })()`);
  check('the death is prevented', out.alive === true && out.mode === 'play', out);
  check('health is full again', out.hp === out.maxHp, out);
  check('every flask is back', out.flasks === out.maxFlasks, out);
  check('the card is gone', out.cards === 0, { before, out });
  check('nothing was dropped', out.corpses === 0, out);
  check('the card announces itself', out.banner === 'MONSTER REBORN', out);
  check('the light plays', out.fx !== null, out);

  // no second card, so this death is real
  const again = A.run(`(function () {
    const g = GAME, p = g.player;
    p.iframes = 0; __temple.hurt(9999); __tick(1/60);
    return { mode: g.mode, dead: p.dead, cards: g.run.inventory.filter(i => i && i.card).length, corpses: g.corpses.length };
  })()`);
  check('the next death is normal', again.mode === 'dead' && again.dead === true, again);
  check('no phantom card is left', again.cards === 0, again);
});

scenario('no card: the normal death, with the normal drop', () => {
  const A = fresh();
  A.run('GAME.run.inventory.push({ uid: 900055, kind: "relic", rarity: 3, base: "ironskin", name: "Cursed Ironskin Sigil", effect: "armor", v: 6, desc: "+6 armor" }); GAME.run.inventory.push({ uid: 900056, kind: "weapon", rarity: 2, base: "axe", name: "Rare Axe", dmg: 15, spd: 0.9, reach: 1.02 });');
  const gear = A.run('GAME.run.inventory.length');
  A.run('GAME.player.iframes = 0; __temple.hurt(9999); __tick(1/60);');
  const out = A.run(`(function () {
    const g = GAME;
    return { mode: g.mode, dead: g.player.dead, corpses: g.corpses.length,
      drop: g.corpses[0] ? g.corpses[0].items.length : 0, kit: g.run.inventory.length, gear: ${gear} };
  })()`);
  check('the knight dies', out.mode === 'dead' && out.dead === true, out);
  check('the gear is left in a corpse', out.corpses === 1 && out.drop === 2, out);
  check('the pack is the starter kit again', out.kit === 2 && out.gear > out.kit, out);
});

scenario('the card is not a button', () => {
  const A = fresh();
  A.run('__temple.giveCard(); GAME.player.hp = GAME.player.maxHp;');
  const idle = A.run(`(function () {
    const g = GAME, c = __temple.cardOf();
    g.run.equipped.relic = c; refreshStats();
    return { cards: g.run.inventory.filter(i => i && i.card).length, hp: g.player.hp, dmg: g.stats.dmg };
  })()`);
  check('carrying it changes nothing', idle.cards === 1 && idle.hp === A.run('GAME.player.maxHp'), idle);

  // a scratch is not a death
  A.run('GAME.player.iframes = 0; __temple.hurt(10);');
  check('a small hit does not burn the card', A.run('__temple.cardOf() !== null') === true);
  check('a small hit does not heal', A.run('GAME.player.hp') < A.run('GAME.player.maxHp'));

  // the equipped card leaves the relic slot when it is spent
  const spent = A.run(`(function () {
    const g = GAME, p = g.player;
    p.iframes = 0; __temple.hurt(9999);
    return { cards: g.run.inventory.filter(i => i && i.card).length, relic: g.run.equipped.relic, hp: p.hp, max: p.maxHp };
  })()`);
  check('it revives and is spent', spent.cards === 0 && spent.hp === spent.max, spent);
  check('the empty relic slot is cleared', spent.relic === null, spent);
});

// ---------------------------------------------------------------- the save
scenario('the card survives the save', () => {
  const A = fresh();
  A.run('__temple.giveCard(); GAME.run.gold = 777;');
  const saved = A.run('(function () { return __save.saveSlot(1); })()');
  check('the run saves', saved === true, saved);
  // wipe the live pack, then load the slot: the card must come back from disk
  A.run('GAME.run.inventory = []; GAME.run.gold = 0; __save.loadSlot(1); GAME.mode = "play";');
  check('the load replaced the pack', A.run('GAME.run.gold') === 777, A.run('GAME.run.gold'));
  const out = A.run(`(function () {
    const g = GAME;
    const c = g.run.inventory.filter(i => i && i.card && i.base === 'monsterreborn')[0];
    return { card: !!c, name: c ? c.name : null, desc: c ? c.desc : null, hp: g.player.hp, max: g.player.maxHp };
  })()`);
  check('the card is in the loaded pack', out.card === true, out);
  check('it still has its name', out.name === 'Monster Reborn', out);
  check('it still has its words', /returning the dead/.test(out.desc || ''), out);
  const works = A.run('(function () { GAME.player.iframes = 0; __temple.hurt(9999); return GAME.player.dead === false; })()');
  check('the loaded card still answers', works === true);
});

// ---------------------------------------------------------------- a party
scenario('in a party the card belongs to its owner', () => {
  const A = fresh();
  A.run('__party.add(2); GAME.mode = "play";');
  A.run('__temple.giveCard(2); GAME.p2.run.flasks = 0; GAME.p2.hp = 40;');
  check('player 1 has no card', A.run('__temple.hasCard(1)') === false);
  check('player 2 has the card', A.run('__temple.hasCard(2)') === true);

  // a killing blow on player 2 is answered by player 2's card only
  const hit = A.run(`(function () {
    const g = GAME;
    g.p2.iframes = 0;
    damagePlayer(g, 9999, g.p2.x + 20, g.p2);
    return {
      p2alive: !g.p2.dead, p2hp: g.p2.hp, p2max: g.p2.maxHp, p2flasks: g.p2.run.flasks,
      p2maxflasks: g.p2.run.maxFlasks, p2cards: g.p2.run.inventory.filter(i => i && i.card).length,
      p1cards: g.run.inventory.filter(i => i && i.card).length, p1alive: !g.player.dead
    };
  })()`);
  check('the owner comes back', hit.p2alive === true && hit.p2hp === hit.p2max, hit);
  check('the owner drinks full flasks', hit.p2flasks === hit.p2maxflasks, hit);
  check("the owner's card is gone", hit.p2cards === 0, hit);
  check('the other pack is untouched', hit.p1cards === 0, hit);

  // the card of player 1 must never save player 2
  const B = fresh();
  B.run('__party.add(2); GAME.mode = "play"; __temple.giveCard(1);');
  const wrong = B.run(`(function () {
    const g = GAME;
    g.p2.iframes = 0;
    damagePlayer(g, 9999, g.p2.x + 20, g.p2);
    return { p2dead: g.p2.dead, p1cards: g.run.inventory.filter(i => i && i.card).length };
  })()`);
  check("player 1's card does not save player 2", wrong.p2dead === true, wrong);
  check('and it is not spent', wrong.p1cards === 1, wrong);

  // a full wipe: each fallen owner gets one breath, nobody else
  const wipe = B.run(`(function () {
    const g = GAME;
    g.player.iframes = 0;
    damagePlayer(g, 9999, g.player.x + 20, g.player);
    for (let i = 0; i < 2; i++) __tick(1/60);
    return { p1alive: !g.player.dead, p2dead: g.p2.dead, p1cards: g.run.inventory.filter(i => i && i.card).length, mode: g.mode };
  })()`);
  check('the card answers a real death', wipe.p1alive === true && wipe.mode === 'play', wipe);
  check('the friend without a card stays down', wipe.p2dead === true, wipe);
  check('one card, one use', wipe.p1cards === 0, wipe);
});

// ---------------------------------------------------------------- the rules
scenario('the event does not overlap another event', () => {
  const A = fresh();
  A.run('__godzilla.disabled = false; __godzilla.start();');
  check('another event is running', A.run('__godzilla.active') === true, A.run('__temple.door'));
  check('the temple refuses', A.run('__temple.start()') === false);
  check('the temple stays closed', A.run('__temple.active') === false);
  A.run('__godzilla.leave();');

  A.run('GAME.boss = { dead: false, hp: 10, maxHp: 10, x: 300, y: 200, w: 20, h: 20, name: "Test" };');
  check('a boss fight closes the door', A.run('__temple.start()') === false);
  A.run('GAME.boss = null;');

  A.run('__party.add(2); GAME.mode = "play";');
  check('a party does not fit in the corridor', A.run('__temple.start()') === false);
});

scenario('the rest of the game is untouched', () => {
  const A = fresh();
  check('thirteen campaign levels', A.run('LEVELS.length') === 13);
  check('the other events keep their chances', A.run('__godzilla.chance') === 0.01 && A.run('__rift.chance') === 0.15);
  check('the dev menu knows the event', A.run('(function () { A = __dev.catalog.filter(e => e.id === "temple")[0]; return !!A && A.name === "The Temple Trap"; })()') === true,
    A.run('__dev.catalog.filter(e => e.id === "temple")[0]'));
  check('a normal level has no temple', A.run('GAME.level.def.name') !== 'The Temple Trap');
  check('the save still works', A.run('__save.save(1)') === true);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'all temple checks passed'));
process.exit(failures ? 1 : 0);
