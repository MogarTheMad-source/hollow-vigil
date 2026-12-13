// Level 1 (The Ashen Rampart) rebuild test.
// Boots the real game scripts, loads the designed level, and checks:
//   - the layout: six sections, ground segments, a built fortress of solid stone
//   - every solid block really carries the knight (drop test, real physics)
//   - every solid block is reachable with a real jump (real updatePlayer)
//   - a full run from the spawn to Gate Warden Morvath, using only walk + jump
//   - hazard counts and positions, boss arena unchanged, nothing in the arena
//   - 24 enemies, each standing on stone the player can reach
//   - the other twelve levels still come from the old generator
// Run: node tools/level1test.js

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
  width: 640, height: 360,
  getContext: () => ctxStub,
  addEventListener: noop,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 })
};

const body = { dataset: {}, classList: { add: noop, remove: noop } };

const sandbox = {};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
sandbox.removeEventListener = noop;
sandbox.document = {
  getElementById: id => (id === 'game' ? canvasStub : null),
  addEventListener: noop,
  head: { appendChild: noop },
  body
};
sandbox.console = console;
sandbox.requestAnimationFrame = () => 0;
sandbox.performance = { now: () => Date.now() };
sandbox.setTimeout = setTimeout;
sandbox.navigator = { maxTouchPoints: 0, getGamepads: () => [] };
const lsData = {};
sandbox.localStorage = {
  getItem: k => (Object.prototype.hasOwnProperty.call(lsData, k) ? lsData[k] : null),
  setItem: (k, v) => { lsData[k] = String(v); },
  removeItem: k => { delete lsData[k]; }
};
vm.createContext(sandbox);

// level1.js must load after terrain and hazards, like the page does
const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'terrain.js', 'hazards.js', 'level1.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
}

const run = code => vm.runInContext(code, sandbox);
const game = () => sandbox.__game;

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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
  }
}

