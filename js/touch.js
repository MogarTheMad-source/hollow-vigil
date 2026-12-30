'use strict';

// Touch controls. Buttons write into the same key state the game already
// reads, so no game logic needs to know about touch at all.
//
// Each finger is tracked on its own (pointer capture plus a set of pointer ids
// per button), so two thumbs never cancel each other, and a finger that slides
// off a button keeps it held until it lifts. Buttons are only released by the
// finger that pressed them.

(function () {
  if (typeof document === 'undefined' || !document.body) return;
  const body = document.body;
  if (!TOUCH_UI) {
    body.classList.remove('has-touch');
    return;
  }
  body.classList.add('has-touch');

  function byId(id) { return document.getElementById(id); }

  // the key a game action is bound to right now, so remapping still works
  function bindOf(action, fallback) {
    const b = window.__keys && window.__keys.binds;
    return (b && b[action]) || fallback;
  }

  // one down step and one up step per button; the game reads keys/just
  const ACTION = {
    left: {
      down: () => { keys[bindOf('left', 'KeyA')] = true; },
      up: () => { keys[bindOf('left', 'KeyA')] = false; }
    },
    right: {
      down: () => { keys[bindOf('right', 'KeyD')] = true; },
      up: () => { keys[bindOf('right', 'KeyD')] = false; }
    },
    // jump keeps its held state, so a long press is still a high jump
    jump: {
      down: () => {
        const k = bindOf('jump', 'Space');
        keys[k] = true;
        just[k] = true;
      },
      up: () => { keys[bindOf('jump', 'Space')] = false; }
    },
    attack: {
      down: () => { just[bindOf('light', 'KeyJ')] = true; keys[bindOf('light', 'KeyJ')] = true; },
      up: () => { keys[bindOf('light', 'KeyJ')] = false; }
    },
    roll: {
      down: () => { just[bindOf('roll', 'ShiftLeft')] = true; keys[bindOf('roll', 'ShiftLeft')] = true; },
      up: () => { keys[bindOf('roll', 'ShiftLeft')] = false; }
    },
    cast: {
      down: () => { just[bindOf('cast', 'KeyC')] = true; keys[bindOf('cast', 'KeyC')] = true; },
      up: () => { keys[bindOf('cast', 'KeyC')] = false; }
    },
    flask: {
      down: () => { just[bindOf('flask', 'KeyX')] = true; keys[bindOf('flask', 'KeyX')] = true; },
      up: () => { keys[bindOf('flask', 'KeyX')] = false; }
    },
    use: {
      down: () => { just[bindOf('interact', 'KeyE')] = true; keys[bindOf('interact', 'KeyE')] = true; },
      up: () => { keys[bindOf('interact', 'KeyE')] = false; }
    },
    menu: {
      down: () => { just[bindOf('build', 'Tab')] = true; },
      up: null
    },
    pause: {
      down: () => { just[bindOf('pause', 'Escape')] = true; },
      up: null
    }
  };

  const bound = [];

  function attach(el, name, table) {
    const act = (table || ACTION)[name];
    if (!el || !act || !el.addEventListener) return;
    const fingers = new Set();

    function press(e) {
      if (e.pointerType === 'mouse' && e.button > 0) return;
      if (e.cancelable) e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ }
      const first = fingers.size === 0;
      fingers.add(e.pointerId);
      if (!first) return;                 // another finger already holds it
      el.classList.add('pressed');
      act.down();
      try { if (navigator.vibrate) navigator.vibrate(6); } catch (err) { /* no haptics */ }
    }

    function release(e) {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size > 0) return;       // a second finger still holds it
      el.classList.remove('pressed');
      if (act.up) act.up();
    }

    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('dragstart', e => e.preventDefault());
    bound.push({ el, fingers, act, name });
  }

  // movement
  attach(byId('btn-left'), 'left');
  attach(byId('btn-right'), 'right');

  // combat and actions
  attach(byId('btn-cast'), 'cast');
  attach(byId('btn-jump'), 'jump');
  attach(byId('btn-flask'), 'flask');
  attach(byId('btn-roll'), 'roll');
  attach(byId('btn-attack'), 'attack');
  attach(byId('btn-use'), 'use');

  // menus
  attach(byId('btn-menu'), 'menu');
  attach(byId('btn-pause'), 'pause');

  // ---- Player 2 on the same phone: move, jump and attack
  // These write Player 2's own key bindings (js/keymap.js), so the co-op
  // input readers take them just like a second keyboard.
  function bindOf2(action, fallback) {
    const b = window.__keys && window.__keys.binds2;
    return (b && b[action]) || fallback;
  }
  const ACTION2 = {
    left: {
      down: () => { keys[bindOf2('left', 'ArrowLeft')] = true; },
      up: () => { keys[bindOf2('left', 'ArrowLeft')] = false; }
    },
    right: {
      down: () => { keys[bindOf2('right', 'ArrowRight')] = true; },
      up: () => { keys[bindOf2('right', 'ArrowRight')] = false; }
    },
    jump: {
      down: () => {
        const k = bindOf2('jump', 'ArrowUp');
        keys[k] = true;
        just[k] = true;
      },
      up: () => { keys[bindOf2('jump', 'ArrowUp')] = false; }
    },
    attack: {
      down: () => {
        const k = bindOf2('light', 'Period');
        just[k] = true;
        keys[k] = true;
      },
      up: () => { keys[bindOf2('light', 'Period')] = false; }
    }
  };
  attach(byId('btn-p2-left'), 'left', ACTION2);
  attach(byId('btn-p2-right'), 'right', ACTION2);
  attach(byId('btn-p2-jump'), 'jump', ACTION2);
  attach(byId('btn-p2-attack'), 'attack', ACTION2);

  // Player 2's buttons show only in same-phone co-op during play
  function p2SamePhone() {
    const g = (typeof GAME !== 'undefined') ? GAME : null;
    if (!g || !g.p2 || g.mode !== 'play') return false;
    const c = window.__coop;
    if (c && (c.role === 'host' || c.role === 'guest')) return false;
    if (window.__pad2 && window.__pad2.connected) return false;
    return true;
  }
  function syncP2Pad() {
    const on = p2SamePhone();
    if (body.classList.contains('hv-p2on') === on) return;
    if (on) body.classList.add('hv-p2on');
    else body.classList.remove('hv-p2on');
  }
  const baseUpdateTouch = update;
  update = function (dt) {
    syncP2Pad();
    return baseUpdateTouch(dt);
  };

  const spellBtn = byId('btn-spell');
  if (spellBtn && spellBtn.addEventListener) {
    spellBtn.addEventListener('pointerdown', e => {
      if (e.cancelable) e.preventDefault();
      spellBtn.classList.add('pressed');
      const p = GAME.player, run = GAME.run;
      if (!p || !run) return;
      p.spell = (p.spell + 1) % Math.max(1, run.spells);
    });
    const off = () => spellBtn.classList.remove('pressed');
    spellBtn.addEventListener('pointerup', off);
    spellBtn.addEventListener('pointercancel', off);
    spellBtn.addEventListener('pointerleave', off);
    spellBtn.addEventListener('contextmenu', e => e.preventDefault());
  }

  // every held button comes up if the page loses focus or the tab hides,
  // so the knight never keeps walking on its own
  function releaseAll() {
    for (const b of bound) {
      if (!b.fingers.size) continue;
      b.fingers.clear();
      b.el.classList.remove('pressed');
      if (b.act.up) b.act.up();
    }
  }
  document.addEventListener('visibilitychange', releaseAll);
  window.addEventListener('blur', releaseAll);
})();
