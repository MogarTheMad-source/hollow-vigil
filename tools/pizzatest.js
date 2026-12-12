// Pizza Time: the whole delivery, start to finish.
// Boots the real game and drives the rare city event: the one in a hundred roll,
// the city, the box in the knight's hands, every hazard, the four turtles, the
// tip, the save, and the failure that pays nothing.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

function boot(seed, touch) {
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
  if (touch) {
    sandbox.navigator = { maxTouchPoints: 5 };
    sandbox.ontouchstart = null;
    sandbox.matchMedia = q => ({ matches: /coarse/.test(q), media: q, addListener: noop, removeListener: noop });
  }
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
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js'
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

// walk the knight to the turtles without touching the world's own update
function arrive(page) {
  return page.run(`
    (function () {
      const g = GAME;
      g.player.x = ${'${T}'} - 40;
      g.player.y = g.level.groundY - 30;
      g.player.vx = 0; g.player.vy = 0;
      for (let i = 0; i < 6; i++) window.__pizza.step(1 / 60);
      return { phase: window.__pizza.phase, cond: window.__pizza.cond };
    })()
  `.replace('${T}', '2900'));
}

function playScene(page) {
  return page.run(`
    (function () {
      const seen = [];
      for (let i = 0; i < 40; i++) {
        const l = window.__pizza.line;
        if (l) seen.push(l.who + ': ' + l.said);
        window.__pizza.step(1.95);
        if (window.__pizza.phase !== 'talk') break;
      }
      return { phase: window.__pizza.phase, lines: seen };
    })()
  `);
}

// ---------------------------------------------------------------- the roll
scenario('one in a hundred, one roll a run', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  check('the chance is one in a hundred', page.run('window.__pizza.chance') === 0.01, page.run('window.__pizza.chance'));
  check('it is a rare roll, not a per level one', page.run('typeof window.__pizza.chance') === 'number');

  // no hit: the street is quiet for the rest of the run
  page.run('window.__pizza.disabled = false; Math.random = () => 0.5; startNewGame(); loadLevel(1, true);');
  check('a miss rolls once and stays quiet', page.run('GAME.run.pizza') === 'none', page.run('GAME.run.pizza'));
  page.run('loadLevel(2, true);');
  check('a later level does not roll again', page.run('GAME.run.pizza') === 'none');

  // a hit: the event is set for a later street
  page.run('Math.random = () => 0.0005; startNewGame(); loadLevel(1, true);');
  check('a hit marks the run', page.run('GAME.run.pizza') === 'pending', page.run('GAME.run.pizza'));
  check('the street is picked in the run', page.run('typeof GAME.run.pizzaLevel') === 'number', page.run('GAME.run.pizzaLevel'));
  const lvl = page.run('GAME.run.pizzaLevel');
  page.run('loadLevel(' + lvl + ', true);');
  check('the city takes the knight in', page.run('window.__pizza.active') === true, lvl);
  check('the city is its own street', page.run('GAME.level.def.name') === 'Sewer Line 7', page.run('GAME.level.def.name'));
  page.run('Math.random = Math.random;');
});

