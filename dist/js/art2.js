'use strict';

/* Hollow Vigil — visual layer, part 2: characters, props and screens. */

// ---------------------------------------------------------------- player
function hvKnightLocal(g, p, accent, bob, walk, step) {
  const steel = p.flash > 0 ? '#ffffff' : '#c4cddf';
  const steelLit = p.flash > 0 ? '#ffffff' : '#e8eefc';
  const steelDark = p.flash > 0 ? '#f2f5ff' : '#7d879e';
  const voidc = '#141821';
  const capeDark = p.flash > 0 ? '#ffffff' : '#252b3b';
  const capeMid = p.flash > 0 ? '#ffffff' : '#333c52';

  // cape (behind everything, sways with movement)
  const sway = Math.sin((g.time || 0) * 4) * 1.2 + (walk ? 1.6 : 0);
  for (let r = 0; r < 15; r++) {
    const off = Math.round(sway * (r / 14));
    const w = r < 4 ? 4 : 5 - Math.floor((r - 4) / 5);
    rect(-4 + off, 7 + r, w, 1, r % 3 === 0 ? capeMid : capeDark);
  }
  rect(-4, 7, 2, 3, accent);

  // legs
  const legA = walk ? Math.round(step * 2) : 0;
  rect(3, 17 + Math.max(0, legA), 3, 5 - Math.abs(legA) * 0.4, steelDark);
  rect(3, 21 + Math.max(0, legA), 4, 2, '#3d4459');
  rect(7, 17 + Math.max(0, -legA), 3, 5 - Math.abs(legA) * 0.4, steelDark);
  rect(7, 21 + Math.max(0, -legA), 4, 2, '#3d4459');

  // torso
  rect(1, 8, 10, 10, steel);
  rect(1, 8, 10, 2, steelLit);
  rect(1, 15, 10, 3, steelDark);
  rect(2, 11, 8, 1, 'rgba(255,255,255,0.35)');
  rect(4, 9, 1, 7, 'rgba(0,0,0,0.18)');
  // belt + buckle
  rect(1, 16, 10, 2, '#2b3142');
  rect(5, 16, 2, 2, accent);

  // pauldrons
  rect(-1, 7, 4, 4, steelDark);
  rect(-1, 7, 4, 1, steelLit);
  rect(9, 7, 4, 4, steelDark);
  rect(9, 7, 4, 1, steelLit);
  rect(10, 10, 2, 1, accent);

  // helm
  rect(2, 1, 9, 8, steel);
  rect(2, 1, 9, 2, steelLit);
  rect(2, 7, 9, 2, steelDark);
  rect(3, 4, 7, 2, voidc);
  rect(8, 4, 2, 2, accent);
  rect(11, 3, 1, 4, steelDark);
  // crest
  rect(1, 0, 3, 2, accent);
  rect(-1, 1, 3, 1, accent);
  rect(-3, 2, 3, 1, hvRgba(accent, 0.7));

  // arm
  rect(10, 10, 3, 5, steel);
  rect(10, 10, 3, 1, steelLit);

  void bob;
  return { steel, steelLit, blade: '#eef3ff' };
}

