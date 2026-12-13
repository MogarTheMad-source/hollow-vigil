/* Hollow Vigil: Valhalla.
   A rare second chance. On a death there is a 1% chance (15% if a boss killed
   you) that instead of losing your gear you wake in Valhalla, the hall of the
   slain. Fight the vikings, beat Thor, take Mjolnir. Then choose: stay and
   fight Odin for +70% damage until you die, or go back to your run at the very
   spot you fell, with the enemy that killed you already dead. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof playerDie !== 'function') return;
  if (typeof createEnemy !== 'function' || typeof createBoss !== 'function') return;

  const RATE_DEATH = 0.01;    // 1% of normal deaths
  const RATE_BOSS = 0.15;     // 15% of deaths at a boss
  const BUFF = 0.7;           // +70% damage after Odin

  let stage = null;           // 'thor' | 'odin' | 'thor-done' | 'odin-done'
  let back = null;            // snapshot of the run we return to
  let killer = null;          // { obj, boss } that landed the fatal blow
  let pendingBoss = null;     // boss that owns the projectile being updated
  let choice = 0;

  // The gift belongs to one knight. It lives on that knight's run so a save,
  // a level change or the Keep cannot lose it. Death writes it off.
  function knightRun(g, p) {
    if (!p) return null;
    if (p.run) return p.run;
    return (g && p === g.player) ? g.run : null;
  }

  function hasBuff(g, p) {
    const q = p || (g && g.player);
    if (!q) return false;
    if (q.guestPack && q.guestPack.odinBuff) return true;
    if (q.odinBuff) return true;
    const r = knightRun(g, q);
    return !!(r && r.odinBuff);
  }

  function setBuff(g, p, on) {
    const q = p || (g && g.player);
    if (!q) return false;
    q.odinBuff = !!on;
    if (q.guestPack) q.guestPack.odinBuff = !!on;
    const r = knightRun(g, q);
    if (r) r.odinBuff = !!on;
    return !!on;
  }

  function clearDeadBuffs(g) {
    if (!g) return;
    for (const q of [g.player, g.p2, g.p3, g.p4]) {
      if (!q || (!q.dead && q.hp > 0)) continue;
      if (hasBuff(g, q)) setBuff(g, q, false);
    }
  }

  const OFFERS = [
    { id: 'stay', label: 'STAY  ·  FIGHT ODIN', note: 'HARDER  ·  +70% DAMAGE IF YOU WIN' },
    { id: 'leave', label: 'RETURN TO YOUR RUN', note: 'YOU WAKE WHERE YOU FELL  ·  YOUR KILLER IS DEAD' }
  ];

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* ignore */ }
  }

  function banner(t, sub, color) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: color || '#e8bd63' };
  }

  // ---------------------------------------------------------------- the hall
  function hall(kind) {
    const odin = kind === 'odin';
    const def = {
      name: odin ? 'The Hall of the Slain' : 'Valhalla',
      sky: odin ? ['#0a0712', '#241a3a'] : ['#1a1206', '#3a2610'],
      far: odin ? '#161026' : '#241a0c',
      mid: odin ? '#221838' : '#33240f',
      stone: odin ? '#3a3352' : '#4a3a24',
      stoneDark: odin ? '#221e33' : '#2c2214',
      top: odin ? '#8b7fb8' : '#b08b52',
      accent: odin ? '#c9b6ff' : '#ffd76a'
    };
    const groundY = 300;
    const width = 1500;
    const arenaStart = 760;
    const ground = { x: 0, y: groundY, w: width, h: 74, g: true };
    const plats = [{ x: -80, y: -400, w: 80, h: H + 800, wall: true }, ground];
    const steps = [
      { x: 190, y: 268, w: 96, h: 14, oneway: true },
      { x: 330, y: 240, w: 96, h: 14, oneway: true },
      { x: 470, y: 268, w: 110, h: 14, oneway: true },
      { x: 610, y: 240, w: 96, h: 14, oneway: true },
      { x: 880, y: 258, w: 110, h: 14, oneway: true },
      { x: 1090, y: 258, w: 110, h: 14, oneway: true },
      { x: 1290, y: 242, w: 96, h: 14, oneway: true }
    ];
    for (const s of steps) plats.push(s);
    plats.push({ x: width + 40, y: -400, w: 80, h: H + 800, wall: true });

    const deco = [];
    for (let x = 60; x < width; x += 150) {
      deco.push({ x, type: 'pillar', h: 120 + (x % 70), w: 28 });
    }

    const boss = odin
      ? { name: 'Odin', ai: 'caster', color: '#c9b6ff', hp: 1500, dmg: 30, w: 50, h: 66 }
      : { name: 'Thor', ai: 'brute', color: '#ffd76a', hp: 980, dmg: 26, w: 56, h: 66 };

    return {
      index: GAME.levelIndex, def, width, arenaStart, arenaW: width - arenaStart,
      groundY, plats, grounds: [ground], deco,
      spawn: { x: 56, y: groundY - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      gate: { x: width - 96, y: groundY - 78 },
      gateOpen: false,
      boss: {
        name: boss.name, ai: boss.ai, color: boss.color, hp: boss.hp, dmg: boss.dmg,
        w: boss.w, h: boss.h, x: arenaStart + 260, y: groundY - boss.h
      }
    };
  }

  function vikings(lv, kind) {
    const count = kind === 'odin' ? 8 : 6;
    const list = [];
    const spots = [250, 360, 470, 560, 640, 700, 300, 520];
    for (let i = 0; i < count; i++) {
      const e = createEnemy(i % 3 === 2 ? 'brute' : 'husk', spots[i % spots.length], lv.groundY, GAME.levelIndex);
      e.viking = true;
      e.w = 18;
      e.h = 30;
      e.y = lv.groundY - 30;
      e.x = spots[i % spots.length] + (i > 5 ? 40 : 0);
      e.hp = Math.round(e.hp * (kind === 'odin' ? 1.8 : 1.4));
      e.maxHp = e.hp;
      e.dmg = Math.round(e.dmg * 1.4);
      e.gold = 12;
      e.color = '#8d94a6';
      e.accent = '#b08b52';
      list.push(e);
    }
    return list;
  }

  function loadHall(g, kind) {
    const lv = hall(kind);
    g.level = lv;
    g.levelIndex = back ? back.index : g.levelIndex;
    g.enemies = vikings(lv, kind);
    g.projectiles = [];
    g.particles = [];
    g.boss = createBoss(lv.boss, g.levelIndex);
    if (kind === 'thor') g.boss.thor = true; else g.boss.odin = true;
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
    p.iframes = 1.2;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    setBody('play');
  }

  // ---------------------------------------------------------------- opening
  function enter(g) {
    g = g || GAME;
    if (!g || !g.player || !g.run) return false;
    if (stage) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, enemies: g.enemies, boss: g.boss,
      bossDefeated: g.bossDefeated, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      killer
    };
    stage = 'thor';
    loadHall(g, 'thor');
    banner('VALHALLA CALLS', 'THE HALL OF THE SLAIN  ·  THOR WAITS AT THE FAR END', '#ffd76a');
    say('boss');
    return true;
  }

  // ---------------------------------------------------------------- return
  function wakeUp(g, killedHim, title) {
    if (!back) return;
    const s = back;
    const k = s.killer;
    const p = g.player;
    const bossDead = !!(k && k.boss && s.boss && !s.boss.dead);

    g.level = s.level;
    g.levelIndex = s.index;
    g.boss = s.boss && !s.boss.dead ? s.boss : null;
    g.bossDefeated = s.bossDefeated;
    g.enemies = s.enemies.filter((e) => !e.dead && !(killedHim && k && !k.boss && e === k.obj));
    g.projectiles = [];
    g.particles = [];
    g.corpses = s.corpses;

    p.dead = false;
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 1.5;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
    g.shake = 0;
    g.mode = 'play';
    setBody('play');

    killer = null;
    back = null;
    stage = null;

    if (killedHim && bossDead && g.boss) {
      baseBossDie(g, g.boss);   // the boss that killed you falls
      banner('YOUR KILLER IS DEAD', 'THE BOSS THAT FELLED YOU IS GONE. THE GATE IS OPEN.', '#ffd76a');
      return;
    }
    banner(title, killedHim ? 'YOU WAKE WHERE YOU FELL  ·  YOUR KILLER IS DEAD' : 'YOU WAKE WHERE YOU FELL', '#e8bd63');
  }

  // ---------------------------------------------------------------- rewards
  function mjolnirItem() {
    return {
      uid: 900001, kind: 'weapon', rarity: 4, base: 'hammer',
      name: 'Mjolnir', dmg: 46, spd: 0.66, reach: 1.16, mjolnir: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'mjolnir', kind: 'weapon', name: 'Mjolnir', source: 'VALHALLA',
    desc: 'The thunder god carried it. He can come and ask for it back.', make: mjolnirItem
  });

  function giveMjolnir(g) {
    if (!g.run) return null;
    for (const it of g.run.inventory) {
      if (it && it.mjolnir) return it;
    }
    const w = mjolnirItem();
    g.run.inventory.push(w);
    g.run.equipped.weapon = w;
    try { refreshStats(); } catch (e) { /* ignore */ }
    return w;
  }

  function thorDown(g) {
    giveMjolnir(g);
    stage = 'thor-done';
    choice = 0;
    g.mode = 'vh';
    setBody('vh');
    banner('THOR HAS FALLEN', 'MJOLNIR IS YOURS  ·  CHOOSE YOUR PATH', '#ffd76a');
    say('chest');
  }

  function odinDown(g) {
    setBuff(g, g.player, true);
    stage = 'odin-done';
    say('bossdie');
    wakeUp(g, true, 'THE ALLFATHER FALLS');
    banner('THE ALLFATHER FALLS', '+70% DAMAGE UNTIL YOU DIE', '#ffd76a');
  }

  function stay(g) {
    g = g || GAME;
    if (stage !== 'thor-done') return false;
    stage = 'odin';
    loadHall(g, 'odin');
    banner('ODIN TAKES THE FIELD', 'THE ALLFATHER  ·  WIN FOR +70% DAMAGE', '#c9b6ff');
    say('boss');
    return true;
  }

  function leave(g) {
    g = g || GAME;
    if (stage !== 'thor-done') return false;
    wakeUp(g, true, 'YOU WAKE WHERE YOU FELL');
    return true;
  }

  // ---------------------------------------------------------------- hooks
  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const before = p ? p.hp : 0;
    const out = baseDamagePlayer(g, dmg, srcX, target);
    if (p && (p.dead || p.hp <= 0)) setBuff(g, p, false);
    if (out && p && p.hp < before) {
      const b = g.boss;
      if (pendingBoss && !pendingBoss.dead) killer = { obj: pendingBoss, boss: true };
      else if (b && !b.dead && srcX >= b.x - 12 && srcX <= b.x + b.w + 12) killer = { obj: b, boss: true };
      else {
        let best = null, bestD = 90;
        for (const e of g.enemies) {
          if (e.dead) continue;
          const d = Math.abs((e.x + e.w / 2) - srcX);
          if (d < bestD) { bestD = d; best = e; }
        }
        killer = best ? { obj: best, boss: false } : null;
      }
    }
    return out;
  };

  const baseProjectile = updateProjectile;
  updateProjectile = function (g, pr, dt) {
    pendingBoss = (pr && pr.fromBoss) || null;
    baseProjectile(g, pr, dt);
    pendingBoss = null;
  };

  const baseBossProj = bossProj;
  bossProj = function (g, b) {
    baseBossProj.apply(null, arguments);
    const pr = g.projectiles[g.projectiles.length - 1];
    if (pr) pr.fromBoss = b;
  };

  const baseBossRain = bossRain;
  bossRain = function (g, b) {
    const n = g.projectiles.length;
    baseBossRain(g, b);
    for (let i = n; i < g.projectiles.length; i++) g.projectiles[i].fromBoss = b;
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    // only the knight who fell loses the gift
    clearDeadBuffs(g);
    if (stage) {
      // falling in the hall costs the chance, not your gear
      wakeUp(g, false, 'YOU FALL IN THE HALL');
      return;
    }
    if (g.mode !== 'play') { basePlayerDie(g); return; }
    const atBoss = !!(killer && killer.boss && killer.obj && !killer.obj.dead);
    if (Math.random() < ngChance(atBoss ? RATE_BOSS : RATE_DEATH)) {
      if (enter(g)) return;
    }
    killer = null;
    basePlayerDie(g);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    const which = (g && b && g.boss === b) ? stage : null;
    const keepIndex = g ? g.levelIndex : 0;
    if (which === 'thor' || which === 'odin') g.levelIndex = -1;  // no keeper in the hall
    baseBossDie(g, b);
    if (which === 'thor' || which === 'odin') g.levelIndex = keepIndex;
    if (which === 'thor') thorDown(g);
    else if (which === 'odin') odinDown(g);
  };

  const baseDamageEnemy = damageEnemy;
  damageEnemy = function (g, e, dmg, srcX, crit, src) {
    const a = Array.prototype.slice.call(arguments);
    const who = src || window.__hitSource || (g && g.player);
    if (dmg > 0 && hasBuff(g, who)) a[2] = Math.round(dmg * (1 + BUFF));
    return baseDamageEnemy.apply(null, a);
  };

  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit, src) {
    const a = Array.prototype.slice.call(arguments);
    const who = src || window.__hitSource || (g && g.player);
    if (dmg > 0 && hasBuff(g, who)) a[2] = Math.round(dmg * (1 + BUFF));
    return baseDamageBoss.apply(null, a);
  };

  // ---------------------------------------------------------------- drawing
  function drawViking(g, e) {
    if (e.dead) return;
    const x = Math.round(e.x), y = Math.round(e.y);
    const hurt = e.hurt > 0;
    const steel = hurt ? '#ffffff' : '#9aa2b4';
    const mail = hurt ? '#ffffff' : '#b08b52';
    const cloth = hurt ? '#ffffff' : '#7a2f2a';
    const skin = hurt ? '#ffffff' : '#d8b48a';
    const face = e.face >= 0 ? 1 : -1;
    const w = e.w, h = e.h;
    const swing = e.state === 'wind' ? -0.7 : e.state === 'swing' || e.state === 'slam' ? 0.8 : 0.15;

    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + w / 2, y + h, w * 0.55, 2.4, 0.3);

    ctx.save();
    ctx.translate(x + (face > 0 ? 0 : w), y);
    ctx.scale(face, 1);

    // legs and boots
    rect(4, h - 11, 4, 8, '#3a352c');
    rect(w - 8, h - 11, 4, 8, '#3a352c');
    rect(3, h - 4, 6, 4, '#241f19');
    rect(w - 9, h - 4, 6, 4, '#241f19');
    // mail shirt
    rect(2, 9, w - 4, h - 18, mail);
    rect(2, 9, w - 4, 2, '#d8b48a');
    rect(2, h - 12, w - 4, 2, '#7a5f36');
    // belt
    rect(2, Math.round(h * 0.55), w - 4, 2, '#2c2214');
    rect(Math.round(w / 2) - 1, Math.round(h * 0.55), 3, 2, '#e8bd63');
    // cape
    rect(-1, 11, 3, h - 20, cloth);
    rect(-1, 11, 3, 1, '#a8483c');
    // head
    rect(4, 1, w - 8, 8, skin);
    rect(4, 6, w - 8, 3, '#8c6440');      // beard
    rect(w - 7, 4, 2, 2, '#2b1a12');      // eye
    // horned helm
    rect(3, 0, w - 6, 4, steel);
    rect(3, 0, w - 6, 1, '#d8dde8');
    rect(7, -3, 2, 3, steel);
    rect(w - 9, -3, 2, 3, steel);
    rect(1, -5, 2, 4, '#e8e0d0');         // horns
    rect(w - 3, -5, 2, 4, '#e8e0d0');
    // round shield
    rect(0, 12, 6, 9, '#5a3f2a');
    rect(0, 12, 6, 1, '#8a6440');
    rect(2, 15, 2, 3, steel);
    // axe
    ctx.save();
    ctx.translate(w - 3, 14);
    ctx.rotate(swing);
    rect(0, -1, 2, 14, '#6b4a2c');
    rect(-2, -6, 7, 6, steel);
    rect(-2, -6, 7, 1, '#e6ecf6');
    rect(3, -5, 2, 4, '#6b7a92');
    ctx.restore();
    ctx.restore();

    if (e.state === 'wind' && typeof hvGlow === 'function') {
      hvGlow(x + w / 2, y + h / 2, 26, '#ff8a3d', 0.18);
    }
  }

  function drawGod(g, b) {
    if (!b || b.dead) return;
    const thor = !!b.thor;
    const x = Math.round(b.x), y = Math.round(b.y);
    const hurt = b.hurt > 0;
    const cloth = hurt ? '#ffffff' : thor ? '#8f2f2a' : '#2b2444';
    const mail = hurt ? '#ffffff' : thor ? '#c8a04a' : '#5b5470';
    const skin = hurt ? '#ffffff' : '#e0bd94';
    const face = b.face >= 0 ? 1 : -1;
    const w = b.w, h = b.h;
    const tell = b.state === 'tell' || b.state === 'wind';

    if (typeof hvShadowBlob === 'function') hvShadowBlob(x + w / 2, y + h, w * 0.6, 4, 0.4);
    if (typeof hvGlow === 'function') hvGlow(x + w / 2, y + h / 2, w * 1.7, thor ? '#ffd76a' : '#c9b6ff', b.enraged ? 0.24 : 0.13);

    ctx.save();
    ctx.translate(x + (face > 0 ? 0 : w), y);
    ctx.scale(face, 1);

    // cape
    rect(-6, 14, 8, h - 26, cloth);
    rect(-6, 14, 8, 2, thor ? '#b8483c' : '#3d3460');
    rect(w - 2, 14, 8, h - 26, cloth);
    // legs
    rect(8, h - 20, 12, 20, '#39323c');
    rect(w - 20, h - 20, 12, 20, '#39323c');
    rect(6, h - 6, 16, 6, '#241f26');
    rect(w - 22, h - 6, 16, 6, '#241f26');
    // torso
    rect(5, 14, w - 10, h - 32, mail);
    rect(5, 14, w - 10, 3, '#e8cc86');
    rect(5, h - 24, w - 10, 3, '#6b5424');
    for (let i = 0; i < 3; i++) rect(9, 22 + i * 9, w - 18, 1, 'rgba(0,0,0,0.35)');
    // belt
    rect(5, Math.round(h * 0.62), w - 10, 4, '#2c2214');
    rect(Math.round(w / 2) - 3, Math.round(h * 0.62), 6, 4, thor ? '#ffd76a' : '#c9b6ff');
    // shoulders
    rect(0, 12, 12, 10, mail);
    rect(w - 12, 12, 12, 10, mail);
    // head
    rect(w / 2 - 9, 0, 18, 14, skin);
    rect(w / 2 - 9, 9, 18, 5, thor ? '#b06a3a' : '#e8e0d0');   // beard
    if (thor) {
      rect(w / 2 - 6, 5, 4, 3, '#2b1a12');
      rect(w / 2 + 2, 5, 4, 3, '#2b1a12');
      // winged helm
      rect(w / 2 - 10, -4, 20, 5, '#b9c2d4');
      rect(w / 2 - 10, -4, 20, 1, '#eef3ff');
      rect(w / 2 - 16, -12, 6, 9, '#eef3ff');
      rect(w / 2 + 10, -12, 6, 9, '#eef3ff');
    } else {
      // wide hat and one burning eye
      rect(w / 2 - 20, -2, 40, 4, '#2b2444');
      rect(w / 2 - 9, -8, 18, 7, '#3d3460');
      rect(w / 2 - 6, 4, 4, 3, '#ffd76a');
      rect(w / 2 + 2, 4, 4, 3, '#0a0712');
    }

    // weapon arm
    const lift = tell ? -14 : b.state === 'slam' ? 5 : 0;
    if (thor) {
      // hammer held high
      rect(w - 8, 18 + lift, 6, 20, '#e0bd94');
      rect(w - 12, 6 + lift, 18, 8, '#8b94a8');
      rect(w - 12, 6 + lift, 18, 2, '#dfe7f4');
      rect(w - 14, 8 + lift, 3, 5, '#5d5a52');
      rect(w - 3, 8 + lift, 3, 5, '#5d5a52');
      ctx.save();
      ctx.translate(w - 2, 10 + lift);
      rect(0, -1, 9, 2, '#6b4a2c');
      ctx.restore();
      if (tell) {
        ctx.globalAlpha = 0.3;
        rect(w - 22, -10 + lift, 30, 26, '#fff3c4');
        ctx.globalAlpha = 1;
      }
    } else {
      // spear
      rect(w - 8, 18 + lift, 5, 18, '#e0bd94');
      rect(w - 4, -34 + lift, 2, 62, '#7d6a4a');
      rect(w - 6, -42 + lift, 6, 10, '#dfe7f4');
      rect(w - 5, -46 + lift, 4, 4, '#ffffff');
      if (tell) {
        ctx.globalAlpha = 0.28;
        rect(w - 12, -44 + lift, 16, 76, '#c9b6ff');
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();

    if (b.enraged && typeof hvGlow === 'function') {
      hvGlow(x + w / 2, y + h / 2, 30, '#ff4d3d', 0.2);
    }
  }

  function drawOffer(g) {
    const PX = 92, PY = 62, PW = 456, PH = 236;
    rect(0, 0, W, H, 'rgba(6,4,2,0.78)');
    panel(PX, PY, PW, PH);
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.6)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.65)');
    }

    text('VALHALLA', PX + 22, PY + 14, 22, '#ffd76a');
    text('THOR HAS FALLEN  ·  MJOLNIR IS YOURS', PX + 22, PY + 42, 8, '#d8c39a');
    rect(PX + 22, PY + 58, PW - 44, 1, 'rgba(232,189,99,0.3)');

    const RX = PX + 22, RW = PW - 44, RH = 54;
    for (let i = 0; i < OFFERS.length; i++) {
      const y = PY + 72 + i * (RH + 8);
      const on = i === choice;
      rect(RX, y, RW, RH, on ? 'rgba(232,189,99,0.14)' : 'rgba(255,255,255,0.03)');
      if (on) rect(RX, y, 3, RH, '#e8bd63');
      text((on ? '> ' : '  ') + OFFERS[i].label, RX + 12, y + 9, 12, on ? '#ffe6b0' : '#c3cad8');
      text(OFFERS[i].note, RX + 12, y + 30, 7, '#8b93a6');
    }

    text(TOUCH_UI ? 'TAP TO CHOOSE' : 'UP / DOWN PICK  ·  ENTER CHOOSE', PX + PW / 2, PY + PH - 18, 7, '#7b8497', 'center');
  }

  function offerRow(y) {
    const PY = 62;
    const i = Math.floor((y - (PY + 72)) / 62);
    return i >= 0 && i < OFFERS.length ? i : -1;
  }

  // ---------------------------------------------------------------- update
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g.mode === 'vh') {
      const n = OFFERS.length;
      if (just.ArrowUp || just.KeyW) { choice = (choice + n - 1) % n; say('swing'); }
      else if (just.ArrowDown || just.KeyS) { choice = (choice + 1) % n; say('swing'); }
      else if (mouse.justDown || K.confirm() || just.KeyE) {
        if (mouse.justDown) {
          const r = offerRow(mouse.y);
          if (r >= 0) choice = r;
          else { endFrameInput(); return; }
        }
        if (OFFERS[choice].id === 'stay') stay(g);
        else leave(g);
      }
      endFrameInput();
      return;
    }
    baseUpdate(dt);
    clearDeadBuffs(GAME);
  };

  const baseDrawEnemy = drawEnemy;
  drawEnemy = function (g, e) {
    if (e && e.viking) { drawViking(g, e); return; }
    baseDrawEnemy(g, e);
  };

  const baseDrawBoss = drawBoss;
  drawBoss = function (g, b) {
    if (b && (b.thor || b.odin)) { drawGod(g, b); return; }
    baseDrawBoss(g, b);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level) return;
    if (g.mode === 'vh') { drawOffer(g); return; }
    if (g.mode !== 'play') return;
    for (const p of [g.player, g.p2, g.p3, g.p4]) {
      if (!p || p.dead || !hasBuff(g, p)) continue;
      ctx.save();
      ctx.globalAlpha = 0.85;
      text('+70%', p.x + p.w / 2, p.y - 16, 6, '#ffd76a', 'center');
      ctx.restore();
    }
  };

  // a fresh life forgets who killed the last one
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    killer = null;
    return baseLoadLevel(i, fresh);
  };

  // a new run clears the gift
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    stage = null;
    back = null;
    killer = null;
    baseStartNewGame();
  };

  window.__valhalla = {
    enter: (g) => enter(g || GAME),
    stay: (g) => stay(g || GAME),
    leave: (g) => leave(g || GAME),
    get stage() { return stage; },
    // the road the knight fell on: a save made in the hall writes this spot,
    // never the hall's own ground
    get back() {
      if (!back) return null;
      const lv = back.level;
      return {
        level: lv, index: back.index, x: back.x, y: back.y,
        ember: !!(lv && lv.ember && lv.ember.used),
        chests: ((lv && lv.chests) || []).map(c => !!c.opened),
        gateOpen: !!(lv && lv.gateOpen),
        bossDefeated: !!back.bossDefeated
      };
    },
    get buff() { return hasBuff(GAME, GAME.player) ? BUFF : 0; },
    has: (g, p) => hasBuff(g || GAME, p || GAME.player),
    grant: (g, p) => setBuff(g || GAME, p || (g || GAME).player, true),
    clear: (g, p) => setBuff(g || GAME, p || (g || GAME).player, false),
    get choice() { return choice; },
    set choice(v) { choice = v; },
    get killer() { return killer; },
    RATE_DEATH, RATE_BOSS
  };
})();