// ---------------------------------------------------------------- harness
// A knight that walks right, jumps at walls and at holes. It uses the real
// updatePlayer through the game's own tick, so movers, crumbles, hazards and
// enemies are all live.
run(`
  // dir = 1 walks right, dir = -1 walks left. It jumps at a step it cannot
  // walk up, and at a hole with no floor below. It walks off a safe ledge.
  window.__l1walk = function (frames, dir) {
    dir = dir || 1;
    const g = GAME, p = g.player, lv = g.level;
    g.mode = 'play';
    p.dead = false;
    p.maxHp = 1000000; p.hp = 1000000;
    if (dir > 0) { p.x = lv.spawn.x; p.y = lv.spawn.y; }
    else { p.x = lv.arenaStart - 60; p.y = lv.groundY - p.h; }
    p.vx = 0; p.vy = 0; p.state = 'idle'; p.t = 0; p.onGround = dir > 0 ? false : true;
    p.safeX = p.x; p.safeY = p.y;
    let jump = false, stuck = 0, lastX = p.x, far = p.x, steer = true;
    p.input = {
      right: () => steer && dir > 0, left: () => steer && dir < 0,
      jump: () => jump, jumpHeld: () => true,
      s1: () => false, s2: () => false, s3: () => false,
      light: () => false, heavy: () => false, roll: () => false,
      ability: () => false, cast: () => false, flask: () => false
    };
    for (let f = 0; f < frames; f++) {
      jump = false;
      // this run tests geometry only: with damage off a rock cannot knock the
      // knight into a pit. Combat and hazards are covered by the other suites.
      p.iframes = 9;
      // never walk while hurt or attacking: that is how a player falls in
      steer = !p.onGround || p.state === 'idle' || p.state === 'move' || p.state === 'roll';
      if (p.onGround) {
        const feet = p.y + p.h;
        const front = p.x + p.w, back = p.x;
        let wall = false, foot = true, below = false;
        for (const d of [6, 12, 18]) {
          const px = p.x + p.w / 2 + dir * d;
          const hit = lv.plats.some(q => !q.wall && Math.abs(q.y - feet) <= 4 && px >= q.x && px <= q.x + q.w);
          if (!hit) foot = false;
          const under = lv.plats.some(q => !q.wall && q.y > feet + 4 && q.y < feet + 150 &&
            px > q.x - 6 && px < q.x + q.w + 6);
          if (under) below = true;
        }
        for (const q of lv.plats) {
          if (q.wall || q.oneway || q.g) continue;
          const face = dir > 0 ? (q.x >= front - 3 && q.x <= front + 22)
            : (q.x + q.w <= back + 3 && q.x + q.w >= back - 22);
          if (face && q.y < feet - 4 && q.y >= feet - 44) wall = true;
        }
        if (wall) jump = true;
        else if (!foot && !below) jump = true;
      }
      if (p.x > far) far = p.x;
      if (Math.abs(p.x - lastX) < 0.35) stuck++; else stuck = 0;
      lastX = p.x;
      if (stuck > 55) { jump = true; stuck = 0; }
      __tick(1 / 60);
      if (p.dead) return { ok: false, why: 'died', x: Math.round(p.x), far: Math.round(far), f };
      if (g.boss) return { ok: true, x: Math.round(p.x), far: Math.round(far), f };
      if (dir > 0 && p.x > lv.arenaStart + 90) return { ok: true, x: Math.round(p.x), far: Math.round(far), f };
      if (dir < 0 && p.x < 60) return { ok: true, x: Math.round(p.x), far: Math.round(far), f };
    }
    return { ok: false, why: 'timeout', x: Math.round(p.x), far: Math.round(far) };
  };

  // a single real jump from one platform to another
  window.__l1jump = function (sx, sy, dir, tx, ty, tw) {
    const g = GAME, p = g.player, lv = g.level;
    g.mode = 'play';
    p.dead = false;
    p.maxHp = 1000000; p.hp = 1000000;
    p.x = sx; p.y = sy - p.h;
    p.vx = 0; p.vy = 0; p.onGround = true; p.state = 'idle'; p.t = 0; p.iframes = 0;
    p.safeX = p.x; p.safeY = p.y;
    let jump = true;
    p.input = {
      right: () => dir > 0, left: () => dir < 0,
      jump: () => jump, jumpHeld: () => true,
      s1: () => false, s2: () => false, s3: () => false,
      light: () => false, heavy: () => false, roll: () => false,
      ability: () => false, cast: () => false, flask: () => false
    };
    for (let f = 0; f < 150; f++) {
      updatePlayer(g, 1 / 60);
      jump = false;
      if (p.dead) return { ok: false, x: Math.round(p.x) };
      const feet = p.y + p.h;
      if (p.onGround && Math.abs(feet - ty) <= 1.6 &&
          p.x + p.w > tx + 1 && p.x < tx + tw - 1) {
        return { ok: true, x: Math.round(p.x), f };
      }
    }
    return { ok: false, x: Math.round(p.x), feet: Math.round(p.y + p.h) };
  };
`);

scenario('boot: the designed level loads in place of the generated one', () => {
  run('startNewGame()');
  const g = game();
  check('mode is play', g.mode === 'play');
  check('level 1 is the designed fortress', run('!!__level1.designed') === true);
  check('six sections are declared', run('__level1.sections().length') === 6);
  check('the level is much longer than before', run('__level1.width') === 4920, run('__level1.width'));
  check('arena starts at 4400', run('__level1.arenaStart') === 4400);
  check('the flat generator floor is gone', g.level.grounds.length === 15, g.level.grounds.length);
});

scenario('layout: spawn, ground, sections, doors, chests', () => {
  const g = game();
  const lv = g.level;
  check('spawn is on solid ground', run('GAME.level.grounds.some(q => 44 > q.x && 44 < q.x + q.w)') === true);
  check('there are 15 ground segments', lv.grounds.length === 15, lv.grounds.length);
  check('there are 6 chests', lv.chests.length === 6, lv.chests.length);
  check('there are 3 secret doors', run('__level1.doors').join(',') === '1150,3440,4215', run('__level1.doors'));
  check('the ember is mid battlefield', lv.ember.x === 2500, lv.ember.x);
  check('the exit gate is at the far wall', lv.gate.x === 4920 - 96, lv.gate.x);
  const names = run('__level1.sections().map(s => s.id).join(",")');
  check('sections run courtyard to gate', names === 'courtyard,ramparts,battlefield,towers,armory,gate', names);
  const blocks = run('__level1.blocks');
  check('the fortress is built from solid blocks', blocks.length >= 20, blocks.length);
  const towers = blocks.filter(b => b.kind === 'tower').length;
  check('real towers exist', towers >= 2, towers);
});