function drawPlayer(g, p) {
  if (!p || p.dead) return;
  if (p.iframes > 0 && p.flash <= 0 && Math.floor(g.time * 26) % 2 === 0) return;

  const accent = g.level.def.accent;
  const px = Math.round(p.x), py = Math.round(p.y);
  const walk = Math.abs(p.vx) > 14 && p.onGround;
  const step = walk ? Math.sin(g.time * 16) : 0;
  const bob = p.onGround ? (walk ? Math.abs(step) * 0.8 : Math.sin(g.time * 2.2) * 0.4) : 0;

  hvShadowBlob(px + p.w / 2, py + p.h, 8 + Math.min(4, Math.abs(p.vx) / 60), 2.6, 0.34);

  // roll after-images
  if (p.state === 'roll') {
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.16 / i;
      rect(px - p.rollDir * i * 6, py + 4, 12, 17, accent);
    }
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(px + (p.face > 0 ? 0 : p.w), Math.round(py));
  ctx.scale(p.face, 1);

  if (p.state === 'roll') {
    // tucked roll
    const rot = (p.t / 0.34) * Math.PI * 2 * p.rollDir;
    ctx.save();
    ctx.translate(6, 12);
    ctx.rotate(rot);
    rect(-5, -6, 10, 12, '#c4cddf');
    rect(-5, -6, 10, 2, '#e8eefc');
    rect(-5, 2, 10, 2, accent);
    rect(-2, -9, 5, 4, '#7d879e');
    ctx.restore();
  } else {
    const look = hvKnightLocal(g, p, accent, bob, walk, step);
    // weapon
    if (p.state === 'attack') {
      const prog = clamp(p.t / p.dur, 0, 1);
      const swing = lerp(-1.5, 1.35, prog);
      const reach = 18 * g.stats.reach;
      // arc sweep
      ctx.save();
      ctx.translate(10, 12);
      ctx.globalAlpha = 0.20;
      ctx.fillStyle = p.attackType === 'heavy' ? '#ffe6b0' : accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, reach + 5, swing - 0.9, swing);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, reach + 3, swing - 0.35, swing);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
      // blade
      ctx.save();
      ctx.translate(10, 12);
      ctx.rotate(swing);
      const bw = p.attackType === 'heavy' ? 3 : 2;
      rect(3, -1, reach, bw, look.blade);
      rect(3, -1, reach, 1, '#ffffff');
      rect(3, bw - 1, reach, 1, 'rgba(0,0,0,0.35)');
      rect(0, -2, 4, 4, '#8a6b3c');
      rect(-2, -1, 2, 2, accent);
      ctx.restore();
      if (p.attackType === 'heavy') {
        ctx.globalAlpha = 0.7;
        rect(10 + reach * 0.8, 10, 3, 1, '#fff6d8');
        rect(10 + reach * 0.6, 12, 2, 1, '#fff6d8');
        ctx.globalAlpha = 1;
      }
    } else if (p.state === 'cast') {
      const glowR = 6 + Math.sin(g.time * 24) * 2 + (p.t > 0.13 ? 8 : 0);
      hvGlow(13, 11, 14 + glowR, SPELLS[p.spell] ? SPELLS[p.spell].color : accent, 0.5);
      rect(12, 10, 3, 3, '#ffffff');
      // rune ring
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 6; i++) {
        const a = g.time * 4 + i * (Math.PI / 3);
        rect(13 + Math.cos(a) * 12, 11 + Math.sin(a) * 12, 2, 2, SPELLS[p.spell] ? SPELLS[p.spell].color : accent);
      }
      ctx.globalAlpha = 1;
    } else {
      // resting blade
      rect(12, 8, 2, 11, look.blade);
      rect(12, 8, 1, 11, '#ffffff');
      rect(11, 6, 4, 2, '#8a6b3c');
      rect(12, 18, 2, 2, '#8a6b3c');
    }
  }
  ctx.restore();

  // ward bubble
  if (p.ward > 0) {
    ctx.globalAlpha = 0.30 + Math.sin(g.time * 12) * 0.08;
    ctx.strokeStyle = '#8fdcff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px + p.w / 2, py + p.h / 2, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#8fdcff';
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- enemies
function drawEnemy(g, e) {
  if (e.dead) return;
  const x = Math.round(e.x), y = Math.round(e.y);
  const hurt = e.hurt > 0;
  const col = hurt ? '#ffffff' : e.color;
  const acc = hurt ? '#ffffff' : e.accent;
  const face = e.face;
  const f = face > 0 ? 1 : 0;

  hvShadowBlob(x + e.w / 2, y + e.h, e.w * 0.55, 2.4, 0.32);

  ctx.save();
  ctx.translate(x + (face > 0 ? 0 : e.w), y);
  ctx.scale(face, 1);

  if (e.type === 'husk') {
    const wob = e.state === 'wind' ? Math.sin(g.time * 30) * 0.8 : 0;
    // legs
    rect(3, 15, 3, 11, '#3a352c');
    rect(9, 15, 3, 11, '#3a352c');
    rect(3, 24, 4, 2, '#241f19');
    rect(9, 24, 4, 2, '#241f19');
    // torso
    rect(2, 6, 11, 10, col);
    rect(2, 6, 11, 2, hvShade(col, 0.25));
    // ribs
    for (let i = 0; i < 3; i++) rect(4, 9 + i * 3, 7, 1, hvRgba('#1b1712', 0.55));
    // tabard
    rect(5, 11, 4, 7, hvShade(acc, -0.2));
    // head
    rect(4, 0, 8, 7, col);
    rect(4, 0, 8, 1, hvShade(col, 0.3));
    rect(7, 3, 2, 2, '#ff5a3c');
    rect(11, 3, 1, 2, '#ff5a3c');
    hvGlow(8 + f * 2, 4, 8, '#ff5a3c', 0.22);
    // ragged scarf
    rect(3, 7, 10, 2, hvShade(acc, -0.3));
    // rusted blade
    const swing = e.state === 'wind' ? -0.5 + wob * 0.1 : e.state === 'swing' ? 0.9 : 0.2;
    ctx.save();
    ctx.translate(12, 11);
    ctx.rotate(swing);
    rect(0, -1, 12, 2, '#b9b2a2');
    rect(0, -1, 12, 1, '#e6e0d2');
    rect(-2, -1, 3, 3, hvShade(acc, -0.3));
    ctx.restore();
    if (e.state === 'wind') {
      ctx.globalAlpha = 0.16;
      rect(11, 2, 16, 15, '#ff5a3c');
      ctx.globalAlpha = 1;
    }
  } else if (e.type === 'cultist') {
    // robe
    const hem = Math.sin(g.time * 2.2) * 1;
    rect(2, 11, 10, 13, hvShade(col, -0.25));
    rect(2, 11, 10, 2, col);
    rect(3, 21, 8, 3, hvShade(col, -0.45));
    rect(4 + hem, 23, 2, 2, hvShade(col, -0.55));
    rect(9 - hem, 23, 2, 2, hvShade(col, -0.55));
    // hood
    rect(3, 2, 8, 10, hvShade(col, -0.1));
    rect(4, 1, 6, 2, col);
    rect(5, 5, 5, 4, '#0b0d13');
    rect(6, 6, 1, 2, '#8ff0ff');
    rect(9, 6, 1, 2, '#8ff0ff');
    hvGlow(7.5, 7, 9, '#8ff0ff', 0.25);
    // sash
    rect(3, 13, 9, 2, acc);
    // staff
    rect(13, 2, 2, 21, '#6a5334');
    rect(13, 2, 1, 21, '#8a6c46');
    const orb = 3 + Math.sin(g.time * 6) * 0.8 + (e.state === 'cast' ? 3 : 0);
    hvGlow(14, 2, 10 + orb * 2, e.color, 0.45);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(14, 2, orb * 0.5, 0, Math.PI * 2);
    ctx.fill();
    if (e.state === 'cast') {
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 5; i++) {
        const a = g.time * 3 + i * 1.257;
        rect(14 + Math.cos(a) * 9, 2 + Math.sin(a) * 9, 2, 2, e.color);
      }
      ctx.globalAlpha = 1;
    }
  } else if (e.type === 'bat') {
    const flap = Math.sin(e.anim * 18) * 5;
    // wings
    for (const s of [-1, 1]) {
      const wy = 4 + (s > 0 ? flap : -flap);
      rect(s > 0 ? 14 : -8, wy, 8, 2, acc);
      rect(s > 0 ? 16 : -10, wy + 2, 6, 2, hvShade(acc, -0.2));
      rect(s > 0 ? 18 : -12, wy + 4, 4, 2, hvShade(acc, -0.4));
      for (let i = 0; i < 3; i++) rect(s > 0 ? 14 + i * 3 : -8 - i * 3, wy, 1, 6 - i, hvRgba('#000000', 0.3));
    }
    // body
    rect(2, 3, 14, 7, col);
    rect(2, 3, 14, 2, hvShade(col, 0.25));
    rect(6, 0, 6, 4, col);
    rect(5, -2, 2, 3, hvShade(col, -0.2));
    rect(11, -2, 2, 3, hvShade(col, -0.2));
    rect(4, 5, 2, 2, '#ff4d4d');
    rect(12, 5, 2, 2, '#ff4d4d');
    hvGlow(9, 6, 10, '#ff4d4d', 0.18);
  } else {
    // brute
    rect(2, 16, 7, 20, hvShade(acc, -0.15));
    rect(19, 16, 7, 20, hvShade(acc, -0.15));
    rect(2, 33, 8, 3, '#2a241c');
    rect(19, 33, 8, 3, '#2a241c');
    rect(0, 4, 28, 15, col);
    rect(0, 4, 28, 3, hvShade(col, 0.22));
    rect(0, 16, 28, 3, hvShade(col, -0.3));
    // chest straps
    rect(6, 5, 3, 14, hvShade(acc, -0.35));
    rect(18, 5, 3, 14, hvShade(acc, -0.35));
    // shoulder spikes
    for (let i = 0; i < 3; i++) {
      rect(1 + i * 3, 1, 2, 4, '#d8d2c4');
      rect(20 + i * 3, 1, 2, 4, '#d8d2c4');
    }
    // head
    rect(9, -6, 10, 10, col);
    rect(9, -6, 10, 2, hvShade(col, 0.25));
    rect(11, -2, 3, 3, '#ff5c3d');
    rect(16, -2, 3, 3, '#ff5c3d');
    hvGlow(14, 0, 12, '#ff5c3d', 0.2);
    rect(6, -10, 3, 5, '#d8d2c4');
    rect(19, -10, 3, 5, '#d8d2c4');
    // club
    rect(27, 6, 5, 6, '#6b4b32');
    rect(30, 2, 7, 22, '#7b5738');
    rect(30, 2, 3, 22, '#946a45');
    for (let i = 0; i < 4; i++) rect(32, 6 + i * 5, 2, 2, '#c9bda6');
    if (e.state === 'wind' || e.state === 'slam') {
      ctx.globalAlpha = 0.22;
      rect(-4, e.h - 8, e.w + 22, 10, '#ff5c3d');
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();

  // health pip
  const frac = clamp(e.hp / e.maxHp, 0, 1);
  if (frac < 1) {
    rect(x, y - 7, e.w, 2, 'rgba(4,5,9,0.85)');
    rect(x, y - 7, e.w * frac, 2, '#c94a3a');
    rect(x, y - 7, e.w * frac, 1, 'rgba(255,180,160,0.6)');
  }
}

// ---------------------------------------------------------------- bosses
function drawBoss(g, b) {
  if (!b || b.dead) return;
  const x = Math.round(b.x), y = Math.round(b.y);
  const hurt = b.hurt > 0;
  const col = hurt ? '#ffffff' : b.color;
  const glow = b.enraged ? '#ff4d3d' : b.color;

  hvShadowBlob(x + b.w / 2, y + b.h, b.w * 0.6, 4, 0.4);
  hvGlow(x + b.w / 2, y + b.h / 2, b.w * 1.5, glow, b.enraged ? 0.22 : 0.12);

  ctx.save();
  ctx.translate(x, y);

  if (b.ai === 'brute' || b.ai === 'lord') {
    const lord = b.ai === 'lord';
    // legs
    rect(7, b.h - 20, 12, 20, '#2b2630');
    rect(b.w - 19, b.h - 20, 12, 20, '#2b2630');
    rect(5, b.h - 6, 16, 6, '#1e1a24');
    rect(b.w - 21, b.h - 6, 16, 6, '#1e1a24');
    // torso
    rect(2, 12, b.w - 4, b.h - 26, col);
    rect(2, 12, b.w - 4, 4, hvShade(col, 0.28));
    rect(2, b.h - 20, b.w - 4, 5, hvShade(col, -0.3));
    // plate folds
    for (let i = 0; i < 3; i++) rect(8, 20 + i * 10, b.w - 16, 2, hvShade(col, -0.35));
    // shoulders
    rect(-4, 10, 16, 14, hvShade(col, -0.15));
    rect(-4, 10, 16, 3, hvShade(col, 0.2));
    rect(b.w - 12, 10, 16, 14, hvShade(col, -0.15));
    rect(b.w - 12, 10, 16, 3, hvShade(col, 0.2));
    // head + horns
    rect(b.w / 2 - 10, -8, 20, 20, col);
    rect(b.w / 2 - 10, -8, 20, 3, hvShade(col, 0.25));
    rect(b.w / 2 - 7, 2, 5, 4, b.enraged ? '#ff2d1d' : '#ff5c3d');
    rect(b.w / 2 + 2, 2, 5, 4, b.enraged ? '#ff2d1d' : '#ff5c3d');
    hvGlow(b.w / 2, 4, 20, '#ff5c3d', 0.25);
    rect(b.w / 2 - 14, -18, 6, 12, '#e8e0d0');
    rect(b.w / 2 + 8, -18, 6, 12, '#e8e0d0');
    if (lord) {
      rect(b.w / 2 - 12, -16, 24, 3, '#ffd76a');
      for (let i = 0; i < 3; i++) {
        rect(b.w / 2 - 10 + i * 8, -24, 4, 9, '#ffd76a');
        hvGlow(b.w / 2 - 8 + i * 8, -22, 8, '#ffd76a', 0.3);
      }
    }
    // weapon arm
    const side = b.face > 0 ? 1 : -1;
    const anchorX = side > 0 ? b.w : 0;
    const lift = b.state === 'tell' ? -12 : b.state === 'slam' ? 6 : 0;
    rect(anchorX - 4 + side * 10, 18 + lift, 8, 22, '#5d4430');
    rect(anchorX + side * 12, 4 + lift, 12, 20, '#7b5738');
    rect(anchorX + side * 12, 4 + lift, 5, 20, '#96704a');
    for (let i = 0; i < 4; i++) rect(anchorX + side * 14, 7 + lift + i * 5, 3, 3, '#cbbfa8');
    if (b.state === 'tell') {
      ctx.globalAlpha = 0.22;
      rect(-16, b.h - 14, b.w + 32, 14, '#ff3b2b');
      ctx.globalAlpha = 1;
    }
  } else if (b.ai === 'caster' || b.ai === 'summoner') {
    // robe
    for (let r = 0; r < b.h - 12; r += 2) {
      const w = Math.round(b.w * (0.55 + (r / b.h) * 0.45));
      rect(b.w / 2 - w / 2, 12 + r, w, 2, r % 6 === 0 ? hvShade(col, -0.3) : hvShade(col, -0.55));
    }
    rect(b.w / 2 - b.w * 0.3, -2, b.w * 0.6, 16, hvShade(col, -0.25));
    rect(b.w / 2 - b.w * 0.22, -6, b.w * 0.44, 10, col);
    // hood cavity
    rect(b.w / 2 - 7, 0, 14, 8, '#080a10');
    for (let i = 0; i < 3; i++) rect(b.w / 2 - 5 + i * 4, 3, 2, 2, b.enraged ? '#ff5c3d' : '#bff0ff');
    hvGlow(b.w / 2, 4, 16, b.enraged ? '#ff5c3d' : '#bff0ff', 0.28);
    // staff
    const sx = b.face > 0 ? b.w - 2 : 2;
    rect(sx, -10, 3, b.h - 4, '#6a5334');
    const orbPulse = 4 + Math.sin(g.time * 5) * 1.5;
    hvGlow(sx + 1, -12, 16 + orbPulse * 2, b.color, 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx + 1, -12, orbPulse, 0, Math.PI * 2);
    ctx.fill();
    // floating shards
    for (let i = 0; i < 3; i++) {
      const a = g.time * 1.6 + i * 2.1;
      const ox = Math.cos(a) * (b.w * 0.7);
      const oy = 18 + Math.sin(a * 1.3) * 10;
      rect(b.w / 2 + ox, oy, 3, 3, hvRgba(b.color, 0.75));
    }
  } else if (b.ai === 'flyer') {
    const flap = Math.sin(b.anim * 7) * 10;
    // wings
    for (const s of [-1, 1]) {
      const wy = 10 + (s > 0 ? flap : -flap);
      for (let i = 0; i < 4; i++) {
        const wx = s > 0 ? b.w - 6 + i * 7 : -10 - i * 7;
        const wh = 16 - i * 3;
        rect(wx, wy + i * 2, 7, wh, hvRgba(col, 0.85));
        rect(wx, wy + i * 2, 2, wh, hvRgba('#ffffff', 0.35));
      }
    }
    rect(b.w / 2 - 12, 6, 24, b.h - 12, col);
    rect(b.w / 2 - 12, 6, 24, 3, hvShade(col, 0.3));
    rect(b.w / 2 - 8, -4, 16, 12, col);
    rect(b.w / 2 - 6, 0, 4, 3, '#ff4d3d');
    rect(b.w / 2 + 3, 0, 4, 3, '#ff4d3d');
    hvGlow(b.w / 2, 1, 18, '#ff4d3d', 0.25);
    // halo
    ctx.globalAlpha = 0.5 + Math.sin(g.time * 3) * 0.2;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(b.w / 2, -14, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    // duelist
    rect(9, 20, 7, b.h - 20, '#241f2a');
    rect(b.w - 16, 20, 7, b.h - 20, '#241f2a');
    rect(6, 8, b.w - 12, b.h - 24, col);
    rect(6, 8, b.w - 12, 4, hvShade(col, 0.3));
    rect(6, b.h - 18, b.w - 12, 4, hvShade(col, -0.35));
    rect(10, -6, b.w - 20, 16, col);
    rect(10, -6, b.w - 20, 2, hvShade(col, 0.35));
    // visor
    rect(12, 0, b.w - 24, 4, '#0a0c12');
    rect(14, 1, 4, 2, b.enraged ? '#ff5c3d' : '#ffd76a');
    rect(b.w - 20, 1, 4, 2, b.enraged ? '#ff5c3d' : '#ffd76a');
    // crest
    rect(b.w / 2 - 2, -14, 4, 8, accentSafe(b));
    // long blade
    const d = b.face > 0 ? 1 : -1;
    const ang = b.state === 'tell' ? -0.5 : b.state === 'slash' ? 0.5 : -0.1;
    ctx.save();
    ctx.translate(b.w / 2, 16);
    ctx.rotate(d > 0 ? ang : Math.PI - ang);
    rect(10, -1, 44, 2, '#eef3ff');
    rect(10, -1, 44, 1, '#ffffff');
    rect(6, -3, 5, 6, '#8a6b3c');
    ctx.restore();
    if (b.state === 'tell') {
      ctx.globalAlpha = 0.18;
      rect(-10, b.h - 12, b.w + 20, 12, '#ffd76a');
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();

  if (b.enraged) {
    for (let i = 0; i < 5; i++) {
      const a = g.time * 2 + i * 1.3;
      rect(x + b.w / 2 + Math.cos(a) * b.w * 0.7, y + b.h * 0.5 + Math.sin(a) * b.h * 0.6, 2, 2, hvRgba('#ff5c3d', 0.6));
    }
  }
}

function accentSafe(b) {
  return b.enraged ? '#ff5c3d' : '#e8bd63';
}

// ---------------------------------------------------------------- projectiles & props
function drawProjectiles(g) {
  for (const pr of g.projectiles) {
    if (pr.dead) continue;
    hvGlow(pr.x, pr.y, pr.r * 4, pr.color, 0.35);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(pr.x - pr.vx * 0.008, pr.y - pr.vy * 0.008, pr.r * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pr.color;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pr.x - pr.r * 0.25, pr.y - pr.r * 0.25, Math.max(1, pr.r * 0.4), 0, Math.PI * 2);
    ctx.fill();
    if (pr.kind === 'wave') {
      rect(pr.x - 2, pr.y + pr.r, 4, 12, hvRgba(pr.color, 0.8));
      rect(pr.x - 1, pr.y + pr.r, 2, 12, '#ffffff');
    }
  }
}

function drawChest(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  hvShadowBlob(x, y + 20, 13, 3, 0.35);
  if (c.opened) {
    rect(x - 11, y + 10, 22, 10, '#3a2515');
    rect(x - 11, y + 10, 22, 2, '#5d3d22');
    rect(x - 9, y + 12, 18, 6, '#160e08');
    rect(x - 12, y, 24, 4, '#6b4a2a');
    rect(x - 12, y, 24, 1, '#96703f');
    rect(x - 1, y + 4, 2, 6, '#8a6b3c');
  } else {
    hvGlow(x, y + 8, 26, '#ffd76a', 0.16);
    rect(x - 11, y + 4, 22, 15, '#5b3a1f');
    rect(x - 11, y + 4, 22, 2, '#7d5228');
    rect(x - 12, y - 2, 24, 7, '#7d5228');
    rect(x - 12, y - 2, 24, 2, '#a5753c');
    rect(x - 12, y - 1, 24, 1, 'rgba(255,255,255,0.12)');
    // iron bands
    for (const bx of [x - 9, x + 6]) {
      rect(bx, y - 2, 3, 21, '#6d7482');
      rect(bx, y - 2, 3, 1, '#a8b2c2');
    }
    rect(x - 12, y + 9, 24, 2, '#c9a227');
    // lock
    rect(x - 2, y + 6, 5, 6, '#e8bd63');
    rect(x, y + 8, 1, 2, '#3a2a12');
    // sparkle
    const sp = 0.5 + Math.sin(g.time * 3) * 0.5;
    rect(x + 7, y - 6, 1, 3 + sp * 2, hvRgba('#fff2c0', 0.9));
    rect(x + 5.5, y - 4, 4, 1, hvRgba('#fff2c0', 0.9));
  }
}

function drawEmber(g, em) {
  const x = Math.round(em.x), y = Math.round(em.y);
  hvShadowBlob(x, y + 24, 12, 3, 0.35);
  // brazier
  rect(x - 8, y + 16, 16, 5, '#2b2b34');
  rect(x - 8, y + 16, 16, 1, '#4d4d5c');
  rect(x - 5, y + 21, 10, 3, '#1e1e26');
  rect(x - 10, y + 12, 20, 5, '#3a3a46');
  rect(x - 10, y + 12, 20, 1, '#6a6a7c');
  if (!em.used) {
    hvGlow(x, y + 4, 46, '#ffb35c', 0.26);
    // ember light pool on the floor
    hvGlow(x, y + 26, 40, '#ffb35c', 0.12);
    for (let i = 0; i < 3; i++) {
      const f = Math.sin(g.time * (7 + i * 2.5) + i) * 1.6;
      const w = 9 - i * 2;
      rect(x - w / 2, y + 2 + i * 4 + f, w, 10 - i * 2, ['#ff7a30', '#ffb35c', '#ffe6a8'][i]);
    }
    rect(x - 1, y - 4 + Math.sin(g.time * 11) * 1.5, 2, 6, '#fff6d8');
    for (let i = 0; i < 3; i++) {
      const a = g.time * 1.4 + i * 2.1;
      rect(x + Math.sin(a) * 8, y - 6 - ((g.time * 14 + i * 20) % 26), 1, 1, hvRgba('#ffd76a', 0.8));
    }
  } else {
    rect(x - 6, y + 8, 12, 6, '#3a332a');
    rect(x - 3, y + 10, 6, 3, '#6b3a18');
    hvGlow(x, y + 12, 12, '#ff8a3d', 0.08);
  }
}

function drawCorpse(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  // beacon
  ctx.globalAlpha = 0.10 + Math.sin(g.time * 2.4) * 0.03;
  ctx.fillStyle = '#8fe6ff';
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 20);
  ctx.lineTo(x + 10, y + 20);
  ctx.lineTo(x + 16, -40);
  ctx.lineTo(x - 4, -40);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  hvGlow(x + 6, y + 8, 30, '#a8ecff', 0.20);
  hvShadowBlob(x + 6, y + 24, 11, 3, 0.32);
  // fallen knight: helm, breastplate, planted sword
  rect(x + 1, y + 12, 11, 9, '#39415a');
  rect(x + 1, y + 12, 11, 2, '#4e5875');
  rect(x + 3, y + 8, 8, 5, '#4e5875');
  rect(x + 10, y + 9, 2, 2, 'rgba(168,236,255,0.85)');
  // sword planted in the ground
  rect(x + 14, y - 2, 2, 20, '#c9d2e2');
  rect(x + 14, y - 2, 1, 20, '#ffffff');
  rect(x + 11, y + 4, 8, 2, '#8a6b3c');
  rect(x + 14, y + 18, 2, 4, '#8a6b3c');
  // wisp
  const bob = Math.sin(g.time * 2.6) * 2;
  ctx.globalAlpha = 0.9;
  rect(x + 5, y - 2 + bob, 3, 3, '#c9f4ff');
  ctx.globalAlpha = 0.5;
  rect(x + 6, y - 6 + bob * 1.4, 2, 3, '#8fe6ff');
  ctx.globalAlpha = 1;
}

function drawGate(g, open) {
  const x = Math.round(g.level.gate.x), y = Math.round(g.level.gate.y);
  const accent = g.level.def.accent;
  // frame
  rect(x - 24, y - 4, 48, 82, '#241a12');
  rect(x - 24, y - 4, 48, 2, '#4a3423');
  // arch
  for (let i = 0; i < 8; i++) {
    const inset = i * 1.5;
    rect(x - 20 + inset, y - 4 - i, 40 - inset * 2, 1, '#4a3423');
  }
  if (open) {
    hvGlow(x, y + 36, 54, '#ffd76a', 0.3);
    rect(x - 20, y + 2, 40, 76, '#e8bd63');
    rect(x - 16, y + 6, 32, 72, '#fff0b8');
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 6; i++) {
      const a = g.time * 0.6 + i;
      rect(x + Math.sin(a) * 12, y + 8 + ((g.time * 22 + i * 14) % 64), 2, 2, '#ffffff');
    }
    ctx.globalAlpha = 1;
    // rays
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(x, y + 40);
    ctx.lineTo(x + 70, y - 30);
    ctx.lineTo(x + 90, y - 20);
    ctx.lineTo(x + 6, y + 60);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    rect(x - 20, y + 2, 40, 76, '#12141c');
    rect(x - 16, y + 6, 32, 72, '#1b1e28');
    // rune lock
    rect(x - 6, y + 30, 12, 12, '#20242f');
    rect(x - 6, y + 30, 12, 1, hvRgba(accent, 0.35));
    rect(x - 2, y + 33, 4, 4, hvRgba(accent, 0.3));
    // bars
    for (let i = 0; i < 4; i++) rect(x - 14 + i * 8, y + 6, 2, 72, '#0d0f16');
  }
  // gateposts with braziers
  for (const s of [-1, 1]) {
    const gx = x + s * 28;
    rect(gx - 3, y - 18, 6, 100, '#3a2d20');
    rect(gx - 3, y - 18, 6, 2, '#6b543a');
    if (open) {
      hvGlow(gx, y - 22, 14, accent, 0.3);
      rect(gx - 2, y - 26 + Math.sin(g.time * 9 + s) * 1.2, 4, 6, accent);
    }
  }
}
