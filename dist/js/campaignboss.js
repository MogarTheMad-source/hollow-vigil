/* Hollow Vigil: the thirteen main campaign bosses.
   This file touches only a boss marked as a campaign boss by its level. It
   adds one 10% health step, then chooses among that boss's existing attacks
   with a small amount of learning per level.

   New Game+ and co-op still wrap createBoss after this file: they multiply the
   health this file made, once each. No other boss gets the health step or the
   new attack choices. Optional, event, hidden-room and alternate-world bosses
   keep the shipped AI in js/entities.js. */
(function () {
  'use strict';
  if (typeof createBoss !== 'function' || typeof LEVELS === 'undefined') return;
  if (typeof rand !== 'function' || typeof clamp !== 'function' || typeof sign !== 'function') return;

  const HEALTH_STEP = 1.10;

  // Only a boss built by buildLevel for the thirteen levels carries this mark.
  // The mark is copied into the level, not into the shared definition, so an
  // optional or event boss can never pick up the campaign rules by accident.
  function isCampaign(def) {
    return !!(def && def.campaign === true);
  }

  function tier(b) { return clamp(Number(b.campaignTier) || 0, 0, 1); }

  function target(g, b) {
    if (typeof nearestPlayer === 'function') {
      const p = nearestPlayer(g, b.x + b.w / 2);
      if (p) return p;
    }
    return g.player;
  }

  // a tell is still a tell: it never drops below a readable quarter second
  function tell(b, base) {
    return Math.max(0.24, base * (1 - 0.22 * tier(b)));
  }

  // rest between attacks: early bosses are close to the shipped pace, the last
  // bosses recover faster; a second phase is faster again
  function rest(b, lo, hi) {
    const f = (1 - 0.30 * tier(b)) * (b.enraged ? 0.80 : 1);
    return rand(Math.max(0.18, lo * f), Math.max(0.28, hi * f));
  }

  function chooseAttack(b, table) {
    let list = table.filter(x => x[1] > 0);
    if (list.length > 1) {
      const fresh = list.filter(x => x[0] !== b.campLast);
      if (fresh.length) list = fresh;
    }
    let total = 0;
    for (const x of list) total += x[1];
    let r = Math.random() * total;
    let out = list.length ? list[0][0] : '';
    for (const x of list) {
      if (r < x[1]) { out = x[0]; break; }
      r -= x[1];
    }
    b.campLast = out;
    b.campCount = (b.campCount || 0) + 1;
    return out;
  }

  function combo(b, chance) {
    // two linked attacks at most: a long random chain would stop being fair
    if ((b.campChain || 0) >= 2) { b.campChain = 0; return false; }
    const ok = Math.random() < chance * (0.55 + 0.45 * tier(b));
    b.campChain = ok ? (b.campChain || 0) + 1 : 0;
    return ok;
  }

  function aim(g, b, p, lead) {
    const tx = p.x + p.w / 2 + (p.vx || 0) * (lead == null ? 0.09 : lead);
    const ty = p.y + p.h / 2;
    return Math.atan2(ty - (b.y + b.h / 2), tx - (b.x + b.w / 2));
  }

  // ---------------------------------------------------------------- brute
  function brute(g, b, dt) {
    const p = target(g, b);
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const t = tier(b);
    const lord = b.ai === 'lord';
    const pace = lord ? 0.78 : 1;
    const spd = 46 * (1.10 + 0.30 * t) * (b.enraged ? 1.25 : 1);
    switch (b.state) {
      case 'idle': {
        b.face = sign(dx);
        const want = adx > 24 ? b.face * spd : 0;
        b.vx = approach(b.vx, want, 620 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          const high = p.y + p.h < b.y + b.h - 10;
          let next;
          if (high) next = chooseAttack(b, [['slam', 5], ['charge', 1]]);
          else if (adx < 135) next = chooseAttack(b, [['slam', 4], ['charge', 1]]);
          else if (adx < 300) next = chooseAttack(b, [['charge', 4], ['slam', 1]]);
          else next = chooseAttack(b, [['charge', 5], ['slam', 2]]);
          b.next = next;
          b.dur = tell(b, 0.46);
          setBoss(b, 'tell');
        }
        break;
      }
      case 'tell':
        b.vx = approach(b.vx, 0, 1000 * dt);
        if (b.t > (b.dur || 0.46)) {
          if (b.next === 'slam') {
            setBoss(b, 'slam');
            b.vy = -460;
            b.vx = clamp(dx * 2.2, -350, 350);
          } else {
            setBoss(b, 'charge');
            b.vx = b.face * (400 + 20 * t);
            sfx('swing');
          }
        }
        break;
      case 'slam':
        if (b.onGround && b.t > 0.18) {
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
          b.dur = 0.62;
        }
        break;
      case 'charge': {
        if (b.t < 0.52) b.vx = b.face * (400 + 20 * t);
        else {
          b.vx = approach(b.vx, 0, 1000 * dt);
          if (b.t > 0.90) { setBoss(b, 'rec'); b.dur = 0.48; }
        }
        const hb = { x: b.x - 6, y: b.y + 6, w: b.w + 12, h: b.h - 8 };
        for (const q of playersInHit(g, hb)) damagePlayer(g, b.dmg * 0.85, b.x + b.w / 2, q);
        break;
      }
      case 'rec':
        b.vx = approach(b.vx, 0, 1000 * dt);
        if (b.t > (b.dur || 0.62)) {
          if (combo(b, (0.12 + 0.18 * t) * (lord ? 1.45 : 1))) {
            b.face = sign(dx);
            b.next = chooseAttack(b, adx < 150 ? [['slam', 3], ['charge', 2]] : [['charge', 4], ['slam', 2]]);
            b.dur = tell(b, 0.40);
            setBoss(b, 'tell');
          } else {
            setBoss(b, 'idle');
            b.cool = rest(b, 0.85, 1.55) * pace;
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- caster
  function caster(g, b, dt) {
    const p = target(g, b);
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const t = tier(b);
    b.face = sign(dx);
    switch (b.state) {
      case 'idle': {
        let want = 0;
        const spd = 52 * (1 + 0.20 * t);
        if (adx < 105) want = -b.face * spd;
        else if (adx > 245) want = b.face * spd;
        b.vx = approach(b.vx, want, 340 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          const air = !p.onGround;
          let next;
          if (air) next = chooseAttack(b, [['orb', 4], ['fan', 3], ['rain', 1]]);
          else if (adx < 135) next = chooseAttack(b, [['fan', 4], ['orb', 1], ['rain', 1]]);
          else if (adx > 270) next = chooseAttack(b, [['orb', 3], ['rain', 2], ['fan', 1]]);
          else next = chooseAttack(b, [['fan', 3], ['orb', 2], ['rain', 2]]);
          b.next = next;
          b.dur = tell(b, 0.52);
          setBoss(b, 'tell');
        }
        break;
      }
      case 'tell':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.52)) setBoss(b, b.next);
        break;
      case 'fan': {
        const n = b.enraged ? 5 : 3;
        if (b.fired < n && b.t > 0.12 + b.fired * 0.12) {
          const a = aim(g, b, p, 0.06 + 0.06 * t) + (b.fired - (n - 1) / 2) * 0.24;
          bossProj(g, b, Math.cos(a) * 210, Math.sin(a) * 210, 5, 0.72, b.color, { solid: true });
          sfx('cast');
          b.fired++;
        }
        if (b.t > 0.18 + n * 0.12 + 0.22) { setBoss(b, 'rec'); b.dur = 0.45; }
        break;
      }
      case 'orb':
        if (!b.did) {
          b.did = true;
          const a = aim(g, b, p, 0.04);
          bossProj(g, b, Math.cos(a) * 145, Math.sin(a) * 145, 9, 0.9, '#ff8a5c', { homing: 1.7, life: 5 });
          sfx('cast');
        }
        if (b.t > 0.55) { setBoss(b, 'rec'); b.dur = 0.45; }
        break;
      case 'rain':
        if (!b.did) { b.did = true; bossRain(g, b); }
        if (b.t > 0.55) { setBoss(b, 'rec'); b.dur = 0.52; }
        break;
      case 'rec':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.45)) {
          if (combo(b, 0.10 + 0.20 * t)) {
            b.face = sign(dx);
            b.next = chooseAttack(b, adx < 160 ? [['fan', 3], ['orb', 2]] : [['orb', 3], ['rain', 2], ['fan', 1]]);
            b.dur = tell(b, 0.40);
            setBoss(b, 'tell');
          } else {
            setBoss(b, 'idle');
            b.cool = rest(b, 1.05, 1.85);
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- flyer
  function flyer(g, b, dt) {
    b.flying = true;
    const p = target(g, b);
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const t = tier(b);
    b.face = sign(dx);
    switch (b.state) {
      case 'idle': {
        const wantX = clamp(dx * (1.7 + 0.5 * t), -115 - 40 * t, 115 + 40 * t);
        const wantY = clamp((p.y - 76 - b.y) * 1.35, -95, 95) + Math.sin(b.anim * 2.4) * 22;
        b.vx = approach(b.vx, wantX, 320 * dt);
        b.vy = approach(b.vy, wantY, 300 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          const air = !p.onGround;
          let next;
          if (air) next = chooseAttack(b, [['burst', 4], ['dive', 2]]);
          else if (adx < 170) next = chooseAttack(b, [['dive', 4], ['burst', 2]]);
          else next = chooseAttack(b, [['dive', 3], ['burst', 2]]);
          b.next = next;
          b.dur = tell(b, 0.46);
          setBoss(b, 'tell');
        }
        break;
      }
      case 'tell':
        b.vx = approach(b.vx, 0, 800 * dt);
        b.vy = approach(b.vy, 0, 800 * dt);
        if (b.t > (b.dur || 0.46)) {
          if (b.next === 'dive') {
            setBoss(b, 'dive');
            const a = aim(g, b, p, 0.10 + 0.08 * t);
            const sp = 335 + 35 * t;
            b.vx = Math.cos(a) * sp;
            b.vy = Math.sin(a) * sp;
            sfx('swing');
          } else {
            setBoss(b, 'burst');
          }
        }
        break;
      case 'dive':
        for (const q of playersInHit(g, b)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
        if (b.t > 0.68) { setBoss(b, 'rec'); b.dur = 0.58; b.vx *= 0.2; b.vy *= 0.2; }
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
        if (b.t > 0.62) { setBoss(b, 'rec'); b.dur = 0.58; }
        break;
      }
      case 'rec':
        b.vx = approach(b.vx, 0, 340 * dt);
        b.vy = approach(b.vy, 0, 340 * dt);
        if (b.t > (b.dur || 0.58)) {
          if (combo(b, 0.10 + 0.22 * t)) {
            b.next = chooseAttack(b, adx < 180 ? [['dive', 3], ['burst', 2]] : [['burst', 3], ['dive', 2]]);
            b.dur = tell(b, 0.38);
            setBoss(b, 'tell');
          } else {
            setBoss(b, 'idle');
            b.cool = rest(b, 1.0, 1.75);
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- duelist
  function duelist(g, b, dt) {
    const p = target(g, b);
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const t = tier(b);
    const spd = 56 * (1.12 + 0.36 * t) * (b.enraged ? 1.18 : 1);
    switch (b.state) {
      case 'idle':
        b.face = sign(dx);
        b.vx = approach(b.vx, adx > 18 ? b.face * spd : 0, 1000 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          const running = (p.vx || 0) * b.face > 35;
          if (running) b.next = chooseAttack(b, [['dash', 4], ['slash', 1]]);
          else if (adx < 92) b.next = chooseAttack(b, [['slash', 4], ['dash', 2]]);
          else b.next = chooseAttack(b, [['dash', 4], ['slash', 1]]);
          b.dur = tell(b, 0.38);
          setBoss(b, 'tell');
        }
        break;
      case 'tell':
        b.vx = approach(b.vx, 0, 1500 * dt);
        if (b.t > (b.dur || 0.38)) {
          if (b.next === 'slash' && adx < 105) setBoss(b, 'slash');
          else {
            setBoss(b, 'dash');
            b.vx = b.face * (480 + 25 * t);
            sfx('swing');
          }
        }
        break;
      case 'dash':
        if (b.t < 0.33) {
          const box = { x: b.x - 6, y: b.y, w: b.w + 12, h: b.h };
          for (const q of playersInHit(g, box)) damagePlayer(g, b.dmg * 0.8, b.x + b.w / 2, q);
        } else setBoss(b, 'slash');
        break;
      case 'slash': {
        b.vx = approach(b.vx, 0, 1300 * dt);
        if (!b.did) {
          b.did = true;
          const hb = { x: b.face > 0 ? b.x + b.w : b.x - 46, y: b.y + 6, w: 46, h: b.h - 12 };
          for (const q of playersInHit(g, hb)) damagePlayer(g, b.dmg, b.x + b.w / 2, q);
          spark(g, b.x + b.w / 2 + b.face * 30, b.y + b.h / 2, 8, '#ffffff', 150, 0.3);
          sfx('swing');
        }
        if (b.t > 0.36) { setBoss(b, 'rec'); b.dur = b.enraged ? 0.26 : 0.45; }
        break;
      }
      case 'rec':
        b.vx = approach(b.vx, 0, 1000 * dt);
        if (b.t > (b.dur || 0.45)) {
          if (combo(b, 0.14 + 0.24 * t)) {
            b.face = sign(dx);
            b.next = chooseAttack(b, adx < 110 ? [['slash', 3], ['dash', 2]] : [['dash', 4], ['slash', 1]]);
            b.dur = tell(b, 0.32);
            setBoss(b, 'tell');
          } else {
            setBoss(b, 'idle');
            b.cool = rest(b, 0.78, 1.35);
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- summoner
  function summoner(g, b, dt) {
    const p = target(g, b);
    if (!p) return;
    const dx = (p.x + p.w / 2) - (b.x + b.w / 2);
    const adx = Math.abs(dx);
    const t = tier(b);
    b.face = sign(dx);
    switch (b.state) {
      case 'idle': {
        let want = 0;
        const spd = 46 * (1.08 + 0.20 * t);
        if (adx < 120) want = -b.face * spd;
        else if (adx > 255) want = b.face * spd;
        b.vx = approach(b.vx, want, 300 * dt);
        b.cool -= dt;
        if (b.cool <= 0) {
          const live = (g.enemies || []).filter(e => e && !e.dead).length;
          let next;
          if (live < 2 + Math.round(t)) next = chooseAttack(b, [['summon', 5], ['fan', 1]]);
          else if (adx < 150) next = chooseAttack(b, [['fan', 4], ['orb', 1]]);
          else next = chooseAttack(b, [['orb', 3], ['fan', 2]]);
          b.next = next;
          b.dur = tell(b, 0.48);
          setBoss(b, 'tell');
        }
        break;
      }
      case 'tell':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.48)) setBoss(b, b.next);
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
        if (b.t > 0.64) { setBoss(b, 'rec'); b.dur = 0.50; }
        break;
      case 'fan':
        if (!b.did) { b.did = true; bossFan(g, b, b.enraged ? 5 : 3, 0.25, 205); }
        if (b.t > 0.55) { setBoss(b, 'rec'); b.dur = 0.48; }
        break;
      case 'orb':
        if (!b.did) {
          b.did = true;
          const a = aim(g, b, p, 0.05);
          bossProj(g, b, Math.cos(a) * 140, Math.sin(a) * 140, 9, 0.85, '#ff8a5c', { homing: 1.7, life: 5 });
        }
        if (b.t > 0.50) { setBoss(b, 'rec'); b.dur = 0.45; }
        break;
      case 'rec':
        b.vx = approach(b.vx, 0, 900 * dt);
        if (b.t > (b.dur || 0.48)) {
          if (combo(b, 0.08 + 0.17 * t)) {
            b.face = sign(dx);
            b.next = chooseAttack(b, adx < 150 ? [['fan', 3], ['orb', 2]] : [['orb', 3], ['fan', 2]]);
            b.dur = tell(b, 0.38);
            setBoss(b, 'tell');
          } else {
            setBoss(b, 'idle');
            b.cool = rest(b, 1.10, 1.85);
          }
        }
        break;
    }
  }

  // ---------------------------------------------------------------- lord
  function lord(g, b, dt) {
    b.rainTimer -= dt;
    if (b.rainTimer <= 0) {
      const t = tier(b);
      b.rainTimer = b.enraged ? (5.0 - 1.2 * t) : (6.6 - 1.4 * t);
      bossRain(g, b);
    }
    brute(g, b, dt);
    if (b.enraged && b.state === 'rec' && !b.did) {
      b.did = true;
      const n = 6;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + b.anim;
        bossProj(g, b, Math.cos(a) * 130, Math.sin(a) * 130, 5, 0.5, b.color, { solid: true });
      }
    }
  }

  const AI = { brute, caster, flyer, duelist, summoner, lord };

  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss.apply(this, arguments);
    if (!b || !isCampaign(def, level)) return b;
    const hp = Number(b.maxHp);
    if (isFinite(hp) && hp > 0) {
      b.maxHp = Math.round(hp * HEALTH_STEP);
      b.hp = b.maxHp;
    }
    b.campaign = true;
    b.campaignTier = clamp((Number(level) || 0) / (LEVELS.length - 1), 0, 1);
    b.campLast = '';
    b.campChain = 0;
    if (b.ai === 'lord') b.rainTimer = 4.6;
    if (AI[b.ai]) b.aiFn = AI[b.ai];
    return b;
  };

  window.__campaignBoss = {
    healthStep: HEALTH_STEP,
    isCampaign,
    tierOf: level => clamp((Number(level) || 0) / (LEVELS.length - 1), 0, 1),
    get active() { return !!(GAME && GAME.boss && GAME.boss.campaign); },
    get mode() { return (GAME && GAME.boss) ? (GAME.boss.aiFn ? 'campaign' : 'standard') : null; }
  };
})();
