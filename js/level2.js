/* Hollow Vigil: The Weeping Catacombs, rebuilt as real geometry (v1).

   Level 2 is now a designed burial complex instead of the generated corridor.
   It follows the Level 1 rules exactly:

     * every stone surface the player can see IS a platform in lv.plats;
     * background scenery is drawn behind the world with parallax, in a dark
       palette, so nothing there can be mistaken for a foothold;
     * the main route uses real steps and gaps that the knight's own numbers
       allow: ground top y = 300, run 124 px/s, jump vy = -352, gravity 1250.
       A jump lifts the feet about 49px and a safe flat gap is 34px, so every
       mandatory step is 34px or less and every landing is at least 40px wide.

   The level runs: entrance, flood, bone cathedral, prison, kings' rest and the
   Sentinel's chamber. Combat, enemies, weapons, saves, events and the boss are
   untouched; only level 1's geometry, props and set dressing are replaced. */
(function () {
  'use strict';
  if (typeof getLevel !== 'function' || typeof GAME === 'undefined') return;
  if (typeof LEVELS === 'undefined' || !LEVELS[1]) return;

  const DEF = LEVELS[1];
  const GROUND = 300;
  const WIDTH = 5400;
  const ARENA_W = 520;
  const ARENA_START = WIDTH - ARENA_W;   // 4880
  const BOSS = DEF.boss;
  const BOSS_W = 54, BOSS_H = 60;        // BOSS_SIZE.brute

  const SECTIONS = [
    { id: 'entrance', name: 'The Mourning Entrance', from: 0, to: 950 },
    { id: 'flood', name: 'The Mourning Flood', from: 950, to: 1900 },
    { id: 'cathedral', name: 'The Bone Cathedral', from: 1900, to: 3050 },
    { id: 'prison', name: 'The Forgotten Prison', from: 3050, to: 3950 },
    { id: 'kings', name: "The Kings' Rest", from: 3950, to: ARENA_START },
    { id: 'sentinel', name: "The Sentinel's Chamber", from: ARENA_START, to: WIDTH }
  ];

  const DOOR_SPOTS = [620, 2680, 4180];

  let pendingHz = null;

  // ---------------------------------------------------------------- layout
  function buildCatacombs() {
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
      const p = { x, y, w, h, kind: kind || 'stone' };
      plats.push(p);
      solids.push(p);
      return p;
    }
    const pier = (x, top, w, kind) => block(x, top, w, GROUND - top, kind || 'rubble');
    const slab = (x, y, w, kind) => block(x, y, w, 14, kind || 'stone');
    const tower = (x, top, w) => block(x, top, w, GROUND - top, 'tower');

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

    // ================================================== S1 Mourning Entrance
    // Narrow corridor floors, two fallen blocks to climb, and one burial
    // niche reached by three short steps.
    floor(0, 340);
    floor(372, 700);          // 32px crack
    floor(734, 984);          // 34px crack
    floor(1018, 1250);        // 34px crack

    pier(150, 272, 48, 'rubble');       // 28px step
    pier(770, 272, 50, 'rubble');

    // the first niche: ground, 266, 232, 198, built clear of the crack
    slab(440, 266, 60, 'stone');
    slab(516, 232, 60, 'stone');
    slab(592, 198, 60, 'tomb');

    // ================================================== S2 Mourning Flood
    // An 80px flooded chasm crossed by two broken spans, then sunken
    // walkways over standing water.
    floor(1330, 1620);
    floor(1654, 2116);        // 34px crack before the bone stair        // 34px crack

    block(1244, 272, 48, 14, 'bridge');
    block(1300, 272, 44, 14, 'bridge');

    pier(1420, 272, 46, 'rubble');
    slab(1500, 262, 70, 'stone');
    slab(1700, 262, 70, 'stone');
    slab(1786, 228, 70, 'stone');

    // ================================================== S3 Bone Cathedral
    // A large chamber: a real stair on a bone tower, a bone bridge overhead,
    // and a second bridge that climbs to a high walk.
    floor(2150, 2520);        // 34px crack
    floor(2554, 2900);        // 34px crack
    floor(2934, 3320);        // 34px crack

    pier(2200, 272, 40, 'bone');
    slab(2256, 238, 40, 'bone');
    tower(2312, 204, 80);
    slab(2408, 238, 40, 'stone');
    block(2450, 272, 44, 28, 'stone');   // low tomb block, clear of the chasm edge

    slab(2600, 266, 38, 'stone');
    slab(2654, 232, 96, 'bonebridge');

    // ================================================== S4 Forgotten Prison
    // Tight cells: floor-standing pillars to hop, a barred catwalk, and a
    // short climb beside the collapsed passage.
    floor(3350, 3620);        // 30px crack
    floor(3654, 3984);        // 34px crack

    block(3090, 272, 30, 28, 'stone');      // step up to the cell pillar
    block(3136, 268, 26, 32, 'pillar');
    block(3196, 270, 24, 30, 'stone');
    block(3220, 268, 22, 32, 'pillar');
    slab(3390, 266, 40, 'stone');   // step, clear of the chasm edge
    slab(3450, 232, 80, 'stone');   // barred catwalk, clear of the drop
    block(3700, 268, 24, 32, 'pillar');
    slab(3800, 266, 40, 'stone');

    // ================================================== S5 The Kings' Rest
    // Royal tombs as steps, a gold-trimmed high walk, and a treasure shelf
    // over the last stretch.
    floor(3984, 4230);        // 34px crack
    floor(4284, 4520);        // 54px vault gap        // 34px crack
    floor(4554, 4880);        // 34px crack

    pier(4020, 272, 60, 'tomb');
    slab(4096, 240, 64, 'tomb');
    slab(4176, 208, 64, 'tomb');
    pier(4320, 268, 46, 'stone');
    slab(4380, 234, 56, 'stone');
    slab(4620, 272, 74, 'tomb');
    slab(4714, 240, 74, 'tomb');
    slab(4808, 208, 60, 'tomb');

    // ================================================== S6 Sentinel's Chamber
    floor(ARENA_START, ARENA_START + ARENA_W);
    ledge(ARENA_START + 50, 262, 104);
    ledge(ARENA_START + 390, 262, 104);

    // ---------------------------------------------------------------- hazards
    const hz = {
      theme: 'crypt',
      spikes: [], jets: [], rocks: [], blades: [], pools: [], crates: [],
      crumble: [], movers: [], seed: 5400
    };
    // flooded stair: a slow stone lift beside the water
    mover(hz.movers, 1150, 250, 56, 0, 18, 3.8, 1.2);
    // cathedral ferry over the deep aisle
    mover(hz.movers, 2730, 286, 60, 12, 0, 3.4, 0);

    // crumbling bone ledges, each above solid floor
    crumble(hz.crumble, 520, 258, 48);
    crumble(hz.crumble, 1460, 258, 52);
    crumble(hz.crumble, 2100, 264, 52);
    crumble(hz.crumble, 3480, 258, 48);
    crumble(hz.crumble, 4560, 258, 44);

    // falling masonry from the vaulted ceiling
    for (const x of [1960, 2620, 3600]) {
      hz.rocks.push({ x, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    }
    // one swinging censer-chain in the prison
    hz.blades.push({ x: 3200, y: GROUND - 74, len: 44, period: 3.2, phase: 0 });
    // bone spikes
    hz.spikes.push({ x: 840, y: GROUND, w: 26, glow: 0 });
    hz.spikes.push({ x: 3750, y: GROUND, w: 26, glow: 2.2 });
    // standing flood water
    hz.pools.push({ x: 1060, y: GROUND, w: 52, kind: 'poison' });
    hz.pools.push({ x: 1830, y: GROUND, w: 56, kind: 'poison' });
    // burial crates
    hz.crates.push({ x: 900, y: GROUND - 17, w: 18, h: 17, gold: 12 });
    hz.crates.push({ x: 3880, y: GROUND - 17, w: 18, h: 17, gold: 14 });

    // ---------------------------------------------------------------- enemies
    // 26 spawns. Every one stands on a surface the player can stand on too.
    const enemySpawns = [
      // entrance
      { type: 'husk', x: 200, y: GROUND },
      { type: 'husk', x: 470, y: GROUND },
      { type: 'cultist', x: 610, y: 198 },        // burial niche
      { type: 'husk', x: 600, y: GROUND },
      // flood
      { type: 'husk', x: 1100, y: GROUND },
      { type: 'brute', x: 1420, y: GROUND },
      { type: 'cultist', x: 1520, y: 262 },       // sunken walkway
      { type: 'husk', x: 1800, y: 228 },          // upper causeway
      // cathedral
      { type: 'husk', x: 2200, y: GROUND },
      { type: 'cultist', x: 2340, y: 204 },       // bone tower roof
      { type: 'husk', x: 2400, y: GROUND },
      { type: 'husk', x: 2700, y: 232 },          // bone bridge
      { type: 'cultist', x: 2820, y: 300 },       // flooded nave floor
      { type: 'brute', x: 2860, y: 300 },         // flooded nave floor
      // prison
      { type: 'husk', x: 3150, y: GROUND },
      { type: 'brute', x: 3145, y: 268 },         // cell pillar
      { type: 'cultist', x: 3490, y: 232 },       // barred catwalk
      { type: 'husk', x: 3550, y: GROUND },
      { type: 'brute', x: 3710, y: 268 },         // collapsed passage
      // kings' rest
      { type: 'brute', x: 4030, y: 272 },         // royal tomb step
      { type: 'husk', x: 4120, y: 240 },
      { type: 'cultist', x: 4210, y: 208 },       // royal high walk
      { type: 'husk', x: 4400, y: 234 },
      { type: 'brute', x: 4700, y: GROUND },
      // sentinel's chamber approach
      { type: 'cultist', x: 4830, y: 208 },       // treasure shelf
      { type: 'husk', x: 4850, y: GROUND }
    ];

    // ---------------------------------------------------------------- chests
    const chestSpots = [
      { x: 610, y: 180, opened: false },     // burial niche
      { x: 1810, y: 210, opened: false },    // flood causeway
      { x: 2700, y: 214, opened: false },    // bone bridge
      { x: 3490, y: 214, opened: false },    // prison catwalk
      { x: 4200, y: 190, opened: false },    // royal high walk
      { x: 4830, y: 190, opened: false }     // treasure shelf
    ];

    // far background columns, drawn by the base renderer with parallax
    const deco = [];
    for (let x = 80; x < WIDTH - 100; x += 96) {
      const t = (x / 96) | 0;
      deco.push({
        x,
        type: t % 3 === 0 ? 'pillar' : 'arch',
        h: 84 + ((t * 41) % 104),
        w: 30 + ((t * 17) % 26)
      });
    }

    const boss = {
      name: BOSS.name, ai: BOSS.ai, color: BOSS.color,
      hp: BOSS.hp, dmg: BOSS.dmg, w: BOSS_W, h: BOSS_H,
      x: ARENA_START + 300, y: GROUND - BOSS_H,
      campaign: true
    };

    const lv = {
      index: 1,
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
      ember: { x: 2700, y: GROUND - 24, used: false },
      chestSpots,
      enemySpawns,
      gate: { x: WIDTH - 96, y: GROUND - 78 },
      boss,
      secretDoorSpots: DOOR_SPOTS.slice()
    };

    pendingHz = hz;
    lv.__hz2 = hz;
    return lv;
  }

  // ---------------------------------------------------------------- hooks
  const baseGetLevel = getLevel;
  getLevel = function (i) {
    if (i === 1) return buildCatacombs();
    return baseGetLevel(i);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    let locked = false;
    if (i === 1 && window.__hz) {
      locked = true;
      window.__hz.disabled = true;
    }
    try {
      baseLoadLevel(i, fresh);
    } finally {
      if (locked) window.__hz.disabled = false;
    }
    if (i !== 1) return;
    const g = GAME;
    if (!g || !g.level) return;
    g.level.hz = pendingHz || null;
    g.level.__hv2 = true;

    const doors = DOOR_SPOTS.map(x => ({ x, y: GROUND, used: false, room: null }));
    g.level.secretDoors = doors;
    g.level.secretDoor = doors[0];
    if (g.run) {
      if (!g.run.secretMap) g.run.secretMap = {};
      g.run.secretMap[1] = doors;
      if (!g.run.secretRolled) g.run.secretRolled = {};
      g.run.secretRolled[1] = true;
    }
  };

  // ---------------------------------------------------------------- drawing
  // Everything below is either drawn behind the world with parallax and a
  // deliberately dark palette, or drawn strictly inside a platform rectangle.
  function isDesigned(g) {
    return !!(g && g.level && g.levelIndex === 1 && g.level.__hv2);
  }

  function candle(x, y, h) {
    const f = Math.sin(GAME.time * 7 + x) * 1.5;
    rect(x - 1, y - (h || 7), 2, (h || 7), '#c8b58a');
    rect(x - 1.5, y - (h || 7) - 3 + f, 3, 4, '#ffd76a');
    ctx.globalAlpha = 0.10 + Math.sin(GAME.time * 5 + x) * 0.03;
    rect(x - 9, y - 16, 18, 16, DEF.accent);
    ctx.globalAlpha = 1;
  }

  function bonePile(x, y, seed) {
    for (let k = 0; k < 5; k++) {
      const bx = x + ((seed * 13 + k * 19) % 26) - 12;
      const w = 6 + ((seed + k * 3) % 8);
      rect(bx, y - 3 - (k % 2), w, 2, '#8d8672');
      rect(bx, y - 3 - (k % 2), w, 1, '#b8b09a');
    }
    rect(x - 3, y - 7, 6, 5, '#a49b86');
    rect(x - 2, y - 6, 1, 1, '#2a2620');
    rect(x + 1, y - 6, 1, 1, '#2a2620');
  }

  function coffin(x, y, tilt) {
    rect(x, y - 14, 30, 14, '#3b352f');
    rect(x + 2, y - 12, 26, 3, '#4b443b');
    rect(x + 13, y - 11, 4, 8, '#57503f');
    rect(x + 9, y - 9, 12, 2, '#57503f');
    if (tilt) rect(x + 26, y - 16, 4, 5, '#4b443b');
  }

  function chain(x, top, len) {
    for (let y = top; y < top + len; y += 7) {
      rect(x, y, 2, 4, '#4a4a52');
      rect(x - 1, y + 4, 4, 2, '#3a3a42');
    }
  }

  // ---- distant catacombs: parallax 0.5, no lit edges, no footholds
  const FAR = [];
  for (let x = -160, i = 0; x < WIDTH + 240; x += 208, i++) {
    FAR.push({
      x,
      w: 124 + ((i * 53) % 84),
      top: 96 + ((i * 61) % 74),
      type: i % 5
    });
  }

  // the buried vault that replaces any open sky: the catacombs have a roof
  function drawVault(g) {
    const ox = g.cam.x * 0.08;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#02070a');
    sky.addColorStop(0.5, '#061115');
    sky.addColorStop(1, '#0a181d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // enormous stone ribs holding up the roof, receding into the dark
    for (let i = -1; i * 176 < W + 260; i++) {
      const sx = i * 176 - (ox % 176);
      const arch = 26 + ((i * 13) % 10);
      // the rib
      rect(sx, -10, 18, 96 + arch, '#16272e');
      rect(sx, -10, 18, 2, '#35525a');
      rect(sx, -10, 2, 96 + arch, '#22383f');
      rect(sx + 15, -10, 3, 96 + arch, '#081115');
      // a stepped arch springing from the rib
      for (let k = 0; k < 7; k++) {
        const w = 24 + k * 16;
        rect(sx - w * 0.5 + 9, 84 + arch - k * 9, w, 8, k % 2 ? '#101f25' : '#183038');
        rect(sx - w * 0.5 + 9, 84 + arch - k * 9, w, 1, '#2b4750');
      }
      // mortar joints
      for (let y = 4; y < 90 + arch; y += 15) rect(sx, y, 18, 1, '#081115');
      // a guttering sconce on every other rib
      if (i % 2 === 0) {
        rect(sx + 6, 54 + arch, 6, 3, '#2a2016');
        ctx.globalAlpha = 0.35;
        rect(sx + 7, 50 + arch, 3, 4, '#ffcf7a');
        ctx.globalAlpha = 0.08;
        rect(sx - 12, 30 + arch, 42, 54, '#ffcf7a');
        ctx.globalAlpha = 1;
      }
    }

    // a lower course of blocks where the roof meets the far tombs
    rect(0, 150, W, 10, '#040c10');
    rect(0, 150, W, 1, '#122126');

    // hanging roots breaking through the ceiling
    for (let k = 0; k < 14; k++) {
      const x = ((k * 151 + 40) - ox * 0.5) % (W + 120) - 40;
      const len = 22 + ((k * 37) % 62);
      for (let y = 8; y < len; y += 7) {
        rect(x + ((k + y) % 5) - 2, y, 2, 7, '#14251a');
        if (k % 3 === 0) rect(x + ((k + y) % 5) + 3, y + 2, 1, 5, '#0f1d14');
      }
    }

    // faint teal seeps in the roof, the only light from above
    for (let k = 0; k < 4; k++) {
      const x = 120 + k * 168 - (ox % 176);
      ctx.globalAlpha = 0.05;
      rect(x - 30, 0, 60, 190, '#63c9bd');
      ctx.globalAlpha = 1;
    }
  }

  function drawFarTombs(g) {
    const ox = g.cam.x * 0.5;
    const body = '#0f1a1e', cap = '#16262c', deep = '#070d10';
    for (const r of FAR) {
      const sx = r.x - ox;
      if (sx + r.w < -100 || sx > W + 100) continue;
      // the burial block
      rect(sx, r.top, r.w, 300 - r.top + 120, body);
      rect(sx, r.top, r.w, 3, cap);
      // broken crown of stone
      for (let mx = sx + 4; mx < sx + r.w - 10; mx += 24) {
        const h = 6 + ((mx * 7) % 16);
        rect(mx, r.top - h, 16, h, deep);
        rect(mx, r.top - h, 16, 2, cap);
      }
      // rows of burial niches with a skull in each
      for (let y = r.top + 22; y < 268; y += 34) {
        for (let nx = sx + 10; nx < sx + r.w - 16; nx += 30) {
          rect(nx, y, 20, 22, deep);
          rect(nx + 1, y + 1, 18, 1, cap);
          rect(nx + 7, y + 6, 6, 6, '#24343a');
          rect(nx + 8, y + 7, 1, 1, '#060a0c');
          rect(nx + 11, y + 7, 1, 1, '#060a0c');
          rect(nx + 8, y + 11, 4, 1, '#060a0c');
        }
      }
      // a great arch on the wide pieces
      if (r.type === 1 || r.type === 3) {
        rect(sx + r.w * 0.5 - 26, 196, 52, 104, deep);
        rect(sx + r.w * 0.5 - 32, 190, 64, 6, cap);
        for (let k = 0; k < 4; k++) rect(sx + r.w * 0.5 - 24 + k * 2, 200 + k * 10, 48 - k * 4, 2, '#101d22');
      }
      // a distant king, standing in a niche
      if (r.type === 0 || r.type === 2) {
        const sxk = sx + r.w * 0.5 - 14;
        rect(sxk, 176, 28, 124, '#152329');
        rect(sxk + 4, 158, 20, 20, cap);
        rect(sxk + 2, 152, 24, 7, '#1c2f36');
        rect(sxk + 10, 180, 8, 60, '#0d181c');
      }
      // hanging roots breaking through the ceiling
      if (r.type === 4) {
        for (let k = 0; k < 3; k++) {
          const rx = sx + 18 + k * 26;
          for (let y = 0; y < 90 + (k * 23) % 60; y += 9) {
            rect(rx + ((k + y) % 4) - 2, y, 2, 9, '#1a2a1d');
          }
        }
      }
    }
    // a far bridge between tomb structures
    const bx = 1300 - ox;
    if (bx > -300 && bx < W + 200) {
      rect(bx, 172, 340, 6, '#14242a');
      for (let x = 0; x < 340; x += 22) rect(bx + x, 178, 3, 20, '#101d22');
    }
    // distant candlelight in forgotten chambers
    for (let k = 0; k < 9; k++) {
      const x = ((k * 431 + 120) - ox) % (W + 260);
      if (x < -20 || x > W + 20) continue;
      const y = 214 + (k % 3) * 18;
      ctx.globalAlpha = 0.05 + Math.sin(GAME.time * 1.6 + k) * 0.015;
      rect(x - 16, y - 18, 32, 26, '#ffcf7a');
      ctx.globalAlpha = 0.5;
      rect(x, y - 4, 1, 4, '#ffd88f');
      ctx.globalAlpha = 1;
    }
    // two underground waterfalls, far behind everything
    for (const wx of [780, 4180]) {
      const sx = wx - ox;
      if (sx < -60 || sx > W + 60) continue;
      ctx.globalAlpha = 0.10;
      rect(sx, 60, 22, 240, '#9fe0e6');
      ctx.globalAlpha = 0.06;
      rect(sx - 5, 120, 32, 180, '#cdeff2');
      ctx.globalAlpha = 1;
      rect(sx, 300, 26, 6, '#173037');
    }
  }

  // ---- midground: the tomb walls behind the playable stone
  function drawTombWalls(g) {
    const cam = g.cam.x;
    const body = '#152227', cap = '#20343a';
    for (let x = -80; x < WIDTH + 80; x += 120) {
      if (x + 120 < cam - 120 || x > cam + W + 120) continue;
      const h = 54 + ((x * 7) % 40);
      rect(x, GROUND - h, 94, h, body);
      rect(x, GROUND - h, 94, 3, cap);
      // dark doorway into the next chamber
      rect(x + 34, GROUND - 46, 26, 46, '#080f12');
      rect(x + 32, GROUND - 48, 30, 3, cap);
      // skull set into the stone above the door
      rect(x + 44, GROUND - 62, 8, 8, cap);
      rect(x + 45, GROUND - 60, 2, 2, '#070d10');
      rect(x + 49, GROUND - 60, 2, 2, '#070d10');
    }
  }

  // ---- near decoration: low, thin, clearly not a platform
  function drawNearProps(g) {
    const gy = GROUND;
    for (const x of [130, 560, 1050, 1700, 2450, 3000, 3560, 4300, 4700]) bonePile(x, gy, x);
    coffin(255, gy, false);
    coffin(1470, gy, true);
    coffin(3480, gy, false);
    coffin(4600, gy, true);
    for (const x of [330, 900, 1580, 2420, 3020, 3660, 4200, 4760]) candle(x, gy, 7 + (x % 4));
    for (const x of [700, 2100, 3300, 4450]) chain(x, 120, 62);
    // water line in the flooded stretch
    ctx.globalAlpha = 0.20;
    rect(1018, gy - 6, 240, 6, '#63c9bd');
    ctx.globalAlpha = 0.12;
    rect(1654, gy - 4, 496, 4, '#63c9bd');
    ctx.globalAlpha = 1;
    // carved inscriptions on the corridor walls
    for (let k = 0; k < 14; k++) {
      const x = 90 + k * 372;
      for (let r = 0; r < 3; r++) {
        rect(x + ((r * 7) % 11), gy - 42 + r * 7, 18 + ((k + r) % 3) * 6, 1, 'rgba(99,201,189,0.22)');
      }
    }
  }

  // ---- detail for real platforms: always inside the collision rectangle
  function drawArchDetail(g) {
    const cam = g.cam.x;
    for (const p of g.level.plats) {
      if (p.wall || p.oneway || p.g || p.w <= 0 || p.h <= 0) continue;
      if (p.x + p.w < cam - 40 || p.x > cam + W + 40) continue;
      if (p.kind === 'tower' || p.kind === 'bone') {
        // stacked bone courses and skulls in the mortar
        for (let y = p.y + 18; y < p.y + p.h - 12; y += 26) {
          rect(p.x + 4, y, p.w - 8, 2, 'rgba(141,134,114,0.35)');
          rect(p.x + 4, y + 2, p.w - 8, 1, 'rgba(0,0,0,0.35)');
          const sx = p.x + 10 + ((y * 3) % Math.max(1, p.w - 24));
          rect(sx, y + 7, 7, 7, '#8d8672');
          rect(sx + 1, y + 9, 2, 2, '#12181a');
          rect(sx + 5, y + 9, 2, 2, '#12181a');
        }
        rect(p.x, p.y + 12, p.w, 2, '#2b4147');
      } else if (p.kind === 'tomb') {
        rect(p.x, p.y + p.h - 3, p.w, 3, '#5a5140');
        rect(p.x + 2, p.y + p.h - 3, p.w - 4, 1, 'rgba(201,161,74,0.35)');
        for (let x = p.x + 8; x < p.x + p.w - 6; x += 18) {
          rect(x, p.y + 4, 1, p.h - 8, 'rgba(0,0,0,0.30)');
        }
        rect(p.x + p.w * 0.5 - 5, p.y + 3, 10, 5, 'rgba(201,161,74,0.28)');
      } else if (p.kind === 'pillar') {
        rect(p.x + p.w - 5, p.y, 5, p.h, 'rgba(0,0,0,0.35)');
        for (let y = p.y + 8; y < p.y + p.h - 6; y += 12) {
          rect(p.x, y, p.w, 2, 'rgba(107,139,146,0.20)');
        }
      } else if (p.kind === 'bonebridge') {
        // a bridge of ribs
        for (let x = p.x + 3; x < p.x + p.w - 4; x += 9) {
          rect(x, p.y + 2, 3, p.h - 4, 'rgba(141,134,114,0.45)');
        }
        rect(p.x, p.y + p.h - 2, p.w, 2, 'rgba(0,0,0,0.35)');
      } else if (p.kind === 'bridge') {
        for (let x = p.x + 10; x < p.x + p.w - 4; x += 24) {
          rect(x, p.y + 4, 1, p.h - 5, 'rgba(0,0,0,0.35)');
        }
      } else {
        rect(p.x + 3, p.y + p.h - 2, p.w - 6, 1, 'rgba(0,0,0,0.30)');
      }
    }
  }

  // dust and drips across the whole level, in screen space
  function drawMotes(g) {
    ctx.globalAlpha = 0.22;
    for (let k = 0; k < 22; k++) {
      const x = (k * 113 + g.time * (5 + (k % 4) * 2)) % (W + 40) - 20;
      const y = (k * 61 + g.time * (12 + (k % 5) * 5)) % (H + 20) - 10;
      rect(x, y, 1, 2, k % 3 === 0 ? '#63c9bd' : '#8d8672');
    }
    ctx.globalAlpha = 1;
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    if (!isDesigned(g)) return;
    drawVault(g);
    drawFarTombs(g);
    drawMotes(g);
  };

  const baseDrawPlats = drawPlats;
  drawPlats = function (g) {
    if (isDesigned(g)) {
      drawTombWalls(g);
      drawNearProps(g);
    }
    baseDrawPlats(g);
    if (isDesigned(g)) drawArchDetail(g);
  };

  // ---------------------------------------------------------------- test API
  window.__level2 = {
    get designed() { return !!(GAME.level && GAME.level.__hv2); },
    get width() { return WIDTH; },
    get arenaStart() { return ARENA_START; },
    sections: () => SECTIONS.map(s => ({ id: s.id, name: s.name, from: s.from, to: s.to })),
    build: buildCatacombs,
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
        blades: hz.blades.length, spikes: hz.spikes.length, crates: hz.crates.length,
        pools: hz.pools.length
      };
    }
  };
})();
