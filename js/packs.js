/* Hollow Vigil: the armaments screen.
   The pack is split into four parts: weapons, armor, relics and key items.
   Each tab lists only its own kind, so a full bag stays easy to read. */
(function () {
  'use strict';
  if (typeof drawBuild !== 'function' || typeof updateBuild !== 'function') return;

  const TABS = [
    { kind: 'weapon', label: 'WEAPONS' },
    { kind: 'armor', label: 'ARMOR' },
    { kind: 'relic', label: 'RELICS' },
    { kind: 'key', label: 'KEY ITEMS' }
  ];
  const ROWS = 10;   // rows that fit on screen; the list scrolls past them
  const LIST_X = 316, ROW_Y = 78, ROW_H = 20, ROW_W = 288;
  const TAB_Y = 52, TAB_H = 22, TAB_W = 70, TAB_GAP = 4;

  // the armaments screen belongs to the knight whose menu is open
  function uiP(g) {
    const p = window.__party;
    return (p && p.menuPlayer) ? p.menuPlayer() : g.player;
  }
  function uiRun(g) {
    const p = window.__party;
    return (p && p.runOf) ? p.runOf(g, uiP(g)) : g.run;
  }
  function uiStats(g) {
    const p = window.__party;
    return (p && p.statsOf) ? p.statsOf(g, uiP(g)) : g.stats;
  }

  function tabIndex(kind) {
    for (let i = 0; i < TABS.length; i++) if (TABS[i].kind === kind) return i;
    return 0;
  }

  function activeTab(g) {
    return TABS[tabIndex(g && g.buildTab)].kind;
  }

  function listFor(g, kind) {
    const run = g ? uiRun(g) : null;
    if (run && typeof normalizeKeyItems === 'function') normalizeKeyItems(run);
    const inv = (run && run.inventory) || [];
    // an old story item still lives beside the relics; key items have their own
    // tab and are never equipable
    return inv.filter(it => it && (it.kind === kind || (kind === 'relic' && it.kind === 'special')));
  }

  function maxOffset(g, kind) {
    return Math.max(0, listFor(g, kind).length - ROWS);
  }

  // how many rows the open tab is scrolled down
  function offsetFor(g, kind) {
    if (!g.buildScroll) g.buildScroll = {};
    const off = clamp(g.buildScroll[kind] || 0, 0, maxOffset(g, kind));
    g.buildScroll[kind] = off;
    return off;
  }

  function setOffset(g, kind, v) {
    g.buildScroll = g.buildScroll || {};
    g.buildScroll[kind] = clamp(v, 0, maxOffset(g, kind));
    g.buildPage = 0;   // old field kept for anything that still reads it
    return g.buildScroll[kind];
  }

  // the visible rows of the open tab, in scroll order
  function visible(g) {
    if (!g || !g.run) return [];
    const kind = activeTab(g);
    const off = offsetFor(g, kind);
    return listFor(g, kind).slice(off, off + ROWS);
  }
  window.hvBuildList = function (g) { return visible(g); };
  window.hvBuildScroll = function (g, n) {
    const kind = activeTab(g);
    const before = offsetFor(g, kind);
    const after = setOffset(g, kind, before + n);
    if (after !== before) { try { sfx('swing'); } catch (e) { /* no audio */ } }
    return after;
  };

  function setTab(g, kind) {
    if (g) g.buildKeyConfirm = 0;
    if (activeTab(g) === kind) return;
    g.buildTab = kind;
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
    return r >= 0 && r < ROWS ? r : -1;
  }

  function selectedKey(g) {
    const list = listFor(g, 'key');
    if (!list.length) return null;
    allKeySelection(g, list);
    for (const it of list) if (it.uid === g.buildKeySel) return it;
    return list[0];
  }

  function allKeySelection(g, list) {
    if (!g.buildKeySel || !list.some(it => it.uid === g.buildKeySel)) {
      g.buildKeySel = list[0] ? list[0].uid : 0;
    }
    return g.buildKeySel;
  }

  function selectKey(g, it) {
    if (!g || !it) return false;
    g.buildKeySel = it.uid || 0;
    g.buildKeyConfirm = 0;            // a new choice cancels an old confirmation
    try { sfx('swing'); } catch (e) { /* no audio */ }
    return true;
  }

  function keyArmed(g, it) {
    return !!(g && it && g.buildKeyConfirm === it.uid);
  }

  function keyUseBox() { return { x: 542, y: 304, w: 48, h: 14 }; }

  function tryUseKey(g, it) {
    if (!g || !it) return false;
    g.buildKeyConfirm = 0;
    const run = uiRun(g);
    const p = uiP(g);
    const who = p && p.who;
    const res = (typeof useKeyItem === 'function') ? useKeyItem(g, it, run, who) : { ok: false };
    if (res && res.ok) return true;
    if (typeof msg === 'function') msg(g, (res && res.reason) || 'NO USE HERE', '#ff9a6a');
    return false;
  }

  // First press asks. The second press spends. Selecting another row, changing
  // tab or closing the pack drops the question without spending anything.
  function pressUseKey(g, it) {
    if (!g || !it) return false;
    const run = uiRun(g);
    if (typeof keyItemCanUse === 'function' && !keyItemCanUse(g, it, run)) {
      g.buildKeyConfirm = 0;
      if (typeof msg === 'function') msg(g, keyItemStatus(g, it, run), '#ff9a6a');
      return false;
    }
    if (!keyArmed(g, it)) {
      g.buildKeyConfirm = it.uid;
      if (typeof msg === 'function') msg(g, 'USE ' + String(it.shortName || it.name).toUpperCase() + '?  PRESS USE AGAIN', '#a8ecff');
      return false;
    }
    return tryUseKey(g, it);
  }

  function useSelectedKey(g) {
    if (!g || activeTab(g) !== 'key') return false;
    return pressUseKey(g, selectedKey(g));
  }

  // the screen opens on the weapons tab the first time and keeps the last one after
  const baseUpdate = update;
  update = function (dt) {
    if (GAME && !GAME.buildTab) GAME.buildTab = 'weapon';
    // a co-op armaments panel keeps its own confirmation while the world plays
    if (GAME && GAME.mode !== 'build' && GAME.buildKeyConfirm && !GAME.__coopMenu) GAME.buildKeyConfirm = 0;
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
    const off = offsetFor(g, cur);
    // one row per press or wheel notch, so every item can be reached
    if (K.scrollUp()) window.hvBuildScroll(g, -1);
    if (K.scrollDown()) window.hvBuildScroll(g, 1);

    // a key item is used on purpose, never by selecting it
    if (cur === 'key' && (just.KeyU || just.Enter)) {
      if (useSelectedKey(g)) return;
    }
    if (cur === 'key' && mouse.justDown) {
      const b = keyUseBox();
      if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
        useSelectedKey(g);
        return;
      }
    }

    // the < > buttons move a whole screen
    if (mouse.justDown && mouse.y > 26 && mouse.y < 48) {
      if (mouse.x > 548 && mouse.x < 576) { setOffset(g, cur, offsetFor(g, cur) - ROWS); return; }
      if (mouse.x > 578 && mouse.x < 606) { setOffset(g, cur, offsetFor(g, cur) + ROWS); return; }
    }

    // click the scroll track to jump through a long list
    if (mouse.justDown && mouse.x >= 607 && mouse.x <= 618 &&
        mouse.y >= ROW_Y - 2 && mouse.y <= ROW_Y + ROWS * ROW_H) {
      const max = maxOffset(g, cur);
      const k = clamp((mouse.y - (ROW_Y - 2)) / (ROWS * ROW_H), 0, 1);
      setOffset(g, cur, Math.round(k * max));
      return;
    }
    if (off !== offsetFor(g, cur)) return;   // the wheel moved the list this frame

    if (mouse.justDown) {
      const r = rowAt(mouse.x, mouse.y);
      if (r >= 0) {
        const it = visible(g)[r];
        if (it) {
          if (cur === 'key') selectKey(g, it);
          else equipItem(g, it, uiP(g));
        }
        return;
      }
    }

    for (let i = 1; i <= 9; i++) {
      if (just['Digit' + i]) {
        const it = visible(g)[i - 1];
        if (!it) continue;
        if (cur === 'key') selectKey(g, it);
        else equipItem(g, it, uiP(g));
      }
    }
  };

  // ---- the screen
  drawBuild = function (g) {
    const run = uiRun(g);
    const who = uiP(g);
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
    try {
      const nm = (typeof window !== 'undefined') ? window.__name : null;
      // above the page arrows, so the name never sits on their boxes
      if (nm && nm.text) text(String(nm.text).toUpperCase(), px + pw - 18, py + 3, 9, '#8fd8ff', 'right');
    } catch (e) { /* the name is optional here */ }
    const whoN = (window.__party && window.__party.whoOf) ? window.__party.whoOf(g, who) : 1;
    if (whoN >= 2) text('PLAYER ' + whoN, px + 18, py + 34, 7, (window.__party && window.__party.colors) ? window.__party.colors()[whoN] : '#a8ecff');
    rect(px + 16, py + 46, pw - 32, 1, 'rgba(120,132,156,0.22)');

    // weapon and armour cards
    for (let i = 0; i < 2; i++) {
      const kind = i === 0 ? 'weapon' : 'armor';
      const it = run.equipped[kind];
      const cy = 68 + i * 44;
      const cw = 256;
      rect(px + 16, cy, cw, 38, 'rgba(255,255,255,0.035)');
      rect(px + 16, cy, cw, 1, 'rgba(255,255,255,0.07)');
      rect(px + 16, cy, 2, 38, it ? itemColor(it) : '#33384a');
      text(kind === 'weapon' ? 'WEAPON' : 'ARMOR', px + 26, cy + 4, 7, '#6f7a90');
      if (it) {
        const many = itemCount(it);
        text(it.name.toUpperCase() + (many > 1 ? '  x' + many : ''), px + 26, cy + 12, 13, itemColor(it));
        let desc = String(itemDesc(it)).toUpperCase();
        if (textWidth(desc, 7) > 200) {
          while (desc.length > 6 && textWidth(desc, 7) > 200) desc = desc.slice(0, -1);
          desc = desc.replace(/[ ,.;:]+$/, '') + '..';
        }
        text(desc, px + 26, cy + 27, 7, '#8b93a6');
        itemIcon(it, px + 238, cy + 7, 22);
      } else {
        text('— EMPTY —', px + 26, cy + 14, 7, '#4a5266');
      }
    }

    // relic slots: this character's own NG+ count, never the host's
    const relics = (typeof relicList === 'function') ? relicList(run) : [run.equipped.relic].filter(Boolean);
    const slots = (typeof relicSlotsFor === 'function') ? relicSlotsFor(run) : 1;
    text('RELICS  ' + relics.length + ' / ' + slots, px + 16, 158, 7, '#7b8497');
    rect(px + 102, 161, 170, 1, 'rgba(120,132,156,0.18)');
    for (let i = 0; i < 4; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const cx = px + 16 + col * 130;
      const cy = 170 + row * 40;
      const cw = 124, ch = 36;
      const it = relics[i] || null;
      const locked = i >= slots;
      rect(cx, cy, cw, ch, locked ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.035)');
      rect(cx, cy, cw, 1, locked ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.07)');
      rect(cx, cy, 2, ch, it ? itemColor(it) : (locked ? '#242836' : '#33384a'));
      text('RELIC ' + (i + 1), cx + 8, cy + 3, 6, locked ? '#3b4152' : '#6f7a90');
      if (it) {
        let name = it.name.toUpperCase();
        while (name.length > 17 && textWidth(name, 7) > 102) name = name.slice(0, -1);
        text(name, cx + 8, cy + 11, 7, itemColor(it));
        let desc = String(itemDesc(it)).toUpperCase();
        while (desc.length > 4 && textWidth(desc, 6) > 108) desc = desc.slice(0, -1);
        text(desc.replace(/[ ,.;:]+$/, ''), cx + 8, cy + 24, 6, '#8b93a6');
      } else {
        text(locked ? 'LOCKED' : '— EMPTY —', cx + 8, cy + 14, 6, locked ? '#3b4152' : '#4a5266');
      }
    }

    // stats
    const st = uiStats(g);
    text('STATS', px + 16, 250, 7, '#7b8497');
    rect(px + 60, 253, 218, 1, 'rgba(120,132,156,0.18)');
    const stats = [
      ['DAMAGE', String(Math.round(st.dmg))],
      ['ARMOR', String(Math.round(st.armor))],
      ['MAX HP', String(uiP(g).maxHp)],
      ['CRIT', Math.round(st.crit * 100) + '%'],
      ['MANA / S', (2.4 + st.manaRegen).toFixed(1)],
      ['STAM / S', String(Math.round(34 + st.stamRegen))]
    ];
    for (let i = 0; i < stats.length; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      const sx = px + 16 + col * 130;
      const ry = 258 + row * 13;
      text(stats[i][0], sx, ry + 2, 6, '#8b93a6');
      text(stats[i][1], sx + 118, ry, 10, '#e8edf7', 'right');
    }
    text('BOONS', px + 16, 300, 7, '#7b8497');
    text('+' + run.boons.dmg + ' DMG', px + 62, 300, 6, '#ffd76a');
    text('+' + run.boons.hp + ' HP', px + 122, 300, 6, '#ffd76a');
    text('+' + run.boons.mana + ' MANA', px + 172, 300, 6, '#ffd76a');
    text('LOST GEAR: ' + (g.corpses.length ? g.corpses.map(c => 'L' + (c.level + 1)).join(', ') : 'NONE'), px + 16, 312, 6, '#ff9a6a');

    // ---- right side: scroll, tabs, rows
    const kind = activeTab(g);
    const list = listFor(g, kind);
    const off = offsetFor(g, kind);
    const max = maxOffset(g, kind);
    const shown = Math.min(ROWS, Math.max(0, list.length - off));
    g.buildPage = 0;

    const label = list.length > ROWS ? (off + 1) + '-' + (off + shown) + ' OF ' + list.length : list.length + (list.length === 1 ? ' ITEM' : ' ITEMS');
    text(label, 540, 31, 7, '#7b8497', 'right');
    rect(548, 26, 26, 20, off > 0 ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
    text('<', 561, 29, 10, off > 0 ? '#f0cd7c' : '#3b4152', 'center');
    rect(578, 26, 26, 20, off < max ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
    text('>', 591, 29, 10, off < max ? '#f0cd7c' : '#3b4152', 'center');

    for (let i = 0; i < TABS.length; i++) {
      const b = tabBox(i);
      const on = TABS[i].kind === kind;
      const n = listFor(g, TABS[i].kind).length;
      rect(b.x, b.y, b.w, b.h, on ? 'rgba(232,189,99,0.18)' : 'rgba(20,24,33,0.9)');
      rect(b.x, b.y, b.w, 1, on ? '#e8bd63' : 'rgba(255,255,255,0.10)');
      rect(b.x, b.y + b.h - 1, b.w, 1, 'rgba(0,0,0,0.55)');
      text(TABS[i].label, b.x + 7, b.y + 6, 7, on ? '#ffe6a8' : '#9aa3b2');
      text(String(n), b.x + b.w - 7, b.y + 6, 7, on ? '#e8bd63' : '#5f6879', 'right');
    }

    rect(ix - 4, 76, 288, 1, 'rgba(120,132,156,0.22)');

    if (!list.length) {
      text('NOTHING IN THIS PACK YET', ix + ROW_W / 2, ROW_Y + 10, 8, '#5f6879', 'center');
    }

    let hovered = null;
    for (let i = 0; i < ROWS; i++) {
      const it = list[off + i];
      const y = ROW_Y + i * ROW_H;
      const hover = mouse.x > ix - 4 && mouse.x < 600 && mouse.y > y - 4 && mouse.y < y + 15;
      if (hover) {
        rect(ix - 4, y - 4, 288, 19, 'rgba(232,189,99,0.10)');
        rect(ix - 4, y - 4, 1, 19, 'rgba(232,189,99,0.55)');
        if (it) hovered = it;
      }
      if (!it) continue;
      const equipped = it.kind === 'relic'
        ? ((typeof relicList === 'function' ? relicList(run) : [run.equipped.relic]).indexOf(it) >= 0)
        : run.equipped[it.kind] === it;
      const keyRow = kind === 'key';
      const sel = keyRow ? selectedKey(g) : null;
      if (keyRow && sel && sel.uid === it.uid) {
        rect(ix - 4, y - 4, 288, 19, 'rgba(168,236,255,0.12)');
        rect(ix - 4, y - 4, 2, 19, '#a8ecff');
      }
      text(String(i + 1), ix + 2, y + 3, 7, '#5c6478');
      itemIcon(it, ix + 14, y + 1, 16);
      const many = itemCount(it);
      if (keyRow) {
        let name = (it.shortName || it.name).toUpperCase();
        if (textWidth(name, 14) > 215) {
          while (name.length > 6 && textWidth(name + '..', 14) > 215) name = name.slice(0, -1);
          name = name.replace(/[ ,.;:]+$/, '') + '..';
        }
        text(name, ix + 36, y, 14, itemColor(it));
        const max = (typeof keyItemRule === 'function' && keyItemRule(it)) ? keyItemRule(it).maxStack : 1;
        text(many + ' / ' + max, 596, y + 4, 7, '#a8ecff', 'right');
      } else {
        text(it.name.toUpperCase() + (many > 1 ? '  x' + many : ''), ix + 36, y, 14, itemColor(it));
        if (equipped) text('EQUIPPED', 596, y + 4, 7, '#7fd2a0', 'right');
      }
    }

    // a scroll bar shows where you are in a long list
    if (list.length > ROWS) {
      const trackY = ROW_Y - 2, trackH = ROWS * ROW_H - 2;
      rect(610, trackY, 4, trackH, 'rgba(255,255,255,0.06)');
      rect(610, trackY, 1, trackH, 'rgba(0,0,0,0.4)');
      const thumbH = Math.max(18, Math.round(trackH * ROWS / list.length));
      const thumbY = trackY + Math.round((trackH - thumbH) * (max ? off / max : 0));
      rect(610, thumbY, 4, thumbH, 'rgba(232,189,99,0.6)');
      rect(610, thumbY, 4, 1, '#ffe6a8');
    }

    if (kind === 'key') {
      const it = selectedKey(g);
      rect(ix - 2, 278, 284, 42, 'rgba(8,12,18,0.94)');
      rect(ix - 2, 278, 284, 1, 'rgba(168,236,255,0.45)');
      if (it) {
        const rule = keyItemRule(it);
        const status = keyItemStatus(g, it, run);
        const can = keyItemCanUse(g, it, run);
        const armed = keyArmed(g, it);
        let name = it.name.toUpperCase();
        if (textWidth(name, 14) > 258) {
          while (name.length > 6 && textWidth(name + '..', 14) > 258) name = name.slice(0, -1);
          name = name.replace(/[ ,.;:]+$/, '') + '..';
        }
        text(name, ix + 4, 279, 14, '#e8fbff');
        let desc = String(itemDesc(it)).toUpperCase();
        if (textWidth(desc, 7) > 212) {
          while (desc.length > 6 && textWidth(desc + '..', 7) > 212) desc = desc.slice(0, -1);
          desc = desc.replace(/[ ,.;:]+$/, '') + '..';
        }
        text(desc, ix + 4, 302, 7, '#9fb4c8');
        text(armed ? 'PRESS USE AGAIN TO CONFIRM' : status, ix + 4, 294, 7, armed ? '#a8ecff' : (can ? '#7fd2a0' : '#ffb08a'));
        let stack = 'STACK ' + itemCount(it) + ' / ' + rule.maxStack + (rule.consumed ? '  CONSUMED' : '  KEPT');
        text(stack, ix + 4, 311, 7, '#7b8497');
        const b = keyUseBox();
        rect(b.x, b.y, b.w, b.h, can ? 'rgba(127,210,160,0.22)' : 'rgba(255,255,255,0.04)');
        rect(b.x, b.y, b.w, 1, can ? '#7fd2a0' : 'rgba(255,255,255,0.08)');
        text(armed ? 'CONFIRM' : (can ? 'USE' : 'NO USE'), b.x + b.w / 2, b.y + 3, 7, can ? '#dfffee' : '#5f6879', 'center');
      } else {
        text('NO KEY ITEMS YET', ix + 4, 290, 7, '#5f6879');
      }
    } else if (!hovered) {
      text('RARITY', ix, 288, 7, '#6f7a90');
      for (let i = 0; i < RARITY.length; i++) {
        rect(ix + 44 + i * 44, 290, 3, 3, RARITY[i].color);
        text(RARITY[i].name.toUpperCase(), ix + 50 + i * 44, 288, 7, RARITY[i].color);
      }
    }
    if (kind !== 'key' && hovered) {
      // The description of a card is longer than one row: wrap it to a block of
      // small lines. The pixel font does not report its real width, so wrap by
      // characters, in the same fixed steps the font draws.
      const size = 6, perLine = 52, maxLines = 3;
      const full = String(itemDesc(hovered)).toUpperCase();
      if (full.length <= perLine) text(full, ix, 304, 7, '#c9d2e4');
      else {
        const lines = [];
        let line = '';
        for (const w of full.split(' ')) {
          if (line && line.length + 1 + w.length > perLine) { lines.push(line); line = w; }
          else line = line ? line + ' ' + w : w;
        }
        if (line) lines.push(line);
        const outLines = lines.slice(0, maxLines);
        if (lines.length > maxLines) {
          outLines[maxLines - 1] = outLines[maxLines - 1].slice(0, perLine - 2) + '..';
        }
        for (let i = 0; i < outLines.length; i++) text(outLines[i], ix, 284 + i * 9, size, '#c9d2e4');
      }
    }
    const padOn = !!(window.__input && window.__input.pad && window.__input.pad());
    const hint = kind === 'key'
      ? (TOUCH_UI ? 'TAP A ROW TO SELECT  ·  TAP USE  ·  TAP < > FOR MORE' : padOn ? 'LB / RB TAB  ·  D-PAD SELECT  ·  A USE  ·  VIEW / B CLOSE' : 'LEFT / RIGHT TAB  ·  UP / DOWN SELECT  ·  U USE  ·  TAB / ESC CLOSE')
      : (TOUCH_UI ? 'TAP < > FOR MORE  ·  TAP A ROW TO EQUIP' : padOn ? 'LB / RB TAB  ·  D-PAD SELECT  ·  A EQUIP  ·  VIEW / B CLOSE' : 'LEFT / RIGHT TAB  ·  UP / DOWN OR WHEEL SCROLLS  ·  TAB / ESC CLOSE');
    text(hint, px + pw / 2, 322, 7, '#5f6879', 'center');
  };

  window.__packs = {
    tabs: TABS.map(t => t.kind),
    tab: () => activeTab(GAME),
    list: g => visible(g || GAME),
    keys: g => listFor(g || GAME, 'key'),
    useKey: g => useSelectedKey(g || GAME),
    key: g => selectedKey(g || GAME),
    status: (g, it) => keyItemStatus(g || GAME, it || selectedKey(g || GAME), uiRun(g || GAME)),
    useKey: id => {
      const g = GAME;
      const list = listFor(g, 'key');
      const it = id ? list.find(x => x.base === id || x.uid === id) : selectedKey(g);
      if (!it) return false;
      selectKey(g, it);
      return tryUseKey(g, it);
    },
    press: id => {
      const g = GAME;
      const list = listFor(g, 'key');
      const it = id ? list.find(x => x.base === id || x.uid === id) : selectedKey(g);
      if (!it) return false;
      if (!keyArmed(g, it)) selectKey(g, it);
      return pressUseKey(g, it);
    },
    confirm: id => {
      const g = GAME;
      const list = listFor(g, 'key');
      const it = id ? list.find(x => x.base === id || x.uid === id) : selectedKey(g);
      if (!it || !keyArmed(g, it)) return false;
      return tryUseKey(g, it);
    },
    cancel: () => { if (GAME) GAME.buildKeyConfirm = 0; return true; },
    armed: id => {
      const g = GAME;
      const it = id ? listFor(g, 'key').find(x => x.base === id || x.uid === id) : selectedKey(g);
      return keyArmed(g, it);
    },
    setTab: kind => setTab(GAME, kind)
  };
})();
