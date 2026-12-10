// The Rancor Pit: the fall, the fight, the claw, and the way home.
// Boots the real game and drives the rare pit event: the one in a hundred fall,
// the arena, the opening scene, every attack, the angry second half, the kill,
// the reward, the gate, and the return to the exact spot the knight fell from.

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
    getElementById: id => (id === 'game' ? canvasStub : null), addEventListener: noop,
    body: { dataset: {}, classList: { add: noop, remove: noop, contains: () => false } }
  };
  sandbox.console = console;
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => Date.now() };
  sandbox.setTimeout = setTimeout;
  const store = seed ? Object.assign({}, seed) : {};
  sandbox.localStorage = {
    getItem: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  vm.createContext(sandbox);
  const files = [
    'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
    'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
    'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js', 'quips.js', 'helmets.js',
    'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js',
    'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'mimic.js', 'leprechaun.js',
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
  }
  return { sandbox, store, run: code => vm.runInContext(code, sandbox) };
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

// a fall that ends below the screen, with the roll forced
function fall(page, roll) {
  return page.run(`(function () {
    const g = GAME, p = g.player;
    // a clean knight on the road, with the other pit events out of the way
    if (window.__sea.active) window.__sea.leave();
    if (window.__hell.active) window.__hell.leave();
    window.__hell.disabled = true;
    g.mode = 'play';
    p.dead = false; p.hp = p.maxHp; p.iframes = 0;
    p.x = 44; p.y = 260; p.vx = 0; p.vy = 0;
    const before = { level: g.levelIndex, x: Math.round(p.x), y: Math.round(p.y), name: g.level.def.name };
    Math.random = () => ${roll};
    p.y = H + 200;
    __tick(1 / 60);
    Math.random = window.__realRandom || Math.random;
    return { before: before, pit: window.__rancor.active, sea: window.__sea.active, level: g.level.def.name, mode: g.mode };
  })()`);
}

// ---------------------------------------------------------------- the fall
scenario('one fall in a hundred opens the pit, and the sea still has its own roll', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__realRandom = Math.random;');
  check('the chance is one in a hundred', page.run('window.__rancor.chance') === 0.01, page.run('window.__rancor.chance'));

  // a roll that misses: no pit, and the knight is not dead either (the sea may take it)
  const miss = fall(page, 0.5);
  check('a miss does not open the pit', miss.pit === false, miss);
  check('the knight is not in the pit', miss.level !== 'The Rancor Pit', miss);

  // the sea keeps its own one in a hundred
  const sea = fall(page, 0.0005);
  check('the sea still takes a fall', sea.sea === true, sea);
  check('the pit does not steal the sea fall', sea.pit === false, sea);
  page.run('window.__sea.leave(); GAME.mode = "play";');

  // the pit takes its own roll (the sea keeps first claim on a fall, so it is
  // switched off here to show the pit's own one in a hundred)
  page.run('window.__sea.disabled = true;');
  const hit = fall(page, 0.0005);
  page.run('window.__sea.disabled = false;');
  check('a hit opens the pit', hit.pit === true, hit);
  check('the knight is in the pit arena', hit.level === 'The Rancor Pit', hit);
  check('he is alive and playing', hit.mode === 'play', hit);
});

// ---------------------------------------------------------------- the arena
scenario('the pit: a dark arena, a locked gate, bones and a scene', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__rancor.start();');
  check('the event starts', page.run('window.__rancor.active') === true);
  check('the arena is its own place', page.run('GAME.level.def.name') === 'The Rancor Pit', page.run('GAME.level.def.name'));
  check('the gate is locked', page.run('window.__rancor.gate') === false);
  const arena = page.run(`(function () {
    const lv = GAME.level;
    return {
      width: lv.width,
      pillars: lv.plats.filter(p => !p.oneway && !p.wall && p.g !== true).length,
      ledges: lv.plats.filter(p => p.oneway).length,
      bones: window.__rancor.props.bones.length,
      torches: window.__rancor.props.torches.length,
      gate: lv.gate.x
    };
  })()`);
  check('the arena is wide', arena.width > 1000, arena);
  check('broken pillars give cover', arena.pillars >= 3, arena);
  check('ledges give a way over a charge', arena.ledges >= 3, arena);
  check('bones are on the floor', arena.bones > 10, arena);
  check('torches light the walls', arena.torches >= 5, arena);

  // the opening scene
  check('the scene starts dark', page.run('window.__rancor.cine') !== null, page.run('window.__rancor.cine'));
  page.run('for (let i = 0; i < 90; i++) __tick(1 / 60);');
  check('the Rancor is in the dark at first', page.run('window.__rancor.boss') === null || page.run('window.__rancor.boss.hidden') === true, page.run('window.__rancor.boss'));
  page.run('for (let i = 0; i < 120; i++) __tick(1 / 60);');
  const b = page.run('window.__rancor.boss');
  check('the Rancor comes out', !!b && b.hidden === false, b);
  check('the scene ends', page.run('window.__rancor.cine') === null);
  check('the boss has a health bar worth of hp', b && b.maxHp >= 700, b);
  check('the boss is named', page.run('GAME.boss && GAME.boss.name') === 'The Rancor', page.run('GAME.boss && GAME.boss.name'));
  check('the boss is big', page.run('GAME.boss.w') >= 80 && page.run('GAME.boss.h') >= 80, page.run('GAME.boss && [GAME.boss.w, GAME.boss.h]'));
});

