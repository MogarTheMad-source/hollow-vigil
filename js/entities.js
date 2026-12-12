'use strict';

const GRAV = 1250;

const SPELLS = [
  { id: 'bolt', name: 'Emberbolt', cost: 16, dmg: 15, color: '#ffb35c' },
  { id: 'nova', name: 'Ash Nova', cost: 32, dmg: 30, color: '#ff7a3d' },
  { id: 'ward', name: 'Grave Ward', cost: 26, dmg: 0, color: '#7fd2ff' }
];

// ---------------------------------------------------------------- physics
function moveEntity(e, dt, plats) {
  const prevBottom = e.y + e.h;
  e.x += e.vx * dt;
  for (let i = 0; i < plats.length; i++) {
    const p = plats[i];
    if (p.oneway) continue;
    if (overlap(e, p)) {
      if (e.vx > 0) e.x = p.x - e.w;
      else if (e.vx < 0) e.x = p.x + p.w;
      e.vx = 0;
    }
  }
  e.onGround = false;
  e.y += e.vy * dt;
  for (let i = 0; i < plats.length; i++) {
    const p = plats[i];
    if (p.oneway) {
      if (e.vy >= 0 && prevBottom <= p.y + 3 && overlap(e, p)) {
        e.y = p.y - e.h;
        e.vy = 0;
        e.onGround = true;
      }
    } else if (overlap(e, p)) {
      if (e.vy > 0) { e.y = p.y - e.h; e.vy = 0; e.onGround = true; }
      else if (e.vy < 0) { e.y = p.y + p.h; e.vy = 0; }
    }
  }
}

function setBoss(b, s) { b.state = s; b.t = 0; b.did = false; b.fired = 0; }

// ---------------------------------------------------------------- player
function createPlayer(g) {
  const run = g.run, st = g.stats;
  const maxHp = Math.max(30, 100 + run.boons.hp + st.maxHp);
  const maxMp = 70 + run.boons.mana + st.mana;
  return {
    x: g.level.spawn.x, y: g.level.spawn.y, w: 12, h: 22,
    vx: 0, vy: 0, face: 1, onGround: false, coyote: 0,
    maxHp, hp: maxHp, maxMp, mp: maxMp, maxStam: 100, stam: 100,
    state: 'idle', t: 0, anim: 0, iframes: 0, flash: 0, stamDelay: 0,
    attackType: null, dur: 0.3, hitSet: null, didHit: false,
    spell: 0, ward: 0, castDone: false, rollDir: 1, dead: false,
    safeX: g.level.spawn.x, safeY: g.level.spawn.y
  };
}

// ---------------------------------------------------------------- two players
// The second player is a real knight in the world, not a copy of the first.
// Each one keeps its own stats, input and health; these helpers are the only
// way the rest of the game asks "which knight?".
function playerStats(g, p) {
  return (p && p.stats) || g.stats;
}

function alivePlayers(g) {
  const out = [];
  for (const p of [g.player, g.p2, g.p3, g.p4]) {
    if (!p || p.dead) continue;
    if (out.indexOf(p) < 0) out.push(p);
  }
  return out;
}

// every player inside a box: a slam hurts each knight it reaches, once each
function playersInHit(g, box) {
  const out = [];
  for (const p of [g.player, g.p2, g.p3, g.p4]) {
    if (!p || p.dead) continue;
    if (overlap(box, p) && out.indexOf(p) < 0) out.push(p);
  }
  return out;
}

// the closest living knight to a point: enemies and bosses hunt this one
function nearestPlayer(g, x) {
  const list = alivePlayers(g);
  if (!list.length) return null;
  let best = list[0];
  for (const p of list) if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
  return best;
}

// the knight the other player controls, used for reviving and for the camera
function otherPlayer(g, p) {
  for (const q of [g.player, g.p2, g.p3, g.p4]) if (q && q !== p) return q;
  return null;
}

function inputOf(p) { return (p && p.input) || K; }

function attackHitbox(g, p) {
  const heavy = p.attackType === 'heavy';
  const w = (heavy ? 40 : 28) * playerStats(g, p).reach;
  return {
    x: p.face > 0 ? p.x + p.w - 2 : p.x - w + 2,
    y: p.y - (heavy ? 4 : 0) + 2,
    w,
    h: p.h - 2 + (heavy ? 8 : 0)
  };
}