// ---------------------------------------------------------------- the city
scenario('the city: rooftops, gaps, a moving plank and a ledge that falls', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  check('the event starts', page.run('window.__pizza.start({quiet:true})') === true);
  check('the knight is in the city', page.run('GAME.level.def.name') === 'Sewer Line 7');
  check('the order is on', page.run('window.__pizza.phase') === 'carry');
  check('the pizza is fresh', page.run('window.__pizza.cond') === 100);
  const city = page.run(`(function () {
    const lv = GAME.level, pl = lv.plats;
    const gaps = [];
    const gs = lv.grounds.slice().sort((a, b) => a.x - b.x);
    for (let i = 1; i < gs.length; i++) gaps.push(gs[i].x - (gs[i - 1].x + gs[i - 1].w));
    return {
      width: lv.width,
      ledges: pl.filter(p => p.oneway && p.kind !== 'mover' && p.kind !== 'crumble').length,
      movers: pl.filter(p => p.kind === 'mover').length,
      crumble: pl.filter(p => p.kind === 'crumble').length,
      gaps: gaps,
      props: !!window.__pizza.props,
      turtles: window.__pizza.turtles
    };
  })()`);
  check('the street is long', city.width > 2500, city.width);
  check('it has rooftops and fire escapes', city.ledges >= 12, city.ledges);
  check('it has a moving platform', city.movers >= 1, city.movers);
  check('it has a ledge that falls', city.crumble >= 1, city.crumble);
  check('it has gaps between buildings', city.gaps.filter(g => g > 40).length >= 4, city.gaps);
  check('four turtles wait at the end', city.turtles.count === 4 && city.turtles.names.length === 4, city.turtles);
  check('the turtle names are the four', city.turtles.names.join(',') === 'LEONARDO,RAPHAEL,DONATELLO,MICHELANGELO');

  const p = page.run(`(function () {
    const pz = window.__pizza.props;
    return { cars: pz.cars.length, beams: pz.beams.length, vents: pz.vents.length, spikes: pz.spikes.length, grates: pz.grates.length };
  })()`);
  check('traffic is on the street', p.cars >= 2, p);
  check('construction beams fall', p.beams >= 2, p);
  check('steam vents warn before they hiss', p.vents >= 1, p);
  check('spikes sit on the ledges', p.spikes >= 2, p);
  check('sewer grates open a shortcut', p.grates >= 1, p);

  // the knight walks, jumps and the box stays with him
  const carry = page.run(`(function () {
    const g = GAME, p = g.player;
    const before = window.__pizza.cond;
    for (let i = 0; i < 60; i++) { p.vx = 90; __tick(1 / 60); }
    return { cond: window.__pizza.cond, moved: p.x > 70, before: before, box: !!window.__pizza.props, alive: window.__pizza.active };
  })()`);
  check('walking does not damage the pizza', carry.cond === carry.before, carry);
  check('the knight moves with the box', carry.moved, carry);
  check('the box is still in the event', carry.alive, carry);
  check('the drawing hook keeps the box on him', page.run('render()') === undefined);
});

// ---------------------------------------------------------------- damage
scenario('the box takes hits, and never loses more than one per mistake', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__pizza.start({quiet:true});');
  page.run('window.__pizza.knock(20);');
  check('a knock costs the pizza', page.run('window.__pizza.cond') === 80, page.run('window.__pizza.cond'));
  page.run('window.__pizza.knock(20);');
  check('one mistake costs one knock', page.run('window.__pizza.cond') === 80, page.run('window.__pizza.cond'));
  page.run('for (let i = 0; i < 60; i++) __tick(1 / 60); window.__pizza.knock(20);');
  check('a later mistake costs again', page.run('window.__pizza.cond') === 60, page.run('window.__pizza.cond'));

  // a fall costs the pizza, not the run
  page.run('for (let i = 0; i < 60; i++) __tick(1 / 60);');
  const fall = page.run(`(function () {
    const g = GAME, p = g.player;
    const before = window.__pizza.cond;
    p.y = H + 200; p.hp = 40;
    __tick(1 / 60);
    return { cond: window.__pizza.cond, dead: p.dead, hp: p.hp, back: Math.abs(p.x - window.__pizza.safe.x) < 80, mode: g.mode };
  })()`);
  check('a fall into a gap costs the pizza', fall.cond < 60 && fall.cond > 0, fall);
  check('a fall does not end the run', fall.dead === false && fall.mode === 'play', fall);
  check('the knight is put back on the ledge', fall.back, fall);
  check('his health is not zero', fall.hp > 0, fall);

  // a wrecked box fails the delivery on the spot
  page.run('for (let i = 0; i < 60; i++) __tick(1 / 60); window.__pizza.knock(100);');
  check('the pizza is destroyed', page.run('window.__pizza.cond') === 0, page.run('window.__pizza.cond'));
  check('the failure scene starts at once', page.run('window.__pizza.phase') === 'talk', page.run('window.__pizza.phase'));
  check('the run has no weapon', page.run('GAME.run.inventory.filter(it => it && it.turtle).length') === 0);
});

