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
    ma5:      { pellets: 1,  spread: 0.02,  jitter: 0.012, dmg: 0.62, cost: 0,  life: 0.7,  speed: 900, color: '#8fe8ff', boom: 2, ammo: 32, reload: 1.1 }
  };

  function isFirearm(it) {
    if (!it || it.kind !== 'weapon') return false;
    return it.base === 'shotgun' || it.base === 'sawedoff' || it.firearm === true;
  }

  function firearmEquipped(g) {
    const w = g && g.run && g.run.equipped ? g.run.equipped.weapon : null;
    return isFirearm(w) ? w : null;
  }
  // the HUD (an earlier script) asks this at draw time
  window.firearmEquipped = firearmEquipped;

  // The MA5 is a full-auto rifle: one timer, one loop. A held trigger keeps
  // feeding rounds at a steady rate; a released trigger stops on the next
  // frame, so nothing is queued after the button comes up.
  const MA5_INTERVAL = 0.12;      // about eight rounds a second
  let ma5Cool = 0;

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

  function shoot(g, p) {
    const w = firearmEquipped(g);
    if (!w || !p || p.dead) return;
    const spec = GUNS[w.base] || GUNS.shotgun;
    if (w.base === 'ma5') {
      if (g.run.ma5Reload > 0) return;
      if (typeof g.run.ma5Mag !== 'number') g.run.ma5Mag = spec.ammo;
      if (g.run.ma5Mag <= 0) {
        g.run.ma5Reload = spec.reload;
        floatText(g, p.x + p.w / 2, p.y - 10, 'RELOADING', '#8fe8ff', 7);
        sfx('pickup');
        return;
      }
      g.run.ma5Mag = Math.max(0, g.run.ma5Mag - 1);
      if (g.run.ma5Mag <= 0) g.run.ma5Reload = spec.reload;
      // a tap and the held loop share the same clock, so one press is one shot
      ma5Cool = MA5_INTERVAL;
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
    const dmg = Math.max(1, Math.round(g.stats.dmg * spec.dmg));
    const mid = (spec.pellets - 1) / 2;
    for (let k = 0; k < spec.pellets; k++) {
      const a = (k - mid) * spec.spread + rand(-spec.jitter, spec.jitter);
      proj(g, {
        x: cx, y: cy,
        vx: Math.cos(a) * p.face * spec.speed,
        vy: Math.sin(a) * spec.speed,
        r: 2, dmg: dmg, color: spec.color, team: 'player',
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
      floatText(g, cx, cy - 10, 'MA5', spec.color, 6);
    } else {
      floatText(g, cx, cy - 10, 'BOOM', spec.color, 8);
    }
    g.shake = Math.max(g.shake, spec.boom);
    sfx(w.base === 'ma5' ? 'hit' : 'boss');
  }

  // one gun, one action: both the strike and the cast fire it
  const baseStartAttack = startAttack;
  startAttack = function (g, p, type) {
    if (firearmEquipped(g)) { shoot(g, p); return; }
    baseStartAttack(g, p, type);
  };

  const baseStartCast = startCast;
  startCast = function (g, p) {
    if (firearmEquipped(g)) { shoot(g, p); return; }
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

  // the MA5 reloads itself when the magazine runs dry
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.run) return;
    if (g.run.ma5Reload > 0) {
      g.run.ma5Reload -= dt;
      if (g.run.ma5Reload <= 0) {
        g.run.ma5Reload = 0;
        g.run.ma5Mag = 32;
        if (g.player) floatText(g, g.player.x + g.player.w / 2, g.player.y - 12, 'RELOADED', '#8fe8ff', 7);
      }
    }

    if (ma5Cool > 0) ma5Cool -= dt;
    const w = firearmEquipped(g);
    if (!w || w.base !== 'ma5' || g.mode !== 'play' || !g.player || g.player.dead) {
      ma5Cool = 0;
      return;
    }
    if (g.run.ma5Reload > 0) return;              // the reload interrupts the burst
    const st = g.player.state;
    if (st === 'hurt' || st === 'roll' || st === 'cast') return;
    if (!triggerHeld()) { if (ma5Cool < 0) ma5Cool = 0; return; }
    if (ma5Cool > 0) return;
    shoot(g, g.player);
    ma5Cool = MA5_INTERVAL;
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
    equipped: () => firearmEquipped(GAME),
    shoot: () => shoot(GAME, GAME.player),
    label: syncLabels,
    interval: MA5_INTERVAL,
    holding: triggerHeld,
    get cool() { return ma5Cool; }
  };
})();
