/* Hollow Vigil: THE SKELETON BARD.

   A rare guest at a boss fight. One encounter in a hundred, a skeleton in
   minstrel clothes walks in, finds a corner and reviews the performance.

   He is scenery: no body, no hitbox, no attacks, no place in the boss's target
   list and no changes to the boss, its health, its rewards or its patterns.
   He only watches the real damage events and answers them with music:

     a knight hurts the boss      -> dramatic march, faster as the fight goes
     a knight is hit              -> sad violin, head down
     a knight is nearly killed    -> a short suspenseful flourish
     the boss reaches half health -> the battle anthem
     the boss falls               -> the victory fanfare
     a knight dies                -> silence, then a funeral melody

   The music is made from oscillators like the rest of the game's audio, on its
   own quiet bus, so swords, hits, warnings and boss sounds stay on top. */

(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;
  if (typeof damageBoss !== 'function' || typeof damagePlayer !== 'function') return;

  const CHANCE = 0.01;              // exactly one boss encounter in a hundred
  const WALK = 1.3;                 // the walk in from the corridor
  const FADE = 1.1;
  const SAD_TIME = 3.4;             // sad violin before the march returns
  const FUNERAL_TIME = 8;
  const VICTORY_TIME = 5.2;

  const DIALOGUE = [
    'Are you seriously playing music right now?',
    'A little less violin, please.',
    "I'm trying to concentrate.",
    "That's actually pretty good.",
    'You could at least play something encouraging.',
    'Did you just change the music because I got hit?'
  ];

  // ---------------------------------------------------------------- notes
  const F = {
    D2: 73.42, A2: 110.0, Bb2: 116.54, C3: 130.81, D3: 146.83,
    E3: 164.81, F3: 174.61, A3: 220.0, C4: 261.63, D4: 293.66,
    E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, A5: 880.0
  };

  function seq(s) { return s.trim().split(/\s+/).map(n => F[n] || 0); }

  const MOODS = {
    dramatic: {
      bpm: 108, gain: 0.46, type: 'triangle', attack: 0.012, hold: 0.82,
      lead: seq('D4 . F4 . A4 . F4 . E4 . D4 . C4 . D4 .'),
      bass: seq('D3 . . . D3 . . . A2 . . . A2 . . .'),
      drums: 'x...x.x.x...x.x.'
    },
    intense: {
      bpm: 138, gain: 0.62, type: 'sawtooth', attack: 0.008, hold: 0.7,
      lead: seq('D5 . C5 . A4 . F4 . G4 . A4 . C5 . D5 .'),
      bass: seq('D3 . D3 . Bb2 . Bb2 . C3 . C3 . A2 . A2 .'),
      drums: 'x.x.x.x.x.x.x.x.'
    },
    sad: {
      bpm: 62, gain: 0.27, type: 'sine', attack: 0.06, hold: 1.35,
      lead: seq('A4 . G4 . F4 . E4 . D4 . . . C4 . D4 .'),
      bass: seq('D3 . . . . . . . A2 . . . . . . .'),
      drums: '................'
    },
    funeral: {
      bpm: 48, gain: 0.24, type: 'sine', attack: 0.09, hold: 1.7,
      lead: seq('D4 . . . F4 . . . E4 . . . D4 . . .'),
      bass: seq('D2 . . . . . . . A2 . . . . . . .'),
      drums: '................'
    }
  };

  // ---------------------------------------------------------------- state
  let B = null;
  let lastBoss = null;
  let lastLevel = null;
  let quipAt = -99;

  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function R() { try { return Math.random(); } catch (e) { return 0.5; } }

  function fresh(g) {
    const spot = spotFor(g);
    return {
      active: true, level: g.level, bossRef: g.boss || null,
      x: spot.x - 74, y: spot.y, spotX: spot.x, spotY: spot.y,
      face: 1, walk: WALK, t: 0, alpha: 0, mood: 'idle',
      energy: 0, sadT: 0, suspT: 0, funeralT: 0, victoryT: 0,
      phase2: false, heavy: false, exiting: false, seen: true,
      lastSting: -9, blink: 2.2, shakeT: 0, notes: [], done: false
    };
  }

  // A spot that stays out of the fight: the ledge just inside the arena if the
  // level has one, otherwise the floor by the arena gate, behind the knights.
  function spotFor(g) {
    const lv = g && g.level;
    const gy = (lv && isFinite(lv.groundY)) ? lv.groundY : 300;
    if (!lv || !isFinite(lv.arenaStart)) {
      const p = g && g.player;
      return { x: p ? Math.max(40, p.x - 90) : 60, y: gy };
    }
    const plats = (lv.plats || []).filter(p =>
      p && p.oneway && p.x >= lv.arenaStart - 50 && p.x <= lv.arenaStart + 130 && p.y < gy - 10);
    if (plats.length) {
      plats.sort((a, b) => a.x - b.x);
      const p = plats[0];
      return { x: Math.round(p.x + p.w / 2), y: p.y };
    }
    const left = lv.arenaStart - 110;
    const seg = (lv.grounds || []).find(s => left > s.x + 8 && left < s.x + s.w - 8);
    if (seg) return { x: Math.round(left + 20), y: seg.y };
    return { x: clamp(Math.round(lv.arenaStart + 22), 20, Math.max(20, lv.width - 20)), y: gy };
  }

  // ---------------------------------------------------------------- audio
  let bus = null, lp = null, leadBus = null, bassBus = null, drums = null;
  let loopMood = null, loopTimer = null, nextT = 0, stepI = 0, musicOn = false;
  let lastGain = -1;

  function actx() {
    try {
      if (typeof AC !== 'undefined' && AC) return AC;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      AC = new C();
      return AC;
    } catch (e) { return null; }
  }

  function build() {
    const ac = actx();
    if (!ac) return false;
    if (bus) return true;
    try {
      bus = ac.createGain();
      bus.gain.value = 0.0001;
      bus.connect(ac.destination);

      const leadFilter = ac.createBiquadFilter();
      leadFilter.type = 'lowpass';
      leadFilter.frequency.value = 2400;
      leadFilter.Q.value = 0.5;
      leadBus = ac.createGain();
      leadBus.gain.value = 0.9;
      leadFilter.connect(leadBus);
      leadBus.connect(bus);

      const bassFilter = ac.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 700;
      bassBus = ac.createGain();
      bassBus.gain.value = 0.8;
      bassFilter.connect(bassBus);
      bassBus.connect(bus);

      drums = ac.createGain();
      drums.gain.value = 0.5;
      drums.connect(bus);
      lp = leadFilter;
      return true;
    } catch (e) {
      bus = null;
      return false;
    }
  }

  function tone(dest, freq, at, dur, peak, type, attack) {
    const ac = actx();
    if (!ac || !dest || !freq) return;
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, at);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), at + (attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
      o.connect(g);
      g.connect(dest);
      o.start(at);
      o.stop(at + dur + 0.05);
    } catch (e) { /* audio is optional */ }
  }

  function kick(at) {
    const ac = actx();
    if (!ac || !drums) return;
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, at);
      o.frequency.exponentialRampToValueAtTime(46, at + 0.1);
      g.gain.setValueAtTime(0.26, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.14);
      o.connect(g);
      g.connect(drums);
      o.start(at);
      o.stop(at + 0.16);
    } catch (e) { /* optional */ }
  }

  function playStep(i, at) {
    const cfg = MOODS[loopMood];
    if (!cfg) return;
    const step = 60 / cfg.bpm / 4;
    const lead = cfg.lead[i % cfg.lead.length];
    if (lead) tone(lp, lead, at, step * (cfg.hold || 0.8), 0.085, cfg.type, cfg.attack);
    if (i % 2 === 0) {
      const bass = cfg.bass[(i / 2) % cfg.bass.length];
      if (bass) tone(bassBus, bass, at, step * 1.7, 0.075, 'triangle', 0.02);
    }
    const d = cfg.drums ? cfg.drums[i % cfg.drums.length] : '.';
    if (d === 'x') kick(at);
  }

  function schedule() {
    const ac = actx();
    if (!ac || !loopMood) return;
    const cfg = MOODS[loopMood];
    const step = 60 / cfg.bpm / 4;
    while (nextT < ac.currentTime + 0.24) {
      playStep(stepI, nextT);
      stepI++;
      nextT += step;
    }
  }

  function masterTo(v) {
    const ac = actx();
    if (!ac || !bus) return;
    if (lastGain >= 0 && Math.abs(v - lastGain) < 0.015) return;
    lastGain = v;
    try {
      const now = ac.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(Math.max(0.0001, v), now, 0.18);
    } catch (e) { /* optional */ }
  }

  function startLoop(name) {
    loopMood = name;
    if (!name) { stopLoop(); return; }
    const ac = actx();
    if (!ac || !build()) return;
    if (ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) { /* gesture later */ } }
    stepI = 0;
    nextT = ac.currentTime + 0.08;
    if (!loopTimer) loopTimer = setInterval(schedule, 60);
    musicOn = true;
    schedule();
  }

  function stopLoop(fade) {
    loopMood = null;
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
    musicOn = false;
    if (fade) masterTo(0.0001);
  }

  // one-shot musical moments
  function oneShot(kind) {
    const ac = actx();
    if (!ac || !build()) return;
    if (ac.state === 'suspended' && ac.resume) { try { ac.resume(); } catch (e) { /* later */ } }
    const t = ac.currentTime + 0.02;
    const lead = lp || leadBus;
    if (kind === 'suspense') {
      [F.A4, F.C5, F.E5, F.A5].forEach((f, i) => tone(lead, f, t + i * 0.09, 0.3, 0.075, 'triangle', 0.006));
    } else if (kind === 'sting') {
      [F.D5, F.F5, F.A5].forEach((f, i) => tone(lead, f, t + i * 0.05, 0.5, 0.09, 'sawtooth', 0.006));
      kick(t);
    } else if (kind === 'sob') {
      [F.F4, F.E4, F.D4].forEach((f, i) => tone(lead, f, t + i * 0.42, 1.15, 0.075, 'sine', 0.08));
      tone(bassBus, F.D3, t, 2.2, 0.06, 'sine', 0.1);
    } else if (kind === 'victory') {
      const tune = [
        [F.D4, 0.0, 0.22], [F.F4, 0.22, 0.22], [F.A4, 0.44, 0.22],
        [F.D5, 0.68, 0.5], [F.A4, 1.2, 0.2], [F.D5, 1.42, 0.2],
        [F.F5, 1.64, 0.7], [F.A5, 2.45, 0.9]
      ];
      for (const [f, at, dur] of tune) tone(lead, f, t + at, dur, 0.1, 'triangle', 0.008);
      tone(bassBus, F.D3, t, 1.6, 0.08, 'triangle', 0.02);
      tone(bassBus, F.A2, t + 1.7, 1.6, 0.08, 'triangle', 0.02);
      kick(t);
      kick(t + 1.64);
    }
  }

  function setMood(name) {
    if (!B) return;
    B.mood = name;
    if (name === 'suspense') {
      B.suspT = 1.25;
      oneShot('suspense');
      return;
    }
    if (name === 'victory') {
      stopLoop(false);
      oneShot('victory');
      return;
    }
    if (name === 'funeral') {
      startLoop('funeral');
      return;
    }
    startLoop(name);
  }

  function moodTarget() {
    if (!B || B.exiting) return 0.0001;
    if (GAME.mode !== 'play') return 0.045;
    if (B.mood === 'victory') return 0.5;
    if (B.suspT > 0) return 0.13;
    if (B.mood === 'sad') return MOODS.sad.gain;
    if (B.mood === 'funeral') return MOODS.funeral.gain;
    if (B.mood === 'intense') return MOODS.intense.gain;
    return MOODS.dramatic.gain;
  }

  // ---------------------------------------------------------------- start / stop
  function start(g) {
    const game = g || GAME;
    if (!game || !game.level || !game.run) return false;
    if (B && B.active) return false;
    lastLevel = game.level;
    B = fresh(game);
    lastBoss = game.boss || null;
    if (game.run) game.run.bardSeen = true;
    game.banner = {
      text: 'THE SKELETON BARD',
      sub: 'HE WILL BE REVIEWING YOUR PERFORMANCE',
      t: 3.6, color: '#e8bd63'
    };
    say('level');
    return true;
  }

  function roll(g) {
    const game = g || GAME;
    if (!game || !game.level || !game.run) return false;
    if (B && B.active) return false;
    if (!game.boss || game.boss.dead) return false;
    if (R() >= ngChance(CHANCE)) return false;
    return start(game);
  }

  function retire(g) {
    if (!B) return;
    B.exiting = true;
    B.mood = 'gone';
    stopLoop(true);
  }

  function clear() {
    B = null;
    lastBoss = null;
    stopLoop(true);
  }

  // ---------------------------------------------------------------- reactions
  function dramaName(g) {
    const b = g && g.boss;
    if (b && !b.dead && b.hp <= b.maxHp * 0.5) return 'intense';
    return 'dramatic';
  }

  function onBossHurt(g, b, dmg) {
    if (!B || !B.active || B.exiting) return;
    if (B.mood === 'victory' || B.mood === 'funeral') return;
    const frac = dmg / Math.max(1, b.maxHp);
    B.energy = clamp(B.energy + frac * 2.6, 0, 1);
    if (b.hp <= b.maxHp * 0.5 && !B.phase2) {
      B.phase2 = true;
      setMood('intense');
    } else if (B.mood === 'sad' || B.mood === 'suspense') {
      setMood(dramaName(g));
    } else if (B.mood !== 'intense') {
      setMood(dramaName(g));
    }
    if (B.energy > 0.72 && B.t - B.lastSting > 7) {
      B.lastSting = B.t;
      oneShot('sting');
      B.notes.push({ x: B.x + 4, y: B.y - 34, t: 0.7, vx: 6 });
    }
  }

  function onKnightHurt(g, p, lost) {
    if (!B || !B.active || B.exiting) return;
    if (B.mood === 'victory') return;
    if (p.dead) {
      B.funeralT = 3.6;
      setMood('funeral');
      quip(g, p, true);
      return;
    }
    const low = p.maxHp > 0 ? p.hp / p.maxHp : 0;
    const frac = p.maxHp > 0 ? lost / p.maxHp : 0;
    if (low <= 0.12 && lost > 0) {
      setMood('suspense');
      B.sadT = 0;
    } else {
      B.heavy = frac >= 0.22;
      B.sadT = SAD_TIME;
      setMood('sad');
      if (B.heavy) oneShot('sob');
    }
    quip(g, p, false);
  }

  function quip(g, p, urgent) {
    if (!B || !p) return;
    if (B.t - quipAt < 17) return;
    if (!urgent && R() > 0.34) return;
    quipAt = B.t;
    const line = DIALOGUE[Math.floor(R() * DIALOGUE.length) % DIALOGUE.length];
    try { floatText(g, p.x + p.w / 2, p.y - 34, line, '#e8d8b0', 6); } catch (e) { /* optional */ }
  }

  // ---------------------------------------------------------------- the frame
  function tick(dt) {
    const g = GAME;
    if (!g || !g.level) { if (B) clear(); return; }

    // a boss walked in, or the boss died: one roll for each boss, never more
    if (g.boss && g.boss !== lastBoss) {
      lastBoss = g.boss;
      if (!B && !g.boss.dead) roll(g);
    }
    if (B && B.active && g.level !== B.level) { clear(); return; }

    if (!B || !B.active) return;
    B.t += dt;

    // the last bow: fade out, then he is gone
    if (B.exiting) {
      B.alpha -= dt / FADE;
      masterTo(0.0001);
      if (B.alpha <= 0) { B.done = true; clear(); }
      return;
    }

    if (B.walk > 0) {
      B.walk -= dt;
      const k = clamp(1 - B.walk / WALK, 0, 1);
      B.x = B.x + (B.spotX - B.x) * clamp(dt * 4, 0, 1);
      if (B.walk <= 0) {
        B.x = B.spotX;
        B.alpha = 0.4;
        try { spark(g, B.x, B.y - 12, 18, '#e8bd63', 90, 0.7); } catch (e) { /* optional */ }
        setMood(B.bossRef && B.bossRef.hp <= B.bossRef.maxHp * 0.5 ? 'intense' : 'dramatic');
      }
    } else {
      B.alpha = Math.min(1, B.alpha + dt * 2.2);
    }

    // timers
    if (B.sadT > 0) {
      B.sadT -= dt;
      if (B.sadT <= 0 && g.boss && !g.boss.dead) setMood(dramaName(g));
    }
    if (B.suspT > 0) {
      B.suspT -= dt;
      if (B.suspT <= 0 && g.boss && !g.boss.dead) setMood(dramaName(g));
    }
    if (B.funeralT > 0 && g.mode !== 'dead') {
      B.funeralT -= dt;
      const others = (typeof alivePlayers === 'function') ? alivePlayers(g).length : (g.player && !g.player.dead ? 1 : 0);
      if (B.funeralT <= 0 && others > 0 && g.boss && !g.boss.dead) setMood(dramaName(g));
    }
    if (B.mood === 'victory') {
      B.victoryT -= dt;
      if (B.victoryT <= 0) retire(g);
    }

    if (g.mode === 'dead') {
      // the whole party is down: the performance becomes a funeral
      if (B.mood !== 'funeral') { setMood('funeral'); B.funeralT = FUNERAL_TIME; }
      B.funeralT -= dt;
      if (B.funeralT <= 0) retire(g);
    }

    if (!g.boss || g.boss.dead) {
      if (B.mood !== 'victory' && B.mood !== 'funeral') retire(g);
    }

    masterTo(moodTarget());

    // floating notes around the music
    const spd = B.mood === 'sad' ? 0.7 : B.mood === 'funeral' ? 0.4 : B.mood === 'intense' ? 7.5 : 5;
    if (B.mood !== 'sad' && B.mood !== 'funeral' && R() < dt * (B.mood === 'intense' ? 5 : 3)) {
      B.notes.push({ x: B.x + 8, y: B.y - 34, t: 1.2, vx: 8 });
    }
    for (let i = B.notes.length - 1; i >= 0; i--) {
      const n = B.notes[i];
      n.t -= dt;
      n.y -= dt * 14;
      n.x += dt * n.vx;
      if (n.t <= 0) B.notes.splice(i, 1);
    }
    B.blink -= dt;
    if (B.blink < -0.14) B.blink = 2.2 + R() * 2;
    if (B.mood === 'sad' && R() < dt * 0.5) B.shakeT = 0.4;
    if (B.shakeT > 0) B.shakeT -= dt;
    B.animSpeed = spd;
  }

  // ---------------------------------------------------------------- drawing
  function note(x, y) {
    rect(Math.round(x), Math.round(y), 2, 2, '#e8d8b0');
    rect(Math.round(x) + 2, Math.round(y) - 6, 1, 7, '#e8d8b0');
  }

  function drawBard(g) {
    if (!B || !B.active || B.alpha <= 0) return;
    const gy = B.y;
    const bob = Math.sin(B.t * (B.mood === 'sad' ? 1.1 : B.mood === 'intense' ? 7.2 : 5.2)) * 1.1;
    const x = Math.round(B.x);
    const y = Math.round(gy - 32 + bob);
    const sad = B.mood === 'sad' || B.mood === 'funeral';
    const up = B.mood === 'victory';
    const heat = B.mood === 'intense';
    const step = B.walk > 0 ? Math.sin(B.t * 14) * 2 : 0;
    const strum = up ? 0 : Math.sin(B.t * (heat ? 12 : 7)) * (sad ? 1 : 4);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, B.alpha));

    // shadow and a little stage light
    rect(x - 9, gy - 3, 18, 3, 'rgba(0,0,0,0.5)');
    ctx.globalAlpha *= 0.5;
    rect(x - 13, gy - 46, 26, 46, up ? 'rgba(232,189,99,0.10)' : 'rgba(120,160,200,0.05)');
    ctx.globalAlpha = Math.max(0, Math.min(1, B.alpha));

    // legs
    rect(x - 4, y + 22, 3, 10 + step, '#d8cfae');
    rect(x + 1, y + 22, 3, 10 - step, '#d8cfae');
    rect(x - 5, y + 31 + step, 5, 3, '#4a3a2a');
    rect(x + 1, y + 31 - step, 5, 3, '#4a3a2a');

    // robe and belt
    rect(x - 6, y + 12, 12, 12, '#3b2438');
    rect(x - 7, y + 16, 14, 2, '#6a4a2a');
    rect(x - 5, y + 18, 10, 1, '#8a6a3a');

    // ribcage
    rect(x - 4, y + 8, 8, 2, '#d8cfae');
    rect(x - 4, y + 11, 7, 1, '#c8bf9e');
    rect(x - 4, y + 13, 6, 1, '#c8bf9e');
    rect(x - 1, y + 8, 1, 7, '#a89a78');

    // arms: one on the neck, one strumming (or bowing sadly)
    const armY = sad ? y + 15 : y + 13;
    rect(x - 6, armY, 2, 7, '#d8cfae');
    rect(x + 4, armY + strum * 0.3, 2, 6, '#d8cfae');

    // lute: neck in one hand, body held low
    const lx = x + 6, ly = sad ? y + 20 : (up ? y + 2 : y + 15);
    rect(lx, ly, 4, 7, '#7a4a22');
    rect(lx + 1, ly + 1, 2, 5, '#c89a5a');
    rect(lx + 3, ly - 9, 1, 10, '#5a3a1a');
    rect(lx + 3, ly - 11, 3, 2, '#5a3a1a');

    // skull, jaw, hat
    const hy = sad ? y + 2 : y;
    rect(x - 4, hy, 9, 8, '#e8e0c8');
    rect(x - 3, hy + 7, 6, 2, '#d8cfae');
    rect(x - 2, hy + 6, 1, 1, '#5a5040');
    rect(x + 2, hy + 6, 1, 1, '#5a5040');
    if (!sad) {
      // glowing eyes
      rect(x - 3, hy + 3, 2, 2, '#a8ecff');
      rect(x + 2, hy + 3, 2, 2, '#a8ecff');
      ctx.globalAlpha *= 0.35;
      rect(x - 4, hy + 2, 4, 4, '#a8ecff');
      rect(x + 1, hy + 2, 4, 4, '#a8ecff');
      ctx.globalAlpha = Math.max(0, Math.min(1, B.alpha));
    } else {
      rect(x - 3, hy + 3, 2, 1, '#6a8a9a');
      rect(x + 2, hy + 3, 2, 1, '#6a8a9a');
    }
    // the ridiculous hat
    rect(x - 7, hy - 2, 15, 2, '#5a1f2e');
    rect(x - 4, hy - 7, 8, 6, '#6a2436');
    rect(x + 1, hy - 9, 2, 3, '#6a2436');
    // feather
    const fx = x + 4 + Math.sin(B.t * 3) * 1;
    rect(fx, hy - 12, 2, 6, '#e8bd63');
    rect(fx - 1, hy - 11, 1, 3, '#f0d08a');

    // sad beat: a small shake of the skull, and a slow bow
    if (sad && B.shakeT > 0) {
      ctx.globalAlpha *= 0.9;
      rect(x + 5, y + 17, 1, 6, '#e8e0c8');
    }

    // victory: raise the instrument
    if (up) {
      rect(x + 4, y - 6, 2, 8, '#d8cfae');
      rect(x + 6, y - 16, 3, 8, '#7a4a22');
      rect(x + 7, y - 18, 1, 3, '#c89a5a');
    }

    // notes (the caller already put us in world space)
    for (const n of B.notes) note(n.x, n.y);

    // a small name plate for the first moments
    if (B.t < 6 && B.walk <= 0) {
      const label = 'THE SKELETON BARD';
      const w = textWidth(label, 6) + 10;
      rect(x - w / 2, gy - 58, w, 11, 'rgba(6,8,12,0.72)');
      text(label, x, gy - 56, 6, '#e8bd63', 'center');
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------- hooks
  const baseDamageBoss = damageBoss;
  damageBoss = function (g, b, dmg, srcX, crit, src) {
    const before = b ? b.hp : 0;
    const out = baseDamageBoss.apply(this, arguments);
    if (B && B.active && b && !b.dead && before > b.hp) onBossHurt(g, b, before - b.hp);
    return out;
  };

  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    if (!B || !B.active) return baseDamagePlayer.apply(this, arguments);
    const p = target || (g && g.player);
    const before = p ? p.hp : 0;
    const out = baseDamagePlayer.apply(this, arguments);
    if (out && p && before > p.hp) onKnightHurt(g, p, before - p.hp);
    return out;
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    const out = baseBossDie.apply(this, arguments);
    if (B && B.active && !B.exiting) {
      B.phase2 = true;
      B.energy = 1;
      B.victoryT = VICTORY_TIME;
      setMood('victory');
      if (g && g.run) g.run.bardSeen = true;
    }
    return out;
  };

  const basePlayerDie = playerDie;
  playerDie = function (g) {
    const out = basePlayerDie.apply(this, arguments);
    if (B && B.active && !B.exiting) {
      B.funeralT = FUNERAL_TIME;
      setMood('funeral');
    }
    return out;
  };

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    try { tick(dt); } catch (e) { /* the bard must never stop the fight */ }
  };

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!B || !B.active || !g) return;
    if (g.mode !== 'play' && g.mode !== 'paused' && g.mode !== 'dead') return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    try { drawBard(g); } catch (e) { /* art is optional */ }
    ctx.restore();
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function () {
    // a new room ends the performance; the next boss may roll for a new one
    if (B) clear();
    lastBoss = null;
    lastLevel = null;
    return baseLoadLevel.apply(this, arguments);
  };

  window.__bard = {
    chance: CHANCE,
    get seen() { return !!(B && B.seen) || !!(GAME && GAME.run && GAME.run.bardSeen); },
    get active() { return !!(B && B.active); },
    get mood() { return B ? B.mood : null; },
    get state() { return B ? B : null; },
    get musicOn() { return musicOn; },
    get volume() { return lastGain; },
    start: g => start(g),
    roll: g => roll(g),
    stop: () => { if (B) retire(GAME); },
    clear: () => clear()
  };
})();
