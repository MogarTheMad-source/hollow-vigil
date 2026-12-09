/* Hollow Vigil: save and load.
   One save slot in this browser. The game saves itself at the start of every
   level and when you rest at an ember. You can also save by hand on the pause
   screen. The main menu loads the last save with CONTINUE. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof loadLevel !== 'function' || typeof render !== 'function') return;

  const STORE = 'hv-save-v1';
  const BTN = { x: 430, y: 246, w: 158, h: 22 };

  let restoring = false;
  let autoLevel = -1;

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  function read() {
    const s = store();
    if (!s) return null;
    try {
      const raw = s.getItem(STORE);
      if (!raw) return null;
      const d = JSON.parse(raw);
      return (d && d.run && typeof d.level === 'number') ? d : null;
    } catch (e) { return null; }
  }

  function write(obj) {
    const s = store();
    if (!s) return false;
    try { s.setItem(STORE, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }

  function uidOf(it) {
    return (it && typeof it.uid === 'number') ? it.uid : null;
  }

  function snapshot() {
    const g = GAME;
    if (!g || !g.run || !g.level || !g.player) return null;
    if (g.mode !== 'play' && g.mode !== 'paused' && g.mode !== 'build') return null;
    // on a pirate ship the save keeps the level you were taken from
    const guard = (window.__pirates && window.__pirates.active && window.__pirates.back) ? window.__pirates.back : null;
    return {
      v: 1,
      savedAt: Date.now(),
      level: guard ? guard.index : g.levelIndex,
      pos: guard ? { x: Math.round(guard.x), y: Math.round(guard.y) } : { x: Math.round(g.player.x), y: Math.round(g.player.y) },
      hp: Math.round(g.player.hp),
      mp: Math.round(g.player.mp),
      run: JSON.parse(JSON.stringify(g.run)),
      equipped: {
        weapon: uidOf(g.run.equipped.weapon),
        armor: uidOf(g.run.equipped.armor),
        relic: uidOf(g.run.equipped.relic)
      },
      corpses: JSON.parse(JSON.stringify(g.corpses || [])),
      deaths: g.deaths || 0,
      kills: g.kills || 0,
      ember: !!g.level.ember.used,
      chests: g.level.chests.map(c => !!c.opened),
      gateOpen: !!g.level.gateOpen,
      bossDefeated: !!g.bossDefeated
    };
  }

  function saveGame(quiet) {
    const g = GAME;
    const snap = snapshot();
    if (!snap || !write(snap)) return false;
    autoLevel = g.levelIndex;
    if (!quiet) {
      g.banner = {
        text: 'GAME SAVED',
        sub: 'LEVEL ' + (snap.level + 1) + '  ·  LOAD IT AT THE MAIN MENU',
        t: 2.8,
        color: '#7fd2a0'
      };
      try { sfx('pickup'); } catch (e) { /* no audio */ }
    }
    return true;
  }

  function loadGame() {
    const snap = read();
    if (!snap) return false;
    const g = GAME;
    restoring = true;
    try {
      g.run = snap.run;
      if (!g.run.boons) g.run.boons = { hp: 0, mana: 0, dmg: 0 };
      if (!g.run.inventory) g.run.inventory = [];
      if (!g.run.equipped) g.run.equipped = { weapon: null, armor: null, relic: null };
      g.corpses = Array.isArray(snap.corpses) ? snap.corpses : [];
      g.deaths = snap.deaths || 0;
      g.kills = snap.kills || 0;
      g.player = null;
      g.levelIndex = clamp(snap.level | 0, 0, LEVEL_TOTAL - 1);

      loadLevel(g.levelIndex, false);

      const find = uid => {
        if (uid === null || uid === undefined) return null;
        for (const it of g.run.inventory) if (it && it.uid === uid) return it;
        return null;
      };
      g.run.equipped.weapon = find(snap.equipped && snap.equipped.weapon) || g.run.inventory[0] || null;
      g.run.equipped.armor = find(snap.equipped && snap.equipped.armor) || null;
      g.run.equipped.relic = find(snap.equipped && snap.equipped.relic) || null;
      for (const it of g.run.inventory) {
        if (it && it.kind === 'weapon' && !g.run.equipped.weapon) g.run.equipped.weapon = it;
      }

      // put the level back the way it was found
      g.level.ember.used = !!snap.ember;
      g.level.gateOpen = !!snap.gateOpen;
      g.bossDefeated = !!snap.bossDefeated;
      if (Array.isArray(snap.chests)) {
        for (let i = 0; i < g.level.chests.length; i++) {
          if (snap.chests[i]) g.level.chests[i].opened = true;
        }
      }

      const p = g.player;
      p.x = clamp(snap.pos.x, 0, Math.max(0, g.level.width - p.w));
      p.y = snap.pos.y;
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
      g.run.flasks = clamp(Number(snap.run.flasks) || 0, 0, g.run.maxFlasks);

      // new drops must not reuse a saved id
      let top = 0;
      for (const it of g.run.inventory) if (it && typeof it.uid === 'number' && it.uid > top) top = it.uid;
      if (typeof ITEM_UID === 'number' && ITEM_UID <= top) ITEM_UID = top + 1;

      g.cam.x = clamp(p.x - W * 0.45, 0, Math.max(0, g.level.width - W));
      g.shake = 0;
      g.bossIntro = 0;
      g.fogActive = false;
      g.mode = 'play';
      g.banner = {
        text: 'GAME LOADED',
        sub: 'LEVEL ' + (g.levelIndex + 1) + '  ·  ' + g.level.boss.name.toUpperCase(),
        t: 2.8,
        color: '#7fd2a0'
      };
      autoLevel = g.levelIndex;
      try { sfx('level'); } catch (e) { /* no audio */ }
    } finally {
      restoring = false;
    }
    return true;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'paused' && typeof just !== 'undefined') {
      const tapSave = mouse.justDown &&
        mouse.x >= BTN.x && mouse.x <= BTN.x + BTN.w &&
        mouse.y >= BTN.y && mouse.y <= BTN.y + BTN.h;
      if (just.KeyS || tapSave) saveGame(false);
    }
    baseUpdate(dt);
    if (restoring) return;
    const g2 = GAME;
    if (!g2 || !g2.run || !g2.level) return;
    if (g2.mode !== 'play') return;
    if (g2.levelIndex === autoLevel) return;
    // one save at the start of each level, so a death never undoes a whole run
    autoLevel = g2.levelIndex;
    saveGame(true);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (g.mode !== 'paused') return;
    const info = read();
    rect(BTN.x, BTN.y, BTN.w, BTN.h, 'rgba(232,189,99,0.13)');
    rect(BTN.x, BTN.y, BTN.w, 1, 'rgba(232,189,99,0.55)');
    rect(BTN.x, BTN.y + BTN.h - 1, BTN.w, 1, 'rgba(0,0,0,0.6)');
    text('SAVE GAME  [S]', BTN.x + BTN.w / 2, BTN.y + 6, 8, '#e8bd63', 'center');
    if (info) {
      text('LAST SAVE  ·  LEVEL ' + (info.level + 1) + '  ·  ' + (info.run.gold | 0) + ' GOLD',
        BTN.x + BTN.w / 2, BTN.y + BTN.h + 5, 6, '#7fd2a0', 'center');
    } else {
      text('NO SAVE YET', BTN.x + BTN.w / 2, BTN.y + BTN.h + 5, 6, '#5f6879', 'center');
    }
  };

  window.__save = {
    save: () => saveGame(false),
    load: loadGame,
    has: () => !!read(),
    clear: () => { const s = store(); if (s) { try { s.removeItem(STORE); } catch (e) {} } autoLevel = -1; },
    info: () => {
      const d = read();
      if (!d) return null;
      return { level: d.level, gold: (d.run && d.run.gold) || 0, savedAt: d.savedAt || 0 };
    }
  };

  // the events ship in their own files: load them here so the page stays as it is
  try {
    if (typeof document !== 'undefined' && document.body && document.body.appendChild) {
      for (const src of ['js/pirates.js', 'js/hell.js', 'js/chest.js', 'js/west.js', 'js/ufo.js', 'js/sea.js', 'js/padmap.js', 'js/gameboy.js', 'js/secret.js', 'js/journal.js', 'js/bride.js', 'js/pausemenu.js', 'js/tuning.js', 'js/leprechaun.js']) {
        if (document.querySelector && document.querySelector('script[src="' + src + '"]')) continue;
        const tag = document.createElement('script');
        tag.src = src;
        document.body.appendChild(tag);
      }
    }
  } catch (e) { /* no page to attach to */ }
})();
