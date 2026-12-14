/* Hollow Vigil: the knight talks.
   Every so often the knight says something sarcastic about what is going on.
   The line shows in a small speech bubble over his head for three or four
   seconds, long enough to read, then it goes away. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof render !== 'function') return;

  const HOLD = 3.6;          // seconds on screen
  const GAP = 5;             // no new line for this long after one
  const IDLE_MIN = 18;       // idle chatter every 18-30 seconds
  const IDLE_MAX = 30;

  const LINES = {
    level: [
      'Another hall. Another thing that wants me dead.',
      'This place has a smell. I have decided not to name it.',
      'Thirteen levels. Sure. I have all night.',
      'The floor is wet. I am not asking.',
      'Someone built this. On purpose.'
    ],
    boss: [
      'Oh good. It is big.',
      'It has a name. That is never a good sign.',
      'We are doing this now? Fine. Fine.',
      'Big armour. Small brain. I hope.'
    ],
    win: [
      'That is one. Twelve to go.',
      'It fell over. I am as surprised as you are.',
      'I would like a chair now.',
      'Do not get up. Please do not get up.'
    ],
    hurt: [
      'I am fine. This is fine.',
      'That was my favourite rib.',
      'Note to self: do not stand there.',
      'Bleeding is just armour for the inside.'
    ],
    chest: [
      'Someone left their junk here. Mine now.',
      'A chest. In a death castle. Nothing suspicious.',
      'Ooh. Rust. My favourite.'
    ],
    ember: [
      'A fire. I will pretend it is a bed.',
      'Warm. Do not get used to it.',
      'Five minutes. That is all I ask.'
    ],
    idle: [
      'I could just leave. ...No.',
      'The helmet stays on. It is that kind of day.',
      'I have died before. It is mostly boring.',
      'Whoever built this never carried anything heavy.',
      'If I keep walking, eventually something happens.',
      'My sword is chipped. So am I.',
      'I miss the sun. And food. Mostly food.',
      'Every door here leads to a worse room.',
      'I should have stayed dead. Cheaper.'
    ],
    valhalla: [
      'Valhalla. Of course. Why not.',
      'I die and get a hall full of cousins. Great.',
      'So this is the afterlife. It has better lighting.'
    ],
    god: [
      'A god. Sure. I have had a long day.',
      'He is glowing. That is cheating.',
      'I am going to hit a god with a hammer. Normal Tuesday.'
    ],
    fish: [
      'I have a fish now.',
      'This is becoming a recurring problem.',
      'I hope you know how to fight.',
      'You better not be another bloody diplomat.'
    ]
  };

  let bubble = null;      // { lines, t, dur }
  let lastSaid = -99;
  let idleAt = 0;
  let lastLine = '';
  let lowHpSaid = false;

  function now() {
    return GAME && GAME.time ? GAME.time : 0;
  }

  function wrap(s, max) {
    const words = String(s).split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, 7) : test.length * 4;
      if (width > max && cur) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function say(text, force) {
    if (!text) return false;
    const g = GAME;
    if (!g || !g.player) return false;
    if (!force && now() - lastSaid < GAP) return false;
    if (text === lastLine && !force) return false;
    const lines = wrap(text, 168);
    bubble = { lines, t: 0, dur: Math.min(4.4, HOLD + (lines.length - 1) * 0.4) };
    lastSaid = now();
    lastLine = text;
    return true;
  }

  function pickFrom(pool, force) {
    const list = LINES[pool];
    if (!list || !list.length) return false;
    for (let k = 0; k < 4; k++) {
      const line = list[Math.floor(Math.random() * list.length)];
      if (line !== lastLine) return say(line, force);
    }
    return say(list[0], force);
  }

  function drawBubble(g) {
    if (!bubble || !g.player || g.player.dead) return;
    const p = g.player;
    const size = 7, lh = 10, pad = 6;
    let wmax = 0;
    for (const l of bubble.lines) {
      wmax = Math.max(wmax, typeof textWidth === 'function' ? textWidth(l, size) : l.length * 4);
    }
    const bw = Math.min(210, wmax + pad * 2);
    const bh = bubble.lines.length * lh + pad * 2 - 2;
    const bx = clamp(Math.round(p.x + p.w / 2 - bw / 2), 6, W - bw - 6);
    let by = Math.max(6, Math.round(p.y - bh - 16));
    // on a phone the bubble must stay above the thumb buttons
    if (typeof window !== 'undefined' && window.__padTop > 0) {
      by = Math.max(6, Math.min(by, window.__padTop - bh - 6));
    }

    const fadeIn = Math.min(1, bubble.t / 0.18);
    const fadeOut = Math.min(1, (bubble.dur - bubble.t) / 0.3);
    ctx.globalAlpha = clamp(Math.min(fadeIn, fadeOut), 0, 1);

    rect(bx, by, bw, bh, 'rgba(8,10,16,0.93)');
    rect(bx, by, bw, 1, 'rgba(232,189,99,0.6)');
    rect(bx, by + bh - 1, bw, 1, 'rgba(0,0,0,0.7)');
    rect(bx, by, 1, bh, 'rgba(232,189,99,0.25)');
    rect(bx + bw - 1, by, 1, bh, 'rgba(232,189,99,0.25)');

    // tail down to the helmet
    const tx = clamp(Math.round(p.x + p.w / 2), bx + 10, bx + bw - 10);
    rect(tx - 3, by + bh, 6, 2, 'rgba(8,10,16,0.93)');
    rect(tx - 2, by + bh + 2, 4, 2, 'rgba(8,10,16,0.93)');
    rect(tx - 1, by + bh + 4, 2, 2, 'rgba(8,10,16,0.93)');

    for (let i = 0; i < bubble.lines.length; i++) {
      text(bubble.lines[i], bx + bw / 2, by + pad + i * lh, 7, '#e8e0d0', 'center');
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    baseUpdate(dt);
    const g = GAME;
    if (bubble) {
      bubble.t += dt;
      if (bubble.t >= bubble.dur) bubble = null;
    }
    if (!g || g.mode !== 'play') return;
    // a hidden room has its own voice: no idle line on top of its speakers
    if (window.__secret && window.__secret.active) { idleAt = 0; return; }
    if (!idleAt) idleAt = now() + IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
    if (now() >= idleAt) {
      idleAt = now() + IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
      const inHall = !!(window.__valhalla && window.__valhalla.stage);
      // the fish has opinions, so the knight has a few about the fish
      const withFish = !!(window.__aquarium && window.__aquarium.present) && Math.random() < 0.35;
      pickFrom(inHall ? 'valhalla' : (withFish ? 'fish' : 'idle'));
    }
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.level || !g.player) return;
    if (g.mode !== 'play' && g.mode !== 'paused') return;
    if (window.__secret && window.__secret.active) return;
    if (!bubble) return;
    ctx.save();
    ctx.translate(-Math.round(g.cam.x), 0);
    drawBubble(g);
    ctx.restore();
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    lowHpSaid = false;
    idleAt = 0;
    const out = baseLoadLevel(i, fresh);
    pickFrom('level', true);
    return out;
  };

  const baseBossDie = bossDie;
  bossDie = function (g, b) {
    baseBossDie(g, b);
    if (b && b.dead) pickFrom('win', true);
  };

  const baseChest = openChest;
  openChest = function (g, c) {
    const out = baseChest(g, c);
    pickFrom('chest', true);
    return out;
  };

  const baseEmber = restAtEmber;
  restAtEmber = function (g) {
    const out = baseEmber(g);
    pickFrom('ember', true);
    return out;
  };

  const baseDamagePlayer = damagePlayer;
  damagePlayer = function (g, dmg, srcX, target) {
    const p = target || (g && g.player);
    const out = baseDamagePlayer(g, dmg, srcX, target);
    if (out && p && !p.dead && p.hp > 0 && p.hp <= p.maxHp * 0.3 && !lowHpSaid) {
      lowHpSaid = true;
      pickFrom('hurt', true);
    }
    if (out && p && p.hp > p.maxHp * 0.45) lowHpSaid = false;
    return out;
  };

  // a boss walking in is worth a word
  const baseBossTrigger = checkBossTrigger;
  checkBossTrigger = function (g) {
    const had = g.boss;
    baseBossTrigger(g);
    if (!had && g.boss) pickFrom(window.__valhalla && window.__valhalla.stage ? 'god' : 'boss', true);
  };

  window.__quips = {
    say: (s) => say(s, true),
    pick: (pool) => pickFrom(pool, true),
    get text() { return bubble ? bubble.lines.join(' ') : ''; },
    get active() { return !!bubble; },
    get left() { return bubble ? Math.max(0, bubble.dur - bubble.t) : 0; },
    lines: LINES
  };
})();