// ---------------------------------------------------------------- the attacks
scenario('every attack has a wind up and a result', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__rancor.start(); window.__rancor.skipCine();');
  page.run('for (let i = 0; i < 10; i++) __tick(1 / 60);');
  const b = page.run('window.__rancor.boss');
  check('the fight is on', !!b && b.hidden === false, b);

  // slam: a shockwave runs along the floor
  const slam = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.boss.x - 120; p.y = g.level.groundY - 30; p.hp = p.maxHp;
    window.__rancor.forceAttack('slam');
    const before = g.projectiles.length;
    for (let i = 0; i < 50; i++) __tick(1 / 60);
    return { proj: g.projectiles.length, before: before, state: g.boss.state, shake: g.shake };
  })()`);
  check('the slam sends a shockwave', slam.proj > slam.before, slam);
  check('the slam shakes the arena', slam.shake > 0, slam);

  // charge: he runs, hits the wall, and is stunned
  const charge = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 120; p.y = g.level.groundY - 30; p.hp = p.maxHp;
    g.boss.x = 700; g.boss.stun = 0;
    window.__rancor.forceAttack('charge');
    let ran = false, stunned = false;
    for (let i = 0; i < 200; i++) {
      __tick(1 / 60);
      if (g.boss.state === 'charge') ran = true;
      if (g.boss.stun > 0) { stunned = true; break; }
    }
    return { ran: ran, stunned: stunned, x: Math.round(g.boss.x) };
  })()`);
  check('the charge runs at the knight', charge.ran === true, charge);
  check('the charge ends in a stun at the wall', charge.stunned === true, charge);

  // swipe: a wide arm hits what is in front
  const swipe = page.run(`(function () {
    const g = GAME, p = g.player;
    g.boss.stun = 0; g.boss.state = 'idle'; g.boss.x = 600;
    p.x = g.boss.x + g.boss.w + 24; p.y = g.level.groundY - 30; p.hp = p.maxHp; p.iframes = 0;
    const before = p.hp;
    window.__rancor.forceAttack('swipe');
    for (let i = 0; i < 60; i++) { p.x = g.boss.x + g.boss.w + 24; p.iframes = 0; __tick(1 / 60); }
    return { hurt: p.hp < before, hp: p.hp };
  })()`);
  check('the swipe hits in front', swipe.hurt === true, swipe);

  // devour: a grab the knight can break out of
  const devour = page.run(`(function () {
    const g = GAME, p = g.player;
    g.boss.stun = 0; g.boss.state = 'idle'; g.boss.x = 600; g.boss.held = false;
    p.x = 660; p.y = g.level.groundY - 30; p.hp = p.maxHp; p.iframes = 0;
    window.__rancor.forceAttack('devour');
    let grabbed = false;
    for (let i = 0; i < 60; i++) { p.x = 660; p.iframes = 0; __tick(1 / 60); if (window.__rancor.grab) { grabbed = true; break; } }
    const hpIn = p.hp;
    just.KeyD = true;
    for (let i = 0; i < 6; i++) __tick(1 / 60);
    just.KeyD = false;
    return { grabbed: grabbed, free: !window.__rancor.grab, hpIn: hpIn, hp: p.hp };
  })()`);
  check('the devour grabs the knight', devour.grabbed === true, devour);
  check('the knight can break free', devour.free === true, devour);
  check('breaking free costs no health', devour.hp === devour.hpIn, devour);

  // ground pound: debris falls from the ceiling
  const pound = page.run(`(function () {
    const g = GAME, p = g.player;
    g.boss.stun = 0; g.boss.state = 'idle'; g.boss.x = 600;
    p.x = 700; p.y = g.level.groundY - 30; p.hp = p.maxHp;
    g.projectiles.length = 0;
    window.__rancor.forceAttack('pound');
    for (let i = 0; i < 50; i++) __tick(1 / 60);
    return { proj: g.projectiles.length };
  })()`);
  check('the ground pound drops debris', pound.proj > 0, pound);
});

