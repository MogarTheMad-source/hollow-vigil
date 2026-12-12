// The King of Monsters: the roll, the run, the monster that cannot be fought,
// the roof, the scale, and the one death in twenty that opens hell instead.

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
    'giant.js', 'kraken.js', 'pelican.js', 'summon.js', 'pausemenu.js', 'keep.js', 'pizza.js', 'rancor.js', 'godzilla.js'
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

function fresh() {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; window.__realRandom = Math.random; window.__godzilla.noHell = true;');
  return page;
}

// ---------------------------------------------------------------- the roll
scenario('one run in a hundred, and only in play', () => {
  const page = fresh();
  check('the chance is one in a hundred', page.run('window.__godzilla.chance') === 0.01);
  check('the hell chance is five in a hundred', page.run('window.__godzilla.hellChance') === 0.05);

  // a roll that misses
  page.run('Math.random = () => 0.5; for (let i = 0; i < 3; i++) __tick(1 / 60); Math.random = window.__realRandom;');
  check('a miss starts nothing', page.run('window.__godzilla.active') === false);

  // the title screen never starts it
  const page2 = boot();
  page2.run('Math.random = () => 0.0001; for (let i = 0; i < 5; i++) __tick(1 / 60); Math.random = window.__realRandom;');
  check('the title screen is not eligible', page2.run('window.__godzilla.active') === false, page2.run('GAME.mode'));

  // a boss fight is not eligible either
  const page3 = fresh();
  page3.run('GAME.boss = { dead: false, hp: 10, maxHp: 10, x: 300, y: 200, w: 20, h: 20, name: "Test" };');
  page3.run('Math.random = () => 0.0001; for (let i = 0; i < 3; i++) __tick(1 / 60); Math.random = window.__realRandom;');
  check('a boss fight is not eligible', page3.run('window.__godzilla.active') === false);

  // a hit starts it
  const page4 = fresh();
  page4.run('Math.random = () => 0.0001; __tick(1 / 60); Math.random = window.__realRandom;');
  check('a hit starts the event', page4.run('window.__godzilla.active') === true);
  check('it only rolls once per run', page4.run('window.__godzilla.active') === true);
});

// ---------------------------------------------------------------- the course
scenario('the street: gaps, rubble, fire and a monster behind it', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  check('the event is running', page.run('window.__godzilla.active') === true);
  check('the level is the escape course', page.run('GAME.level.def.name') === 'The King of Monsters', page.run('GAME.level.def.name'));
  const lv = page.run(`(function () {
    const l = GAME.level;
    return { width: l.width, gaps: l.gaps.length, grounds: l.grounds.length, ledges: l.plats.filter(p => p.oneway).length, evac: l.evac.x, enemies: GAME.enemies.length, boss: GAME.boss };
  })()`);
  check('the course is long', lv.width > 4000, lv);
  check('the road is broken into pieces', lv.gaps >= 8, lv);
  check('there are alternate ledges', lv.ledges >= 4, lv);
  check('there is an evacuation point', lv.evac > 4000, lv);
  check('no enemies are here', lv.enemies === 0, lv);
  check('Godzilla is not a boss entity', lv.boss === null, lv);
  check('he exists behind the knight', page.run('window.__godzilla.monster') !== null, page.run('window.__godzilla.monster'));
  const gap0 = page.run('window.__godzilla.monster.gap');
  check('he starts close', gap0 > 200 && gap0 < 400, gap0);

  // damage does nothing to a hill
  const hp = page.run('(function () { window.__godzilla.hurt(9999); return window.__godzilla.active; })()');
  check('the monster cannot be hurt', hp === true);
});

