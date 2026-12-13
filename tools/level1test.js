// Level 1 (The Ashen Rampart) redesign test.
// Boots the real game scripts, loads the designed level, and checks:
//   - the layout: six sections, ground segments, enemies and doors on solid stone
//   - every mandatory gap can be crossed with the knight's real jump physics
//   - every optional ledge is reachable with the same physics rule
//   - hazard counts and positions, boss arena unchanged, no hazard in the arena
//   - the boss is still Gate Warden Morvath and still spawns at the fog wall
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
    console.log('  FAIL threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n         ') : e));
  }
}

// physics helper inside the game context, so it uses the real updatePlayer
run(`
  window.__l1sim = (function () {
    // is there a platform top within 6px of the given feet height at x?
    function topAt(x, feet) {
      let best = null;
      for (const p of GAME.level.plats) {
        if (p.wall) continue;
        if (x < p.x + 2 || x > p.x + p.w - 2) continue;
        if (p.y >= feet - 6 && p.y <= feet + 6) {
          if (best === null || p.y < best) best = p.y;
        }
      }
      return best;
    }
    return function cross(gap, budget) {
      const p = GAME.player;
      GAME.mode = 'play';
      const feet0 = GAME.level.groundY;
      p.x = gap.x - 62;
      p.y = feet0 - p.h;
      p.vx = 0; p.vy = 0; p.dead = false; p.onGround = true;
      p.state = 'idle'; p.t = 0; p.iframes = 0;
      p.hp = p.maxHp;
      p.safeX = p.x; p.safeY = p.y;
      let jump = false;
      let frames = 0;
      p.input = {
        right: () => true, left: () => false,
        jump: () => jump, jumpHeld: () => true,
        s1: () => false, s2: () => false, s3: () => false,
        light: () => false, heavy: () => false, roll: () => false,
        ability: () => false, cast: () => false, flask: () => false
      };
      const dt = 1 / 60;
      while (frames < budget) {
        jump = false;
        if (p.onGround) {
          const ahead = topAt(p.x + p.w + 16, p.y + p.h);
          const here = topAt(p.x + p.w - 2, p.y + p.h);
          if (here !== null && ahead === null) jump = true;
        }
        updatePlayer(GAME, dt);
        frames++;
        if (p.dead) return { ok: false, why: 'died', x: Math.round(p.x), y: Math.round(p.y), frames };
        if (p.y > 420) return { ok: false, why: 'fell', x: Math.round(p.x), frames };
        if (p.x > gap.x + gap.w + 60) return { ok: true, frames, hp: Math.round(p.hp), x: Math.round(p.x) };
      }
      return { ok: false, why: 'timeout', x: Math.round(p.x), frames };
    };
  })();
`);

scenario('boot: the designed level loads in place of the generated one', () => {
  run('startNewGame()');
  const g = game();
  check('mode is play', g.mode === 'play');
  check('level 1 is the designed fortress', run('!!__level1.designed') === true);
  check('six sections are declared', run('__level1.sections().length') === 6);
  check('the level is much longer than before', run('__level1.width') === 4920, run('__level1.width'));
  check('arena starts at 4400', run('__level1.arenaStart') === 4400);
  check('the old flat generator is gone', g.level.grounds.length >= 14, g.level.grounds.length);
});

scenario('layout: spawn, ground, chests and the six sections', () => {
  const g = game();
  const lv = g.level;
  check('spawn is on solid ground', run('GAME.level.grounds.some(q => 44 > q.x && 44 < q.x + q.w)') === true);
  check('there are 16 ground segments', lv.grounds.length === 16, lv.grounds.length);
  check('there are 6 chests', lv.chests.length === 6, lv.chests.length);
  check('there are 3 secret doors', run('__level1.doors').length === 3, run('__level1.doors'));
  check('the ember is mid battlefield', lv.ember.x === 2500, lv.ember.x);
  check('the exit gate is at the far wall', lv.gate.x === 4920 - 96, lv.gate.x);
  const names = run('__level1.sections().map(s => s.id).join(",")');
  check('sections run courtyard to gate', names === 'courtyard,ramparts,battlefield,towers,armory,gate', names);
});