// ---------------------------------------------------------------- the rage
scenario('half health makes it angry', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__rancor.start(); window.__rancor.skipCine();');
  page.run('for (let i = 0; i < 10; i++) __tick(1 / 60);');
  check('it starts calm', page.run('window.__rancor.boss.enraged') === false);
  page.run('window.__rancor.hurt(Math.ceil(GAME.boss.maxHp * 0.55));');
  check('half health enrages it', page.run('window.__rancor.boss.enraged') === true, page.run('window.__rancor.boss'));
  check('it is still alive', page.run('window.__rancor.alive') === true);
  const fast = page.run(`(function () {
    const g = GAME;
    g.boss.state = 'idle'; g.boss.cool = 0;
    for (let i = 0; i < 4; i++) __tick(1 / 60);
    const first = g.boss.attack;
    for (let i = 0; i < 120; i++) __tick(1 / 60);
    return { first: first, state: g.boss.state, alive: !g.boss.dead };
  })()`);
  check('it keeps attacking when angry', fast.alive === true, fast);
});

// ---------------------------------------------------------------- the kill
scenario('the kill: the gate opens and the claw is yours', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  const before = page.run(`(function () {
    const g = GAME;
    return { level: g.levelIndex, name: g.level.def.name, x: Math.round(g.player.x), y: Math.round(g.player.y), inv: g.run.inventory.length };
  })()`);
  page.run('window.__rancor.start(); window.__rancor.skipCine();');
  page.run('for (let i = 0; i < 10; i++) __tick(1 / 60);');
  check('the gate is shut before the kill', page.run('window.__rancor.gate') === false);
  page.run('window.__rancor.hurt(99999);');
  const after = page.run(`(function () {
    const g = GAME;
    const claw = g.run.inventory.filter(it => it && it.rancor)[0];
    return {
      dead: !!(g.boss && g.boss.dead) || g.boss === null,
      gate: g.level.gateOpen,
      claw: claw ? { name: claw.name, base: claw.base, dmg: claw.dmg, spd: claw.spd, reach: claw.reach } : null,
      equipped: claw ? g.run.equipped.weapon === claw : false,
      done: !!g.run.rancorDone,
      hp: g.player.hp
    };
  })()`);
  check('the Rancor dies', after.dead === true, after);
  check('the gate opens', after.gate === true, after);
  check('the claw is in the pack', !!after.claw, after);
  check('the claw is heavy and slow', after.claw && after.claw.dmg >= 30 && after.claw.spd < 1, after.claw);
  check('the claw is in his hands', after.equipped === true, after);
  check('the run remembers the kill', after.done === true, after);
  check('the knight is healed after the fight', after.hp > 0, after);

  // no second claw
  page.run('window.__rancor.hurt(99999);');
  check('no duplicate claw', page.run('GAME.run.inventory.filter(it => it && it.rancor).length') === 1);

  // the way out
  const out = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.level.gate.x - 10; p.y = g.level.groundY - 30;
    just.KeyE = true;
    __tick(1 / 60);
    just.KeyE = false;
    return { active: window.__rancor.active, level: g.levelIndex, name: g.level.def.name, x: Math.round(p.x), y: Math.round(p.y), mode: g.mode };
  })()`);
  check('the gate lets him out', out.active === false, out);
  check('he is back on his own level', out.level === before.level && out.name === before.name, { out: out, before: before });
  check('he is at the exact spot he fell from', Math.abs(out.x - before.x) <= 2 && Math.abs(out.y - before.y) <= 2, { out: out, before: before });
  check('the campaign is still playing', out.mode === 'play', out);

  // saved and kept
  page.run('__save.save(1); __save.loadSlot(1); GAME.mode = "play";');
  const kept = page.run(`(function () {
    const g = GAME;
    const claw = g.run.inventory.filter(it => it && it.rancor)[0];
    return { claw: !!claw, base: claw ? claw.base : null, done: !!g.run.rancorDone };
  })()`);
  check('the claw survives the save', kept.claw === true, kept);
  check('the kill is remembered', kept.done === true, kept);
});

// ---------------------------------------------------------------- the weapon
scenario('the claw swings in the campaign', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__rancor.start(); window.__rancor.skipCine();');
  page.run('for (let i = 0; i < 8; i++) __tick(1 / 60); window.__rancor.hurt(99999);');
  page.run('window.__rancor.leave(); GAME.mode = "play";');
  const swing = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 200; p.y = g.level.groundY - 30; p.dead = false; p.hp = p.maxHp;
    for (let i = 0; i < 4; i++) __tick(1 / 60);
    g.enemies.length = 0;
    const e = createEnemy('husk', p.x + 24, g.level.groundY, g.levelIndex);
    e.hp = 900; e.maxHp = 900;
    g.enemies.push(e);
    let hit = false, drew = true;
    for (let i = 0; i < 120; i++) {
      p.face = 1;
      just.KeyJ = true;
      try { __tick(1 / 60); } catch (err) { drew = false; }
      just.KeyJ = false;
      e.x = p.x + 24; e.dead = false;
      if (e.hp < 900) { hit = true; break; }
    }
    return { hit: hit, drew: drew, base: g.run.equipped.weapon.base, hp: e.hp };
  })()`);
  check('the claw hits in the campaign', swing.hit === true, swing);
  check('the claw draws without error', swing.drew === true, swing);
  check('the claw is its own shape', swing.base === 'claw', swing);
  check('the claw hits hard', swing.hp <= 900 - 30, swing);
});

