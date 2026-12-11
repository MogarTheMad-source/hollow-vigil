/* Hollow Vigil: the creature catalogue of the Game Boy world.
   Every species is drawn from a small grid of rectangles: one of 72 body
   shapes with its own anatomy pass (ears, snouts, fins, shells, claws), one of
   29 crests, a palette, then eyes. Two species never share the same body and
   crest, so no entry is a recolour of another.
   Loaded before js/gameboy.js, which merges this book into its own SPECIES. */
(function () {
  'use strict';

  // ---------------------------------------------------------------- moves
  const MOVES = {
    tackle: { name: 'TACKLE', power: 8, type: 'normal' },
    bite: { name: 'BITE', power: 10, type: 'bug' },
    pin: { name: 'PIN STING', power: 12, type: 'bug' },
    swarm: { name: 'SWARM', power: 15, type: 'bug' },
    ember: { name: 'EMBER', power: 13, type: 'fire' },
    cinder: { name: 'CINDER', power: 10, type: 'fire' },
    flamewheel: { name: 'FLAME WHEEL', power: 16, type: 'fire' },
    inferno: { name: 'INFERNO', power: 20, type: 'fire' },
    bubble: { name: 'BUBBLE', power: 12, type: 'water' },
    aquajet: { name: 'AQUA JET', power: 14, type: 'water' },
    tidal: { name: 'TIDAL SLAM', power: 17, type: 'water' },
    vine: { name: 'VINE LASH', power: 12, type: 'grass' },
    razorleaf: { name: 'RAZOR LEAF', power: 15, type: 'grass' },
    bloom: { name: 'BLOOM BURST', power: 16, type: 'grass' },
    static: { name: 'STATIC', power: 10, type: 'electric' },
    spark: { name: 'SPARK', power: 12, type: 'electric' },
    thunder: { name: 'THUNDER', power: 18, type: 'electric' },
    grit: { name: 'GRIT', power: 10, type: 'stone' },
    rocktoss: { name: 'ROCK TOSS', power: 15, type: 'stone' },
    boulder: { name: 'BOULDER', power: 19, type: 'stone' },
    gust: { name: 'GUST', power: 11, type: 'flying' },
    wingcut: { name: 'WING CUT', power: 13, type: 'flying' },
    divebomb: { name: 'DIVE BOMB', power: 16, type: 'flying' },
    shade: { name: 'SHADE', power: 12, type: 'dark', drain: 0.4 },
    hex: { name: 'HEX', power: 14, type: 'dark' },
    nightfall: { name: 'NIGHTFALL', power: 17, type: 'dark', drain: 0.25 },
    rivet: { name: 'RIVET', power: 11, type: 'steel' },
    clamp: { name: 'IRON CLAMP', power: 14, type: 'steel' },
    ironslam: { name: 'IRON SLAM', power: 18, type: 'steel' },
    haunt: { name: 'HAUNT', power: 13, type: 'ghost' },
    soulrend: { name: 'SOUL REND', power: 18, type: 'ghost', drain: 0.3 },
    frost: { name: 'FROST', power: 13, type: 'ice' },
    blizzard: { name: 'BLIZZARD', power: 19, type: 'ice' },
    drakefang: { name: 'DRAKE FANG', power: 18, type: 'dragon' },
    mend: { name: 'MEND', power: 0, type: 'grass', heal: 0.32 },
    remedy: { name: 'REMEDY', power: 0, type: 'normal', heal: 0.4 },
    growl: { name: 'GROWL', power: 0, type: 'normal', buff: true },
    wail: { name: 'WAIL', power: 0, type: 'ghost', buff: true },
    chill: { name: 'CHILL', power: 0, type: 'ice', buff: true },
    roar: { name: 'ROAR', power: 0, type: 'dragon', buff: true }
  };

  // only the pairs that involve the new types; gameboy.js keeps the rest
  const TYPE_CHART = {
    fire: { ice: 2, bug: 2 },
    water: { dragon: 0.5 },
    grass: { bug: 0.5, dragon: 0.5 },
    electric: { dragon: 0.5 },
    stone: { ice: 2, bug: 2 },
    flying: { bug: 2, ice: 0.5 },
    dark: { ghost: 2, dragon: 0.5 },
    steel: { ice: 2, bug: 0.5 },
    bug: { grass: 2, dark: 2, fire: 0.5, flying: 0.5, ghost: 0.5, steel: 0.5, bug: 0.5 },
    ghost: { ghost: 2, bug: 2, dark: 0.5, steel: 0.5 },
    ice: { grass: 2, flying: 2, dragon: 2, fire: 0.5, water: 0.5, ice: 0.5, steel: 0.5 },
    dragon: { dragon: 2, steel: 0.5, ice: 0.5 }
  };

  // ---------------------------------------------------------------- palettes
  const PALETTES = {
    ash: ['#8a8a92', '#4a4a52', '#c8c8d0', '#b0b0b8'],
    ember: ['#f08a4a', '#a8441c', '#ffd06a', '#ffe4c0'],
    coal: ['#5a5460', '#2a2530', '#ff8a3d', '#8a8490'],
    flame: ['#f05a3a', '#a02a18', '#ffd76a', '#ffb08a'],
    sun: ['#f7c94a', '#b08a12', '#fff6b0', '#ffe9a0'],
    gold: ['#e8c05a', '#a07a20', '#fff0b0', '#ffd98a'],
    bone: ['#e8e0c8', '#a89c80', '#fffbe8', '#d8d0b0'],
    sand: ['#e0c890', '#a89058', '#fff0c8', '#f0dcb0'],
    honey: ['#e8a83a', '#a87010', '#fff0a0', '#ffdc80'],
    leaf: ['#7fd06a', '#3f8a3a', '#c8f06a', '#e8ffd0'],
    moss: ['#6aa85a', '#3a6a34', '#a8d87a', '#c8e8a0'],
    fern: ['#4f9a6a', '#2a5a3a', '#8fd8a0', '#b8e8c0'],
    pine: ['#3f7a4a', '#23503a', '#7ab87a', '#a8d0a0'],
    jade: ['#5ac8a0', '#1f7a5a', '#a8f0d0', '#d0f8e0'],
    sea: ['#4a9ad8', '#1f5a8a', '#8fd4f2', '#d0eefc'],
    wave: ['#3a7ac8', '#1f4a8a', '#7ac0f0', '#b0e0f8'],
    ice: ['#8fe0f0', '#3a90a8', '#e0faff', '#c0f0ff'],
    snow: ['#d8f0ff', '#8fb8d0', '#ffffff', '#eef8ff'],
    sky: ['#9ad0e8', '#4a7a98', '#e8f8ff', '#f4fcff'],
    storm: ['#6a7a9a', '#3a4460', '#b8c8e8', '#8a9ab8'],
    dusk: ['#8a7ac8', '#4a3a7a', '#d0c0ff', '#e0d8ff'],
    night: ['#5a5a8a', '#2a2a48', '#9a9ac8', '#7a7aa8'],
    void: ['#3a3a4a', '#1a1a24', '#6a6a8a', '#4a4a5a'],
    ghost: ['#c8d8e8', '#7a8a9a', '#f4fbff', '#e0eaf4'],
    blood: ['#c84a4a', '#7a2020', '#ff9a8a', '#e87060'],
    rose: ['#e88ab0', '#a04a70', '#ffd0e0', '#ffb8d0'],
    plum: ['#a06ac8', '#5a3070', '#e0b8ff', '#d0a0f0'],
    iron: ['#9aa8b8', '#5a6878', '#d8e4f0', '#c0ccd8'],
    steel: ['#b0bcc8', '#6a7684', '#e8f0f8', '#d0dae4'],
    chrome: ['#c8d4e0', '#7a8698', '#ffffff', '#e0e8f0'],
    rust: ['#b07a4a', '#6a4428', '#e0a878', '#c89060'],
    copper: ['#d08a5a', '#8a4a24', '#f0b888', '#e0a070'],
    bronze: ['#c8a05a', '#7a5a28', '#f0d090', '#e0bc78'],
    clay: ['#c08a6a', '#7a4a34', '#e8b898', '#d8a080'],
    mud: ['#8a7a5a', '#4a3f2a', '#b8a882', '#a09070'],
    bark: ['#8a6a44', '#4a3420', '#b89a6a', '#a08050'],
    wood: ['#a07a4a', '#5a3f24', '#c8a070', '#b89060'],
    stone: ['#a8a08e', '#6a6356', '#d8d0bc', '#c0b8a4'],
    slate: ['#7a8494', '#414a58', '#a8b4c4', '#8f9aaa'],
    glass: ['#b8e0e8', '#6a9aa8', '#effcff', '#d8f0f6'],
    neon: ['#7ae8c0', '#1f8a6a', '#d0fff0', '#a0f8dc'],
    cyber: ['#8a9ae8', '#3a4aa8', '#c8d0ff', '#a8b8f8'],
    toxic: ['#a8d84a', '#5a8a1a', '#e0ff8a', '#c8f06a'],
    candy: ['#f0a0c8', '#b05a88', '#ffe0f0', '#ffc8e0'],
    cream: ['#f0e0c0', '#b0a080', '#fffbe8', '#f8f0d8'],
    coral: ['#f08a8a', '#a84a4a', '#ffd0c0', '#ffb8a8'],
    ink: ['#3a4458', '#1a2030', '#6a7a98', '#4a5468'],
    silver: ['#c0c8d0', '#7a828e', '#f0f4f8', '#dde2e8'],
    cinder: ['#a8643a', '#5a3018', '#e8a060', '#c88050'],
    marsh: ['#6a8a5a', '#3a5238', '#9ac07a', '#80a868']
  };

  // ---------------------------------------------------------------- bodies
  // r: rects on a 16x16 grid. e: eye anchor. m: crest anchor. b: belly.
  function S(r, e, m, b) { return { r: r, e: e || [6, 6], m: m || [7, 1], b: b || null }; }
  const SHAPES = {
    round: S([[4, 3, 8, 10], [3, 6, 10, 5]], [5, 7], [7, 1], [6, 10, 4, 3]),
    spiky: S([[5, 4, 6, 9], [3, 6, 10, 5], [4, 2, 2, 3], [10, 2, 2, 3], [7, 0, 2, 2]], [5, 7], [7, 0], [6, 10, 4, 2]),
    tear: S([[6, 2, 4, 4], [4, 6, 8, 7], [5, 13, 6, 2]], [5, 7], [7, 0], [6, 10, 4, 3]),
    rock: S([[3, 6, 10, 7], [2, 8, 12, 4], [4, 14, 4, 1], [10, 14, 3, 1]], [5, 8], [7, 3], [6, 11, 4, 2]),
    bird: S([[4, 4, 8, 6], [1, 2, 3, 6], [12, 2, 3, 6], [6, 10, 4, 4], [5, 14, 2, 1], [9, 14, 2, 1]], [6, 6], [7, 1], [6, 11, 4, 2]),
    ghost: S([[4, 3, 8, 8], [6, 11, 4, 3], [4, 12, 2, 2], [10, 12, 2, 2], [3, 6, 2, 4], [11, 6, 2, 4]], [5, 6], [7, 1], [6, 9, 4, 3]),
    armor: S([[3, 4, 10, 9], [1, 5, 3, 6], [12, 5, 3, 6], [4, 13, 3, 2], [9, 13, 3, 2], [6, 2, 4, 3]], [5, 7], [7, 0], [5, 9, 6, 3]),
    quadruped: S([[2, 7, 12, 6], [1, 9, 2, 2], [13, 9, 2, 2], [3, 13, 3, 2], [10, 13, 3, 2], [11, 4, 4, 4]], [6, 6], [7, 2], [3, 10, 7, 3]),
    hound: S([[2, 7, 11, 5], [9, 4, 5, 4], [1, 6, 2, 3], [3, 12, 2, 3], [9, 12, 2, 3], [11, 13, 3, 1]], [6, 6], [7, 2], [3, 9, 7, 3]),
    serpent: S([[6, 3, 6, 4], [8, 6, 5, 3], [6, 8, 6, 3], [3, 10, 6, 3], [4, 13, 7, 3]], [7, 4], [9, 1], [6, 9, 4, 2]),
    crab: S([[4, 6, 8, 5], [1, 3, 4, 4], [11, 3, 4, 4], [2, 11, 3, 3], [11, 11, 3, 3], [5, 11, 2, 3], [9, 11, 2, 3]], [5, 7], [7, 1], [6, 8, 4, 2]),
    mantis: S([[6, 3, 4, 3], [7, 6, 3, 8], [4, 5, 3, 2], [11, 5, 3, 2], [5, 13, 2, 2], [9, 13, 2, 2], [11, 2, 4, 2]], [7, 4], [7, 1], [6, 9, 3, 4]),
    spider: S([[5, 5, 6, 6], [7, 2, 2, 3], [1, 4, 4, 1], [11, 4, 4, 1], [1, 7, 4, 1], [11, 7, 4, 1], [2, 9, 3, 2], [11, 9, 3, 2], [6, 11, 4, 3]], [6, 6], [7, 1], [6, 8, 4, 2]),
    fish: S([[2, 6, 10, 5], [11, 7, 4, 3], [1, 7, 2, 3], [5, 4, 3, 2], [5, 10, 4, 2]], [4, 7], [7, 2], [5, 8, 5, 2]),
    whale: S([[1, 5, 12, 7], [12, 6, 3, 4], [2, 7, 3, 3], [4, 12, 7, 2], [2, 4, 3, 2]], [4, 7], [6, 1], [4, 9, 6, 3]),
    mushroom: S([[3, 2, 10, 5], [5, 7, 6, 6], [4, 13, 2, 2], [10, 13, 2, 2]], [6, 8], [7, 0], [6, 9, 4, 3]),
    flower: S([[5, 2, 6, 5], [7, 7, 2, 7], [2, 9, 4, 2], [10, 9, 4, 2]], [6, 4], [7, 0], [6, 4, 4, 2]),
    cactus: S([[6, 3, 4, 9], [4, 6, 2, 4], [10, 6, 2, 3], [4, 4, 2, 3], [10, 4, 2, 3], [7, 12, 2, 2]], [7, 5], [7, 1], [7, 7, 2, 4]),
    tree: S([[6, 6, 4, 7], [2, 3, 12, 5], [4, 1, 8, 3], [6, 13, 2, 2], [9, 13, 2, 2]], [6, 6], [7, 0], [7, 8, 3, 3]),
    bat: S([[5, 5, 6, 6], [2, 3, 4, 4], [10, 3, 4, 4], [6, 2, 4, 3], [6, 11, 2, 3], [9, 11, 2, 3]], [6, 6], [7, 1], [6, 7, 4, 3]),
    moth: S([[5, 4, 6, 6], [1, 2, 6, 6], [9, 2, 6, 6], [7, 1, 2, 3], [6, 10, 4, 2]], [6, 6], [7, 0], [6, 7, 4, 3]),
    beetle: S([[4, 4, 8, 7], [3, 7, 10, 4], [6, 2, 4, 3], [2, 11, 3, 2], [11, 11, 3, 2]], [5, 6], [7, 0], [6, 8, 4, 3]),
    snail: S([[6, 5, 7, 6], [2, 2, 4, 4], [4, 4, 4, 3], [5, 11, 7, 3]], [9, 7], [8, 2], [6, 12, 5, 2]),
    worm: S([[3, 8, 3, 4], [6, 7, 3, 4], [9, 8, 3, 4], [12, 9, 2, 3], [1, 9, 2, 3]], [13, 9], [12, 7], [6, 10, 6, 2]),
    jelly: S([[4, 3, 8, 6], [2, 5, 2, 4], [12, 5, 2, 4], [4, 9, 2, 4], [7, 9, 2, 5], [10, 9, 2, 4]], [5, 5], [7, 1], [6, 7, 4, 3]),
    eel: S([[2, 7, 12, 4], [12, 5, 3, 3], [1, 9, 2, 2], [6, 5, 2, 2]], [6, 8], [7, 4], [5, 8, 8, 2]),
    shark: S([[1, 7, 12, 4], [9, 4, 4, 3], [12, 8, 3, 3], [3, 10, 4, 2], [1, 6, 2, 3]], [5, 8], [7, 2], [3, 9, 6, 2]),
    mole: S([[4, 6, 9, 6], [2, 10, 4, 3], [11, 10, 4, 3], [3, 4, 3, 3], [11, 4, 3, 3]], [6, 8], [7, 2], [6, 9, 5, 3]),
    rabbit: S([[5, 5, 7, 8], [6, 0, 2, 6], [10, 0, 2, 6], [5, 13, 2, 2], [10, 13, 2, 2]], [6, 7], [7, 4], [6, 11, 5, 2]),
    boar: S([[2, 6, 11, 6], [12, 7, 4, 4], [2, 4, 4, 3], [3, 12, 2, 3], [9, 12, 2, 3], [0, 9, 2, 2]], [6, 8], [8, 3], [4, 9, 7, 3]),
    wolf: S([[2, 6, 11, 5], [10, 4, 4, 4], [1, 4, 2, 3], [3, 11, 2, 4], [10, 11, 2, 4], [12, 12, 3, 1]], [6, 6], [7, 1], [4, 9, 6, 2]),
    fox: S([[3, 6, 9, 5], [10, 4, 4, 4], [1, 3, 3, 4], [4, 11, 2, 3], [9, 11, 2, 3], [12, 12, 4, 2]], [6, 6], [7, 1], [5, 9, 5, 2]),
    bear: S([[2, 5, 12, 8], [10, 3, 4, 4], [2, 3, 3, 3], [3, 13, 3, 2], [10, 13, 3, 2]], [6, 7], [8, 1], [5, 9, 7, 3]),
    deer: S([[3, 6, 9, 6], [10, 3, 4, 4], [2, 5, 2, 4], [4, 4, 2, 3], [12, 1, 2, 4], [10, 13, 2, 2], [5, 13, 2, 2]], [6, 7], [11, 0], [5, 9, 6, 3]),
    ape: S([[3, 5, 10, 7], [1, 6, 3, 7], [12, 6, 3, 7], [4, 10, 3, 4], [9, 10, 3, 4], [6, 2, 4, 3]], [5, 6], [7, 0], [6, 8, 4, 3]),
    lizard: S([[3, 8, 9, 4], [11, 6, 4, 4], [1, 9, 3, 2], [2, 7, 2, 2], [3, 12, 2, 2], [10, 12, 2, 2]], [6, 7], [7, 3], [4, 9, 6, 2]),
    turtle: S([[4, 5, 8, 6], [2, 7, 3, 3], [11, 7, 3, 3], [3, 9, 2, 3], [11, 9, 2, 3], [6, 11, 5, 2], [6, 4, 5, 2]], [5, 6], [7, 2], [6, 7, 4, 3]),
    frog: S([[4, 5, 9, 6], [2, 6, 2, 4], [13, 6, 2, 4], [3, 11, 3, 3], [10, 11, 3, 3], [5, 3, 3, 2], [9, 3, 3, 2]], [6, 6], [7, 1], [6, 7, 5, 2]),
    croc: S([[3, 7, 10, 4], [12, 6, 4, 3], [1, 8, 3, 2], [3, 11, 2, 3], [9, 11, 2, 3], [13, 9, 2, 2]], [6, 6], [7, 3], [4, 8, 7, 2]),
    raptor: S([[4, 4, 7, 6], [10, 5, 4, 3], [2, 3, 3, 3], [4, 10, 2, 4], [9, 10, 2, 3], [10, 12, 4, 2], [1, 7, 3, 2]], [6, 6], [9, 1], [5, 7, 4, 3]),
    trex: S([[3, 4, 8, 7], [10, 4, 5, 4], [1, 2, 3, 3], [4, 11, 2, 4], [10, 11, 2, 3], [10, 13, 4, 2], [1, 8, 3, 2]], [5, 7], [7, 1], [4, 8, 5, 3]),
    ptera: S([[4, 5, 7, 5], [11, 6, 4, 3], [1, 2, 5, 4], [11, 2, 5, 3], [5, 10, 2, 3], [9, 10, 2, 3]], [6, 6], [7, 2], [5, 7, 4, 2]),
    mammoth: S([[1, 5, 12, 8], [10, 3, 4, 4], [2, 3, 3, 3], [2, 13, 2, 2], [11, 13, 2, 2], [0, 9, 2, 2], [15, 9, 2, 2]], [5, 7], [8, 1], [4, 9, 7, 3]),
    golem: S([[3, 4, 10, 10], [1, 5, 2, 6], [13, 5, 2, 6], [3, 14, 3, 1], [10, 14, 3, 1]], [5, 7], [7, 1], [5, 9, 6, 3]),
    statue: S([[4, 4, 8, 9], [6, 13, 4, 2], [5, 2, 6, 2], [3, 6, 2, 5], [11, 6, 2, 5]], [5, 6], [7, 0], [6, 9, 4, 3]),
    gear: S([[4, 3, 8, 8], [6, 1, 4, 2], [6, 11, 4, 2], [2, 5, 2, 4], [12, 5, 2, 4], [6, 6, 4, 3]], [6, 6], [7, 0], [6, 7, 4, 2]),
    robot: S([[4, 4, 8, 8], [6, 12, 4, 3], [5, 2, 2, 2], [9, 2, 2, 2], [3, 6, 2, 4], [11, 6, 2, 4]], [5, 6], [7, 0], [6, 8, 4, 2]),
    drone: S([[5, 5, 6, 5], [1, 2, 3, 2], [12, 2, 3, 2], [1, 11, 3, 2], [12, 11, 3, 2], [2, 4, 2, 2], [12, 4, 2, 2], [2, 9, 2, 2], [12, 9, 2, 2]], [6, 7], [7, 1], [6, 7, 4, 2]),
    tower: S([[5, 3, 6, 10], [4, 12, 8, 2], [3, 2, 10, 2], [6, 13, 4, 1]], [6, 5], [7, 0], [6, 7, 3, 4]),
    mask: S([[3, 3, 10, 9], [5, 5, 2, 3], [9, 5, 2, 3], [6, 9, 4, 2], [6, 12, 4, 2]], [5, 6], [7, 0], [6, 9, 4, 2]),
    lantern: S([[6, 3, 4, 9], [4, 1, 8, 3], [5, 12, 6, 2], [7, 0, 2, 1]], [6, 6], [7, 2], [6, 8, 4, 3]),
    wisp: S([[6, 3, 4, 7], [5, 7, 6, 4], [6, 11, 2, 3], [8, 11, 2, 3]], [6, 6], [7, 0], [6, 7, 4, 3]),
    eye: S([[3, 5, 10, 7], [6, 7, 4, 3], [1, 6, 2, 5], [13, 6, 2, 5]], [6, 7], [7, 2], [6, 7, 3, 3]),
    doll: S([[4, 4, 8, 7], [3, 2, 3, 3], [10, 2, 3, 3], [4, 11, 3, 3], [9, 11, 3, 3], [6, 1, 4, 2]], [5, 6], [7, 0], [6, 7, 4, 3]),
    imp: S([[5, 4, 6, 6], [7, 10, 2, 4], [3, 1, 3, 3], [10, 1, 3, 3], [10, 9, 4, 2]], [6, 6], [7, 0], [6, 6, 4, 2]),
    demon: S([[4, 3, 8, 8], [1, 1, 4, 4], [11, 1, 4, 4], [1, 6, 3, 6], [12, 6, 3, 6], [5, 11, 2, 4], [9, 11, 2, 4]], [5, 5], [7, 0], [6, 7, 4, 3]),
    angel: S([[4, 3, 8, 7], [1, 2, 3, 8], [12, 2, 3, 8], [5, 10, 2, 4], [9, 10, 2, 4], [6, 0, 4, 2]], [5, 5], [7, 0], [6, 6, 4, 3]),
    knight: S([[4, 3, 8, 9], [6, 12, 4, 3], [2, 5, 2, 5], [12, 5, 2, 5], [6, 1, 4, 2]], [5, 6], [7, 0], [6, 7, 5, 3]),
    crown: S([[3, 4, 10, 5], [2, 2, 3, 3], [7, 1, 3, 3], [12, 2, 2, 3], [4, 9, 8, 5]], [5, 6], [7, 0], [5, 10, 6, 3]),
    sword: S([[6, 1, 3, 10], [4, 8, 7, 2], [5, 11, 5, 3], [3, 1, 1, 6], [11, 1, 1, 6]], [6, 4], [7, 0], [6, 9, 3, 3]),
    comet: S([[7, 3, 6, 5], [2, 6, 6, 2], [1, 8, 4, 2], [3, 2, 3, 2], [7, 8, 3, 3]], [9, 5], [10, 1], [8, 6, 3, 2]),
    star: S([[6, 1, 4, 5], [2, 5, 12, 3], [4, 8, 8, 4], [2, 11, 4, 4], [10, 11, 4, 4], [6, 9, 4, 5]], [6, 6], [7, 0], [6, 7, 4, 3]),
    moon: S([[4, 2, 7, 10], [2, 4, 3, 6], [6, 12, 5, 2]], [7, 6], [8, 1], [6, 7, 3, 4]),
    sun: S([[4, 3, 8, 8], [6, 1, 2, 2], [6, 12, 2, 2], [1, 6, 2, 2], [12, 6, 2, 2], [2, 2, 2, 2], [11, 2, 2, 2], [2, 10, 2, 2], [11, 10, 2, 2]], [5, 5], [7, 0], [6, 7, 4, 3]),
    cloud: S([[2, 6, 12, 5], [4, 3, 5, 4], [9, 4, 4, 3], [3, 10, 10, 2]], [6, 6], [8, 1], [6, 8, 6, 2]),
    storm: S([[2, 5, 12, 4], [4, 2, 5, 3], [9, 3, 4, 3], [3, 9, 10, 2], [7, 10, 2, 3], [5, 12, 3, 2]], [6, 6], [8, 0], [6, 7, 6, 2]),
    crystal: S([[6, 1, 4, 6], [3, 4, 4, 5], [9, 5, 4, 5], [5, 9, 3, 5], [8, 10, 3, 4]], [6, 4], [7, 0], [6, 6, 3, 4]),
    icecube: S([[3, 4, 10, 9], [2, 6, 2, 4], [12, 6, 2, 4], [5, 3, 6, 2]], [6, 7], [7, 1], [6, 9, 5, 3]),
    snowman: S([[5, 6, 6, 7], [6, 2, 4, 4], [7, 9, 2, 2], [6, 6, 4, 2]], [6, 3], [7, 0], [6, 9, 4, 3]),
    ember: S([[6, 2, 4, 4], [4, 5, 8, 6], [5, 11, 6, 3]], [5, 6], [7, 0], [6, 8, 4, 3]),
    orb: S([[4, 4, 8, 8], [2, 6, 2, 4], [12, 6, 2, 4], [6, 12, 4, 1]], [6, 6], [7, 1], [6, 8, 4, 3]),
    shell: S([[4, 3, 9, 8], [2, 5, 3, 5], [6, 11, 6, 2], [7, 1, 5, 2]], [6, 6], [8, 1], [6, 7, 5, 3])
  };

  // ---------------------------------------------------------------- anatomy
  // A second pass of small rects on top of the body: ears, snouts, wings,
  // shells, claws, fins and tails. These are what make a wolf read as a wolf
  // and not as a brown quadruped, at the size the game actually draws.
  // keys: d dark, l light, b belly, k ink
  const DETAILS = {
    quadruped: [[10, 2, 2, 3, 'd'], [13, 2, 2, 2, 'd'], [14, 7, 1, 1, 'b'], [3, 13, 1, 2, 'l'], [10, 13, 1, 2, 'l'], [1, 5, 2, 3, 'd']],
    hound: [[10, 3, 2, 2, 'd'], [13, 3, 2, 2, 'd'], [13, 8, 2, 1, 'b'], [3, 9, 3, 2, 'l'], [3, 13, 1, 1, 'l'], [9, 13, 1, 1, 'l'], [1, 4, 2, 4, 'd']],
    wolf: [[10, 1, 2, 3, 'd'], [13, 2, 2, 3, 'd'], [12, 8, 3, 1, 'b'], [4, 9, 2, 3, 'l'], [3, 12, 1, 3, 'd'], [10, 12, 1, 3, 'd'], [0, 5, 2, 2, 'l']],
    fox: [[10, 0, 2, 4, 'd'], [13, 1, 2, 3, 'd'], [10, 1, 1, 2, 'b'], [12, 8, 3, 1, 'l'], [2, 7, 2, 3, 'd'], [0, 4, 2, 3, 'l'], [4, 11, 1, 3, 'd']],
    bear: [[11, 2, 2, 2, 'd'], [13, 2, 2, 2, 'd'], [11, 7, 2, 1, 'b'], [3, 12, 2, 3, 'd'], [10, 12, 2, 3, 'd'], [6, 9, 4, 2, 'l']],
    deer: [[5, 12, 1, 3, 'd'], [10, 12, 1, 3, 'd'], [11, 7, 2, 1, 'b'], [11, 8, 1, 1, 'l'], [2, 7, 2, 2, 'd']],
    boar: [[13, 7, 2, 2, 'b'], [12, 9, 1, 1, 'l'], [14, 9, 1, 1, 'l'], [3, 5, 2, 4, 'd'], [4, 12, 1, 2, 'l'], [10, 12, 1, 2, 'l']],
    ape: [[4, 5, 5, 1, 'd'], [2, 10, 2, 3, 'b'], [11, 10, 2, 3, 'b'], [6, 8, 4, 2, 'l'], [1, 7, 1, 2, 'l']],
    turtle: [[5, 6, 2, 2, 'l'], [8, 6, 2, 2, 'b'], [6, 9, 3, 1, 'd'], [4, 4, 2, 2, 'b'], [12, 9, 2, 1, 'd'], [3, 10, 1, 2, 'l'], [11, 10, 1, 2, 'l']],
    croc: [[12, 7, 4, 1, 'b'], [12, 9, 1, 1, 'l'], [14, 9, 1, 1, 'l'], [1, 7, 3, 1, 'd'], [3, 11, 2, 3, 'd'], [9, 11, 2, 3, 'd']],
    shark: [[3, 7, 1, 2, 'd'], [7, 2, 2, 3, 'd'], [12, 6, 2, 3, 'd'], [2, 10, 2, 1, 'l'], [10, 10, 2, 1, 'l'], [4, 6, 4, 1, 'l']],
    fish: [[12, 6, 2, 3, 'l'], [2, 7, 1, 2, 'd'], [5, 10, 3, 2, 'l'], [4, 5, 2, 1, 'l'], [9, 6, 1, 1, 'b']],
    whale: [[3, 3, 2, 1, 'd'], [12, 9, 3, 2, 'l'], [3, 11, 3, 1, 'd'], [9, 6, 1, 1, 'l'], [5, 4, 3, 1, 'b']],
    frog: [[4, 3, 3, 2, 'l'], [9, 3, 3, 2, 'l'], [6, 9, 4, 2, 'b'], [2, 10, 2, 2, 'd'], [12, 10, 2, 2, 'd'], [3, 12, 1, 1, 'l'], [12, 12, 1, 1, 'l']],
    lizard: [[8, 8, 1, 4, 'd'], [2, 12, 2, 2, 'l'], [10, 12, 2, 2, 'l'], [11, 7, 1, 1, 'b'], [6, 6, 4, 1, 'b']],
    serpent: [[6, 4, 5, 1, 'b'], [7, 8, 5, 1, 'l'], [5, 11, 5, 1, 'l'], [10, 3, 2, 1, 'k'], [1, 12, 2, 1, 'd']],
    crab: [[0, 2, 3, 2, 'd'], [13, 2, 3, 2, 'd'], [1, 3, 1, 1, 'l'], [14, 3, 1, 1, 'l'], [5, 6, 6, 1, 'l'], [4, 10, 2, 2, 'd']],
    spider: [[6, 9, 4, 2, 'd'], [5, 7, 1, 1, 'l'], [10, 7, 1, 1, 'l'], [7, 4, 2, 1, 'l'], [2, 9, 2, 1, 'b'], [12, 9, 2, 1, 'b']],
    mantis: [[1, 5, 3, 1, 'l'], [12, 5, 3, 1, 'l'], [7, 7, 3, 4, 'l'], [4, 11, 1, 2, 'd'], [11, 11, 1, 2, 'd'], [11, 1, 1, 3, 'd']],
    beetle: [[8, 4, 1, 6, 'd'], [5, 5, 2, 1, 'l'], [2, 11, 1, 2, 'l'], [13, 11, 1, 2, 'l'], [5, 9, 6, 1, 'b']],
    moth: [[2, 3, 2, 3, 'l'], [11, 3, 2, 3, 'l'], [3, 4, 1, 1, 'd'], [12, 4, 1, 1, 'd'], [6, 0, 1, 2, 'd'], [9, 0, 1, 2, 'd']],
    bat: [[4, 4, 1, 3, 'd'], [11, 4, 1, 3, 'd'], [6, 7, 1, 1, 'l'], [9, 7, 1, 1, 'l'], [3, 2, 2, 1, 'b'], [11, 2, 2, 1, 'b']],
    bird: [[11, 7, 2, 1, 'l'], [2, 7, 1, 3, 'd'], [13, 7, 1, 3, 'd'], [7, 12, 3, 2, 'd'], [5, 12, 5, 1, 'l'], [2, 2, 1, 2, 'b'], [13, 2, 1, 2, 'b']],
    rabbit: [[6, 1, 1, 4, 'b'], [10, 1, 1, 4, 'b'], [7, 9, 1, 1, 'd'], [4, 12, 1, 2, 'l'], [10, 12, 1, 2, 'l'], [4, 10, 1, 1, 'l']],
    mole: [[2, 11, 2, 1, 'l'], [11, 11, 2, 1, 'l'], [4, 9, 2, 1, 'b'], [7, 8, 2, 1, 'd'], [2, 3, 2, 2, 'd'], [11, 3, 2, 2, 'd']],
    eel: [[4, 6, 2, 1, 'l'], [8, 5, 2, 1, 'b'], [2, 8, 2, 1, 'l'], [11, 5, 1, 1, 'd']],
    jelly: [[4, 4, 3, 1, 'l'], [8, 3, 2, 1, 'b'], [4, 9, 1, 3, 'l'], [10, 9, 1, 3, 'l'], [7, 9, 1, 4, 'b']],
    snail: [[5, 4, 1, 3, 'l'], [7, 5, 2, 1, 'd'], [9, 6, 1, 1, 'l'], [5, 12, 1, 2, 'd'], [11, 12, 1, 2, 'd']],
    worm: [[3, 8, 2, 1, 'l'], [6, 7, 2, 1, 'l'], [9, 8, 2, 1, 'l'], [12, 9, 1, 1, 'l']],
    raptor: [[10, 9, 1, 1, 'l'], [11, 9, 1, 1, 'l'], [2, 3, 2, 2, 'd'], [1, 7, 2, 2, 'l'], [10, 12, 4, 1, 'd']],
    trex: [[10, 9, 2, 1, 'l'], [12, 9, 1, 1, 'l'], [2, 2, 2, 2, 'd'], [1, 8, 2, 2, 'l'], [10, 13, 4, 1, 'd'], [10, 5, 3, 1, 'b']],
    ptera: [[1, 2, 5, 1, 'd'], [11, 2, 5, 1, 'd'], [2, 3, 1, 2, 'b'], [13, 3, 1, 2, 'b'], [11, 7, 2, 1, 'l'], [5, 10, 1, 3, 'd']],
    mammoth: [[11, 9, 3, 1, 'l'], [12, 10, 1, 1, 'l'], [12, 9, 2, 3, 'b'], [2, 4, 3, 2, 'd'], [0, 9, 1, 3, 'd'], [15, 9, 1, 3, 'd']],
    shell: [[4, 4, 2, 2, 'l'], [8, 4, 3, 2, 'b'], [5, 8, 3, 1, 'd'], [6, 11, 3, 1, 'l']],
    robot: [[5, 6, 2, 1, 'l'], [9, 6, 2, 1, 'd'], [5, 10, 6, 1, 'd'], [4, 12, 8, 1, 'l']],
    gear: [[4, 4, 3, 1, 'l'], [9, 4, 4, 1, 'd'], [4, 8, 8, 1, 'd']],
    tower: [[6, 4, 4, 2, 'l'], [3, 8, 10, 1, 'd'], [4, 11, 8, 1, 'b']],
    drone: [[5, 6, 2, 2, 'l'], [9, 6, 2, 2, 'd'], [6, 9, 4, 1, 'b']],
    demon: [[2, 2, 2, 2, 'l'], [12, 2, 2, 2, 'l'], [3, 7, 2, 4, 'd'], [11, 7, 2, 4, 'd'], [6, 9, 4, 2, 'b']],
    imp: [[4, 2, 2, 2, 'l'], [10, 2, 2, 2, 'l'], [6, 9, 4, 1, 'b'], [10, 9, 3, 1, 'd']],
    knight: [[4, 4, 1, 4, 'l'], [11, 4, 1, 4, 'd'], [6, 9, 4, 2, 'b'], [5, 3, 6, 1, 'l']],
    golem: [[4, 5, 3, 2, 'l'], [9, 5, 4, 2, 'd'], [5, 10, 2, 2, 'b'], [9, 10, 2, 2, 'b']],
    statue: [[4, 5, 2, 3, 'l'], [10, 5, 2, 3, 'd'], [6, 9, 4, 1, 'b']],
    orb: [[5, 5, 3, 2, 'l'], [9, 7, 2, 1, 'd'], [6, 11, 4, 1, 'b']],
    wisp: [[6, 4, 4, 1, 'l'], [5, 8, 2, 1, 'd'], [9, 8, 2, 1, 'd'], [6, 10, 4, 2, 'l']]
  };

  // ---------------------------------------------------------------- crests
  const MARKS = {
    flame: [[-1, -4, 2, 2, 'l'], [0, -2, 3, 2, 'l'], [-1, 0, 2, 2, 'd']],
    horn: [[0, -3, 2, 3, 'l'], [3, -3, 2, 3, 'l']],
    crest: [[-1, -3, 5, 2, 'l'], [0, -2, 3, 2, 'd']],
    fin: [[0, -3, 2, 4, 'l'], [2, -1, 3, 2, 'd']],
    leaf: [[0, -3, 3, 2, 'l'], [2, -1, 2, 2, 'd']],
    bolt: [[0, -4, 2, 3, 'l'], [2, -2, 2, 3, 'l']],
    gem: [[0, -2, 3, 3, 'l'], [1, -1, 1, 1, 'd']],
    skull: [[-1, -2, 5, 3, 'l'], [0, 0, 3, 2, 'd'], [1, 1, 1, 1, 'l']],
    crown: [[-2, -2, 7, 2, 'l'], [0, -4, 2, 2, 'l'], [4, -4, 2, 2, 'l']],
    feather: [[0, -4, 2, 5, 'l'], [-2, -2, 2, 3, 'd']],
    wing: [[-3, -2, 3, 4, 'l'], [2, -2, 3, 4, 'l']],
    tail: [[2, 0, 4, 2, 'l'], [5, -2, 2, 3, 'd']],
    claw: [[-2, 0, 2, 3, 'l'], [1, 0, 2, 3, 'l'], [4, 0, 2, 2, 'l']],
    antenna: [[-2, -4, 2, 4, 'l'], [3, -4, 2, 4, 'l']],
    shell: [[-1, -1, 5, 3, 'l'], [0, 0, 3, 1, 'd']],
    mask: [[-1, -1, 5, 3, 'l'], [0, 1, 3, 1, 'd']],
    rune: [[0, -3, 2, 5, 'l'], [1, -1, 3, 1, 'l'], [1, 1, 3, 1, 'l']],
    star: [[1, -3, 2, 3, 'l'], [0, -1, 4, 2, 'l']],
    scar: [[0, 0, 4, 1, 'd'], [1, -2, 1, 4, 'd']],
    eye3: [[-1, -2, 2, 2, 'l'], [2, -2, 2, 2, 'l'], [1, -4, 1, 2, 'd']],
    puff: [[0, -2, 3, 3, 'l']],
    coin: [[0, -2, 3, 3, 'l'], [1, -1, 1, 1, 'd']],
    tongue: [[0, 0, 2, 3, 'd'], [0, 2, 2, 1, 'l']],
    beak: [[0, -1, 4, 2, 'l'], [3, 0, 2, 1, 'd']],
    jaw: [[-1, 0, 5, 2, 'd'], [0, 2, 4, 1, 'l']],
    crystal: [[0, -3, 2, 5, 'l'], [2, -1, 2, 3, 'l'], [-1, -1, 2, 2, 'd']],
    wisp: [[-1, -3, 2, 2, 'l'], [1, -1, 2, 2, 'l']],
    gear: [[-2, -2, 5, 2, 'l'], [0, -1, 3, 1, 'd']],
    rivet: [[-1, -1, 3, 3, 'l'], [0, 0, 1, 1, 'd']],
    rock: [[-1, -2, 5, 3, 'l'], [1, -1, 2, 1, 'd']],
    wind: [[0, -3, 2, 4, 'l'], [3, -1, 2, 3, 'b']]
  };

  // ---------------------------------------------------------------- species
  const SPECIES = {};
  function def(id, name, type, hp, atk, dfn, spd, pal, shape, mark, ability, moves, habitat, rarity, note, evo, from) {
    if (SPECIES[id]) throw new Error('duplicate species ' + id);
    const p = PALETTES[pal] || PALETTES.stone;
    const s = {
      id: id, name: name, type: type,
      hp: hp, atk: atk, def: dfn, spd: spd,
      body: p[0], dark: p[1], light: p[2], belly: p[3],
      shape: shape, mark: mark, pal: pal,
      moves: String(moves).split(' '), ability: ability,
      note: note, habitat: habitat, rarity: rarity, art: 'dex',
      evo: evo || null
    };
    if (from) s.from = from;
    SPECIES[id] = s;
  }
  // ---------------------------------------------------------------- beasts
  def('cindercub', 'CINDERCUB', 'fire', 8, 14, 6, 11, 'ember', 'quadruped', 'flame', 'flame', 'ember tackle growl', 'forest', 2, 'A cub that sneezes sparks and chases its own tail.', [{ to: 'cinderfang', lv: 16 }]);
  def('meadowkit', 'MEADOWKIT', 'grass', 10, 10, 9, 9, 'leaf', 'quadruped', 'leaf', 'lash', 'vine tackle mend', 'meadow', 2, 'Sleeps in the clover and wakes up hungry.', [{ to: 'meadowlyre', lv: 15 }]);
  def('rivermink', 'RIVERMINK', 'water', 9, 11, 8, 12, 'wave', 'hound', 'fin', 'heal', 'bubble tackle mend', 'water', 2, 'Keeps its fur wet and its opinions to itself.', [{ to: 'rivermaw', lv: 17 }]);
  def('bramboar', 'BRAMBOAR', 'grass', 13, 13, 10, 6, 'moss', 'boar', 'crest', 'guard', 'vine rocktoss growl', 'forest', 3, 'It charges first and thinks about it never.', [{ to: 'thornboar', lv: 22 }]);
  def('duskwolf', 'DUSKWOLF', 'dark', 8, 15, 6, 14, 'night', 'wolf', 'skull', 'drain', 'shade tackle growl', 'ruins', 3, 'Howls at a moon that is not there.', [{ to: 'moonfang', lv: 20 }]);
  def('emberfox', 'EMBERFOX', 'fire', 7, 14, 5, 16, 'cinder', 'fox', 'feather', 'flame', 'ember tackle growl', 'meadow', 3, 'Its tail leaves a warm line in the dark.', [{ to: 'flarefox', lv: 18 }]);
  def('stonebear', 'STONEBEAR', 'stone', 16, 13, 14, 4, 'stone', 'bear', 'claw', 'guard', 'rocktoss tackle growl', 'cave', 3, 'Sits so still that moss mistakes it for a hill.', [{ to: 'cragbear', lv: 24 }]);
  def('frosthare', 'FROSTHARE', 'ice', 8, 10, 7, 17, 'snow', 'rabbit', 'puff', 'heal', 'frost tackle mend', 'mountain', 2, 'Leaves small frozen footprints that nobody follows.', [{ to: 'glacierhare', lv: 19 }]);
  def('sandmole', 'SANDMOLE', 'stone', 11, 10, 12, 7, 'sand', 'mole', 'claw', 'slam', 'grit tackle growl', 'cave', 2, 'Digs a tunnel, forgets why, digs another.', [{ to: 'dunemole', lv: 18 }]);
  def('sprigdeer', 'SPRIGDEER', 'grass', 10, 11, 9, 13, 'fern', 'deer', 'leaf', 'heal', 'vine tackle mend', 'forest', 2, 'Antlers bud in spring and drop leaves in autumn.', [{ to: 'antlerdeer', lv: 21 }]);
  def('nightape', 'NIGHTAPE', 'dark', 12, 15, 9, 10, 'dusk', 'ape', 'mask', 'slam', 'hex tackle growl', 'ruins', 3, 'Wears a carved face so you cannot read its own.', [{ to: 'shadowape', lv: 23 }]);
  def('honeybear', 'HONEYBEAR', 'grass', 15, 11, 13, 5, 'honey', 'bear', 'coin', 'guard', 'vine bite growl', 'forest', 2, 'Smells of honey and does not share.', [{ to: 'honeytank', lv: 20 }]);
  def('thornrat', 'THORNRAT', 'grass', 7, 9, 6, 15, 'moss', 'mole', 'tail', 'lash', 'vine bite growl', 'meadow', 1, 'A hedge with a bad temper and four legs.', [{ to: 'briaratt', lv: 16 }]);
  def('marshmink', 'MARSHMINK', 'water', 9, 10, 8, 13, 'marsh', 'quadruped', 'fin', 'heal', 'bubble tackle mend', 'water', 2, 'Builds a dam out of other people\'s sticks.', [{ to: 'bogmink', lv: 17 }]);
  def('coalhound', 'COALHOUND', 'fire', 10, 16, 7, 12, 'coal', 'hound', 'skull', 'flame', 'cinder tackle growl', 'cave', 3, 'Sleeps in the forge ashes and wakes up glowing.', [{ to: 'ashhound', lv: 18 }]);
  def('windpup', 'WINDPUP', 'flying', 8, 12, 6, 16, 'sky', 'hound', 'feather', 'dive', 'gust tackle growl', 'meadow', 2, 'Runs so fast it trips over its own breeze.', [{ to: 'galehound', lv: 18 }]);
  def('cliffape', 'CLIFFAPE', 'stone', 14, 12, 13, 7, 'slate', 'ape', 'rune', 'slam', 'rocktoss tackle growl', 'mountain', 3, 'Carves warnings into the cliffs. Mostly about itself.');
  def('burrowbat', 'BURROWBAT', 'dark', 6, 11, 5, 17, 'void', 'bat', 'antenna', 'drain', 'shade gust growl', 'cave', 2, 'Hangs in the dark and listens for footsteps.');

  def('cinderfang', 'CINDERFANG', 'fire', 12, 20, 9, 15, 'cinder', 'hound', 'flame', 'flame', 'flamewheel ember growl', 'forest', 3, 'The pup grew up and the sparks grew teeth.', [{ to: 'infernox', lv: 30 }], 'cindercub');
  def('infernox', 'INFERNOX', 'fire', 16, 26, 12, 18, 'blood', 'demon', 'crown', 'flame', 'inferno flamewheel roar', 'ruins', 4, 'A furnace with a grudge and a crown of smoke.', null, 'cinderfang');
  def('meadowlyre', 'MEADOWLYRE', 'grass', 14, 14, 12, 12, 'leaf', 'deer', 'leaf', 'lash', 'razorleaf vine mend', 'meadow', 3, 'Its antlers hum when the wind is right.', null, 'meadowkit');
  def('rivermaw', 'RIVERMAW', 'water', 13, 16, 11, 16, 'sea', 'shark', 'fin', 'heal', 'aquajet bubble growl', 'water', 3, 'Half river, half appetite.', null, 'rivermink');
  def('thornboar', 'THORNBOAR', 'grass', 18, 18, 14, 8, 'bark', 'mammoth', 'horn', 'guard', 'razorleaf boulder growl', 'forest', 4, 'The bramble grew a body to carry it around.', null, 'bramboar');
  def('moonfang', 'MOONFANG', 'dark', 12, 20, 8, 18, 'night', 'hound', 'star', 'drain', 'nightfall shade growl', 'ruins', 4, 'Its howl opens a small hole in the night.', null, 'duskwolf');
  def('flarefox', 'FLAREFOX', 'fire', 11, 19, 7, 21, 'flame', 'wolf', 'flame', 'flame', 'flamewheel ember growl', 'meadow', 4, 'Nine tails, all of them on fire, none of them sorry.', null, 'emberfox');
  def('cragbear', 'CRAGBEAR', 'stone', 22, 17, 18, 5, 'slate', 'mammoth', 'gem', 'guard', 'boulder rocktoss growl', 'mountain', 4, 'A walking cliff with a bad morning.', null, 'stonebear');
  def('glacierhare', 'GLACIERHARE', 'ice', 12, 14, 10, 21, 'snow', 'deer', 'crest', 'heal', 'blizzard frost mend', 'mountain', 3, 'Its shadow is always a little frozen.', null, 'frosthare');
  def('dunemole', 'DUNEMOLE', 'stone', 16, 14, 16, 9, 'sand', 'boar', 'gem', 'slam', 'boulder grit growl', 'cave', 3, 'Swims through sand like water and eats the rocks.', null, 'sandmole');
  def('antlerdeer', 'ANTLERDEER', 'grass', 14, 15, 13, 17, 'fern', 'mammoth', 'crown', 'heal', 'bloom razorleaf mend', 'forest', 4, 'Every spring its antlers grow a small garden.', null, 'sprigdeer');
  def('shadowape', 'SHADOWAPE', 'dark', 17, 20, 13, 12, 'dusk', 'golem', 'skull', 'slam', 'nightfall hex roar', 'ruins', 4, 'Took the mask off once. Nobody talks about it.', null, 'nightape');
  def('honeytank', 'HONEYTANK', 'grass', 20, 15, 17, 6, 'honey', 'mammoth', 'coin', 'guard', 'bloom vine growl', 'forest', 3, 'Armoured in wax and completely unwilling to move.', null, 'honeybear');
  def('briaratt', 'BRIARATT', 'grass', 9, 12, 8, 19, 'marsh', 'boar', 'claw', 'lash', 'razorleaf bite growl', 'meadow', 2, 'Fast, spiky, and always exactly where you step.', null, 'thornrat');
  def('bogmink', 'BOGMINK', 'water', 12, 13, 11, 17, 'marsh', 'hound', 'tail', 'heal', 'tidal aquajet mend', 'water', 3, 'Knows every safe path through the bog. Charges for it.', null, 'marshmink');
  def('ashhound', 'ASHHOUND', 'fire', 14, 21, 9, 15, 'coal', 'wolf', 'flame', 'drain', 'flamewheel cinder growl', 'cave', 4, 'Breathes smoke, eats embers, never cools down.', null, 'coalhound');
  def('galehound', 'GALEHOUND', 'flying', 12, 17, 9, 21, 'sky', 'wolf', 'feather', 'dive', 'divebomb gust growl', 'meadow', 3, 'Runs on the wind and arrives before its own bark.', null, 'windpup');

  // ---------------------------------------------------------------- reptiles
  def('raptrips', 'RAPTTRIPS', 'fire', 9, 15, 7, 15, 'flame', 'raptor', 'claw', 'flame', 'ember tackle growl', 'mountain', 2, 'Small, quick, and convinced it is enormous.', [{ to: 'raptorax', lv: 18 }]);
  def('rexbone', 'REXBONE', 'stone', 16, 17, 14, 6, 'bone', 'trex', 'skull', 'guard', 'rocktoss tackle growl', 'ruins', 4, 'The skeleton kept walking after the rest gave up.', [{ to: 'bonetitan', lv: 26 }]);
  def('emberlisk', 'EMBERLISK', 'fire', 8, 13, 8, 12, 'ember', 'lizard', 'flame', 'flame', 'cinder tackle growl', 'mountain', 2, 'Suns itself on hot stone and hisses at clouds.', [{ to: 'flamelisk', lv: 17 }]);
  def('frilltoad', 'FRILLTOAD', 'water', 12, 10, 11, 8, 'marsh', 'frog', 'tongue', 'heal', 'bubble tackle mend', 'water', 2, 'Puffs its throat at anything bigger than a boot.', [{ to: 'bullytoad', lv: 18 }]);
  def('shellback', 'SHELLBACK', 'water', 15, 11, 16, 6, 'sea', 'turtle', 'shell', 'guard', 'bubble rocktoss growl', 'water', 2, 'Has been crossing the same pond for forty years.', [{ to: 'tideshell', lv: 20 }]);
  def('crocutide', 'CROCUTIDE', 'water', 13, 15, 11, 9, 'marsh', 'croc', 'jaw', 'slam', 'aquajet tackle growl', 'water', 3, 'Waits in the shallows with the patience of a rock.', [{ to: 'marshjaw', lv: 21 }]);
  def('pterodusk', 'PTERODUSK', 'flying', 9, 14, 7, 17, 'sky', 'ptera', 'wing', 'dive', 'gust wingcut growl', 'mountain', 2, 'Circles the cliffs looking for a lift home.', [{ to: 'skyrend', lv: 22 }]);
  def('geomander', 'GEOMANDER', 'stone', 12, 12, 13, 9, 'slate', 'lizard', 'crystal', 'guard', 'grit rocktoss growl', 'cave', 3, 'Grows a new crystal scale for every year survived.', [{ to: 'crystalisk', lv: 19 }, { to: 'glasstail', lv: 19 }]);
  def('pyrosaur', 'PYROSAUR', 'fire', 15, 18, 12, 9, 'flame', 'trex', 'flame', 'flame', 'flamewheel ember growl', 'mountain', 4, 'Each footstep leaves a small burnt print.', [{ to: 'magmasaur', lv: 28 }]);
  def('glaciosaur', 'GLACIOSAUR', 'ice', 16, 17, 14, 7, 'snow', 'trex', 'crystal', 'guard', 'frost blizzard growl', 'mountain', 4, 'Its breath freezes the rain before it lands.', [{ to: 'permafrost', lv: 28 }]);
  def('venomtail', 'VENOMTAIL', 'bug', 9, 13, 8, 14, 'toxic', 'lizard', 'tongue', 'drain', 'pin bite growl', 'cave', 2, 'The tail rattles a warning it does not mean.', [{ to: 'toxintail', lv: 18 }]);
  def('sandviper', 'SANDVIPER', 'stone', 8, 14, 9, 13, 'sand', 'serpent', 'tail', 'slam', 'grit rocktoss growl', 'ruins', 2, 'Buries itself and waits for the road to walk past.', [{ to: 'duneserp', lv: 19 }]);
  def('mudlurk', 'MUDLURK', 'water', 14, 13, 12, 7, 'mud', 'croc', 'tail', 'guard', 'bubble rocktoss growl', 'cave', 3, 'Mostly mud, partly teeth, entirely patient.', [{ to: 'bogjaw', lv: 20 }]);
  def('titanscale', 'TITANSCALE', 'dragon', 20, 22, 19, 10, 'bronze', 'trex', 'shell', 'slam', 'drakefang boulder roar', 'ruins', 5, 'The old kings carved their treaties on its back.', null);
  def('drakelin', 'DRAKELIN', 'dragon', 11, 15, 10, 11, 'plum', 'serpent', 'horn', 'drain', 'drakefang tackle growl', 'ruins', 4, 'A hatchling that already looks down on you.', [{ to: 'drakon', lv: 24 }]);
  def('skysaur', 'SKYSAUR', 'flying', 13, 15, 11, 16, 'sky', 'ptera', 'crest', 'dive', 'wingcut divebomb growl', 'mountain', 3, 'Rides the storm front and shouts at the thunder.', [{ to: 'skywyrm', lv: 26 }]);
  def('thorngecko', 'THORNGECKO', 'grass', 7, 11, 7, 16, 'fern', 'lizard', 'leaf', 'lash', 'vine bite growl', 'forest', 1, 'A leaf that decided to have legs and opinions.', [{ to: 'bramblegecko', lv: 17 }]);

  def('raptorax', 'RAPTORAX', 'fire', 13, 22, 10, 18, 'blood', 'trex', 'claw', 'flame', 'flamewheel ember roar', 'mountain', 3, 'Hunts in threes. You only ever see one.', [{ to: 'tyrantor', lv: 32 }], 'raptrips');
  def('tyrantor', 'TYRANTOR', 'fire', 17, 27, 13, 20, 'blood', 'mammoth', 'crown', 'flame', 'inferno flamewheel roar', 'ruins', 5, 'The mountain remembers when this ruled it.', null, 'raptorax');
  def('bonetitan', 'BONETITAN', 'stone', 21, 22, 20, 8, 'bone', 'golem', 'skull', 'guard', 'boulder rocktoss growl', 'ruins', 5, 'Bones of a hundred beasts, walking as one.', null, 'rexbone');
  def('flamelisk', 'FLAMELISK', 'fire', 12, 17, 11, 15, 'flame', 'croc', 'crest', 'flame', 'flamewheel cinder growl', 'mountain', 3, 'Sheds its skin as warm ash once a year.', null, 'emberlisk');
  def('bullytoad', 'BULLYTOAD', 'water', 16, 13, 14, 10, 'marsh', 'croc', 'shell', 'guard', 'tidal bubble growl', 'water', 3, 'Inflates to twice its size and twice its confidence.', null, 'frilltoad');
  def('tideshell', 'TIDESHELL', 'water', 20, 14, 21, 7, 'sea', 'shell', 'fin', 'guard', 'tidal rocktoss growl', 'water', 3, 'Carries a whole tide pool on its back.', null, 'shellback');
  def('marshjaw', 'MARSHJAW', 'water', 17, 19, 14, 11, 'mud', 'trex', 'jaw', 'slam', 'tidal aquajet growl', 'water', 4, 'The pond closes like a door behind it.', null, 'crocutide');
  def('skyrend', 'SKYREND', 'flying', 13, 19, 10, 21, 'sky', 'bird', 'crown', 'dive', 'divebomb wingcut roar', 'mountain', 4, 'Its shadow crosses the valley before its cry.', null, 'pterodusk');
  def('crystalisk', 'CRYSTALISK', 'stone', 16, 15, 17, 11, 'glass', 'croc', 'gem', 'guard', 'boulder grit growl', 'cave', 4, 'Every scale is a different year of weather.', null, 'geomander');
  def('magmasaur', 'MAGMASAUR', 'fire', 19, 23, 16, 10, 'blood', 'golem', 'flame', 'flame', 'inferno flamewheel roar', 'mountain', 5, 'It does not breathe fire. It is fire.', null, 'pyrosaur');
  def('permafrost', 'PERMAFROST', 'ice', 20, 21, 18, 8, 'snow', 'golem', 'crystal', 'guard', 'blizzard frost growl', 'mountain', 5, 'Where it sleeps, the ground never thaws again.', null, 'glaciosaur');
  def('toxintail', 'TOXINTAIL', 'bug', 13, 17, 11, 18, 'toxic', 'serpent', 'tongue', 'drain', 'swarm pin growl', 'cave', 3, 'One drop of its venom stops a river.', null, 'venomtail');
  def('duneserp', 'DUNESERP', 'stone', 12, 18, 12, 16, 'sand', 'demon', 'crest', 'slam', 'boulder grit growl', 'ruins', 3, 'Moves under the dunes like a rumour.', null, 'sandviper');
  def('bogjaw', 'BOGJAW', 'water', 18, 17, 16, 8, 'mud', 'trex', 'skull', 'guard', 'tidal bubble growl', 'cave', 4, 'The bog itself grew a mouth and used it.', null, 'mudlurk');
  def('drakon', 'DRAKON', 'dragon', 15, 21, 14, 15, 'plum', 'demon', 'horn', 'drain', 'drakefang nightfall roar', 'ruins', 5, 'Old enough to remember being worshipped. Bored of it.', null, 'drakelin');
  def('skywyrm', 'SKYWYRM', 'flying', 17, 20, 15, 19, 'sky', 'serpent', 'crest', 'dive', 'divebomb wingcut roar', 'mountain', 4, 'Coils around the peak and calls it a nest.', null, 'skysaur');
  def('bramblegecko', 'BRAMBLEGECKO', 'grass', 10, 15, 10, 19, 'pine', 'croc', 'leaf', 'lash', 'razorleaf vine growl', 'forest', 2, 'Grows thorns where the light hits it.', null, 'thorngecko');
  // ---------------------------------------------------------------- birds
  def('zephyrfin', 'ZEPHYRFIN', 'flying', 7, 13, 5, 16, 'sky', 'bird', 'fin', 'dive', 'gust tackle growl', 'meadow', 1, 'Rides the updraught above the road all day.', [{ to: 'galecrest', lv: 17 }]);
  def('cragbeak', 'CRAGBEAK', 'stone', 11, 13, 11, 9, 'slate', 'bird', 'beak', 'slam', 'grit rocktoss growl', 'mountain', 2, 'Cracks stones for lunch and holds grudges.', [{ to: 'stonebeak', lv: 19 }]);
  def('nightowl', 'NIGHTOWL', 'dark', 9, 13, 7, 14, 'night', 'bird', 'mask', 'drain', 'shade gust growl', 'forest', 2, 'Its face is a mask it never takes off.', [{ to: 'hollowowl', lv: 20 }]);
  def('sunwing', 'SUNWING', 'fire', 8, 14, 7, 15, 'sun', 'bird', 'feather', 'flame', 'ember gust growl', 'meadow', 2, 'Warms its wings in the last light of the day.', [{ to: 'dawnwing', lv: 22 }]);
  def('stormcrow', 'STORMCROW', 'electric', 8, 13, 6, 17, 'storm', 'bird', 'bolt', 'bolt', 'spark gust growl', 'mountain', 2, 'Sits on the wire and waits for the weather.', [{ to: 'thundercrow', lv: 23 }]);
  def('pufflet', 'PUFFLET', 'flying', 9, 8, 9, 10, 'cream', 'cloud', 'puff', 'heal', 'gust tackle mend', 'meadow', 1, 'Mostly fluff. Slightly more fluff underneath.', [{ to: 'cloudrake', lv: 16 }]);
  def('galewing', 'GALEWING', 'flying', 10, 15, 8, 18, 'sky', 'bird', 'wing', 'dive', 'wingcut gust growl', 'meadow', 3, 'One wingbeat and the grass lies flat.', [{ to: 'tempestwing', lv: 24 }]);
  def('emberhawk', 'EMBERHAWK', 'fire', 9, 16, 7, 17, 'ember', 'bird', 'claw', 'flame', 'ember wingcut growl', 'mountain', 3, 'Drops out of the sun and leaves a line of smoke.', [{ to: 'pyrehawk', lv: 23 }]);
  def('frostplume', 'FROSTPLUME', 'ice', 10, 13, 9, 16, 'snow', 'bird', 'crest', 'heal', 'frost gust mend', 'mountain', 3, 'Its feathers ring like glass in the cold.', [{ to: 'rimefeather', lv: 21 }]);
  def('mothqueen', 'MOTHQUEEN', 'bug', 13, 15, 11, 16, 'plum', 'moth', 'crown', 'drain', 'swarm haunt growl', 'forest', 4, 'The lantern light belongs to her. All of it.', null);
  def('skywhale', 'SKYWHALE', 'water', 22, 17, 18, 9, 'sky', 'whale', 'crown', 'heal', 'tidal bubble roar', 'mountain', 5, 'Swims through cloud and sings to the valley.', null);
  def('bramblefin', 'BRAMBLEFIN', 'grass', 9, 12, 9, 13, 'fern', 'bird', 'leaf', 'lash', 'vine gust growl', 'forest', 2, 'Nests in thorn bushes and dares you to reach in.', [{ to: 'thornwing', lv: 18 }]);
  def('duskbat', 'DUSKBAT', 'dark', 7, 12, 6, 17, 'night', 'bat', 'wing', 'drain', 'shade bite growl', 'cave', 2, 'Leaves the cave at dusk in a cloud of wings.', [{ to: 'nightbat', lv: 18 }]);
  def('thunderbeak', 'THUNDERBEAK', 'electric', 9, 15, 7, 16, 'storm', 'bird', 'star', 'bolt', 'spark thunder growl', 'mountain', 3, 'Its call arrives before the lightning does.', [{ to: 'stormbeak', lv: 22 }]);
  def('gustling', 'GUSTLING', 'flying', 6, 10, 5, 18, 'sky', 'wisp', 'puff', 'dive', 'gust tackle growl', 'meadow', 1, 'A breeze that got curious about legs.', [{ to: 'windsprite', lv: 15 }]);

  def('galecrest', 'GALECREST', 'flying', 11, 17, 8, 21, 'sky', 'ptera', 'crest', 'dive', 'divebomb wingcut growl', 'meadow', 3, 'The crest on its head turns with the wind.', null, 'zephyrfin');
  def('stonebeak', 'STONEBEAK', 'stone', 15, 17, 15, 11, 'slate', 'ptera', 'claw', 'slam', 'boulder rocktoss growl', 'mountain', 3, 'A beak that has opened a mountain once.', null, 'cragbeak');
  def('hollowowl', 'HOLLOWOWL', 'dark', 13, 17, 10, 18, 'night', 'ptera', 'skull', 'drain', 'nightfall shade growl', 'forest', 4, 'Its face is empty. Its voice is not.', null, 'nightowl');
  def('dawnwing', 'DAWNWING', 'fire', 12, 18, 10, 19, 'comet', 'ptera', 'star', 'flame', 'flamewheel wingcut growl', 'meadow', 4, 'Brings the light up over the ridge each morning.', null, 'sunwing');
  def('thundercrow', 'THUNDERCROW', 'electric', 12, 18, 9, 21, 'cloud', 'ptera', 'crest', 'bolt', 'thunder spark growl', 'mountain', 4, 'Where it lands, the air tastes of metal.', null, 'stormcrow');
  def('cloudrake', 'CLOUDRAKE', 'flying', 14, 13, 13, 14, 'cream', 'storm', 'crest', 'heal', 'gust wingcut mend', 'meadow', 3, 'A cloud with a spine and a home address.', null, 'pufflet');
  def('tempestwing', 'TEMPESTWING', 'flying', 14, 21, 11, 23, 'sky', 'angel', 'wing', 'dive', 'divebomb wingcut roar', 'mountain', 4, 'Wings wide enough to shade a whole field.', null, 'galewing');
  def('pyrehawk', 'PYREHAWK', 'fire', 13, 22, 10, 21, 'sun', 'ptera', 'flame', 'flame', 'inferno wingcut growl', 'mountain', 4, 'Leaves a burning ring where it strikes.', null, 'emberhawk');
  def('rimefeather', 'RIMEFEATHER', 'ice', 14, 18, 13, 19, 'snow', 'ptera', 'crystal', 'heal', 'blizzard frost mend', 'mountain', 4, 'Every feather is a small frozen blade.', null, 'frostplume');
  def('thornwing', 'THORNWING', 'grass', 13, 16, 12, 17, 'fern', 'ptera', 'tail', 'lash', 'razorleaf wingcut growl', 'forest', 3, 'Its nest is a warning to the whole wood.', null, 'bramblefin');
  def('nightbat', 'NIGHTBAT', 'dark', 10, 16, 8, 21, 'night', 'demon', 'crown', 'drain', 'nightfall shade growl', 'cave', 3, 'The dark moves with it, not after it.', null, 'duskbat');
  def('stormbeak', 'STORMBEAK', 'electric', 13, 20, 10, 20, 'cloud', 'ptera', 'star', 'bolt', 'thunder spark growl', 'mountain', 4, 'Calls the storm down and then complains about rain.', null, 'thunderbeak');
  def('windsprite', 'WINDSPRITE', 'flying', 8, 14, 7, 23, 'sky', 'ghost', 'wing', 'dive', 'gust wingcut growl', 'meadow', 2, 'A tiny whirlwind with a sense of humour.', null, 'gustling');

  // ---------------------------------------------------------------- aquatic
  def('reedfin', 'REEDFIN', 'water', 9, 10, 8, 12, 'marsh', 'fish', 'fin', 'heal', 'bubble tackle mend', 'water', 1, 'Hides in the reeds and watches the bank.', [{ to: 'marshfin', lv: 16 }]);
  def('deepjaw', 'DEEPJAW', 'water', 14, 16, 11, 10, 'sea', 'shark', 'jaw', 'slam', 'aquajet bite growl', 'water', 3, 'Has more teeth than patience, and it has plenty of teeth.', [{ to: 'abyssaljaw', lv: 26 }]);
  def('jellybloom', 'JELLYBLOOM', 'water', 10, 9, 10, 11, 'sea', 'jelly', 'puff', 'heal', 'bubble mend tackle', 'water', 1, 'Floats where the current puts it and does not mind.', [{ to: 'jellytide', lv: 19 }]);
  def('shelldrift', 'SHELLDRIFT', 'water', 12, 9, 14, 8, 'cream', 'shell', 'shell', 'guard', 'bubble rocktoss growl', 'water', 2, 'Drifts all day and calls it a journey.', [{ to: 'driftguard', lv: 20 }]);
  def('inkwisp', 'INKWISP', 'water', 8, 12, 7, 15, 'void', 'eel', 'rune', 'drain', 'bubble shade growl', 'water', 2, 'Writes warnings in the water and swims off.', [{ to: 'inkmaw', lv: 19 }]);
  def('tidecrab', 'TIDECRAB', 'water', 12, 13, 14, 8, 'coral', 'crab', 'claw', 'guard', 'bubble rocktoss growl', 'water', 2, 'Holds the whole beach and refuses to share it.', [{ to: 'clawtide', lv: 18 }]);
  def('snowfin', 'SNOWFIN', 'ice', 9, 11, 9, 14, 'ice', 'fish', 'crest', 'heal', 'frost bubble mend', 'water', 2, 'Swims under the ice and taps on it to tease you.', [{ to: 'frozenfin', lv: 17 }]);
  def('lampmaw', 'LAMPMAW', 'dark', 11, 15, 9, 12, 'night', 'eel', 'gem', 'drain', 'shade bite growl', 'cave', 3, 'The light is not for you. It is for your attention.', [{ to: 'gloommaw', lv: 22 }]);
  def('coralfin', 'CORALFIN', 'water', 11, 12, 12, 12, 'coral', 'fish', 'star', 'heal', 'bubble aquajet mend', 'water', 3, 'Grows a new branch of coral every season.', [{ to: 'reefguard', lv: 20 }]);
  def('whirlmaw', 'WHIRLMAW', 'water', 15, 15, 12, 10, 'wave', 'whale', 'puff', 'slam', 'tidal aquajet growl', 'water', 3, 'Opens its mouth and the lake goes in.', [{ to: 'maelstrom', lv: 28 }]);
  def('iceshell', 'ICESHELL', 'ice', 14, 12, 16, 7, 'ice', 'turtle', 'crystal', 'guard', 'frost rocktoss growl', 'water', 3, 'An old shell with a small glacier on top.', [{ to: 'glacierback', lv: 22 }]);
  def('fresheel', 'FRESHEEL', 'water', 8, 12, 8, 16, 'wave', 'eel', 'tail', 'heal', 'bubble aquajet mend', 'water', 2, 'Slips between stones that no one else can pass.', [{ to: 'riverwhip', lv: 18 }]);
  def('brinebeetle', 'BRINEBEETLE', 'bug', 11, 12, 13, 9, 'sea', 'beetle', 'shell', 'guard', 'bite rocktoss growl', 'water', 2, 'Skates on the salt flats with its wings folded.', [{ to: 'brinecarapace', lv: 19 }]);
  def('gulper', 'GULPER', 'water', 16, 14, 12, 8, 'sea', 'whale', 'jaw', 'slam', 'tidal bubble growl', 'water', 3, 'Eats first and identifies the meal later.', [{ to: 'gluttonmaw', lv: 24 }]);
  def('sandshrimp', 'SANDSHRIMP', 'water', 7, 11, 8, 17, 'sand', 'crab', 'tail', 'dive', 'bubble grit growl', 'water', 1, 'Buried in the sand until the tide forgets it.', [{ to: 'dunepincer', lv: 16 }]);
  def('pearlfin', 'PEARLFIN', 'water', 10, 10, 12, 12, 'cream', 'shell', 'gem', 'heal', 'bubble mend tackle', 'water', 3, 'Keeps a pearl for every kind word it has heard.', [{ to: 'pearlqueen', lv: 24 }]);
  def('kelpcoil', 'KELPCOIL', 'grass', 12, 11, 12, 10, 'pine', 'serpent', 'leaf', 'lash', 'vine bubble growl', 'water', 2, 'A strand of kelp that learned to tighten.', [{ to: 'kelptangle', lv: 18 }]);
  def('steamfin', 'STEAMFIN', 'fire', 9, 12, 8, 14, 'ash', 'fish', 'flame', 'flame', 'cinder bubble growl', 'water', 2, 'Hot springs are its idea of a good swim.', [{ to: 'scaldfin', lv: 18 }]);

  def('marshfin', 'MARSHFIN', 'water', 13, 14, 11, 15, 'marsh', 'shark', 'leaf', 'heal', 'aquajet bubble mend', 'water', 2, 'Its fins grew roots when the water got shallow.', null, 'reedfin');
  def('abyssaljaw', 'ABYSSALJAW', 'water', 20, 22, 15, 13, 'void', 'whale', 'crown', 'slam', 'tidal aquajet roar', 'water', 5, 'Something old and hungry came up from the deep.', null, 'deepjaw');
  def('jellytide', 'JELLYTIDE', 'water', 15, 13, 14, 15, 'wave', 'ghost', 'crest', 'heal', 'tidal bubble mend', 'water', 3, 'A bloom of glowing bells that hum in the tide.', null, 'jellybloom');
  def('driftguard', 'DRIFTGUARD', 'water', 16, 12, 18, 9, 'cream', 'tower', 'crest', 'guard', 'tidal rocktoss growl', 'water', 3, 'The shell grew spires. The guard grew opinions.', null, 'shelldrift');
  def('inkmaw', 'INKMAW', 'water', 12, 17, 10, 18, 'void', 'serpent', 'jaw', 'drain', 'nightfall bubble growl', 'water', 3, 'The ink it leaves is a map to somewhere worse.', null, 'inkwisp');
  def('clawtide', 'CLAWTIDE', 'water', 15, 17, 17, 10, 'coral', 'spider', 'horn', 'guard', 'tidal rocktoss growl', 'water', 3, 'Each claw could hold a small boat. It does.', null, 'tidecrab');
  def('frozenfin', 'FROZENFIN', 'ice', 12, 15, 12, 18, 'ice', 'shark', 'crystal', 'heal', 'blizzard frost mend', 'water', 3, 'The water freezes into its shape as it passes.', null, 'snowfin');
  def('gloommaw', 'GLOOMMAW', 'dark', 14, 19, 12, 15, 'night', 'serpent', 'eye3', 'drain', 'nightfall hex growl', 'cave', 4, 'A lamp, a mouth, and no good intentions.', null, 'lampmaw');
  def('reefguard', 'REEFGUARD', 'water', 15, 16, 15, 14, 'coral', 'shark', 'crown', 'heal', 'tidal bloom mend', 'water', 4, 'The reef bends around it and follows it home.', null, 'coralfin');
  def('maelstrom', 'MAELSTROM', 'water', 20, 20, 16, 13, 'wave', 'shark', 'bolt', 'slam', 'tidal aquajet roar', 'water', 5, 'It does not swim in the sea. It stirs it.', null, 'whirlmaw');
  def('glacierback', 'GLACIERBACK', 'ice', 19, 16, 20, 9, 'ice', 'shell', 'crystal', 'guard', 'blizzard rocktoss growl', 'water', 4, 'A slow glacier with a shell for a summit.', null, 'iceshell');
  def('riverwhip', 'RIVERWHIP', 'water', 11, 16, 11, 20, 'wave', 'serpent', 'crest', 'heal', 'aquajet bubble mend', 'water', 3, 'A moving rope of river that knows your name.', null, 'fresheel');
  def('brinecarapace', 'BRINECARAPACE', 'bug', 15, 15, 17, 11, 'sea', 'armor', 'crest', 'guard', 'swarm rocktoss growl', 'water', 3, 'Salt crusts over its shell like old armour.', null, 'brinebeetle');
  def('gluttonmaw', 'GLUTTONMAW', 'water', 22, 18, 15, 10, 'sea', 'shark', 'crest', 'slam', 'tidal bubble roar', 'water', 4, 'Ships are a rumour it intends to test.', null, 'gulper');
  def('dunepincer', 'DUNEPINCER', 'water', 10, 14, 11, 19, 'sand', 'spider', 'shell', 'dive', 'aquajet grit growl', 'water', 2, 'Leaves pinch marks on the beach at night.', null, 'sandshrimp');
  def('pearlqueen', 'PEARLQUEEN', 'water', 16, 15, 18, 14, 'cream', 'tower', 'crown', 'heal', 'tidal remedy growl', 'water', 4, 'Wears every pearl it ever earned. All of them.', null, 'pearlfin');
  def('kelptangle', 'KELPTANGLE', 'grass', 16, 15, 16, 13, 'pine', 'demon', 'tail', 'lash', 'razorleaf bubble growl', 'water', 3, 'A whole kelp forest standing up to argue.', null, 'kelpcoil');
  def('scaldfin', 'SCALDFIN', 'fire', 13, 17, 12, 17, 'ash', 'shark', 'flame', 'flame', 'flamewheel bubble growl', 'water', 3, 'The pond boils politely wherever it swims.', null, 'steamfin');
  // ---------------------------------------------------------------- insects
  def('gnatsnap', 'GNATSNAP', 'bug', 7, 10, 6, 15, 'meadow', 'beetle', 'antenna', 'drain', 'bite tackle growl', 'meadow', 1, 'Bites anything warm and apologises never.', [{ to: 'gnatswarm', lv: 16 }]);
  def('weaverling', 'WEAVERLING', 'bug', 8, 9, 8, 12, 'bark', 'spider', 'shell', 'lash', 'pin tackle growl', 'forest', 1, 'Weaves a web in a doorway and waits for a mistake.', [{ to: 'webwidow', lv: 18 }]);
  def('mantaclaws', 'MANTACLAWS', 'bug', 9, 14, 7, 13, 'leaf', 'mantis', 'claw', 'slam', 'pin bite growl', 'forest', 2, 'Sits very still until the moment it does not.', [{ to: 'scythemaw', lv: 22 }]);
  def('hivebo', 'HIVEBO', 'bug', 10, 11, 10, 9, 'honey', 'beetle', 'horn', 'guard', 'pin tackle growl', 'meadow', 2, 'Guards a hive it did not build and cannot explain.', [{ to: 'hiveking', lv: 20 }]);
  def('grublet', 'GRUBLET', 'bug', 9, 8, 9, 6, 'mud', 'worm', 'antenna', 'heal', 'bite tackle mend', 'cave', 1, 'Eats mud, grows, eats more mud.', [{ to: 'grubmaw', lv: 15 }]);
  def('mothwing', 'MOTHWING', 'bug', 8, 10, 7, 14, 'cream', 'moth', 'wing', 'drain', 'gust bite growl', 'forest', 2, 'Drawn to every lantern in the village.', [{ to: 'lunamoth', lv: 20 }]);
  def('beetleking', 'BEETLEKING', 'bug', 13, 15, 13, 10, 'bronze', 'beetle', 'crown', 'slam', 'swarm pin growl', 'ruins', 4, 'Wears a crown it found in the ruins.', null);
  def('scarabshell', 'SCARABSHELL', 'bug', 12, 11, 14, 8, 'sand', 'armor', 'shell', 'guard', 'pin rocktoss growl', 'ruins', 2, 'Rolls through the sand and takes the hits.', [{ to: 'scarabtide', lv: 20 }]);
  def('webweaver', 'WEBWEAVER', 'bug', 10, 13, 9, 15, 'dusk', 'spider', 'eye3', 'drain', 'pin shade growl', 'cave', 3, 'It has more eyes than the cave has shadows.', null);
  def('firefly', 'FIREFLY', 'electric', 7, 12, 6, 18, 'neon', 'wisp', 'antenna', 'bolt', 'spark gust growl', 'meadow', 2, 'Writes small signals in the summer air.', [{ to: 'lanternfly', lv: 17 }]);
  def('antqueen', 'ANTQUEEN', 'bug', 13, 12, 13, 9, 'rust', 'beetle', 'mask', 'guard', 'pin swarm growl', 'cave', 4, 'The colony thinks with one mind. Hers.', null);
  def('thornmantis', 'THORNMANTIS', 'grass', 10, 15, 9, 14, 'fern', 'mantis', 'leaf', 'lash', 'razorleaf pin growl', 'forest', 2, 'The thorns are a warning. The arms are the answer.', [{ to: 'briarmantis', lv: 21 }]);
  def('skitterbug', 'SKITTERBUG', 'bug', 7, 12, 7, 19, 'bark', 'spider', 'claw', 'dive', 'bite tackle growl', 'forest', 1, 'A scuttling noise that is always closer than it was.', [{ to: 'skitterfang', lv: 16 }]);
  def('glowmoth', 'GLOWMOTH', 'electric', 9, 13, 8, 17, 'neon', 'moth', 'puff', 'bolt', 'spark gust growl', 'forest', 2, 'Its dust lights the whole clearing for a moment.', [{ to: 'radiantmoth', lv: 19 }]);
  def('carapace', 'CARAPACE', 'bug', 13, 13, 16, 7, 'steel', 'beetle', 'gem', 'guard', 'clamp pin growl', 'cave', 2, 'An iron shell with a beetle somewhere inside.', [{ to: 'ironshell', lv: 22 }]);
  def('locust', 'LOCUST', 'bug', 8, 12, 8, 16, 'sand', 'beetle', 'wing', 'lash', 'swarm bite growl', 'meadow', 2, 'One is a pest. A field of them is a season.', [{ to: 'locustswarm', lv: 17 }, { to: 'locustqueen', lv: 21 }]);

  def('gnatswarm', 'GNATSWARM', 'bug', 9, 14, 8, 19, 'meadow', 'spider', 'antenna', 'drain', 'swarm bite growl', 'meadow', 2, 'Not one creature. A decision made by many.', null, 'gnatsnap');
  def('webwidow', 'WEBWIDOW', 'bug', 13, 17, 11, 16, 'dusk', 'crab', 'crown', 'drain', 'swarm shade growl', 'forest', 4, 'The web is older than the tree it hangs in.', null, 'weaverling');
  def('scythemaw', 'SCYTHEMAW', 'bug', 14, 20, 11, 17, 'leaf', 'demon', 'skull', 'slam', 'swarm pin growl', 'forest', 4, 'Two blades, one motion, no second chance.', null, 'mantaclaws');
  def('hiveking', 'HIVEKING', 'bug', 16, 15, 16, 10, 'honey', 'armor', 'coin', 'guard', 'swarm pin growl', 'meadow', 3, 'The hive follows it. Nobody asked the hive.', null, 'hivebo');
  def('grubmaw', 'GRUBMAW', 'bug', 13, 13, 13, 8, 'mud', 'serpent', 'skull', 'heal', 'bite rocktoss mend', 'cave', 2, 'It ate the rock. It is working on the wall.', null, 'grublet');
  def('lunamoth', 'LUNAMOTH', 'bug', 12, 15, 10, 18, 'cream', 'angel', 'star', 'drain', 'swarm gust growl', 'forest', 3, 'Only flies when the moon is thin enough to hide it.', null, 'mothwing');
  def('scarabtide', 'SCARABTIDE', 'bug', 16, 14, 18, 9, 'sand', 'beetle', 'claw', 'guard', 'swarm rocktoss growl', 'ruins', 3, 'A wave of shells that rolls uphill.', null, 'scarabshell');
  def('spinneret', 'SPINNERET', 'bug', 14, 16, 12, 17, 'dusk', 'crab', 'gem', 'drain', 'swarm hex growl', 'cave', 3, 'Spins thread strong enough to hold a knight.', null, 'webweaver');
  def('lanternfly', 'LANTERNFLY', 'electric', 10, 16, 8, 21, 'neon', 'ghost', 'eye3', 'bolt', 'thunder spark growl', 'meadow', 3, 'A lamp that decided to have a life of its own.', null, 'firefly');
  def('briarmantis', 'BRIARMANTIS', 'grass', 14, 19, 12, 17, 'fern', 'demon', 'tail', 'lash', 'razorleaf swarm growl', 'forest', 3, 'The hedge grew arms and learned to use them.', null, 'thornmantis');
  def('skitterfang', 'SKITTERFANG', 'bug', 10, 16, 9, 21, 'bark', 'crab', 'skull', 'dive', 'swarm bite growl', 'forest', 2, 'You hear it once. Then it is on your back.', null, 'skitterbug');
  def('radiantmoth', 'RADIANTMOTH', 'electric', 13, 17, 11, 20, 'neon', 'angel', 'gem', 'bolt', 'thunder spark growl', 'forest', 3, 'Light bends politely around its wings.', null, 'glowmoth');
  def('ironshell', 'IRONSHELL', 'bug', 16, 16, 19, 8, 'steel', 'armor', 'rune', 'guard', 'ironslam clamp growl', 'cave', 3, 'Old armour that got up and walked away.', null, 'carapace');
  def('locustswarm', 'LOCUSTSWARM', 'bug', 12, 16, 11, 18, 'sand', 'armor', 'puff', 'lash', 'swarm bite growl', 'meadow', 3, 'The sky darkens and the field is gone.', null, 'locust');

  // ---------------------------------------------------------------- plants
  def('sproutle', 'SPROUTLE', 'grass', 10, 10, 9, 8, 'moss', 'mushroom', 'leaf', 'heal', 'vine tackle mend', 'forest', 1, 'A seed with a big plan and small legs.', [{ to: 'sproutmaw', lv: 15 }]);
  def('thornvine', 'THORNVINE', 'grass', 11, 13, 10, 9, 'fern', 'tree', 'leaf', 'lash', 'vine tackle growl', 'forest', 2, 'It grew around a sword and kept the sword.', [{ to: 'thornlash', lv: 19 }]);
  def('bloomcup', 'BLOOMCUP', 'grass', 9, 11, 8, 12, 'rose', 'flower', 'gem', 'heal', 'vine mend tackle', 'meadow', 1, 'Holds the morning dew for anyone polite.', [{ to: 'bloomlily', lv: 16 }]);
  def('cactuskin', 'CACTUSKIN', 'grass', 12, 12, 12, 7, 'sand', 'cactus', 'claw', 'guard', 'vine grit growl', 'ruins', 2, 'Hugs are a mistake you make only once.', [{ to: 'dunecactus', lv: 19 }]);
  def('shroomcap', 'SHROOMCAP', 'grass', 9, 9, 9, 9, 'mud', 'mushroom', 'puff', 'heal', 'vine mend tackle', 'cave', 1, 'Grows where something old fell down.', [{ to: 'sporecap', lv: 16 }]);
  def('willowisp', 'WILLOWISP', 'grass', 10, 11, 9, 11, 'dusk', 'tree', 'wisp', 'drain', 'vine shade growl', 'forest', 2, 'A willow that learned to wander at night.', [{ to: 'willowraith', lv: 21 }]);
  def('rootmaw', 'ROOTMAW', 'grass', 13, 14, 11, 6, 'bark', 'tree', 'jaw', 'slam', 'vine bite growl', 'forest', 3, 'The roots open like a mouth under the path.', [{ to: 'rootfiend', lv: 22 }]);
  def('petalwing', 'PETALWING', 'grass', 8, 11, 8, 14, 'rose', 'flower', 'wing', 'heal', 'vine gust mend', 'meadow', 2, 'Petals that fly and come back to the stem.', [{ to: 'rosewing', lv: 18 }]);
  def('treant', 'TREANT', 'grass', 16, 13, 15, 5, 'pine', 'tree', 'crown', 'guard', 'razorleaf rocktoss growl', 'forest', 4, 'It was a forest before it was a creature.', [{ to: 'elderwood', lv: 28 }]);
  def('mossback', 'MOSSBACK', 'grass', 13, 10, 14, 7, 'moss', 'turtle', 'leaf', 'guard', 'vine rocktoss growl', 'forest', 2, 'A mossy shell that the forest walks on.', [{ to: 'mosswall', lv: 18 }]);
  def('sunbloom', 'SUNBLOOM', 'grass', 11, 13, 10, 12, 'sun', 'flower', 'star', 'lash', 'bloom vine growl', 'meadow', 3, 'Opens for the sun and closes for everyone else.', [{ to: 'sunflare', lv: 22 }]);
  def('bramblegrass', 'BRAMBLEGRASS', 'grass', 9, 12, 9, 13, 'fern', 'cactus', 'leaf', 'lash', 'vine razorleaf growl', 'meadow', 1, 'Grass with a policy on trespassing.', [{ to: 'thornbush', lv: 17 }]);
  def('barkling', 'BARKLING', 'grass', 12, 10, 13, 6, 'bark', 'tree', 'scar', 'slam', 'vine rocktoss growl', 'forest', 2, 'Old bark, older grudges.', [{ to: 'ironbark', lv: 19 }]);
  def('fernshell', 'FERNSHELL', 'grass', 10, 10, 13, 9, 'fern', 'snail', 'leaf', 'heal', 'vine mend rocktoss', 'forest', 1, 'Carries a whole fern on its back, slowly.', [{ to: 'fernplate', lv: 17 }]);
  def('mycospore', 'MYCOSPORE', 'grass', 8, 12, 8, 12, 'mud', 'mushroom', 'skull', 'drain', 'vine bite growl', 'cave', 2, 'The spores come first. The coughing comes next.', [{ to: 'sporelord', lv: 24 }]);
  def('seedbomb', 'SEEDBOMB', 'grass', 10, 13, 10, 11, 'honey', 'orb', 'gem', 'slam', 'bloom tackle growl', 'meadow', 2, 'A seed with a fuse and a short temper.', [{ to: 'seedmortar', lv: 16 }]);

  def('sproutmaw', 'SPROUTMAW', 'grass', 14, 13, 12, 10, 'moss', 'tree', 'jaw', 'heal', 'razorleaf vine mend', 'forest', 2, 'The seedling grew a mouth to ask for more water.', null, 'sproutle');
  def('thornlash', 'THORNLASH', 'grass', 15, 17, 13, 12, 'fern', 'golem', 'claw', 'lash', 'razorleaf bloom growl', 'forest', 3, 'Every branch ends in something pointed.', null, 'thornvine');
  def('bloomlily', 'BLOOMLILY', 'grass', 12, 15, 11, 15, 'rose', 'tree', 'crown', 'heal', 'bloom remedy growl', 'meadow', 2, 'The pond is in flower wherever it stands.', null, 'bloomcup');
  def('dunecactus', 'DUNECACTUS', 'grass', 17, 16, 16, 9, 'sand', 'tree', 'star', 'guard', 'bloom boulder growl', 'ruins', 3, 'A cactus tall enough to be a landmark.', null, 'cactuskin');
  def('sporecap', 'SPORECAP', 'grass', 13, 13, 12, 12, 'mud', 'tree', 'crest', 'drain', 'vine hex growl', 'cave', 2, 'The cap breathes a slow grey cloud.', null, 'shroomcap');
  def('willowraith', 'WILLOWRAITH', 'grass', 14, 16, 12, 15, 'dusk', 'golem', 'mask', 'drain', 'nightfall vine growl', 'forest', 3, 'The willow walks and the night follows it.', null, 'willowisp');
  def('rootfiend', 'ROOTFIEND', 'grass', 18, 19, 15, 8, 'bark', 'golem', 'skull', 'slam', 'bloom boulder growl', 'forest', 4, 'The whole root system, briefly in one place.', null, 'rootmaw');
  def('rosewing', 'ROSEWING', 'grass', 12, 15, 11, 18, 'rose', 'tree', 'feather', 'heal', 'bloom razorleaf mend', 'meadow', 3, 'Petals sharp enough to shave with.', null, 'petalwing');
  def('elderwood', 'ELDERWOOD', 'grass', 22, 18, 19, 6, 'pine', 'golem', 'star', 'guard', 'bloom boulder roar', 'forest', 5, 'The oldest thing in the wood, and it remembers you.', null, 'treant');
  def('mosswall', 'MOSSWALL', 'grass', 18, 13, 19, 8, 'moss', 'shell', 'shell', 'guard', 'razorleaf rocktoss growl', 'forest', 3, 'A moving hill with a forest on its back.', null, 'mossback');
  def('sunflare', 'SUNFLARE', 'grass', 14, 19, 13, 15, 'comet', 'tree', 'flame', 'lash', 'bloom inferno growl', 'meadow', 4, 'Bends toward the sun and then becomes one.', null, 'sunbloom');
  def('thornbush', 'THORNBUSH', 'grass', 12, 16, 12, 16, 'fern', 'tree', 'tail', 'lash', 'razorleaf vine growl', 'meadow', 2, 'A bush that has decided the path is its own.', null, 'bramblegrass');
  def('ironbark', 'IRONBARK', 'grass', 17, 15, 18, 7, 'bark', 'golem', 'rune', 'guard', 'razorleaf clamp growl', 'forest', 3, 'Axe marks on it are old and they healed badly.', null, 'barkling');
  def('fernplate', 'FERNPLATE', 'grass', 14, 14, 16, 10, 'fern', 'shell', 'crystal', 'heal', 'bloom remedy growl', 'forest', 2, 'Its shell is a garden and it is proud of it.', null, 'fernshell');
  def('sporelord', 'SPORELORD', 'grass', 16, 18, 14, 13, 'mud', 'tree', 'crown', 'drain', 'bloom soulrend growl', 'cave', 4, 'The cave breathes with it. In. Out. Spores.', null, 'mycospore');
  def('seedmortar', 'SEEDMORTAR', 'grass', 13, 18, 12, 12, 'honey', 'comet', 'rune', 'slam', 'bloom boulder growl', 'meadow', 3, 'It fires seeds the way a castle fires rocks.', null, 'seedbomb');
  // ---------------------------------------------------------------- elementals
  def('flamecore', 'FLAMECORE', 'fire', 9, 15, 7, 14, 'ember', 'ember', 'flame', 'flame', 'ember tackle growl', 'cave', 2, 'A coal that refuses to go out.', [{ to: 'pyrocore', lv: 20 }]);
  def('tideorb', 'TIDEORB', 'water', 10, 12, 10, 12, 'wave', 'orb', 'fin', 'heal', 'bubble mend tackle', 'water', 2, 'A ball of seawater that insists on being a creature.', [{ to: 'tidalorb', lv: 19 }]);
  def('gustorb', 'GUSTORB', 'flying', 8, 12, 8, 17, 'sky', 'orb', 'wing', 'dive', 'gust tackle growl', 'meadow', 1, 'A pocket of wind with somewhere to be.', [{ to: 'skyorb', lv: 17 }]);
  def('sparkorb', 'SPARKORB', 'electric', 8, 14, 7, 16, 'storm', 'orb', 'bolt', 'bolt', 'spark tackle growl', 'ruins', 2, 'Touch it once and you will not touch it twice.', [{ to: 'voltcore', lv: 19 }]);
  def('bouldercore', 'BOULDERCORE', 'stone', 15, 13, 15, 5, 'slate', 'rock', 'gem', 'guard', 'rocktoss tackle growl', 'cave', 2, 'A rock with a warm middle and a cold outside.', [{ to: 'mountaincore', lv: 24 }]);
  def('iceorb', 'ICEORB', 'ice', 10, 12, 11, 11, 'ice', 'orb', 'crystal', 'heal', 'frost mend bubble', 'mountain', 2, 'Snow that decided to stay in one piece.', [{ to: 'glacialorb', lv: 19 }]);
  def('stormcloud', 'STORMCLOUD', 'electric', 11, 14, 9, 14, 'storm', 'storm', 'bolt', 'bolt', 'spark thunder growl', 'mountain', 3, 'A small storm that follows the loudest person.', [{ to: 'thunderhead', lv: 24 }]);
  def('magmafist', 'MAGMAFIST', 'fire', 14, 17, 12, 8, 'blood', 'golem', 'claw', 'slam', 'flamewheel rocktoss growl', 'cave', 3, 'A hand of hot stone that never unclenches.', [{ to: 'lavafist', lv: 26 }]);
  def('crystalith', 'CRYSTALITH', 'stone', 13, 12, 15, 8, 'glass', 'crystal', 'gem', 'guard', 'grit rocktoss growl', 'cave', 3, 'Grew in the dark for a thousand years to be here.', [{ to: 'geolith', lv: 25 }]);
  def('glacicle', 'GLACICLE', 'ice', 12, 13, 13, 10, 'ice', 'crystal', 'crystal', 'guard', 'frost blizzard growl', 'mountain', 3, 'An icicle that got tired of hanging.', [{ to: 'glaciern', lv: 21 }]);
  def('sunspark', 'SUNSPARK', 'fire', 9, 15, 8, 15, 'sun', 'sun', 'flame', 'flame', 'ember spark growl', 'meadow', 3, 'A dropped piece of daylight, still warm.', [{ to: 'solarflare', lv: 24 }]);
  def('moonwisp', 'MOONWISP', 'ghost', 9, 13, 8, 15, 'night', 'moon', 'wisp', 'drain', 'haunt shade growl', 'ruins', 3, 'It only appears when the moon is high and the road is empty.', [{ to: 'lunarwisp', lv: 20 }]);
  def('starcall', 'STARCALL', 'electric', 8, 14, 8, 17, 'neon', 'star', 'gem', 'bolt', 'spark thunder growl', 'ruins', 3, 'Fell out of the sky and liked it here.', [{ to: 'starburst', lv: 23 }]);
  def('sandstorm', 'SANDSTORM', 'stone', 11, 14, 10, 13, 'sand', 'storm', 'puff', 'slam', 'grit rocktoss growl', 'ruins', 2, 'A wind that carries the whole desert with it.', [{ to: 'dunestorm', lv: 22 }]);
  def('cloudling', 'CLOUDLING', 'flying', 9, 10, 10, 12, 'cream', 'cloud', 'crest', 'heal', 'gust mend tackle', 'meadow', 1, 'A cloud that came down to see what legs are.', [{ to: 'cloudbeast', lv: 18 }]);

  def('pyrocore', 'PYROCORE', 'fire', 14, 21, 11, 18, 'sun', 'comet', 'flame', 'flame', 'flamewheel inferno growl', 'cave', 4, 'The coal became a small sun with a direction.', null, 'flamecore');
  def('tidalorb', 'TIDALORB', 'water', 15, 17, 16, 15, 'wave', 'comet', 'crown', 'heal', 'tidal remedy growl', 'water', 3, 'It holds a whole tide inside and lets it out slowly.', null, 'tideorb');
  def('skyorb', 'SKYORB', 'flying', 12, 17, 11, 21, 'sky', 'comet', 'crown', 'dive', 'divebomb wingcut roar', 'meadow', 3, 'The wind learned to aim.', null, 'gustorb');
  def('voltcore', 'VOLTCORE', 'electric', 12, 19, 10, 20, 'cloud', 'comet', 'star', 'bolt', 'thunder spark growl', 'ruins', 3, 'Lightning in a bottle that broke the bottle.', null, 'sparkorb');
  def('mountaincore', 'MOUNTAINCORE', 'stone', 21, 17, 20, 6, 'slate', 'golem', 'gem', 'guard', 'boulder rocktoss roar', 'cave', 4, 'A hill that stands up when it is angry.', null, 'bouldercore');
  def('glacialorb', 'GLACIALORB', 'ice', 15, 16, 17, 13, 'ice', 'comet', 'crest', 'heal', 'blizzard remedy growl', 'mountain', 3, 'A perfect sphere of ice that never melts.', null, 'iceorb');
  def('thunderhead', 'THUNDERHEAD', 'electric', 16, 20, 14, 17, 'cloud', 'cloud', 'crown', 'bolt', 'thunder spark roar', 'mountain', 4, 'The storm grew a crown out of static.', null, 'stormcloud');
  def('lavafist', 'LAVAFIST', 'fire', 18, 23, 16, 10, 'blood', 'tower', 'flame', 'slam', 'inferno flamewheel roar', 'cave', 4, 'Leaves a trail of glass wherever it drags its hands.', null, 'magmafist');
  def('geolith', 'GEOLITH', 'stone', 18, 16, 20, 9, 'glass', 'golem', 'rune', 'guard', 'boulder grit roar', 'cave', 4, 'Old stone carved with a language nobody reads.', null, 'crystalith');
  def('glaciern', 'GLACIERN', 'ice', 17, 18, 18, 11, 'ice', 'tower', 'crest', 'guard', 'blizzard frost roar', 'mountain', 4, 'A crown of ice that keeps its own winter.', null, 'glacicle');
  def('solarflare', 'SOLARFLARE', 'fire', 14, 22, 12, 19, 'comet', 'comet', 'crown', 'flame', 'inferno flamewheel roar', 'meadow', 4, 'You should not look at it directly. Ask anyone.', null, 'sunspark');
  def('lunarwisp', 'LUNARWISP', 'ghost', 13, 19, 11, 19, 'night', 'star', 'crown', 'drain', 'soulrend haunt growl', 'ruins', 4, 'It carries a moon that only it can see.', null, 'moonwisp');
  def('starburst', 'STARBURST', 'electric', 12, 20, 11, 21, 'neon', 'comet', 'crown', 'bolt', 'thunder spark roar', 'ruins', 4, 'The sky answers when it calls.', null, 'starcall');
  def('dunestorm', 'DUNESTORM', 'stone', 15, 19, 14, 16, 'sand', 'cloud', 'claw', 'slam', 'boulder grit roar', 'ruins', 3, 'The dunes move as one creature now.', null, 'sandstorm');
  def('cloudbeast', 'CLOUDBEAST', 'flying', 13, 15, 14, 16, 'cream', 'storm', 'crown', 'heal', 'divebomb remedy growl', 'meadow', 3, 'A cloud with teeth, held together by good manners.', null, 'cloudling');

  // ---------------------------------------------------------------- ghosts
  def('wispurr', 'WISPURR', 'ghost', 7, 12, 6, 15, 'plum', 'wisp', 'flame', 'drain', 'haunt tackle growl', 'ruins', 1, 'Purrs in a frequency that makes candles flicker.', [{ to: 'wispfang', lv: 16 }]);
  def('shadehound', 'SHADEHOUND', 'ghost', 10, 15, 8, 14, 'void', 'hound', 'rune', 'drain', 'shade bite growl', 'ruins', 3, 'A dog-shaped hole in the lamplight.', [{ to: 'dreadhound', lv: 22 }]);
  def('gravebell', 'GRAVEBELL', 'ghost', 9, 11, 10, 11, 'void', 'lantern', 'rune', 'drain', 'haunt wail growl', 'ruins', 2, 'It rings for someone. It is not telling who.', [{ to: 'tollbell', lv: 19 }]);
  def('dollspook', 'DOLLSPOOK', 'ghost', 8, 12, 8, 13, 'cream', 'doll', 'eye3', 'drain', 'haunt bite growl', 'town', 2, 'A toy that was loved too hard and noticed.', [{ to: 'creepdoll', lv: 18 }]);
  def('maskedone', 'MASKEDONE', 'dark', 11, 15, 10, 12, 'blood', 'mask', 'mask', 'drain', 'hex shade growl', 'ruins', 3, 'The mask is the creature. The rest is decoration.', [{ to: 'masklord', lv: 26 }]);
  def('lanternghast', 'LANTERN GHAST', 'ghost', 10, 13, 9, 12, 'gold', 'lantern', 'flame', 'drain', 'haunt ember growl', 'cave', 2, 'A lamp that leads travellers somewhere unwise.', [{ to: 'pyrelamp', lv: 24 }]);
  def('mirrorwraith', 'MIRRORWRAITH', 'ghost', 10, 14, 9, 14, 'glass', 'mask', 'eye3', 'drain', 'haunt hex growl', 'ruins', 3, 'It shows you a version of yourself that stayed.', [{ to: 'glasswraith', lv: 23 }]);
  def('bonelord', 'BONELORD', 'dark', 15, 18, 14, 10, 'bone', 'statue', 'skull', 'slam', 'nightfall hex roar', 'ruins', 4, 'The tomb was a throne room all along.', null);
  def('hauntail', 'HAUNTAIL', 'ghost', 11, 13, 10, 13, 'void', 'serpent', 'wisp', 'drain', 'haunt shade growl', 'ruins', 2, 'A tail with no body that never stops looking.', [{ to: 'hauntcoil', lv: 18 }]);
  def('dreamimp', 'DREAMIMP', 'dark', 8, 13, 7, 16, 'plum', 'imp', 'horn', 'drain', 'shade hex growl', 'town', 2, 'Steals one good dream a night and feels bad about it.', [{ to: 'nightimp', lv: 20 }]);
  def('soulflame', 'SOULFLAME', 'ghost', 9, 15, 8, 14, 'void', 'ember', 'wisp', 'drain', 'haunt soulrend growl', 'ruins', 3, 'It burns cold and it burns memories.', [{ to: 'soulblaze', lv: 22 }]);
  def('hexdoll', 'HEXDOLL', 'ghost', 10, 14, 10, 13, 'rose', 'doll', 'rune', 'drain', 'hex haunt growl', 'town', 3, 'Someone made it for a reason. The reason is still here.', [{ to: 'hexqueen', lv: 24 }]);
  def('nightterror', 'NIGHTTERROR', 'dark', 14, 18, 12, 13, 'void', 'demon', 'horn', 'slam', 'nightfall hex roar', 'ruins', 4, 'The thing you saw at the end of the hall.', null);
  def('gravecrow', 'GRAVECROW', 'dark', 11, 15, 10, 16, 'night', 'bird', 'skull', 'drain', 'shade wingcut growl', 'ruins', 3, 'It waits on the fence for the field to be quiet.', [{ to: 'gravewarden', lv: 22 }]);
  def('phantomask', 'PHANTOMASK', 'ghost', 10, 14, 9, 15, 'cream', 'mask', 'wisp', 'drain', 'haunt shade growl', 'ruins', 3, 'A face that keeps turning up in other people\'s houses.', [{ to: 'spectermask', lv: 21 }]);

  def('wispfang', 'WISPFANG', 'ghost', 11, 17, 9, 19, 'plum', 'ghost', 'claw', 'drain', 'haunt soulrend growl', 'ruins', 3, 'The purr stopped. The teeth did not.', null, 'wispurr');
  def('dreadhound', 'DREADHOUND', 'ghost', 15, 21, 12, 18, 'void', 'wolf', 'horn', 'drain', 'nightfall shade roar', 'ruins', 4, 'It hunts the sound of your footsteps.', null, 'shadehound');
  def('tollbell', 'TOLLBELL', 'ghost', 14, 17, 15, 14, 'void', 'tower', 'star', 'drain', 'soulrend wail growl', 'ruins', 4, 'One ring for a death. You will hear two.', null, 'gravebell');
  def('creepdoll', 'CREEPDOLL', 'ghost', 12, 17, 12, 16, 'cream', 'ghost', 'scar', 'drain', 'soulrend hex growl', 'town', 3, 'The stitches are new. The stuffing is old.', null, 'dollspook');
  def('masklord', 'MASKLORD', 'dark', 16, 21, 14, 15, 'blood', 'demon', 'crown', 'drain', 'nightfall hex roar', 'ruins', 4, 'Under the mask is a smaller mask.', null, 'maskedone');
  def('pyrelamp', 'PYRELAMP', 'ghost', 15, 18, 13, 15, 'gold', 'tower', 'crown', 'drain', 'soulrend ember roar', 'cave', 4, 'It has led a hundred travellers. None came back.', null, 'lanternghast');
  def('glasswraith', 'GLASSWRAITH', 'ghost', 14, 19, 12, 18, 'glass', 'demon', 'star', 'drain', 'soulrend haunt roar', 'ruins', 4, 'Every mirror in the house remembers it.', null, 'mirrorwraith');
  def('hauntcoil', 'HAUNTCOIL', 'ghost', 15, 18, 13, 16, 'void', 'demon', 'eye3', 'drain', 'soulrend shade growl', 'ruins', 3, 'The tail found a body and kept climbing.', null, 'hauntail');
  def('nightimp', 'NIGHTIMP', 'dark', 12, 18, 10, 20, 'plum', 'demon', 'mask', 'drain', 'nightfall hex growl', 'town', 3, 'Sleeps in your wardrobe and borrows your dreams.', null, 'dreamimp');
  def('soulblaze', 'SOULBLAZE', 'ghost', 14, 21, 12, 17, 'void', 'sun', 'crown', 'drain', 'soulrend inferno roar', 'ruins', 4, 'A fire that eats names instead of wood.', null, 'soulflame');
  def('hexqueen', 'HEXQUEEN', 'ghost', 15, 20, 14, 17, 'rose', 'ghost', 'crown', 'drain', 'soulrend hex roar', 'town', 4, 'She has your face. She has had it for years.', null, 'hexdoll');
  def('gravewarden', 'GRAVEWARDEN', 'dark', 15, 20, 14, 17, 'night', 'ptera', 'rune', 'drain', 'nightfall soulrend growl', 'ruins', 4, 'It keeps the graves in order. It counts yours.', null, 'gravecrow');
  def('spectermask', 'SPECTERMASK', 'ghost', 14, 19, 12, 18, 'cream', 'demon', 'rune', 'drain', 'soulrend haunt roar', 'ruins', 4, 'It wears the face of whoever is looking at it.', null, 'phantomask');

  // ---------------------------------------------------------------- machines
  def('gearbot', 'GEARBOT', 'steel', 11, 12, 14, 7, 'steel', 'gear', 'gear', 'slam', 'rivet tackle growl', 'ruins', 2, 'It was a mill once. It still turns, for no reason.', [{ to: 'wargearbot', lv: 20 }]);
  def('boltbot', 'BOLTBOT', 'electric', 9, 14, 9, 14, 'chrome', 'robot', 'bolt', 'bolt', 'spark clamp growl', 'ruins', 2, 'A battery with arms and a strong opinion on floors.', [{ to: 'voltbot', lv: 19 }]);
  def('rivetdrone', 'RIVETDRONE', 'steel', 9, 12, 10, 15, 'steel', 'drone', 'rivet', 'dive', 'rivet gust growl', 'ruins', 2, 'Hovers above the ruins, counting something.', [{ to: 'rivetwing', lv: 18 }]);
  def('clockwork', 'CLOCKWORK', 'steel', 10, 11, 13, 9, 'bronze', 'gear', 'rune', 'guard', 'clamp rivet growl', 'town', 2, 'Wound up two hundred years ago and still on time.', [{ to: 'chronoklax', lv: 24 }]);
  def('turretbot', 'TURRETBOT', 'steel', 12, 15, 13, 6, 'steel', 'tower', 'jaw', 'slam', 'clamp rivet growl', 'ruins', 3, 'It has been aiming at the same road since the war.', [{ to: 'siegeturret', lv: 25 }]);
  def('magnetron', 'MAGNETRON', 'electric', 10, 13, 11, 12, 'chrome', 'orb', 'rune', 'bolt', 'spark rivet growl', 'cave', 2, 'Everything metal in the room is quietly leaning.', [{ to: 'polarmagnon', lv: 22 }]);
  def('scrapmaw', 'SCRAPMAW', 'steel', 13, 14, 13, 8, 'rust', 'armor', 'crystal', 'slam', 'clamp rivet growl', 'ruins', 2, 'Built out of everything that did not work.', [{ to: 'scraphulk', lv: 21 }]);
  def('servofang', 'SERVOFANG', 'steel', 10, 15, 10, 15, 'chrome', 'hound', 'claw', 'dive', 'clamp rivet growl', 'ruins', 3, 'The kennel kept a record of every guest.', [{ to: 'servowolf', lv: 20 }]);
  def('neonray', 'NEONRAY', 'electric', 8, 14, 8, 18, 'neon', 'drone', 'puff', 'bolt', 'spark gust growl', 'ruins', 3, 'Draws lines of light across the valley at night.', [{ to: 'laserray', lv: 19 }]);
  def('tunneldrill', 'TUNNELDRILL', 'steel', 12, 14, 15, 6, 'rust', 'mole', 'rivet', 'slam', 'clamp rocktoss growl', 'cave', 2, 'Digs first and asks about the tunnel later.', [{ to: 'boreworm', lv: 21 }]);
  def('walkerpod', 'WALKERPOD', 'steel', 14, 13, 15, 7, 'steel', 'robot', 'shell', 'guard', 'clamp rivet growl', 'ruins', 3, 'A pod on six legs, carrying nothing, going somewhere.', [{ to: 'stridertank', lv: 23 }]);
  def('steamshell', 'STEAMSHELL', 'steel', 13, 12, 16, 6, 'copper', 'turtle', 'rivet', 'guard', 'clamp rocktoss growl', 'ruins', 2, 'Fires a jet of steam when it is embarrassed.', [{ to: 'boilertank', lv: 22 }]);
  def('wirewisp', 'WIREWISP', 'electric', 7, 13, 7, 19, 'neon', 'orb', 'gear', 'bolt', 'spark rivet growl', 'ruins', 2, 'A spark that got loose and liked it.', [{ to: 'circuitsprite', lv: 17 }]);
  def('forgebot', 'FORGEBOT', 'fire', 12, 15, 12, 8, 'rust', 'robot', 'flame', 'flame', 'cinder clamp growl', 'cave', 3, 'The smith\'s old assistant, still hot.', [{ to: 'forgehulk', lv: 23 }]);
  def('cogbeast', 'COGBEAST', 'steel', 14, 14, 14, 10, 'bronze', 'quadruped', 'gear', 'slam', 'clamp rivet growl', 'ruins', 3, 'Four legs, forty gears, one purpose.', [{ to: 'cogreaper', lv: 22 }]);

  def('wargearbot', 'WARGEARBOT', 'steel', 16, 17, 19, 9, 'steel', 'tower', 'crown', 'slam', 'ironslam clamp growl', 'ruins', 4, 'It remembers being a mill. It is not sentimental.', null, 'gearbot');
  def('voltbot', 'VOLTBOT', 'electric', 13, 19, 12, 18, 'chrome', 'armor', 'star', 'bolt', 'thunder clamp growl', 'ruins', 3, 'Every bolt it fires comes back to be reloaded.', null, 'boltbot');
  def('rivetwing', 'RIVETWING', 'steel', 13, 16, 14, 19, 'steel', 'robot', 'wing', 'dive', 'ironslam rivet growl', 'ruins', 3, 'The count is finished. It did not like the answer.', null, 'rivetdrone');
  def('chronoklax', 'CHRONOKLAX', 'steel', 15, 15, 17, 12, 'bronze', 'tower', 'crown', 'guard', 'ironslam clamp growl', 'town', 3, 'It has rung the hour for every death in the village.', null, 'clockwork');
  def('siegeturret', 'SIEGETURRET', 'steel', 17, 20, 17, 8, 'steel', 'golem', 'crown', 'slam', 'ironslam boulder growl', 'ruins', 4, 'The road it guarded is gone. It is still aiming.', null, 'turretbot');
  def('polarmagnon', 'POLARMAGNON', 'electric', 14, 19, 14, 16, 'chrome', 'comet', 'star', 'bolt', 'thunder spark growl', 'cave', 4, 'It pulls the iron out of the mountain, one vein a day.', null, 'magnetron');
  def('scraphulk', 'SCRAPHULK', 'steel', 18, 19, 18, 9, 'rust', 'golem', 'crown', 'slam', 'ironslam clamp roar', 'ruins', 4, 'A walking pile of failed inventions, angry about it.', null, 'scrapmaw');
  def('servowolf', 'SERVOWOLF', 'steel', 15, 20, 14, 19, 'chrome', 'wolf', 'claw', 'dive', 'ironslam clamp growl', 'ruins', 4, 'It remembers every guest. It did not like any of them.', null, 'servofang');
  def('laserray', 'LASERRAY', 'electric', 12, 20, 11, 21, 'neon', 'robot', 'star', 'bolt', 'thunder spark roar', 'ruins', 4, 'The lines of light now end in small fires.', null, 'neonray');
  def('boreworm', 'BOREWORM', 'steel', 17, 17, 19, 8, 'rust', 'worm', 'rivet', 'slam', 'ironslam boulder growl', 'cave', 3, 'The tunnel is the creature. You are inside it.', null, 'tunneldrill');
  def('stridertank', 'STRIDERTANK', 'steel', 18, 18, 19, 9, 'steel', 'tower', 'shell', 'guard', 'ironslam rivet roar', 'ruins', 4, 'Six legs, no cargo, endless road.', null, 'walkerpod');
  def('boilertank', 'BOILERTANK', 'steel', 17, 17, 20, 8, 'copper', 'shell', 'crown', 'guard', 'ironslam blizzard growl', 'ruins', 4, 'The pressure gauge has been past red for years.', null, 'steamshell');
  def('circuitsprite', 'CIRCUITSPRITE', 'electric', 10, 17, 9, 23, 'neon', 'wisp', 'bolt', 'bolt', 'thunder spark growl', 'ruins', 3, 'It lives in the wires of the old machines.', null, 'wirewisp');
  def('forgehulk', 'FORGEHULK', 'fire', 17, 21, 16, 9, 'rust', 'armor', 'flame', 'flame', 'inferno ironslam roar', 'cave', 4, 'The forge grew a body to keep working.', null, 'forgebot');
  def('cogreaper', 'COGREAPER', 'steel', 17, 20, 17, 12, 'bronze', 'gear', 'skull', 'slam', 'ironslam clamp roar', 'ruins', 4, 'It harvests what the machines left behind.', null, 'cogbeast');

  def('glasstail', 'GLASSTAIL', 'stone', 16, 16, 17, 14, 'glass', 'croc', 'star', 'guard', 'boulder grit growl', 'cave', 4, 'The other half of the family. It chose the light.', null, 'geomander');
  def('locustqueen', 'LOCUSTQUEEN', 'bug', 15, 18, 14, 18, 'sand', 'armor', 'crown', 'lash', 'swarm bite roar', 'meadow', 4, 'The swarm chose a queen. She chose a bigger field.', null, 'locust');

  // ---------------------------------------------------------------- legends
  def('aurelion', 'AURELION', 'dragon', 20, 21, 18, 15, 'gold', 'quadruped', 'crown', 'slam', 'drakefang ironslam roar', 'ruins', 5, 'The lion of the old kings. It has not forgiven the ruin.', null);
  def('lunaria', 'LUNARIA', 'ghost', 17, 20, 16, 20, 'plum', 'moon', 'crown', 'drain', 'soulrend nightfall roar', 'ruins', 5, 'She keeps the moon on a chain and walks it at night.', null);
  def('solranth', 'SOLRANTH', 'fire', 19, 23, 16, 17, 'sun', 'sun', 'crown', 'flame', 'inferno flamewheel roar', 'meadow', 5, 'The first fire. It remembers being everything.', null);
  def('terravore', 'TERRAVORE', 'stone', 24, 20, 22, 8, 'slate', 'golem', 'crystal', 'guard', 'boulder ironslam roar', 'cave', 5, 'It eats mountains and leaves the valleys behind.', null);
  def('vastwing', 'VASTWING', 'flying', 18, 22, 15, 23, 'sky', 'bird', 'crown', 'dive', 'divebomb wingcut roar', 'mountain', 5, 'Its wingspan is the reason the valley is wide.', null);
  def('abyssmaw', 'ABYSSMAW', 'water', 22, 23, 17, 14, 'void', 'shark', 'crown', 'slam', 'tidal soulrend roar', 'water', 5, 'The deep sent something up to say hello.', null);
  def('mysticorn', 'MYSTICORN', 'dragon', 16, 18, 15, 18, 'plum', 'quadruped', 'horn', 'heal', 'drakefang remedy roar', 'forest', 4, 'Its horn is said to cure a wound and start a war.', null);
  def('glimmerbug', 'GLIMMERBUG', 'bug', 14, 18, 13, 19, 'neon', 'moth', 'gem', 'drain', 'swarm soulrend growl', 'forest', 4, 'Its dust turns a night forest into a stained window.', null);
  def('ancientowl', 'ANCIENTOWL', 'flying', 16, 18, 15, 18, 'bone', 'bird', 'rune', 'drain', 'nightfall wingcut roar', 'ruins', 4, 'It has watched the ruins since they were a town.', null);
  def('titansword', 'TITANSWORD', 'steel', 18, 22, 17, 13, 'steel', 'sword', 'crown', 'slam', 'ironslam clamp roar', 'ruins', 4, 'The blade that ended the old war. Still standing up.', null);
  // ---------------------------------------------------------------- starters
  // three equals: one fire, one water, one grass, the same strength
  def('cinderling', 'CINDERLING', 'fire', 8, 13, 6, 12, 'flame', 'spiky', 'flame', 'flame', 'ember tackle growl', 'town', 2, 'Bold, loud, and certain that everything is a race.', [{ to: 'blazemane', lv: 16 }]);
  def('tidepup', 'TIDEPUP', 'water', 9, 11, 8, 13, 'wave', 'tear', 'puff', 'heal', 'bubble tackle mend', 'town', 2, 'Calm and careful. It checks the road before you do.', [{ to: 'tidalfang', lv: 16 }]);
  def('thornbud', 'THORNBUD', 'grass', 10, 10, 9, 9, 'leaf', 'round', 'gem', 'lash', 'vine tackle mend', 'town', 2, 'Patient and stubborn. It has already decided to win.', [{ to: 'thornlord', lv: 16 }]);

  def('blazemane', 'BLAZEMANE', 'fire', 13, 19, 9, 17, 'blood', 'wolf', 'flame', 'flame', 'flamewheel ember roar', 'town', 3, 'The race is over. It won. It wants another.', null, 'cinderling');
  def('tidalfang', 'TIDALFANG', 'water', 15, 16, 13, 17, 'wave', 'shark', 'crest', 'heal', 'tidal aquajet remedy', 'town', 3, 'The current goes where it goes, and so does the road.', null, 'tidepup');
  def('thornlord', 'THORNLORD', 'grass', 17, 15, 15, 12, 'leaf', 'tree', 'crown', 'lash', 'bloom razorleaf remedy', 'town', 3, 'It waited. It grew. It is still waiting.', null, 'thornbud');

  // every creature keeps a body and crest of its own: when two entries land on
  // the same pair, the later one takes the first free crest for that body
  (function uniqueCrests() {
    const used = {};
    const keys = Object.keys(MARKS);
    for (const id in SPECIES) {
      const s = SPECIES[id];
      let pair = s.shape + '|' + s.mark;
      if (used[pair]) {
        for (let i = 0; i < keys.length; i++) {
          const alt = s.shape + '|' + keys[i];
          if (!used[alt]) { s.mark = keys[i]; pair = alt; break; }
        }
      }
      used[pair] = id;
    }
  })();

  const STARTERS = ['cinderling', 'tidepup', 'thornbud'];

  const BASE = Object.keys(SPECIES).filter(function (id) { return !SPECIES[id].from; });
  const FORMS = Object.keys(SPECIES).filter(function (id) { return !!SPECIES[id].from; });

  function statTotal(s) { return s ? (s.hp + s.atk + s.def + s.spd) : 0; }

  // ---------------------------------------------------------------- drawing
  function draw(spec, x, y, size, opt) {
    if (!spec || typeof rect !== 'function') return;
    const s = SHAPES[spec.shape] || SHAPES.round;
    const m = MARKS[spec.mark] || MARKS.gem;
    const u = size / 16;
    const hurt = !!(opt && opt.hurt);
    const flip = !!(opt && opt.flip);
    const sil = !!(opt && opt.silhouette);
    const px = function (a, b, w, h, c) {
      if (w <= 0 || h <= 0) return;
      const dx = flip ? 16 - a - w : a;
      rect(x + dx * u, y + b * u, Math.max(1, w * u), Math.max(1, h * u), c);
    };
    if (sil || hurt) {
      const flat = hurt ? '#ffffff' : '#20242c';
      for (let i = 0; i < s.r.length; i++) {
        const r = s.r[i];
        px(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2, flat);
      }
      return;
    }
    for (let i = 0; i < s.r.length; i++) {
      const r = s.r[i];
      px(r[0] - 1, r[1] - 1, r[2] + 2, r[3] + 2, spec.dark);
    }
    for (let i = 0; i < s.r.length; i++) {
      const r = s.r[i];
      px(r[0], r[1], r[2], r[3], spec.body);
    }
    if (s.b) px(s.b[0], s.b[1], s.b[2], s.b[3], spec.belly);
    for (let i = 0; i < m.length; i++) {
      const k = m[i];
      px(s.m[0] + k[0], s.m[1] + k[1], k[2], k[3], k[4] === 'l' ? spec.light : (k[4] === 'd' ? spec.dark : spec.belly));
    }
    const det = DETAILS[spec.shape];
    if (det) {
      for (let i = 0; i < det.length; i++) {
        const k = det[i];
        px(k[0], k[1], k[2], k[3],
          k[4] === 'd' ? spec.dark : k[4] === 'l' ? spec.light : k[4] === 'k' ? '#20242c' : spec.belly);
      }
    }
    const e = s.e;
    px(e[0], e[1], 2, 2, '#20242c');
    px(e[0] + 3, e[1], 2, 2, '#20242c');
    px(e[0], e[1], 1, 1, '#f4fbff');
    px(e[0] + 3, e[1], 1, 1, '#f4fbff');
  }

  window.__GBDEX = {
    MOVES: MOVES,
    TYPE_CHART: TYPE_CHART,
    PALETTES: PALETTES,
    SHAPES: SHAPES,
    MARKS: MARKS,
    SPECIES: SPECIES,
    BASE: BASE,
    FORMS: FORMS,
    STARTERS: STARTERS,
    draw: draw,
    stat: statTotal,
    baseCount: BASE.length,
    formCount: FORMS.length,
    count: Object.keys(SPECIES).length
  };
})();
