/* Hollow Vigil: co-op boss scaling.
   One player is the baseline. Every extra knight in the party adds 10% boss
   health and 10% boss damage, up to four players (130%). Only bosses change:
   ordinary enemies keep the scaling they already had.

   The multiplier is kept separate from New Game+ and from the combat tuning.
   A boss records the health and damage it was built with, before any party
   factor. Every recalculation starts from those numbers, so joining twice can
   never multiply the boss twice. Current health as a share of the bar is kept.

   A join or a leave is read from the four real knight bodies every frame, so a
   controller that disconnects does not change the count, and a network guest
   leaving lowers it safely. The fight is never reset. */
(function () {
  'use strict';
  if (typeof createBoss !== 'function' || typeof update !== 'function') return;

  const STEP = 0.10;

  function role() {
    try { return (window.__coop && window.__coop.role) || null; } catch (e) { return null; }
  }

  function guest() { return role() === 'guest'; }

  // every knight that is in the party, alive or down; a downed knight still
  // belongs to the fight and can be revived
  function count(g) {
    const game = g || GAME;
    if (!game) return 1;
    let n = 0;
    for (const p of [game.player, game.p2, game.p3, game.p4]) if (p) n++;
    return Math.max(1, n);
  }

  function factor(n) {
    return 1 + STEP * (Math.max(1, Number(n) || 1) - 1);
  }

  function remember(b) {
    if (!b) return b;
    if (typeof b.coopBaseHp !== 'number' || !isFinite(b.coopBaseHp)) b.coopBaseHp = b.maxHp;
    if (typeof b.coopBaseDmg !== 'number' || !isFinite(b.coopBaseDmg)) b.coopBaseDmg = b.dmg;
    return b;
  }

  // resize one boss to the party, keeping its current share of health
  function apply(b, n) {
    if (!b || b.dead) return null;
    remember(b);
    const f = factor(n);
    if (typeof b.coopFactor === 'number' && Math.abs(b.coopFactor - f) < 1e-9) return f;
    const frac = (b.maxHp > 0) ? Math.max(0, Math.min(1, b.hp / b.maxHp)) : 1;
    b.maxHp = b.coopBaseHp * f;
    b.hp = Math.max(1, b.maxHp * frac);
    b.dmg = b.coopBaseDmg * f;
    b.coopFactor = f;
    return f;
  }

  // a new boss is built with the party it meets. The base is what the other
  // systems made, before this file touches it.
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss.apply(this, arguments);
    if (!b) return b;
    if (guest()) { b.coopFactor = 1; return b; }
    remember(b);
    apply(b, count(GAME));
    return b;
  };

  let last = 1;

  function sync(force) {
    const g = GAME;
    if (!g) return null;
    const n = count(g);
    if (n !== last || force) last = n;
    if (guest()) return null;
    if (!g.boss || g.boss.dead) return null;
    return apply(g.boss, n);
  }

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    try { sync(); } catch (e) { /* never stop the game */ }
  };

  sync(true);

  window.__bossscale = {
    step: STEP,
    factor,
    count: () => count(GAME),
    baseOf: (b) => (b ? { hp: b.coopBaseHp, dmg: b.coopBaseDmg } : null),
    apply,
    sync,
    get current() {
      const f = (GAME && GAME.boss) ? GAME.boss.coopFactor : null;
      return (typeof f === 'number') ? f : null;
    }
  };
})();
