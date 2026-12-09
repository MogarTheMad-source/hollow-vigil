'use strict';

// Runs last: mount, co-op, the menu's run panel, quick save.
(function () {
  const SAVE_KEY = 'hollow-vigil-run-v1';

  // ------------------------------------------------------------- snapshots
  function snapshot() {
    const p = GAME.player;
    const lv = GAME.level;
    if (!p || !lv || !GAME.run) return null;
    return {
      v: 1,
      stamp: Date.now(),
      index: GAME.levelIndex,
      run: JSON.parse(JSON.stringify(GAME.run)),
      x: p.x, y: p.y, hp: p.hp, mp: p.mp,
      stats: {
        dmg: GAME.stats.dmg, reach: GAME.stats.reach, speed: GAME.stats.speed,
        maxHp: GAME.stats.maxHp, maxMp: GAME.stats.maxMp, crit: GAME.stats.crit
      },
      boons: JSON.parse(JSON.stringify(GAME.run.boons)),
      enemies: (GAME.enemies || []).filter(e => !e.dead).map(e => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, variant: e.variant })),
      bossHp: GAME.boss && !GAME.boss.dead ? GAME.boss.hp : null,
      bossDefeated: !!GAME.bossDefeated
    };
  }

  function hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* no storage */ }
  }

  function saveNow() {
    const snap = snapshot();
    if (!snap) return false;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(snap)); return true; } catch (e) { return false; }
  }

  function loadNow() {
    const snap = readSave();
    if (!snap || !GAME.run) return false;
    const p = GAME.player;
    if (!p) return false;
    GAME.run = JSON.parse(JSON.stringify(snap.run));
    GAME.run.level = snap.index;
    GAME.run.boons = JSON.parse(JSON.stringify(snap.boons || GAME.run.boons));
    loadLevel(snap.index, true);
    GAME.mode = 'play';
    const lv = GAME.level;
    p.x = clamp(snap.x || lv.spawn.x, 8, lv.width - 30);
    p.y = clamp(snap.y || lv.spawn.y, 0, lv.groundY - p.h);
    if (p.onGround === undefined) p.onGround = false;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 0;
    p.dead = false;
    p.safeX = p.x;
    p.safeY = p.y;
    refreshStats();
    p.hp = Math.max(1, Math.min(p.maxHp, snap.hp || p.maxHp));
    p.mp = Math.min(p.maxMp, snap.mp || p.maxMp);
    p.stam = p.maxStam;
    GAME.enemies = (snap.enemies || []).map(e => {
      const n = createEnemy(e.kind, e.x, e.y, GAME.levelIndex);
      if (e.variant !== undefined) n.variant = e.variant;
      n.hp = Math.max(1, e.hp || n.hp);
      return n;
    });
    GAME.boss = null;
    GAME.bossDefeated = !!snap.bossDefeated;
    if (!GAME.bossDefeated && lv.boss) {
      GAME.boss = createBoss(lv.boss, lv);
      if (snap.bossHp) GAME.boss.hp = snap.bossHp;
    }
    GAME.projectiles = [];
    GAME.particles = [];
    GAME.cam.x = clamp(p.x - W * 0.35, 0, Math.max(0, lv.width - W));
    GAME.shake = 0;
    GAME.banner = null;
    GAME.bossIntro = 0;
    GAME.fogActive = false;
    setBody('play');
    return true;
  }

  // expose for the marquee and the pause panel
  window.hvSave = { save: saveNow, load: loadNow, has: hasSave, clear: clearSave };

  // ------------------------------------------------------------- the loader
  // overlays that need the base game already defined
  function loadOverlays() {
    try {
      for (const src of ['js/pirates.js', 'js/hell.js', 'js/chest.js', 'js/west.js', 'js/ufo.js', 'js/sea.js']) {
        if (document.querySelector('script[src="' + src + '"]')) continue;
        const tag = document.createElement('script');
        tag.src = src;
        tag.defer = true;
        document.body.appendChild(tag);
      }
    } catch (e) { /* keep playing */ }
  }

  // ------------------------------------------------------------- boot
  loadOverlays();

  window.__savelib = { snapshot: snapshot, loadNow: loadNow, saveNow: saveNow, hasSave: hasSave, clearSave: clearSave };
})();
