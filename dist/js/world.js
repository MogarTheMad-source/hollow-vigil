'use strict';

const LEVELS = [
  {
    name: 'The Ashen Rampart',
    sky: ['#141721', '#2b3242'], far: '#1b2030', mid: '#242b3c',
    stone: '#3f4659', stoneDark: '#282e3d', top: '#7d86a1', accent: '#e8bd63',
    enemies: ['husk', 'husk', 'cultist'],
    boss: { name: 'Gate Warden Morvath', ai: 'brute', color: '#9aa1bb', hp: 280, dmg: 15 }
  },
  {
    name: 'Weeping Catacombs',
    sky: ['#0c1417', '#1a2b31'], far: '#122026', mid: '#1a2f37',
    stone: '#33474e', stoneDark: '#1e2c31', top: '#6b8b92', accent: '#63c9bd',
    enemies: ['husk', 'cultist', 'cultist'],
    boss: { name: 'Ossuary Sentinel', ai: 'brute', color: '#7fb3ad', hp: 350, dmg: 17 }
  },
  {
    name: 'Emberfall Foundry',
    sky: ['#1a0e0b', '#3c1d13'], far: '#2a1410', mid: '#3c1f15',
    stone: '#57443c', stoneDark: '#33241f', top: '#ab7a5f', accent: '#ff8a3d',
    enemies: ['husk', 'cultist', 'bat'],
    boss: { name: 'Foundry Colossus', ai: 'caster', color: '#d4763f', hp: 400, dmg: 18 }
  },
  {
    name: 'The Frozen Cloister',
    sky: ['#0e1722', '#2b4560'], far: '#16263a', mid: '#20374f',
    stone: '#4a5f75', stoneDark: '#2b3b4a', top: '#9fc4dc', accent: '#a8ecff',
    enemies: ['husk', 'bat', 'cultist'],
    boss: { name: 'The Frost Revenant', ai: 'brute', color: '#a9dcf5', hp: 470, dmg: 20 }
  },
  {
    name: 'Blighted Orchard',
    sky: ['#12160f', '#2c3a1e'], far: '#1a2214', mid: '#26331c',
    stone: '#4a5238', stoneDark: '#2c3222', top: '#8fa067', accent: '#c8f06a',
    enemies: ['husk', 'bat', 'brute'],
    boss: { name: 'Thorn-Beast of the Grove', ai: 'flyer', color: '#a8d45c', hp: 520, dmg: 21 }
  },
  {
    name: 'The Sunken Nave',
    sky: ['#08161a', '#123a44'], far: '#0d2429', mid: '#123036',
    stone: '#2f5058', stoneDark: '#1b3238', top: '#6ba5ad', accent: '#67e0d2',
    enemies: ['cultist', 'bat', 'husk'],
    boss: { name: 'The Drowned Bishop', ai: 'caster', color: '#6fd6c8', hp: 580, dmg: 22 }
  },
  {
    name: 'The Iron Spire',
    sky: ['#1a1a1e', '#3a3a44'], far: '#232329', mid: '#2e2e37',
    stone: '#4d4d59', stoneDark: '#2d2d36', top: '#9a9aa8', accent: '#ffb347',
    enemies: ['husk', 'brute', 'cultist', 'bat'],
    boss: { name: 'Iron Marshal Vane', ai: 'duelist', color: '#c8c8d4', hp: 640, dmg: 23 }
  },
  {
    name: 'The Bone Bazaar',
    sky: ['#191319', '#3b2b33'], far: '#241a20', mid: '#33242c',
    stone: '#5a4a4a', stoneDark: '#35292a', top: '#b0a08c', accent: '#e6c27a',
    enemies: ['cultist', 'brute', 'bat', 'husk'],
    boss: { name: 'The Bone Merchant', ai: 'summoner', color: '#d8c39a', hp: 700, dmg: 24 }
  },
  {
    name: 'Storm-Torn Cliffs',
    sky: ['#0e1020', '#26304f'], far: '#141830', mid: '#1e2440',
    stone: '#3d4666', stoneDark: '#232a44', top: '#8b9ac9', accent: '#8fd8ff',
    enemies: ['bat', 'brute', 'cultist', 'husk'],
    boss: { name: 'The Storm Herald', ai: 'caster', color: '#9fc4ff', hp: 760, dmg: 25 }
  },
  {
    name: 'The Molten Vault',
    sky: ['#1c0a08', '#4a140c'], far: '#2a0f0a', mid: '#3a140e',
    stone: '#52302a', stoneDark: '#2f1a16', top: '#c2664a', accent: '#ff5c2b',
    enemies: ['brute', 'husk', 'bat', 'cultist'],
    boss: { name: 'Magma Tyrant', ai: 'brute', color: '#ff7043', hp: 840, dmg: 26 }
  },
  {
    name: 'The Obsidian Court',
    sky: ['#0c0a14', '#241a35'], far: '#140f22', mid: '#1d1730',
    stone: '#3a3352', stoneDark: '#221e33', top: '#8b7fb8', accent: '#c48dff',
    enemies: ['brute', 'cultist', 'bat', 'husk'],
    boss: { name: 'The Obsidian Knight', ai: 'duelist', color: '#b79aff', hp: 920, dmg: 28 }
  },
  {
    name: 'The Glass Wastes',
    sky: ['#141a24', '#3c4a5e'], far: '#1c2432', mid: '#29333f',
    stone: '#5c6b7a', stoneDark: '#36414d', top: '#c0d6e6', accent: '#eaf6ff',
    enemies: ['brute', 'bat', 'cultist', 'husk'],
    boss: { name: 'Glass Seraph', ai: 'flyer', color: '#e2f0ff', hp: 1000, dmg: 30 }
  },
  {
    name: 'The Last Throne',
    sky: ['#150609', '#3d0f16'], far: '#210a10', mid: '#2e0f16',
    stone: '#4a2028', stoneDark: '#2a1218', top: '#b06a72', accent: '#ffd76a',
    enemies: ['brute', 'cultist', 'bat', 'husk'],
    boss: { name: 'The Hollow King', ai: 'lord', color: '#ffd76a', hp: 1250, dmg: 32 }
  }
];