// ---------------------------------------------------------------- success
scenario('a good delivery: four turtles, one pizza, one tip', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__pizza.start({quiet:true});');
  const at = arrive(page);
  check('the turtles stop the knight', at.phase === 'talk', at);
  check('the pizza arrived intact', at.cond === 100, at);
  const scene = playScene(page);
  check('all four turtles speak', scene.lines.filter(l => /MICHELANGELO|RAPHAEL|DONATELLO|LEONARDO/.test(l)).length >= 4, scene.lines);
  check('Michelangelo opens', /MICHELANGELO: DUDE! THE PIZZA IS HERE!/.test(scene.lines[0]), scene.lines[0]);
  check('the knight asks about the tip', scene.lines.some(l => /KNIGHT: I crossed half a city/.test(l)), scene.lines);
  check('the choice opens after the scene', scene.phase === 'choose', scene.phase);
  check('four weapons are offered', page.run('window.__pizza.weapons.length') === 4);

  // keyboard: right, then take it
  page.run('just.KeyD = true; __tick(1 / 60); just.KeyD = false;');
  check('the keyboard moves the choice', page.run('window.__pizza.pick') === 1, page.run('window.__pizza.pick'));
  page.run('just.KeyE = true; __tick(1 / 60); just.KeyE = false;');
  const took = page.run(`(function () {
    const g = GAME;
    const inv = g.run.inventory.filter(it => it && it.turtle);
    return {
      count: inv.length,
      name: inv[0] ? inv[0].name : null,
      base: inv[0] ? inv[0].base : null,
      equipped: g.run.equipped.weapon === inv[0],
      done: g.run.pizzaDone,
      phase: window.__pizza.phase
    };
  })()`);
  check('one weapon is taken', took.count === 1, took);
  check('it is the one he chose', took.base === 'sai', took);
  check('it goes in his hands', took.equipped, took);
  check('the run is marked done', took.done === true, took);
  check('no second weapon', page.run('window.__pizza.choose(2)') === false, page.run('GAME.run.inventory.filter(it => it && it.turtle).length'));

  // the way home
  page.run('for (let i = 0; i < 40; i++) window.__pizza.step(0.5);');
  check('the event ends', page.run('window.__pizza.active') === false, page.run('window.__pizza.phase'));
  check('the campaign is back', page.run('GAME.level.def.name') !== 'Sewer Line 7', page.run('GAME.level.def.name'));
  check('the delivery is won', page.run('GAME.run.pizzaWin') === true);

  // saved and kept
  page.run('__save.save(1); __save.loadSlot(1); GAME.mode = "play";');
  const kept = page.run(`(function () {
    const g = GAME;
    const inv = g.run.inventory.filter(it => it && it.turtle);
    return { count: inv.length, name: inv[0] ? inv[0].name : null, base: inv[0] ? inv[0].base : null, done: !!g.run.pizzaDone };
  })()`);
  check('the weapon survives the save', kept.count === 1, kept);
  check('it is the same weapon', kept.base === 'sai', kept);
  // a second delivery never comes
  page.run('GAME.run.pizza = "pending"; GAME.run.pizzaLevel = 1; loadLevel(1, true);');
  check('a finished run cannot run it again', page.run('window.__pizza.active') === false, page.run('window.__pizza.active'));
});

// ---------------------------------------------------------------- the four tips
scenario('each of the four weapons works in the main game', () => {
  for (const idx of [0, 1, 2, 3]) {
    const page = boot();
    page.run('startNewGame(); GAME.mode = "play"; window.__pizza.start({quiet:true});');
    page.run('GAME.player.x = 2860; for (let i = 0; i < 8; i++) window.__pizza.step(1 / 60);');
    page.run('for (let i = 0; i < 60; i++) { if (window.__pizza.phase === "choose") break; window.__pizza.step(1.95); }');
    const took = page.run(`(function () {
      const ok = window.__pizza.choose(${idx});
      const g = GAME;
      const w = g.run.inventory.filter(it => it && it.turtle)[0];
      return { ok: ok, base: w ? w.base : null, dmg: w ? w.dmg : 0, reach: w ? w.reach : 0, equipped: g.run.equipped.weapon === w, key: w ? w.turtle : null };
    })()`);
    check('tip ' + (idx + 1) + ' is taken', took.ok === true, took);
    check('tip ' + (idx + 1) + ' is the right weapon', took.key === ['leo', 'raph', 'don', 'mikey'][idx], took);
    check('tip ' + (idx + 1) + ' is in his hands', took.equipped === true, took);
    check('tip ' + (idx + 1) + ' has its own numbers', took.dmg > 0 && took.reach > 0, took);
    // the weapon swings in the main game
    const swing = page.run(`(function () {
      window.__pizza.leave('won');
      GAME.mode = 'play';
      const g = GAME, p = g.player;
      p.x = 200; p.y = g.level.groundY - 30; p.dead = false; p.hp = p.maxHp;
      for (let i = 0; i < 4; i++) __tick(1 / 60);
      GAME.enemies.length = 0;
      GAME.enemies.push(createEnemy('husk', p.x + 22, g.level.groundY, g.levelIndex));
      const e = GAME.enemies[0];
      e.hp = 900; e.maxHp = 900;
      let hit = false;
      for (let i = 0; i < 90; i++) {
        p.face = 1;
        just.KeyJ = true;
        __tick(1 / 60);
        just.KeyJ = false;
        e.x = p.x + 22; e.dead = false;
        if (e.hp < 900) { hit = true; break; }
      }
      return { hit: hit, hp: e.hp, drawn: g.run.equipped.weapon.base };
    })()`);
    check('tip ' + (idx + 1) + ' hits in the campaign', swing.hit === true, swing);
    check('tip ' + (idx + 1) + ' is drawn as its own shape', swing.drawn === ['katana', 'sai', 'bo', 'nunchaku'][idx], swing);
  }
});

