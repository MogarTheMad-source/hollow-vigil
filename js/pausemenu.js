/* Hollow Vigil: the pause screen gets a way back to the title.
   It draws one extra button on the pause panel and listens for M or a tap on
   it. Nothing else on the pause screen changes. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof drawPause !== 'function') return;

  const BOX = { x: 82, y: 288, w: 150, h: 20 };
  const GB = { x: 240, y: 288, w: 170, h: 20 };
  const KEEP = { x: 82, y: 260, w: 150, h: 20 };
  const SLOTS = { x: 240, y: 260, w: 170, h: 20 };

  function inBox(x, y, b) {
    const r = b || BOX;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // the permanent door only exists after the first Game Boy boss falls
  function gbOpen() {
    const gb = window.__gb;
    return !!(gb && gb.travel);
  }

  function toSlots() {
    if (!window.__save || !window.__save.openSlots) return false;
    return !!window.__save.openSlots();
  }

  function toGameBoy(g) {
    const gb = window.__gb;
    if (!gb || !gb.travel || !gb.enterMenu()) return false;
    try { sfx('level'); } catch (e) { /* no audio */ }
    return true;
  }

  function toTitle(g) {
    // The Keep reloads the last written run. Before this point the live level
    // only existed in memory, so leaving to the title silently threw away the
    // gold and pack earned since the last autosave. Write the run first.
    try { if (window.__save && window.__save.saveQuiet) window.__save.saveQuiet(); } catch (e) { /* no save available */ }
    g.mode = 'title';
    g.level = null;
    g.boss = null;
    try { sfx('miss'); } catch (e) { /* no audio */ }
  }

  // the Keep is open from any ordinary level, but never mid-boss: a fight is
  // not something a door should be able to break.
  function bossBusy(g) {
    return !!(g.boss && !g.boss.dead);
  }

  function canKeep(g) {
    g = g || GAME;
    if (window.__keep && window.__keep.isOpen) return false;   // already home
    return !!(g && g.mode === 'paused' && g.level && g.player && !g.player.dead && !bossBusy(g));
  }

  function toKeep(g) {
    if (!canKeep(g)) return false;
    const keep = window.__keep;
    if (!keep || !keep.visit) return false;
    const ok = keep.visit();
    if (ok) { try { sfx('cast'); } catch (e) { /* no audio */ } }
    return !!ok;
  }

  // the pause menu's rows, always in this order, read by the controller
  function options() {
    const g = GAME;
    const list = ['resume', 'menu'];
    if (gbOpen()) list.push('gb');
    if (canKeep(g)) list.push('keep');
    return list;
  }

  // ---------------------------------------------------------------- input
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'paused' && typeof just !== 'undefined') {
      const tap = typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y);
      const tapGb = gbOpen() && typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y, GB);
      const tapKeep = typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y, KEEP);
      if (just.KeyM || tap) {
        toTitle(g);
        endFrameInput();
        return;
      }
      if ((just.KeyG || tapGb) && toGameBoy(g)) {
        endFrameInput();
        return;
      }
      if ((just.KeyK || tapKeep) && toKeep(g)) {
        endFrameInput();
        return;
      }
      const tapSlots = typeof mouse !== 'undefined' && mouse.justDown && inBox(mouse.x, mouse.y, SLOTS);
      if (just.KeyL || tapSlots) {
        if (window.__save && window.__save.openSlots) { window.__save.openSlots(); endFrameInput(); return; }
      }
    }
    baseUpdate(dt);
  };

  // ---------------------------------------------------------------- draw
  const baseDraw = drawPause;
  drawPause = function (g) {
    baseDraw(g);
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) {
      rect(BOX.x, BOX.y, BOX.w, BOX.h, 'rgba(232,189,99,0.14)');
      text('MAIN MENU', BOX.x + BOX.w / 2, BOX.y + 6, 8, '#ffe6a8', 'center');
    } else {
      rect(BOX.x, BOX.y, BOX.w, BOX.h, 'rgba(232,189,99,0.10)');
      rect(BOX.x, BOX.y, BOX.w, 1, 'rgba(232,189,99,0.45)');
      text('M  ·  MAIN MENU', BOX.x + 10, BOX.y + 6, 7, '#e8bd63');
    }
    if (gbOpen()) {
      const on = TOUCH_UI;
      rect(GB.x, GB.y, GB.w, GB.h, 'rgba(159,232,106,0.12)');
      rect(GB.x, GB.y, GB.w, 1, 'rgba(159,232,106,0.55)');
      text(on ? 'GAME BOY WORLD' : 'G  ·  GAME BOY WORLD',
        on ? GB.x + GB.w / 2 : GB.x + 10, GB.y + 6, 7, '#9fe86a', on ? 'center' : 'left');
    }
    const on = TOUCH_UI;
    const open = canKeep(g);
    const locked = bossBusy(g);
    let party = 1;
    try { party = (window.__party && window.__party.alive) ? window.__party.alive(g).length : 1; } catch (e) { party = 1; }
    const travel = party > 1 ? 'TRAVEL TO THE KEEP · PARTY' : 'TRAVEL TO THE KEEP';
    rect(KEEP.x, KEEP.y, KEEP.w, KEEP.h, open ? 'rgba(143,216,255,0.14)' : 'rgba(120,132,156,0.08)');
    rect(KEEP.x, KEEP.y, KEEP.w, 1, open ? 'rgba(143,216,255,0.75)' : 'rgba(120,132,156,0.3)');
    text(locked ? 'KEEP LOCKED  ·  BOSS'
      : on ? travel : 'K  ·  ' + travel,
      on ? KEEP.x + KEEP.w / 2 : KEEP.x + 10, KEEP.y + 6, party > 1 ? 6 : 7,
      open ? '#8fd8ff' : '#6f7a90', on ? 'center' : 'left');

    // five save files, without a keyboard
    const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
    rect(SLOTS.x, SLOTS.y, SLOTS.w, SLOTS.h, 'rgba(232,189,99,0.10)');
    rect(SLOTS.x, SLOTS.y, SLOTS.w, 1, 'rgba(232,189,99,0.45)');
    text((padOn ? 'Y' : 'L') + '  ·  SAVE FILES',
      TOUCH_UI ? SLOTS.x + SLOTS.w / 2 : SLOTS.x + 10, SLOTS.y + 6, 7, '#e8bd63',
      TOUCH_UI ? 'center' : 'left');
  };

  window.__pausemenu = {
    get box() { return { x: BOX.x, y: BOX.y, w: BOX.w, h: BOX.h }; },
    get gbBox() { return gbOpen() ? { x: GB.x, y: GB.y, w: GB.w, h: GB.h } : null; },
    get keepBox() { return { x: KEEP.x, y: KEEP.y, w: KEEP.w, h: KEEP.h }; },
    get slotsBox() { return { x: SLOTS.x, y: SLOTS.y, w: SLOTS.w, h: SLOTS.h }; },
    slots: toSlots,
    get canGameBoy() { return gbOpen(); },
    get canKeep() { return canKeep(GAME); },
    get bossLock() { return bossBusy(GAME); },
    options,
    keep: () => toKeep(GAME),
    gameboy: () => toGameBoy(GAME),
    leave: () => toTitle(GAME)
  };
})();
