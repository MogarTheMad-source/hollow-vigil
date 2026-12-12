'use strict';

/* Hollow Vigil — visual layer, part 3: screens. */

// ---------------------------------------------------------------- title
function hvTitleHero(cx, baseY, accent, t) {
  const sway = Math.sin(t * 1.6) * 1.4;
  // cape
  for (let r = 0; r < 30; r++) {
    const off = Math.round((sway * (r / 29)) * 2);
    const w = r < 8 ? 8 : 9 - Math.floor((r - 8) / 10);
    rect(cx - 14 + off, baseY - 38 + r, w, 2, r % 4 === 0 ? '#2a3145' : '#20263a');
  }
  // legs
  rect(cx - 6, baseY - 18, 6, 16, '#3c4460');
  rect(cx + 2, baseY - 18, 6, 16, '#333b52');
  rect(cx - 8, baseY - 4, 10, 4, '#171b26');
  rect(cx + 2, baseY - 4, 10, 4, '#171b26');
  // torso
  rect(cx - 11, baseY - 42, 22, 26, '#8f9ab4');
  rect(cx - 11, baseY - 42, 22, 4, '#c3ccdf');
  rect(cx - 11, baseY - 22, 22, 6, '#5c6684');
  rect(cx - 10, baseY - 30, 20, 2, 'rgba(255,255,255,0.18)');
  rect(cx - 3, baseY - 26, 6, 7, accent);
  rect(cx - 4, baseY - 24, 8, 2, '#1a1d27');
  // pauldrons
  rect(cx - 17, baseY - 44, 9, 10, '#6b7694');
  rect(cx - 17, baseY - 44, 9, 2, '#a8b3cc');
  rect(cx + 8, baseY - 44, 9, 10, '#6b7694');
  rect(cx + 8, baseY - 44, 9, 2, '#a8b3cc');
  // helm
  rect(cx - 8, baseY - 56, 16, 15, '#9aa5bd');
  rect(cx - 8, baseY - 56, 16, 3, '#c9d2e2');
  rect(cx - 6, baseY - 48, 12, 4, '#0c0f16');
  rect(cx + 1, baseY - 48, 4, 4, accent);
  rect(cx + 8, baseY - 50, 2, 7, '#6b7694');
  // crest
  rect(cx - 2, baseY - 63, 6, 7, accent);
  rect(cx - 9, baseY - 61, 9, 3, accent);
  rect(cx - 13, baseY - 59, 6, 2, hvRgba(accent, 0.6));
  // sword planted point-down
  rect(cx + 15, baseY - 34, 3, 34, '#dfe7f6');
  rect(cx + 15, baseY - 34, 1, 34, '#ffffff');
  rect(cx + 10, baseY - 36, 13, 3, '#8a6b3c');
  rect(cx + 14, baseY - 8, 5, 8, '#6f7a94');
  hvGlow(cx + 16, baseY - 20, 26, accent, 0.16);
}