scenario('collision: every solid block carries the knight (drop test)', () => {
  const bad = run(`(function () {
    const lv = GAME.level, p = GAME.player;
    p.input = {
      right: () => false, left: () => false, jump: () => false, jumpHeld: () => false,
      s1: () => false, s2: () => false, s3: () => false,
      light: () => false, heavy: () => false, roll: () => false,
      ability: () => false, cast: () => false, flask: () => false
    };
    const bad = [];
    for (const q of lv.plats) {
      if (q.wall || q.oneway || q.g) continue;
      // drop on a column where no neighbour platform can catch the knight
      let dx = q.x + q.w / 2 - p.w / 2;
      for (const off of [0, -10, 10, -18, 18, -24, 24]) {
        const cx = q.x + q.w / 2 - p.w / 2 + off;
        if (cx < q.x + 2 || cx + p.w > q.x + q.w - 2) continue;
        const clash = lv.plats.some(o => o !== q && !o.wall && !o.g &&
          o.x < cx + p.w && o.x + o.w > cx && Math.abs(o.y - q.y) < 26);
        if (!clash) { dx = cx; break; }
      }
      p.dead = false;
      p.x = dx;
      p.y = q.y - p.h - 14;
      p.vx = 0; p.vy = 0; p.onGround = false; p.state = 'idle'; p.t = 0;
      for (let i = 0; i < 70; i++) updatePlayer(GAME, 1 / 60);
      const feet = p.y + p.h;
      if (Math.abs(feet - q.y) > 1.5) bad.push({ x: q.x, y: q.y, w: q.w, feet: Math.round(feet) });
    }
    return bad;
  })()`);
  check('no solid block lets the knight fall through', bad.length === 0, bad);
});

scenario('collision: one-way surfaces are only the arena ledges and the moving parts', () => {
  const info = run(`(function () {
    const lv = GAME.level;
    const kinds = {};
    let total = 0;
    for (const p of lv.plats) {
      if (!p.oneway) continue;
      total++;
      kinds[p.kind || '?'] = (kinds[p.kind || '?'] || 0) + 1;
    }
    return { total, kinds };
  })()`);
  check('nine one-way surfaces, all in the arena or moving', info.total === 9, info);
  check('they are the two ledges, two movers and five crumbles',
    info.kinds.ledge === 2 && info.kinds.mover === 2 && info.kinds.crumble === 5, info.kinds);
});

scenario('physics: every solid block is reachable with a real jump', () => {
  const res = run(`(function () {
    const lv = GAME.level;
    const solids = lv.plats.filter(p => !p.wall && !p.g && !p.oneway);
    const bases = lv.plats.filter(p => !p.wall && (p.g || !p.oneway || p.kind === 'mover'));
    const bad = [];
    for (const t of solids) {
      let ok = false;
      for (const b of bases) {
        if (b === t) continue;
        // a moving platform counts at its highest point, where it can be ridden
        const bTop = b.kind === 'mover' ? b.y0 - (b.ay || 0) : b.y;
        const rise = bTop - t.y;
        if (rise < 8 || rise > 44) continue;
        // approach from either side, including a standing jump at the face
        const tryStart = (sx, dir) => {
          if (sx < b.x + 2 || sx + 12 > b.x + b.w + 18) return false;
          return __l1jump(sx, bTop, dir, t.x, t.y, t.w).ok;
        };
        for (const d of [26, 20, 14, 8, 2]) {
          if (tryStart(t.x - d, 1)) { ok = true; break; }
        }
        if (!ok) for (const d of [2, 8, 14, 20, 26]) {
          if (tryStart(t.x + t.w + d, -1)) { ok = true; break; }
        }
        if (ok) break;
      }
      if (!ok) bad.push({ x: t.x, y: t.y, w: t.w, kind: t.kind });
    }
    return bad;
  })()`);
  check('no unreachable stone block', res.length === 0, res);
});

