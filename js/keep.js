/* Hollow Vigil: THE HOLLOW KEEP, the knight's home.
   A castle hall with seven places to visit. The hall is a screen of its own:
   the knight walks from arch to arch and presses Enter to use one. Nothing
   here is decoration. Each arch opens a system the game already has:

     THE VIGIL GATE   the campaign: enter, resume, or begin a new vigil
     BLACKSMITH       Godsbane, the sword that killed a god
     JOURNAL ROOM     the knight's journal
     TROPHY HALL      the kings felled, the finds, the discoveries
     COMPANION HALL   the friends, and which one answers the call
     MERCHANT         the wayfarer's wares, bought with the run's gold
     TRAINING GROUNDS a post to strike, to test a weapon without a reward

   The Keep works on the active save slot's run: its gold, its pack, its
   unlocked friends. Leaving writes that run back, so each slot keeps its own
   Keep. The Godsbane unlock is a profile key, so it is per slot as well. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const GODSBANE_KEY = 'hv-godsbane-v1';
  const GODSBANE_PRICE = 1000000;
  const GODSBANE_DMG = 1500;
  // the top tier added in js/items.js: above Relic, so nobody can roll it
  const MYTHIC = (typeof RARITY !== 'undefined' && RARITY.length) ? RARITY.length - 1 : 5;
  const POST_HP = 320;

  function fmtGold(n) {
    return String(Math.max(0, Math.round(n | 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const STATIONS = [
    { id: 'gate', label: 'THE VIGIL GATE', sub: 'THE ROAD BEYOND' },
    { id: 'smith', label: 'BLACKSMITH', sub: 'THE FORGE' },
    { id: 'journal', label: 'JOURNAL ROOM', sub: 'THE BOOK' },
    { id: 'trophy', label: 'TROPHY HALL', sub: 'DEEDS' },
    { id: 'friends', label: 'COMPANION HALL', sub: 'FRIENDS' },
    { id: 'merchant', label: 'MERCHANT', sub: 'WARES' },
    { id: 'training', label: 'TRAINING GROUNDS', sub: 'THE DRILL' }
  ];

  const ACCENT = {
    gate: '#ffb35c', smith: '#ff8a4d', journal: '#8fd8ff', trophy: '#e8bd63',
    friends: '#7fd2a0', merchant: '#c8a03a', training: '#c88f8f'
  };

  // hall layout
  const ARCH = { x0: 16, w: 74, pitch: 89, y: 40, h: 160 };
  const FLOOR_Y = 250;
  const STAND_Y = 312;
  const KEEP_TITLE_Y = 12;

  // panel layout
  const P = { x: 72, y: 36, w: 496, h: 292 };
  const BACK = { x: P.x + P.w - 96, y: P.y + P.h - 26, w: 82, h: 18 };
  const NAME_BTN = { x: 426, y: H - 20, w: 92, h: 16 };
  const RETURN_BTN = { x: 520, y: H - 20, w: 102, h: 16 };

  let open = false;
  let sel = 0;
  let panel = null;            // station id or null
  let t = 0;                   // the Keep's own clock
  let walk = 0;                // knight x, eased toward the selected arch
  let hadRun = false;
  let returnState = null;   // the live game put aside while the knight is home
  let notice = '';
  let noticeT = 0;

  // smith
  let smithLine = 0;
  let smithMsg = '';
  let smithMsgT = 0;

  // merchant
  let shopIdx = 0;
  let shopMsg = '';
  let shopMsgT = 0;
  let shopStub = null;

  // companions
  let friendSel = 0;

  // training
  let postHp = POST_HP;
  let postHits = 0;
  let postTotal = 0;
  let postLast = 0;
  let postT = 0;
  let postFlash = 0;

  // gate
  let quests = false;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* ignore */ }
  }

  function say2(msg) { notice = msg; noticeT = 2.6; }

  function wrap(str, max, size) {
    const words = String(str).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, size) : test.length * 4;
      if (width > max && line) { out.push(line); line = w; }
      else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  // ---------------------------------------------------------------- godsbane
  // The forge remembers the blade per save slot, so two knights keep their own
  // deed. The old browser-wide key still counts, so a current player keeps it.
  function activeSlot() {
    const sv = window.__save;
    try { return (sv && sv.active) ? (sv.active() | 0) : 0; } catch (e) { return 0; }
  }

  function bladeKey() {
    const n = activeSlot();
    return n ? GODSBANE_KEY + '-s' + n : GODSBANE_KEY;
  }

  function ownsGodsbane() {
    try {
      if (localStorage.getItem(bladeKey()) === '1') return true;
      // an older save unlocked it for the whole browser: honour that once
      return activeSlot() > 0 && localStorage.getItem(GODSBANE_KEY) === '1';
    } catch (e) { return false; }
  }

  function setGodsbane() {
    try {
      localStorage.setItem(bladeKey(), '1');
    } catch (e) { /* private mode */ }
  }

  function godsbaneItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 9000),
      kind: 'weapon', rarity: MYTHIC, base: 'godsbane',
      name: 'Godsbane', dmg: GODSBANE_DMG, spd: 0.95, reach: 1.12, keepsake: true,
      mythic: true, permanent: true
    };
  }

  function noteBlade() {
    try { if (window.__journal && window.__journal.record) window.__journal.record('godsbane', true); } catch (e) { /* no book */ }
  }

  function carried() {
    const run = GAME.run;
    if (!run || !run.inventory) return null;
    for (const it of run.inventory) if (it && it.base === 'godsbane') return it;
    return null;
  }

  // ---------------------------------------------------------------- run state
  function starterRun() {
    const kit = starterKit();
    return {
      boons: { hp: 0, mana: 0, dmg: 0 },
      inventory: kit.inventory,
      equipped: kit.equipped,
      gold: 0, flasks: 3, maxFlasks: 3, spells: 1
    };
  }

  function openKeep(fromGame) {
    fromGame = fromGame === true;
    if (open) return false;
    const sv = window.__save;
    if (!sv) { say2('NO SAVE SYSTEM'); return false; }

    // put the live game away, then stand in the hall with this slot's run
    if (fromGame) {
      if (!returnState) return false;
      hadRun = true;
      GAME.level = null;
      GAME.player = null;
      GAME.boss = null;
      GAME.corpses = returnState.corpses || [];
      GAME.deaths = returnState.deaths || 0;
      GAME.kills = returnState.kills || 0;
      GAME.levelIndex = clamp(returnState.levelIndex | 0, 0, LEVEL_TOTAL - 1);
      // the live run stays live: the hall shops and forges onto it directly
      if (!GAME.run) GAME.run = starterRun();
    } else {
      const snap = sv.currentRun ? sv.currentRun() : null;
      hadRun = !!snap;
      GAME.level = null;
      GAME.player = null;
      GAME.boss = null;
      GAME.corpses = (snap && snap.corpses) ? snap.corpses : [];
      GAME.deaths = (snap && snap.deaths) || 0;
      GAME.kills = (snap && snap.kills) || 0;
      GAME.levelIndex = snap ? clamp(snap.level | 0, 0, LEVEL_TOTAL - 1) : 0;
      GAME.run = snap ? JSON.parse(JSON.stringify(snap.run)) : starterRun();
    }
    if (!GAME.run.boons) GAME.run.boons = { hp: 0, mana: 0, dmg: 0 };
    if (!GAME.run.inventory) GAME.run.inventory = [];
    if (!GAME.run.equipped) GAME.run.equipped = { weapon: null, armor: null, relic: null };

    open = true;
    panel = null;
    sel = 0;
    walk = archX(0);
    quests = false;
    friendSel = 0;
    smithMsg = '';
    saleStep = -1;
    shopMsg = '';
    postHp = POST_HP;
    postHits = 0;
    postTotal = 0;
    postT = 0;
    shopIdx = 0;
    GAME.mode = 'keep';
    setBody('keep');
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'hidden'; } catch (e) { /* ignore */ }
    say('cast');
    return true;
  }

  // pause menu: step out of the running game without losing one step of it
  function visitFromGame() {
    if (open || returnState) return false;
    const g = GAME;
    if (!g || !g.level || !g.player || g.player.dead) return false;
    if (g.mode !== 'paused' && g.mode !== 'play') return false;
    if (g.boss && !g.boss.dead) { say2('THE KEEP WAITS UNTIL THE FIGHT ENDS'); return false; }
    // a safety save at the exact spot: even a closed tab can find the road
    try { if (window.__save && window.__save.saveQuiet) window.__save.saveQuiet(); } catch (e) { /* no save */ }
    returnState = {
      level: g.level, levelIndex: g.levelIndex, player: g.player,
      p2: g.p2, p3: g.p3, p4: g.p4,
      boss: g.boss, bossDefeated: !!g.bossDefeated,
      enemies: g.enemies, projectiles: g.projectiles, particles: g.particles,
      corpses: g.corpses, deaths: g.deaths, kills: g.kills,
      camX: g.cam ? g.cam.x : 0, shake: g.shake, banner: g.banner,
      fogActive: !!g.fogActive, run: g.run
    };
    if (!openKeep(true)) { returnState = null; return false; }
    const party = (window.__party && window.__party.alive) ? window.__party.alive(g).length : 1;
    if (party > 1) say2('THE WHOLE PARTY TRAVELS TOGETHER');
    return true;
  }

  // the exact road the knight left: same level, same spot, same foes
  function returnToGame() {
    const r = returnState;
    if (!r) return false;
    saveHere();
    r.run = GAME.run || r.run;
    GAME.run = r.run;
    GAME.level = r.level;
    GAME.levelIndex = r.levelIndex;
    GAME.player = r.player;
    GAME.p2 = r.p2; GAME.p3 = r.p3; GAME.p4 = r.p4;
    GAME.boss = r.boss;
    GAME.bossDefeated = r.bossDefeated;
    GAME.enemies = r.enemies || [];
    GAME.projectiles = r.projectiles || [];
    GAME.particles = r.particles || [];
    GAME.corpses = r.corpses || [];
    GAME.deaths = r.deaths || 0;
    GAME.kills = r.kills || 0;
    GAME.cam.x = r.camX || 0;
    GAME.shake = 0;
    GAME.banner = r.banner || null;
    GAME.fogActive = !!r.fogActive;
    GAME.mode = 'play';
    open = false;
    panel = null;
    returnState = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    setBody('play');
    try { refreshStats(); } catch (e) { /* ignore */ }
    say('level');
    return true;
  }

  function closeKeep() {
    if (!open) return;
    if (returnState) { returnToGame(); return; }
    leaveTo(null);
  }

  function leaveTo(mode) {
    saveHere();
    open = false;
    panel = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    GAME.mode = mode || 'title';
    setBody(GAME.mode);
    if (GAME.mode === 'title') { GAME.level = null; }
    say('miss');
  }

  function saveHere() {
    const sv = window.__save;
    if (sv && sv.saveKeep) sv.saveKeep();
  }

  // ---------------------------------------------------------------- layout
  function archX(i) {
    return ARCH.x0 + i * ARCH.pitch + ARCH.w / 2;
  }

  function archBox(i) {
    return { x: ARCH.x0 + i * ARCH.pitch, y: ARCH.y, w: ARCH.w, h: ARCH.h };
  }

  function stationAt(x, y) {
    if (y < ARCH.y - 10 || y > FLOOR_Y - 4) return -1;
    for (let i = 0; i < STATIONS.length; i++) {
      const b = archBox(i);
      if (x >= b.x && x <= b.x + b.w) return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------- campaign
  function enterCampaign(fresh) {
    const sv = window.__save;
    saveHere();
    open = false;
    panel = null;
    try { const b = document.getElementById('install'); if (b) b.style.visibility = 'visible'; } catch (e) { /* ignore */ }
    if (fresh || !hadRun) {
      GAME.mode = 'title';
      GAME.level = null;
      startNewGame();
    } else if (!sv.load()) {
      GAME.mode = 'title';
      GAME.level = null;
      startNewGame();
    }
    say('level');
  }

  // ---------------------------------------------------------------- smith
  const SMITH_LINES = [
    "You've come a long way to buy something that'll probably get you killed.",
    "That blade? No. You're not ready.",
    "I've forged weapons for kings, monsters, and fools. You're looking like the third.",
    'Some things cannot be killed with ordinary steel.'
  ];

  // the forge talks after the sale, one line at a time
  const SALE_LINES = [
    { who: 'BLACKSMITH', text: "Been a long time since I've had to forge a blade like this. Last time, it was to kill a god." },
    { who: 'KNIGHT', text: 'Did it work?' },
    { who: 'BLACKSMITH', text: 'The god is dead. The sword is still hungry.' }
  ];
  let saleStep = -1;        // -1: no talk · 0..2: the line on show

  function buyGodsbane() {
    const run = GAME.run;
    if (!run) return false;
    if (ownsGodsbane()) {
      if (carried()) { smithMsg = 'IT IS ALREADY ON YOUR BACK'; smithMsgT = 2.2; say('miss'); return false; }
      const it = godsbaneItem();
      run.inventory.push(it);
      run.equipped.weapon = it;
      try { refreshStats(); } catch (e) { /* ignore */ }
      smithMsg = 'TAKE IT. IT WAS ALWAYS YOURS.';
      smithMsgT = 2.8;
      say('pickup');
      noteBlade();
      saveHere();
      return true;
    }
    if ((run.gold || 0) < GODSBANE_PRICE) {
      smithMsg = 'NOT ENOUGH GOLD  \u00b7  ' + fmtGold(GODSBANE_PRICE) + ' NEEDED';
      smithMsgT = 2.6;
      say('miss');
      return false;
    }
    // one purchase, one blade: the flag is written before the gold moves
    run.gold -= GODSBANE_PRICE;
    setGodsbane();
    const it = godsbaneItem();
    run.inventory.push(it);
    run.equipped.weapon = it;
    try { refreshStats(); } catch (e) { /* ignore */ }
    smithMsg = 'GODSBANE IS FORGED. IT IS YOURS FOR GOOD.';
    smithMsgT = 3;
    saleStep = 0;
    say('level');
    noteBlade();
    saveHere();
    return true;
  }

  function nextSaleLine() {
    if (saleStep < 0) return false;
    saleStep++;
    if (saleStep >= SALE_LINES.length) saleStep = -1;
    say('swing');
    return saleStep >= 0;
  }

  // ---------------------------------------------------------------- merchant
  function openShop() {
    const shop = window.__shop;
    const run = GAME.run;
    if (!shop || !run) return false;
    // the keeper needs a place by a gate; the hall's own gate will do
    // the keeper only needs a gate to stand by; the pack behind it is the run's
    shopStub = { level: { gate: { x: 0, y: 0 }, groundY: 0 }, levelIndex: GAME.levelIndex, run };
    shop.spawn(shopStub);
    shopIdx = 0;
    return true;
  }

  function shopStock() {
    const shop = window.__shop;
    return (shop && shop.stock) ? shop.stock : [];
  }

  function buyStock(i) {
    const shop = window.__shop;
    const o = shopStock()[i];
    if (!shop || !o) return false;
    if (!shopStub || shopStub.run !== GAME.run) openShop();
    // the shop always reads GAME, so lend it the hall's stand-in for a moment
    const lvl = GAME.level;
    GAME.level = shopStub.level;
    try { shop.buy(i); } finally { GAME.level = lvl; }
    shopMsg = shop.feedback || '';
    shopMsgT = 2.2;
    if (o.sold) saveHere();
    return true;
  }

  // ---------------------------------------------------------------- friends
  const FRIEND_NAME = {
    dragon: 'THE DRAGON', beatrix: 'BEATRIX', doc: 'DOC HOLLIDAY', chief: 'MASTER CHIEF'
  };
  const FRIEND_NOTE = {
    dragon: 'Burns what you point at. One call in a level.',
    beatrix: 'Fights at your side. Does not miss.',
    doc: 'Rides with you and shoots. Complains.',
    chief: 'Toggles in and out of the fight.'
  };

  function friends() {
    // the hall is for companions; caught creatures are called from the panel
    const list = (window.__summon && window.__summon.list) ? window.__summon.list.slice() : [];
    return list.filter(id => id.indexOf('gb:') !== 0);
  }

  function pickFriend() {
    const list = friends();
    if (!list.length) return false;
    const s = window.__summon;
    s.pick = Math.max(0, Math.min(friendSel, list.length - 1));
    say('pickup');
    notice = (FRIEND_NAME[list[friendSel]] || 'FRIEND') + ' ANSWERS YOUR CALL';
    noticeT = 2.6;
    return true;
  }

  // ---------------------------------------------------------------- training
  function swing() {
    const run = GAME.run;
    if (!run) return false;
    let st = null;
    try { st = computeStats(run); } catch (e) { st = null; }
    const base = st ? st.dmg : 6;
    const dmg = Math.max(1, Math.round(base * (0.92 + Math.random() * 0.16)));
    postLast = dmg;
    postTotal += dmg;
    postHits++;
    postT = Math.max(0.2, postT + 0.55);
    postFlash = 0.18;
    postHp -= dmg;
    if (postHp <= 0) {
      postHp = POST_HP;
      postHits = 0;
      notice = 'THE POST IS SPLINTERED  ·  A FRESH ONE IS RAISED';
      noticeT = 2.4;
    }
    say('hit');
    return true;
  }

  function cycleWeapon(dir) {
    const run = GAME.run;
    if (!run || !run.inventory) return false;
    const list = run.inventory.filter(it => it && it.kind === 'weapon');
    if (!list.length) return false;
    let at = list.indexOf(run.equipped.weapon);
    if (at < 0) at = 0;
    at = (at + (dir < 0 ? -1 : 1) + list.length) % list.length;
    run.equipped.weapon = list[at];
    try { refreshStats(); } catch (e) { /* ignore */ }
    say('swing');
    return true;
  }

  // ---------------------------------------------------------------- trophies
  function felled() {
    const h = (typeof window !== 'undefined') ? window.__helmets : null;
    return (h && h.bosses) ? h.bosses.slice() : [];
  }

  function kings() {
    const out = [];
    for (let i = 0; i < LEVEL_TOTAL; i++) {
      const l = (typeof LEVELS !== 'undefined') ? LEVELS[i] : null;
      out.push({ i, name: l ? String(l.boss.name) : 'BOSS ' + (i + 1), dead: felled().indexOf(i) >= 0 });
    }
    return out;
  }

  function journalCount(id) {
    const j = window.__journal;
    if (!j || !j.counts) return { got: 0, total: 0 };
    const c = j.counts().filter(x => x.id === id)[0];
    return c || { got: 0, total: 0 };
  }

  function foundWeapons() {
    const j = window.__journal;
    if (!j || !j.entries || !j.has) return [];
    return j.entries.filter(e => e.cat === 'weapons' && j.has(e.id));
  }

  // ---------------------------------------------------------------- input
  function panelBack() {
    panel = null;
    say('miss');
  }

  function moveStation(d) {
    sel = (sel + d + STATIONS.length) % STATIONS.length;
    say('swing');
  }

  function updatePanel() {
    const id = panel;
    if (just.Escape || just.Backspace) { panelBack(); return; }
    if (mouse.justDown && inRect(mouse.x, mouse.y, BACK)) { panelBack(); return; }

    if (id === 'gate') {
      if (returnState) {
        if (just.Enter || just.Space || K.interact && K.interact()) { returnToGame(); return; }
        if (just.KeyN) { say2('RETURN TO THE ROAD FIRST'); }
        return;
      }
      if (just.Enter || just.Space || K.interact && K.interact()) { enterCampaign(false); return; }
      if (just.KeyN) { enterCampaign(true); return; }
      if (just.KeyT || just.KeyQ) { quests = !quests; say('swing'); }
      return;
    }

    if (id === 'smith') {
      // right after a sale the smith has three more things to say
      if (saleStep >= 0) {
        if (just.Enter || just.Space || just.KeyR || (K.interact && K.interact())) { nextSaleLine(); }
        return;
      }
      if (just.Enter || just.Space) { buyGodsbane(); return; }
      if (just.ArrowRight || just.ArrowLeft || just.KeyR) {
        smithLine = (smithLine + 1) % SMITH_LINES.length;
        say('swing');
      }
      return;
    }

    if (id === 'journal') {
      if (just.Enter || just.Space) { openJournal(); return; }
      return;
    }

    if (id === 'trophy') {
      return;
    }

    if (id === 'friends') {
      const list = friends();
      if (!list.length) return;
      if (just.ArrowUp || just.KeyW) { friendSel = (friendSel + list.length - 1) % list.length; say('swing'); }
      if (just.ArrowDown || just.KeyS) { friendSel = (friendSel + 1) % list.length; say('swing'); }
      if (just.Enter || just.Space) { pickFriend(); return; }
      return;
    }

    if (id === 'merchant') {
      const stock = shopStock();
      if (!stock.length) return;
      if (just.ArrowUp || just.KeyW) { shopIdx = (shopIdx + stock.length - 1) % stock.length; say('swing'); }
      if (just.ArrowDown || just.KeyS) { shopIdx = (shopIdx + 1) % stock.length; say('swing'); }
      if (just.Enter || just.Space) { buyStock(shopIdx); return; }
      return;
    }

    if (id === 'training') {
      if (just.Enter || just.Space || just.KeyJ) { swing(); return; }
      if (just.ArrowUp || just.KeyW) { cycleWeapon(-1); return; }
      if (just.ArrowDown || just.KeyS) { cycleWeapon(1); return; }
      if (just.KeyR) { postHp = POST_HP; postHits = 0; postTotal = 0; postT = 0; say('pickup'); }
      return;
    }
  }

  function openJournal() {
    if (window.__journal && window.__journal.open) {
      window.__journal.open();
      say('cast');
    }
  }

  function openPanel(id) {
    if (id === 'journal') { openJournal(); return true; }
    if (id === 'merchant') openShop();
    if (id === 'smith') { smithMsg = ''; saleStep = -1; }
    if (id === 'friends') friendSel = 0;
    if (id === 'training') { postFlash = 0; }
    panel = id;
    say('cast');
    return true;
  }

  function updateKeep(dt) {
    t += dt;
    walk += (archX(sel) - walk) * Math.min(1, dt * 9);
    if (noticeT > 0) { noticeT = Math.max(0, noticeT - dt); }
    if (smithMsgT > 0) { smithMsgT = Math.max(0, smithMsgT - dt); }
    if (shopMsgT > 0) { shopMsgT = Math.max(0, shopMsgT - dt); }
    if (postFlash > 0) postFlash = Math.max(0, postFlash - dt);

    if (panel) {
      // the journal takes the screen; the Keep waits behind it
      if (GAME.mode === 'journal') return;
      if (panel === 'journal') { panel = null; return; }
      updatePanel();
      return;
    }

    if (returnState && just.KeyR) { returnToGame(); return; }
    if (just.KeyN || (mouse.justDown && inRect(mouse.x, mouse.y, NAME_BTN))) { rename(); return; }
    if (just.ArrowLeft || just.KeyA) { moveStation(-1); }
    if (just.ArrowRight || just.KeyD) { moveStation(1); }
    if (just.Enter || just.Space || (K.interact && K.interact())) { openPanel(STATIONS[sel].id); return; }
    if (just.Escape || just.Backspace) { closeKeep(); return; }

    if (mouse.justDown) {
      if (returnState && inRect(mouse.x, mouse.y, RETURN_BTN)) { returnToGame(); return; }
      const i = stationAt(mouse.x, mouse.y);
      if (i >= 0) {
        if (i === sel) { openPanel(STATIONS[i].id); return; }
        sel = i;
        say('swing');
        return;
      }
      if (inRect(mouse.x, mouse.y, { x: P.x + P.w - 96, y: 8, w: 82, h: 18 })) { closeKeep(); return; }
    }
  }

  // the knight's name: set here, kept with the slot, never a reset
  function knightName() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    return (nm && nm.text) ? String(nm.text) : 'The Tarnished';
  }

  function rename() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    if (!nm || !nm.from) { notice = 'THE NAME IS NOT AVAILABLE HERE'; noticeT = 3; say('miss'); return; }
    if (nm.from('keep', { fresh: false })) { say('cast'); return; }
    notice = 'THE NAME IS NOT AVAILABLE HERE';
    noticeT = 3;
    say('miss');
  }

  // ---------------------------------------------------------------- art
  function stoneWall() {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0b0d14');
    grd.addColorStop(0.55, '#141622');
    grd.addColorStop(1, '#0a0b11');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // blocks
    for (let y = 0; y < FLOOR_Y; y += 18) {
      const off = (Math.floor(y / 18) % 2) * 19;
      for (let x = -19; x < W; x += 38) {
        rect(x + off, y, 37, 17, (y / 18 + x) % 3 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.10)');
      }
    }
    // banners
    for (let i = 0; i < 7; i++) {
      const x = ARCH.x0 + i * ARCH.pitch + ARCH.w / 2;
      const c = ACCENT[STATIONS[i].id];
      rect(x - 9, 0, 18, 26, 'rgba(0,0,0,0.35)');
      rect(x - 7, 0, 14, 22, c + '33');
      rect(x - 7, 0, 14, 1, c + '99');
      rect(x - 2, 6, 4, 4, c + 'cc');
    }
  }

  function torch(x, y) {
    const f = Math.sin(t * 7 + x) * 1.2;
    rect(x - 1, y, 2, 9, '#3a2d20');
    rect(x - 3, y - 2, 6, 3, '#4a3423');
    rect(x - 2, y - 8 + f, 4, 7, '#ff8a3d');
    rect(x - 1, y - 10 + f, 2, 6, '#ffd76a');
    try { hvGlow(x, y - 6, 26, '#ffb35c', 0.16); } catch (e) { /* ignore */ }
  }

  function drawArch(i, on) {
    const b = archBox(i);
    const c = ACCENT[STATIONS[i].id];
    // recess
    rect(b.x, b.y, b.w, b.h, on ? 'rgba(24,22,25,1)' : 'rgba(14,14,20,1)');
    // arch top: a stepped curve
    rect(b.x, b.y, b.w, 10, 'rgba(0,0,0,0.55)');
    rect(b.x + 6, b.y - 6, b.w - 12, 6, 'rgba(0,0,0,0.5)');
    rect(b.x + 16, b.y - 11, b.w - 32, 5, 'rgba(0,0,0,0.45)');
    // pillars
    rect(b.x - 4, b.y, 4, b.h, '#20222e');
    rect(b.x + b.w, b.y, 4, b.h, '#20222e');
    rect(b.x - 4, b.y, 1, b.h, '#3a3e4e');
    rect(b.x + b.w, b.y, 1, b.h, '#3a3e4e');
    // inner glow
    if (on) {
      rect(b.x, b.y, b.w, 1, c);
      rect(b.x, b.y, 1, b.h, c + '99');
      rect(b.x + b.w - 1, b.y, 1, b.h, c + '99');
      try { hvGlow(b.x + b.w / 2, b.y + b.h * 0.55, b.w * 0.9, c, 0.13); } catch (e) { /* ignore */ }
    }
    // floor of the recess
    rect(b.x, b.y + b.h - 6, b.w, 6, on ? 'rgba(60,54,44,0.9)' : 'rgba(34,32,38,0.9)');
  }

  function icon(id, cx, cy, k, lit) {
    const c = lit ? ACCENT[id] : '#5a6070';
    const dark = lit ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.5)';
    const p = (x, y, w, h, col) => rect(cx + x * k, cy + y * k, w * k, h * k, col);
    if (id === 'gate') {
      p(-11, -12, 4, 24, '#3a3e4e'); p(7, -12, 4, 24, '#3a3e4e');
      p(-11, -14, 22, 4, '#3a3e4e'); p(-7, -6, 14, 18, dark);
      for (let i = 0; i < 4; i++) p(-6 + i * 4, -4, 1, 14, c + '99');
      p(-2, -2, 4, 4, c);
    } else if (id === 'smith') {
      p(-11, 2, 22, 5, c); p(-6, -3, 12, 5, c); p(-2, -12, 4, 9, '#6b4a2f');
      p(4, -13, 7, 4, '#8a8a98'); p(-11, 7, 22, 3, dark);
    } else if (id === 'journal') {
      p(-12, -8, 24, 16, '#3a2d20'); p(-11, -7, 10, 14, '#e6ddc8'); p(1, -7, 10, 14, '#e6ddc8');
      p(-1, -8, 2, 16, '#6b4a2f');
      p(-8, -3, 5, 1, '#8a8172'); p(-8, 0, 5, 1, '#8a8172'); p(3, -3, 5, 1, '#8a8172'); p(3, 0, 5, 1, '#8a8172');
    } else if (id === 'trophy') {
      p(-8, -10, 16, 8, c); p(-8, -12, 3, 4, c); p(5, -12, 3, 4, c);
      p(-3, -2, 6, 6, c); p(-7, 4, 14, 3, '#8a6a1e'); p(-9, 7, 18, 3, '#6b4a2f');
      p(-2, -8, 4, 4, '#ffe9a8');
    } else if (id === 'friends') {
      p(-10, -4, 8, 14, '#2a2e3c'); p(-10, -9, 8, 6, c); p(-7, -6, 2, 2, '#10141c'); p(-4, -6, 2, 2, '#10141c');
      p(2, -2, 8, 12, '#2a2e3c'); p(2, -7, 8, 6, c); p(5, -4, 2, 2, '#10141c'); p(8, -4, 2, 2, '#10141c');
    } else if (id === 'merchant') {
      p(-10, -4, 10, 10, '#c8a03a'); p(-7, -1, 4, 4, '#6b4a1e');
      p(2, -10, 9, 16, '#6b4a2f'); p(3, -12, 7, 3, '#8a6a3a'); p(5, -9, 1, 12, '#8a6a3a');
    } else if (id === 'training') {
      p(-1, -14, 3, 20, '#c8d0e0'); p(-5, 5, 11, 2, '#8a6a3a'); p(-2, 7, 5, 5, '#4a3018');
      p(6, -2, 3, 14, '#6b4a2f'); p(4, -6, 7, 5, '#8a6a3a');
    }
  }

  function bonfire(cx) {
    const f = Math.sin(t * 6) * 1.8;
    // log pile on a ring of stones
    rect(cx - 18, FLOOR_Y + 30, 36, 6, '#2a231c');
    rect(cx - 15, FLOOR_Y + 24, 30, 7, '#3a2d20');
    rect(cx - 12, FLOOR_Y + 20, 24, 5, '#4a3423');
    for (let i = 0; i < 5; i++) {
      rect(cx - 17 + i * 8, FLOOR_Y + 27, 6, 4, i % 2 ? '#6b4a2f' : '#54402a');
    }
    // the fire itself
    rect(cx - 8, FLOOR_Y + 4, 16, 18, '#ff6a2b');
    rect(cx - 5, FLOOR_Y - 2 + f * 0.6, 10, 22, '#ff8a3d');
    rect(cx - 3, FLOOR_Y - 10 + f, 6, 20, '#ffd76a');
    rect(cx - 1, FLOOR_Y - 4, 2, 12, '#fff2c0');
    try { hvGlow(cx, FLOOR_Y + 6, 74, '#ff9a4d', 0.26); } catch (e) { /* ignore */ }
    for (let i = 0; i < 7; i++) {
      const a = t * 0.8 + i * 1.3;
      const x = cx + Math.cos(a) * 18;
      const y = FLOOR_Y - 12 - ((t * 20 + i * 13) % 40);
      rect(x, y, 1, 1, i % 2 ? '#ffd76a' : '#ff8a3d');
    }
  }

  function knightFigure(cx, feet) {
    const helm = window.__helmets;
    const bob = Math.sin(t * 2.2) * 0.7;
    const y = feet - 46 + bob;
    try { hvShadowBlob(cx, feet, 13, 3.4, 0.4); } catch (e) { /* ignore */ }
    rect(cx - 9, y + 16, 18, 22, '#1d2030');
    rect(cx - 7, y + 18, 14, 19, '#262b3d');
    rect(cx - 7, y + 18, 14, 1, '#39405a');
    rect(cx - 6, y + 32, 12, 3, '#6b4a2f');
    rect(cx - 5, y + 36, 4, 9, '#171a26');
    rect(cx + 1, y + 36, 4, 9, '#171a26');
    rect(cx - 5, y + 44, 5, 2, '#0e1018');
    rect(cx + 1, y + 44, 5, 2, '#0e1018');
    if (helm && helm.drawHead) helm.drawHead(cx - 8, y - 1, 2, helm.equipped);
    else rect(cx - 6, y, 12, 12, '#c8d0e0');
    // the weapon on the back
    rect(cx + 9, y + 8, 2, 26, '#c8d0e0');
    rect(cx + 7, y + 30, 6, 2, '#8a6a3a');
  }

  // a small diorama inside every recess: the arch is a door onto its place
  function archScene(id, b, on) {
    const x = b.x + 5, y = b.y + 8, w = b.w - 10, h = b.h - 14;
    const dim = on ? 1 : 0.55;
    const a = (v) => Math.round(255 * v * dim);
    if (id === 'gate') {
      // the courtyard beyond: night sky, towers, a raised portcullis
      rect(x, y, w, h, 'rgba(10,14,26,' + (0.85 * dim) + ')');
      rect(x + w - 22, y + 10, 10, 10, 'rgba(232,221,180,' + (0.25 * dim) + ')');
      rect(x + 6, y + 26, 14, h - 26, 'rgba(24,28,40,' + (0.9 * dim) + ')');
      rect(x + w - 18, y + 30, 12, h - 30, 'rgba(20,24,36,' + (0.9 * dim) + ')');
      for (let i = 0; i < 6; i++) rect(x + 6 + i * 10, y + h - 26, 2, 26, 'rgba(120,126,146,' + (0.35 * dim) + ')');
      rect(x + 4, y + h - 26, w - 8, 2, 'rgba(140,146,166,' + (0.4 * dim) + ')');
      rect(x + 8, y + h - 8, w - 16, 8, 'rgba(48,50,60,' + (0.7 * dim) + ')');
    } else if (id === 'smith') {
      rect(x, y, w, h, 'rgba(20,12,8,' + (0.9 * dim) + ')');
      const fl = Math.sin(t * 7 + 1) * 1.4;
      rect(x + w / 2 - 10, y + h - 46, 20, 30, 'rgba(255,106,43,' + (0.35 * dim) + ')');
      rect(x + w / 2 - 6, y + h - 52 + fl, 12, 26, 'rgba(255,138,61,' + (0.5 * dim) + ')');
      rect(x + w / 2 - 3, y + h - 58 + fl, 6, 22, 'rgba(255,215,106,' + (0.7 * dim) + ')');
      rect(x + 6, y + h - 20, 20, 5, 'rgba(58,62,78,' + (0.9 * dim) + ')');
      rect(x + 12, y + 14, 2, 18, 'rgba(138,138,152,' + (0.5 * dim) + ')');
    } else if (id === 'journal') {
      rect(x, y, w, h, 'rgba(14,12,10,' + (0.9 * dim) + ')');
      for (let r = 0; r < 4; r++) {
        const sy = y + 14 + r * 26;
        rect(x + 4, sy + 18, w - 8, 2, 'rgba(90,70,44,' + (0.8 * dim) + ')');
        for (let k = 0; k < 7; k++) {
          const bh = 10 + ((r * 7 + k * 3) % 7);
          rect(x + 7 + k * 8, sy + 18 - bh, 5, bh, 'rgba(' + a(0.55) + ',' + a(0.45) + ',' + a(0.3) + ',0.9)');
        }
      }
    } else if (id === 'trophy') {
      rect(x, y, w, h, 'rgba(16,13,10,' + (0.9 * dim) + ')');
      const dead = felled();
      for (let i = 0; i < 3; i++) {
        const bx2 = x + 8 + i * 20;
        const lit = dead.length > i;
        rect(bx2, y + 6, 2, 6, 'rgba(120,110,90,' + (0.6 * dim) + ')');
        rect(bx2 - 2, y + 12, 15, 34, lit ? 'rgba(232,189,99,' + (0.45 * dim) + ')' : 'rgba(70,66,60,' + (0.5 * dim) + ')');
        rect(bx2 + 3, y + 20, 5, 5, lit ? 'rgba(255,235,180,' + (0.7 * dim) + ')' : 'rgba(40,38,34,0.6)');
      }
      rect(x + 8, y + h - 16, w - 16, 4, 'rgba(90,70,44,' + (0.8 * dim) + ')');
    } else if (id === 'friends') {
      rect(x, y, w, h, 'rgba(14,16,14,' + (0.9 * dim) + ')');
      const fl = Math.sin(t * 5) * 1.2;
      rect(x + w / 2 - 14, y + h - 34, 28, 22, 'rgba(255,150,80,' + (0.22 * dim) + ')');
      rect(x + w / 2 - 6, y + h - 44 + fl, 12, 16, 'rgba(255,176,90,' + (0.4 * dim) + ')');
      for (let i = 0; i < 2; i++) {
        const fx = x + 10 + i * 26;
        rect(fx, y + h - 30, 12, 18, 'rgba(42,46,60,' + (0.9 * dim) + ')');
        rect(fx + 2, y + h - 36, 8, 8, 'rgba(120,132,156,' + (0.7 * dim) + ')');
      }
    } else if (id === 'merchant') {
      rect(x, y, w, h, 'rgba(16,14,10,' + (0.9 * dim) + ')');
      for (let i = 0; i < 2; i++) {
        const lx = x + 12 + i * 28;
        rect(lx, y + 8, 1, 10, 'rgba(120,110,90,' + (0.6 * dim) + ')');
        rect(lx - 4, y + 18, 9, 8, 'rgba(255,196,110,' + (0.55 * dim) + ')');
      }
      rect(x + 8, y + h - 26, 24, 20, 'rgba(90,70,44,' + (0.7 * dim) + ')');
      rect(x + 34, y + h - 20, 18, 14, 'rgba(70,56,36,' + (0.7 * dim) + ')');
    } else if (id === 'training') {
      rect(x, y, w, h, 'rgba(14,16,18,' + (0.9 * dim) + ')');
      rect(x + 8, y + h - 34, w - 16, 2, 'rgba(120,110,90,' + (0.45 * dim) + ')');
      rect(x + 8, y + h - 20, w - 16, 2, 'rgba(120,110,90,' + (0.3 * dim) + ')');
      rect(x + w / 2 - 2, y + h - 46, 4, 30, 'rgba(90,58,34,' + (0.85 * dim) + ')');
      rect(x + w / 2 - 7, y + h - 43, 14, 10, 'rgba(200,188,164,' + (0.7 * dim) + ')');
    }
  }

  // the deeds of the vigil, hung along the top wall
  function pennants() {
    const dead = felled();
    const step = (W - 40) / 13;
    for (let i = 0; i < 13; i++) {
      const x = 20 + i * step;
      const on = dead.indexOf(i) >= 0;
      rect(x, 27, step - 3, 10, on ? 'rgba(232,189,99,0.5)' : 'rgba(255,255,255,0.035)');
      rect(x, 27, step - 3, 1, on ? 'rgba(255,230,168,0.7)' : 'rgba(255,255,255,0.07)');
      rect(x + (step - 3) / 2 - 1, 30, 2, 4, on ? '#3a2a10' : 'rgba(0,0,0,0.35)');
    }
  }

  // slow dust in the torchlight, so the hall is never still
  function motes() {
    for (let i = 0; i < 26; i++) {
      const x = (i * 97 + t * (3 + (i % 5))) % W;
      const y = FLOOR_Y - 30 - ((t * (7 + (i % 4)) + i * 37) % 170);
      const al = 0.05 + 0.06 * Math.sin(t * 1.3 + i);
      rect(x, y, 1, 1, 'rgba(255,214,150,' + al.toFixed(3) + ')');
    }
  }

  // the friends stand in the hall once they have joined the vigil
  function hallFolk() {
    const list = friends();
    if (!list.length) return;
    const baseX = archX(4);
    const TINT = { dragon: '#ff9a6a', beatrix: '#c8a0ff', doc: '#8fd8ff', chief: '#7fd2a0' };
    for (let i = 0; i < Math.min(3, list.length); i++) {
      const x = baseX - 34 + i * 34;
      const bob = Math.sin(t * 1.8 + i) * 1.2;
      const y = FLOOR_Y + 40 + bob;
      const c = TINT[list[i]] || '#8b93a6';
      try { hvShadowBlob(x, FLOOR_Y + 46, 10, 2.6, 0.35); } catch (e) { /* ignore */ }
      rect(x - 6, y, 12, 20, 'rgba(30,34,46,0.95)');
      rect(x - 6, y, 12, 2, c + '66');
      rect(x - 5, y - 9, 10, 9, 'rgba(16,18,26,0.95)');
      rect(x - 3, y - 6, 2, 2, c);
      rect(x + 2, y - 6, 2, 2, c);
      rect(x - 5, y + 20, 4, 7, 'rgba(18,20,28,0.9)');
      rect(x + 1, y + 20, 4, 7, 'rgba(18,20,28,0.9)');
    }
  }

  // the finished blade on show beside its maker
  function bladeCase() {
    if (!ownsGodsbane()) return;
    const x = W - 44, y = FLOOR_Y + 6;
    const mc = mythicColor();
    rect(x, y, 20, 34, 'rgba(24,16,10,0.9)');
    rect(x, y, 20, 1, mc + '99');
    rect(x + 8, y + 4, 2, 24, '#ffd9a0');
    rect(x + 6, y + 3, 6, 3, mc);
    rect(x + 5, y + 28, 9, 2, '#8a6a3a');
    try { hvGlow(x + 9, y + 16, 30, mc, 0.16); } catch (e) { /* ignore */ }
  }

  function drawKeep() {
    stoneWall();
    pennants();
    for (let i = 0; i < STATIONS.length; i++) {
      const on = i === sel;
      drawArch(i, on);
      archScene(STATIONS[i].id, archBox(i), on);
      icon(STATIONS[i].id, archX(i), ARCH.y + 74, 2.1, on);
    }
    for (let i = 0; i < 6; i++) torch(ARCH.x0 + ARCH.pitch * (i + 1) - 6, 120);

    // floor
    rect(0, FLOOR_Y, W, H - FLOOR_Y, '#0c0d13');
    for (let y = FLOOR_Y, row = 0; y < H; y += 22, row++) {
      const off = (row % 2) * 18;
      for (let x = -18; x < W; x += 36) {
        rect(x + off, y, 35, 21, row % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.012)');
      }
      rect(0, y, W, 1, 'rgba(255,255,255,0.05)');
    }
    for (let x = 0; x < W; x += 36) rect(x, FLOOR_Y, 1, H - FLOOR_Y, 'rgba(0,0,0,0.35)');
    rect(0, FLOOR_Y, W, 2, 'rgba(255,255,255,0.07)');
    // torchlight lying on the flagstones
    for (let i = 1; i < STATIONS.length; i++) {
      try { hvGlow(archX(i), FLOOR_Y + 34, 58, ACCENT[STATIONS[i].id], 0.07); } catch (e) { /* ignore */ }
    }
    // carpet to the gate
    rect(archX(0) - 18, FLOOR_Y, 36, H - FLOOR_Y, 'rgba(120,32,32,0.28)');
    rect(archX(0) - 18, FLOOR_Y, 36, 1, 'rgba(200,80,80,0.4)');

    // bonfire beside the gate, and the knight in front of it
    bonfire(archX(0) + 34);
    hallFolk();
    bladeCase();
    knightFigure(walk, STAND_Y);
    motes();

    // labels
    for (let i = 0; i < STATIONS.length; i++) {
      const on = i === sel;
      const cx = archX(i);
      const c = on ? '#ffe6a8' : '#7b8497';
      const size = STATIONS[i].label.length > 14 ? 5 : 6;
      text(STATIONS[i].label, cx, ARCH.y + ARCH.h + 8, size, c, 'center');
      text(STATIONS[i].sub, cx, ARCH.y + ARCH.h + 18, 5, on ? ACCENT[STATIONS[i].id] : '#4a5266', 'center');
    }

    // header
    rect(0, 0, W, 26, 'rgba(4,5,9,0.78)');
    rect(0, 26, W, 1, 'rgba(232,189,99,0.28)');
    text('THE HOLLOW KEEP', 18, KEEP_TITLE_Y - 2, 13, '#f0cd7c');
    const sv = window.__save;
    const n = (sv && sv.active) ? sv.active() : 0;
    text((n ? 'SLOT ' + n + '  ·  ' : '') + (GAME.run ? (GAME.run.gold | 0) : 0) + ' GOLD',
      W - 18, KEEP_TITLE_Y + 2, 8, '#e8bd63', 'right');
    text(knightName().toUpperCase() + '\'S HOME  ·  ' + felled().length + ' OF 13 KINGS FELLED', W - 18, KEEP_TITLE_Y + 16, 6, '#6f7a90', 'right');

    // footer
    rect(18, H - 22, W - 36, 1, 'rgba(120,132,156,0.2)');
    text(returnState
      ? ('ESC RETURNS TO LEVEL ' + ((GAME.levelIndex | 0) + 1) + '  ·  EXACTLY WHERE YOU LEFT')
      : ((typeof TOUCH_UI !== 'undefined' && TOUCH_UI)
        ? 'TAP AN ARCH TO ENTER  ·  TAP NAME TO RENAME'
        : 'LEFT / RIGHT WALK   ENTER USE   N NAME   ESC LEAVE'),
      18, H - 15, 6, returnState ? '#ffd76a' : '#6f7a90');
    rect(NAME_BTN.x, NAME_BTN.y, NAME_BTN.w, NAME_BTN.h, 'rgba(143,216,255,0.10)');
    rect(NAME_BTN.x, NAME_BTN.y, NAME_BTN.w, 1, 'rgba(143,216,255,0.5)');
    text('NAME  N', NAME_BTN.x + NAME_BTN.w / 2, NAME_BTN.y + 5, 6, '#8fd8ff', 'center');
    if (returnState) {
      rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, RETURN_BTN.h, 'rgba(159,232,106,0.16)');
      rect(RETURN_BTN.x, RETURN_BTN.y, RETURN_BTN.w, 1, 'rgba(159,232,106,0.75)');
      text('RETURN TO GAME', RETURN_BTN.x + RETURN_BTN.w / 2, RETURN_BTN.y + 5, 6, '#b6ff9a', 'center');
    } else {
      rect(530, H - 20, 92, 16, 'rgba(232,189,99,0.12)');
      rect(530, H - 20, 92, 1, 'rgba(232,189,99,0.5)');
      text('LEAVE  ESC', 576, H - 16, 6, '#e8bd63', 'center');
    }

    if (noticeT > 0 && notice) {
      const w = (typeof textWidth === 'function' ? textWidth(notice, 7) : 140) + 20;
      rect(W / 2 - w / 2, H - 44, w, 15, 'rgba(6,8,12,0.9)');
      rect(W / 2 - w / 2, H - 44, w, 1, '#e8bd63');
      text(notice, W / 2, H - 40, 7, '#ffe6a8', 'center');
    }

    if (panel) drawPanel();
  }

  // ---------------------------------------------------------------- panels
  function panelHead(title, sub) {
    rect(0, 0, W, H, 'rgba(3,4,8,0.82)');
    rect(P.x, P.y, P.w, P.h, 'rgba(12,10,8,1)');
    rect(P.x, P.y, P.w, 1, 'rgba(232,189,99,0.55)');
    rect(P.x, P.y + P.h - 1, P.w, 1, 'rgba(0,0,0,0.85)');
    rect(P.x, P.y, 1, P.h, 'rgba(232,189,99,0.2)');
    rect(P.x + P.w - 1, P.y, 1, P.h, 'rgba(232,189,99,0.2)');
    for (const [cx, cy] of [[P.x, P.y], [P.x + P.w - 3, P.y], [P.x, P.y + P.h - 3], [P.x + P.w - 3, P.y + P.h - 3]]) {
      rect(cx, cy, 3, 3, 'rgba(232,189,99,0.6)');
    }
    text(title, P.x + 18, P.y + 10, 16, '#f0cd7c');
    text(sub, P.x + 18, P.y + 30, 6, '#8b93a6');
    rect(P.x + 16, P.y + 40, P.w - 32, 1, 'rgba(232,189,99,0.3)');
    rect(BACK.x, BACK.y, BACK.w, BACK.h, 'rgba(232,189,99,0.12)');
    rect(BACK.x, BACK.y, BACK.w, 1, 'rgba(232,189,99,0.5)');
    text('BACK  ESC', BACK.x + BACK.w / 2, BACK.y + 6, 6, '#e8bd63', 'center');
  }

  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  function mythicColor() {
    return (typeof RARITY !== 'undefined' && RARITY[MYTHIC]) ? RARITY[MYTHIC].color : '#ff8a2b';
  }

  function drawSmith() {
    panelHead('THE BLACKSMITH', 'HE HAS BEEN AT THIS FORGE LONGER THAN THE CASTLE HAS STOOD');
    const bx = P.x + 18, by = P.y + 52;

    // ---- the forge: coals, chimney, anvil, tools on the wall
    rect(bx, by, 96, 152, 'rgba(0,0,0,0.45)');
    rect(bx, by, 96, 1, 'rgba(232,189,99,0.35)');
    rect(bx + 60, by + 2, 28, 112, '#17131a');
    rect(bx + 62, by + 2, 24, 1, '#2c2430');
    const fl = Math.sin(t * 8) * 1.6;
    rect(bx + 62, by + 96, 24, 26, '#241610');
    rect(bx + 64, by + 104 + fl, 20, 16, '#ff6a2b');
    rect(bx + 68, by + 98 + fl, 12, 20, '#ff8a3d');
    rect(bx + 71, by + 92 + fl, 6, 18, '#ffd76a');
    rect(bx + 73, by + 100, 3, 8, '#fff2c0');
    try { hvGlow(bx + 74, by + 106, 52, '#ff8a4d', 0.24); } catch (e) { /* ignore */ }
    // tools
    rect(bx + 6, by + 12, 2, 18, '#5a4632'); rect(bx + 2, by + 8, 10, 4, '#7b8497');
    rect(bx + 16, by + 20, 14, 2, '#6b4a2f'); rect(bx + 28, by + 16, 4, 8, '#8a8a98');
    // the smith
    rect(bx + 22, by + 28, 34, 22, '#3a2f28');
    rect(bx + 26, by + 46, 26, 46, '#4a3a30');
    rect(bx + 28, by + 32, 22, 16, '#0b0d13');
    rect(bx + 32, by + 37, 5, 3, '#ffb35c');
    rect(bx + 42, by + 37, 5, 3, '#ffb35c');
    rect(bx + 33, by + 45, 13, 2, '#2a1e18');
    rect(bx + 22, by + 70, 34, 34, '#2a2e3c');
    rect(bx + 22, by + 70, 34, 1, '#3a3e4e');
    rect(bx + 22, by + 84, 34, 3, '#6b4a2f');
    // hammer arm
    rect(bx + 56, by + 52, 4, 28, '#6b4a2f');
    rect(bx + 48, by + 46, 18, 7, '#8a8a98');
    rect(bx + 54, by + 46, 4, 7, '#5f6879');
    // anvil and cooling blade
    rect(bx + 6, by + 118, 26, 7, '#3a3e4e');
    rect(bx + 12, by + 125, 14, 12, '#2a2e38');
    rect(bx + 10, by + 112, 18, 2, '#ffb14a');
    try { hvGlow(bx + 19, by + 113, 20, mythicColor(), 0.2); } catch (e) { /* ignore */ }

    // ---- what he says
    const dx = bx + 112;
    const dw = P.w - 148;
    if (saleStep >= 0) {
      const s = SALE_LINES[saleStep];
      rect(dx - 6, P.y + 50, dw + 12, 96, 'rgba(232,189,99,0.06)');
      rect(dx - 6, P.y + 50, 1, 96, 'rgba(232,189,99,0.5)');
      text(s.who, dx, P.y + 54, 7, s.who === 'KNIGHT' ? '#8fd8ff' : '#ffb35c');
      const lines = wrap(s.text, dw, 7);
      let y = P.y + 70;
      for (const l of lines) { text(l, dx, y, 7, '#e8e0d0'); y += 11; }
      text('ENTER  ·  GO ON', dx, P.y + 132, 6, '#5f6879');
    } else {
      const lines = wrap(SMITH_LINES[smithLine], dw, 7);
      let y = P.y + 54;
      for (const l of lines) { text(l, dx, y, 7, '#c8d0e0'); y += 11; }
      text('R  \u00b7  ANOTHER WORD', dx, P.y + 132, 6, '#5f6879');
    }

    // ---- the blade on the bench
    const ox = P.x + 18, oy = P.y + 176, ow = P.w - 36;
    const owned = ownsGodsbane();
    const mc = mythicColor();
    rect(ox, oy, ow, 74, 'rgba(30,16,6,0.75)');
    rect(ox, oy, ow, 2, mc);
    rect(ox, oy, 2, 74, mc);
    rect(ox + ow - 2, oy, 2, 74, mc);
    rect(ox, oy + 72, ow, 2, 'rgba(255,138,43,0.5)');
    try { hvGlow(ox + 26, oy + 40, 70, mc, 0.14); } catch (e) { /* ignore */ }
    // the sword itself
    rect(ox + 16, oy + 16, 3, 44, '#ffd9a0');
    rect(ox + 14, oy + 12, 7, 5, mc);
    rect(ox + 12, oy + 58, 11, 3, '#8a6a3a');
    text('GODSBANE', ox + 34, oy + 6, 12, mc);
    text('DMG ' + fmtGold(GODSBANE_DMG) + '   \u00b7   SPD 0.95   \u00b7   REACH 1.12', ox + 34, oy + 24, 7, '#e8d6b8');
    text('THE SWORD THAT KILLED A GOD', ox + 34, oy + 36, 6, '#b08a3a');
    // the rarity badge
    rect(ox + ow - 82, oy + 6, 72, 15, mc);
    text('MYTHIC', ox + ow - 46, oy + 9, 8, '#1a0f04', 'center');
    if (owned) {
      text(carried() ? 'IN YOUR PACK' : 'FORGED  \u00b7  FREE TO TAKE', ox + ow - 10, oy + 30, 7, '#7fd2a0', 'right');
      text('ENTER  \u00b7  TAKE IT', ox + ow - 10, oy + 46, 7, '#e8bd63', 'right');
    } else {
      const can = (GAME.run.gold | 0) >= GODSBANE_PRICE;
      text(fmtGold(GODSBANE_PRICE) + ' GOLD', ox + ow - 10, oy + 30, 9, can ? '#ffd76a' : '#ff9a6a', 'right');
      text('ENTER  \u00b7  FORGE IT', ox + ow - 10, oy + 46, 7, '#e8bd63', 'right');
      if (!can) text('YOU CANNOT AFFORD IT', ox + 34, oy + 50, 6, '#c06060');
    }

    if (smithMsgT > 0 && smithMsg) text(smithMsg, P.x + P.w / 2, P.y + 264, 7, '#ffd76a', 'center');
    else text('GOLD  ' + fmtGold(GAME.run.gold | 0), P.x + 18, P.y + 264, 6, '#7b8497');
  }

  function drawGate() {
    panelHead('THE VIGIL GATE', returnState ? 'THE ROAD IS STILL WAITING WHERE YOU LEFT IT' : 'THE ROAD LEAVES FROM THIS HALL');
    const lv = clamp(GAME.levelIndex | 0, 0, LEVEL_TOTAL - 1);
    const area = (typeof LEVELS !== 'undefined' && LEVELS[lv]) ? String(LEVELS[lv].name) : 'THE ROAD';
    text('LEVEL ' + (lv + 1) + '  ·  ' + area.toUpperCase(), P.x + 18, P.y + 58, 12, '#ffe6a8');
    text(returnState ? 'YOUR VIGIL IS PAUSED, NOT LOST.' : (hadRun ? 'YOUR VIGIL IS WAITING ON THE ROAD.' : 'NO VIGIL STARTED. THE ROAD IS OPEN.'), P.x + 18, P.y + 78, 6, '#8b93a6');

    const rows = [
      ['GOLD', String(GAME.run.gold | 0)],
      ['KINGS FELLED', felled().length + ' / ' + LEVEL_TOTAL],
      ['DEATHS', String(GAME.deaths | 0)],
      ['PACK', (GAME.run.inventory || []).length + ' ITEMS']
    ];
    for (let i = 0; i < rows.length; i++) {
      const ry = P.y + 102 + i * 22;
      text(rows[i][0], P.x + 20, ry, 7, '#8b93a6');
      text(rows[i][1], P.x + 200, ry, 7, '#e8edf7', 'right');
      rect(P.x + 20, ry + 13, 180, 1, 'rgba(120,132,156,0.14)');
    }

    // quest ledger
    if (quests) {
      text('SIDE QUESTS', P.x + 224, P.y + 102, 7, '#f0cd7c');
      const sq = window.__journal;
      let y = P.y + 118;
      if (sq && sq.entries) {
        const list = sq.entries.filter(e => e.cat === 'sidequests');
        for (const e of list) {
          const on = sq.has(e.id);
          text((on ? '\u2022 ' : '\u00b7 ') + (on ? e.title : '???'), P.x + 224, y, 6, on ? '#c8d0e0' : '#4a5266');
          y += 10;
        }
      }
      text('QUESTS OPEN ON THE ROAD, AS THEY ALWAYS HAVE.', P.x + 224, P.y + 216, 5, '#5f6879');
    } else {
      rect(P.x + 224, P.y + 102, 250, 120, 'rgba(0,0,0,0.25)');
      text('THE ROAD', P.x + 234, P.y + 110, 8, '#f0cd7c');
      text('13 levels. 13 kings. One vigil.', P.x + 234, P.y + 126, 6, '#8b93a6');
      text('Random events open on the way,', P.x + 234, P.y + 140, 6, '#8b93a6');
      text('and side quests open with them.', P.x + 234, P.y + 150, 6, '#8b93a6');
      text('T  ·  READ THE QUEST LEDGER', P.x + 234, P.y + 172, 6, '#e8bd63');
    }

    text(returnState ? 'ENTER  ·  RETURN TO THE GAME' : (hadRun ? 'ENTER  ·  RESUME THE VIGIL' : 'ENTER  ·  BEGIN THE VIGIL'), P.x + 18, P.y + 214, 9, returnState ? '#b6ff9a' : '#e8bd63');
    text(returnState ? 'THE LEVEL, THE ROOM AND EVERY FOE ARE AS YOU LEFT THEM.' : 'N  ·  BEGIN A NEW RUN  (THE OLD ROAD IS LEFT BEHIND)', P.x + 18, P.y + 232, 6, '#8b93a6');
    text('YOUR GOLD, PACK AND UNLOCKS TRAVEL WITH YOU.', P.x + 18, P.y + 248, 6, '#5f6879');
  }

  function drawTrophy() {
    panelHead('THE TROPHY HALL', 'WHAT THE KNIGHT HAS DONE, AND WHO PAID FOR IT');
    const list = kings();
    const peace = (GAME.run && GAME.run.peace) ? GAME.run.peace : [];
    text('THE THIRTEEN', P.x + 18, P.y + 52, 7, '#f0cd7c');
    let y = P.y + 66;
    for (let i = 0; i < list.length; i++) {
      const k = list[i];
      const col = i < 7 ? 0 : 1;
      const row = i < 7 ? i : i - 7;
      const x = P.x + 18 + col * 172;
      const ry = P.y + 68 + row * 15;
      rect(x, ry - 3, 162, 13, k.dead ? 'rgba(232,189,99,0.10)' : 'rgba(255,255,255,0.02)');
      text(String(i + 1).padStart(2, '0'), x + 4, ry, 6, '#6f7a90');
      const nm = k.name.toUpperCase();
      text(nm.length > 20 ? nm.slice(0, 18) + '..' : nm, x + 20, ry + 1, 5, k.dead ? '#e8edf7' : '#4a5266');
      rect(x + 150, ry + 1, 8, 6, k.dead ? '#e8bd63' : (peace.indexOf(i) >= 0 ? '#a8ecff' : 'rgba(255,255,255,0.07)'));
      if (y < ry) y = ry;
    }
    text(felled().length + ' OF ' + LEVEL_TOTAL + ' KINGS FELLED', P.x + 18, P.y + 184, 8, '#e8bd63');
    text((peace.length ? peace.length + ' PARLEYED  ·  ' : '') + 'A GOLD MARK IS A KING WHO FELL', P.x + 18, P.y + 200, 6, '#5f6879');
    if (peace.length) text('A BLUE MARK IS A KING WHO LISTENED', P.x + 18, P.y + 210, 6, '#5f6879');

    // discoveries
    const dx = P.x + 360;
    text('DISCOVERIES', dx, P.y + 52, 7, '#f0cd7c');
    const cats = [
      ['main', 'KINGS'], ['eventbosses', 'EVENT BOSSES'], ['weapons', 'FINDINGS'],
      ['companions', 'FRIENDS'], ['events', 'EVENTS'], ['discoveries', 'SECRETS']
    ];
    let ry = P.y + 68;
    for (const [id, label] of cats) {
      const c = journalCount(id);
      text(label, dx, ry, 6, '#8b93a6');
      text(c.got + ' / ' + c.total, dx + 160, ry, 6, '#e8edf7', 'right');
      rect(dx, ry + 10, 160, 2, 'rgba(255,255,255,0.05)');
      rect(dx, ry + 10, 160 * (c.total ? c.got / c.total : 0), 2, '#7fd2a0');
      ry += 20;
    }
    // the pack's best arms stand on the wall, so the hall shows what was won
    text('ON DISPLAY', dx, ry + 2, 7, '#f0cd7c');
    const arms = (GAME.run.inventory || []).filter(it => it && (it.kind === 'weapon' || it.kind === 'armor'))
      .slice().sort((a, b) => itemScore(b) - itemScore(a)).slice(0, 2);
    if (!arms.length) text('NONE YET', dx, ry + 16, 6, '#4a5266');
    for (let i = 0; i < arms.length; i++) {
      const it = arms[i];
      const ax = dx + 2 + i * 58, ay = ry + 16;
      rect(ax, ay - 4, 54, 46, 'rgba(255,255,255,0.03)');
      rect(ax, ay + 40, 54, 1, itemColor(it));
      try { itemIcon(it, ax + 27, ay, 28); } catch (e) { /* no art */ }
      text(String(it.name).toUpperCase().slice(0, 8), ax + 27, ay + 44, 5, itemColor(it), 'center');
    }
    const relics = foundWeapons();
    if (relics.length) text(relics.length + ' FINDINGS IN THE BOOK', dx, ry + 68, 6, '#8b93a6');
    text('THIS HALL FILLS ITSELF AS YOU PLAY.', P.x + 18, P.y + 252, 6, '#5f6879');
  }

  // each friend has its own small portrait, so the hall shows who joined
  function friendSprite(id, x, y) {
    if (id === 'dragon') {
      rect(x + 2, y + 6, 14, 12, '#5a3a26');
      rect(x + 4, y + 2, 10, 6, '#6b4a30');
      rect(x + 5, y + 4, 2, 2, '#ffd76a');
      rect(x + 11, y + 4, 2, 2, '#ffd76a');
      rect(x - 2, y + 8, 4, 9, '#3a2a20');
      rect(x + 16, y + 8, 4, 9, '#3a2a20');
      rect(x + 6, y + 18, 2, 4, '#3a2a20');
      rect(x + 11, y + 18, 2, 4, '#3a2a20');
      rect(x + 6, y + 8, 6, 2, '#ff8a3d');
    } else if (id === 'beatrix') {
      rect(x + 2, y + 8, 14, 12, '#3a2a44');
      rect(x + 3, y + 2, 12, 8, '#4a3a5a');
      rect(x + 5, y + 5, 3, 2, '#c8a0ff');
      rect(x + 10, y + 5, 3, 2, '#c8a0ff');
      rect(x + 15, y + 2, 2, 16, '#8a8a98');
      rect(x + 13, y + 1, 6, 2, '#c8d0e0');
    } else if (id === 'doc') {
      rect(x + 3, y + 4, 14, 5, '#6b4a2f');
      rect(x + 5, y + 9, 10, 3, '#8a6a3a');
      rect(x + 4, y + 12, 12, 8, '#2a2e3c');
      rect(x + 6, y + 14, 2, 2, '#8fd8ff');
      rect(x + 11, y + 14, 2, 2, '#8fd8ff');
      rect(x + 15, y + 6, 3, 10, '#4a4a56');
      rect(x + 14, y + 14, 5, 2, '#6b4a2f');
    } else if (id === 'chief') {
      rect(x + 2, y + 4, 15, 16, '#2a4436');
      rect(x + 3, y + 3, 13, 5, '#3a6a4a');
      rect(x + 4, y + 8, 11, 3, '#8fd8a0');
      rect(x + 5, y + 12, 3, 2, '#ffd76a');
      rect(x + 11, y + 12, 3, 2, '#ffd76a');
      rect(x + 18, y + 8, 2, 10, '#8b93a6');
    } else {
      rect(x + 3, y + 3, 12, 17, '#2a2e3c');
      rect(x + 5, y + 5, 8, 7, '#10141c');
      rect(x + 6, y + 7, 2, 2, '#ffd76a');
      rect(x + 10, y + 7, 2, 2, '#ffd76a');
    }
  }

  function drawFriends() {
    panelHead('COMPANION HALL', 'THE FRIENDS THE VIGIL HAS GIVEN YOU');
    const list = friends();
    if (!list.length) {
      text('NO FRIEND HAS JOINED YOU YET.', P.x + 18, P.y + 70, 9, '#8b93a6');
      text('THEY COME FROM THE EVENTS: THE HOARD, THE BRIDE, THE WEST, THE SHIP.',
        P.x + 18, P.y + 92, 6, '#5f6879');
      text('THEY WILL FIND YOU ON THE ROAD.', P.x + 18, P.y + 104, 6, '#5f6879');
      return;
    }
    if (friendSel >= list.length) friendSel = 0;
    const called = (window.__summon && typeof window.__summon.pick === 'number') ? window.__summon.pick : -1;
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      const ry = P.y + 58 + i * 34;
      const on = i === friendSel;
      rect(P.x + 18, ry - 6, P.w - 36, 30, on ? 'rgba(232,189,99,0.12)' : 'rgba(255,255,255,0.03)');
      if (on) rect(P.x + 18, ry - 6, 2, 30, '#e8bd63');
      // the friend itself, not a generic hood
      friendSprite(id, P.x + 30, ry - 4);
      text(FRIEND_NAME[id] || id.toUpperCase(), P.x + 52, ry, 9, on ? '#ffe6a8' : '#c8d0e0');
      text(FRIEND_NOTE[id] || '', P.x + 52, ry + 13, 6, '#7b8497');
      if (i === called) text('YOUR CALL', P.x + P.w - 30, ry + 4, 6, '#7fd2a0', 'right');
    }
    text('UP / DOWN PICK   ENTER SET THE CALL   \u00b7   IN THE FIELD: Y+X', P.x + 18, P.y + P.h - 46, 6, '#8b93a6');
    text('ONE FRIEND ANSWERS THE CALL. THE OTHERS STILL FIGHT BESIDE YOU.', P.x + 18, P.y + P.h - 34, 6, '#5f6879');
  }

  function drawMerchant() {
    panelHead("WAYFARER'S WARES", 'THE KEEPER TRADES IN THE HALL TONIGHT');
    const stock = shopStock();
    const gold = GAME.run.gold | 0;
    text(gold + ' GOLD', P.x + P.w - 18, P.y + 10, 10, '#e8bd63', 'right');
    if (!stock.length) { text('THE STALL IS EMPTY', P.x + 18, P.y + 70, 8, '#8b93a6'); return; }
    if (shopIdx >= stock.length) shopIdx = 0;
    for (let i = 0; i < stock.length; i++) {
      const o = stock[i];
      const ry = P.y + 54 + i * 42;
      const on = i === shopIdx;
      rect(P.x + 18, ry - 6, P.w - 36, 38, on ? 'rgba(232,189,99,0.10)' : 'rgba(255,255,255,0.03)');
      if (on) rect(P.x + 18, ry - 6, 2, 38, '#e8bd63');
      const name = o.kind === 'flask' ? o.name.toUpperCase() : o.item.name.toUpperCase();
      const col = o.kind === 'flask' ? '#7fd2a0' : (typeof itemColor === 'function' ? itemColor(o.item) : '#e8edf7');
      if (o.item && typeof window.itemIcon === 'function') {
        try { window.itemIcon(o.item, P.x + 30, ry + 4, 22); } catch (e) { /* no art */ }
      } else {
        rect(P.x + 34, ry + 6, 14, 14, o.sold ? '#2a2e3c' : '#7fd2a0');
      }
      text(name, P.x + 60, ry, 9, o.sold ? '#5f6879' : col);
      const desc = o.kind === 'flask' ? o.desc : (typeof itemDesc === 'function' ? itemDesc(o.item) : '');
      text(String(desc).toUpperCase(), P.x + 60, ry + 14, 6, o.sold ? '#3f4657' : '#8b93a6');
      text(o.sold ? 'SOLD' : o.price + ' GOLD', P.x + P.w - 30, ry + 4,
        7, o.sold ? '#4a5266' : (gold >= o.price ? '#e8bd63' : '#c06060'), 'right');
    }
    if (shopMsgT > 0 && shopMsg) text(shopMsg, P.x + P.w / 2, P.y + P.h - 46, 7, '#ffd76a', 'center');
    text('UP / DOWN PICK   ENTER BUY   \u00b7   SOLD ITEMS STAY SOLD TONIGHT', P.x + 18, P.y + P.h - 34, 6, '#5f6879');
  }

  function drawTraining() {
    panelHead('TRAINING GROUNDS', 'A POST, A SWORD, AND NO ONE TO IMPRESS');
    const run = GAME.run;
    const eq = run.equipped.weapon;
    // the post
    const px = P.x + 120, py = P.y + 66;
    try { hvShadowBlob(px, py + 96, 26, 6, 0.4); } catch (e) { /* ignore */ }
    rect(px - 6, py + 20, 12, 78, '#5a3a22');
    rect(px - 6, py + 20, 2, 78, '#7a5232');
    rect(px - 22, py + 16, 44, 8, '#6b4a2f');
    rect(px - 18, py + 8, 36, 10, '#c8bca4');
    rect(px - 14, py + 34, 28, 30, '#c8bca4');
    rect(px - 14, py + 34, 28, 1, '#e8e0d0');
    for (let i = 0; i < 3; i++) rect(px - 12 + i * 9, py + 40, 6, 1, '#8a7a66');
    if (postFlash > 0) rect(px - 18, py + 8, 36, 56, 'rgba(255,255,255,0.35)');
    // hp bar
    const bw = 160;
    rect(px - bw / 2, py + 104, bw, 5, 'rgba(0,0,0,0.6)');
    rect(px - bw / 2, py + 104, bw * clamp(postHp / POST_HP, 0, 1), 5, '#c06060');
    text('THE POST', px, py + 114, 6, '#8b93a6', 'center');

    // readout
    const rx = P.x + 260;
    text('YOUR HAND', rx, P.y + 60, 7, '#f0cd7c');
    text(eq ? eq.name.toUpperCase() : 'BARE HANDS', rx, P.y + 76, 10, eq ? '#e8edf7' : '#8b93a6');
    let st = null;
    try { st = computeStats(run); } catch (e) { st = null; }
    text('DAMAGE ' + Math.round(st ? st.dmg : 0) + '   \u00b7   SPEED ' + (st ? st.atkSpd.toFixed(2) : '1.00'),
      rx, P.y + 92, 6, '#9aa3b2');
    text('LAST HIT  ' + (postLast || 0), rx, P.y + 116, 7, '#ffd76a');
    text('HITS  ' + postHits + '   \u00b7   TOTAL ' + postTotal, rx, P.y + 130, 6, '#8b93a6');
    const dps = postT > 0 ? Math.round(postTotal / postT * 60) : 0;
    text('DRILL RATE  ' + dps + ' / MIN', rx, P.y + 144, 6, '#7fd2a0');

    text('ENTER / J  ·  STRIKE', P.x + 18, P.y + 200, 8, '#e8bd63');
    text('UP / DOWN  ·  CHANGE WEAPON', P.x + 18, P.y + 216, 6, '#8b93a6');
    text('R  ·  RAISE A FRESH POST', P.x + 18, P.y + 228, 6, '#8b93a6');
    text('NO GOLD, NO DROPS, NO JOURNAL PAGE. THE ROAD DOES NOT SEE THIS.', P.x + 18, P.y + 248, 6, '#5f6879');
  }

  function drawPanel() {
    if (panel === 'smith') drawSmith();
    else if (panel === 'gate') drawGate();
    else if (panel === 'trophy') drawTrophy();
    else if (panel === 'friends') drawFriends();
    else if (panel === 'merchant') drawMerchant();
    else if (panel === 'training') drawTraining();
    else panel = null;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'keep') {
      // the hall draws itself, so the pad must be read here, not in render
      if (window.__pad && window.__pad.poll) window.__pad.poll();
      updateKeep(dt);
      endFrameInput();
      return;
    }
    // a finished vigil can still go home, but Enter now starts New Game+
    if (g && g.mode === 'win' && just.KeyK) {
      openKeep();
      endFrameInput();
      return;
    }
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    const g = GAME;
    if (g && g.mode === 'keep') { drawKeep(); return; }
    // the naming screen opens over the hall, so the hall stays behind it
    if (g && g.mode === 'name' && open) { drawKeep(); return; }
    baseRender();
    if (g && g.mode === 'win') {
      text('K  ·  RETURN TO THE HOLLOW KEEP', W / 2, 318, 6, '#8b93a6', 'center');
    }
  };

  // a new run always starts with the blade, once it has been forged
  const baseStart = startNewGame;
  startNewGame = function () {
    baseStart();
    if (!ownsGodsbane()) return;
    const run = GAME.run;
    if (!run || !run.inventory) return;
    if (run.inventory.some(it => it && it.base === 'godsbane')) return;
    run.inventory.push(godsbaneItem());
    try { refreshStats(); } catch (e) { /* ignore */ }
    noteBlade();
  };

  window.__keep = {
    open: () => openKeep(false),
    close: closeKeep,
    visit: visitFromGame,
    returnToGame,
    get returning() { return !!returnState; },
    get returnBtn() { return returnState ? { x: RETURN_BTN.x, y: RETURN_BTN.y, w: RETURN_BTN.w, h: RETURN_BTN.h } : null; },
    get savedEnemies() { return returnState ? returnState.enemies.length : 0; },
    stations: () => STATIONS.map(s => s.id),
    get isOpen() { return open; },
    get station() { return STATIONS[sel].id; },
    set station(v) {
      const i = STATIONS.findIndex(s => s.id === v);
      if (i >= 0) { sel = i; walk = archX(i); }
    },
    get panel() { return panel; },
    openPanel,
    back: panelBack,
    enter: enterCampaign,
    buy: buyGodsbane,
    owns: ownsGodsbane,
    godsbanePrice: GODSBANE_PRICE,
    godsbaneDmg: GODSBANE_DMG,
    godsbaneRarity: MYTHIC,
    priceText: () => fmtGold(GODSBANE_PRICE),
    goldText: () => fmtGold(GAME.run ? (GAME.run.gold | 0) : 0),
    mythicColor,
    get sale() { return saleStep; },
    nextSale: () => nextSaleLine(),
    get smithLine() { return smithLine; },
    set smithLine(v) { smithLine = Math.max(0, (v | 0) % SMITH_LINES.length); },
    get smithMsg() { return smithMsg; },
    carried: () => !!carried(),
    friends,
    pickFriend: () => pickFriend(),
    set friendSel(v) { friendSel = Math.max(0, v | 0); },
    get friendSel() { return friendSel; },
    kings,
    felled: () => felled().slice(),
    foundWeapons: () => foundWeapons().map(e => e.id),
    stock: () => shopStock().map(o => ({ name: o.kind === 'flask' ? o.name : o.item.name, price: o.price, sold: o.sold })),
    buyStock: i => buyStock(i),
    get shopIndex() { return shopIdx; },
    set shopIndex(v) { shopIdx = v | 0; },
    swing: () => swing(),
    cycleWeapon: d => cycleWeapon(d || 1),
    get post() { return { hp: postHp, maxHp: POST_HP, hits: postHits, total: postTotal, last: postLast }; },
    resetPost: () => { postHp = POST_HP; postHits = 0; postTotal = 0; postT = 0; },
    get quests() { return quests; },
    kill: () => closeKeep(),
    _layout: { archX, archBox, stationAt, P, BACK }
  };
})();
