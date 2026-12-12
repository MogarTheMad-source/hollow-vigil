/* Hollow Vigil: the spell book.
   Adds more spells, a quick way to pick one, and the gun chip in the HUD.
   All of it sits on top of the base game, so no large file had to change. */
(function () {
  'use strict';
  if (typeof SPELLS === 'undefined' || typeof castEffect !== 'function') return;

  // ---- 1. more spells
  if (!SPELLS.some(s => s.id === 'frost')) {
    SPELLS.push(
      { id: 'frost', name: 'Frost Lance', cost: 20, dmg: 12, color: '#9fe8ff' },
      { id: 'chain', name: 'Storm Chain', cost: 34, dmg: 26, color: '#c9a6ff' },
      { id: 'siphon', name: 'Blood Siphon', cost: 28, dmg: 10, color: '#ff6b8a' }
    );
  }

  // ---- 2. what the new spells do
  const baseCastEffect = castEffect;
  castEffect = function (g, p) {
    const sp = SPELLS[p.spell];
    if (!sp || (sp.id !== 'frost' && sp.id !== 'chain' && sp.id !== 'siphon')) {
      baseCastEffect(g, p);
      return;
    }
    const st = g.stats;

    if (sp.id === 'frost') {
      // three fast shards in a tight fan
      const dmg = Math.round(sp.dmg + st.dmg * 0.6);
      for (let k = -1; k <= 1; k++) {
        proj(g, {
          x: p.x + p.w / 2 + p.face * 10, y: p.y + p.h / 2 - 2 + k * 4,
          vx: p.face * 440, vy: k * 46, r: 3,
          dmg: dmg, color: sp.color, team: 'player', life: 1.1, solid: true, src: p
        });
      }
      spark(g, p.x + p.w / 2 + p.face * 10, p.y + p.h / 2, 8, sp.color, 90, 0.3);
    } else if (sp.id === 'chain') {
      // lightning leaps to the nearest foes
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      const range = 200;
      const targets = g.enemies
        .filter(e => !e.dead && Math.abs((e.x + e.w / 2) - cx) < range)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))
        .slice(0, 3);
      if (g.boss && !g.boss.dead && Math.abs((g.boss.x + g.boss.w / 2) - cx) < range) targets.push(g.boss);
      if (!targets.length) floatText(g, cx, p.y - 10, 'NO TARGET', sp.color, 7);
      const dmg = Math.round(sp.dmg + st.dmg * 0.7);
      let fx = cx, fy = cy;
      for (const t of targets) {
        const tx = t.x + t.w / 2, ty = t.y + t.h / 2;
        for (let k = 0; k < 7; k++) {
          const u = k / 7;
          g.particles.push({
            x: lerp(fx, tx, u), y: lerp(fy, ty, u),
            vx: rand(-20, 20), vy: rand(-40, 0),
            life: 0.3, max: 0.3, color: sp.color, size: 2, grav: 0
          });
        }
        if (t === g.boss) damageBoss(g, t, dmg, cx, false, p);
        else damageEnemy(g, t, dmg, cx, false, p);
        fx = tx; fy = ty;
      }
      g.shake = Math.max(g.shake, 4);
    } else {
      // siphon: drain all that is close, and drink it
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      const box = { x: cx - 124, y: cy - 84, w: 248, h: 168 };
      const dmg = Math.round(sp.dmg + st.dmg * 0.5);
      let hits = 0;
      for (const e of g.enemies) {
        if (!e.dead && overlap(box, e)) { damageEnemy(g, e, dmg, cx, false, p); hits++; }
      }
      if (g.boss && !g.boss.dead && overlap(box, g.boss)) { damageBoss(g, g.boss, dmg, cx, false, p); hits++; }
      if (!hits) {
        floatText(g, cx, p.y - 10, 'NO TARGET', sp.color, 7);
      } else {
        const heal = Math.min(40, hits * 12);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        floatText(g, cx, p.y - 10, '+' + heal, sp.color, 8);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          g.particles.push({
            x: cx, y: cy, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
            life: 0.4, max: 0.4, color: sp.color, size: 2, grav: 0
          });
        }
      }
    }
  };

  // ---- 3. pick a spell on the fly: keys 1-6 or the mouse wheel
  const baseUpdatePlayer = updatePlayer;
  updatePlayer = function (g, dt, who) {
    const p = who || g.player, run = g.run;
    // the spell wheel belongs to Player 1's keys and wheel only
    if (p && run && !p.dead && (!who || who === g.player)) {
      // the whole book is open from the first level
      if (run.spells < SPELLS.length) run.spells = SPELLS.length;
      const n = Math.max(1, run.spells);
      let changed = false;
      for (let i = 0; i < n && i < 9; i++) {
        if (just['Digit' + (i + 1)]) { p.spell = i; changed = true; }
      }
      if (mouse.wheel) {
        p.spell = (p.spell + (mouse.wheel > 0 ? 1 : -1) + n) % n;
        changed = true;
      }
      if (p.spell >= n) p.spell = n - 1;
      if (p.spell < 0) p.spell = 0;
      if (changed) {
        const now = SPELLS[p.spell];
        if (now) floatText(g, p.x + p.w / 2, p.y - 14, now.name.toUpperCase(), now.color, 7);
      }
    }
    baseUpdatePlayer(g, dt, who);
  };

  // ---- 4. the chip in the HUD: a spell, or the gun in the weapon slot
  const baseDrawHUD = drawHUD;
  drawHUD = function (g) {
    baseDrawHUD(g);
    const p = g.player, run = g.run;
    if (!p || !run) return;
    const hudY = TOUCH_UI ? 34 : 0;
    // wide enough to cover the base chip's long spell names
    const bx = 252, by = 10 + hudY, bw = 212, bh = 26;
    const gun = (typeof window.firearmEquipped === 'function') ? window.firearmEquipped(g) : null;
    const sp = SPELLS[p.spell];
    if (!gun && !sp) return;
    const col = gun ? '#e8bd63' : sp.color;

    // cover the base chip, then draw the same chip with the live action
    rect(bx, by, bw, bh, '#080b11');
    rect(bx, by, bw, 1, hvRgba(col, 0.65));
    rect(bx, by + bh - 1, bw, 1, 'rgba(0,0,0,0.7)');
    const cx = bx + 15, cy = by + 13;
    for (let r = 0; r < 7; r++) {
      const w2 = r < 4 ? 1 + r : 7 - r;
      rect(cx - w2 / 2, cy - 4 + r, w2, 1, col);
    }
    hvGlow(cx, cy, 16, col, 0.16);

    if (gun) {
      text(gun.name.toUpperCase(), bx + 28, by + 3, 11, col);
      const shot = gun.base === 'ma5' ? '32 ROUNDS · AUTO RELOAD' :
        (gun.base === 'uzi' ? 'RAPID FIRE' : (gun.base === 'sawedoff' ? '10' : '6') + ' PELLETS');
      text((TOUCH_UI ? 'TAP ATTACK TO SHOOT' : 'J / CLICK TO SHOOT') + ' · ' + shot, bx + 28, by + 18, 7, '#8c929e');
    } else {
      text(sp.name.toUpperCase(), bx + 28, by + 3, 12, col);
      text(sp.cost + ' MP · ' + (TOUCH_UI ? 'SWAP SPELL' : '1-' + Math.min(9, Math.max(1, run.spells || 1)) + ' / D↓ SWAP · F CAST'), bx + 28, by + 18, 7, '#7b8497');
    }
  };

  window.__spells = {
    list: () => SPELLS.map(s => s.id),
    pick: i => { if (GAME.player) GAME.player.spell = i; },
    gun: () => (typeof window.firearmEquipped === 'function' ? window.firearmEquipped(GAME) : null)
  };
})();