scenario('route: a knight walks the whole level to the boss', () => {
  run('startNewGame()');
  const r = run('__l1walk(7000)');
  check('the knight reached the boss arena', r.ok === true, r);
  check('no pit death on the way', r.why !== 'died', r);
  check('the boss trigger fired', run('!!GAME.boss') === true, run('GAME.boss && GAME.boss.name'));
  run('__game.boss = null; __game.fogActive = false;');
});

scenario('route: the level can be walked backwards into the courtyard', () => {
  run('startNewGame()');
  const r = run('__l1walk(7000, -1)');
  check('the knight walked back to the spawn', r.ok === true, r);
  check('no pit death walking backwards', r.why !== 'died', r);
});

scenario('hazards: designed set, all outside the boss arena', () => {
  const hz = run('JSON.parse(JSON.stringify(__level1.hazardCounts))');
  check('2 moving platforms', hz.movers === 2, hz);
  check('5 crumbling ledges', hz.crumble === 5, hz);
  check('4 falling rocks', hz.rocks === 4, hz);
  check('1 swinging blade', hz.blades === 1, hz);
  check('2 spike strips', hz.spikes === 2, hz);
  check('2 breakable crates', hz.crates === 2, hz);
  const inArena = run(`(function () {
    const hz = GAME.level.hz, a = GAME.level.arenaStart;
    const xs = [].concat(
      hz.spikes.map(s => s.x), hz.crates.map(c => c.x), hz.rocks.map(r => r.x),
      hz.blades.map(b => b.x), hz.crumble.map(c => c.x), hz.movers.map(m => m.x0)
    );
    return xs.filter(x => x > a - 40);
  })()`);
  check('nothing hazardous inside the arena', inArena.length === 0, inArena);
  const nearDoors = run(`(function () {
    const hz = GAME.level.hz;
    const all = hz.spikes.concat(hz.crates, hz.blades, hz.rocks);
    return GAME.level.secretDoors.filter(d => all.some(o => Math.abs(o.x - d.x) < 40)).length;
  })()`);
  check('no hazard sits on a secret door', nearDoors === 0, nearDoors);
});

scenario('enemies: 24 spawns, each on stone the player can stand on', () => {
  run('startNewGame()');
  const info = run(`(function () {
    const lv = GAME.level;
    const bad = [];
    for (const e of GAME.enemies) {
      const feet = e.y + e.h;
      const onTop = lv.plats.some(q => !q.wall &&
        feet >= q.y - 1.5 && feet <= q.y + 1.5 &&
        e.x + e.w > q.x + 1 && e.x < q.x + q.w - 1);
      if (!onTop) bad.push({ type: e.type, x: Math.round(e.x), feet: Math.round(feet) });
    }
    return { count: GAME.enemies.length, bad };
  })()`);
  check('24 enemies in the level', info.count === 24, info.count);
  check('every enemy spawns on a platform', info.bad.length === 0, info.bad);
  const kinds = run('Array.from(new Set(GAME.enemies.map(e => e.type))).sort().join(",")');
  check('three existing enemy kinds are used', kinds === 'brute,cultist,husk', kinds);
  const elevated = run('GAME.enemies.filter(e => e.y + e.h < GAME.level.groundY - 5).length');
  check('some enemies hold the high ground', elevated >= 6, elevated);
});

scenario('secret doors stand on clear ground', () => {
  const info = run(`(function () {
    const lv = GAME.level;
    return lv.secretDoors.map(d => ({
      x: d.x,
      onGround: lv.grounds.some(q => d.x > q.x + 8 && d.x < q.x + q.w - 8),
      underBlock: lv.plats.some(q => !q.oneway && !q.g && !q.wall && q.y + q.h > lv.groundY - 2 &&
        d.x > q.x - 10 && d.x < q.x + q.w + 10)
    }));
  })()`);
  check('all three doors are on ground', info.every(d => d.onGround), info);
  check('no door is inside a wall block', info.every(d => !d.underBlock), info);
});

