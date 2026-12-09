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
    sawedoff: { pellets: 10, spread: 0.125, jitter: 0.03, dmg: 0.62, cost: 24, life: 0.32, speed: 520, color: '#ffb35c', boom: 7 }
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

  function shoot(g, p) {
    const w = firearmEquipped(g);
    if (!w || !p || p.dead) return;
    const spec = GUNS[w.base] || GUNS.shotgun;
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
    spark(g, cx, cy, 10, spec.color, 140, 0.2);
    floatText(g, cx, cy - 10, 'BOOM', spec.color, 8);
    g.shake = Math.max(g.shake, spec.boom);
    sfx('boss');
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

  window.__guns = {
    isFirearm: isFirearm,
    equipped: () => firearmEquipped(GAME),
    shoot: () => shoot(GAME, GAME.player),
    label: syncLabels
  };
})();
