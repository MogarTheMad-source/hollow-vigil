/* Hollow Vigil: main level select, inside the hidden developer menu.

   A testing shortcut. It lists the thirteen campaign levels by their in-game
   names and loads any one of them through the game's own loader (loadLevel),
   at that level's own entrance, with the knight the developer already has.
   Stats, gear, gold, pack and NG+ are kept: no new character is made.

   It records nothing. The selected level is not marked as cleared, no boss is
   marked as defeated, no reward, trophy or unlock is given, and the menu turns
   on GAME.devTest first, so every save goes to the separate test save.

   It never makes a character: with no knight yet (from the title screen) the
   screen only says START A RUN FIRST and loads nothing.

   It only opens from the developer menu (window.__dev). Player menus and the
   title screen never show it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;
  if (typeof loadLevel !== 'function') return;

  const ROWS = 13;
  let open = false;
  let sel = 0;
  let skip = 0;
  let msg = null;
  // the level screen takes the frame from the developer menu, so the menu's own
  // screen is closed while it is up and opened again on the way back
  let fromMenu = false;

  const padWas = {};
  let padT = 0;
  let padDir = 0;

  function dev() {
    return (typeof window !== 'undefined' && window.__dev) ? window.__dev : null;
  }

  function menuOpen() {
    const d = dev();
    return !!(d && d.isOpen);
  }

  function menuView() {
    const d = dev();
    return d ? d.view : null;
  }

  function levelTotal() {
    if (typeof LEVEL_TOTAL === 'number') return LEVEL_TOTAL;
    if (typeof LEVELS !== 'undefined' && LEVELS && LEVELS.length) return LEVELS.length;
    return ROWS;
  }

  function levelDef(i) {
    return (typeof LEVELS !== 'undefined' && LEVELS && LEVELS[i]) ? LEVELS[i] : null;
  }

  function levelName(i) {
    const d = levelDef(i);
    return (d && d.name) ? d.name : ('LEVEL ' + (i + 1));
  }

  function levelBoss(i) {
    const d = levelDef(i);
    return (d && d.boss && d.boss.name) ? d.boss.name : '—';
  }

  // ---------------------------------------------------------------- open/close
  function show() {
    if (!menuOpen()) return false;
    fromMenu = true;
    sel = Math.max(0, Math.min(levelTotal() - 1, GAME.level ? (GAME.levelIndex | 0) : 0));
    msg = null;
    open = true;
    skip = 1;
    for (let i = 0; i < 16; i++) padWas[i] = padBtn(i);
    padDir = 0;
    padT = 0;
    dev().close();                    // one screen at a time
    return true;
  }

  function hide() {
    open = false;
    // back to the developer menu, exactly where it was
    if (fromMenu && !menuOpen()) {
      const d = dev();
      if (d) d.open();
      skip = 1;
    }
    fromMenu = false;
  }

  // ---------------------------------------------------------------- the jump
  // loadLevel(i, true) is the same call the campaign makes between levels: it
  // builds the level's own platforms, enemies, hazards, doors, chests, ember
  // and boss, and puts the knight at that level's spawn.
  function jumpTo(i) {
    const n = levelTotal();
    i = Math.max(0, Math.min(n - 1, i | 0));
    const d = dev();
    // A level needs the knight that is already in play. This screen never makes
    // one and never replaces one: from the title it only asks for a run.
    if (!GAME.level || !GAME.player) {
      msg = 'START A RUN FIRST · NOTHING WAS LOADED';
      return false;
    }
    GAME.devTest = true;                  // every save goes to the test save
    let ok = true;
    try {
      loadLevel(i, true);
    } catch (err) {
      if (typeof console !== 'undefined') console.error(err);
      ok = false;
    }
    if (!ok || !GAME.level || GAME.levelIndex !== i) return false;
    sel = i;
    open = false;
    fromMenu = false;
    msg = null;
    if (d && d.isOpen) d.close();          // hand the screen back to the game
    GAME.mode = 'play';
    return true;
  }

  // ---------------------------------------------------------------- input
  function padBtn(i) {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return false;
      const list = navigator.getGamepads();
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        if (!p || !p.buttons || !p.buttons[i]) continue;
        const b = p.buttons[i];
        return b === true || b.pressed === true || (typeof b.value === 'number' && b.value > 0.5);
      }
    } catch (e) { /* no pad */ }
    return false;
  }

  function padEdge(i) {
    const on = padBtn(i);
    const was = !!padWas[i];
    padWas[i] = on;
    return on && !was;
  }

  function padAxis(i) {
    try {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return 0;
      const list = navigator.getGamepads();
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        if (!p || !p.axes) continue;
        const v = p.axes[i];
        return typeof v === 'number' ? v : 0;
      }
    } catch (e) { /* no pad */ }
    return 0;
  }

  function padStep(dt) {
    const y = padAxis(1);
    const dir = (padBtn(12) || y < -0.6) ? -1 : ((padBtn(13) || y > 0.6) ? 1 : 0);
    if (!dir) { padDir = 0; return; }
    if (dir !== padDir) {
      padDir = dir;
      padT = -0.36;
      sel = (sel + dir + levelTotal()) % levelTotal();
    } else {
      padT += dt;
      if (padT >= 0) { padT -= 0.09; sel = (sel + dir + levelTotal()) % levelTotal(); }
    }
  }

  function handle(dt) {
    if (skip > 0) { skip--; return; }
    const n = levelTotal();
    if (typeof just !== 'undefined') {
      if (just.ArrowUp || just.KeyW) sel = (sel - 1 + n) % n;
      if (just.ArrowDown || just.KeyS) sel = (sel + 1) % n;
      if (just.PageUp) sel = Math.max(0, sel - 8);
      if (just.PageDown) sel = Math.min(n - 1, sel + 8);
      if (just.Home) sel = 0;
      if (just.End) sel = n - 1;
      if (just.Enter || just.KeyJ) { jumpTo(sel); return; }
      if (just.Escape || just.KeyK) { hide(); return; }
    }

    padStep(dt === undefined ? 1 / 60 : dt);
    if (padEdge(0)) { jumpTo(sel); return; }
    if (padEdge(1)) { hide(); return; }

    const wheel = (typeof mouse !== 'undefined') ? (mouse.wheel | 0) : 0;
    if (wheel) {
      sel = Math.max(0, Math.min(n - 1, sel + wheel * 3));
      if (typeof mouse !== 'undefined') mouse.wheel = 0;
    }

    if (typeof mouse !== 'undefined' && mouse.justDown) {
      if (mouse.x >= 10 && mouse.x <= 310 && mouse.y >= 40 && mouse.y <= 40 + n * 15) {
        const row = Math.floor((mouse.y - 40) / 15);
        if (row >= 0 && row < n) {
          if (row === sel) jumpTo(row);
          else sel = row;
        }
      }
    }
  }

  // ---------------------------------------------------------------- drawing
  const BTN = { x: 360, y: 19, w: 180, h: 15 };

  function drawButton() {
    if (typeof ctx !== 'undefined' && ctx) ctx.globalAlpha = 1;
    rect(BTN.x, BTN.y, BTN.w, BTN.h, 'rgba(127,210,255,0.16)');
    rect(BTN.x, BTN.y, BTN.w, 1, '#7fd2ff');
    text('L  MAIN LEVEL SELECT', BTN.x + BTN.w / 2, BTN.y + 5, 6, '#dff2ff', 'center');
  }

  function draw() {
    const n = levelTotal();
    const now = GAME.level ? GAME.levelIndex : -1;
    // the menu behind this screen may leave a faded global alpha behind, so
    // the back of the screen is painted twice and fully opaque
    if (typeof ctx !== 'undefined' && ctx) ctx.globalAlpha = 1;
    rect(0, 0, W, H, '#04070b');
    rect(0, 0, W, H, '#04070b');
    text('DEV MENU — MAIN LEVEL SELECT', 14, 8, 11, '#e8bd63');
    text('TEST MODE', W - 14, 8, 9, '#ff6a6a', 'right');
    text('A SHORTCUT FOR TESTING · NO CLEAR, NO BOSS KILL, NO UNLOCK IS RECORDED', 14, 24, 6, '#8b93a6');

    rect(10, 38, 300, 242, 'rgba(255,255,255,0.03)');
    for (let i = 0; i < n; i++) {
      const y = 40 + i * 15;
      if (i === sel) rect(10, y - 1, 300, 15, 'rgba(232,189,99,0.18)');
      const num = (i + 1 < 10 ? ' ' : '') + (i + 1);
      text(num + '  ' + levelName(i).toUpperCase(), 16, y, 7, i === sel ? '#fff2c8' : '#c3cad8');
      if (i === now) text('NOW', 304, y, 5, '#7fd2a0', 'right');
    }
    text((sel + 1) + ' / ' + n, 16, 284, 5, '#5f6879');

    rect(320, 38, 310, 242, 'rgba(255,255,255,0.03)');
    text(levelName(sel).toUpperCase(), 328, 44, 10, '#fff2c8');
    text('MAIN LEVEL ' + (sel + 1) + ' / ' + n, 328, 60, 6, '#8b93a6');
    text('BOSS  ' + levelBoss(sel).toUpperCase(), 328, 74, 6, '#ff8a7a');
    text('START  THE LEVEL\'S OWN ENTRANCE', 328, 86, 6, '#c3cad8');
    text('KEPT  YOUR KNIGHT, GEAR, GOLD AND NG+', 328, 98, 6, '#7fd2a0');
    text('SAVES  TEST SAVE ONLY', 328, 110, 6, '#7fd2a0');
    text('CONTENT  PLATFORMS, ENEMIES, HAZARDS,', 328, 128, 6, '#8b93a6');
    text('SECRET DOORS AND THE BOSS ARE THE REAL ONES.', 328, 138, 6, '#8b93a6');
    text('LEVEL SELECT IS A TEST ACTION.', 328, 160, 6, '#ff9a6a');
    text('IT MARKS NO CLEAR AND UNLOCKS NOTHING.', 328, 170, 6, '#ff9a6a');
    if (now >= 0) text('YOU ARE IN LEVEL ' + (now + 1), 328, 190, 6, '#7fd2a0');
    else text('NO KNIGHT YET · START A RUN FIRST', 328, 190, 6, '#ff9a6a');
    if (msg) text(msg, 328, 206, 6, '#ffd76a');

    text('UP/DOWN PICK · PAGE KEYS JUMP · ENTER LOAD · ESC BACK', W / 2, 334, 5, '#5f6879', 'center');
    text('PAD  D-PAD PICK · A LOAD · B BACK', W / 2, 346, 5, '#5f6879', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    if (open) {
      if (!(dt > 0)) dt = 1 / 60;
      handle(dt);
      // the base update is skipped, so its key edges must be cleared here
      if (typeof just !== 'undefined') for (const k of Object.keys(just)) just[k] = false;
      if (typeof mouse !== 'undefined') mouse.justDown = false;
      return;
    }
    // L opens the screen, but only from inside the developer menu
    if (menuOpen() && typeof just !== 'undefined' && just.KeyL) {
      show();
      if (typeof just !== 'undefined') just.KeyL = false;
      return;
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    if (open) draw();
    else if (menuOpen() && menuView() === 'events') drawButton();
  };

  // a click on the labelled button opens the same screen
  try {
    const canvas = typeof document !== 'undefined' && document.getElementById ? document.getElementById('game') : null;
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('pointerdown', function (e) {
        if (open || !menuOpen() || menuView() !== 'events') return;
        const r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
        const x = (e.clientX - r.left) / (r.width || W) * W;
        const y = (e.clientY - r.top) / (r.height || H) * H;
        if (x < BTN.x || x > BTN.x + BTN.w || y < BTN.y || y > BTN.y + BTN.h) return;
        show();
      });
    }
  } catch (e) { /* no canvas */ }

  // ---------------------------------------------------------------- test API
  // The developer menu object gains the level select, so a test drives it the
  // same way a developer does.
  const d = dev();
  if (d) {
    d.openLevels = function () { if (!menuOpen()) d.open(); show(); return open; };
    d.closeLevels = hide;
    d.levelLoad = jumpTo;
    d.levels = function () {
      const n = levelTotal();
      const out = [];
      for (let i = 0; i < n; i++) out.push({ index: i, name: levelName(i), boss: levelBoss(i) });
      return out;
    };
    Object.defineProperty(d, 'levelsOpen', { get: function () { return open; } });
    Object.defineProperty(d, 'levelCount', { get: levelTotal });
    Object.defineProperty(d, 'levelSel', {
      get: function () { return sel; },
      set: function (i) { sel = Math.max(0, Math.min(levelTotal() - 1, i | 0)); }
    });
    Object.defineProperty(d, 'levelNow', {
      get: function () { return GAME.level ? GAME.levelIndex : -1; }
    });
    Object.defineProperty(d, 'levelMsg', { get: function () { return msg; } });
  }

  if (typeof window !== 'undefined') {
    window.__devLevels = {
      get open() { return open; },
      show: show,
      hide: hide,
      load: jumpTo,
      levels: function () {
        const n = levelTotal();
        const out = [];
        for (let i = 0; i < n; i++) out.push({ index: i, name: levelName(i), boss: levelBoss(i) });
        return out;
      },
      get sel() { return sel; },
      set sel(i) { sel = Math.max(0, Math.min(levelTotal() - 1, i | 0)); },
      get count() { return levelTotal(); }
    };
  }
})();
