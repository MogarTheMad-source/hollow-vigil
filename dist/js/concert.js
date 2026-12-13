/* Hollow Vigil: THE LAST SHOW ON EARTH.
   One hidden room in a hundred is not a treasure room. Behind the crack in the
   wall there is a stair, and at the bottom of the stair there is a punk show:
   a stage, a band, a crowd, a mosh pit and a bar that does not take gold.
   Nothing here can kill the knight. The door he came in by takes him back to
   the exact spot he left, on the exact level, with every bit of progress he
   had. The music is made from oscillators in the browser, so there are no
   samples and no borrowed songs: two original instrumentals, guitar, bass and
   drums, looping for as long as he stays.

   This file only draws and animates the venue. The roll, the room, the return
   to the level and the camera fix stay in secret.js, which is the one
   hidden-room system in the game. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;
  if (typeof drawPlayer !== 'function' || typeof rect !== 'function') return;

  const CHANCE = 0.01;              // one hidden room in a hundred
  const KEY = 'hv-lastshow-v1';     // the discovery marker for this browser
  const GROUND = 300;
  const WIDTH = 1400;
  const EXIT_X = 70;
  const STAGE_X0 = 360, STAGE_X1 = 880, STAGE_TOP = 250;
  const BAR_X0 = 1010, BAR_X1 = 1270, BART_X = 1135;
  const MIX_X = 940;
  const PIT_X0 = 440, PIT_X1 = 890;

  const VOL_NAME = ['OFF', 'LOW', 'MID', 'LOUD'];
  const VOL_LEVEL = [0, 0.32, 0.66, 1];

  const QUIPS = [
    'FINALLY. SOMETHING NORMAL.',
    'NOW THIS IS MUSIC.',
    'I MIGHT STAY HERE.',
    "I HAVE NO IDEA WHAT THEY'RE SAYING, BUT I RESPECT IT.",
    'BEST HIDDEN ROOM I HAVE FOUND YET.'
  ];

  const refrains = [
    'EVERYBODY DOWN!',
    'THIS ONE IS FOR THE DEAD!',
    'NO GODS TONIGHT!',
    'LOUDER, YOU BASTARDS!'
  ];

  const LYRICS = [
    'WE DIG THE GRAVE, WE DIG THE SOUND',
    'THE VIGIL ENDS, THE AMPS DO NOT',
    'SIX FEET DOWN AND STILL NO SLEEP'
  ];

  // ---------------------------------------------------------------- state
  let room = null;            // the room kept with the door
  let st = null;              // live venue state { crowd, t }
  let seen = false;           // the concert has been entered on this browser
  let force = false;          // a developer asks for the next room to be this one
  let want = false;           // music should be playing
  let vol = 2;                // 0 off, 1 low, 2 mid, 3 loud
  let head = 0;               // headbang amount, 0..1
  let headT = 0;              // seconds spent watching the stage
  let inPit = false;
  let pitT = 0;
  let pitSaid = false;
  let beer = null;            // { t, step, mug }
  let quipT = 8;
  let quipI = 0;
  let flash = 0;
  let retry = 0;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.4, color: c || '#ffd76a' };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  // ---------------------------------------------------------------- the roll
  function roll() {
    if (force) { force = false; return true; }
    return Math.random() < ngChance(CHANCE);
  }

  // ---------------------------------------------------------------- the place
  function level(g) {
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 70, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: 'The Last Show on Earth',
        sky: ['#0a0610', '#140a18'],
        far: '#140a18', mid: '#1c1020',
        stone: '#241726', stoneDark: '#100a16', top: '#3b2636',
        accent: '#ff3d6a'
      },
      width: WIDTH, arenaStart: WIDTH + 9999, arenaW: 0,
      groundY: GROUND, plats, grounds: [floor], deco: [],
      spawn: { x: 150, y: GROUND - 40 },
      ember: { x: -200, y: GROUND, used: true },
      chests: [],
      gate: { x: -4000, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      secretExit: { x: EXIT_X, y: GROUND - 78 }
    };
  }

  // ---------------------------------------------------------------- the band
  const TRACKS = [
    {
      name: 'THE LAST SHOW ON EARTH',
      bpm: 176,
      roots: ['E2', 'E2', 'G2', 'D3'],
      riff: [
        'E3 . E3 E3 G3 . E3 . B3 . A3 . G3 . E3 .',
        'E3 . E3 E3 G3 . E3 . D4 . B3 . A3 . G3 .',
        'G3 . G3 G3 B3 . G3 . D4 . B3 . G3 . E3 .',
        'D3 . D3 D3 F#3 . D3 . A3 . F#3 . D3 . A2 .'
      ],
      kick: 'x..x..x.x..x..x.',
      snare: '....x.......x...',
      hat: 'x.x.x.x.x.x.x.x.'
    },
    {
      name: 'NO GODS IN THE PIT',
      bpm: 188,
      roots: ['A2', 'A2', 'C3', 'G2'],
      riff: [
        'A3 . A3 A3 C4 . A3 . E4 . D4 . C4 . A3 .',
        'A3 . A3 A3 C4 . A3 . G3 . E3 . D3 . C3 .',
        'C4 . C4 C4 E4 . C4 . G4 . E4 . C4 . G3 .',
        'G3 . G3 G3 B3 . G3 . D4 . B3 . G3 . D3 .'
      ],
      kick: 'x.x..x.xx.x..x.x',
      snare: '....x.......x..x',
      hat: 'x.x.x.x.x.x.x.xx'
    }
  ];

  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

  function hz(name) {
    const m = /^([A-G]#?)(-?\d)$/.exec(name || '');
    if (!m) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + NOTE[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function prep(tr) {
    if (tr._riff) return tr;
    tr._riff = tr.riff.map(line => line.split(/\s+/).map(n => (n === '.' ? 0 : hz(n))));
    tr._roots = tr.roots.map(hz);
    return tr;
  }

  let trackIdx = 0;
  const music = { on: false, track: '', beat: 0, bar: 0 };
  let acBus = null, timer = null, nextT = 0, stepI = 0;

  function actx() {
    try {
      if (typeof AC !== 'undefined' && AC) return AC;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      AC = new C();
      return AC;
    } catch (e) { return null; }
  }

  function distCurve() {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * 3.2);
    }
    return c;
  }

  function build(ac) {
    if (acBus) return acBus;
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    bus.connect(ac.destination);
    const sh = ac.createWaveShaper();
    try { sh.curve = distCurve(); } catch (e) { /* old browser */ }
    sh.connect(bus);
    const drum = ac.createGain();
    drum.gain.value = 0.85;
    drum.connect(bus);
    acBus = { ac: ac, bus: bus, sh: sh, drum: drum, noise: null };
    return acBus;
  }

  function noise(ac) {
    if (acBus && acBus.noise) return acBus.noise;
    const len = Math.floor(ac.sampleRate * 0.2);
    const b = ac.createBuffer(1, len, ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (acBus) acBus.noise = b;
    return b;
  }

  function guit(f, t, d) {
    const ac = actx();
    if (!ac || !acBus) return;
    const o = ac.createOscillator();
    const o2 = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sawtooth';
    o2.type = 'square';
    o.frequency.setValueAtTime(f, t);
    o2.frequency.setValueAtTime(f * 1.4983, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g);
    o2.connect(g);
    g.connect(acBus.sh);
    o.start(t); o2.start(t);
    o.stop(t + d + 0.02); o2.stop(t + d + 0.02);
  }

  function bassNote(f, t, d) {
    const ac = actx();
    if (!ac || !acBus) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.17, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g);
    g.connect(acBus.bus);
    o.start(t); o.stop(t + d + 0.02);
  }

  function kick(t) {
    const ac = actx();
    if (!ac || !acBus) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    o.connect(g); g.connect(acBus.drum);
    o.start(t); o.stop(t + 0.18);
  }

  function noiseHit(t, dur, peak, cut) {
    const ac = actx();
    if (!ac || !acBus) return;
    const src = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = noise(ac);
    f.type = 'highpass';
    f.frequency.value = cut;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(acBus.drum);
    src.start(t); src.stop(t + dur + 0.02);
  }

  function snare(t) {
    const ac = actx();
    if (!ac || !acBus) return;
    noiseHit(t, 0.13, 0.30, 1200);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
    o.connect(g); g.connect(acBus.drum);
    o.start(t); o.stop(t + 0.11);
  }

  function hat(t) { noiseHit(t, 0.035, 0.10, 7000); }
  function tom(t) {
    const ac = actx();
    if (!ac || !acBus) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(80, t + 0.13);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
    o.connect(g); g.connect(acBus.drum);
    o.start(t); o.stop(t + 0.22);
  }

  function playStep(i, t) {
    const ac = actx();
    if (!ac || !acBus) return;
    const tr = prep(TRACKS[trackIdx % TRACKS.length]);
    const dur = 60 / tr.bpm / 4;
    const b = i % 16;
    const barI = Math.floor(i / 16) % tr._riff.length;
    const f = tr._riff[barI][b];
    if (f) guit(f, t, dur * 1.7);
    if (b % 2 === 0) bassNote(tr._roots[Math.floor(i / 16) % tr._roots.length], t, dur * 1.9);
    if (tr.kick[b] === 'x') kick(t);
    if (tr.snare[b] === 'x') snare(t);
    if (tr.hat[b] === 'x') hat(t);
    if (b === 14 && (Math.floor(i / 16) % 4) === 3) tom(t);
  }

  function schedule() {
    const ac = actx();
    if (!ac || !music.on || !acBus) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.04;
    while (nextT < ac.currentTime + 0.3) {
      playStep(stepI, nextT);
      nextT += 60 / TRACKS[trackIdx % TRACKS.length].bpm / 4;
      stepI++;
      // two tracks, alternating every four bars, so the show does not repeat
      if (stepI % 64 === 0) {
        trackIdx = (trackIdx + 1) % TRACKS.length;
        music.track = TRACKS[trackIdx].name;
      }
    }
  }

  function busVol(v) {
    if (!acBus) return;
    try {
      const ac = actx();
      const now = ac ? ac.currentTime : 0;
      acBus.bus.gain.cancelScheduledValues(now);
      acBus.bus.gain.setValueAtTime(Math.max(0.0001, v), now);
    } catch (e) { /* audio is optional */ }
  }

  function applyVol() {
    busVol(VOL_LEVEL[vol] * 0.5);
  }

  function musicStart() {
    want = true;
    const ac = actx();
    if (!ac) return false;
    if (ac.state === 'suspended' && ac.resume) {
      try { ac.resume(); } catch (e) { /* the gesture unlocks it later */ }
    }
    build(ac);
    if (music.on) return true;
    try {
      nextT = ac.currentTime + 0.08;
      stepI = 0;
      applyVol();
      schedule();
      timer = setInterval(schedule, 60);
      music.on = true;
      music.track = TRACKS[trackIdx % TRACKS.length].name;
    } catch (e) {
      music.on = false;
      return false;
    }
    return true;
  }

  function musicStop() {
    want = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (!music.on) return;
    music.on = false;
    try {
      const ac = actx();
      if (!ac || !acBus) return;
      const g = acBus.bus.gain;
      const now = ac.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value || 0.0001), now);
      g.exponentialRampToValueAtTime(0.0001, now + 0.5);
    } catch (e) { /* audio is optional */ }
  }

  // browsers keep sound locked until a touch or a key press
  function poke() {
    if (!want) return;
    const ac = actx();
    if (!ac) return;
    if (ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) {} }
    if (!music.on) musicStart();
  }
  try {
    window.addEventListener('pointerdown', poke, true);
    window.addEventListener('keydown', poke, true);
    window.addEventListener('touchstart', poke, true);
  } catch (e) { /* no page */ }

  // ---------------------------------------------------------------- the crowd
  const LOOKS = [
    { shirt: '#2a2230', hair: '#141018', skin: '#c8a07a', mohawk: true },
    { shirt: '#38202a', hair: '#5a3a2a', skin: '#a87a5a' },
    { shirt: '#1e2a3a', hair: '#c8c8d0', skin: '#e0b894' },
    { shirt: '#3a3428', hair: '#1a1a22', skin: '#8a5a3a' },
    { shirt: '#2f2030', hair: '#8a2a3a', skin: '#c89878', mohawk: true },
    { shirt: '#243028', hair: '#2a2a34', skin: '#d8b090' },
    { shirt: '#3a2a20', hair: '#141018', skin: '#b08868' },
    { shirt: '#20242e', hair: '#d8c8a0', skin: '#c8a07a' }
  ];

  function buildCrowd(seed) {
    const rnd = rng(seed || 1);
    const out = [];
    const spots = [
      [478, 'pit'], [534, 'pit'], [590, 'pit'], [646, 'pit'],
      [702, 'pit'], [758, 'pit'], [812, 'pit'], [862, 'pit'],
      [286, 'bang'], [322, 'fist'], [398, 'cheer'], [424, 'dance'],
      [900, 'bang'], [962, 'jump']
    ];
    for (let i = 0; i < spots.length; i++) {
      out.push({
        x: spots[i][0], home: spots[i][0], role: spots[i][1],
        pit: spots[i][1] === 'pit', ph: rnd() * 6.28,
        a: rnd() * 6.28, r: 30 + rnd() * 50, spin: 0.4 + rnd() * 0.9,
        look: LOOKS[(rnd() * LOOKS.length) | 0]
      });
    }
    for (let i = 0; i < 3; i++) {
      out.push({
        x: 1046 + i * 62, home: 1046 + i * 62,
        role: ['cheer', 'dance', 'fist'][i], pit: false, ph: rnd() * 6.28,
        a: 0, r: 0, spin: 0, look: LOOKS[(i + 3) % LOOKS.length], bar: true
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- tour
  function begin(g, r) {
    room = r;
    st = { crowd: buildCrowd((r && r.seed) || 1), t: 0 };
    seen = true;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, '1'); } catch (e) { /* private mode */ }
    head = 0; headT = 0; beer = null; inPit = false; pitT = 0; pitSaid = false;
    quipT = 10 + Math.random() * 8; quipI = 0;
    flash = 0; retry = 0;
    music.beat = 0; music.bar = 0;
    musicStart();
    return true;
  }

  function stop() {
    musicStop();
    st = null; room = null; beer = null;
    head = 0; headT = 0; inPit = false; pitT = 0;
  }

  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1') seen = true;
  } catch (e) { /* private mode */ }

  // ---------------------------------------------------------------- the acts
  function cycleVol(d) {
    vol = (vol + (d || 1) + 4) % 4;
    applyVol();
    banner('THE PA DESK', 'VOLUME  ·  ' + VOL_NAME[vol], '#ffd76a');
    say('swing');
    return vol;
  }

  function orderBeer() {
    if (beer) return false;
    beer = { t: 0, step: 0, mug: 0 };
    banner('THE BARTENDER', "WHAT'LL IT BE?", '#ffd76a');
    say('swing');
    return true;
  }

  function prompt(g) {
    const p = g.player;
    if (!p) return '';
    const cx = p.x + p.w / 2;
    if (cx < 130) return 'E  ·  OUT THE DOOR';
    if (Math.abs(cx - BART_X) < 62) return beer ? 'THE BARTENDER IS WAITING' : 'E  ·  ORDER A BEER';
    if (Math.abs(cx - MIX_X) < 46) return 'E  ·  VOLUME: ' + VOL_NAME[vol];
    if (cx > PIT_X0 && cx < PIT_X1) return 'THE MOSH PIT  ·  THE CROWD PUSHES YOU AROUND';
    if (cx > STAGE_X0 - 80 && cx < STAGE_X1 + 40) return 'WATCH THE BAND  ·  E  ·  HEADBANG';
    return '';
  }

  function interact(g) {
    if (!st || !g || !g.player) return false;
    const p = g.player;
    const cx = p.x + p.w / 2;
    if (cx < 130) {
      if (window.__secret && window.__secret.leave) window.__secret.leave();
      return true;
    }
    if (Math.abs(cx - BART_X) < 62) {
      if (beer) { banner('THE BARTENDER', 'GIVE IT A MINUTE. IT IS STILL POURING.', '#ffd76a'); return true; }
      return orderBeer();
    }
    if (Math.abs(cx - MIX_X) < 46) { cycleVol(1); return true; }
    if (cx > STAGE_X0 - 80 && cx < STAGE_X1 + 40) {
      headT = Math.max(headT, 5);
      banner('THE KNIGHT', head > 0.4 ? 'NOW THIS IS MUSIC.' : 'FINALLY. SOMETHING NORMAL.', '#ffd76a');
      say('cast');
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the clock
  function crowdTick(g, dt) {
    const p = g.player;
    const kx = p ? p.x + p.w / 2 : 0;
    for (const c of st.crowd) {
      if (!c.pit) continue;
      let tx;
      if (inPit) {
        c.a += dt * (0.7 + c.spin);
        tx = kx + Math.cos(c.a) * c.r;
      } else {
        tx = c.home + Math.sin(g.time * 0.8 + c.ph) * 12;
      }
      const want2 = tx - c.x;
      const max = 190 * dt;
      c.x += clamp(want2, -max, max);
      c.x = clamp(c.x, PIT_X0 - 20, PIT_X1 + 20);
    }
  }

  function pitTick(g, dt) {
    const p = g.player;
    if (!p) return;
    const cx = p.x + p.w / 2;
    const nowIn = cx > PIT_X0 && cx < PIT_X1 && p.y + p.h > GROUND - 34;
    if (nowIn && !inPit) {
      if (!pitSaid) {
        pitSaid = true;
        banner('THE MOSH PIT', 'NOBODY HERE IS TRYING TO KILL YOU', '#ff3d6a');
        say('cast');
      }
      pitT = 0;
    }
    inPit = nowIn;
    if (!inPit) { pitT = 0; return; }
    pitT += dt;
    // a steady shove, and a harder one now and then
    const dir = Math.sin(g.time * 2.3) > 0 ? 1 : -1;
    p.x = clamp(p.x + dir * 34 * dt, 6, WIDTH - 30);
    if (pitT > 1.15) {
      pitT = 0;
      const push = 10 + Math.random() * 12;
      p.x = clamp(p.x + (Math.random() < 0.5 ? -push : push), 6, WIDTH - 30);
      g.shake = Math.min(3, (g.shake || 0) + 1.1);
      try { spark(g, cx, GROUND - 6, 4, '#d8c8a8', 50, 0.3); } catch (e) { /* no particles */ }
      if (Math.random() < 0.18) banner('THE MOSH PIT', refrains[(Math.random() * refrains.length) | 0], '#ff3d6a');
    }
  }

  function headTick(g, dt) {
    const p = g.player;
    if (!p) return;
    const cx = p.x + p.w / 2;
    const still = (p.state === 'idle' || p.state === 'move') && p.onGround && !beer;
    const near = cx > STAGE_X0 - 140 && cx < STAGE_X1 + 60;
    if (still && near) headT = Math.min(12, headT + dt);
    else headT = Math.max(0, headT - dt * 2.4);
    const goal = headT > 4 ? 1 : 0;
    head += (goal - head) * Math.min(1, dt * 2.4);
    if (head < 0.01) head = 0;
  }

  function beerTick(dt) {
    if (!beer) return;
    beer.t += dt;
    const at = (step, t, fn) => { if (beer.step === step && beer.t >= t) { beer.step++; beer.t = 0; fn(); } };
    at(0, 1.3, () => banner('THE KNIGHT', "WHATEVER'S CHEAPEST.", '#ffd76a'));
    at(1, 1.4, () => banner('THE BARTENDER', "YOU LOOK LIKE YOU'VE HAD A LONG DAY.", '#ffd76a'));
    at(2, 1.6, () => { banner('THE KNIGHT', 'YOU HAVE NO IDEA.', '#ffd76a'); beer.mug = 1; say('flask'); });
    at(3, 2.2, () => { beer.mug = 0; banner('THE KNIGHT', '...THAT IS DISGUSTING. ANOTHER.', '#ffd76a'); });
    at(4, 2.2, () => { banner('THE BARTENDER', 'ON THE HOUSE.', '#ffd76a'); say('pickup'); });
    at(5, 1.6, () => { beer = null; });
  }

  function quipTick(g, dt) {
    quipT -= dt;
    if (quipT > 0) return;
    quipT = 20 + Math.random() * 16;
    if (g.mode !== 'play' || g.banner || head < 0.5 || beer) return;
    banner('THE KNIGHT', QUIPS[quipI % QUIPS.length], '#ffd76a');
    quipI++;
  }

  function frame(g, dt) {
    if (!st) return;
    st.t += dt;
    const tr = TRACKS[trackIdx % TRACKS.length];
    music.beat += dt * tr.bpm / 60;
    music.bar = Math.floor(music.beat / 4);
    if (want && !music.on) {
      retry -= dt;
      if (retry <= 0) { retry = 1.2; musicStart(); }
    }
    if (typeof just !== 'undefined') {
      if (just.BracketLeft || just.ArrowLeft) cycleVol(-1);
      if (just.BracketRight || just.ArrowRight) cycleVol(1);
      if (just.Backquote && !beer) cycleVol(1);
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 3);
    if (!g.player) return;
    crowdTick(g, dt);
    pitTick(g, dt);
    headTick(g, dt);
    beerTick(dt);
    quipTick(g, dt);
  }

  // ---------------------------------------------------------------- art
  const S = (x, g) => x - g.cam.x;

  function punk(g, x, y, L, mode, ph) {
    const bounce = mode === 'jump' ? Math.abs(Math.sin(ph)) * 8
      : mode === 'bang' ? Math.sin(ph * 2) * 1.4 : Math.sin(ph) * 1;
    const top = y - 30 - bounce;
    ctx.globalAlpha = 0.30;
    rect(x - 6, y - 2, 12, 2, '#000000');
    ctx.globalAlpha = 1;
    const spread = mode === 'pit' ? Math.sin(ph * 3) * 2 : 0;
    rect(x - 4 + spread, top + 16, 3, 13, '#0d0b12');
    rect(x + 1 - spread, top + 16, 3, 13, '#0d0b12');
    rect(x - 6, top + 6, 12, 11, L.shirt);
    rect(x - 6, top + 6, 12, 1, 'rgba(255,255,255,0.12)');
    rect(x - 4, top - 2, 8, 8, L.skin);
    if (L.mohawk) rect(x - 1, top - 7, 2, 6, L.hair);
    else { rect(x - 4, top - 3, 8, 3, L.hair); rect(x - 5, top - 2, 2, 4, L.hair); }
    if (mode === 'fist' || mode === 'jump') {
      const ay = top - 8 - Math.sin(ph) * 2;
      rect(x - 9, ay, 3, 11, L.shirt);
      rect(x + 6, ay, 3, 11, L.shirt);
      rect(x - 9, ay - 2, 3, 3, L.skin);
      rect(x + 6, ay - 2, 3, 3, L.skin);
    } else if (mode === 'cheer') {
      rect(x - 9, top - 6, 3, 10, L.shirt);
      rect(x + 6, top + 6, 12, 3, L.shirt);   // arm thrown out
    } else if (mode === 'bang') {
      rect(x - 8, top + 8, 3, 8, L.shirt);
      rect(x + 5, top + 8, 3, 8, L.shirt);
    } else {
      const s = Math.sin(ph * 2) * 3;
      rect(x - 9, top + 6 + s, 3, 9, L.shirt);
      rect(x + 6, top + 10 - s, 3, 9, L.shirt);
    }
  }

  function wall(g) {
    const cam = g.cam.x;
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#06040a');
    grd.addColorStop(0.45, '#120a16');
    grd.addColorStop(1, '#08050b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // brickwork, slower than the floor
    for (let y = 8; y < GROUND; y += 20) {
      const off = ((y / 20) | 0) % 2 ? 24 : 0;
      for (let bx = -48; bx < W + 72; bx += 48) {
        const x = bx + off - ((cam * 0.55) % 48);
        rect(x, y, 46, 17, ((bx + y) % 3) ? '#180f18' : '#150d15');
      }
    }
    // posters
    const posters = [
      [176, 120, '#c8304a', 'NO GODS'], [250, 96, '#e8bd63', 'VIGIL'],
      [1030, 132, '#3d8ad6', 'PIT'], [1240, 104, '#8a3ad6', 'TURN IT UP'],
      [300, 148, '#d68a3d', 'LAST SHOW']
    ];
    for (const p of posters) {
      const x = S(p[0], g);
      if (x < -80 || x > W + 80) continue;
      rect(x, p[1], 44, 56, '#0b0810');
      rect(x + 2, p[1] + 2, 40, 52, p[2]);
      ctx.globalAlpha = 0.25;
      rect(x + 4, p[1] + 18, 36, 30, '#000000');
      ctx.globalAlpha = 1;
      text(p[3], x + 22, p[1] + 26, 5, '#0b0810', 'center');
    }
    // graffiti scrawls
    const tags = [[120, 214, '#ff3d6a', 'VIGIL'], [232, 256, '#3dd6ff', 'X'], [952, 214, '#ffd23d', 'DEAD'],
      [1330, 250, '#a23dff', 'LOUD']];
    for (const t of tags) {
      const x = S(t[0], g);
      if (x < -60 || x > W + 60) continue;
      text(t[3], x, t[1], t[3].length > 1 ? 9 : 14, t[2], 'center');
    }
    // stickers
    for (let i = 0; i < 9; i++) {
      const x = S(120 + i * 160, g);
      if (x < -20 || x > W + 20) continue;
      rect(x, 176 + (i % 3) * 12, 10, 7, i % 2 ? '#3dd6ff' : '#ffd23d');
    }
  }

  function truss(g) {
    const cam = g.cam.x;
    rect(0, 44, W, 8, '#241c28');
    for (let x = -20; x < W + 40; x += 26) {
      ctx.globalAlpha = 0.7;
      rect(x - ((cam * 0.9) % 26), 46, 2, 4, '#3a2c40');
      ctx.globalAlpha = 1;
    }
    const lamps = [400, 500, 600, 700, 800, 870];
    const cols = ['#ff3d6a', '#3dd6ff', '#ffd23d', '#a23dff', '#3dff8a', '#ff3d6a'];
    for (let i = 0; i < lamps.length; i++) {
      const x = S(lamps[i], g) + 4;
      rect(x - 6, 52, 12, 10, '#1a1420');
      rect(x - 5, 60, 10, 3, cols[i]);
      const on = 0.5 + 0.5 * Math.max(0, Math.sin(music.beat * Math.PI * 2 + i));
      ctx.globalAlpha = 0.35 + on * 0.5;
      rect(x - 4, 62, 8, 3, '#fff2ff');
      ctx.globalAlpha = 1;
    }
  }

  function ampStack(g, wx) {
    const x = S(wx, g);
    if (x < -70 || x > W + 70) return;
    for (let i = 0; i < 2; i++) {
      const y = GROUND - 44 - i * 38;
      rect(x - 23, y, 46, 36, '#100c14');
      rect(x - 23, y, 46, 2, '#2a2230');
      rect(x - 18, y + 7, 36, 22, '#1b1520');
      rect(x - 3, y + 16, 6, 5, '#3a3140');
      rect(x + 12, y + 4, 3, 3, i ? '#ff3d6a' : '#3dd6ff');
    }
  }

  function drums(g, x, base) {
    const cx = S(x, g);
    const y = base || GROUND;
    // riser
    rect(cx - 46, y - 26, 92, 26, '#1a1120');
    rect(cx - 46, y - 26, 92, 2, '#3a2432');
    // bass drum
    rect(cx - 20, y - 46, 40, 34, '#2a1420');
    rect(cx - 16, y - 42, 32, 26, '#e8d8d0');
    ctx.globalAlpha = 0.5;
    rect(cx - 14, y - 38, 28, 16, '#c83a4a');
    ctx.globalAlpha = 1;
    text('HV', cx, y - 33, 7, '#8a1420', 'center');
    // snare and toms
    rect(cx - 34, y - 48, 18, 8, '#c8c0b4');
    rect(cx - 36, y - 40, 20, 3, '#3a3038');
    rect(cx + 2, y - 54, 20, 14, '#c8c0b4');
    rect(cx + 2, y - 54, 20, 2, '#8a8088');
    // cymbals
    const sw = Math.sin(music.beat * Math.PI * 2) * 1.5;
    rect(cx - 46, y - 70 + sw, 22, 3, '#d8b45f');
    rect(cx + 26, y - 66 - sw, 20, 3, '#d8b45f');
    rect(cx - 36, y - 68, 2, 18, '#6a6068');
    rect(cx + 36, y - 64, 2, 14, '#6a6068');
    // the drummer: arms on the beat, head down
    const b = music.beat * Math.PI * 2;
    rect(cx - 8, y - 62, 16, 16, '#2a1230');
    rect(cx - 8, y - 62, 16, 2, '#ff3d6a');
    rect(cx - 5, y - 74, 11, 10, '#c89878');
    rect(cx - 6, y - 77, 13, 4, '#1a1018');
    // arms
    ctx.save();
    ctx.translate(cx - 8, y - 58);
    ctx.rotate(-0.5 + Math.max(0, Math.sin(b)) * 0.7);
    rect(-14, -1, 16, 3, '#c89878');
    ctx.restore();
    ctx.save();
    ctx.translate(cx + 8, y - 58);
    ctx.rotate(-0.5 + Math.max(0, Math.sin(b + 2.4)) * 0.7);
    rect(0, -1, 16, 3, '#c89878');
    ctx.restore();
  }

  function muso(g, wx, kind, base) {
    const x = S(wx, g);
    if (x < -70 || x > W + 70) return;
    const y = base || GROUND;
    const b = music.beat * Math.PI * 2;
    const bang = Math.sin(b) * 1.8;
    const body = kind === 'singer' ? '#2c1030' : '#180d1e';
    // shadow on the deck
    ctx.globalAlpha = 0.35;
    rect(x - 8, y - 2, 16, 2, '#000000');
    ctx.globalAlpha = 1;
    // boots and legs
    rect(x - 7, y - 18, 5, 18, '#0c0910');
    rect(x + 2, y - 18, 5, 18, '#0c0910');
    // body
    rect(x - 8, y - 36 + bang * 0.4, 16, 20, body);
    rect(x - 8, y - 36 + bang * 0.4, 16, 2, '#ff3d6a');
    // studded belt
    rect(x - 8, y - 20, 16, 2, '#5a5060');
    // head
    const hy = y - 45 + bang;
    rect(x - 5, hy, 10, 10, '#c89878');
    if (kind === 'singer') {
      // mohawk and the mic close to the mouth
      rect(x - 1, hy - 7, 3, 8, '#ff3d6a');
      rect(x + 4, hy + 3, 9, 2, '#c8c8d4');
      rect(x + 12, hy + 1, 3, 5, '#2a2028');
      rect(x + 12, hy + 6, 2, 12, '#2a2028');
      // a fist in the air on the chorus
      if (Math.floor(music.beat / 8) % 2 === 1) {
        rect(x - 10, hy - 10, 3, 12, '#c89878');
        rect(x - 11, hy - 13, 5, 4, '#c89878');
      } else {
        rect(x - 10, hy + 4, 3, 9, '#c89878');
      }
    } else {
      // long hair, thrown about
      rect(x - 6, hy - 3, 12, 4, '#1a1018');
      rect(x - 9, hy + Math.sin(b * 2) * 2, 3, 12, '#1a1018');
      rect(x + 6, hy + Math.cos(b * 2) * 2, 3, 12, '#1a1018');
    }
    // the guitar
    const sw = Math.sin(b * 2) * 0.14;
    ctx.save();
    ctx.translate(x + 2, y - 26);
    ctx.rotate(-0.55 + sw);
    rect(-2, -2, 22, 4, '#3a2418');
    rect(20, -4, 7, 8, '#140c10');
    rect(-12, -7, 13, 14, kind === 'bass' ? '#8a3a2a' : '#c23a3a');
    rect(-9, -4, 7, 5, '#140c10');
    ctx.restore();
    // hands on the neck
    rect(x + 18, y - 30 + Math.sin(b * 2) * 1.6, 4, 4, '#c89878');
  }

  function hangingSpeakers(g) {
    for (const wx of [430, 806]) {
      const x = S(wx, g);
      if (x < -50 || x > W + 50) continue;
      rect(x - 2, 52, 4, 26, '#2a2230');
      rect(x - 18, 78, 36, 22, '#100c14');
      rect(x - 15, 81, 30, 16, '#1b1520');
      rect(x - 6, 86, 12, 7, '#2a2230');
    }
  }

  function stage(g) {
    const cam = g.cam.x;
    const x0 = Math.round(STAGE_X0 - cam);
    const w = STAGE_X1 - STAGE_X0;
    if (x0 > W + 80 || x0 + w < -80) return;

    // backdrop
    rect(x0 + 20, STAGE_TOP - 116, w - 40, 92, '#170b18');
    rect(x0 + 20, STAGE_TOP - 116, w - 40, 2, '#ff3d6a');
    rect(x0 + 20, STAGE_TOP - 26, w - 40, 2, '#ff3d6a');
    text('THE LAST SHOW ON EARTH', x0 + w / 2, STAGE_TOP - 106, 13, '#ff9ab4', 'center');
    text('ONE NIGHT ONLY  ·  NO GODS  ·  NO COVER', x0 + w / 2, STAGE_TOP - 88, 6, '#b88a9c', 'center');
    // a big painted skull at the side of the banner
    const skx = x0 + w - 74;
    rect(skx, STAGE_TOP - 92, 34, 24, '#e8d8d0');
    rect(skx + 5, STAGE_TOP - 86, 9, 9, '#170b18');
    rect(skx + 20, STAGE_TOP - 86, 9, 9, '#170b18');
    rect(skx + 11, STAGE_TOP - 74, 12, 4, '#170b18');
    rect(skx + 6, STAGE_TOP - 68, 4, 6, '#e8d8d0');
    rect(skx + 15, STAGE_TOP - 68, 4, 6, '#e8d8d0');
    rect(skx + 24, STAGE_TOP - 68, 4, 6, '#e8d8d0');

    // the deck
    rect(x0, STAGE_TOP, w, GROUND - STAGE_TOP + 2, '#2a1626');
    rect(x0, STAGE_TOP, w, 5, '#6a4258');
    rect(x0, STAGE_TOP + 5, w, 2, '#3a2030');
    // kick panels along the front
    for (let i = 0; i < 6; i++) {
      const pw = (w - 16) / 6;
      rect(x0 + 8 + i * pw, STAGE_TOP + 14, pw - 8, 28, '#3a2036');
      rect(x0 + 8 + i * pw, STAGE_TOP + 14, pw - 8, 2, '#553048');
    }
    // the footlights on the lip
    for (let i = 0; i < 12; i++) {
      const on = Math.max(0, Math.sin(music.beat * Math.PI * 2 + i * 0.7));
      ctx.globalAlpha = 0.35 + on * 0.5;
      rect(x0 + 12 + i * ((w - 24) / 12), STAGE_TOP + 8, 5, 3, '#ffd76a');
      ctx.globalAlpha = 1;
    }
    rect(x0, GROUND, w, 3, '#0b070e');

    // speaker stacks at both corners
    ampStack(g, STAGE_X0 - 26);
    ampStack(g, STAGE_X1 + 26);
    // monitors along the front
    for (const mx of [STAGE_X0 + 46, STAGE_X0 + 230, STAGE_X0 + 410]) {
      const x = S(mx, g);
      rect(x - 16, GROUND - 12, 32, 12, '#1b1520');
      rect(x - 12, GROUND - 10, 24, 8, '#2a2230');
    }

    // the band, standing on the deck
    drums(g, 636, STAGE_TOP);
    muso(g, 470, 'gtr', STAGE_TOP);
    muso(g, 576, 'singer', STAGE_TOP);
    muso(g, 690, 'gtr', STAGE_TOP);
    muso(g, 790, 'bass', STAGE_TOP);

    // mic stands for the two guitarists
    for (const mx of [470, 690]) {
      const x = S(mx, g) + 16;
      rect(x, STAGE_TOP - 40, 2, 40, '#2a2028');
      rect(x - 3, STAGE_TOP - 41, 8, 3, '#3a3038');
    }
  }

  function bar(g) {
    const cam = g.cam.x;
    const x0 = BAR_X0 - cam, w = BAR_X1 - BAR_X0;
    if (x0 > W + 40 || x0 + w < -40) return;
    // the wall behind the bar
    rect(x0 - 8, GROUND - 104, w + 16, 70, '#150e16');
    rect(x0 - 8, GROUND - 104, w + 16, 2, '#2e1f2c');
    // bottles on two shelves
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 10; i++) {
        const bx = x0 + 10 + i * 26;
        const c = i % 3 === 0 ? '#6a3a2a' : i % 3 === 1 ? '#3a5a4a' : '#7a5a2a';
        rect(bx, GROUND - 96 + row * 20, 6, 16, c);
        rect(bx + 1, GROUND - 100 + row * 20, 4, 5, '#c8a07a');
      }
      rect(x0 + 4, GROUND - 98 + row * 20 + 16, w - 8, 2, '#2e1f2c');
    }
    // mirror strip and its glow
    ctx.globalAlpha = 0.10;
    rect(x0 + 6, GROUND - 62, w - 12, 28, '#ffd0e0');
    ctx.globalAlpha = 1;
    // the bartender
    rect(x0 + w / 2 - 6, GROUND - 58, 13, 26, '#3a2430');
    rect(x0 + w / 2 - 6, GROUND - 58, 13, 2, '#c8a03a');
    rect(x0 + w / 2 - 4, GROUND - 68, 9, 10, '#c89878');
    rect(x0 + w / 2 - 5, GROUND - 71, 11, 4, '#141018');
    rect(x0 + w / 2 + 7, GROUND - 50 + Math.sin(g.time * 2) * 1.5, 8, 3, '#d8d0c4');   // rag
    // counter
    rect(x0, GROUND - 34, w, 8, '#3a2430');
    rect(x0, GROUND - 36, w, 2, '#ff3d6a');
    rect(x0, GROUND - 26, w, 26, '#1e1420');
    for (let i = 0; i < 7; i++) rect(x0 + 10 + i * 36, GROUND - 20, 26, 2, 'rgba(255,255,255,0.04)');
    // taps
    for (let i = 0; i < 3; i++) {
      rect(x0 + 44 + i * 26, GROUND - 48, 4, 13, '#8a8a98');
      rect(x0 + 42 + i * 26, GROUND - 50, 8, 3, '#c8c8d4');
    }
    // stools
    for (let i = 0; i < 4; i++) {
      const sx = x0 + 70 + i * 58;
      rect(sx - 8, GROUND - 16, 16, 3, '#2a2230');
      rect(sx - 1, GROUND - 13, 2, 13, '#1a1420');
    }
    // a chalk board of the prices
    rect(x0 + w - 74, GROUND - 96, 58, 34, '#0d0a10');
    rect(x0 + w - 72, GROUND - 94, 54, 30, '#141018');
    text('BEER', x0 + w - 45, GROUND - 84, 6, '#ffd76a', 'center');
    text('FREE', x0 + w - 45, GROUND - 74, 7, '#3dff8a', 'center');
  }

  function door(g) {
    const x = Math.round(EXIT_X - g.cam.x);
    if (x < -80 || x > W + 80) return;
    const y = GROUND;
    rect(x - 36, y - 96, 72, 96, '#191320');
    rect(x - 30, y - 90, 60, 90, '#2a2030');
    rect(x - 26, y - 86, 52, 86, '#3a3040');
    rect(x - 26, y - 86, 52, 2, '#4a4050');
    rect(x - 16, y - 76, 32, 30, '#241c2c');
    rect(x - 16, y - 76, 32, 2, '#4a4050');
    rect(x - 16, y - 38, 32, 24, '#241c2c');
    rect(x + 16, y - 46, 4, 10, '#c8c8d4');
    rect(x - 24, y - 114, 48, 17, '#0e0a12');
    rect(x - 22, y - 112, 44, 13, Math.sin(g.time * 3) > 0 ? '#ff5c5c' : '#c02a32');
    text('EXIT', x, y - 108, 9, '#fff2f2', 'center');
    ctx.globalAlpha = 0.10 + Math.sin(g.time * 2) * 0.03;
    rect(x - 44, y - 8, 88, 12, '#ff5c5c');
    ctx.globalAlpha = 1;
    text('BACK TO THE PASSAGE', x, y - 126, 6, '#8a7a90', 'center');
  }

  function drawBg(g) {
    wall(g);
    truss(g);
    hangingSpeakers(g);
    stage(g);
    bar(g);
    door(g);
    // the crowd that stands behind the knight
    const ph = music.beat * Math.PI * 2;
    for (const c of st.crowd) {
      if (c.pit) continue;
      const x = S(c.x, g);
      if (x < -40 || x > W + 40) continue;
      punk(g, Math.round(x), GROUND, c.look, c.role, ph + c.ph);
    }
    // the floor: concrete, scuffed, a few cups on it
    rect(0, GROUND, W, H - GROUND, '#0e0a12');
    rect(0, GROUND, W, 2, '#2a2030');
    for (let i = 0; i < 14; i++) {
      const x = S(120 + i * 96, g);
      if (x < -10 || x > W + 10) continue;
      rect(x, GROUND + 10 + (i % 3) * 12, 14, 1, 'rgba(255,255,255,0.045)');
    }
    for (const c of [[352, '#c83a4a'], [906, '#3d8ad6'], [1180, '#c8a03a']]) {
      const x = S(c[0], g);
      if (x < -10 || x > W + 10) continue;
      rect(x, GROUND + 6, 4, 5, c[1]);
    }
    // a slow haze of smoke off the stage, never a band across the screen
    const beam = S(620, g);
    for (let i = 0; i < 3; i++) {
      const yy = 120 + i * 40 + Math.sin(g.time * 0.5 + i * 1.7) * 10;
      ctx.globalAlpha = 0.045;
      rect(beam - 190 - i * 20, yy, 380, 26, '#c8b4d0');
      ctx.globalAlpha = 1;
    }
  }

  function drawFront(g) {
    const cam = g.cam.x;
    const p = g.player;
    const kx = p ? p.x + p.w / 2 : -999;
    const ph = music.beat * Math.PI * 2;

    // light beams over the whole hall
    const lamps = [400, 500, 600, 700, 800, 870];
    const cols = ['rgba(255,61,106,', 'rgba(61,214,255,', 'rgba(255,210,61,',
      'rgba(162,61,255,', 'rgba(61,255,138,', 'rgba(255,61,106,'];
    for (let i = 0; i < lamps.length; i++) {
      const x = S(lamps[i], g) + 4;
      if (x < -160 || x > W + 160) continue;
      const pulse = 0.05 + 0.05 * Math.max(0, Math.sin(music.beat * Math.PI * 2 + i));
      const sway = Math.sin(g.time * 0.7 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x - 54 + sway, GROUND);
      ctx.lineTo(x + 54 + sway, GROUND);
      ctx.closePath();
      ctx.fillStyle = cols[i] + pulse.toFixed(3) + ')';
      ctx.fill();
    }

    // the pit, in front of everything, so the crowd surges around him
    for (const c of st.crowd) {
      if (!c.pit) continue;
      const x = S(c.x, g);
      if (x < -40 || x > W + 40) continue;
      if (Math.abs(c.x - kx) < 24) continue;      // never hide the knight
      punk(g, Math.round(x), GROUND, c.look, inPit ? 'pit' : c.role, ph + c.ph);
    }

    // a soft strobe on the last bar of the phrase
    const phrase = Math.floor(music.beat / 4) % 8;
    if (phrase === 7) {
      const b = music.beat % 1;
      if (b < 0.16) {
        ctx.globalAlpha = 0.09;
        rect(0, 0, W, H, '#ffffff');
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------------------------------------------------------------- knight
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (!st || !p || p !== g.player) { baseDrawPlayer(g, p); return; }
    if (head > 0.02) {
      const b = music.beat * Math.PI * 2;
      const cy = p.y + p.h * 0.34;
      ctx.save();
      ctx.translate(p.x + p.w / 2, cy);
      ctx.rotate(Math.sin(b) * 0.14 * head);
      ctx.translate(-(p.x + p.w / 2), -cy);
      baseDrawPlayer(g, p);
      ctx.restore();
      // the beat, made visible over his helmet
      const n = Math.sin(g.time * 4);
      ctx.globalAlpha = 0.75 * head;
      rect(p.x + p.w / 2 + 7, p.y - 12 - n * 2, 2, 5, '#ffd76a');
      rect(p.x + p.w / 2 + 9, p.y - 13 - n * 2, 2, 2, '#ffd76a');
      rect(p.x + p.w / 2 - 10, p.y - 8 + n * 2, 2, 4, '#ff9ab4');
      ctx.globalAlpha = 1;
    } else {
      baseDrawPlayer(g, p);
    }
    if (beer && beer.mug > 0) {
      const face = p.face > 0 ? 1 : -1;
      const hx = p.x + p.w / 2 + face * 5;
      const hy = p.y + 9;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(-0.18 * face);
      rect(-4, -2, 8, 7, '#e8c46a');
      rect(-4, -2, 8, 2, '#fff0c0');
      rect(4, 0, 3, 3, '#e8c46a');
      rect(-3, -3, 6, 2, '#fff6de');
      ctx.restore();
    }
  };

  // ---------------------------------------------------------------- debug
  window.__concert = {
    get chance() { return CHANCE; },
    get active() { return !!st; },
    get seen() { return seen; },
    get head() { return head; },
    get watching() { return headT; },
    get inPit() { return inPit; },
    get beer() { return beer ? { step: beer.step, mug: beer.mug } : null; },
    get crowd() { return st ? st.crowd.length : 0; },
    get pitX() { return st ? st.crowd.filter(c => c.pit).map(c => Math.round(c.x)) : []; },
    get volume() { return vol; },
    get volumeName() { return VOL_NAME[vol]; },
    get room() { return room ? { concert: !!room.concert, seed: room.seed } : null; },
    get music() { return { on: music.on, want: want, track: music.track, beat: music.beat, bar: music.bar, vol: vol }; },
    get tracks() { return TRACKS.map(t => t.name); },
    get spots() { return { bar: BART_X, mix: MIX_X, stage: STAGE_X0, stageEnd: STAGE_X1, pit: [PIT_X0, PIT_X1], exit: EXIT_X, ground: GROUND }; },
    force() { force = true; return true; },
    roll: roll,
    level: level,
    begin: begin,
    stop: stop,
    frame: frame,
    drawBg: drawBg,
    drawFront: drawFront,
    interact: interact,
    prompt: prompt,
    setVolume(i) { vol = clamp(i | 0, 0, 3); applyVol(); return vol; },
    _schedule: schedule
  };
})();