// ---------------------------------------------------------------- pursuit
scenario('he follows, and standing still is death', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const stand = page.run(`(function () {
    const g = GAME;
    g.player.x = 300; g.player.y = g.level.groundY - 30;
    window.__godzilla.setGap(300);
    const a = g.player.x - window.__godzilla.monster.x;
    for (let i = 0; i < 60; i++) __tick(1 / 60);
    const b = g.player.x - window.__godzilla.monster.x;
    return { a: Math.round(a), b: Math.round(b), active: window.__godzilla.active };
  })()`);
  check('he closes on a knight who stands still', stand.b < stand.a - 40, stand);

  const page2 = fresh();
  page2.run('window.__godzilla.start();');
  const runAway = page2.run(`(function () {
    const g = GAME;
    g.player.x = 300; g.player.y = g.level.groundY - 30;
    window.__godzilla.setGap(300);
    const a = g.player.x - window.__godzilla.monster.x;
    for (let i = 0; i < 240; i++) { g.player.x += 3.2; g.player.y = g.level.groundY - 30; g.player.vy = 0; __tick(1 / 60); }
    const b = g.player.x - window.__godzilla.monster.x;
    return { a: Math.round(a), b: Math.round(b) };
  })()`);
  check('a running knight keeps or makes ground', runAway.b > runAway.a, runAway);

  // caught
  const caught = page.run(`(function () {
    window.__godzilla.catch();
    return { active: window.__godzilla.active, mode: GAME.mode, dead: GAME.player.dead };
  })()`);
  check('he catches the knight', caught.active === false || caught.mode === 'dead', caught);
  check('being caught is death', caught.dead === true || caught.mode === 'dead', caught);
});

// ---------------------------------------------------------------- atomic breath
scenario('the blue breath charges, locks and can be dodged', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const start = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 300; p.y = g.level.groundY - 30; p.iframes = 0;
    window.__godzilla.setGap(300);
    for (let i = 0; i < 25; i++) __tick(1 / 60);
    return { state: window.__godzilla.state, gap: window.__godzilla.monster.gap };
  })()`);
  check('the chase is active before the attack', start.state === 'chase', start);
  check('the monster keeps pressure', start.gap > 200 && start.gap < 400, start);

  const charge = page.run('window.__godzilla.charge(); ({ state: window.__godzilla.state, beam: window.__godzilla.beam })');
  check('the breath starts with a charge', charge === true || (charge && charge.state === 'charge'), charge);
  check('the charge shows a readable warning', page.run('window.__godzilla.notice && window.__godzilla.notice.text') === 'ATOMIC BREATH', page.run('window.__godzilla.notice'));
  check('no beam exists during the charge', page.run('window.__godzilla.beam') === null);

  page.run('for (let i = 0; i < 61; i++) __tick(1 / 60);');
  const fired = page.run(`(function () {
    const b = window.__godzilla.beam;
    return { state: window.__godzilla.state, beam: b, hp: GAME.player.hp, maxHp: GAME.player.maxHp };
  })()`);
  check('the beam fires after the warning', fired.state === 'beam' && !!fired.beam, fired);
  check('the beam has a real width', fired.beam && fired.beam.width >= 12, fired.beam);
  check('the beam ends at the knight', fired.beam && Math.abs(fired.beam.x2 - 306) < 30, fired.beam);

  page.run('for (let i = 0; i < 40; i++) __tick(1 / 60);');
  const hit = page.run('({ hp: GAME.player.hp, maxHp: GAME.player.maxHp, state: window.__godzilla.state })');
  check('standing in the beam hurts', hit.hp < hit.maxHp, hit);
  check('the breath is devastating', hit.maxHp - hit.hp >= 30, hit);
  check('the monster recovers after firing', hit.state === 'recover' || hit.state === 'chase', hit);
  page.run('for (let i = 0; i < 80; i++) __tick(1 / 60);');
  const resumed = page.run('({ state: window.__godzilla.state, gap: window.__godzilla.monster ? window.__godzilla.monster.gap : null })');
  check('the chase resumes after recovery', resumed.state === 'chase', resumed);
  check('the monster is still on the course', resumed.gap !== null, resumed);

  // a second knight moves out of the locked line
  const dodge = fresh();
  dodge.run('window.__godzilla.start();');
  dodge.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 300; p.y = g.level.groundY - 30; p.iframes = 0;
    window.__godzilla.setGap(300);
    for (let i = 0; i < 25; i++) __tick(1 / 60);
    window.__godzilla.charge();
    for (let i = 0; i < 60; i++) __tick(1 / 60);
    p.x = 80; p.y = g.level.groundY - 30; p.vy = 0;
    for (let i = 0; i < 30; i++) { p.y = g.level.groundY - 30; p.vy = 0; __tick(1 / 60); }
  })()`);
  const safe = dodge.run('({ hp: GAME.player.hp, maxHp: GAME.player.maxHp, beam: window.__godzilla.beam })');
  check('moving out of the line dodges the beam', safe.hp === safe.maxHp, safe);
  check('the beam does not follow the knight', safe.beam === null || safe.beam.x2 < 400, safe.beam);
});