function playerDamage(g, heavy, p) {
  const st = playerStats(g, p);
  let dmg = st.dmg * (heavy ? 1.8 : 1);
  const crit = Math.random() < st.crit;
  if (crit) dmg *= 1.85;
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

function healPlayer(g, n, target) {
  const p = target || g.player;
  if (!p || p.dead) return;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  if (p.hp > before) floatText(g, p.x + p.w / 2, p.y - 8, '+' + Math.round(p.hp - before), '#7fd2a0', 8);
}

function startAttack(g, p, type) {
  const cost = type === 'heavy' ? 26 : 11;
  if (p.stam < cost) { sfx('miss'); return; }
  p.stam -= cost;
  p.state = 'attack';
  p.t = 0;
  p.attackType = type;
  p.dur = (type === 'heavy' ? 0.6 : 0.34) / (playerStats(g, p).atkSpd || 1);
  p.hitSet = new Set();
  sfx('swing');
}

function startRoll(g, p) {
  if (p.stam < 20) { sfx('miss'); return; }
  p.stam -= 20;
  p.state = 'roll';
  p.t = 0;
  p.rollDir = p.face;
  p.iframes = Math.max(p.iframes, 0.3);
  sfx('roll');
}

function startCast(g, p) {
  const sp = SPELLS[p.spell];
  const run = (window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
  if (!sp || p.spell >= run.spells) return;
  if (p.mp < sp.cost) {
    floatText(g, p.x + p.w / 2, p.y - 10, 'NO MANA', '#6fa8ff', 7);
    sfx('miss');
    return;
  }
  p.mp -= sp.cost;
  p.state = 'cast';
  p.t = 0;
  p.castDone = false;
  p.vx = 0;
  sfx('cast');
}

function castEffect(g, p) {
  const sp = SPELLS[p.spell];
  if (!sp) return;
  const st = playerStats(g, p);
  if (sp.id === 'bolt') {
    proj(g, {
      x: p.x + p.w / 2 + p.face * 10, y: p.y + p.h / 2 - 2,
      vx: p.face * 350, vy: 0, r: 5,
      dmg: Math.round(sp.dmg + st.dmg * 0.8),
      color: sp.color, team: 'player', life: 1.8, solid: true
    });
  } else if (sp.id === 'nova') {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const dmg = Math.round(sp.dmg + st.dmg);
    const box = { x: cx - 68, y: cy - 68, w: 136, h: 136 };
    for (const e of g.enemies) if (!e.dead && overlap(box, e)) damageEnemy(g, e, dmg, cx, false, p);
    if (g.boss && !g.boss.dead && overlap(box, g.boss)) damageBoss(g, g.boss, dmg, cx, false, p);
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      g.particles.push({
        x: cx, y: cy, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240,
        life: 0.4, max: 0.4, color: sp.color, size: 2, grav: 0
      });
    }
    g.shake = Math.max(g.shake, 6);
  } else if (sp.id === 'ward') {
    p.ward = 4;
    for (let k = 0; k < 14; k++) {
      g.particles.push({
        x: p.x + p.w / 2, y: p.y + p.h / 2,
        vx: rand(-60, 60), vy: rand(-90, 10),
        life: 0.6, max: 0.6, color: sp.color, size: 2, grav: 0
      });
    }
  }
}

function drinkFlask(g, p) {
  const run = (window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
  if (run.flasks <= 0) {
    floatText(g, p.x + p.w / 2, p.y - 10, 'NO FLASKS', '#c9a227', 7);
    sfx('miss');
    return;
  }
  if (p.hp >= p.maxHp) {
    floatText(g, p.x + p.w / 2, p.y - 10, 'FULL', '#7fd2a0', 7);
    return;
  }
  run.flasks--;
  const heal = 48;
  p.hp = Math.min(p.maxHp, p.hp + heal);
  spark(g, p.x + p.w / 2, p.y + 8, 14, '#ffb35c', 90, 0.55);
  floatText(g, p.x + p.w / 2, p.y - 8, '+' + heal, '#7fd2a0', 9);
  sfx('flask');
}

function damagePlayer(g, dmg, srcX, target) {
  const p = target || g.player;
  if (!p || p.dead || p.iframes > 0) return false;
  const st = playerStats(g, p);
  let mult = 1 - clamp(st.armor / (st.armor + 55), 0, 0.65);
  if (p.ward > 0) mult *= 0.35;
  const final = Math.max(1, Math.round(dmg * mult));
  p.hp -= final;
  p.iframes = 0.72;
  p.flash = 0.2;
  p.state = 'hurt';
  p.t = 0;
  p.vx = sign((p.x + p.w / 2) - srcX) * 150;
  p.vy = -120;
  g.shake = Math.min(10, g.shake + 5);
  sfx('hurt');
  floatText(g, p.x + p.w / 2, p.y - 6, '-' + final, '#ff6b6b', 9);
  spark(g, p.x + p.w / 2, p.y + p.h / 2, 10, '#ff8a8a', 130, 0.35);
  if (st.thorns > 0) {
    for (const e of g.enemies) {
      if (!e.dead && Math.abs(e.x - p.x) < 70 && Math.abs(e.y - p.y) < 50) damageEnemy(g, e, st.thorns, p.x + p.w / 2, false, p);
    }
  }
  if (p.hp <= 0) { p.hp = 0; p.dead = true; }
  return true;
}

function updatePlayer(g, dt, who) {
  const p = who || g.player;
  if (!p || p.dead) return;
  const lv = g.level, st = playerStats(g, p);
  const run = (window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : g.run;
  const IN = inputOf(p);
  const press = n => !!(IN[n] && IN[n]());
  const held = n => !!(IN[n] && IN[n]());

  p.iframes = Math.max(0, p.iframes - dt);
  p.flash = Math.max(0, p.flash - dt);
  p.ward = Math.max(0, p.ward - dt);
  p.t += dt;
  p.anim += dt;

  // extra jumps come only from the equipped relic; every landing refills them
  // and taking the relic off caps them at once, so the air can never be farmed
  const airAllow = st.airJumps || 0;
  if (p.onGround) p.airJumps = airAllow;
  else if ((p.airJumps || 0) > airAllow) p.airJumps = airAllow;

  if (press('s1')) p.spell = 0;
  if (press('s2') && run.spells > 1) p.spell = 1;
  if (press('s3') && run.spells > 2) p.spell = 2;
  if (p.spell >= run.spells) p.spell = run.spells - 1;

  const resting = p.state === 'idle' || p.state === 'move';
  if (resting) {
    p.stamDelay -= dt;
    if (p.stamDelay <= 0) p.stam = Math.min(p.maxStam, p.stam + (34 + st.stamRegen) * dt);
  } else {
    p.stamDelay = 0.5;
  }
  p.mp = Math.min(p.maxMp, p.mp + (2.4 + st.manaRegen) * dt);
  if (p.foresight > 0) p.foresight = Math.max(0, p.foresight - dt);
  if (p.abilityCd) {
    for (const k in p.abilityCd) if (p.abilityCd[k] > 0) p.abilityCd[k] = Math.max(0, p.abilityCd[k] - dt);
  }

  const ax = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);

  if (resting) {
    if (ax !== 0) p.face = ax;
    const spd = 124 * st.moveSpd;
    p.vx = approach(p.vx, ax * spd, (p.onGround ? 1500 : 900) * dt);
    p.state = ax !== 0 ? 'move' : 'idle';

    const groundJump = (p.onGround || p.coyote > 0) && press('jump');
    if (groundJump) {
      p.vy = -352;
      p.onGround = false;
      p.coyote = 0;
      p.airJumps = airAllow;
      sfx('jump');
      spark(g, p.x + p.w / 2, p.y + p.h, 5, '#cfd6e6', 60, 0.25);
    } else if (!p.onGround && (p.airJumps || 0) > 0 && press('jump')) {
      // the cheese wheel: two more pushes, spent one at a time
      p.airJumps--;
      p.vy = -320;
      p.coyote = 0;
      sfx('jump');
      spark(g, p.x + p.w / 2, p.y + p.h, 7, '#ffd76a', 80, 0.3);
    }
    if (!held('jumpHeld') && p.vy < -120) p.vy += 1500 * dt;

    if (press('light')) startAttack(g, p, 'light');
    else if (press('heavy')) startAttack(g, p, 'heavy');
    else if (press('roll')) startRoll(g, p);
    else if (press('ability') && typeof startWeaponAbility === 'function') startWeaponAbility(g, p);
    else if (press('cast')) startCast(g, p);
    else if (press('flask')) drinkFlask(g, p);
  } else if (p.state === 'attack') {
    p.vx = approach(p.vx, p.face * 55, 700 * dt);
    if (p.t > 0.06 && p.t < 0.22) {
      const hb = attackHitbox(g, p);
      for (const e of g.enemies) {
        if (e.dead || p.hitSet.has(e)) continue;
        if (overlap(hb, e)) {
          p.hitSet.add(e);
          const d = playerDamage(g, p.attackType === 'heavy', p);
          damageEnemy(g, e, d.dmg, p.x + p.w / 2, d.crit, p);
          p.lastAttack = { dmg: d.dmg, heavy: p.attackType === 'heavy' };
        }
      }
      if (g.boss && !g.boss.dead && !p.hitSet.has(g.boss) && overlap(hb, g.boss)) {
        p.hitSet.add(g.boss);
        const d = playerDamage(g, p.attackType === 'heavy', p);
        damageBoss(g, g.boss, d.dmg, p.x + p.w / 2, d.crit, p);
        p.lastAttack = { dmg: d.dmg, heavy: p.attackType === 'heavy' };
      }
    }
    if (p.t >= p.dur) { p.state = 'idle'; p.t = 0; }
  } else if (p.state === 'ability') {
    p.vx = approach(p.vx, 0, 1600 * dt);
    if (!p.ablyDone && p.t >= (p.ablyAt || 0.18)) {
      p.ablyDone = true;
      if (typeof useWeaponAbility === 'function') useWeaponAbility(g, p);
    }
    if (p.t >= p.dur) { p.state = 'idle'; p.t = 0; }
  } else if (p.state === 'roll') {
    p.vx = p.rollDir * 292;
    if (p.t > 0.34) { p.state = 'idle'; p.t = 0; }
  } else if (p.state === 'cast') {
    p.vx = approach(p.vx, 0, 1200 * dt);
    if (p.t > 0.13 && !p.castDone) { p.castDone = true; castEffect(g, p); }
    if (p.t > 0.3) { p.state = 'idle'; p.t = 0; }
  } else if (p.state === 'hurt') {
    p.vx = approach(p.vx, 0, 420 * dt);
    if (p.t > 0.28) { p.state = 'idle'; p.t = 0; }
  }

  // a level can pull less: the Moon does
  p.vy += (lv.gravity || GRAV) * dt;
  if (p.vy > 640) p.vy = 640;
  moveEntity(p, dt, lv.plats);
  if (p.onGround) { p.coyote = 0.09; p.safeX = p.x; p.safeY = p.y; }

  if (g.fogActive && p.x < lv.arenaStart - 8) { p.x = lv.arenaStart - 8; p.vx = Math.max(0, p.vx); }
  if (p.x > lv.width - 30) p.x = lv.width - 30;
  if (p.x < 4) p.x = 4;

  if (p.hp <= 0) p.dead = true;
}

// ---------------------------------------------------------------- enemies
const ENEMY_TYPES = {
  husk: { w: 16, h: 26, hp: 34, dmg: 13, speed: 56, color: '#c9c2b4', accent: '#7a7364', gold: 4 },
  cultist: { w: 14, h: 24, hp: 26, dmg: 10, speed: 38, color: '#8fb6d6', accent: '#3c5a78', gold: 5 },
  bat: { w: 18, h: 12, hp: 18, dmg: 11, speed: 74, color: '#a48bc4', accent: '#4b3568', gold: 4 },
  brute: { w: 28, h: 36, hp: 82, dmg: 20, speed: 34, color: '#b98b6a', accent: '#5e3f2c', gold: 9 }
};

function createEnemy(type, x, y, level) {
  const t = ENEMY_TYPES[type] || ENEMY_TYPES.husk;
  const hp = Math.round(t.hp * (1 + level * 0.16));
  return {
    type, x, y: y - t.h, w: t.w, h: t.h, vx: 0, vy: 0, face: -1,
    hp, maxHp: hp, dmg: t.dmg * (1 + level * 0.09),
    speed: t.speed * (1 + level * 0.02),
    color: t.color, accent: t.accent, gold: t.gold,
    state: 'idle', t: 0, cool: rand(0.4, 1.4), onGround: false,
    iframes: 0, hurt: 0, dead: false, fired: false, wind: 0.5,
    anim: rand(0, 6), level
  };
}

function damageEnemy(g, e, dmg, srcX, crit, src) {
  if (!e || e.dead) return;
  const st = src ? playerStats(g, src) : g.stats;
  e.hp -= dmg;
  e.hurt = 0.14;
  e.iframes = 0.05;
  e.vx += sign(e.x + e.w / 2 - srcX) * 90;
  const srcRun = (src && window.__party && window.__party.runOf) ? window.__party.runOf(g, src) : g.run;
  const wep = (srcRun && srcRun.equipped) ? srcRun.equipped.weapon : null;
  const myth = !!(wep && (wep.mythic || wep.rarity >= 5));
  floatText(g, e.x + e.w / 2, e.y - 6, String(dmg), myth ? '#ffb14a' : (crit ? '#ffd76a' : '#ffffff'), crit || myth ? 10 : 8);
  spark(g, e.x + e.w / 2, e.y + e.h / 2, (crit ? 12 : 7) + (myth ? 6 : 0), myth ? '#ff9a3d' : '#ffd9a0', myth ? 150 : 120, myth ? 0.4 : 0.3);
  g.shake = Math.min(9, g.shake + (crit ? 5 : 3) + (myth ? 2 : 0));
  sfx('hit');
  if (st.lifesteal > 0) healPlayer(g, Math.max(1, Math.round(dmg * st.lifesteal)), src);
  if (e.hp <= 0) killEnemy(g, e, src);
}

function killEnemy(g, e, src) {
  e.dead = true;
  spark(g, e.x + e.w / 2, e.y + e.h / 2, 16, e.color, 170, 0.55);
  g.run.gold += e.gold;
  floatText(g, e.x + e.w / 2, e.y - 14, '+' + e.gold + 'g', '#e8bd63', 7);
  const st = src ? playerStats(g, src) : g.stats;
  if (st.healOnKill > 0) healPlayer(g, st.healOnKill, src);
  sfx('die');
}

function updateEnemy(g, e, dt) {
  if (e.dead) return;
  // both knights are valid prey; the near one is hunted this frame
  const p = nearestPlayer(g, e.x);
  if (e.iframes > 0) e.iframes -= dt;
  if (e.hurt > 0) e.hurt -= dt;
  if (e.rootT > 0) e.rootT = Math.max(0, e.rootT - dt);
  if (e.staggerT > 0) e.staggerT = Math.max(0, e.staggerT - dt);
  if (e.slowT > 0) {
    e.slowT = Math.max(0, e.slowT - dt);
    if (e.slowT <= 0 && e.slowBase) { e.speed = e.slowBase; e.slowBase = 0; }
  }
  e.t += dt;
  e.anim += dt;

  const locked = e.rootT > 0 || e.staggerT > 0;
  if (!p || p.dead) {
    e.vx = approach(e.vx, 0, 300 * dt);
  } else if (locked) {
    e.vx = approach(e.vx, 0, 600 * dt);
    if (e.type === 'bat') e.vy = approach(e.vy, 0, 600 * dt);
  } else if (e.state === 'idle' && Math.abs(p.x - e.x) > 360) {
    e.vx = approach(e.vx, 0, 300 * dt);
  } else if (e.type === 'husk') aiHusk(g, e, dt);
  else if (e.type === 'cultist') aiCultist(g, e, dt);
  else if (e.type === 'bat') aiBat(g, e, dt);
  else if (e.type === 'brute') aiBrute(g, e, dt);

  if (e.type === 'bat') {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.x = clamp(e.x, 60, g.level.width - 70);
    e.y = clamp(e.y, 40, g.level.groundY - e.h);
  } else {
    e.vy += (g.level.gravity || GRAV) * dt;
    moveEntity(e, dt, g.level.plats);
  }
  if (e.y > H + 240) e.dead = true;
}

function aiHusk(g, e, dt) {
  const p = nearestPlayer(g, e.x);
  if (!p) return;
  const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
  const adx = Math.abs(dx), ady = Math.abs((p.y + p.h) - (e.y + e.h));
  e.vx = 0;
  if (e.state === 'idle') {
    e.face = sign(dx);
    if (adx > 30 || ady > 26) { e.vx = e.face * e.speed; }
    if (adx < 36 && ady < 30) { e.state = 'wind'; e.t = 0; e.wind = Math.max(0.26, 0.55 - e.level * 0.015); }
  } else if (e.state === 'wind') {
    e.face = sign(dx);
    if (e.t > e.wind) { e.state = 'swing'; e.t = 0; e.fired = false; sfx('swing'); }
  } else if (e.state === 'swing') {
    e.vx = e.face * 60;
    if (!e.fired) {
      e.fired = true;
      const hb = { x: e.face > 0 ? e.x + e.w : e.x - 24, y: e.y + 2, w: 24, h: e.h - 4 };
      if (overlap(hb, p)) damagePlayer(g, e.dmg, e.x + e.w / 2, p);
    }
    if (e.t > 0.18) { e.state = 'rec'; e.t = 0; }
  } else if (e.state === 'rec') {
    if (e.t > 0.45) { e.state = 'idle'; e.t = 0; }
  }
}

function aiCultist(g, e, dt) {
  const p = nearestPlayer(g, e.x);
  if (!p) return;
  const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
  const adx = Math.abs(dx);
  e.cool -= dt;
  e.vx = 0;
  if (e.state === 'cast') {
    if (e.t > 0.35 && !e.fired) {
      e.fired = true;
      const sx = e.x + e.w / 2, sy = e.y + 8;
      const a = Math.atan2((p.y + p.h / 2) - sy, (p.x + p.w / 2) - sx);
      proj(g, {
        x: sx, y: sy, vx: Math.cos(a) * 168, vy: Math.sin(a) * 168,
        r: 4, dmg: e.dmg, color: e.color, life: 3, solid: true
      });
      sfx('cast');
    }
    if (e.t > 0.85) {
      e.state = 'idle'; e.t = 0; e.fired = false;
      e.cool = Math.max(0.9, 2.4 - e.level * 0.06);
    }
    return;
  }
  e.face = sign(dx);
  if (adx > 210) e.vx = e.face * e.speed;
  else if (adx < 120) e.vx = -e.face * e.speed;
  if (e.cool <= 0 && adx < 340) { e.state = 'cast'; e.t = 0; e.fired = false; }
}

function aiBat(g, e, dt) {
  const p = nearestPlayer(g, e.x);
  if (!p) return;
  const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
  const dy = (p.y + p.h / 2) - (e.y + e.h / 2);
  e.cool -= dt;
  e.face = sign(dx);
  if (e.state === 'dive') {
    if (overlap(e, p)) damagePlayer(g, e.dmg, e.x + e.w / 2, p);
    if (e.t > 0.5) { e.state = 'idle'; e.t = 0; e.cool = 1.3; e.vx *= 0.3; e.vy *= 0.3; }
    return;
  }
  const hoverY = p.y - 16;
  e.vx = approach(e.vx, e.face * e.speed, 300 * dt);
  e.vy = approach(e.vy, clamp((hoverY - e.y) * 2.2, -120, 120) + Math.sin(e.t * 4) * 30, 400 * dt);
  if (e.cool <= 0 && Math.abs(dx) < 140 && dy > -30) {
    e.state = 'dive';
    e.t = 0;
    e.vx = e.face * 250;
    e.vy = 170;
  }
}

function aiBrute(g, e, dt) {
  const p = nearestPlayer(g, e.x);
  if (!p) return;
  const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
  const adx = Math.abs(dx);
  e.cool -= dt;
  e.vx = 0;
  if (e.state === 'idle') {
    e.face = sign(dx);
    if (adx < 82 && Math.abs((p.y + p.h) - (e.y + e.h)) < 44) { e.state = 'wind'; e.t = 0; e.fired = false; }
    else e.vx = e.face * e.speed;
  } else if (e.state === 'wind') {
    e.face = sign(dx);
    if (e.t > 0.55) { e.state = 'slam'; e.t = 0; e.fired = false; }
  } else if (e.state === 'slam') {
    if (!e.fired) {
      e.fired = true;
      const hb = { x: e.x - 30, y: e.y + e.h - 20, w: e.w + 60, h: 30 };
      if (overlap(hb, p)) damagePlayer(g, e.dmg, e.x + e.w / 2, p);
      g.shake = Math.max(g.shake, 6);
      spark(g, e.x + e.w / 2, e.y + e.h, 12, e.accent, 140, 0.4);
      proj(g, { x: e.x + e.w / 2, y: e.y + e.h - 8, vx: 175, vy: 0, r: 6, dmg: e.dmg * 0.7, color: e.accent, life: 1.1, kind: 'wave' });
      proj(g, { x: e.x + e.w / 2, y: e.y + e.h - 8, vx: -175, vy: 0, r: 6, dmg: e.dmg * 0.7, color: e.accent, life: 1.1, kind: 'wave' });
    }
    if (e.t > 0.5) { e.state = 'rec'; e.t = 0; }
  } else if (e.state === 'rec') {
    if (e.t > 0.7) { e.state = 'idle'; e.t = 0; }
  }
}

// ---------------------------------------------------------------- projectiles
function proj(g, o) {
  g.projectiles.push(Object.assign({
    x: 0, y: 0, vx: 0, vy: 0, r: 5, dmg: 10, color: '#ffb35c', team: 'enemy',
    life: 4, t: 0, homing: 0, grav: 0, solid: false, kind: 'bolt', dead: false
  }, o));
}

function updateProjectile(g, pr, dt) {
  pr.t += dt;
  pr.life -= dt;
  if (pr.life <= 0) { pr.dead = true; return; }
  if (pr.homing) {
    const p = nearestPlayer(g, pr.x) || g.player;
    if (!p) { pr.dead = true; return; }
    const a = Math.atan2((p.y + p.h / 2) - pr.y, (p.x + p.w / 2) - pr.x);
    const sp = Math.hypot(pr.vx, pr.vy) || 120;
    pr.vx = approach(pr.vx, Math.cos(a) * sp, pr.homing * 340 * dt);
    pr.vy = approach(pr.vy, Math.sin(a) * sp, pr.homing * 340 * dt);
  }
  pr.vy += pr.grav * dt;
  pr.x += pr.vx * dt;
  pr.y += pr.vy * dt;

  if (pr.solid) {
    const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
    for (let i = 0; i < g.level.plats.length; i++) {
      const pl = g.level.plats[i];
      if (pl.oneway) continue;
      if (overlap(box, pl)) {
        pr.dead = true;
        spark(g, pr.x, pr.y, 4, pr.color, 60, 0.22);
        return;
      }
    }
  }

  const box = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
  if (pr.team === 'enemy') {
    // one bolt can find either knight, never the same one twice
    for (const p of [g.player, g.p2, g.p3, g.p4]) {
      if (!p || p.dead || !overlap(box, p)) continue;
      damagePlayer(g, pr.dmg, pr.x, p);
      pr.dead = true;
      spark(g, pr.x, pr.y, 6, pr.color, 100, 0.25);
      break;
    }
  } else {
    const hitSet = pr.hitSet || (pr.hitSet = new Set());
    for (const e of g.enemies) {
      if (!e.dead && !hitSet.has(e) && overlap(box, e)) {
        hitSet.add(e);
        damageEnemy(g, e, pr.dmg, pr.x, false, pr.src);
        if (!pr.pierce) { pr.dead = true; break; }
      }
    }
    if (!pr.dead && g.boss && !g.boss.dead && !hitSet.has(g.boss) && overlap(box, g.boss)) {
      hitSet.add(g.boss);
      damageBoss(g, g.boss, pr.dmg, pr.x, false, pr.src);
      if (!pr.pierce) pr.dead = true;
    }
  }

  if (pr.y > H + 90 || pr.x < -80 || pr.x > g.level.width + 90) pr.dead = true;
}

// ---------------------------------------------------------------- bosses
function createBoss(def, level) {
  return {
    name: def.name, ai: def.ai,
    x: def.x, y: def.y, w: def.w, h: def.h,
    vx: 0, vy: 0, face: -1, onGround: false, flying: false,
    hp: def.hp, maxHp: def.hp, dmg: def.dmg, color: def.color,
    state: 'intro', t: 0, dur: 1, cool: 1.4, phase: 1, fired: 0, did: false,
    iframes: 0, hurt: 0, dead: false, enraged: false, anim: 0,
    level, next: 'slam', rainTimer: 5
  };
}

function damageBoss(g, b, dmg, srcX, crit, src) {
  if (!b || b.dead) return;
  b.hp -= dmg;
  b.hurt = 0.12;
  if (src) b.lastPlayerHit = src;      // Bigfoot's machete is not a player counter
  const wepb = (g.run && g.run.equipped) ? g.run.equipped.weapon : null;
  const mythb = !!(wepb && (wepb.mythic || wepb.rarity >= 5));
  floatText(g, b.x + b.w / 2, b.y - 8, String(dmg), mythb ? '#ffb14a' : (crit ? '#ffd76a' : '#ffffff'), crit || mythb ? 10 : 8);
  spark(g, b.x + b.w / 2, b.y + b.h / 2, (crit ? 10 : 6) + (mythb ? 6 : 0), mythb ? '#ff9a3d' : '#ffe6b0', 150, 0.32);
  g.shake = Math.min(9, g.shake + (crit ? 4 : 2) + (mythb ? 2 : 0));
  sfx('hit');
  const st2 = src ? playerStats(g, src) : g.stats;
  if (st2.lifesteal > 0) healPlayer(g, Math.max(1, Math.round(dmg * st2.lifesteal)), src);
  if (b.hp <= 0) { b.hp = 0; bossDie(g, b); }
}

function bossProj(g, b, vx, vy, r, mult, color, opts) {
  proj(g, Object.assign({
    x: b.x + b.w / 2, y: b.y + b.h / 2,
    vx, vy, r: r || 5, dmg: b.dmg * (mult || 1),
    color: color || b.color, life: 4.5, solid: true
  }, opts || {}));
}

function bossRain(g, b) {
  const lv = g.level;
  const n = b.enraged ? 9 : 6;
  for (let k = 0; k < n; k++) {
    g.projectiles.push({
      x: lv.arenaStart + 20 + Math.random() * (lv.arenaW - 30),
      y: -12 - k * 18, vx: 0, vy: 215, r: 6,
      dmg: b.dmg * 0.55, color: b.color, team: 'enemy',
      life: 5, kind: 'fall', solid: false, homing: 0, grav: 0, t: 0, dead: false
    });
  }
  sfx('boss');
}

function bossFan(g, b, count, spread, speed) {
  const p = g.player;
  const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2));
  for (let k = 0; k < count; k++) {
    const a = ang + (k - (count - 1) / 2) * spread;
    bossProj(g, b, Math.cos(a) * speed, Math.sin(a) * speed, 5, 0.72, b.color, { solid: true });
  }
  sfx('cast');
}

