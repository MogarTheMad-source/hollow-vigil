/* Hollow Vigil: HEAVEN, the Celestial Sanctuary.
   One death in two hundred does not end the run and does not open the sea or
   the pit. The knight wakes on a floating platform above an endless sea of
   clouds: golden gates, singing angels, waterfalls pouring off the islands,
   and no enemy anywhere. Three trials stand between him and the gates, and
   every one of them is solved with thought, not with a sword. Pass all three
   and the gates open, the choir rises, and the heavens give him Divine Favor.
   Then he may go back to the road, waking exactly where he fell.

   This event is a death event like Valhalla and Hell. It rolls only when the
   knight dies, and only after those two have had their turn, so their odds
   and their rules stay exactly as they were. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof playerDie !== 'function') return;
  if (typeof loadLevel !== 'function' || typeof update !== 'function') return;
  if (typeof drawBackground !== 'function' || typeof drawPlayer !== 'function') return;

  const CHANCE = 0.005;          // one death in two hundred
  const WIDTH = 2500;
  const GROUND = 272;
  const SPAWN_X = 60;
  const GREETER_X = 170;
  const CANDLE_X = 470;
  const RIDDLE_X = 980;
  const DOOR_X = 1520;
  const GATE_X = 2140;
  const FAVOR_CHANCE = 0.35;     // the blessing does not always answer
  const FAVOR_KEEP = 'hv-divine-favor-v1';

  const TRIAL_NAME = ['THE THREE CANDLES', "THE ANGEL'S RIDDLE", 'THE FINAL JUDGMENT'];

  let inHeaven = false;
  let back = null;               // the level and the spot the knight fell on
  let stage = 'idle';            // 'arrive' | 'explore' | 'finale' | 'done'
  let entered = false;           // the knight has been here at least once
  let done = false;              // all three trials are solved
  let solved = [false, false, false];
  let t = 0;                     // the sanctuary clock
  let cine = null;               // the arrival scene { t, said }
  let flash = 0;                 // the white light on the way in or out
  let bloom = 0;                 // the light that fills the sanctuary at the end
  let ui = null;                 // the open panel: talk, candles, riddle, doors, way
  let met = false;               // the greeter has explained the trials
  let gateOpen = false;          // the golden gates have opened
  let noteSeen = {};

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(text, sub, color) {
    GAME.banner = { text: text, sub: sub || '', t: 3.8, color: color || '#ffe9a8' };
  }

  function note(id) {
    if (noteSeen[id]) return;
    noteSeen[id] = true;
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) {
        window.__journal.record(id);
      }
    } catch (e) { /* the book is optional */ }
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // ---------------------------------------------------------------- the choir
  // A few quiet voices, built from sine waves: no samples, no ripped music.
  // The pads breathe slowly, a bell answers now and then, and everything is
  // held low enough to sit under the game's own effects.
  let HA = null;
  let choir = null;
  let bellT = 4;

  function audio() {
    if (HA) return HA;
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      HA = new C();
    } catch (e) { return null; }
    return HA;
  }

  function choirOn(rich) {
    try {
      const ac = audio();
      if (!ac) return;
      if (ac.state === 'suspended') ac.resume();
      choirOff();
      const now = ac.currentTime;
      const bus = ac.createGain();
      bus.gain.setValueAtTime(0.0001, now);
      bus.connect(ac.destination);
      bus.gain.exponentialRampToValueAtTime(rich ? 0.05 : 0.032, now + 3.2);

      const notes = rich
        ? [174.61, 220, 261.63, 329.63, 392, 523.25]
        : [174.61, 220, 261.63, 329.63];
      const oscs = [];
      for (let i = 0; i < notes.length; i++) {
        for (const det of [-5, 5]) {
          const o = ac.createOscillator();
          o.type = 'sine';
          o.frequency.value = notes[i];
          o.detune.value = det + Math.random() * 3;
          const g = ac.createGain();
          g.gain.value = 0.9 / (notes.length * 2);
          // a slow breath on every voice
          const lfo = ac.createOscillator();
          lfo.frequency.value = 0.07 + Math.random() * 0.07;
          const lg = ac.createGain();
          lg.gain.value = 0.35 / (notes.length * 2);
          lfo.connect(lg);
          lg.connect(g.gain);
          o.connect(g);
          g.connect(bus);
          o.start(now);
          lfo.start(now);
          oscs.push(o, lfo);
        }
      }
      // a soft air layer, so the choir has a room around it
      const air = ac.createBufferSource();
      const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 4), ac.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        last = last * 0.985 + (Math.random() * 2 - 1) * 0.015;
        d[i] = last;
      }
      air.buffer = buf;
      air.loop = true;
      const ag = ac.createGain();
      ag.gain.value = 0.05;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      air.connect(lp);
      lp.connect(ag);
      ag.connect(bus);
      air.start(now);

      choir = { bus: bus, ac: ac, nodes: oscs, air: air };
      bellT = 3;
    } catch (e) { /* audio is optional */ }
  }

  function choirOff() {
    try {
      if (!choir) return;
      const ac = choir.ac;
      const now = ac.currentTime;
      const bus = choir.bus;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
      bus.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      const nodes = choir.nodes.slice();
      setTimeout(() => {
        for (const n of nodes) { try { n.stop(); } catch (e) { /* gone */ } }
        try { choir.air.stop(); } catch (e) { /* gone */ }
        try { bus.disconnect(); } catch (e) { /* gone */ }
      }, 1600);
      choir = null;
    } catch (e) { /* audio is optional */ }
  }

  function chime(freq, vol, dur) {
    try {
      const ac = audio();
      if (!ac) return;
      const now = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol || 0.05, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0006, now + (dur || 1.8));
      o.connect(g);
      g.connect(ac.destination);
      o.start(now);
      o.stop(now + (dur || 1.8) + 0.05);
    } catch (e) { /* audio is optional */ }
  }

  // ---------------------------------------------------------------- the place
  function heavenLevel(g) {
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 30, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      { x: 280, y: 206, w: 104, h: 12, oneway: true },
      { x: 700, y: 198, w: 96, h: 12, oneway: true },
      { x: 1180, y: 208, w: 110, h: 12, oneway: true },
      { x: 1740, y: 200, w: 100, h: 12, oneway: true },
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: 'The Celestial Sanctuary',
        sky: ['#9dc4ee', '#f4e6c8'],
        far: '#cfdcf0', mid: '#b9cbe4',
        stone: '#e6d8b8', stoneDark: '#b9a582', top: '#fff6de',
        accent: '#ffe9a8'
      },
      width: WIDTH,
      arenaStart: 20000,          // no boss arena, no boss trigger, ever
      arenaW: 0,
      groundY: GROUND,
      plats: plats,
      grounds: [floor],
      deco: [],
      spawn: { x: SPAWN_X, y: GROUND - 40 },
      ember: { x: 0, y: 0, used: true },
      chests: [],
      chestSpots: [],
      enemySpawns: [],
      gate: { x: -500, y: GROUND - 78 },   // the real gates are drawn below
      gateOpen: false,
      boss: null,
      heaven: true
    };
  }

  // far scenery: islands in the cloud sea, one behind the other
  const ISLANDS = [
    { x: 120, y: 210, w: 150, h: 26, par: 0.18 },
    { x: 430, y: 176, w: 110, h: 20, par: 0.24 },
    { x: 760, y: 214, w: 170, h: 24, par: 0.16 },
    { x: 1120, y: 168, w: 128, h: 20, par: 0.28 },
    { x: 1420, y: 226, w: 160, h: 26, par: 0.2 },
    { x: 1840, y: 186, w: 120, h: 20, par: 0.3 },
    { x: 2180, y: 220, w: 170, h: 26, par: 0.22 }
  ];

  // ---------------------------------------------------------------- angels
  // A small, fixed cast. None of them ever fights. Every one of them sings.
  const ANGELS = [
    { id: 'sebrael', x: 170, y: GROUND, name: 'SEBRAEL', robe: '#ffe6a8', trim: '#b8912e', wing: '#ffffff' },
    { id: 'oriel', x: 360, y: 206, name: 'ORIEL', robe: '#cfe2ff', trim: '#7a94b8', wing: '#ffffff', float: true },
    { id: 'lumen', x: 720, y: GROUND, name: 'LUMEN', robe: '#ffe0e8', trim: '#c07a92', wing: '#ffffff' },
    { id: 'sariel', x: 1180, y: 208, name: 'SARIEL', robe: '#e2d6ff', trim: '#9078b8', wing: '#ffffff', float: true },
    { id: 'veil', x: 1880, y: GROUND, name: 'VEIL', robe: '#d4ece2', trim: '#6f9c8c', wing: '#ffffff' },
    { id: 'auriel', x: 2180, y: GROUND, name: 'AURIEL', robe: '#ffe6a8', trim: '#b8912e', wing: '#ffffff' }
  ];

  // the three door keepers and what they say
  const DOOR_ANGELS = [
    {
      name: 'THE DOUBTER', x: 1430, role: 'DOUBT',
      words: ['Door three is the way.']
    },
    {
      name: 'THE TRUTH', x: 1540, role: 'TRUTH',
      words: ['Door one is not the way.', 'The doubter stands at door one.']
    },
    {
      name: 'THE LIAR', x: 1650, role: 'LIE',
      words: ['Door two is the way.', 'The truth-teller stands at door three.']
    }
  ];
  const SAFE_DOOR = 2;   // index 2 = door three

  const CANDLE_RATE = [9, 5, 2];   // wax lost during one watching, in units
  const WATCH_TIME = 5;

  function angelArt(kind, x, y, opts) {
    const o = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.3, 1.3);
    ctx.translate(-x, -y);
    const robe = o.robe || '#ffe6a8';
    const trim = o.trim || '#c8a03a';
    const wing = o.wing || '#ffffff';
    const wingEdge = '#bcd2e6';
    const face = '#f2dcc0';
    const bob = o.float ? Math.sin(t * 1.4 + x * 0.01) * 4 : 0;
    const flap = Math.sin(t * 2.4 + x * 0.02) * 3;

    // a soft ground shadow, so a pale angel still reads against the sky
    ctx.globalAlpha = 0.2;
    rect(x - 14, y - 2, 28, 3, '#6a5636');
    ctx.globalAlpha = 1;

    // wings: three feathers sweeping up and out from the shoulders
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const wx = side < 0 ? x - 11 - i * 5 : x + 7 + i * 5;
        const wy = y - 40 + bob + i * 5 - flap * 0.5;
        const wh = 13 - i * 3;
        rect(wx, wy, 4 + i, wh, wing);
        rect(wx, wy, 4 + i, 1, '#ffffff');
        if (side < 0) rect(wx, wy, 1, wh, wingEdge);
        else rect(wx + 3 + i, wy, 1, wh, wingEdge);
      }
    }

    // robe: narrow at the shoulders, wide at the hem, so it reads as a gown
    rect(x - 6, y - 32 + bob, 12, 6, robe);
    rect(x - 8, y - 27 + bob, 16, 9, robe);
    rect(x - 10, y - 19 + bob, 20, 9, robe);
    rect(x - 13, y - 11 + bob, 26, 11, robe);
    ctx.globalAlpha = 0.18;
    rect(x + 2, y - 27 + bob, 5, 9, '#3a3020');
    rect(x + 3, y - 19 + bob, 6, 9, '#3a3020');
    rect(x + 4, y - 11 + bob, 8, 11, '#3a3020');
    ctx.globalAlpha = 1;
    rect(x - 13, y - 1 + bob, 26, 2, trim);
    rect(x - 8, y - 19 + bob, 16, 2, trim);
    // sleeves falling at the sides, and the hands below them
    rect(x - 11, y - 26 + bob, 4, 11, robe);
    rect(x + 7, y - 26 + bob, 4, 11, robe);
    rect(x - 10, y - 15 + bob, 3, 4, face);
    rect(x + 7, y - 15 + bob, 3, 4, face);
    // head, hair and closed eyes: they are singing
    rect(x - 5, y - 42 + bob, 10, 10, face);
    rect(x - 6, y - 44 + bob, 12, 3, '#e8d2a2');
    rect(x - 7, y - 38 + bob, 2, 7, '#e8d2a2');
    rect(x + 5, y - 38 + bob, 2, 7, '#e8d2a2');
    rect(x - 3, y - 38 + bob, 2, 1, '#7a6448');
    rect(x + 1, y - 38 + bob, 2, 1, '#7a6448');
    rect(x - 1, y - 35 + bob, 2, 1, '#b08a6a');
    // halo: a ring of light, not just a bar
    const halo = 0.7 + Math.sin(t * 2 + x) * 0.2;
    ctx.save();
    ctx.globalAlpha = halo;
    ctx.strokeStyle = o.halo || '#ffe08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 50 + bob, 8, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
    if (typeof hvGlow === 'function') {
      try { hvGlow(x, y - 26 + bob, 50, '#fff3c4', 0.2); } catch (e) { /* no glow */ }
    }
    ctx.restore();
  }

  // the three trial places, drawn as real things in the world
  function drawAltars(g) {
    // the candle altar
    {
      const x = CANDLE_X;
      rect(x - 34, GROUND - 14, 68, 14, '#e8d8b2');
      rect(x - 30, GROUND - 44, 60, 32, '#f6ecd4');
      rect(x - 30, GROUND - 44, 60, 3, '#fff8e6');
      rect(x - 26, GROUND - 40, 52, 2, '#d8c8a2');
      rect(x - 34, GROUND - 18, 68, 4, '#c8a03a');
      for (let i = 0; i < 3; i++) {
        const cx = x - 16 + i * 16;
        const h = 10 + i * 4;
        rect(cx - 3, GROUND - 44 - h, 6, h, '#fff8e6');
        rect(cx - 3, GROUND - 44 - h, 1, h, '#ffffff');
        const fy = GROUND - 48 - h - Math.sin(t * 8 + i) * 1.5;
        rect(cx - 2, fy, 4, 5, '#ffd76a');
        rect(cx - 1, fy + 1, 2, 3, '#fffbe8');
      }
      if (typeof hvGlow === 'function') {
        try { hvGlow(x, GROUND - 56, 60, '#ffe9a8', 0.18); } catch (e) { /* no glow */ }
      }
    }
    // the riddle stone: a tablet that hangs in the air
    {
      const x = RIDDLE_X;
      const yy = GROUND - 72 + Math.sin(t * 1.2) * 2;
      rect(x - 22, yy, 44, 54, '#e8dcc0');
      rect(x - 22, yy, 44, 3, '#fff8e6');
      rect(x - 18, yy + 8, 36, 2, '#c8a03a');
      for (let i = 0; i < 4; i++) {
        const w = 20 - i * 3;
        rect(x - w / 2, yy + 16 + i * 8, w, 2, '#a89060');
      }
      ctx.globalAlpha = 0.4 + Math.sin(t * 2) * 0.12;
      rect(x - 24, yy - 4, 48, 62, '#ffe9a8');
      ctx.globalAlpha = 1;
      rect(x - 8, GROUND - 18, 16, 6, '#d8c8a2');
    }
    // the greeter's dais
    {
      const x = GREETER_X;
      rect(x - 26, GROUND - 8, 52, 8, '#e8d8b2');
      rect(x - 22, GROUND - 12, 44, 4, '#f6ecd4');
    }
  }

  // ---------------------------------------------------------------- the gates
  function drawGates(g) {
    const bx = GATE_X;
    const base = GROUND;
    const open = gateOpen;
    const wall = '#f6eeda';
    const shade = '#e2d4b6';
    const gold = '#d8b45f';

    // light behind the gates
    const grd = ctx.createRadialGradient(bx, base - 80, 10, bx, base - 80, 130);
    grd.addColorStop(0, open ? 'rgba(255,253,240,0.85)' : 'rgba(255,248,214,0.3)');
    grd.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(bx - 140, base - 220, 280, 240);

    // two towers
    for (const side of [-1, 1]) {
      const tx = bx + side * 128 - 28;
      rect(tx, base - 172, 56, 172, wall);
      rect(tx, base - 172, 56, 4, '#fff8e6');
      rect(tx + side * 14, base - 182, 20, 12, '#fff6e2');
      rect(tx + side * 14 + 5, base - 196, 10, 16, gold);
      rect(tx + 6, base - 160, 44, 2, shade);
      for (let y = base - 140; y < base - 8; y += 30) rect(tx + 6, y, 44, 2, shade);
      // a lit window
      rect(tx + 22, base - 120, 12, 26, '#fff3cc');
      rect(tx + 25, base - 114, 6, 14, '#ffe08a');
      rect(tx - 3, base - 6, 62, 6, '#e6d8bc');
    }

    // the great arch and its wall
    rect(bx - 100, base - 164, 200, 12, '#fff6e2');
    rect(bx - 100, base - 164, 200, 3, gold);
    rect(bx - 92, base - 152, 8, 152, wall);
    rect(bx + 84, base - 152, 8, 152, wall);
    // the doorway behind the gates
    rect(bx - 84, base - 152, 168, 152, open ? '#fffdf0' : '#efe4cc');
    if (open) {
      // columns of the sanctuary, seen through the light
      for (let i = 0; i < 4; i++) {
        const cx = bx - 60 + i * 40;
        rect(cx, base - 140, 10, 140, 'rgba(255,240,190,0.55)');
        rect(cx - 3, base - 146, 16, 8, 'rgba(255,246,214,0.75)');
      }
      ctx.globalAlpha = 0.5 + Math.sin(t * 1.6) * 0.1;
      rect(bx - 70, base - 120, 140, 120, '#fffbe8');
      ctx.globalAlpha = 1;
    }

    // two leaves: gold frames with a few strong bars
    for (const dir of [-1, 1]) {
      const lx = dir < 0 ? bx - 84 : bx + 2;
      const lw = 82;
      if (open) {
        ctx.globalAlpha = 0.25;
        rect(lx, base - 152, lw, 152, '#e8c86a');
        ctx.globalAlpha = 1;
        // the opened leaf, folded against the tower
        rect(dir < 0 ? bx - 106 : bx + 96, base - 150, 10, 150, '#e8c86a');
        rect(dir < 0 ? bx - 106 : bx + 104, base - 150, 6, 150, '#c8a03a');
      } else {
        rect(lx, base - 152, lw, 152, '#e8c86a');
        rect(lx, base - 152, lw, 3, '#fff3c4');
        rect(lx + 3, base - 146, lw - 6, 140, '#d8b45f');
        for (let i = 1; i < 5; i++) rect(lx + i * 17, base - 146, 3, 140, '#b8912e');
        for (let i = 1; i < 5; i++) rect(lx + 3, base - 146 + i * 28, lw - 6, 3, '#c8a03a');
        rect(lx + lw / 2 - 10, base - 96, 20, 20, '#f6e2a0');
        rect(lx + lw / 2 - 6, base - 92, 12, 12, '#b8912e');
      }
    }
    // the seam of light between them
    if (!open) {
      ctx.globalAlpha = 0.5;
      rect(bx - 2, base - 150, 4, 150, '#fff8d8');
      ctx.globalAlpha = 1;
    }
    // steps
    rect(bx - 96, base - 4, 192, 6, '#f6ecd4');
    rect(bx - 110, base + 2, 220, 5, '#e6d8bc');
  }

  // the rock under each floating island, so the floor reads as an island
  function drawIslandUnder(g) {
    for (const gr of g.level.grounds || []) {
      if (!gr.g) continue;
      const left = gr.x, right = gr.x + gr.w;
      const bottom = gr.y + gr.h;
      if (right < g.cam.x - 60 || left > g.cam.x + W + 60) continue;
      for (let x = left; x < right; x += 12) {
        const r = ((x * 37) % 100) / 100;
        const d = 8 + Math.floor(r * 26) + (Math.abs((x - (left + right) / 2) / ((right - left) / 2)) > 0.9 ? 14 : 0);
        rect(x, bottom, 12, d, r > 0.5 ? '#b09a74' : '#c2ad86');
        if (r > 0.82) rect(x + 3, bottom + d, 4, 4 + Math.floor(r * 5), '#a08c66');
      }
      rect(left, bottom, right - left, 4, '#cdb88e');
      rect(left, bottom, right - left, 1, '#e8d6ac');
    }
  }

  function drawWaterfalls(g) {
    ctx.globalAlpha = 0.55;
    for (const is of ISLANDS) {
      if (is.par > 0.24) continue;
      const wx = is.x + is.w * 0.6;
      const px = wx - g.cam.x * 0.55;
      if (px < -60 || px > W + 60) continue;
      for (let y = is.y + is.h; y < 340; y += 7) {
        const wob = Math.sin((y + t * 40) * 0.12) * 2;
        rect(px + wob, y, 4, 7, '#dff2ff');
        ctx.globalAlpha = 0.3;
        rect(px - 2 + wob, y, 9, 7, '#ffffff');
        ctx.globalAlpha = 0.55;
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the level art
  function drawHeaven(g) {
    // sky: a clear blue above, warm light at the horizon
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#7fb0e2');
    grd.addColorStop(0.34, '#b7d4ef');
    grd.addColorStop(0.58, '#e4ebf4');
    grd.addColorStop(0.78, '#f2e6cc');
    grd.addColorStop(1, '#e6d8bc');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // the high light
    const sun = ctx.createRadialGradient(W * 0.64, 46, 8, W * 0.64, 46, 150);
    sun.addColorStop(0, 'rgba(255,253,240,0.95)');
    sun.addColorStop(0.35, 'rgba(255,236,178,0.4)');
    sun.addColorStop(1, 'rgba(255,236,178,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(W * 0.64 - 170, -60, 340, 260);

    // the far gate: the sanctuary on the horizon, always in sight
    {
      const gx = 520 - g.cam.x * 0.14;
      const base = 246;
      ctx.globalAlpha = 0.9;
      // light behind it
      const halo = ctx.createRadialGradient(gx, base - 60, 6, gx, base - 60, 120);
      halo.addColorStop(0, 'rgba(255,248,214,0.85)');
      halo.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(gx - 120, base - 180, 240, 240);
      // the wall and the towers
      rect(gx - 58, base - 86, 116, 86, '#e6d2a6');
      rect(gx - 58, base - 86, 116, 4, '#fff3cc');
      rect(gx - 76, base - 132, 30, 132, '#e0cba0');
      rect(gx + 46, base - 132, 30, 132, '#e0cba0');
      rect(gx - 79, base - 140, 36, 9, '#c8a03a');
      rect(gx + 43, base - 140, 36, 9, '#c8a03a');
      rect(gx - 79, base - 156, 8, 18, '#f3e2b4');
      rect(gx + 71, base - 156, 8, 18, '#f3e2b4');
      rect(gx - 79, base - 160, 8, 4, '#c8a03a');
      rect(gx + 71, base - 160, 8, 4, '#c8a03a');
      // the arch
      rect(gx - 34, base - 104, 68, 16, '#f0dcaa');
      rect(gx - 30, base - 88, 60, 88, '#fff3cc');
      rect(gx - 24, base - 82, 48, 82, '#fffbe8');
      rect(gx - 30, base - 88, 3, 88, '#e8c86a');
      rect(gx + 27, base - 88, 3, 88, '#e8c86a');
      // the seam of light between the leaves
      rect(gx - 2, base - 82, 4, 82, '#ffffff');
      ctx.globalAlpha = 0.35;
      rect(gx - 30, base - 88, 60, 88, '#ffedb0');
      ctx.globalAlpha = 1;
      // the stair up to it
      rect(gx - 44, base, 88, 6, '#efe0b8');
      rect(gx - 36, base + 6, 72, 5, '#e4d2a6');
    }

    // the sun, small and high
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.arc(W * 0.66, 52, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(W * 0.66, 52, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // a few cloud banks resting on the horizon, not a wall of white
    for (let i = 0; i < 6; i++) {
      const px = ((i * 260 - g.cam.x * 0.1) % (W + 320) + W + 320) % (W + 320) - 160;
      const h = 26 + (i % 3) * 12;
      ctx.globalAlpha = 0.9;
      rect(px, 268 - h, 190, h, '#e9f1fb');
      rect(px, 268 - h, 190, 4, '#ffffff');
      rect(px + 30, 268 - h - 10, 90, 12, '#f6faff');
      rect(px + 60, 268 - h - 17, 46, 9, '#ffffff');
      ctx.globalAlpha = 1;
    }

    // the floating islands, each with its own small shrine
    for (const is of ISLANDS) {
      const px = Math.round(is.x - g.cam.x * is.par);
      if (px + is.w < -80 || px > W + 80) continue;
      ctx.globalAlpha = 0.95;
      rect(px, is.y, is.w, is.h, '#cbb68e');
      rect(px, is.y, is.w, 4, '#fff6de');
      rect(px + 6, is.y + is.h, is.w - 12, 9, '#b8a37c');
      rect(px + 18, is.y + is.h + 9, is.w - 36, 7, '#a08c68');
      rect(px, is.y + is.h - 3, is.w, 3, '#e2d0aa');
      // a tiny temple
      const tx = px + is.w * 0.42;
      rect(tx, is.y - 18, 18, 18, '#fff6e2');
      rect(tx - 3, is.y - 24, 24, 6, '#c8a03a');
      rect(tx + 4, is.y - 12, 4, 12, '#b8a687');
      rect(tx + 11, is.y - 12, 4, 12, '#b8a687');
      // a tree of light
      rect(px + 14, is.y - 14, 2, 14, '#8a7654');
      rect(px + 8, is.y - 22, 14, 9, '#f6f0c8');
      ctx.globalAlpha = 1;
    }

    // the cloud sea, white with cool shadows under it
    for (let layer = 0; layer < 3; layer++) {
      const speed = 6 + layer * 9;
      const base = 300 + layer * 17;
      ctx.globalAlpha = 1;
      for (let i = 0; i < 9; i++) {
        const cw = 120 + (i % 4) * 30;
        const px = ((i * 150 + t * speed * (layer + 1) * 0.2 - g.cam.x * 0.1) % (W + 260) + W + 260) % (W + 260) - 130;
        rect(px, base + 10, cw, 10, '#cfdcee');
        rect(px, base, cw, 14, '#ffffff');
        rect(px + 14, base - 8, cw - 34, 12, '#ffffff');
        rect(px + 30, base - 15, cw - 70, 10, '#f4f8ff');
        rect(px + 4, base - 2, cw - 20, 3, '#e2ecf8');
      }
      ctx.globalAlpha = 1;
    }

    drawWaterfalls(g);

    // motes of light
    for (let i = 0; i < 34; i++) {
      const x = (i * 97 + Math.sin(t * 0.6 + i) * 20 - g.cam.x * 0.2) % (W + 20);
      const y = 330 - ((t * (8 + (i % 5) * 3) + i * 61) % 340);
      const px = x < 0 ? x + W : x;
      ctx.globalAlpha = 0.35 + Math.sin(t * 3 + i) * 0.25;
      rect(px, y, 2, 2, i % 3 === 0 ? '#fffbe8' : '#ffe9a8');
      ctx.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- talking
  function openTalk(lines, after) {
    ui = { kind: 'talk', lines: lines, i: 0, after: after || null, t: 0 };
    say('cast');
  }

  function advanceTalk() {
    if (!ui || ui.kind !== 'talk') return;
    ui.i++;
    if (ui.i >= ui.lines.length) {
      const after = ui.after;
      ui = null;
      if (after) after();
      return;
    }
    say('swing');
  }

  function introLines() {
    return [
      { who: 'SEBRAEL', text: 'Welcome, traveler. Before you may pass through the gates, you must demonstrate wisdom.' },
      { who: 'SEBRAEL', text: 'Three trials await you.' },
      { who: 'KNIGHT', text: 'I was hoping for a door.' },
      { who: 'SEBRAEL', text: 'Wisdom is the key.' },
      { who: 'KNIGHT', text: 'Of course it is.' }
    ];
  }

  function finaleLines() {
    return [
      { who: 'SEBRAEL', text: 'You have passed the trials. Wisdom has opened the gates.' },
      { who: 'KNIGHT', text: 'That was surprisingly peaceful.' },
      { who: 'SEBRAEL', text: 'You are always welcome here.' },
      { who: 'KNIGHT', text: 'Do I have to die again to come back?' },
      { who: 'SEBRAEL', text: 'We would prefer that you didn\'t.' }
    ];
  }

  // ---------------------------------------------------------------- the trials
  function openPuzzle(n) {
    if (!inHeaven) return false;
    const i = n - 1;
    if (i < 0 || i > 2) return false;
    if (solved[i]) {
      banner('THIS TRIAL IS PASSED', TRIAL_NAME[i], '#ffe9a8');
      return false;
    }
    if (i === 0) {
      ui = { kind: 'candles', phase: 'watch', t: 0, sel: 0, tries: 0, msg: '', hot: [] };
    } else if (i === 1) {
      ui = { kind: 'riddle', sel: 0, tries: 0, msg: '', hot: [] };
    } else {
      ui = { kind: 'doors', sel: 0, tries: 0, msg: '', hint: false, hot: [] };
    }
    say('cast');
    return true;
  }

  function solveTrial(i) {
    if (solved[i]) return false;
    solved[i] = true;
    const left = solved.filter(s => !s).length;
    if (left === 0) {
      complete();
      return true;
    }
    banner('TRIAL PASSED', TRIAL_NAME[i] + '  ·  ' + left + ' TO GO', '#ffe9a8');
    say('level');
    chime(523.25, 0.05, 2.2);
    chime(659.25, 0.045, 2.4);
    return true;
  }

  function complete() {
    if (done) return false;
    done = true;
    gateOpen = true;
    stage = 'finale';
    if (GAME.level) GAME.level.gateOpen = false;   // no level skip here
    banner('THE GATES OPEN', 'WISDOM HAS OPENED THE WAY', '#fffbe8');
    bloom = 1;
    say('bossdie');
    choirOn(true);
    chime(523.25, 0.06, 3);
    chime(659.25, 0.05, 3.2);
    chime(783.99, 0.045, 3.4);
    openTalk(finaleLines(), finishFinale);
    return true;
  }

  function finishFinale() {
        stage = 'done';
    bloom = Math.max(bloom, 0.6);
    giveFavor(GAME);
    note('heaven-trials');
    looseLight(40);
    banner('DIVINE FAVOR', 'THE HEAVENS WILL WATCH OVER YOU ONCE', '#ffd76a');
  }

  function looseLight(n) {
    const g = GAME;
    if (!g || !g.player) return;
    const p = g.player;
    for (let i = 0; i < n; i++) {
      g.particles.push({
        x: p.x + p.w / 2 + (Math.random() - 0.5) * 70,
        y: p.y + p.h / 2 + (Math.random() - 0.5) * 44,
        vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 40,
        life: 1.4, max: 1.4, color: i % 3 ? '#ffe9a8' : '#fffbe8',
        size: 1 + ((Math.random() * 2) | 0), grav: -10
      });
    }
  }

  // ---------------------------------------------------------------- the relic
  function favorItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 900401),
      kind: 'relic', rarity: 4, base: 'divinefavor',
      name: 'Divine Favor', effect: 'divine', v: 1,
      divine: true, permanent: true,
      desc: 'Blessed by the heavens. Once per journey, divine protection may intervene when death comes knocking.'
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'divinefavor', kind: 'relic', name: 'Divine Favor', source: 'HEAVEN',
    desc: 'Once per journey, divine protection may intervene when death comes knocking.', make: favorItem
  });

  function carriedFavor(g) {
    const run = g && g.run;
    if (!run || !run.inventory) return null;
    for (const it of run.inventory) if (it && (it.divine || it.base === 'divinefavor')) return it;
    return null;
  }

  function markedFavor() {
    try { return localStorage.getItem(FAVOR_KEEP) === '1'; } catch (e) { return false; }
  }

  function markFavor() {
    try { localStorage.setItem(FAVOR_KEEP, '1'); } catch (e) { /* private mode */ }
  }

  function giveFavor(g) {
    g = g || GAME;
    if (!g || !g.run) return false;
    markFavor();
    if (carriedFavor(g)) {
      note('divine-favor');
      return false;
    }
    const it = favorItem();
    g.run.inventory.push(it);
    if (typeof relicList === 'function' && relicList(g.run).length < relicSlotsFor(g.run)) {
      setEquippedRelics(g.run, relicList(g.run).concat([it]));
    } else if (!g.run.equipped.relic) g.run.equipped.relic = it;
    try { refreshStats(); } catch (e) { /* older builds */ }
    note('divine-favor');
    if (g.player) {
      try { floatText(g, g.player.x + g.player.w / 2, g.player.y - 22, 'DIVINE FAVOR', '#ffd76a', 8); } catch (e) { /* no text */ }
    }
    return true;
  }

  function hasFavor(g) {
    return !!carriedFavor(g || GAME);
  }

  // ---------------------------------------------------------------- in and out
  function enterHeaven(g) {
    g = g || GAME;
    if (inHeaven || !g || !g.run || !g.player || !g.level) return false;
    if (window.__heaven && window.__heaven.disabled) return false;
    const p = g.player;
    back = {
      level: g.level, index: g.levelIndex, boss: g.boss, bossDefeated: g.bossDefeated,
      enemies: g.enemies, corpses: g.corpses, x: p.x, y: p.y, cam: g.cam.x,
      gateOpen: !!(g.level && g.level.gateOpen)
    };
    const lv = heavenLevel(g);
    lv.index = back.index;
    g.level = lv;
    g.enemies = [];
    g.projectiles = [];
    g.particles = [];
    g.corpses = [];
    g.boss = null;
    g.bossDefeated = false;
    g.fogActive = false;
    g.bossIntro = 0;
    p.dead = false;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.stam = p.maxStam;
    p.x = lv.spawn.x;
    p.y = lv.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.state = 'idle';
    p.t = 0;
    p.iframes = 2;
    p.safeX = p.x;
    p.safeY = p.y;
    g.cam.x = 0;
    g.shake = 0;
    g.mode = 'play';
    inHeaven = true;
    entered = true;
    stage = 'arrive';
    cine = { t: 0, said: false, greeted: false };
    flash = 1;
    met = false;
    solved = [false, false, false];
    done = false;
    gateOpen = false;
    ui = null;
    t = 0;
    noteSeen = {};
    installTop();
    if (g.run) g.run.heavenSeen = true;
    note('heaven');
    choirOn(false);
    GAME.banner = null;
    return true;
  }

  function leaveHeaven(g) {
    g = g || GAME;
    if (!inHeaven) return false;
    const s = back;
    const p = g.player;
    inHeaven = false;
    ui = null;
    cine = null;
    choirOff();
    stage = 'idle';
    if (s) {
      g.level = s.level;
      g.levelIndex = s.index;
      g.boss = s.boss;
      g.bossDefeated = s.bossDefeated;
      g.enemies = (s.enemies || []).filter(e => e && !e.dead);
      g.corpses = s.corpses || [];
      g.projectiles = [];
      g.particles = [];
      if (g.level) g.level.gateOpen = !!s.gateOpen;
      if (p) {
        p.dead = false;
        p.x = s.x;
        p.y = s.y;
        p.vx = 0;
        p.vy = 0;
        p.state = 'idle';
        p.t = 0;
        p.iframes = 2;
        p.hp = p.maxHp;
        p.mp = p.maxMp;
        p.safeX = p.x;
        p.safeY = p.y;
      }
      g.cam.x = clamp(s.cam, 0, Math.max(0, g.level.width - W));
      g.shake = 0;
      g.mode = 'play';
    }
    back = null;
    flash = 1;
    banner('THE LIGHT PUTS YOU DOWN', 'YOU WAKE WHERE YOU FELL', '#ffe9a8');
    say('level');
    chime(392, 0.05, 2);
    return true;
  }

  // ---------------------------------------------------------------- input
  function rows(count) {
    const out = [];
    const y0 = 176;
    for (let i = 0; i < count; i++) out.push({ x: 78, y: y0 + i * 26, w: 484, h: 22 });
    return out;
  }

  function clicked(list) {
    if (typeof mouse === 'undefined' || !mouse.justDown) return -1;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) return i;
    }
    return -1;
  }

  const OK = () => {
    if (typeof K !== 'undefined' && K.confirm && K.confirm()) return true;
    return !!(just.Enter || just.Space || just.KeyJ || just.KeyE);
  };

  function pushOn(dir) {
    if (dir < 0) return !!(just.ArrowLeft || just.KeyA || just.ArrowUp || just.KeyW);
    return !!(just.ArrowRight || just.KeyD || just.ArrowDown || just.KeyS);
  }

  function updateUI(dt) {
    if (!ui) return false;
    ui.t = (ui.t || 0) + dt;

    if (ui.kind === 'talk') {
      const tap = typeof mouse !== 'undefined' && mouse.justDown;
      if (OK() || tap || (typeof K !== 'undefined' && K.interact && K.interact())) advanceTalk();
      return true;
    }

    if (ui.kind === 'candles') {
      if (ui.phase === 'watch') {
        ui.t += 0;   // the watching clock is ui.watch
        ui.watch = (ui.watch || 0) + dt;
        if (ui.watch >= WATCH_TIME) ui.phase = 'pick';
        return true;
      }
      if (pushOn(-1)) { ui.sel = (ui.sel + 2) % 3; say('swing'); }
      if (pushOn(1)) { ui.sel = (ui.sel + 1) % 3; say('swing'); }
      const hit = clicked(ui.hot);
      if (hit >= 0) ui.sel = hit;
      if (just.KeyR) { ui.phase = 'watch'; ui.watch = 0; ui.msg = ''; return true; }
      if (OK() || (hit >= 0 && !(just.ArrowLeft || just.ArrowRight))) {
        if (ui.sel === 2) {
          ui = null;
          solveTrial(0);
          return true;
        }
        ui.tries++;
        ui.msg = 'That one still has hours to burn. Watch the wax again.';
        say('miss');
      }
      return true;
    }

    if (ui.kind === 'riddle') {
      if (pushOn(-1)) { ui.sel = (ui.sel + 3) % 4; say('swing'); }
      if (pushOn(1)) { ui.sel = (ui.sel + 1) % 4; say('swing'); }
      const hit = clicked(ui.hot);
      if (hit >= 0) ui.sel = hit;
      if (OK() || hit >= 0) {
        if (ui.sel === 0) {
          ui = null;
          solveTrial(1);
          return true;
        }
        ui.tries++;
        ui.msg = 'The angel smiles. "Look again. What holds cities and mountains, and drowns no fish?"';
        say('miss');
      }
      return true;
    }

    if (ui.kind === 'doors') {
      if (pushOn(-1)) { ui.sel = (ui.sel + 2) % 3; say('swing'); }
      if (pushOn(1)) { ui.sel = (ui.sel + 1) % 3; say('swing'); }
      const hit = clicked(ui.hot);
      if (hit >= 0) ui.sel = hit;
      if (just.KeyH) { ui.hint = !ui.hint; say('swing'); }
      if (OK() || hit >= 0) {
        if (ui.sel === SAFE_DOOR) {
          ui = null;
          solveTrial(2);
          return true;
        }
        ui.tries++;
        ui.msg = 'That door is only paint on the wall. Read the words again.';
        say('miss');
      }
      return true;
    }

    if (ui.kind === 'way') {
      if (pushOn(1) || pushOn(-1)) { ui.sel = ui.sel ? 0 : 1; say('swing'); }
      if (just.Escape) { ui = null; say('miss'); return true; }
      const hit = clicked(ui.hot);
      if (hit >= 0) ui.sel = hit;
      if (OK() || hit >= 0) {
        if (ui.sel === 0) { ui = null; leaveHeaven(GAME); return true; }
        ui = null;
        say('miss');
        return true;
      }
      return true;
    }
    return true;
  }

  function openWay() {
    ui = { kind: 'way', sel: 0, hot: [], t: 0, msg: '' };
    say('cast');
  }

  // ---------------------------------------------------------------- panels
  function panelBox() {
    rect(46, 40, 548, 288, 'rgba(255,251,240,0.97)');
    rect(46, 40, 548, 2, '#e8c86a');
    rect(46, 40, 2, 288, '#e8c86a');
    rect(592, 40, 2, 288, '#e8c86a');
    rect(46, 326, 548, 2, '#e8c86a');
    for (const [cx, cy] of [[46, 40], [588, 40], [46, 320], [588, 320]]) {
      rect(cx, cy, 4, 4, '#c8a03a');
    }
  }

  function darkText(s, x, y, size, align) { text(s, x, y, size, '#4a4234', align); }

  // a paragraph that never runs past the page
  function para(s, x, y, size, maxW) {
    const words = String(s).split(' ');
    let line = '', row = 0;
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (textWidth(test, size) > maxW && line) {
        darkText(line, x, y + row * (size + 3), size);
        line = w;
        row++;
      } else line = test;
    }
    if (line) darkText(line, x, y + row * (size + 3), size);
    return row + 1;
  }

  function drawTalk() {
    const w = 548, h = 96, x = 46, y = 224;
    rect(x, y, w, h, 'rgba(255,251,240,0.97)');
    rect(x, y, w, 2, '#e8c86a');
    rect(x, y + h - 2, w, 2, '#c8a03a');
    const line = ui.lines[Math.min(ui.i, ui.lines.length - 1)];
    text(line.who, x + 16, y - 14, 9, line.who === 'KNIGHT' ? '#8a6a3a' : '#a8862e');
    const words = String(line.text).split(' ');
    let l = '', row = 0;
    for (const word of words) {
      const test = l ? l + ' ' + word : word;
      if (textWidth(test, 8) > w - 40) {
        darkText(l, x + 18, y + 14 + row * 13, 8);
        l = word;
        row++;
      } else l = test;
    }
    if (l) darkText(l, x + 18, y + 14 + row * 13, 8);
    darkText('[E] CONTINUE', x + w - 20, y + h - 16, 6, 'right');
  }

  function drawCandles() {
    panelBox();
    text('THE THREE CANDLES', 68, 54, 14, '#8a6a2e');
    const l1 = para('One flame lasts an hour, one lasts two, one lasts three. Extinguish the longest-burning first.', 68, 76, 6, 500);
    para('They cannot be told apart by looking. Watch, and see which wax goes fastest.', 68, 76 + l1 * 9 + 4, 6, 500);

    const bx = 108, baseY = 236;
    const melting = ui.phase === 'watch';
    const watch = melting ? Math.min(1, (ui.watch || 0) / WATCH_TIME) : 1;
    const names = ['CANDLE I', 'CANDLE II', 'CANDLE III'];
    ui.hot = [];
    for (let i = 0; i < 3; i++) {
      const cx = bx + i * 150;
      const lost = CANDLE_RATE[i] * watch;
      const hgt = Math.round(78 - lost * 3);
      const on = ui.phase === 'pick' && ui.sel === i;
      // wax
      rect(cx - 13, baseY - hgt, 26, hgt, '#f6ecd2');
      rect(cx - 13, baseY - hgt, 26, 2, '#fffbe8');
      rect(cx - 13, baseY - hgt, 2, hgt, '#fffbe8');
      rect(cx + 11, baseY - hgt, 2, hgt, '#d8c8a4');
      // drip
      rect(cx + 6, baseY - hgt + 3, 3, Math.min(hgt - 4, 8 + (i === 0 ? 8 : 0)), '#fff8e0');
      // wick and flame
      if (watch < 1 || true) {
        const fy = baseY - hgt - 8 - Math.sin(t * 9 + i) * 2;
        rect(cx - 1, baseY - hgt - 4, 2, 5, '#4a3420');
        ctx.globalAlpha = 0.5;
        rect(cx - 5, fy - 4, 10, 14, '#ffe9a8');
        ctx.globalAlpha = 1;
        rect(cx - 3, fy, 6, 8, '#ffd76a');
        rect(cx - 1, fy + 2, 2, 5, '#fffbe8');
      }
      // name and readout
      darkText(names[i], cx, baseY + 10, 8, 'center');
      if (ui.phase === 'pick') {
        darkText('MELTED ' + CANDLE_RATE[i], cx, baseY + 24, 7, 'center');
        rect(cx - 56, baseY + 34, 112, 1, '#d8c8a4');
        ui.hot.push({ x: cx - 60, y: baseY - 100, w: 120, h: 148 });
        if (on) {
          rect(cx - 62, baseY - 102, 124, 152, 'rgba(232,200,106,0.16)');
          rect(cx - 62, baseY - 102, 124, 2, '#c8a03a');
          text('>', cx - 66, baseY - 4, 10, '#a8862e', 'center');
        }
      }
    }

    if (ui.phase === 'watch') {
      const left = Math.max(0, WATCH_TIME - (ui.watch || 0));
      text('WATCHING  ·  ' + left.toFixed(1), W / 2, 300, 8, '#8a6a2e', 'center');
      darkText('YOU MAY WATCH AS LONG AS YOU LIKE. THE WAX WILL TELL YOU.', W / 2, 312, 6, 'center');
    } else {
      darkText('R  ·  WATCH AGAIN', 68, 306, 6);
      text('ENTER  ·  EXTINGUISH THIS ONE', W / 2, 302, 7, '#8a6a2e', 'center');
      if (ui.msg) text(ui.msg, W / 2, 288, 7, '#a8483c', 'center');
    }
  }

  function drawRiddle() {
    panelBox();
    text("THE ANGEL'S RIDDLE", 68, 54, 14, '#8a6a2e');
    darkText('"I have cities, but no houses.', 68, 78, 8);
    darkText('I have mountains, but no trees.', 68, 92, 8);
    darkText('I have water, but no fish.', 68, 106, 8);
    darkText('What am I?"', 68, 120, 8);

    const opts = ['A MAP', 'A KINGDOM', 'A RIVER', 'A DREAM'];
    ui.hot = rows(4);
    for (let i = 0; i < opts.length; i++) {
      const r = ui.hot[i];
      const on = ui.sel === i;
      rect(r.x, r.y, r.w, r.h, on ? 'rgba(232,200,106,0.2)' : 'rgba(0,0,0,0.03)');
      if (on) rect(r.x, r.y, 2, r.h, '#c8a03a');
      text((on ? '> ' : '  ') + opts[i], r.x + 12, r.y + 5, 9, on ? '#6a5220' : '#5a5244');
    }
    if (ui.msg) text(ui.msg, W / 2, 288, 7, '#a8483c', 'center');
    else darkText('ENTER  ·  ANSWER   ·   NO PENALTY FOR A WRONG ONE', W / 2, 296, 6, 'center');
    darkText((typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'TAP AN ANSWER' : 'UP / DOWN PICK  ·  ENTER ANSWER', W / 2, 310, 6, 'center');
  }

  function drawDoors() {
    panelBox();
    text('THE FINAL JUDGMENT', 68, 52, 14, '#8a6a2e');
    para('Three angels guard three doors. One always tells the truth. One always lies. One may do either. Only one door leads on. They say:', 68, 72, 6, 500);
    let y = 104;
    for (let i = 0; i < DOOR_ANGELS.length; i++) {
      const a = DOOR_ANGELS[i];
      text(a.name + '  ·  ' + a.role, 76, y, 7, '#8a6a2e');
      for (const w of a.words) {
        darkText('"' + w + '"', 90, y + 10, 6);
        y += 10;
      }
      y += 11;
    }
    const labels = ['DOOR ONE', 'DOOR TWO', 'DOOR THREE'];
    ui.hot = [];
    for (let i = 0; i < 3; i++) {
      const x = 86 + i * 158;
      const r = { x: x, y: 236, w: 146, h: 48 };
      ui.hot.push(r);
      const on = ui.sel === i;
      rect(r.x, r.y, r.w, r.h, on ? 'rgba(232,200,106,0.22)' : 'rgba(0,0,0,0.03)');
      if (on) rect(r.x, r.y, 2, r.h, '#c8a03a');
      // a little door
      rect(r.x + 58, r.y + 8, 30, 32, on ? '#e8c86a' : '#d8c8a4');
      rect(r.x + 62, r.y + 12, 22, 28, '#f6ecd2');
      rect(r.x + 79, r.y + 26, 2, 2, '#8a6a2e');
      text(labels[i], r.x + 73, r.y + r.h - 11, 6, on ? '#6a5220' : '#5a5244', 'center');
    }
    if (ui.msg) text(ui.msg, W / 2, 290, 7, '#a8483c', 'center');
    else darkText('H  ·  A WORD OF HINT', 68, 290, 6);
    darkText((typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'TAP A DOOR' : 'LEFT / RIGHT PICK  ·  ENTER OPEN', W / 2, 304, 6, 'center');
    if (ui.hint) {
      darkText('The doubter\'s word is worth nothing. Trust the truth and count on the liar to lie.', 68, 314, 5);
    }
  }

  function drawWay() {
    panelBox();
    text('THE WAY BACK', 68, 56, 14, '#8a6a2e');
    darkText('The sanctuary is open. You may stay as long as you like.', 68, 80, 7);
    darkText('Or you may wake again on the road, where you fell.', 68, 94, 7);
    const opts = ['RETURN TO THE LIVING WORLD', 'STAY A WHILE'];
    ui.hot = rows(2);
    for (let i = 0; i < 2; i++) {
      const r = ui.hot[i];
      const on = ui.sel === i;
      rect(r.x, r.y, r.w, r.h, on ? 'rgba(232,200,106,0.2)' : 'rgba(0,0,0,0.03)');
      if (on) rect(r.x, r.y, 2, r.h, '#c8a03a');
      text((on ? '> ' : '  ') + opts[i], r.x + 12, r.y + 5, 9, on ? '#6a5220' : '#5a5244');
    }
    darkText('YOUR GEAR, YOUR GOLD AND YOUR PROGRESS COME WITH YOU.', W / 2, 286, 6, 'center');
  }

  function drawUI() {
    if (!ui) return;
    rect(0, 0, W, H, 'rgba(14,10,4,0.35)');
    if (ui.kind === 'talk') drawTalk();
    else if (ui.kind === 'candles') drawCandles();
    else if (ui.kind === 'riddle') drawRiddle();
    else if (ui.kind === 'doors') drawDoors();
    else if (ui.kind === 'way') drawWay();
  }

  // ---------------------------------------------------------------- prompts
  function stationNear(g) {
    const p = g.player;
    if (!p) return null;
    const cx = p.x + p.w / 2;
    if (Math.abs(cx - GREETER_X) < 46 && Math.abs(p.y + p.h - GROUND) < 50) return 'greeter';
    if (Math.abs(cx - CANDLE_X) < 52) return 'candles';
    if (Math.abs(cx - RIDDLE_X) < 52) return 'riddle';
    if (Math.abs(cx - DOOR_X) < 120) return 'doors';
    if (Math.abs(cx - GATE_X) < 90 && done) return 'gate';
    return null;
  }

  function promptText(where) {
    if (where === 'greeter') return met ? '[E] TALK TO SEBRAEL' : '[E] TALK TO SEBRAEL';
    if (where === 'candles') return solved[0] ? 'THE THREE CANDLES  ·  PASSED' : '[E] THE THREE CANDLES';
    if (where === 'riddle') return solved[1] ? "THE ANGEL'S RIDDLE  ·  PASSED" : "[E] THE ANGEL'S RIDDLE";
    if (where === 'doors') return solved[2] ? 'THE JUDGMENT  ·  PASSED' : '[E] THE FINAL JUDGMENT';
    if (where === 'gate') return '[E] THE WAY BACK';
    return '';
  }

  function useStation(where) {
    if (!where) return false;
    if (where === 'greeter') {
      if (!met) {
        met = true;
        openTalk(introLines(), () => {
          banner('THREE TRIALS', 'THE CANDLES  ·  THE RIDDLE  ·  THE JUDGMENT', '#ffe9a8');
        });
      } else if (done) {
        openWay();
      } else {
        const left = solved.filter(s => !s).length;
        openTalk([
          { who: 'SEBRAEL', text: left === 1 ? 'One trial remains. The gates are almost yours.' : left + ' trials remain. Take your time. There is no clock here.' },
          { who: 'KNIGHT', text: 'That is the first kind thing anyone has said to me all week.' }
        ], null);
      }
      return true;
    }
    if (where === 'candles') return openPuzzle(1);
    if (where === 'riddle') return openPuzzle(2);
    if (where === 'doors') return openPuzzle(3);
    if (where === 'gate') { openWay(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- the roll
  function canRoll(g) {
    if (!g || g.mode !== 'play' || !g.level) return false;
    if (window.__heaven && window.__heaven.disabled) return false;
    if (window.__hell && window.__hell.active) return false;
    if (window.__valhalla && window.__valhalla.stage) return false;
    if (window.__godzilla && window.__godzilla.active) return false;
    if (window.__rancor && window.__rancor.active) return false;
    if (window.__pirates && window.__pirates.active) return false;
    if (window.__rift && window.__rift.active) return false;
    if (window.__past && window.__past.active) return false;
    if (window.__hunter && window.__hunter.active) return false;
    if (window.__dragon && window.__dragon.active) return false;
    if (window.__ufo && window.__ufo.active) return false;
    if (window.__sea && window.__sea.active) return false;
    if (window.__wasteland && window.__wasteland.active) return false;
    if (window.__pizza && window.__pizza.active) return false;
    if (window.__kraken && window.__kraken.active) return false;
    if (window.__gb && window.__gb.active) return false;
    return true;
  }

  // The roll sits inside Valhalla's and Hell's, so neither of them changes:
  // this only sees a death that they have already refused.
  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const game = g || GAME;
    if (inHeaven) {
      // nothing here can kill him; the clouds put him back on the island
      const p = game && game.player;
      if (p) { p.dead = false; p.hp = Math.max(1, p.hp); }
      return;
    }
    if (canRoll(game) && Math.random() < ngChance(CHANCE)) {
      if (enterHeaven(game)) return;
    }
    basePlayerDie(game);
  };

  // ---------------------------------------------------------------- Divine Favor
  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const run = (p && window.__party && window.__party.runOf) ? window.__party.runOf(g, p) : (g && g.run);
    const relics = (typeof relicList === 'function') ? relicList(run) : [run && run.equipped && run.equipped.relic];
    const relic = relics.find(r => r && r.divine);
    if (!inHeaven && p && !p.dead && p.iframes <= 0 && relic && !run.divineUsed) {
      const st = (p && p.stats) || g.stats || { armor: 0 };
      let mult = 1 - clamp(st.armor / (st.armor + 55), 0, 0.65);
      if (p.ward > 0) mult *= 0.35;
      const final = Math.max(1, Math.round(dmg * mult));
      if (final >= p.hp) {
        // the last blow of the run: the heavens may step in, once
        run.divineUsed = true;
        if (Math.random() < FAVOR_CHANCE) {
          p.hp = Math.max(2, Math.round(p.maxHp * 0.18));
          p.dead = false;
          p.iframes = 1.6;
          p.flash = 0.4;
          p.state = 'hurt';
          p.t = 0;
          p.vx = sign((p.x + p.w / 2) - (srcX || p.x)) * 120;
          p.vy = -100;
          g.shake = Math.min(12, g.shake + 6);
          try { sfx('ember'); } catch (e) { /* no audio */ }
          chime(783.99, 0.06, 2.6);
          chime(1046.5, 0.04, 2.2);
          if (typeof spark === 'function') {
            spark(g, p.x + p.w / 2, p.y + p.h / 2, 34, '#ffe9a8', 170, 0.9);
            spark(g, p.x + p.w / 2, p.y + p.h / 2, 18, '#fffbe8', 120, 1.1);
          }
          if (typeof floatText === 'function') floatText(g, p.x + p.w / 2, p.y - 20, 'DIVINE FAVOR', '#ffd76a', 8);
          banner('DIVINE FAVOR', 'THE HEAVENS STEPPED IN  ·  ONCE A JOURNEY', '#ffd76a');
          return true;
        }
      }
    }
    return baseDamagePlayer(g, dmg, srcX, target);
  };

  // ---------------------------------------------------------------- hooks
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    if (inHeaven) {
      inHeaven = false;
      ui = null;
      cine = null;
      back = null;
      stage = 'idle';
      choirOff();
    }
    return baseLoadLevel(i, fresh);
  };

  const baseBg = drawBackground;
  drawBackground = function (g) {
    if (!inHeaven) { baseBg(g); return; }
    drawHeaven(g);
  };

  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (inHeaven) {
      // in world space: the gates, the angels, and their light
      drawGates(g);
      drawIslandUnder(g);
      drawAltars(g);
      for (const a of ANGELS) angelArt('angel', a.x, a.y, a);
      for (const a of DOOR_ANGELS) {
        angelArt('angel', a.x, GROUND, { robe: a.role === 'LIE' ? '#e8e2ee' : a.role === 'TRUTH' ? '#fff6e2' : '#f0f4ff', trim: '#c8a03a', wing: '#ffffff' });
        text(a.role, a.x, GROUND + 8, 6, '#8a6a2e', 'center');
        // the door behind the angel
        const dx = a.x + 26;
        rect(dx, GROUND - 92, 40, 92, '#e8c86a');
        rect(dx + 4, GROUND - 86, 32, 86, gateOpen ? '#fffbe8' : '#d8c8a4');
        rect(dx + 18, GROUND - 46, 4, 4, '#8a6a2e');
      }
    }
    baseDrawPlayer(g, p);
  };

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (inHeaven && g && g.player) {
      t += dt;
      if (flash > 0) flash = Math.max(0, flash - dt * 0.8);
      if (ui) {
        if (updateUI(dt)) {
          if (typeof endFrameInput === 'function') endFrameInput();
          return;
        }
      }
      if (stage === 'arrive') {
        cine.t += dt;
        const p = g.player;
        p.vx = 0;
        if (cine.t > 2.2 && !cine.said) {
          cine.said = true;
          banner('HEAVEN', 'THE CELESTIAL SANCTUARY', '#ffe9a8');
          chime(523.25, 0.04, 3.4);
        }
        if (cine.t > 3.2) {
          stage = 'explore';
          cine = null;
          if (!met) {
            met = true;
            openTalk(introLines(), () => {
              banner('THREE TRIALS', 'THE CANDLES  ·  THE RIDDLE  ·  THE JUDGMENT', '#ffe9a8');
            });
          }
        }
        if (typeof endFrameInput === 'function') endFrameInput();
        return;
      }

      // the clouds never let him fall
      if (g.player.y > H + 60) {
        g.player.x = Math.max(40, Math.min(WIDTH - 60, g.player.x));
        g.player.y = GROUND - 40;
        g.player.vy = 0;
        g.player.vx = 0;
        banner('THE CLOUDS CARRY YOU BACK', '', '#f4ecd8');
        say('cast');
      }

      if (bloom > 0) bloom = Math.max(0, bloom - dt * 0.42);

      // the gentle bell under the choir
      bellT -= dt;
      if (bellT <= 0) {
        bellT = 7 + Math.random() * 4;
        chime([523.25, 587.33, 659.25, 783.99][Math.floor(Math.random() * 4)], 0.022, 2.6);
      }

      if (stage === 'explore' || stage === 'done') {
        if (typeof K !== 'undefined' && K.interact()) {
          const where = stationNear(g);
          if (where && useStation(where)) {
            if (typeof endFrameInput === 'function') endFrameInput();
            return;
          }
          const near = stationNear(g);
          if (near === 'gate' && done) { openWay(); }
        }
        if (just.KeyR && done) { openWay(); }
      }
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 1.1);
    baseUpdate(dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!inHeaven || !g || !g.level || !g.player) {
      if (flash > 0) {
        ctx.globalAlpha = Math.min(0.9, flash);
        rect(0, 0, W, H, '#ffffff');
        ctx.globalAlpha = 1;
      }
      return;
    }
    // a label over each station, and the prompt when close
    const fonts = [
      { x: CANDLE_X, label: 'THE THREE CANDLES' },
      { x: RIDDLE_X, label: "THE ANGEL'S RIDDLE" },
      { x: DOOR_X, label: 'THE FINAL JUDGMENT' }
    ];
    for (const f of fonts) {
      const px = Math.round(f.x - g.cam.x);
      if (px < -160 || px > W + 160) continue;
      if (Math.abs(f.x - (g.cam.x + W / 2)) > 380) continue;
      text(f.label, px, 108, 7, 'rgba(112,88,44,0.8)', 'center');
    }
    if (!ui) {
      const where = stationNear(g);
      if (where) {
        const px = Math.round(g.player.x + g.player.w / 2 - g.cam.x);
        const label = promptText(where);
        if (label) {
          const w = textWidth(label, 7) + 16;
          rect(px - w / 2, 236, w, 15, 'rgba(255,251,240,0.9)');
          rect(px - w / 2, 236, w, 1, '#e8c86a');
          text(label, px, 240, 7, '#7a5a22', 'center');
        }
      }
    }
    if (stage === 'explore' || stage === 'done') {
      const left = solved.filter(s => !s).length;
      text(done ? 'THE GATES ARE OPEN' : left + ' TRIAL' + (left === 1 ? '' : 'S') + ' REMAIN',
        W / 2, 12, 8, done ? '#a8862e' : 'rgba(120,96,52,0.8)', 'center');
    }
    if (flash > 0) {
      ctx.globalAlpha = Math.min(0.92, flash);
      rect(0, 0, W, H, '#ffffff');
      ctx.globalAlpha = 1;
    }
  };

  // The panels and the light are drawn over everything the game has, including
  // the quip bubble and the HUD: they are put on top once, when heaven opens.
  let topLayer = false;
  function installTop() {
    if (topLayer) return;
    topLayer = true;
    const prev = render;
    render = function () {
      prev();
      if (!inHeaven) return;
      if (bloom > 0) {
        const grd = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.62);
        grd.addColorStop(0, 'rgba(255,253,240,' + (bloom * 0.75).toFixed(3) + ')');
        grd.addColorStop(0.45, 'rgba(255,240,190,' + (bloom * 0.35).toFixed(3) + ')');
        grd.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
      }
      if (flash > 0) {
        ctx.globalAlpha = Math.min(0.92, flash);
        rect(0, 0, W, H, '#ffffff');
        ctx.globalAlpha = 1;
      }
      if (ui) drawUI();
    };
  }

  // a new journey: the blessing is permanent, the save is not duplicated
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    baseStartNewGame();
    const run = GAME.run;
    if (!run) return;
    if (!markedFavor()) return;
    if (carriedFavor(GAME)) return;
    const it = favorItem();
    run.inventory.push(it);
    if (typeof relicList === 'function' && relicList(run).length < relicSlotsFor(run)) {
      setEquippedRelics(run, relicList(run).concat([it]));
    } else if (!run.equipped.relic) run.equipped.relic = it;
    try { refreshStats(); } catch (e) { /* older builds */ }
    note('divine-favor');
  };

  window.__heaven = {
    chance: CHANCE,
    favorChance: FAVOR_CHANCE,
    disabled: false,
    get active() { return inHeaven; },
    get seen() { return entered; },
    get completed() { return done; },
    get solved() { return solved.slice(); },
    get stage() { return stage; },
    get met() { return met; },
    get gates() { return gateOpen; },
    get level() { return GAME.level && GAME.level.def ? GAME.level.def.name : null; },
    get back() {
      return back ? {
        index: back.index, x: back.x, y: back.y,
        level: back.level, bossDefeated: back.bossDefeated
      } : null;
    },
    get ui() { return ui ? ui.kind : null; },
    get watch() { return ui && ui.kind === 'candles' ? Math.min(1, (ui.watch || 0) / WATCH_TIME) : 0; },
    get favor() { return hasFavor(GAME); },
    get favorUsed() { return !!(GAME.run && GAME.run.divineUsed); },
    get marked() { return markedFavor(); },
    get trialNames() { return TRIAL_NAME.slice(); },
    enter() { return enterHeaven(GAME); },
    leave() { return leaveHeaven(GAME); },
    talk() { return useStation(stationNear(GAME)); },
    open(n) { return openPuzzle(n); },
    openWay,
    watchAgain() {
      if (ui && ui.kind === 'candles') { ui.phase = 'watch'; ui.watch = 0; ui.msg = ''; return true; }
      return false;
    },
    pick(i) {
      if (!ui) return false;
      if (ui.kind === 'candles' || ui.kind === 'riddle' || ui.kind === 'doors') {
        ui.sel = Math.max(0, Math.min(ui.kind === 'riddle' ? 3 : 2, i | 0));
        return true;
      }
      return false;
    },
    answer(v) {
      if (!ui) return false;
      if (ui.kind === 'riddle') {
        if (typeof v === 'string') {
          const opts = ['A MAP', 'A KINGDOM', 'A RIVER', 'A DREAM'];
          ui.sel = Math.max(0, opts.indexOf(v.toUpperCase()));
        } else ui.sel = v | 0;
      } else if (typeof v === 'number') ui.sel = v | 0;
      const ok = ui.kind === 'candles' ? ui.sel === 2
        : ui.kind === 'riddle' ? ui.sel === 0
          : ui.kind === 'doors' ? ui.sel === SAFE_DOOR : false;
      if (ui.kind === 'candles' && ui.phase === 'watch') { ui.phase = 'pick'; ui.watch = WATCH_TIME; }
      if (!ok) {
        const kind = ui.kind;
        if (kind === 'candles' || kind === 'riddle' || kind === 'doors') {
          ui.tries++;
          ui.msg = 'Not this one.';
          say('miss');
          return false;
        }
      }
      if (ui.kind === 'candles') { ui = null; solveTrial(0); return true; }
      if (ui.kind === 'riddle') { ui = null; solveTrial(1); return true; }
      if (ui.kind === 'doors') { ui = null; solveTrial(2); return true; }
      return false;
    },
    solve(n) {
      if (!inHeaven) return false;
      const i = (n | 0) - 1;
      if (i < 0 || i > 2) return false;
      ui = null;
      return solveTrial(i);
    },
    complete() {
      if (!inHeaven) return false;
      return complete();
    },
    giveRelic() { return giveFavor(GAME); },
    skipCine() {
      if (!inHeaven) return false;
      if (stage === 'arrive') {
        stage = 'explore';
        cine = null;
        if (!met) {
          met = true;
          openTalk(introLines(), null);
        }
      }
      if (ui && ui.kind === 'candles' && ui.phase === 'watch') { ui.phase = 'pick'; ui.watch = WATCH_TIME; }
      flash = 0;
      return true;
    },
    reset() {
      inHeaven = false;
      back = null;
      ui = null;
      cine = null;
      stage = 'idle';
      solved = [false, false, false];
      done = false;
      gateOpen = false;
      met = false;
      choirOff();
    },
    wipeFavor() {
      try { localStorage.removeItem(FAVOR_KEEP); } catch (e) { /* private mode */ }
    },
    _island: { WIDTH, GROUND, CANDLE_X, RIDDLE_X, DOOR_X, GATE_X, SAFE_DOOR }
  };
})();
