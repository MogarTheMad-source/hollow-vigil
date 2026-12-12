/* Hollow Vigil: the title theme.
   A calm, melodic riff for the title screen and the main menu. No distortion,
   no metal: a soft square lead, a warm bass and a light beat. It is made from
   oscillators, so the game needs no sound files. It starts on the first tap or
   key press, and stops when a run starts. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const BPM = 96;
  const STEP = 60 / BPM / 4;          // one sixteenth note
  const LOOK = 0.25;                  // schedule this far ahead

  const PITCH = {
    E2: 82.41, A2: 110.0, B2: 123.47, C3: 130.81, D3: 146.83,
    E3: 164.81, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63,
    D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, B4: 493.88
  };

  // four bars: a rising, singing line in A minor; . is a rest
  const LEAD = [
    'A3 . C4 . E4 . D4 . C4 . A3 . . . . .',
    'G3 . B3 . D4 . C4 . B3 . G3 . . . . .',
    'A3 . C4 . E4 . G4 . E4 . D4 . C4 . B3 .',
    'A3 . . . E3 . . . A3 . . . . . . .'
  ];
  const BASS = [
    'A2 . . . A2 . . . E2 . . . E2 . . .',
    'G3 . . . G3 . . . D3 . . . D3 . . .',
    'A2 . . . A2 . . . E2 . . . E2 . . .',
    'A2 . . . E2 . . . A2 . . . . . . .'
  ];
  const SEQ = LEAD.join(' ').split(/\s+/).map((s) => PITCH[s] || 0);
  const LOW = BASS.join(' ').split(/\s+/).map((s) => PITCH[s] || 0);

  const KICK = 'x.......x.......';
  const HAT = '..x...x...x...x.';

  let bus = null, lead = null, bassBus = null, drm = null, noiseBuf = null;
  let timer = null, step = 0, nextT = 0;
  let playing = false, want = false;

  function ctx() {
    if (!AC) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { AC = new C(); } catch (e) { return null; }
    }
    return AC;
  }

  function build() {
    const ac = ctx();
    if (!ac || bus) return;
    bus = ac.createGain();
    bus.gain.value = 0.0001;
    bus.connect(ac.destination);

    // lead: a soft square, filtered so it sings instead of buzzing
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.Q.value = 0.6;
    lead = ac.createGain();
    lead.gain.value = 0.16;
    lp.connect(lead);
    lead.connect(bus);

    // a short echo, so the riff has air around it
    const delay = ac.createDelay(0.6);
    delay.delayTime.value = STEP * 3;
    const fb = ac.createGain();
    fb.gain.value = 0.22;
    const wet = ac.createGain();
    wet.gain.value = 0.3;
    lead.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(bus);

    bassBus = ac.createGain();
    bassBus.gain.value = 0.26;
    bassBus.connect(bus);

    drm = ac.createGain();
    drm.gain.value = 0.14;
    drm.connect(bus);
  }

  function noise() {
    const ac = ctx();
    if (noiseBuf) return noiseBuf;
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.25), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function tone(dest, freq, t, dur, peak, type) {
    const ac = ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function kick(t) {
    const ac = ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.1);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g);
    g.connect(drm);
    o.start(t);
    o.stop(t + 0.16);
  }

  function hit(t, dur, peak, cut) {
    const ac = ctx();
    const src = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    src.buffer = noise();
    f.type = 'highpass';
    f.frequency.value = cut;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(drm);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function playStep(i, t) {
    const f = SEQ[i % SEQ.length];
    const b = i % 16;

    if (f) {
      tone(lead, f, t, STEP * 2.6, 0.5, 'square');
      tone(lead, f * 2, t, STEP * 1.4, 0.12, 'triangle');
    }
    const low = LOW[i % LOW.length];
    if (low) tone(bassBus, low, t, STEP * 3.2, 0.5, 'triangle');

    if (KICK[b] === 'x') kick(t);
    if (HAT[b] === 'x') hit(t, 0.04, 0.09, 7000);
  }

  function schedule() {
    const ac = ctx();
    if (!ac || !playing) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.02;
    while (nextT < ac.currentTime + LOOK) {
      playStep(step, nextT);
      nextT += STEP;
      step++;
    }
  }

  function fade(to, sec) {
    const ac = ctx();
    if (!ac || !bus) return;
    const t = ac.currentTime;
    const now = Math.max(0.0001, bus.gain.value);
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(now, t);
    bus.gain.exponentialRampToValueAtTime(Math.max(0.0001, to), t + sec);
  }

  function start() {
    const ac = ctx();
    if (!ac || playing) return;
    build();
    if (ac.state !== 'running') {
      // the browser unlocks sound a moment after the tap or key press
      ac.resume().then(() => { if (want && !playing) start(); }).catch(() => {});
      return;
    }
    playing = true;
    step = 0;
    nextT = ac.currentTime + 0.08;
    fade(0.5, 1.4);
    schedule();
    timer = setInterval(schedule, 70);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    playing = false;
    fade(0.0001, 0.6);
  }

  // Browsers keep sound locked until the player touches or presses a key.
  function poke() {
    if (!want) return;
    start();
  }
  window.addEventListener('pointerdown', poke, true);
  window.addEventListener('keydown', poke, true);
  window.addEventListener('touchstart', poke, true);

  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const on = !!(GAME && GAME.mode === 'title');
    if (on === want) return;
    want = on;
    if (want) start();
    else stop();
  };

  window.__theme = {
    get playing() { return playing; },
    get step() { return step; },
    get state() { return AC ? AC.state : 'none'; },
    get level() { return bus ? bus.gain.value : 0; },
    start, stop
  };
})();
