/* Hollow Vigil: arcade boss plate.
   The boss health bar sits across the top, like a Double Dragon enemy meter,
   so the fight itself stays clear. Loaded after art.js. */
(function () {
  const baseHUD = drawHUD;
  const baseShift = hudShift;
  let ghost = 1;
  let ghostKey = '';

  function bossShown(g) {
    return !!(g.boss && !g.boss.dead && g.boss.state !== 'intro');
  }

  // small pixel portrait for the plate
  function face(cx, cy, s, hot) {
    const dark = hvShade(hot, -0.6);
    rect(cx - s * 0.42, cy + s * 0.24, s * 0.84, s * 0.2, dark);
    rect(cx - s * 0.26, cy - s * 0.32, s * 0.52, s * 0.56, hvShade(hot, -0.25));
    rect(cx - s * 0.32, cy - s * 0.4, s * 0.64, s * 0.1, hot);
    rect(cx - s * 0.18, cy - s * 0.06, s * 0.12, s * 0.08, '#ffe9b0');
    rect(cx + s * 0.06, cy - s * 0.06, s * 0.12, s * 0.08, '#ffe9b0');
    rect(cx - s * 0.4, cy - s * 0.46, s * 0.08, s * 0.16, hot);
    rect(cx + s * 0.32, cy - s * 0.46, s * 0.08, s * 0.16, hot);
  }

  function plate(g, b) {
    const hudY = TOUCH_UI ? 34 : 0;
    const plateW = 452, plateH = 40;
    const pxb = Math.round(W / 2 - plateW / 2), pyb = 80 + hudY;
    const iw = 38, ix = pxb + 7, iy = pyb + 5, ih = plateH - 10;
    const bx = pxb + 52, bw = plateW - 66, by = pyb + 22, bh = 13;
    const hot = b.enraged ? '#ff4d3d' : b.color;

    const key = b.name + ':' + b.maxHp;
    if (key !== ghostKey) { ghostKey = key; ghost = 1; }
    const ratio = clamp(b.hp / b.maxHp, 0, 1);
    ghost += (ratio - ghost) * 0.08;
    if (ghost < ratio) ghost = ratio;

    // plate with a bright edge and corner studs
    rect(pxb, pyb, plateW, plateH, 'rgba(6,7,11,0.88)');
    rect(pxb, pyb, plateW, 1, hvRgba(hot, 0.9));
    rect(pxb, pyb + plateH - 1, plateW, 1, hvRgba(hot, 0.4));
    rect(pxb, pyb, 1, plateH, hvRgba(hot, 0.5));
    rect(pxb + plateW - 1, pyb, 1, plateH, hvRgba(hot, 0.5));
    for (const [cx, cy] of [[pxb, pyb], [pxb + plateW - 3, pyb], [pxb, pyb + plateH - 3], [pxb + plateW - 3, pyb + plateH - 3]]) {
      rect(cx, cy, 3, 3, hvRgba(hot, 0.8));
    }

    // portrait box, like an arcade enemy plate
    rect(ix, iy, iw, ih, '#0b0d14');
    rect(ix, iy, iw, 1, hvRgba(hot, 0.75));
    rect(ix, iy + ih - 1, iw, 1, hvRgba(hot, 0.35));
    rect(ix, iy, 1, ih, hvRgba(hot, 0.45));
    rect(ix + iw - 1, iy, 1, ih, hvRgba(hot, 0.45));
    face(ix + iw / 2, iy + ih / 2, ih - 7, hot);

    // name + tag
    rect(bx, pyb + 4, bw * 0.6, 11, 'rgba(0,0,0,0.5)');
    text(b.name.toUpperCase(), bx + 4, pyb + 5, 8, b.enraged ? '#ffc2b8' : '#f1e7d8');
    text(b.enraged ? 'ENRAGED' : 'BOSS', pxb + plateW - 10, pyb + 5, 8, b.enraged ? '#ff7a6a' : '#8b8f9e', 'right');

    // chunky segmented energy bar
    hvBar(bx, by, bw, bh, b.hp, b.maxHp, b.enraged ? '#e8322c' : '#b3272c', { ghost: ghost, ticks: 10, track: '#1a0f12' });
    if (ratio > 0.02) {
      rect(bx, by + 2, bw * ratio, 2, hvRgba('#ffd9a0', b.enraged ? 0.34 : 0.2));
    }
    if (b.enraged) {
      ctx.globalAlpha = 0.07 + Math.sin(g.time * 5) * 0.04;
      rect(pxb, pyb, plateW, plateH, '#ff3b2b');
      ctx.globalAlpha = 1;
    }
  }

  drawHUD = function (g) {
    const b = g.boss;
    if (!b || !bossShown(g)) { baseHUD(g); return; }
    const state = b.state;
    b.state = 'intro';  // stop the old bar at the bottom of the screen
    try { baseHUD(g); } finally { b.state = state; }
    plate(g, b);
  };

  // keep the banner and hints below the plate while a boss is on screen
  hudShift = function () {
    return baseShift() + (bossShown(GAME) ? 56 : 0);
  };
})();