function drawTitle(g) {
  const t = g.time;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#05060b');
  sky.addColorStop(0.45, '#111322');
  sky.addColorStop(0.8, '#1b1826');
  sky.addColorStop(1, '#0a0a11');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // stars
  for (let i = 0; i < 90; i++) {
    const r1 = hvRand(i, 3), r2 = hvRand(i, 13), r3 = hvRand(i, 29);
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.2 + i));
    ctx.globalAlpha = 0.12 + tw * 0.5 * (0.4 + r3 * 0.6);
    rect(r1 * W, r2 * 210, r3 > 0.9 ? 2 : 1, r3 > 0.9 ? 2 : 1, '#e8f0ff');
  }
  ctx.globalAlpha = 1;

  // moon
  const mx = 566, my = 56;
  hvGlow(mx, my, 150, '#e8bd63', 0.10);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#e9d9a8';
  ctx.beginPath();
  ctx.arc(mx, my, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#b9a878';
  ctx.beginPath();
  ctx.arc(mx - 9, my - 7, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // cathedral skyline, three depths
  for (let layer = 0; layer < 3; layer++) {
    const baseY = 268 - layer * 14;
    const col = ['#0d0f18', '#12141f', '#191c29'][layer];
    const accentCol = ['#191c29', '#222637', '#2c3145'][layer];
    for (let i = 0; i < 9; i++) {
      const r1 = hvRand(i + layer * 31, 7), r2 = hvRand(i + layer * 17, 11);
      const x = i * 78 - 30 + Math.round(r1 * 24);
      const w = 34 + Math.round(r2 * 26);
      const h = 90 + Math.round(r1 * 90) + layer * 10;
      rect(x, baseY - h, w, h, col);
      // arched roof
      for (let s = 0; s < 10; s++) {
        const inset = Math.round((s / 10) * (w / 2 - 2));
        rect(x + inset, baseY - h - s * 2, w - inset * 2, 2, col);
      }
      // spire
      if (r2 > 0.55) {
        rect(x + w / 2 - 2, baseY - h - 34, 4, 34, accentCol);
        rect(x + w / 2 - 1, baseY - h - 42, 2, 8, accentCol);
      }
      // lit windows
      for (let wy = baseY - h + 32; wy < baseY - 16; wy += 22) {
        const lit = hvRand(i * 13 + wy, layer) > 0.55;
        rect(x + 8, wy, 5, 9, lit ? hvRgba('#e8bd63', 0.5) : '#080a11');
        if (w > 46) rect(x + w - 13, wy, 5, 9, hvRand(i + wy, 5) > 0.6 ? hvRgba('#e8bd63', 0.38) : '#080a11');
      }
    }
    // fog between layers
    const fog = ctx.createLinearGradient(0, baseY - 80, 0, baseY + 30);
    fog.addColorStop(0, 'rgba(20,22,34,0)');
    fog.addColorStop(1, 'rgba(20,22,34,0.55)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, baseY - 80, W, 110);
  }

  // ground
  rect(0, 296, W, H - 296, '#0b0d14');
  rect(0, 296, W, 2, '#232838');
  for (let x = 0; x < W; x += 34) {
    rect(x, 298, 1, H - 298, 'rgba(255,255,255,0.03)');
  }
  rect(0, 330, W, H - 330, '#080a10');

  // rising embers
  for (let i = 0; i < 26; i++) {
    const r1 = hvRand(i, 41), r2 = hvRand(i, 53);
    const x = r1 * W + Math.sin(t * 0.8 + i) * 8;
    const y = 300 - ((t * (14 + r2 * 18) + i * 40) % 320);
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 2 + i));
    rect(x, y, 1, 2, i % 3 === 0 ? '#ffd76a' : '#ff9a4d');
  }
  ctx.globalAlpha = 1;

  hvTitleHero(474, 300, '#e8bd63', t);
  hvGlow(474, 290, 96, '#e8bd63', 0.08);

  // title
  const titleY = 62;
  text('HOLLOW VIGIL', W / 2 + 1, titleY + 2, 42, 'rgba(0,0,0,0.7)', 'center');
  text('HOLLOW VIGIL', W / 2, titleY, 42, '#f0cd7c', 'center');
  // underline flourish
  const tw = textWidth('HOLLOW VIGIL', 42);
  rect(W / 2 - tw / 2, titleY + 40, tw, 1, 'rgba(232,189,99,0.55)');
  rect(W / 2 - 3, titleY + 38, 6, 5, '#e8bd63');
  hvGlow(W / 2, titleY + 20, 200, '#e8bd63', 0.05);

  text('A 64-BIT SOULS-LIKE SIDE-SCROLLER', W / 2, 116, 14, '#aeb8cc', 'center');
  // the menu panel covers the middle of the screen, so this line sits below it
  text('13 LEVELS · 13 BOSSES · EVERY DEATH LEAVES YOUR GEAR BEHIND', W / 2, 340, 7, '#6f7a90', 'center');

  // the menu (js/menu.js) fills the lower left of this screen
}

