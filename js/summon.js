/* Hollow Vigil: companions you can call and send away.
   Every friend the knight has won is a real body in the world, not a name:
   R calls the chosen one to the knight's side, R again sends it home, the
   pad cycles with up and calls with Y+X, and a tap on the hint calls it on a
   phone. One friend walks with you at a time. The chosen one is written on
   the run, so a level change, an event or a reload brings it back.

   The friends themselves stay in their own files (the hoard dragon, Beatrix,
   Doc Holliday, Master Chief); this file only calls them and keeps the books. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const ORDER = ['dragon', 'beatrix', 'doc', 'chief'];
  const LABEL = { dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC HOLLIDAY', chief: 'MASTER CHIEF' };
  // the hint sits above the thumb buttons on a phone, and in the corner on a computer
  function tapRect() {
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    return touch ? { x: 8, y: H - 76, w: 210, h: 14 } : { x: 10, y: H - 22, w: 210, h: 15 };
  }

  let pick = 0;                 // which friend the pad has selected
  let notice = null;            // { text, t, color }

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function mods() {
    return {
      dragon: window.__dragon,
      beatrix: window.__bride,
      doc: window.__west,
      chief: window.__pelican
    };
  }

  function owned(id, g) {
    const game = g || GAME;
    const m = mods();
    if (id === 'dragon') return !!(m.dragon && m.dragon.friend);
    if (id === 'beatrix') return !!(m.beatrix && m.beatrix.companion);
    if (id === 'doc') return !!(game && game.run && game.run.doc);
    if (id === 'chief') return !!(game && game.run && game.run.chief);
    return false;
  }

  function body(id) {
    const m = mods();
    if (id === 'dragon') return (m.dragon && m.dragon.ally) || null;
    if (id === 'beatrix') return (m.beatrix && m.beatrix.ally) || null;
    if (id === 'doc') return (m.doc && m.doc.ally) || null;
    if (id === 'chief') return (m.chief && m.chief.chiefAlly && m.chief.chiefAlly()) || null;
    return null;
  }

  function activeId(g) {
    const game = g || GAME;
    return (game && game.run && game.run.pal) || '';
  }

  // the friends ask this before they walk into the world
  function allows(id) {
    return activeId() === id;
  }

  function list(g) {
    const game = g || GAME;
    return ORDER.filter(id => owned(id, game));
  }

  function note(text, color) {
    notice = { text: text, t: 1.6, color: color || '#ff9a5c' };
    const g = GAME;
    if (g && g.player) {
      try {
        floatText(g, g.player.x + g.player.w / 2, g.player.y - 16, text, color || '#ff9a5c', 7);
      } catch (e) { /* no world yet */ }
    }
  }

  // a puff where the friend lands or leaves
  function puff(g, x, y, color) {
    if (!g || typeof spark !== 'function') return;
    try {
      spark(g, x, y, 18, color || '#ffd76a', 120, 0.45);
      spark(g, x, y, 6, '#ffffff', 70, 0.25);
    } catch (e) { /* no particles */ }
  }

  function spawn(id, g) {
    const game = g || GAME;
    if (!game || !game.player) return false;
    const m = mods();
    const p = game.player;
    let ok = false;
    if (id === 'dragon' && m.dragon) ok = !!m.dragon.summon();
    else if (id === 'beatrix' && m.beatrix && m.beatrix.spawn) ok = !!m.beatrix.spawn();
    else if (id === 'doc' && m.doc && m.doc.spawnDoc) ok = !!m.doc.spawnDoc();
    else if (id === 'chief' && m.chief && m.chief.spawnChief) ok = !!m.chief.spawnChief();
    const e = body(id);
    if (e) {
      // stand at the knight's side at once, so it is visible on the first frame
      e.x = p.x - (p.face >= 0 ? 26 : -26);
      e.y = p.y;
      puff(game, e.x + 8, e.y + 10, id === 'chief' ? '#8fe8ff' : (id === 'dragon' ? '#ff8a3d' : '#ffd76a'));
    }
    return ok || !!e;
  }

  function dismiss(id, g, quiet) {
    const game = g || GAME;
    const m = mods();
    const e = body(id);
    if (e) puff(game, e.x + 8, e.y + 10, '#8b93a6');
    if (id === 'dragon' && m.dragon && m.dragon.dismiss) m.dragon.dismiss();
    else if (id === 'beatrix' && m.beatrix && m.beatrix.dismiss) m.beatrix.dismiss();
    else if (id === 'doc' && m.doc && m.doc.dismissDoc) m.doc.dismissDoc();
    else if (id === 'chief' && m.chief && m.chief.dismissChief) m.chief.dismissChief();
    if (game && game.run) game.run.pal = '';
    if (!quiet) say('miss');
    return !body(id);
  }

  function summon(id, g) {
    const game = g || GAME;
    if (!game || !game.run || !game.player) return false;
    if (game.mode !== 'play' || game.player.dead) return false;
    if (!owned(id, game)) { note('NO SUMMON READY', '#8c929e'); return false; }
    const cur = activeId(game);
    if (cur === id) return dismiss(id, game);
    if (cur) dismiss(cur, game, true);
    if (!spawn(id, game)) { note('NO SUMMON READY', '#8c929e'); return false; }
    game.run.pal = id;
    try { localStorage.setItem('hv-pal-v1', id); } catch (e) { /* private mode */ }
    note(LABEL[id] + ' ANSWERS', '#ffd76a');
    say('boss');
    return true;
  }

  // ---------------------------------------------------------------- pads
  function cycle(dir) {
    const g = GAME;
    if (!g || g.mode !== 'play' || !g.player || g.player.dead) return false;
    const l = list(g);
    if (!l.length) { note('NO SUMMON READY', '#8c929e'); return false; }
    if (pick >= l.length) pick = 0;
    pick = (pick + (dir < 0 ? -1 : 1) + l.length) % l.length;
    note(LABEL[l[pick]] || l[pick], '#ff9a5c');
    say('swing');
    return true;
  }

  function call() {
    const g = GAME;
    if (!g || g.mode !== 'play' || !g.player || g.player.dead) return false;
    const l = list(g);
    if (!l.length) { note('NO SUMMON READY', '#8c929e'); return false; }
    if (pick >= l.length) pick = 0;
    return summon(l[pick]);
  }

  function padOn() {
    try {
      return !!(document && document.body && document.body.classList &&
        document.body.classList.contains('pad-on'));
    } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- each frame
  function ensure(g) {
    const id = activeId(g);
    if (!id) return;
    if (!owned(id, g)) { g.run.pal = ''; return; }
    if (g.mode !== 'play' || !g.player || g.player.dead) return;
    if (body(id)) return;
    // the dragon only answers once a level; when it leaves, the call is spent
    if (id === 'dragon') {
      const d = window.__dragon;
      if (d && d.used) { g.run.pal = ''; return; }
    }
    if (!spawn(id, g)) g.run.pal = '';
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    // the key edge is cleared inside the frame that reads it, so ask first
    const tapR = !!(g && g.run && g.mode === 'play' && g.player && !g.player.dead &&
      typeof just !== 'undefined' && just.KeyR);
    const box = tapRect();
    const tapBox = !!(g && g.mode === 'play' && g.player &&
      typeof mouse !== 'undefined' && mouse.justDown &&
      typeof TOUCH_UI !== 'undefined' && TOUCH_UI &&
      mouse.x >= box.x && mouse.x <= box.x + box.w &&
      mouse.y >= box.y && mouse.y <= box.y + box.h);
    baseUpdate(dt);
    if (!g || !g.run) return;
    if (notice) { notice.t -= dt; if (notice.t <= 0) notice = null; }
    if (tapR || tapBox) {
      const l = list(g);
      if (l.length) {
        const cur = activeId(g);
        const id = cur && l.indexOf(cur) >= 0 ? cur : l[Math.min(pick, l.length - 1)];
        summon(id);
      } else {
        note('NO SUMMON READY', '#8c929e');
      }
    }
    ensure(g);
  };

  // ---------------------------------------------------------------- drawing
  function drawHint(g) {
    if (!g || !g.player || g.mode !== 'play') return;
    const l = list(g);
    if (!l.length) return;
    const touch = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);
    const cur = activeId(g);
    const id = cur && l.indexOf(cur) >= 0 ? cur : l[Math.min(pick, l.length - 1)];
    const on = cur === id;
    const box = tapRect();
    const size = touch ? 6 : 7;
    const text1 = touch
      ? (on ? 'TAP  ·  SEND ' + LABEL[id] + ' HOME' : 'TAP  ·  CALL ' + LABEL[id])
      : (on ? 'R  ·  SEND ' + LABEL[id] + ' HOME' : 'R  ·  CALL ' + LABEL[id]);
    const w = Math.max(90, textWidth(text1, size) + 12);
    const ty = box.y + 3;
    rect(box.x + 2, box.y, w, 14, 'rgba(9,11,17,0.62)');
    rect(box.x + 2, box.y, 2, 14, on ? '#7fd2a0' : '#ff9a5c');
    text(text1, box.x + 10, ty, size, on ? '#9fe0bc' : '#ff9a5c');
    if (padOn() && l.length > 1) {
      text('\u2191 ' + LABEL[id] + '   \u00b7   Y+X CALL OR SEND', box.x + 2, box.y - 11, 6, '#c3cad8');
    }
    if (notice) text(notice.text, box.x + 2, box.y - 11, 6, notice.color);
  }

  const baseRender = render;
  render = function () {
    baseRender();
    drawHint(GAME);
  };

  window.__summon = {
    label: id => LABEL[id] || id,
    order: ORDER.slice(),
    get list() { return list(); },
    get pick() { return pick; },
    set pick(v) { pick = Math.max(0, v | 0); },
    get name() { const l = list(); return l.length ? (LABEL[l[Math.min(pick, l.length - 1)]] || '') : ''; },
    get active() { return activeId(); },
    get activeBody() { const id = activeId(); return id ? body(id) : null; },
    get notice() { return notice ? notice.text : null; },
    body,
    owned,
    allows,
    summon,
    dismiss: id => dismiss(id || activeId(), GAME),
    cycle,
    call,
    toggle: () => call(),
    reset: () => { pick = 0; notice = null; }
  };
})();
