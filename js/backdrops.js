/* Hollow Vigil: the two other worlds.
   The far future is a modern city at night.
   The deep past is a jungle before people.
   This replaces the level backdrop only while an event is open. */
(function () {
  'use strict';
  if (typeof drawBackground !== 'function' || typeof rect !== 'function') return;

  function wrap(v, m) { return ((v % m) + m) % m; }
  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function groundY(g) { return g.level ? g.level.groundY : H - 60; }

  // ---------------------------------------------------------------- the future
  function drawCity(g) {
    const t = g.time || 0;
    const gy = groundY(g);

    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#05070f');
    grd.addColorStop(0.45, '#101a33');
    grd.addColorStop(0.8, '#2a1b3d');
    grd.addColorStop(1, '#3a2038');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // moon with a soft halo
    const halo = ctx.createRadialGradient(W * 0.76, 62, 8, W * 0.76, 62, 92);
    halo.addColorStop(0, 'rgba(190,210,255,0.30)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(W * 0.76 - 92, 62 - 92, 184, 184);
    ctx.globalAlpha = 0.95;
    const moonW = [8, 14, 18, 20, 20, 20, 18, 14, 8];
    for (let r = 0; r < moonW.length; r++) {
      rect(W * 0.76 - moonW[r] / 2, 44 + r * 4, moonW[r], 4, '#dfe6ff');
    }
    ctx.globalAlpha = 1;

    // far skyline, dim and slow
    for (let i = 0; i < 20; i++) {
      const seed = i * 3.7;
      const bw = 24 + Math.floor(hash(seed) * 26);
      const bh = 54 + Math.floor(hash(seed + 2) * 96);
      const x = wrap(i * 47 - g.cam.x * 0.16, W + 140) - 70;
      const y = gy - 34 - bh;
      rect(x, y, bw, bh + 34, '#0b1020');
      rect(x, y, bw, 2, '#1b2540');
      const cols = Math.floor((bw - 6) / 7);
      const rows = Math.floor((bh - 8) / 9);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h = hash(i * 31.7 + r * 7.3 + c * 2.1);
          if (h > 0.6) {
            rect(x + 4 + c * 7, y + 7 + r * 9, 2, 3, h > 0.88 ? '#ffe2a0' : '#5f7fc0');
          }
        }
      }
    }

    // near towers with neon
    for (let i = 0; i < 14; i++) {
      const seed = i * 5.1 + 40;
      const bw = 34 + Math.floor(hash(seed) * 34);
      const bh = 80 + Math.floor(hash(seed + 1) * 120);
      const x = wrap(i * 73 - g.cam.x * 0.34, W + 200) - 100;
      const y = gy - 20 - bh;
      rect(x, y, bw, bh + 20, '#070a14');
      rect(x, y, bw, 2, '#141c30');
      rect(x, y, 2, bh + 20, '#0d1424');

      // neon sign
      const neon = ['#ff5c8a', '#5ce1ff', '#ffd76a'][i % 3];
      if (hash(seed + 3) > 0.45) {
        ctx.globalAlpha = 0.2;
        rect(x + 1, y + 6, 9, 24, neon);
        ctx.globalAlpha = 0.85;
        rect(x + 4, y + 8, 3, 20, neon);
        ctx.globalAlpha = 1;
      }
      // antenna and a blinking light
      if (hash(seed + 4) > 0.5) {
        rect(x + bw / 2, y - 14, 2, 14, '#0d1220');
        if (Math.sin(t * 2 + i) > 0.4) rect(x + bw / 2 - 1, y - 17, 4, 3, '#ff4d5c');
      }
      // a few lit windows
      const cols = Math.floor((bw - 8) / 9);
      const rows = Math.floor((bh - 10) / 12);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h = hash(i * 17.3 + r * 5.9 + c * 3.7);
          if (h > 0.72) rect(x + 6 + c * 9, y + 10 + r * 12, 3, 4, h > 0.93 ? '#ffe2a0' : '#7f9fd8');
        }
      }
    }

    // traffic in the air
    for (let k = 0; k < 3; k++) {
      const x = wrap(k * 240 + t * (22 + k * 9), W + 100) - 50;
      const y = 66 + k * 30 + Math.sin(t * 0.8 + k * 2) * 5;
      ctx.globalAlpha = 0.25;
      rect(x - 10, y, 8, 1, '#ffd76a');
      ctx.globalAlpha = 1;
      rect(x, y, 7, 2, '#ffd76a');
      rect(x - 2, y, 2, 2, '#ff5c8a');
    }

    // haze over the street
    ctx.globalAlpha = 0.22;
    rect(0, gy - 46, W, 46, '#2a2a5a');
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the past
  function drawJungle(g) {
    const t = g.time || 0;
    const gy = groundY(g);

    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0d2b26');
    grd.addColorStop(0.45, '#2a5a3a');
    grd.addColorStop(0.75, '#6a7a3c');
    grd.addColorStop(1, '#8a7a3a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // sun through the haze
    const sunX = W * 0.68, sunY = 62;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 120);
    glow.addColorStop(0, 'rgba(255,236,170,0.45)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 120, sunY - 120, 240, 240);
    ctx.globalAlpha = 0.55;
    const sunW = [10, 16, 20, 22, 22, 22, 20, 16, 10];
    for (let r = 0; r < sunW.length; r++) {
      rect(sunX - sunW[r] / 2, 44 + r * 4, sunW[r], 4, '#ffe9a8');
    }
    ctx.globalAlpha = 1;

    // light shafts through the canopy
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#ffe9a8';
    for (let k = 0; k < 3; k++) {
      const x = sunX - 40 + k * 34;
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x + 26, 60);
      ctx.lineTo(x - 60, gy);
      ctx.lineTo(x - 96, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // a volcano on the horizon
    const vx = W * 0.2 - g.cam.x * 0.06;
    for (let r = 0; r < 10; r++) {
      const w = 30 + r * 12;
      rect(vx - w / 2, gy - 120 + r * 9, w, 9, '#1d3a2c');
    }
    ctx.globalAlpha = 0.55;
    rect(vx - 8, gy - 122, 16, 4, '#ff7a3d');
    ctx.globalAlpha = 0.18;
    rect(vx - 14, gy - 132, 28, 12, '#ff7a3d');
    ctx.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {
      const sx = vx + Math.sin(t * 0.4 + k) * 6;
      ctx.globalAlpha = 0.12;
      rect(sx - 10 + k * 3, gy - 150 - k * 12, 20, 10, '#c8d8c0');
      ctx.globalAlpha = 1;
    }

    // far tree line
    for (let i = 0; i < 16; i++) {
      const x = wrap(i * 61 - g.cam.x * 0.18, W + 160) - 80;
      const h = 60 + Math.floor(hash(i * 4.3) * 50);
      const y = gy - 40 - h;
      rect(x, y + 14, 10, h, '#173425');
      rect(x - 16, y, 42, 16, '#1e4630');
      rect(x - 8, y - 10, 26, 12, '#245238');
      rect(x + 2, y - 4, 20, 10, '#2a5c3e');
    }

    // near trees, big and dark
    for (let i = 0; i < 9; i++) {
      const x = wrap(i * 113 - g.cam.x * 0.42, W + 260) - 130;
      const h = 110 + Math.floor(hash(i * 9.1) * 70);
      const y = gy - 30 - h;
      rect(x, y + 20, 14, h, '#0f2418');
      rect(x + 2, y + 20, 3, h, '#163020');
      for (let k = -3; k <= 3; k++) {
        const fx = x + 7 + k * 12;
        const fy = y + 18 - Math.abs(k) * 4;
        rect(fx - 6, fy, 12, 4, '#14301f');
        rect(fx - 3, fy - 4, 6, 4, '#1a3a26');
      }
      rect(x + 4, y + 20, 2, 30 + (i % 3) * 10, '#1c3a26');
    }

    // low mist
    for (let k = 0; k < 3; k++) {
      const y = gy - 70 + k * 22;
      ctx.globalAlpha = 0.1 - k * 0.02;
      rect(0, y + Math.sin(t * 0.5 + k) * 2, W, 12, '#cfe8c8');
      ctx.globalAlpha = 1;
    }

    ctx.globalAlpha = 0.18;
    rect(0, gy - 30, W, 30, '#3a5a2a');
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- hook
  const baseDrawBackground = drawBackground;
  drawBackground = function (g) {
    const past = window.__past;
    if (past && past.active && past.state && past.state.phase === 'world') {
      drawJungle(g);
      return;
    }
    const rift = window.__rift;
    if (rift && rift.active) {
      drawCity(g);
      return;
    }
    baseDrawBackground(g);
  };

  window.__backdrop = {
    get mode() {
      const past = window.__past, rift = window.__rift;
      if (past && past.active && past.state && past.state.phase === 'world') return 'jungle';
      if (rift && rift.active) return 'city';
      return 'level';
    },
    city: () => drawCity(GAME),
    jungle: () => drawJungle(GAME)
  };
})();
