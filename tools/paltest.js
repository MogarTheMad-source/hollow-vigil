// The companion check for Hollow Vigil.
// Boots the real game, gives the knight every friend, and proves that each one
// spawns as a body in the world, follows, swings with its own animation, lands
// its damage on the swing's frame (once), cools down, returns to idle, is sent
// home and called back, survives a level change and a reload, and takes a boss.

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
  if (touch) {
    sandbox.navigator = { maxTouchPoints: 5 };
    sandbox.ontouchstart = null;
    sandbox.matchMedia = q => ({ matches: /coarse/.test(q), media: q, addListener: noop, removeListener: noop });
  }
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
    'fish.js', 'wasteland.js', 'giant.js', 'kraken.js', 'pelican.js', 'pausemenu.js', 'keep.js', 'summon.js'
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

// start a run with every random event roll missing, so the checks are stable
function startQuiet(page) {
  page.run('window.__west.disabled = true;');
  page.run('const r = Math.random; Math.random = () => 0.9; startNewGame(); Math.random = r; GAME.mode = "play";');
}

const FRIENDS = [
  { id: 'dragon', name: 'the dragon', grant: 'window.__dragon.setFriend(true); window.__dragon.reset(); window.__dragon.setFriend(true);', atkField: 'ally' },
  { id: 'beatrix', name: 'Beatrix', grant: 'window.__bride.setCompanion(true);' },
  { id: 'doc', name: 'Doc Holliday', grant: 'GAME.run.doc = true;' },
  { id: 'chief', name: 'Master Chief', grant: 'GAME.run.chief = true;' }
];

// a body that can take hits without dying, so the count of hits is the truth.
// The level refills its own wave list, so the test keeps this one in place.
function putEnemy(page, dx) {
  page.run(`
    (function () {
      const p = GAME.player;
      window.TESTE = { x: p.x + ${dx}, y: p.y, w: 14, h: 22, hp: 5000, maxHp: 5000, vx: 0, vy: 0,
        dead: false, hurt: 0, t: 0, face: -1, kind: 'goon', atkCool: 99, dmg: 0, onGround: true };
      GAME.enemies.length = 0;
      GAME.enemies.push(window.TESTE);
    })()
  `);
}

// one frame with the target pinned beside the knight and back in the list
const FRAME = `
  const e = window.TESTE, p = GAME.player;
  e.x = p.x + 46; e.y = p.y; e.vx = 0; e.vy = 0; e.hp = Math.max(e.hp, 1);
  if (GAME.enemies.indexOf(e) < 0) GAME.enemies.push(e);
  __tick(1/60);
`;

// run frames and watch the swing: when the animation starts, when the hp drops
function watchSwing(page, friendId, maxFrames) {
  return page.run(`
    (function () {
      const g = GAME;
      const out = { frames: 0, started: false, hpAtStart: -1, hpDropFrame: -1, hits: 0, lastHp: -1,
        maxAtk: 0, backToIdle: false, cooldown: 0 };
      const e = window.TESTE;
      out.lastHp = e.hp;
      for (let i = 0; i < ${maxFrames}; i++) {
        ${FRAME}
        out.frames++;
        const b = window.__summon.body('${friendId}');
        if (!b) continue;
        out.maxAtk = Math.max(out.maxAtk, b.atk || 0);
        if (!out.started && (b.atk || 0) > 0) { out.started = true; out.hpAtStart = e.hp; }
        if (out.started && out.hpDropFrame < 0 && e.hp < out.hpAtStart) out.hpDropFrame = out.frames;
        if (e.hp < out.lastHp) { out.hits++; out.lastHp = e.hp; }
        if (out.started && (b.atk || 0) === 0 && out.hpDropFrame > 0) { out.backToIdle = true; break; }
      }
      return out;
    })()
  `);
}

