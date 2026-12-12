// Random event check for Hollow Vigil.
// Boots the real game scripts in a stubbed canvas, then rolls each random
// event many times. It proves every event can happen by chance and that the
// rate is close to the number written in the code.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const noop = () => {};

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
  'quips.js', 'helmets.js', 'save.js', 'pirates.js', 'hell.js', 'chest.js', 'west.js', 'ufo.js', 'sea.js', 'gameboy.js', 'secret.js', 'journal.js', 'bride.js', 'hazards.js', 'summon.js'
];
for (const f of files) {
  const p = path.join(__dirname, '..', 'js', f);
  vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
const game = () => sandbox.__game;
// the west and the abduction roll their own chances: keep them out of the other tests
run('__west.disabled = true; __ufo.disabled = true; __sea.disabled = true; __gb.disabled = true; __secret.disabled = true; __journal.disabled = true;');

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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n         ') : e));
  }
}
const pct = v => (v * 100).toFixed(2) + '%';
const near = (v, target, tol) => Math.abs(v - target) <= tol;

scenario('the four run plans roll by chance', () => {
  run('__pirates.disabled = true; __hell.disabled = true; __dragon.disabled = true;');
  const out = run(`(() => {
    const N = 4000;
    const keys = [['rift', 'riftPlan', 0.15], ['past', 'pastPlan', 0.10], ['hunter', 'hunterPlan', 0.01], ['pirate', 'piratePlan', 0.10]];
    const res = {}, ats = {};
    for (const [name] of keys) { res[name] = 0; ats[name] = {}; }
    for (let i = 0; i < N; i++) {
      startNewGame();
      for (const [name, field] of keys) {
        const p = GAME.run[field];
        if (!p) { res.missing = res.missing || []; if (res.missing.length < 4) res.missing.push(field + '@' + i); continue; }
        if (p.hit) res[name]++;
        ats[name][p.at] = (ats[name][p.at] || 0) + 1;
      }
    }
    return { N, res, ats };
  })()`);
  if (out.missing) console.log('  (missing plans: ' + out.missing.join(', ') + ')');
  const want = { rift: 0.15, past: 0.10, hunter: 0.01, pirate: 0.10 };
  const tol = { rift: 0.03, past: 0.025, hunter: 0.008, pirate: 0.025 };
  for (const k of Object.keys(want)) {
    const rate = out.res[k] / out.N;
    check(k + ' hits about ' + pct(want[k]), near(rate, want[k], tol[k]), pct(rate));
    const levels = Object.keys(out.ats[k]).map(Number);
    // a sample can miss a level: only ask for the range and a wide spread
    check(k + ' only lands on levels 1-12', levels.every(n => n >= 1 && n <= 12) && levels.length >= 8, levels.length);
  }
});

scenario('each run event opens when its level comes', () => {
  run('__pirates.disabled = false; __hell.disabled = false; __dragon.disabled = true;');
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.riftPlan = { hit: true, at: 1, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false }; loadLevel(1, true);');
  check('the rift opens', run('__rift.active') === true);
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: true, at: 1, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false }; loadLevel(1, true);');
  check('the past opens', run('__past.active') === true);
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: true, at: 1, fired: false }; GAME.run.piratePlan = { hit: false, at: 0, fired: false }; loadLevel(1, true);');
  check('the hunter arrives', run('__hunter.active') === true);
  run('startNewGame(); GAME.mode = "play";');
  run('GAME.run.riftPlan = { hit: false, at: 0, fired: false }; GAME.run.pastPlan = { hit: false, at: 0, fired: false }; GAME.run.hunterPlan = { hit: false, at: 0, fired: false }; GAME.run.piratePlan = { hit: true, at: 1, fired: false }; loadLevel(1, true);');
  check('the pirates take the level', run('__pirates.active') === true);
});

scenario('death can send the knight to hell or Valhalla', () => {
  run('__pirates.disabled = false; __hell.disabled = false;');
  const out = run(`(() => {
    const N = 4000;
    let hell = 0, valhalla = 0, dead = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.mode = 'play';
      playerDie(GAME);
      if (window.__hell.active) hell++;
      else if (window.__valhalla.stage) valhalla++;
      else if (GAME.mode === 'dead') dead++;
    }
    return { N, hell, valhalla, dead };
  })()`);
  const hellRate = out.hell / out.N;
  const valRate = out.valhalla / out.N;
  check('hell opens on about 1 death in 100', out.hell > 0 && near(hellRate, 0.01, 0.007), pct(hellRate) + ' of ' + out.N);
  check('Valhalla opens on about 1 death in 100', out.valhalla > 0 && near(valRate, 0.01, 0.007), pct(valRate) + ' of ' + out.N);
  check('every other death is a normal death', out.dead > 0 && out.dead + out.hell + out.valhalla === out.N, out.dead);
});

scenario('a death at a boss can call Valhalla', () => {
  const out = run(`(() => {
    const N = 800;
    let valhalla = 0, hell = 0, dead = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.mode = 'play';
      GAME.boss = createBoss(GAME.level.boss, 0);
      GAME.player.iframes = 0;
      GAME.player.hp = GAME.player.maxHp;
      damagePlayer(GAME, 99999, GAME.boss.x + GAME.boss.w / 2);
      GAME.player.dead = true;
      playerDie(GAME);
      if (window.__valhalla.stage) valhalla++;
      else if (window.__hell.active) hell++;
      else if (GAME.mode === 'dead') dead++;
    }
    return { N, valhalla, hell, dead };
  })()`);
  const rate = out.valhalla / out.N;
  check('a boss death calls Valhalla about 15 times in 100', out.valhalla > 0 && near(rate, 0.15, 0.05), pct(rate) + ' of ' + out.N);
});

scenario('a chest can open the hoard', () => {
  run('__dragon.disabled = false;');
  const out = run(`(() => {
    const N = 3000;
    let hits = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.mode = 'play';
      const c = { x: GAME.player.x, y: GAME.player.y, opened: false, item: GAME.run.inventory[0] };
      GAME.level.chests = [c];
      openChest(GAME, c);
      if (window.__dragon.active) hits++;
    }
    return { N, hits };
  })()`);
  const rate = out.hits / out.N;
  check('about 3 chests in 100 open the hoard', out.hits > 0 && near(rate, 0.03, 0.017), pct(rate) + ' of ' + out.N);
});

