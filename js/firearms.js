/* Hollow Vigil: firearms.
   A gun is a weapon you point, not a spell you speak.
   With a firearm in the weapon slot, the cast action becomes SHOOT.
   Swap back to a blade and the same action is a spell again. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof startCast !== 'function') return;

  // pellets, spread and punch for each gun
  const GUNS = {
    shotgun:  { pellets: 6,  spread: 0.085, jitter: 0.02, dmg: 0.52, cost: 20, life: 0.42, speed: 430, color: '#ffd76a', boom: 4 },
    sawedoff: { pellets: 10, spread: 0.125, jitter: 0.03, dmg: 0.62, cost: 24, life: 0.32, speed: 520, color: '#ffb35c', boom: 7 },
    ma5:      { pellets: 1,  spread: 0.02,  jitter: 0.012, dmg: 0.62, cost: 0,  life: 0.7,  speed: 900, color: '#8fe8ff', boom: 2, ammo: 32, reload: 1.1 },
    uzi:      { pellets: 1,  spread: 0.035, jitter: 0.018, dmg: 0.48, cost: 4,  life: 0.55, speed: 760, color: '#ffd76a', boom: 2 }
  };

  function isFirearm(it) {
    if (!it || it.kind !== 'weapon') return false;
    return it.base === 'shotgun' || it.base === 'sawedoff' || it.firearm === true;
  }

  // each knight has their own pack; Player 1's run is GAME.run
  function runOf(g, p) {
    if (p && p.run) return p.run;
    return g && g.run ? g.run : null;
  }

  function firearmEquipped(g, p) {
    const run = runOf(g, p);
    const w = run && run.equipped ? run.equipped.weapon : null;
    return isFirearm(w) ? w : null;
  }
  // the HUD (an earlier script) asks this at draw time
  window.firearmEquipped = firearmEquipped;

  // ---------------------------------------------------------------- progression
  // Every firearm carries the same lifetime bonus: +0.3 damage for each boss
  // the character has beaten. It is read from the saved boss count and is never
  // written into the weapon, so a new gun gets the whole history at once.
  const BOSS_STEP = 0.3;

  function bossesFor(p) {
    if (p && p.guestPack && Number.isFinite(Number(p.guestPack.bosses))) {
      return Math.max(0, Math.floor(Number(p.guestPack.bosses)));
    }
    try {
      if (window.__ng && window.__ng.state) return Math.max(0, window.__ng.state().bosses | 0);
    } catch (e) { /* a test or an older page may not have New Game+ */ }
    return 0;
  }

  // The melee boss boon already sits in the knight's damage stat. A firearm
  // leaves that one term out and uses its own flat rule instead; gear, relics
  // and every other damage modifier still count exactly as before.
  function baseDamageFor(g, p) {
    const st = (p && p.stats) || (g && g.stats) || { dmg: 1 };
    let boon = 0;
    if (p && p.guestPack && p.guestPack.boons) boon = Number(p.guestPack.boons.dmg) || 0;
    else {
      const run = runOf(g, p);
      boon = (run && run.boons && Number(run.boons.dmg)) || 0;
    }
    return Math.max(0, (Number(st.dmg) || 0) - Math.max(0, boon));
  }

  // Keep the gun's shipped base damage as an integer. The lifetime bonus is
  // added to the whole shot, so a six-pellet shotgun and a one-round rifle
  // both gain the same +6 at 20 bosses. Tenths keep every step exact.
  function shotDamage(g, p, coefficient, pellets) {
    const count = Math.max(1, Math.floor(Number(pellets) || 1));
    const base = Math.round(baseDamageFor(g, p) * (coefficient || 1));
    const bonus = bossesFor(p) * BOSS_STEP / count;
    return Math.max(0.1, Math.round((base + bonus) * 100) / 100);
  }

  window.__firearmDamage = {
    bossesFor: p => bossesFor(p),
    baseFor: p => baseDamageFor(GAME, p),
    shot: (p, coefficient, pellets) => shotDamage(GAME, p, coefficient, pellets),
    step: BOSS_STEP
  };

  // The MA5 is a full-auto rifle: one timer per knight. A held trigger keeps
  // feeding rounds at a steady rate; a released trigger stops on the next
  // frame, so nothing is queued after the button comes up.
  const MA5_INTERVAL = 0.12;      // about eight rounds a second

  // is the fire action still down? keyboard first, then the pad
  function triggerHeld() {
    try {
      if (typeof keys !== 'undefined' && keys && typeof window !== 'undefined' &&
          window.__keys && window.__keys.binds) {
        const b = window.__keys.binds;
        if (b.light && keys[b.light]) return true;
        if (b.cast && keys[b.cast]) return true;
      }
      const pad = (typeof window !== 'undefined' && window.__pad) || null;
      if (pad && pad.btn && pad.map) {
        if (pad.btn(pad.map.light) || pad.btn(pad.map.cast)) return true;
      }
    } catch (e) { /* no input */ }
    return false;
  }

  // Each knight reads only their own controls. Player 2 owns the second key
  // set and the second pad; Players 3 and 4 carry their own input object.
  function triggerHeldFor(g, p) {
    if (!p) return false;
    if (!g || p === g.player) return triggerHeld();
    try {
      if (p.input && typeof p.input.fireHeld === 'function' && p.input.fireHeld()) return true;
      if (typeof window !== 'undefined' && window.__keys && window.__keys.binds2) {
        const b2 = window.__keys.binds2;
        if (b2.light && keys[b2.light]) return true;
        if (b2.cast && keys[b2.cast]) return true;
      }
      const pad2 = (typeof window !== 'undefined' && window.__pad2) || null;
      const st = pad2 && pad2.state ? pad2.state : null;
      if (st && (st.light || st.cast)) return true;
    } catch (e) { /* no input */ }
    return false;
  }

  function shoot(g, p) {
    const w = firearmEquipped(g, p);
    const run = runOf(g, p);
    if (!w || !p || p.dead || !run) return;
    const spec = GUNS[w.base] || GUNS.shotgun;
    if (w.base === 'ma5') {
      if (run.ma5Reload > 0) return;
      if (typeof run.ma5Mag !== 'number') run.ma5Mag = spec.ammo;
      if (run.ma5Mag <= 0) {
        run.ma5Reload = spec.reload;
        floatText(g, p.x + p.w / 2, p.y - 10, 'RELOADING', '#8fe8ff', 7);
        sfx('pickup');
        return;
      }
      run.ma5Mag = Math.max(0, run.ma5Mag - 1);
      if (run.ma5Mag <= 0) run.ma5Reload = spec.reload;
      // a tap and the held loop share the same clock, so one press is one shot
      p.__ma5Cool = MA5_INTERVAL;
    }
    if (p.stam < spec.cost) {
      floatText(g, p.x + p.w / 2, p.y - 10, 'NO STAMINA', '#c9a227', 7);
      sfx('miss');
      return;
    }
    p.stam -= spec.cost;
    p.state = 'attack';
    p.t = 0;
    p.dur = 0.4;
    p.attackType = 'shot';
    // the pellets do the damage; the swing must not hit as well
    p.hitSet = new Set(g.enemies.concat(g.boss ? [g.boss] : []));

    const cx = p.x + p.w / 2 + p.face * 12;
    const cy = p.y + p.h * 0.45;
    const dmg = shotDamage(g, p, spec.dmg, spec.pellets);
    const mid = (spec.pellets - 1) / 2;
    for (let k = 0; k < spec.pellets; k++) {
      const a = (k - mid) * spec.spread + rand(-spec.jitter, spec.jitter);
      proj(g, {
        x: cx, y: cy,
        vx: Math.cos(a) * p.face * spec.speed,
        vy: Math.sin(a) * spec.speed,
        r: 2, dmg: dmg, color: spec.color, team: 'player', src: p,
        life: spec.life, solid: true, kind: 'pellet'
      });
    }
    spark(g, cx, cy, w.base === 'ma5' ? 5 : 10, spec.color, 140, 0.2);
    if (w.base === 'ma5') {
      // muzzle flash and a hot casing
      ctx.globalAlpha = 0.8;
      rect(cx + p.face * 4, cy - 3, 7, 5, '#d8fbff');
      ctx.globalAlpha = 1;
      spark(g, cx, cy, 3, '#ffffff', 90, 0.1);
      floatText(g, cx, cy - 10, 'BANG', spec.color, 6);
    } else {
      floatText(g, cx, cy - 10, 'BOOM', spec.color, 8);
    }
    g.shake = Math.max(g.shake, spec.boom);
    sfx(w.base === 'ma5' ? 'hit' : (w.base === 'uzi' ? 'shot' : 'boss'));
  }

  // one gun, one action: both the strike and the cast fire it
  const baseStartAttack = startAttack;
  startAttack = function (g, p, type) {
    if (firearmEquipped(g, p)) { shoot(g, p); return; }
    baseStartAttack(g, p, type);
  };

  const baseStartCast = startCast;
  startCast = function (g, p) {
    if (firearmEquipped(g, p)) { shoot(g, p); return; }
    baseStartCast(g, p);
  };

  // ---- the phone button says what the action really does
  function syncLabels() {
    if (typeof document === 'undefined' || !document.getElementById) return;
    const btn = document.getElementById('btn-cast');
    if (!btn) return;
    const gun = firearmEquipped(GAME);
    const label = gun ? 'SHOOT' : 'CAST';
    if (btn.textContent !== label) btn.textContent = label;
    btn.setAttribute('aria-label', gun ? 'Shoot firearm' : 'Cast spell');
  }

  const baseRefreshStats = refreshStats;
  refreshStats = function () {
    baseRefreshStats();
    syncLabels();
  };
  syncLabels();

  // the MA5 reloads itself when the magazine runs dry, once per pack
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.run) return;
    const party = [g.player, g.p2, g.p3, g.p4].filter(p => p && !p.dead);
    const runs = [];
    for (const p of party) { const r = runOf(g, p); if (r && runs.indexOf(r) < 0) runs.push(r); }
    if (runs.indexOf(g.run) < 0) runs.push(g.run);
    for (const r of runs) {
      if (!(r.ma5Reload > 0)) continue;
      r.ma5Reload -= dt;
      if (r.ma5Reload <= 0) {
        r.ma5Reload = 0;
        r.ma5Mag = 32;
        if (r === g.run && g.player) floatText(g, g.player.x + g.player.w / 2, g.player.y - 12, 'RELOADED', '#8fe8ff', 7);
      }
    }

    if (g.mode !== 'play') return;
    // Only the MA5 loops. Every other weapon keeps its tap-to-swing action.
    for (const p of party) {
      const run = runOf(g, p);
      const w = firearmEquipped(g, p);
      p.__ma5Cool = Math.max(0, (p.__ma5Cool || 0) - dt);
      if (!w || w.base !== 'ma5' || !run) { p.__ma5Cool = 0; continue; }
      if (run.ma5Reload > 0) continue;            // the reload interrupts the burst
      const st = p.state;
      if (st === 'hurt' || st === 'roll' || st === 'cast') continue;
      if (!triggerHeldFor(g, p)) { p.__ma5Cool = 0; continue; }
      if (p.__ma5Cool > 0) continue;
      shoot(g, p);
      p.__ma5Cool = MA5_INTERVAL;
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.run || g.mode !== 'play') return;
    const w = firearmEquipped(g);
    if (!w || w.base !== 'ma5') return;
    const mag = typeof g.run.ma5Mag === 'number' ? g.run.ma5Mag : 32;
    text(g.run.ma5Reload > 0 ? 'MA5  RELOADING' : 'MA5  ' + mag + ' / 32', 14, 74, 7, '#8fe8ff');
  };

  window.__guns = {
    isFirearm: isFirearm,
    damageFor: (p, coefficient, pellets) => shotDamage(GAME, p || GAME.player, coefficient, pellets),
    bossesFor: p => bossesFor(p || GAME.player),
    step: BOSS_STEP,
    equipped: () => firearmEquipped(GAME),
    shoot: () => shoot(GAME, GAME.player),
    label: syncLabels,
    interval: MA5_INTERVAL,
    holding: () => triggerHeld(),
    holdingFor: p => triggerHeldFor(GAME, p),
    get cool() { return (GAME && GAME.player && GAME.player.__ma5Cool) || 0; }
  };
})();
