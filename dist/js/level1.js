/* Hollow Vigil: The Ashen Rampart, rebuilt by hand.
   Level 1 was generated from a random seed: one flat floor with small pits and
   loose ledges. This file replaces that whole level with a designed fortress:

     courtyard -> broken ramparts -> siege battlefield -> fallen watchtowers ->
     armory approach -> the Warden's Gate.

   The layout follows the knight's real numbers (js/entities.js):
     ground top     y = 300
     jump start     vy = -352, gravity 1250 -> about 49px up, 0.56s in the air
     run speed      about 115px/s -> a safe flat gap is 34px or less
     roll           292px/s for 0.34s -> about 99px, same body height
   Every mandatory gap is 34px or less, every mandatory step up is 34px or less,
   and wider gaps get a stone or a moving platform. Nothing needs a new ability.

   Enemy kinds, combat, the boss and the secret-room system are untouched. The
   only thing replaced is the geometry, population and set dressing of level 0. */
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
    { id: 'ramparts', name: 'The Broken Ramparts', from: 1080, to: 2020 },
    { id: 'battlefield', name: 'The Siege Battlefield', from: 2020, to: 3000 },
    { id: 'towers', name: 'The Fallen Watchtowers', from: 3000, to: 3720 },
    { id: 'armory', name: 'The Armory Approach', from: 3720, to: 4360 },
    { id: 'gate', name: "The Warden's Gate", from: 4360, to: WIDTH }
  ];

  let pendingHz = null;      // hazards of the level built by the last getLevel(0)

  // ---------------------------------------------------------------- helpers
  function floor(plats, grounds, x1, x2) {
    const p = { x: x1, y: GROUND, w: x2 - x1, h: 74, g: true };
    plats.push(p);
    grounds.push(p);
    return p;
  }

  function ledge(plats, x, y, w, kind) {
    const p = { x, y, w, h: 14, oneway: true, kind: kind || 'ledge' };
    plats.push(p);
    return p;
  }

  function crumble(plats, list, x, y, w) {
    const p = {
      x, y, w, h: 13, oneway: true, kind: 'crumble',
      crumble: { t: 0, wait: 0.55, gone: 0, respawn: 0 }
    };
    plats.push(p);
    list.push(p);
    return p;
  }

  function mover(plats, list, x, y, w, ax, ay, period, ph) {
    const p = {
      x, y, w, h: 12, oneway: true, kind: 'mover',
      x0: x, y0: y, ax, ay, period, ph: ph || 0
    };
    plats.push(p);
    list.push(p);
    return p;
  }

  // ---------------------------------------------------------------- layout
  function buildRampart() {
    const plats = [];
    const grounds = [];

    // solid edges of the world
    plats.push({ x: -80, y: -400, w: 80, h: H + 800, wall: true });

    // ---- S1: courtyard floor. Small damaged sections, all inside one jump.
    floor(plats, grounds, 0, 380);
    floor(plats, grounds, 410, 760);      // 30px gap
    floor(plats, grounds, 794, 1080);     // 34px gap

    // ---- S2: rampart walkway. Two worn bridges get a stepping stone.
    floor(plats, grounds, 1106, 1380);    // 26px gap
    floor(plats, grounds, 1424, 1700);    // 44px gap below, stone splits it
    ledge(plats, 1390, 286, 24, 'stone');
    floor(plats, grounds, 1740, 2020);    // 40px gap below, stone splits it
    ledge(plats, 1708, 286, 24, 'stone');

    // ---- S3: battlefield. One chasm is crossed by a moving platform.
    floor(plats, grounds, 2054, 2350);    // 34px gap
    floor(plats, grounds, 2440, 2680);    // 90px chasm with the mover
    floor(plats, grounds, 2720, 3000);    // 40px gap below, stone splits it
    ledge(plats, 2688, 286, 24, 'stone');

    // ---- S4: watchtowers. Short damaged walks between the tower bases.
    floor(plats, grounds, 3030, 3260);    // 30px gap
    floor(plats, grounds, 3296, 3520);    // 36px gap below, stone splits it
    ledge(plats, 3268, 286, 20, 'stone');
    floor(plats, grounds, 3550, 3720);    // 30px gap

    // ---- S5: armory. Narrow ledges and one long damaged floor.
    floor(plats, grounds, 3754, 3980);    // 34px gap
    floor(plats, grounds, 4020, 4240);    // 40px gap below, stone splits it
    ledge(plats, 3988, 286, 24, 'stone');
    floor(plats, grounds, 4270, 4360);    // 30px gap

    // ---- S6: the Warden's Gate. One wide, flat floor, no pits at all.
    floor(plats, grounds, 4360, ARENA_START + ARENA_W);

    // ---- courtyard routes
    ledge(plats, 300, 266, 72);                       // 34px up
    ledge(plats, 566, 258, 78);                       // 42px up from the floor
    ledge(plats, 700, 262, 130);                      // battlement, 38px up
    ledge(plats, 860, 238, 84);                       // 24px up, optional
    ledge(plats, 660, 280, 40, 'brick');              // hop up to 262

    // ---- ramparts: tower A (left) and tower B (right)
    ledge(plats, 1090, 268, 34);                      // 32px up
    ledge(plats, 1128, 238, 40);                      // 30px up
    ledge(plats, 1174, 208, 70);                      // 30px up, archer post
    ledge(plats, 1424, 272, 58);                      // upper walk
    ledge(plats, 1492, 244, 58);                      // 28px up
    ledge(plats, 1562, 216, 72);                      // 28px up
    ledge(plats, 1728, 262, 44);                      // tower B approach
    ledge(plats, 1780, 230, 62);                      // 32px up
    ledge(plats, 1850, 202, 84);                      // 28px up
    ledge(plats, 1860, 258, 96);                      // narrow guard walk, 42px up

    // ---- battlefield: siege platforms, all reachable from the floor
    ledge(plats, 2100, 262, 150);                     // 38px up
    ledge(plats, 2190, 234, 96);                      // 28px up, archer post
    ledge(plats, 2540, 266, 80);                      // 34px up
    ledge(plats, 2628, 238, 64);                      // 28px up
    ledge(plats, 2790, 262, 96);                      // 38px up

    // ---- watchtower 1: four broken floors, each 32px above the last
    ledge(plats, 3060, 272, 40);
    ledge(plats, 3110, 240, 40);
    ledge(plats, 3158, 208, 70);
    ledge(plats, 3236, 176, 76);                      // top floor
    // ---- watchtower 2: three floors and a lift up to the last one
    ledge(plats, 3320, 268, 40);
    ledge(plats, 3368, 236, 40);
    ledge(plats, 3414, 204, 60);
    ledge(plats, 3670, 210, 56);                      // reached by the lift

    // ---- armory: narrow catwalk above the corridor, and pillars to hop
    ledge(plats, 3790, 262, 74);
    ledge(plats, 3876, 234, 60);
    ledge(plats, 4060, 262, 110);                     // archer post
    plats.push({ x: 3860, y: 260, w: 26, h: 40 });    // pillar, top 40px up
    plats.push({ x: 4120, y: 264, w: 22, h: 36 });    // pillar, top 36px up

    // ---- gate arena: two ledges, as the arena always had, moved into place
    ledge(plats, ARENA_START + 50, 262, 104);
    ledge(plats, ARENA_START + 390, 262, 104);

    // ---- moving platforms
    const hz = {
      theme: 'castle',
      spikes: [], jets: [], rocks: [], blades: [], pools: [], crates: [],
      crumble: [], movers: [], seed: 4400
    };
    // the battlefield chasm: a wide plank on rails. The 90px chasm needs a
    // moving bridge, so it can never be a blind jump.
    mover(plats, hz.movers, 2356, 286, 64, 10, 0, 3.6, 0);
    // the watchtower lift: rises and falls 20px, slow and predictable
    mover(plats, hz.movers, 3600, 262, 56, 0, 20, 3.8, 1.2);

    // ---- crumbling battlements. Every one has solid floor underneath: a
    // failed crossing costs health and time, never the run.
    crumble(plats, hz.crumble, 1450, 272, 52);        // ramp to the upper walk
    crumble(plats, hz.crumble, 1520, 244, 52);
    crumble(plats, hz.crumble, 2640, 266, 52);        // battlefield shortcut
    crumble(plats, hz.crumble, 3160, 240, 56);        // tower shortcut
    crumble(plats, hz.crumble, 3900, 262, 56);        // armory shortcut

    // ---- falling masonry: four damaged arches drop stone with a warning
    hz.rocks.push({ x: 2120, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    hz.rocks.push({ x: 2260, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    hz.rocks.push({ x: 2560, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });
    hz.rocks.push({ x: 2820, y: GROUND - 190, home: GROUND - 190, state: 'wait', t: 0, vy: 0, r: 9 });

    // ---- one swinging blade in the armory, with a safe lane on both sides
    hz.blades.push({ x: 4080, y: GROUND - 74, len: 44, period: 3.2, phase: 0 });

    // ---- spikes and crates
    hz.spikes.push({ x: 2836, y: GROUND, w: 26, glow: 0 });
    hz.spikes.push({ x: 3824, y: GROUND, w: 26, glow: 2.2 });
    hz.crates.push({ x: 2462, y: GROUND - 17, w: 18, h: 17, gold: 12 });
    hz.crates.push({ x: 3944, y: GROUND - 17, w: 18, h: 17, gold: 14 });

    // ---- enemies: patrols, archers above, heavy guards at chokepoints
    const enemySpawns = [
      // courtyard
      { type: 'husk', x: 300, y: GROUND },
      { type: 'husk', x: 500, y: GROUND },
      { type: 'cultist', x: 776, y: 262 },        // on the battlement
      { type: 'husk', x: 930, y: GROUND },
      // ramparts
      { type: 'husk', x: 1010, y: GROUND },
      { type: 'cultist', x: 1200, y: 208 },       // tower A top
      { type: 'brute', x: 1300, y: GROUND },
      { type: 'husk', x: 1520, y: GROUND },
      { type: 'brute', x: 1904, y: 258 },         // narrow guard walk
      // battlefield
      { type: 'husk', x: 2120, y: GROUND },
      { type: 'brute', x: 2200, y: GROUND },
      { type: 'cultist', x: 2230, y: 234 },       // siege platform
      { type: 'husk', x: 2520, y: GROUND },
      { type: 'cultist', x: 2570, y: 266 },
      { type: 'brute', x: 2740, y: GROUND },
      // watchtowers
      { type: 'husk', x: 3090, y: GROUND },
      { type: 'cultist', x: 3270, y: 176 },       // top of tower 1
      { type: 'brute', x: 3436, y: 204 },
      { type: 'husk', x: 3620, y: GROUND },
      // armory
      { type: 'brute', x: 3800, y: GROUND },
      { type: 'husk', x: 3920, y: GROUND },
      { type: 'cultist', x: 4100, y: 262 },
      { type: 'brute', x: 4300, y: GROUND },
      { type: 'husk', x: 4330, y: GROUND }
    ];

    // ---- chests: three along the main route, three behind harder routes
    const chestSpots = [
      { x: 800, y: 244, opened: false },     // courtyard battlement
      { x: 1206, y: 190, opened: false },    // tower A top
      { x: 1596, y: 198, opened: false },    // crumbling upper walk
      { x: 3270, y: 158, opened: false },    // watchtower 1 top
      { x: 3696, y: 192, opened: false },    // above the lift
      { x: 4160, y: 282, opened: false }     // armory floor
    ];

    // ---- distant dressing. The near set pieces are drawn in drawProps.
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

    // The physical secret doors, placed: tower base, tower base, armory.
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

  // ---------------------------------------------------------------- set dressing
  function wallBlock(x, top, w, stone, dark, cap) {
    if (x + w < GAME.cam.x - 260 || x > GAME.cam.x + W + 260) return;
    rect(x, top, w, GROUND - top, dark);
    rect(x, top, w, 4, cap);
    for (let y = top + 12; y < GROUND - 6; y += 18) {
      rect(x + 4, y, w - 8, 2, stone);
      const off = ((y / 18) | 0) % 2 ? 8 : 0;
      for (let bx = x + 12 + off; bx < x + w - 6; bx += 22) rect(bx, y - 10, 1, 10, 'rgba(0,0,0,0.22)');
    }
    // broken top: a few merlons, uneven
    for (let mx = x + 4; mx < x + w - 8; mx += 26) {
      const h = 6 + ((mx * 7) % 10);
      rect(mx, top - h, 14, h, dark);
      rect(mx, top - h, 14, 2, cap);
    }
    for (let k = 0; k < 3; k++) {
      const rx = x + 10 + ((x * 13 + k * 53) % Math.max(10, w - 24));
      rect(rx, top + 26 + k * 34, 8 + (k % 3) * 3, 3, 'rgba(0,0,0,0.28)');
    }
  }

  function towerBlock(x, top, w, accent) {
    if (x + w < GAME.cam.x - 300 || x > GAME.cam.x + W + 300) return;
    const dark = '#20242f', stone = '#353b4a', cap = '#565f72';
    rect(x, top, w, GROUND - top, dark);
    rect(x, top, w, 5, cap);
    rect(x + 6, top + 10, w - 12, GROUND - top - 16, 'rgba(0,0,0,0.18)');
    // arrow slits
    for (let y = top + 26; y < GROUND - 30; y += 40) {
      rect(x + w * 0.5 - 2, y, 4, 12, '#0b0d13');
      rect(x + w * 0.5 - 3, y + 3, 6, 2, accent);
    }
    // broken crown
    for (let mx = x; mx < x + w - 10; mx += 24) {
      const h = 8 + ((mx * 11) % 14);
      rect(mx, top - h, 16, h, dark);
      rect(mx, top - h, 16, 2, cap);
    }
    rect(x - 6, top - 2, w + 12, 3, '#4b5468');
    // a ragged banner
    rect(x + w - 18, top + 18, 10, 26, '#3a2b26');
    rect(x + w - 18, top + 18, 10, 2, accent);
    rect(x + w - 15, top + 44, 4, 8, '#3a2b26');
  }

  function rubble(x, y, n, seed) {
    for (let k = 0; k < n; k++) {
      const rx = x + ((seed * 31 + k * 37) % 46) - 20;
      const w = 6 + ((seed + k * 7) % 12);
      const h = 4 + ((seed + k * 5) % 8);
      rect(rx, y - h, w, h, '#2b3040');
      rect(rx, y - h, w, 1, '#586172');
    }
  }

  function banner(x, top, accent) {
    rect(x - 2, top, 4, 34, '#3a2b26');
    rect(x - 12, top + 4, 24, 30, '#4a1f1c');
    rect(x - 12, top + 4, 24, 3, accent);
    rect(x - 4, top + 12, 8, 10, 'rgba(232,189,99,0.55)');
    rect(x - 12, top + 34, 24, 3, '#2c1310');
  }

  function catapult(x, y) {
    // wheels
    rect(x, y - 12, 12, 12, '#2a2e3a');
    rect(x + 2, y - 10, 8, 8, '#3c4252');
    rect(x + 30, y - 12, 12, 12, '#2a2e3a');
    rect(x + 32, y - 10, 8, 8, '#3c4252');
    // frame and arm
    rect(x + 4, y - 24, 34, 12, '#3a3026');
    rect(x + 4, y - 24, 34, 2, '#6b5a44');
    rect(x + 26, y - 58, 4, 34, '#4a3c2c');
    rect(x + 8, y - 62, 22, 4, '#4a3c2c');
    rect(x + 26, y - 66, 10, 8, '#5a4a36');
    // a snapped rope
    rect(x + 20, y - 44, 8, 2, '#6a5a46');
  }

  function siegeTower(x, y) {
    rect(x, y - 96, 46, 96, '#2e2a24');
    rect(x, y - 96, 46, 4, '#4e4636');
    for (let k = 1; k < 7; k++) {
      rect(x, y - 96 + k * 14, 46, 2, '#3e382c');
      rect(x + 4, y - 96 + k * 14, 4, 12, 'rgba(0,0,0,0.25)');
      rect(x + 38, y - 96 + k * 14, 4, 12, 'rgba(0,0,0,0.25)');
    }
    // leaning ladder
    for (let k = 0; k < 6; k++) rect(x - 14 + k * 2, y - 6 - k * 14, 2, 14, '#5a4a36');
    rect(x - 16, y - 74, 16, 3, '#5a4a36');
    // broken top
    rect(x + 30, y - 108, 14, 12, '#2e2a24');
    rect(x + 34, y - 114, 10, 6, '#2e2a24');
  }

  function brazier(x, y, accent) {
    const f = Math.sin(GAME.time * 9 + x) * 2;
    rect(x - 7, y - 10, 14, 10, '#2c2a30');
    rect(x - 8, y - 12, 16, 3, '#4a4652');
    rect(x - 3, y - 18 + f, 6, 8 - f, '#ff8a3d');
    rect(x - 1, y - 22 - f, 2, 6, '#ffd76a');
    ctx.globalAlpha = 0.16 + Math.sin(GAME.time * 6 + x) * 0.05;
    rect(x - 15, y - 26, 30, 28, accent);
    ctx.globalAlpha = 1;
  }

  function weaponRack(x, y) {
    rect(x, y - 40, 3, 40, '#3a3026');
    rect(x + 30, y - 40, 3, 40, '#3a3026');
    rect(x, y - 40, 33, 3, '#4a3c2c');
    for (let k = 0; k < 5; k++) {
      const sx = x + 4 + k * 6;
      rect(sx, y - 36, 1, 22 + (k % 2) * 6, '#7a8290');
      rect(sx - 1, y - 18, 3, 1, '#5a4a36');
    }
  }

  function gatehouse() {
    const accent = DEF.accent;
    const base = '#191b24', mid = '#2a2f3d', cap = '#4b5468';
    // the outer curtain wall, much taller than the play floor
    rect(ARENA_START - 20, 120, WIDTH - ARENA_START + 20, GROUND - 120, base);
    rect(ARENA_START - 20, 120, WIDTH - ARENA_START + 20, 5, cap);
    // ruined battlements along the top
    for (let x = ARENA_START; x < WIDTH + 10; x += 30) {
      const h = 8 + ((x * 7) % 16);
      rect(x, 120 - h, 18, h, base);
      rect(x, 120 - h, 18, 2, cap);
    }
    // two gate towers
    towerBlock(ARENA_START + 20, 84, 116, accent);
    towerBlock(WIDTH - 190, 78, 150, accent);
    // the great arch over the exit gate
    const gx = WIDTH - 96;
    rect(gx - 62, 176, 124, GROUND - 176, mid);
    rect(gx - 62, 176, 124, 4, cap);
    for (let k = 0; k < 7; k++) {
      const inset = 10 + k * 7;
      rect(gx - 62 + inset, 196 + k * 3, 124 - inset * 2, 4, base);
    }
    // a torn portcullis above the gate
    for (let bx = gx - 22; bx <= gx + 18; bx += 8) rect(bx, 214, 2, 50, '#3c4252');
    rect(gx - 24, 214, 50, 3, '#4b5468');
    // stone reliefs either side: the old wardens
    for (const sx of [ARENA_START + 150, WIDTH - 250]) {
      rect(sx, 214, 34, 86, '#232836');
      rect(sx + 6, 196, 22, 22, '#2b3140');
      rect(sx + 10, 202, 5, 4, accent);
      rect(sx + 21, 202, 5, 4, accent);
      rect(sx + 2, 232, 30, 3, '#3a4152');
    }
    // long banners
    banner(ARENA_START + 210, 150, accent);
    banner(WIDTH - 320, 144, accent);
    // rubble at the feet of the gate
    rubble(ARENA_START + 90, GROUND, 7, 3);
    rubble(WIDTH - 140, GROUND, 6, 9);
    // a warm line of light under the sealed gate
    ctx.globalAlpha = 0.18 + Math.sin(GAME.time * 2) * 0.04;
    rect(gx - 20, GROUND - 4, 40, 4, accent);
    ctx.globalAlpha = 1;
  }

  function drawProps(g) {
    if (!g || !g.level || g.levelIndex !== 0 || !g.level.def || g.level.def.name !== DEF.name) return;
    const accent = DEF.accent;
    // ---- S1 courtyard: low broken walls, rubble, a fallen column
    wallBlock(96, 236, 96, '#3a4050', '#242a38', '#586172');
    wallBlock(330, 252, 74, '#3a4050', '#242a38', '#586172');
    wallBlock(600, 214, 118, '#3a4050', '#242a38', '#586172');
    wallBlock(902, 246, 82, '#3a4050', '#242a38', '#586172');
    rubble(240, GROUND, 6, 1);
    rubble(470, GROUND, 5, 5);
    rubble(720, GROUND, 7, 2);
    rubble(980, GROUND, 5, 8);
    for (let k = 0; k < 6; k++) rect(636 + k * 8, GROUND - 10 - (k % 3), 8, 10, '#2b3040');

    // ---- S2 ramparts: the long battlement wall and two tall towers
    wallBlock(1086, 248, 320, '#3a4050', '#242a38', '#586172');
    towerBlock(1096, 150, 148, accent);
    wallBlock(1660, 244, 366, '#3a4050', '#242a38', '#586172');
    towerBlock(1776, 158, 158, accent);
    banner(1980, 186, accent);
    rubble(1650, GROUND, 5, 4);

    // ---- S3 battlefield: siege engines, a fallen tower, warning braziers
    catapult(2108, GROUND);
    siegeTower(2692, GROUND);
    brazier(2320, GROUND, accent);
    brazier(2980, GROUND, accent);
    // fallen trebuchet arm and a broken wheel
    rect(2880, GROUND - 8, 64, 8, '#3a3026');
    rect(2940, GROUND - 20, 6, 14, '#4a3c2c');
    rect(2872, GROUND - 18, 16, 16, '#2a2e3a');
    rect(2876, GROUND - 14, 8, 8, '#3c4252');
    for (let k = 0; k < 4; k++) rect(2140 + k * 12, GROUND - 40 - k * 8, 4, 6, '#4a3c2c');

    // ---- S4 watchtowers: two tall shells, broken stairs between them
    towerBlock(3052, 118, 176, accent);
    towerBlock(3340, 132, 158, accent);
    for (let k = 0; k < 7; k++) {
      rect(3572 + k * 6, GROUND - 12 - k * 12, 22, 5, '#343a4a');
      rect(3570 + k * 6, GROUND - 12 - k * 12, 2, 12, '#242a38');
    }
    rubble(3300, GROUND, 6, 6);

    // ---- S5 armory: a wall of racks, braziers and a sealed side door
    wallBlock(3740, 250, 620, '#3a4050', '#242a38', '#586172');
    weaponRack(3790, GROUND);
    weaponRack(3950, GROUND);
    weaponRack(4110, GROUND);
    weaponRack(4230, GROUND);
    brazier(3888, GROUND, accent);
    brazier(4148, GROUND, accent);
    rect(4252, 214, 60, 86, '#20242f');
    rect(4252, 214, 60, 4, '#4b5468');
    rect(4272, 236, 20, 64, '#14161f');

    // ---- S6 the Warden's Gate
    gatehouse();
  }

  // soft ash falling across the whole level, in screen space
  function drawAsh(g) {
    if (!g || !g.level || g.levelIndex !== 0 || !g.level.def || g.level.def.name !== DEF.name) return;
    ctx.globalAlpha = 0.30;
    for (let k = 0; k < 26; k++) {
      const x = (k * 97 + g.time * (9 + (k % 5) * 3)) % (W + 40) - 20;
      const y = (k * 53 + g.time * (16 + (k % 4) * 6)) % (H + 20) - 10;
      rect(x, y, 1 + (k % 2), 1 + (k % 2), k % 4 === 0 ? '#c9a26a' : '#8f97a8');
    }
    ctx.globalAlpha = 1;
  }

  const baseDrawPlats = drawPlats;
  drawPlats = function (g) {
    drawProps(g);
    baseDrawPlats(g);
  };

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    drawAsh(g);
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