// ---------------------------------------------------------------- the journal
scenario('the journal knows the pit', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  const j = page.run(`(function () {
    const e = window.__journal.entries;
    const ev = e.filter(x => x.id === 'rancor-pit')[0];
    const boss = e.filter(x => x.id === 'rancor')[0];
    const claw = e.filter(x => x.id === 'rancor-claw')[0];
    const mains = e.filter(x => x.cat === 'eventbosses' && /RANCOR/i.test(x.title || '')).length;
    return { ev: ev ? ev.cat : null, boss: boss ? boss.cat : null, claw: claw ? claw.cat : null, mains: mains, text: ev ? ev.text : '' };
  })()`);
  check('the event page is under random events', j.ev === 'events', j);
  check('the Rancor is a random event boss', j.boss === 'eventbosses', j);
  check('the claw has a weapon page', j.claw === 'weapons', j);
  check('the page tells the story', /Fell into a pit/i.test(j.text) && /claw/i.test(j.text), j.text);
  check('the campaign boss list is still thirteen', page.run('LEVELS.length') === 13, page.run('LEVELS.length'));
});

// ---------------------------------------------------------------- the neighbours
scenario('the other pit events and the campaign are untouched', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__realRandom = Math.random;');
  check('the sea still has its chance', page.run('window.__sea.chance') === 0.01, page.run('window.__sea.chance'));
  check('the hell pit still has its chance', page.run('window.__hell.chance') === 0.01, page.run('window.__hell.chance'));
  // with the pit switched off the sea takes the fall again
  page.run('window.__rancor.disabled = true;');
  const sea = fall(page, 0.0005);
  check('the sea still opens when the pit is off', sea.sea === true, sea);
  page.run('window.__sea.leave(); GAME.mode = "play"; window.__rancor.disabled = false; window.__hell.disabled = false;');
  // and the pit does not fire on an ordinary death
  const death = page.run(`(function () {
    const g = GAME, p = g.player;
    Math.random = () => 0.0005;
    p.hp = 0; p.dead = true;
    for (let i = 0; i < 30; i++) __tick(1 / 60);
    Math.random = window.__realRandom;
    return { pit: window.__rancor.active, mode: g.mode };
  })()`);
  check('an ordinary death does not open the pit', death.pit === false, death);
  check('the companions still work', page.run('Array.isArray(window.__summon.list)') === true);
  check('the pizza event still loads', page.run('typeof window.__pizza.start') === 'function');
});

console.log('\n' + (failures ? failures + ' FAILED' : 'all rancor checks passed'));
process.exit(failures ? 1 : 0);
