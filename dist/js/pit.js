'use strict';

// Falling into a pit is fatal. entities.js only applies gravity down there, so
// the player would drop forever; this finishes the player update with the rule:
// the run ends, and it ends at the last spot you stood, so the gear you drop
// stays reachable instead of sinking into the void.
(function () {
  const step = updatePlayer;

  updatePlayer = function (g, dt, who) {
    step(g, dt, who);
    // the pit is a Player 1 event; Player 2 just walks back with the party
    if (who && who !== g.player) return;
    const p = g.player;
    if (!p || p.dead || p.y <= H + 90) return;
    p.x = p.safeX;
    p.y = p.safeY;
    p.vx = 0;
    p.vy = 0;
    p.hp = 0;
    p.dead = true;
  };
})();