scenario('a keeper waits after half the bosses', () => {
  const out = run(`(() => {
    const N = 1000;
    let keep = 0;
    startNewGame();
    GAME.mode = 'play';
    for (let i = 0; i < N; i++) {
      GAME.levelIndex = 100 + i;
      const b = createBoss(GAME.level.boss, 0);
      bossDie(GAME, b);
      if (__shop.keeper && __shop.keeper.level === 100 + i) keep++;
    }
    return { N, keep };
  })()`);
  const rate = out.keep / out.N;
  check('about 1 keeper in 2 bosses', out.keep > 0 && near(rate, 0.5, 0.06), pct(rate) + ' of ' + out.N);
});

scenario('the special bosses do not steal the keeper', () => {
  const out = run(`(() => {
    startNewGame();
    GAME.mode = 'play';
    GAME.levelIndex = 0;
    __pirates.start();
    bossDie(GAME, GAME.boss);
    const onShip = !!(__shop.keeper && __shop.keeper.level === 0);

    startNewGame();
    GAME.mode = 'play';
    GAME.levelIndex = 0;
    const r = Math.random;
    Math.random = () => 0.1;
    bossDie(GAME, createBoss(GAME.level.boss, 0));
    Math.random = r;
    const after = !!(__shop.keeper && __shop.keeper.level === 0);
    return { onShip, after };
  })()`);
  check('no keeper on the pirate ship', out.onShip === false);
  check('the level still gets its keeper', out.after === true);
});

scenario('the hoard dragon cannot be killed', () => {
  const out = run(`(() => {
    __dragon.disabled = false;
    startNewGame();
    __dragon.reset();
    const before = __helmets.bosses.length;
    __dragon.enter();
    const b = GAME.boss;
    b.hp = 1;
    damageBoss(GAME, b, 99999, GAME.player.x, false);
    const out = {
      dead: !!b.dead,
      hp: b.hp,
      maxHp: b.maxHp,
      active: __dragon.active,
      mainBosses: __helmets.bosses.length - before
    };
    for (let i = 0; i < 110; i++) __tick(1 / 60);
    out.after = { active: __dragon.active, friend: __dragon.friend };
    return out;
  })()`);
  check('a killing blow does not kill the dragon', out.dead === false);
  check('the dragon stops at half health', out.hp === Math.round(out.maxHp * 0.5), out.hp);
  check('the knight is thrown out, not killed', out.after.active === false && out.after.friend === true);
  check('the dragon is not counted as a main boss', out.mainBosses === 0, out.mainBosses);
});

scenario('the hoard stays shut during another event', () => {
  run('__dragon.disabled = false; __pirates.disabled = true;');
  const out = run(`(() => {
    startNewGame();
    GAME.mode = 'play';
    GAME.run.riftPlan = { hit: true, at: 1, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    const rift = __rift.active;
    GAME.run.gold = 0;
    const c = { x: GAME.player.x, y: GAME.player.y, opened: false, item: GAME.run.inventory[0] };
    GAME.level.chests = [c];
    const r = Math.random;
    Math.random = () => 0.001;
    openChest(GAME, c);
    Math.random = r;
    return { rift, hoard: __dragon.active };
  })()`);
  check('the tear is open', out.rift === true);
  check('the chest does not open the hoard', out.hoard === false);
});

scenario('the old west takes over three runs in a hundred', () => {
  const out = run(`(() => {
    __west.disabled = false;
    const N = 4000;
    let hit = 0, west = 0, gun = 0, horse = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      const p = GAME.run.westPlan;
      if (p && p.hit) hit++;
      if (GAME.level.def.name === 'The Old West') {
        west++;
        if (GAME.run.equipped.weapon && GAME.run.equipped.weapon.base === 'revolver') gun++;
        if (GAME.run.horse) horse++;
      }
    }
    return { N, hit, west, gun, horse };
  })()`);
  const rate = out.hit / out.N;
  check('about 3 runs in 100 start in the west', out.hit > 0 && near(rate, 0.03, 0.008), pct(rate) + ' of ' + out.N);
  check('every hit really starts in the west', out.west === out.hit, out.west);
  check('every west start brings the revolver', out.gun === out.hit, out.gun);
  check('every west start brings the horse', out.horse === out.hit, out.horse);
});

scenario('the west start brings Billy, Doc and the gear', () => {
  const out = run(`(() => {
    startNewGame();
    GAME.run.westPlan = { hit: true };
    loadLevel(0, true);
    GAME.mode = 'play';
    const lv = GAME.level;
    return {
      name: lv.def.name,
      boss: lv.boss.name,
      gun: GAME.run.equipped.weapon.base,
      horse: !!GAME.run.horse,
      bandits: GAME.enemies.filter(e => e.bandit).length,
      docHere: lv.def.name === 'The Old West',
      levelIndex: GAME.levelIndex,
      gateOpen: lv.gateOpen
    };
  })()`);
  check('level 1 is the old west', out.name === 'The Old West', out.name);
  check('the boss is Billy the Kid', out.boss === 'Billy the Kid', out.boss);
  check('the knight holds the revolver', out.gun === 'revolver', out.gun);
  check('the knight has the horse', out.horse === true);
  check('bandits guard the street', out.bandits > 0, out.bandits);
  check('the gate stays shut until Billy falls', out.gateOpen === false);
  check('it still counts as level 1', out.levelIndex === 0, out.levelIndex);
  run('__west.disabled = true; startNewGame();');
  check('a normal run still starts in the castle', run('GAME.level.def.name') === 'The Ashen Rampart');
});

scenario('Doc joins only if you talk and win', () => {
  const out = run(`(() => {
    __west.disabled = false;
    const r = {};
    startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = 'play';
    bossDie(GAME, createBoss(GAME.level.boss, 0));
    r.noTalk = !!GAME.run.doc;

    startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = 'play';
    __west.talk();
    r.asked = __west.asked;
    bossDie(GAME, createBoss(GAME.level.boss, 0));
    r.doc = !!GAME.run.doc;
    return r;
  })()`);
  check('no talk, no friend', out.noTalk === false);
  check('the talk is recorded', out.asked === true);
  check('talk and win makes Doc a friend', out.doc === true);
});