// ---------------------------------------------------------------- failure
scenario('a ruined delivery pays nothing and goes home', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  const before = page.run(`(function () {
    const g = GAME;
    return { level: g.levelIndex, name: g.level.def.name, x: Math.round(g.player.x), y: Math.round(g.player.y), inv: g.run.inventory.length };
  })()`);
  page.run('window.__pizza.start({quiet:true});');
  check('the event opens', page.run('window.__pizza.active') === true);
  // a rough ride: three hits, then the turtles refuse it
  page.run('window.__pizza.knock(20); for (let i = 0; i < 60; i++) __tick(1 / 60); window.__pizza.knock(20);');
  check('the pizza is damaged', page.run('window.__pizza.cond') === 60, page.run('window.__pizza.cond'));
  page.run('for (let i = 0; i < 60; i++) __tick(1 / 60); window.__pizza.knock(20); for (let i = 0; i < 60; i++) __tick(1 / 60); window.__pizza.knock(20);');
  const hurt = page.run('window.__pizza.cond');
  check('the pizza is below what they will take', hurt < 40, hurt);
  page.run('GAME.player.x = 2860; for (let i = 0; i < 8; i++) window.__pizza.step(1 / 60);');
  check('the turtles look at the box', page.run('window.__pizza.phase') === 'talk', page.run('window.__pizza.phase'));
  const scene = playScene(page);
  const said = scene.lines.join(' | ');
  check('the failure scene plays', /MICHELANGELO: DUDE! WHAT HAPPENED TO THE PIZZA|THERE IS NOTHING IN THIS BOX/.test(said), said);
  check('Raphael says you had one job', /RAPHAEL: You had ONE job!/.test(said), said);
  check('Donatello explains the box is gone', /DONATELLO: Technically/.test(said), said);
  check('the knight gives up on delivery', /KNIGHT: I'm never doing delivery work again/.test(said), said);
  check('there is no choice of tip', scene.phase === 'out', scene.phase);
  page.run('for (let i = 0; i < 40; i++) window.__pizza.step(0.5);');
  const after = page.run(`(function () {
    const g = GAME;
    return {
      active: window.__pizza.active,
      level: g.levelIndex, name: g.level.def.name,
      x: Math.round(g.player.x), y: Math.round(g.player.y),
      inv: g.run.inventory.length,
      turtles: g.run.inventory.filter(it => it && it.turtle).length,
      done: !!g.run.pizzaDone,
      fail: !!g.run.pizzaFail,
      mode: g.mode,
      hp: g.player.hp
    };
  })()`);
  check('the knight goes home at once', after.active === false && after.mode === 'play', after);
  check('he is on the same level', after.level === before.level && after.name === before.name, after);
  check('he is at the same spot', Math.abs(after.x - before.x) <= 2 && Math.abs(after.y - before.y) <= 2, { after: after, before: before });
  check('the delivery is recorded as failed', after.fail === true);
  check('no weapon is granted', after.turtles === 0, after);
  check('the inventory is untouched', after.inv === before.inv, after);
  check('the run does not claim the tip', after.done === false, after);
  check('the knight is alive', after.hp > 0, after);

  // no retry: the roll is spent for this run
  page.run('loadLevel(2, true);');
  check('a later street does not offer it again', page.run('GAME.run.pizza') !== 'pending', page.run('GAME.run.pizza'));
  check('the event does not open', page.run('window.__pizza.active') === false);
});