function updateBoss(g, b, dt) {
  if (!b || b.dead) return;
  b.t += dt;
  b.anim += dt;
  if (b.iframes > 0) b.iframes -= dt;
  if (b.hurt > 0) b.hurt -= dt;

  if (!b.enraged && b.hp < b.maxHp * 0.5) {
    b.enraged = true;
    b.phase = 2;
    g.shake = 10;
    spark(g, b.x + b.w / 2, b.y + b.h / 2, 34, b.color, 230, 0.7);
    floatText(g, b.x + b.w / 2, b.y - 14, 'ENRAGED', '#ff5c4d', 10);
    sfx('boss');
  }

  if (b.state === 'intro') {
    if (b.t > 1.2) { setBoss(b, 'idle'); b.cool = 1.2; }
  } else {
    // a campaign boss may bring its own attack choices; every other boss keeps
    // the shipped pattern
    const ai = (typeof b.aiFn === 'function') ? b.aiFn : (BOSS_AI[b.ai] || bossBrute);
    ai(g, b, dt);
  }

  if (!b.flying) {
    b.vy += (g.level.gravity || 1300) * dt;
    moveEntity(b, dt, g.level.plats);
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.x = clamp(b.x, g.level.arenaStart + 16, g.level.width - 40);
    b.y = clamp(b.y, 50, g.level.groundY - b.h);
  }
  if (b.x < g.level.arenaStart + 6) { b.x = g.level.arenaStart + 6; b.vx = Math.abs(b.vx); }
  if (b.x + b.w > g.level.width - 10) { b.x = g.level.width - 10 - b.w; b.vx = -Math.abs(b.vx); }
}