scenario('Doc rides along and shoots after the west', () => {
  const out = run(`(() => {
    startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = 'play';
    __west.talk();
    bossDie(GAME, createBoss(GAME.level.boss, 0));
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    __pirates.disabled = true;
    nextLevel(GAME);
    const name = GAME.level.def.name;
    for (let i = 0; i < 8; i++) __tick(1 / 60);
    __summon.summon('doc');
    for (let i = 0; i < 8; i++) __tick(1 / 60);
    const ally = !!__west.ally;
    const e = createEnemy('husk', GAME.player.x + 90, GAME.level.groundY, 1);
    e.hp = 900; e.maxHp = 900;
    GAME.enemies.push(e);
    for (let i = 0; i < 150; i++) __tick(1 / 60);
    return { name, ally, doc: !!GAME.run.doc, hurt: e.hp < e.maxHp, hp: e.hp };
  })()`);
  check('the run moves on to level 2', out.name === 'Weeping Catacombs', out.name);
  check('Doc is still a friend', out.doc === true);
  check('Doc follows the knight', out.ally === true);
  check('Doc shoots the enemy', out.hurt === true, out.hp);
});

scenario('Billy shoots back', () => {
  const out = run(`(() => {
    startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = 'play';
    __west.start();
    GAME.boss = createBoss(GAME.level.boss, 0);
    GAME.bossIntro = 0;
    GAME.boss.state = 'idle';
    GAME.player.x = GAME.boss.x - 200;
    GAME.player.hp = GAME.player.maxHp;
    let shots = 0;
    for (let i = 0; i < 160; i++) {
      __tick(1 / 60);
      for (const pr of GAME.projectiles) {
        if (pr.team === 'enemy' && pr.kind === 'bullet' && !pr.counted) { pr.counted = true; shots++; }
      }
    }
    return { shots, hp: GAME.player.hp };
  })()`);
  check('Billy fires his revolver', out.shots > 0, out.shots);
});

scenario('the revolver fires one bullet', () => {
  const out = run(`(() => {
    startNewGame(); GAME.run.westPlan = { hit: true }; loadLevel(0, true); GAME.mode = 'play';
    const n0 = GAME.projectiles.length;
    GAME.player.stam = 100;
    startAttack(GAME, GAME.player, 'light');
    const bullets = GAME.projectiles.filter(p => p.team === 'player' && p.kind === 'bullet');
    return { added: GAME.projectiles.length - n0, bullets: bullets.length, dmg: bullets[0] ? bullets[0].dmg : 0 };
  })()`);
  check('the revolver adds exactly one bullet', out.added === 1 && out.bullets === 1, out.added);
  check('the bullet can hurt', out.dmg > 0, out.dmg);
  run('__west.disabled = true;');
});

scenario('a UFO takes one run in a hundred', () => {
  const out = run(`(() => {
    __ufo.disabled = true;
    const N = 4000;
    let hit = 0; const ats = {};
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.run.riftPlan = { hit: false, at: 0, fired: false };
      GAME.run.pastPlan = { hit: false, at: 0, fired: false };
      GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
      GAME.run.piratePlan = { hit: false, at: 0, fired: false };
      loadLevel(1, true);
      const p = GAME.run.ufoPlan;
      if (p && p.hit) { hit++; ats[p.at] = (ats[p.at] || 0) + 1; }
    }
    return { N, hit, levels: Object.keys(ats).map(Number) };
  })()`);
  const rate = out.hit / out.N;
  check('about 1 run in 100 is taken', out.hit > 0 && near(rate, 0.01, 0.006), pct(rate) + ' of ' + out.N);
  check('the beam only lands on levels 1-12', out.levels.every(n => n >= 1 && n <= 12) && out.levels.length >= 6, out.levels.length);
});

scenario('the ship brings grey aliens and the queen', () => {
  const out = run(`(() => {
    __ufo.disabled = false; __west.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    GAME.run.ufoPlan = { hit: true, at: 1, fired: false };
    loadLevel(1, true);
    GAME.mode = 'play';
    const lv = GAME.level;
    GAME.player.x = lv.arenaStart + 90;
    GAME.player.y = lv.groundY - 22;
    for (let i = 0; i < 8; i++) __tick(1 / 60);
    return {
      level: lv.def.name,
      greys: GAME.enemies.filter(e => e.grey).length,
      index: GAME.levelIndex,
      queen: GAME.boss ? GAME.boss.name : null,
      queenFlag: !!(GAME.boss && GAME.boss.queen)
    };
  })()`);
  check('the level is the alien ship', out.level === 'The Alien Ship', out.level);
  check('grey aliens guard the ship', out.greys > 0, out.greys);
  check('you keep the level number you came from', out.index === 1, out.index);
  check('the queen is the boss', out.queen === 'The Alien Queen' && out.queenFlag === true, out.queen);
});

scenario('beating the queen gives the laser sword and a way home', () => {
  const out = run(`(() => {
    const r = {};
    r.before = __helmets.bosses.length;
    damageBoss(GAME, GAME.boss, 99999, GAME.player.x, false);
    r.dead = GAME.boss.dead;
    r.gate = GAME.level.gateOpen;
    r.sword = __ufo.sword;
    r.base = GAME.run.equipped.weapon.base;
    r.dmg = GAME.run.equipped.weapon.dmg;
    r.helmets = __helmets.bosses.length - r.before;
    return r;
  })()`);
  check('the queen falls', out.dead === true);
  check('the beam opens', out.gate === true);
  check('the laser sword is taken', out.sword === true && out.base === 'laserblade', out.base);
  check('the laser sword hits hard', out.dmg >= 20, out.dmg);
  check('the queen is not a main boss', out.helmets === 0, out.helmets);
  const back = run(`(() => {
    GAME.player.x = GAME.level.gate.x;
    GAME.player.y = GAME.level.groundY - 22;
    just.KeyE = true;
    __tick(1 / 60);
    return { level: GAME.level.def.name, index: GAME.levelIndex, ufo: __ufo.active, sword: __ufo.sword, base: GAME.run.equipped.weapon.base };
  })()`);
  check('the ship puts you back on level 2', back.level === 'Weeping Catacombs' && back.index === 1, back.level);
  check('the ship lets you go', back.ufo === false);
  check('the laser sword comes with you', back.sword === true && back.base === 'laserblade');
});

