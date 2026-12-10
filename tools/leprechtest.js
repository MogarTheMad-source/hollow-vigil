// The End of the Rainbow check for Hollow Vigil.
// Boots the real game in a stubbed canvas, forces the rare event and walks it
// from the rainbow to King Clover's death. It also rolls the chance many times.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return () => ({ width: 24 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop });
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
sandbox.document = { getElementById: () => canvasStub, addEventListener: noop };
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js', 'art.js', 'art2.js',
  'art3.js', 'itemart.js', 'terrain.js', 'packs.js', 'shop.js', 'weaponskin.js', 'runs.js', 'menu.js',
  'theme.js', 'rift.js', 'past.js', 'terminator.js', 'valhalla.js',
  'quips.js', 'helmets.js', 'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js',
  'sea.js', 'gameboy.js', 'secret.js', 'journal.js', 'bride.js', 'leprechaun.js', 'hazards.js', 'summon.js'
];
for (const f of files) {
  const p = path.join(__dirname, '..', 'js', f);
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);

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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}
const pct = v => (v * 100).toFixed(2) + '%';
const near = (v, target, tol) => Math.abs(v - target) <= tol;

// keep the other rare events out of the way
run('window.__step = function (n) { for (let i = 0; i < n; i++) __tick(1 / 60); };');
run('__west.disabled = true; __ufo.disabled = true; __sea.disabled = true; __gb.disabled = true; __secret.disabled = true; __dragon.disabled = true; __pirates.disabled = true; __hell.disabled = true; __valhalla.disabled = true; __rift.disabled = true; __past.disabled = true; __hunter.disabled = true;');

function fresh() {
  run('startNewGame(); GAME.mode = "play";');
  run(`GAME.run.riftPlan = { hit: false, at: 0, fired: false };
       GAME.run.pastPlan = { hit: false, at: 0, fired: false };
       GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
       GAME.run.piratePlan = { hit: false, at: 0, fired: false };`);
}

scenario('the event is a one in a hundred roll, once a run', () => {
  check('the chance is 1%', run('__clover.chance') === 0.01, run('__clover.chance'));
  const out = run(`(() => {
    let hits = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) if (__clover.roll()) hits++;
    return { N, hits };
  })()`);
  const rate = out.hits / out.N;
  check('20,000 rolls land near 1%', near(rate, 0.01, 0.0035), pct(rate));
});

scenario('the charm only nudges the chance', () => {
  const out = run(`(() => {
    __clover.giveCharm(true);
    let hits = 0; const N = 20000;
    for (let i = 0; i < N; i++) if (__clover.roll()) hits++;
    const r = { N, hits, mult: __clover.charmMult };
    __clover.giveCharm(false);
    return r;
  })()`);
  const rate = out.hits / out.N;
  check('the charm is a small multiplier', out.mult === 1.15, out.mult);
  check('with the charm the chance is about 1.15%', near(rate, 0.0115, 0.0035), pct(rate));
});

scenario('a run rolls the rainbow', () => {
  const out = run(`(() => {
    let hits = 0; const N = 1500;
    const levels = {};
    for (let i = 0; i < N; i++) {
      startNewGame();
      if (GAME.run.clover === 'rainbow') { hits++; const l = GAME.run.rainbowLevel; levels[l] = (levels[l] || 0) + 1; }
    }
    return { N, hits, levels, keys: Object.keys(levels).map(Number), rainbowAtStart: !!GAME.level.rainbow };
  })()`);
  const rate = out.hits / out.N;
  check('about 1 run in 100 holds the rainbow', out.hits > 0 && near(rate, 0.01, 0.008), pct(rate));
  check('the rainbow waits on a later level', out.keys.every(n => n >= 1 && n <= 12) && out.keys.length >= 5, out.keys);
  check('it is not in the first level', out.rainbowAtStart === false);
});

scenario('the rainbow is a place in the level, with a pot', () => {
  fresh();
  const out = run(`(() => {
    GAME.run.clover = 'rainbow';
    GAME.run.rainbowLevel = GAME.levelIndex;
    loadLevel(GAME.levelIndex, true);
    const r = GAME.level.rainbow;
    const ground = GAME.level.plats.filter(p => p.g && !p.wall)[0];
    return { has: !!r, x: r && r.x, y: r && r.y, ground: ground && ground.y, width: GAME.level.width, taken: r && r.taken };
  })()`);
  check('a rainbow stands on the level', out.has === true);
  check('the pot sits on the ground', out.y === out.ground, { y: out.y, g: out.ground });
  check('the rainbow is not collected yet', out.taken === false);
});

