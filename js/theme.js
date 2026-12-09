/* Hollow Vigil: the title riff.
   An 8-bit heavy metal loop for the title screen and the main menu.
   It is made from square waves, so the game needs no sound files.
   It starts on the first tap or key press, and stops when a run starts. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const BPM = 138;
  const STEP = 60 / BPM / 4;          // one sixteenth note
  const LOOK = 0.25;                  // schedule this far ahead

  const PITCH = { E: 82.41, G: 98.0, A: 110.0, B: 123.47, D: 146.83 };

  // four bars of sixteenths; . is a rest
  const RIFF = [
    'E E E . E E G . E E E . A G E .',
    'E E E . E E G . B B A . G E E .',
    'G G G . G G A . B B B . B D . .',
    'E E E . E E G . A A G . E . . .'
  ];
  const SEQ = RIFF.join(' ').split(/\s+/).map((s) => PITCH[s] || 0);

  const KICK = 'x..x..x...x..x..';
  const SNARE = '....x.......x...';
  const HAT = 'x.x.x.x.x.x.x.x.';

  let bus = null, gtr = null, bassBus = null, drm = null, noiseBuf = null;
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

    // guitar: square waves pushed through a hard clip, like a cheap amp
    const dist = ac.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = i / 511.5 - 1;
      curve[i] = Math.tanh(x * 4.5);
    }
    dist.curve = curve;
    dist.oversample = '2x';
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    gtr = ac.createGain();
    gtr.gain.value = 0.2;
    dist.connect(lp);
    lp.connect(gtr);
    gtr.connect(bus);

    bassBus = ac.createGain();
    bassBus.gain.value = 0.3;
    bassBus.connect(bus);

    drm = ac.createGain();
    drm.gain.value = 0.26;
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
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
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
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(drm);
    o.start(t);
    o.stop(t + 0.18);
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
    const accent = (b % 4 === 0) ? 1 : 0.82;

    if (f) {
      const dur = STEP * 0.92;
      tone(gtr, f, t, dur, 0.55 * accent, 'square');       // root
      tone(gtr, f * 1.5, t, dur, 0.35 * accent, 'square'); // fifth
      tone(bassBus, f * 0.5, t, STEP * 1.6, 0.5, 'triangle');
    }

    if (KICK[b] === 'x') kick(t);
    if (SNARE[b] === 'x') {
      hit(t, 0.11, 0.45, 1200);
      tone(drm, 190, t, 0.06, 0.22, 'square');
    }
    if (HAT[b] === 'x') hit(t, 0.03, 0.16, 6500);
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
    fade(0.42, 1.1);
    schedule();
    timer = setInterval(schedule, 70);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    playing = false;
    fade(0.0001, 0.5);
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
