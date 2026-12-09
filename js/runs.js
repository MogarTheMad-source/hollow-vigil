/* Hollow Vigil: run counter.
   Counts how many runs this browser has started and shows the number at the
   top of the main menu. The count is saved in this browser, so it keeps
   going after a reload or a win. */
(function () {
  'use strict';
  if (typeof startNewGame !== 'function' || typeof GAME === 'undefined') return;

  const STORE = 'hv-runs-v1';
  // the main menu panel, same numbers as menu.js
  const MX = 40, MY = 132, MW = 300;

  let runs = 0;

  try {
    const raw = localStorage.getItem(STORE);
    if (raw) runs = Math.max(0, parseInt(raw, 10) || 0);
  } catch (e) { /* private mode, no storage */ }

  function save() {
    try { localStorage.setItem(STORE, String(runs)); } catch (e) { /* private mode, no storage */ }
  }

  // one more run every time a new game starts from the menu
  const baseStart = startNewGame;
  startNewGame = function () {
    runs++;
    save();
    baseStart();
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || g.mode !== 'title') return;
    // an index page covers the menu, so the badge would sit on top of it
    if (window.__menu && window.__menu.page) return;

    // the header line right of the title now shows the run count
    rect(MX + 130, MY + 11, MW - 146, 13, 'rgba(7,9,14,1)');
    text('RUNS ' + runs, MX + MW - 16, MY + 12, 8, '#e8bd63', 'right');
  };

  window.__runs = {
    get count() { return runs; },
    reset: () => { runs = 0; save(); }
  };
})();