function bossBrute(g, b, dt) {
  const p = g.player;
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  const adx = Math.abs(dx);
  const spd = 46 * (b.enraged ? 1.35 : 1);
  switch (b.state) {
    case 'idle':
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * spd, 500 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.face = sign(dx);
        b.next = adx < 145 ? 'slam' : (Math.random() < 0.5 ? 'charge' : 'slam');
        b.dur = b.enraged ? 0.34 : 0.5;
        setBoss(b, 'tell');
      }
      break;
    case 'tell':
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.5)) {
        if (b.next === 'slam') {
          setBoss(b, 'slam');
          b.vy = -440;
          b.vx = clamp(dx * 2.0, -310, 310);
        } else {
          setBoss(b, 'charge');
          b.vx = b.face * 390;
          sfx('swing');
        }
      }
      break;
    case 'slam':
      if (b.onGround && b.t > 0.2) {
        g.shake = 9;
        sfx('boss');
        spark(g, b.x + b.w / 2, b.y + b.h, 18, b.color, 180, 0.5);
        const n = b.enraged ? 3 : 2;
        for (let k = 0; k < n; k++) {
          proj(g, {
            x: b.x + b.w / 2, y: b.y + b.h - 10,
            vx: (k - (n - 1) / 2) * 150, vy: 0, r: 7,
            dmg: b.dmg * 0.8, color: b.color, team: 'enemy',
            life: 1.5, kind: 'wave', solid: true, homing: 0, grav: 0, t: 0, dead: false
          });
        }
        const hb = { x: b.x - 34, y: b.y + b.h - 24, w: b.w + 68, h: 34 };
        for (const q of playersInHit(g, hb)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
        setBoss(b, 'rec');
        b.dur = 0.7;
      }
      break;
    case 'charge': {
      if (b.t < 0.55) b.vx = b.face * 390;
      else { b.vx = approach(b.vx, 0, 900 * dt); if (b.t > 0.95) { setBoss(b, 'rec'); b.dur = 0.55; } }
      const hb = { x: b.x - 6, y: b.y + 6, w: b.w + 12, h: b.h - 8 };
      for (const q of playersInHit(g, hb)) damagePlayer(g, b.dmg * 0.85, b.x + b.w / 2, q);
      break;
    }
    case 'rec':
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.7)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.4, 0.9) : rand(0.9, 1.6);
      }
      break;
  }
}

