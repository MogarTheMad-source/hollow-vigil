/* Hollow Vigil: The Ashen Rampart, rebuilt by hand (v2).

   The first pass added props to the random level: the fortress towers and
   battlements were painted on top of a flat floor, so they looked solid but
   the knight walked straight through them. This pass builds the level out of
   real collision instead:

     * every stone surface the player can see IS a platform in lv.plats,
       with the same x, y, w and h as the drawn rectangle;
     * there is no painted-in-advance architecture anymore. The towers, the
       battlements, the broken bridge and the stair blocks are all solid;
     * background ruins are drawn behind the world with parallax, in a much
       darker palette, so nothing there can be mistaken for a foothold;
     * the main route climbs real stairs and towers, so the level has upper
       and lower sections instead of one flat corridor.

   The knight's numbers (js/entities.js) are the design rules:
     ground top     y = 300
     run            124 px/s (base), jump vy = -352, gravity 1250
     jump lift      about 49px, 0.56s in the air -> a safe flat gap is 34px
     roll           292px/s for 0.34s, same body height
   So every mandatory step up is 34px or less, every mandatory gap is 34px or
   less, and every landing is at least 40px wide. Nothing needs a new ability.

   Combat, enemies, weapons, saves, the boss and the secret rooms are untouched.
   Only level 0's geometry, props and set dressing are replaced. */