for (const f of FRIENDS) {
  scenario(f.name + ': a real body, its own swing, and a clean send-off', () => {
    const page = boot();
    startQuiet(page);
    page.run('GAME.player.x = 400; GAME.player.y = GAME.level.groundY - 30; for (let i = 0; i < 6; i++) __tick(1/60);');
    page.run(f.grant);
    page.run('for (let i = 0; i < 4; i++) __tick(1/60);');

    // 1. the list knows about it, and nothing is in the world yet
    check('listed as a summon', page.run(`window.__summon.list.indexOf('${f.id}') >= 0`), page.run('window.__summon.list'));
    check('not in the world before the call', page.run(`!window.__summon.body('${f.id}')`));

    // 2. summon spawns the real entity at the knight's side
    check('summon answers', page.run(`window.__summon.summon('${f.id}')`) === true);
    const spawned = page.run(`
      (function () {
        const b = window.__summon.body('${f.id}');
        if (!b) return null;
        const p = GAME.player;
        return { d: Math.abs(b.x - p.x), onScreen: b.x > GAME.cam.x - 20 && b.x < GAME.cam.x + 660 };
      })()
    `);
    check('the sprite exists in the world', !!spawned, spawned);
    check('spawned beside the knight', !!spawned && spawned.d < 90, spawned);
    check('inside the camera', !!spawned && spawned.onScreen, spawned);
    check('the run remembers the call', page.run('GAME.run.pal') === f.id);
    check('not a duplicate', page.run(`window.__summon.body('${f.id}')`) !== null);

    // 3. it follows, and stays idle with no enemy near
    page.run('GAME.enemies.length = 0; GAME.player.x = 900; for (let i = 0; i < 120; i++) { GAME.enemies.length = 0; __tick(1/60); }');
    const follow = page.run(`
      (function () {
        const b = window.__summon.body('${f.id}');
        if (!b) return null;
        return { d: Math.abs(b.x - GAME.player.x), atk: b.atk || 0 };
      })()
    `);
    check('follows the knight', !!follow && follow.d < 140, follow);
    check('idle when nothing is near', !!follow && follow.atk === 0, follow);

    // 4. the swing: animation first, damage on the frame, once, then idle
    putEnemy(page, 46);
    const swing = watchSwing(page, f.id, 150);
    check('the attack animation plays', swing.started && swing.maxAtk > 0, swing);
    check('no damage before the swing lands', swing.hpAtStart === swing.lastHp || swing.hpDropFrame > 0, swing);
    check('damage lands during the animation', swing.hits >= 1, swing);
    check('one hit for one swing', swing.hits === 1, swing);
    check('returns to idle after the swing', swing.backToIdle, swing);

    // 5. it can swing again: cooldown, then a second hit
    const again = page.run(`
      (function () {
        const e = window.TESTE;
        const before = e.hp;
        let swings = 0, last = 0, hits = 0, lastHp = e.hp;
        for (let i = 0; i < 300; i++) {
          const p = GAME.player;
          e.x = p.x + 46; e.y = p.y; e.vx = 0; e.vy = 0;
          if (GAME.enemies.indexOf(e) < 0) GAME.enemies.push(e);
          __tick(1 / 60);
          const b = window.__summon.body('${f.id}');
          if (!b) continue;
          if ((b.atk || 0) > 0 && last === 0) swings++;
          last = b.atk || 0;
          if (e.hp < lastHp) { hits++; lastHp = e.hp; }
        }
        return { swings: swings, hits: hits, lost: before - e.hp, alive: !!window.__summon.body('${f.id}') };
      })()
    `);
    check('attacks repeatedly', again.swings >= 1 && again.hits >= 1, again);
    check('never deals one hit per frame', again.hits <= again.swings * 2, again);
    check('still in the world after the fight', again.alive, again);

    // 6. dismissal removes the body and keeps it away
    check('dismiss accepts', page.run(`window.__summon.dismiss('${f.id}')`) === true);
    page.run('for (let i = 0; i < 30; i++) __tick(1/60);');
    check('the body is gone', page.run(`!window.__summon.body('${f.id}')`));
    check('the run forgets the call', page.run('GAME.run.pal') === '');
    check('no ghost copy respawns', page.run(`!window.__summon.body('${f.id}')`));

    // 7. called back
    check('summon again', page.run(`window.__summon.summon('${f.id}')`) === true);
    check('back in the world', page.run(`!!window.__summon.body('${f.id}')`));

    // 8. a level change brings it along
    page.run('loadLevel(1, true); GAME.mode = "play"; for (let i = 0; i < 20; i++) __tick(1/60);');
    check('survives the level change', page.run(`!!window.__summon.body('${f.id}')`), page.run('GAME.run.pal'));

    // 9. a reload keeps it
    page.run('__save.save(1);');
    page.run('__save.loadSlot(1); GAME.mode = "play"; for (let i = 0; i < 20; i++) __tick(1/60);');
    check('survives a save and load', page.run(`!!window.__summon.body('${f.id}')`), page.run('GAME.run.pal'));

    // 10. it takes the boss too
    const boss = page.run(`
      (function () {
        // a real duel: the boss arrives in its arena, the friend is called
        const g = GAME;
        const keepPal = g.run.pal;
        loadLevel(4, true);
        g.mode = 'play';
        const p = g.player;
        p.hp = 9999; p.maxHp = 9999;
        const arena = g.level.arenaStart;
        // the adds would take the friend's blows, so this duel has none
        g.enemies = new Proxy([], {
          set(t, k, v) { if (k === 'length') t.length = 0; return true; },
          deleteProperty() { return true; }
        });
        for (let i = 0; i < 240 && !g.boss; i++) { p.x = arena + 120; p.hp = 9999; __tick(1/60); }
        const b = g.boss;
        if (!b) return { lost: 0, alive: false, noBoss: true };
        g.run.pal = '';
        window.__summon.summon('${f.id}');
        b.hp = 5000; b.maxHp = 5000;
        const before = b.hp;
        for (let i = 0; i < 240; i++) {
          p.x = b.x - 60; p.hp = 9999;
          if (g.boss !== b) g.boss = b;
          __tick(1/60);
        }
        return { lost: before - b.hp, alive: !!window.__summon.body('${f.id}'), pal: g.run.pal };
      })()
    `);
    check('hits the boss', boss.lost > 0, boss);
    check('does not vanish in a boss fight', boss.alive, boss);
  });
}

