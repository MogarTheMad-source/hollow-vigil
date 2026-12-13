/* Hollow Vigil: The Temple Trap.
   One run in a hundred, an old stone door stands open in the level. Behind it
   is a temple that has waited a long time for a visitor: a quiet hall, an
   altar, and then, far above, a sound like thunder in a wall.

   The knight walks in, and the temple closes. A boulder the size of a house
   rolls down the corridor behind him. There is no fight here: there is a way
   out, and the way out is far. Falling into the dark is death and the boulder
   is death, both through the normal death system.

   Reach the light and the temple gives up its one treasure: MONSTER REBORN, a
   card that brings its owner back from one death, once. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof updatePlayer !== 'function') return;

  const CHANCE = 0.01;             // one run in a hundred
  const GROUND = 300;
  const HALL = 760;                // the quiet part, before the trap
  const SEGS = [340, 300, 380, 320, 360, 300, 400, 340];
  const B_R = 50;                  // the boulder's radius
  const CARD = 'monsterreborn';

  let active = false;
  let back = null;
  let phase = 'idle';              // idle | explore | chase | cine
  let boulder = null;
  let props = null;
  let cine = null;
  let t = 0;
  let trapT = 0;
  let rumble = 0;
  let warnGlow = 0;
  let won = false;
  let leaving = false;
  let rolled = false;
  let lastRun = null;
  let rebornFx = null;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.6, color: color || '#d8a34a' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  // ---------------------------------------------------------------- the pack
  function knights(g) {
    const out = [];
    for (const p of [g.player, g.p2, g.p3, g.p4]) if (p) out.push(p);
    return out;
  }

  function runOf(g, p) {
    if (window.__party && window.__party.runOf) return window.__party.runOf(g, p);
    return g.run;
  }

  function cardOf(run) {
    if (!run || !Array.isArray(run.inventory)) return null;
    for (const it of run.inventory) if (it && it.card && it.base === CARD) return it;
    return null;
  }

  function hasCard(g, p) {
    return !!cardOf(runOf(g, p));
  }

  function cardItem() {
    return {
      uid: (typeof ITEM_UID === 'number') ? ITEM_UID++ : 900701,
      kind: 'special', rarity: 3, base: CARD,
      name: 'Monster Reborn', special: true, card: true, reborn: true,
      desc: 'A forbidden card capable of returning the dead to the living. ' +
        "Apparently, it works on you too. Don't ask questions."
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: CARD, kind: 'special', name: 'Monster Reborn', source: 'THE TEMPLE TRAP',
    desc: 'A forbidden card that returns the dead to the living. It works on you too.', make: cardItem
  });

  // a second copy is a legitimate reward; a second copy for one escape is not
  function giveCard(g) {
    const run = (g && g.run) || null;
    if (!run || !Array.isArray(run.inventory)) return false;
    run.inventory.push(cardItem());
    try { if (typeof mergeItems === 'function') mergeItems(run); } catch (e) { /* pack optional */ }
    try { refreshStats(); } catch (e) { /* older builds */ }
    return true;
  }

  // ---------------------------------------------------------------- the card
  // One death, one card, one owner. The card of a knight can only save that
  // knight: the run comes from that knight's own pack, never from GAME.run.
  function resurrect(g, p) {
    if (!g || !p) return false;
    if (p.rebornLock) return false;                   // never twice in one death
    const run = runOf(g, p);
    const card = cardOf(run);
    if (!card) return false;
    p.rebornLock = true;
    try {
      const i = run.inventory.indexOf(card);
      if (i >= 0) run.inventory.splice(i, 1);
      if (run.equipped && typeof relicList === 'function') setEquippedRelics(run, relicList(run).filter(it => it !== card));
      else if (run.equipped && run.equipped.relic === card) run.equipped.relic = null;

      p.dead = false;
      p.hp = p.maxHp;
      p.iframes = 2.6;
      p.flash = 0;
      p.state = 'idle';
      p.t = 0;
      p.vy = 0;
      p.vx = 0;
      p.ward = 0;
      p.rebornT = 2.6;
      run.flasks = run.maxFlasks;                     // every flask comes back
      if (typeof p.stam === 'number') p.stam = p.maxStam;
      g.mode = 'play';
      g.deadT = 0;

      // the light pushes the boulder back, so the card is a second chance and
      // not a loop: the trap is still there, but it has lost ground
      if (active && boulder && p === g.player) {
        boulder.x = Math.min(boulder.x, p.x - 270);
        warnGlow = 0;
      }

      try { refreshStats(); } catch (e) { /* older builds */ }
      try { mergeItems(run); } catch (e) { /* pack optional */ }
      rebornFx = { t: 0, dur: 2.0, x: p.x + p.w / 2, y: p.y + p.h / 2 };
      try {
        spark(g, p.x + p.w / 2, p.y + p.h / 2, 46, '#d8a6ff', 200, 1.2);
        spark(g, p.x + p.w / 2, p.y + p.h / 2, 20, '#ffe9a8', 120, 1.4);
        floatText(g, p.x + p.w / 2, p.y - 16, 'MONSTER REBORN', '#d8a6ff', 9);
      } catch (e) { /* art optional */ }
      g.shake = 16;
      banner('MONSTER REBORN', 'THE DEAD RETURN  ·  HEALTH AND FLASKS RESTORED', '#d8a6ff');
      say('reborn');
      note('monster-reborn');
      return true;
    } finally {
      p.rebornLock = false;
    }
  }

  // ---------------------------------------------------------------- the course
  function courseLevel(g) {
    const plats = [{ x: -80, y: -400, w: 80, h: 900, wall: true }];
    const grounds = [];
    const gaps = [];
    const slabs = [];
    const vents = [];
    const zones = [];

    const hall = { x: 0, y: GROUND, w: HALL, h: 80, g: true };
    grounds.push(hall);
    plats.push(hall);

    let x = HALL;
    for (let i = 0; i < SEGS.length; i++) {
      // every gap is clearable with one plain jump (about 70 px of air)
      const gap = 40 + (i % 3) * 4;
      gaps.push({ x: x, w: gap });
      if (i % 2 === 0) {
        // a high ledge: the safe line, but the fall is longer
        plats.push({ x: x + 6, y: GROUND - 116, w: gap - 12, h: 10, oneway: true });
      } else {
        // a cracked slab over the dark: it holds for a moment
        const w = Math.max(30, gap - 22);
        const slab = { x: x + (gap - w) / 2, y: GROUND - 8, w: w, h: 14, oneway: true, slab: true };
        slabs.push(slab);
        plats.push(slab);
      }
      x += gap;

      const seg = { x: x, y: GROUND, w: SEGS[i], h: 80, g: true };
      grounds.push(seg);
      plats.push(seg);

      if (i > 0 && i % 2 === 1) {
        vents.push({ x: Math.round(seg.x + seg.w * 0.55), t: (i % 3) * 1.4, phase: 'off', heat: 0 });
      }
      if (i > 1 && i % 3 === 0) {
        zones.push({ x: Math.round(seg.x + seg.w * 0.45), armed: false, drops: [] });
      }
      x += SEGS[i];
    }

    const end = x;
    // the last stone meets the exit floor: no unseen hole before the light
    const exitPlat = { x: end, y: GROUND, w: 350, h: 88, g: true };
    grounds.push(exitPlat);
    plats.push(exitPlat);
    plats.push({ x: end + 392, y: -400, w: 80, h: 900, wall: true });

    return {
      index: g.levelIndex,
      def: {
        name: 'The Temple Trap',
        sky: ['#0c0806', '#2c1c0e'],
        far: '#211710', mid: '#33251a',
        stone: '#5a4632', stoneDark: '#241a12', top: '#8a6a44',
        accent: '#d8a34a'
      },
      width: end + 430,
      arenaStart: end + 430,
      arenaW: 100,
      groundY: GROUND,
      plats: plats,
      grounds: grounds,
      deco: [],
      spawn: { x: 60, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      chestSpots: [],
      enemySpawns: [],
      gate: { x: -800, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      hall: HALL,
      gaps: gaps,
      start: end,
      exit: { x: end + 150, y: GROUND - 96 },
      slabs: slabs,
      vents: vents,
      zones: zones
    };
  }

  // ---------------------------------------------------------------- in and out
  function busy(g) {
    if (g.boss) return true;
    try {
      if (window.__dev && window.__dev.busy && window.__dev.busy.length) return true;
    } catch (e) { /* menu optional */ }
    return false;
  }

  function partySize(g) {
    if (window.__party && window.__party.count) {
      try { return window.__party.count(g); } catch (e) { /* single */ }
    }
    return 1;
  }

  function startTemple(g, opts) {
    const game = g || GAME;
    if (active || !game || !game.run || !game.player || !game.level) return false;
    if (game.mode !== 'play') return false;
    if (window.__temple && window.__temple.disabled) return false;
    if (busy(game)) return false;
    if (partySize(game) > 1) {
      // the corridor is cut for one knight: no stacking four bodies in a chase
      banner('THE TEMPLE WILL NOT OPEN', 'THE DOOR KNOWS A PARTY', '#8b93a6');
      return false;
    }
    if (!opts || !opts.force) {
      const plan = game.run.templePlan;
      if (plan && plan.used) return false;
      if (plan) plan.used = true;
    }
    const p = game.player;
    back = {
      level: game.level, index: game.levelIndex, boss: game.boss,
      bossDefeated: game.bossDefeated, enemies: game.enemies,
      corpses: game.corpses, x: p.x, y: p.y, cam: game.cam.x
    };
    const lv = courseLevel(game);
    lv.index = back.index;
    game.level = lv;
    game.enemies = [];
    game.projectiles = [];
    game.particles = [];
    game.boss = null;
    game.bossDefeated = false;
    game.fogActive = false;
    game.bossIntro = 0;
    p.dead = false;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.2;
    p.safeX = p.x;
    p.safeY = p.y;
    game.cam.x = 0;
    game.shake = 0;

    active = true;
    leaving = false;
    won = false;
    cine = null;
    rebornFx = null;
    props = {
      slabs: lv.slabs.map(s => ({ x: s.x, y: s.y, w: s.w, h: s.h, t: 0, fell: false })),
      vents: lv.vents.map(v => ({ x: v.x, t: v.t, phase: 'off', heat: 0 })),
      zones: lv.zones.map(z => ({ x: z.x, armed: false, drops: [] })),
      rubble: [],
      warn: 0
    };
    boulder = null;
    t = 0;
    trapT = 0;
    rumble = 0;
    warnGlow = 0;
    phase = 'explore';
    note('temple');
    banner('THE TEMPLE TRAP', 'THE DOOR CLOSES BEHIND YOU', '#d8a34a');
    say('boss');
    return true;
  }

  function leaveTemple(g, silent) {
    if (!active) return false;
    const game = g || GAME;
    const s = back;
    active = false;
    phase = 'idle';
    leaving = false;
    back = null;
    boulder = null;
    props = null;
    cine = null;
    const p = game.player;
    if (s) {
      game.level = s.level;
      game.levelIndex = s.index;
      game.boss = s.boss;
      game.bossDefeated = s.bossDefeated;
      game.enemies = (s.enemies || []).filter(e => e && !e.dead);
      game.corpses = s.corpses;
      game.projectiles = [];
      game.particles = [];
      if (p) {
        p.x = s.x;
        p.y = s.y;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.t = 0;
        p.iframes = 1.6;
        p.safeX = p.x;
        p.safeY = p.y;
      }
      game.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
    }
    game.shake = 0;
    if (!silent) {
      banner(won ? 'THE TEMPLE LETS YOU GO' : 'THE RUMBLE FADES', won ? 'THE CARD IS YOURS' : 'BACK WHERE YOU STOOD',
        won ? '#d8a6ff' : '#8b93a6');
      say(won ? 'level' : 'miss');
    }
    return true;
  }

  // ---------------------------------------------------------------- the trap
  function spring(g) {
    if (phase !== 'explore') return;
    phase = 'chase';
    const p = g.player;
    boulder = { x: p.x - 780, vx: 96, spin: 0, drops: 0 };
    trapT = 0;
    warnGlow = 1;
    banner('THE TEMPLE WAKES', 'RUN', '#ff5c3a');
    g.shake = 14;
    say('bossdie');
  }

  function crush(g, p) {
    if (!p || p.dead || won) return;
    p.hp = 0;
    p.dead = true;
    g.shake = 22;
    banner('THE BOULDER TAKES YOU', 'THE TEMPLE KEEPS ITS OWN', '#ff3a2a');
    try { spark(g, p.x + p.w / 2, p.y + p.h / 2, 44, '#b08a5a', 240, 1.1); } catch (e) { /* art */ }
    say('die');
    if (typeof playerDie === 'function') playerDie(g);
  }

  function finishEscape(g) {
    if (won) return;
    won = true;
    phase = 'cine';
    cine = { t: 0, fired: false };
    if (g.run) {
      g.run.templeDone = true;
      g.run.templeWins = (g.run.templeWins || 0) + 1;
    }
    giveCard(g);
    note('temple-card');
    banner('THE CARD OF THE DEAD', 'MONSTER REBORN', '#d8a6ff');
    g.shake = 12;
    say('chest');
    say('level');
  }

  // ---------------------------------------------------------------- the hall
  function exploreStep(g, dt) {
    const p = g.player;
    t += dt;
    if (props) {
      // dust falls from the beams: the temple is old, not broken
      if (Math.random() < 0.35) {
        props.rubble.push({
          x: p.x + 120 + Math.random() * 260, y: 24 + Math.random() * 60,
          vy: 10 + Math.random() * 20, vx: -6, t: 0, dust: true
        });
      }
    }
    // the knight walks past the altar, or waits too long
    if (p.x > HALL - 120 || t > 7.5) {
      trapT += dt;
      if (trapT < 1.6) {
        // a distant rumble, first felt and then heard
        rumble += dt;
        if (rumble > 0.55) {
          rumble = 0;
          g.shake = Math.max(g.shake, 3 + trapT * 3);
          say('hit');
          banner('A DISTANT RUMBLE', 'SOMETHING ABOVE THE CEILING MOVES', '#c98a4a');
        }
      } else {
        spring(g);
      }
    }
  }

  // ---------------------------------------------------------------- the chase
  function chaseStep(g, dt) {
    const p = g.player;
    const lv = g.level;
    t += dt;
    trapT += dt;

    // ---- the boulder
    if (boulder) {
      const gap = (p.x + p.w / 2) - (boulder.x + B_R);
      const base = 102 + g.levelIndex * 1.5 + Math.min(26, trapT * 0.7);
      const hurry = clamp((gap - 260) * 0.55, 0, 118);
      boulder.vx = base + hurry;
      boulder.x += boulder.vx * dt;
      boulder.spin += boulder.vx * dt / B_R;

      // it grinds the floor: dust, sparks, and a warning that grows
      if (Math.random() < 0.5) {
        props.rubble.push({
          x: boulder.x - 10 + Math.random() * 40, y: GROUND - 6,
          vy: -40 - Math.random() * 70, vx: -30 - Math.random() * 50, t: 0
        });
      }
      if (Math.random() < 0.14) say('hit');
      if (gap < 260) props.warn = Math.min(1, props.warn + dt * 2.2);
      else props.warn = Math.max(0, props.warn - dt * 1.3);
      if (gap < 150 && Math.random() < 0.02) g.shake = Math.max(g.shake, 9);

      if (gap < 84 && !p.dead) {
        crush(g, p);
        return;
      }
    }

    // ---- vents: a warning glow, then fire from the floor
    for (const v of props.vents) {
      v.t += dt;
      // it wakes when the knight comes near, not on a clock he can outrun
      const near = Math.abs((p.x + p.w / 2) - v.x) < 120;
      if (v.phase === 'off' && (v.t > 3.4 || (near && v.t > 0.9))) { v.phase = 'warn'; v.t = 0; }
      else if (v.phase === 'warn') {
        v.heat = Math.min(1, v.heat + dt * 4);
        if (v.t > 0.78) { v.phase = 'fire'; v.t = 0; say('cast'); g.shake = Math.max(g.shake, 4); }
      } else if (v.phase === 'fire') {
        v.heat = 1;
        if (Math.abs((p.x + p.w / 2) - v.x) < 24 && p.y + p.h > GROUND - 46) {
          if (typeof damagePlayer === 'function') damagePlayer(g, 12, v.x, p);
        }
        if (v.t > 0.9) { v.phase = 'off'; v.t = 0; }
      } else {
        v.heat = Math.max(0, v.heat - dt * 2);
      }
    }

    // ---- falling stone, with a shadow first
    for (const z of props.zones) {
      if (!z.armed && p.x > z.x - 170 && p.x < z.x + 40) {
        z.armed = true;
        for (let i = 0; i < 4; i++) {
          z.drops.push({
            x: clamp(z.x + (i - 1.5) * 56, 40, lv.width - 80),
            y: -30 - i * 18, vy: 90, tell: 0.36 + i * 0.08, live: false, dead: false
          });
        }
      }
      for (const d of z.drops) {
        if (d.dead) continue;
        if (!d.live) {
          d.tell -= dt;
          if (d.tell <= 0) { d.live = true; say('hit'); }
          continue;
        }
        d.vy += 520 * dt;
        d.y += d.vy * dt;
        const hit = p.x < d.x + 16 && p.x + p.w > d.x - 16 && p.y < d.y + 20 && p.y + p.h > d.y - 20;
        if (hit) {
          if (typeof damagePlayer === 'function') damagePlayer(g, 9 + g.levelIndex * 0.6, d.x, p);
          d.dead = true;
          for (let i = 0; i < 5; i++) props.rubble.push({ x: d.x, y: d.y, vy: -120 - Math.random() * 80, vx: (Math.random() - 0.5) * 140, t: 0 });
        }
        if (d.y > GROUND - 6) {
          d.dead = true;
          g.shake = Math.max(g.shake, 5);
          for (let i = 0; i < 5; i++) props.rubble.push({ x: d.x + (Math.random() - 0.5) * 26, y: GROUND - 8, vy: -90 - Math.random() * 80, vx: (Math.random() - 0.5) * 120, t: 0 });
        }
      }
    }

    // ---- cracked slabs: hold for a moment, then fall
    for (const s of props.slabs) {
      if (s.fell) continue;
      const standing = p.x + p.w > s.x + 2 && p.x < s.x + s.w - 2 &&
        p.y + p.h > s.y - 6 && p.y + p.h < s.y + 12 && p.vy >= -1;
      if (standing) {
        s.t += dt;
        if (s.t > 0.55) {
          s.fell = true;
          const i = lv.plats.indexOf(lv.slabs[props.slabs.indexOf(s)]);
          if (i >= 0) lv.plats.splice(i, 1);
          g.shake = Math.max(g.shake, 8);
          say('bossdie');
          for (let k = 0; k < 8; k++) {
            props.rubble.push({ x: s.x + Math.random() * s.w, y: s.y, vy: 60 + Math.random() * 120, vx: (Math.random() - 0.5) * 60, t: 0 });
          }
        }
      }
    }

    // ---- loose stone physics
    for (const r of props.rubble) {
      r.t += dt;
      r.vy += (r.dust ? 40 : 900) * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.y > GROUND - 4) { r.y = GROUND - 4; r.vy = 0; r.vx *= 0.4; }
    }
    props.rubble = props.rubble.filter(r => r.t < 3.4);

    // ---- the exit
    if (p.y > H + 70) {
      // the dark below is death, on the same terms as every other pit
      return;
    }
    if (p.x > lv.exit.x) finishEscape(g);
  }

  // ---------------------------------------------------------------- the door
  function doorStep(g) {
    if (active || !g || !g.run || !g.player || g.mode !== 'play') return;
    const plan = g.run.templePlan;
    if (!plan || plan.used || plan.level !== g.levelIndex) return;
    const p = g.player;
    if (Math.abs((p.x + p.w / 2) - plan.x) > 34) return;
    if (typeof K === 'undefined' || !K.interact()) return;
    if (typeof endFrameInput === 'function') endFrameInput();
    startTemple(g);
  }

  function placeDoor(g) {
    if (!g || !g.run || !g.player || !g.level || g.level.def.name === 'The Temple Trap') return;
    const p = g.player;
    const lv = g.level;
    if (p.x > lv.arenaStart - 420) return;          // a boss is too close
    const x = clamp(p.x + 280, 180, lv.arenaStart - 300);
    g.run.templePlan = { level: g.levelIndex, x: Math.round(x), used: false };
    banner('AN OLD STONE DOOR', 'IT WAS NOT HERE A MOMENT AGO', '#d8a34a');
    say('ember');
  }

  // ---------------------------------------------------------------- art
  function disc(cx, cy, r, col) {
    for (let dy = -r; dy <= r; dy += 2) {
      const w = Math.sqrt(Math.max(0, r * r - dy * dy)) * 2;
      if (w > 0) rect(cx - w / 2, cy + dy, w, 2, col);
    }
  }

  function drawTorch(x, y, k) {
    rect(x - 2, y, 4, 16, '#3a2a1a');
    rect(x - 4, y - 2, 8, 3, '#5a4632');
    const h = 8 + Math.sin(k * 9 + x) * 3;
    rect(x - 3, y - 4 - h, 6, h, '#ff8a3a');
    rect(x - 1, y - 2 - h, 2, h, '#ffd76a');
    ctx.globalAlpha = 0.12 + Math.sin(k * 7 + x) * 0.04;
    rect(x - 22, y - 40, 44, 60, '#ffb35c');
    ctx.globalAlpha = 1;
  }

  function drawCourse(g) {
    const lv = g.level;
    const c0 = g.cam.x - 100, c1 = g.cam.x + W + 100;
    const k = g.time;

    // the far wall of the temple: arches and old carvings
    rect(c0, 40, W + 200, GROUND - 40, '#1b130d');
    for (let x = Math.floor(c0 / 220) * 220; x < c1; x += 220) {
      // stone courses: the wall is built, not painted
      for (let by = 46; by < GROUND; by += 34) {
        rect(x, by, 220, 2, '#241a12');
        rect(x + ((by / 34) % 2 ? 60 : 20), by, 2, 34, '#241a12');
      }
      rect(x, 40, 12, GROUND - 40, '#2a1e15');
      rect(x + 70, 60, 90, 210, '#241a12');
      rect(x + 76, 66, 78, 198, '#1a120c');
      for (let gy = 84; gy < 250; gy += 22) {
        rect(x + 96, gy, 38, 3, '#3a2a1c');
        rect(x + 100, gy + 6, 30, 2, '#2f2116');
      }
      rect(x + 40, 40, 6, 60, '#33251a');
      // an old relief: a knight, worn down to a shape
      rect(x + 108, 70, 14, 20, '#2f2116');
      rect(x + 104, 76, 22, 6, '#3a2a1c');
      rect(x + 112, 90, 6, 18, '#2f2116');
    }
    // the ceiling and its beams
    rect(c0, 0, W + 200, 40, '#150f0a');
    for (let x = Math.floor(c0 / 160) * 160; x < c1; x += 160) {
      rect(x, 34, 18, 20, '#2a1e15');
      rect(x + 4, 40, 10, 8, '#1b130d');
    }

    // the entrance hall: braziers, an altar and one warning
    for (let i = 0; i < 5; i++) {
      const x = 110 + i * 165;
      if (x > HALL - 30) break;
      drawTorch(x, 150, k + i * 0.7);
    }
    // the altar
    const ax = 520;
    rect(ax - 34, GROUND - 34, 68, 34, '#3a2a1c');
    rect(ax - 40, GROUND - 38, 80, 8, '#5a4632');
    rect(ax - 26, GROUND - 30, 52, 6, '#2a1e15');
    rect(ax - 10, GROUND - 48, 20, 12, '#8a6a44');
    rect(ax - 6, GROUND - 52, 12, 6, '#d8a34a');
    ctx.globalAlpha = 0.18 + Math.sin(k * 3) * 0.06;
    rect(ax - 30, GROUND - 70, 60, 40, '#d8a34a');
    ctx.globalAlpha = 1;
    text('DO NOT LOOK UP', ax, GROUND - 74, 7, '#8a6a44', 'center');

    // the exit: a door of daylight at the end of the corridor
    const ex = lv.exit.x;
    const ey = GROUND;
    rect(ex - 40, ey - 150, 80, 150, '#2a1e15');
    rect(ex - 30, ey - 140, 60, 140, '#5a4632');
    rect(ex - 24, ey - 134, 48, 134, '#c8a45a');
    ctx.globalAlpha = 0.5 + Math.sin(k * 2) * 0.08;
    rect(ex - 18, ey - 128, 36, 128, '#ffe9b0');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = 0.10 + i * 0.02;
      rect(ex - 60 - i * 16, ey - 130, 12, 130, '#ffe9b0');
      ctx.globalAlpha = 1;
    }

    // vents in the floor
    for (const v of props.vents) {
      rect(v.x - 16, GROUND - 5, 32, 6, '#0d0906');
      for (let i = 0; i < 5; i++) rect(v.x - 14 + i * 6, GROUND - 5, 3, 6, '#3a2a1c');
      if (v.phase === 'warn') {
        ctx.globalAlpha = 0.25 + Math.sin(k * 24) * 0.15;
        rect(v.x - 18, GROUND - 10, 36, 10, '#ff5c3a');
        ctx.globalAlpha = 1;
      } else if (v.phase === 'fire') {
        for (let i = 0; i < 9; i++) {
          const h = 30 + Math.sin(k * 16 + i) * 10;
          rect(v.x - 14 + i * 3, GROUND - h, 5, h, i % 2 ? '#ffd76a' : '#ff7a3d');
        }
        ctx.globalAlpha = 0.18;
        rect(v.x - 26, GROUND - 64, 52, 64, '#ffb03d');
        ctx.globalAlpha = 1;
      }
    }

    // the shadows of the falling stone
    for (const z of props.zones) {
      for (const d of z.drops) {
        if (d.dead) continue;
        if (!d.live) {
          ctx.globalAlpha = 0.22 + Math.sin(k * 20) * 0.1;
          rect(d.x - 12, GROUND - 4, 24, 4, '#ff3a2a');
          ctx.globalAlpha = 1;
        } else {
          rect(d.x - 8, d.y, 16, 20, '#5a4632');
          rect(d.x - 8, d.y, 16, 3, '#8a6a44');
        }
      }
    }

    // cracked slabs and their cracks
    for (const s of props.slabs) {
      if (s.fell) continue;
      rect(s.x, s.y, s.w, 4, s.t > 0 ? '#ff9a5c' : '#3a2a1c');
      rect(s.x + 4, s.y + 4, s.w - 8, 3, '#2a1e15');
      rect(s.x + 6, s.y - 2, 6, 2, '#120c08');
      rect(s.x + s.w - 14, s.y - 2, 6, 2, '#120c08');
    }

    // loose stone
    for (const r of props.rubble) rect(r.x, r.y, r.dust ? 1 : 3, r.dust ? 1 : 3, r.dust ? '#6a5a4a' : '#5a4632');

    // the way in, behind the knight
    rect(0, GROUND - 110, 26, 110, '#3a2a1c');
    rect(26, GROUND - 110, 6, 110, '#0d0906');
  }

  function drawBoulder(g) {
    if (!boulder) return;
    const cx = Math.round(boulder.x + B_R), cy = GROUND - B_R;
    // the shadow under it
    ctx.globalAlpha = 0.45;
    rect(cx - B_R - 10, GROUND - 5, B_R * 2 + 20, 5, '#000000');
    ctx.globalAlpha = 1;

    // the mass: rows of stone, lit from the upper left and dark at the foot
    for (let dy = -B_R; dy <= B_R; dy += 2) {
      const w = Math.sqrt(Math.max(0, B_R * B_R - dy * dy)) * 2;
      if (w <= 0) continue;
      const t = (dy + B_R) / (B_R * 2);
      const col = t < 0.16 ? '#7d6a52' : t < 0.42 ? '#6d5a44' : t < 0.74 ? '#5a4834' : '#3a2c1e';
      rect(cx - w / 2, cy + dy, w, 2, col);
    }
    // a chipped path across the face
    for (let i = 0; i < 9; i++) {
      const a = boulder.spin * 0.9 + i * 0.62;
      const rr = B_R * (0.34 + (i % 3) * 0.16);
      rect(cx + Math.cos(a) * rr - 2, cy + Math.sin(a) * rr, 4, 3, '#2a1e15');
    }
    // long cracks, carried round by the roll
    for (let i = 0; i < 4; i++) {
      const a = boulder.spin + i * 1.6;
      for (let k = 1; k <= 6; k++) {
        const rr = B_R * (0.18 + k * 0.11);
        const aa = a + k * 0.10;
        rect(cx + Math.cos(aa) * rr - 1, cy + Math.sin(aa) * rr - 1, 3, 2, '#241a12');
      }
    }
    // grit and chips
    for (let i = 0; i < 16; i++) {
      const a = boulder.spin * 0.75 + i * 0.39;
      const rr = B_R * (0.55 + ((i * 7) % 10) * 0.04);
      rect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 2, 2, i % 3 ? '#8a7452' : '#3a2c1e');
    }
    // moss in the old grooves
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) {
      const a = boulder.spin * 0.6 + i * 1.55;
      rect(cx + Math.cos(a) * B_R * 0.72, cy + Math.sin(a) * B_R * 0.72, 5, 3, '#4a5a32');
    }
    ctx.globalAlpha = 1;
    // its eye: the temple is watching from inside the stone
    rect(cx + 17, cy - 13, 11, 7, '#120c08');
    rect(cx + 18, cy - 12, 9, 5, '#2a1e15');
    ctx.globalAlpha = 0.5 + Math.sin(g.time * 6) * 0.2;
    rect(cx + 21, cy - 11, 5, 3, '#ff6a3a');
    ctx.globalAlpha = 1;
    // dust rolling out under it
    for (let i = 0; i < 6; i++) {
      ctx.globalAlpha = 0.10 + (i % 3) * 0.05;
      const dx = -B_R - 10 - i * 9;
      rect(cx + dx, GROUND - 16 - (i % 3) * 5, 24, 12, '#b08a5a');
      ctx.globalAlpha = 0.10 + (i % 2) * 0.05;
      rect(cx - dx - 4, GROUND - 12 - (i % 2) * 4, 18, 9, '#b08a5a');
    }
    ctx.globalAlpha = 1;
  }

  function drawDoor(g) {
    const plan = g.run && g.run.templePlan;
    if (!plan || plan.used || plan.level !== g.levelIndex) return;
    const x = plan.x, y = g.level.groundY;
    // a stone door that should not be here
    rect(x - 34, y - 104, 68, 104, '#241a12');
    rect(x - 28, y - 98, 56, 98, '#3a2a1c');
    rect(x - 22, y - 92, 44, 92, '#0d0906');
    rect(x - 18, y - 66, 36, 66, '#120c08');
    // carved lintel and one lit seam
    rect(x - 40, y - 112, 80, 10, '#5a4632');
    rect(x - 40, y - 112, 80, 2, '#d8a34a');
    ctx.globalAlpha = 0.25 + Math.sin(g.time * 2.4) * 0.08;
    rect(x - 40, y - 116, 80, 120, '#d8a34a');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 4; i++) rect(x - 16 + i * 10, y - 86 + i * 12, 26, 2, '#2a1e15');
    // the living world does not grow here: a little sand spills out
    rect(x - 14, y - 2, 28, 3, '#8a6a44');
    const p = g.player;
    if (p && !p.dead && Math.abs((p.x + p.w / 2) - x) < 46) {
      text(TOUCH_UI ? 'TAP USE' : '[E] ENTER THE TEMPLE', x, y - 132, 7, '#d8a34a', 'center');
    }
  }

  // the card, drawn large for the reward scene
  function drawCardArt(cx, cy, s) {
    const w = 74 * s, h = 108 * s;
    const x = cx - w / 2, y = cy - h / 2;
    // frame
    rect(x - 3, y - 3, w + 6, h + 6, '#160b1e');
    rect(x, y, w, h, '#3a1a4a');
    rect(x + 2, y + 2, w - 4, h - 4, '#6a2a8a');
    rect(x + 5, y + 5, w - 10, h - 10, '#1b0f26');
    // title bar
    rect(x + 6, y + 6, w - 12, 12 * s, '#3a1a4a');
    // art window: a hand, a grave and an ankh of light
    rect(x + 8, y + 22 * s, w - 16, h - 44 * s, '#120a18');
    ctx.globalAlpha = 0.35;
    rect(x + 10, y + 24 * s, w - 20, h - 48 * s, '#8a5aa8');
    ctx.globalAlpha = 1;
    rect(x + w / 2 - 2 * s, y + 34 * s, 4 * s, 34 * s, '#e8d6ff');
    rect(x + w / 2 - 9 * s, y + 40 * s, 18 * s, 4 * s, '#e8d6ff');
    rect(x + w / 2 - 7 * s, y + 46 * s, 14 * s, 2 * s, '#d8a6ff');
    // the hand that comes back
    rect(x + w / 2 - 8 * s, y + 68 * s, 16 * s, 8 * s, '#cfc2d8');
    for (let i = 0; i < 4; i++) rect(x + w / 2 - 8 * s + i * 4 * s, y + 62 * s, 2 * s, 8 * s, '#cfc2d8');
    // the seal at the foot of the card
    rect(x + 8, y + h - 20 * s, w - 16, 12 * s, '#3a1a4a');
    rect(x + w / 2 - 5 * s, y + h - 15 * s, 10 * s, 3 * s, '#d8a34a');
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (p === (g && g.player)) {
      if (active) {
        drawCourse(g);
        drawBoulder(g);
      } else if (g && g.run && g.level) {
        drawDoor(g);
      }
    }
    baseDrawPlayer(g, p);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g) return;

    // the card on the way out
    if (cine) {
      const k = cine.t;
      ctx.globalAlpha = 0.72;
      rect(0, 0, W, H, '#0a0610');
      ctx.globalAlpha = 1;
      drawCardArt(W / 2, 168, 1.15);
      text('MONSTER REBORN', W / 2, 240, 14, '#d8a6ff', 'center');
      text('A FORBIDDEN CARD  ·  ONE DEATH RETURNED', W / 2, 260, 7, '#8b93a6', 'center');
      if (k > 1.2) text("IT WORKS ON YOU TOO. DON'T ASK QUESTIONS.", W / 2, 276, 7, '#c3cad8', 'center');
    }

    // the resurrection light, only in play: never over a menu or the title
    if (rebornFx && g.mode === 'play') {
      const k = clamp(1 - rebornFx.t / rebornFx.dur, 0, 1);
      const sx = rebornFx.x - g.cam.x;
      ctx.globalAlpha = k * 0.16;
      rect(sx - 58, 0, 116, H, '#8a4ac8');
      ctx.globalAlpha = k * 0.30;
      rect(sx - 24, 0, 48, H, '#d8a6ff');
      ctx.globalAlpha = k * 0.6;
      rect(sx - 2, 0, 4, H, '#f4e8ff');
      ctx.globalAlpha = 1;
      // beside the light, not over the words the player must read
      drawCardArt(clamp(sx + 86, 70, W - 70), 204 - k * 26, 0.66);
    }

    if (!active || !g.player || g.mode !== 'play' || cine) return;

    // the boulder meter, under the banner and clear of the health panel
    const gap = boulder ? Math.max(0, Math.round((g.player.x - boulder.x) / 10)) : 0;
    const left = Math.max(0, Math.round((g.level.exit.x - g.player.x) / 10));
    // the right side is clear of the banner and the health panel
    text('THE TEMPLE', W - 14, 50, 7, '#9a8464', 'right');
    text('EXIT ' + left + 'm', W - 14, 60, 8, '#d8a34a', 'right');
    if (boulder) {
      const close = clamp(1 - gap / 26, 0, 1);
      text('BOULDER ' + gap + 'm', W - 14, 72, 8, close > 0.5 ? '#ff5c3a' : '#c3cad8', 'right');
    }
    if (props && props.warn > 0.03) {
      ctx.globalAlpha = props.warn * (0.20 + Math.sin(g.time * 13) * 0.07);
      rect(0, 0, W, H, '#ff2a1a');
      ctx.globalAlpha = 1;
      if (props.warn > 0.55) text('RUN', W / 2, 96, 14, '#ff5c4a', 'center');
    }
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (rebornFx) {
      rebornFx.t += dt;
      if (rebornFx.t >= rebornFx.dur) rebornFx = null;
    }
    if (cine) {
      cine.t += dt;
      if (g.player) g.player.vx = 0;
      if (cine.t > 3.0 && !cine.fired) {
        cine.fired = true;
        leaveTemple(g);
      }
      baseUpdate(dt);
      return;
    }
    if (active && g && g.player && g.mode === 'play') {
      if (phase === 'explore') exploreStep(g, dt);
      else if (phase === 'chase') chaseStep(g, dt);
    }
    if (!active && g && g.mode === 'play') {
      // one roll for the whole run: is there a stone door in this level?
      if (g.run !== lastRun) { lastRun = g.run; rolled = false; }
      if (!rolled && g.run && g.player && g.level && g.level.def) {
        rolled = true;
        if (Math.random() < ngChance(CHANCE) && !(window.__temple && window.__temple.disabled)) {
          placeDoor(g);
        }
      }
      if (g.run && g.run.templePlan && !g.run.templePlan.used) doorStep(g);
      else if (g.run && g.run.templePlan) g.run.templePlan = null;
    }
    baseUpdate(dt);
  };

  // a death inside the temple is a normal death, back on the real level
  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (!game) { basePlayerDie(game); return; }
    // every fallen knight with a card of their own gets one more breath
    let saved = false;
    for (const p of knights(game)) {
      if (!p || p.rebornLock) continue;
      if (p.hp > 0 && !p.dead) continue;
      if (!hasCard(game, p)) continue;
      if (resurrect(game, p)) saved = true;
    }
    if (saved) return;
    if (active && !leaving) {
      leaving = true;
      leaveTemple(game, true);
      leaving = false;
    }
    basePlayerDie(game);
  };

  // a hit that ends a knight's life is the moment the card answers, in single
  // play and in a party alike: the card belongs to the knight who carries it
  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const hit = baseDamagePlayer(g, dmg, srcX, target);
    if (hit && p && p.hp <= 0 && !p.rebornLock && hasCard(g, p)) {
      resurrect(g, p);
    }
    return hit;
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (active) leaveTemple(GAME, true);
    cine = null;
    rebornFx = null;
    baseLoadLevel(i, fresh);
  };

  window.__temple = {
    chance: CHANCE,
    card: CARD,
    cardName: 'Monster Reborn',
    cardDesc: 'A forbidden card capable of returning the dead to the living. Apparently, it works on you too. Don\'t ask questions.',
    disabled: false,
    get active() { return active; },
    get phase() { return phase; },
    get level() { return GAME.level && GAME.level.def ? GAME.level.def.name : null; },
    get door() { const p = GAME.run && GAME.run.templePlan; return p ? { level: p.level, x: p.x, used: p.used } : null; },
    get boulder() {
      return boulder && GAME.player ? {
        x: Math.round(boulder.x), gap: Math.round(GAME.player.x - boulder.x),
        vx: Math.round(boulder.vx)
      } : null;
    },
    get props() { return props; },
    get exit() { return GAME.level && GAME.level.exit ? GAME.level.exit.x : null; },
    get won() { return won; },
    get cine() { return cine ? cine.t : null; },
    get done() { return !!(GAME.run && GAME.run.templeDone); },
    get wins() { return (GAME.run && GAME.run.templeWins) || 0; },
    get rebornFx() { return rebornFx ? rebornFx.t : null; },
    cardOf: () => cardOf(GAME.run),
    hasCard: (who) => {
      const g = GAME;
      const p = who ? g[who === 1 ? 'player' : 'p' + who] : g.player;
      return !!(p && hasCard(g, p));
    },
    start: () => startTemple(GAME, { force: true }),
    leave: () => leaveTemple(GAME),
    doorStart: () => startTemple(GAME),
    forceDoor: () => { placeDoor(GAME); return GAME.run.templePlan; },
    spring: () => { spring(GAME); return phase; },
    setGap(n) {
      if (!active || !boulder) return false;
      boulder.x = GAME.player.x - n;
      return true;
    },
    catch() {
      if (!active || !boulder) return false;
      boulder.x = GAME.player.x - 40;
      chaseStep(GAME, 1 / 60);
      return true;
    },
    skipCine() { if (cine) cine.t = 3.1; },
    giveCard: (who) => {
      const g = GAME;
      const p = who ? g[who === 1 ? 'player' : 'p' + who] : g.player;
      const run = runOf(g, p);
      if (!run) return false;
      run.inventory.push(cardItem());
      return true;
    },
    kill(who) {
      const g = GAME;
      const p = who ? g[who === 1 ? 'player' : 'p' + who] : g.player;
      if (!p) return false;
      p.iframes = 0;
      p.hp = 0;
      if (typeof playerDie === 'function') playerDie(g);
      return true;
    },
    hurt(n, who) {
      const g = GAME;
      const p = who ? g[who === 1 ? 'player' : 'p' + who] : g.player;
      if (!p) return false;
      p.iframes = 0;
      if (typeof damagePlayer === 'function') damagePlayer(g, n || 10, p.x + 30, p);
      return true;
    },
    reset() {
      active = false; phase = 'idle'; back = null; boulder = null; props = null;
      cine = null; won = false; leaving = false; rolled = false; lastRun = null; rebornFx = null;
    }
  };
})();
