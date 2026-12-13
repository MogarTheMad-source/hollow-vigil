/* Hollow Vigil: the random event diagnostic panel.
   A developer screen, hidden from players. It lists every event, its chance,
   its trigger, whether it can fire right now, how many times it has been
   rolled, fired and finished, and the last result. A live log shows each
   trigger point and what came of it.

   It only watches. It never rolls, never changes a chance and never gives a
   reward. Open it with Ctrl+Shift+E, or call __evd.toggle(). */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  // ---------------------------------------------------------------- catalog
  // The chance and the trigger of every event, read from its own file.
  const CAT = [
    { id: 'rift', name: 'THE RIFT', group: 'run', plan: 'riftPlan', chance: 0.15, trigger: 'RUN START' },
    { id: 'past', name: 'THE PAST', group: 'run', plan: 'pastPlan', chance: 0.10, trigger: 'RUN START' },
    { id: 'hunter', name: 'THE HUNTER', group: 'run', plan: 'hunterPlan', chance: 0.01, trigger: 'RUN START' },
    { id: 'pirates', name: 'PIRATE RAID', group: 'run', plan: 'piratePlan', chance: 0.10, trigger: 'RUN START' },
    { id: 'west', name: 'THE OLD WEST', group: 'run', plan: 'westPlan', chance: 0.03, trigger: 'RUN START' },
    { id: 'bride', name: 'THE BRIDE', group: 'run', plan: 'bride', chance: 0.01, trigger: 'RUN START' },
    { id: 'godzilla', name: 'GODZILLA', group: 'run', chance: 0.01, trigger: 'IN PLAY ONCE' },
    { id: 'temple', name: 'THE TEMPLE TRAP', group: 'run', chance: 0.01, trigger: 'IN PLAY ONCE' },
    { id: 'ufo', name: 'UFO CRASH', group: 'level', plan: 'ufoPlan', chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'mimic', name: 'THE MIMIC CHEST', group: 'level', state: 'mimic', hit: ['chest', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'giant', name: 'THE ANCIENT GIANT', group: 'level', state: 'giant', hit: ['dormant', 'awake', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'kraken', name: 'THE KRAKEN', group: 'level', state: 'kraken', hit: ['dormant', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'pizza', name: 'PIZZA DELIVERY', group: 'level', state: 'pizza', hit: ['pending', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'clover', name: 'THE CLOVER KING', group: 'level', state: 'clover', hit: ['rainbow', 'taken', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'pelican', name: 'THE PELICAN', group: 'level', state: 'pelican', hit: ['dormant', 'won'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'wasteland', name: 'THE WASTELAND', group: 'level', plan: 'wastePlan', chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'hawaiian', name: 'THE HAWAIIAN SHIRT JOB', group: 'level', plan: 'hawaiianPlan', api: '__hawaiian', chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'fish', name: 'THE DIPLOMATIC FISH', group: 'level', fish: true, chance: 0.001, trigger: 'LEVEL LOAD' },
    { id: 'secret', name: 'THE HIDDEN ROOM', group: 'level', secret: true, chance: 0.45, trigger: 'LEVEL LOAD' },
    { id: 'dragonball', name: 'THE SAIYAN CRATER', group: 'level', state: 'dragon', hit: ['waiting', 'taken', 'done'], chance: 0.01, trigger: 'LEVEL LOAD' },
    { id: 'frieza', name: 'THE TYRANT', group: 'level', state: 'frieza', hit: ['taken', 'done'], chance: 1, trigger: 'AFTER PART 1' },
    { id: 'frieza3', name: 'THE LAST CHASE', group: 'level', state: 'frieza3', hit: ['taken', 'done'], chance: 1, trigger: 'AFTER PART 2 LOSS' },
    // The ten rooms behind a hidden door. They roll one after another, in this
    // order, so the panel counts the same chain the game does: every room up to
    // the one that opens rolled and missed, and the rooms below it never rolled.
    { id: 'concert', name: 'THE LAST SHOW', group: 'room', api: '__concert', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'poker', name: 'THE POKER GAME', group: 'room', api: '__poker', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'devroom', name: 'THE DEVELOPER ROOM', group: 'room', api: '__devroom', chance: 0.001, trigger: 'IN A ROOM' },
    { id: 'aquarium', name: 'THE AQUARIUM', group: 'room', api: '__aquarium', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'disco', name: 'THE UNDEAD DISCO', group: 'room', api: '__disco', chance: 0.005, trigger: 'IN A ROOM' },
    { id: 'fortune', name: 'THE FORTUNE TELLER', group: 'room', api: '__fortune', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'mirror', name: 'THE OTHER KNIGHT', group: 'room', api: '__mirror', chance: 0.005, trigger: 'IN A ROOM' },
    { id: 'ghost', name: 'THE LONELY GHOST', group: 'room', api: '__ghost', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'fnaf', name: 'THE OLD PIZZERIA', group: 'room', api: '__fnaf', chance: 0.01, trigger: 'IN A ROOM' },
    { id: 'lunar', name: 'LUNAR CHEESE CRISIS', group: 'level', plan: 'lunarPlan', api: '__lunar', chance: 0.00001, trigger: 'LEVEL LOAD' },
    { id: 'dragon', name: "DRAGON'S HOARD", group: 'chest', api: '__dragon', chance: 0.03, trigger: 'CHEST OPEN' },
    { id: 'gb', name: 'THE GAME BOY', group: 'chest', api: '__gb', chance: 0.01, trigger: 'CHEST OPEN' },
    { id: 'hell', name: 'HELL GATE', group: 'death', api: '__hell', chance: 0.01, trigger: 'DEATH' },
    { id: 'valhalla', name: 'VALHALLA', group: 'death', api: '__valhalla', chance: 0.01, trigger: 'DEATH' },
    { id: 'heaven', name: 'HEAVEN', group: 'death', api: '__heaven', chance: 0.005, trigger: 'DEATH' },
    { id: 'sea', name: 'THE SUNKEN SEA', group: 'pit', api: '__sea', chance: 0.01, trigger: 'PIT FALL' },
    { id: 'rancor', name: 'THE RANCOR', group: 'pit', api: '__rancor', chance: 0.01, trigger: 'PIT FALL' },
    { id: 'bard', name: 'THE SKELETON BARD', group: 'bard', api: '__bard', chance: 0.01, trigger: 'BOSS APPEARS' }
  ];
  const BY = {};
  for (const e of CAT) BY[e.id] = e;

  // ---------------------------------------------------------------- counters
  const M = {};
  function reset() {
    for (const e of CAT) {
      M[e.id] = { opp: 0, rolls: 0, hits: 0, fires: 0, done: 0, loaded: 0, failed: 0, last: '—', why: '—' };
    }
    log.length = 0;
    seenRun = null;
    lastLevelDone = null;
    roomOpen = false;
    bardBoss = null;
  }
  let seenRun = null;
  let roomOpen = false;           // a hidden room is open right now
  let bardBoss = null;            // the boss whose entrance was already counted
  const seenPlans = {};          // field -> the plan object already counted
  const wasActive = {};
  let doneStamp = 0;
  let lastLevelDone = null;

  const log = [];
  const LOG_MAX = 80;
  function note(s) {
    log.push({ t: (GAME && GAME.time) || 0, s: String(s) });
    if (log.length > LOG_MAX) log.shift();
  }

  function api(id) {
    const e = BY[id];
    if (!e || !e.api) return null;
    try { return window[e.api] || null; } catch (err) { return null; }
  }

  function isActive(id) {
    const a = api(id);
    if (!a) return false;
    try {
      if (a.active === true) return true;
      if (typeof a.stage === 'string' && a.stage && a.stage !== 'none' && a.stage !== 'idle') return true;
      if (a.stage && typeof a.stage === 'object') return true;
      return false;
    } catch (err) { return false; }
  }

  // Which room is open behind a hidden door. Eight of the ten rooms build a
  // level of their own, so the level name names the room; poker and the dev
  // room share the plain room level and say so through their own API.
  const ROOM_NAMES = {
    'The Last Show on Earth': 'concert',
    'The Underground Aquarium': 'aquarium',
    'The Undead Disco': 'disco',
    'The Fortune Teller': 'fortune',
    'The Other Knight': 'mirror',
    'The Lonely Ghost': 'ghost',
    "FREDDY FAZBEAR'S PIZZA": 'fnaf',
    'THE LUNAR CHEESE FIELDS': 'lunar'
  };

  function roomKind() {
    try {
      if (!window.__secret || !window.__secret.active) return null;
      if (window.__poker && window.__poker.active) return 'poker';
      if (window.__devroom && window.__devroom.active) return 'devroom';
      const n = GAME && GAME.level && GAME.level.def && GAME.level.def.name;
      return ROOM_NAMES[n] || 'ordinary';
    } catch (err) { return null; }
  }

  // a room row is on only while that room is the one that opened
  function rowActive(e) {
    if (e.group === 'room') return roomKind() === e.id;
    return isActive(e.id);
  }

  // which world is holding the game, if any
  function busyWith() {
    for (const e of CAT) {
      if (e.group === 'death' || e.group === 'run' || e.group === 'level' || e.group === 'chest' || e.group === 'pit') {
        if (isActive(e.id)) return e.id;
      }
    }
    return null;
  }

  function planHit(e, run) {
    if (e.id === 'bride') {
      const b = run.bride;
      return !!(b && b.plan && b.plan.hit);
    }
    const p = e.plan ? run[e.plan] : null;
    return !!(p && p.hit);
  }

  function planExists(e, run) {
    if (e.id === 'bride') return !!(run.bride && run.bride.plan);
    return !!(e.plan && run[e.plan]);
  }

  function hexId(id) { return id; }

  // ---------------------------------------------------------------- watchers
  // run plans: created once per run, so count the first time we see them
  function watchRun() {
    const g = GAME;
    if (!g || !g.run) return;
    const run = g.run;
    if (run !== seenRun) {
      seenRun = run;
      for (const k in seenPlans) delete seenPlans[k];
    }
    for (const e of CAT) {
      if (e.group !== 'run' || !e.plan) continue;
      if (e.id === 'bride') {
        const b = run.bride && run.bride.plan;
        if (!b || seenPlans.bride === b) continue;
        seenPlans.bride = b;
        M.bride.rolls++;
        M.bride.last = b.hit ? 'HIT ' + Math.round(b.hit * 100) / 100 + '%' : 'MISS';
        if (b.hit) M.bride.hits++;
        note('RUN ROLL bride ' + (b.hit ? 'HIT' : 'MISS'));
        continue;
      }
      const p = run[e.plan];
      if (!p || seenPlans[e.plan] === p) continue;
      seenPlans[e.plan] = p;
      M[e.id].rolls++;
      M[e.id].last = p.hit ? 'HIT' : 'MISS';
      if (p.hit) M[e.id].hits++;
      note('RUN ROLL ' + e.id + ' ' + (p.hit ? 'HIT at level ' + p.at : 'MISS'));
    }
    // godzilla rolls inside its own update: a hit is visible as the event
    if (isActive('godzilla') && !wasActive.godzilla) {
      M.godzilla.rolls++;
      M.godzilla.hits++;
      note('RUN ROLL godzilla HIT');
    }
    wasActive.godzilla = isActive('godzilla');
    if (isActive('temple') && !wasActive.temple) {
      M.temple.rolls++;
      M.temple.hits++;
      note('RUN ROLL temple HIT');
    }
    wasActive.temple = isActive('temple');
  }

  // after a level load: count the plan a level event received
  function watchLevelLoad(levelIndex, before) {
    const g = GAME;
    if (!g || !g.run || !g.level) return;
    const run = g.run;
    if (g.level.def && /The Hoard|Valhalla|Hell|Under the Sea|The Alien Ship|The Black Tide|The Past|The Old West|The Hidden Room|The Drowned Storm|Reach|The Wasteland|The Rift|The City|The Bride/.test(g.level.def.name)) return;

    for (const e of CAT) {
      if (e.group !== 'level') continue;
      const m = M[e.id];
      m.opp++;
      if (e.secret) {
        m.rolls++;
        const hit = !!g.level.secretDoor;
        m.last = hit ? 'HIT' : 'MISS';
        if (hit) m.hits++;
        note('LEVEL ROLL secret ' + (hit ? 'HIT' : 'MISS') + ' (level ' + (levelIndex + 1) + ')');
        continue;
      }
      if (e.fish) {
        m.rolls++;
        const hit = !!run.strangerMet && !(before && before.strangerMet);
        m.last = hit ? 'HIT' : 'MISS';
        if (hit) m.hits++;
        note('LEVEL ROLL fish ' + (hit ? 'HIT' : 'MISS') + ' (level ' + (levelIndex + 1) + ')');
        continue;
      }
      if (e.plan) {
        const p = run[e.plan];
        if (!p || p === before) continue;      // the run's one roll is already done
        if (seenPlans[e.plan] === p) continue;
        seenPlans[e.plan] = p;
        m.rolls++;
        m.last = p.hit ? 'HIT' : 'MISS';
        if (p.hit) m.hits++;
        note('LEVEL ROLL ' + e.id + ' ' + (p.hit ? 'HIT' : 'MISS'));
        continue;
      }
      if (e.state) {
        const v = run[e.state];
        if (v === undefined) { m.last = 'NO PLAN'; continue; }
        if (before && before[e.state] !== undefined && before[e.state] === v) continue;
        if (seenPlans[e.state] === v) continue;
        seenPlans[e.state] = v;
        m.rolls++;
        const hit = e.hit.indexOf(v) >= 0;
        m.last = hit ? 'HIT' : 'MISS';
        if (hit) m.hits++;
        note('LEVEL ROLL ' + e.id + ' ' + (hit ? 'HIT (' + v + ')' : 'MISS'));
      }
    }
  }

  // A hidden room makes its roll once, when it is made. Walk the chain in
  // catalog order: the first room that is open is the winner, and everything
  // above it rolled and missed. If no room is open, the door was ordinary and
  // every variant rolled and missed.
  function watchRooms() {
    const kind = roomKind();
    const on = !!kind;
    if (on && !roomOpen) {
      const winner = kind === 'ordinary' ? null : kind;
      let spent = false;
      for (const e of CAT) {
        if (e.group !== 'room') continue;
        const m = M[e.id];
        m.opp++;
        if (spent) { m.last = 'NO ROLL'; continue; }
        const hit = e.id === winner;
        m.rolls++;
        m.last = hit ? 'HIT' : 'MISS';
        if (hit) { m.hits++; spent = true; }
      }
      note('ROOM MADE — ' + (winner ? winner + ' HIT' : 'an ordinary room'));
    }
    roomOpen = on;
  }

  // The Bard rolls once for each boss that walks in.
  function watchBard() {
    const g = GAME;
    const boss = g && g.boss;
    if (boss && !boss.dead && boss !== bardBoss) {
      bardBoss = boss;
      const hit = isActive('bard');
      M.bard.rolls++;
      M.bard.last = hit ? 'HIT' : 'MISS';
      if (hit) M.bard.hits++;
      note('BOSS ROLL bard ' + (hit ? 'HIT' : 'MISS'));
    } else if (!boss) {
      bardBoss = null;
    }
  }

  function watchActive() {
    for (const e of CAT) {
      const on = rowActive(e);
      if (on && !wasActive[e.id]) {
        M[e.id].fires++;
        M[e.id].loaded++;
        M[e.id].last = 'FIRED';
        note('FIRE ' + e.id + ' loaded on level ' + ((GAME.levelIndex | 0) + 1));
      }
      wasActive[e.id] = on;
    }
    try { watchRooms(); } catch (e) { /* private */ }
    try { watchBard(); } catch (e) { /* private */ }
    // done: the event wrote itself into the journal, or its API says so
    if (!shown && !(GAME && GAME.devTest)) return;   // the slow sweep is for developers only
    const now = (GAME && GAME.time) || 0;
    if (now - doneStamp < 1) return;
    doneStamp = now;
    const j = window.__journal;
    for (const e of CAT) {
      let done = false;
      try {
        if (e.id === 'west' && GAME.run && GAME.run.doc) done = true;
        if (e.id === 'dragon' && window.__dragon && window.__dragon.friend) done = true;
        if (e.id === 'gb' && window.__gb && window.__gb.champion) done = true;
        if (e.id === 'bride' && window.__bride && window.__bride.done) done = true;
      } catch (err) { /* no api */ }
      if (!done && j) {
        try {
          const ids = (window.__dev && window.__dev.journalIds) ? window.__dev.journalIds(e.id) : [];
          for (const id of ids) if (j.has(id)) { done = true; break; }
        } catch (err) { /* no journal */ }
      }
      if (done && !M[e.id].done) {
        M[e.id].done = 1;
        note('DONE ' + e.id);
      }
    }
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    if (shown) return;                    // the panel freezes the world
    const g = GAME;
    if (!g || !g.run || !g.level) { baseUpdate(dt); return; }
    try { watchRun(); } catch (e) { /* private */ }
    baseUpdate(dt);
    try { watchActive(); } catch (e) { /* private */ }
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    const before = (GAME && GAME.run) ? {
      strangerMet: GAME.run.strangerMet,
      ufoPlan: GAME.run.ufoPlan, wastePlan: GAME.run.wastePlan,
      mimic: GAME.run.mimic, giant: GAME.run.giant, kraken: GAME.run.kraken,
      pizza: GAME.run.pizza, clover: GAME.run.clover, pelican: GAME.run.pelican
    } : null;
    baseLoadLevel(i, fresh);
    try { watchLevelLoad(i, before); } catch (e) { /* private */ }
    try { watchActive(); } catch (e) { /* private */ }
  };

  const baseStart = startNewGame;
  startNewGame = function () {
    baseStart.apply(this, arguments);
    seenRun = null;
    for (const k in seenPlans) delete seenPlans[k];
    note('NEW RUN — the run plans are rolled');
  };

  const baseOpenChest = openChest;
  openChest = function (g, c) {
    const wasOpen = !!(c && c.opened);
    baseOpenChest(g, c);
    if (wasOpen) return;
    // both chest events had one chance on this chest
    M.dragon.opp++; M.gb.opp++;
    const hoard = isActive('dragon');
    const gb = !!(g && g.run && g.run.gbFound);
    if (hoard) { M.dragon.rolls++; M.dragon.hits++; M.dragon.last = 'HIT'; }
    else if (!(window.__dragon && window.__dragon.disabled)) { M.dragon.rolls++; M.dragon.last = 'MISS'; }
    if (gb) { M.gb.rolls++; M.gb.hits++; M.gb.last = 'HIT'; }
    else if (!(window.__gb && window.__gb.disabled)) { M.gb.rolls++; M.gb.last = 'MISS'; }
    note('CHEST OPEN — dragon ' + (hoard ? 'HIT' : 'roll/miss') + ' · game boy ' + (gb ? 'HIT' : 'roll/miss'));
    try { watchActive(); } catch (e) { /* private */ }
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const run = (g || GAME) && (g || GAME).run;
    const bossFight = !!(g || GAME) && !!((g || GAME).boss && !(g || GAME).boss.dead);
    basePlayerDie(g);
    M.hell.opp++; M.valhalla.opp++; M.heaven.opp++;
    const hell = isActive('hell'), val = isActive('valhalla'), heav = isActive('heaven');
    if (hell) { M.hell.rolls++; M.hell.hits++; M.hell.last = 'HIT'; }
    else { M.hell.rolls++; M.hell.last = 'MISS'; }
    if (val) { M.valhalla.rolls++; M.valhalla.hits++; M.valhalla.last = bossFight ? 'HIT (BOSS 15%)' : 'HIT'; }
    else { M.valhalla.rolls++; M.valhalla.last = 'MISS'; }
    if (heav) { M.heaven.rolls++; M.heaven.hits++; M.heaven.last = 'HIT'; }
    else { M.heaven.rolls++; M.heaven.last = 'MISS'; }
    note('DEATH' + (bossFight ? ' AT A BOSS' : '') + ' — hell ' + (hell ? 'HIT' : 'miss') +
      ' · Valhalla ' + (val ? 'HIT' : 'miss') + ' · Heaven ' + (heav ? 'HIT' : 'miss'));
    try { watchActive(); } catch (e) { /* private */ }
  };

  // ---------------------------------------------------------------- the panel
  let shown = false;
  let scroll = 0;
  let armed = false;          // players never pay for the bookkeeping

  function stateText(e) {
    const m = M[e.id];
    if (rowActive(e)) return 'ACTIVE';
    if (e.group === 'death') return 'ON DEATH';
    if (e.group === 'pit') return 'ON FALL';
    if (e.group === 'chest') {
      if (window.__dragon && window.__dragon.disabled && e.id === 'dragon') return 'OFF (TEST)';
      if (window.__gb && window.__gb.disabled && e.id === 'gb') return 'OFF (TEST)';
      return 'ON CHEST';
    }
    // a room and the Bard only roll inside something else, so they never block
    if (e.group === 'room') return 'IN A ROOM';
    if (e.group === 'bard') return 'ON BOSS';
    const busy = busyWith();
    if (busy && busy !== e.id) return 'BLOCK ' + busy.toUpperCase();
    if (e.group === 'run') {
      if (!GAME.run) return 'NO RUN';
      if (e.id === 'godzilla') return 'READY IN PLAY';
      if (e.id === 'bride') return (GAME.run.bride && GAME.run.bride.met) ? 'MET' : 'ROLLED';
      if (GAME.run[e.plan]) return 'ROLLED';
      return 'READY';
    }
    if (e.group === 'level') {
      if (e.plan && GAME.run && GAME.run[e.plan]) return 'SPENT';
      if (!e.secret && !e.fish && e.state && GAME.run && GAME.run[e.state] !== undefined && GAME.run[e.state] !== 'none') return 'SPENT';
      return 'ON LEVEL';
    }
    return 'READY';
  }

  function drawPanel() {
    rect(0, 0, W, H, '#05070a');
    rect(0, 0, W, 1, 'rgba(232,189,99,0.6)');
    const test = !!(GAME && GAME.devTest);
    text('RANDOM EVENT DIAGNOSTIC', 8, 6, 10, '#f0cd7c');
    if (test) text('TEST MODE', 8 + 190, 8, 7, '#ff6a6a');
    text('WATCHING ONLY · NO ROLL IS CHANGED · CTRL+SHIFT+E', W - 8, 8, 5, '#6f7a90', 'right');

    const cols = [
      ['EVENT', 8], ['ODDS', 138], ['WHEN', 186], ['STATE', 274],
      ['R/H/D', 362], ['LAST', 404]
    ];
    for (const [label, x] of cols) text(label, x, 24, 5, '#8b93a6');
    rect(6, 33, W - 12, 1, 'rgba(120,132,156,0.35)');

    const rowH = 12;
    const rows = Math.min(14, CAT.length - scroll);
    for (let i = 0; i < rows; i++) {
      const e = CAT[scroll + i];
      const m = M[e.id];
      const y = 38 + i * rowH;
      const on = rowActive(e);
      text(e.name, 8, y, 6, on ? '#ffe6a8' : '#c8d0e0');
      const pct = e.chance >= 0.01 ? (e.chance * 100) + '%'
        : (e.chance * 100).toFixed(e.chance < 0.001 ? 3 : 1) + '%';
      text(pct, 138, y, 6, '#e8bd63');
      text(e.trigger, 186, y, 5, '#8b93a6');
      const st = stateText(e);
      text(st, 274, y, 5, st === 'ACTIVE' ? '#7fd2a0' : st.indexOf('BLOCK') === 0 ? '#ff9a6a' : '#7b8497');
      text(m.rolls + '/' + m.hits + '/' + m.done, 362, y, 6, m.hits ? '#c8d0e0' : '#7b8497');
      text(m.last, 404, y, 6, m.last.indexOf('HIT') === 0 ? '#7fd2a0' : m.last === 'MISS' ? '#8b93a6' : '#c8d0e0');
    }
    if (CAT.length > 14) {
      text((scroll + 1) + '-' + (scroll + rows) + ' OF ' + CAT.length + '  ·  UP/DOWN', 8, 38 + rows * rowH, 5, '#5f6879');
    }

    // the live log
    const ly = 220;
    rect(6, ly - 6, W - 12, 1, 'rgba(120,132,156,0.35)');
    text('LIVE LOG  (NEWEST LAST)', 8, ly, 6, '#e8bd63');
    const lines = log.slice(-9);
    for (let i = 0; i < lines.length; i++) {
      text(lines[i].s, 8, ly + 13 + i * 11, 6, '#9aa3b2');
    }
    text('ESC CLOSE · ARROWS SCROLL' + (GAME && GAME.devTest ? ' · TEST SAVE IS SEPARATE' : ''), W / 2, H - 9, 5, '#5f6879', 'center');
  }

  const baseRender = render;
  render = function () {
    baseRender();
    if (shown) drawPanel();
  };

  function toggle(v) {
    shown = (v === undefined) ? !shown : !!v;
    if (shown) { armed = true; scroll = 0; note('PANEL OPEN'); }
    return shown;
  }

  try {
    window.addEventListener('keydown', function (e) {
      if (!e) return;
      if (e.ctrlKey && e.shiftKey && (e.key === 'E' || e.key === 'e' || e.code === 'KeyE')) {
        e.preventDefault();
        toggle();
        return;
      }
      if (!shown) return;
      if (e.key === 'Escape') { e.preventDefault(); toggle(false); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); scroll = Math.min(Math.max(0, CAT.length - 14), scroll + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); scroll = Math.max(0, scroll - 1); }
    });
  } catch (e) { /* no window */ }

  reset();

  window.__evd = {
    get show() { return shown; },
    get armed() { return armed; },
    arm: function () { armed = true; return armed; },
    toggle,
    get list() {
      return CAT.map(e => ({
        id: e.id, name: e.name, chance: e.chance, trigger: e.trigger, group: e.group,
        state: stateText(e),
        stats: { opp: M[e.id].opp, rolls: M[e.id].rolls, hits: M[e.id].hits, fires: M[e.id].fires, done: M[e.id].done, last: M[e.id].last }
      }));
    },
    get log() { return log.map(l => l.s); },
    get counters() { return JSON.parse(JSON.stringify(M)); },
    probe: id => isActive(id),
    reset,
    note
  };
})();