function bossCaster(g, b, dt) {
  const p = g.player;
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  const adx = Math.abs(dx);
  b.face = sign(dx);
  switch (b.state) {
    case 'idle':
      b.vx = approach(b.vx, (adx < 180 ? -b.face : b.face) * 42, 300 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = pick(['fan', 'fan', 'orb', 'rain']);
        b.dur = b.enraged ? 0.4 : 0.6;
        setBoss(b, 'tell');
      }
      break;
    case 'tell':
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.6)) setBoss(b, b.next);
      break;
    case 'fan': {
      const n = b.enraged ? 5 : 3;
      if (b.fired < n && b.t > 0.14 + b.fired * 0.14) {
        const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2));
        const a = ang + (b.fired - (n - 1) / 2) * 0.24;
        bossProj(g, b, Math.cos(a) * 205, Math.sin(a) * 205, 5, 0.72, b.color, { solid: true });
        sfx('cast');
        b.fired++;
      }
      if (b.t > 0.2 + n * 0.14 + 0.25) { setBoss(b, 'rec'); b.dur = 0.5; }
      break;
    }
    case 'orb':
      if (!b.did) {
        b.did = true;
        const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2));
        bossProj(g, b, Math.cos(ang) * 130, Math.sin(ang) * 130, 9, 0.9, '#ff8a5c', { homing: 1.5, life: 5 });
        sfx('cast');
      }
      if (b.t > 0.6) { setBoss(b, 'rec'); b.dur = 0.5; }
      break;
    case 'rain':
      if (!b.did) { b.did = true; bossRain(g, b); }
      if (b.t > 0.6) { setBoss(b, 'rec'); b.dur = 0.6; }
      break;
    case 'rec':
      if (b.t > (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.5, 1.0) : rand(1.1, 1.9);
      }
      break;
  }
}

