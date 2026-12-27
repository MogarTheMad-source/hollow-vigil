// Level 3 (Emberfall Foundry) rebuild test.
// Boots the real game scripts, loads the designed level, and checks:
//   - the layout: six sections, ground segments, a built foundry of solid iron
//   - every solid block really carries the knight (drop test, real physics)
//   - every solid block is reachable with a real jump (real updatePlayer)
//   - a full run from the spawn to the Foundry Colossus, using walk + jump
//   - hazard counts and positions, boss arena unchanged, nothing in the arena
//   - 43 foundry enemies, each standing on iron the player can stand on
//   - the foundry archetypes use the real enemy AI without errors
//   - the other levels still come from their own builders
// Run: node tools/level3test.js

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

// level3.js must load after terrain, hazards and the other level builders, like the page
const files = [
  'core.js', 'items.js', 'world.js', 'entities.js', 'pit.js', 'main.js',
  'terrain.js', 'hazards.js', 'level1.js', 'level2.js', 'level3.js'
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
run(`
  window.__l3walk = function (frames, dir) {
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
      p.iframes = 9;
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

  window.__l3jump = function (sx, sy, dir, tx, ty, tw) {
    const g = GAME, p = g.player;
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

const load = () => run('startNewGame(); loadLevel(2, true);');

scenario('boot: the designed level loads in place of the generated one', () => {
  load();
  const g = game();
  check('mode is play', g.mode === 'play', g.mode);
  check('level 3 is the designed foundry', run('!!__level3.designed') === true);
  check('six sections are declared', run('__level3.sections().length') === 6);
  check('the level is much longer than before', run('__level3.width') === 6000, run('__level3.width'));
  check('arena starts at 5480', run('__level3.arenaStart') === 5480);
  check('the level name is unchanged', g.level.def.name === 'Emberfall Foundry', g.level.def.name);
});

scenario('layout: spawn, ground, sections, doors, chests', () => {
  const lv = game().level;
  check('spawn is on solid ground', run('GAME.level.grounds.some(q => 44 > q.x && 44 < q.x + q.w)') === true);
  check('there are 17 ground segments', lv.grounds.length === 17, lv.grounds.length);
  check('there are 11 chests', lv.chests.length === 11, lv.chests.length);
  check('there are 5 secret doors', run('__level3.doors').join(',') === '120,1250,2300,3216,4212', run('__level3.doors'));
  check('the ember is mid level', lv.ember.x === 3110, lv.ember.x);
  check('the exit gate is at the far wall', lv.gate.x === 6000 - 96, lv.gate.x);
  const names = run('__level3.sections().map(s => s.id).join(",")');
  check('sections run cinder gate to colossus forge', names === 'cinder-gate,casting-yards,pouring-halls,slagworks,crucible-depths,colossus-forge', names);
  const blocks = run('__level3.blocks');
  check('the foundry is built from solid blocks', blocks.length >= 40, blocks.length);
  const kinds = Array.from(new Set(blocks.map(b => b.kind)));
  for (const k of ['iron', 'plate', 'bridge', 'mold', 'conveyor', 'cauldron', 'gantry', 'slag', 'rust', 'suspended', 'pillar', 'furnace', 'catwalk']) {
    check('platform kind used: ' + k, kinds.indexOf(k) >= 0, kinds);
  }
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

scenario('collision: one-way surfaces are only the arena ledges and moving parts', () => {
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
  check('eight one-way surfaces, all in the arena or moving', info.total === 8, info);
  check('they are the two ledges, two movers and four crumbles',
    info.kinds.ledge === 2 && info.kinds.mover === 2 && info.kinds.crumble === 4, info.kinds);
});

scenario('physics: every solid block is reachable with a real jump or a drop from a higher route', () => {
  const res = run(`(function () {
    const lv = GAME.level;
    const solids = lv.plats.filter(p => !p.wall && !p.g && !p.oneway);
    const bases = lv.plats.filter(p => !p.wall && (!p.oneway || p.kind === 'mover'));
    const okSet = new Set();
    const jumpFrom = (t, b) => {
      const bTop = b.kind === 'mover' ? b.y0 - (b.ay || 0) : b.y;
      const rise = bTop - t.y;
      if (rise < 8 || rise > 44) return false;
      const tryStart = (sx, dir) => {
        if (sx < b.x + 2 || sx + 12 > b.x + b.w + 18) return false;
        return __l3jump(sx, bTop, dir, t.x, t.y, t.w).ok;
      };
      for (const d of [26, 20, 14, 8, 2]) {
        if (tryStart(t.x - d, 1)) return true;
      }
      for (const d of [2, 8, 14, 20, 26]) {
        if (tryStart(t.x + t.w + d, -1)) return true;
      }
      return false;
    };
    const dropFrom = (t, b) => {
      if (b.kind === 'mover') return false;
      const drop = t.y - b.y;
      return drop > 8 && drop <= 140 && t.x < b.x + b.w + 50 && t.x + t.w > b.x - 20;
    };
    const known = b => b.g || b.kind === 'mover' || okSet.has(b);
    let changed = true;
    while (changed) {
      changed = false;
      for (const t of solids) {
        if (okSet.has(t)) continue;
        let ok = false;
        for (const b of bases) {
          if (b === t || !known(b)) continue;
          if ((t.y < b.y && jumpFrom(t, b)) || (t.y > b.y && dropFrom(t, b))) { ok = true; break; }
        }
        if (ok) { okSet.add(t); changed = true; }
      }
    }
    return solids.filter(t => !okSet.has(t)).map(t => ({ x: t.x, y: t.y, w: t.w, kind: t.kind }));
  })()`);
  check('no unreachable iron block', res.length === 0, res);
});

scenario('route: a knight walks the whole level to the boss', () => {
  load();
  const r = run('__l3walk(12000)');
  check('the knight reached the boss arena', r.ok === true, r);
  check('no pit death on the way', r.why !== 'died', r);
  check('the boss trigger fired', run('!!GAME.boss') === true, run('GAME.boss && GAME.boss.name'));
  run('__game.boss = null; __game.fogActive = false;');
});

scenario('route: the level can be walked backwards to the entrance', () => {
  load();
  const r = run('__l3walk(12000, -1)');
  check('the knight walked back to the spawn', r.ok === true, r);
  check('no pit death walking backwards', r.why !== 'died', r);
});

scenario('hazards: designed set, all outside the boss arena', () => {
  load();
  const hz = run('JSON.parse(JSON.stringify(__level3.hazardCounts))');
  check('2 moving platforms', hz.movers === 2, hz);
  check('4 crumbling plates', hz.crumble === 4, hz);
  check('8 falling castings', hz.rocks === 8, hz);
  check('5 furnace vents', hz.jets === 5, hz);
  check('9 molten pools', hz.pools === 9, hz);
  check('6 supply crates', hz.crates === 6, hz);
  const inArena = run(`(function () {
    const hz = GAME.level.hz, a = GAME.level.arenaStart;
    const xs = [].concat(
      hz.spikes.map(s => s.x), hz.crates.map(c => c.x), hz.rocks.map(r => r.x),
      hz.blades.map(b => b.x), hz.crumble.map(c => c.x), hz.movers.map(m => m.x0),
      hz.pools.map(p => p.x), hz.jets.map(j => j.x)
    );
    return xs.filter(x => x > a - 40);
  })()`);
  check('nothing hazardous inside the arena', inArena.length === 0, inArena);
  const nearDoors = run(`(function () {
    const hz = GAME.level.hz;
    const all = hz.spikes.concat(hz.crates, hz.blades, hz.rocks, hz.pools, hz.jets);
    return GAME.level.secretDoors.filter(d => all.some(o => Math.abs(o.x - d.x) < 40)).length;
  })()`);
  check('no hazard sits on a secret door', nearDoors === 0, nearDoors);
  const nearEmber = run(`(function () {
    const hz = GAME.level.hz, e = GAME.level.ember;
    const all = hz.spikes.concat(hz.crates, hz.blades, hz.rocks, hz.pools, hz.jets, hz.crumble);
    return all.filter(o => Math.abs(o.x - e.x) < 46).length;
  })()`);
  check('no hazard sits on the ember', nearEmber === 0, nearEmber);
  const badPools = run(`(function () {
    const lv = GAME.level, out = [];
    for (const p of lv.hz.pools) {
      let held = false;
      for (const q of lv.grounds) {
        if (p.x >= q.x - 8 && p.x + p.w <= q.x + q.w + 8) { held = true; break; }
      }
      if (!held) out.push({ x: p.x, w: p.w });
    }
    return out;
  })()`);
  check('every molten pool sits fully on one floor', badPools.length === 0, badPools);
});

scenario('enemies: 43 foundry spawns, each on iron the player can stand on', () => {
  load();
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
  check('43 enemies in the level', info.count === 43, info.count);
  check('every enemy spawns on a platform', info.bad.length === 0, info.bad);
  const kinds = run('Array.from(new Set(GAME.enemies.map(e => e.type))).sort().join(",")');
  check('the six foundry archetypes are used', kinds === 'crawler,hound,keeper,laborer,slagborn,warden', kinds);
  const elevated = run('GAME.enemies.filter(e => e.y + e.h < GAME.level.groundY - 5).length');
  check('many enemies hold the high ground', elevated >= 12, elevated);
  const overlaps = run(`(function () {
    const lv = GAME.level, out = [];
    for (const e of GAME.enemies) {
      for (const q of lv.plats) {
        if (q.wall || q.oneway) continue;
        if (e.x < q.x + q.w && e.x + e.w > q.x && e.y < q.y + q.h && e.y + e.h > q.y + 1) {
          out.push({ type: e.type, x: Math.round(e.x), qx: q.x, qy: q.y });
        }
      }
    }
    return out;
  })()`);
  check('no enemy spawns inside a solid block', overlaps.length === 0, overlaps);
});

scenario('enemies: the foundry archetypes tick on the real AI', () => {
  const info = run(`(function () {
    const g = GAME, out = {};
    g.mode = 'play';
    const seen = {};
    for (const e of g.enemies) {
      if (!seen[e.type]) { seen[e.type] = e; out[e.type] = { ai: __level3.enemies().indexOf(e.type) >= 0, moved: 0, base: null }; }
    }
    g.player.x = 420; g.player.y = 260; g.player.iframes = 9;
    for (const k in seen) {
      const e = seen[k];
      const x0 = e.x, y0 = e.y;
      e.x = g.player.x + 150; e.y = 260; e.vx = 0; e.vy = 0; e.state = 'idle'; e.t = 0;
      for (let i = 0; i < 90; i++) { e.hp = e.maxHp; updateEnemy(g, e, 1 / 60); }
      out[k].moved = Math.abs(e.x - (g.player.x + 150)) + Math.abs(e.y - 260) > 0.5;
      out[k].type = e.type;
      e.x = x0; e.y = y0;
    }
    return out;
  })()`);
  for (const k of ['warden', 'crawler', 'slagborn', 'hound', 'laborer', 'keeper']) {
    check(k + ' ticks and keeps its own type', !!(info[k] && info[k].moved && info[k].type === k), info[k]);
  }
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
  check('all five doors are on ground', info.every(d => d.onGround), info);
  check('no door is inside a wall block', info.every(d => !d.underBlock), info);
});

scenario('chests and ember rest on real surfaces', () => {
  const info = run(`(function () {
    const lv = GAME.level;
    const chests = lv.chests.map(c => ({
      x: c.x,
      ok: lv.plats.some(q => !q.wall && Math.abs(q.y - (c.y + 18)) <= 2 &&
        c.x + 12 > q.x && c.x < q.x + q.w)
    }));
    const em = lv.ember;
    return { chests, ember: lv.grounds.some(q => em.x > q.x && em.x < q.x + q.w) };
  })()`);
  check('every chest sits on a platform top', info.chests.every(c => c.ok), info.chests.filter(c => !c.ok));
  check('the ember is on the ground', info.ember === true);
});

scenario('boss: the Foundry Colossus is unchanged', () => {
  const lv = game().level;
  check('name', lv.boss.name === 'Foundry Colossus', lv.boss.name);
  check('same AI', lv.boss.ai === 'caster', lv.boss.ai);
  check('same base health', lv.boss.hp === 400, lv.boss.hp);
  check('same base damage', lv.boss.dmg === 18, lv.boss.dmg);
  check('same colour', lv.boss.color === '#d4763f', lv.boss.color);
  check('caster body size', lv.boss.w === 42 && lv.boss.h === 56, [lv.boss.w, lv.boss.h]);
  check('boss stands in the arena', lv.boss.x > lv.arenaStart && lv.boss.x < lv.width, lv.boss.x);
  const clear = run(`(function () {
    const lv = GAME.level, b = lv.boss;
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

scenario('render: the foundry draws without errors in every section', () => {
  const g = game();
  g.mode = 'play';
  for (const x of [0, 600, 1100, 1500, 2100, 2700, 3100, 3600, 4000, 4500, 4900, 5200, 5500, 5900]) {
    g.player.x = x;
    g.player.y = 260;
    g.cam.x = Math.max(0, x - 300);
    run('__tick(1/60)');
  }
  check('no exception while drawing every section', true);
});

scenario('other levels keep their own builders', () => {
  check('level 1 is still the designed fortress', run('getLevel(0).width') === 4920, run('getLevel(0).width'));
  check('level 2 is still the designed catacomb', run('getLevel(1).width') === 5400, run('getLevel(1).width'));
  check('level 4 is still the old generator', run('getLevel(3).width') === 2400 + 390, run('getLevel(3).width'));
  check('level 4 is not marked as a redesign', run('!getLevel(3).__hv3'));
  check('level 4 has no designed hazard table', run('!getLevel(3).hz'));
});

scenario('family: a second run builds the level fresh, with hazards intact', () => {
  run('window.__oldHz3 = GAME.level.hz');
  load();
  check('still the designed level', run('!!__level3.designed') === true);
  check('hazards are rebuilt, not shared', run('!!GAME.level.hz && GAME.level.hz !== window.__oldHz3') === true);
  check('crumble ledges start whole', run('GAME.level.hz.crumble.every(c => c.crumble.gone === 0 && c.crumble.t === 0)') === true);
  check('foundry enemies carry the right stats', run('GAME.enemies.filter(e => e.type === "warden").every(e => e.hp === Math.round(50 * (1 + 2 * 0.16)))') === true);
});

console.log('\n' + (failures ? 'FAILED: ' + failures + ' check(s)' : 'ALL LEVEL 3 CHECKS PASSED'));
process.exit(failures ? 1 : 0);
