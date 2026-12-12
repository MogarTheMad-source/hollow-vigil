/* Hollow Vigil: hell.
   One death in a hundred drops the knight into hell instead of the usual
   restart. It is a dark, burning level: cut through the demons, cross the
   lava, and reach the sealed gate. The Hell Warden guards it. Kill it and the
   gate opens; step into the portal and you wake on level 3 with the run
   (gold, gear and boons) still yours. Fall in hell and the normal death takes
   over, with your gear left where you died. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof playerDie !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof loadLevel !== 'function') return;

  const CHANCE = 0.01;        // one death in a hundred
  const EXIT_LEVEL = 2;       // level 3
  const WIDTH = 2800;
  const ARENA = 2120;         // the gate arena starts here
  const PORTAL_X = 2690;      // the way out
  const GROUND = 300;

  let hell = false;           // in the pit
  let back = null;            // the level the knight fell on
  let bossSeen = false;       // the warden has been announced
  let journalAdded = false;
  let fire = [];              // apocalypse pillars { x, t }
  let waves = [];             // extra demon groups { x, n, tier, fired }
  let fireTimer = 0;          // phase two floor fire

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 4.2, color: c || '#ff5c2b' };
  }

  function box(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ---------------------------------------------------------------- the pit
  function wardenDef(g) {
    const i = (g && g.levelIndex) || 0;
    return {
      name: 'The Hell Warden',
      ai: 'warden',
      color: '#ff5c2b',
      hp: 640 + i * 30,
      dmg: 17 + i,
      w: 64, h: 78,
      x: ARENA + 150, y: GROUND - 78,
      warden: true
    };
  }

  function pitLevel(g) {
    const ground = { x: 0, y: GROUND, w: WIDTH, h: 74, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      ground,
      { x: 300, y: 258, w: 96, h: 14, oneway: true },
      { x: 470, y: 232, w: 84, h: 14, oneway: true },
      { x: 760, y: 250, w: 104, h: 14, oneway: true },
      { x: 1010, y: 226, w: 92, h: 14, oneway: true },
      { x: 1290, y: 254, w: 110, h: 14, oneway: true },
      { x: 1540, y: 230, w: 96, h: 14, oneway: true },
      { x: 1810, y: 252, w: 104, h: 14, oneway: true },
      { x: 2020, y: 226, w: 88, h: 14, oneway: true },
      { x: ARENA + 120, y: 236, w: 92, h: 14, oneway: true },
      { x: ARENA + 400, y: 214, w: 96, h: 14, oneway: true },
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    const deco = [];
    for (let x = 120; x < WIDTH; x += 190) {
      deco.push({ x, type: 'pillar', h: 110 + (x % 90), w: 26 });
    }
    // lava sits on the floor: jump it or burn
    const lava = [
      { x: 600, y: GROUND, w: 96 },
      { x: 1150, y: GROUND, w: 120 },
      { x: 1700, y: GROUND, w: 88 }
    ];
    return {
      index: GAME.levelIndex,
      def: {
        name: 'Hell',
        sky: ['#2a0806', '#080202'],
        far: '#1a0605', mid: '#2a0b08',
        stone: '#4a2420', stoneDark: '#2a1210', top: '#8a4a3a',
        accent: '#ff5c2b'
      },
      width: WIDTH, arenaStart: ARENA, arenaW: WIDTH - ARENA, groundY: GROUND,
      plats, grounds: [ground], deco, lava,
      spawn: { x: 56, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: -600, y: GROUND - 78 },   // the real way out is drawn below
      gateOpen: false,
      boss: wardenDef(g)
    };
  }

  function demon(kind, x, lv, g, tier) {
    const e = createEnemy(kind, x, lv.groundY, g.levelIndex);
    e.demon = true;
    const k = 1 + (tier || 0) * 0.18;
    e.hp = Math.round(e.hp * 1.2 * k);
    e.maxHp = e.hp;
    e.dmg = Math.round(e.dmg * 1.15 * k);
    e.gold = 6 + g.levelIndex + (tier || 0) * 2;
    e.color = '#6a1812';
    e.accent = '#ff5c2b';
    return e;
  }

  function demons(lv, g) {
    const spots = [
      { x: 300, kind: 'husk', tier: 0 },
      { x: 430, kind: 'cultist', tier: 0 },
      { x: 560, kind: 'husk', tier: 0 },
      { x: 720, kind: 'bat', tier: 1 },
      { x: 860, kind: 'brute', tier: 1 },
      { x: 1000, kind: 'cultist', tier: 1 },
      { x: 1240, kind: 'husk', tier: 2 },
      { x: 1380, kind: 'bat', tier: 2 },
      { x: 1520, kind: 'brute', tier: 2 },
      { x: 1660, kind: 'cultist', tier: 2 },
      { x: 1860, kind: 'husk', tier: 3 },
      { x: 1980, kind: 'brute', tier: 3 }
    ];
    return spots.map(s => demon(s.kind, s.x, lv, g, s.tier));
  }

  function startHell(g) {
    if (hell || !g || !g.run || !g.player || !g.level) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x
    };
    const lv = pitLevel(g);
    lv.index = back.index;
    g.level = lv;
    g.enemies = demons(lv, g);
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
    p.iframes = 1.5;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    g.run.flasks = g.run.maxFlasks;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    if (g.run.goldBoost) delete g.run.goldBoost;   // the bonus ends at death
    hell = true;
    bossSeen = false;
    fire = [];
    fireTimer = 0;
    waves = [
      { x: 780, n: 2, tier: 1, fired: false },
      { x: 1330, n: 3, tier: 2, fired: false },
      { x: 1830, n: 2, tier: 3, fired: false }
    ];
    addJournal();
    banner('"WELL. THIS IS UNFORTUNATE."', 'HELL  ·  THE GATE IS SEALED  ·  KILL THE WARDEN', '#ff5c2b');
    say('bossdie');
    return true;
  }

  function leaveHell(g) {
    if (!hell) return false;
    hell = false;
    back = null;
    fire = [];
    waves = [];
    loadLevel(EXIT_LEVEL, true);
    const p = g.player;
    if (p) p.iframes = 1.5;
    banner('"VISITED HELL. TERRIBLE ACCOMMODATIONS. FIVE STARS FOR THE ENTERTAINMENT."',
      'OUT OF HELL  ·  YOU WAKE ON LEVEL 3  ·  YOUR GEAR IS STILL YOURS', '#ffd76a');
    say('level');
    return true;
  }

  // in hell the death is real again: put the knight back on the level he fell
  // on, so the gear drops where it is reachable
  function backToFall(g) {
    const s = back;
    hell = false;
    back = null;
    fire = [];
    waves = [];
    if (!s) return;
    const p = g.player;
    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies;
    g.corpses = s.corpses;
    g.projectiles = [];
    g.particles = [];
    if (p) {
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
    }
    g.cam.x = s.cam;
  }

  // ---------------------------------------------------------------- reward
  function hellBlade() {
    return {
      uid: ITEM_UID++, kind: 'weapon', rarity: 4, base: 'hellfire',
      name: 'Hellfire Blade', dmg: 26, spd: 0.92, reach: 1.05, keepsake: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'hellfire', kind: 'weapon', name: 'Hellfire Blade', source: 'HELL GATE',
    desc: 'The warden blade. It is warm to the touch and hums when it cuts.', make: hellBlade
  });

  function giveReward(g) {
    const run = g && g.run;
    if (!run) return;
    if (!run.hellWarden) {
      run.hellWarden = true;
      const blade = hellBlade();
      run.inventory.push(blade);
      if (!run.equipped.weapon || (run.equipped.weapon.dmg || 0) < blade.dmg) run.equipped.weapon = blade;
      try { refreshStats(); } catch (e) { /* ignore */ }
      if (typeof floatText === 'function' && g.player) {
        floatText(g, g.player.x + g.player.w / 2, g.player.y - 20, 'HELLFIRE BLADE', '#ff8a3d', 8);
      }
    } else {
      run.gold += 80;
    }
  }

  function addJournal() {
    if (journalAdded) return;
    const j = window.__journal;
    if (!j || !j.entries) return;
    journalAdded = true;
    if (j.entries.some(e => e && e.id === 'hellwarden')) return;
    j.entries.push({
      id: 'hellwarden', cat: 'eventbosses', title: 'THE HELL WARDEN',
      text: 'The gate at the end of hell had a keeper. It had a hammer, a temper and a great many teeth. I took its gate, its hammer and its blade, and left it the teeth.',
      check: g => !!(g && g.run && g.run.hellWarden)
    });
  }

  // ---------------------------------------------------------------- the roll
  function canRoll() {
    if (window.__hell && window.__hell.disabled) return false;
    if (window.__pirates && window.__pirates.active) return false;
    if (window.__rift && window.__rift.active) return false;
    if (window.__past && window.__past.active) return false;
    if (window.__hunter && window.__hunter.active) return false;
    if (window.__valhalla) {
      if (window.__valhalla.stage) return false;
      if (window.__valhalla.buff > 0) return false;   // that death clears the buff
    }
    return true;
  }

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (hell) {
      backToFall(game);
      basePlayerDie(game);
      return;
    }
    if (game && game.mode === 'play' && canRoll() && Math.random() < ngChance(CHANCE)) {
      if (startHell(game)) return;
    }
    basePlayerDie(game);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    hell = false;
    back = null;
    fire = [];
    waves = [];
    baseLoadLevel(i, fresh);
  };

  // ---------------------------------------------------------------- the warden
  function spawnPillars(g, n) {
    const lv = g.level;
    const p = g.player;
    for (let k = 0; k < n; k++) {
      let x = lv.arenaStart + 40 + Math.random() * (lv.width - lv.arenaStart - 120);
      if (p && Math.abs(x - (p.x + p.w / 2)) < 26) x += 70;   // never under the knight
      fire.push({ x, t: 0 });
    }
    say('boss');
  }

  function hellParty(g) {
    return (window.__party && window.__party.alive) ? window.__party.alive(g) : [g.player, g.p2].filter(Boolean);
  }

  function wardenAI(g, b, dt) {
    const p = (typeof nearestPlayer === 'function' ? nearestPlayer(g, b.x) : g.player) || g.player;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const fast = b.enraged;
    switch (b.state) {
      case 'idle':
        b.face = sign(dx);
        b.vx = approach(b.vx, b.face * (fast ? 64 : 44), 420 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          b.face = sign(dx);
          const roll = Math.random();
          b.next = adx < 120 ? 'slam'
            : roll < 0.32 ? 'barrage'
              : roll < 0.6 ? 'charge'
                : roll < 0.82 ? 'slam' : 'summon';
          if (fast && Math.random() < 0.3) b.next = 'apocalypse';
          b.dur = fast ? 0.34 : 0.55;
          setBoss(b, 'tell');
        }
        break;
      case 'tell':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.55)) {
          if (b.next === 'slam') {
            setBoss(b, 'slam');
            b.vy = -430;
            b.vx = clamp(dx * 1.6, -260, 260);
          } else if (b.next === 'charge') {
            setBoss(b, 'charge');
            b.vx = b.face * (fast ? 470 : 400);
            say('swing');
          } else if (b.next === 'barrage') {
            setBoss(b, 'barrage');
          } else if (b.next === 'summon') {
            setBoss(b, 'summon');
          } else {
            setBoss(b, 'apocalypse');
          }
        }
        break;
      case 'slam':
        if (b.onGround && b.t > 0.18) {
          g.shake = 10;
          say('boss');
          spark(g, b.x + b.w / 2, b.y + b.h, 20, '#ff8a3d', 190, 0.5);
          for (const dir of [-1, 1]) {
            g.projectiles.push({
              x: b.x + b.w / 2, y: g.level.groundY - 8,
              vx: dir * 300, vy: 0, r: 7,
              dmg: b.dmg * 0.7, color: '#ff7a3d', team: 'enemy',
              life: 2.2, kind: 'wave', solid: false, homing: 0, grav: 0, t: 0, dead: false
            });
          }
          setBoss(b, 'rec');
          b.dur = fast ? 0.4 : 0.7;
        }
        break;
      case 'barrage': {
        const n = fast ? 5 : 3;
        if (b.fired < n && b.t > 0.18 + b.fired * 0.16) {
          const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h * 0.4), (p.x + p.w / 2) - (b.x + b.w / 2));
          const a = ang + (b.fired - (n - 1) / 2) * 0.12;
          bossProj(g, b, Math.cos(a) * 230, Math.sin(a) * 230, 6, 0.8, '#ff8a3d', { solid: true, life: 4 });
          say('cast');
          b.fired++;
        }
        if (b.t > 0.3 + n * 0.16) { setBoss(b, 'rec'); b.dur = fast ? 0.35 : 0.6; }
        break;
      }
      case 'charge':
        if (b.t < 0.7) {
          const hb = { x: b.x - 6, y: b.y, w: b.w + 12, h: b.h };
          for (const q of hellParty(g)) {
            if (q && !q.dead && overlap(hb, q)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
          }
        } else {
          setBoss(b, 'rec');
          b.dur = fast ? 0.4 : 0.7;
          b.vx *= 0.2;
        }
        break;
      case 'summon':
        if (!b.did) {
          b.did = true;
          const n = fast ? 3 : 2;
          for (let k = 0; k < n; k++) {
            const e = demon(k % 2 ? 'cultist' : 'husk', b.x + (k - 1) * 46, g.level, g, 2);
            e.state = 'idle';
            g.enemies.push(e);
            spark(g, e.x + e.w / 2, e.y + e.h / 2, 12, '#ff5c2b', 120, 0.5);
          }
          say('boss');
        }
        if (b.t > 0.8) { setBoss(b, 'rec'); b.dur = fast ? 0.4 : 0.7; }
        break;
      case 'apocalypse':
        if (!b.did) {
          b.did = true;
          spawnPillars(g, fast ? 5 : 4);
          g.shake = 8;
        }
        if (b.t > 1.1) { setBoss(b, 'rec'); b.dur = fast ? 0.4 : 0.7; }
        break;
      case 'rec':
        b.vx = approach(b.vx, 0, 700 * dt);
        if (b.t > (b.dur || 0.6)) {
          setBoss(b, 'idle');
          b.cool = fast ? rand(0.5, 1.0) : rand(1.1, 1.8);
        }
        break;
    }
  }
  if (typeof BOSS_AI === 'object' && BOSS_AI) BOSS_AI.warden = wardenAI;

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    if (b && b.warden) {
      baseBossDie(g, b);
      if (g.level) g.level.gateOpen = true;
      giveReward(g);
      addJournal();
      banner('"MANAGEMENT HAS BEEN DEALT WITH."', 'THE GATE OPENS  ·  HELLFIRE BLADE TAKEN', '#ffd76a');
      return;
    }
    baseBossDie(g, b);
  };

  // ---------------------------------------------------------------- update
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!hell || !g || !g.player || g.mode !== 'play' || !g.level) return;
    const p = g.player;
    addJournal();

    // createBoss copies the def, so the warden mark is set here
    if (g.boss && g.boss.ai === 'warden' && !g.boss.warden) g.boss.warden = true;

    // the warden is announced once
    if (g.boss && !bossSeen) {
      bossSeen = true;
      banner('"AH. THERE\'S THE BASTARD IN CHARGE."', 'THE HELL WARDEN  ·  EXECUTIONER OF THE DAMNED', '#ff5c2b');
    }

    // lava burns every knight standing in it
    for (const lv of g.level.lava || []) {
      const pool = { x: lv.x, y: lv.y - 7, w: lv.w, h: 8 };
      for (const q of hellParty(g)) {
        if (!q || q.dead) continue;
        const feet = { x: q.x + 2, y: q.y + q.h - 6, w: q.w - 4, h: 8 };
        if (box(feet, pool)) damagePlayer(g, 8 + g.levelIndex, lv.x + lv.w / 2, q);
      }
    }

    // extra demon groups as the knight pushes on
    for (const w of waves) {
      if (w.fired || p.x < w.x) continue;
      w.fired = true;
      for (let k = 0; k < w.n; k++) {
        const e = demon(k % 2 ? 'cultist' : 'husk', w.x + 60 + k * 44, g.level, g, w.tier);
        e.state = 'idle';
        g.enemies.push(e);
        spark(g, e.x + e.w / 2, e.y + e.h / 2, 12, '#ff5c2b', 120, 0.5);
      }
      banner('THE DAMNED COME', 'THEY KNOW YOU ARE HERE', '#ff8a3d');
      say('boss');
    }

    // phase two: the floor keeps catching fire
    if (g.boss && !g.boss.dead && g.boss.enraged) {
      fireTimer -= dt;
      if (fireTimer <= 0) {
        fireTimer = 3.4;
        spawnPillars(g, 2);
      }
    }

    // apocalypse pillars: warn, burn, fade
    for (let k = fire.length - 1; k >= 0; k--) {
      const f = fire[k];
      f.t += dt;
      if (f.t > 0.9 && f.t < 1.5) {
        const col = { x: f.x - 15, y: g.level.groundY - 130, w: 30, h: 130 };
        for (const q of hellParty(g)) {
          if (!q || q.dead) continue;
          if (box({ x: q.x + 2, y: q.y + 2, w: q.w - 4, h: q.h - 2 }, col)) {
            damagePlayer(g, 12 + g.levelIndex, f.x, q);
          }
        }
      }
      if (f.t > 1.7) fire.splice(k, 1);
    }

    // the gate: sealed while the warden lives
    const cx = p.x + p.w / 2;
    if (Math.abs(cx - PORTAL_X) < 46) {
      if (g.bossDefeated || g.level.gateOpen) {
        leaveHell(g);
      } else if (!g.boss) {
        if (Math.random() < 0.02) floatText(g, cx, p.y - 12, 'SEALED', '#ff5c2b', 7);
      } else {
        if (Math.random() < 0.02) floatText(g, cx, p.y - 12, 'SEALED', '#ff5c2b', 7);
      }
    }
  };

  // ---------------------------------------------------------------- drawing
  function drawPortal(g, wx) {
    const px = Math.round(wx - g.cam.x);
    if (px < -90 || px > W + 90) return;
    const open = !!(g.bossDefeated || (g.level && g.level.gateOpen));
    const t = g.time;
    const cy = 208;
    const grd = ctx.createRadialGradient(px, cy, 8, px, cy, 92);
    if (open) {
      grd.addColorStop(0, 'rgba(150,235,255,0.5)');
      grd.addColorStop(0.5, 'rgba(90,190,230,0.16)');
    } else {
      grd.addColorStop(0, 'rgba(255,92,43,0.22)');
      grd.addColorStop(0.5, 'rgba(120,20,10,0.12)');
    }
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(px - 92, cy - 112, 184, 224);

    ctx.save();
    ctx.translate(px, cy);
    ctx.scale(1, 2.2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = open ? 'rgba(143,232,255,0.95)' : 'rgba(255,92,43,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = open ? 'rgba(214,248,255,0.75)' : 'rgba(255,138,61,0.4)';
    ctx.beginPath();
    ctx.arc(0, 0, 25, 0.4, 0.4 + Math.PI * 1.4);
    ctx.stroke();
    ctx.restore();

    for (let k = 0; k < 8; k++) {
      const a = t * 1.8 + k * 0.8;
      rect(px + Math.cos(a) * 24, cy + Math.sin(a * 1.2) * 62, 2, 2, open ? '#d6f8ff' : '#ff8a3d');
    }
    rect(px - 44, 290, 88, 10, '#241410');
    rect(px - 44, 290, 88, 2, '#6a2a1c');
  }

  // the sealed gateway: two towers, a stone arch and a portcullis
  function drawGatehouse(g) {
    const px = Math.round(PORTAL_X - g.cam.x);
    if (px < -220 || px > W + 220) return;
    const open = !!(g.bossDefeated || (g.level && g.level.gateOpen));
    const base = 300;
    // towers
    for (const side of [-1, 1]) {
      const tx = px + side * 96 - 26;
      rect(tx, base - 250, 52, 250, '#2a1210');
      rect(tx, base - 250, 52, 4, '#5a2a20');
      rect(tx + 6, base - 236, 40, 6, '#3a1a14');
      for (let k = 0; k < 4; k++) rect(tx + 6 + k * 12, base - 262, 8, 12, '#2a1210');
      // burning brazier
      const fy = base - 258;
      rect(tx + 20, fy, 12, 6, '#3a1a14');
      ctx.globalAlpha = 0.5 + Math.sin(g.time * 7 + side) * 0.2;
      rect(tx + 22, fy - 10 - Math.sin(g.time * 9 + side) * 3, 8, 10, '#ff8a3d');
      ctx.globalAlpha = 1;
    }
    // arch
    rect(px - 74, base - 210, 148, 18, '#3a1a14');
    rect(px - 74, base - 210, 148, 3, '#6a2a1c');
    rect(px - 60, base - 192, 120, 192, '#1a0a08');
    // portcullis bars
    if (!open) {
      for (let k = 0; k < 7; k++) rect(px - 54 + k * 18, base - 190, 5, 190, '#4a2420');
      for (let k = 0; k < 6; k++) rect(px - 60, base - 180 + k * 30, 120, 4, '#3a1a14');
      ctx.globalAlpha = 0.25 + Math.sin(g.time * 3) * 0.08;
      rect(px - 60, base - 192, 120, 192, '#ff5c2b');
      ctx.globalAlpha = 1;
      // chains
      for (let k = 0; k < 10; k++) rect(px - 46 + (k % 2) * 92, base - 200 + k * 18, 3, 6, '#6a5a4e');
    }
    drawPortal(g, PORTAL_X);
  }

  function drawPit(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1c0503');
    grd.addColorStop(0.55, '#3a0a05');
    grd.addColorStop(1, '#0a0202');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // ruined fortress silhouettes
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 173 - g.cam.x * 0.35) % (W + 200)) - 100;
      const h = 70 + (i % 3) * 34;
      ctx.globalAlpha = 0.5;
      rect(bx, 300 - h, 54, h, '#1a0605');
      rect(bx + 8, 300 - h - 14, 12, 14, '#1a0605');
      rect(bx + 34, 300 - h - 10, 10, 10, '#1a0605');
      ctx.globalAlpha = 1;
    }

    // glow off the floor
    const glow = ctx.createLinearGradient(0, 240, 0, H);
    glow.addColorStop(0, 'rgba(255,92,43,0)');
    glow.addColorStop(1, 'rgba(255,92,43,0.22)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 240, W, H - 240);

    // embers rising
    for (let i = 0; i < 40; i++) {
      const x = ((i * 137) % (W + 60)) - 30;
      const y = H - ((g.time * (14 + (i % 5) * 5) + i * 97) % (H + 60));
      rect(x, y, 2, 2, i % 3 === 0 ? '#ffb35c' : '#ff5c2b');
    }

    // smoke plumes
    for (let i = 0; i < 5; i++) {
      const sx = ((i * 311) % W);
      for (let k = 0; k < 4; k++) {
        const yy = 250 - ((g.time * 18 + k * 34 + i * 20) % 190);
        ctx.globalAlpha = 0.06 + k * 0.02;
        rect(sx + Math.sin(g.time + k) * 8, yy, 26, 18, '#2a1210');
        ctx.globalAlpha = 1;
      }
    }

    // lava pools
    for (const lv of g.level.lava || []) {
      const x = Math.round(lv.x - g.cam.x);
      if (x + lv.w < -40 || x > W + 40) continue;
      rect(x, lv.y - 7, lv.w, 7, '#8a2410');
      rect(x, lv.y - 7, lv.w, 2, '#ff5c2b');
      ctx.globalAlpha = 0.35 + Math.sin(g.time * 3 + lv.x) * 0.15;
      rect(x - 3, lv.y - 12, lv.w + 6, 5, '#ff8a3d');
      ctx.globalAlpha = 1;
      for (let k = 0; k < 4; k++) {
        const bx = x + 6 + ((g.time * 16 + k * 19) % (lv.w - 12));
        const by = lv.y - 9 - ((g.time * 26 + k * 9) % 16);
        rect(bx, by, 2, 2, '#ffd76a');
      }
    }

    drawGatehouse(g);
  }

  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    if (!hell) { baseDrawBackground(g); return; }
    drawPit(g);
  };

  // apocalypse pillars live in world space
  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!hell || !g || !g.level || g.mode !== 'play') return;
    if (!fire.length) return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    for (const f of fire) {
      const x = Math.round(f.x);
      if (x < g.cam.x - 60 || x > g.cam.x + W + 60) continue;
      const gy = g.level.groundY;
      if (f.t < 0.9) {
        const k = f.t / 0.9;
        ctx.globalAlpha = 0.3 + k * 0.5;
        rect(x - 16, gy - 3, 32, 3, '#ffd76a');
        rect(x - 10, gy - 6 - k * 8, 20, 4, '#ff8a3d');
        ctx.globalAlpha = 1;
      } else if (f.t < 1.5) {
        for (let y = 0; y < 130; y += 4) {
          const w = Math.round(26 - y * 0.1 + Math.sin(g.time * 24 + y * 0.4) * 3);
          const c = y < 40 ? '#fff2c0' : y < 90 ? '#ffb35c' : '#ff5c2b';
          rect(x - w / 2, gy - y, w, 4, c);
        }
        ctx.globalAlpha = 0.2;
        rect(x - 22, gy - 130, 44, 130, '#ff8a3d');
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = Math.max(0, 1 - (f.t - 1.5) / 0.2) * 0.5;
        rect(x - 8, gy - 40, 16, 40, '#ff5c2b');
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- demon art
  function drawDemon(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const skin = hurt ? '#ffffff' : '#8a2a1e';
    const dark = hurt ? '#ffffff' : '#4a120e';
    const bone = hurt ? '#ffffff' : '#e0c8a0';
    const step = e.state === 'idle' ? Math.sin(e.anim * 7) * 1.6 : 0;
    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + e.w / 2, y + e.h, e.w * 0.55, 2.4, 0.3);

    if (e.type === 'bat') {
      const flap = Math.sin(e.anim * 16) * 5;
      rect(x + 2, y + 4, 14, 8, skin);
      rect(x + 6, y + 2, 6, 4, skin);
      rect(x - 6, y + 3 - flap, 8, 6, dark);
      rect(x + 16, y + 3 + flap, 8, 6, dark);
      rect(x + 3, y + 6, 2, 2, '#ffd76a');
      rect(x + 12, y + 6, 2, 2, '#ffd76a');
    } else if (e.type === 'cultist') {
      rect(x + 2, y + 12, 10, 12, skin);
      rect(x + 2, y + 12, 10, 3, '#c04a2e');
      rect(x + 4, y + 3, 6, 9, skin);
      rect(x + 5, y + 6, 1, 2, '#ffd76a');
      rect(x + 8, y + 6, 1, 2, '#ffd76a');
      const sx = e.face > 0 ? x + e.w : x - 8;
      rect(sx, y + 4, 2, 18, bone);
      rect(sx - 1, y + 2, 4, 3, '#ff5c2b');
      if (e.state === 'cast') {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#ff5c2b';
        ctx.beginPath();
        ctx.arc(sx + 1, y + 3, 5 + Math.sin(g.time * 20) * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (e.type === 'brute') {
      rect(x + 2, y + 16, 6, 20, dark);
      rect(x + 20, y + 16, 6, 20, dark);
      rect(x, y + 4, 28, 14, skin);
      rect(x, y + 4, 28, 3, '#c04a2e');
      rect(x + 5, y - 6, 18, 11, skin);
      rect(x + 8, y - 2, 4, 3, '#ffd76a');
      rect(x + 16, y - 2, 4, 3, '#ffd76a');
      rect(x + 3, y - 12, 4, 8, bone);
      rect(x + 21, y - 12, 4, 8, bone);
      rect(x + 26, y + 6, 12, 6, '#3a1a14');
      rect(x + 30, y + 2, 6, 22, '#3a1a14');
      if (e.state === 'wind' || e.state === 'slam') rect(x - 10, y + e.h - 12, e.w + 20, 10, 'rgba(255,90,60,0.2)');
    } else {
      rect(x + 2, y + 14 + step, 4, 10, dark);
      rect(x + 10, y + 14 - step, 4, 10, dark);
      rect(x + 1, y + 5, 14, 10, skin);
      rect(x + 1, y + 5, 14, 2, '#c04a2e');
      rect(x + 4, y, 8, 6, skin);
      rect(x + 3, y - 1, 3, 3, bone);
      rect(x + 10, y - 1, 3, 3, bone);
      const eye = e.face > 0 ? x + 8 : x + 5;
      rect(eye, y + 2, 3, 2, '#ffd76a');
      const ax = e.face > 0 ? x + 15 : x - 4;
      rect(ax, y + 8, 5, 2, bone);
      if (e.state === 'wind') {
        ctx.globalAlpha = 0.18;
        rect(x - 4, y - 2, e.w + 8, e.h + 4, '#ff7043');
        ctx.globalAlpha = 1;
      }
    }
    if (hurt) {
      ctx.globalAlpha = 0.35;
      rect(x, y, e.w, e.h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.demon) { drawDemon(g, e); return; }
    baseDrawEnemy(g, e);
  };

  // ---------------------------------------------------------------- warden art
  function drawWarden(g, b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const skin = hurt ? '#ffffff' : '#7a1e14';
    const dark = hurt ? '#ffffff' : '#3a0c08';
    const bone = hurt ? '#ffffff' : '#e8d6b0';
    const hot = b.enraged ? '#ff3b2b' : '#ff5c2b';
    const step = b.state === 'idle' ? Math.sin(b.anim * 6) * 2 : 0;

    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + b.w / 2, y + b.h, b.w * 0.7, 3, 0.4);

    // aura
    ctx.globalAlpha = b.enraged ? 0.2 + Math.sin(g.time * 6) * 0.06 : 0.1;
    ctx.fillStyle = hot;
    ctx.beginPath();
    ctx.arc(x + b.w / 2, y + b.h / 2, b.w * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // legs
    rect(x + 8, y + b.h - 26 + step, 14, 26, dark);
    rect(x + b.w - 22, y + b.h - 26 - step, 14, 26, dark);
    rect(x + 6, y + b.h - 8, 18, 8, '#2a0a06');
    rect(x + b.w - 24, y + b.h - 8, 18, 8, '#2a0a06');
    // torso
    rect(x + 4, y + 26, b.w - 8, b.h - 50, skin);
    rect(x + 4, y + 26, b.w - 8, 6, '#c04a2e');
    rect(x + 12, y + 40, b.w - 24, 10, '#4a120e');
    // ribs
    for (let k = 0; k < 3; k++) rect(x + 14, y + 44 + k * 8, b.w - 28, 2, bone);
    // shoulders
    rect(x - 6, y + 22, 16, 14, skin);
    rect(x + b.w - 10, y + 22, 16, 14, skin);
    rect(x - 6, y + 22, 16, 3, bone);
    rect(x + b.w - 10, y + 22, 16, 3, bone);
    // head
    rect(x + 18, y + 2, b.w - 36, 24, skin);
    rect(x + 18, y + 2, b.w - 36, 3, '#c04a2e');
    rect(x + 24, y + 10, 6, 4, '#ffd76a');
    rect(x + b.w - 30, y + 10, 6, 4, '#ffd76a');
    // horns
    rect(x + 12, y - 12, 6, 16, bone);
    rect(x + b.w - 18, y - 12, 6, 16, bone);
    rect(x + 8, y - 18, 6, 8, bone);
    rect(x + b.w - 14, y - 18, 6, 8, bone);
    // crown of fire in phase two
    if (b.enraged) {
      for (let k = 0; k < 5; k++) {
        const fx = x + 16 + k * 8;
        const fh = 6 + Math.sin(g.time * 12 + k) * 3;
        rect(fx, y - 22 - fh, 4, fh, k % 2 ? '#ffd76a' : '#ff8a3d');
      }
    }
    // hammer
    const ax = b.face > 0 ? x + b.w : x - 26;
    rect(ax, y + 30, 26, 8, '#3a1a14');
    rect(b.face > 0 ? x + b.w + 18 : x - 34, y + 12, 16, 34, '#5a2a20');
    rect(b.face > 0 ? x + b.w + 18 : x - 34, y + 12, 16, 4, '#8a4a3a');

    // ---- warnings
    if (b.state === 'tell') {
      const k = clamp(b.t / (b.dur || 0.55), 0, 1);
      ctx.globalAlpha = 0.25 + k * 0.45;
      if (b.next === 'slam') {
        const gy = g.level.groundY;
        rect(x - 60, gy - 4, b.w + 120, 4, '#ffd76a');
        rect(x - 120, gy - 9, b.w + 240, 5, 'rgba(255,138,61,0.35)');
        for (let q = 0; q < 5; q++) {
          const ox = x - 90 + q * 44;
          rect(ox, gy - 12 - Math.sin(g.time * 16 + q) * 4, 3, 8, '#ffb35c');
        }
        ctx.globalAlpha = 0.25 + k * 0.35;
        rect(x - 30, gy - 26, b.w + 60, 22, 'rgba(255,92,43,0.4)');
        ctx.globalAlpha = 1;
      } else if (b.next === 'charge') {
        const dir = b.face;
        const sx = dir > 0 ? x + b.w : x - 190;
        for (let q = 0; q < 6; q++) {
          rect(sx + q * 32, y + 34, 20, 8, 'rgba(255,92,43,0.45)');
        }
        rect(dir > 0 ? x + b.w + 170 : x - 200, y + 28, 30, 20, 'rgba(255,215,106,0.6)');
        rect(dir > 0 ? x + b.w + 196 : x - 200, y + 34, 10, 8, '#ffd76a');
      } else if (b.next === 'barrage') {
        rect(x + b.w / 2 - 20, y + 18, 40, 12, 'rgba(255,215,106,0.5)');
        rect(x + b.w / 2 - 6, y + 10, 12, 8, '#ffd76a');
      } else if (b.next === 'summon') {
        ctx.globalAlpha = 0.3 + k * 0.3;
        ctx.strokeStyle = '#ff5c2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + b.w / 2, g.level.groundY - 6, 30 + k * 20, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        rect(x - 30, g.level.groundY - 6, b.w + 60, 6, 'rgba(255,92,43,0.5)');
      }
      ctx.globalAlpha = 1;
    }
    if (b.state === 'charge') {
      ctx.globalAlpha = 0.3;
      rect(b.face > 0 ? x - 40 : x + b.w, y + 20, 40, b.h - 30, '#ff5c2b');
      ctx.globalAlpha = 1;
    }
    if (hurt) {
      ctx.globalAlpha = 0.3;
      rect(x - 8, y - 20, b.w + 16, b.h + 24, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && b.warden) { drawWarden(g, b); return; }
    baseDrawBoss(g, b);
  };

  // ---------------------------------------------------------------- export
  window.__hell = {
    get active() { return hell; },
    get chance() { return CHANCE; },
    get exitLevel() { return EXIT_LEVEL; },
    get portalX() { return PORTAL_X; },
    get arenaStart() { return ARENA; },
    get width() { return WIDTH; },
    get boss() { return GAME && GAME.boss && GAME.boss.warden ? GAME.boss : null; },
    get fire() { return fire.length; },
    get back() {
      return back ? { index: back.index, x: back.x, y: back.y } : null;
    },
    enter: () => startHell(GAME),
    leave: () => leaveHell(GAME)
  };
})();
