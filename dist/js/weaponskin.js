/* Hollow Vigil: the weapon in the knight's hand.
   Each base draws its own shape, so an axe looks like an axe and a hammer
   like a hammer. The knight art is unchanged and still comes from
   hvKnightLocal in art2.js; this file replaces drawPlayer so it can draw
   the equipped item instead of one generic blade. */
(function () {
  'use strict';
  if (typeof drawPlayer !== 'function' || typeof ctx === 'undefined') return;

  /* Held weapon art. Drawn from the hand at (0,0) toward +x, inside the
     already translated and flipped player context. */
  function hvWeaponVisual(base, o) {
    o = o || {};
    const L = Math.max(7, (o.reach || 18) * (o.idle ? 0.72 : 1));
    const heavy = !!o.heavy;
    const gem = o.gem || '#e8bd63';
    const metal = o.hurt ? '#ffffff' : '#c9d2e2';
    const lit = o.hurt ? '#ffffff' : '#f2f6ff';
    const shade = o.hurt ? '#ffffff' : '#8a94a8';
    const wood = '#7a5a33';
    const woodLit = '#a0764a';
    const gold = '#b08a4a';

    // every weapon gets a wrapped grip so the hand reads as a hand
    rect(-2, -1, 2, 2, '#4b3a22');
    rect(0, -1, 4, 2, wood);
    rect(0, -1, 4, 1, woodLit);
    if (!o.idle) rect(1, -3, 2, 2, gem);

    const twoHand = base === 'greatsword' || base === 'greataxe' || base === 'halberd';
    const guard = () => {
      rect(4, -2, 2, 4, gold);
      rect(4, -3, 1, 6, '#d8b26a');
      if (twoHand) { rect(4, -4, 1, 8, gold); }
    };

    switch (base) {
      case 'chipped': {
        rect(5, -1, 2, 2, shade);
        rect(6, -1, Math.round(L * 0.55), 2, metal);
        rect(6, -1, Math.round(L * 0.55), 1, lit);
        rect(6 + Math.round(L * 0.4), -1, 2, 2, shade);
        rect(6 + Math.round(L * 0.55), 0, 2, 1, lit);
        break;
      }
      case 'longsword': {
        guard();
        rect(6, -1, Math.round(L), 2, metal);
        rect(6, -1, Math.round(L), 1, lit);
        rect(6 + Math.round(L), 0, 2, 1, lit);
        rect(6 + Math.round(L * 0.5), 0, 1, 1, shade);
        break;
      }
      case 'godsbane': {
        // the god-killer: a long blade that never really cools
        guard();
        const gl = Math.round(L * 1.18);
        rect(6, -2, gl, 3, '#ffb14a');
        rect(6, -1, gl, 1, '#fff3d2');
        rect(6, 1, gl, 1, '#ff7a1a');
        rect(6 + gl, -1, 3, 2, '#ffd9a0');
        rect(10, -4, 3, 8, gold);
        rect(9, -6, 5, 2, '#d8b26a');
        rect(1, -4, 2, 3, '#ff8a2b');
        rect(6, -4, Math.round(gl * 0.75), 1, '#ff6a10');
        break;
      }
      case 'katana': {
        rect(4, -1, 2, 2, '#2b2f38');
        rect(6, -1, Math.round(L * 0.38), 2, metal);
        rect(6, -1, Math.round(L * 0.38), 1, lit);
        rect(6 + Math.round(L * 0.38), -2, Math.round(L * 0.32), 2, metal);
        rect(6 + Math.round(L * 0.38), -2, Math.round(L * 0.32), 1, lit);
        rect(6 + Math.round(L * 0.7), -3, Math.round(L * 0.3), 2, metal);
        rect(6 + Math.round(L * 0.7), -3, Math.round(L * 0.3), 1, lit);
        rect(1, -1, 2, 2, gem);
        break;
      }
      case 'claw': {
        // a rancor's claw: three heavy points on a thick wrist
        rect(0, -3, 6, 6, '#5a3a24');
        rect(4, -4, 4, 8, '#7a5232');
        const span = Math.round(L * 0.9);
        for (let i = 0; i < 3; i++) {
          const dy = (i - 1) * 4;
          rect(8, dy - 1, span, 2, metal);
          rect(8, dy - 1, span, 1, lit);
          rect(8 + span, dy - 2, 3, 4, metal);
          rect(8 + span + 2, dy - 1, 2, 2, '#ffffff');
        }
        rect(6, -5, 2, 10, '#3a2a1e');
        rect(1, -2, 2, 2, gem);
        break;
      }
      case 'sai': {
        // two short prongs beside a needle: quick, close, mean
        rect(4, -2, 2, 4, gold);
        rect(6, -1, 2, 2, metal);
        rect(9, -2, 2, 2, metal);
        rect(9, 1, 2, 2, metal);
        rect(8, -1, Math.round(L * 0.6), 1, lit);
        rect(8 + Math.round(L * 0.6), -1, 2, 2, metal);
        rect(1, -2, 2, 2, gem);
        break;
      }
      case 'bo': {
        // a long staff: it reaches both ways past the hands
        const span = Math.round(L * 1.25);
        rect(-span * 0.45, -1, span * 1.5, 2, wood);
        rect(-span * 0.45, -1, span * 1.5, 1, woodLit);
        rect(-span * 0.45, -2, 3, 4, o.accent || gem);
        rect(span * 1.05 - 3, -2, 3, 4, o.accent || gem);
        rect(-2, -2, 4, 4, '#3a2a18');
        break;
      }
      case 'nunchaku': {
        // two sticks, a chain, and a swing that never quite stops
        rect(-2, -1, 2, 2, '#3a2a18');
        rect(0, -1, 7, 2, wood);
        rect(0, -1, 7, 1, woodLit);
        const ch = Math.round(L * 0.35);
        for (let i = 0; i < ch; i += 2) rect(7 + i, -1, 1, 1, metal);
        rect(7 + ch, -3, 7, 2, wood);
        rect(7 + ch, -3, 7, 1, woodLit);
        rect(7 + ch, -2, 2, 2, o.accent || gem);
        break;
      }
      case 'greatsword': {
        guard();
        rect(6, -2, Math.round(L * 1.06), heavy ? 4 : 3, metal);
        rect(6, -2, Math.round(L * 1.06), 1, lit);
        rect(6, 1, Math.round(L * 1.06), 1, shade);
        rect(6 + Math.round(L * 1.06), -1, 3, 3, metal);
        rect(6 + Math.round(L * 1.06), -1, 3, 1, lit);
        rect(10, -3, 2, 6, gold);
        break;
      }
      case 'rapier': {
        rect(4, -3, 2, 6, gold);
        rect(3, -2, 1, 4, '#d8b26a');
        rect(5, 0, Math.round(L * 1.12), 1, lit);
        rect(5 + Math.round(L * 0.9), -1, 2, 2, metal);
        rect(1, -3, 1, 2, gem);
        break;
      }
      case 'cleaver': {
        rect(4, -1, 2, 2, '#5f4826');
        rect(5, -4, 2, 6, metal);
        rect(7, -4, Math.round(L * 0.72), 7, metal);
        rect(7, -4, Math.round(L * 0.72), 1, lit);
        rect(7, 2, Math.round(L * 0.72), 1, shade);
        rect(7 + Math.round(L * 0.72), -4, 2, 7, lit);
        rect(9, -2, 2, 2, shade);
        rect(1, -3, 2, 2, gem);
        break;
      }
      case 'axe': {
        rect(0, -1, Math.round(L), 2, wood);
        rect(0, -1, Math.round(L), 1, woodLit);
        const ax = Math.round(L * 0.74);
        rect(ax - 1, -6, 3, 6, shade);
        rect(ax, -7, Math.round(L * 0.3) + 2, 8, metal);
        rect(ax, -7, Math.round(L * 0.3) + 2, 2, lit);
        rect(ax - 1, -5, 2, 4, shade);
        rect(ax + Math.round(L * 0.3), -6, 2, 6, lit);
        rect(1, -3, 2, 2, gem);
        break;
      }
      case 'greataxe': {
        rect(0, -2, Math.round(L), 3, wood);
        rect(0, -2, Math.round(L), 1, woodLit);
        const gx = Math.round(L * 0.7);
        rect(gx - 2, -9, 4, 18, shade);
        rect(gx, -10, 5, 20, metal);
        rect(gx, -10, 5, 2, lit);
        rect(gx, 8, 5, 2, lit);
        rect(gx + 5, -8, 2, 16, lit);
        rect(gx - 2, -9, 4, 2, gold);
        rect(gx - 2, 7, 4, 2, gold);
        break;
      }
      case 'hammer': {
        rect(0, -1, Math.round(L), 2, wood);
        rect(0, -1, Math.round(L), 1, woodLit);
        const hx = Math.round(L * 0.82);
        rect(hx, -6, 8, 12, shade);
        rect(hx, -6, 8, 2, lit);
        rect(hx, 4, 8, 2, '#6a7385');
        rect(hx + 2, -2, 4, 4, gold);
        for (let i = 0; i < 3; i++) rect(hx + 1 + i * 3, 1, 1, 3, '#5f6879');
        break;
      }
      case 'mace': {
        rect(0, -1, Math.round(L * 0.78), 2, wood);
        rect(0, -1, Math.round(L * 0.78), 1, woodLit);
        const mx = Math.round(L * 0.8);
        rect(mx, -4, 6, 8, shade);
        rect(mx, -4, 6, 1, lit);
        rect(mx + 1, -6, 1, 2, lit);
        rect(mx + 4, -6, 1, 2, lit);
        rect(mx + 6, -2, 2, 1, lit);
        rect(mx + 6, 2, 2, 1, lit);
        rect(mx + 2, 4, 1, 2, lit);
        rect(mx, 1, 6, 1, '#6a7385');
        break;
      }
      case 'flail': {
        rect(0, -1, Math.round(L * 0.4), 2, wood);
        rect(0, -1, Math.round(L * 0.4), 1, woodLit);
        let cx = Math.round(L * 0.42), cy = 0;
        for (let i = 0; i < 4; i++) {
          cx += 2;
          cy += i % 2 ? -2 : 1;
          rect(cx, cy, 2, 2, '#8a94a8');
        }
        const bx = cx + 2, by = cy - 2;
        rect(bx, by, 6, 6, shade);
        rect(bx, by, 6, 1, lit);
        rect(bx + 1, by - 2, 1, 2, lit);
        rect(bx + 3, by - 2, 1, 2, lit);
        rect(bx + 6, by + 1, 2, 1, lit);
        rect(bx + 2, by + 6, 1, 1, lit);
        break;
      }
      case 'halberd': {
        rect(0, -1, Math.round(L * 1.05), 2, wood);
        rect(0, -1, Math.round(L * 1.05), 1, woodLit);
        const px2 = Math.round(L * 0.6);
        rect(px2, -6, 6, 6, metal);
        rect(px2, -6, 6, 1, lit);
        rect(px2 + 6, -5, 2, 5, lit);
        rect(px2 - 2, -3, 2, 3, shade);
        rect(Math.round(L * 0.98), -6, 2, 6, lit);
        rect(Math.round(L * 0.98), -8, 1, 2, lit);
        rect(1, -3, 2, 2, gem);
        break;
      }
      case 'scythe': {
        rect(0, -1, Math.round(L * 0.95), 2, wood);
        rect(0, -1, Math.round(L * 0.95), 1, woodLit);
        const sx = Math.round(L * 0.5);
        rect(sx, -3, Math.round(L * 0.5), 2, metal);
        rect(sx, -3, Math.round(L * 0.5), 1, lit);
        rect(sx + 2, -5, Math.round(L * 0.3), 2, metal);
        rect(sx + 2, -5, Math.round(L * 0.3), 1, lit);
        rect(sx + Math.round(L * 0.3), -7, Math.round(L * 0.18), 2, lit);
        rect(Math.round(L * 0.95), -4, 2, 2, '#6a7385');
        rect(1, -3, 2, 2, gem);
        break;
      }
      case 'spear': {
        rect(0, 0, Math.round(L), 1, wood);
        rect(0, 0, Math.round(L), 1, woodLit);
        rect(Math.round(L * 0.5), -1, 2, 3, '#6a7385');
        rect(Math.round(L), -1, 3, 3, metal);
        rect(Math.round(L), -1, 3, 1, lit);
        rect(Math.round(L) + 3, 0, 2, 1, lit);
        break;
      }
      case 'daggers': {
        rect(5, -1, Math.round(L * 0.5), 2, metal);
        rect(5, -1, Math.round(L * 0.5), 1, lit);
        rect(5 + Math.round(L * 0.5), 0, 2, 1, lit);
        rect(4, -2, 2, 4, gold);
        ctx.save();
        ctx.translate(1, 4);
        ctx.rotate(0.28);
        rect(4, -1, Math.round(L * 0.44), 2, shade);
        rect(4, -1, Math.round(L * 0.44), 1, lit);
        rect(3, -2, 2, 4, gold);
        ctx.restore();
        break;
      }
      case 'ma5': {
        // UNSC MA5: bullpup body, carry handle, long barrel and a magazine
        const body = '#41524c', bodyLit = '#6b827a', dark = '#232c28';
        const steel = '#93a49e';
        rect(-8, -2, 1, 3, '#1a211e');          // butt plate
        rect(-7, -2, 5, 3, body);               // stock
        rect(-7, -2, 5, 1, bodyLit);
        rect(-3, -3, 10, 4, body);              // receiver
        rect(-3, -3, 10, 1, bodyLit);
        rect(-3, 0, 10, 1, dark);
        rect(-2, -5, 7, 2, dark);               // carry handle
        rect(-1, -4, 5, 1, bodyLit);
        rect(6, -2, 8, 2, steel);               // barrel
        rect(6, -2, 8, 1, '#d5e2dc');
        rect(14, -2, 2, 2, dark);               // muzzle
        rect(3, 1, 4, 5, dark);                 // magazine
        rect(3, 1, 4, 1, bodyLit);
        rect(8, 1, 3, 3, dark);                 // foregrip
        rect(0, -2, 2, 1, '#8fe8ff');           // ammo counter
        rect(10, -3, 1, 1, '#8fe8ff');          // sight dot
        break;
      }
      case 'revolver': {
        rect(-2, 0, 4, 3, '#5a3a20');
        rect(2, -3, 4, 6, '#8a94a8');
        rect(2, -3, 4, 1, '#b9c3d4');
        rect(4, -1, 4, 4, '#6a7385');
        rect(5, 0, 2, 2, '#c8d2e2');
        rect(6, -2, Math.round(L * 0.55), 2, '#b9c3d4');
        rect(6, -2, Math.round(L * 0.55), 1, lit);
        break;
      }
      case 'shotgun': {
        rect(-3, 0, 5, 3, '#5f4826');
        rect(2, -2, 7, 5, '#8a94a8');
        rect(2, -2, 7, 1, '#b9c3d4');
        rect(9, -2, Math.round(L * 0.7), 2, '#b9c3d4');
        rect(9, -2, Math.round(L * 0.7), 1, lit);
        rect(12, 0, 5, 3, wood);
        rect(12, 0, 5, 1, woodLit);
        rect(3, -3, 3, 1, gem);
        break;
      }
      case 'sawedoff': {
        rect(-2, 0, 4, 3, '#5f4826');
        rect(2, -3, 6, 6, '#8a94a8');
        rect(2, -3, 6, 1, '#b9c3d4');
        rect(8, -3, Math.round(L * 0.45), 3, '#b9c3d4');
        rect(8, 0, Math.round(L * 0.45), 3, '#a3adbe');
        rect(8, -3, Math.round(L * 0.45), 1, lit);
        rect(3, -4, 2, 1, gem);
        break;
      }
      case 'frostmourne': {
        guard();
        const c = o.accent || '#8fe8ff';
        rect(6, -2, Math.round(L * 1.08), 3, '#3a4c66');
        rect(6, -2, Math.round(L * 1.08), 1, c);
        rect(6, 1, Math.round(L * 1.08), 1, '#1c2a40');
        rect(6 + Math.round(L * 1.08), -1, 4, 3, '#d8f4ff');
        for (let i = 0; i < 4; i++) rect(10 + i * 4, -5 + (i % 2), 2, 3, c);
        rect(9, -6, 4, 2, '#d8f4ff');
        break;
      }
      case 'yamato': {
        rect(3, -2, 3, 4, '#2a3040');
        rect(6, -1, Math.round(L * 1.25), 1, '#e8f0ff');
        rect(6, 0, Math.round(L * 1.25), 1, o.accent || '#a8b8ff');
        rect(6 + Math.round(L * 1.25), -1, 2, 2, '#ffffff');
        rect(6, -3, 2, 2, o.accent || '#a8b8ff');
        break;
      }
      case 'excalibur': {
        guard();
        const c = o.accent || '#ffe28a';
        rect(6, -2, Math.round(L * 1.15), 3, '#f4f0d8');
        rect(6, -2, Math.round(L * 1.15), 1, '#ffffff');
        rect(6, 1, Math.round(L * 1.15), 1, c);
        rect(6 + Math.round(L * 1.15), -1, 4, 3, '#ffffff');
        rect(8, -6, 3, 4, c);
        rect(15, -5, 2, 3, c);
        break;
      }
      case 'dragonslayer': {
        rect(0, -2, Math.round(L * 0.7), 4, '#2a2a2c');
        rect(5, -7, Math.round(L * 1.15), 14, '#6a6a70');
        rect(5, -7, Math.round(L * 1.15), 2, '#b8b8c0');
        rect(5, 5, Math.round(L * 1.15), 2, '#3a3a40');
        rect(4, -8, 4, 16, '#8a5a2a');
        rect(5 + Math.round(L * 1.15), -5, 3, 10, '#d8d8e0');
        break;
      }
      case 'chaoseater': {
        rect(2, -2, Math.round(L * 0.55), 4, '#3a1a18');
        rect(4, -7, Math.round(L * 0.85), 14, '#7a2a20');
        rect(4, -7, Math.round(L * 0.85), 2, o.accent || '#ff6a6a');
        rect(4, -1, Math.round(L * 0.85), 2, '#2a0a08');
        for (let i = 0; i < 5; i++) rect(6 + i * 5, -9 + (i % 2) * 2, 2, 3, '#d85a3a');
        break;
      }
      case 'soulcalibur': {
        guard();
        const c = o.accent || '#d8f4ff';
        rect(6, -1, Math.round(L * 1.2), 2, '#f8ffff');
        rect(6, 0, Math.round(L * 1.2), 1, c);
        rect(6, -4, Math.round(L * 0.7), 1, c);
        rect(6 + Math.round(L * 1.2), -1, 3, 2, '#ffffff');
        rect(1, -3, 2, 2, c);
        break;
      }
      case 'thunderfury': {
        rect(3, -2, Math.round(L * 0.6), 3, '#3a3020');
        const c = o.accent || '#9fd8ff';
        rect(5, -2, Math.round(L * 0.95), 3, '#8a94a8');
        rect(5, -2, Math.round(L * 0.95), 1, c);
        for (let i = 0; i < 5; i++) rect(7 + i * 4, -4 + (i % 2) * 3, 2, 3, '#d8f4ff');
        rect(5 + Math.round(L * 0.95), -2, 3, 4, '#e8f8ff');
        break;
      }
      case 'masamune': {
        rect(3, -2, 4, 4, '#2a3028');
        rect(7, -1, Math.round(L * 1.5), 1, '#f0fff4');
        rect(7, 0, Math.round(L * 1.5), 1, o.accent || '#c8e8d8');
        rect(7 + Math.round(L * 1.5), -1, 3, 2, '#ffffff');
        rect(4, -3, 3, 2, '#8a6a3a');
        break;
      }
      case 'soulreaver': {
        const c = o.accent || '#b8a0ff';
        rect(2, -2, Math.round(L * 0.5), 4, '#2a2038');
        rect(4, -2, Math.round(L * 1.0), 2, c);
        rect(4, 0, Math.round(L * 1.0), 1, '#6a4a9a');
        rect(4 + Math.round(L * 1.0), -2, 3, 3, '#e8d8ff');
        rect(5, -5, Math.round(L * 0.5), 1, '#8a6ac8');
        break;
      }
      case 'monado': {
        rect(2, -2, 5, 4, '#3a3a44');
        const c = o.accent || '#8fd8ff';
        rect(7, -1, Math.round(L * 1.2), 2, c);
        rect(7, -1, Math.round(L * 1.2), 1, '#ffffff');
        rect(6, -4, 2, 8, '#e8f8ff');
        rect(7 + Math.round(L * 1.2), -2, 2, 4, c);
        break;
      }
      case 'alucard': {
        rect(3, -2, 3, 4, '#2a1820');
        rect(6, -1, Math.round(L * 1.05), 2, '#e8e0e8');
        rect(6, 0, Math.round(L * 1.05), 1, o.accent || '#ff8a9a');
        rect(5, -4, 2, 6, '#8a2a3a');
        rect(6 + Math.round(L * 1.05), -1, 2, 2, '#ffffff');
        break;
      }
      case 'grass': {
        const c = o.accent || '#8fe8a0';
        rect(3, -1, Math.round(L * 0.55), 2, '#3a5a2a');
        rect(5, -2, Math.round(L * 0.9), 2, c);
        rect(5, -2, Math.round(L * 0.9), 1, '#c8ffb0');
        rect(5 + Math.round(L * 0.9), -3, 3, 2, c);
        for (let i = 0; i < 4; i++) rect(7 + i * 4, 1, 2, 2 + (i % 2), '#5a9a3a');
        break;
      }
      case 'sandslicer': {
        const c = o.accent || '#e8c890';
        rect(2, -1, 4, 2, '#5a3a1a');
        rect(5, -1, Math.round(L * 1.1), 2, c);
        rect(5, -1, Math.round(L * 1.1), 1, '#fff0c8');
        rect(7, -4, Math.round(L * 0.55), 2, c);
        rect(5 + Math.round(L * 1.1), -2, 3, 2, '#fff0c8');
        break;
      }
      case 'anduril': {
        guard();
        const c = o.accent || '#ffb35c';
        rect(6, -2, Math.round(L * 1.1), 3, '#d8c8a8');
        rect(6, -2, Math.round(L * 1.1), 1, '#fff4d8');
        rect(6, 1, Math.round(L * 1.1), 1, c);
        rect(7, -6, Math.round(L * 0.5), 2, '#ff8a2b');
        rect(6 + Math.round(L * 1.1), -1, 3, 3, c);
        break;
      }
      case 'prismere': {
        const c = o.accent || '#d8a0ff';
        rect(2, -1, 5, 2, '#3a2a4a');
        for (let i = 0; i < 4; i++) {
          const x = 5 + i * 4;
          rect(x, -3 + (i % 2), 3, 4, i % 2 ? '#b07aff' : c);
          rect(x, -3 + (i % 2), 3, 1, '#ffffff');
        }
        rect(5 + Math.round(L * 0.9), -2, 3, 3, '#f0e0ff');
        break;
      }
      case 'chronicle': {
        const c = o.accent || '#c8b08a';
        rect(1, -4, 5, 8, '#5a4028');
        rect(1, -4, 5, 1, '#e8d0a0');
        rect(4, -1, Math.round(L * 1.0), 2, c);
        rect(4, -1, Math.round(L * 1.0), 1, '#f0e0c0');
        ctx.save();
        ctx.translate(6, 0);
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.arc(4, 0, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'sting': {
        const c = o.accent || '#8fd8ff';
        rect(4, -2, 3, 4, '#2a4a3a');
        rect(7, -1, Math.round(L * 0.95), 2, '#e8f8ff');
        rect(7, -1, Math.round(L * 0.95), 1, c);
        rect(6, -4, 2, 6, '#c8a84a');
        rect(7 + Math.round(L * 0.95), -1, 2, 2, '#ffffff');
        break;
      }
      case 'fool': {
        rect(2, -1, 4, 3, '#8a4a2a');
        rect(5, -2, Math.round(L * 0.9), 4, '#c8a06a');
        rect(5, -2, Math.round(L * 0.9), 1, '#f0d8a0');
        rect(5 + Math.round(L * 0.9), -3, 4, 3, '#e8c86a');
        rect(2, -4, 2, 2, '#e8c86a');
        rect(1, -5, 3, 1, '#c84a4a');
        ctx.save();
        ctx.translate(2, 5);
        ctx.rotate(-0.5);
        rect(0, 0, 4, 2, '#e8c86a');
        ctx.restore();
        break;
      }
      case 'shovel': {
        rect(0, -1, Math.round(L * 1.15), 2, '#8a5a2a');
        rect(0, -1, Math.round(L * 1.15), 1, '#b07a4a');
        rect(0, -3, 4, 6, '#5a3a1a');
        const sx = Math.round(L * 0.92);
        rect(sx, -5, 10, 10, '#8a94a8');
        rect(sx, -5, 10, 2, '#c8d2e2');
        rect(sx + 1, 4, 8, 2, '#5f6879');
        rect(sx + 3, -7, 4, 2, '#c8d2e2');
        break;
      }
      default: {
        guard();
        rect(6, -1, Math.round(L), 2, metal);
        rect(6, -1, Math.round(L), 1, lit);
        break;
      }
    }
  }


  function drawKnight(g, p) {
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
      // the weapon in hand decides the shape on screen
      const held = (g.run && g.run.equipped) ? g.run.equipped.weapon : null;
      const wbase = (held && held.base) || 'chipped';
      const gem = held ? itemColor(held) : '#e8bd63';
      const smith = (held && window.__smith && window.__smith.data) ? window.__smith.data(held.base) : null;
      const wcol = smith ? smith.color : accent;
      const shot = p.state === 'attack' && p.attackType === 'shot';
      const shovel = wbase === 'shovel';
      void look;
      if (p.state === 'attack') {
        const prog = clamp(p.t / p.dur, 0, 1);
        const swing = shovel ? lerp(-2.2, 1.05, prog) : lerp(-1.5, 1.35, prog);
        const reach = 18 * g.stats.reach;
        // arc sweep (a gun does not swing)
        if (!shot) {
          // every tip draws its own trail: a katana cuts, a staff sweeps wide,
          // a nunchaku spins a full circle, a sai stabs short and fast
          const myth = wbase === 'godsbane';
          const wide = shovel ? 0.75 : wbase === 'bo' ? 1.7 : wbase === 'nunchaku' ? Math.PI * 1.35 : wbase === 'sai' ? 0.45 : wbase === 'claw' ? 1.15 : myth ? 1.25 : 0.9;
          const far = shovel ? reach - 2 : wbase === 'bo' ? reach + 14 : wbase === 'sai' ? reach - 3 : wbase === 'claw' ? reach + 8 : myth ? reach + 12 : reach + 5;
          ctx.save();
          ctx.translate(10, 12);
          ctx.globalAlpha = myth ? 0.30 : 0.20;
          ctx.fillStyle = myth ? '#ff8a2b' : (wcol !== accent ? wcol : (p.attackType === 'heavy' ? '#ffe6b0' : accent));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, far, swing - wide, swing);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, far - 2, swing - wide * 0.45, swing);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.restore();
        }
        ctx.save();
        ctx.translate(10, 12);
        ctx.rotate(shot ? -0.12 + prog * 0.3 : swing);
        hvWeaponVisual(wbase, {
          reach: reach,
          heavy: p.attackType === 'heavy' || shovel,
          gem: gem,
          accent: wcol
        });
        ctx.restore();
        if (p.attackType === 'heavy' || shovel) {
          ctx.globalAlpha = 0.7;
          rect(10 + reach * 0.8, shovel ? 16 : 10, 3, 1, shovel ? '#c8a06a' : '#fff6d8');
          rect(10 + reach * 0.6, shovel ? 18 : 12, 2, 1, shovel ? '#8a6a44' : '#fff6d8');
          ctx.globalAlpha = 1;
        }
      } else if (p.state === 'ability') {
        const prog = clamp(p.t / (p.dur || 0.48), 0, 1);
        const swing = shovel ? lerp(-2.4, 1.1, prog) : lerp(-2.0, 1.2, prog);
        const reach = 18 * g.stats.reach;
        if (!shovel) {
          ctx.save();
          ctx.translate(10, 12);
          ctx.globalAlpha = 0.34;
          ctx.fillStyle = wcol;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, reach + 14, swing - 1.4, swing);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.restore();
        }
        ctx.save();
        ctx.translate(10, 12);
        ctx.rotate(swing);
        hvWeaponVisual(wbase, { reach: reach, heavy: true, gem: gem, accent: wcol });
        ctx.restore();
        if (shovel) {
          ctx.globalAlpha = 0.7;
          for (let k = 0; k < 4; k++) rect(14 + k * 4, 22 + (k % 2) * 2, 2, 2, '#c8a06a');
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
        // resting weapon: a rifle lies level, a blade stays tip up
        const gun = wbase === 'shotgun' || wbase === 'sawedoff' || wbase === 'revolver' || wbase === 'ma5';
        ctx.save();
        ctx.translate(wbase === 'ma5' ? 9 : 11, 12);
        ctx.rotate(wbase === 'ma5' ? -0.35 : gun ? -0.9 : -1.35);
        hvWeaponVisual(wbase, { reach: 15, idle: true, gem: gem, accent: wcol });
        ctx.restore();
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

  drawPlayer = drawKnight;
  window.hvWeaponVisual = hvWeaponVisual;
  window.__weaponSkin = { draw: hvWeaponVisual };
})();
