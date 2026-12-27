/* Hollow Vigil: Emberfall Foundry, rebuilt by hand (v1).

   Level 3 is now a designed underground industrial complex instead of the
   generated corridor. It follows the Level 1 and Level 2 rules exactly:

     * every iron surface the player can see IS a platform in lv.plats,
       with the same x, y, w and h as the drawn rectangle;
     * background scenery is drawn behind the world with parallax, in a dark
       palette, and never shows a lit foothold;
     * the main route uses real steps, gaps and broken bridges that the
       knight's own numbers allow: ground top y = 300, run 124 px/s,
       jump vy = -352, gravity 1250. A jump lifts the feet about 49px and a
       safe flat gap is 34px, so every mandatory step is 34px or less, every
       mandatory gap is 34px or less and every landing is at least 40px wide.
     * every optional high route drops back onto solid floor with room to
       spare, at any walking speed the knight can reach.

   Six sections run from the Cinder Gate to the Colossus Forge. The Foundry
   Colossus, its arena, the save, the events and the other twelve levels are
   untouched. Only level 3's geometry, enemies (foundry archetypes built on
   the existing enemy code), hazards and set dressing are replaced. */

(function () {
  'use strict';
  if (typeof getLevel !== 'function' || typeof GAME === 'undefined') return;
  if (typeof LEVELS === 'undefined' || !LEVELS[2]) return;

  const DEF = LEVELS[2];
  const GROUND = 300;
  const WIDTH = 6000;
  const ARENA_W = 520;
  const ARENA_START = WIDTH - ARENA_W;   // 5480
  const BOSS = DEF.boss;
  const BOSS_W = 42, BOSS_H = 56;        // BOSS_SIZE.caster

  const SECTIONS = [
    { id: 'cinder-gate', name: 'The Cinder Gate', from: 0, to: 1000 },
    { id: 'casting-yards', name: 'The Casting Yards', from: 1000, to: 2050 },
    { id: 'pouring-halls', name: 'The Pouring Halls', from: 2050, to: 3170 },
    { id: 'slagworks', name: 'The Slagworks', from: 3170, to: 4200 },
    { id: 'crucible-depths', name: 'The Crucible Depths', from: 4200, to: ARENA_START },
    { id: 'colossus-forge', name: 'The Colossus Forge', from: ARENA_START, to: WIDTH }
  ];

  const DOOR_SPOTS = [120, 1250, 2300, 3216, 4212];

  // ---------------------------------------------------------------- enemies
  // Six foundry archetypes, built on the existing enemy code. Each one borrows
  // the shipped AI of a base kind (melee husk, slamming brute, casting cultist)
  // and gets its own body, look, health and role. Nothing in entities.js is
  // changed: the wrappers below swap the type only for the AI tick.
  const FOUNDRY_ENEMIES = {
    // armored industrial guard: steady, hits hard, holds the walkways
    warden: { base: 'husk', w: 20, h: 28, hp: 50, dmg: 15, speed: 44, gold: 8, color: '#9aa3b2', accent: '#ff8a3d' },
    // small hot-zone scavenger: fast, fragile, comes in numbers and ambushes
    crawler: { base: 'husk', w: 18, h: 14, hp: 18, dmg: 9, speed: 98, gold: 4, color: '#6a3a2a', accent: '#ff9a3d' },
    // heavy creature of cooled and molten metal: slow, slams, sends waves
    slagborn: { base: 'brute', w: 30, h: 40, hp: 88, dmg: 21, speed: 26, gold: 12, color: '#4a3a36', accent: '#ff6a2b' },
    // fast mechanical hunter: runs down the corridors
    hound: { base: 'husk', w: 24, h: 16, hp: 26, dmg: 12, speed: 104, gold: 6, color: '#7a6a5c', accent: '#ff7a3d' },
    // large chained guardian: a wall of iron that must be rolled past
    laborer: { base: 'brute', w: 34, h: 44, hp: 105, dmg: 24, speed: 22, gold: 15, color: '#6c5548', accent: '#c8863a' },
    // furnace guardian of the deep halls: keeps its distance, hurls molten bolts
    keeper: { base: 'cultist', w: 20, h: 30, hp: 72, dmg: 16, speed: 30, gold: 16, color: '#8a4a2a', accent: '#ffb35c' }
  };

  if (typeof ENEMY_TYPES !== 'undefined') {
    for (const k in FOUNDRY_ENEMIES) {
      const t = FOUNDRY_ENEMIES[k];
      ENEMY_TYPES[k] = { w: t.w, h: t.h, hp: t.hp, dmg: t.dmg, speed: t.speed, color: t.color, accent: t.accent, gold: t.gold };
    }
  }

  if (typeof updateEnemy === 'function') {
    const baseUpdateEnemy = updateEnemy;
    updateEnemy = function (g, e, dt) {
      const spec = e && FOUNDRY_ENEMIES[e.type];
      if (!spec) return baseUpdateEnemy(g, e, dt);
      const real = e.type;
      e.type = spec.base;                 // the shipped AI only sees a base kind
      try { baseUpdateEnemy(g, e, dt); }
      finally { e.type = real; }
    };
  }

  let pendingHz = null;

  // ---------------------------------------------------------------- layout
  function buildFoundry() {
    const plats = [];
    const grounds = [];
    const solids = [];

    function floor(x1, x2) {
      const p = { x: x1, y: GROUND, w: x2 - x1, h: 74, g: true };
      plats.push(p);
      grounds.push(p);
      return p;
    }
    function block(x, y, w, h, kind) {
      const p = { x, y, w, h, kind: kind || 'iron' };
      plats.push(p);
      solids.push(p);
      return p;
    }
    const pier = (x, top, w, kind) => block(x, top, w, GROUND - top, kind || 'iron');
    const slab = (x, y, w, kind) => block(x, y, w, 14, kind || 'plate');

    function ledge(x, y, w) {
      const p = { x, y, w, h: 14, oneway: true, kind: 'ledge' };
      plats.push(p);
      return p;
    }
    function crumble(list, x, y, w) {
      const p = {
        x, y, w, h: 13, oneway: true, kind: 'crumble',
        crumble: { t: 0, wait: 0.55, gone: 0, respawn: 0 }
      };
      plats.push(p);
      list.push(p);
      return p;
    }
    function mover(list, x, y, w, ax, ay, period, ph) {
      const p = {
        x, y, w, h: 12, oneway: true, kind: 'mover',
        x0: x, y0: y, ax, ay, period, ph: ph || 0
      };
      plats.push(p);
      list.push(p);
      return p;
    }

    // world edges
    plats.push({ x: -80, y: -400, w: 80, h: H + 800, wall: true });
    plats.push({ x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true });

    // ================================================== S1 The Cinder Gate
    floor(0, 320);
    pier(170, 268, 48, 'iron');            // 32px step
    floor(350, 640);                       // 30px furnace channel
    pier(400, 270, 44, 'iron');            // 30px step
    slab(460, 264, 44, 'plate');           // 36px plate
    block(636, 272, 48, 14, 'bridge');     // broken bridge, span 1
    block(696, 272, 50, 14, 'bridge');     // span 2, 12px break
    floor(768, 1000);                      // 22px furnace channel
    // optional iron stair to the watch-furnace catwalk
    slab(800, 266, 44, 'iron');
    slab(868, 232, 44, 'iron');
    slab(926, 200, 70, 'catwalk');

    // ================================================== S2 The Casting Yards
    floor(1000, 1260);
    floor(1292, 1400);                     // 32px channel
    block(1400, 268, 48, 14, 'conveyor');  // conveyor span 1
    block(1458, 268, 52, 14, 'conveyor');  // span 2, 10px break
    floor(1520, 1760);                     // 10px drop from the conveyor
    floor(1792, 2030);                     // 32px channel
    // optional mould stair that crosses the channel and comes down on the far side
    pier(1010, 268, 40, 'mold');
    slab(1064, 234, 32, 'plate');
    slab(1108, 200, 60, 'catwalk');

    // ================================================== S3 The Pouring Halls
    floor(2062, 2360);                     // 32px channel
    floor(2392, 2720);                     // 32px channel
    block(2716, 268, 48, 14, 'bridge');    // pouring bridge, span 1
    block(2776, 236, 60, 14, 'bridge');    // span 2, raised, 12px break
    block(2836, 268, 56, 14, 'bridge');    // span 3, joined to span 2
    floor(2908, 3170);                     // 16px channel
    // pouring stair A
    pier(2100, 268, 48, 'iron');
    slab(2172, 234, 44, 'plate');
    slab(2222, 200, 58, 'gantry');
    // pouring stair B
    pier(2420, 266, 56, 'cauldron');
    slab(2500, 232, 46, 'cauldron');
    slab(2552, 198, 80, 'gantry');
    // last gantry: reached by the crucible lift
    slab(3010, 196, 64, 'catwalk');

    // ================================================== S4 The Slagworks
    floor(3200, 3420);                     // 30px channel
    floor(3454, 3720);                     // 34px channel
    block(3720, 272, 48, 14, 'slag');      // broken crossing, span 1
    block(3778, 240, 48, 14, 'slag');      // span 2, raised
    block(3836, 272, 56, 14, 'slag');      // span 3
    floor(3908, 4200);                     // 16px channel
    // slag stair A: climbs the slag stack and drops onto the next floor
    pier(3270, 268, 50, 'slag');
    slab(3336, 234, 44, 'slag');
    slab(3392, 198, 56, 'catwalk');
    // slag stair B
    pier(3500, 270, 44, 'rust');
    slab(3572, 236, 44, 'rust');
    slab(3630, 202, 64, 'catwalk');
    // slag stair C
    pier(3968, 266, 48, 'slag');
    slab(4040, 232, 44, 'slag');
    slab(4098, 198, 70, 'catwalk');

    // ================================================== S5 The Crucible Depths
    floor(4200, 4460);                     // 30px channel
    floor(4492, 4790);                     // 32px channel
    block(4786, 266, 44, 14, 'suspended'); // reservoir slab 1
    block(4848, 232, 44, 14, 'suspended'); // slab 2, 18px break
    block(4910, 198, 52, 14, 'suspended'); // slab 3, 18px break
    block(4980, 232, 48, 14, 'suspended'); // slab 4, 18px break
    block(5036, 266, 66, 14, 'suspended'); // slab 5, meets the far floor
    floor(5046, 5480);                     // runs to the forge gate
    // pillar stair
    pier(4224, 268, 40, 'pillar');
    slab(4288, 234, 40, 'pillar');
    slab(4342, 200, 56, 'catwalk');
    // furnace stair
    pier(4530, 270, 46, 'furnace');
    slab(4602, 236, 44, 'furnace');
    slab(4660, 202, 72, 'catwalk');
    // last furnace stair
    pier(5120, 266, 58, 'furnace');
    slab(5190, 232, 46, 'plate');
    slab(5250, 198, 70, 'catwalk');

    // ================================================== S6 The Colossus Forge
    floor(ARENA_START - 40, ARENA_START + ARENA_W + 140);
    ledge(ARENA_START + 50, 262, 104);
    ledge(ARENA_START + 390, 262, 104);

    // ---------------------------------------------------------------- hazards
    const hz = {
      theme: 'foundry',
      spikes: [], jets: [], rocks: [], blades: [], pools: [], crates: [],
      crumble: [], movers: [], seed: 6000
    };
    // cranes and lifts: optional routes, never the only way forward
    mover(hz.movers, 1812, 250, 56, 20, 0, 3.8, 0.4);   // casting crane
    mover(hz.movers, 2940, 250, 56, 0, 18, 3.8, 1.2);   // crucible lift

    // crumbling iron plates
    crumble(hz.crumble, 350, 258, 44);
    crumble(hz.crumble, 1530, 260, 42);
    crumble(hz.crumble, 3456, 260, 42);
    crumble(hz.crumble, 3916, 262, 44);

    // furnace vents, each with a warning glow before it fires
    for (const x of [520, 1980, 2350, 3712, 4730]) {
      hz.jets.push({ x, y: GROUND, period: 2.9 + (x % 7) * 0.11, t: (x % 5) * 0.4, on: 1.0, warn: 0.8 });
    }
    // loose iron castings dropping from the cranes
    for (const x of [565, 1584, 1710, 2158, 3466, 3930, 4776, 5110]) {
      hz.rocks.push({ x, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    }
    // molten metal pools, each with clear floor on both sides
    hz.pools.push({ x: 940, y: GROUND, w: 38, kind: 'lava' });
    hz.pools.push({ x: 1872, y: GROUND, w: 32, kind: 'lava' });
    hz.pools.push({ x: 2250, y: GROUND, w: 38, kind: 'lava' });
    hz.pools.push({ x: 2560, y: GROUND, w: 42, kind: 'lava' });
    hz.pools.push({ x: 3564, y: GROUND, w: 36, kind: 'lava' });
    hz.pools.push({ x: 4132, y: GROUND, w: 34, kind: 'lava' });
    hz.pools.push({ x: 4290, y: GROUND, w: 36, kind: 'lava' });
    hz.pools.push({ x: 4500, y: GROUND, w: 28, kind: 'lava' });
    hz.pools.push({ x: 5406, y: GROUND, w: 32, kind: 'lava' });
    // supply crates
    hz.crates.push({ x: 280, y: GROUND - 17, w: 18, h: 17, gold: 12 });
    hz.crates.push({ x: 1536, y: GROUND - 17, w: 18, h: 17, gold: 14 });
    hz.crates.push({ x: 2928, y: GROUND - 17, w: 18, h: 17, gold: 12 });
    hz.crates.push({ x: 4050, y: GROUND - 17, w: 18, h: 17, gold: 14 });
    hz.crates.push({ x: 4392, y: GROUND - 17, w: 18, h: 17, gold: 14 });
    hz.crates.push({ x: 5194, y: GROUND - 17, w: 18, h: 17, gold: 12 });

    // ---------------------------------------------------------------- enemies
    // 42 foundry foes. Every one stands on a surface the player can stand on.
    const enemySpawns = [
      // Cinder Gate: Wardens hold the floor, Crawlers swarm the iron
      { type: 'crawler', x: 300, y: GROUND },
      { type: 'warden', x: 378, y: GROUND },
      { type: 'warden', x: 600, y: GROUND },
      { type: 'crawler', x: 652, y: 272 },          // broken bridge
      { type: 'warden', x: 972, y: 200 },           // watch catwalk
      // Casting Yards: Hounds on the floor, Laborers by the moulds
      { type: 'warden', x: 1144, y: 200 },          // mould catwalk
      { type: 'warden', x: 1184, y: GROUND },
      { type: 'hound', x: 1320, y: GROUND },
      { type: 'warden', x: 1360, y: GROUND },
      { type: 'hound', x: 1470, y: 268 },           // conveyor span
      { type: 'laborer', x: 1660, y: GROUND },
      { type: 'laborer', x: 1920, y: GROUND },
      { type: 'warden', x: 2004, y: GROUND },
      // Pouring Halls: enemies on narrow walkways and the pouring bridge
      { type: 'warden', x: 2076, y: GROUND },
      { type: 'hound', x: 2216, y: GROUND },
      { type: 'warden', x: 2622, y: 198 },          // pouring gantry
      { type: 'laborer', x: 2640, y: GROUND },
      { type: 'warden', x: 2738, y: 268 },          // bridge span 1
      { type: 'hound', x: 2790, y: 236 },           // bridge span 2
      { type: 'warden', x: 2850, y: 268 },          // bridge span 3
      { type: 'laborer', x: 3036, y: GROUND },
      { type: 'warden', x: 3050, y: 196 },          // last gantry
      // Slagworks: Crawlers and Slagborn in the ruins, Hounds in the corridor
      { type: 'crawler', x: 3240, y: GROUND },
      { type: 'crawler', x: 3285, y: 268 },         // slag pier
      { type: 'hound', x: 3456, y: GROUND },        // narrow corridor
      { type: 'slagborn', x: 3600, y: GROUND },
      { type: 'warden', x: 3660, y: 202 },          // slag catwalk
      { type: 'crawler', x: 3734, y: 272 },         // broken crossing
      { type: 'warden', x: 3790, y: 240 },          // raised span
      { type: 'hound', x: 3850, y: 272 },           // broken crossing
      { type: 'crawler', x: 4020, y: GROUND },
      { type: 'hound', x: 4090, y: GROUND },
      { type: 'slagborn', x: 4136, y: 198 },        // catwalk guard
      // Crucible Depths: Keepers, stronger guardians, suspended slabs
      { type: 'keeper', x: 4340, y: GROUND },
      { type: 'laborer', x: 4578, y: GROUND },
      { type: 'slagborn', x: 4660, y: GROUND },
      { type: 'keeper', x: 4702, y: 202 },          // furnace catwalk
      { type: 'warden', x: 4800, y: 266 },          // reservoir slab 1
      { type: 'warden', x: 4990, y: 232 },          // reservoir slab 4
      { type: 'laborer', x: 5240, y: GROUND },
      { type: 'slagborn', x: 5300, y: GROUND },
      { type: 'keeper', x: 5290, y: 198 },          // last furnace catwalk
      { type: 'warden', x: 5382, y: GROUND }        // forge approach
    ];

    // ---------------------------------------------------------------- chests
    const chestSpots = [
      { x: 942, y: 180, opened: false },      // S1 watch catwalk
      { x: 1130, y: 182, opened: false },     // S2 mould catwalk
      { x: 2260, y: 182, opened: false },     // S3 pouring gantry
      { x: 2590, y: 180, opened: false },     // S3 cauldron gantry
      { x: 3028, y: 178, opened: false },     // S3 last gantry
      { x: 3406, y: 180, opened: false },     // S4 slag stack
      { x: 3642, y: 184, opened: false },     // S4 slag catwalk
      { x: 4112, y: 180, opened: false },     // S4 ruined catwalk
      { x: 4362, y: 182, opened: false },     // S5 pillar catwalk
      { x: 4678, y: 184, opened: false },     // S5 furnace catwalk
      { x: 5268, y: 180, opened: false }      // S5 last furnace catwalk
    ];

    // far background columns, drawn by the base renderer only when our own
    // foundry backdrop is not in use
    const deco = [];
    for (let x = 90; x < WIDTH - 100; x += 102) {
      const t = (x / 102) | 0;
      deco.push({
        x,
        type: t % 3 === 0 ? 'pillar' : 'arch',
        h: 80 + ((t * 43) % 100),
        w: 30 + ((t * 19) % 24)
      });
    }

    const boss = {
      name: BOSS.name, ai: BOSS.ai, color: BOSS.color,
      hp: BOSS.hp, dmg: BOSS.dmg, w: BOSS_W, h: BOSS_H,
      x: ARENA_START + 300, y: GROUND - BOSS_H,
      campaign: true
    };

    const lv = {
      index: 2,
      def: DEF,
      width: WIDTH,
      arenaStart: ARENA_START,
      arenaW: ARENA_W,
      groundY: GROUND,
      plats,
      grounds,
      solids,
      deco,
      spawn: { x: 44, y: GROUND - 40 },
      ember: { x: 3110, y: GROUND - 24, used: false },
      chestSpots,
      enemySpawns,
      gate: { x: WIDTH - 96, y: GROUND - 78 },
      boss,
      secretDoorSpots: DOOR_SPOTS.slice()
    };

    pendingHz = hz;
    lv.__hz3 = hz;
    return lv;
  }

  // ---------------------------------------------------------------- hooks
  const baseGetLevel = getLevel;
  getLevel = function (i) {
    if (i === 2) return buildFoundry();
    return baseGetLevel(i);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    let locked = false;
    if (i === 2 && window.__hz) {
      locked = true;
      window.__hz.disabled = true;
    }
    try {
      baseLoadLevel(i, fresh);
    } finally {
      if (locked) window.__hz.disabled = false;
    }
    if (i !== 2) return;
    const g = GAME;
    if (!g || !g.level) return;
    g.level.hz = pendingHz || null;
    g.level.__hv3 = true;

    const doors = DOOR_SPOTS.map(x => ({ x, y: GROUND, used: false, room: null }));
    g.level.secretDoors = doors;
    g.level.secretDoor = doors[0];
    if (g.run) {
      if (!g.run.secretMap) g.run.secretMap = {};
      g.run.secretMap[2] = doors;
      if (!g.run.secretRolled) g.run.secretRolled = {};
      g.run.secretRolled[2] = true;
    }
  };

  // ---------------------------------------------------------------- drawing
  function isDesigned(g) {
    return !!(g && g.level && g.levelIndex === 2 && g.level.__hv3 && g.level.hz);
  }
  function shade(hex, a) { return typeof hvShade === 'function' ? hvShade(hex, a) : hex; }
  function rgba(hex, a) { return typeof hvRgba === 'function' ? hvRgba(hex, a) : hex; }
  function glow(x, y, r, c, a) { if (typeof hvGlow === 'function') hvGlow(x, y, r, c, a); }
  function blob(x, y, rx, ry, a) { if (typeof hvShadowBlob === 'function') hvShadowBlob(x, y, rx, ry, a); }
  function vgrad(y0, y1, stops) {
    const gr = ctx.createLinearGradient(0, y0, 0, y1);
    for (const s of stops) gr.addColorStop(s[0], s[1]);
    return gr;
  }
  function disc(x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- the cavern roof: trusses, hangers and chains, parallax 0.05
  function drawFoundryRoof(g) {
    const p1 = g.cam.x * 0.05;
    rect(0, 0, W, 12, '#0c0706');
    rect(0, 10, W, 2, '#1c110d');
    rect(0, 22, W, 3, '#120a08');
    for (let i = -1; i * 72 < W + 72; i++) {
      const sx = i * 72 - (((p1 % 72) + 72) % 72);
      rect(sx, 12, 5, 16, '#150c0a');
      rect(sx + 1, 12, 1, 16, '#22130f');
      rect(sx - 14, 19, 33, 2, '#130b09');
      if ((i % 3 + 3) % 3 === 0) {
        const len = 26 + (((i % 7) + 7) % 7) * 8;
        for (let y = 24; y < 24 + len; y += 6) {
          rect(sx + 18, y, 2, 3, '#2b211c');
          rect(sx + 17, y + 3, 4, 2, '#201612');
        }
      }
    }
  }

  // ---- farthest depth: furnaces, smokestacks, bridges and chains, parallax 0.16
  function drawFoundryFar(g) {
    const ox = g.cam.x * 0.16;
    const SPAN = 720;
    const k0 = Math.floor(ox / SPAN);
    const t = g.time || 0;
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const bx = k * SPAN - ox;
      const s = ((k % 5) + 5) % 5;
      const body = '#160c0a', edge = '#24130e', deep = '#0d0706';
      rect(bx, 262, SPAN, 60, body);
      rect(bx, 262, SPAN, 2, edge);
      for (let rx = 0; rx < SPAN - 60; rx += 90) {
        const rh = 26 + (((k * 7 + rx) % 16) + 16) % 16;
        rect(bx + rx, 262 - rh, 62, rh, body);
        rect(bx + rx, 262 - rh, 62, 2, edge);
        rect(bx + rx + 60, 262 - rh + 6, 8, rh - 6, deep);
        if (((k + rx) % 2 + 2) % 2 === 0) {
          ctx.globalAlpha = 0.35 + Math.sin(t * 1.4 + rx) * 0.08;
          rect(bx + rx + 16, 262 - rh + 10, 8, 10, '#ff7a2b');
          rect(bx + rx + 36, 262 - rh + 12, 8, 8, '#ff9a3d');
          ctx.globalAlpha = 1;
          glow(bx + rx + 24, 262 - rh + 14, 26, '#ff7a2b', 0.10);
        }
      }
      if (s === 0) {
        // furnace tower with a molten mouth and a spout
        const tx = bx + 250;
        rect(tx, 108, 104, 200, body);
        rect(tx, 108, 104, 4, edge);
        rect(tx - 8, 132, 120, 6, edge);
        rect(tx - 6, 196, 116, 5, edge);
        for (let y = 144; y < 296; y += 24) rect(tx + 8, y, 88, 1, deep);
        rect(tx + 28, 214, 48, 56, deep);
        ctx.globalAlpha = 0.55 + Math.sin(t * 2.2 + k) * 0.12;
        rect(tx + 34, 232, 36, 32, '#ff6a1f');
        rect(tx + 40, 244, 24, 16, '#ffc06a');
        ctx.globalAlpha = 1;
        glow(tx + 52, 248, 74, '#ff7a2b', 0.22);
        ctx.globalAlpha = 0.22;
        rect(tx + 148, 150, 6, 150, '#ff7a2b');
        ctx.globalAlpha = 0.10;
        rect(tx + 142, 190, 18, 110, '#ffb35c');
        ctx.globalAlpha = 1;
        rect(tx + 62, 54, 16, 56, body);
        rect(tx + 60, 52, 20, 4, edge);
      } else if (s === 1) {
        // giant smokestacks and smoke
        for (let c = 0; c < 3; c++) {
          const cx2 = bx + 130 + c * 96, ch = 150 + c * 26;
          rect(cx2, 296 - ch, 26, ch, body);
          rect(cx2 - 3, 296 - ch, 32, 5, edge);
          rect(cx2 - 2, 296 - ch * 0.6, 30, 4, edge);
          rect(cx2 + 3, 296 - ch + 8, 3, ch - 12, deep);
          for (let p = 0; p < 5; p++) {
            const py = 296 - ch - 14 - p * 15 - ((t * 7 + c * 11) % 15);
            const px = cx2 + 13 + Math.sin(t * 0.7 + p + c) * (5 + p * 2);
            ctx.globalAlpha = 0.07 - p * 0.01;
            disc(px, py, 10 + p * 4, '#6a4a3a');
            ctx.globalAlpha = 1;
          }
        }
        rect(bx + 60, 196, 300, 5, edge);
        rect(bx + 60, 201, 3, 95, body);
        rect(bx + 357, 201, 3, 95, body);
      } else if (s === 2) {
        // distant iron bridge between two towers, with hanging chains
        const tx = bx + 90;
        rect(tx, 150, 70, 150, body);
        rect(tx, 150, 70, 4, edge);
        rect(tx + 12, 142, 46, 8, edge);
        ctx.globalAlpha = 0.45;
        rect(tx + 20, 176, 10, 14, '#ff7a2b');
        rect(tx + 40, 176, 10, 14, '#ff7a2b');
        rect(tx + 28, 214, 14, 20, '#ff8a3a');
        ctx.globalAlpha = 1;
        glow(tx + 35, 224, 30, '#ff7a2b', 0.12);
        rect(tx + 70, 188, 240, 5, body);
        rect(tx + 70, 188, 240, 1, edge);
        for (let z = 0; z < 240; z += 20) {
          rect(tx + 70 + z, 193, 2, 10, body);
          rect(tx + 70 + z + 4, 193, 16, 1, deep);
        }
        for (let z = 0; z < 240; z += 40) rect(tx + 70 + z, 160, 1, 28, deep);
        rect(tx + 310, 132, 58, 168, body);
        rect(tx + 310, 132, 58, 4, edge);
        for (let c = 0; c < 3; c++) {
          const chx = bx + 470 + c * 44, len = 70 + c * 32;
          for (let y = 0; y < len; y += 8) {
            rect(chx, y, 3, 4, body);
            rect(chx - 1, y + 4, 5, 2, deep);
          }
        }
      } else if (s === 3) {
        // slow gear wheel and a crane carrying a crucible
        const gx = bx + 180, gy = 196, rot = t * 0.15;
        ctx.save();
        ctx.translate(gx, gy);
        rect(-56, -6, 112, 8, body);
        for (let i = 0; i < 10; i++) {
          ctx.save();
          ctx.rotate(rot + i * Math.PI / 5);
          rect(-6, -62, 12, 14, body);
          rect(-4, -70, 8, 8, deep);
          ctx.restore();
        }
        disc(0, 0, 52, body);
        disc(0, 0, 40, deep);
        disc(0, 0, 14, body);
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate(rot + i * Math.PI / 4);
          rect(-4, -40, 8, 80, '#1e100c');
          ctx.restore();
        }
        ctx.restore();
        const cx3 = bx + 430;
        rect(cx3, 70, 8, 230, body);
        rect(cx3 - 20, 70, 190, 8, body);
        rect(cx3 - 20, 70, 190, 2, edge);
        rect(cx3 + 150, 78, 4, 80, '#3a2a22');
        rect(cx3 + 142, 158, 20, 10, body);
        ctx.globalAlpha = 0.10;
        rect(cx3 - 20, 78, 190, 150, '#ff7a2b');
        ctx.globalAlpha = 1;
        rect(cx3 + 132, 168, 40, 44, body);
        rect(cx3 + 130, 166, 44, 5, edge);
        ctx.globalAlpha = 0.6 + Math.sin(t * 3 + k) * 0.1;
        rect(cx3 + 138, 168, 28, 3, '#ff8a3a');
        ctx.globalAlpha = 1;
        glow(cx3 + 152, 170, 40, '#ff7a2b', 0.14);
      } else {
        // halls of industry, pipes, a molten run and a giant chain
        for (let c = 0; c < 3; c++) {
          const w = 200 - c * 46, h = 74 + c * 42;
          rect(bx + 120 + c * 16, 296 - h, w, h, body);
          rect(bx + 120 + c * 16, 296 - h, w, 3, edge);
          for (let rx = 10; rx < w - 10; rx += 26) rect(bx + 120 + c * 16 + rx, 296 - h + 8, 4, h - 10, deep);
        }
        ctx.globalAlpha = 0.5;
        rect(bx + 130, 288, 300, 3, '#ff7a2b');
        ctx.globalAlpha = 1;
        glow(bx + 280, 290, 90, '#ff7a2b', 0.14);
        const chx = bx + 470;
        for (let y = 0; y < 210; y += 10) {
          rect(chx, y, 5, 6, body);
          rect(chx - 2, y + 6, 9, 3, deep);
        }
      }
      rect(bx, 236, SPAN, 3, '#120a08');
      rect(bx + 40, 232, 3, 6, edge);
      rect(bx + 400, 232, 3, 6, edge);
    }
  }

  // ---- middle distance: smelting chambers, crucibles, machinery, parallax 0.36
  function drawFoundryMid(g) {
    const ox = g.cam.x * 0.36;
    const SPAN = 480;
    const k0 = Math.floor(ox / SPAN);
    const t = g.time || 0;
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const bx = k * SPAN - ox;
      const s = ((k % 3) + 3) % 3;
      const body = '#1d100c', edge = '#2c1810', deep = '#100908';
      rect(bx, 150, SPAN, 150, 'rgba(16,9,8,0.72)');
      for (let x = 0; x < SPAN; x += 60) rect(bx + x, 150, 2, 150, 'rgba(10,6,5,0.6)');
      rect(bx, 222, SPAN, 3, edge);
      for (const py of [158, 176]) {
        rect(bx, py, SPAN, 10, body);
        rect(bx, py, SPAN, 2, edge);
        rect(bx, py + 8, SPAN, 2, deep);
        for (let x = 20; x < SPAN; x += 120) {
          rect(bx + x, py - 2, 8, 14, '#27150f');
          rect(bx + x + 2, py + 3, 4, 4, '#3a2218');
        }
      }
      if (s === 0) {
        // massive smelting chamber with an arched glowing mouth
        rect(bx + 150, 96, 150, 204, body);
        rect(bx + 150, 96, 150, 4, edge);
        rect(bx + 142, 120, 166, 6, edge);
        rect(bx + 142, 190, 166, 5, edge);
        for (let y = 132; y < 296; y += 26) rect(bx + 158, y, 134, 1, deep);
        rect(bx + 196, 212, 58, 88, deep);
        ctx.globalAlpha = 0.55 + Math.sin(t * 2 + k) * 0.1;
        rect(bx + 204, 246, 42, 54, '#ff6a1f');
        rect(bx + 214, 264, 22, 36, '#ffc06a');
        ctx.globalAlpha = 1;
        glow(bx + 225, 280, 90, '#ff7a2b', 0.22);
        for (let z = 0; z < 5; z++) rect(bx + 204 + z * 10, 232, 3, 68, '#120a08');
      } else if (s === 1) {
        // giant crucible on chains, pouring molten metal
        const cx = bx + 230;
        for (let z = 0; z < 2; z++) {
          const lx = cx - 44 + z * 80;
          for (let y = 0; y < 132; y += 9) {
            rect(lx, y, 3, 5, body);
            rect(lx - 1, y + 5, 5, 2, deep);
          }
        }
        rect(cx - 56, 132, 112, 12, edge);
        rect(cx - 50, 144, 100, 66, body);
        rect(cx - 50, 144, 100, 4, edge);
        rect(cx - 44, 196, 88, 6, deep);
        rect(cx - 56, 204, 112, 6, edge);
        ctx.globalAlpha = 0.7 + Math.sin(t * 4 + k) * 0.15;
        rect(cx - 46, 142, 92, 3, '#ff8a3a');
        rect(cx + 40, 146, 5, 12, '#ffb35c');
        rect(cx + 43, 158, 3, 96, '#ff8a3a');
        ctx.globalAlpha = 0.25;
        rect(cx + 38, 158, 12, 110, '#ff7a2b');
        ctx.globalAlpha = 1;
        glow(cx + 44, 164, 44, '#ff7a2b', 0.2);
        glow(cx + 44, 254, 40, '#ff7a2b', 0.16);
        rect(cx + 10, 286, 88, 6, 'rgba(255,120,40,0.5)');
      } else {
        // enormous machinery: gears, pistons, a tall furnace stack and chains
        rect(bx + 60, 110, 70, 190, body);
        rect(bx + 60, 110, 70, 4, edge);
        rect(bx + 56, 140, 78, 5, edge);
        for (let y = 152; y < 296; y += 22) rect(bx + 66, y, 58, 1, deep);
        ctx.globalAlpha = 0.45;
        rect(bx + 76, 176, 12, 16, '#ff7a2b');
        rect(bx + 100, 176, 12, 16, '#ff7a2b');
        ctx.globalAlpha = 1;
        glow(bx + 94, 186, 44, '#ff7a2b', 0.14);
        for (let q = 0; q < 2; q++) {
          const gx = bx + 240 + q * 100, gy = 208 + q * 26, r = 44 - q * 12, rot = t * (q ? -0.5 : 0.35);
          ctx.save();
          ctx.translate(gx, gy);
          for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate(rot + i * Math.PI / 4);
            rect(-5, -r - 9, 10, 11, '#24140f');
            ctx.restore();
          }
          disc(0, 0, r, body);
          disc(0, 0, r - 12, deep);
          disc(0, 0, 7, '#2e1a12');
          ctx.restore();
        }
        for (let c = 0; c < 2; c++) {
          const chx = bx + 400 + c * 34, len = 90 + c * 50;
          for (let y = 0; y < len; y += 9) {
            rect(chx, y, 3, 5, body);
            rect(chx - 1, y + 5, 5, 2, deep);
          }
        }
      }
    }
    ctx.fillStyle = vgrad(250, 300, [[0, 'rgba(255,110,40,0)'], [1, 'rgba(255,110,40,0.12)']]);
    ctx.fillRect(0, 250, W, 50);
  }

  // ---- embers, sparks and heat bands in screen space
  function drawEmbers(g) {
    const t = g.time || 0;
    for (let b = 0; b < 3; b++) {
      const y = 236 + b * 22 + Math.sin(t * 0.9 + b) * 3;
      ctx.globalAlpha = 0.035 + Math.sin(t * 1.3 + b * 2) * 0.015;
      rect(0, y, W, 10, '#ff9a5c');
    }
    ctx.globalAlpha = 1;
    for (let k = 0; k < 46; k++) {
      const seed = (k * 977 + 13) % 1000;
      const sp = 14 + (seed % 23);
      const x = ((k * 149 + 40 + Math.sin(t * 0.6 + k) * 18) % (W + 40)) - 20;
      const y = H - ((seed * 3 + t * sp) % (H + 30));
      ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 2 + k * 1.7));
      const sz = k % 7 === 0 ? 2 : 1;
      rect(x, y, sz, sz, k % 3 === 0 ? '#ffd08a' : k % 3 === 1 ? '#ff8a3a' : '#c9a07a');
    }
    ctx.globalAlpha = 1;
  }

  // ---- world space, behind the platforms: iron walls, pipes, arches, gears
  function drawBackStructures(g) {
    const cam = g.cam.x, t = g.time || 0;
    const vx0 = cam * 0.62;
    ctx.save();
    ctx.translate(cam * 0.62, 0);
    const x0 = Math.floor((vx0 - 160) / 160) * 160;
    for (let x = x0; x < vx0 + W + 160; x += 160) {
      const k = Math.round(x / 160);
      const body = '#170d0a', rib = '#23140f', deep = '#0f0807';
      rect(x, 162, 156, 140, 'rgba(23,13,10,0.88)');
      rect(x, 162, 7, 140, rib);
      rect(x + 149, 162, 7, 140, rib);
      rect(x + 74, 162, 4, 140, rib);
      rect(x, 162, 156, 5, rib);
      rect(x, 230, 156, 4, deep);
      for (let ry = 176; ry < 296; ry += 34) {
        rect(x + 14, ry, 2, 2, '#3a2820');
        rect(x + 138, ry, 2, 2, '#3a2820');
      }
      const kindn = ((k % 4) + 4) % 4;
      if (kindn === 0) {
        rect(x + 10, 196, 136, 9, '#20120e');
        rect(x + 10, 196, 136, 2, '#311b13');
        rect(x + 10, 203, 136, 2, deep);
        rect(x + 20, 193, 7, 15, '#2a1711');
        rect(x + 110, 193, 7, 15, '#2a1711');
        disc(x + 64, 200, 8, '#2e1a12');
        disc(x + 64, 200, 3, deep);
      } else if (kindn === 1) {
        rect(x + 46, 214, 64, 88, deep);
        rect(x + 40, 208, 76, 8, '#2a1610');
        ctx.globalAlpha = 0.30 + Math.sin(t * 2.4 + k) * 0.08;
        rect(x + 54, 262, 48, 40, '#ff6a1f');
        ctx.globalAlpha = 0.18;
        rect(x + 62, 276, 32, 26, '#ffc06a');
        ctx.globalAlpha = 1;
        for (let z = 0; z < 4; z++) rect(x + 58 + z * 13, 244, 4, 58, '#120a08');
        glow(x + 78, 286, 60, '#ff7a2b', 0.18);
      } else if (kindn === 2) {
        const gx = x + 100, gy = 250, r = 34, rot = t * 0.25;
        ctx.save();
        ctx.translate(gx, gy);
        for (let i = 0; i < 9; i++) {
          ctx.save();
          ctx.rotate(rot + i * Math.PI * 2 / 9);
          rect(-4, -r - 8, 8, 10, '#24140f');
          ctx.restore();
        }
        disc(0, 0, r, '#1c100c');
        disc(0, 0, r - 11, deep);
        disc(0, 0, 6, '#2a1711');
        ctx.restore();
      } else {
        for (let c = 0; c < 2; c++) {
          const chx = x + 34 + c * 80, len = 90 + c * 40;
          for (let y = 40; y < 40 + len; y += 8) {
            rect(chx, y, 3, 5, '#33251f');
            rect(chx - 1, y + 5, 5, 2, '#221712');
          }
        }
        for (let ry = 150; ry < 300; ry += 10) rect(x + 96, ry, 22, 2, '#26170f');
        rect(x + 96, 150, 2, 150, '#2c1a12');
        rect(x + 116, 150, 2, 150, '#2c1a12');
      }
    }
    const p0 = Math.floor((vx0 - 160) / 320) * 320;
    for (let x = p0; x < vx0 + W + 160; x += 320) {
      rect(x + 120, 0, 18, GROUND, '#130b09');
      rect(x + 132, 0, 6, GROUND, '#22130f');
      rect(x + 112, 84, 34, 8, '#1e110d');
      rect(x + 112, 196, 34, 6, '#1e110d');
      for (let ry = 100; ry < 192; ry += 16) rect(x + 127, ry, 2, 2, '#3a2820');
    }
    ctx.restore();
  }

  // ---- the molten channels and the reservoir between the floors
  function drawChasmGlow(g) {
    const lv = g.level, cam = g.cam.x, t = g.time || 0;
    const gs = lv.grounds.slice().sort((a, b) => a.x - b.x);
    for (let k = 0; k + 1 < gs.length; k++) {
      const a = gs[k + 1].x, w = gs[k + 1].x - (gs[k].x + gs[k].w);
      if (w <= 0 || a + w < cam - 60 || a > cam + W + 60) continue;
      const deep = Math.min(80, 30 + w);
      ctx.fillStyle = vgrad(GROUND - 4, GROUND + deep, [[0, 'rgba(255,150,60,0.6)'], [0.3, 'rgba(232,88,24,0.34)'], [1, 'rgba(110,28,8,0)']]);
      ctx.fillRect(a - 2, GROUND - 4, w + 4, deep + 4);
      ctx.globalAlpha = 0.55 + Math.sin(t * 3 + k) * 0.15;
      rect(a, GROUND - 3, w, 2, '#ffd08a');
      ctx.globalAlpha = 1;
      for (let e = 0; e < 3; e++) {
        const ex = a + ((e * 37 + 11) % Math.max(1, w));
        const ey = GROUND - 8 - ((t * 22 + e * 19 + k * 7) % 44);
        ctx.globalAlpha = 0.6 - (GROUND - 8 - ey) / 90;
        rect(ex, ey, 1, 2, '#ffb35c');
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- iron rims around the molten pools
  function drawPoolFrames(g) {
    const lv = g.level, cam = g.cam.x;
    for (const p of lv.hz.pools) {
      if (p.x + p.w < cam - 40 || p.x > cam + W + 40) continue;
      rect(p.x - 6, p.y - 4, p.w + 12, 4, '#1b100c');
      rect(p.x - 6, p.y - 4, p.w + 12, 1, '#5a3826');
      rect(p.x - 3, p.y, 2, 5, '#140c09');
      rect(p.x + p.w + 1, p.y, 2, 5, '#140c09');
    }
  }

  // ---- platforms: every pixel of detail stays inside the collision box
  function ironBase(x, y, w, h, body, top, hi) {
    rect(x, y, w, h, body);
    rect(x, y, w, Math.min(3, h), top);
    rect(x, y, w, 1, hi);
    rect(x, y + h - 2, w, 2, 'rgba(0,0,0,0.45)');
    for (let rx = x + 4; rx < x + w - 2; rx += 12) rect(rx, y + Math.min(5, Math.max(2, h - 3)), 1, 1, 'rgba(255,190,120,0.16)');
  }
  function chainUp(x, y, c1, c2) {
    for (let cy = y; cy > -24; cy -= 7) {
      rect(x, cy - 7, 2, 4, c1 || '#3a2e28');
      rect(x - 1, cy - 3, 4, 2, c2 || '#2a1f1a');
    }
  }
  function drawPlatforms(g) {
    const lv = g.level, cam = g.cam.x, t = g.time || 0;
    for (const p of lv.plats) {
      if (p.wall || p.w <= 0 || p.h <= 0) continue;
      if (p.x + p.w < cam - 60 || p.x > cam + W + 60) continue;
      const x = p.x, y = p.y, w = p.w, h = p.h;
      if (p.oneway) {
        if (p.kind === 'ledge') {
          ironBase(x, y, w, h, '#221815', '#4e362c', '#b0764a');
          rect(x + 3, y - 12, 2, 12, '#2a1c18');
          rect(x + w - 5, y - 12, 2, 12, '#2a1c18');
          for (let k = 8; k < w - 6; k += 16) rect(x + k, y + 4, 2, 2, '#5a4032');
        } else if (p.kind === 'crumble') {
          const c = p.crumble || { t: 0 };
          ctx.save();
          if (c.t > 0) ctx.translate(Math.sin(t * 70) * 1.6, 0);
          ironBase(x, y, w, h, '#33221c', '#5a3d2e', '#c9853f');
          for (let k = 6; k < w - 4; k += 11) {
            rect(x + k, y + 2, 1, 4, '#0e0806');
            rect(x + k + 1, y + 6, 1, 4, '#0e0806');
            rect(x + k + 2, y + 10, 2, 2, '#0e0806');
          }
          ctx.globalAlpha = 0.35 + Math.sin(t * 5 + x) * 0.15;
          rect(x + 2, y + 1, w - 4, 1, '#ff8a3a');
          ctx.globalAlpha = 1;
          ctx.restore();
        } else if (p.kind === 'mover') {
          const cx = x + w / 2;
          rect(cx - 1, -40, 2, y + 34, '#342620');
          rect(cx - 4, y - 6, 8, 6, '#4a352c');
          rect(cx - 4, y - 6, 8, 1, '#7a5638');
          ironBase(x, y, w, h, '#2a1c17', '#5a3f2f', '#e09a4a');
          for (let k = 6; k < w - 4; k += 10) rect(x + k, y + 4, 2, Math.max(2, h - 7), 'rgba(0,0,0,0.35)');
          ctx.globalAlpha = 0.25 + Math.sin(t * 4 + x) * 0.08;
          rect(x + 2, y + h, w - 4, 3, '#ff8a3a');
          ctx.globalAlpha = 1;
        } else {
          ironBase(x, y, w, h, '#241a17', '#4a342b', '#a86a3c');
        }
        continue;
      }
      const kind = p.g ? 'ground' : (p.kind || 'iron');
      if (kind === 'ground') {
        ironBase(x, y, w, h, '#1a1110', '#3a2822', '#8a5634');
        for (let k = 30; k < w - 6; k += 40) rect(x + k, y + 3, 1, h - 5, 'rgba(0,0,0,0.35)');
        for (let k = 10; k < w - 8; k += 16) rect(x + k, y + 5, 2, 2, '#5a4032');
        const gr = ((Math.floor(x / 40) % 3) + 3) % 3;
        if (w >= 90 && gr === 1) {
          const vx = x + w * 0.5, vy = y + Math.min(18, h - 8);
          ctx.globalAlpha = 0.45 + Math.sin(t * 3 + x) * 0.15;
          rect(vx - 10, vy, 20, 3, '#ff7a2b');
          ctx.globalAlpha = 0.25;
          rect(vx - 16, vy - 2, 32, 7, '#ff9a3d');
          ctx.globalAlpha = 1;
          for (let z = -9; z <= 9; z += 6) rect(vx + z, vy, 1, 3, '#120a08');
        }
      } else if (kind === 'iron') {
        ironBase(x, y, w, h, '#261a16', '#4a342b', '#a86a3c');
        for (let k = 22; k < w - 4; k += 26) rect(x + k, y + 3, 1, h - 5, 'rgba(0,0,0,0.35)');
        rect(x, y + 6, w, 1, 'rgba(0,0,0,0.30)');
        for (let k = 8; k < w - 6; k += 20) rect(x + k, y + 8, 2, 2, '#5a4032');
      } else if (kind === 'plate') {
        ironBase(x, y, w, h, '#2b1e19', '#4e372e', '#b0764a');
        for (let k = 3; k < w - 4; k += 7) {
          rect(x + k, y + 5, 3, 1, 'rgba(0,0,0,0.35)');
          rect(x + k + 3, y + 9, 3, 1, 'rgba(0,0,0,0.35)');
        }
      } else if (kind === 'bridge') {
        ironBase(x, y, w, h, '#271b17', '#4e372e', '#b0764a');
        for (let k = 4; k < w - 6; k += 14) {
          rect(x + k, y + 3, 2, h - 6, 'rgba(0,0,0,0.4)');
          rect(x + k + 5, y + 3, 1, h - 6, '#3a2822');
        }
        rect(x + 2, y + h - 3, w - 4, 1, '#5a3d2c');
      } else if (kind === 'conveyor') {
        ironBase(x, y, w, h, '#1b1311', '#3a2a24', '#8a5a3a');
        const off = (t * 26) % 10;
        for (let k = -10 + off; k < w - 3; k += 10) {
          if (k >= 1) rect(x + k, y + 3, 3, 2, '#5a4032');
        }
        for (let k = 6; k < w - 4; k += 14) rect(x + k, y + h - 5, 5, 3, '#3d2c25');
        rect(x, y + 6, w, 1, 'rgba(0,0,0,0.35)');
      } else if (kind === 'mold') {
        ironBase(x, y, w, h, '#3b2a20', '#5c4230', '#8a6038');
        for (let k = 5; k < w - 10; k += 16) {
          rect(x + k, y + Math.min(8, h - 16), 8, 5, '#170e0b');
          rect(x + k, y + Math.min(8, h - 16), 8, 1, '#6a4a30');
        }
        for (let k = 2; k < w - 2; k += 8) rect(x + k, y + h - 6, 1, 4, 'rgba(0,0,0,0.3)');
      } else if (kind === 'cauldron') {
        ironBase(x, y, w, h, '#231816', '#57402f', '#c9873f');
        rect(x + 3, y + 6, w - 6, 2, '#6a4a30');
        rect(x + 3, y + 16, w - 6, 2, '#1a100d');
        ctx.globalAlpha = 0.3 + Math.sin(t * 4 + x) * 0.1;
        rect(x + 2, y + 1, w - 4, 1, '#ff8a3a');
        ctx.globalAlpha = 1;
        for (let k = 10; k < w - 6; k += 18) rect(x + k, y + 8, 2, 2, '#8a6038');
      } else if (kind === 'gantry') {
        ironBase(x, y, w, h, '#201613', '#4a342b', '#b0764a');
        for (let k = 4; k < w - 8; k += 16) {
          rect(x + k, y + 4, 1, h - 6, '#120c0a');
          rect(x + k + 8, y + 4, 1, h - 6, 'rgba(0,0,0,0.4)');
        }
      } else if (kind === 'slag') {
        ironBase(x, y, w, h, '#2a1f1c', '#463630', '#7a5a44');
        for (let k = 0; k < w - 4; k += 9) {
          const ch = 2 + (((k + x) % 3) + 3) % 3;
          rect(x + k, y, Math.min(7, w - k), Math.min(ch, h), '#3d2e27');
        }
        ctx.globalAlpha = 0.35 + Math.sin(t * 2.6 + x * 0.3) * 0.15;
        for (let k = 8; k < w - 6; k += 21) rect(x + k, y + 4, 4, 1, '#ff7a2b');
        ctx.globalAlpha = 1;
      } else if (kind === 'rust') {
        ironBase(x, y, w, h, '#33201a', '#58382a', '#9a5a30');
        for (let k = 4; k < w - 3; k += 9) {
          rect(x + k, y + 3, 2, h - 6, 'rgba(180,90,40,0.35)');
          rect(x + k + 4, y + 6, 1, Math.max(2, h - 14), 'rgba(0,0,0,0.35)');
        }
      } else if (kind === 'suspended') {
        chainUp(x + 4, y, '#3d3029', '#2a201c');
        chainUp(x + w - 6, y, '#3d3029', '#2a201c');
        ironBase(x, y, w, h, '#221816', '#4e382d', '#c07a3f');
        rect(x, y + 4, 4, h - 5, '#3a2820');
        rect(x + w - 4, y + 4, 4, h - 5, '#3a2820');
        for (let k = 10; k < w - 8; k += 12) rect(x + k, y + 8, 2, 2, '#5a4032');
        ctx.globalAlpha = 0.22 + Math.sin(t * 3 + x) * 0.07;
        rect(x + 2, y + h, w - 4, 3, '#ff8a3a');
        ctx.globalAlpha = 1;
      } else if (kind === 'pillar') {
        ironBase(x, y, w, h, '#251a17', '#45312a', '#9a6a44');
        rect(x, y, w, 6, '#45312a');
        rect(x, y, w, 1, '#b0764a');
        for (let k = 5; k < w - 3; k += 6) rect(x + k, y + 7, 1, h - 9, 'rgba(0,0,0,0.32)');
        rect(x, y + h - 7, w, 5, '#1a110f');
      } else if (kind === 'furnace') {
        ironBase(x, y, w, h, '#2a1a15', '#54372a', '#c0703a');
        rect(x, y + 7, w, 2, 'rgba(0,0,0,0.35)');
        rect(x, y + 24, w, 2, 'rgba(0,0,0,0.3)');
        const gx0 = x + Math.round(w * 0.5);
        const vh = Math.min(20, h - 14);
        if (vh >= 10) {
          rect(gx0 - 9, y + 9, 18, vh, '#120806');
          ctx.globalAlpha = 0.75 + Math.sin(t * 5 + x) * 0.2;
          rect(gx0 - 6, y + 12, 12, vh - 4, '#ff7a2b');
          rect(gx0 - 3, y + 15, 6, Math.max(2, vh - 9), '#ffd08a');
          ctx.globalAlpha = 1;
          rect(gx0 - 2, y + 9, 1, vh, '#120806');
          rect(gx0 + 2, y + 9, 1, vh, '#120806');
          glow(gx0, y + 14, 26, '#ff7a2b', 0.22);
        }
        for (let k = 8; k < w - 6; k += 18) rect(x + k, y + h - 8, 2, 2, '#5a4032');
      } else if (kind === 'catwalk') {
        ironBase(x, y, w, h, '#1c1412', '#4e362c', '#d08a4a');
        for (let k = 1; k < w - 1; k += 3) rect(x + k, y + 2, 1, Math.max(2, Math.min(5, h - 4)), 'rgba(0,0,0,0.36)');
        rect(x, y + h - 4, w, 1, 'rgba(0,0,0,0.4)');
        for (let k = 10; k < w - 4; k += 28) rect(x + k, y + 4, 2, 2, '#6a4a34');
      } else {
        ironBase(x, y, w, h, '#261a16', '#4a342b', '#a86a3c');
      }
    }
  }

  // ---- hooks
  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    if (!isDesigned(g)) return;
    ctx.fillStyle = vgrad(0, H, [[0, '#080403'], [0.35, '#150a07'], [0.7, '#2a120b'], [1, '#160906']]);
    ctx.fillRect(0, 0, W, H);
    const gg = ctx.createRadialGradient(W * 0.5, 262, 10, W * 0.5, 262, 420);
    gg.addColorStop(0, 'rgba(255,120,40,0.20)');
    gg.addColorStop(0.5, 'rgba(200,70,20,0.07)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, W, H);
    drawFoundryRoof(g);
    drawFoundryFar(g);
    drawFoundryMid(g);
    drawEmbers(g);
  };

  const baseDrawPlats = drawPlats;
  drawPlats = function (g) {
    if (!isDesigned(g)) return baseDrawPlats(g);
    drawBackStructures(g);
    drawChasmGlow(g);
    drawPoolFrames(g);
    drawPlatforms(g);
  };

  // ---- foundry enemies: one sprite per archetype, then the shared health pip
  function drawFoundryEnemy(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const col = hurt ? '#ffffff' : e.color;
    const acc = hurt ? '#ffffff' : e.accent;
    const face = e.face || 1;
    const t = g.time || 0;
    const wind = e.state === 'wind' || e.state === 'slam' || e.state === 'cast';
    blob(x + e.w / 2, y + e.h, e.w * 0.55, 2.2, 0.32);
    ctx.save();
    ctx.translate(x + (face > 0 ? 0 : e.w), y);
    ctx.scale(face, 1);

    if (e.type === 'warden') {
      // armored industrial guard: riveted cuirass, plated helm, tower shield
      rect(4, 18, 5, 9, '#3b3f4a');
      rect(4, 26, 6, 2, '#15171c');
      rect(11, 18, 5, 9, '#333742');
      rect(11, 26, 6, 2, '#15171c');
      rect(3, 8, 14, 11, col);
      rect(3, 8, 14, 2, shade(col, 0.28));
      rect(3, 16, 14, 3, shade(col, -0.32));
      rect(9, 10, 2, 8, shade(col, -0.25));
      rect(4, 12, 12, 1, rgba('#000000', 0.25));
      rect(11, 12, 3, 3, acc);
      glow(12.5, 13.5, 8, acc, 0.25);
      rect(1, 7, 5, 4, '#5a5f6b');
      rect(1, 7, 5, 1, '#8f96a4');
      rect(15, 7, 5, 4, '#5a5f6b');
      rect(15, 7, 5, 1, '#8f96a4');
      rect(6, 1, 10, 8, col);
      rect(6, 1, 10, 2, shade(col, 0.3));
      rect(8, 4, 8, 2, '#0d0f14');
      rect(11, 4, 2, 2, acc);
      rect(14, 4, 2, 2, acc);
      glow(13, 5, 9, acc, 0.22);
      rect(9, 0, 4, 2, '#6a4026');
      ctx.save();
      ctx.translate(10, 14);
      ctx.rotate(wind ? -0.6 : e.state === 'swing' ? 0.8 : 0.15);
      rect(0, -1, 10, 2, '#6a5a4a');
      rect(9, -3, 4, 6, '#8a7a66');
      rect(9, -3, 4, 1, '#b8a890');
      ctx.restore();
      // tower shield on the leading arm
      rect(13, 9, 7, 16, '#4d3a2e');
      rect(13, 9, 7, 2, '#7a5a40');
      rect(15, 13, 3, 3, '#8a6a4a');
      rect(14, 20, 5, 1, '#33241c');
      rect(19, 9, 1, 16, '#2a1c16');
      if (wind) {
        ctx.globalAlpha = 0.16;
        rect(12, 3, 10, 22, acc);
        ctx.globalAlpha = 1;
      }
    } else if (e.type === 'crawler') {
      // cinder crawler: low ember bug with hot vents along its back
      const wk = Math.sin((e.anim || 0) * 26) * 1.5;
      for (let k = 0; k < 3; k++) {
        const lx = 4 + k * 4, a = (k % 2 ? wk : -wk);
        rect(lx, 9, 1, 5 + a, '#2a1a14');
        rect(lx + 8, 9, 1, 5 - a, '#2a1a14');
      }
      rect(3, 4, 11, 7, col);
      rect(3, 4, 11, 2, shade(col, 0.25));
      rect(5, 8, 8, 2, shade(col, -0.3));
      rect(5, 2, 2, 2, acc);
      rect(9, 1, 2, 3, acc);
      rect(12, 2, 2, 2, acc);
      glow(9, 3, 12, acc, 0.28 + Math.sin(t * 6 + e.x) * 0.06);
      rect(12, 5, 5, 5, shade(col, 0.1));
      rect(16, 7, 2, 2, '#2a1a14');
      rect(16, 4, 2, 2, '#2a1a14');
      rect(14, 6, 2, 1, '#ffd76a');
      glow(15, 6, 6, '#ffb35c', 0.2);
      if (wind) {
        ctx.globalAlpha = 0.18;
        rect(13, 3, 6, 8, acc);
        ctx.globalAlpha = 1;
      }
    } else if (e.type === 'slagborn') {
      // slagborn: hulking carapace of cooled slag with molten seams
      const hv = wind ? -3 : 0;
      rect(8, 30, 6, 10, '#2e211d');
      rect(7, 38, 8, 2, '#160f0d');
      rect(17, 30, 6, 10, '#2a1e1a');
      rect(16, 38, 8, 2, '#160f0d');
      rect(5, 12, 20, 19, col);
      rect(5, 12, 20, 3, shade(col, 0.2));
      rect(5, 26, 20, 5, shade(col, -0.35));
      rect(7, 16, 7, 5, shade(col, 0.1));
      rect(16, 15, 6, 6, shade(col, 0.06));
      rect(10, 23, 9, 4, shade(col, -0.15));
      rect(8, 19, 12, 1, acc);
      rect(6, 22, 7, 1, acc);
      rect(15, 21, 8, 1, acc);
      ctx.globalAlpha = 0.55 + Math.sin(t * 5 + e.x * 0.1) * 0.2;
      rect(11, 17, 3, 1, '#ffd08a');
      rect(17, 24, 3, 1, '#ffd08a');
      ctx.globalAlpha = 1;
      glow(14, 21, 18, acc, 0.22);
      rect(11, 4, 9, 9, shade(col, 0.12));
      rect(11, 4, 9, 2, shade(col, 0.3));
      rect(13, 8, 2, 2, '#ffcf7a');
      rect(17, 8, 2, 2, '#ffcf7a');
      glow(16, 9, 9, acc, 0.3);
      rect(13, 11, 5, 1, '#1a0f0c');
      rect(6, 8, 3, 5, '#3a2c27');
      rect(10, 9, 3, 4, '#33251f');
      rect(16, 8, 3, 5, '#3a2c27');
      rect(23, 14 + hv, 7, 14, shade(col, -0.08));
      rect(22, 26 + hv, 9, 8, shade(col, 0.05));
      rect(24, 28 + hv, 2, 2, acc);
      rect(27, 30 + hv, 2, 2, acc);
      rect(1, 15, 6, 12, shade(col, -0.2));
      rect(1, 25, 7, 6, shade(col, -0.12));
      if (wind) {
        ctx.globalAlpha = 0.20;
        rect(-6, e.h - 9, e.w + 20, 10, acc);
        ctx.globalAlpha = 1;
      }
    }

    else if (e.type === 'hound') {
      // bellows hound: mechanical hunter with a furnace vent on its back
      const run = Math.sin((e.anim || 0) * 24);
      rect(4, 10, 2, 6 + run, '#33271f');
      rect(8, 10, 2, 6 - run, '#33271f');
      rect(15, 10, 2, 6 - run, '#33271f');
      rect(18, 10, 2, 6 + run, '#33271f');
      rect(4, 15, 3, 1, '#1a1210');
      rect(18, 15, 3, 1, '#1a1210');
      rect(3, 5, 14, 6, col);
      rect(3, 5, 14, 2, shade(col, 0.25));
      rect(4, 10, 12, 2, shade(col, -0.35));
      rect(7, 3, 5, 2, '#2a1c16');
      rect(8, 4, 3, 1, acc);
      glow(9.5, 4, 10, acc, 0.25 + Math.sin(t * 7 + e.x) * 0.07);
      rect(1, 3, 3, 2, '#3d2e24');
      rect(0, 1, 2, 3, '#2e221c');
      rect(16, 4, 7, 5, shade(col, 0.12));
      rect(17, 8, 6, 2, shade(col, -0.25));
      rect(22, 6, 2, 2, '#1a1210');
      rect(22, 9, 2, 1, '#1a1210');
      rect(20, 5, 2, 2, '#ffcf7a');
      glow(21, 6, 7, acc, 0.3);
      rect(5, 3, 1, 3, '#c08a4a');
      rect(10, 2, 1, 4, '#c08a4a');
      rect(14, 3, 1, 3, '#c08a4a');
      if (wind) {
        ctx.globalAlpha = 0.2;
        rect(17, 2, 8, 10, acc);
        ctx.globalAlpha = 1;
      }
    } else if (e.type === 'laborer') {
      // chainbound laborer: masked giant, chain harness and broken shackles
      const bob = wind ? -2 : 0;
      rect(10, 32, 7, 12, '#33241d');
      rect(9, 41, 9, 3, '#170f0c');
      rect(20, 32, 7, 12, '#2e201a');
      rect(19, 41, 9, 3, '#170f0c');
      rect(7, 12, 22, 21, col);
      rect(7, 12, 22, 3, shade(col, 0.22));
      rect(7, 28, 22, 5, shade(col, -0.35));
      rect(9, 17, 18, 2, '#3a2a22');
      rect(9, 17, 1, 12, '#3a2a22');
      rect(26, 17, 1, 12, '#3a2a22');
      for (let k = 0; k < 6; k++) {
        rect(9 + k * 3, 21 + (k % 2), 3, 2, '#8a8578');
        rect(9 + k * 3, 21 + (k % 2), 3, 1, '#c9c2b0');
      }
      rect(16, 24, 5, 5, '#7a7468');
      rect(18, 25, 1, 2, '#1a1410');
      rect(17, 27, 3, 1, '#1a1410');
      rect(14, 3, 9, 10, '#4a4038');
      rect(14, 3, 9, 2, '#6a5e52');
      rect(15, 6, 7, 2, '#0d0a08');
      rect(16, 6, 2, 2, acc);
      rect(20, 6, 2, 2, acc);
      glow(19, 7, 9, acc, 0.25);
      rect(17, 10, 3, 2, '#120c0a');
      for (let k = 0; k < 4; k++) {
        rect(8 - k, 10 - k * 4, 3, 3, '#8a8578');
        rect(8 - k, 10 - k * 4, 3, 1, '#c9c2b0');
        rect(27 + k, 10 - k * 4, 3, 3, '#8a8578');
        rect(27 + k, 10 - k * 4, 3, 1, '#c9c2b0');
      }
      rect(27, 15 + bob, 7, 16, shade(col, -0.05));
      rect(26, 28 + bob, 8, 8, shade(col, 0.06));
      rect(25, 32 + bob, 9, 3, '#7a7468');
      rect(25, 32 + bob, 9, 1, '#c9c2b0');
      for (let k = 0; k < 3; k++) rect(29 - k, 36 + bob + k * 3, 3, 2, '#8a8578');
      rect(1, 16, 7, 14, shade(col, -0.2));
      rect(1, 28, 8, 7, shade(col, -0.1));
      if (wind) {
        ctx.globalAlpha = 0.2;
        rect(-6, e.h - 10, e.w + 18, 11, acc);
        ctx.globalAlpha = 1;
      }
    } else if (e.type === 'keeper') {
      // furnace keeper: ember-robed guardian with a crucible staff
      const hem = Math.sin(t * 2.4 + e.x) * 1;
      rect(4, 11, 11, 17, shade(col, -0.2));
      rect(4, 11, 11, 2, col);
      rect(5, 25, 9, 4, shade(col, -0.42));
      rect(6 + hem, 28, 3, 2, shade(col, -0.5));
      rect(11 - hem, 28, 3, 2, shade(col, -0.5));
      rect(5, 20, 9, 1, acc);
      rect(6, 23, 7, 1, rgba(acc, 0.6));
      rect(5, 2, 9, 11, shade(col, -0.05));
      rect(6, 1, 7, 2, col);
      rect(7, 5, 6, 6, '#3a2a1c');
      rect(8, 6, 1, 2, '#ffcf7a');
      rect(11, 6, 1, 2, '#ffcf7a');
      glow(10, 7, 10, acc, 0.28);
      rect(8, 9, 4, 1, '#120c08');
      rect(15, 6, 2, 23, '#4a3424');
      rect(15, 6, 1, 23, '#6a4a32');
      rect(13, 2, 7, 5, '#2e2018');
      rect(13, 2, 7, 1, '#5a4030');
      const bowl = 3 + Math.sin(t * 6 + e.x) * 0.8 + (e.state === 'cast' ? 3 : 0);
      rect(14, 1, 5, 2, '#ffd08a');
      glow(16.5, 2, 8 + bowl * 2, acc, 0.45);
      disc(16.5, 1, bowl * 0.45, '#ffe2b0');
      if (e.state === 'cast') {
        ctx.globalAlpha = 0.55;
        for (let i = 0; i < 5; i++) {
          const a = t * 3 + i * 1.257;
          rect(16 + Math.cos(a) * 8, 2 + Math.sin(a) * 8, 2, 2, acc);
        }
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
    const frac = clamp(e.hp / e.maxHp, 0, 1);
    if (frac < 1) {
      rect(x, y - 7, e.w, 2, 'rgba(4,5,9,0.85)');
      rect(x, y - 7, e.w * frac, 2, '#c94a3a');
      rect(x, y - 7, e.w * frac, 1, 'rgba(255,180,160,0.6)');
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (!e || e.dead) return;
    if (!FOUNDRY_ENEMIES[e.type]) return baseDrawEnemy(g, e);
    drawFoundryEnemy(g, e);
  };

  // ---------------------------------------------------------------- test API
  window.__level3 = {
    get designed() { return !!(GAME.level && GAME.level.__hv3); },
    get width() { return WIDTH; },
    get arenaStart() { return ARENA_START; },
    sections: () => SECTIONS.map(s => ({ id: s.id, name: s.name, from: s.from, to: s.to })),
    build: buildFoundry,
    enemies: () => Object.keys(FOUNDRY_ENEMIES),
    get gaps() {
      const lv = GAME.level;
      if (!lv || !lv.grounds) return [];
      const gs = lv.grounds.slice().sort((a, b) => a.x - b.x);
      const out = [];
      for (let k = 0; k + 1 < gs.length; k++) {
        const w = gs[k + 1].x - (gs[k].x + gs[k].w);
        if (w > 0) out.push({ x: gs[k].x + gs[k].w, w });
      }
      return out;
    },
    get spawns() { return (GAME.enemies || []).map(e => ({ type: e.type, x: Math.round(e.x), y: Math.round(e.y) })); },
    get doors() { return (GAME.level && GAME.level.secretDoors) ? GAME.level.secretDoors.map(d => d.x) : []; },
    get blocks() {
      const lv = GAME.level;
      if (!lv || !lv.plats) return [];
      return lv.plats
        .filter(p => !p.wall && !p.g && !p.oneway)
        .map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h, kind: p.kind }));
    },
    get hazardCounts() {
      const hz = GAME.level && GAME.level.hz;
      if (!hz) return null;
      return {
        movers: hz.movers.length, crumble: hz.crumble.length, rocks: hz.rocks.length,
        blades: hz.blades.length, spikes: hz.spikes.length, crates: hz.crates.length,
        pools: hz.pools.length, jets: hz.jets.length
      };
    }
  };
})();