scenario('chests and ember rest on real surfaces', () => {
  const info = run(`(function () {
    const lv = GAME.level;
    const chests = lv.chests.map(c => {
      const feet = c.y;
      return { x: c.x, ok: lv.plats.some(q => !q.wall && Math.abs(q.y - (feet + 18)) <= 2 &&
        c.x + 12 > q.x && c.x < q.x + q.w) };
    });
    const em = lv.ember;
    return { chests, ember: lv.grounds.some(q => em.x > q.x && em.x < q.x + q.w) };
  })()`);
  check('every chest sits on a platform top', info.chests.every(c => c.ok), info.chests.filter(c => !c.ok));
  check('the ember is on the ground', info.ember === true);
});

scenario('boss: Gate Warden Morvath is unchanged', () => {
  const lv = game().level;
  check('name', lv.boss.name === 'Gate Warden Morvath', lv.boss.name);
  check('same AI', lv.boss.ai === 'brute', lv.boss.ai);
  check('same base health', lv.boss.hp === 280, lv.boss.hp);
  check('same base damage', lv.boss.dmg === 15, lv.boss.dmg);
  check('boss stands in the arena', lv.boss.x > lv.arenaStart && lv.boss.x < lv.width, lv.boss.x);
  const clear = run(`(function () {
    const lv = GAME.level, b = lv.boss;
    // nothing solid may sit in the boss body or in its walking lane
    return lv.plats.filter(q => !q.wall && !q.oneway)
      .filter(q => q.x < b.x + b.w + 40 && q.x + q.w > b.x - 40 && q.y < b.y + b.h)
      .length;
  })()`);
  check('the boss has a clear walking lane', clear === 0, clear);
  const floorGap = run(`(function () {
    const lv = GAME.level;
    const a = lv.grounds.filter(q => q.x >= lv.arenaStart - 44).sort((p, q) => p.x - q.x);
    if (a.length < 1) return -1;
    return a[0].x + a[0].w - (lv.arenaStart - 44);
  })()`);
  check('the arena floor covers the whole arena', floorGap >= lv.width - (lv.arenaStart - 44) - 1, floorGap);
});

scenario('boss trigger still fires at the fog wall', () => {
  const info = run(`(function () {
    const g = GAME;
    g.boss = null; g.bossDefeated = false; g.fogActive = false;
    g.player.x = g.level.arenaStart + 80;
    g.p2 = null;
    checkBossTrigger(g);
    return { boss: !!g.boss, fog: g.fogActive, intro: g.bossIntro > 0 };
  })()`);
  check('the boss appears', info.boss === true, info);
  check('the fog wall closes', info.fog === true, info);
  check('the intro plays', info.intro === true, info);
  run('GAME.boss = null; GAME.fogActive = false; GAME.bossIntro = 0;');
});

scenario('render: the fortress draws without errors', () => {
  const g = game();
  g.mode = 'play';
  for (const x of [0, 900, 1600, 2400, 3200, 3900, 4400, 4800]) {
    g.player.x = x;
    g.player.y = 260;
    g.cam.x = Math.max(0, x - 300);
    run('__tick(1/60)');
  }
  check('no exception while drawing every section', true);
});

scenario('other levels keep the old generator', () => {
  const w2 = run('getLevel(1).width');
  const w3 = run('getLevel(2).width');
  check('level 2 width unchanged', w2 === 2400 + 130, w2);
  check('level 3 width unchanged', w3 === 2400 + 260, w3);
  check('level 2 is not marked as the redesign', run('!getLevel(1).__hv1'));
  check('level 2 has no designed hazard table', run('!getLevel(1).hz'));
});

scenario('family: a second run builds the level fresh, with hazards intact', () => {
  run('window.__oldHz = GAME.level.hz');
  run('startNewGame()');
  check('still the designed level', run('!!__level1.designed') === true);
  check('hazards are rebuilt, not shared', run('!!GAME.level.hz && GAME.level.hz !== window.__oldHz') === true);
  check('crumble ledges start whole', run('GAME.level.hz.crumble.every(c => c.crumble.gone === 0 && c.crumble.t === 0)') === true);
});

console.log('\n' + (failures ? 'FAILED: ' + failures + ' check(s)' : 'ALL LEVEL 1 CHECKS PASSED'));
process.exit(failures ? 1 : 0);
