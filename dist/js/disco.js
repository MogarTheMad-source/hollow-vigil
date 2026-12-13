/* Hollow Vigil: THE UNDEAD DISCO.

   One hidden room in two hundred is not a room at all: it is a stair down to a
   nightclub the dead have kept open for centuries. A lit dance floor, three
   mirror balls, a DJ booth, a bar and a crowd of skeletons who have nothing
   better to do and nobody left to fight.

   Nothing in here fights. The knight can dance, talk to the DJ and the Disco
   King, and leave with a small crown made of mirrors if he wants it.

   The music is written here, in this file: a bass line, drums, chord stabs and
   a lead, played by the browser's own audio, so nothing is loaded from outside
   and nothing is borrowed.

   The room is a secret room and it leaves through the secret room door: the
   level, the enemies, the camera and the exact spot come back untouched. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.005;            // one room in two hundred
  const WIDTH = 1560;
  const GROUND = 300;
  const FLOOR_X0 = 470;            // the light-up dance floor
  const FLOOR_X1 = 1160;
  const DJ_X = 1300;
  const KING_X = 815;
  const BPM = 118;
  const STEPS = 16 * 8;            // eight bars of sixteenths
  const SEC = 60 / BPM / 4;        // one sixteenth, in seconds

  // ---------------------------------------------------------------- the music
  // An original disco loop in A minor: Am7, Fmaj7, C, G. The bass walks under
  // it, the chords stab on the off beats, and a small lead answers in the last
  // two bars of every phrase.
  const PROG = [
    { root: 55.00, chord: [220.00, 261.63, 329.63, 415.30] },   // Am7
    { root: 43.65, chord: [174.61, 220.00, 261.63, 329.63] },   // Fmaj7
    { root: 65.41, chord: [196.00, 261.63, 329.63, 392.00] },   // C
    { root: 49.00, chord: [196.00, 246.94, 293.66, 392.00] }    // G
  ];
  const BASS_STEPS = [
    0, 2, 3, 6, 8, 10, 11, 14, 0, 2, 3, 6, 8, 10, 12, 14
  ];
  const LEAD = [
    [0, 659.26], [3, 587.33], [6, 523.25], [10, 587.33],
    [16, 659.26], [19, 783.99], [24, 659.26], [26, 587.33]
  ];

  const music = {
    ctx: null, master: null, noise: null, timer: null,
    on: false, vol: 0.5, muted: false, step: 0, next: 0, notes: 0,
    bpm: BPM, steps: STEPS
  };

  function ctxOf() {
    try {
      if (!music.ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        music.ctx = new C();
      }
      if (music.ctx.state === 'suspended' && music.ctx.resume) music.ctx.resume();
      return music.ctx;
    } catch (e) { return null; }
  }

  function gainOf() {
    const ac = ctxOf();
    if (!ac) return null;
    if (!music.master) {
      music.master = ac.createGain();
      music.master.gain.value = music.muted ? 0 : music.vol;
      music.master.connect(ac.destination);
    }
    return music.master;
  }

  function noiseBuf(ac) {
    if (music.noise) return music.noise;
    const n = ac.sampleRate * 0.5;
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    music.noise = buf;
    return buf;
  }

  function tone(freq, at, dur, type, amp) {
    const ac = ctxOf();
    const out = gainOf();
    if (!ac || !out) return false;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(amp, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
    music.notes++;
    return true;
  }

  function hit(kind, at, amp) {
    const ac = ctxOf();
    const out = gainOf();
    if (!ac || !out) return false;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf(ac);
    const g = ac.createGain();
    const f = ac.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 8200 : 1800;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(amp, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (kind === 'hat' ? 0.05 : 0.16));
    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(at);
    src.stop(at + 0.2);
    music.notes++;
    return true;
  }

  function kick(at) {
    const ac = ctxOf();
    const out = gainOf();
    if (!ac || !out) return false;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, at);
    o.frequency.exponentialRampToValueAtTime(44, at + 0.12);
    g.gain.setValueAtTime(0.55, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g);
    g.connect(out);
    o.start(at);
    o.stop(at + 0.32);
    music.notes++;
    return true;
  }

  function playStep(step, at) {
    const bar = Math.floor(step / 16) % 8;
    const s = step % 16;
    const chord = PROG[Math.floor(bar / 2) % 4];
    if (s % 4 === 0) kick(at);
    if (s === 4 || s === 12) hit('snare', at, 0.20);
    if (s % 4 === 2) hit('hat', at, 0.10);
    if (s % 8 === 7) hit('hat', at, 0.07);
    // the funk: a short, filtered bass note on the pattern
    for (let i = 0; i < BASS_STEPS.length; i++) {
      if (BASS_STEPS[i] !== s) continue;
      const up = (i % 4 === 1) ? 2 : 1;
      tone(chord.root * up, at, 0.10, 'sawtooth', 0.16);
      break;
    }
    // chord stabs on the off beats
    if (s === 6 || s === 14) {
      for (const f of chord.chord) tone(f * 2, at, 0.09, 'square', 0.032);
    }
    // a small lead in the second half of each phrase
    if (bar >= 4 || bar >= 12) {
      for (const n of LEAD) if (n[0] % 32 === step % 32) tone(n[1], at, 0.16, 'triangle', 0.05);
    }
  }

  function schedule() {
    const ac = ctxOf();
    if (!ac || !music.on) return;
    const until = ac.currentTime + 0.14;
    let guard = 0;
    while (music.next < until && guard++ < 64) {
      playStep(music.step, music.next);
      music.next += SEC;
      music.step = (music.step + 1) % STEPS;
    }
  }

  function musicStart() {
    const ac = ctxOf();
    if (!ac) return false;
    gainOf();
    music.on = true;
    music.step = 0;
    music.next = ac.currentTime + 0.08;
    if (!music.timer && typeof setInterval === 'function') {
      music.timer = setInterval(schedule, 25);
    }
    schedule();
    return true;
  }

  function musicStop() {
    music.on = false;
    if (music.timer && typeof clearInterval === 'function') {
      clearInterval(music.timer);
      music.timer = null;
    }
  }

  function setVolume(v) {
    music.vol = Math.max(0, Math.min(1, Number(v) || 0));
    if (music.master) music.master.gain.value = music.muted ? 0 : music.vol;
    return music.vol;
  }

  function setMuted(m) {
    music.muted = !!m;
    if (music.master) music.master.gain.value = music.muted ? 0 : music.vol;
    return music.muted;
  }

  // ---------------------------------------------------------------- the room
  let force = false;
  let seen = false;
  let room = null;
  let panel = null;
  let lock = 0;
  let choice = false;
  let clock = 0;
  let beatT = 0;
  let dancing = null;              // the style the knight is dancing now
  let danceStep = 0;               // which style comes next
  let idleT = 0;                   // time stood still on the floor
  let energy = 0;                  // how alive the crowd is
  let crowd = [];
  let bubbles = [];
  let confetti = [];
  let quipT = 9;
  let djTalks = 0;
  let kingTalks = 0;
  let giftGiven = false;
  let padWas = {};

  const DANCES = [
    { id: 'headbang', name: 'HEADBANGING' },
    { id: 'disco', name: 'DISCO' },
    { id: 'point', name: 'POINTING AT THE CEILING' },
    { id: 'side', name: 'SIDE TO SIDE' },
    { id: 'spin', name: 'SPINNING' },
    { id: 'wild', name: 'SOMETHING RIDICULOUS' },
    { id: 'victory', name: 'THE VICTORY DANCE' }
  ];

  const KNIGHT_LINES = [
    'WHAT THE HELL IS THIS PLACE?',
    'I DID NOT KNOW SKELETONS COULD DANCE.',
    "I'VE SEEN STRANGER THINGS.",
    "I HATE THAT I'M ENJOYING THIS.",
    'THIS MUSIC IS ACTUALLY PRETTY GOOD.',
    'I SHOULD PROBABLY GET BACK TO KILLING THINGS.'
  ];

  const SKEL_LINES = [
    'YOU KNOW HOW TO DANCE?',
    'THAT IS NOT WHAT I ASKED.',
    'NICE ARMOUR. VERY SHINY.',
    'THE BAR IS FREE. IT IS ALSO EMPTY.',
    'I HAVE BEEN HERE FOR FOUR HUNDRED YEARS.',
    'DO NOT OPEN THE DOOR. I AM KIDDING. THERE IS NO DOOR.',
    'THE KING DOES NOT LIKE THE SLOW SONGS.',
    'YOU ARE THE FIRST LIVING THING IN A WHILE.'
  ];

  const DJ_LINES = [
    'WELCOME TO THE AFTERLIFE!',
    "I'M NOT DEAD.",
    'NEITHER ARE WE!',
    'FAIR ENOUGH.'
  ];

  const KING_LINES = [
    'THE DISCO KING: "YOU DANCE LIKE A MAN WITH A SWORD."',
    'KNIGHT: "I HAVE A SWORD."',
    'THE DISCO KING: "EVERYONE HERE HAS A SWORD. LOOK AT YOU."',
    'THE DISCO KING: "TAKE THIS. YOU HAVE EARNED IT, SOMEHOW."'
  ];

  const CROWD = [
    { id: 'king', style: 'king', x: KING_X, name: 'THE DISCO KING', talk: false },
    { id: 'dj', style: 'dj', x: DJ_X, name: 'THE DJ', talk: true },
    { id: 'break', style: 'break', x: 640, name: 'THE BREAKDANCER' },
    { id: 'shy', style: 'shy', x: 1120, name: 'THE SHY ONE' },
    { id: 'party', style: 'party', x: 520, name: 'THE PARTY ONE' },
    { id: 'shuffle', style: 'shuffle', x: 930, name: 'A SHUFFLER' },
    { id: 'shuffle', style: 'shuffle', x: 1010, name: 'A SHUFFLER' },
    { id: 'sway', style: 'sway', x: 760, name: 'A SWAYER' },
    { id: 'sway', style: 'sway', x: 870, name: 'A SWAYER' },
    { id: 'clap', style: 'clap', x: 600, name: 'A CLAPPER' },
    { id: 'clap', style: 'clap', x: 1090, name: 'A CLAPPER' },
    { id: 'shuffle', style: 'shuffle', x: 700, name: 'A SHUFFLER' }
  ];

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }

  // the words of a page, broken to the panel width
  function wrap(str, max, size) {
    const words = String(str || '').split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (textWidth(t, size) > max && line) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
    return out;
  }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#ff6ad5' };
  }

  function roll() {
    if (force) { force = false; return true; }
    return R() < ngChance(CHANCE);
  }

  function inRoom() {
    const s = window.__secret;
    return !!(s && s.active && room && room.disco);
  }

  function crownOwned() {
    const h = window.__helmets;
    return !!(h && h.owned && h.owned.indexOf('disco') >= 0);
  }

  // ---------------------------------------------------------------- the place
  function level(g) {
    const floor = { x: 0, y: GROUND, w: WIDTH, h: 76, g: true };
    const plats = [
      { x: -80, y: -400, w: 80, h: H + 800, wall: true },
      floor,
      { x: WIDTH + 40, y: -400, w: 80, h: H + 800, wall: true }
    ];
    return {
      index: g.levelIndex,
      def: {
        name: 'The Undead Disco',
        sky: ['#14061f', '#24092e'],
        far: '#200a2c', mid: '#2c0d3a',
        stone: '#3a1246', stoneDark: '#230a2c', top: '#7a3a8a',
        accent: '#ff6ad5'
      },
      width: WIDTH, arenaStart: WIDTH + 9999, arenaW: 0, groundY: GROUND,
      plats, grounds: [floor], deco: [],
      spawn: { x: 150, y: GROUND - 40 },
      ember: { x: -200, y: GROUND, used: true },
      chests: [],
      gate: { x: -4000, y: GROUND - 78 },
      gateOpen: false,
      boss: null,
      secretExit: { x: 54, y: GROUND - 78 }
    };
  }

  function begin(g, r) {
    room = r || null;
    if (room) room.disco = true;
    seen = true;
    if (g && g.run) g.run.discoSeen = true;
    panel = null;
    choice = false;
    clock = 0;
    beatT = 0;
    lock = 0;
    dancing = null;
    danceStep = 0;
    idleT = 0;
    energy = 0;
    bubbles = [];
    confetti = [];
    quipT = 8;
    djTalks = 0;
    kingTalks = 0;
    giftGiven = !!(room && room.gift) || crownOwned();
    crowd = [];
    for (const c of CROWD) {
      crowd.push({
        id: c.id, style: c.style, x: c.x, name: c.name,
        phase: R() * 6.28, t: 0, copy: 0, cheer: 0, face: R() < 0.5 ? -1 : 1,
        talk: !!c.talk, dl: 0
      });
    }
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#3a1246';
      def.stoneDark = '#230a2c';
      def.top = '#7a3a8a';
    }
    try { window.__journal && window.__journal.record && window.__journal.record('disco', true); } catch (e) { /* no journal */ }
    musicStart();
    say('level');
    return true;
  }

  function stop() {
    musicStop();
    room = null;
    panel = null;
    choice = false;
    dancing = null;
    crowd = [];
    bubbles = [];
    confetti = [];
    lock = 0;
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    // Open through a door made for this room. __secret.enter() with no door
    // opens the first door on the level, and that door can already hold a
    // made room: the menu then re-opened a normal room instead of the disco.
    if (typeof s.enterKind === 'function') return !!s.enterKind('disco');
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ---------------------------------------------------------------- talk
  function bubble(who, text, t) {
    for (const b of bubbles) if (b.who === who) { b.text = text; b.t = t || 3.4; return; }
    bubbles.push({ who: who, text: text, t: t || 3.4 });
  }

  function onFloor(p) {
    const cx = p.x + p.w / 2;
    return cx > FLOOR_X0 && cx < FLOOR_X1;
  }

  function nearest(p) {
    const cx = p.x + p.w / 2;
    let best = null;
    let bd = 42;
    for (const c of crowd) {
      const d = Math.abs(c.x - cx);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // ---------------------------------------------------------------- the panel
  function openPanel(g, title, pages, question) {
    panel = { title: title, pages: pages.slice(), page: 0 };
    choice = !!question;
    lock = 0.24;
    if (g) g.mode = 'disco';
    say('pickup');
    return true;
  }

  function closePanel(g) {
    panel = null;
    choice = false;
    if (g && g.mode === 'disco') g.mode = 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
    say('miss');
    return true;
  }

  function pageNext(g) {
    if (!panel) return false;
    if (panel.page < panel.pages.length - 1) {
      panel.page++;
      lock = 0.18;
      say('swing');
      return true;
    }
    if (choice) return accept(g);
    return closePanel(g);
  }

  function accept(g) {
    if (!room || !room.disco) return false;
    const g2 = g || GAME;
    room.gift = true;
    giftGiven = true;
    const fresh = (window.__helmets && window.__helmets.unlock) ? window.__helmets.unlock('disco') : false;
    closePanel(g2);
    if (fresh) {
      banner('THE DISCO CROWN', 'A SMALL CROWN OF MIRRORS  ·  WEAR IT FROM THE KNIGHT PAGE', '#ffd76a');
      say('bossdie');
    } else {
      banner('THE DISCO CROWN', 'YOU ALREADY HAVE ONE. THE KING DOES NOT MIND.', '#ffd76a');
      say('pickup');
    }
    try {
      spark(g2, g2.player.x + 8, g2.player.y + 8, 24, '#ffd76a', 150, 0.9);
      spark(g2, g2.player.x + 8, g2.player.y + 8, 14, '#ff6ad5', 110, 0.7);
    } catch (e) { /* no world */ }
    return true;
  }

  function decline(g) {
    closePanel(g);
    banner('THE DISCO KING', 'HE KEEPS THE CROWN. HE HAD A GOOD TIME ANYWAY.', '#ff6ad5');
    say('miss');
    return true;
  }

  function talkKing(g) {
    if (giftGiven || crownOwned()) {
      openPanel(g, 'THE DISCO KING', [
        'THE DISCO KING: "THE CROWN IS YOURS. WEAR IT BETTER THAN I DID."',
        'KNIGHT: "I WILL TRY."',
        'THE DISCO KING: "YOU WILL NOT. NOBODY DOES."'
      ], false);
      return true;
    }
    openPanel(g, 'THE DISCO KING', KING_LINES, true);
    return true;
  }

  function talkDj(g) {
    djTalks++;
    if (djTalks === 1) {
      openPanel(g, 'THE DJ BOOTH', [
        'THE DJ: "WELCOME TO THE AFTERLIFE!"',
        'KNIGHT: "I\'M NOT DEAD."',
        'THE DJ: "NEITHER ARE WE!"',
        'KNIGHT: "FAIR ENOUGH."'
      ], false);
      return true;
    }
    openPanel(g, 'THE DJ BOOTH', [
      'THE DJ: "REQUESTS? WE ONLY PLAY ONE SONG."',
      'KNIGHT: "AND IT IS ON A LOOP."',
      'THE DJ: "IT IS A VERY GOOD SONG."'
    ], false);
    return true;
  }

  function talkSkel(g, c) {
    const line = SKEL_LINES[Math.floor(R() * SKEL_LINES.length)];
    bubble(c.id, line, 3.6);
    if (c.style === 'shy' && c.copy <= 0) c.cheer = 1.2;
    say('swing');
    return true;
  }

  function inspect(g, id) {
    if (!room || !room.disco) return false;
    if (id === 'dance') return toggleDance(g);
    const c = crowd.find(k => k.id === id);
    if (!c) return false;
    if (c.style === 'king') return talkKing(g);
    if (c.style === 'dj') return talkDj(g);
    return talkSkel(g, c);
  }

  function interact(g) {
    if (!room || !room.disco || panel) return false;
    const p = g.player;
    const c = nearest(p);
    // the king and the DJ are always worth a word, even from the floor
    if (c && (c.style === 'king' || c.style === 'dj')) return inspect(g, c.id);
    if (onFloor(p)) return toggleDance(g);
    if (!c) return false;
    return inspect(g, c.id);
  }

  function toggleDance(g) {
    if (dancing) return stopDance(g);
    return startDance(g);
  }

  function startDance(g) {
    const st = DANCES[danceStep % DANCES.length];
    danceStep++;
    dancing = st.id;
    idleT = 0;
    energy = Math.min(1, energy + 0.25);
    bubble('knight', 'NOW: ' + st.name, 2.6);
    try {
      spark(GAME.player.x + 8, GAME.player.y + 20, 10, '#ffd76a', 90, 0.6);
    } catch (e) { /* no world */ }
    say('pickup');
    if (g) { try { endFrameInput(); } catch (e) { /* no input */ } }
    return true;
  }

  function stopDance(g) {
    dancing = null;
    idleT = 0;
    say('miss');
    if (g) { try { endFrameInput(); } catch (e) { /* no input */ } }
    return true;
  }

  // ---------------------------------------------------------------- prompt
  function prompt(g) {
    if (!room || !room.disco || !g.player) return '';
    const p = g.player;
    const cx = p.x + p.w / 2;
    if (cx < 120) return 'E  ·  LEAVE';
    const c = nearest(p);
    if (c && c.style === 'king') return 'E  ·  TALK TO THE DISCO KING';
    if (c && c.style === 'dj') return 'E  ·  TALK TO THE DJ';
    if (onFloor(p)) {
      if (dancing) return 'E  ·  STOP DANCING  ·  ' + (DANCES.find(d => d.id === dancing) || DANCES[0]).name;
      return 'E  ·  DANCE';
    }
    if (c) return 'E  ·  TALK TO THE SKELETON';
    return 'THE DEAD ARE HAVING A GOOD TIME  ·  - / +  VOLUME  ·  M  MUTE';
  }

  // ---------------------------------------------------------------- the art
  const ACCENTS = ['#ff6ad5', '#6ae8ff', '#ffe66a', '#8aff8a', '#b98aff'];

  function discoBall(cx, cy, r, g) {
    const t = g.time;
    // the beam fan under the ball, one fan per mirror
    const fan = 7;
    for (let i = 0; i < fan; i++) {
      const a = (i / fan) * Math.PI * 2 + t * 0.6;
      const spread = 0.10;
      ctx.globalAlpha = 0.10 + 0.05 * Math.sin(t * 1.6 + i);
      ctx.fillStyle = ACCENTS[i % ACCENTS.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - spread) * 260, cy + Math.sin(a - spread) * 200 + 40);
      ctx.lineTo(cx + Math.cos(a + spread) * 260, cy + Math.sin(a + spread) * 200 + 40);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // the ball itself: a small mirror grid
    ctx.fillStyle = '#2a2a34';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    for (let y = -r; y <= r; y += 3) {
      for (let x = -r; x <= r; x += 3) {
        if (x * x + y * y > r * r) continue;
        const on = Math.sin((x * 13 + y * 7 + t * 220) * 0.05) > 0.2;
        ctx.fillStyle = on ? ACCENTS[(Math.abs(x + y) | 0) % ACCENTS.length] : '#3a3a48';
        ctx.globalAlpha = on ? 0.95 : 0.7;
        ctx.fillRect(cx + x, cy + y, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
    rect(cx - 1, 0, 2, cy - r, '#2a2a34');
  }

  function woodFloor(g) {
    for (let x = 0; x < WIDTH; x += 40) {
      rect(x, GROUND - 8, 38, 8, (x / 40) % 2 ? '#2a0f33' : '#320f3c');
    }
    rect(0, GROUND - 9, WIDTH, 1, '#ff6ad5');
  }

  function tiles(g) {
    const px = 42;
    const cols = Math.ceil((FLOOR_X1 - FLOOR_X0) / px);
    const pulse = beatPulse();
    // the floor glows up off the ground, so the light reads from far away
    ctx.globalAlpha = 0.10 + pulse * 0.12;
    rect(FLOOR_X0, 244, FLOOR_X1 - FLOOR_X0, GROUND - 244, '#ff6ad5');
    ctx.globalAlpha = 1;
    for (let i = 0; i < cols; i++) {
      const x = FLOOR_X0 + i * px;
      for (let r = 0; r < 3; r++) {
        const y = GROUND - 33 + r * 11;
        const on = Math.sin((i * 1.7 + r * 2.3) - clock * 3.2) + pulse * 0.9;
        const hot = on > 0.8;
        const c = ACCENTS[(i + Math.floor(clock * 2)) % ACCENTS.length];
        ctx.globalAlpha = hot ? 0.7 + pulse * 0.25 : 0.26;
        rect(x + 1, y, px - 2, 9, c);
        ctx.globalAlpha = 1;
        rect(x, y, px, 1, 'rgba(255,255,255,0.16)');
      }
    }
    // the bright rim of the floor
    ctx.globalAlpha = 0.7 + pulse * 0.3;
    rect(FLOOR_X0, GROUND - 34, FLOOR_X1 - FLOOR_X0, 1, '#ffe6ff');
    ctx.globalAlpha = 1;
    rect(FLOOR_X0 - 3, GROUND - 34, 3, 34, '#7a3a8a');
    rect(FLOOR_X1, GROUND - 34, 3, 34, '#7a3a8a');
  }

  function bar(g) {
    const x = 96;
    rect(x, GROUND - 46, 200, 46, '#3a1546');
    rect(x, GROUND - 48, 200, 4, '#8a4a9a');
    rect(x, GROUND - 40, 200, 2, '#ff6ad5');
    for (let i = 0; i < 7; i++) {
      rect(x + 14 + i * 26, GROUND - 62, 8, 16, i % 2 ? '#6ae8ff' : '#ffe66a');
      rect(x + 16 + i * 26, GROUND - 66, 4, 4, i % 2 ? '#d8faff' : '#fff6c0');
    }
    // a neon sign over the bar
    ctx.globalAlpha = 0.75 + Math.sin(clock * 4) * 0.2;
    text('BAR', x + 100, GROUND - 84, 12, '#ff6ad5', 'center');
    ctx.globalAlpha = 1;
  }

  function booth(g) {
    const x = DJ_X - 46;
    rect(x, GROUND - 58, 92, 58, '#2a0f33');
    rect(x, GROUND - 60, 92, 4, '#6ae8ff');
    rect(x + 8, GROUND - 40, 30, 18, '#150a1c');
    rect(x + 10, GROUND - 38, 26, 12, '#6ae8ff');
    rect(x + 14, GROUND - 35, 2, 6, '#150a1c');
    for (let i = 0; i < 3; i++) {
      rect(x + 50 + i * 12, GROUND - 38, 8, 8, ACCENTS[i % ACCENTS.length]);
    }
    // speakers either side
    for (const sx of [x - 34, x + 98]) {
      rect(sx, GROUND - 46, 32, 46, '#1c0a24');
      rect(sx + 2, GROUND - 44, 28, 4, '#3a1a48');
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.max(0, Math.sin(clock * 6 - i));
        rect(sx + 5, GROUND - 34 + i * 11, 22, 7, '#4a2a58');
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 0.8 + Math.sin(clock * 5) * 0.2;
    text('LIVE', DJ_X, GROUND - 74, 7, '#6ae8ff', 'center');
    ctx.globalAlpha = 1;
  }

  function tables(g) {
    for (const tx of [400, 1230]) {
      rect(tx - 22, GROUND - 26, 44, 4, '#5a2a68');
      rect(tx - 2, GROUND - 24, 4, 24, '#3a1546');
      rect(tx - 14, GROUND - 30, 6, 5, '#6ae8ff');
      rect(tx + 8, GROUND - 30, 6, 5, '#ffe66a');
      // stools
      for (const sx of [tx - 34, tx + 34]) {
        rect(sx - 8, GROUND - 14, 16, 3, '#4a1a58');
        rect(sx - 2, GROUND - 12, 4, 12, '#3a1546');
      }
    }
  }

  function spotlights(g) {
    const t = g.time;
    for (let i = 0; i < 5; i++) {
      const sx = 380 + i * 240;
      const a = Math.sin(t * 0.9 + i * 2) * 0.55;
      ctx.globalAlpha = 0.09 + 0.06 * Math.sin(t * 3 + i);
      ctx.fillStyle = ACCENTS[(i + 1) % ACCENTS.length];
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + Math.sin(a) * 300 - 60, H);
      ctx.lineTo(sx + Math.sin(a) * 300 + 60, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // lasers, across the whole room
    ctx.globalAlpha = 0.30;
    for (let i = 0; i < 4; i++) {
      const y = 40 + i * 18;
      rect(0, y + Math.sin(t * 2 + i) * 6, WIDTH, 1, ACCENTS[i % ACCENTS.length]);
    }
    ctx.globalAlpha = 1;
  }

  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#12041c');
    grd.addColorStop(0.55, '#200a2c');
    grd.addColorStop(1, '#0a0310');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    // everything below this line is part of the room and scrolls with it
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);
    // the brickwork of a cellar that got ambitious
    for (let y = 30; y < 250; y += 24) {
      for (let x = -30; x < WIDTH + 40; x += 56) {
        const off = ((y / 24) | 0) % 2 ? 28 : 0;
        rect(x + off, y, 52, 20, '#2a0e36');
        rect(x + off, y, 52, 1, '#3b1448');
      }
    }
    spotlights(g);
    for (const bx of [560, 815, 1070]) discoBall(bx, 36, 14, g);
    // a string of lights along the ceiling, so the room is never really dark
    for (let x = 20; x < WIDTH; x += 46) {
      const on = 0.5 + 0.5 * Math.sin(clock * 3 + x * 0.05);
      ctx.globalAlpha = 0.25 + on * 0.5;
      rect(x, 16, 4, 4, ACCENTS[(x / 46 | 0) % ACCENTS.length]);
      ctx.globalAlpha = 1;
    }
    rect(0, 14, WIDTH, 1, 'rgba(255,255,255,0.12)');
    // the name of the place, in neon, over the floor
    ctx.globalAlpha = 0.55 + Math.sin(clock * 2) * 0.15;
    text('THE UNDEAD DISCO', (FLOOR_X0 + FLOOR_X1) / 2, 214, 14, '#ff6ad5', 'center');
    ctx.globalAlpha = 1;
    bar(g);
    booth(g);
    tables(g);
    woodFloor(g);
    tiles(g);
    // a neon strip along the back wall
    ctx.globalAlpha = 0.55;
    rect(0, 258, WIDTH, 2, '#ff6ad5');
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function bone(x, y, w, h) { rect(x, y, w, h, '#e8e2cf'); }

  function skeleton(g, c) {
    const x = Math.round(c.x);
    const y = GROUND;
    const t = clock + c.phase;
    const bp = beatPulse();
    let bob = 0, lean = 0, armUp = 0, armSide = 0, spin = 1, crouch = 0;
    const style = c.copy > 0 ? knightStyle() : c.style;
    switch (style) {
      case 'king':
        bob = Math.sin(t * 6) * 4;
        armUp = 1;
        lean = Math.sin(t * 3) * 0.3;
        break;
      case 'dj':
        bob = Math.sin(t * 5) * 2;
        armUp = Math.sin(t * 2.2) > 0.6 ? 1 : 0.3;
        break;
      case 'break':
        if (Math.sin(t * 0.8) > 0.55) { crouch = 14; spin = Math.cos(t * 9); }
        else { bob = Math.abs(Math.sin(t * 7)) * 10; spin = Math.cos(t * 4) >= 0 ? 1 : -1; }
        armUp = 0.8;
        break;
      case 'shy':
        bob = Math.sin(t * 2.4) * 1.6;
        lean = -0.4;
        armSide = c.cheer > 0 ? 1 : 0;
        break;
      case 'party':
        bob = Math.abs(Math.sin(t * 9)) * 12;
        armUp = 1;
        break;
      case 'clap':
        bob = Math.sin(t * 4) * 3;
        armSide = (Math.sin(t * 10) > 0 ? 1 : -1) * 0.6;
        break;
      case 'sway':
        bob = Math.sin(t * 3) * 2;
        lean = Math.sin(t * 1.5) * 0.5;
        break;
      case 'headbang':
        bob = Math.abs(Math.sin(t * 12)) * 5;
        lean = Math.sin(t * 12) * 0.5;
        break;
      case 'point':
        bob = Math.sin(t * 6) * 3;
        armUp = 1.4;
        break;
      case 'spin':
        spin = Math.cos(t * 8) >= 0 ? 1 : -1;
        bob = Math.sin(t * 8) * 3;
        break;
      default:
        bob = Math.sin(t * 5) * 4;
        armUp = 0.6;
        break;
    }
    const by = y - 34 - bob + crouch;
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(spin, 1);
    ctx.translate(-x, 0);
    // legs
    const kick = Math.abs(Math.sin(t * 5)) * 5;
    bone(x - 5, by + 20 - crouch * 0.4, 3, 12 - kick);
    bone(x + 2, by + 20 - crouch * 0.4, 3, 12 - kick * 0.4);
    // ribcage and spine
    bone(x - 7, by + 8, 14, 2);
    bone(x - 6, by + 12, 12, 2);
    bone(x - 5, by + 16, 10, 2);
    rect(x - 1, by + 6, 2, 14, '#cfc8b4');
    // skull
    bone(x - 6, by - 2, 12, 9);
    rect(x - 4, by + 1, 3, 3, '#1a0a22');
    rect(x + 2, by + 1, 3, 3, '#1a0a22');
    rect(x - 4, by + 1, 3, 1, ACCENTS[1]);
    rect(x + 2, by + 1, 3, 1, ACCENTS[1]);
    rect(x - 2, by + 6, 5, 1, '#8a8374');
    // arms
    const up = armUp * 10;
    const side = armSide * 8;
    bone(x - 10, by + 6 - up, 3, 10 + up * 0.2);
    bone(x + 7 + side, by + 6 - up, 3, 10 + up * 0.2);
    // a small accessory so the crowd is not one crowd
    if (c.style === 'king') {
      rect(x - 7, by - 6, 14, 3, '#ffd76a');
      rect(x - 5, by - 9, 3, 3, '#ffe66a');
      rect(x + 2, by - 9, 3, 3, '#ffe66a');
    } else if (c.style === 'dj') {
      rect(x - 8, by - 4, 16, 3, '#1c0a24');
      rect(x - 6, by - 4, 5, 2, '#6ae8ff');
    } else if (c.style === 'party') {
      rect(x - 8, by - 4, 16, 2, ACCENTS[0]);
    } else if (c.style === 'shy') {
      rect(x + 6, by - 2, 3, 3, '#b98aff');
    } else if (c.copy > 0) {
      ctx.globalAlpha = 0.5;
      rect(x - 7, by - 5, 14, 2, '#ffffff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // a mark of the beat under the crowd
    ctx.globalAlpha = 0.10 + bp * 0.14;
    rect(x - 9, GROUND - 2, 18, 2, ACCENTS[(x | 0) % ACCENTS.length]);
    ctx.globalAlpha = 1;
  }

  function knightStyle() {
    return dancing || 'disco';
  }

  function beatPulse() {
    const ac = music.ctx;
    if (music.on && ac && typeof ac.currentTime === 'number') {
      const t = ac.currentTime;
      return Math.max(0, 1 - (t % (SEC * 4)) / (SEC * 4));
    }
    return Math.max(0, 1 - (clock % 0.5) / 0.5);
  }

  // the knight's own moves, drawn over the sprite
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    if (!p || p.dead || !dancing || g.mode !== 'play') {
      baseDrawPlayer(g, p);
      return;
    }
    const t = clock + (p.anim || 0) * 3;
    const bp = beatPulse();
    let lift = 0, tilt = 0, scaleX = 1, scaleY = 1;
    switch (dancing) {
      case 'headbang':
        lift = Math.abs(Math.sin(t * 12)) * 3;
        tilt = Math.sin(t * 12) * 0.5;
        break;
      case 'disco':
        lift = Math.abs(Math.sin(t * 6)) * 5;
        tilt = Math.sin(t * 3) * 0.25;
        break;
      case 'point':
        lift = Math.abs(Math.sin(t * 6)) * 2;
        tilt = -0.2;
        break;
      case 'side':
        lift = Math.abs(Math.sin(t * 5)) * 2;
        tilt = Math.sin(t * 3) * 0.6;
        break;
      case 'spin':
        scaleX = Math.cos(t * 7) >= 0 ? 1 : -1;
        lift = Math.sin(t * 7) * 2;
        break;
      case 'wild':
        lift = Math.abs(Math.sin(t * 9)) * 8;
        tilt = Math.sin(t * 7) * 0.7;
        scaleY = 1 + Math.sin(t * 9) * 0.08;
        break;
      default:
        lift = Math.abs(Math.sin(t * 4)) * 6;
        tilt = Math.sin(t * 2) * 0.15;
        break;
    }
    ctx.save();
    ctx.translate(Math.round(p.x + p.w / 2), Math.round(p.y + p.h));
    ctx.rotate(tilt * 0.12);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-(Math.round(p.x + p.w / 2)), -(Math.round(p.y + p.h) + lift));
    baseDrawPlayer(g, p);
    ctx.restore();
    // arms and effects, kept simple and readable
    const ax = Math.round(p.x + p.w / 2);
    const ay = Math.round(p.y + p.h) - lift;
    const f = p.face || 1;
    const armCol = '#cfd6e6';
    if (dancing === 'point') {
      rect(ax - 1, ay - 40 - bp * 4, 2, 16, armCol);
      rect(ax - 3, ay - 46 - bp * 4, 6, 3, '#ffd76a');
    } else if (dancing === 'headbang') {
      rect(ax - 6, ay - 26, 12, 2, armCol);
      rect(ax - 8, ay - 30, 2, 6, armCol);
      rect(ax + 6, ay - 30, 2, 6, armCol);
    } else {
      rect(ax - 8, ay - 38 - bp * 3, 2, 12, armCol);
      rect(ax + 6, ay - 38 - bp * 3, 2, 12, armCol);
      rect(ax - 10, ay - 40 - bp * 3, 6, 2, armCol);
      rect(ax + 6, ay - 40 - bp * 3, 6, 2, armCol);
    }
    if (Math.sin(t * 6) > 0.85) {
      ctx.globalAlpha = 0.9;
      rect(ax + f * 10, ay - 44, 3, 3, ACCENTS[(Math.floor(t) + 1) % ACCENTS.length]);
      ctx.globalAlpha = 1;
    }
  };

  // ---------------------------------------------------------------- front art
  function drawFront(g) {
    // confetti and notes over everything
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, c.t / c.max));
      rect(c.x, c.y, c.s, c.s, c.c);
      ctx.globalAlpha = 1;
    }
    // a slight vignette, so the neon reads
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#05020a';
    ctx.fillRect(0, 0, W, 40);
    ctx.globalAlpha = 1;
    // speech bubbles
    for (const b of bubbles) {
      let x = 0;
      let y = 0;
      if (b.who === 'knight') {
        x = Math.round(GAME.player.x + GAME.player.w / 2);
        y = Math.round(GAME.player.y) - 16;
      } else {
        const c = crowd.find(k => k.id === b.who);
        if (!c) continue;
        x = c.x;
        y = GROUND - 48;
      }
      const w = textWidth(b.text, 6) + 10;
      const bx = Math.max(4, Math.min(W - w - 4, x - w / 2));
      ctx.globalAlpha = Math.min(1, b.t * 2);
      rect(bx, y - 12, w, 13, 'rgba(8,4,14,0.85)');
      rect(bx, y - 12, 2, 13, '#ff6ad5');
      text(b.text, bx + 5, y - 9, 6, '#ffe6ff');
      ctx.globalAlpha = 1;
    }
  }

  // skeletons are actors, not enemies: they are drawn after the world
  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!inRoom() || !g || !g.player) return;
    if (g.mode !== 'play' && g.mode !== 'disco') return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    for (const c of crowd) skeleton(g, c);
    ctx.restore();
  };

  // ---------------------------------------------------------------- the frame
  function addConfetti(n, x, y) {
    for (let i = 0; i < n; i++) {
      confetti.push({
        x: x || (FLOOR_X0 + R() * (FLOOR_X1 - FLOOR_X0)),
        y: y || GROUND - 30 - R() * 60,
        vx: (R() - 0.5) * 40,
        vy: -20 - R() * 50,
        s: R() < 0.5 ? 2 : 3,
        c: ACCENTS[Math.floor(R() * ACCENTS.length)],
        t: 0.9 + R() * 0.8,
        max: 1.7
      });
    }
  }

  function frame(g, dt) {
    if (!inRoom()) return;
    clock += dt;
    const p = g.player;
    if (!p) return;
    if (lock > 0) lock = Math.max(0, lock - dt);
    // crowd motion and mood
    const want = dancing ? 1 : 0;
    energy += (want - energy) * Math.min(1, dt * 1.6);
    for (const c of crowd) {
      c.t += dt;
      if (c.copy > 0) c.copy -= dt;
      if (c.cheer > 0) c.cheer -= dt;
      const near = Math.abs(c.x - (p.x + p.w / 2)) < 170;
      if (dancing && near && c.copy <= 0 && R() < dt * 0.8) c.copy = 2.4 + R() * 1.6;
      if (dancing && c.cheer <= 0 && near && R() < dt * 0.5) c.cheer = 1.4;
    }
    // the knight stops dancing when he walks away or moves
    if (dancing) {
      if (!onFloor(p) || p.state === 'move' || p.state === 'attack' || p.state === 'roll' || Math.abs(p.vx) > 12) {
        dancing = null;
        idleT = 0;
      }
    }
    if (!dancing) {
      const still = p.state === 'idle' && Math.abs(p.vx) < 4 && p.onGround && onFloor(p);
      idleT = still ? idleT + dt : 0;
      if (idleT > 4) {
        startDance(g);
        bubble('knight', 'FINE. ONE DANCE.', 2.6);
      }
    }
    // a line now and then, from the knight or a skeleton
    quipT -= dt;
    if (quipT <= 0) {
      quipT = 9 + R() * 8;
      if (R() < 0.55) bubble('knight', KNIGHT_LINES[Math.floor(R() * KNIGHT_LINES.length)], 3.6);
      else {
        const c = crowd[Math.floor(R() * crowd.length)];
        if (c) bubble(c.id, SKEL_LINES[Math.floor(R() * SKEL_LINES.length)], 3.4);
      }
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      bubbles[i].t -= dt;
      if (bubbles[i].t <= 0) bubbles.splice(i, 1);
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.t -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 40 * dt;
      if (c.t <= 0) confetti.splice(i, 1);
    }
    if (dancing && R() < dt * 6) addConfetti(2, p.x + p.w / 2, p.y + 6);
    // keep the music alive if the browser stopped the sound
    if (!music.on) musicStart();
  }

  function readPanel(g) {
    const pad = window.__pad && window.__pad.state;
    if (pad) {
      const edge = k => { const v = !!pad[k]; const out = v && !padWas[k]; padWas[k] = v; return out; };
      if (edge('jump')) just.Enter = true;
      if (edge('roll')) just.Escape = true;
    }
    if (lock > 0) return;
    if (just.Escape || just.KeyQ) {
      if (choice) decline(g);
      else closePanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (just.Enter || just.Space || just.KeyE) {
      pageNext(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
    }
  }

  // volume keys, only inside the room, so nothing else can clash
  try {
    if (typeof window.addEventListener === 'function' && !window.__discoKeys) {
      window.__discoKeys = true;
      window.addEventListener('keydown', (e) => {
        if (!inRoom()) return;
        if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          setVolume(Math.round((music.vol - 0.1) * 10) / 10);
          bubble('knight', 'VOLUME ' + Math.round(music.vol * 100) + '%', 1.4);
        } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          setVolume(Math.round((music.vol + 0.1) * 10) / 10);
          bubble('knight', 'VOLUME ' + Math.round(music.vol * 100) + '%', 1.4);
        } else if (e.code === 'KeyM') {
          setMuted(!music.muted);
          bubble('knight', music.muted ? 'MUSIC OFF' : 'MUSIC ON', 1.4);
        }
      });
    }
  } catch (e) { /* no window */ }

  function drawPanel() {
    if (!panel) return;
    const PW = 520, PH = 172, PX = Math.round((W - PW) / 2), PY = 86;
    rect(0, 0, W, H, 'rgba(10,2,16,0.66)');
    rect(PX, PY, PW, PH, 'rgba(22,4,30,0.97)');
    rect(PX, PY, PW, 1, '#ff6ad5');
    rect(PX, PY + PH - 1, PW, 1, '#ff6ad5');
    rect(PX, PY, 1, PH, '#ff6ad5');
    rect(PX + PW - 1, PY, 1, PH, '#6ae8ff');
    text(panel.title, PX + 16, PY + 13, 9, '#ff6ad5');
    text('THE UNDEAD DISCO', PX + PW - 16, PY + 15, 5, '#7a3a8a', 'right');
    const page = panel.pages[panel.page] || '';
    const lines = wrap(page, PW - 40, 8);
    for (let i = 0; i < lines.length && i < 6; i++) {
      text(lines[i], PX + 18, PY + 42 + i * 17, 8, '#ffe6ff');
    }
    if (choice && panel.page === panel.pages.length - 1) {
      text('E / A  TAKE THE CROWN', PX + 18, PY + PH - 26, 7, '#ffd76a');
      text('ESC / B  LEAVE IT', PX + PW - 18, PY + PH - 26, 7, '#c08ad0', 'right');
    } else {
      text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#7a3a8a', 'right');
      text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#a07ab0');
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'disco' && panel) {
      clock += dt;
      if (lock > 0) lock = Math.max(0, lock - dt);
      readPanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (g && panel) { panel = null; choice = false; if (g.mode === 'disco') g.mode = 'play'; }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (g.mode === 'play') frame(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (panel && g.mode === 'disco') drawPanel();
  };

  // ---------------------------------------------------------------- the hook
  window.__disco = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return inRoom(); },
    get room() { return room ? { disco: true, gift: !!room.gift, seen: true } : null; },
    get crowd() {
      return crowd.map(c => ({
        id: c.id, style: c.style, x: c.x, name: c.name, copy: c.copy > 0,
        bob: Math.round(Math.sin(clock + c.phase) * 100) / 100
      }));
    },
    get dancers() { return crowd.length; },
    get panel() { return panel ? { title: panel.title, page: panel.page, pages: panel.pages.slice(), choice: choice } : null; },
    get dancing() { return dancing; },
    get dances() { return DANCES.map(d => d.id); },
    get energy() { return energy; },
    get crown() { return crownOwned(); },
    get gifts() { return giftGiven; },
    get quips() { return KNIGHT_LINES.slice(); },
    get lines() { return SKEL_LINES.slice(); },
    get bubbles() { return bubbles.map(b => ({ who: b.who, text: b.text })); },
    get confetti() { return confetti.length; },
    get music() {
      return { on: music.on, vol: music.vol, muted: music.muted, bpm: BPM, notes: music.notes, step: music.step };
    },
    get promptText() { return prompt(GAME); },
    roll: () => roll(),
    level: (g) => level(g || GAME),
    begin: (g, r) => begin(g || GAME, r || { disco: true }),
    stop: () => stop(),
    start: () => start(),
    force: () => { force = true; return true; },
    prompt: () => prompt(GAME),
    interact: () => interact(GAME),
    inspect: (id) => inspect(GAME, id),
    next: () => pageNext(GAME),
    closePanel: () => closePanel(GAME),
    accept: () => accept(GAME),
    decline: () => decline(GAME),
    talkKing: () => talkKing(GAME),
    talkDj: () => talkDj(GAME),
    startDance: () => startDance(GAME),
    stopDance: () => stopDance(GAME),
    onFloor: () => !!(GAME && GAME.player && onFloor(GAME.player)),
    setVolume: (v) => setVolume(v),
    musicOn: () => music.on,
    musicOff: () => { musicStop(); return true; },
    gift: () => { giftGiven = true; if (room) room.gift = true; return true; },
    beat: () => beatPulse(),
    frame: (dt) => frame(GAME, dt || 1 / 60),
    drawBg: (g) => drawBg(g || GAME),
    drawFront: (g) => drawFront(g || GAME),
    addConfetti: (n) => { addConfetti(n || 10); return confetti.length; },
    allow: () => true
  };
})();
