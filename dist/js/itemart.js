/* Hollow Vigil: pictures for items, and duplicate stacking.
   Every item draws a small picture, in the pack and in the shop.
   Items with the same kind, base and numbers share one row with a count. */
(function () {
  'use strict';
  if (typeof rect !== 'function') return;

  // items from a one-time event: they never merge and the shop will not buy them
  const KEEPSAKE = ['laserblade', 'trident', 'revolver', 'sawedoff', 'shotgun', 'gameboy', 'monster', 'krakenmaw', 'ma5', 'godsbane', 'diplomaticfish', 't45', 'sai', 'bo', 'nunchaku', 'claw', 'keepsake', 'dragonball', 'monsterreborn', 'uzi', 'whitepowder'];

  function keepsake(it) {
    return !!(it && (it.beatrix || it.clover || it.mimic || it.giant || it.turtle || it.rancor || KEEPSAKE.indexOf(it.base) >= 0));
  }

  // ---------------------------------------------------------------- pictures
  // one 16 x 16 box; the caller moves and scales it
  function drawIcon(it, col) {
    const steel = '#c9d6e4', hi = '#eef4fb', dull = '#8f9db0';
    const dark = '#2c303b', wood = '#6b4a2f', gold = '#d8b45f';

    if (it.kind === 'weapon') {
      switch (it.base) {
        case 'katana':
          rect(8, 1, 3, 8, steel); rect(8, 1, 1, 8, hi); rect(10, 2, 1, 6, dull);
          rect(10, 0, 1, 2, hi); rect(5, 9, 6, 1, gold); rect(7, 10, 2, 5, dark); return;
        case 'claw':
          // a heavy claw: a thick wrist and three long points
          rect(2, 10, 7, 5, '#5a3a24'); rect(3, 9, 5, 2, '#7a5232');
          rect(8, 6, 6, 2, steel); rect(8, 6, 6, 1, hi);
          rect(8, 10, 7, 2, steel); rect(8, 10, 7, 1, hi);
          rect(8, 14, 5, 2, steel); rect(8, 14, 5, 1, hi);
          rect(13, 5, 2, 3, hi); rect(14, 9, 2, 3, hi); rect(12, 13, 2, 3, hi);
          rect(2, 14, 6, 2, dark); return;
        case 'sai':
          // a short needle with two prongs by the guard
          rect(8, 3, 2, 9, steel); rect(8, 3, 1, 9, hi); rect(9, 3, 1, 9, dull);
          rect(6, 9, 2, 2, steel); rect(10, 9, 2, 2, steel);
          rect(5, 8, 6, 1, gold); rect(7, 11, 2, 4, dark); return;
        case 'bo':
          // a staff that reaches past both hands
          rect(1, 3, 2, 12, wood); rect(11, 1, 2, 12, wood);
          rect(2, 7, 12, 2, wood); rect(2, 7, 12, 1, '#8a6134');
          rect(1, 2, 2, 2, gold); rect(11, 11, 2, 2, gold); return;
        case 'nunchaku':
          // two sticks and the chain between them
          rect(2, 2, 2, 7, wood); rect(2, 2, 1, 7, '#8a6134');
          rect(12, 8, 2, 7, wood); rect(12, 8, 1, 7, '#8a6134');
          rect(4, 8, 3, 1, dull); rect(7, 9, 2, 1, dull); rect(9, 10, 3, 1, dull);
          rect(3, 9, 2, 1, gold); rect(11, 7, 2, 1, gold); return;
        case 'rapier':
          rect(8, 1, 2, 9, steel); rect(8, 1, 1, 9, hi); rect(9, 1, 1, 9, dull);
          rect(5, 10, 6, 1, gold); rect(5, 11, 2, 2, gold); rect(7, 11, 2, 3, wood); return;
        case 'greatsword':
          rect(7, 0, 3, 10, steel); rect(7, 0, 1, 10, hi);
          rect(4, 10, 8, 2, gold); rect(7, 12, 2, 3, wood); rect(6, 15, 4, 1, gold); return;
        case 'chipped':
          rect(8, 3, 2, 6, steel); rect(8, 3, 2, 1, hi);
          rect(5, 9, 6, 1, dull); rect(7, 10, 2, 4, wood); return;
        case 'cleaver':
          rect(6, 2, 5, 7, steel); rect(6, 2, 5, 1, hi); rect(9, 2, 2, 7, dull);
          rect(5, 9, 2, 5, wood); return;
        case 'axe':
          rect(7, 2, 2, 12, wood);
          rect(3, 3, 5, 4, steel); rect(2, 3, 1, 4, hi); rect(6, 4, 1, 2, dull); return;
        case 'greataxe':
          rect(7, 1, 2, 13, wood);
          rect(2, 2, 6, 6, steel); rect(1, 2, 1, 6, hi); rect(5, 3, 2, 4, dull);
          rect(10, 3, 3, 2, dull); return;
        case 'halberd':
          rect(7, 1, 2, 14, wood);
          rect(4, 2, 5, 3, steel); rect(3, 3, 1, 3, steel); rect(9, 2, 2, 1, dull); return;
        case 'spear':
          rect(7, 3, 2, 12, wood);
          rect(6, 1, 4, 2, steel); rect(7, 0, 2, 1, hi); rect(6, 3, 4, 1, dull); return;
        case 'hammer':
          rect(7, 6, 2, 9, wood);
          rect(4, 2, 8, 3, steel); rect(3, 2, 1, 3, hi); rect(4, 5, 8, 1, dark); return;
        case 'mace':
          rect(7, 5, 2, 10, wood);
          rect(4, 1, 8, 4, steel); rect(3, 2, 1, 1, dull); rect(12, 2, 1, 1, dull);
          rect(4, 1, 2, 1, hi); return;
        case 'flail':
          rect(6, 10, 2, 5, wood);
          rect(7, 8, 1, 1, dull); rect(8, 7, 1, 1, dull); rect(9, 6, 1, 1, dull);
          rect(10, 2, 4, 4, steel); rect(11, 3, 2, 2, hi); return;
        case 'scythe':
          rect(9, 4, 2, 1, wood); rect(8, 5, 2, 4, wood); rect(6, 9, 2, 3, wood); rect(5, 12, 2, 4, wood);
          rect(2, 2, 8, 2, steel); rect(1, 3, 2, 1, steel); rect(10, 1, 2, 1, hi); return;
        case 'daggers':
          rect(4, 2, 1, 5, steel); rect(5, 7, 3, 1, gold); rect(5, 8, 1, 4, wood);
          rect(11, 2, 1, 5, steel); rect(9, 3, 1, 1, hi); rect(8, 7, 3, 1, gold); rect(10, 8, 1, 4, wood); return;
        case 'sawedoff':
          rect(1, 7, 9, 2, dark); rect(2, 7, 7, 1, dull);
          rect(10, 7, 4, 3, wood); rect(11, 10, 2, 3, wood); return;
        case 'shotgun':
          rect(1, 7, 11, 2, dark); rect(2, 7, 9, 1, dull);
          rect(12, 7, 3, 3, wood); rect(5, 9, 3, 2, '#4a3a28'); return;
        case 'revolver':
          rect(3, 7, 8, 2, dull); rect(9, 6, 3, 3, '#5a6270');
          rect(11, 9, 2, 4, wood); rect(4, 7, 1, 1, '#1b1e26'); return;
        case 'laserblade':
          rect(8, 1, 2, 9, '#8ef4ff'); rect(9, 1, 1, 9, '#ffffff');
          rect(6, 10, 5, 2, dark); rect(7, 12, 2, 3, '#4a5260'); return;
        case 'trident':
          rect(4, 1, 1, 4, gold); rect(8, 1, 1, 4, gold); rect(12, 1, 1, 4, gold);
          rect(3, 5, 11, 1, gold); rect(8, 6, 1, 9, wood); return;
        case 'ma5':
          rect(2, 7, 11, 2, '#3a4a4a'); rect(2, 7, 11, 1, '#5a6a6a');
          rect(4, 9, 3, 3, '#2a3a3a'); rect(8, 9, 2, 3, '#2a3a3a');
          rect(12, 6, 3, 2, '#2a3a3a'); rect(14, 6, 1, 1, '#8fe8ff');
          rect(5, 4, 5, 2, '#4a5a5a'); rect(9, 5, 2, 1, '#8fe8ff'); return;
        case 'uzi':
          rect(3, 6, 8, 3, '#3a3e48'); rect(3, 6, 8, 1, '#6a707c');
          rect(10, 7, 4, 1, '#9aa3b2'); rect(11, 8, 2, 1, '#6a707c');
          rect(5, 9, 3, 5, '#2a2e36'); rect(6, 10, 1, 3, '#4a505a');
          rect(12, 7, 1, 1, '#ffd76a'); return;
        case 'godsbane':
          rect(7, 0, 4, 10, '#ffe9a8'); rect(7, 0, 2, 10, '#fffbe8'); rect(10, 1, 1, 9, '#c8a03a');
          rect(4, 10, 9, 2, '#e8bd63'); rect(7, 12, 2, 3, '#2c303b'); rect(6, 15, 4, 1, '#e8bd63');
          rect(8, 3, 1, 5, '#ffffff'); return;
        case 'krakenmaw':
          rect(2, 7, 11, 3, '#13343c'); rect(2, 7, 11, 1, '#2a6a72');
          rect(3, 4, 2, 3, '#d8e8e8'); rect(6, 4, 2, 3, '#d8e8e8'); rect(9, 4, 2, 3, '#d8e8e8');
          rect(3, 10, 2, 3, '#d8e8e8'); rect(6, 10, 2, 3, '#d8e8e8'); rect(9, 10, 2, 3, '#d8e8e8');
          rect(12, 8, 3, 2, '#0a2228'); rect(5, 8, 6, 1, '#5fc8d8'); return;
        default:
          rect(7, 1, 3, 9, steel); rect(7, 1, 1, 9, hi); rect(9, 2, 1, 8, dull);
          rect(4, 10, 8, 2, gold); rect(7, 12, 2, 3, wood); rect(6, 15, 4, 1, gold); return;
      }
    }

    if (it.kind === 'armor') {
      if (it.giant) {
        const stone = '#8a8b74', light = '#a4a58c', dark = '#5a5b4a';
        if (it.base === 'gianthelm') {
          rect(4, 4, 8, 2, light); rect(3, 6, 10, 6, stone);
          rect(4, 8, 8, 2, '#1a1a14'); rect(5, 12, 6, 2, dark); return;
        }
        if (it.base === 'giantplate') {
          rect(3, 3, 10, 3, light); rect(2, 6, 12, 7, stone);
          rect(4, 7, 8, 2, light); rect(6, 10, 4, 2, dark);
          rect(2, 6, 2, 7, dark); rect(12, 6, 2, 7, dark); return;
        }
        if (it.base === 'giantfist') {
          rect(3, 5, 9, 7, stone); rect(4, 4, 7, 2, light);
          rect(3, 8, 2, 3, dark); rect(11, 8, 2, 3, dark);
          rect(5, 12, 6, 2, dark); return;
        }
        rect(4, 4, 4, 8, stone); rect(8, 4, 4, 8, stone);
        rect(4, 4, 4, 2, light); rect(5, 12, 3, 2, dark);
        rect(8, 12, 3, 2, dark); return;
      }
      if (it.base === 't45') {
        const steel = '#8a8a76', light = '#b8b8a0', dark = '#3a3a30', glow = '#c8e06a';
        // the helmet, the chest and the shoulders of a walking tank
        rect(5, 1, 6, 2, light); rect(4, 3, 8, 5, steel);
        rect(5, 4, 6, 2, '#1a1a14'); rect(5, 4, 6, 1, glow);
        rect(5, 8, 6, 1, dark);
        rect(3, 9, 10, 4, steel); rect(3, 9, 10, 1, light);
        rect(2, 9, 2, 4, dark); rect(12, 9, 2, 4, dark);
        rect(5, 11, 6, 1, dark); rect(6, 12, 4, 2, steel);
        rect(4, 13, 2, 2, dark); rect(10, 13, 2, 2, dark);
        return;
      }
      if (it.base === 'robes') {
        rect(5, 2, 6, 3, col); rect(4, 5, 8, 5, col); rect(3, 10, 10, 5, col);
        rect(7, 4, 2, 11, '#2b2f3a'); rect(3, 10, 10, 1, '#e8e2c8'); return;
      }
      if (it.base === 'cloak') {
        rect(6, 1, 4, 2, col); rect(4, 3, 8, 3, col); rect(3, 6, 10, 8, col);
        rect(7, 3, 2, 11, '#2b2f3a'); rect(3, 13, 10, 1, '#3a3f4b'); return;
      }
      if (it.base === 'plate') {
        rect(3, 3, 10, 3, col); rect(4, 6, 8, 6, col);
        rect(6, 3, 4, 1, dark); rect(6, 6, 4, 1, hi); rect(6, 8, 4, 1, hi);
        rect(4, 12, 8, 2, dark); return;
      }
      // mail
      rect(4, 3, 8, 3, col); rect(3, 6, 10, 5, col);
      rect(6, 3, 4, 1, dark); rect(4, 11, 8, 2, '#5a6270');
      for (let y = 6; y < 11; y += 2) for (let x = 4; x < 12; x += 3) rect(x, y, 1, 1, '#8d97a6');
      return;
    }

    if (it.base === 'whitepowder') {
      // a small paper bag, folded at the top. It is only a joke souvenir.
      rect(4, 3, 8, 12, '#e8e2d2'); rect(4, 3, 8, 1, '#fff8e8');
      rect(5, 5, 6, 8, '#f4eedc'); rect(4, 5, 8, 1, '#c8c0ac');
      rect(6, 1, 4, 2, '#d8d0bc'); rect(7, 2, 2, 1, '#b8b0a0');
      rect(6, 7, 4, 3, '#cfc8b8'); rect(7, 8, 2, 1, '#a8a090');
      return;
    }
    // story items: the orange orb with its stars
    if (it.base === 'dragonball') {
      rect(4, 3, 9, 1, '#ffb84a'); rect(3, 4, 11, 9, '#ff9a3d');
      rect(4, 13, 9, 1, '#ff9a3d'); rect(5, 6, 3, 3, '#ffe9a8');
      rect(7, 5, 2, 2, '#c83a1a'); rect(10, 7, 2, 2, '#c83a1a');
      rect(6, 9, 2, 2, '#c83a1a'); rect(9, 11, 2, 2, '#c83a1a');
      rect(2, 2, 1, 1, '#ffe9a8'); rect(12, 14, 1, 1, '#ffe9a8'); return;
    }
    // relics
    if (it.base === 'keepsake') {
      // an old silver locket with a cold blue light inside
      rect(7, 1, 2, 3, dull); rect(6, 2, 1, 2, dull); rect(9, 2, 1, 2, dull);
      rect(5, 5, 6, 8, '#b8c6d6'); rect(5, 5, 6, 1, hi);
      rect(6, 6, 4, 6, '#9aa8b8'); rect(7, 6, 2, 6, '#cfe4ff');
      rect(7, 8, 1, 3, '#8fd4ff'); rect(8, 9, 1, 2, '#e8f6ff');
      rect(4, 6, 1, 6, dull); rect(11, 6, 1, 6, dull);
      rect(6, 13, 4, 1, dull); rect(7, 14, 2, 1, '#8fd4ff');
      rect(3, 4, 1, 1, '#cfe4ff'); rect(12, 12, 1, 1, '#cfe4ff');
      return;
    }
    if (it.base === 'diplomaticfish') {
      rect(4, 6, 8, 5, '#7fd2e8'); rect(5, 5, 6, 1, '#a8ecff'); rect(5, 11, 6, 1, '#4f9fb4');
      rect(11, 4, 3, 3, '#7fd2e8'); rect(11, 9, 3, 3, '#7fd2e8'); rect(13, 6, 2, 5, '#0d1418');
      rect(5, 7, 1, 1, '#0d1418'); rect(6, 6, 1, 1, '#ffffff');
      rect(7, 7, 4, 1, '#d8f6ff'); rect(3, 8, 1, 2, '#ffe9a8'); rect(7, 13, 3, 1, '#a8ecff');
      rect(4, 3, 1, 1, '#c8f0ff'); rect(10, 14, 1, 1, '#c8f0ff');
      return;
    }
    if (it.base === 'divinefavor') {
      // a halo over a still flame
      rect(4, 1, 8, 1, '#ffe9a8'); rect(3, 2, 1, 2, '#ffd76a'); rect(12, 2, 1, 2, '#ffd76a');
      rect(6, 4, 4, 6, '#ffd76a'); rect(5, 6, 6, 4, '#fff3c4'); rect(7, 4, 1, 5, '#fffbe8');
      rect(7, 10, 2, 3, '#c8a03a'); rect(5, 13, 6, 1, '#e8bd63');
      rect(2, 11, 3, 1, '#fff3c4'); rect(11, 11, 3, 1, '#fff3c4');
      return;
    }
    if (it.base === 'gameboy') {
      rect(4, 2, 8, 11, '#c9c9c2'); rect(5, 4, 6, 4, '#3b6b3b');
      rect(6, 5, 4, 2, '#8fd08f'); rect(5, 12, 3, 1, '#7a7a74'); rect(8, 11, 1, 2, '#8a2a3a'); return;
    }
    if (it.base === 'monsterreborn') {
      // a violet spell card: a frame, a grave, and a hand of light coming back
      rect(3, 0, 10, 16, '#160b1e');
      rect(4, 1, 8, 14, '#6a2a8a');
      rect(5, 2, 6, 12, '#1b0f26');
      rect(5, 2, 6, 1, '#b06ad0');
      rect(6, 4, 4, 6, '#2a1436');
      rect(7, 4, 2, 6, '#e8d6ff');
      rect(6, 6, 4, 1, '#e8d6ff');
      rect(6, 9, 4, 1, '#cfc2d8');
      rect(6, 10, 1, 1, '#cfc2d8');
      rect(9, 10, 1, 1, '#cfc2d8');
      rect(7, 12, 2, 1, '#d8a34a');
      rect(6, 14, 4, 1, '#c8a03a');
      return;
    }
    if (it.base === 'monster') {
      rect(4, 5, 8, 6, col); rect(5, 4, 6, 1, col); rect(3, 6, 1, 2, col); rect(12, 6, 1, 2, col);
      rect(5, 7, 2, 2, '#101318'); rect(9, 7, 2, 2, '#101318'); rect(6, 10, 4, 1, '#101318'); return;
    }
    // a cut gem in the item's colour
    rect(6, 3, 4, 1, col); rect(5, 4, 6, 2, col); rect(4, 6, 8, 2, col);
    rect(5, 8, 6, 2, col); rect(6, 10, 4, 2, col); rect(7, 12, 2, 1, col);
    rect(6, 4, 2, 3, '#ffffff'); rect(9, 7, 1, 2, 'rgba(0,0,0,0.35)');
  }

  // draw an item's picture at x, y with a box size in pixels (default 16)
  function itemIcon(it, x, y, size) {
    if (!it || typeof ctx === 'undefined') return;
    const s = (size || 16) / 16;
    const col = typeof itemColor === 'function' ? itemColor(it) : '#c9d6e4';
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (s !== 1) ctx.scale(s, s);
    drawIcon(it, col);
    ctx.restore();
  }
  window.itemIcon = itemIcon;

  // ---------------------------------------------------------------- stacking
  function stackKey(it) {
    if (!it) return null;
    if (keepsake(it) && it.kind !== 'key') return 'u|' + it.uid;
    if (it.kind === 'key' || (typeof keyItemRule === 'function' && keyItemRule(it))) return 'k|' + it.base;
    if (it.kind === 'weapon') return 'w|' + it.base + '|' + it.rarity + '|' + it.dmg + '|' + it.spd + '|' + it.reach;
    if (it.kind === 'armor') return 'a|' + it.base + '|' + it.rarity + '|' + it.armor + '|' + it.mana;
    return 'r|' + it.base + '|' + it.rarity + '|' + it.effect + '|' + it.v;
  }

  function count(it) { return (it && it.n > 1) ? it.n : 1; }

  // put items of the same kind, base and numbers on one row with a count
  function mergeItems(run) {
    if (!run || !Array.isArray(run.inventory)) return 0;
    if (typeof normalizeKeyItems === 'function') normalizeKeyItems(run);
    const inv = run.inventory;
    const first = {};
    let merged = 0;
    for (let i = 0; i < inv.length; i++) {
      const it = inv[i];
      if (!it) { inv.splice(i, 1); i--; continue; }
      const k = stackKey(it);
      if (k && first[k]) {
        const hold = first[k];
        const rule = (typeof keyItemRule === 'function') ? keyItemRule(hold) : null;
        const cap = rule ? rule.maxStack : Infinity;
        const room = cap - count(hold);
        if (room <= 0) {
          first[k] = null;          // this stack is full; keep the next one separate
          continue;
        }
        const take = Math.min(room, count(it));
        hold.n = count(hold) + take;
        if (run.equipped) {
          for (const slot in run.equipped) if (run.equipped[slot] === it) run.equipped[slot] = hold;
        }
        if (take === count(it)) {
          inv.splice(i, 1);
          i--;
        } else {
          it.n = count(it) - take;   // never delete an overflow copy
          first[k] = null;
        }
        merged++;
      } else {
        if (!(it.n >= 1)) it.n = 1;
        if (k) first[k] = it;
      }
    }
    return merged;
  }
  window.mergeItems = mergeItems;
  window.itemCount = count;
  window.itemKeepsake = keepsake;

  // merge every frame, before anything else looks at the pack;
  // the shop and the death screen skip the play update, so render merges too
  if (typeof update === 'function') {
    const baseUpdate = update;
    update = function (dt) {
      if (GAME && GAME.run) mergeItems(GAME.run);
      baseUpdate(dt);
    };
  }
  if (typeof render === 'function') {
    const baseRender = render;
    render = function () {
      if (GAME && GAME.run) mergeItems(GAME.run);
      baseRender();
    };
  }

  window.__itemart = {
    icon: itemIcon,
    merge: g => mergeItems((g || GAME).run),
    key: stackKey,
    keepsake,
    count
  };
})();