const LEVEL_TOTAL = LEVELS.length;
const LEVEL_CACHE = [];

const BOSS_SIZE = {
  brute: { w: 54, h: 60 },
  caster: { w: 42, h: 56 },
  flyer: { w: 52, h: 42 },
  duelist: { w: 36, h: 58 },
  summoner: { w: 48, h: 54 },
  lord: { w: 56, h: 66 }
};

function buildLevel(i) {
  const def = LEVELS[i];
  const rng = mulberry32(1000 + i * 977);
  const groundY = 300;
  const arenaW = 520;
  const width = 2400 + i * 130;
  const arenaStart = width - arenaW;
  const plats = [];
  const grounds = [];

  // solid wall at the far left
  plats.push({ x: -80, y: -400, w: 80, h: H + 800, wall: true });

  let x = 0;
  let guard = 0;
  while (x < arenaStart - 200 && guard++ < 200) {
    let len = 260 + Math.floor(rng() * 280);
    if (x + len > arenaStart - 240) len = arenaStart - 40 - x;
    if (len > 40) {
      const p = { x, y: groundY, w: len, h: 74, g: true };
      plats.push(p);
      grounds.push(p);
      x += len;
    } else {
      x = arenaStart - 40;
    }
    if (x >= arenaStart - 40) break;
    // keep every pit inside a full running jump: plate armour (speed 0.93)
    // clears 44px, so never make a pit wider than 34px
    const gap = Math.min(34, 26 + Math.floor(rng() * (8 + Math.min(i, 3) * 4)));
    if (x + gap > arenaStart - 240) break;
    x += gap;
  }
  if (x < arenaStart - 40) {
    const p = { x, y: groundY, w: arenaStart - 40 - x, h: 74, g: true };
    plats.push(p);
    grounds.push(p);
  }

  // boss arena floor
  const arenaFloor = { x: arenaStart - 40, y: groundY, w: arenaW + 180, h: 74, g: true };
  plats.push(arenaFloor);
  grounds.push(arenaFloor);

  // floating ledges to fight on
  const fcount = 5 + Math.floor(i / 2);
  for (let k = 0; k < fcount; k++) {
    const pw = 76 + Math.floor(rng() * 70);
    // low enough to land on: a jump lifts the feet ~49px above the floor,
    // so a ledge top between 258 and 272 leaves 7-22px of clearance.
    const py = 258 + Math.floor(rng() * 15);
    let placed = null;
    for (let attempt = 0; attempt < 8 && !placed; attempt++) {
      let px = 200 + rng() * Math.max(200, arenaStart - 520);
      // keep it over solid floor so there is somewhere to jump from
      let best = null, bestD = Infinity;
      for (const g of grounds) {
        const d = Math.max(g.x + 10 - px, px + pw - (g.x + g.w - 10), 0);
        if (d < bestD) { bestD = d; best = g; }
      }
      if (best) px = clamp(px, best.x + 10, best.x + best.w - 10 - pw);
      // no ledge directly over another one, or it covers the lower one
      const clash = plats.some(q => q.oneway && px < q.x + q.w + 16 && px + pw + 16 > q.x);
      if (!clash) placed = { x: px, y: py, w: pw, h: 14, oneway: true };
    }
    if (placed) plats.push(placed);
  }
  plats.push({ x: arenaStart + 30, y: 262, w: 104, h: 14, oneway: true });
  plats.push({ x: arenaStart + 380, y: 262, w: 104, h: 14, oneway: true });

  // right wall past the exit gate
  plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

  // chest spots
  const chestSpots = [];
  const usable = grounds.filter(p => p.x > 380 && p.x + p.w < arenaStart - 220);
  for (let k = 0; k < 3; k++) {
    if (!usable.length) break;
    const p = pick(usable);
    const cx = clamp(p.x + 40 + rng() * (p.w - 80), p.x + 20, p.x + p.w - 34);
    chestSpots.push({ x: Math.round(cx), y: groundY - 18, opened: false });
  }

  // enemy spawns
  const enemySpawns = [];
  const count = 3 + Math.floor(i * 0.85);
  for (let k = 0; k < count; k++) {
    const p = usable.length ? pick(usable) : grounds[0];
    const ex = clamp(p.x + 30 + rng() * (p.w - 60), 320, arenaStart - 160);
    enemySpawns.push({
      type: def.enemies[Math.floor(rng() * def.enemies.length)],
      x: Math.round(ex),
      y: groundY
    });
  }

  // ember (checkpoint) around 55% in
  let emberX = Math.round((arenaStart - 40) * 0.55);
  emberX = clamp(emberX, 300, arenaStart - 260);

  // background decoration
  const deco = [];
  for (let k = 0; k < 30; k++) {
    deco.push({
      x: rng() * width,
      type: rng() < 0.55 ? 'pillar' : 'arch',
      h: 70 + rng() * 110,
      w: 26 + rng() * 24
    });
  }

  const boss = def.boss;
  const size = BOSS_SIZE[boss.ai] || BOSS_SIZE.brute;

  return {
    index: i, def, width, arenaStart, arenaW, groundY, plats, grounds, deco,
    spawn: { x: 44, y: groundY - 40 },
    ember: { x: emberX, y: groundY - 24, used: false },
    chestSpots, enemySpawns,
    gate: { x: width - 96, y: groundY - 78 },
    boss: {
      name: boss.name, ai: boss.ai, color: boss.color,
      hp: boss.hp, dmg: boss.dmg, w: size.w, h: size.h,
      x: arenaStart + 300, y: groundY - size.h,
      campaign: true                 // the thirteen main bosses, and nothing else
    }
  };
}

function getLevel(i) {
  if (!LEVEL_CACHE[i]) LEVEL_CACHE[i] = buildLevel(i);
  return LEVEL_CACHE[i];
}
