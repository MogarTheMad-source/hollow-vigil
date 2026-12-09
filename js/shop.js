/* Hollow Vigil: the wayfarer's shop.
   After a boss falls there is a 50% chance that a keeper waits by the gate.
   The keeper sells weapons, armor, relics and one extra flask slot for gold.
   Gold comes from kills and chests, so a keeper is a choice, not a gift. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function') return;

  const CHANCE = 0.5;
  const FLASK_PRICE = 40;

  let keeper = null;       // { level, x, y, stock: [...] }
  let idx = 0;             // picked row
  let feedback = '';       // 'NOT ENOUGH GOLD' and friends
  let feedbackT = 0;

  // ---------------------------------------------------------------- layout
  const PX = 96, PY = 30, PW = 448, PH = 300;
  const RX = 110, RW = 420, RY = 76, RH = 40;
  const LEAVE = { x: 398, y: 248, w: 122, h: 24 };

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, color) {
    GAME.banner = { text: t, sub: sub || '', t: 2.8, color: color || '#e8bd63' };
  }

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* ignore */ }
  }

  function rowAt(x, y) {
    const i = Math.floor((y - (RY - 2)) / RH);
    if (i < 0 || i >= 4) return -1;
    if (x < RX || x > RX + RW) return -1;
    if (y < RY - 2 + i * RH || y > RY - 2 + i * RH + RH - 4) return -1;
    return i;
  }

  function overLeave(x, y) {
    return x >= LEAVE.x && x <= LEAVE.x + LEAVE.w && y >= LEAVE.y && y <= LEAVE.y + LEAVE.h;
  }

  // ---------------------------------------------------------------- stock
  function goodItem(g) {
    // the keeper never sells junk: rarity 1 or better
    for (let k = 0; k < 14; k++) {
      const it = makeItem(pick(['weapon', 'weapon', 'armor', 'relic']), g.levelIndex, 0.15);
      if (it.rarity >= 1) return it;
    }
    return makeItem('weapon', g.levelIndex, 0.9);
  }

  function priceOf(it, level) {
    return clamp(20 + it.rarity * 16 + level * 5, 24, 140);
  }

  function makeStock(g) {
    const stock = [];
    for (let k = 0; k < 3; k++) {
      const it = goodItem(g);
      stock.push({ kind: it.kind, item: it, price: priceOf(it, g.levelIndex), sold: false });
    }
    if (!g.run || g.run.maxFlasks < 8) {
      stock.push({
        kind: 'flask', item: null, price: FLASK_PRICE, sold: false,
        name: '+1 MAX FLASK', desc: 'One more flask slot, filled on the spot'
      });
    }
    return stock;
  }

  // one keeper per level: coming back to the shop keeps stock and sold flags
  const keepersByLevel = {};

  function spawnKeeper(g) {
    if (!g || !g.level || !g.level.gate) return null;
    keeper = {
      level: g.levelIndex,
      x: Math.round(g.level.gate.x - 130),
      y: Math.round(g.level.groundY - 44),
      stock: makeStock(g)
    };
    keepersByLevel[g.levelIndex] = keeper;
    return keeper;
  }

  function keeperHere(g) {
    if (!g || !g.level) return null;
    if (keepersByLevel[g.levelIndex]) return keepersByLevel[g.levelIndex];
    return keeper && keeper.level === g.levelIndex ? keeper : null;
  }

  // ---------------------------------------------------------------- buying
  function offerName(o) {
    return o.kind === 'flask' ? o.name : o.item.name;
  }
  function offerDesc(o) {
    return o.kind === 'flask' ? o.desc : itemDesc(o.item);
  }
  function offerColor(o) {
    return o.kind === 'flask' ? '#7fd2a0' : itemColor(o.item);
  }

  function buy(g, i) {
    const k = keeperHere(g);
    if (!k || !k.stock[i]) return;
    const o = k.stock[i];
    if (o.sold) { feedback = 'SOLD'; feedbackT = 1.6; say('miss'); return; }
    if (!g.run || g.run.gold < o.price) { feedback = 'NOT ENOUGH GOLD'; feedbackT = 1.8; say('miss'); return; }
    g.run.gold -= o.price;
    o.sold = true;
    feedback = o.kind === 'flask' ? '+1 FLASK' : 'BOUGHT ' + o.item.name.toUpperCase();
    feedbackT = 2;
    if (o.kind === 'flask') {
      g.run.maxFlasks = Math.min(8, g.run.maxFlasks + 1);
      g.run.flasks = g.run.maxFlasks;
    } else {
      g.run.inventory.push(o.item);
    }
    banner(feedback, o.kind === 'flask' ? 'FLASKS ' + g.run.maxFlasks : offerDesc(o), offerColor(o));
    try { spark(g, k.x + 6, k.y + 10, 16, offerColor(o), 110, 0.6); } catch (e) { /* ignore */ }
    say('pickup');
  }

  function openShop(g) {
    if (!keeperHere(g)) return false;
    g.mode = 'shop';
    idx = 0;
    feedback = '';
    feedbackT = 0;
    setBody('shop');
    say('cast');
    return true;
  }

  function closeShop(g) {
    g.mode = 'play';
    setBody('play');
    say('miss');
  }

  // ---------------------------------------------------------------- drawing
  function drawKeeper(g, k, prompt) {
    const x = Math.round(k.x), y = Math.round(k.y);
    const bob = Math.sin(g.time * 2.1) * 1.4;

    // warm light and shadow
    try { hvShadowBlob(x + 7, y + 42, 15, 3, 0.34); } catch (e) { /* ignore */ }
    try { hvGlow(x + 7, y + 12, 54, '#ffcf7a', 0.16); } catch (e) { /* ignore */ }

    // pack behind the shoulders
    rect(x - 4, y + 8, 6, 13, '#2f2a22');
    rect(x - 4, y + 8, 6, 1, '#4a4133');
    rect(x - 3, y + 10, 4, 1, '#6b5a3c');

    // long cloak
    for (let r = 0; r < 24; r++) {
      const w = r < 6 ? 12 : 14 + Math.floor(r / 8) * 2;
      rect(x + 7 - w / 2, y + 16 + r, w, 1, r % 5 === 0 ? '#2a2e3c' : '#21242f');
    }
    rect(x, y + 16, 14, 1, '#3a3f52');
    // hem trim
    rect(x + 1, y + 38, 12, 2, '#3a2f1f');
    rect(x + 2, y + 36, 10, 1, '#8a6b3c');

    // hood
    rect(x + 2, y + 2, 10, 12, '#2c3140');
    rect(x + 2, y + 2, 10, 1, '#464d63');
    rect(x + 1, y + 5, 1, 7, '#242836');
    rect(x + 12, y + 5, 1, 7, '#242836');
    // face in shadow, two calm eyes
    rect(x + 4, y + 7, 6, 5, '#0b0d13');
    rect(x + 5, y + 9, 1, 1, '#ffd88a');
    rect(x + 8, y + 9, 1, 1, '#ffd88a');
    // hood tip
    rect(x + 4, y + 0, 5, 2, '#2c3140');
    rect(x + 5, y - 2, 3, 2, '#2c3140');

    // arm holding the lantern out
    rect(x + 13, y + 18, 5, 2, '#3a3f52');
    rect(x + 16, y + 20, 1, 5, '#5a4a32');
    const lx = x + 15, ly = y + 24 + bob;
    rect(lx + 1, ly - 2, 1, 3, '#6a5a3a');
    rect(lx, ly + 1, 4, 6, '#ffb35c');
    rect(lx + 1, ly + 2, 2, 4, '#fff6d8');
    try { hvGlow(lx + 2, ly + 4, 22, '#ffcf7a', 0.34); } catch (e) { /* ignore */ }
    rect(lx, ly + 7, 4, 1, '#6a5a3a');

    // a small stall post with a hanging sign, so the keeper reads as a trader
    rect(x - 10, y - 6, 2, 46, '#3a2d20');
    rect(x - 21, y - 6, 12, 8, '#4a3423');
    rect(x - 21, y - 6, 12, 1, '#7d5228');
    rect(x - 18, y - 3, 6, 1, '#e8bd63');

    if (prompt) {
      const s = TOUCH_UI ? 'USE · TRADE' : 'E · TRADE';
      const w = typeof textWidth === 'function' ? textWidth(s, 7) : 60;
      rect(x + 7 - w / 2 - 4, y - 30, w + 8, 13, 'rgba(6,8,12,0.8)');
      rect(x + 7 - w / 2 - 4, y - 30, w + 8, 1, '#ffd76a');
      text(s, x + 7, y - 27, 7, '#ffe6b0', 'center');
    }
  }

  function drawShop(g) {
    const k = keeperHere(g);
    if (!k) { closeShop(g); return; }
    const run = g.run;
    if (!run) return;

    rect(0, 0, W, H, 'rgba(4,6,10,0.82)');
    panel(PX, PY, PW, PH);
    rect(PX, PY, PW, 1, 'rgba(232,189,99,0.55)');
    rect(PX, PY, 1, PH, 'rgba(232,189,99,0.22)');
    rect(PX + PW - 1, PY, 1, PH, 'rgba(232,189,99,0.22)');
    for (const [cx, cy] of [[PX, PY], [PX + PW - 3, PY], [PX, PY + PH - 3], [PX + PW - 3, PY + PH - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }

    text("WAYFARER'S WARES", PX + 18, PY + 12, 18, '#f0cd7c');
    text('LEVEL ' + (g.levelIndex + 1) + ' KEEPER', PX + 18, PY + 34, 7, '#8b93a6');
    text(run.gold + ' GOLD', PX + PW - 18, PY + 14, 10, '#e8bd63', 'right');
    rect(PX + 16, PY + 44, PW - 32, 1, 'rgba(232,189,99,0.28)');

    for (let i = 0; i < 4; i++) {
      const o = k.stock[i];
      const y = RY + i * RH;
      if (!o) break;
      const on = i === idx;
      rect(RX, y - 2, RW, RH - 4, on ? 'rgba(232,189,99,0.13)' : 'rgba(255,255,255,0.03)');
      if (on) rect(RX, y - 2, 2, RH - 4, '#e8bd63');
      rect(RX + 8, y + 4, 3, 26, offerColor(o));

      text((on ? '> ' : '') + offerName(o).toUpperCase(), RX + 18, y + 5, 10, o.sold ? '#5f6879' : offerColor(o));
      text(offerDesc(o), RX + 18, y + 20, 7, o.sold ? '#4a5266' : '#8b93a6');

      const price = o.sold ? 'SOLD' : o.price + ' GOLD';
      const pc = o.sold ? '#5f6879' : run.gold >= o.price ? '#e8bd63' : '#b3543f';
      text(price, RX + RW - 12, y + 9, 9, pc, 'right');
    }

    // leave button
    const lvOn = overLeave(mouse.x, mouse.y);
    rect(LEAVE.x, LEAVE.y, LEAVE.w, LEAVE.h, lvOn ? 'rgba(232,189,99,0.22)' : 'rgba(255,255,255,0.05)');
    rect(LEAVE.x, LEAVE.y, LEAVE.w, 1, '#e8bd63');
    text('LEAVE', LEAVE.x + LEAVE.w / 2, LEAVE.y + 7, 9, '#ffe6b0', 'center');

    if (feedbackT > 0) {
      ctx.globalAlpha = clamp(feedbackT, 0, 1);
      text(feedback, RX, LEAVE.y + 8, 8, feedbackT > 1 && feedback === 'NOT ENOUGH GOLD' ? '#ff9a6a' : '#7fd2a0');
      ctx.globalAlpha = 1;
    }

    text(TOUCH_UI ? 'TAP A ROW TO BUY  ·  TAP LEAVE' : 'UP / DOWN PICK  ·  E BUY  ·  ESC LEAVE',
      PX + PW / 2, PY + PH - 14, 7, '#7b8497', 'center');
  }

  // ---------------------------------------------------------------- hooks
  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    baseBossDie(g, b);
    if (!b || !b.dead || !g || !g.level) return;
    // the special arenas keep their own boss: no keeper, and no level slot used
    if (b.blackbeard || b.dragon) return;
    if (window.__pirates && window.__pirates.active) return;
    if (window.__valhalla && window.__valhalla.stage) return;
    const defName = g.level.def && g.level.def.name;
    if (defName === 'The Black Tide' || defName === 'Valhalla' || defName === 'The Hall of the Slain' || defName === 'Hell' || defName === 'The Hoard') return;
    if (keepersByLevel[g.levelIndex]) return;       // one keeper per level
    if (Math.random() >= CHANCE) return;
    const k = spawnKeeper(g);
    if (k) {
      banner('A KEEPER WAITS BY THE GATE', 'TRADE WITH E  ·  ' + keeper.stock.length + ' OFFERS', '#ffd38a');
      try { spark(g, k.x + 6, k.y + 8, 20, '#ffd38a', 90, 0.8); } catch (e) { /* ignore */ }
    }
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g.mode === 'shop') {
      shopInput(g);
      return;
    }
    if (g.mode === 'play' && g.player && !g.player.dead) {
      const k = keeperHere(g);
      if (k && K.interact() && Math.abs((g.player.x + g.player.w / 2) - (k.x + 7)) < 44) {
        if (openShop(g)) { endFrameInput(); return; }
      }
    }
    baseUpdate(dt);
  };

  function shopInput(g) {
    const k = keeperHere(g);
    if (!k) { closeShop(g); endFrameInput(); return; }
    const n = Math.max(1, k.stock.length);
    if (feedbackT > 0) feedbackT = Math.max(0, feedbackT - 1 / 60);

    if (just.ArrowUp || just.KeyW) { idx = (idx + n - 1) % n; say('swing'); }
    else if (just.ArrowDown || just.KeyS) { idx = (idx + 1) % n; say('swing'); }
    else if (mouse.justDown) {
      if (overLeave(mouse.x, mouse.y)) { closeShop(g); endFrameInput(); return; }
      const i = rowAt(mouse.x, mouse.y);
      if (i >= 0 && k.stock[i]) { idx = i; buy(g, i); endFrameInput(); return; }
    } else if (K.interact() || just.Enter) {
      buy(g, idx);
    } else if (just.Escape || just.Backspace) {
      closeShop(g);
      endFrameInput();
      return;
    }
    endFrameInput();
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!g || !g.level) return;
    const k = keeperHere(g);
    if (!k) return;
    if (g.mode === 'paused' || g.mode === 'build' || g.mode === 'dead') return;
    const p = g.player;
    const near = !!(p && !p.dead && Math.abs((p.x + p.w / 2) - (k.x + 7)) < 44);
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    drawKeeper(g, k, near && g.mode === 'play');
    ctx.restore();
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (g && g.mode === 'shop' && g.level) drawShop(g);
  };

  // a new run gets fresh keepers: stock and sold flags do not leak between lives
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    for (const key in keepersByLevel) delete keepersByLevel[key];
    keeper = null;
    baseStartNewGame();
  };

  window.__shop = {
    get keeper() { return keeper; },
    get stock() { return keeper ? keeper.stock : []; },
    get index() { return idx; },
    spawn: g => spawnKeeper(g || GAME),
    open: () => openShop(GAME),
    close: () => closeShop(GAME),
    buy: i => buy(GAME, i),
    get feedback() { return feedback; }
  };
})();
