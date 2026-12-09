/* Hollow Vigil: main menu and the index pages.
   The menu opens on the title screen and lists everything the player
   can meet in the game. Keys, mouse, tap and controller all work. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;

  const TOUCH = (typeof TOUCH_UI !== 'undefined') ? TOUCH_UI : false;

  const MENU = [
    { id: 'play', label: 'PLAY' },
    { id: 'continue', label: 'CONTINUE' },
    { id: 'journal', label: 'JOURNAL' },
    { id: 'knight', label: 'KNIGHT' },
    { id: 'unlocks', label: 'UNLOCKS' },
    { id: 'weapons', label: 'WEAPONS' },
    { id: 'enemies', label: 'ENEMIES' },
    { id: 'bosses', label: 'BOSSES' },
    { id: 'friends', label: 'FRIENDS' },
    { id: 'controls', label: 'CONTROLS' }
  ];

  // main menu panel (sits where the old controls tablet was)
  const MX = 40, MY = 132, MW = 300, MH = 194, RY = 164, RH = 16;
  // index page panel
  const PX = 20, PY = 14, PW = 600, PH = 332;

  const AI_NAME = { brute: 'BRUTE', caster: 'CASTER', flyer: 'FLYER', duelist: 'DUELIST', summoner: 'SUMMONER', lord: 'LORD' };

  const ENEMY_NOTE = {
    husk: 'WALKS AT YOU AND SWINGS',
    cultist: 'KEEPS ITS DISTANCE AND CASTS',
    bat: 'FLIES, DIVES FROM ABOVE',
    brute: 'SLOW, SLAMS AND SENDS WAVES OUT'
  };

  let sel = 0;
  let page = null;
  let knightSel = 0;
  let notice = '';
  let noticeT = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function frame(px, py, pw, ph) {
    rect(px, py, pw, ph, 'rgba(7,9,14,1)');
    rect(px, py, pw, 1, 'rgba(232,189,99,0.55)');
    rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
    rect(px, py, 1, ph, 'rgba(232,189,99,0.2)');
    rect(px + pw - 1, py, 1, ph, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }
  }

  function rowAt(x, y) {
    for (let i = 0; i < MENU.length; i++) {
      const ry = RY + i * RH;
      if (x >= MX + 8 && x <= MX + MW - 8 && y >= ry - 4 && y <= ry + 15) return i;
    }
    return -1;
  }

  function backHit(x, y) {
    return x >= PX + PW - 82 && x <= PX + PW - 16 && y >= PY + 6 && y <= PY + 30;
  }

  function openPage(id) {
    if (id === 'play') {
      sel = 0;
      GAME.mode = 'title';
      page = null;
      startNewGame();
      say('level');
      return;
    }
    if (id === 'continue') {
      const ok = !!(window.__save && window.__save.load());
      page = null;
      if (ok) { sel = 0; say('level'); }
      else {
        notice = 'NO SAVED GAME YET  ·  SAVE ON THE PAUSE SCREEN';
        noticeT = 3.5;
        say('miss');
      }
      return;
    }
    if (id === 'journal') {
      if (window.__journal) window.__journal.open();
      return;
    }
    if (id === 'knight') {
      const list = helmetList();
      const helm = window.__helmets;
      if (helm && list.length) {
        knightSel = 0;
        for (let i = 0; i < list.length; i++) if (list[i].id === helm.equipped) knightSel = i;
      }
    }
    page = id;
    say('cast');
  }

  function closePage() {
    page = null;
    say('miss');
  }

  function nextPage(dir) {
    const pages = ['knight', 'unlocks', 'weapons', 'enemies', 'bosses', 'friends', 'controls'];
    let i = pages.indexOf(page);
    if (i < 0) return;
    i = (i + dir + pages.length) % pages.length;
    page = pages[i];
    say('swing');
  }

  // ---------------------------------------------------------------- input
  function handleInput() {
    const g = GAME;
    if (page) {
      if (page === 'knight' && knightInput()) return;
      if (just.ArrowLeft) { nextPage(-1); return; }
      if (just.ArrowRight) { nextPage(1); return; }
      if (just.Escape || just.Backspace) { closePage(); return; }
      if (mouse.justDown) {
        if (backHit(mouse.x, mouse.y)) { closePage(); return; }
      }
      if (just.Enter || just.Space) { closePage(); return; }
      return;
    }

    if (just.ArrowUp) { sel = (sel + MENU.length - 1) % MENU.length; say('swing'); }
    if (just.ArrowDown) { sel = (sel + 1) % MENU.length; say('swing'); }
    if (mouse.wheel) {
      sel = (sel + (mouse.wheel > 0 ? 1 : MENU.length - 1)) % MENU.length;
      say('swing');
    }

    const hover = rowAt(mouse.x, mouse.y);
    if (hover >= 0) sel = hover;
    if (hover >= 0 && mouse.justDown) { openPage(MENU[hover].id); return; }

    if (just.Enter || just.Space) { openPage(MENU[sel].id); return; }
  }

  // ---------------------------------------------------------------- menu draw
  function drawMenu() {
    frame(MX, MY, MW, MH);
    text('MAIN MENU', MX + 16, MY + 10, 14, '#f0cd7c');
    text('13 LEVELS · 13 BOSSES', MX + MW - 16, MY + 13, 7, '#6f7a90', 'right');
    rect(MX + 16, MY + 30, MW - 32, 1, 'rgba(120,132,156,0.22)');

    const hasSave = !!(window.__save && window.__save.has());
    for (let i = 0; i < MENU.length; i++) {
      const ry = RY + i * RH;
      const on = i === sel;
      if (on) {
        rect(MX + 12, ry - 4, MW - 24, 15, 'rgba(232,189,99,0.14)');
        rect(MX + 12, ry - 4, 2, 15, '#e8bd63');
      }
      text(on ? '>' : '', MX + 20, ry - 1, 9, '#e8bd63');
      text(MENU[i].label, MX + 34, ry - 1, 9, on ? '#ffe6a8' : '#c3cad8');
      let tag = 'INDEX';
      let tagColor = '#4a5266';
      if (MENU[i].id === 'play') tag = 'START';
      else if (MENU[i].id === 'continue') { tag = hasSave ? 'LOAD' : 'NO SAVE'; tagColor = hasSave ? '#7fd2a0' : '#4a5266'; }
      else if (MENU[i].id === 'knight') tag = 'CUSTOM';
      else if (MENU[i].id === 'controls') tag = '';
      if (tag) text(tag, MX + MW - 18, ry + 1, 6, on && tagColor === '#4a5266' ? '#8b93a6' : tagColor, 'right');
    }

    text(TOUCH ? 'TAP A ROW TO OPEN' : 'UP / DOWN PICK  ·  ENTER OPEN',
      MX + MW / 2, MY + MH - 20, 7, '#7b8497', 'center');
    if (noticeT > 0) text(notice, MX + MW / 2, MY + MH - 9, 6, '#ffd76a', 'center');
    else if (!TOUCH) text('W / S AND THE PAD WORK TOO', MX + MW / 2, MY + MH - 9, 7, '#4a5266', 'center');
  }

  // ---------------------------------------------------------------- knight
  function helmetList() {
    return (window.__helmets && window.__helmets.list) ? window.__helmets.list : [];
  }

  function knightCell(i) {
    const col = i % 3, row = Math.floor(i / 3);
    return { x: PX + 176 + col * 132, y: PY + 50 + row * 88, w: 128, h: 82 };
  }

  function knightInput() {
    const list = helmetList();
    const helm = window.__helmets;
    if (!helm || !list.length) return false;
    if (just.ArrowRight) { knightSel = (knightSel + 1) % list.length; say('swing'); return true; }
    if (just.ArrowLeft) { knightSel = (knightSel + list.length - 1) % list.length; say('swing'); return true; }
    if (just.Enter || just.Space) {
      const it = list[knightSel];
      if (it && it.owned) { helm.equip(it.id); say('pickup'); } else say('miss');
      return true;
    }
    for (let i = 1; i <= 9; i++) {
      if (just['Digit' + i]) {
        const it = list[i - 1];
        if (it) { knightSel = i - 1; if (it.owned) helm.equip(it.id); }
        return true;
      }
    }
    if (just.Escape) { closePage(); return true; }
    if (mouse.justDown) {
      if (backHit(mouse.x, mouse.y)) { closePage(); return true; }
      for (let i = 0; i < list.length; i++) {
        const b = knightCell(i);
        if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
          knightSel = i;
          if (list[i].owned) { helm.equip(list[i].id); say('pickup'); } else say('miss');
          return true;
        }
      }
      return true;
    }
    return false;
  }

  function drawKnight() {
    pageHead('YOUR KNIGHT', 'PICK THE HELMET YOUR KNIGHT WEARS · KEPT IN THIS BROWSER');
    const list = helmetList();
    const helm = window.__helmets;
    if (!helm || !list.length) {
      text('HELMET DATA IS MISSING', PX + 18, PY + 70, 8, '#ff9a6a');
      return;
    }
    if (knightSel >= list.length) knightSel = 0;
    const sel = list[knightSel];

    helm.drawHead(PX + 56, PY + 66, 5, sel.id);
    text(sel.name, PX + 16, PY + 130, 11, sel.owned ? '#f0cd7c' : '#8b93a6');
    text(sel.note, PX + 16, PY + 148, 7, '#9aa3b2');
    text(sel.owned ? (helm.equipped === sel.id ? 'EQUIPPED' : 'OWNED') : 'LOCKED',
      PX + 16, PY + 164, 7, sel.owned ? '#7fd2a0' : '#6f7a90');
    text(sel.owned ? (TOUCH ? 'TAP IT TO WEAR IT' : 'ENTER OR CLICK TO WEAR IT') : sel.note2.toUpperCase(),
      PX + 16, PY + 178, 6, sel.owned ? '#5f6879' : '#ffd76a');
    text('THE HELMET IS WORN IN EVERY RUN AND EVERY EVENT.', PX + 16, PY + 204, 6, '#5f6879');

    for (let i = 0; i < list.length; i++) {
      const b = knightCell(i);
      const it = list[i];
      const on = i === knightSel;
      const worn = helm.equipped === it.id;
      rect(b.x, b.y, b.w, b.h, on ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
      rect(b.x, b.y, b.w, 1, on ? '#e8bd63' : 'rgba(255,255,255,0.08)');
      helm.drawHead(b.x + 10, b.y + 24, 2.3, it.id);
      text(it.name, b.x + 56, b.y + 10, 7, it.owned ? '#e8edf7' : '#6f7a90');
      text(worn ? 'WORN' : it.owned ? 'OWNED' : 'LOCKED', b.x + 56, b.y + 24, 6,
        worn ? '#e8bd63' : it.owned ? '#7fd2a0' : '#5f6879');
      if (it.id === 'thorns' && !it.owned) {
        text(helm.bosses.length + ' / ' + helm.totalBosses + ' BOSSES', b.x + 10, b.y + 60, 6, '#ffd76a');
      }
    }
  }

  function drawUnlocks() {
    pageHead('UNLOCKS', 'WHAT THIS BROWSER HAS EARNED · KEPT BETWEEN VISITS');
    const helm = window.__helmets;
    const list = helmetList();
    const runs = (window.__runs && window.__runs.count) || 0;
    const save = window.__save ? window.__save.info() : null;
    const bosses = helm ? helm.bosses.length : 0;
    const total = helm ? helm.totalBosses : LEVELS.length;
    const owned = helm ? helm.owned.length : 0;

    text('HELMETS', PX + 18, PY + 58, 8, '#f0cd7c');
    let y = PY + 78;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      rect(PX + 16, y - 6, 352, 24, i % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)');
      if (helm) helm.drawHead(PX + 24, y - 4, 1.5, it.id);
      text(it.name, PX + 62, y, 8, it.owned ? '#e8edf7' : '#6f7a90');
      text(it.owned ? 'OWNED' : 'LOCKED', PX + 192, y + 1, 6, it.owned ? '#7fd2a0' : '#5f6879');
      text(it.owned ? it.note : it.note2, PX + 236, y + 1, 6, it.owned ? '#8b93a6' : '#6f7a90');
      y += 25;
    }

    const rx = PX + 392;
    text('THE RECORD', rx, PY + 58, 8, '#f0cd7c');
    const rows = [
      ['HELMETS OWNED', owned + ' / ' + list.length],
      ['BOSSES BEATEN', bosses + ' / ' + total],
      ['RUNS STARTED', String(runs)],
      ['CROWN OF THORNS', bosses >= total ? 'UNLOCKED' : (total - bosses) + ' TO GO'],
      ['SAVED GAME', save ? 'LEVEL ' + (save.level + 1) + '  ·  ' + save.gold + ' GOLD' : 'NONE']
    ];
    let ry = PY + 78;
    for (const r of rows) {
      text(r[0], rx, ry, 7, '#8b93a6');
      text(r[1], PX + PW - 18, ry, 6, '#e8edf7', 'right');
      rect(rx, ry + 12, PX + PW - 18 - rx, 1, 'rgba(120,132,156,0.14)');
      ry += 22;
    }
    text('SAVES AT EACH LEVEL AND AT AN EMBER · S ON THE PAUSE SCREEN', PX + 18, PY + PH - 42, 7, '#7b8497');
    text('EVENT HELMETS COME FROM THE RIFT, THE PAST, THE HUNTER AND VALHALLA.',
      PX + 18, PY + PH - 30, 7, '#8b93a6');
  }

  // ---------------------------------------------------------------- pages
  function pageHead(title, sub) {
    frame(PX, PY, PW, PH);
    text(title, PX + 18, PY + 10, 24, '#f0cd7c');
    text(sub, PX + 18, PY + 38, 7, '#7b8497');
    rect(PX + 16, PY + 48, PW - 32, 1, 'rgba(232,189,99,0.3)');
    // back button
    rect(PX + PW - 82, PY + 6, 66, 24, 'rgba(232,189,99,0.12)');
    rect(PX + PW - 82, PY + 6, 66, 1, 'rgba(232,189,99,0.45)');
    text('BACK', PX + PW - 49, PY + 13, 9, '#e8bd63', 'center');
    text(TOUCH ? 'TAP BACK TO CLOSE' : 'ESC / BACKSPACE CLOSE  ·  LEFT / RIGHT NEXT PAGE',
      PX + 18, PY + PH - 16, 7, '#5f6879');
  }

  function drawWeapons() {
    pageHead('WEAPONS', WEAPON_BASE.length + ' MELEE TYPES  ·  FIVE RARITIES  ·  GUNS COME FROM EVENTS ONLY');
    const rows = Math.ceil(WEAPON_BASE.length / 2);
    const colW = 286;
    for (let i = 0; i < WEAPON_BASE.length; i++) {
      const w = WEAPON_BASE[i];
      const col = Math.floor(i / rows);
      const row = i % rows;
      const x = PX + 16 + col * (colW + 12);
      const y = PY + 58 + row * 20;
      rect(x, y - 4, colW, 18, row % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)');
      text(w.name.toUpperCase(), x + 8, y, 9, '#e8edf7');
      text('DMG ' + w.dmg, x + 150, y + 1, 7, '#ffd76a');
      text('SPD ' + w.spd.toFixed(2), x + 190, y + 1, 7, '#9aa3b2');
      text('RCH ' + w.reach.toFixed(2), x + 232, y + 1, 7, '#9aa3b2');
    }
    const y = PY + 58 + rows * 20 + 8;
    rect(PX + 16, y, PW - 32, 1, 'rgba(120,132,156,0.18)');
    text('RARITY MULTIPLIES DAMAGE', PX + 18, y + 14, 8, '#7b8497');
    for (let i = 0; i < RARITY.length; i++) {
      const rx = PX + 18 + i * 112;
      rect(rx, y + 24, 3, 3, RARITY[i].color);
      text(RARITY[i].name.toUpperCase() + ' ×' + RARITY[i].mult.toFixed(2), rx + 9, y + 22, 8, RARITY[i].color);
    }
    text('YOU START WITH THE CHIPPED BLADE: DAMAGE 6.', PX + 18, y + 44, 7, '#8b93a6');
    text('A DROP IS ONE TYPE AT ONE RARITY. GEAR IS NEVER LOST ON DEATH.', PX + 18, y + 54, 7, '#8b93a6');
  }

  function drawEnemies() {
    pageHead('ENEMIES', 'FOUR KINDS ROAM THE LEVELS');
    const ids = ['husk', 'cultist', 'bat', 'brute'];
    let y = PY + 62;
    for (const id of ids) {
      const e = ENEMY_TYPES[id];
      rect(PX + 18, y - 6, PW - 36, 46, 'rgba(255,255,255,0.04)');
      rect(PX + 18, y - 6, 2, 46, '#e8bd63');
      text(id.toUpperCase(), PX + 30, y, 14, '#f0cd7c');
      text('HP ' + e.hp, PX + 230, y + 2, 8, '#ff9a6a');
      text('DAMAGE ' + e.dmg, PX + 300, y + 2, 8, '#ff9a6a');
      text('SPEED ' + e.speed, PX + 400, y + 2, 8, '#9aa3b2');
      text('GOLD ' + e.gold, PX + 492, y + 2, 8, '#ffd76a');
      text(ENEMY_NOTE[id], PX + 30, y + 18, 7, '#8b93a6');
      y += 54;
    }
    text('EVERY LEVEL ADDS +9% DAMAGE AND +2% SPEED TO THEM. THE LAST LEVEL IS 3× HARDER THAN THE FIRST.',
      PX + 18, y + 16, 7, '#8b93a6');
  }

  function drawBosses() {
    pageHead('BOSSES', '13 LEVELS · ONE BOSS AT THE END OF EACH');
    let y = PY + 60;
    for (let i = 0; i < LEVELS.length; i++) {
      const b = LEVELS[i].boss;
      rect(PX + 16, y - 4, PW - 32, 15, i % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)');
      text(String(i + 1).padStart(2, '0'), PX + 22, y, 8, '#6f7a90');
      text(b.name.toUpperCase(), PX + 46, y, 8, i === LEVELS.length - 1 ? '#ffd76a' : '#e8edf7');
      text(AI_NAME[b.ai] || b.ai.toUpperCase(), PX + 330, y, 7, '#8b93a6');
      text('HP ' + b.hp, PX + 452, y, 7, '#ff9a6a');
      text('DMG ' + b.dmg, PX + 528, y, 7, '#ff9a6a');
      y += 15;
    }
    text('EACH BOSS HAS A WIND-UP FLASH BEFORE IT STRIKES. ROLL THROUGH IT, THEN HIT BACK.',
      PX + 18, PY + PH - 30, 7, '#8b93a6');
  }

  function drawFriends() {
    pageHead('FRIENDS', 'WHO KEEPS YOU ALIVE');
    const rows = [
      ['THE VIGIL KEEPER', 'YOU. THE ONE WHO KEEPS GETTING UP.', 'DIE AND YOUR GEAR WAITS WHERE YOU FELL.'],
      ['THE EMBER', 'A LIT WAYPOINT IN EACH LEVEL.', 'IT REFILLS YOUR FLASKS: THREE OF 48 HP.'],
      ['THE CHEST', 'THREE PER LEVEL, FREE TO OPEN.', 'GEAR AND GOLD, IF YOU LIVE TO REACH THEM.'],
      ['YOUR CORPSE', 'YOUR OLD BODY, LYING WHERE YOU DIED.', 'WALK TO IT AND TAKE EVERY ITEM BACK.']
    ];
    let y = PY + 66;
    for (const r of rows) {
      rect(PX + 18, y - 9, PW - 36, 52, 'rgba(255,255,255,0.04)');
      rect(PX + 18, y - 9, 2, 52, '#7fd2a0');
      text(r[0], PX + 30, y, 14, '#b8ecc9');
      text(r[1], PX + 30, y + 18, 8, '#c3cad8');
      text(r[2], PX + 30, y + 31, 8, '#8b93a6');
      y += 58;
    }
    text('THESE ARE THE ONLY FRIENDS THE VIGIL OFFERS. NOTHING IS EVER TAKEN FROM YOU FOR GOOD.',
      PX + 18, PY + PH - 30, 7, '#8b93a6');
  }

  function drawControls() {
    pageHead('CONTROLS', 'YOUR CURRENT KEYS');
    const binds = (window.__keys && window.__keys.binds) ? window.__keys.binds : null;
    const name = (window.__keys && window.__keys.name) ? window.__keys.name : (c => c);
    const rows = [
      ['left', 'MOVE LEFT'], ['right', 'MOVE RIGHT'], ['jump', 'JUMP'],
      ['light', 'LIGHT ATTACK'], ['heavy', 'HEAVY ATTACK'], ['roll', 'DODGE ROLL'],
      ['cast', 'CAST SPELL'], ['flask', 'DRINK FLASK'], ['interact', 'INTERACT'],
      ['build', 'ARMAMENTS'], ['pause', 'PAUSE']
    ];
    for (let i = 0; i < rows.length; i++) {
      const col = i < 6 ? 0 : 1;
      const row = i < 6 ? i : i - 6;
      const lx = PX + 40 + col * 290;
      const ry = PY + 68 + row * 26;
      rect(lx - 12, ry - 5, 260, 21, 'rgba(255,255,255,0.04)');
      text(rows[i][1], lx, ry, 9, '#c3cad8');
      const key = binds ? name(binds[rows[i][0]]) : '—';
      text(key, lx + 236, ry, 9, '#e8bd63', 'right');
    }
    text('CHANGE THESE DURING A RUN: PAUSE, THEN PRESS C.', PX + 18, PY + PH - 42, 7, '#8b93a6');
    text(TOUCH ? 'ON A PHONE, THE SCREEN BUTTONS DO ALL OF THIS.' : 'AN XBOX CONTROLLER ALSO WORKS: A JUMP, X ATTACK, B ROLL, Y HEAVY, START PAUSE.',
      PX + 18, PY + PH - 30, 7, '#8b93a6');
  }

  function drawPage() {
    if (page === 'knight') drawKnight();
    else if (page === 'unlocks') drawUnlocks();
    else if (page === 'weapons') drawWeapons();
    else if (page === 'enemies') drawEnemies();
    else if (page === 'bosses') drawBosses();
    else if (page === 'friends') drawFriends();
    else if (page === 'controls') drawControls();
    else page = null;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  const baseRender = render;

  update = function (dt) {
    const g = GAME;
    if (g.mode === 'title') {
      handleInput();
      // a row can start a run or load a save: let the next frame play it
      if (g.mode !== 'title') {
        const el = document.body;
        if (el && el.dataset) el.dataset.mode = g.mode;
        endFrameInput();
        return;
      }
      // the base loop would start the game on Enter, so run only its clock here
      g.time += dt;
      if (noticeT > 0) { noticeT -= dt; if (noticeT < 0) noticeT = 0; }
      if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
      endFrameInput();
      const bodyEl = document.body;
      if (bodyEl && bodyEl.dataset && bodyEl.dataset.mode !== 'title') bodyEl.dataset.mode = 'title';
      return;
    }
    if (page) page = null;   // left the menu: drop any open page
    baseUpdate(dt);
  };

  render = function () {
    baseRender();
    if (GAME.mode !== 'title') return;
    if (page) drawPage();
    else drawMenu();
  };

  window.__menu = { menu: MENU, get sel() { return sel; }, get page() { return page; }, open: openPage };
})();
