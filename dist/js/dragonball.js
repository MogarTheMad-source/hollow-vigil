/* Hollow Vigil: DRAGON BALL — EPISODE 1: THE ARRIVAL OF THE SAIYAN.

   A rare random event. Once a run, the world rolls one chance in a hundred.
   If it hits, a tear in the air waits somewhere later in that run: an orange
   seam of light, standing in an ordinary corridor. Step into it and the knight
   is thrown out of Hollow Vigil and into a crater, where a man with a tail is
   arguing with two strangers about a brother.

   This is Episode 1 of three. It plays the Saiyan fight: the knight helps, the
   fight is real, and Goku dies. The reward is one Dragon Ball: a permanent
   story item with no use at all. The saga flags live in this browser's profile
   for the save slot, so they survive death, a new run and a reload. Part 2 is
   marked pending here and never starts in the same run.

   Episode 2 is the tyrant: Frieza comes for the orb, Goku returns, and the
   knight either keeps the ball and learns Kamehameha, or loses it and learns
   nothing. Episode 3 is the last chase. It opens only after that loss, in a
   later run, and it is guaranteed: one more fight, and the saga ends one way
   or the other. The win brings the orb back and teaches Galick Gun. The loss
   ends the attempt. Only a new 1% Part 1 can begin another one.

   The return is exact: the same level object, the same enemies, the same boss,
   the same corpses, the same position and the same camera. Hit points, mana,
   stamina and flasks come back as they were, so the trip is never a free heal.
   Nothing here adds a bonus, a spell or a stat. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;
  if (typeof loadLevel !== 'function' || typeof startNewGame !== 'function') return;

  const CHANCE = 0.01;              // one roll in a hundred, once a run
  const KEY = 'hv-dragonball-v1';   // the saga flags, kept with the save slot
  const WIDTH = 1400;
  const GROUND = 300;
  const CHARGE_TIME = 24;           // how long Piccolo needs, in seconds

  const LORE = [
    "A strange orange orb containing several stars. It looks important, but you have absolutely no idea what it does.",
    '',
    'Cannot be equipped.',
    'Cannot be consumed.',
    'Cannot be sold.',
    'Cannot be used.',
    '',
    'Has no apparent practical purpose whatsoever.',
    '',
    'Why are you carrying this?'
  ];

  // ---------------------------------------------------------------- the flags
  function blank() {
    return {
      saga_started: false,
      part_1_completed: false,
      ball_owned: false,
      part_2_pending: false,
      part_2_completed: false,
      part_2_victory: false,
      part_2_defeat: false,
      part_2_run: 0,
      part_3_pending: false,
      part_3_completed: false,
      part_3_failed: false,
      part_3_run: 0,
      ball_stolen: false,
      kamehameha: false,
      galick_gun: false,
      saga_finished: false,
      part_1_run: 0,
      attempts: 0
    };
  }

  function store() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function readFlags() {
    const s = store();
    const out = blank();
    if (!s) return out;
    let d = null;
    try { d = JSON.parse(s.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return out;
    for (const k in out) {
      if (d[k] === undefined) continue;
      out[k] = (typeof out[k] === 'boolean') ? !!d[k] : (Math.max(0, parseInt(d[k], 10) || 0));
    }
    return out;
  }

  function writeFlags() {
    const s = store();
    if (!s) return false;
    try { s.setItem(KEY, JSON.stringify(flags)); return true; } catch (e) { return false; }
  }

  let flags = readFlags();

  function runsNow() {
    try {
      const r = window.__runs;
      return (r && typeof r.count === 'number') ? r.count : 0;
    } catch (e) { return 0; }
  }

  // Part 2 is guaranteed after Part 1, but never in the run that finished it.
  function part2Eligible() {
    return !!(flags.ball_owned && flags.part_2_pending && !flags.part_2_completed &&
      runsNow() > flags.part_1_run);
  }

  // ---------------------------------------------------------------- state
  let inArena = false;
  let stage = 'none';               // none | intro | fight | cut1 | charge | cut2 | beam | grief | ending
  let panel = null;
  let lock = 0;
  let clock = 0;
  let charge = 0;
  let beamT = 0;
  let back = null;
  let cast = null;
  let camFix = null;
  let loreOpen = false;
  let world = 'none';              // which episode's world is open
  const beamFx = [];               // kamehameha beams in flight

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ff9a3d' };
  }

  function wrap(str, max, size) {
    const words = String(str || '').split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (typeof textWidth === 'function' && textWidth(t, size) > max && line) { out.push(line); line = w; }
      else line = t;
    }
    if (line) out.push(line);
    return out;
  }

  // ---------------------------------------------------------------- the tear
  function isMainLevel(lv) {
    if (!lv || !lv.def || typeof LEVELS === 'undefined') return false;
    for (const d of LEVELS) if (d.name === lv.def.name) return true;
    return false;
  }

  function busyElsewhere(g) {
    if (!g) return true;
    if (g.boss && !g.boss.dead) return true;
    if (window.__secret && window.__secret.active) return true;
    const list = ['__rift', '__past', '__hunter', '__pirates', '__hell', '__dragon', '__ufo',
      '__sea', '__gb', '__heaven', '__clover', '__mimic', '__giant', '__kraken', '__pelican',
      '__west', '__lunar', '__fnaf', '__valhalla', '__bride'];
    for (const k of list) {
      const a = window[k];
      if (!a) continue;
      try {
        if (a.active === true) return true;
        if (typeof a.stage === 'string' && a.stage && a.stage !== 'none' && a.stage !== 'idle') return true;
      } catch (e) { /* a closed api */ }
    }
    return false;
  }

  function riftSpot(g) {
    const lv = g.level;
    let best = null;
    for (const pl of lv.plats || []) {
      if (!pl || pl.wall || pl.oneway || !pl.g) continue;
      if (!best || pl.w > best.w) best = pl;
    }
    const ground = best || { x: 0, y: lv.groundY || GROUND, w: lv.width || 640 };
    const end = Math.min(ground.x + ground.w, (lv.arenaStart || lv.width) - 220);
    const want = ground.x + ground.w * 0.5;
    const x = clamp(Math.round(want), ground.x + 90, Math.max(ground.x + 90, end));
    return { x, y: ground.y };
  }

  function placeRift(g) {
    if (!g || !g.level) return null;
    if (g.level.dragonRift && !g.level.dragonRift.taken) return g.level.dragonRift;
    const spot = riftSpot(g);
    g.level.dragonRift = { x: spot.x, y: spot.y, taken: false, t: 0 };
    return g.level.dragonRift;
  }

  function roll(g) {
    const run = g && g.run;
    if (!run || !g.level) return false;
    if (run.dragon !== undefined) return false;
    // the story is already told, unless the last attempt has fully closed:
    // then a fresh 1% roll may open a new attempt
    if (flags.part_1_completed && !flags.saga_finished) return false;
    run.dragonRolls = (run.dragonRolls || 0) + 1;        // the run's one roll
    if (Math.random() >= ngChance(CHANCE)) { run.dragon = 'none'; return false; }
    // a tear never opens inside another world or a boss fight: the chance is
    // spent, exactly as if the roll had missed
    if (busyElsewhere(g)) { run.dragon = 'none'; return false; }
    run.dragon = 'waiting';
    run.dragonSeen = false;
    const levels = Math.max(2, (typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13) - 1);
    run.dragonLevel = 1 + Math.floor(Math.random() * levels);
    return true;
  }

  function checkRift(g) {
    const r = g && g.level && g.level.dragonRift;
    if (!r || r.taken) return false;
    const p = g.player;
    if (!p || p.dead) return false;
    const d = Math.abs((p.x + p.w / 2) - r.x);
    if (!g.run.dragonSeen && d < 320) {
      g.run.dragonSeen = true;
      banner('A STRANGE DISTURBANCE', 'THE AIR IS WARM AND IT SMELLS OF ASH  ·  SOMETHING IS PULLING', '#ff9a3d');
      say('level');
    }
    if (d < 46 && typeof K !== 'undefined' && K.interact && K.interact()) {
      if (g.boss && !g.boss.dead) {
        banner('NOT NOW', 'SOMETHING IN ARMOUR IS STILL TRYING TO KILL YOU', '#8b93a6');
        say('miss');
        return false;
      }
      if (!enterEvent(g)) return false;
      r.taken = true;
      g.run.dragon = 'taken';
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the crater
  function craterLevel(g) {
    const floorSegs = [
      { x: -60, y: GROUND, w: WIDTH + 120, h: 70, g: true }
    ];
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      { x: -60, y: GROUND, w: WIDTH + 120, h: 70, g: true },
      { x: 250, y: 232, w: 90, h: 14, oneway: true },
      { x: 640, y: 214, w: 104, h: 14, oneway: true },
      { x: 1020, y: 236, w: 92, h: 14, oneway: true },
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 80; x < WIDTH; x += 190) deco.push({ x, type: 'pillar', h: 60 + (x % 70), w: 26 });
    return {
      index: g.levelIndex,
      def: {
        name: 'The Saiyan Crater',
        sky: ['#3c2418', '#170e10'],
        far: '#3a2a26', mid: '#4a3530',
        stone: '#5a463f', stoneDark: '#2e2422', top: '#9a7a66',
        accent: '#ff9a3d'
      },
      width: WIDTH, arenaStart: WIDTH + 500, arenaW: 0, groundY: GROUND,
      plats, grounds: floorSegs, deco,
      spawn: { x: 130, y: GROUND - 40 },
      ember: { x: -400, y: GROUND, used: true },
      chests: [],
      gate: { x: -5000, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      dragonField: true
    };
  }

  function spawnCast(g, lv) {
    cast = {
      goku: { x: 360, y: GROUND - 34, w: 18, h: 34, face: 1, t: 0, cool: 1.2, hop: 0, dead: false, hold: false },
      piccolo: { x: 620, y: GROUND - 44, w: 18, h: 44, face: -1, t: 0, cool: 2.4, mumble: 0 },
      beam: 0
    };
  }

  function raditzDef(g) {
    return {
      name: 'Raditz', ai: 'raditz', color: '#5a4a46',
      hp: Math.round(460 + g.levelIndex * 34),
      dmg: 15 + g.levelIndex * 0.9,
      w: 36, h: 62,
      x: 470, y: GROUND - 62
    };
  }

  function enterEvent(g) {
    if (inArena || !g || !g.level || !g.player || !g.run) return false;
    if (window.__dragonball && window.__dragonball.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      safeX: p.safeX, safeY: p.safeY, hp: p.hp, mp: p.mp, stam: p.stam,
      flasks: g.run.flasks, rift: g.level.dragonRift || null,
      // the other knights come along, and go back to their own spots
      party: [g.p2, g.p3, g.p4].map(function (q) {
        return q ? { x: q.x, y: q.y, hp: q.hp, mp: q.mp, stam: q.stam } : null;
      })
    };
    const lv = craterLevel(g);
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.4;
    p.safeX = p.x;
    p.safeY = p.y;
    const others = [g.p2, g.p3, g.p4];
    for (let i = 0; i < others.length; i++) {
      const q = others[i];
      if (!q || q.dead) continue;
      q.x = lv.spawn.x + 46 * (i + 1);
      q.y = lv.spawn.y;
      q.vx = 0;
      q.vy = 0;
      q.state = 'idle';
      q.t = 0;
      q.iframes = 1.4;
      q.safeX = q.x;
      q.safeY = q.y;
    }
    g.cam.x = 0;
    g.shake = 8;
    g.mode = 'play';
    inArena = true;
    world = 'dragon';
    stage = 'intro';
    panel = null;
    lock = 0;
    clock = 0;
    charge = 0;
    beamT = 0;
    camFix = null;
    spawnCast(g, lv);
    if (g.run) {
      g.run.dragon = 'taken';
      g.run.dragonSeen = true;
    }
    say('boss');
    openPanel(g, 'EPISODE 1', TITLE_PAGES, 'intro');
    return true;
  }

  function leaveEvent(g, kind) {
    if (!inArena) return false;
    const was = world;
    world = 'none';
    const s = back;
    inArena = false;
    stage = 'none';
    panel = null;
    cast = null;
    charge = 0;
    beamT = 0;
    lock = 0;
    const p = g.player;
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = (s.enemies || []).filter(e => e && !e.dead);
      g.corpses = s.corpses;
      g.projectiles = [];
      g.particles = [];
      if (s.rift) s.rift.taken = true;
      if (p) {
        p.dead = false;
        p.x = s.x;
        p.y = s.y;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.t = 0;
        p.iframes = 1.6;
        p.safeX = (typeof s.safeX === 'number') ? s.safeX : p.x;
        p.safeY = (typeof s.safeY === 'number') ? s.safeY : p.y;
        if (kind === 'won') {
          p.hp = Math.max(1, Math.min(p.maxHp, s.hp));
          p.mp = Math.max(0, Math.min(p.maxMp, s.mp));
          p.stam = Math.max(0, Math.min(p.maxStam, s.stam));
          if (g.run) g.run.flasks = Math.max(0, Math.min(g.run.maxFlasks, s.flasks));
        }
      }
      restoreParty(g, s);
      g.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
      camFix = g.cam.x;
    }
    back = null;
    g.shake = 0;
    g.mode = 'play';
    if (was === 'frieza3') {
      if (g.run) g.run.frieza3 = (kind === 'won') ? 'done' : 'left';
      if (kind === 'won') {
        banner('THE SAGA CLOSES', 'THE ORB IS YOURS  \u00b7  GALICK GUN IS YOURS', '#b06bff');
        say('level');
      } else {
        say('miss');
      }
      return true;
    }
    if (was === 'frieza') {
      if (g.run) g.run.frieza = (kind === 'won') ? 'done' : 'left';
      if (kind === 'won') {
        banner('THE TYRANT FALLS', 'THE ORB IS YOURS  \u00b7  THE BEAM IS YOURS', '#c9a6ff');
        say('level');
      } else {
        say('miss');
      }
      return true;
    }
    if (kind === 'won') {
      if (g.run) g.run.dragon = 'done';
      banner('BACK IN THE PASSAGE', 'THE CRATER IS GONE. THE ORB IS NOT.', '#ff9a3d');
      say('level');
    } else {
      if (g.run) g.run.dragon = 'failed';
      banner('THE CRATER LETS YOU GO', 'THEY HAD A WAR TO FIGHT. YOU HAVE A HALL TO CROSS.', '#8b93a6');
      say('miss');
    }
    return true;
  }

  // a death in the crater is a real death: stand the knight back in the passage
  function backOut(g) {
    const s = back;
    inArena = false;
    world = 'none';
    stage = 'none';
    panel = null;
    cast = null;
    back = null;
    charge = 0;
    beamT = 0;
    if (!s) return false;
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies;
    g.corpses = s.corpses;
    g.projectiles = [];
    g.particles = [];
    if (p) { p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0; }
    restoreParty(g, s);
    g.cam.x = s.cam;
    return true;
  }

  // the other knights go back where they stood, with the vitals they had
  function restoreParty(g, s) {
    const list = s && s.party;
    if (!list) return;
    const now = [g.p2, g.p3, g.p4];
    for (let i = 0; i < list.length; i++) {
      const q = now[i], b = list[i];
      if (!q || !b) continue;
      q.x = b.x;
      q.y = b.y;
      q.vx = 0;
      q.vy = 0;
      q.safeX = b.x;
      q.safeY = b.y;
      if (q.dead) continue;
      q.hp = Math.max(1, Math.min(q.maxHp, b.hp));
      q.mp = Math.max(0, Math.min(q.maxMp, b.mp));
      q.stam = Math.max(0, Math.min(q.maxStam, b.stam));
    }
  }

  // ---------------------------------------------------------------- the orb
  function ballItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 960000 + ((Math.random() * 9000) | 0)),
      kind: 'key', rarity: 5, base: 'dragonball', n: 1, maxStack: 1,
      name: 'Dragon Ball', shortName: 'DRAGON BALL', special: true, story: true, stars: 4, permanent: true,
      usable: false, consumed: false,
      desc: "A DRAGON'S WHAT?",
      lore: LORE.slice()
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'dragonball', kind: 'key', name: 'Dragon Ball', shortName: 'DRAGON BALL', source: 'THE SAIYAN CRATER',
    desc: "A dragon's what? Four stars. A story item.",
    maxStack: 1, usable: false, consumed: false,
    make: ballItem
  });

  function carried(run) {
    const list = (run && run.inventory) ? run.inventory : [];
    for (const it of list) if (it && it.base === 'dragonball') return it;
    return null;
  }

  function ensureBall(g) {
    if (!g || !g.run || !g.run.inventory) return false;
    if (!flags.ball_owned) return false;
    if (carried(g.run)) return false;
    g.run.inventory.push(ballItem());
    try { refreshStats(); } catch (e) { /* older build */ }
    return true;
  }

  function giveBall(g) {
    if (!g || !g.run) return false;
    const fresh = !flags.ball_owned;
    flags.saga_started = true;
    flags.part_1_completed = true;
    flags.ball_owned = true;
    flags.part_2_pending = true;
    flags.part_2_completed = false;
    flags.part_2_victory = false;
    flags.part_2_defeat = false;
    flags.part_2_run = 0;
    flags.part_3_pending = false;
    flags.part_3_completed = false;
    flags.part_3_failed = false;
    flags.part_3_run = 0;
    flags.ball_stolen = false;
    flags.saga_finished = false;
    flags.part_1_run = runsNow();
    flags.attempts = Math.max(1, flags.attempts | 0);
    writeFlags();
    if (!carried(g.run)) g.run.inventory.push(ballItem());
    try { refreshStats(); } catch (e) { /* older build */ }
    if (fresh) {
      banner('THE DRAGON BALL', 'ONE ORANGE ORB  ·  FOUR STARS  ·  NO USE AT ALL', '#ff9a3d');
      try {
        spark(GAME.player.x + 8, GAME.player.y + 8, 20, '#ff9a3d', 130, 0.8);
        spark(GAME.player.x + 8, GAME.player.y + 8, 10, '#ffe9a8', 90, 0.6);
      } catch (e) { /* no world */ }
      say('pickup');
    }
    return true;
  }

  // ---------------------------------------------------------------- the script
  const TITLE_PAGES = [
    { w: '', t: 'A tear opens in the air of the passage. Warm wind. Ash. You do not step through it. It pulls you through it.' },
    { w: '', t: 'You land hard on broken stone, in a wide crater under an orange sky. Three figures turn to look at you.' },
    { w: 'GOKU', t: 'Whoa! Where did you come from?' },
    { w: 'KNIGHT', t: 'A crack in the world. I stepped through it. I think.' },
    { w: 'PICCOLO', t: "Another one. Stay out of this. You're not part of it." },
    { w: 'RADITZ', t: 'A third power level. Small. Funny armour. What is that supposed to be?' },
    { w: 'GOKU', t: "He's not with us, Raditz. Leave him out of it." },
    { w: 'RADITZ', t: 'I am Raditz. I came a long way to find my brother, and I am not leaving without him.' },
    { w: 'KNIGHT', t: 'I have no idea what any of this means. But that crack is gone, and I am still here.' },
    { w: 'GOKU', t: "Then stay behind me. This one hits like a mountain." }
  ];

  const CUT1_PAGES = [
    { w: '', t: 'The big man skids back through the dust. His scouter cracks and spits static.' },
    { w: 'RADITZ', t: 'Impossible. A little thing in a metal hat, and it hurts me.' },
    { w: 'PICCOLO', t: 'Knight. Get clear. I need time to charge the one attack that will finish him.' },
    { w: 'GOKU', t: 'How much time?' },
    { w: 'PICCOLO', t: 'Long enough that you will not like it.' },
    { w: 'RADITZ', t: 'Then I will not give you any.' },
    { w: 'KNIGHT', t: "I'll hold him. Do whatever you have to do." }
  ];

  const CUT2_PAGES = [
    { w: '', t: 'Goku drops his guard and runs straight in. His arms lock around his brother from behind.' },
    { w: 'RADITZ', t: 'Let go of me! You cannot hold me forever!' },
    { w: 'GOKU', t: 'Now, Piccolo! Do it now!' },
    { w: 'RADITZ', t: 'You fool. You will die too.' },
    { w: 'GOKU', t: 'Yeah. I know.' },
    { w: 'PICCOLO', t: 'Makankosappo!' },
    { w: '', t: 'The beam goes through them both. When the light dies, two brothers lie in the crater.' }
  ];

  const GRIEF_PAGES = [
    { w: 'RADITZ', t: 'So this is how it ends. For me. For a brother I never knew.' },
    { w: '', t: 'Raditz stops moving. The wind takes the last of the scouter static with it.' },
    { w: 'KNIGHT', t: 'He is dead.' },
    { w: 'PICCOLO', t: 'So is the other one. He knew the price before he paid it.' },
    { w: 'KNIGHT', t: 'You are very calm about a man dying in front of you.' },
    { w: 'PICCOLO', t: 'There are things in this world that can undo a death. That is a story for another day.' },
    { w: 'KNIGHT', t: 'Death cannot be the end of him. Not a man like that.' },
    { w: 'PICCOLO', t: 'Careful. In this world, that almost sounds like a promise.' }
  ];

  const END_PAGES = [
    { w: '', t: 'The sky over the crater tears like wet cloth. The pull starts at your boots.' },
    { w: 'PICCOLO', t: 'Go home, knight. You did more than you know.' },
    { w: '', t: 'Something orange rolls out of the dust and into your hand. It is warm. It has four stars in it. You have absolutely no reason to take it. You take it.' },
    { w: '', t: 'EPISODE 1 COMPLETE' },
    { w: '', t: 'TO BE CONTINUED...' }
  ];

  // ---------------------------------------------------------------- the panel
  function page(who, body) { return { who: who || '', text: body }; }

  function openPanel(g, title, pages, id, accent, label) {
    // pages arrive as { w, t }: speakers on the left, words on the right
    const list = pages.map(function (x) {
      return { who: x.who !== undefined ? x.who : (x.w || ''), text: x.text !== undefined ? x.text : (x.t || '') };
    });
    panel = { title: title, id: id, pages: list, page: 0, accent: accent || '#ff9a3d', label: label || 'EPISODE 1' };
    lock = 0.24;
    if (g) g.mode = 'dragonball';
    say('pickup');
    return true;
  }

  function closePanel(g, nextMode) {
    panel = null;
    if (g && g.mode === 'dragonball') g.mode = nextMode || 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
  }

  function pageNext(g) {
    if (!panel) return false;
    if (panel.page < panel.pages.length - 1) {
      panel.page++;
      lock = 0.16;
      say('swing');
      return true;
    }
    return finishPanel(g);
  }

  function finishPanel(g) {
    const id = panel ? panel.id : '';
    if (!panel) return false;
    closePanel(g, 'play');
    if (id === 'intro') { startFight(g); return true; }
    if (id === 'fzintro') { startFriezaFight(g); return true; }
    if (id === 'fzform') {
      stage = 'ffight2';
      if (g.boss) {
        g.boss.phase = 2;
        g.boss.state = 'idle';
        g.boss.t = 0;
        g.boss.cool = 0.5;
        g.boss.dmg *= 1.05;
      }
      banner('SECOND FORM', 'THE KNIGHT MUST FINISH THIS', '#c9a6ff');
      say('boss');
      return true;
    }
    if (id === 'fzwon') {
      leaveEvent(g, 'won');
      banner('KAMEHAMEHA', 'A PERMANENT SPELL  \u00b7  1-7 / WHEEL TO PICK IT', '#8fd4ff');
      return true;
    }
    if (id === 'fzlost') {
      backOut(g);
      g.mode = 'play';
      basePlayerDie(g);
      return true;
    }
    if (id === 'fz3intro') { startFrieza3Fight(g); return true; }
    if (id === 'fz3form') {
      stage = 'f3fight2';
      if (g.boss) {
        g.boss.phase = 2;
        g.boss.final3 = true;
        g.boss.state = 'idle';
        g.boss.t = 0;
        g.boss.cool = 0.4;
        g.boss.dmg *= 1.06;
      }
      banner('FINAL FORM', 'HE WILL NOT RUN THIS TIME', '#b06bff');
      say('boss');
      return true;
    }
    if (id === 'fz3won') {
      leaveEvent(g, 'won');
      banner('GALICK GUN', 'A PERMANENT SPELL  \u00b7  THE DRAGON BALL SAGA IS COMPLETE', '#b06bff');
      return true;
    }
    if (id === 'fz3lost') {
      backOut(g);
      g.mode = 'play';
      basePlayerDie(g);
      return true;
    }
    if (id === 'cut1') { startCharge(g); return true; }
    if (id === 'cut2') { stage = 'beam'; beamT = 1.8; say('boss'); return true; }
    if (id === 'grief') { openPanel(g, 'TO BE CONTINUED...', END_PAGES, 'ending'); return true; }
    if (id === 'ending') {
      leaveEvent(g, 'won');
      giveBall(g);
      return true;
    }
    return true;
  }

  function readPanel(g) {
    if (lock > 0) return;
    let go = false;
    try { if (just.Enter || just.Space || just.KeyE || just.MouseLeft) go = true; } catch (e) { /* no input */ }
    if (!go) return;
    pageNext(g);
    try { endFrameInput(); } catch (e) { /* no input */ }
  }

  // ---------------------------------------------------------------- the fight
  function startFight(g) {
    g.boss = createBoss(raditzDef(g), g.levelIndex);
    g.boss.raditz = true;
    g.boss.hp = g.boss.maxHp;
    g.boss.state = 'intro';
    g.boss.t = 0;
    g.boss.cool = 1.2;
    g.bossIntro = 0;
    g.fogActive = false;
    stage = 'fight';
    charge = 0;
    banner('THE SAIYAN', 'RADITZ  ·  BREAK HIS GUARD', '#ff9a3d');
    say('boss');
  }

  function startCharge(g) {
    stage = 'charge';
    charge = 0;
    const b = g.boss;
    if (b) {
      b.enraged = true;
      b.phase = 2;
      b.dmg = b.dmg * 1.15;
      b.state = 'idle';
      b.t = 0;
      b.cool = 0.5;
      b.hp = Math.min(b.hp, b.maxHp * 0.4);
    }
    if (cast && cast.piccolo) cast.piccolo.cool = CHARGE_TIME + 4;
    banner('MAKANKOSAPPO', 'PICCOLO IS CHARGING  ·  SURVIVE ' + CHARGE_TIME + ' SECONDS', '#9be37a');
    say('cast');
  }

  function killRaditz(g, b) {
    if (!b || b.dead) return;
    b.dead = true;
    b.hp = 0;
    g.bossDefeated = true;
    g.shake = 14;
    try {
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 50, '#ffe9a8', 240, 1.4);
      spark(g, b.x + b.w / 2, b.y + b.h / 2, 24, '#ff9a3d', 190, 1.0);
    } catch (e) { /* no world */ }
    say('bossdie');
  }

  function raditzAI(g, b, dt) {
    const lv = g.level;
    const p = g.player;
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    if (!p || p.dead) { b.vx = approach(b.vx, 0, 900 * dt); }

    if (b.state === 'intro') {
      b.vx = 0;
      if (b.t > 1.4) { setBoss(b, 'idle'); b.cool = 0.8; }
    } else if (b.state === 'stagger' || b.state === 'grabbed') {
      b.vx = 0;
    } else {
      const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
      const adx = Math.abs(dx);
      b.face = dx < 0 ? -1 : 1;
      const fast = stage === 'charge';
      if (b.state === 'idle') {
        b.cool -= dt;
        b.vx = adx > 150 ? b.face * (fast ? 128 : 96) : 0;
        if (b.t > (fast ? 0.42 : 0.62) && !p.dead) {
          const deck = adx < 90 ? ['grab', 'ki', 'rush'] : ['ki', 'rush', 'ki'];
          b.next = deck[Math.floor(Math.random() * deck.length)];
          b.dur = fast ? 0.3 : 0.45;
          setBoss(b, 'tell');
          say('cast');
        }
      } else if (b.state === 'tell') {
        b.vx = 0;
        if (b.t > (b.dur || 0.45)) { setBoss(b, 'act'); b.vx = 0; }
      } else if (b.state === 'act') {
        if (b.next === 'ki') {
          const marks = [0.1, 0.34, 0.58];
          while (b.fired < marks.length && b.t >= marks[b.fired]) {
            const sx = b.x + b.w / 2 + b.face * 8, sy = b.y + 20;
            const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
            proj(g, {
              x: sx, y: sy, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235,
              r: 5, dmg: b.dmg * 0.55, color: '#ff5c8a', life: 3, solid: true, kind: 'ki'
            });
            b.fired++;
            say('swing');
          }
          if (b.t > 0.9) { setBoss(b, 'rec'); b.dur = fast ? 0.3 : 0.5; }
        } else if (b.next === 'rush') {
          if (b.t < 0.5) b.vx = b.face * 420;
          else b.vx = approach(b.vx, 0, 1200 * dt);
          const hb = { x: b.x - 8, y: b.y + 4, w: b.w + 16, h: b.h - 6 };
          if (!b.did && overlap(hb, p)) {
            b.did = true;
            damagePlayer(g, b.dmg, b.x + b.w / 2, p);
          }
          if (b.t > 0.8) { setBoss(b, 'rec'); b.dur = fast ? 0.3 : 0.55; }
        } else {
          if (!b.did && b.t > 0.16) {
            b.did = true;
            const hb = { x: b.x - 26, y: b.y, w: b.w + 52, h: b.h };
            if (overlap(hb, p)) damagePlayer(g, b.dmg * 1.3, b.x + b.w / 2, p);
            try { floatText(g, b.x + b.w / 2, b.y - 12, 'GRAB', '#ff5c8a', 8); } catch (e) { /* no text */ }
          }
          if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.5; }
        }
      } else {
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.5)) {
          setBoss(b, 'idle');
          b.cool = fast ? rand(0.25, 0.6) : rand(0.6, 1.1);
        }
      }
    }

    b.vy += 1300 * dt;
    moveEntity(b, dt, lv.plats);
    b.x = clamp(b.x, 260, lv.width - 90);
    if (b.y > GROUND - b.h) { b.y = GROUND - b.h; b.vy = 0; }
  }

  function gokuAct(g, dt) {
    const a = cast && cast.goku;
    const b = g.boss;
    if (!a || a.dead || !b || b.dead) return;
    a.t += dt;
    const tx = b.x - 74;
    a.x = lerp(a.x, clamp(tx, 300, g.level.width - 200), 1 - Math.pow(0.02, dt));
    a.face = (b.x > a.x) ? 1 : -1;
    a.y = GROUND - a.h;
    a.hop = Math.max(0, a.hop - dt);
    if (a.hop <= 0 && Math.random() < dt * 1.2) a.hop = 0.28;
    if (b.state === 'stagger' || b.state === 'grabbed') return;
    a.cool -= dt;
    if (a.cool <= 0) {
      a.cool = 1.9 + Math.random() * 0.9;
      const sx = a.x + 10, sy = a.y + 12;
      const ang = Math.atan2((b.y + b.h / 2) - sy, (b.x + b.w / 2) - sx);
      proj(g, {
        x: sx, y: sy, vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300,
        r: 4, dmg: 7 + g.levelIndex * 0.4, color: '#8fd4ff', team: 'player',
        life: 2, solid: true, kind: 'ally'
      });
      say('cast');
    }
  }

  function piccoloAct(g, dt) {
    const a = cast && cast.piccolo;
    if (!a) return;
    a.t += dt;
    a.face = -1;
    if (stage === 'charge') return;
    const b = g.boss;
    if (!b || b.dead) return;
    a.cool -= dt;
    if (a.cool <= 0) {
      a.cool = 3.4 + Math.random() * 1.4;
      const sx = a.x + 4, sy = a.y + 14;
      const ang = Math.atan2((b.y + b.h / 2) - sy, (b.x + b.w / 2) - sx);
      proj(g, {
        x: sx, y: sy, vx: Math.cos(ang) * 330, vy: Math.sin(ang) * 330,
        r: 4, dmg: 11 + g.levelIndex * 0.5, color: '#c8ff8a', team: 'player',
        life: 2, solid: true, kind: 'ally'
      });
      say('cast');
    }
  }

  function frameArena(g, dt) {
    clock += dt;
    if (panel) return;
    if (world === 'frieza3') { frameFrieza3(g, dt); return; }
    if (world === 'frieza') { frameFrieza(g, dt); return; }
    frameDragon(g, dt);
  }

  function frameDragon(g, dt) {
    const b = g.boss;
    if (stage === 'fight') {
      if (b && !b.dead) {
        const limit = b.maxHp * 0.55;
        if (b.hp <= limit + 0.5) {
          b.hp = limit;
          b.state = 'stagger';
          b.t = 0;
          stage = 'cut1';
          g.projectiles = [];
          banner('HE STAGGERS', 'PICCOLO NEEDS TIME', '#9be37a');
          openPanel(g, 'CUT HIM OFF', CUT1_PAGES, 'cut1');
          return;
        }
        gokuAct(g, dt);
        piccoloAct(g, dt);
      }
    } else if (stage === 'charge') {
      charge += dt;
      if (b && !b.dead) {
        gokuAct(g, dt);
        if (b.hp < b.maxHp * 0.3) b.hp = b.maxHp * 0.3;
      }
      if (charge >= CHARGE_TIME) {
        charge = CHARGE_TIME;
        stage = 'cut2';
        if (b) { b.state = 'grabbed'; b.t = 0; b.vx = 0; b.x = cast ? cast.goku.x + 34 : b.x; }
        if (cast) { cast.goku.hold = true; cast.goku.x = b ? b.x - 34 : cast.goku.x; }
        g.projectiles = [];
        openPanel(g, 'THE PRICE', CUT2_PAGES, 'cut2');
        return;
      }
    } else if (stage === 'beam') {
      beamT -= dt;
      if (cast) cast.beam = 1 - Math.max(0, beamT / 1.8);
      if (beamT <= 0) {
        if (b && !b.dead) killRaditz(g, b);
        if (cast) { cast.goku.dead = true; cast.goku.hold = false; }
        stage = 'grief';
        g.shake = 6;
        openPanel(g, 'TWO BROTHERS', GRIEF_PAGES, 'grief');
      }
    }
  }

  // ---------------------------------------------------------------- the art
  function withCam(g, fn) {
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    fn();
    ctx.restore();
  }

  function drawRift(g) {
    const r = g.level && g.level.dragonRift;
    if (!r || r.taken) return;
    r.t = (r.t || 0) + 1 / 60;
    const x = Math.round(r.x), y = r.y;
    ctx.save();
    ctx.globalAlpha = 0.20 + 0.08 * Math.sin(r.t * 3);
    rect(x - 13, y - 84, 26, 84, '#ff7a2b');
    ctx.globalAlpha = 0.55 + 0.2 * Math.sin(r.t * 5);
    for (let i = 0; i < 12; i++) {
      const k = i / 12;
      const yy = y - 4 - k * 76;
      const off = Math.sin(r.t * 4 + i * 1.7) * 5 * (1 - k * 0.4);
      rect(x - 2 + off, yy, 4, 8, i % 3 === 0 ? '#ffe9a8' : '#ff9a3d');
    }
    ctx.globalAlpha = 0.9;
    rect(x - 1, y - 78, 2, 74, '#fff3c4');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      const a = r.t * 1.6 + i * 1.26;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(a * 2);
      rect(x - 22 + Math.cos(a) * 18, y - 30 + Math.sin(a) * 24, 2, 2, '#ffe9a8');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    const p = g.player;
    if (p && Math.abs((p.x + p.w / 2) - r.x) < 110 && g.mode === 'play') {
      text(TOUCH_UI ? 'STEP INTO THE DISTURBANCE' : 'E  ·  STEP INTO THE DISTURBANCE', x, y - 100, 7, '#ffe9a8', 'center');
    }
  }

  function drawCraterBack(g) {
    // a broken moon and a red sky over the canyon. world space: the caller
    // has already moved the canvas by the camera.
    const mx = 200;
    rect(mx, 46, 44, 44, '#e8d8c0');
    rect(mx + 6, 52, 10, 8, '#c8b49a');
    rect(mx + 24, 66, 8, 7, '#c8b49a');
    rect(mx + 14, 78, 6, 5, '#c8b49a');
    for (let i = 0; i < 26; i++) {
      const sx = (i * 137) % 940;
      ctx.globalAlpha = 0.35 + (i % 3) * 0.15;
      rect(sx, 20 + (i * 29) % 150, 1, 1, '#ffe9d0');
      ctx.globalAlpha = 1;
    }
    // the crater rim, behind the floor
    const cx = 500;
    rect(cx - 210, GROUND - 34, 420, 34, '#33262a');
    rect(cx - 160, GROUND - 52, 320, 20, '#3d2e30');
    rect(cx - 90, GROUND - 64, 180, 14, '#483634');
    // the pod, half buried
    rect(cx + 210, GROUND - 40, 42, 40, '#5a5a62');
    rect(cx + 214, GROUND - 36, 34, 10, '#8a8a96');
    rect(cx + 222, GROUND - 26, 18, 14, '#2a2a30');
  }

  function drawGoku(a) {
    const x = Math.round(a.x), y = Math.round(a.y);
    const bob = a.hop > 0 ? -Math.round(Math.sin((0.28 - a.hop) / 0.28 * Math.PI) * 4) : 0;
    if (a.dead) {
      rect(x - 6, GROUND - 8, 30, 7, '#e8762a');
      rect(x - 4, GROUND - 14, 22, 7, '#f08a3a');
      rect(x - 10, GROUND - 12, 8, 8, '#1a1a20');
      rect(x - 2, GROUND - 10, 12, 3, '#f0d0b0');
      return;
    }
    const f = a.face;
    // gi and sash
    rect(x + 3, y + 10 + bob, 12, 18, '#f08a3a');
    rect(x + 3, y + 10 + bob, 3, 18, '#c86a22');
    rect(x + 5, y + 16 + bob, 8, 3, '#2f5aa8');
    // boots
    rect(x + 2, y + 28 + bob, 6, 6, '#2a2a34');
    rect(x + 10, y + 28 + bob, 6, 6, '#2a2a34');
    // head and hair
    rect(x + 4, y + bob, 10, 10, '#f0c8a0');
    rect(x + 2, y - 4 + bob, 14, 6, '#1a1a22');
    rect(x + 1, y + bob, 3, 5, '#1a1a22');
    rect(x + 6, y - 6 + bob, 3, 4, '#1a1a22');
    rect(x + 12, y - 5 + bob, 3, 5, '#1a1a22');
    rect(x + (f > 0 ? 11 : 5), y + 4 + bob, 2, 2, '#1a1a22');
    // the arm he is throwing with
    rect(x + (f > 0 ? 15 : -2), y + 12 + bob, 5, 4, '#f0c8a0');
    if (a.hold) {
      ctx.globalAlpha = 0.3 + 0.15 * Math.sin(clock * 12);
      rect(x - 2, y - 4, 20, 36, '#8fd4ff');
      ctx.globalAlpha = 1;
    }
  }

  function drawPiccolo(a) {
    const x = Math.round(a.x), y = Math.round(a.y);
    const charging = stage === 'charge';
    const pulse = charging ? 0.18 + 0.14 * Math.sin(clock * 9) : 0;
    if (pulse > 0) {
      ctx.globalAlpha = pulse;
      rect(x - 22, y - 26, 62, 74, '#9be37a');
      ctx.globalAlpha = 1;
    }
    // cape and body
    rect(x + 1, y + 6, 16, 38, '#e8e4d8');
    rect(x + 4, y + 12, 10, 26, '#3f7a52');
    rect(x + 4, y + 12, 3, 26, '#2a5a3a');
    rect(x + 5, y + 20, 8, 3, '#c83a3a');
    // boots
    rect(x + 3, y + 36, 6, 8, '#c8b03a');
    rect(x + 10, y + 36, 6, 8, '#c8b03a');
    // head, turban, antennae
    rect(x + 5, y - 2, 11, 12, '#5fa86a');
    rect(x + 3, y - 8, 15, 7, '#e8e4d8');
    rect(x + 5, y - 6, 11, 2, '#8a8a72');
    rect(x + 3, y + 2, 2, 2, '#e8e4d8');
    rect(x + 16, y + 2, 2, 2, '#e8e4d8');
    rect(x + (charging ? 15 : 9), y + 3, 2, 2, '#1a1a22');
    // the charging hand
    if (charging) {
      const gx = x - 22 + Math.round(Math.sin(clock * 8) * 2);
      const gy = y + 16;
      ctx.globalAlpha = 0.7 + 0.2 * Math.sin(clock * 14);
      rect(gx - 4, gy - 4, 12, 12, '#fff3c4');
      rect(gx - 2, gy - 2, 8, 8, '#c8ff8a');
      ctx.globalAlpha = 1;
    }
  }

  function drawRaditz(b) {
    const x = Math.round(b.x), y = Math.round(b.y), w = b.w, h = b.h;
    const flash = b.hurt > 0;
    const bob = Math.round(Math.sin(b.anim * 2.4) * 1);
    if (b.dead) {
      rect(x - 8, GROUND - 10, w + 16, 9, '#3a2e2c');
      rect(x + 2, GROUND - 16, w - 4, 8, flash ? '#ffffff' : '#6a5a52');
      rect(x - 12, GROUND - 14, 10, 8, '#1a1a22');
      rect(x + w, GROUND - 8, 16, 5, '#6a5a52');
      return;
    }
    const skin = flash ? '#ffffff' : '#d8b494';
    const armour = flash ? '#ffffff' : '#5a4a46';
    // tail, curling behind him
    rect(x + w - 2, y + h - 26, 20, 5, '#a87f62');
    rect(x + w + 14, y + h - 34, 5, 12, '#a87f62');
    // legs
    rect(x + 8, y + h - 20, 8, 20, armour);
    rect(x + w - 16, y + h - 20, 8, 20, armour);
    rect(x + 5, y + h - 5, 13, 5, '#2a2a30');
    rect(x + w - 18, y + h - 5, 13, 5, '#2a2a30');
    // armoured chest
    rect(x + 6, y + 18 + bob, w - 12, h - 40, armour);
    rect(x + 6, y + 18 + bob, 4, h - 40, '#3a2e2c');
    rect(x + w - 10, y + 18 + bob, 4, h - 40, '#3a2e2c');
    rect(x + w / 2 - 7, y + 24 + bob, 14, 8, '#8a7a62');
    // shoulders
    rect(x, y + 16 + bob, 9, 10, '#8a7a62');
    rect(x + w - 9, y + 16 + bob, 9, 10, '#8a7a62');
    // arms
    rect(x - 4, y + 26 + bob, 7, 20, skin);
    rect(x + w - 3, y + 26 + bob, 7, 20, skin);
    // head and the long black hair
    rect(x + w / 2 - 8, y + 4 + bob, 16, 14, skin);
    rect(x + w / 2 - 11, y - 4 + bob, 22, 8, '#14141c');
    rect(x + w / 2 - 13, y + 2 + bob, 4, 12, '#14141c');
    rect(x + w / 2 + 9, y + 2 + bob, 4, 12, '#14141c');
    rect(x + w / 2 - 6, y - 10 + bob, 4, 8, '#14141c');
    rect(x + w / 2 + 2, y - 11 + bob, 4, 9, '#14141c');
    rect(x + w / 2 + 8, y - 7 + bob, 4, 7, '#14141c');
    // eyes and the scouter
    rect(x + w / 2 - 5, y + 9 + bob, 3, 2, '#1a1a22');
    rect(x + w / 2 + 3, y + 9 + bob, 3, 2, '#1a1a22');
    rect(x + w / 2 + 2, y + 8 + bob, 7, 5, '#2a2a34');
    rect(x + w / 2 + 6, y + 9 + bob, 2, 2, '#ff5c8a');
    if (b.state === 'grabbed') {
      ctx.globalAlpha = 0.12 + 0.06 * Math.sin(b.t * 10);
      rect(x - 6, y - 10, w + 12, h + 14, '#8fd4ff');
      ctx.globalAlpha = 1;
      text('HELD!', x + w / 2, y - 24, 6, '#a8e4ff', 'center');
    } else if (b.state === 'tell') {
      ctx.globalAlpha = 0.28 + 0.2 * Math.sin(b.t * 22);
      rect(x - 6, y - 10, w + 12, h + 14, '#ff5c8a');
      ctx.globalAlpha = 1;
      text('INCOMING', x + w / 2, y - 24, 6, '#ff8a9a', 'center');
    }
  }

  function drawBeam(g) {
    if (stage !== 'beam') return;
    const a = cast && cast.piccolo;
    const b = g.boss;
    if (!a || !b) return;
    const x0 = a.x - 18, y0 = a.y + 18;
    const x1 = b.x + b.w / 2, y1 = b.y + b.h / 2;
    const k = clamp(cast.beam || 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k));
    ctx.stroke();
    ctx.strokeStyle = '#c8ff8a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k));
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 0.09;
    rect(0, 0, W, H, '#fff3c4');
    ctx.globalAlpha = 1;
  }

  function drawChargeBar() {
    if (stage !== 'charge') return;
    const w = 240, x = W / 2 - w / 2, y = H - 44;
    rect(x - 2, y - 2, w + 4, 10, '#05070b');
    rect(x, y, w, 6, '#1a2018');
    rect(x, y, w * clamp(charge / CHARGE_TIME, 0, 1), 6, '#9be37a');
    text('MAKANKOSAPPO CHARGING', W / 2, y - 12, 6, '#c8ff8a', 'center');
  }

  function speakerColor(who) {
    if (who === 'GOKU') return '#ffb86a';
    if (who === 'PICCOLO') return '#9be37a';
    if (who === 'FRIEZA') return '#c9a6ff';
    if (who === 'RADITZ') return '#ff8a9a';
    if (who === 'KNIGHT') return '#ffd76a';
    return '#c8b8a8';
  }

  function drawPanel() {
    const PW = 528, PH = 152, PX = Math.round((W - PW) / 2), PY = 56;
    const accent = panel.accent || '#ff9a3d';
    rect(0, 0, W, H, 'rgba(10,5,3,0.66)');
    rect(PX, PY, PW, PH, 'rgba(18,11,9,0.97)');
    rect(PX, PY, PW, 1, accent);
    rect(PX, PY + PH - 1, PW, 1, '#6a4a32');
    rect(PX, PY, 1, PH, '#8a5a32');
    rect(PX + PW - 1, PY, 1, PH, '#6a4a32');
    text(panel.title, PX + 16, PY + 11, 9, accent);
    text(panel.label || 'EPISODE 1', PX + PW - 16, PY + 14, 5, '#7a5a42', 'right');
    const pg = panel.pages[panel.page] || { who: '', text: '' };
    const lines = wrap(pg.text, PW - 40, 8);
    const top = PY + 34;
    if (pg.who) text(pg.who + ':', PX + 18, top, 7, speakerColor(pg.who));
    for (let i = 0; i < lines.length && i < 6; i++) {
      text(lines[i], PX + 18, top + (pg.who ? 14 : 0) + i * 14, 8,
        pg.who ? '#f6ecdc' : '#c8b8a8');
    }
    text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 22, 7, '#7a5a42', 'right');
    text('E / TAP  ·  NEXT     ESC  ·  SKIP', PX + 16, PY + PH - 22, 6, '#8a6a4a');
  }

  function drawLore() {
    if (!loreOpen) return;
    rect(0, 0, W, H, 'rgba(4,5,9,0.86)');
    const PW = 470, PH = 250, PX = Math.round((W - PW) / 2), PY = 56;
    rect(PX, PY, PW, PH, 'rgba(14,10,8,0.97)');
    rect(PX, PY, PW, 1, '#ff9a3d');
    rect(PX, PY + PH - 1, PW, 1, '#4a3a2a');
    rect(PX, PY, 2, PH, '#ff9a3d');
    text('DRAGON BALL', PX + 20, PY + 14, 12, '#ffb86a');
    text('SPECIAL  ·  UNIQUE  ·  STORY ITEM', PX + PW - 20, PY + 18, 6, '#8a7a62', 'right');
    // the orb itself
    const ox = PX + 42, oy = PY + 62;
    ctx.globalAlpha = 0.35;
    rect(ox - 18, oy - 18, 36, 36, '#ff9a3d');
    ctx.globalAlpha = 1;
    rect(ox - 13, oy - 13, 26, 26, '#ff9a3d');
    rect(ox - 11, oy - 11, 22, 22, '#ffb84a');
    rect(ox - 9, oy - 9, 6, 6, '#ffe9a8');
    rect(ox - 2, oy - 5, 3, 3, '#c83a1a');
    rect(ox + 4, oy - 2, 3, 3, '#c83a1a');
    rect(ox - 6, oy + 3, 3, 3, '#c83a1a');
    rect(ox + 1, oy + 6, 3, 3, '#c83a1a');
    const tx = PX + 82;
    let yy = PY + 44;
    for (const line of LORE) {
      if (!line) { yy += 6; continue; }
      const ls = wrap(line, PW - 108, 7);
      for (const l of ls) { text(l, tx, yy, 7, '#d8c8b0'); yy += 12; }
    }
    text('E / TAP / ESC  ·  CLOSE', PX + 20, PY + PH - 22, 6, '#8a6a4a');
  }

  // ================================================================ EPISODE 2
  // The orb has a voice. It is loud enough for a tyrant to hear.

  function part3Eligible() {
    return !!(flags.part_2_defeat && flags.ball_stolen && flags.part_3_pending &&
      !flags.part_3_completed && !flags.part_3_failed && !flags.saga_finished &&
      runsNow() > (flags.part_2_run || 0));
  }

  function kamehameha() {
    for (const s of SPELLS) if (s && s.id === 'kamehameha') return s;
    return null;
  }

  function addKamehameha() {
    if (!flags.kamehameha) return false;
    if (kamehameha()) return false;
    SPELLS.push({ id: 'kamehameha', name: 'Kamehameha', cost: 30, dmg: 44, color: '#8fd4ff' });
    return true;
  }

  addKamehameha();      // a save that already earned it gets it back

  function galickGun() {
    for (const s of SPELLS) if (s && s.id === 'galick_gun') return s;
    return null;
  }

  function addGalickGun() {
    if (!flags.galick_gun) return false;
    if (galickGun()) return false;
    SPELLS.push({ id: 'galick_gun', name: 'Galick Gun', cost: 28, dmg: 40, color: '#b06bff' });
    return true;
  }

  addGalickGun();       // a save that already earned it gets it back

  const FZ_TITLE = [
    { w: '', t: 'The orb in your pack turns warm. Then hot. Then it hums, low and steady, like a struck bell.' },
    { w: '', t: 'The sky turns the colour of a bruise. Something comes down through it, slow and certain, and the ground remembers how to shake.' },
    { w: 'FRIEZA', t: 'Oh, my. Stone, fog, and a very rude little sun. What a quaint place to hide a treasure.' },
    { w: 'FRIEZA', t: 'And there it is. The Dragon Ball. Wrapped in a knight. How thoughtful of you to carry it for me.' },
    { w: 'KNIGHT', t: 'You came a long way for a rock.' },
    { w: 'FRIEZA', t: 'I came a long way for the universe, little knight. The rock is only where I start.' },
    { w: '', t: 'A streak of orange light cuts the fog. A man lands between you and the tyrant, and grins like he has all the time in the world.' },
    { w: 'GOKU', t: "Hey! You're the one from the crater! You're still in one piece!" },
    { w: 'KNIGHT', t: "Huh. Death can't hold you either, I see..." },
    { w: 'GOKU', t: 'Huh? ... Oh! Yeah. That. I got better. Long story.' },
    { w: 'FRIEZA', t: 'How touching. Two little insects, sharing a joke. I am Frieza. Give me the ball, and I may only break half of this world.' },
    { w: 'GOKU', t: "Take the left. I'll keep him busy. Whatever happens, don't let him touch that ball." }
  ];

  const FZ_FORM = [
    { w: 'FRIEZA', t: 'You are beginning to annoy me. I have been polite. I will not be polite again.' },
    { w: '', t: 'The air goes white. When it clears he is taller, and the smile is gone.' },
    { w: 'GOKU', t: "That's a new look. Hit him harder!" }
  ];

  const FZ_WIN = [
    { w: 'FRIEZA', t: 'Impossible. A knight. A monkey. And a ball of glass...' },
    { w: '', t: 'Frieza falls. The cold leaves the air. The orb in your pack is warm again.' },
    { w: 'GOKU', t: 'You did it! That was amazing! Where did you learn to hit like that?' },
    { w: 'KNIGHT', t: 'Practice. A lot of practice.' },
    { w: 'GOKU', t: "Stick around. There's always someone worse than this one." },
    { w: 'KNIGHT', t: "Then I'll need a bigger sword." },
    { w: '', t: 'Goku shows you how the beam is made: hands at the side, the words said like a promise. You copy him. The air answers.' },
    { w: '', t: 'Somewhere far away, a bell rings once. The saga is not finished.' },
    { w: '', t: 'EPISODE 2 COMPLETE' },
    { w: '', t: 'TO BE CONTINUED...' }
  ];

  const FZ_LOSS = [
    { w: 'FRIEZA', t: 'There. That was almost worth the trip.' },
    { w: '', t: 'A pale hand closes around the orb. The cold goes through your armour and into your bones.' },
    { w: 'GOKU', t: 'No! Get up! Hey! Get up!' },
    { w: 'FRIEZA', t: 'Tell your little friend to keep breathing. I want him to remember this.' },
    { w: '', t: 'He rises into the dark with the Dragon Ball, and the sky closes behind him.' },
    { w: 'FRIEZA', t: 'When next we meet, I will not be so gentle.' },
    { w: '', t: 'EPISODE 2 \u2014 DEFEAT' },
    { w: '', t: 'TO BE CONTINUED...' }
  ];

  function bits(g, x, y, n, color, speed) {
    for (let k = 0; k < n; k++) {
      g.particles.push({
        x: x, y: y, vx: rand(-speed, speed), vy: rand(-speed, speed * 0.5),
        life: 0.4 + Math.random() * 0.4, max: 0.8, color: color,
        size: Math.random() < 0.4 ? 3 : 2, grav: 60
      });
    }
  }

  // ---- the plan: guaranteed, but only after Part 1 and never in that run
  function armFrieza(g) {
    const run = g && g.run;
    if (!run || run.frieza !== undefined) return false;
    if (!(flags.ball_owned && flags.part_2_pending && !flags.part_2_completed)) return false;
    if (!part2Eligible()) return false;
    run.frieza = 'waiting';
    run.friezaSeen = false;
    const levels = Math.max(2, (typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13) - 1);
    run.friezaLevel = 1 + Math.floor(Math.random() * levels);
    return true;
  }

  function placeFrieza(g, force) {
    if (!g || !g.level) return null;
    if (g.level.friezaSite && !g.level.friezaSite.taken) return g.level.friezaSite;
    if (!force && g.run.friezaLevel !== g.levelIndex) return null;
    if (force) {
      g.run.frieza = 'waiting';
      g.run.friezaLevel = g.levelIndex;
      g.run.friezaSeen = false;
    }
    const spot = riftSpot(g);
    g.level.friezaSite = { x: spot.x + 40, y: spot.y, taken: false, t: 0 };
    return g.level.friezaSite;
  }

  function checkFriezaSite(g) {
    const s = g && g.level && g.level.friezaSite;
    if (!s || s.taken) return false;
    const p = g.player;
    if (!p || p.dead) return false;
    const d = Math.abs((p.x + p.w / 2) - s.x);
    if (!g.run.friezaSeen && d < 330) {
      g.run.friezaSeen = true;
      banner('THE AIR TURNS COLD', 'SOMETHING HEARD THE ORB  \u00b7  IT IS COMING DOWN', '#c9a6ff');
      say('level');
    }
    if (d < 46 && typeof K !== 'undefined' && K.interact && K.interact()) {
      if (g.boss && !g.boss.dead) {
        banner('NOT NOW', 'SOMETHING IN ARMOUR IS STILL TRYING TO KILL YOU', '#8b93a6');
        say('miss');
        return false;
      }
      if (!enterFrieza(g)) return false;
      s.taken = true;
      g.run.frieza = 'taken';
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the plain
  function friezaLevel(g) {
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      { x: -60, y: GROUND, w: 1300, h: 70, g: true },
      { x: 300, y: 240, w: 100, h: 14, oneway: true },
      { x: 640, y: 226, w: 120, h: 14, oneway: true },
      { x: 940, y: 244, w: 90, h: 14, oneway: true },
      { x: 1240, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let i = 0; i < 8; i++) deco.push({ x: 90 + i * 152, y: GROUND - 18, kind: 'rock' });
    return {
      index: g.levelIndex,
      def: {
        name: "The Tyrant's Landing", sky: ['#2a1a40', '#0b0713'], far: '#241a34', mid: '#2f2342',
        stone: '#3a2f4a', stoneDark: '#1d1826', top: '#6a5580', accent: '#c9a6ff'
      },
      width: 1280, arenaStart: 1280 + 500, arenaW: 0, groundY: GROUND,
      plats: plats, grounds: [{ x: -60, y: GROUND, w: 1300, h: 70, g: true }], deco: deco,
      spawn: { x: 130, y: GROUND - 40 },
      ember: { x: -400, y: GROUND, used: true },
      chests: [], gate: { x: -5000, y: GROUND - 78 }, gateOpen: false, boss: null,
      friezaField: true
    };
  }

  function friezaDef(g) {
    return {
      name: 'Frieza', ai: 'frieza', color: '#c9a6ff',
      hp: Math.round(760 + g.levelIndex * 60),
      dmg: 15 + g.levelIndex * 0.8,
      w: 30, h: 58,
      x: 470, y: GROUND - 58
    };
  }

  function enterFrieza(g) {
    if (inArena || !g || !g.level || !g.player || !g.run) return false;
    if (window.__dragonball && window.__dragonball.disabled) return false;
    back = snapshotSpot(g, g.level.friezaSite || null);
    const lv = friezaLevel(g);
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    const p = g.player;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.4;
    p.safeX = p.x;
    p.safeY = p.y;
    const others = [g.p2, g.p3, g.p4];
    for (let i = 0; i < others.length; i++) {
      const q = others[i];
      if (!q || q.dead) continue;
      q.x = lv.spawn.x + 46 * (i + 1);
      q.y = lv.spawn.y;
      q.vx = 0;
      q.vy = 0;
      q.state = 'idle';
      q.t = 0;
      q.iframes = 1.4;
      q.safeX = q.x;
      q.safeY = q.y;
    }
    g.cam.x = 0;
    g.shake = 10;
    g.mode = 'play';
    inArena = true;
    world = 'frieza';
    stage = 'fzintro';
    panel = null;
    lock = 0;
    clock = 0;
    charge = 0;
    beamT = 0;
    camFix = null;
    cast = { goku: { x: 380, y: GROUND - 34, w: 18, h: 34, face: 1, t: 0, cool: 2, hop: 0, dead: false, hold: false }, piccolo: null, beam: 0 };
    g.run.frieza = 'taken';
    g.run.friezaSeen = true;
    say('boss');
    openPanel(g, 'THE TYRANT ARRIVES', FZ_TITLE, 'fzintro', '#c9a6ff', 'EPISODE 2');
    return true;
  }

  function snapshotSpot(g, site) {
    const p = g.player;
    return {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      safeX: p.safeX, safeY: p.safeY, hp: p.hp, mp: p.mp, stam: p.stam,
      flasks: g.run.flasks, rift: site || null,
      party: [g.p2, g.p3, g.p4].map(function (q) {
        return q ? { x: q.x, y: q.y, hp: q.hp, mp: q.mp, stam: q.stam } : null;
      })
    };
  }

  function startFriezaFight(g) {
    g.boss = createBoss(friezaDef(g), g.levelIndex);
    g.boss.frieza = true;
    g.boss.hp = g.boss.maxHp;
    g.boss.state = 'intro';
    g.boss.t = 0;
    g.boss.cool = 0.9;
    g.bossIntro = 0;
    g.fogActive = false;
    stage = 'ffight';
    banner('FRIEZA', 'THE TYRANT  \u00b7  DO NOT LET HIM TAKE THE BALL', '#c9a6ff');
    say('boss');
  }

  function frameFrieza(g, dt) {
    const b = g.boss;
    if (stage === 'ffight') {
      if (b && !b.dead) {
        if (b.hp <= b.maxHp * 0.55 + 0.5) {
          b.hp = b.maxHp * 0.55;
          b.state = 'stagger';
          b.t = 0;
          b.vx = 0;
          stage = 'fzform';
          g.projectiles = [];
          banner('SECOND FORM', 'HE IS NOT FINISHED  \u00b7  KEEP MOVING', '#c9a6ff');
          openPanel(g, 'A CHANGE OF MANNER', FZ_FORM, 'fzform', '#c9a6ff', 'EPISODE 2');
          return;
        }
        gokuAlly(g, dt);
      }
    } else if (stage === 'ffight2') {
      if (b && !b.dead) {
        if (!b.enraged && b.hp <= b.maxHp * 0.25) {
          b.enraged = true;
          b.dmg *= 1.08;
          banner('FRIEZA', 'HE HAS STOPPED PLAYING', '#ff7a9a');
          say('boss');
        }
        gokuAlly(g, dt);
      }
    }
  }

  // ================================================================ EPISODE 3
  // The last chase. The orb is gone. The cold is not.

  const F3_TITLE = [
    { w: '', t: 'Your pack is light. The orb that hummed against the leather is gone, and the place where it sat is cold.' },
    { w: '', t: 'At the end of the passage the air turns violet. Not a tear this time. A trail.' },
    { w: 'GOKU', t: "I felt him from a long way off. He still has it. He's not even hiding it." },
    { w: 'KNIGHT', t: 'I lost it. He took it out of my hands, and I could not stop him.' },
    { w: 'GOKU', t: "I know. I was there. That's why I came back. This time we finish it." },
    { w: 'KNIGHT', t: 'He put me on the ground once. He will not do it twice.' },
    { w: 'FRIEZA', t: 'Oh, but I will, little knight. I remember you. I remember the small sound you made when you fell.' },
    { w: 'KNIGHT', t: 'Then you remember I got back up.' },
    { w: 'FRIEZA', t: 'This time I keep the ball, your world, and your friend. In that order.' },
    { w: 'GOKU', t: "Left side. Keep him off me and don't let him run. Whatever he says, don't listen." },
    { w: '', t: 'The violet trail pulls you through. The last chase begins.' }
  ];

  const F3_FORM = [
    { w: 'FRIEZA', t: 'Enough. I have been generous with you. I am finished being generous.' },
    { w: '', t: 'The air folds inward. When it opens he is taller, leaner, and there is no smile left at all.' },
    { w: 'GOKU', t: "That's his real shape. Hit him now, before he gets used to it!" },
    { w: 'KNIGHT', t: 'Then I will hit him until he forgets it.' }
  ];

  const F3_WIN = [
    { w: 'FRIEZA', t: 'No. Not to a knight. Not twice.' },
    { w: '', t: 'He falls out of the air. The orb rolls across the stone and stops against your boot. It is warm. It still has four stars.' },
    { w: 'GOKU', t: 'You did it. You actually did it!' },
    { w: 'KNIGHT', t: 'We did it. I could not have held him alone.' },
    { w: 'GOKU', t: "Maybe. But you're the one who finished it. He'll remember that." },
    { w: '', t: 'Goku shows you the violet light: fist at the side, the words said like a promise. You copy him. The air answers.' },
    { w: 'KNIGHT', t: 'Galick Gun.' },
    { w: 'GOKU', t: "That's the one. Use it well." },
    { w: '', t: 'The violet seam opens behind you. The plain, the tyrant and the cold are gone. The saga is closed.' },
    { w: '', t: 'Episode 3 Complete' },
    { w: '', t: 'The Dragon Ball Saga \u2014 Complete' },
    { w: '', t: 'To be continued...' }
  ];

  const F3_LOSS = [
    { w: 'FRIEZA', t: 'There. Twice. I almost feel sorry for you.' },
    { w: '', t: 'The orb lifts out of the dust into his hand. The cold goes through your armour and stays there.' },
    { w: 'GOKU', t: 'Get up. Come on, get up!' },
    { w: 'FRIEZA', t: 'He cannot hear you. He is busy learning what he is.' },
    { w: 'KNIGHT', t: 'I will find you.' },
    { w: 'FRIEZA', t: 'No. You will not.' },
    { w: '', t: 'He rises into the split sky with the Dragon Ball, and the sky closes behind him like a door.' },
    { w: '', t: 'Episode 3 \u2014 Defeat' },
    { w: '', t: 'The Saga Ends Here.' }
  ];

  // ---- the plan: only after a Part 2 defeat, guaranteed, never that run
  function armFrieza3(g) {
    const run = g && g.run;
    if (!run || run.frieza3 !== undefined) return false;
    if (!part3Eligible()) return false;
    run.frieza3 = 'waiting';
    run.frieza3Seen = false;
    const levels = Math.max(2, (typeof LEVEL_TOTAL === 'number' ? LEVEL_TOTAL : 13) - 1);
    run.frieza3Level = 1 + Math.floor(Math.random() * levels);
    return true;
  }

  function placeFrieza3(g, force) {
    if (!g || !g.level) return null;
    if (g.level.frieza3Site && !g.level.frieza3Site.taken) return g.level.frieza3Site;
    if (!force && g.run.frieza3Level !== g.levelIndex) return null;
    if (force) {
      g.run.frieza3 = 'waiting';
      g.run.frieza3Level = g.levelIndex;
      g.run.frieza3Seen = false;
    }
    const spot = riftSpot(g);
    g.level.frieza3Site = { x: Math.max(80, spot.x - 44), y: spot.y, taken: false, t: 0 };
    return g.level.frieza3Site;
  }

  function checkFrieza3Site(g) {
    const s = g && g.level && g.level.frieza3Site;
    if (!s || s.taken) return false;
    const p = g.player;
    if (!p || p.dead) return false;
    const d = Math.abs((p.x + p.w / 2) - s.x);
    if (!g.run.frieza3Seen && d < 330) {
      g.run.frieza3Seen = true;
      banner('THE COLD RETURNS', 'HE STILL HAS IT  \u00b7  FOLLOW THE TRAIL', '#b06bff');
      say('level');
    }
    if (d < 46 && typeof K !== 'undefined' && K.interact && K.interact()) {
      if (g.boss && !g.boss.dead) {
        banner('NOT NOW', 'SOMETHING IS STILL TRYING TO KILL YOU', '#8b93a6');
        say('miss');
        return false;
      }
      if (!enterFrieza3(g)) return false;
      s.taken = true;
      g.run.frieza3 = 'taken';
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the plain
  function lastStandLevel(g) {
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      { x: -60, y: GROUND, w: 1420, h: 70, g: true },
      { x: 260, y: 244, w: 110, h: 14, oneway: true },
      { x: 600, y: 220, w: 120, h: 14, oneway: true },
      { x: 940, y: 238, w: 100, h: 14, oneway: true },
      { x: 1200, y: 208, w: 90, h: 14, oneway: true },
      { x: 1360, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let i = 0; i < 9; i++) deco.push({ x: 80 + i * 148, y: GROUND - 16, kind: 'rock' });
    return {
      index: g.levelIndex,
      def: {
        name: 'The Last Stand', sky: ['#2b0f34', '#07040c'], far: '#1e1026', mid: '#2a1436',
        stone: '#3a2846', stoneDark: '#1a1022', top: '#7a5a92', accent: '#b06bff'
      },
      width: 1380, arenaStart: 1880, arenaW: 0, groundY: GROUND,
      plats: plats, grounds: [{ x: -60, y: GROUND, w: 1420, h: 70, g: true }], deco: deco,
      spawn: { x: 130, y: GROUND - 40 },
      ember: { x: -400, y: GROUND, used: true },
      chests: [], gate: { x: -5000, y: GROUND - 78 }, gateOpen: false, boss: null,
      lastStandField: true
    };
  }

  function frieza3Def(g) {
    return {
      name: 'Frieza', ai: 'frieza3', color: '#b06bff',
      hp: Math.round(900 + g.levelIndex * 56),
      dmg: 17 + g.levelIndex * 0.9,
      w: 32, h: 60,
      x: 500, y: GROUND - 60
    };
  }

  function enterFrieza3(g) {
    if (inArena || !g || !g.level || !g.player || !g.run) return false;
    if (window.__dragonball && window.__dragonball.disabled) return false;
    // the site is the real gate: it exists only while Part 3 is armed. The
    // dev menu may open the episode from anywhere, as it may for Part 2.
    back = snapshotSpot(g, g.level.frieza3Site || null);
    const lv = lastStandLevel(g);
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    const p = g.player;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.4;
    p.safeX = p.x;
    p.safeY = p.y;
    const others = [g.p2, g.p3, g.p4];
    for (let i = 0; i < others.length; i++) {
      const q = others[i];
      if (!q || q.dead) continue;
      q.x = lv.spawn.x + 46 * (i + 1);
      q.y = lv.spawn.y;
      q.vx = 0;
      q.vy = 0;
      q.state = 'idle';
      q.t = 0;
      q.iframes = 1.4;
      q.safeX = q.x;
      q.safeY = q.y;
    }
    g.cam.x = 0;
    g.shake = 10;
    g.mode = 'play';
    inArena = true;
    world = 'frieza3';
    stage = 'fz3intro';
    panel = null;
    lock = 0;
    clock = 0;
    charge = 0;
    beamT = 0;
    camFix = null;
    cast = { goku: { x: 400, y: GROUND - 34, w: 18, h: 34, face: 1, t: 0, cool: 2, hop: 0, dead: false, hold: false }, piccolo: null, beam: 0 };
    g.run.frieza3 = 'taken';
    g.run.frieza3Seen = true;
    say('boss');
    openPanel(g, 'THE LAST CHASE', F3_TITLE, 'fz3intro', '#b06bff', 'EPISODE 3');
    return true;
  }

  function startFrieza3Fight(g) {
    g.boss = createBoss(frieza3Def(g), g.levelIndex);
    g.boss.frieza3 = true;
    g.boss.gokuFloor = 0.35;
    g.boss.hp = g.boss.maxHp;
    g.boss.state = 'intro';
    g.boss.t = 0;
    g.boss.cool = 0.7;
    g.bossIntro = 0;
    g.fogActive = false;
    stage = 'f3fight';
    banner('FRIEZA', 'THE LAST CHASE  \u00b7  FINISH IT', '#b06bff');
    say('boss');
  }

  function frameFrieza3(g, dt) {
    const b = g.boss;
    if (stage === 'f3fight') {
      if (b && !b.dead) {
        if (b.hp <= b.maxHp * 0.6 + 0.5) {
          b.hp = b.maxHp * 0.6;
          b.state = 'stagger';
          b.t = 0;
          b.vx = 0;
          stage = 'f3form';
          g.projectiles = [];
          banner('HE STOPS TOYING', 'THIS IS THE SHAPE THAT ENDS WORLDS', '#b06bff');
          openPanel(g, 'A FINAL CHANGE', F3_FORM, 'fz3form', '#b06bff', 'EPISODE 3');
          return;
        }
        gokuAlly(g, dt);
      }
    } else if (stage === 'f3fight2') {
      if (b && !b.dead) {
        if (!b.enraged && b.hp <= b.maxHp * 0.3) {
          b.enraged = true;
          b.phase = 3;
          b.dmg *= 1.1;
          banner('FRIEZA', 'HE IS OUT OF PATIENCE', '#ff7a9a');
          say('boss');
        }
        gokuAlly(g, dt);
      }
    }
  }

  function frieza3AI(g, b, dt) {
    const lv = g.level;
    const p = g.player;
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    b.y = GROUND - b.h + Math.round(Math.sin(b.anim * 2.4) * 2);
    if (!p || p.dead) { b.vx = approach(b.vx, 0, 900 * dt); b.x += b.vx * dt; return; }
    if (b.state === 'intro') {
      if (b.t > 1.4) { setBoss(b, 'idle'); b.cool = 0.55; }
      return;
    }
    if (b.state === 'stagger') { b.vx = 0; return; }
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    b.face = dx < 0 ? -1 : 1;
    const phase = b.phase || 1;
    const fast = phase >= 2 || b.enraged;
    const rage = !!b.enraged;
    if (b.state === 'idle') {
      b.cool -= dt;
      b.vx = adx > 190 ? b.face * (rage ? 132 : fast ? 112 : 84) : 0;
      if (b.cool <= 0) {
        const deck = rage ? ['beam', 'pillars', 'nova', 'disc', 'blink', 'fan', 'orb']
          : fast ? ['beam', 'pillars', 'disc', 'fan', 'blink', 'orb', 'nova']
            : ['beam', 'disc', 'pillars', 'orb'];
        b.next = deck[Math.floor(Math.random() * deck.length)];
        b.dur = rage ? 0.2 : fast ? 0.28 : 0.4;
        b.marks = null;
        setBoss(b, 'tell');
        say('cast');
      }
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t > (b.dur || 0.4)) {
        setBoss(b, 'act');
        b.fired = 0;
        b.did = false;
      }
    } else if (b.state === 'act') {
      if (b.next === 'beam') {
        const marks = [0.06, 0.2, 0.34, 0.5];
        while (b.fired < marks.length && b.t >= marks[b.fired]) {
          const sx = b.x + b.w / 2 + b.face * 10, sy = b.y + 22;
          const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          proj(g, {
            x: sx, y: sy, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, r: 3,
            dmg: b.dmg * 0.5, color: '#e0c8ff', life: 2, solid: true, kind: 'fbeam'
          });
          b.fired++;
          say('swing');
        }
        if (b.t > 0.72) { setBoss(b, 'rec'); b.dur = fast ? 0.24 : 0.42; }
      } else if (b.next === 'disc') {
        if (!b.did) {
          b.did = true;
          b.fired = 0;
          proj(g, {
            x: b.x + b.w / 2, y: GROUND - 26, vx: b.face * 230, vy: 0, r: 12,
            dmg: b.dmg * 1.05, color: '#c9a6ff', life: 4, solid: true, kind: 'fdisc'
          });
          say('cast');
        }
        if (fast && b.fired === 0 && b.t > 0.34) {
          b.fired = 1;
          proj(g, {
            x: b.x + b.w / 2, y: GROUND - 42, vx: b.face * 220, vy: 0, r: 10,
            dmg: b.dmg * 0.85, color: '#d8b0ff', life: 4, solid: true, kind: 'fdisc'
          });
        }
        if (b.t > 0.66) { setBoss(b, 'rec'); b.dur = 0.4; }
      } else if (b.next === 'orb') {
        if (!b.did) {
          b.did = true;
          const sx = b.x + b.w / 2, sy = b.y + 16;
          const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          proj(g, {
            x: sx, y: sy, vx: Math.cos(ang) * 130, vy: Math.sin(ang) * 130, r: 12,
            dmg: b.dmg * 0.9, color: '#d8b0ff', life: 5, solid: true, kind: 'forb'
          });
          say('boss');
        }
        if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.4; }
      } else if (b.next === 'fan') {
        const marks = [0.14, 0.46];
        while (b.fired < marks.length && b.t >= marks[b.fired]) {
          const sx = b.x + b.w / 2 + b.face * 10, sy = b.y + 20;
          const base = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          for (let k = -2; k <= 2; k++) {
            const ang = base + k * 0.13;
            proj(g, {
              x: sx, y: sy, vx: Math.cos(ang) * 410, vy: Math.sin(ang) * 410, r: 3,
              dmg: b.dmg * 0.36, color: '#e0c8ff', life: 2, solid: true, kind: 'fbeam'
            });
          }
          b.fired++;
          say('swing');
        }
        if (b.t > 0.82) { setBoss(b, 'rec'); b.dur = 0.42; }
      } else if (b.next === 'pillars') {
        if (!b.did) {
          b.did = true;
          b.fired = 0;
          const mx = p.x + p.w / 2;
          b.marks = [mx - 88, mx, mx + 88];
          say('cast');
        }
        if (b.fired === 0 && b.t > 0.64) {
          b.fired = 1;
          for (const mx of (b.marks || [])) {
            const col = { x: mx - 18, y: GROUND - 170, w: 36, h: 170 };
            if (overlap(col, p)) damagePlayer(g, b.dmg * 1.15, mx, p);
            bits(g, mx, GROUND - 16, 16, '#e0c8ff', 170);
            bits(g, mx, GROUND - 90, 8, '#b06bff', 110);
          }
          g.shake = Math.max(g.shake, 9);
          say('boss');
        }
        if (b.t > 0.98) { b.marks = null; setBoss(b, 'rec'); b.dur = 0.38; }
      } else if (b.next === 'nova') {
        if (!b.did) { b.did = true; b.fired = 0; say('cast'); }
        if (b.fired === 0 && b.t > 0.72) {
          b.fired = 1;
          const sx = b.x + b.w / 2, sy = b.y + b.h / 2;
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2;
            proj(g, {
              x: sx, y: sy, vx: Math.cos(ang) * 340, vy: Math.sin(ang) * 340, r: 3,
              dmg: b.dmg * 0.42, color: '#e0c8ff', life: 1.9, solid: true, kind: 'fbeam'
            });
          }
          g.shake = Math.max(g.shake, 10);
          bits(g, sx, sy, 20, '#e0c8ff', 180);
          say('boss');
        }
        if (b.t > 1.05) { setBoss(b, 'rec'); b.dur = 0.45; }
      } else {
        if (!b.did) {
          b.did = true;
          bits(g, b.x + b.w / 2, b.y + b.h / 2, 16, '#c9a6ff', 140);
          const nx = clamp(p.x + (p.x < b.x ? 92 : -92), 260, lv.width - 100);
          b.x = nx;
          b.face = (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;
          bits(g, b.x + b.w / 2, b.y + b.h / 2, 16, '#e0c8ff', 140);
          say('roll');
        }
        if (b.t > 0.4) { setBoss(b, 'rec'); b.dur = 0.28; }
      }
    } else {
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.4)) {
        setBoss(b, 'idle');
        b.cool = rage ? rand(0.22, 0.55) : fast ? rand(0.3, 0.7) : rand(0.6, 1.05);
      }
    }
    b.x += b.vx * dt;
    b.x = clamp(b.x, 240, lv.width - 90);
  }

  // ---- the two endings
  function returnBall(g) {
    eachRun(g, function (run) {
      if (!run || !run.inventory) return;
      if (carried(run)) return;
      run.inventory.push(ballItem());
    });
    try { refreshStats(); } catch (e) { /* older build */ }
  }

  function commitWin3(g) {
    flags.saga_started = true;
    flags.part_3_completed = true;
    flags.part_3_failed = false;
    flags.part_3_pending = false;
    flags.part_3_run = runsNow();
    flags.ball_owned = true;
    flags.ball_stolen = false;
    flags.galick_gun = true;
    flags.saga_finished = true;
    writeFlags();
    addGalickGun();
    returnBall(g);
    return true;
  }

  function commitFail3(g) {
    flags.saga_started = true;
    flags.part_3_completed = false;
    flags.part_3_failed = true;
    flags.part_3_pending = false;
    flags.part_3_run = runsNow();
    flags.ball_owned = false;
    flags.ball_stolen = true;
    flags.saga_finished = true;
    writeFlags();
    dropBall(g);
    return true;
  }

  function startVictory3(g) {
    if (!g || stage === 'f3won') return;
    commitWin3(g);
    stage = 'f3won';
    g.projectiles = [];
    g.shake = 14;
    try {
      spark(g, g.boss.x + g.boss.w / 2, g.boss.y + g.boss.h / 2, 48, '#e0c8ff', 230, 1.3);
      spark(g, g.boss.x + g.boss.w / 2, g.boss.y + g.boss.h / 2, 22, '#ffffff', 170, 0.9);
    } catch (e) { /* no world */ }
    say('bossdie');
    openPanel(g, 'EPISODE 3 COMPLETE', F3_WIN, 'fz3won', '#b06bff', 'EPISODE 3');
  }

  function startDefeat3(g) {
    if (!g || stage === 'f3lost' || stage === 'f3won') return;
    commitFail3(g);        // the loss is saved before the scene is seen
    stage = 'f3lost';
    if (g.boss) {
      g.boss.state = 'idle';
      g.boss.vx = 0;
      g.boss.t = 0;
      g.boss.cool = 99;
      g.boss.marks = null;
    }
    g.projectiles = [];
    say('boss');
    openPanel(g, 'EPISODE 3 \u2014 DEFEAT', F3_LOSS, 'fz3lost', '#8f7ab8', 'EPISODE 3');
  }

  // ---- the art of episode 3
  function drawFrieza3(b) {
    const x = Math.round(b.x), y = Math.round(b.y), w = b.w, h = b.h;
    const flash = b.hurt > 0.01;
    const bob = Math.round(Math.sin(b.anim * 2.6) * 2);
    const plate = flash ? '#ffffff' : (b.final3 ? '#6a3aa8' : '#8d5cc4');
    if (b.dead) {
      rect(x - 12, GROUND - 9, w + 24, 8, '#241a30');
      rect(x + 2, GROUND - 15, w - 4, 7, flash ? '#ffffff' : '#d8d0e4');
      rect(x - 18, GROUND - 12, 16, 6, '#8d5cc4');
      // the orb, back in the dust
      rect(x + w + 8, GROUND - 14, 12, 12, '#ff9a3d');
      rect(x + w + 10, GROUND - 12, 8, 8, '#ffb84a');
      rect(x + w + 12, GROUND - 10, 2, 2, '#c83a1a');
      return;
    }
    const skin = flash ? '#ffffff' : (b.final3 ? '#f6f0ff' : '#efe6f6');
    const aura = b.enraged ? 0.16 : 0.09;
    ctx.globalAlpha = aura + 0.05 * Math.sin(clock * 8);
    rect(x - 16, y - 14, w + 32, h + 20, '#b06bff');
    ctx.globalAlpha = 1;
    // tail
    rect(x + w - 4, y + h - 22, 18, 4, skin);
    rect(x + w + 12, y + h - 32, 4, 14, skin);
    rect(x + w + 8, y + h - 34, 10, 4, skin);
    // legs and boots
    rect(x + 7, y + h - 18, 6, 18, skin);
    rect(x + w - 13, y + h - 18, 6, 18, skin);
    rect(x + 5, y + h - 6, 11, 6, plate);
    rect(x + w - 16, y + h - 6, 11, 6, plate);
    // torso and chest plate
    rect(x + 6, y + 18 + bob, w - 12, h - 36, skin);
    rect(x + 6, y + 28 + bob, w - 12, 7, plate);
    rect(x + w / 2 - 4, y + 22 + bob, 8, 5, b.final3 ? '#c9a6ff' : '#b58ad8');
    // arms
    rect(x, y + 22 + bob, 7, 17, skin);
    rect(x + w - 7, y + 22 + bob, 7, 17, skin);
    // head, crown and eyes
    rect(x + w / 2 - 7, y + 5 + bob, 14, 13, skin);
    rect(x + w / 2 - 6, y + bob, 12, 6, plate);
    if (b.final3) { rect(x + w / 2 - 9, y - 2 + bob, 4, 4, plate); rect(x + w / 2 + 5, y - 2 + bob, 4, 4, plate); }
    rect(x + w / 2 - 4, y + 9 + bob, 3, 2, '#c81a2a');
    rect(x + w / 2 + 2, y + 9 + bob, 3, 2, '#c81a2a');
    rect(x + w / 2 - 3, y + 13 + bob, 6, 1, '#6a4a72');
    if (b.state === 'tell') {
      const gx = x + (b.face > 0 ? w + 2 : -6), gy = y + 26 + bob;
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(b.t * 24);
      rect(gx - 3, gy - 3, 11, 11, '#e8c8ff');
      rect(gx - 1, gy - 1, 7, 7, '#ffffff');
      ctx.globalAlpha = 1;
      text('INCOMING', x + w / 2, y - 18, 6, '#d8b8ff', 'center');
    }
    if (b.state === 'act' && b.next === 'pillars' && !b.fired) {
      const k = clamp(b.t / 0.64, 0, 1);
      for (const mx of (b.marks || [])) {
        ctx.globalAlpha = 0.14 + 0.22 * k;
        rect(mx - 18, GROUND - 170, 36, 170, '#c9a6ff');
        ctx.globalAlpha = 0.5 + 0.4 * k;
        rect(mx - 18, GROUND - 4, 36, 4, '#e0c8ff');
        ctx.globalAlpha = 1;
      }
      text('PILLARS', b.x + b.w / 2, y - 18, 6, '#e0c8ff', 'center');
    }
    if (b.state === 'act' && b.next === 'nova' && !b.fired) {
      const k = clamp(b.t / 0.72, 0, 1);
      ctx.globalAlpha = 0.18 + 0.22 * k;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, 20 + k * 54, 0, Math.PI * 2);
      ctx.strokeStyle = '#e0c8ff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
      text('NOVA', x + w / 2, y - 18, 6, '#e0c8ff', 'center');
    }
  }

  function drawLastBack(g) {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#2b0f34');
    sky.addColorStop(0.5, '#170a20');
    sky.addColorStop(1, '#2a1533');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, GROUND + 40);
    // the seam the chase came through, still open and orange
    ctx.globalAlpha = 0.22 + 0.06 * Math.sin(clock * 2);
    rect(760, 34, 4, 128, '#ff9a3d');
    rect(748, 40, 28, 116, '#ff7a2b');
    ctx.globalAlpha = 1;
    // two dead moons
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#4a3566';
    ctx.beginPath(); ctx.arc(WIDTH * 0.26 - g.cam.x * 0.02, 78, 34, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(WIDTH * 0.26 - g.cam.x * 0.02, 78, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2a52';
    ctx.beginPath(); ctx.arc(WIDTH * 0.62 - g.cam.x * 0.02, 108, 18, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // broken teeth of rock and far fires
    for (let i = 0; i < 10; i++) {
      const x = 30 + i * 148 - (g.cam.x * 0.05) % 148;
      const hh = 70 + (i % 4) * 30;
      rect(x, GROUND - hh, 100, hh, '#1b1024');
      rect(x + 100, GROUND - hh * 0.6, 16, hh * 0.6, '#150c1d');
    }
    for (let i = 0; i < 6; i++) {
      const x = 130 + i * 230, hh = 140 + (i % 3) * 46;
      rect(x, GROUND - hh, 40, hh, '#140b1c');
      rect(x - 3, GROUND - hh, 6, 5, '#2f2244');
    }
    // cold motes
    for (let i = 0; i < 16; i++) {
      const x = ((i * 151 + Math.floor(clock * 16)) % (WIDTH + 60)) - 30;
      const y = 80 + ((i * 61) % 200);
      ctx.globalAlpha = 0.10 + 0.08 * Math.sin(clock * 2 + i);
      rect(x, y, 2, 2, '#c9a6ff');
      ctx.globalAlpha = 1;
    }
    rect(-60, GROUND, 1420, 70, '#251a33');
    rect(-60, GROUND, 1420, 4, '#7a5a92');
    // his pod, cracked, and the scar of the last arrival
    rect(1180, GROUND - 48, 56, 48, '#160f20');
    rect(1186, GROUND - 44, 44, 32, '#241a30');
    rect(1192, GROUND - 40, 30, 12, '#4a3a66');
    rect(1196, GROUND - 28, 6, 16, '#0d0812');
    rect(360, GROUND - 6, 260, 6, '#0d0812');
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = 0.08 + 0.04 * Math.sin(clock * 2 + i);
      rect(382 + i * 34, GROUND - 34 - (i % 3) * 20, 26, 34 + (i % 3) * 20, '#b06bff');
      ctx.globalAlpha = 1;
    }
  }

  function drawSite3(g, s) {
    s.t = (s.t || 0) + 1 / 60;
    const base = s.y;
    const pulse = 0.5 + 0.5 * Math.sin(s.t * 2.8);
    ctx.globalAlpha = 0.16 + pulse * 0.16;
    rect(s.x - 18, base - 250, 36, 250, '#8d5cc4');
    ctx.globalAlpha = 1;
    rect(s.x - 3, base - 240, 6, 240, '#e0c8ff');
    // a thin red core: the orb is not here, only its echo
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(s.t * 2.2);
    rect(s.x - 1, base - 236, 2, 220, '#ff7a9a');
    ctx.globalAlpha = 1;
    for (let k = 0; k < 9; k++) {
      const u = k / 9;
      rect(s.x - 2 + Math.sin(s.t * 3 + k) * 7, base - u * 240, 4, 4, k % 2 ? '#ffffff' : '#d8b0ff');
    }
    ctx.globalAlpha = 0.5;
    rect(s.x - 28, base - 3, 56, 3, '#e0c8ff');
    ctx.globalAlpha = 1;
    rect(s.x - 9, base - 16, 18, 16, '#2f2342');
    rect(s.x - 6, base - 22, 12, 7, '#8d5cc4');
    if (Math.abs((g.player.x + g.player.w / 2) - s.x) < 60) {
      text(TOUCH_UI ? 'FOLLOW THE COLD' : 'E  \u00b7  FOLLOW THE COLD', s.x, base - 74, 7, '#ffffff', 'center');
    }
  }

  // Goku can hurt him, but he can never finish him: that is the knight's work
  function allyHit(g, dmg) {
    const b = g.boss;
    if (!b || b.dead || (!b.frieza && !b.frieza3)) return false;
    const floorHp = b.maxHp * (b.gokuFloor || 0.4);
    if (b.hp <= floorHp) { b.hurt = 0.1; return false; }
    if (b.hp - dmg < floorHp) dmg = Math.max(0, b.hp - floorHp);
    if (dmg <= 0) return false;
    baseDamageBoss(g, b, dmg, b.x + b.w / 2, false);
    if (b.hp < floorHp) b.hp = floorHp;
    return true;
  }

  function gokuAlly(g, dt) {
    const a = cast && cast.goku;
    const b = g.boss;
    if (!a || a.dead || !b || b.dead) return;
    a.t += dt;
    const side = (g.player.x < b.x) ? 1 : -1;
    const want = b.x + side * 86;
    a.x = lerp(a.x, clamp(want, 250, g.level.width - 90), 1 - Math.pow(0.02, dt));
    a.face = (b.x > a.x) ? 1 : -1;
    a.y = GROUND - a.h;
    a.hop = Math.max(0, a.hop - dt);
    if (a.hop <= 0 && Math.random() < dt * 1.4) a.hop = 0.28;
    if (b.state === 'stagger' || b.state === 'intro') return;
    a.cool -= dt;
    if (a.cool <= 0) {
      a.cool = 1.5 + Math.random() * 0.9;
      const sx = a.x + 10 * a.face, sy = a.y + 14;
      const tx = b.x + b.w / 2, ty = b.y + b.h / 2;
      for (let k = 0; k < 8; k++) {
        const u = k / 8;
        g.particles.push({
          x: lerp(sx, tx, u), y: lerp(sy, ty, u) + rand(-3, 3),
          vx: rand(-18, 18), vy: rand(-30, 8), life: 0.22, max: 0.22,
          color: '#8fd4ff', size: 2, grav: 0
        });
      }
      allyHit(g, 5 + g.levelIndex * 0.35);
      try { floatText(g, b.x + b.w / 2, b.y - 10, 'HAA!', '#8fd4ff', 7); } catch (e) { /* no text */ }
      say('swing');
    }
  }

  function friezaAI(g, b, dt) {
    const lv = g.level;
    const p = g.player;
    b.t += dt;
    b.anim += dt;
    if (b.hurt > 0) b.hurt -= dt;
    if (b.iframes > 0) b.iframes -= dt;
    b.y = GROUND - b.h + Math.round(Math.sin(b.anim * 2.2) * 2);
    if (!p || p.dead) { b.vx = approach(b.vx, 0, 900 * dt); b.x += b.vx * dt; return; }
    if (b.state === 'intro') {
      if (b.t > 1.5) { setBoss(b, 'idle'); b.cool = 0.7; }
      return;
    }
    if (b.state === 'stagger') { b.vx = 0; return; }
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    b.face = dx < 0 ? -1 : 1;
    const fast = b.phase >= 2 || b.enraged;
    if (b.state === 'idle') {
      b.cool -= dt;
      b.vx = adx > 210 ? b.face * (fast ? 108 : 76) : 0;
      if (b.cool <= 0) {
        const deck = fast ? ['beam', 'disc', 'orb', 'fan', 'blink'] : ['beam', 'disc', 'orb'];
        b.next = deck[Math.floor(Math.random() * deck.length)];
        b.dur = fast ? 0.3 : 0.46;
        setBoss(b, 'tell');
        say('cast');
      }
    } else if (b.state === 'tell') {
      b.vx = 0;
      if (b.t > (b.dur || 0.45)) {
        setBoss(b, 'act');
        b.fired = 0;
        b.did = false;
      }
    } else if (b.state === 'act') {
      if (b.next === 'beam') {
        const marks = [0.08, 0.26, 0.44];
        while (b.fired < marks.length && b.t >= marks[b.fired]) {
          const sx = b.x + b.w / 2 + b.face * 10, sy = b.y + 22;
          const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          proj(g, {
            x: sx, y: sy, vx: Math.cos(ang) * 460, vy: Math.sin(ang) * 460, r: 3,
            dmg: b.dmg * 0.55, color: '#e0c8ff', life: 2, solid: true, kind: 'fbeam'
          });
          b.fired++;
          say('swing');
        }
        if (b.t > 0.72) { setBoss(b, 'rec'); b.dur = fast ? 0.28 : 0.5; }
      } else if (b.next === 'disc') {
        if (!b.did) {
          b.did = true;
          proj(g, {
            x: b.x + b.w / 2, y: GROUND - 26, vx: b.face * 210, vy: 0, r: 12,
            dmg: b.dmg * 1.1, color: '#c9a6ff', life: 4, solid: true, kind: 'fdisc'
          });
          say('cast');
        }
        if (b.t > 0.6) { setBoss(b, 'rec'); b.dur = 0.5; }
      } else if (b.next === 'orb') {
        if (!b.did) {
          b.did = true;
          const sx = b.x + b.w / 2, sy = b.y + 16;
          const ang = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          proj(g, {
            x: sx, y: sy, vx: Math.cos(ang) * 120, vy: Math.sin(ang) * 120, r: 11,
            dmg: b.dmg * 0.9, color: '#d8b0ff', life: 5, solid: true, kind: 'forb'
          });
          say('boss');
        }
        if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.45; }
      } else if (b.next === 'fan') {
        const marks = [0.18, 0.5];
        while (b.fired < marks.length && b.t >= marks[b.fired]) {
          const sx = b.x + b.w / 2 + b.face * 10, sy = b.y + 20;
          const base = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
          for (let k = -2; k <= 2; k++) {
            const ang = base + k * 0.14;
            proj(g, {
              x: sx, y: sy, vx: Math.cos(ang) * 380, vy: Math.sin(ang) * 380, r: 3,
              dmg: b.dmg * 0.42, color: '#e0c8ff', life: 2, solid: true, kind: 'fbeam'
            });
          }
          b.fired++;
          say('swing');
        }
        if (b.t > 0.85) { setBoss(b, 'rec'); b.dur = 0.5; }
      } else {
        if (!b.did) {
          b.did = true;
          bits(g, b.x + b.w / 2, b.y + b.h / 2, 16, '#c9a6ff', 130);
          const nx = clamp(p.x + (p.x < b.x ? 88 : -88), 250, lv.width - 100);
          b.x = nx;
          b.face = (p.x + p.w / 2) < (b.x + b.w / 2) ? -1 : 1;
          bits(g, b.x + b.w / 2, b.y + b.h / 2, 16, '#e0c8ff', 130);
          say('roll');
        }
        if (b.t > 0.42) { setBoss(b, 'rec'); b.dur = 0.3; }
      }
    } else {
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.45)) {
        setBoss(b, 'idle');
        b.cool = fast ? rand(0.3, 0.7) : rand(0.65, 1.15);
      }
    }
    b.x += b.vx * dt;
    b.x = clamp(b.x, 240, lv.width - 90);
  }

  // ---- the two endings
  function eachRun(g, fn) {
    try { if (g.run) fn(g.run); } catch (e) { /* no run */ }
    try {
      if (window.__party && window.__party.runOf) {
        const list = [g.p2, g.p3, g.p4];
        for (const q of list) if (q) fn(window.__party.runOf(g, q));
      }
    } catch (e) { /* no party */ }
  }

  function dropBall(g) {
    eachRun(g, function (run) {
      if (!run || !run.inventory) return;
      run.inventory = run.inventory.filter(function (it) { return !(it && it.base === 'dragonball'); });
    });
    try { refreshStats(); } catch (e) { /* older build */ }
  }

  function commitWin(g) {
    flags.saga_started = true;
    flags.part_2_completed = true;
    flags.part_2_pending = false;
    flags.part_2_victory = true;
    flags.part_2_defeat = false;
    flags.part_2_run = runsNow();
    flags.part_3_pending = false;
    flags.part_3_completed = false;
    flags.part_3_failed = false;
    flags.ball_owned = true;
    flags.ball_stolen = false;
    flags.kamehameha = true;
    flags.saga_finished = true;
    writeFlags();
    addKamehameha();
    if (g && g.run && !carried(g.run)) g.run.inventory.push(ballItem());
    try { refreshStats(); } catch (e) { /* older build */ }
    return true;
  }

  function commitLoss(g) {
    flags.saga_started = true;
    flags.part_2_completed = true;
    flags.part_2_pending = false;
    flags.part_2_victory = false;
    flags.part_2_defeat = true;
    flags.part_2_run = runsNow();
    flags.part_3_pending = true;
    flags.part_3_completed = false;
    flags.part_3_failed = false;
    flags.ball_owned = false;
    flags.ball_stolen = true;
    flags.saga_finished = false;
    writeFlags();
    dropBall(g);
    return true;
  }

  function startVictory(g) {
    if (!g || stage === 'fzwon') return;
    commitWin(g);
    stage = 'fzwon';
    g.projectiles = [];
    g.shake = 14;
    try {
      spark(g, g.boss.x + g.boss.w / 2, g.boss.y + g.boss.h / 2, 46, '#e0c8ff', 220, 1.2);
      spark(g, g.boss.x + g.boss.w / 2, g.boss.y + g.boss.h / 2, 20, '#ffffff', 160, 0.8);
    } catch (e) { /* no world */ }
    say('bossdie');
    openPanel(g, 'EPISODE 2 COMPLETE', FZ_WIN, 'fzwon', '#c9a6ff', 'EPISODE 2');
  }

  function startDefeat(g) {
    if (!g || stage === 'fzlost' || stage === 'fzwon') return;
    commitLoss(g);          // the loss is saved before the scene is seen
    stage = 'fzlost';
    if (g.boss) {
      g.boss.state = 'idle';
      g.boss.vx = 0;
      g.boss.t = 0;
      g.boss.cool = 99;
    }
    g.projectiles = [];
    say('boss');
    openPanel(g, 'EPISODE 2 \u2014 DEFEAT', FZ_LOSS, 'fzlost', '#8f7ab8', 'EPISODE 2');
  }

  // ---- the art of episode 2
  function drawFrieza(b) {
    const x = Math.round(b.x), y = Math.round(b.y), w = b.w, h = b.h;
    const flash = b.hurt > 0.01;
    const bob = Math.round(Math.sin(b.anim * 2.4) * 2);
    if (b.dead) {
      rect(x - 10, GROUND - 9, w + 20, 8, '#2a2234');
      rect(x + 2, GROUND - 15, w - 4, 7, flash ? '#ffffff' : '#d8d0e4');
      rect(x - 16, GROUND - 12, 14, 6, '#8d5cc4');
      return;
    }
    const skin = flash ? '#ffffff' : '#efe6f6';
    const plate = flash ? '#ffffff' : '#8d5cc4';
    if (b.enraged) {
      ctx.globalAlpha = 0.14 + 0.07 * Math.sin(clock * 9);
      rect(x - 14, y - 12, w + 28, h + 18, '#c9a6ff');
      ctx.globalAlpha = 1;
    }
    // tail
    rect(x + w - 4, y + h - 20, 16, 4, skin);
    rect(x + w + 10, y + h - 28, 4, 12, skin);
    rect(x + w + 8, y + h - 30, 8, 4, skin);
    // legs and boots
    rect(x + 7, y + h - 18, 6, 18, skin);
    rect(x + w - 13, y + h - 18, 6, 18, skin);
    rect(x + 5, y + h - 6, 11, 6, plate);
    rect(x + w - 16, y + h - 6, 11, 6, plate);
    // torso
    rect(x + 6, y + 18 + bob, w - 12, h - 36, skin);
    rect(x + 6, y + 28 + bob, w - 12, 7, plate);
    rect(x + w / 2 - 4, y + 22 + bob, 8, 5, '#b58ad8');
    // arms
    rect(x, y + 22 + bob, 7, 17, skin);
    rect(x + w - 7, y + 22 + bob, 7, 17, skin);
    // head with the purple dome
    rect(x + w / 2 - 7, y + 5 + bob, 14, 13, skin);
    rect(x + w / 2 - 6, y + bob, 12, 6, plate);
    rect(x + w / 2 - 4, y + 9 + bob, 3, 2, '#c81a2a');
    rect(x + w / 2 + 2, y + 9 + bob, 3, 2, '#c81a2a');
    rect(x + w / 2 - 3, y + 13 + bob, 6, 1, '#6a4a72');
    if (b.state === 'tell') {
      const gx = x + (b.face > 0 ? w + 2 : -6), gy = y + 26 + bob;
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(b.t * 24);
      rect(gx - 2, gy - 2, 9, 9, '#e8c8ff');
      rect(gx, gy, 5, 5, '#ffffff');
      ctx.globalAlpha = 1;
      text('INCOMING', x + w / 2, y - 16, 6, '#d8b8ff', 'center');
    }
  }

  function drawFriezaBack(g) {
    // a dead plain under a violet sky, and a smoking scar where he landed
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#2a173e');
    sky.addColorStop(0.45, '#1b1029');
    sky.addColorStop(1, '#2c1c38');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, GROUND + 40);
    // the pale dead world hanging over the plain
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#3d2c55';
    ctx.beginPath();
    ctx.arc(WIDTH * 0.7 - g.cam.x * 0.02, 86, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(WIDTH * 0.7 - g.cam.x * 0.02, 86, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // far hills and broken teeth of rock
    for (let i = 0; i < 9; i++) {
      const x = 40 + i * 150 - (g.cam.x * 0.06) % 150;
      const hh = 60 + (i % 4) * 26;
      rect(x, GROUND - hh, 110, hh, '#221731');
    }
    for (let i = 0; i < 5; i++) {
      const x = 150 + i * 240, hh = 120 + (i % 3) * 40;
      rect(x, GROUND - hh, 46, hh, '#1c1328');
      rect(x + 46, GROUND - hh + 30, 20, hh - 30, '#181022');
      rect(x - 3, GROUND - hh, 8, 5, '#2f2244');
    }
    // dust and cold motes in the air
    for (let i = 0; i < 14; i++) {
      const x = ((i * 137 + Math.floor(clock * 14)) % (WIDTH + 60)) - 30;
      const y = 90 + ((i * 53) % 190);
      ctx.globalAlpha = 0.10 + 0.08 * Math.sin(clock * 2 + i);
      rect(x, y, 2, 2, '#c9a6ff');
      ctx.globalAlpha = 1;
    }
    rect(-60, GROUND, 1300, 70, '#2b2238');
    rect(-60, GROUND, 1300, 4, '#6a5580');
    // the scar
    rect(300, GROUND - 6, 220, 6, '#0e0914');
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = 0.10 + 0.04 * Math.sin(clock * 2 + i);
      rect(320 + i * 30, GROUND - 30 - (i % 3) * 18, 24, 30 + (i % 3) * 18, '#c9a6ff');
      ctx.globalAlpha = 1;
    }
    // his pod, half buried
    rect(1120, GROUND - 44, 52, 44, '#1b1522');
    rect(1126, GROUND - 40, 40, 30, '#2a2036');
    rect(1132, GROUND - 36, 28, 12, '#4a3a66');
  }

  function drawSite(g, s) {
    const base = s.y;
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.6);
    ctx.globalAlpha = 0.18 + pulse * 0.16;
    rect(s.x - 16, base - 260, 32, 260, '#c9a6ff');
    ctx.globalAlpha = 1;
    rect(s.x - 3, base - 250, 6, 250, '#e0c8ff');
    for (let k = 0; k < 9; k++) {
      const u = k / 9;
      const yy = base - u * 250;
      rect(s.x - 2 + Math.sin(clock * 3 + k) * 6, yy, 4, 4, '#ffffff');
    }
    // ground ring and the cold light
    ctx.globalAlpha = 0.5;
    rect(s.x - 26, base - 3, 52, 3, '#e0c8ff');
    ctx.globalAlpha = 1;
    rect(s.x - 8, base - 16, 16, 16, '#3a2d50');
    rect(s.x - 6, base - 20, 12, 6, '#8d5cc4');
    if (Math.abs((g.player.x + g.player.w / 2) - s.x) < 60) {
      text('E  \u00b7  STEP INTO THE COLD', s.x, base - 74, 7, '#ffffff', 'center');
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.frieza3) { frieza3AI(g, b, dt); return; }
    if (b && b.frieza) { friezaAI(g, b, dt); return; }
    if (b && b.raditz) { raditzAI(g, b, dt); return; }
    baseUpdateBoss(g, b, dt);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit, src) {
    if (b && (b.frieza || b.frieza3)) {
      if (b.dead) return;
      if (b.state === 'stagger') { b.hurt = 0.1; return; }
      baseDamageBoss(g, b, dmg, srcX, crit, src);
      return;
    }
    if (!b || !b.raditz) { baseDamageBoss(g, b, dmg, srcX, crit, src); return; }
    if (b.dead) return;
    if (b.state === 'grabbed' || b.state === 'stagger') { b.hurt = 0.1; return; }
    const floorHp = (stage === 'charge') ? b.maxHp * 0.3 : b.maxHp * 0.55;
    if (b.hp - dmg < floorHp) b.hp = floorHp + dmg;
    baseDamageBoss(g, b, dmg, srcX, crit, src);
    if (b.hp < floorHp) b.hp = floorHp;   // the story ends him, not a sword
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.frieza3) {
      b.dead = true;
      b.hp = 0;
      g.bossDefeated = true;
      startVictory3(g);
      return;
    }
    if (b && b.frieza) {
      b.dead = true;
      b.hp = 0;
      g.bossDefeated = true;
      startVictory(g);
      return;
    }
    if (b && b.raditz) { killRaditz(g, b); return; }
    baseBossDie(g, b);
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inArena) {
      if (world === 'frieza3') {
        if (stage === 'f3lost' || stage === 'f3won' || stage === 'fz3intro') return;
        startDefeat3(game);     // Frieza wins the saga, and the save says so
        return;
      }
      if (world === 'frieza') {
        if (stage === 'fzlost' || stage === 'fzwon' || stage === 'fzintro') return;
        startDefeat(game);      // Frieza wins, and the save says so
        return;
      }
      if (game.run) game.run.dragon = 'failed';
      backOut(game);
      if (game.mode === 'dragonball') game.mode = 'play';
      basePlayerDie(game);
      return;
    }
    basePlayerDie(game);
  };

  const baseLostGear = lostGear;
  lostGear = function (run) {
    const list = baseLostGear(run);
    return (list || []).filter(it => !(it && it.base === 'dragonball'));
  };

  // ---- the earned spells: a wide beam each, paid for with mana
  const baseCastEffect = castEffect;
  castEffect = function (g, p) {
    const sp = SPELLS[p.spell];
    if (!sp || (sp.id !== 'kamehameha' && sp.id !== 'galick_gun')) { baseCastEffect(g, p); return; }
    const st = playerStats(g, p);
    const dir = p.face >= 0 ? 1 : -1;
    const cx = p.x + p.w / 2 + dir * 22;
    const cy = p.y + p.h / 2;
    const galick = sp.id === 'galick_gun';
    const len = galick ? 280 : 300;
    const dmg = Math.round(sp.dmg + st.dmg * (galick ? 0.95 : 1.05));
    const box = { x: dir > 0 ? cx : cx - len, y: cy - 26, w: len, h: 52 };
    for (const e of g.enemies) if (!e.dead && overlap(box, e)) damageEnemy(g, e, dmg, cx, false, p);
    if (g.boss && !g.boss.dead && overlap(box, g.boss)) damageBoss(g, g.boss, dmg, cx, false, p);
    beamFx.push({ x: cx, y: cy, dir: dir, t: 0, life: galick ? 0.46 : 0.5, kind: galick ? 'galick' : 'kame' });
    for (let k = 0; k < 34; k++) {
      g.particles.push({
        x: cx + dir * Math.random() * (len - 40), y: cy + rand(-18, 18),
        vx: dir * rand(30, 240), vy: rand(-50, 50),
        life: 0.35, max: 0.35,
        color: galick ? (k % 3 ? '#b06bff' : '#f0e0ff') : (k % 3 ? '#8fd4ff' : '#eafcff'),
        size: k % 3 ? 2 : 3, grav: 0
      });
    }
    g.shake = Math.max(g.shake, 8);
    say('cast');
  };

  const baseEquipItem = equipItem;
  equipItem = function (g, it, who) {
    if (it && it.base === 'dragonball') {
      loreOpen = true;
      say('miss');
      return;
    }
    return baseEquipItem(g, it, who);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inArena) {
      inArena = false;
      stage = 'none';
      panel = null;
      cast = null;
      back = null;
      charge = 0;
      beamT = 0;
    }
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level) return;
    ensureBall(g);
    // the story is told once. After it closes, Part 1 may roll again for a
    // fresh attempt, and only on that roll.
    if (!flags.part_1_completed || flags.saga_finished) {
      if (g.run.dragon === undefined) { roll(g); }
      if (g.run.dragon === 'waiting' && isMainLevel(g.level)) {
        if (typeof g.run.dragonLevel === 'number' && g.levelIndex > g.run.dragonLevel) {
          g.run.dragon = 'missed';
        } else if (g.run.dragonLevel === g.levelIndex) {
          placeRift(g);
        }
      }
    }
    // episode 2 is guaranteed once it is pending, but only from the next run
    armFrieza(g);
    if (g.run.frieza === 'waiting' && isMainLevel(g.level)) {
      if (typeof g.run.friezaLevel === 'number' && g.levelIndex > g.run.friezaLevel) {
        g.run.frieza = 'missed';       // still pending: the next run tries again
      } else if (g.run.friezaLevel === g.levelIndex) {
        placeFrieza(g);
      }
    }
    // episode 3 is the other branch: only after a Part 2 defeat, and only
    // from the run after it. It waits for as long as it must.
    armFrieza3(g);
    if (g.run.frieza3 === 'waiting' && isMainLevel(g.level)) {
      if (typeof g.run.frieza3Level === 'number' && g.levelIndex > g.run.frieza3Level) {
        g.run.frieza3 = 'missed';      // still pending: the next run tries again
      } else if (g.run.frieza3Level === g.levelIndex) {
        placeFrieza3(g);
      }
    }
  };

  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    inArena = false;
    stage = 'none';
    panel = null;
    cast = null;
    back = null;
    charge = 0;
    beamT = 0;
    loreOpen = false;
    world = 'none';
    beamFx.length = 0;
    baseStartNewGame();
    ensureBall(GAME);
  };

  function applyCamFix() {
    if (camFix !== null && GAME && GAME.player && GAME.mode === 'play') {
      GAME.cam.x = camFix;
      camFix = null;
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && loreOpen) {
      if (just.Enter || just.Space || just.KeyE || just.Escape || just.MouseLeft) {
        loreOpen = false;
        try { endFrameInput(); } catch (e) { /* no input */ }
      }
      return;
    }
    // a story panel only exists inside the crater. A menu may borrow the mode
    // for a moment; the panel keeps its place and takes the mode back.
    if (g && panel && !inArena) panel = null;
    if (g && inArena && panel && g.mode !== 'dragonball' && g.mode !== 'paused' && g.mode !== 'dev') {
      g.mode = 'dragonball';
    }
    if (g && inArena && panel) {
      clock += dt;
      if (lock > 0) lock = Math.max(0, lock - dt);
      readPanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (g && panel) { panel = null; if (g.mode === 'dragonball') g.mode = 'play'; }
    for (let i = beamFx.length - 1; i >= 0; i--) {
      beamFx[i].t += dt;
      if (beamFx[i].t >= beamFx[i].life) beamFx.splice(i, 1);
    }
    if (g && g.mode === 'play' && !inArena) { checkRift(g); checkFriezaSite(g); checkFrieza3Site(g); }
    baseUpdate(dt);
    applyCamFix();
    if (!g || !g.player) return;
    if (g.mode === 'play' && inArena) frameArena(g, dt);
  };

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    baseDrawBackground(g);
    if (inArena) {
      withCam(g, () => {
        if (world === 'frieza3') {
          drawLastBack(g);
          return;
        }
        if (world === 'frieza') {
          drawFriezaBack(g);
          return;
        }
        drawCraterBack(g);
        // the tear back home, a thin seam far behind the fight
        ctx.globalAlpha = 0.3 + 0.15 * Math.sin(clock * 3);
        rect(40, 180, 3, 120, '#ff9a3d');
        ctx.globalAlpha = 1;
      });
    } else if (g && g.level && g.level.dragonRift && !g.level.dragonRift.taken) {
      withCam(g, () => drawRift(g));
    } else if (g && g.level && g.level.friezaSite && !g.level.friezaSite.taken) {
      withCam(g, () => drawSite(g, g.level.friezaSite));
      ctx.globalAlpha = 0.05;
      rect(0, 0, W, H, '#c9a6ff');
      ctx.globalAlpha = 1;
    } else if (g && g.level && g.level.frieza3Site && !g.level.frieza3Site.taken) {
      withCam(g, () => drawSite3(g, g.level.frieza3Site));
      ctx.globalAlpha = 0.05;
      rect(0, 0, W, H, '#b06bff');
      ctx.globalAlpha = 1;
    }
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (inArena && cast) {
      drawGoku(cast.goku);
      if (world === 'dragon') { drawPiccolo(cast.piccolo); drawBeam(g); }
    }
    if (b && b.frieza3) { drawFrieza3(b); return; }
    if (b && b.frieza) { drawFrieza(b); return; }
    if (b && b.raditz) { drawRaditz(b); return; }
    baseDrawBoss(g, b);
  };

  function drawBeams() {
    for (const b of beamFx) {
      const k = clamp(b.t / b.life, 0, 1), a = 1 - k;
      const galick = b.kind === 'galick';
      const len = galick ? 280 : 290, x = b.dir > 0 ? b.x : b.x - len;
      const h = (galick ? 26 : 30) * (1 - 0.55 * k);
      ctx.globalAlpha = a * 0.30;
      rect(x, b.y - h / 2 - 8, len, h + 16, galick ? '#7a3ad8' : '#4fa8e8');
      ctx.globalAlpha = a * 0.85;
      rect(x, b.y - h / 2, len, h, galick ? '#b06bff' : '#8fd4ff');
      ctx.globalAlpha = a;
      rect(x, b.y - h / 6, len, h / 3, galick ? '#f0e0ff' : '#eafcff');
      if (galick) {
        ctx.globalAlpha = a * 0.7;
        for (let i = 0; i < 7; i++) {
          const xx = x + ((i * 41 + Math.floor(k * 90)) % len);
          rect(xx, b.y - h / 2 - 5 + (i % 3) * 3, 12, 2, '#e0c8ff');
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level) return;
    // before the fight starts there is no boss for the world to draw, so the
    // three of them are painted here, under the story panel
    if (inArena && cast && !g.boss) {
      withCam(g, () => {
        drawGoku(cast.goku);
        if (world === 'frieza3') {
          drawFrieza3({ x: 500, y: GROUND - 60, w: 32, h: 60, anim: clock, state: 'idle', t: 0, hurt: 0, dead: false, enraged: false, final3: false, face: -1, next: '', fired: 0 });
        } else if (world === 'frieza') {
          drawFrieza({ x: 470, y: GROUND - 58, w: 30, h: 58, anim: clock, state: 'idle', t: 0, hurt: 0, dead: false, enraged: false });
        } else {
          drawPiccolo(cast.piccolo);
          drawRaditz({ x: 470, y: GROUND - 62, w: 36, h: 62, anim: clock, state: 'idle', t: 0, hurt: 0, dead: false });
        }
      });
    }
    if (beamFx.length) withCam(g, drawBeams);
    if (inArena && cast && !panel && world === 'dragon') drawChargeBar();
    if (panel) drawPanel();
    if (loreOpen) drawLore();
  };

  // ---------------------------------------------------------------- the hook
  window.__dragonball = {
    chance: CHANCE,
    disabled: false,
    get active() { return inArena; },
    get stage() { return stage; },
    get flags() { return Object.assign({}, flags); },
    get owned() { return !!flags.ball_owned; },
    get part1() { return !!flags.part_1_completed; },
    get part2Eligible() { return part2Eligible(); },
    get item() { return GAME && GAME.run ? carried(GAME.run) : null; },
    get rift() { return GAME && GAME.level ? (GAME.level.dragonRift || null) : null; },
    get plot() {
      return {
        stage: stage, panel: panel ? panel.id : null,
        page: panel ? panel.page : 0,
        raditz: (GAME && GAME.boss && GAME.boss.raditz) ? GAME.boss.hp : -1,
        charge: charge, chargeTime: CHARGE_TIME
      };
    },
    get pages() {
      return { title: TITLE_PAGES.slice(), cut1: CUT1_PAGES.slice(), cut2: CUT2_PAGES.slice(), grief: GRIEF_PAGES.slice(), end: END_PAGES.slice() };
    },
    get panelText() {
      if (!panel) return null;
      return panel.pages.map(p => (p.who ? p.who + ': ' : '') + p.text);
    },
    roll: () => roll(GAME),
    place: () => (GAME && GAME.level ? placeRift(GAME) : null),
    start: () => enterEvent(GAME),
    // episode 2
    get world() { return world; },
    get part3Eligible() { return part3Eligible(); },
    get friezaStage() { return stage; },
    get friezaSite() { return (GAME && GAME.level ? (GAME.level.friezaSite || null) : null); },
    get friezaPlan() {
      if (!GAME || !GAME.run) return null;
      return { state: GAME.run.frieza, level: GAME.run.friezaLevel };
    },
    get frieza() {
      return {
        stage: stage, panel: panel ? panel.id : null,
        boss: (GAME && GAME.boss && GAME.boss.frieza)
          ? { hp: GAME.boss.hp, maxHp: GAME.boss.maxHp, phase: GAME.boss.phase || 1, enraged: !!GAME.boss.enraged }
          : null,
        goku: !!(cast && cast.goku),
        beam: beamFx.length
      };
    },
    placeFrieza: () => (GAME && GAME.level ? placeFrieza(GAME, true) : null),
    startFrieza: () => enterFrieza(GAME),
    win: () => {
      if (!GAME || !GAME.boss || !GAME.boss.frieza) return false;
      damageBoss(GAME, GAME.boss, 999999, GAME.boss.x, false, GAME.player);
      return true;
    },
    lose: () => { if (inArena && world === 'frieza') { startDefeat(GAME); return true; } return false; },
    ally: (n) => (inArena && GAME ? allyHit(GAME, n || 10) : false),
    spell: () => (kamehameha() ? Object.assign({}, kamehameha()) : null),
    learn: () => { flags.kamehameha = true; writeFlags(); addKamehameha(); return true; },
    // episode 3
    get frieza3Site() { return (GAME && GAME.level ? (GAME.level.frieza3Site || null) : null); },
    get frieza3Plan() {
      if (!GAME || !GAME.run) return null;
      return { state: GAME.run.frieza3, level: GAME.run.frieza3Level };
    },
    get frieza3() {
      return {
        stage: stage, panel: panel ? panel.id : null,
        boss: (GAME && GAME.boss && GAME.boss.frieza3)
          ? { hp: GAME.boss.hp, maxHp: GAME.boss.maxHp, phase: GAME.boss.phase || 1, enraged: !!GAME.boss.enraged, final: !!GAME.boss.final3 }
          : null,
        goku: !!(cast && cast.goku),
        beam: beamFx.length
      };
    },
    placeFrieza3: () => (GAME && GAME.level ? placeFrieza3(GAME, true) : null),
    startFrieza3: () => enterFrieza3(GAME),
    win3: () => {
      if (!GAME || !GAME.boss || !GAME.boss.frieza3) return false;
      damageBoss(GAME, GAME.boss, 999999, GAME.boss.x, false, GAME.player);
      return true;
    },
    lose3: () => { if (inArena && world === 'frieza3') { startDefeat3(GAME); return true; } return false; },
    galick: () => (galickGun() ? Object.assign({}, galickGun()) : null),
    learnGalick: () => { flags.galick_gun = true; writeFlags(); addGalickGun(); return true; },
    enter: () => enterEvent(GAME),
    leave: () => leaveEvent(GAME, 'left'),
    next: () => pageNext(GAME),
    skip: () => finishPanel(GAME),
    give: () => giveBall(GAME),
    ensure: () => ensureBall(GAME),
    has: () => !!(GAME && GAME.run && carried(GAME.run)),
    sellable: () => {
      const it = GAME && GAME.run ? carried(GAME.run) : null;
      if (!it || typeof itemKeepsake !== 'function') return false;
      return !itemKeepsake(it);
    },
    part2: () => part2Eligible(),
    reset: () => { flags = blank(); writeFlags(); return true; }
  };
})();
