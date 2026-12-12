/* Hollow Vigil: combat tuning.
   1. Bosses are a little tougher: more health, slightly more damage.
   2. The hoard dragon's hurtbox matches its body, and it hovers low enough
      for ground swings to reach it.
   3. Focus points (FP) no longer fill up on their own. A kill gives them back.
   Everything is a wrapper around the shipped functions, so no other system
   is rewritten. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof createBoss !== 'function') return;

  const BOSS_HP = 1.25;
  const BOSS_DMG = 1.1;
  const FP_PER_KILL = 6;
  const DRAGON_H = 46;   // horns to claws: the visible body
  const DRAGON_LOW = 244;
  const DRAGON_HIGH = 250;

  // ---------------------------------------------------------------- bosses
  const baseCreateBoss = createBoss;
  createBoss = function (def, level) {
    const b = baseCreateBoss(def, level);
    if (b) {
      b.hp = Math.round(b.hp * BOSS_HP);
      b.maxHp = b.hp;
      b.dmg = Math.round(b.dmg * BOSS_DMG * 10) / 10;
    }
    return b;
  };

  // ---------------------------------------------------------------- focus
  // the old code added a little FP every frame; cancel that trickle out
  const BASE_TRICKLE = 2.4;

  const baseKill = killEnemy;
  killEnemy = function (g, e) {
    baseKill(g, e);
    const p = g && g.player;
    if (!p || p.dead) return;
    const gain = FP_PER_KILL;
    p.mp = Math.min(p.maxMp, p.mp + gain);
    floatText(g, p.x + p.w / 2, p.y - 18, '+' + gain + ' FP', '#7fb0ff', 7);
  };

  // ---------------------------------------------------------------- frame
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.stats) g.stats.manaRegen = -BASE_TRICKLE;
    baseUpdate(dt);
    const b = GAME && GAME.boss;
    if (b && b.dragon && !b.dead) {
      // the box is the body, so keep the body in sword range at ground level
      b.h = DRAGON_H;
      b.y = clamp(b.y, DRAGON_LOW, DRAGON_HIGH);
    }
  };

  window.__tuning = {
    bossHp: BOSS_HP,
    bossDmg: BOSS_DMG,
    fpPerKill: FP_PER_KILL,
    get bossHpNow() { return GAME && GAME.boss ? GAME.boss.maxHp : 0; }
  };
})();