scenario('the gold is optional until the knight takes it', () => {
  const out = run(`(() => {
    GAME.mode = 'play';
    GAME.player.dead = false;
    GAME.player.maxHp = 400;
    GAME.player.hp = 400;
    __step(30);
    const before = { active: __clover.active, mode: GAME.mode, pixies: __clover.pixies() };
    const r = GAME.level.rainbow;
    GAME.player.x = r.x - 16;
    GAME.player.y = r.y - 40;
    just.KeyE = true;
    __tick(1 / 60);
    return { before, seen: __clover.seen, active: __clover.active, stage: __clover.stage,
             pixies: __clover.pixies(), mode: GAME.mode, taken: GAME.run.clover === 'taken',
             note: window.__journal && __journal.has('clover-rainbow') };
  })()`);
  check('standing near the gold does nothing', out.before.active === false && out.before.pixies === 0);
  check('walking close counts as the discovery', out.seen === true && out.note === true);
  check('E takes the gold and starts the ambush', out.active === true && out.taken === true);
  check('the ambush stage opens', out.stage === 'ambush' && out.mode === 'play', out.stage);
  check('five leprechauns spawn', out.pixies === 5, out.pixies);
});

scenario('the little men attack, in a group', () => {
  const out = run(`(() => {
    GAME.player.iframes = 0;
    const hp0 = GAME.player.hp;
    let seenWind = false, seenCast = false, cast = 0;
    for (let i = 0; i < 240; i++) {
      __tick(1 / 60);
      for (const e of GAME.enemies) {
        if (!e.leppy) continue;
        if (e.state === 'wind' || e.state === 'lunge') seenWind = true;
        if (e.state === 'cast') seenCast = true;
      }
      if (GAME.projectiles.some(p => p.kind === 'coin')) cast++;
    }
    return { hp0, hp: GAME.player.hp, seenWind, seenCast, cast, alive: __clover.pixies() };
  })()`);
  check('the group comes at you', out.seenWind === true);
  check('the casters throw coins', out.seenCast === true && out.cast > 0, out.cast);
  check('they hurt the knight', out.hp < out.hp0, { hp0: out.hp0, hp: out.hp });
});

scenario('the ambush falls and the king arrives', () => {
  const out = run(`(() => {
    GAME.mode = 'play';
    GAME.player.dead = false;
    GAME.player.hp = GAME.player.maxHp;
    __clover.clear();
    __step(140);
    const b = GAME.boss;
    return {
      boss: !!b, clover: !!(b && b.clover), name: b && b.name, hp: b && b.hp,
      intro: GAME.bossIntro, stage: __clover.stage, banner: GAME.banner && GAME.banner.text
    };
  })()`);
  check('a boss takes the field', out.boss === true && out.clover === true, out.name);
  check('the name is King Clover', out.name === 'King Clover', out.name);
  check('he has his own health pool', out.hp > 300, out.hp);
  check('the king gets an introduction', out.intro > 0, out.intro);
  check('the fight is on', out.stage === 'clover', out.stage);
});

scenario('gold rush throws coins', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    b.state = 'idle'; b.t = 0; b.hp = b.maxHp;
    b.attack = 'gold'; setBoss(b, 'act'); b.t = 0.05;
    __step(1);
    return { coins: GAME.projectiles.filter(p => p.kind === 'coin').length, dmg: b.dmg };
  })()`);
  check('Gold Rush fills the air with coins', out.coins >= 3, out.coins);
});

scenario('pot shot throws the pot', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    GAME.projectiles = [];
    b.attack = 'pot'; setBoss(b, 'act'); b.t = 0.15;
    __step(1);
    const pot = GAME.projectiles.filter(p => p.kind === 'pot');
    return { n: pot.length, grav: pot[0] && pot[0].grav, r: pot[0] && pot[0].r };
  })()`);
  check('the pot flies', out.n === 1, out.n);
  check('the pot falls and is big', out.grav > 0 && out.r >= 10, out);
});

scenario('shamrock storm sends spinning clovers', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    GAME.projectiles = [];
    b.attack = 'storm'; setBoss(b, 'act'); b.t = 0.15;
    __step(1);
    const c = GAME.projectiles.filter(p => p.kind === 'clover');
    return { n: c.length, vx: c[0] && c[0].vx };
  })()`);
  check('four clovers sweep the arena', out.n === 4, out.n);
  check('they travel sideways', Math.abs(out.vx) > 0, out.vx);
});

scenario('lucky charm dodges a hit', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    b.state = 'idle'; b.hp = b.maxHp; b.dodgeCool = 0;
    const real = Math.random;
    Math.random = () => 0.01;
    const before = b.hp;
    damageBoss(GAME, b, 40, GAME.player.x, false);
    Math.random = real;
    return { before, after: b.hp, cool: b.dodgeCool };
  })()`);
  check('he slips the blow', out.after === out.before, out);
  check('the dodge goes on cooldown', out.cool > 0, out.cool);
});

