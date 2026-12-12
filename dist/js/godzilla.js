/* Hollow Vigil: The King of Monsters.
   One run in a hundred, the ground starts to shake and something the size of a
   hill comes over the ridge. There is no fight here. The knight runs, the city
   falls down around him, and a helicopter waits at the far end.

   The event is not a boss: Godzilla cannot be hurt, cannot be slowed, and is
   never added to g.boss. He walks behind the street, closer every second. If he
   reaches the knight, the run ends, with one small chance that hell opens
   instead of the death screen. Reach the roof and the scale is yours. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof updatePlayer !== 'function') return;
  if (typeof createBoss !== 'function') return;

  const CHANCE = 0.01;             // one run in a hundred
  const HELL_CHANCE = 0.05;        // of the deaths inside the escape only
  const GROUND = 300;
  const LENS = [420, 380, 460, 360, 500, 400, 440, 380, 480, 420, 460, 380];

  let active = false;
  let back = null;
  let gz = null;                   // the monster behind the street
  let props = null;                // gaps, debris, fires, falling buildings
  let cine = null;
  let story = null;                // the hell arrival lines
  let notice = null;
  let t = 0;
  let won = false;
  let failed = false;
  let state = 'idle';              // starting, chase, charge, beam, recover, escaped, failed
  let beam = null;                 // the locked atomic breath line
  let startT = 0;
  let leaving = false;
  let rolled = false;
  let lastRun = null;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.8, color: color || '#ffb03d' };
  }

  function note(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the journal is optional */ }
  }

  // ---------------------------------------------------------------- the street
  function courseLevel(g) {
    const plats = [{ x: -80, y: -400, w: 80, h: 900, wall: true }];
    const grounds = [];
    const gaps = [];
    const ledges = [];
    let x = 0;
    for (let i = 0; i < LENS.length; i++) {
      // one plain jump at a run carries the knight about 68 px. Every pit is
      // 40, well inside that reach, and the road keeps the room the old, wider
      // pit took: the far edge of every pit, the course length and the chase
      // timing all stay exactly where they were.
      const pit = i < LENS.length - 1 ? 92 + ((i * 37) % 3) * 18 : 0;
      const seg = { x: x, y: GROUND, w: LENS[i] + (pit ? pit - 40 : 0), h: 74, g: true };
      grounds.push(seg);
      plats.push(seg);
      x = seg.x + seg.w;
      if (i < LENS.length - 1) {
        const gap = 40;
        gaps.push({ x: x, w: gap });
        // a broken road slab over some gaps: the safe line, or the fast line
        if (i % 2 === 0) {
          const l = { x: x + 10, y: GROUND - 96, w: gap - 20, h: 12, oneway: true };
          ledges.push(l);
          plats.push(l);
        }
        x += gap;
      }
    }
    const end = x;
    // the roof with the helicopter
    const roof = { x: end + 40, y: GROUND - 10, w: 340, h: 84, g: true };
    grounds.push(roof);
    plats.push(roof);
    const roofTop = { x: end + 120, y: GROUND - 96, w: 200, h: 12, oneway: true };
    plats.push(roofTop);
    plats.push({ x: end + 420, y: -400, w: 80, h: 900, wall: true });

    const deco = [];

    return {
      index: g.levelIndex,
      def: {
        name: 'The King of Monsters',
        sky: ['#1a0e0c', '#4a1e16'],
        far: '#2a1512', mid: '#3a1c16',
        stone: '#4a4038', stoneDark: '#241e1a', top: '#8a7a68',
        accent: '#ff7a3d'
      },
      width: end + 460,
      arenaStart: end + 460,
      arenaW: 100,
      groundY: GROUND,
      plats: plats,
      grounds: grounds,
      deco: deco,
      spawn: { x: 360, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      chestSpots: [],
      enemySpawns: [],
      gate: { x: -600, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      gate2: null,
      gaps: gaps,
      end: end,
      evac: { x: end + 210, y: GROUND - 96 }
    };
  }

  function makeProps(lv) {
    const debris = [];
    // falling rubble: a shadow on the road first, then the stone
    const zones = [700, 1400, 2100, 2800, 3400, 4000, 4600, 5200];
    for (const z of zones) {
      if (z > lv.width - 500) continue;
      debris.push({ zone: z, armed: false, drops: [] });
    }
    const fires = [];
    for (let x = 520; x < lv.width - 400; x += 640) {
      fires.push({ x: x, t: (x % 7) * 0.3, phase: 'off', y: GROUND });
    }
    const towers = [];
    for (let i = 0; i < 16; i++) {
      towers.push({ x: 140 + i * 380 + (i % 3) * 40, w: 64 + (i % 3) * 22, h: 120 + (i % 4) * 46, fall: 0, fell: false });
    }
    return { debris: debris, fires: fires, towers: towers, rubble: [], cracks: [], warn: 0 };
  }

  // ---------------------------------------------------------------- in and out
  function startGz(g, opts) {
    if (active || !g || !g.run || !g.player || !g.level) return false;
    if (window.__godzilla && window.__godzilla.disabled) return false;
    if (g.boss || g.mode !== 'play') return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = courseLevel(g);
    lv.index = back.index;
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
    p.iframes = 1.2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 16;
    active = true;
    won = false;
    failed = false;
    state = 'starting';
    beam = null;
    startT = 0.35;
    leaving = false;
    cine = null;
    story = null;
    notice = null;
    t = 0;
    props = makeProps(lv);
    gz = {
      x: p.x - 300,
      vx: 0,
      face: 1,
      roar: 0,
      step: 0,
      swipe: 2.5,
      mode: 'chase',
      stomp: 1.2,
      attackT: 4.2 + Math.random() * 1.2,
      chargeT: 0,
      beamT: 0,
      recoverT: 0
    };
    if (opts && opts.force) {
      // nothing extra: same event, only started by a developer
    }
    note('godzilla');
    banner('THE GROUND IS SHAKING', 'RUN. DO NOT FIGHT IT.', '#ff7a3d');
    say('bossdie');
    return true;
  }

  function leaveGz(g, silent) {
    if (!active) return false;
    const s = back;
    active = false;
    leaving = false;
    back = null;
    gz = null;
    props = null;
    cine = null;
    beam = null;
    state = 'idle';
    startT = 0;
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
      g.cam.x = clamp(s.cam, 0, Math.max(0, s.level.width - W));
      if (g.mode === 'play') g.mode = 'play';
    }
    g.shake = 0;
    if (!silent) {
      banner(won ? 'THE ROTOR BLADES BITE' : 'THE ROAR FADES', won ? 'THE CITY IS BEHIND YOU  ·  THE SCALE IS YOURS' : 'BACK ON THE ROAD', won ? '#ffd76a' : '#8b93a6');
      say(won ? 'level' : 'die');
    }
    return true;
  }

  // ---------------------------------------------------------------- the scale
  function scaleItem() {
    return {
      uid: 900301, kind: 'armor', rarity: 4, base: 'scale',
      name: "Godzilla's Scale", armor: 15, mana: 8, legend: true, godzilla: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'scale', kind: 'armor', name: "Godzilla's Scale", source: 'THE KING OF MONSTERS',
    desc: 'A plate of the king of monsters. Heavy, warm, and hard to dent.', make: scaleItem
  });

  function giveScale(g) {
    if (!g || !g.run) return false;
    if (g.run.inventory.some(it => it && it.godzilla)) return false;
    const it = scaleItem();
    g.run.inventory.push(it);
    const cur = g.run.equipped && g.run.equipped.armor;
    if (!cur || (cur.armor || 0) <= it.armor) g.run.equipped.armor = it;
    try { refreshStats(); } catch (e) { /* older builds */ }
    return true;
  }

  function finishEscape(g) {
    if (!active || won || failed) return false;
    if (!g || !g.player || g.player.dead || g.player.hp <= 0) return false;
    won = true;
    failed = false;
    state = 'escaped';
    beam = null;
    if (gz) { gz.vx = 0; gz.mode = 'roar'; }
    const first = !(g.run && g.run.godzillaDone);
    if (g.run) {
      g.run.godzillaDone = true;
      if (first) g.run.boons.hp += 10;
    }
    if (first) {
      try { refreshStats(); } catch (e) { /* older builds */ }
      giveScale(g);
      note('godzilla-scale');
    }
    g.player.iframes = Math.max(g.player.iframes || 0, 3.2);
    banner('THE ROTOR BLADES BITE', 'THE CITY FALLS BEHIND YOU', '#ffd76a');
    cine = { t: 0, fired: false };
    g.shake = 18;
    say('bossdie');
    return true;
  }

  // ---------------------------------------------------------------- the death
  function toHell(g) {
    const p = g.player;
    leaving = true;
    leaveGz(g, true);
    // the hell event keeps its own rules: it is only entered here, never rolled
    const ok = !!(window.__hell && window.__hell.enter && window.__hell.enter());
    leaving = false;
    if (!ok) return false;
    story = {
      t: 1.1,
      lines: [
        { who: 'HELL WARDEN', speaker: 'HELL WARDEN', text: '"BACK AGAIN?"' },
        { who: 'THE KNIGHT', speaker: 'THE KNIGHT', text: '"I GOT STEPPED ON."' },
        { who: 'HELL WARDEN', speaker: 'HELL WARDEN', text: '"BY WHOM?"' },
        { who: 'THE KNIGHT', speaker: 'THE KNIGHT', text: '"GODZILLA."' },
        { who: 'HELL WARDEN', speaker: 'HELL WARDEN', text: '"...WHAT THE FUCK IS A GODZILLA?"' }
      ],
      i: 0
    };
    if (p) p.iframes = 2;
    if (g.run) g.run.steppedOn = true;
    note('stepped-on');
    return true;
  }

  // the scale answers a heavy blow with a little of the thing it came from
  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const before = p ? p.hp : 0;
    const hit = baseDamagePlayer(g, dmg, srcX, target);
    if (!hit || !p) return hit;
    const ar = g.run && g.run.equipped && g.run.equipped.armor;
    const lost = before - p.hp;
    if (ar && ar.godzilla && lost >= Math.max(10, p.maxHp * 0.16) && p.scaleRoar !== true) {
      p.scaleRoar = true;
      try { sfx('bossdie'); } catch (e) { /* no audio */ }
      try { floatText(g, p.x + p.w / 2, p.y - 18, 'THE SCALE ROARS', '#9ab0c0', 7); } catch (e) { /* no text */ }
      try { spark(g, p.x + p.w / 2, p.y + p.h / 2, 16, '#9ab0c0', 150, 0.6); } catch (e) { /* no sparks */ }
      g.shake = Math.max(g.shake, 8);
      setTimeout(() => { p.scaleRoar = false; }, 2500);
    }
    return hit;
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (!active || leaving) { basePlayerDie(game); return; }
    // a confirmed escape is already a success; do not turn it into a failure
    if (won) return;
    failed = true;
    won = false;
    state = 'failed';
    beam = null;
    if (gz) { gz.vx = 0; gz.mode = 'idle'; }
    // the monster got him: one death in twenty opens hell instead
    if (Math.random() < HELL_CHANCE && window.__godzilla && !window.__godzilla.noHell) {
      if (toHell(game)) return;
    }
    leaving = true;
    leaveGz(game, true);
    leaving = false;
    basePlayerDie(game);
  };

  // ---------------------------------------------------------------- the beast
  function mouthPos() {
    return { x: gz.x + 78 * (gz.face || 1), y: GROUND - 182 };
  }

  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = dx * dx + dy * dy;
    if (!len) return Math.hypot(px - x1, py - y1);
    let k = ((px - x1) * dx + (py - y1) * dy) / len;
    k = Math.max(0, Math.min(1, k));
    return Math.hypot(px - (x1 + dx * k), py - (y1 + dy * k));
  }

  function beginCharge(g) {
    if (!active || !gz || won || failed || state !== 'chase') return false;
    state = 'charge';
    gz.mode = 'charge';
    gz.chargeT = 1.0;
    gz.vx = 0;
    notice = { text: 'ATOMIC BREATH', color: '#7fd8ff', t: 1.0 };
    g.shake = Math.max(g.shake, 6);
    say('cast');
    return true;
  }

  function fireBeam(g) {
    if (!active || !gz || won || failed) return false;
    const p = g.player;
    if (!p || p.dead) return false;
    const m = mouthPos();
    const tx = p.x + p.w / 2, ty = p.y + p.h / 2;
    const dx = tx - m.x, dy = ty - m.y;
    const len = Math.hypot(dx, dy) || 1;
    const range = Math.min(900, Math.max(260, len));
    beam = {
      x1: m.x, y1: m.y,
      x2: m.x + (dx / len) * range, y2: m.y + (dy / len) * range,
      t: 0, dur: 0.55, width: 18, hit: new Set()
    };
    state = 'beam';
    gz.mode = 'beam';
    gz.beamT = beam.dur;
    gz.vx = 0;
    notice = { text: 'ATOMIC BREATH', color: '#7fd8ff', t: 0.8 };
    g.shake = Math.max(g.shake, 14);
    say('bossdie');
    return true;
  }

  function endBeam() {
    beam = null;
    if (!gz) return;
    gz.mode = 'recover';
    gz.recoverT = 1.1;
    state = 'recover';
  }

  function beamStep(g, dt) {
    if (!beam) { endBeam(); return; }
    beam.t += dt;
    const list = (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
    for (const q of list) {
      if (!q || q.dead || beam.hit.has(q)) continue;
      const cx = q.x + q.w / 2, cy = q.y + q.h / 2;
      if (segDist(cx, cy, beam.x1, beam.y1, beam.x2, beam.y2) <= beam.width / 2 + 6) {
        beam.hit.add(q);
        if (typeof damagePlayer === 'function') damagePlayer(g, 45, beam.x1, q);
        if (!active) return;
      }
    }
    if (beam && beam.t >= beam.dur) endBeam();
  }

  function gzStep(g, dt) {
    const p = g.player;
    if (!p || !gz) return;
    t += dt;
    gz.roar -= dt;
    gz.swipe -= dt;
    gz.stomp -= dt;

    if (state === 'starting') {
      gz.vx = 0;
      startT -= dt;
      if (startT <= 0) { state = 'chase'; gz.mode = 'chase'; }
      return;
    }
    if (state === 'charge') {
      gz.vx = 0;
      gz.chargeT -= dt;
      if (gz.chargeT <= 0) fireBeam(g);
      return;
    }
    if (state === 'beam') {
      gz.vx = 0;
      beamStep(g, dt);
      return;
    }
    if (state === 'recover') {
      gz.vx = 0;
      gz.recoverT -= dt;
      if (gz.recoverT <= 0) {
        state = 'chase';
        gz.mode = 'chase';
        gz.attackT = 4.2 + Math.random() * 1.5;
      }
      return;
    }
    if (state !== 'chase') return;

    // he turns toward the knight and closes the ground between them
    const dx = p.x - gz.x;
    const gap = Math.abs(dx);
    const base = 100 + g.levelIndex * 2;
    const hurry = clamp((gap - 300) * 0.35, 0, 155);
    const speed = base + hurry;
    const dir = dx === 0 ? 0 : (dx > 0 ? 1 : -1);
    if (dir) gz.face = dir;
    gz.vx = dir * speed;
    gz.x = clamp(gz.x + gz.vx * dt, -40, g.level.width - 80);
    gz.step += dt * (2.6 + speed / 90);

    // footfalls
    if (gz.step >= 1) {
      gz.step = 0;
      g.shake = Math.max(g.shake, 5 + Math.random() * 3);
      if (gap < 420) say('hit');
    }
    // a roar that comes closer as he does
    if (gz.roar <= 0) {
      gz.roar = 6.5 + Math.random() * 3;
      if (gap < 520) { say('boss'); g.shake = Math.max(g.shake, 10); }
    }
    // he swipes at the street where the knight was
    if (gz.swipe <= 0) {
      gz.swipe = 7 + Math.random() * 3;
      const bx = clamp(p.x - 60 - Math.random() * 160, 20, g.level.width - 80);
      props.cracks.push({ x: bx, t: 0 });
      for (let i = 0; i < 5; i++) {
        props.rubble.push({
          x: bx + (Math.random() - 0.5) * 120, y: GROUND - 8,
          vy: -140 - Math.random() * 120, vx: (Math.random() - 0.5) * 160, t: 0
        });
      }
      g.shake = Math.max(g.shake, 14);
      say('bossdie');
    }
    // the warning when he is on the knight's heels
    if (gap < 210) props.warn = Math.min(1, props.warn + dt * 2);
    else props.warn = Math.max(0, props.warn - dt * 1.4);

    // the atomic breath: a clear charge, then a locked line
    gz.attackT -= dt;
    if (gz.attackT <= 0) {
      if (gap < 900 && gap > 120) beginCharge(g);
      else gz.attackT = 1.2;
    }

    // caught
    if (gap < 108 && p.y + p.h > GROUND - 70 && !won) {
      p.hp = 0;
      p.dead = false;
      g.shake = 20;
      banner('THE FOOT COMES DOWN', 'THE KING OF MONSTERS HAS YOU', '#ff3a2a');
      if (typeof playerDie === 'function') playerDie(g);
      return;
    }
  }

  // ---------------------------------------------------------------- the course
  function courseStep(g, dt) {
    const p = g.player;
    const lv = g.level;
    // rubble physics
    for (const r of props.rubble) {
      r.t += dt;
      r.vy += 900 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.y > GROUND - 4) { r.y = GROUND - 4; r.vy = 0; r.vx *= 0.4; }
    }
    props.rubble = props.rubble.filter(r => r.t < 3.5);
    for (const c of props.cracks) c.t += dt;
    props.cracks = props.cracks.filter(c => c.t < 5);

    // falling debris near the knight
    for (const z of props.debris) {
      if (!z.armed && p.x > z.zone - 380 && p.x < z.zone + 60) {
        z.armed = true;
        for (let i = 0; i < 4; i++) {
          const drop = { x: clamp(z.zone + (i - 1.5) * 60, 40, lv.width - 80), y: -30 - i * 20, vy: 120, tell: 0.55 + i * 0.12, live: false, dead: false };
          z.drops.push(drop);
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
        const list = (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
        let struck = false;
        for (const q of list) {
          if (!q || q.dead) continue;
          if (q.x < d.x + 16 && q.x + q.w > d.x - 16 && q.y < d.y + 20 && q.y + q.h > d.y - 20) {
            if (typeof damagePlayer === 'function') damagePlayer(g, 14 + g.levelIndex, d.x, q);
            struck = true;
          }
        }
        if (struck) {
          d.dead = true;
          for (let i = 0; i < 6; i++) props.rubble.push({ x: d.x, y: d.y, vy: -120 - Math.random() * 80, vx: (Math.random() - 0.5) * 140, t: 0 });
        }
        if (d.y > GROUND - 6) {
          d.dead = true;
          g.shake = Math.max(g.shake, 6);
          for (let i = 0; i < 5; i++) props.rubble.push({ x: d.x + (Math.random() - 0.5) * 30, y: GROUND - 8, vy: -100 - Math.random() * 90, vx: (Math.random() - 0.5) * 130, t: 0 });
        }
      }
    }

    // gas fires along the road
    for (const f of props.fires) {
      f.t += dt;
      if (f.phase === 'off') {
        if (f.t > 5.5) { f.phase = 'warn'; f.t = 0; }
      } else if (f.phase === 'warn') {
        if (f.t > 0.6) { f.phase = 'on'; f.t = 0; say('cast'); }
      } else if (f.phase === 'on') {
        const list = (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
        for (const q of list) {
          if (!q || q.dead || q.iframes > 0) continue;
          if (Math.abs(q.x + q.w / 2 - f.x) < 26 && q.y + q.h > GROUND - 70) {
            if (typeof damagePlayer === 'function') damagePlayer(g, 16, f.x, q);
          }
        }
        if (f.t > 1.1) { f.phase = 'off'; f.t = 0; }
      }
    }

    // buildings come down behind the knight
    for (const tw of props.towers) {
      if (tw.fell) {
        if (tw.fall < 1) tw.fall = Math.min(1, tw.fall + dt * 0.9);
        continue;
      }
      if (p.x > tw.x + 120) {
        tw.fell = true;
        tw.fall = 0;
        g.shake = Math.max(g.shake, 12);
        for (let i = 0; i < 8; i++) props.rubble.push({ x: tw.x + Math.random() * tw.w, y: GROUND - 10 - Math.random() * tw.h, vy: -60 - Math.random() * 100, vx: (Math.random() - 0.5) * 180, t: 0 });
        say('bossdie');
      }
    }

    // fell in a hole
    if (p.y > H + 60) {
      p.hp = 0;
      if (typeof playerDie === 'function') playerDie(g);
      return;
    }

    // the roof: only a living knight who reaches it completes the event
    if (!won && !failed && !p.dead && p.hp > 0 && p.x > lv.evac.x - 60) finishEscape(g);
  }

  // ---------------------------------------------------------------- art
  function drawGodzilla(g) {
    // he lives in the same world as the knight, so his body and his beam agree
    const sx = gz.x;
    const feet = GROUND;
    const hide = '#46523c';
    const hideD = '#283024';
    const hideL = '#71835f';
    const plate = '#8fb6c8';
    const plateL = '#e0f6ff';
    const charging = gz.mode === 'charge' || gz.mode === 'beam';
    const eye = charging ? '#8fe8ff' : (gz.mode === 'roar' ? '#ff5c2b' : '#ffe27a');
    const walk = Math.sin(t * (2 + gz.vx / 140)) * 3;
    const roar = gz.mode === 'roar';

    const face = gz.face || 1;
    ctx.save();
    ctx.translate(sx, feet);
    ctx.scale(0.62 * face, 0.62);

    // ---- tail: eight segments sweeping left along the ground
    for (let i = 0; i < 8; i++) {
      const tx = -8 - i * 13;
      const ty = -96 + i * 7 + Math.sin(t * 1.8 + i * 0.5) * (1 + i * 0.7);
      const w = 16 - i * 1.4;
      rect(tx, ty, w + 8, w, i % 2 ? hide : hideD);
    }
    // ---- legs
    rect(14, -118 + walk, 30, 118, hideD);
    rect(54, -118 - walk, 30, 118, hideD);
    rect(8, -16 + walk, 40, 16, hide);
    rect(52, -16 - walk, 40, 16, hide);
    for (let i = 0; i < 3; i++) {
      rect(4 + i * 13, -8 + walk, 9, 8, '#c8c2a8');
      rect(50 + i * 13, -8 - walk, 9, 8, '#c8c2a8');
    }
    // ---- body: barrel chest, narrow waist
    rect(2, -236, 92, 60, hide);
    rect(6, -196, 84, 46, hide);
    rect(10, -156, 74, 40, hideD);
    rect(2, -236, 92, 5, hideL);
    // chest plates
    for (let i = 0; i < 3; i++) rect(18, -222 + i * 17, 46, 3, hideL);
    // ---- arms
    rect(-10, -224, 22, 52, hide);
    rect(-8, -178, 26, 18, hideD);
    for (let i = 0; i < 3; i++) rect(-12 + i * 10, -162, 6, 12, '#c8c2a8');
    rect(84, -220, 18, 46, hide);
    // ---- neck and head, snout to the right
    rect(30, -286, 44, 56, hide);
    rect(30, -286, 44, 4, hideL);
    rect(44, -322, 72, 42, hide);
    rect(44, -322, 72, 5, hideL);
    // brow
    rect(86, -310, 26, 6, hideD);
    // muzzle and jaw
    rect(110, -304, 30, 20, hide);
    rect(110, -304, 30, 4, hideL);
    const jaw = roar ? 14 : 3;
    rect(96, -284 - jaw, 36, jaw + 4, hideD);
    for (let i = 0; i < 6; i++) {
      rect(100 + i * 5, -286, 3, 5, '#efe6cc');
      rect(101 + i * 5, -282 + jaw - 2, 3, 4, '#efe6cc');
    }
    // eye with a glow
    ctx.globalAlpha = 0.3 + Math.sin(t * 6) * 0.1;
    rect(90, -318, 36, 24, eye);
    ctx.globalAlpha = 1;
    rect(96, -310, 16, 9, eye);
    rect(99, -308, 5, 4, '#ffffff');
    // ---- dorsal plates: seven stepped spikes down the spine
    for (let i = 0; i < 7; i++) {
      const py = -318 + i * 26;
      const ph = 26 - i * 2;
      const bx = 26 - i * 2;
      rect(bx, py, 12, ph, plate);
      rect(bx + 4, py - 6, 8, ph, plate);
      rect(bx + 8, py - 2, 4, ph, plateL);
    }
    // throat light when he roars
    if (roar) {
      ctx.globalAlpha = 0.45;
      rect(96, -292, 34, 22, '#ff7a3d');
      ctx.globalAlpha = 1;
    }
    // blue atomic charge: mouth, throat and dorsal plates
    if (charging) {
      const pulse = 0.55 + Math.sin(t * 18) * 0.25;
      ctx.globalAlpha = pulse;
      rect(112, -300, 34, 24, '#2f9fe0');
      rect(120, -296, 20, 16, '#8fe8ff');
      rect(126, -294, 10, 10, '#ffffff');
      for (let i = 0; i < 7; i++) {
        const py = -318 + i * 26;
        rect(26 - i * 2, py, 12, 26 - i * 2, '#5fc8ff');
      }
      ctx.globalAlpha = 1;
      try { hvGlow(78 * face, -182, 34, '#5fc8ff', 0.45); } catch (e) { /* no glow */ }
    }
    ctx.restore();

    // embers drifting off him
    for (let i = 0; i < 8; i++) {
      const ex = sx - 60 + ((t * 40 + i * 37) % 150);
      const ey = 300 - ((t * 30 + i * 53) % 220);
      rect(ex, ey, 2, 2, '#ff9a5c');
    }
  }

  function drawBeam() {
    if (!beam) return;
    const flicker = 0.82 + Math.sin(t * 42) * 0.18;
    ctx.save();
    ctx.globalAlpha = 0.22 * flicker;
    ctx.strokeStyle = '#2f9fe0';
    ctx.lineWidth = beam.width + 16;
    ctx.beginPath(); ctx.moveTo(beam.x1, beam.y1); ctx.lineTo(beam.x2, beam.y2); ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#5fc8ff';
    ctx.lineWidth = beam.width;
    ctx.beginPath(); ctx.moveTo(beam.x1, beam.y1); ctx.lineTo(beam.x2, beam.y2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#e8ffff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(beam.x1, beam.y1); ctx.lineTo(beam.x2, beam.y2); ctx.stroke();
    ctx.restore();
    // impact bloom at the locked end of the beam
    ctx.globalAlpha = 0.35 * flicker;
    rect(beam.x2 - 22, beam.y2 - 22, 44, 44, '#2f9fe0');
    ctx.globalAlpha = 0.8;
    rect(beam.x2 - 10, beam.y2 - 10, 20, 20, '#8fe8ff');
    ctx.globalAlpha = 1;
    rect(beam.x2 - 4, beam.y2 - 4, 8, 8, '#ffffff');
  }

  function drawAim(g) {
    if (!gz || !g.player) return;
    const m = mouthPos();
    const p = g.player;
    ctx.save();
    ctx.globalAlpha = 0.18 + Math.sin(t * 20) * 0.08;
    ctx.strokeStyle = '#5fc8ff';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(p.x + p.w / 2, p.y + p.h / 2); ctx.stroke();
    ctx.restore();
  }

  function drawCourse(g) {
    const lv = g.level;
    // smoke and fire on the horizon
    ctx.globalAlpha = 0.35;
    rect(0, 0, W, H, '#2a0e08');
    ctx.globalAlpha = 1;
    // ruined towers falling behind
    for (const tw of props.towers) {
      const tilt = tw.fell ? tw.fall * 0.55 : 0;
      ctx.save();
      ctx.translate(tw.x, GROUND);
      ctx.rotate(-tilt);
      rect(0, -tw.h, tw.w, tw.h, '#2a1c16');
      rect(0, -tw.h, tw.w, 5, '#3a2a20');
      for (let wy = -tw.h + 14; wy < -14; wy += 22) {
        for (let wx = 8; wx < tw.w - 10; wx += 18) {
          if ((wx + wy) % 44 === 0) continue;
          rect(wx, wy, 7, 9, tw.fell ? '#120c08' : '#6a4a2a');
        }
      }
      ctx.restore();
    }
    // cracks in the road
    for (const c of props.cracks) {
      const k = Math.min(1, c.t * 2);
      ctx.globalAlpha = 0.7;
      for (let i = 0; i < 5; i++) rect(c.x - 40 + i * 20, GROUND - 4 - (i % 2) * 3, 6, 3, '#120c08');
      ctx.globalAlpha = 1;
      if (k < 1) { ctx.globalAlpha = 0.25; rect(c.x - 40, GROUND - 26, 80, 22, '#ff7a3d'); ctx.globalAlpha = 1; }
    }
    // debris shadows
    for (const z of props.debris) {
      for (const d of z.drops) {
        if (d.dead) continue;
        if (!d.live) {
          ctx.globalAlpha = 0.25 + Math.sin(t * 20) * 0.1;
          rect(d.x - 12, GROUND - 4, 24, 4, '#ff3a2a');
          ctx.globalAlpha = 1;
        }
      }
    }
    // fires
    for (const f of props.fires) {
      if (f.phase === 'warn') {
        ctx.globalAlpha = 0.3 + Math.sin(t * 22) * 0.15;
        rect(f.x - 10, GROUND - 6, 20, 6, '#ff3a2a');
        ctx.globalAlpha = 1;
      } else if (f.phase === 'on') {
        for (let i = 0; i < 7; i++) {
          const h = 20 + Math.sin(t * 14 + i) * 8;
          rect(f.x - 8 + i * 2, GROUND - h, 4, h, i % 2 ? '#ffd76a' : '#ff7a3d');
        }
        ctx.globalAlpha = 0.2;
        rect(f.x - 24, GROUND - 60, 48, 60, '#ffb03d');
        ctx.globalAlpha = 1;
      }
    }
    // rubble
    for (const r of props.rubble) rect(r.x, r.y, 5, 5, '#6a5a4a');
    // and the reason for all of it
    if (gz) drawGodzilla(g);
    if (gz && gz.mode === 'charge') drawAim(g);
    if (beam) drawBeam();
    // the roof and the helicopter
    const ex = lv.evac.x;
    rect(ex - 60, GROUND - 96, 200, 10, '#3a3a44');
    rect(ex - 40, GROUND - 88, 160, 6, '#2a2a32');
    // rotor
    rect(ex - 30, GROUND - 150, 140, 4, '#8a8a96');
    for (let i = 0; i < 6; i++) {
      const a = t * 16 + i;
      rect(ex + 38 + Math.cos(a) * 54, GROUND - 148 + Math.sin(a) * 4, 18, 3, '#c8ccd8');
    }
    // cabin
    rect(ex - 10, GROUND - 146, 96, 46, '#2f3a44');
    rect(ex, GROUND - 140, 60, 26, '#8fd8ea');
    rect(ex - 18, GROUND - 130, 12, 20, '#2f3a44');
    rect(ex + 84, GROUND - 138, 26, 8, '#2f3a44');
    // skids
    rect(ex + 4, GROUND - 100, 70, 4, '#7a7a86');
    // flare
    ctx.globalAlpha = 0.4 + Math.sin(t * 9) * 0.2;
    rect(ex + 40, GROUND - 160, 8, 8, '#7dff8a');
    ctx.globalAlpha = 1;
    text('EVAC', ex + 38, GROUND - 166, 7, '#7dff8a', 'center');
  }

  function drawCine(g) {
    if (!cine) return;
    const k = cine.t;
    if (k < 0.8) {
      ctx.globalAlpha = 0.7;
      rect(0, 0, W, H, '#0a0604');
      ctx.globalAlpha = 1;
      text('THE ROTOR BLADES BITE', W / 2, H / 2 - 14, 11, '#ffd76a', 'center');
    } else if (k < 1.8) {
      ctx.globalAlpha = 0.55;
      rect(0, 0, W, H, '#0a0604');
      ctx.globalAlpha = 1;
      text('THE KING OF MONSTERS ROARS', W / 2, H / 2 - 16, 11, '#ff7a3d', 'center');
      text('THE CITY GOES DOWN BEHIND YOU', W / 2, H / 2 + 4, 8, '#c3cad8', 'center');
    } else {
      ctx.globalAlpha = 0.75;
      rect(0, 0, W, H, '#0a0604');
      ctx.globalAlpha = 1;
      text('ESCAPED', W / 2, H / 2 - 10, 16, '#ffd76a', 'center');
      text("GODZILLA'S SCALE", W / 2, H / 2 + 14, 8, '#c3cad8', 'center');
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (active && props) drawCourse(g);
    baseDrawPlayer(g, p);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (story) {
      const line = story.lines[story.i];
      if (line) {
        text(line.who + ':', W / 2, 112, 7, line.who === 'THE KNIGHT' ? '#8fe8ff' : '#ff7a3d', 'center');
        text(line.text, W / 2, 130, 9, '#e8e8f0', 'center');
      }
    }
    if (!active || !g || !g.player) return;
    drawCine(g);
    if (props && props.warn > 0.05) {
      ctx.globalAlpha = props.warn * (0.22 + Math.sin(t * 12) * 0.08);
      rect(0, 0, W, H, '#ff2a1a');
      ctx.globalAlpha = 1;
      text('TOO CLOSE', W / 2, 52, 10, '#ff5c4a', 'center');
    }
    const gap = Math.round(Math.abs(g.player.x - (gz ? gz.x : 0)) / 10);
    text('THE KING  ' + gap + 'm', 12, 44, 7, '#ffb03d');
    if (notice) {
      notice.t -= 1 / 60;
      text(notice.text, W / 2, 120, 9, notice.color, 'center');
      if (notice.t <= 0) notice = null;
    }
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (story) {
      story.t -= dt;
      if (story.t <= 0) {
        story.i++;
        story.t = 2.2;
        if (story.i >= story.lines.length) story = null;
        else say('cast');
      }
    }
    if (!active) {
      // one roll for the whole run, at the first quiet moment of play
      if (g && g.run !== lastRun) { lastRun = g.run; rolled = false; }
      if (!rolled && g && g.run && g.player && g.mode === 'play' && !g.boss && g.level && g.level.def) {
        rolled = true;
        if (Math.random() < ngChance(CHANCE) && !(window.__godzilla && window.__godzilla.disabled)) startGz(g);
      }
    } else if (g && g.player) {
      if (cine) {
        cine.t += dt;
        g.player.vx = 0;
        if (cine.t > 3.2 && !cine.fired) { cine.fired = true; leaveGz(g); }
        baseUpdate(dt);
        return;
      }
      courseStep(g, dt);
      if (!active) { baseUpdate(dt); return; }
      gzStep(g, dt);
      if (!active) { baseUpdate(dt); return; }
      if (Math.random() < 0.02) {
        props.rubble.push({ x: g.player.x + 120 + Math.random() * 200, y: GROUND - 60 - Math.random() * 60, vy: -20, vx: -40, t: 0 });
      }
    }
    baseUpdate(dt);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    active = false;
    back = null;
    gz = null;
    props = null;
    cine = null;
    story = null;
    beam = null;
    state = 'idle';
    won = false;
    failed = false;
    startT = 0;
    baseLoadLevel(i, fresh);
  };

  window.__godzilla = {
    chance: CHANCE,
    hellChance: HELL_CHANCE,
    forceHell: false,
    noHell: false,
    disabled: false,
    get active() { return active; },
    get state() { return state; },
    get failed() { return failed; },
    get beam() { return beam ? { t: beam.t, dur: beam.dur, width: beam.width, x1: beam.x1, y1: beam.y1, x2: beam.x2, y2: beam.y2 } : null; },
    get notice() { return notice ? { text: notice.text, t: notice.t } : null; },
    get boss() { return null; },
    get back() { return back ? { index: back.index, x: back.x, y: back.y } : null; },
    get level() { return GAME.level && GAME.level.def && GAME.level.def.name; },
    get cine() { return cine ? cine.t : null; },
    get won() { return won; },
    get story() { return story ? story.i : null; },
    get lines() { return story ? story.lines.map(l => l.speaker + ': ' + l.text).join(' | ') : null; },
    get storyActive() { return !!story; },
    get monster() { return gz ? { x: Math.round(gz.x), gap: Math.round(Math.abs(GAME.player.x - gz.x)), vx: Math.round(gz.vx) } : null; },
    get props() { return props; },
    get scale() { return !!(GAME.run && GAME.run.inventory.some(it => it && it.godzilla)); },
    get done() { return !!(GAME.run && GAME.run.godzillaDone); },
    start() { return startGz(GAME, { force: true }); },
    leave() { return leaveGz(GAME); },
    catch() {
      if (!active || !gz) return false;
      const g = GAME;
      state = 'chase';
      gz.mode = 'chase';
      startT = 0;
      gz.x = g.player.x - 40;
      gzStep(g, 1 / 60);
      return true;
    },
    charge() { return beginCharge(GAME); },
    fire() { return fireBeam(GAME); },
    skipCine() { if (cine) cine.t = 3.3; },
    setGap(n) {
      if (!active || !gz) return false;
      gz.x = GAME.player.x - n;
      return true;
    },
    kill() { if (active) { GAME.player.hp = 0; playerDie(GAME); } },
    hurt(n) {},
    reset() { active = false; back = null; gz = null; props = null; cine = null; story = null; beam = null; state = 'idle'; won = false; failed = false; startT = 0; rolled = false; }
  };
})();