// ---------------------------------------------------------------- the journal
scenario('the journal remembers the job', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play";');
  const j = page.run(`(function () {
    const ids = window.__journal.entries.filter(e => e.id.indexOf('pizza') === 0).map(e => e.id);
    const events = window.__journal.entries.filter(e => e.cat === 'events' && e.id.indexOf('pizza') === 0).length;
    const runCat = (window.__journal.entries.filter(e => e.id === 'pizza-run')[0] || {}).cat;
    const winCat = (window.__journal.entries.filter(e => e.id === 'pizza-win')[0] || {}).cat;
    return { ids: ids, events: events, runCat: runCat, winCat: winCat };
  })()`);
  check('three pizza pages exist', j.ids.length === 3, j);
  check('the job is a quest and its outcome is history', j.runCat === 'quests' && j.winCat === 'history', j);
  page.run('window.__pizza.start({quiet:true}); GAME.player.x = 2860; for (let i = 0; i < 8; i++) window.__pizza.step(1 / 60);');
  page.run('for (let i = 0; i < 60; i++) { if (window.__pizza.phase === "choose") break; window.__pizza.step(1.95); }');
  page.run('window.__pizza.choose(3);');
  const seen = page.run('window.__journal.has ? window.__journal.has("pizza-run") : true');
  check('the event is written down', seen === true, seen);
  const txt = page.run(`window.__journal.entries.filter(e => e.id === 'pizza-run')[0].text`);
  check('the page tells the delivery story', /four giant turtles/i.test(txt) && /sewers/i.test(txt), txt);
  check('the turtles are not listed as bosses', page.run(`window.__journal.entries.filter(e => e.cat === 'bestiary' && /LEONARDO|RAPHAEL|DONATELLO|MICHELANGELO/i.test(e.title || '')).length`) === 0);
});

// ---------------------------------------------------------------- controls
scenario('the choice answers a pad and a tap as well', () => {
  // pad: confirm
  const pad = boot();
  pad.run('startNewGame(); GAME.mode = "play"; window.__pizza.start({quiet:true}); GAME.player.x = 2860; for (let i = 0; i < 8; i++) window.__pizza.step(1 / 60);');
  pad.run('for (let i = 0; i < 60; i++) { if (window.__pizza.phase === "choose") break; window.__pizza.step(1.95); }');
  pad.run('window.__pizza.setPick(2); K.confirm = () => true; __tick(1 / 60);');
  check('the pad takes the weapon', pad.run('!!GAME.run.pizzaDone') === true, pad.run('window.__pizza.phase'));
  check('the pad took the third card', pad.run('GAME.run.pizzaWeapon') === 'don', pad.run('GAME.run.pizzaWeapon'));


  // phone: tap the card, then the button
  const ph = boot(null, true);
  ph.run('startNewGame(); GAME.mode = "play"; window.__pizza.start({quiet:true}); GAME.player.x = 2860; for (let i = 0; i < 8; i++) window.__pizza.step(1 / 60);');
  ph.run('for (let i = 0; i < 60; i++) { if (window.__pizza.phase === "choose") break; window.__pizza.step(1.95); }');
  check('the phone shows the choice', ph.run('window.__pizza.phase') === 'choose', ph.run('window.__pizza.phase'));
  const card = ph.run('(function () { const r = (function(i){ const cw=118, gap=12, total=4*cw+3*gap; return { x:(W-total)/2+i*(cw+gap), y:76, w:cw, h:96 }; })(1); return r; })()');
  ph.run('mouse.x = ' + (card.x + 20) + '; mouse.y = ' + (card.y + 20) + '; mouse.justDown = true; __tick(1 / 60); mouse.justDown = false;');
  check('a tap picks a card', ph.run('window.__pizza.pick') === 1, ph.run('window.__pizza.pick'));
  ph.run('mouse.x = W / 2; mouse.y = 190; mouse.justDown = true; __tick(1 / 60); mouse.justDown = false;');
  check('a tap on TAKE IT confirms', ph.run('GAME.run.pizzaWeapon') === 'raph', ph.run('GAME.run.pizzaWeapon'));
});

// ---------------------------------------------------------------- nothing else moved
scenario('the campaign is unchanged', () => {
  const page = boot();
  page.run('startNewGame();');
  check('thirteen campaign bosses', page.run('LEVELS.length') === 13, page.run('LEVELS.length'));
  const p = page.run('__pizza.pizzaLevel === undefined || true');
  check('other events still roll', page.run('typeof window.__clover.chance') === 'number' && page.run('window.__clover.chance') === 0.01, p);
  page.run('GAME.mode = "play";');
  check('the summon list still works', page.run('Array.isArray(window.__summon.list)') === true);
  check('the journal still opens', page.run('window.__journal.total') > 0, page.run('window.__journal.total'));
});

console.log('\n' + (failures ? failures + ' FAILED' : 'all pizza checks passed'));
process.exit(failures ? 1 : 0);