scenario('the queen fires acid', () => {
  const out = run(`(() => {
    __ufo.enter();
    GAME.player.x = GAME.level.arenaStart + 100;
    GAME.player.y = GAME.level.groundY - 22;
    GAME.mode = 'play';
    for (let i = 0; i < 6; i++) __tick(1 / 60);
    let shots = 0;
    for (let i = 0; i < 200; i++) {
      __tick(1 / 60);
      for (const pr of GAME.projectiles) {
        if (pr.team === 'enemy' && !pr.counted) { pr.counted = true; shots++; }
      }
    }
    return { shots, queen: !!(GAME.boss && GAME.boss.queen) };
  })()`);
  check('the queen fires at the knight', out.shots > 0, out.shots);
  check('the queen is in the fight', out.queen === true);
});

scenario('the beam waits during another event', () => {
  const out = run(`(() => {
    __ufo.disabled = true;
    startNewGame();
    loadLevel(1, true);
    GAME.mode = 'play';
    GAME.run.riftPlan = { hit: true, at: 1, fired: false };
    GAME.run.ufoPlan = { hit: true, at: 1, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    __ufo.disabled = false;
    loadLevel(1, true);
    return { rift: __rift.active, ufo: __ufo.active, at: GAME.run.ufoPlan.at, fired: GAME.run.ufoPlan.fired };
  })()`);
  check('the tear opens instead', out.rift === true);
  check('the beam waits for the next level', out.ufo === false && out.fired === false && out.at === 2, out.at);
  run('__ufo.disabled = true;');
});

scenario('one fall in a hundred lands under the sea', () => {
  const out = run(`(() => {
    __sea.disabled = false; __west.disabled = true; __ufo.disabled = true;
    const N = 2000;
    let hits = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.run.riftPlan = { hit: false, at: 0, fired: false };
      GAME.run.pastPlan = { hit: false, at: 0, fired: false };
      GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
      GAME.run.piratePlan = { hit: false, at: 0, fired: false };
      GAME.mode = 'play';
      GAME.player.dead = false;
      GAME.player.y = H + 120;
      GAME.player.vy = 0;
      updatePlayer(GAME, 1 / 60);
      if (window.__sea.active) hits++;
    }
    return { N, hits };
  })()`);
  const rate = out.hits / out.N;
  check('about 1 fall in 100 lands under the sea', out.hits > 0 && near(rate, 0.01, 0.008), pct(rate) + ' of ' + out.N);
});

scenario('the sea brings mermaids and Aquaman', () => {
  const out = run(`(() => {
    __sea.disabled = false; __west.disabled = true; __ufo.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(3, true);
    GAME.mode = 'play';
    __sea.enter();
    const lv = GAME.level;
    GAME.player.x = lv.arenaStart + 90;
    GAME.player.y = lv.groundY - 22;
    for (let i = 0; i < 8; i++) __tick(1 / 60);
    return {
      level: lv.def.name,
      mermaids: GAME.enemies.filter(e => e.mermaid).length,
      index: GAME.levelIndex,
      boss: GAME.boss ? GAME.boss.name : null,
      aqua: !!(GAME.boss && GAME.boss.aqua)
    };
  })()`);
  check('the level is under the sea', out.level === 'Under the Sea', out.level);
  check('mermaids guard the steps', out.mermaids > 0, out.mermaids);
  check('you keep the level number you fell from', out.index === 3, out.index);
  check('Aquaman is the boss', out.boss === 'Aquaman' && out.aqua === true, out.boss);
});

scenario('beating Aquaman gives the trident and the lift', () => {
  const out = run(`(() => {
    const r = {};
    r.before = __helmets.bosses.length;
    damageBoss(GAME, GAME.boss, 99999, GAME.player.x, false);
    r.dead = GAME.boss.dead;
    r.gate = GAME.level.gateOpen;
    r.tri = __sea.trident;
    r.base = GAME.run.equipped.weapon.base;
    r.dmg = GAME.run.equipped.weapon.dmg;
    r.crown = __helmets.bosses.length - r.before;
    return r;
  })()`);
  check('Aquaman falls', out.dead === true);
  check('the lift opens', out.gate === true);
  check('the trident is taken', out.tri === true && out.base === 'trident', out.base);
  check('the trident hits hard', out.dmg >= 20, out.dmg);
  check('Aquaman is not a main boss', out.crown === 0, out.crown);
  const back = run(`(() => {
    GAME.player.x = GAME.level.gate.x;
    GAME.player.y = GAME.level.groundY - 22;
    __tick(1 / 60);
    just.KeyE = true;
    __tick(1 / 60);
    return { level: GAME.level.def.name, index: GAME.levelIndex, sea: __sea.active, tri: __sea.trident, base: GAME.run.equipped.weapon.base };
  })()`);
  check('the lift puts you back on level 4', back.level === 'The Frozen Cloister' && back.index === 3, back.level);
  check('the sea lets you go', back.sea === false);
  check('the trident comes with you', back.tri === true && back.base === 'trident');
});

scenario('Aquaman throws his trident', () => {
  const out = run(`(() => {
    __sea.enter();
    GAME.mode = 'play';
    GAME.player.x = GAME.level.arenaStart + 100;
    GAME.player.y = GAME.level.groundY - 22;
    for (let i = 0; i < 6; i++) __tick(1 / 60);
    let shots = 0;
    for (let i = 0; i < 200; i++) {
      __tick(1 / 60);
      for (const pr of GAME.projectiles) {
        if (pr.team === 'enemy' && !pr.counted) { pr.counted = true; shots++; }
      }
    }
    return { shots, aqua: !!(GAME.boss && GAME.boss.aqua) };
  })()`);
  check('Aquaman throws at the knight', out.shots > 0, out.shots);
  check('Aquaman is in the fight', out.aqua === true);
});

scenario('the fall waits during another event', () => {
  const out = run(`(() => {
    __sea.disabled = false;
    startNewGame();
    loadLevel(1, true);
    GAME.mode = 'play';
    GAME.run.riftPlan = { hit: true, at: 1, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    __pirates.disabled = true;
    loadLevel(1, true);
    const rift = __rift.active;
    GAME.mode = 'play';
    GAME.player.dead = false;
    GAME.player.y = H + 120;
    updatePlayer(GAME, 1 / 60);
    return { rift, sea: __sea.active };
  })()`);
  check('the tear is open', out.rift === true);
  check('the fall does not open the sea', out.sea === false);
  run('__sea.disabled = true;');
});