function bossFlyer(g, b, dt) {
  b.flying = true;
  const p = g.player;
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  b.face = sign(dx);
  switch (b.state) {
    case 'idle':
      b.vx = approach(b.vx, clamp(dx * 1.5, -95, 95), 260 * dt);
      b.vy = approach(b.vy, clamp((p.y - 78 - b.y) * 1.2, -80, 80) + Math.sin(b.anim * 2.4) * 26, 240 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = Math.random() < 0.55 ? 'dive' : 'burst';
        b.dur = b.enraged ? 0.35 : 0.5;
        setBoss(b, 'tell');
      }
      break;
    case 'tell':
      b.vx = approach(b.vx, 0, 700 * dt);
      b.vy = approach(b.vy, 0, 700 * dt);
      if (b.t > (b.dur || 0.5)) {
        if (b.next === 'dive') {
          setBoss(b, 'dive');
          const a = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2));
          b.vx = Math.cos(a) * 335;
          b.vy = Math.sin(a) * 335;
          sfx('swing');
        } else setBoss(b, 'burst');
      }
      break;
    case 'dive':
      for (const q of playersInHit(g, b)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
      if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.8; b.vx *= 0.2; b.vy *= 0.2; }
      break;
    case 'burst': {
      if (!b.did) {
        b.did = true;
        const n = b.enraged ? 12 : 8;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + b.anim;
          bossProj(g, b, Math.cos(a) * 150, Math.sin(a) * 150, 4, 0.62, b.color, { solid: true });
        }
        sfx('boss');
      }
      if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.7; }
      break;
    }
    case 'rec':
      b.vx = approach(b.vx, 0, 300 * dt);
      b.vy = approach(b.vy, 0, 300 * dt);
      if (b.t > (b.dur || 0.7)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.5, 1.0) : rand(1.1, 1.8);
      }
      break;
  }
}

function bossDuelist(g, b, dt) {
  const p = g.player;
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  const adx = Math.abs(dx);
  switch (b.state) {
    case 'idle':
      b.face = sign(dx);
      b.vx = approach(b.vx, b.face * 56, 900 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.face = sign(dx);
        b.dur = b.enraged ? 0.26 : 0.4;
        setBoss(b, 'tell');
      }
      break;
    case 'tell':
      b.vx = approach(b.vx, 0, 1400 * dt);
      if (b.t > (b.dur || 0.4)) {
        if (adx < 90) setBoss(b, 'slash');
        else { setBoss(b, 'dash'); b.vx = b.face * 470; sfx('swing'); }
      }
      break;
    case 'dash':
      if (b.t < 0.35) {
        const dashBox = { x: b.x - 6, y: b.y, w: b.w + 12, h: b.h };
        for (const q of playersInHit(g, dashBox)) damagePlayer(g, b.dmg * 0.8, b.x + b.w / 2, q);
      } else setBoss(b, 'slash');
      break;
    case 'slash': {
      b.vx = approach(b.vx, 0, 1200 * dt);
      if (!b.did) {
        b.did = true;
        const hb = { x: b.face > 0 ? b.x + b.w : b.x - 46, y: b.y + 6, w: 46, h: b.h - 12 };
        for (const q of playersInHit(g, hb)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
        spark(g, b.x + b.w / 2 + b.face * 30, b.y + b.h / 2, 8, '#ffffff', 150, 0.3);
        sfx('swing');
      }
      if (b.t > 0.4) { setBoss(b, 'rec'); b.dur = b.enraged ? 0.32 : 0.58; }
      break;
    }
    case 'rec':
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.58)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.3, 0.8) : rand(0.8, 1.4);
      }
      break;
  }
}

function bossSummoner(g, b, dt) {
  const p = g.player;
  const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
  b.face = sign(dx);
  switch (b.state) {
    case 'idle':
      b.vx = approach(b.vx, clamp(dx * 0.4, -40, 40), 260 * dt);
      b.cool -= dt;
      if (b.cool <= 0) {
        b.next = pick(['summon', 'fan', 'orb']);
        b.dur = 0.5;
        setBoss(b, 'tell');
      }
      break;
    case 'tell':
      b.vx = approach(b.vx, 0, 900 * dt);
      if (b.t > (b.dur || 0.5)) setBoss(b, b.next);
      break;
    case 'summon':
      if (!b.did) {
        b.did = true;
        const types = ['husk', 'husk', 'bat'];
        const n = b.enraged ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const e = createEnemy(types[k % types.length], b.x + (k - 1) * 40, g.level.groundY, b.level);
          e.state = 'idle';
          g.enemies.push(e);
          spark(g, e.x + e.w / 2, e.y + e.h / 2, 10, b.color, 120, 0.5);
        }
        sfx('boss');
      }
      if (b.t > 0.7) { setBoss(b, 'rec'); b.dur = 0.6; }
      break;
    case 'fan':
      if (!b.did) { b.did = true; bossFan(g, b, b.enraged ? 5 : 3, 0.26, 195); }
      if (b.t > 0.6) { setBoss(b, 'rec'); b.dur = 0.55; }
      break;
    case 'orb':
      if (!b.did) {
        b.did = true;
        const ang = Math.atan2((p.y + p.h / 2) - (b.y + b.h / 2), (p.x + p.w / 2) - (b.x + b.w / 2));
        bossProj(g, b, Math.cos(ang) * 125, Math.sin(ang) * 125, 9, 0.85, '#ff8a5c', { homing: 1.6, life: 5 });
      }
      if (b.t > 0.55) { setBoss(b, 'rec'); b.dur = 0.5; }
      break;
    case 'rec':
      if (b.t > (b.dur || 0.5)) {
        setBoss(b, 'idle');
        b.cool = b.enraged ? rand(0.6, 1.2) : rand(1.2, 2.0);
      }
      break;
  }
}