// ---------------------------------------------------------------- pause
function drawPause(g) {
  rect(0, 0, W, H, 'rgba(4,5,9,0.84)');
  const px = 58, py = 40, pw = W - 116, ph = H - 80;
  rect(px, py, pw, ph, 'rgba(9,11,17,0.96)');
  rect(px, py, pw, 1, 'rgba(232,189,99,0.55)');
  rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.8)');
  rect(px, py, 1, ph, 'rgba(232,189,99,0.2)');
  rect(px + pw - 1, py, 1, ph, 'rgba(232,189,99,0.2)');
  for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');

  text('PAUSED', W / 2, py + 18, 28, '#f0cd7c', 'center');
  rect(W / 2 - 40, py + 50, 80, 1, 'rgba(232,189,99,0.35)');

  const lines = TOUCH_UI ? [
    ['MOVE', 'LEFT PAD', 'JUMP', 'JUMP BUTTON'],
    ['ATTACK', 'ATTACK', 'ROLL', 'ROLL BUTTON'],
    ['CAST', 'CAST', 'FLASK', 'FLASK BUTTON'],
    ['USE', 'CHESTS / EMBER', 'MENU', 'ARMAMENTS']
  ] : [
    ['A / D', 'MOVE', 'SPACE', 'JUMP'],
    ['J', 'LIGHT ATTACK', 'K', 'HEAVY ATTACK'],
    ['SHIFT', 'DODGE ROLL', 'F', 'CAST SPELL'],
    ['Q', 'DRINK FLASK', 'E', 'INTERACT'],
    ['TAB', 'ARMAMENTS', 'ESC', 'RESUME']
  ];
  for (let i = 0; i < lines.length; i++) {
    const ry = py + 60 + i * 15;
    text(lines[i][0], px + 28, ry, 7, '#e8bd63');
    text(lines[i][1], px + 82, ry, 7, '#98a2b8');
    text(lines[i][2], px + 226, ry, 7, '#e8bd63');
    text(lines[i][3], px + 280, ry, 7, '#98a2b8');
  }

  const noteY = py + 60 + lines.length * 15 + 10;
  rect(px + 20, noteY - 6, pw - 40, 1, 'rgba(120,132,156,0.2)');
  text('DIE AND YOUR GEAR DROPS WHERE YOU FALL.', px + 28, noteY, 7, '#8b93a6');
  text('WALK BACK TO THAT SPOT TO RECLAIM EVERY ITEM — NOTHING IS LOST.', px + 28, noteY + 11, 7, '#8b93a6');

  if (g.corpses.length) {
    const cy = noteY + 30;
    text('LOST GEAR', px + 28, cy, 7, '#ff9a6a');
    for (let i = 0; i < Math.min(4, g.corpses.length); i++) {
      const c = g.corpses[g.corpses.length - 1 - i];
      text('LEVEL ' + (c.level + 1) + '  ·  ' + c.items.length + ' ITEMS  ·  ' + c.gold + ' GOLD', px + 28, cy + 12 + i * 11, 7, '#9aa3b2');
    }
  }

  if (Math.floor(g.time * 2) % 2 === 0) {
    text(TOUCH_UI ? 'TAP II TO RESUME' : 'PRESS ESC TO RESUME', W / 2, py + ph - 26, 7, '#e8bd63', 'center');
  }
}