scenario('four-leaf fury at half health', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    b.dodgeCool = 9;
    b.hp = b.maxHp * 0.49;
    GAME.player.hp = GAME.player.maxHp;
    __step(1);
    return { phase: b.phase, enraged: b.enraged, banner: GAME.banner && GAME.banner.text };
  })()`);
  check('phase two starts at 50%', out.phase === 2 && out.enraged === true, out);
  check('he shouts about it', /PRECIOUS GOLD/.test(out.banner || ''), out.banner);
});

scenario('the king falls and pays up', () => {
  const out = run(`(() => {
    const b = GAME.boss;
    b.dodgeCool = 9;
    GAME.player.hp = GAME.player.maxHp;
    __step(30);
    const before = { pix: GAME.enemies.filter(e => !e.dead).length };
    damageBoss(GAME, b, 99999, GAME.player.x, false);
    const items = GAME.run.inventory.filter(it => it && it.clover);
    return {
      dead: b.dead, done: GAME.run.cloverDone, items: items.length,
      dmg: items[0] && items[0].dmg, name: items[0] && items[0].name,
      equipped: GAME.run.equipped.weapon && GAME.run.equipped.weapon.clover === true,
      charm: __clover.charm, pal: __clover.pal, banner: GAME.banner && GAME.banner.text
    };
  })()`);
  check('the boss dies', out.dead === true);
  check('the completion flag is set', out.done === true);
  check('one golden weapon is given', out.items === 1, out.items);
  check('the weapon is golden and strong', out.name === 'Crooked Gold' && out.dmg >= 30, out);
  check('a better blade goes in the hand', out.equipped === true);
  check('the lucky charm is kept', out.charm === true);
  check('the small thief joins', out.pal === true);
  check('the last line lands', /NEVER YOURS/.test(out.banner || ''), out.banner);
});

scenario('rewards cannot be taken twice', () => {
  const out = run(`(() => {
    __clover.reward(); __clover.reward();
    return GAME.run.inventory.filter(it => it && it.clover).length;
  })()`);
  check('still one golden weapon', out === 1, out);
});

scenario('the journal keeps all six pages, once', () => {
  const out = run(`(() => {
    const ids = ['clover-rainbow', 'clover-ambush', 'clover-king', 'clover-blade', 'clover-charm', 'clover-pal'];
    return {
      entries: ids.filter(id => __journal.entries.some(e => e.id === id)).length,
      seen: ids.filter(id => __journal.has(id)).length,
      texts: ids.every(id => { const e = __journal.entries.filter(x => x.id === id)[0]; return e && e.title && e.text; })
    };
  })()`);
  check('six new pages exist', out.entries === 6, out.entries);
  check('each has a title and a sarcastic line', out.texts === true);
  check('all six are written down', out.seen === 6, out.seen);
});

scenario('the fight ends and the world comes back', () => {
  const out = run(`(() => {
    const idx = GAME.levelIndex;
    GAME.player.dead = false; GAME.mode = 'play';
    __step(220);
    return { active: __clover.active, mode: GAME.mode, stage: __clover.stage, level: GAME.levelIndex, same: GAME.levelIndex === idx, rainbow: !!GAME.level.rainbow };
  })()`);
  check('the arena closes', out.active === false && out.stage === 'none', out);
  check('the knight stands back in his level', out.mode === 'play' && out.same === true, out);
});

scenario('the event does not come back this run', () => {
  const out = run(`(() => {
    GAME.run.clover = 'taken';
    loadLevel(1, true);
    return { rainbow: !!GAME.level.rainbow, flag: GAME.run.clover };
  })()`);
  check('no second rainbow in the run', out.rainbow === false, out);
});

scenario('a save keeps the reward', () => {
  const out = run(`(() => {
    GAME.mode = 'paused';
    __save.save();
    const d = JSON.parse(localStorage.getItem('hv-save-v1'));
    return {
      done: d.run.cloverDone, charm: d.run.inventory.filter(it => it && it.clover).length,
      items: d.run.inventory.length
    };
  })()`);
  check('the save holds the completion', out.done === true);
  check('the save holds the blade', out.charm === 1, out.charm);
});

scenario('the thirteen main bosses are untouched', () => {
  const out = run(`(() => {
    const names = LEVELS.map(l => l.boss && l.boss.name);
    return { total: LEVEL_TOTAL, names, cloverAi: LEVELS.filter(l => l.boss && l.boss.ai === 'clover').length };
  })()`);
  check('there are still thirteen levels', out.total === 13, out.total);
  check('none of them is King Clover', out.cloverAi === 0);
  check('their names did not move', out.names.every(n => typeof n === 'string' && n.length > 2));
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL RAINBOW CHECKS PASSED');