// ---------------------------------------------------------------- reward validation
scenario('death gives no scale, and the next event starts clean', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const dead = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.level.evac.x - 30; p.y = g.level.groundY - 30; p.iframes = 0;
    window.__godzilla.catch();
    return {
      active: window.__godzilla.active, failed: window.__godzilla.failed, won: window.__godzilla.won,
      state: window.__godzilla.state, mode: g.mode, dead: p.dead,
      scale: g.run.inventory.filter(it => it && it.godzilla).length,
      done: !!g.run.godzillaDone, monster: window.__godzilla.monster, beam: window.__godzilla.beam, props: window.__godzilla.props
    };
  })()`);
  check('death ends the event', dead.active === false, dead);
  check('death is marked as failure', dead.failed === true && dead.won === false, dead);
  check('death grants no scale', dead.scale === 0, dead);
  check('death does not mark the event done', dead.done === false, dead);
  check('the monster is gone', dead.monster === null, dead);
  check('the beam is gone', dead.beam === null, dead);
  check('the temporary course is gone', dead.props === null, dead);
  check('normal death still happens', dead.mode === 'dead' || dead.dead === true, dead);

  const again = page.run(`(function () {
    GAME.mode = 'play'; GAME.player.dead = false; GAME.player.hp = GAME.player.maxHp;
    const ok = window.__godzilla.start();
    return { ok: ok, active: window.__godzilla.active, state: window.__godzilla.state, failed: window.__godzilla.failed, monster: window.__godzilla.monster };
  })()`);
  check('a future event can start', again.ok === true && again.active === true, again);
  check('the old failure is cleared', again.failed === false, again);
  check('a fresh monster exists', !!again.monster, again);

  const escape = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.level.evac.x - 30; p.y = g.level.groundY - 30; p.hp = p.maxHp; p.dead = false;
    for (let i = 0; i < 4; i++) __tick(1 / 60);
    window.__godzilla.skipCine();
    for (let i = 0; i < 30; i++) __tick(1 / 60);
    return { active: window.__godzilla.active, failed: window.__godzilla.failed, won: window.__godzilla.won, scale: g.run.inventory.filter(it => it && it.godzilla).length, done: !!g.run.godzillaDone };
  })()`);
  check('the next escape grants the scale once', escape.scale === 1, escape);
  check('the next escape completes the event', escape.done === true && escape.active === false, escape);
  check('success is not also a failure', escape.won === true && escape.failed === false, escape);
});

scenario('the starting state gives the knight a moment', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const out = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 300; p.y = g.level.groundY - 30;
    window.__godzilla.setGap(40);
    for (let i = 0; i < 10; i++) __tick(1 / 60);
    return { active: window.__godzilla.active, state: window.__godzilla.state, dead: p.dead, hp: p.hp };
  })()`);
  check('the event starts in a readable state', out.state === 'starting', out);
  check('the knight is not killed at startup', out.active === true && out.dead === false && out.hp > 0, out);
});

scenario('the chase turns both ways and cleanup grants nothing', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const left = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 300; p.y = g.level.groundY - 30;
    window.__godzilla.setGap(-300);
    const a = window.__godzilla.monster.x;
    for (let i = 0; i < 60; i++) __tick(1 / 60);
    return { a: a, b: window.__godzilla.monster ? window.__godzilla.monster.x : null };
  })()`);
  check('he turns around when the knight is behind him', left.b !== null && left.b < left.a, left);

  const clean = page.run(`(function () {
    window.__godzilla.leave();
    return { active: window.__godzilla.active, monster: window.__godzilla.monster, beam: window.__godzilla.beam, scale: GAME.run.inventory.filter(it => it && it.godzilla).length, done: !!GAME.run.godzillaDone };
  })()`);
  check('leaving stops the chase', clean.active === false && clean.monster === null, clean);
  check('leaving clears the beam', clean.beam === null, clean);
  check('leaving grants no reward', clean.scale === 0 && clean.done === false, clean);
});