// ---------------------------------------------------------------- armaments
function drawBuild(g) {
  const run = g.run;
  rect(0, 0, W, H, 'rgba(4,5,9,0.9)');
  const px = 20, py = 12, pw = W - 40, ph = H - 24;
  rect(px, py, pw, ph, 'rgba(10,12,18,0.97)');
  rect(px, py, pw, 1, 'rgba(232,189,99,0.55)');
  rect(px, py + ph - 1, pw, 1, 'rgba(0,0,0,0.85)');
  for (const [cx, cy] of [[px, py], [px + pw - 3, py], [px, py + ph - 3], [px + pw - 3, py + ph - 3]]) rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');

  text('ARMAMENTS', px + 18, py + 12, 28, '#f0cd7c');
  text(TOUCH_UI ? 'TAP A ROW TO EQUIP' : 'CLICK OR 1-9 TO EQUIP  ·  TAB / ESC CLOSE', px + pw - 18, py + 34, 7, '#7b8497', 'right');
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
      text(it.name.toUpperCase(), px + 26, cy + 13, 14, itemColor(it));
      text(itemDesc(it), px + 26, cy + 29, 7, '#8b93a6');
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

  // inventory
  const perPage = 10;
  const list = run.inventory;
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  const ix = 316;
  text('INVENTORY', ix, 58, 14, '#c9d2e4');
  text('(' + list.length + ')', ix + 106, 62, 7, '#6f7a90');
  text('PAGE ' + (g.buildPage + 1) + '/' + pages, 540, 60, 7, '#7b8497', 'right');
  rect(548, 52, 26, 22, g.buildPage > 0 ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
  text('<', 561, 58, 14, g.buildPage > 0 ? '#f0cd7c' : '#3b4152', 'center');
  rect(578, 52, 26, 22, g.buildPage < pages - 1 ? 'rgba(232,189,99,0.16)' : 'rgba(255,255,255,0.03)');
  text('>', 591, 58, 14, g.buildPage < pages - 1 ? '#f0cd7c' : '#3b4152', 'center');
  rect(ix - 4, 76, 288, 1, 'rgba(120,132,156,0.22)');

  let hovered = null;
  for (let i = 0; i < perPage; i++) {
    const it = list[g.buildPage * perPage + i];
    const y = 78 + i * 20;
    const hover = mouse.x > ix - 4 && mouse.x < 600 && mouse.y > y - 4 && mouse.y < y + 15;
    if (hover) {
      rect(ix - 4, y - 4, 288, 19, 'rgba(232,189,99,0.10)');
      rect(ix - 4, y - 4, 1, 19, 'rgba(232,189,99,0.55)');
      if (it) hovered = it;
    }
    if (!it) continue;
    const equipped = run.equipped[it.kind] === it;
    const gx = ix + 3, gy = y + 6;
    rect(gx, gy, 3, 3, itemColor(it));
    rect(gx + 1, gy - 1, 1, 5, itemColor(it));
    text(String(i + 1), ix + 12, y + 3, 7, '#5c6478');
    text(it.name.toUpperCase(), ix + 24, y, 14, itemColor(it));
    if (equipped) text('EQUIPPED', 596, y + 4, 7, '#7fd2a0', 'right');
  }

  // rarity legend + hover detail
  text('RARITY', ix, 288, 7, '#6f7a90');
  for (let i = 0; i < RARITY.length; i++) {
    rect(ix + 44 + i * 44, 290, 3, 3, RARITY[i].color);
    text(RARITY[i].name.toUpperCase(), ix + 50 + i * 44, 288, 7, RARITY[i].color);
  }
  if (hovered) text(itemDesc(hovered), ix, 304, 7, '#c9d2e4');
}

// ---------------------------------------------------------------- death
function drawDeath(g) {
  const t = g.time;
  rect(0, 0, W, H, 'rgba(10,1,2,0.86)');
  hvGlow(W / 2, 118, 220, '#b32d2d', 0.14);
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  const pulse = 0.75 + Math.sin(t * 2.2) * 0.25;
  ctx.globalAlpha = pulse;
  text('YOU DIED', W / 2 + 2, 96 + 2, 42, 'rgba(0,0,0,0.8)', 'center');
  ctx.globalAlpha = 1;
  text('YOU DIED', W / 2, 96, 42, '#b8342f', 'center');
  hvGlow(W / 2, 116, 150, '#b8342f', 0.10);

  const tw = textWidth('YOU DIED', 42);
  rect(W / 2 - tw / 2 - 10, 142, tw + 20, 1, 'rgba(180,60,60,0.4)');

  const last = g.corpses[g.corpses.length - 1];
  if (last) {
    text('YOUR GEAR LIES IN', W / 2, 158, 7, '#a87c7c', 'center');
    text(LEVELS[last.level].name.toUpperCase(), W / 2, 172, 21, '#e8b4b4', 'center');
    text('LEVEL ' + (last.level + 1) + '  ·  ' + last.items.length + ' ITEMS  ·  REACH IT TO RECLAIM EVERYTHING', W / 2, 200, 7, '#9aa3b2', 'center');
  }
  text('BOONS KEPT  +' + g.run.boons.dmg + ' DMG  ·  +' + g.run.boons.hp + ' HP', W / 2, 220, 7, '#ffd76a', 'center');

  if (g.deadT > 0.9 && Math.floor(t * 2) % 2 === 0) {
    text(TOUCH_UI ? 'TAP TO RISE AGAIN' : 'PRESS ENTER TO RISE AGAIN', W / 2, 262, 14, '#e8bd63', 'center');
  }
}

// ---------------------------------------------------------------- victory
function hvPlayClock(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? (h + 'H ' + String(m).padStart(2, '0') + 'M') : (m + 'M');
}

function drawWin(g) {
  const t = g.time;
  const ng = (window.__ng && window.__ng.state) ? window.__ng.state() : { level: 0, clears: 0, unlocked: 0, bosses: 0 };
  const next = ng.level + 1;
  const nextMult = Math.pow(1.03, next);
  const nextBonus = Math.min(0.03, next * 0.005);
  const ev = (window.__ng && window.__ng.eventStats) ? window.__ng.eventStats() : { seen: 0, rare: 0, legendary: 0 };
  let play = 0;
  try { play = (window.__save && window.__save.playtime) ? window.__save.playtime() : 0; } catch (e) { play = 0; }
  let written = 0;
  try { written = (window.__journal && window.__journal.found) || 0; } catch (e) { written = 0; }

  rect(0, 0, W, H, 'rgba(10,8,2,0.9)');
  hvGlow(W / 2, 90, 260, '#ffd76a', 0.12);
  for (let i = 0; i < 40; i++) {
    const r1 = hvRand(i, 61), r2 = hvRand(i, 71);
    const x = r1 * W + Math.sin(t * 0.7 + i) * 10;
    const y = H - ((t * (12 + r2 * 20) + i * 30) % (H + 40));
    ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(t * 2 + i));
    rect(x, y, 1, 2, '#ffd76a');
  }
  ctx.globalAlpha = 1;

  text('THE VIGIL ENDS', W / 2, 34, 26, '#f0cd7c', 'center');
  const tw = textWidth('THE VIGIL ENDS', 26);
  rect(W / 2 - tw / 2, 66, tw, 1, 'rgba(232,189,99,0.5)');
  text('THE HOLLOW KING FALLS. THE THRONE IS COLD.', W / 2, 76, 7, '#d8c39a', 'center');

  // left column: the run that just ended. right column: the next cycle.
  const px = 44, py = 94, pw = 552, ph = 126;
  rect(px, py, pw, ph, 'rgba(6,8,13,0.82)');
  rect(px, py, pw, 1, 'rgba(232,189,99,0.45)');
  const left = [
    ['DEATHS', String(g.deaths)],
    ['LEVELS CLEARED', String(LEVEL_TOTAL)],
    ['GOLD', String(g.run.gold)],
    ['GEAR STILL LOST', String(g.corpses.length)],
    ['BOSSES FELLED', String(ng.bosses)],
    ['PLAYTIME', hvPlayClock(play)]
  ];
  const right = [
    ['CAMPAIGNS CLEARED', String(ng.clears)],
    ['CURRENT NEW GAME+', String(ng.level)],
    ['NEXT CYCLE', 'NEW GAME+ ' + next],
    ['BOSS DIFFICULTY', '\u00d7' + nextMult.toFixed(4)],
    ['EVENT CHANCE', '+' + (nextBonus * 100).toFixed(1) + ' POINTS'],
    ['EVENTS DISCOVERED', String(ev.seen)]
  ];
  for (let i = 0; i < left.length; i++) {
    const y = py + 8 + i * 16;
    text(left[i][0], px + 12, y, 6, '#98a2b8');
    text(left[i][1], px + 258, y, 7, '#f0cd7c', 'right');
  }
  for (let i = 0; i < right.length; i++) {
    const y = py + 8 + i * 16;
    text(right[i][0], px + 286, y, 6, '#98a2b8');
    text(right[i][1], px + pw - 12, y, 7, '#f0cd7c', 'right');
  }
  text('RARE EVENTS ' + ev.rare + '   ·   LEGENDARY EVENTS ' + ev.legendary +
    '   ·   JOURNAL ' + written + ' ENTRIES', W / 2, py + ph + 6, 6, '#8b93a6', 'center');

  // the player chooses: another cycle, or the menu. Nothing starts by itself.
  const canPlus = !!(window.__ng && window.__ng.canStart && window.__ng.canStart());
  const plus = { x: 150, y: 234, w: 340, h: 20 };
  const menu = { x: 220, y: 260, w: 200, h: 18 };
  if (canPlus) {
    rect(plus.x, plus.y, plus.w, plus.h, 'rgba(232,189,99,0.16)');
    rect(plus.x, plus.y, plus.w, 1, '#ffd76a');
    text((TOUCH_UI ? 'TAP  ·  ' : 'ENTER  ·  ') + 'BEGIN NEW GAME+ ' + next, W / 2, plus.y + 5, 10, '#ffe6a8', 'center');
  } else {
    text('PRESS ENTER FOR THE MAIN MENU', W / 2, 238, 10, '#e8bd63', 'center');
  }
  rect(menu.x, menu.y, menu.w, menu.h, 'rgba(255,255,255,0.04)');
  rect(menu.x, menu.y, menu.w, 1, 'rgba(255,255,255,0.18)');
  text((TOUCH_UI ? 'TAP  ·  ' : 'ESC  ·  ') + 'MAIN MENU', W / 2, menu.y + 5, 7, '#c3cad8', 'center');
  text('PERMANENT UNLOCKS, GEAR AND THE JOURNAL TRAVEL WITH YOU.', W / 2, 302, 6, '#6f7a90', 'center');
}
