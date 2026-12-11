/* Hollow Vigil: helmets.
   Six helmets live here. One is yours from the start. The other five come
   from the events and from beating all thirteen bosses. You put one on at
   the main menu (KNIGHT), and the knight wears it in every run. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof rect !== 'function' || typeof drawPlayer !== 'function') return;

  const STORE = 'hv-knight-v1';       // the helmet you wear and the ones you own
  const BOSS_STORE = 'hv-bosses-v1';  // one entry per main boss you have beaten
  const TOTAL_BOSSES = (typeof LEVEL_TOTAL === 'number') ? LEVEL_TOTAL : 13;

  const HELMETS = [
    { id: 'vigil', name: 'VIGIL HELM', note: 'The one you woke up in.', note2: 'Yours from the start.', free: true },
    { id: 'rift', name: 'RIFT VISOR', note: 'Glass from the tear.', note2: 'Win the rift event.', event: 'rift' },
    { id: 'tyrant', name: 'TYRANT CREST', note: 'A bone from the far past.', note2: 'Put down the tyrant king.', event: 'past' },
    { id: 'silver', name: 'SILVER SKULL', note: 'It fits too well.', note2: 'Put down the silver man.', event: 'hunter' },
    { id: 'winged', name: 'WINGED HELM', note: 'From the hall of the slain.', note2: 'Reach Valhalla.', event: 'valhalla' },
    { id: 'thorns', name: 'CROWN OF THORNS', note: 'Thirteen kings paid for this.', note2: 'Beat all 13 main bosses.', event: 'crown' },
    { id: 'disco', name: 'DISCO CROWN', note: 'A small ball of mirrors.', note2: 'A gift from the Disco King.', event: 'disco' }
  ];

  const state = { helmet: 'vigil', owned: ['vigil'], bosses: [] };

  function store() {
    try { return (typeof localStorage !== 'undefined') ? localStorage : null; } catch (e) { return null; }
  }

  function loadStore() {
    const s = store();
    if (!s) return;
    try {
      const raw = s.getItem(STORE);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.owned)) {
          state.owned = d.owned.filter(id => HELMETS.some(h => h.id === id));
          if (state.owned.indexOf('vigil') < 0) state.owned.push('vigil');
        }
        if (d && HELMETS.some(h => h.id === d.helmet)) state.helmet = d.helmet;
      }
      const braw = s.getItem(BOSS_STORE);
      if (braw) {
        const list = JSON.parse(braw);
        if (Array.isArray(list)) state.bosses = list.filter(i => Number.isInteger(i) && i >= 0 && i < TOTAL_BOSSES);
      }
    } catch (e) { /* private mode: keep the defaults */ }
    if (state.owned.indexOf(state.helmet) < 0) state.helmet = 'vigil';
  }

  function saveStore() {
    const s = store();
    if (!s) return;
    try {
      s.setItem(STORE, JSON.stringify({ helmet: state.helmet, owned: state.owned }));
      s.setItem(BOSS_STORE, JSON.stringify(state.bosses));
    } catch (e) { /* private mode, no storage */ }
  }

  loadStore();

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function isOwned(id) {
    return state.owned.indexOf(id) >= 0;
  }

  function helmetOf(id) {
    for (const h of HELMETS) if (h.id === id) return h;
    return HELMETS[0];
  }

  function unlock(id, quiet) {
    const h = helmetOf(id);
    if (!h || isOwned(h.id)) return false;
    state.owned.push(h.id);
    saveStore();
    const g = GAME;
    if (!quiet && g && g.mode !== 'title' && g.mode !== 'win') {
      g.banner = {
        text: h.name + ' UNLOCKED',
        sub: 'WEAR IT AT THE MAIN MENU  ·  KNIGHT',
        t: 3.4,
        color: '#ffd76a'
      };
    }
    say('level');
    return true;
  }

  function equip(id) {
    if (!isOwned(id)) return false;
    if (state.helmet === id) return true;
    state.helmet = id;
    saveStore();
    say('pickup');
    return true;
  }

  function recordBoss(i) {
    if (typeof i !== 'number' || i < 0 || i >= TOTAL_BOSSES) return false;
    if (state.bosses.indexOf(i) >= 0) return false;
    state.bosses.push(i);
    saveStore();
    if (state.bosses.length >= TOTAL_BOSSES) unlock('thorns');
    return true;
  }

  // ---------------------------------------------------------------- drawing
  // x, y is the top left of an 8 by 7 head box, s is the size of one pixel
  function helmetShape(x, y, s, id) {
    if (id === 'rift') {
      rect(x + 2 * s, y + 1 * s, 8 * s, 3 * s, '#14343d');
      rect(x + 2 * s, y + 1 * s, 8 * s, 1 * s, '#d6f6ff');
      rect(x + 2 * s, y + 3 * s, 8 * s, 1 * s, '#2f8fa8');
      rect(x + 9 * s, y + 1 * s, 1 * s, 3 * s, '#7fd2ff');
    } else if (id === 'tyrant') {
      rect(x + 1 * s, y - 1 * s, 10 * s, 2 * s, '#e8e2cf');
      rect(x + 1 * s, y - 1 * s, 10 * s, 1 * s, '#fffaf0');
      for (let k = 0; k < 4; k++) {
        rect(x + (2.4 + k * 1.9) * s, y - 3 * s, 1.2 * s, 2 * s, '#cfc6ad');
        rect(x + (2.6 + k * 1.9) * s, y - 3.4 * s, 0.8 * s, 0.8 * s, '#f6f0e0');
      }
    } else if (id === 'silver') {
      rect(x + 2 * s, y, 8 * s, 7 * s, '#dfe9f2');
      rect(x + 2 * s, y, 8 * s, 1 * s, '#ffffff');
      rect(x + 3 * s, y + 2 * s, 6 * s, 2 * s, '#0b0f14');
      rect(x + 5 * s, y + 2.4 * s, 2 * s, 1 * s, '#8fd8ff');
      rect(x + 3 * s, y + 5 * s, 6 * s, 1 * s, '#a8b4c4');
    } else if (id === 'winged') {
      rect(x + 2 * s, y, 8 * s, 2 * s, '#e8bd63');
      rect(x + 3 * s, y - 2 * s, 6 * s, 2 * s, '#c9a24b');
      rect(x - 2 * s, y - 3 * s, 4 * s, 2 * s, '#f0cd7c');
      rect(x - 3 * s, y - 1 * s, 3 * s, 2 * s, '#c9a24b');
      rect(x + 10 * s, y - 3 * s, 4 * s, 2 * s, '#f0cd7c');
      rect(x + 12 * s, y - 1 * s, 3 * s, 2 * s, '#c9a24b');
    } else if (id === 'disco') {
      rect(x + 1 * s, y - 1 * s, 10 * s, 2 * s, '#6a5a2a');
      rect(x + 1 * s, y - 1 * s, 10 * s, 1 * s, '#ffe66a');
      for (let k = 0; k < 4; k++) {
        const c = k % 2 ? '#6ae8ff' : '#ff6ad5';
        rect(x + (2 + k * 2.2) * s, y - 4 * s, 1 * s, 3 * s, c);
        rect(x + (2.4 + k * 2.2) * s, y - 5 * s, 1 * s, 1 * s, '#ffffff');
      }
      rect(x + 4.4 * s, y - 3 * s, 1 * s, 1 * s, '#ffd76a');
    } else if (id === 'thorns') {
      rect(x + 1 * s, y, 10 * s, 2 * s, '#4f3b2c');
      rect(x + 1 * s, y, 10 * s, 1 * s, '#7a5b43');
      for (let k = 0; k < 5; k++) {
        rect(x + (1 + k * 2) * s, y - 2 * s, 1 * s, 2 * s, '#3a2a20');
        rect(x + (2 + k * 2) * s, y - 1 * s, 1 * s, 1 * s, '#c9b6a0');
      }
    } else {
      rect(x + 4 * s, y - 1 * s, 4 * s, 2 * s, '#8d97ad');
      rect(x + 6 * s, y - 2 * s, 2 * s, 1 * s, '#586277');
      rect(x + 3 * s, y + 2 * s, 6 * s, 1 * s, '#3b4152');
    }
  }

  // a head and its helmet, for the menu pages
  function drawHead(x, y, s, id, accent) {
    const ink = accent || '#e8bd63';
    rect(x + 2 * s, y, 8 * s, 7 * s, '#c6cedd');
    rect(x + 2 * s, y, 8 * s, 1 * s, '#f2f6ff');
    rect(x + 3 * s, y + 2 * s, 6 * s, 2 * s, '#10141b');
    rect(x + 5 * s, y + 2 * s, 2 * s, 2 * s, ink);
    helmetShape(x, y, s, id);
  }

  // the helmet is drawn over the knight's head, in the same place and pose
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead) return;
    if (p.iframes > 0 && p.flash <= 0 && Math.floor(g.time * 26) % 2 === 0) return;
    if (p.flash > 0) return;                  // the white hurt flash covers it
    ctx.save();
    ctx.translate(Math.round(p.x) + (p.face > 0 ? 0 : p.w), Math.round(p.y));
    ctx.scale(p.face, 1);
    helmetShape(2, 0, 1, state.helmet);
    ctx.restore();
  };

  // ---------------------------------------------------------------- unlocks
  // each event's helmet goes on the knight for that event, once you own it
  let wasRift = false, wasPast = false, wasHunter = false, wasHall = false;

  function watchEvents() {
    const rift = !!(window.__rift && window.__rift.active);
    const past = !!(window.__past && window.__past.active);
    const hunter = !!(window.__hunter && window.__hunter.active);
    const hall = !!(window.__valhalla && window.__valhalla.stage);

    // reaching the hall is the reward; the other three pay on a win
    if (hall && !wasHall) {
      unlock('winged');
      if (isOwned('winged')) equip('winged');
    }
    if (rift && !wasRift && isOwned('rift')) equip('rift');
    if (past && !wasPast && isOwned('tyrant')) equip('tyrant');
    if (hunter && !wasHunter && isOwned('silver')) equip('silver');

    wasRift = rift;
    wasPast = past;
    wasHunter = hunter;
    wasHall = hall;
  }

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (!g || !g.run) return;
    watchEvents();
    const inv = g.run.inventory || [];
    for (const it of inv) {
      if (!it) continue;
      if (it.base === 'shotgun') unlock('rift', true);
      if (it.base === 'sawedoff') unlock('silver', true);
    }
    const p = window.__past && window.__past.state;
    if (p && p.killed) unlock('tyrant', true);
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    baseBossDie(g, b);
    // Valhalla and the pirate ship have their own bosses: not main bosses
    if (!b || !b.dead) return;
    if (b.blackbeard) return;
    if (b.billy) return;
    if (b.raiderking) return;   // a wasteland warlord, not one of the thirteen
    if (window.__valhalla && window.__valhalla.stage) return;
    if (g && g.level && g.level.def && (g.level.def.name === 'Valhalla' || g.level.def.name === 'The Black Tide')) return;
    recordBoss(g ? g.levelIndex : -1);
  };

  // ---------------------------------------------------------------- hook
  window.__helmets = {
    get list() {
      return HELMETS.map(h => ({
        id: h.id, name: h.name, note: h.note, note2: h.note2,
        free: !!h.free, event: h.event || null, owned: isOwned(h.id)
      }));
    },
    get owned() { return state.owned.slice(); },
    get equipped() { return state.helmet; },
    get bosses() { return state.bosses.slice(); },
    get totalBosses() { return TOTAL_BOSSES; },
    equip,
    unlock,
    drawHead,
    record: recordBoss,
    reset: function () {
      state.helmet = 'vigil';
      state.owned = ['vigil'];
      state.bosses = [];
      saveStore();
    }
  };
})();