scenario('physics: every mandatory gap is crossed with the real knight', () => {
  const gaps = run('JSON.parse(JSON.stringify(__level1.gaps))');
  check('there are 14 crossings', gaps.length === 14, gaps.length);
  for (const gap of gaps) {
    const r = run('__l1sim(' + JSON.stringify(gap) + ', 600)');
    check('crossed ' + gap.w + 'px at x=' + gap.x, r.ok === true, r);
  }
  // put the knight back at the start for the next checks
  run('(function () { const p = GAME.player; p.x = 44; p.y = 260; p.vx = 0; p.vy = 0; p.dead = false; p.hp = p.maxHp; p.input = null; })()');
});

scenario('physics: every optional ledge is reachable', () => {
  const bad = run(`(function () {
    const lv = GAME.level;
    const list = lv.plats.filter(p => p.oneway && !p.crumble);
    const bad = [];
    for (const p of list) {
      let ok = false;
      for (const q of lv.plats) {
        if (q === p || q.wall) continue;
        // a moving platform counts at its highest point, where a knight can ride it
        const top = q.kind === 'mover' ? q.y0 - (q.ay || 0) : q.y;
        const rise = top - p.y;
        if (rise < 8 || rise > 42) continue;
        const gap = Math.max(q.x - (p.x + p.w), p.x - (q.x + q.w), 0);
        if (gap <= 40) { ok = true; break; }
      }
      if (!ok) bad.push({ x: p.x, y: p.y, w: p.w });
    }
    return bad;
  })()`);
  check('no floating, unreachable ledge', bad.length === 0, bad);
});

scenario('physics: the moving platform really carries a knight', () => {
  const r = run(`(function () {
    const hz = GAME.level.hz;
    const m = hz.movers[0];
    const p = GAME.player;
    GAME.mode = 'play';
    p.dead = false;
    p.x = m.x + 20;
    p.y = m.y - p.h;
    p.vx = 0; p.vy = 0; p.onGround = true;
    const startPlank = m.x;
    const startX = p.x;
    let ride = 0;
    for (let i = 0; i < 90; i++) {
      __tick(1 / 60);
      if (Math.abs((p.y + p.h) - m.y) <= 2 && p.x + p.w > m.x && p.x < m.x + m.w) ride++;
    }
    return {
      plankMoved: Math.round(m.x - startPlank),
      knightMoved: Math.round(p.x - startX),
      ride, dead: p.dead
    };
  })()`);
  check('the plank travels its rail', r.plankMoved > 0, r);
  check('the knight moves with the plank', Math.abs(r.knightMoved - r.plankMoved) <= 3, r);
  check('the knight stays on the plank', r.ride > 80, r);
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
  const behindDoors = run(`(function () {
    const hz = GAME.level.hz;
    return GAME.level.secretDoors.filter(d => hz.spikes.concat(hz.crates, hz.blades).some(o => Math.abs(o.x - d.x) < 40)).length;
  })()`);
  check('no hazard sits on a secret door', behindDoors === 0, behindDoors);
});

scenario('enemies: 24 spawns, each on solid stone', () => {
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
  check('some enemies hold the high ground', elevated >= 4, elevated);
});

scenario('secret doors stand on clear ground', () => {
  const info = run(`(function () {
    const lv = GAME.level;
    return lv.secretDoors.map(d => ({
      x: d.x,
      onGround: lv.grounds.some(q => d.x > q.x + 8 && d.x < q.x + q.w - 8),
      underPillar: lv.plats.some(q => !q.oneway && !q.g && !q.wall && d.x > q.x - 10 && d.x < q.x + q.w + 10)
    }));
  })()`);
  check('all three doors are on ground', info.every(d => d.onGround), info);
  check('no door is inside a wall block', info.every(d => !d.underPillar), info);
});

scenario('boss: Gate Warden Morvath is unchanged', () => {
  const lv = game().level;
  check('name', lv.boss.name === 'Gate Warden Morvath', lv.boss.name);
  check('same AI', lv.boss.ai === 'brute', lv.boss.ai);
  check('same base health', lv.boss.hp === 280, lv.boss.hp);
  check('same base damage', lv.boss.dmg === 15, lv.boss.dmg);
  check('boss stands in the arena', lv.boss.x > lv.arenaStart && lv.boss.x < lv.width, lv.boss.x);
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

scenario('render: the set dressing draws without errors', () => {
  const g = game();
  g.mode = 'play';
  g.player.x = 4200;
  g.player.y = 260;
  g.cam.x = 4000;
  run('__tick(1/60)');
  g.player.x = 4700;
  g.cam.x = 4400;
  run('__tick(1/60)');
  check('no exception while drawing courtyard, towers, armory or gate', true);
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