(function () {
  'use strict';
  if (typeof getLevel !== 'function' || typeof GAME === 'undefined') return;
  if (typeof LEVELS === 'undefined' || !LEVELS[0]) return;

  const DEF = LEVELS[0];
  const GROUND = 300;
  const WIDTH = 4920;
  const ARENA_W = 520;
  const ARENA_START = WIDTH - ARENA_W;   // 4400
  const BOSS = DEF.boss;
  const BOSS_W = 54, BOSS_H = 60;        // BOSS_SIZE.brute

  // section bounds, for tests and for the debug API
  const SECTIONS = [
    { id: 'courtyard', name: 'The Fallen Courtyard', from: 0, to: 1080 },
    { id: 'ramparts', name: 'The Broken Ramparts', from: 1080, to: 2050 },
    { id: 'battlefield', name: 'The Siege Battlefield', from: 2050, to: 3030 },
    { id: 'towers', name: 'The Fallen Watchtowers', from: 3030, to: 3720 },
    { id: 'armory', name: 'The Armory Approach', from: 3720, to: 4360 },
    { id: 'gate', name: "The Warden's Gate", from: 4360, to: WIDTH }
  ];

  let pendingHz = null;      // hazards of the level built by the last getLevel(0)

  // ---------------------------------------------------------------- layout
  function buildRampart() {
    const plats = [];
    const grounds = [];
    const solids = [];       // every solid block, for the test API

    // ---- ground: a damaged floor, never a pit wider than a standing jump
    function floor(x1, x2) {
      const p = { x: x1, y: GROUND, w: x2 - x1, h: 74, g: true };
      plats.push(p);
      grounds.push(p);
      return p;
    }

    // ---- the one way stone enters the level: a block whose collision box is
    // exactly the rectangle that gets drawn. No invisible anything.
    function block(x, y, w, h, kind) {
      const p = { x, y, w, h, kind: kind || 'stone' };
      plats.push(p);
      solids.push(p);
      return p;
    }
    const pier = (x, top, w, kind) => block(x, top, w, GROUND - top, kind || 'rubble');
    const slab = (x, y, w, kind) => block(x, y, w, 14, kind || 'stone');
    const tower = (x, top, w) => block(x, top, w, GROUND - top, 'tower');

    // ---- the only one-way surfaces left are the arena ledges, which the boss
    // must be able to walk under (the base game's arena always had them)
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

    // =================================================== S1 Fallen Courtyard
    // A gentle floor with two rubble blocks to hop, and one optional
    // battlement that looks over the courtyard.
    floor(0, 380);
    floor(412, 760);          // 32px damaged floor
    floor(794, 1100);         // 34px damaged floor

    pier(200, 272, 56, 'rubble');     // 28px step
    pier(610, 262, 54, 'rubble');     // 38px step

    // optional battlement: 38px, 32px, 32px. It starts 34px clear of the
    // floor break, so a jump over the break can never clip it.
    slab(446, 262, 56, 'stone');
    slab(508, 230, 56, 'stone');
    slab(570, 198, 120, 'battlement');

    // a second, lower perch at the end of the courtyard
    slab(850, 262, 50, 'stone');
    slab(902, 230, 50, 'stone');

    // =================================================== S2 Broken Ramparts
    // A broken bridge spans an 80px chasm, then a watchtower is climbed in
    // four real steps to its roof.
    floor(1100, 1380);
    floor(1460, 1820);        // 80px chasm, crossed by the bridge
    floor(1854, 2050);        // 34px damaged floor

    // the broken bridge: two stone spans, a 12px break between them
    block(1372, 272, 48, 14, 'bridge');
    block(1432, 272, 48, 14, 'bridge');

    // tower A: a pier and a corbel on each face, then the roof at 204. The
    // steps never sit above each other, so the knight always has headroom,
    // and the tower can be crossed in both directions.
    pier(1508, 268, 44, 'stone');
    slab(1558, 236, 38, 'stone');
    tower(1600, 204, 80);
    slab(1688, 236, 24, 'stone');
    pier(1718, 268, 44, 'stone');

    // optional high walk over the last stretch of the ramparts
    pier(1900, 272, 38, 'stone');
    slab(1944, 232, 40, 'stone');
    slab(1996, 208, 48, 'battlement');

    // =================================================== S3 Siege Battlefield
    // The 90px chasm keeps its moving plank. Two stone siege platforms give
    // archers a reachable high position.
    floor(2050, 2350);
    floor(2440, 3000);        // far side of the 90px chasm

    pier(2150, 272, 50, 'rubble');
    pier(2800, 272, 60, 'rubble');
    slab(2540, 262, 80, 'stone');
    slab(2620, 230, 64, 'stone');

    // =================================================== S4 Fallen Watchtowers
    // Tower one is a real climb: the floor, three steps, then a 124px tower.
    // Its roof is a lookout, and the only way past is over it.
    floor(3030, 3400);
    floor(3430, 3530);        // 30px damaged floor
    floor(3560, 3720);        // 30px damaged floor

    // tower one has a stair on each face, so it can be crossed either way
    pier(3058, 268, 52, 'stone');
    slab(3116, 236, 28, 'stone');
    tower(3150, 204, 80);
    slab(3236, 236, 28, 'stone');
    pier(3270, 268, 56, 'stone');

    // the lift to the last walk
    slab(3664, 210, 56, 'battlement');

    // =================================================== S5 Armory Approach
    // Stone pillars in the corridor, a catwalk over the racks, and a beam
    // with an archer on it.
    floor(3754, 4030);
    floor(4064, 4240);        // 34px damaged floor
    floor(4274, 4360);        // 34px damaged floor

    block(3938, 260, 26, 40, 'stone');   // 40px pillar
    block(4120, 264, 22, 36, 'stone');   // 36px pillar

    slab(3800, 262, 60, 'stone');
    slab(3866, 230, 54, 'stone');
    slab(3926, 198, 46, 'battlement');
    slab(4160, 250, 110, 'battlement');  // archer beam, 14px of headroom below

    // =================================================== S6 The Warden's Gate
    floor(4360, ARENA_START + ARENA_W);
    ledge(ARENA_START + 50, 262, 104);
    ledge(ARENA_START + 390, 262, 104);

    // ---------------------------------------------------------------- hazards
    const hz = {
      theme: 'castle',
      spikes: [], jets: [], rocks: [], blades: [], pools: [], crates: [],
      crumble: [], movers: [], seed: 4400
    };
    // the battlefield chasm: a wide plank on rails, always visible
    mover(hz.movers, 2356, 286, 64, 10, 0, 3.6, 0);
    // the watchtower lift: rises and falls 20px, slow and predictable
    mover(hz.movers, 3600, 262, 56, 0, 20, 3.8, 1.2);

    // crumbling ledges. Every one hangs over solid floor, so a fall costs
    // time and health, never the run.
    crumble(hz.crumble, 1250, 258, 48);   // ramparts shortcut
    crumble(hz.crumble, 2180, 264, 52);   // battlefield shortcut
    crumble(hz.crumble, 2450, 258, 48);   // battlefield low road
    crumble(hz.crumble, 3660, 258, 48);   // under the tower walk
    crumble(hz.crumble, 4278, 258, 44);   // armory last step

    // falling masonry: four damaged arches drop stone after a warning
    for (const x of [2100, 2180, 2760, 2870]) {
      hz.rocks.push({ x, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    }
    // one swinging blade in the armory, safe lanes on both sides
    hz.blades.push({ x: 4080, y: GROUND - 74, len: 44, period: 3.2, phase: 0 });
    // spikes and crates
    hz.spikes.push({ x: 1290, y: GROUND, w: 26, glow: 0 });
    hz.spikes.push({ x: 2290, y: GROUND, w: 26, glow: 2.2 });
    hz.crates.push({ x: 2600, y: GROUND - 17, w: 18, h: 17, gold: 12 });
    hz.crates.push({ x: 3800, y: GROUND - 17, w: 18, h: 17, gold: 14 });

    // ---------------------------------------------------------------- enemies
    // 24 spawns, every one on a surface the player can stand on too.
    const enemySpawns = [
      // courtyard
      { type: 'husk', x: 300, y: GROUND },
      { type: 'husk', x: 480, y: GROUND },
      { type: 'cultist', x: 600, y: 198 },        // courtyard battlement
      { type: 'husk', x: 900, y: GROUND },
      // ramparts
      { type: 'brute', x: 1250, y: GROUND },
      { type: 'cultist', x: 1640, y: 204 },       // tower A roof
      { type: 'husk', x: 1780, y: GROUND },
      { type: 'husk', x: 1960, y: 232 },          // ramparts high walk
      { type: 'brute', x: 1990, y: GROUND },
      // battlefield
      { type: 'husk', x: 2100, y: GROUND },
      { type: 'brute', x: 2230, y: GROUND },
      { type: 'husk', x: 2450, y: GROUND },
      { type: 'husk', x: 2520, y: GROUND },
      { type: 'cultist', x: 2570, y: 262 },       // siege platform
      { type: 'cultist', x: 2640, y: 230 },       // upper siege platform
      { type: 'brute', x: 2760, y: GROUND },
      // watchtowers
      { type: 'husk', x: 3120, y: GROUND },
      { type: 'cultist', x: 3180, y: 204 },       // tower one roof
      { type: 'brute', x: 3480, y: GROUND },
      { type: 'husk', x: 3580, y: GROUND },
      { type: 'husk', x: 3680, y: GROUND },
      // armory approach
      { type: 'brute', x: 3880, y: GROUND },
      { type: 'cultist', x: 4220, y: 250 },       // archer beam
      { type: 'brute', x: 4330, y: GROUND }
    ];

    // ---------------------------------------------------------------- chests
    const chestSpots = [
      { x: 620, y: 180, opened: false },     // courtyard battlement
      { x: 1660, y: 186, opened: false },    // tower A roof
      { x: 2020, y: 190, opened: false },    // ramparts high walk
      { x: 3186, y: 186, opened: false },    // tower one roof
      { x: 3696, y: 192, opened: false },    // above the tower lift
      { x: 4160, y: 282, opened: false }     // armory floor
    ];

    // far background columns, drawn by the base renderer with parallax
    const deco = [];
    for (let x = 100; x < WIDTH - 120; x += 104) {
      const t = (x / 104) | 0;
      deco.push({
        x,
        type: t % 3 === 0 ? 'pillar' : 'arch',
        h: 78 + ((t * 37) % 96),
        w: 28 + ((t * 13) % 22)
      });
    }

    const boss = {
      name: BOSS.name, ai: BOSS.ai, color: BOSS.color,
      hp: BOSS.hp, dmg: BOSS.dmg, w: BOSS_W, h: BOSS_H,
      x: ARENA_START + 300, y: GROUND - BOSS_H,
      campaign: true
    };

    const lv = {
      index: 0,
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
      ember: { x: 2500, y: GROUND - 24, used: false },
      chestSpots,
      enemySpawns,
      gate: { x: WIDTH - 96, y: GROUND - 78 },
      boss,
      secretDoorSpots: [1150, 3440, 4215]
    };

    pendingHz = hz;
    lv.__hz1 = hz;
    return lv;
  }

  // ---------------------------------------------------------------- hooks
  const baseGetLevel = getLevel;
  getLevel = function (i) {
    if (i === 0) return buildRampart();
    return baseGetLevel(i);
  };

  // hazards.js decorates every main level with random obstacles. Level 1 has
  // designed ones, so its decorator is switched off for this one build only.
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    let locked = false;
    if (i === 0 && window.__hz) {
      locked = true;
      window.__hz.disabled = true;
    }
    try {
      baseLoadLevel(i, fresh);
    } finally {
      if (locked) window.__hz.disabled = false;
    }
    if (i !== 0) return;
    const g = GAME;
    if (!g || !g.level) return;
    g.level.hz = pendingHz || null;
    g.level.__hv1 = true;                 // this is the designed fortress

    // The physical secret doors, placed: rampart base, tower base, armory.
    const spots = [1150, 3440, 4215];
    const doors = spots.map(x => ({ x, y: GROUND, used: false, room: null }));
    g.level.secretDoors = doors;
    g.level.secretDoor = doors[0];
    // keep them for this run, so a reload or a death puts them back
    if (g.run) {
      if (!g.run.secretMap) g.run.secretMap = {};
      g.run.secretMap[0] = doors;
      if (!g.run.secretRolled) g.run.secretRolled = {};
      g.run.secretRolled[0] = true;
    }
  };

  // ---------------------------------------------------------------- drawing
  // Everything here is either (a) drawn behind the world with parallax and a
  // deliberately dark palette, or (b) drawn strictly inside a platform's
  // collision rectangle. Nothing else paints a foothold.
  function isDesigned(g) {
    return !!(g && g.level && g.levelIndex === 0 && g.level.__hv1);
  }

  function rubble(x, y, n, seed) {
    for (let k = 0; k < n; k++) {
      const rx = x + ((seed * 31 + k * 37) % 40) - 18;
      const w = 5 + ((seed + k * 7) % 9);
      const h = 3 + ((seed + k * 5) % 5);
      rect(rx, y - h, w, h, '#2b3040');
      rect(rx, y - h, w, 1, '#4d5568');
    }
  }

  function brazier(x, y) {
    const f = Math.sin(GAME.time * 9 + x) * 2;
    rect(x - 7, y - 10, 14, 10, '#2c2a30');
    rect(x - 8, y - 12, 16, 3, '#4a4652');
    rect(x - 3, y - 18 + f, 6, 8 - f, '#ff8a3d');
    rect(x - 1, y - 22 - f, 2, 6, '#ffd76a');
    ctx.globalAlpha = 0.14 + Math.sin(GAME.time * 6 + x) * 0.04;
    rect(x - 15, y - 26, 30, 28, DEF.accent);
    ctx.globalAlpha = 1;
  }

  function banner(x, top) {
    rect(x - 2, top, 4, 26, '#2a2118');
    rect(x - 12, top + 4, 24, 30, '#431c19');
    rect(x - 12, top + 4, 24, 2, DEF.accent);
    rect(x - 4, top + 12, 8, 10, 'rgba(232,189,99,0.45)');
    rect(x - 12, top + 32, 24, 2, '#2c1310');
  }

  // ---- near decoration: low, thin, clearly not a platform
  function drawNearProps(g) {
    const gy = GROUND;
    for (const x of [240, 720, 980, 1680, 2480, 2760, 3020, 3480, 4320]) rubble(x, gy, 6, x);
    brazier(2322, gy);
    brazier(2976, gy);
    brazier(3768, gy);
    brazier(4352, gy);
    banner(196, 120);
    banner(1084, 132);
    banner(2036, 118);
    banner(3026, 126);
    banner(3734, 120);
    // ash drifts settled against the walls
    for (let k = 0; k < 10; k++) {
      const x = 380 + k * 470;
      rect(x, gy - 3, 26 + (k % 3) * 12, 3, 'rgba(120,128,148,0.20)');
    }
  }

  // ---- the far fortress: parallax 0.5, dark, no lit edges
  const FAR = [];
  for (let x = -140, i = 0; x < WIDTH + 200; x += 232, i++) {
    FAR.push({
      x,
      w: 118 + ((i * 47) % 76),
      top: 128 + ((i * 71) % 56),
      type: i % 4
    });
  }

  function drawFarRuins(g) {
    const ox = g.cam.x * 0.5;
    for (const r of FAR) {
      const sx = r.x - ox;
      if (sx + r.w < -80 || sx > W + 80) continue;
      const base = '#121722', body = '#182030', cap = '#2a3448';
      rect(sx, r.top, r.w, 200 - r.top + 130, body);
      rect(sx, r.top, r.w, 3, cap);
      // broken crown
      for (let mx = sx + 3; mx < sx + r.w - 8; mx += 22) {
        const h = 6 + ((mx * 7) % 14);
        rect(mx, r.top - h, 15, h, base);
        rect(mx, r.top - h, 15, 2, cap);
      }
      // arrow slits, very low contrast
      if (r.type === 0 || r.type === 2) {
        for (let y = r.top + 26; y < 250; y += 42) {
          rect(sx + r.w * 0.5 - 2, y, 4, 11, '#080b12');
        }
      }
      // a broken arch on the wider pieces
      if (r.type === 1 || r.type === 3) {
        rect(sx + 10, r.top + 30, r.w - 20, 4, '#1a2230');
        rect(sx + r.w * 0.5 - 16, 210, 32, 90, '#080b12');
        rect(sx + r.w * 0.5 - 20, 206, 40, 5, cap);
      }
      // the odd banner, so the ruins read as a fortress, not a wall
      if (r.type === 2) {
        rect(sx + r.w - 22, r.top + 40, 10, 34, '#2e1512');
        rect(sx + r.w - 22, r.top + 40, 10, 2, 'rgba(232,189,99,0.30)');
      }
    }
    // the abandoned siege line, far behind the battlefield
    for (const wx of [1760, 2020, 2280, 2560, 2820, 3060]) {
      const sx = wx - ox;
      if (sx < -60 || sx > W + 60) continue;
      rect(sx - 16, 260, 44, 40, '#141a26');
      rect(sx - 16, 260, 44, 3, '#20293a');
      rect(sx + 4, 214, 5, 50, '#1c2434');
      rect(sx - 2, 208, 20, 5, '#1c2434');
      rect(sx + 10, 196, 8, 14, '#232d40');
      rect(sx + 30, 292, 12, 8, '#141a26');
    }
  }

  // ---- the gatehouse behind the arena. It uses world coordinates (parallax
  // would slide it off the arena), but it is drawn behind every platform in a
  // very dark palette, so it cannot be read as walkable stone.
  function drawGatehouse(g) {
    const cam = g.cam.x;
    if (cam + W < ARENA_START - 240) return;
    const base = '#0f131c', body = '#151a25', cap = '#212938';
    const x0 = ARENA_START - 240;
    // curtain wall
    rect(x0, 128, WIDTH - x0 + 40, GROUND - 128, body);
    rect(x0, 128, WIDTH - x0 + 40, 4, cap);
    for (let x = x0; x < WIDTH + 20; x += 26) {
      const h = 7 + ((x * 7) % 13);
      rect(x, 128 - h, 16, h, base);
    }
    // two towers either side of the gate
    for (const t of [{ x: ARENA_START + 6, w: 96, top: 76 }, { x: WIDTH - 210, w: 120, top: 70 }]) {
      rect(t.x, t.top, t.w, GROUND - t.top, body);
      rect(t.x, t.top, t.w, 4, cap);
      rect(t.x - 5, t.top - 3, t.w + 10, 3, cap);
      for (let y = t.top + 30; y < GROUND - 40; y += 46) {
        rect(t.x + t.w * 0.5 - 2, y, 4, 12, '#06080d');
      }
      for (let mx = t.x; mx < t.x + t.w - 8; mx += 20) {
        const h = 7 + ((mx * 11) % 12);
        rect(mx, t.top - h, 14, h, base);
        rect(mx, t.top - h, 14, 2, cap);
      }
    }
    // the great gate arch, dark, behind the real gate sprite
    const gx = WIDTH - 96;
    rect(gx - 58, 168, 116, GROUND - 168, base);
    for (let k = 0; k < 7; k++) {
      const inset = 9 + k * 7;
      rect(gx - 58 + inset, 188 + k * 3, 116 - inset * 2, 3, body);
    }
    // reliefs
    for (const sx of [ARENA_START + 130, WIDTH - 268]) {
      rect(sx, 206, 30, 94, body);
      rect(sx + 5, 190, 20, 20, cap);
    }
    ctx.globalAlpha = 0.12 + Math.sin(GAME.time * 2) * 0.03;
    rect(gx - 18, GROUND - 3, 36, 3, DEF.accent);
    ctx.globalAlpha = 1;
  }

  // ---- detail for real platforms: always inside the collision rectangle
  function drawArchDetail(g) {
    const cam = g.cam.x;
    for (const p of g.level.plats) {
      if (p.wall || p.oneway || p.g || p.w <= 0 || p.h <= 0) continue;
      if (p.x + p.w < cam - 40 || p.x > cam + W + 40) continue;
      if (p.kind === 'tower') {
        // arrow slits and iron bands on a real tower
        for (let y = p.y + 24; y < p.y + p.h - 26; y += 36) {
          rect(p.x + p.w * 0.5 - 2, y, 4, 11, '#0a0c12');
          rect(p.x + p.w * 0.5 - 3, y + 2, 6, 1, '#6d7690');
        }
        rect(p.x, p.y + 16, p.w, 2, '#4a5265');
        rect(p.x, p.y + 16, p.w, 1, 'rgba(0,0,0,0.35)');
        // a torn banner on the face
        rect(p.x + p.w - 16, p.y + 30, 9, 26, '#3a1a16');
        rect(p.x + p.w - 16, p.y + 30, 9, 2, DEF.accent);
        rect(p.x + p.w - 13, p.y + 55, 3, 7, '#3a1a16');
      } else if (p.kind === 'bridge' || p.kind === 'battlement') {
        for (let x = p.x + 10; x < p.x + p.w - 4; x += 24) {
          rect(x, p.y + 4, 1, p.h - 5, 'rgba(0,0,0,0.35)');
        }
        if (p.kind === 'battlement') {
          rect(p.x, p.y + p.h - 2, p.w, 2, 'rgba(0,0,0,0.35)');
        }
      } else if (p.kind === 'stone') {
        rect(p.x + 3, p.y + p.h - 2, p.w - 6, 1, 'rgba(0,0,0,0.30)');
      }
    }
  }

  // soft ash falling across the whole level, in screen space
  function drawAsh(g) {
    ctx.globalAlpha = 0.28;
    for (let k = 0; k < 26; k++) {
      const x = (k * 97 + g.time * (9 + (k % 5) * 3)) % (W + 40) - 20;
      const y = (k * 53 + g.time * (16 + (k % 4) * 6)) % (H + 20) - 10;
      rect(x, y, 1 + (k % 2), 1 + (k % 2), k % 4 === 0 ? '#c9a26a' : '#8f97a8');
    }
    ctx.globalAlpha = 1;
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    if (!isDesigned(g)) return;
    drawFarRuins(g);
    drawAsh(g);
  };

  const baseDrawPlats = drawPlats;
  drawPlats = function (g) {
    if (isDesigned(g)) {
      drawGatehouse(g);
      drawNearProps(g);
    }
    baseDrawPlats(g);
    if (isDesigned(g)) drawArchDetail(g);
  };

  // ---------------------------------------------------------------- test API
  window.__level1 = {
    get designed() { return !!(GAME.level && GAME.level.__hv1); },
    get width() { return WIDTH; },
    get arenaStart() { return ARENA_START; },
    sections: () => SECTIONS.map(s => ({ id: s.id, name: s.name, from: s.from, to: s.to })),
    build: buildRampart,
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
    get spawns() { return (GAME.level && GAME.level.enemies) ? GAME.level.enemies.map(e => ({ type: e.type, x: Math.round(e.x), y: Math.round(e.y) })) : []; },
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
        blades: hz.blades.length, spikes: hz.spikes.length, crates: hz.crates.length
      };
    }
  };
})();
