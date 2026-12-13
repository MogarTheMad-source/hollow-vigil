'use strict';

// Touch controls. Buttons write into the same key state the game already
// reads, so no game logic needs to know about touch at all.

(function () {
  if (typeof document === 'undefined' || !document.body) return;
  const body = document.body;
  if (!TOUCH_UI) {
    body.classList.remove('has-touch');
    return;
  }
  body.classList.add('has-touch');

  function bind(el, down, up) {
    if (!el || !el.addEventListener) return;
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.classList.add('pressed');
      down();
    });
    const release = e => {
      if (e && e.cancelable) e.preventDefault();
      el.classList.remove('pressed');
      if (up) up();
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  const byId = id => document.getElementById(id);

  // movement
  bind(byId('btn-left'), () => { keys.KeyA = true; }, () => { keys.KeyA = false; });
  bind(byId('btn-right'), () => { keys.KeyD = true; }, () => { keys.KeyD = false; });

  // jump needs the held state for variable height plus the press edge
  bind(byId('btn-jump'),
    () => { keys.Space = true; just.Space = true; },
    () => { keys.Space = false; });

  // actions
  bind(byId('btn-attack'), () => { just.KeyJ = true; });
  bind(byId('btn-roll'), () => { just.ShiftLeft = true; });
  // the screen buttons press whatever key that action is bound to
  const press = id => {
    const b = window.__keys && window.__keys.binds;
    just[(b && b[id]) || (id === 'cast' ? 'KeyC' : 'KeyX')] = true;
  };
  bind(byId('btn-cast'), () => { press('cast'); });
  bind(byId('btn-flask'), () => { press('flask'); });
  bind(byId('btn-use'), () => { just.KeyE = true; });

  // menus
  bind(byId('btn-menu'), () => { just.Tab = true; });
  bind(byId('btn-pause'), () => { just.Escape = true; });
  bind(byId('btn-spell'), () => {
    const p = GAME.player, run = GAME.run;
    if (!p || !run) return;
    p.spell = (p.spell + 1) % Math.max(1, run.spells);
  });

  // if the tab is hidden mid-press, drop held movement so the knight stops
  document.addEventListener('visibilitychange', () => {
    keys.KeyA = false;
    keys.KeyD = false;
    keys.Space = false;
  });
})();