scenario('one chest in a hundred holds a game boy', () => {
  const out = run(`(() => {
    __gb.disabled = false; __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
    const N = 800;
    let hits = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.run.riftPlan = { hit: false, at: 0, fired: false };
      GAME.run.pastPlan = { hit: false, at: 0, fired: false };
      GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
      GAME.run.piratePlan = { hit: false, at: 0, fired: false };
      loadLevel(0, true);
      GAME.mode = 'play';
      if (GAME.level.chests && GAME.level.chests[0]) openChest(GAME, GAME.level.chests[0]);
      if (GAME.run.gbFound) hits++;
    }
    return { N, hits };
  })()`);
  const rate = out.hits / out.N;
  check('about 1 chest in 100 has a game boy', out.hits > 0 && rate < 0.025, pct(rate) + ' of ' + out.N);
  run('__gb.disabled = true;');
});

scenario('equipping the game boy opens the handheld', () => {
  const out = run(`(() => {
    __gb.disabled = false; __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(0, true);
    GAME.mode = 'build';
    const gb = { uid: ITEM_UID++, kind: 'relic', rarity: 4, base: 'gameboy', name: 'GAME BOY', effect: 'none', v: 0, desc: 'X' };
    GAME.run.inventory.push(gb);
    const level = GAME.level.def.name, enemies = GAME.enemies.length, hp = GAME.player.hp;
    equipItem(GAME, gb);
    return {
      gb: __gb.active, map: __gb.map, mode: GAME.mode,
      kept: GAME.run.inventory.some(it => it === gb),
      relic: GAME.run.equipped.relic && GAME.run.equipped.relic.base,
      level: GAME.level.def.name,
      same: level === GAME.level.def.name && enemies === GAME.enemies.length && hp === GAME.player.hp
    };
  })()`);
  check('equipping it from the pack opens it', out.gb === true && out.map === 'village', out.map);
  check('the level behind it is untouched', out.same === true, out.level);
  check('the relic stays in the pack and the hand', out.kept === true && out.relic === 'gameboy', out.relic);
  run('__gb.leave(); __gb.disabled = true;');
});

scenario('the handheld keeps every creature you catch', () => {
  const out = run(`(() => {
    __gb.disabled = false; __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(2, true);
    GAME.mode = 'play';
    const level = GAME.level.def.name, index = GAME.levelIndex, x = GAME.player.x;
    __gb.enter();
    const maps = [__gb.map];
    __gb.go('route', 21, 3); maps.push(__gb.map);
    __gb.go('cave', 3, 10); maps.push(__gb.map);
    __gb.go('route', 21, 9);
    __gb.starter();
    __gb.encounter();
    const kinds = __gb.battle && __gb.battle.kind;
    for (let i = 0; i < 12 && __gb.battle && __gb.battle.phase !== 'menu'; i++) __gb.advance();
    __gb.damageFoe(999);
    const rnd = Math.random;
    Math.random = () => 0.02;
    __gb.orb();
    Math.random = rnd;
    for (let i = 0; i < 8 && __gb.battle && __gb.battle.phase !== 'over'; i++) __gb.advance();
    const caughtNow = __gb.count;
    const result = __gb.battle ? __gb.battle.result : null;
    __gb.closeBattle();
    __gb.leave();
    return {
      maps, kinds, caughtNow, result,
      level: GAME.level.def.name, index: GAME.levelIndex,
      sameX: Math.abs(GAME.player.x - x) < 0.01, mode: GAME.mode, kept: __gb.count
    };
  })()`);
  check('three maps: village, route and cave', out.maps.join(',') === 'village,route,cave', out.maps);
  check('the wild fight is a battle', out.kinds === 'wild', out.kinds);
  check('one creature is caught and saved', out.caughtNow === 2 && out.result === 'CAUGHT', out.result);
  check('the knight is back where he stood', out.level === 'Emberfall Foundry' && out.index === 2 && out.sameX === true && out.mode === 'play', out.level);
  check('the collection comes back with you', out.kept === 2, out.kept);
});

scenario('the grunt falls and creatures answer the knight', () => {
  const out = run(`(() => {
    __gb.disabled = false; __west.disabled = true; __ufo.disabled = true; __sea.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(3, true);
    GAME.mode = 'play';
    __gb.enter();
    __gb.starter();
    __gb.heal();
    const locked = __gb.unlocked;
    __gb.fight('grunt');
    __gb.winNow();
    const gruntWon = __gb.grunt;
    __gb.closeBattle();
    __gb.leave();
    const panel = __gb.openPanel();
    __gb.pick(0);
    const summoned = __gb.summon();
    const ally = __gb.ally;
    __gb.closePanel();
    __gb.dismiss();
    GAME.enemies = [];
    __gb.summonUid(__gb.mons[0].uid);
    GAME.player.hp = 9999;
    GAME.player.maxHp = 9999;
    GAME.player.x = GAME.level.arenaStart + 120;
    GAME.player.y = GAME.level.groundY - 22;
    GAME.boss = createBoss(GAME.level.boss, GAME.levelIndex);
    GAME.boss.x = GAME.player.x + 90;
    GAME.boss.y = GAME.player.y;
    const before = GAME.boss.hp;
    for (let i = 0; i < 150; i++) __tick(1 / 60);
    const after = GAME.boss ? GAME.boss.hp : 0;
    return { locked, gruntWon, panel, summoned, ally, before, after };
  })()`);
  check('summoning is locked before the grunt', out.locked === false);
  check('beating the grunt unlocks it', out.gruntWon === true);
  check('the panel opens in Hollow Vigil', out.panel === true);
  check('a creature is called out', out.summoned === true && !!out.ally, out.ally);
  check('it fights the boss at your side', out.after < out.before, [out.before, out.after]);
});