function bossLord(g, b, dt) {
  b.rainTimer -= dt;
  if (b.rainTimer <= 0) {
    b.rainTimer = b.enraged ? 5.5 : 7.5;
    bossRain(g, b);
  }
  bossBrute(g, b, dt);
  if (b.enraged && b.state === 'rec' && !b.did) {
    b.did = true;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + b.anim;
      bossProj(g, b, Math.cos(a) * 130, Math.sin(a) * 130, 5, 0.5, b.color, { solid: true });
    }
  }
}

const BOSS_AI = {
  brute: bossBrute,
  caster: bossCaster,
  flyer: bossFlyer,
  duelist: bossDuelist,
  summoner: bossSummoner,
  lord: bossLord
};

// ---------------------------------------------------------------- drawing
function drawPlayer(g, p) {
  if (!p || p.dead) return;
  if (p.iframes > 0 && p.flash <= 0 && Math.floor(g.time * 26) % 2 === 0) return;

  const fx = Math.round(p.x), fy = Math.round(p.y);
  const walk = Math.abs(p.vx) > 14 && p.onGround;
  const step = walk ? Math.sin(g.time * 17) : 0;
  const tint = p.flash > 0 ? '#ffffff' : null;
  const steel = tint || '#c6cedd';
  const dark = tint || '#69738a';
  const blade = '#e2e9f7';
  const accent = g.level.def.accent;

  ctx.save();
  ctx.translate(fx + (p.face > 0 ? 0 : p.w), fy);
  ctx.scale(p.face, 1);

  // cape
  rect(-3, 7, 4, 12 - Math.abs(step) * 2, '#3b4459');
  // legs
  rect(2, 16, 3, 6 + step * 1.5, dark);
  rect(7, 16, 3, 6 - step * 1.5, dark);
  // body
  rect(1, 7, 10, 10, steel);
  rect(1, 7, 10, 2, '#eef3ff');
  rect(1, 13, 10, 2, '#8d97ad');
  // pauldron
  rect(0, 7, 3, 4, '#9aa6bd');
  // head
  rect(2, 0, 8, 7, steel);
  rect(2, 0, 8, 1, '#f2f6ff');
  rect(3, 2, 6, 2, '#10141b');
  rect(5, 2, 2, 2, accent);
  // belt
  rect(2, 16, 8, 2, '#2c3242');

  // weapon
  if (p.state === 'attack') {
    const prog = clamp(p.t / p.dur, 0, 1);
    const swing = lerp(-1.15, 1.5, prog);
    // a mythic blade leaves a trail of its own: longer, orange, always burning
    const wep = (g && g.run && g.run.equipped) ? g.run.equipped.weapon : null;
    const myth = !!(wep && (wep.mythic || wep.rarity >= 5));
    ctx.save();
    ctx.translate(9, 13);
    ctx.rotate(swing);
    rect(0, -1, (myth ? 24 : 20) * playerStats(g, p).reach, myth ? 3 : 2,
      myth ? '#ffb14a' : (p.attackType === 'heavy' ? '#ffe6b0' : blade));
    rect(0, 1, 4, 2, '#8b6b3f');
    ctx.restore();
    ctx.globalAlpha = myth ? 0.30 : 0.18;
    ctx.fillStyle = myth ? '#ff8a2b' : accent;
    ctx.beginPath();
    ctx.arc(9, 13, (myth ? 26 : 22) * playerStats(g, p).reach, -1.2, swing);
    ctx.lineTo(9, 13);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    rect(10, 10, 2, 11, blade);
    rect(9, 9, 4, 2, '#8b6b3f');
  }

  ctx.restore();

  // ward bubble
  if (p.ward > 0) {
    ctx.globalAlpha = 0.35 + Math.sin(g.time * 12) * 0.1;
    ctx.strokeStyle = '#7fd2ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawEnemy(g, e) {
  if (e.dead) return;
  const x = Math.round(e.x), y = Math.round(e.y);
  const hurt = e.hurt > 0;
  const col = hurt ? '#ffffff' : e.color;
  const acc = hurt ? '#ffffff' : e.accent;
  const face = e.face;

  if (e.type === 'husk') {
    rect(x + 3, y + 14, 3, 10, acc);
    rect(x + 9, y + 14, 3, 10, acc);
    rect(x + 2, y + 6, 12, 9, col);
    rect(x + 2, y + 6, 12, 2, '#e6e0d2');
    rect(x + 4, y + 1, 8, 6, col);
    rect(x + 5, y + 3, 2, 2, '#ff6b4d');
    rect(x + 9, y + 3, 2, 2, '#ff6b4d');
    const sx = face > 0 ? x + e.w : x - 12;
    rect(sx, y + 8, 12, 2, '#d9d2c2');
    if (e.state === 'wind') rect(x + (face > 0 ? e.w : -22), y + 4, 22, 14, 'rgba(255,90,60,0.16)');
  } else if (e.type === 'cultist') {
    rect(x + 2, y + 12, 10, 12, col);
    rect(x + 2, y + 12, 10, 3, acc);
    rect(x + 4, y + 3, 6, 9, col);
    rect(x + 5, y + 6, 1, 2, '#bff0ff');
    rect(x + 8, y + 6, 1, 2, '#bff0ff');
    const sx = face > 0 ? x + e.w : x - 8;
    rect(sx, y + 4, 2, 18, '#7a6242');
    rect(sx - 1, y + 2, 4, 3, acc);
    if (e.state === 'cast') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(sx + 1, y + 3, 5 + Math.sin(g.time * 20) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (e.type === 'bat') {
    const flap = Math.sin(e.anim * 16) * 5;
    rect(x + 2, y + 3, 14, 7, col);
    rect(x + 6, y + 1, 6, 4, col);
    rect(x - 6, y + 2 - flap, 8, 6, acc);
    rect(x + 16, y + 2 + flap, 8, 6, acc);
    rect(x + 3, y + 5, 2, 2, '#ff4d4d');
    rect(x + 12, y + 5, 2, 2, '#ff4d4d');
  } else {
    rect(x + 2, y + 16, 6, 20, acc);
    rect(x + 20, y + 16, 6, 20, acc);
    rect(x, y + 4, 28, 14, col);
    rect(x, y + 4, 28, 3, '#e0c0a4');
    rect(x + 5, y - 6, 18, 11, col);
    rect(x + 8, y - 2, 4, 3, '#ff5c3d');
    rect(x + 16, y - 2, 4, 3, '#ff5c3d');
    rect(x + 26, y + 6, 12, 6, '#6b4b32');
    rect(x + 30, y + 2, 6, 22, '#6b4b32');
    if (e.state === 'wind' || e.state === 'slam') rect(x - 10, y + e.h - 12, e.w + 20, 10, 'rgba(255,90,60,0.2)');
  }

  // tiny hp pip
  const frac = clamp(e.hp / e.maxHp, 0, 1);
  if (frac < 1) {
    rect(x, y - 6, e.w, 2, '#12141a');
    rect(x, y - 6, e.w * frac, 2, '#d24a4a');
  }
}

function drawBoss(g, b) {
  if (!b || b.dead) return;
  const x = Math.round(b.x), y = Math.round(b.y);
  const hurt = b.hurt > 0;
  const col = hurt ? '#ffffff' : b.color;
  const glow = b.enraged ? '#ff4d3d' : b.color;

  ctx.globalAlpha = b.enraged ? 0.16 + Math.sin(g.time * 6) * 0.05 : 0.08;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x + b.w / 2, y + b.h / 2, b.w, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (b.ai === 'brute' || b.ai === 'lord') {
    rect(x + 6, y + b.h - 18, 10, 18, '#2c2a30');
    rect(x + b.w - 16, y + b.h - 18, 10, 18, '#2c2a30');
    rect(x, y + 12, b.w, b.h - 26, col);
    rect(x, y + 12, b.w, 5, '#ffffff44');
    rect(x + 8, y - 6, b.w - 16, 20, col);
    rect(x + 12, y + 2, 6, 4, '#ff4d3d');
    rect(x + b.w - 18, y + 2, 6, 4, '#ff4d3d');
    // horns
    rect(x + 4, y - 16, 5, 12, '#e8e0d0');
    rect(x + b.w - 9, y - 16, 5, 12, '#e8e0d0');
    // arm / club
    const ax = b.face > 0 ? x + b.w : x - 18;
    rect(ax, y + 20, 18, 10, '#6b4b32');
    rect(b.face > 0 ? x + b.w + 10 : x - 30, y + 6, 8, 30, '#8a6440');
    if (b.state === 'tell') rect(x - 14, y + b.h - 10, b.w + 28, 10, 'rgba(255,80,50,0.25)');
    if (b.ai === 'lord') {
      rect(x + 12, y - 22, 6, 8, '#ffd76a');
      rect(x + b.w / 2 - 3, y - 26, 6, 12, '#ffd76a');
      rect(x + b.w - 18, y - 22, 6, 8, '#ffd76a');
    }
  } else if (b.ai === 'caster' || b.ai === 'summoner') {
    rect(x + 2, y + 14, b.w - 4, b.h - 14, col);
    rect(x + 2, y + 14, b.w - 4, 4, '#ffffff33');
    rect(x + 8, y + 2, b.w - 16, 14, col);
    for (let k = 0; k < 3; k++) {
      rect(x + 12 + k * 7, y + 6, 3, 3, '#ff4d4d');
    }
    const sx = b.face > 0 ? x + b.w : x - 10;
    rect(sx, y + 2, 4, b.h - 8, '#6b5334');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(sx + 2, y + 2, 7 + Math.sin(g.time * 8) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(x + 4, y + b.h - 6, b.w - 8, 6, '#1a1a24');
  } else if (b.ai === 'flyer') {
    const flap = Math.sin(b.anim * 9) * 8;
    rect(x + 8, y + 8, b.w - 16, b.h - 12, col);
    rect(x + 4, y + 2, b.w - 8, 12, col);
    rect(x - 10, y + 6 - flap, 18, 12, '#ffffff55');
    rect(x + b.w - 8, y + 6 + flap, 18, 12, '#ffffff55');
    rect(x + 12, y + 6, 4, 3, '#ff4d3d');
    rect(x + b.w - 16, y + 6, 4, 3, '#ff4d3d');
    rect(x + b.w / 2 - 2, y - 8, 4, 10, '#ffd76a');
  } else {
    // duelist
    rect(x + 6, y + 18, 6, b.h - 18, '#2c2a30');
    rect(x + b.w - 12, y + 18, 6, b.h - 18, '#2c2a30');
    rect(x + 4, y + 10, b.w - 8, b.h - 22, col);
    rect(x + 4, y + 10, b.w - 8, 4, '#ffffff44');
    rect(x + 8, y, b.w - 16, 12, col);
    rect(x + 10, y + 4, 3, 2, '#ff4d3d');
    rect(x + b.w - 13, y + 4, 3, 2, '#ff4d3d');
    const d = b.face;
    rect(d > 0 ? x + b.w : x - 26, y + 16, 26, 3, '#eef3ff');
    rect(d > 0 ? x + b.w + 20 : x - 30, y + 16, 6, 3, '#eef3ff');
  }
}

function drawProjectiles(g) {
  for (const pr of g.projectiles) {
    if (pr.dead) continue;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pr.x - pr.r * 0.2, pr.y - pr.r * 0.2, Math.max(1, pr.r * 0.35), 0, Math.PI * 2);
    ctx.fill();
    if (pr.kind === 'wave') {
      rect(pr.x - 2, pr.y + pr.r, 4, 14, pr.color);
    }
  }
}

function drawChest(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  if (c.opened) {
    rect(x - 10, y + 12, 20, 6, '#4a3320');
    rect(x - 10, y + 2, 20, 3, '#6b4a2a');
  } else {
    rect(x - 10, y + 4, 20, 14, '#6b4a2a');
    rect(x - 10, y, 20, 6, '#8a6136');
    rect(x - 10, y + 4, 20, 2, '#c9a227');
    rect(x - 2, y + 6, 4, 6, '#e8bd63');
    ctx.globalAlpha = 0.18 + Math.sin(g.time * 3) * 0.06;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(x, y + 8, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawEmber(g, em) {
  const x = Math.round(em.x), y = Math.round(em.y);
  rect(x - 6, y + 16, 12, 6, '#2a2a32');
  const f = Math.sin(g.time * 12) * 2;
  if (!em.used) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ffb35c';
    ctx.beginPath();
    ctx.arc(x, y + 6, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(x - 3, y + 4 + f, 6, 14 - f, '#ffcf80');
    rect(x - 1, y - 2 - f, 2, 8, '#fff0c0');
    rect(x - 5, y + 10, 10, 8, '#ff8a3d');
  } else {
    rect(x - 4, y + 10, 8, 8, '#4a4238');
    rect(x - 2, y + 12, 4, 4, '#ff8a3d');
  }
}

function drawCorpse(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  ctx.globalAlpha = 0.22 + Math.sin(g.time * 3.5) * 0.07;
  ctx.fillStyle = '#7fd2ff';
  ctx.beginPath();
  ctx.arc(x + 6, y + 4, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  rect(x + 1, y + 10, 10, 12, '#454f66');
  rect(x + 1, y + 6, 10, 5, '#5d6a85');
  rect(x + 3, y + 2, 6, 6, '#7d8aa8');
  const bob = Math.sin(g.time * 3) * 2;
  rect(x + 4, y - 8 + bob, 4, 4, '#a8ecff');
  rect(x + 5, y - 10 + bob, 2, 2, '#ffffff');
}

function drawGate(g, open) {
  const x = Math.round(g.level.gate.x), y = Math.round(g.level.gate.y);
  rect(x - 22, y, 44, 78, open ? '#2a1f16' : '#15161c');
  rect(x - 22, y, 4, 78, '#6b4a2a');
  rect(x + 18, y, 4, 78, '#6b4a2a');
  rect(x - 22, y, 44, 4, '#6b4a2a');
  if (open) {
    ctx.globalAlpha = 0.5 + Math.sin(g.time * 4) * 0.15;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(x, y + 38, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    rect(x - 14, y + 6, 28, 66, '#e8bd63');
    rect(x - 8, y + 16, 16, 56, '#fff3c4');
  } else {
    rect(x - 14, y + 8, 28, 62, '#1d1f28');
    rect(x - 2, y + 32, 4, 12, '#3a3d4a');
  }
}
