/* Hollow Vigil: the summon list.
   D-pad up on an Xbox pad picks the summon, Y+X calls it.
   R still calls the dragon on the keyboard, and the dragon keeps its
   one-call-per-level rule. Nothing here changes a save or an event. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const NAME = { dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC' };
  let pick = 0;

  // only the friends the player really has
  function peers() {
    const out = [];
    const d = window.__dragon;
    if (d && d.friend) out.push('dragon');
    const b = window.__bride;
    if (b && b.companion) out.push('beatrix');
    if (GAME.run && GAME.run.doc) out.push('doc');
    return out;
  }

  function note(g, text, color) {
    if (!g || !g.player) return;
    floatText(g, g.player.x + g.player.w / 2, g.player.y - 16, text, color || '#ff9a5c', 7);
  }

  // move a friend who already follows to the knight's side
  function recall(kind) {
    const g = GAME;
    const p = g && g.player;
    if (!p) return false;
    const mod = kind === 'beatrix' ? window.__bride : window.__west;
    const a = mod && mod.ally;
    if (!a) return false;
    a.x = p.x - (p.face >= 0 ? 20 : -20);
    a.y = p.y - 6;
    if (typeof spark === 'function') spark(g, a.x, a.y, 10, '#ffd76a', 90, 0.35);
    return true;
  }

  function cycle(dir) {
    const g = GAME;
    if (!g || g.mode !== 'play' || !g.player || g.player.dead) return false;
    const list = peers();
    if (!list.length) {
      note(g, 'NO SUMMON READY', '#8c929e');
      return false;
    }
    if (pick >= list.length) pick = 0;
    pick = (pick + (dir < 0 ? -1 : 1) + list.length) % list.length;
    note(g, NAME[list[pick]] || list[pick], '#ff9a5c');
    try { sfx('swing'); } catch (e) { /* no audio */ }
    return true;
  }

  function call() {
    const g = GAME;
    if (!g || g.mode !== 'play' || !g.player || g.player.dead) return false;
    const list = peers();
    if (!list.length) {
      note(g, 'NO SUMMON READY', '#8c929e');
      return false;
    }
    if (pick >= list.length) pick = 0;
    const id = list[pick];
    if (id === 'dragon') {
      const d = window.__dragon;
      if (!d) return false;
      if (d.used) { note(g, 'SUMMON SPENT', '#8c929e'); return false; }
      const ok = d.summon();
      if (!ok) note(g, 'NO SUMMON READY', '#8c929e');
      return !!ok;
    }
    const ok = recall(id);
    if (ok) note(g, NAME[id] + ' COMES', '#ffd76a');
    return ok;
  }

  function padOn() {
    try {
      return !!(document && document.body && document.body.classList &&
        document.body.classList.contains('pad-on'));
    } catch (e) { return false; }
  }

  // a short line above the R hint, only while a pad is in hand
  function drawNote(g) {
    const list = peers();
    if (!list.length || !padOn()) return;
    if (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) return;
    const name = NAME[list[Math.min(pick, list.length - 1)]] || '';
    text('\u2191 ' + name + '   \u00b7   Y+X SUMMON   \u00b7   D\u2193 SPELL', 14, H - 22, 6, '#ff9a5c');
  }

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || g.mode !== 'play') return;
    drawNote(g);
  };

  window.__summon = {
    get list() { return peers(); },
    get pick() { return pick; },
    set pick(v) { pick = Math.max(0, v | 0); },
    get name() { const l = peers(); return l.length ? (NAME[l[Math.min(pick, l.length - 1)]] || '') : ''; },
    cycle: cycle,
    call: call,
    reset: () => { pick = 0; }
  };
})();