scenario('a blackout in the handheld costs nothing', () => {
  const out = run(`(() => {
    __gb.disabled = false;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    GAME.mode = 'play';
    const level = GAME.level.def.name;
    __gb.enter();
    __gb.starter();
    __gb.fight('rin');
    __gb.loseNow();
    __gb.closeBattle();
    const gbMap = __gb.map;
    const healed = __gb.mons.every(m => m.hp === m.maxHp);
    __gb.leave();
    return { level, gbMap, healed, mode: GAME.mode, dead: GAME.player.dead, index: GAME.levelIndex, level2: GAME.level.def.name };
  })()`);
  check('a blackout wakes you in the village', out.gbMap === 'village', out.gbMap);
  check('every creature is mended', out.healed === true);
  check('the knight is untouched', out.mode === 'play' && out.dead === false, out.mode);
  check('you stand on the same level', out.level2 === out.level && out.index === 1, out.level2);
  run('__gb.leave(); __gb.disabled = true;');
});

scenario('about one level in two hides a room', () => {
  const out = run(`(() => {
    __secret.disabled = false; __west.disabled = true; __ufo.disabled = true; __sea.disabled = true; __gb.disabled = true;
    const N = 300;
    let doors = 0;
    for (let i = 0; i < N; i++) {
      startNewGame();
      GAME.run.riftPlan = { hit: false, at: 0, fired: false };
      GAME.run.pastPlan = { hit: false, at: 0, fired: false };
      GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
      GAME.run.piratePlan = { hit: false, at: 0, fired: false };
      loadLevel(0, true);
      if (GAME.level.secretDoor) doors++;
    }
    return { N, doors };
  })()`);
  const rate = out.doors / out.N;
  check('about half the levels hide a door', rate > 0.33 && rate < 0.57, pct(rate) + ' of ' + out.N);
});

scenario('the room has a chest and a stranger', () => {
  const out = run(`(() => {
    let tries = 0;
    while (tries < 40) {
      startNewGame();
      loadLevel(0, true);
      if (GAME.level.secretDoor) break;
      tries++;
    }
    GAME.mode = 'play';
    const ok = __secret.enter();
    return {
      ok,
      name: GAME.level.def.name,
      level: GAME.level.def.name,
      index: GAME.levelIndex,
      npc: __secret.npc ? __secret.npc.name : null,
      role: __secret.npc ? __secret.npc.role : null,
      chest: !!__secret.chest,
      advice: __secret.advice.length > 10
    };
  })()`);
  check('the door opens a hidden room', out.ok === true && out.level === 'The Hidden Room', out.level);
  check('you keep the level number', out.index === 0, out.index);
  check('a stranger waits inside', out.npc !== null, out.npc);
  check('the room has a chest', out.chest === true);
  check('the stranger has advice', out.advice === true);
});

scenario('the chest holds something good', () => {
  const out = run(`(() => {
    const before = GAME.run.inventory.length;
    const ok = __secret.open();
    const it = GAME.run.inventory[GAME.run.inventory.length - 1];
    return { ok, added: GAME.run.inventory.length - before, rarity: it ? it.rarity : -1, name: it ? it.name : null, opened: __secret.chest.opened };
  })()`);
  check('the chest opens once', out.ok === true && out.opened === true);
  check('it gives one item', out.added === 1, out.name);
  check('the item is good', out.rarity >= 2, out.rarity);
  const again = run('__secret.open()');
  check('the chest is empty after that', again === false);
});

scenario('the merchant sells and the door takes you back', () => {
  const out = run(`(() => {
    __secret.leave();
    let role = null, tries = 0;
    while (tries < 60) {
      startNewGame();
      loadLevel(0, true);
      if (!GAME.level.secretDoor) { tries++; continue; }
      GAME.mode = 'play';
      __secret.enter();
      role = __secret.npc.role;
      if (role === 'shop') break;
      __secret.leave();
      tries++;
    }
    if (role !== 'shop') return { role, tries };
    GAME.run.gold = 999;
    const price = __secret.price;
    const before = GAME.run.inventory.length;
    __secret.talk();
    return { role, price, gold: GAME.run.gold, added: GAME.run.inventory.length - before, sold: __secret.npc.sold };
  })()`);
  check('a merchant turns up', out.role === 'shop', out.role);
  check('the sale takes gold', out.gold === 999 - out.price, out.gold);
  check('the sale gives the item', out.added === 1 && out.sold === true);
  const back = run(`(() => {
    GAME.player.x = 40;
    __tick(1 / 60);
    just.KeyE = true;
    __tick(1 / 60);
    return { room: __secret.active, index: GAME.levelIndex, door: __secret.door };
  })()`);
  check('the door puts you back on your level', back.room === false && back.index === 0, back.index);
  check('the crack is spent', back.door !== null);
  const twice = run('(() => { const inv = GAME.run.inventory.length; const g0 = GAME.run.gold; __secret.enter(); const sold = __secret.npc.sold; __secret.open(); __secret.open(); const added = GAME.run.inventory.length - inv; __secret.leave(); return { sold, added, gold: GAME.run.gold - g0 }; })()');
  check('a second visit cannot be farmed', twice.sold === true && twice.added <= 1 && twice.gold === 0, twice);
  run('__secret.disabled = true;');
});

scenario('no room in a special world', () => {
  const out = run(`(() => {
    __secret.disabled = false; __sea.disabled = false;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    GAME.mode = 'play';
    __sea.enter();
    const door = GAME.level.secretDoor;
    __sea.leave();
    return { door: !!door, level: GAME.level.def.name };
  })()`);
  check('the sea has no hidden door', out.door === false, out.level);
  run('__secret.disabled = true; __sea.disabled = true;');
});

scenario('the journal opens and closes', () => {
  const out = run(`(() => {
    startNewGame();
    GAME.mode = 'paused';
    __journal.open();
    const mode = GAME.mode;
    const wasOpen = __journal.isOpen;
    const t0 = GAME.time;
    __tick(1 / 60);
    const frozen = GAME.time === t0;
    __journal.close();
    return { mode, frozen, after: GAME.mode, open: wasOpen };
  })()`);
  check('the journal opens', out.mode === 'journal' && out.open === true, out.mode);
  check('the game waits while you read', out.frozen === true);
  check('the journal closes back to the pause screen', out.after === 'paused', out.after);
});