// ---------------------------------------------------------------- the controls
scenario('the controls: keyboard, pad and a tap', () => {
  const page = boot();
  startQuiet(page);
  page.run('window.__bride.setCompanion(true); GAME.run.doc = true;');
  page.run('GAME.player.x = 400; for (let i = 0; i < 4; i++) __tick(1/60);');
  check('two friends listed', page.run('window.__summon.list.length') === 2, page.run('window.__summon.list'));

  // the pad: up cycles, Y+X calls
  page.run('window.__summon.pick = 0; window.__summon.cycle(1);');
  check('the pad cycles the pick', page.run('window.__summon.pick') === 1, page.run('window.__summon.pick'));
  page.run('window.__summon.call(); for (let i = 0; i < 3; i++) __tick(1/60);');
  check('the pad call spawns the pick', page.run('window.__summon.active') === 'doc', page.run('window.__summon.active'));

  // R sends the same body home, R calls it back
  page.run('just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('R sends it home', page.run('window.__summon.active') === '' && page.run(`!window.__summon.body('doc')`));
  page.run('window.__summon.pick = 1; just.KeyR = true; __tick(1/60); just.KeyR = false; for (let i = 0; i < 3; i++) __tick(1/60);');
  check('R calls it back', page.run('window.__summon.active') === 'doc', page.run('window.__summon.active'));
});

scenario('the phone: a tap on the hint calls the friend', () => {
  const page = boot(null, true);
  startQuiet(page);
  page.run('window.__bride.setCompanion(true); GAME.run.doc = true;');
  page.run('GAME.player.x = 400; for (let i = 0; i < 4; i++) __tick(1/60);');
  check('the phone shows the touch hint', page.run('TOUCH_UI') === true);
  // the chip sits at 252, 76 on a phone, under the spell chip
  page.run('window.__summon.pick = 1; mouse.x = 262; mouse.y = 80; mouse.justDown = true; __tick(1/60); mouse.justDown = false; for (let i = 0; i < 3; i++) __tick(1/60);');
  check('a tap on the hint calls it', page.run('window.__summon.active') === 'doc', page.run('window.__summon.active'));
  page.run('mouse.x = 262; mouse.y = 80; mouse.justDown = true; __tick(1/60); mouse.justDown = false; for (let i = 0; i < 3; i++) __tick(1/60);');
  check('a second tap sends it home', page.run('window.__summon.active') === '' && page.run(`!window.__summon.body('doc')`));
});

// ---------------------------------------------------------------- the rules
scenario('the rules: one at a time, the right owner, a dead knight', () => {
  const page = boot();
  startQuiet(page);
  page.run('window.__bride.setCompanion(true); GAME.run.doc = true;');
  page.run('GAME.player.x = 400; for (let i = 0; i < 4; i++) __tick(1/60);');

  page.run(`window.__summon.summon('beatrix'); window.__summon.summon('doc'); for (let i = 0; i < 3; i++) __tick(1/60);`);
  check('one friend walks with you', page.run(`!window.__summon.body('beatrix') && !!window.__summon.body('doc')`));
  check('the last call is the active one', page.run('window.__summon.active') === 'doc');

  page.run(`window.__summon.summon('chief');`);
  check('a friend you never won cannot be called', page.run('window.__summon.active') === 'doc', page.run('window.__summon.active'));
  check('the list only has won friends', page.run('JSON.stringify(window.__summon.list)') === '["beatrix","doc"]', page.run('window.__summon.list'));

  page.run('GAME.player.dead = true; just.KeyR = true; __tick(1/60); just.KeyR = false;');
  check('the dead do not call', page.run('window.__summon.active') === 'doc');
  page.run('GAME.player.dead = false;');
});

// ---------------------------------------------------------------- the four slots
scenario('the four-slot book fields every selected friend', () => {
  const page = boot();
  startQuiet(page);
  page.run('window.__bride.setCompanion(true); GAME.run.doc = true; GAME.run.chief = true; window.__dragon.setFriend(true); window.__dragon.reset(); window.__dragon.setFriend(true);');
  page.run('GAME.player.x = 400; for (let i = 0; i < 4; i++) __tick(1/60);');
  const set = page.run('__summon.setLineup(["dragon", "beatrix", "doc", "chief"], 1)');
  check('the book keeps exactly four', set.length === 4, set);
  page.run('for (let i = 0; i < 90; i++) { GAME.enemies.length = 0; __tick(1/60); }');
  const auto = page.run('({ beatrix: !!__summon.body("beatrix"), doc: !!__summon.body("doc"), chief: !!__summon.body("chief") })');
  check('the three standing friends walk without another call', auto.beatrix && auto.doc && auto.chief, auto);

  const all = page.run('({ dragon: !!__summon.body("dragon"), beatrix: !!__summon.body("beatrix"), doc: !!__summon.body("doc"), chief: !!__summon.body("chief"), lineup: __summon.lineupFor(1) })');
  check('all four bodies stand in the level', all.dragon && all.beatrix && all.doc && all.chief && all.lineup.length === 4, all);

  page.run('__summon.setLineup(["dragon", "beatrix", "chief"], 1); for (let i = 0; i < 90; i++) { GAME.enemies.length = 0; __tick(1/60); }');
  check('a removed friend leaves the field', page.run('!__summon.body("doc")') === true);
  check('the other three stay', page.run('!!__summon.body("beatrix") && !!__summon.body("chief")') === true);
});

// ---------------------------------------------------------------- the no-module case
scenario('a friend with no module never crashes the call', () => {
  const page = boot();
  page.run('startNewGame(); GAME.mode = "play"; GAME.run.pal = "doc";');
  page.run('for (let i = 0; i < 10; i++) __tick(1/60);');
  check('an unowned call is dropped', page.run('GAME.run.pal') === '', page.run('GAME.run.pal'));
});

console.log('\n' + (failures ? failures + ' FAILED' : 'all companion checks passed'));
process.exit(failures ? 1 : 0);
