/* Hollow Vigil: the armaments screen.
   The pack is split into three parts: weapons, armor and relics.
   Each tab lists only its own kind, so a full bag stays easy to read. */
(function () {
  'use strict';
  if (typeof drawBuild !== 'function' || typeof updateBuild !== 'function') return;

  const TABS = [
    { kind: 'weapon', label: 'WEAPONS' },
    { kind: 'armor', label: 'ARMOR' },
    { kind: 'relic', label: 'RELICS' }
  ];
  const PER_PAGE = 10;
  const LIST_X = 316, ROW_Y = 78, ROW_H = 20, ROW_W = 288;
  const TAB_Y = 52, TAB_H = 22, TAB_W = 92, TAB_GAP = 4;

  function tabIndex(kind) {
    for (let i = 0; i < TABS.length; i++) if (TABS[i].kind === kind) return i;
    return 0;
  }

  function activeTab(g) {
    return TABS[tabIndex(g && g.buildTab)].kind;
  }

  function listFor(g, kind) {
    const inv = (g && g.run && g.run.inventory) || [];
    return inv.filter(it => it && it.kind === kind);
  }

  function pagesFor(g, kind) {
    return Math.max(1, Math.ceil(listFor(g, kind).length / PER_PAGE));
  }

  function pageFor(g, kind) {
    if (!g.buildPages) g.buildPages = {};
    const p = g.buildPages[kind] || 0;
    const page = clamp(p, 0, pagesFor(g, kind) - 1);
    g.buildPages[kind] = page;
    return page;
  }

  // the visible rows of the open tab, in page order
  function visible(g) {
    if (!g || !g.run) return [];
    const kind = activeTab(g);
    const page = pageFor(g, kind);
    return listFor(g, kind).slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  }
  window.hvBuildList = function (g) { return visible(g); };

  function setTab(g, kind) {
    if (activeTab(g) === kind) return;
    g.buildTab = kind;
    g.buildPage = pageFor(g, kind);
    try { sfx('swing'); } catch (e) { /* no audio */ }
  }

  function tabBox(i) {
    return { x: LIST_X + i * (TAB_W + TAB_GAP), y: TAB_Y, w: TAB_W, h: TAB_H };
  }

  function tabAt(x, y) {
    for (let i = 0; i < TABS.length; i++) {
      const b = tabBox(i);
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return i;
    }
    return -1;
  }

  function rowAt(x, y) {
    if (x < LIST_X - 4 || x > LIST_X + ROW_W + 4) return -1;
    const r = Math.floor((y - (ROW_Y - 4)) / ROW_H);
    return r >= 0 && r < PER_PAGE ? r : -1;
  }

  // the screen opens on the weapons tab the first time and keeps the last one after
  const baseUpdate = update;
  update = function (dt) {
    if (GAME && !GAME.buildTab) GAME.buildTab = 'weapon';
    baseUpdate(dt);
  };

  // ---- input: tabs, pages, rows, number keys
  updateBuild = function (g) {
    const kind = activeTab(g);
    if (!g.buildTab) g.buildTab = kind;

    if (just.ArrowLeft) setTab(g, TABS[(tabIndex(kind) + TABS.length - 1) % TABS.length].kind);
    if (just.ArrowRight) setTab(g, TABS[(tabIndex(kind) + 1) % TABS.length].kind);

    if (mouse.justDown) {
      const ti = tabAt(mouse.x, mouse.y);
      if (ti >= 0) { setTab(g, TABS[ti].kind); return; }
    }

    const cur = activeTab(g);
    const pages = pagesFor(g, cur);
    if (K.scrollUp()) {
      g.buildPages[cur] = Math.max(0, pageFor(g, cur) - 1);
      try { sfx('swing'); } catch (e) { /* no audio */ }
    }
    if (K.scrollDown()) {
      g.buildPages[cur] = Math.min(pages - 1, pageFor(g, cur) + 1);
      try { sfx('swing'); } catch (e) { /* no audio */ }
    }
    g.buildPage = pageFor(g, cur);

    if (mouse.justDown && mouse.y > 26 && mouse.y < 48) {
      if (mouse.x > 548 && mouse.x < 576) {
        g.buildPages[cur] = Math.max(0, g.buildPage - 1);
        g.buildPage = g.buildPages[cur];
        return;
      }
      if (mouse.x > 578 && mouse.x < 606) {
        g.buildPages[cur] = Math.min(pages - 1, g.buildPage + 1);
        g.buildPage = g.buildPages[cur];
        return;
      }
    }

    if (mouse.justDown) {
      const r = rowAt(mouse.x, mouse.y);
      if (r >= 0) {
        const it = visible(g)[r];
        if (it) equipItem(g, it);
        return;
      }
    }

    for (let i = 1; i <= 9; i++) {
      if (just['Digit' + i]) {
        const it = visible(g)[i - 1];
        if (it) equipItem(g, it);
      }
    }
  };

  // ---- the screen
  drawBuild = function (g) {
    const run = g.run;
    const ix = LIST_X;
    rect(0, 0, W, H, 'rgba(4,5,9,0.9)');
    const px = 20, py = 12, pw = W - 40, ph = H - 24;
    rect(px, py, pw, ph, 'rgba(10,12,18,0.97)');
    rect(px, py, pw, 1, 'rgba(232,189,99,0.55)');
    rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
    for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text('ARMAMENTS', px + 18, py + 12, 28, '#f0cd7c');
    text(TOUCH_UI ? 'TAP A ROW TO EQUIP' : 'CLICK OR 1-9 TO EQUIP', px + pw - 18, py + 16, 7, '#7b8497', 'right');
    rect(px + 16, py + 46, pw - 32, 1, 'rgba(120,132,156,0.22)');

    // equipped cards
    const slots = [['weapon', 'WEAPON'], ['armor', 'ARMOR'], ['relic', 'RELIC']];
    for (let i = 0; i < slots.length; i++) {
      const it = run.equipped[slots[i][0]];
      const cy = 68 + i * 46;
      const cw = 256;
      rect(px + 16, cy, cw, 40, 'rgba(255,255,255,0.035)');
      rect(px + 16, cy, cw, 1, 'rgba(255,255,255,0.07)');
      rect(px + 16, cy, 2, 40, it ? itemColor(it) : '#33384a');
      text(slots[i][1], px + 26, cy + 4, 7, '#6f7a90');
      if (it) {
        const many = itemCount(it);
        text(it.name.toUpperCase() + (many > 1 ? '  x' + many : ''), px + 26, cy + 13, 14, itemColor(it));
        text(itemDesc(it), px + 26, cy + 29, 7, '#8b93a6');
        itemIcon(it, px + 238, cy + 8, 24);
      } else {
        text('— EMPTY —', px + 26, cy + 15, 7, '#4a5266');
      }
    }

    // stats
    const st = g.stats;
    text('STATS', px + 16, 208, 7, '#7b8497');
    rect(px + 60, 211, 218, 1, 'rgba(120,132,156,0.18)');
    const stats = [
      ['DAMAGE', String(Math.round(st.dmg))],
      ['ARMOR', String(Math.round(st.armor))],
      ['MAX HP', String(g.player.maxHp)],
      ['CRIT', Math.round(st.crit * 100) + '%'],
      ['MANA / S', (2.4 + st.manaRegen).toFixed(1)],
      ['STAM / S', String(Math.round(34 + st.stamRegen))]
    ];
    for (let i = 0; i < stats.length; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const sx = px + 16 + col * 130;
      const ry = 220 + row * 20;
      text(stats[i][0], sx, ry + 4, 7, '#8b93a6');
      text(stats[i][1], sx + 118, ry, 14, '#e8edf7', 'right');
    }
    text('BOONS', px + 16, 288, 7, '#7b8497');
    text('+' + run.boons.dmg + ' DMG', px + 62, 288, 7, '#ffd76a');
    text('+' + run.boons.hp + ' HP', px + 122, 288, 7, '#ffd76a');
    text('+' + run.boons.mana + ' MANA', px + 172, 288, 7, '#ffd76a');
    text('LOST GEAR: ' + (g.corpses.length ? g.corpses.map(c => 'L' + (c.level + 1)).join(', ') : 'NONE'), px + 16, 304, 7, '#ff9a6a');

    // ---- right side: page, tabs, rows
    const kind = activeTab(g);
    const list = listFor(g, kind);
    const page = pageFor(g, kind);
    const pages = pagesFor(g, kind);
    g.buildPage = page;

    text('PAGE ' + (page + 1) + '/' + pages, 540, 31, 7, '#7b8497', 'right');
    rect(548, 26, 26, 20, page > 0 ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
    text('<', 561, 29, 10, page > 0 ? '#f0cd7c' : '#3b4152', 'center');
    rect(578, 26, 26, 20, page < pages - 1 ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
    text('>', 591, 29, 10, page < pages - 1 ? '#f0cd7c' : '#3b4152', 'center');

    for (let i = 0; i < TABS.length; i++) {
      const b = tabBox(i);
      const on = TABS[i].kind === kind;
      const n = listFor(g, TABS[i].kind).length;
      rect(b.x, b.y, b.w, b.h, on ? 'rgba(232,189,99,0.18)' : 'rgba(20,24,33,0.9)');
      rect(b.x, b.y, b.w, 1, on ? '#e8bd63' : 'rgba(255,255,255,0.10)');
      rect(b.x, b.y + b.h - 1, b.w, 1, 'rgba(0,0,0,0.55)');
      text(TABS[i].label, b.x + 10, b.y + 5, 8, on ? '#ffe6a8' : '#9aa3b2');
      text(String(n), b.x + b.w - 10, b.y + 5, 8, on ? '#e8bd63' : '#5f6879', 'right');
    }

    rect(ix - 4, 76, 288, 1, 'rgba(120,132,156,0.22)');

    if (!list.length) {
      text('NOTHING IN THIS PACK YET', ix + ROW_W / 2, ROW_Y + 10, 8, '#5f6879', 'center');
    }

    let hovered = null;
    for (let i = 0; i < PER_PAGE; i++) {
      const it = list[page * PER_PAGE + i];
      const y = ROW_Y + i * ROW_H;
      const hover = mouse.x > ix - 4 && mouse.x < 600 && mouse.y > y - 4 && mouse.y < y + 15;
      if (hover) {
        rect(ix - 4, y - 4, 288, 19, 'rgba(232,189,99,0.10)');
        rect(ix - 4, y - 4, 1, 19, 'rgba(232,189,99,0.55)');
        if (it) hovered = it;
      }
      if (!it) continue;
      const equipped = run.equipped[it.kind] === it;
      text(String(i + 1), ix + 2, y + 3, 7, '#5c6478');
      itemIcon(it, ix + 14, y + 1, 16);
      const many = itemCount(it);
      text(it.name.toUpperCase() + (many > 1 ? '  x' + many : ''), ix + 36, y, 14, itemColor(it));
      if (equipped) text('EQUIPPED', 596, y + 4, 7, '#7fd2a0', 'right');
    }

    // rarity legend + hover detail
    text('RARITY', ix, 288, 7, '#6f7a90');
    for (let i = 0; i < RARITY.length; i++) {
      rect(ix + 44 + i * 44, 290, 3, 3, RARITY[i].color);
      text(RARITY[i].name.toUpperCase(), ix + 50 + i * 44, 288, 7, RARITY[i].color);
    }
    if (hovered) text(itemDesc(hovered), ix, 304, 7, '#c9d2e4');
    text(TOUCH_UI ? 'TAP A TAB TO SWITCH  ·  TAP A ROW TO EQUIP' : 'LEFT / RIGHT SWITCH TAB  ·  UP / DOWN PAGE  ·  TAB / ESC CLOSE',
      px + pw / 2, 322, 7, '#5f6879', 'center');
  };

  window.__packs = {
    tabs: TABS.map(t => t.kind),
    tab: () => activeTab(GAME),
    list: g => visible(g || GAME),
    setTab: kind => setTab(GAME, kind)
  };
})();