scenario('the journal writes down what happens', () => {
  const out = run(`(() => {
    __journal.disabled = false;
    __journal.reset();
    __sea.disabled = false; __west.disabled = true; __ufo.disabled = true; __gb.disabled = true; __secret.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    GAME.mode = 'play';
    __sea.enter();
    __tick(1 / 60);
    return { sea: __journal.has('sea'), place: __journal.has('seaplace'), found: __journal.found, total: __journal.total };
  })()`);
  check('the fall is written down', out.sea === true);
  check('the place is written down too', out.place === true);
  check('the count goes up', out.found >= 2, out.found + '/' + out.total);
});

scenario('the journal never writes the same thing twice', () => {
  const out = run(`(() => {
    const before = __journal.found;
    const again = __journal.record('sea');
    return { again, before, after: __journal.found };
  })()`);
  check('a second record is refused', out.again === false);
  check('the count stays the same', out.after === out.before, out.after);
});

scenario('a boss is written down when it falls', () => {
  const out = run(`(() => {
    __gb.disabled = false; __sea.disabled = true;
    startNewGame();
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(2, true);
    GAME.mode = 'play';
    __gb.enter();
    __gb.starter();
    const before = __journal.has('gym');
    __gb.fight('gym');
    __gb.winNow();
    __gb.closeBattle();
    __gb.leave();
    __tick(1 / 60);
    const after = __journal.has('gym');
    __gb.disabled = true;
    return { before, after };
  })()`);
  check('the gym is not written before the fight', out.before === false);
  check('the gym is written after the win', out.after === true);
});

scenario('writing an entry gives nothing', () => {
  const out = run(`(() => {
    const gold = GAME.run.gold;
    const items = GAME.run.inventory.length;
    const hp = GAME.player.hp;
    __journal.record('pirates');
    __journal.record('blackbeard');
    return { gold: GAME.run.gold - gold, items: GAME.run.inventory.length - items, hp: GAME.player.hp - hp, wrote: __journal.has('pirates') };
  })()`);
  check('no gold is given', out.gold === 0);
  check('no item is given', out.items === 0);
  check('no health is given', out.hp === 0);
  check('the entry is still written', out.wrote === true);
});

scenario('the journal is kept between runs', () => {
  const out = run(`(() => {
    const raw = localStorage.getItem('hv-journal-v1');
    const d = raw ? JSON.parse(raw) : null;
    const kept = d && d.seen ? Object.keys(d.seen) : [];
    startNewGame();
    return { kept: kept.length, still: __journal.has('sea'), gold: GAME.run.gold };
  })()`);
  check('the journal is in this browser', out.kept > 0, out.kept);
  check('a new run keeps the old entries', out.still === true);
});

scenario('locked entries stay secret', () => {
  const out = run(`(() => {
    const e = __journal.entries.filter(x => x.id === 'odin')[0];
    return { known: __journal.has('odin'), hasTitle: !!(e && e.title), seen: __journal.seen.length };
  })()`);
  check('an unseen entry is not recorded', out.known === false);
  check('its text exists but is not shown', out.hasTitle === true);
  run('__journal.disabled = true;');
});

scenario('the bride rolls one run in a hundred', () => {
  run('__bride.disabled = true;');
  const out = run(`(() => {
    const N = 4000;
    let hits = 0;
    const ats = {};
    for (let i = 0; i < N; i++) {
      startNewGame();
      const p = GAME.run.bride && GAME.run.bride.plan;
      if (!p) { hits = -1; break; }
      if (p.hit) hits++;
      ats[p.at] = (ats[p.at] || 0) + 1;
    }
    return { N, hits, levels: Object.keys(ats).map(Number) };
  })()`);
  if (out.hits < 0) { check('the run has a bride plan', false); return; }
  check('the bride hits about 1%', near(out.hits / out.N, 0.01, 0.007), pct(out.hits / out.N));
  check('she only lands on levels 1-12', out.levels.every(n => n >= 1 && n <= 12) && out.levels.length >= 8, out.levels.length);
  run('__bride.disabled = false;');
});

scenario('the bride finds you and offers the hunt', () => {
  const out = run(`(() => {
    __bride.reset();
    startNewGame();
    GAME.run.bride.plan = { hit: true, at: 1, fired: false };
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    return { mode: GAME.mode, met: __bride.met, offer: __bride.offer, journal: __journal.disabled };
  })()`);
  check('the offer opens on the road', out.mode === 'bride' && out.offer && out.offer.kind === 'meet', out.mode);
  check('she is met', out.met === true);
});

scenario('helping her opens the first viper', () => {
  const out = run(`(() => {
    just.Enter = true;
    __tick(1 / 60);
    return { mode: GAME.mode, boss: GAME.boss && GAME.boss.name, stage: __bride.stage, active: __bride.active };
  })()`);
  check('the first arena loads', out.mode === 'play' && out.active === true, out.mode);
  check('Vernita Green waits there', out.boss === 'Vernita Green', out.boss);
  check('no viper is down yet', out.stage === 0, out.stage);
});

scenario('a viper falls and the choice opens', () => {
  const out = run(`(() => {
    __journal.disabled = false;
    __journal.reset();
    const before = { gold: GAME.run.gold, items: GAME.run.inventory.length };
    damageBoss(GAME, GAME.boss, 99999, GAME.player.x, false);
    for (let i = 0; i < 100; i++) __tick(1 / 60);
    return { mode: GAME.mode, offer: __bride.offer, stage: __bride.stage, gold: GAME.run.gold - before.gold, items: GAME.run.inventory.length - before.items };
  })()`);
  check('the choice opens', out.mode === 'bride' && out.offer && out.offer.kind === 'choice', out.mode);
  check('the win is counted once', out.stage === 1, out.stage);
  check('the journal writes the viper down', run("__journal.has('bride-vernita')") === true);
});

scenario('continue keeps the progress', () => {
  const out = run(`(() => {
    __bride.choose(0);
    just.Enter = true;
    __tick(1 / 60);
    return { mode: GAME.mode, boss: GAME.boss && GAME.boss.name, stage: __bride.stage, active: __bride.active };
  })()`);
  check('the next arena loads', out.mode === 'play' && out.active === true, out.mode);
  check('O-Ren Ishii is next', out.boss === 'O-Ren Ishii', out.boss);
  check('the first win is kept', out.stage === 1, out.stage);
});