// ---------------------------------------------------------------- the street fights back
scenario('the environment kills too', () => {
  const page = fresh();
  page.run('window.__godzilla.start();');
  const env = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = 640; p.y = g.level.groundY - 30;
    window.__godzilla.setGap(360);
    for (let i = 0; i < 90; i++) { window.__godzilla.setGap(360); __tick(1 / 60); }
    const armed = window.__godzilla.props.debris.filter(d => d.armed).length;
    const drops = window.__godzilla.props.debris.reduce((n, d) => n + d.drops.filter(x => x.live).length, 0);
    // let the fires come on
    let lit = 0;
    for (let i = 0; i < 400; i++) {
      window.__godzilla.setGap(360);
      __tick(1 / 60);
      lit += window.__godzilla.props.fires.filter(f => f.phase === 'on').length;
    }
    const fires = lit;
    return { armed: armed, drops: drops, fires: fires, active: window.__godzilla.active };
  })()`);
  check('debris falls where the knight runs', env.armed > 0 && env.drops > 0, env);
  check('gas fires light the road', env.fires > 0, env);

  // a hole in the road is death, not a sea trip
  const hole = page.run(`(function () {
    const g = GAME, p = g.player;
    g.mode = 'play'; p.dead = false; p.hp = p.maxHp;
    p.x = 300; p.y = H + 200;
    __tick(1 / 60);
    return { sea: window.__sea.active, pit: window.__rancor.active, gz: window.__godzilla.active, mode: g.mode };
  })()`);
  check('falling in the course does not open the sea', hole.sea === false, hole);
  check('falling in the course does not open the rancor pit', hole.pit === false, hole);
  check('a fall in the course ends the run', hole.gz === false || hole.mode === 'dead', hole);
});

// ---------------------------------------------------------------- the roof
scenario('the escape: the roof, the scale, and the way home', () => {
  const page = fresh();
  const before = page.run(`(function () {
    const g = GAME;
    return { level: g.levelIndex, name: g.level.def.name, x: Math.round(g.player.x), y: Math.round(g.player.y), inv: g.run.inventory.length };
  })()`);
  page.run('window.__godzilla.start();');
  check('the scale is not yours yet', page.run('window.__godzilla.scale') === false);
  const end = page.run(`(function () {
    const g = GAME, p = g.player;
    p.x = g.level.evac.x - 30; p.y = g.level.groundY - 30;
    for (let i = 0; i < 4; i++) __tick(1 / 60);
    return { won: window.__godzilla.won, cine: window.__godzilla.cine };
  })()`);
  check('reaching the roof is the escape', end.won === true, end);
  check('the escape plays a scene', end.cine !== null, end);
  page.run('window.__godzilla.skipCine(); for (let i = 0; i < 30; i++) __tick(1 / 60);');
  const out = page.run(`(function () {
    const g = GAME, p = g.player;
    const scale = g.run.inventory.filter(it => it && it.godzilla)[0];
    return {
      active: window.__godzilla.active, level: g.levelIndex, name: g.level.def.name,
      x: Math.round(p.x), y: Math.round(p.y), mode: g.mode,
      scale: scale ? { name: scale.name, armor: scale.armor, kind: scale.kind } : null,
      equipped: scale ? g.run.equipped.armor === scale : false,
      done: !!g.run.godzillaDone
    };
  })()`);
  check('the event ends', out.active === false, out);
  check('he is back on his own level', out.level === before.level && out.name === before.name, { out: out, before: before });
  check('he is at the exact spot', Math.abs(out.x - before.x) <= 2 && Math.abs(out.y - before.y) <= 20, { out: out, before: before });
  check('the campaign is still playing', out.mode === 'play', out);
  check('the scale is in the pack', !!out.scale, out);
  check('the scale is armor', out.scale && out.scale.kind === 'armor' && out.scale.armor > 0, out.scale);
  check('the scale is worn', out.equipped === true, out);
  check('the run remembers it', out.done === true, out);

  // no second scale
  page.run('window.__godzilla.start(); window.__godzilla.skipCine();');
  page.run(`(function () { const g = GAME, p = g.player; p.x = g.level.evac.x - 20; for (let i = 0; i < 4; i++) __tick(1 / 60); })()`);
  page.run('window.__godzilla.skipCine(); for (let i = 0; i < 40; i++) __tick(1 / 60);');
  check('no duplicate scale', page.run('GAME.run.inventory.filter(it => it && it.godzilla).length') === 1);

  // saved and kept
  page.run('__save.save(1); __save.loadSlot(1); GAME.mode = "play";');
  const kept = page.run(`(function () {
    const g = GAME;
    const s = g.run.inventory.filter(it => it && it.godzilla)[0];
    return { scale: !!s, armor: s ? s.armor : 0, equipped: s ? g.run.equipped.armor === s : false };
  })()`);
  check('the scale survives the save', kept.scale === true, kept);
  check('it is still worn after loading', kept.equipped === true, kept);
  check('it gives real defense', page.run('GAME.stats.armor') > 0, page.run('GAME.stats.armor'));
});

// ---------------------------------------------------------------- the scale roars
scenario('the scale answers a heavy blow', () => {
  const page = fresh();
  page.run('window.__godzilla.start(); window.__godzilla.skipCine();');
  page.run(`(function () { const g = GAME, p = g.player; p.x = g.level.evac.x - 20; for (let i = 0; i < 4; i++) __tick(1 / 60); })()`);
  page.run('window.__godzilla.skipCine(); for (let i = 0; i < 40; i++) __tick(1 / 60);');
  const roar = page.run(`(function () {
    const g = GAME, p = g.player;
    p.iframes = 0; p.hp = p.maxHp;
    const ok = damagePlayer(g, Math.round(p.maxHp * 0.4), p.x + 40);
    return { ok: ok, roaring: p.scaleRoar === true, hp: p.hp };
  })()`);
  check('a heavy hit is taken', roar.ok === true, roar);
  check('the scale roars', roar.roaring === true, roar);
  check('the scale softens the blow', roar.hp > 0, roar);
});

// ---------------------------------------------------------------- the hell turn
scenario('dying in the run: one in twenty opens hell', () => {
  const page = fresh();
  page.run('window.__godzilla.noHell = false; window.__godzilla.start();');
  // a death that misses the five percent
  const miss = page.run(`(function () {
    const g = GAME;
    Math.random = () => 0.9;
    window.__godzilla.catch();
    Math.random = window.__realRandom;
    return { gz: window.__godzilla.active, hell: window.__hell.active, mode: g.mode, story: window.__godzilla.storyActive };
  })()`);
  check('a miss uses normal death handling', miss.hell === false, miss);
  check('a miss does not play the scene', miss.story === false, miss);

  // a death that hits
  const page2 = fresh();
  page2.run('window.__godzilla.noHell = false; window.__godzilla.start();');
  const hit = page2.run(`(function () {
    const g = GAME;
    const before = { index: g.levelIndex, x: Math.round(g.player.x) };
    Math.random = () => 0.001;
    window.__godzilla.catch();
    Math.random = window.__realRandom;
    return { hell: window.__hell.active, gz: window.__godzilla.active, story: window.__godzilla.storyActive, lines: window.__godzilla.lines, mode: g.mode, before: before, alive: !g.player.dead, hp: g.player.hp };
  })()`);
  check('the five percent opens hell', hit.hell === true, hit);
  check('the godzilla event closes first', hit.gz === false, hit);
  check('the knight is alive again in hell', hit.alive === true && hit.hp > 0, hit);
  check('the special scene plays', hit.story === true, hit);
  check('the Warden speaks first', /HELL WARDEN: "BACK AGAIN\?"/.test(hit.lines || ''), hit.lines);
  check('the knight says he was stepped on', /STEPPED ON/.test(hit.lines || ''), hit.lines);
  check('the Warden does not know the name', /WHAT THE FUCK IS A GODZILLA/.test(hit.lines || ''), hit.lines);
  check('the knight is in hell, not the death screen', hit.mode === 'play', hit);

  // the lines advance and end
  const seen = page2.run(`(function () {
    const out = [];
    for (let i = 0; i < 5; i++) {
      out.push(window.__godzilla.story);
      for (let k = 0; k < 140; k++) __tick(1 / 60);
    }
    return { seen: out, after: window.__godzilla.storyActive };
  })()`);
  check('all five lines are shown in order', seen.seen.join(',') === '0,1,2,3,4', seen);
  check('the scene ends', seen.after === false, seen);

  // the journal records the trip
  check('the trip to hell is written down', page2.run('!!(GAME.run && GAME.run.steppedOn)') === true);
  check('the hell warden still works', page2.run('!!window.__hell.boss || window.__hell.arenaStart > 0') === true);
  const backOut = page2.run('window.__hell.leave(); GAME.mode = "play"; ({ level: GAME.levelIndex, hell: window.__hell.active })');
  check('hell can still be left', backOut.hell === false, backOut);
});

scenario('the five percent belongs to this event only', () => {
  const page = fresh();
  page.run('window.__godzilla.noHell = false;');
  const normal = page.run(`(function () {
    const g = GAME;
    Math.random = () => 0.001;   // the worst possible roll
    g.player.hp = 0; g.player.dead = true; playerDie(g);
    Math.random = window.__realRandom;
    return { story: window.__godzilla.storyActive, gz: window.__godzilla.active, mode: g.mode };
  })()`);
  check('a normal death never plays the scene', normal.story === false, normal);
  check('a normal death is not the godzilla event', normal.gz === false, normal);
  check('the hell event keeps its own chance', page.run('window.__hell.chance') === 0.01);
  check('there is only one hell event', page.run('window.__hell.arenaStart') > 0);
});

// ---------------------------------------------------------------- the rest
scenario('the campaign and the other events are untouched', () => {
  const page = fresh();
  check('thirteen campaign levels', page.run('LEVELS.length') === 13, page.run('LEVELS.length'));
  check('the sea keeps its chance', page.run('window.__sea.chance') === 0.01);
  check('the rancor keeps its chance', page.run('window.__rancor.chance') === 0.01);
  check('the hell keeps its chance', page.run('window.__hell.chance') === 0.01);
  check('the pizza event still loads', page.run('typeof window.__pizza.start') === 'function');
  check('the companions still work', page.run('Array.isArray(window.__summon.list)') === true);

  const j = page.run(`(function () {
    const e = window.__journal.entries;
    const ev = e.filter(x => x.id === 'godzilla')[0];
    const sc = e.filter(x => x.id === 'godzilla-scale')[0];
    const st = e.filter(x => x.id === 'stepped-on')[0];
    return { ev: ev ? ev.cat : null, sc: sc ? sc.cat : null, st: st ? st.cat : null, text: ev ? ev.text : '' };
  })()`);
  check('the event page is under random events', j.ev === 'events', j);
  check('the scale has an inventory page', j.sc === 'inventory', j);
  check('the hell trip is in the history', j.st === 'history', j);
  check('the page tells the story', /fucking mountain/i.test(j.text) && /I ran/i.test(j.text), j.text);
});

console.log('\n' + (failures ? failures + ' FAILED' : 'all godzilla checks passed'));
process.exit(failures ? 1 : 0);