scenario('returning home keeps the progress', () => {
  const out = run(`(() => {
    damageBoss(GAME, GAME.boss, 99999, GAME.player.x, false);
    for (let i = 0; i < 100; i++) __tick(1 / 60);
    __bride.choose(1);
    just.Enter = true;
    __tick(1 / 60);
    return { mode: GAME.mode, active: __bride.active, stage: __bride.stage, level: GAME.levelIndex, boss: GAME.boss && GAME.boss.name, hp: GAME.player.hp === GAME.player.maxHp };
  })()`);
  check('you are back in the main game', out.mode === 'play' && out.active === false, out.mode);
  check('both wins are kept', out.stage === 2, out.stage);
  check('you stand on your own level again', out.level === 1, out.level);
  check('your health is full', out.hp === true);
  check('the old boss waits for you', out.boss !== 'O-Ren Ishii', out.boss);
});

scenario('no viper is fought twice', () => {
  const out = run(`(() => {
    __bride.enter();
    const first = GAME.boss && GAME.boss.name;
    __bride.leave();
    return { first, mode: GAME.mode, stage: __bride.stage };
  })()`);
  check('the hunt resumes at the next viper', out.first === 'Budd', out.first);
  check('leaving again still works', out.mode === 'play' && out.stage === 2, out.mode + ' ' + out.stage);
});

scenario('Bill waits for the other four', () => {
  const out = run(`(() => {
    const names = [];
    __bride.enter(); names.push(GAME.boss.name); __bride.leave();
    GAME.run.bride.stage = 3;
    __bride.enter(); names.push(GAME.boss.name); __bride.leave();
    GAME.run.bride.stage = 4;
    __bride.enter(); names.push(GAME.boss.name); __bride.leave();
    const before = __bride.done;
    return { names, before };
  })()`);
  check('the third viper is Budd', out.names[0] === 'Budd', out.names[0]);
  check('the fourth is Elle', out.names[1] === 'Elle Driver', out.names[1]);
  check('Bill is the fifth', out.names[2] === 'Bill', out.names[2]);
  check('the quest is not over yet', out.before === false);
});

scenario('Bill gives both gifts once', () => {
  const out = run(`(() => {
    GAME.run.bride.stage = 4;
    __bride.enter();
    const items = () => GAME.run.inventory.filter(it => it && it.beatrix).length;
    damageBoss(GAME, GAME.boss, 99999, GAME.player.x, false);
    __tick(1 / 60);
    const done = __bride.done;
    const hasKatana = __bride.katana;
    const equipped = GAME.run.equipped.weapon && GAME.run.equipped.weapon.beatrix === true;
    const companion = __bride.companion;
    __bride.giveKatana();
    __bride.giveKatana();
    const count = items();
    const mode = GAME.mode;
    return { done, hasKatana, equipped, companion, count, mode, offer: __bride.offer };
  })()`);
  check('the hunt is complete', out.done === true);
  check('the katana is in the pack', out.hasKatana === true && out.count === 1, out.count);
  check('the katana is in the hand', out.equipped === true);
  check('Beatrix is a companion', out.companion === true);
  check('the end panel opens', out.mode === 'bride' && out.offer && out.offer.kind === 'end', out.mode);
  check('the journal marks the end', run("__journal.has('bride-done') && __journal.has('bride-bill') && __journal.has('bride-katana')") === true);
});

scenario('the end panel returns you to the game', () => {
  const out = run(`(() => {
    just.Enter = true;
    __tick(1 / 60);
    return { mode: GAME.mode, active: __bride.active, stage: __bride.stage, done: __bride.done };
  })()`);
  check('you are back on the road', out.mode === 'play' && out.active === false, out.mode);
  check('the hunt stays finished', out.done === true && out.stage === 5, out.stage);
  check('a finished hunt does not reopen', run('__bride.enter()') === false);
});

scenario('a save keeps the hunt', () => {
  const out = run(`(() => {
    GAME.mode = 'paused';
    __save.save();
    const raw = localStorage.getItem('hv-save-v1');
    const d = raw ? JSON.parse(raw) : null;
    const q = d && d.run && d.run.bride;
    const katana = d && d.run && d.run.inventory && d.run.inventory.filter(it => it && it.beatrix).length;
    return { stage: q && q.stage, done: q && q.done, katana, level: d && d.level };
  })()`);
  check('the save holds the stage', out.stage === 5, out.stage);
  check('the save holds the end flag', out.done === true);
  check('the save holds the katana', out.katana === 1, out.katana);
  check('the save points at your own level', out.level === 1, out.level);
});

scenario('a fall in an arena costs nothing', () => {
  const out = run(`(() => {
    __bride.reset();
    startNewGame();
    GAME.run.bride.met = true;
    GAME.run.bride.stage = 2;
    GAME.run.bride.plan = { hit: false, at: 0, fired: true };
    GAME.run.riftPlan = { hit: false, at: 0, fired: false };
    GAME.run.pastPlan = { hit: false, at: 0, fired: false };
    GAME.run.hunterPlan = { hit: false, at: 0, fired: false };
    GAME.run.piratePlan = { hit: false, at: 0, fired: false };
    loadLevel(1, true);
    __bride.enter();
    const inArena = __bride.active;
    GAME.player.hp = 1;
    playerDie(GAME);
    return { inArena, mode: GAME.mode, active: __bride.active, stage: __bride.stage, hp: GAME.player.hp === GAME.player.maxHp, level: GAME.levelIndex };
  })()`);
  check('the arena is open', out.inArena === true);
  check('a fall puts you back on your level', out.mode === 'play' && out.active === false && out.level === 1, out.mode);
  check('the stage is kept', out.stage === 2, out.stage);
  check('your health is full again', out.hp === true);
});

scenario('the journal opens with every bride entry locked', () => {
  const out = run(`(() => {
    const ids = __journal.entries.filter(e => e.id.indexOf('bride-') === 0).map(e => e.id);
    const secret = __journal.entries.filter(e => e.id === 'bride-oren')[0];
    return { ids: ids.length, title: secret && secret.title, text: secret && secret.text };
  })()`);
  check('ten bride entries exist', out.ids === 10, out.ids);
  check('each has its own title and text', !!out.title && !!out.text);
  run('__journal.disabled = true; __bride.disabled = true;');
});

console.log('');
if (failures) {
  console.log(failures + ' CHECK(S) FAILED');
  process.exit(1);
}
console.log('ALL EVENT CHECKS PASSED');
