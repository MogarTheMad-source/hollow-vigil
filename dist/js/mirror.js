/* Hollow Vigil: THE OTHER KNIGHT.

   One hidden room in two hundred is a small stone chamber with a standing
   mirror in it. The mirror shows the knight. At first it does what he does.
   Then it does what he does, but late. Then it does what he did not do.

   The reflection is not a second model of the knight: it IS the knight, drawn
   again with his own state, so the helmet, the weapon, the cape and every
   animation come from the real character. Only the position, the pose and the
   timing are borrowed by the mirror.

   Nothing in the room can hurt the knight, and the door behind him gives back
   the level, the enemies, the camera and the exact spot he stepped in from. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function' || typeof drawPlayer !== 'function') return;

  const CHANCE = 0.005;            // one room in two hundred
  const WIDTH = 820;
  const GROUND = 300;
  const MIRROR_X = 430;
  const GLASS = { x: 355, y: 106, w: 150, h: 158 };
  const FEET = GLASS.y + GLASS.h - 12;
  const SCALE = 4.4;
  const VISIT_KEY = 'hv-mirror-v1';       // how often the knight has looked
  const SHARD_KEY = 'hv-mirror-shard-v1'; // the shard, once

  const DIALOGUE = [
    'KNIGHT: "What are you?"',
    'REFLECTION: "What are you?"',
    'KNIGHT: "I\'m the one standing here."',
    'REFLECTION: "Are you certain?"',
    'KNIGHT: "I don\'t have time for this."',
    'REFLECTION: "You always say that."',
    'It raises one hand and presses it to the inside of the glass. The mirror ripples like water.'
  ];

  const RETURN = [
    'REFLECTION: "You came back."',
    'KNIGHT: "I never left."',
    'REFLECTION: "Not yet."',
    'The glass goes still. It is only a mirror again.'
  ];

  const SECRETS = [
    'You are not the first.',
    'There is another path.',
    'The Knight remembers.',
    'Some doors open from the other side.',
    'You have already made this choice.',
    'Look behind you.',
    'The journey is not what you think.',
    'One day, the reflection will stop following.'
  ];

  const QUIPS = [
    'That\'s not right.',
    'I definitely didn\'t do that.',
    'Stop looking at me.',
    'I don\'t like this.',
    'I\'ve fought worse things than mirrors.',
    'Why is it smiling?'
  ];

  const SHARD_OFFER = [
    'Something small lies in the dust under the glass: a shard of the mirror, cold as a held breath.',
    'It is a piece of your reflection. It weighs nothing at all.',
    'TAKE THE SHATTERED REFLECTION?'
  ];

  // ---------------------------------------------------------------- the room
  let force = false;
  let seen = false;
  let room = null;
  let clock = 0;
  let panel = null;
  let lock = 0;
  let met = false;
  let visits = 0;
  let secondDone = false;
  let quiet = false;         // the mirror has settled: no more tricks
  let frozen = null;         // the pose the mirror holds while the knight talks to it
  let shardGiven = false;
  let rippleOn = false;
  let oddCount = 0;
  let nextOdd = 5;
  let tension = 0;
  let history = [];
  let odd = { kind: 'copy', t: 0, dur: 0, delay: 0.2, dir: 1, freeze: null };
  let chosenSecret = '';
  let lastPose = null;
  let motes = [];
  let candles = [];
  let padWas = {};

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#bfe8ff' };
  }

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

  function roll() {
    if (force) { force = false; return true; }
    return R() < ngChance(CHANCE);
  }

  function inRoom() {
    const s = window.__secret;
    return !!(s && s.active && room && room.mirror);
  }

  function shardOwned() {
    try { return localStorage.getItem(SHARD_KEY) === '1'; } catch (e) { return false; }
  }

  function keepShard() {
    try { localStorage.setItem(SHARD_KEY, '1'); } catch (e) { /* private mode */ }
  }

  function loadVisits() {
    try {
      const raw = localStorage.getItem(VISIT_KEY);
      const d = raw ? JSON.parse(raw) : null;
      visits = (d && Number.isInteger(d.visits)) ? d.visits : 0;
    } catch (e) { visits = 0; }
    return visits;
  }

  function saveVisits() {
    try { localStorage.setItem(VISIT_KEY, JSON.stringify({ visits: visits })); } catch (e) { /* private mode */ }
  }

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
        name: 'The Other Knight',
        sky: ['#070b10', '#101821'],
        far: '#0d131a', mid: '#151d26',
        stone: '#202932', stoneDark: '#101720', top: '#5a6b7a',
        accent: '#bfe8ff'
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

  function resetOdd() {
    odd = { kind: 'copy', t: 0, dur: 0, delay: 0.2, dir: 1, freeze: null };
  }

  function begin(g, r) {
    room = r || null;
    if (room) room.mirror = true;
    seen = true;
    if (g && g.run) g.run.mirrorSeen = true;
    panel = null;
    lock = 0;
    clock = 0;
    met = false;
    secondDone = false;
    quiet = false;
    frozen = null;
    shardGiven = shardOwned();
    rippleOn = false;
    oddCount = 0;
    nextOdd = 5 + R() * 3;
    tension = 0;
    history = [];
    resetOdd();
    motes = [];
    candles = [];
    padWas = {};
    loadVisits();
    for (let i = 0; i < 18; i++) {
      motes.push({ x: R() * WIDTH, y: 90 + R() * 190, p: R() * 6.28, s: 0.3 + R() * 0.7 });
    }
    for (let i = 0; i < 4; i++) candles.push({ x: 268 + i * 108, h: 16 + R() * 12 });
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#202932';
      def.stoneDark = '#101720';
      def.top = '#5a6b7a';
    }
    try { window.__journal && window.__journal.record && window.__journal.record('otherknight'); } catch (e) { /* no journal */ }
    say('ember');
    return true;
  }

  function stop() {
    room = null;
    panel = null;
    lock = 0;
    frozen = null;
    rippleOn = false;
    history = [];
    motes = [];
    candles = [];
    resetOdd();
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ---------------------------------------------------------------- the reflection
  function snapOf(p) {
    return {
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face,
      state: p.state, t: p.t, dur: p.dur, onGround: p.onGround,
      attackType: p.attackType, rollDir: p.rollDir, tm: clock
    };
  }

  function remember(g) {
    if (!g.player || g.player.dead) return;
    history.push(snapOf(g.player));
    if (history.length > 260) history.shift();
  }

  function delayed(back) {
    const at = clock - back;
    for (let i = history.length - 1; i >= 0; i--) if (history[i].tm <= at) return history[i];
    return history[0] || null;
  }

  // what the mirror is copying right now: a pose, a delay or a frozen frame
  function reflectionSource(g) {
    const p = g.player;
    if (!p) return null;
    if (panel && frozen) return frozen;
    if (odd.kind === 'delay') return delayed(odd.delay) || snapOf(p);
    if (odd.kind === 'stare' && odd.freeze) return odd.freeze;
    return snapOf(p);
  }

  function reflectionInfo(g) {
    const src = reflectionSource(g);
    return {
      kind: odd.kind,
      x: src ? Math.round(src.x) : 0,
      state: odd.kind === 'attack' ? 'attack' : (src ? src.state : 'idle'),
      face: src ? src.face : 1,
      delay: odd.kind === 'delay' ? odd.delay : 0,
      offset: odd.kind === 'wrong' ? odd.dir * wrongShift() : 0,
      frozen: !!(panel || odd.kind === 'stare'),
      eyes: !!(panel || odd.kind === 'head' || odd.kind === 'stare' || odd.kind === 'smile'),
      smile: odd.kind === 'smile',
      clock: clock
    };
  }

  function wrongShift() {
    if (odd.kind !== 'wrong') return 0;
    const k = odd.t < 0.45 ? 1 : Math.max(0, 1 - (odd.t - 0.45) / 0.55);
    return 22 * k;
  }

  // ---------------------------------------------------------------- the tricks
  function pickOdd() {
    const table = [
      { k: 'delay', w: 3 },
      { k: 'wrong', w: 3 },
      { k: 'head', w: tension > 0.2 ? 2 : 0 },
      { k: 'smile', w: tension > 0.35 ? 2 : 0 },
      { k: 'attack', w: tension > 0.5 ? 2 : 0 },
      { k: 'stare', w: tension > 0.6 ? 2 : 0 }
    ];
    let total = 0;
    for (const t of table) total += t.w;
    let r = R() * total;
    for (const t of table) { r -= t.w; if (r <= 0 && t.w > 0) return t.k; }
    return 'delay';
  }

  function behave(kind) {
    const p = GAME.player;
    if (!p) return false;
    resetOdd();
    odd.kind = kind;
    odd.t = 0;
    if (kind === 'delay') { odd.dur = 2.4; odd.delay = 0.16 + tension * 0.22; }
    else if (kind === 'wrong') { odd.dur = 1.4; odd.dir = p.vx < 0 ? 1 : -1; }
    else if (kind === 'head') odd.dur = 2.2;
    else if (kind === 'smile') odd.dur = 2.0;
    else if (kind === 'attack') { odd.dur = 1.1; }
    else if (kind === 'stare') { odd.dur = 2.8; odd.freeze = snapOf(p); }
    if (kind !== 'copy') {
      oddCount++;
      nextOdd = 4.5 + R() * 6 - tension * 2;
      say(kind === 'attack' ? 'swing' : kind === 'wrong' ? 'miss' : 'ember');
      if (R() < 0.22 && !panel) banner('THE KNIGHT', QUIPS[Math.floor(R() * QUIPS.length)], '#9fb4c4');
    }
    return true;
  }

  function frame(g, dt) {
    if (!inRoom()) return;
    clock += dt;
    remember(g);
    if (panel) { updateGlass(dt); return; }
    const p = g.player;
    if (!p) return;
    // the longer he stays, the less the mirror behaves
    tension = Math.min(1, clock / 45 + oddCount * 0.06);
    if (quiet) { if (odd.kind !== 'copy') resetOdd(); updateGlass(dt); return; }
    // the room is never quite silent: a chime, and now and then a breath
    if (R() < dt * 0.10) say(R() < 0.5 ? 'ember' : 'flask');
    if (odd.kind !== 'copy') {
      odd.t += dt;
      if (odd.kind === 'attack') {
        // the reflection swings while the knight stands still
        p.mirrorPose = null;
      }
      if (odd.t >= odd.dur) resetOdd();
    } else {
      nextOdd -= dt;
      if (nextOdd <= 0 && Math.abs((p.x + p.w / 2) - MIRROR_X) < 260) behave(pickOdd());
    }
    updateGlass(dt);
  }

  function updateGlass(dt) {
    if (rippleOn) rippleT += dt;
    else rippleT = 0;
  }
  let rippleT = 0;

  // ---------------------------------------------------------------- the talk
  function openPages(g, title, pages, after, choice) {
    panel = { title: title, pages: pages.slice(), page: 0, after: after || 'close', choice: !!choice };
    lock = 0.24;
    padWas = {};
    if (g) g.mode = 'mirror';
    say('pickup');
    return true;
  }

  function closeAll(g) {
    panel = null;
    frozen = null;
    rippleOn = false;
    rippleT = 0;
    if (g && g.mode === 'mirror') g.mode = 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
    return true;
  }

  function offerShard(g) {
    panel = { title: 'THE SHARD', pages: SHARD_OFFER.slice(), page: 0, after: 'close', choice: true };
    lock = 0.24;
    padWas = {};
    if (g) g.mode = 'mirror';
    say('swing');
    return true;
  }

  function pageNext(g) {
    if (!panel) return false;
    if (panel.page < panel.pages.length - 1) {
      panel.page++;
      lock = 0.18;
      if (panel.title === 'THE MIRROR' && !quiet) rippleOn = panel.page >= DIALOGUE.length - 1;
      say(rippleOn ? 'cast' : 'swing');
      return true;
    }
    if (panel.choice) return acceptShard(g);
    if (panel.after === 'offer') { offerShard(g); return true; }
    closeAll(g);
    say('miss');
    return true;
  }

  function acceptShard(g) {
    if (!shardGiven) {
      shardGiven = true;
      keepShard();
      try { window.__journal && window.__journal.record && window.__journal.record('shattered-reflection'); } catch (e) { /* no journal */ }
      banner('SHATTERED REFLECTION', 'A PIECE OF THE MIRROR  ·  IT CHANGES NOTHING', '#bfe8ff');
      say('bossdie');
      try {
        spark(GAME.player.x + 8, GAME.player.y + 8, 18, '#bfe8ff', 120, 0.8);
        spark(GAME.player.x + 8, GAME.player.y + 8, 10, '#ffffff', 80, 0.5);
      } catch (e) { /* no world */ }
    }
    closeAll(g);
    return true;
  }

  function declineShard(g) {
    closeAll(g);
    banner('THE MIRROR', 'THE SHARD STAYS WHERE IT IS', '#bfe8ff');
    say('miss');
    return true;
  }

  function talk(g) {
    if (!room || !room.mirror) return false;
    const p = g.player;
    if (!met) {
      met = true;
      visits++;
      saveVisits();
      frozen = snapOf(p);
      resetOdd();
      chosenSecret = SECRETS[Math.floor(R() * SECRETS.length)];
      openPages(g, 'THE MIRROR', DIALOGUE.concat(['THE GLASS: "' + chosenSecret + '"']), 'offer');
      return true;
    }
    if (!secondDone) {
      secondDone = true;
      quiet = true;
      frozen = snapOf(p);
      resetOdd();
      openPages(g, 'THE MIRROR', RETURN, shardGiven ? 'close' : 'offer');
      return true;
    }
    if (!shardGiven) {
      openPages(g, 'THE MIRROR', ['The shard is still there, in the dust under the glass.'], 'offer');
      return true;
    }
    // the mirror has nothing left to say, and the knight has opinions
    if (R() < 0.5) {
      openPages(g, 'THE MIRROR', ['KNIGHT: "' + QUIPS[Math.floor(R() * QUIPS.length)] + '"'], 'close');
      return true;
    }
    banner('THE MIRROR', 'IT COPIES YOU. IT DOES NOT BLINK.', '#bfe8ff');
    say('miss');
    return true;
  }

  function prompt(g) {
    if (!room || !room.mirror || !g.player) return '';
    const cx = g.player.x + g.player.w / 2;
    if (cx < 120) return 'E  ·  LEAVE';
    if (Math.abs(cx - MIRROR_X) < 48) return 'E  ·  LOOK INTO THE MIRROR';
    return 'THE GLASS IS WATCHING';
  }

  function interact(g) {
    if (!room || !room.mirror || panel) return false;
    const cx = g.player.x + g.player.w / 2;
    if (Math.abs(cx - MIRROR_X) >= 48) return false;
    return talk(g);
  }

  // ---------------------------------------------------------------- the art
  function symbol(x, y, s, c) {
    rect(x - s, y, s * 2, 1, c);
    rect(x, y - s, 1, s * 2, c);
    rect(x - s * 0.6, y - s * 0.6, 1, 1, c);
    rect(x + s * 0.6, y + s * 0.6, 1, 1, c);
  }

  function candle(x, y, h) {
    const f = 2 + Math.sin(clock * 7 + x) * 1.2;
    rect(x - 1, y - h, 3, h, '#cfc7b8');
    rect(x - 1, y - h, 1, h, '#efe8da');
    ctx.globalAlpha = 0.9;
    rect(x - 1, y - h - f - 2, 3, f + 2, '#ffcf6a');
    rect(x, y - h - f - 1, 1, f, '#fff2c0');
    ctx.globalAlpha = 0.09 + Math.sin(clock * 5 + x) * 0.03;
    rect(x - 26, y - h - 34, 54, 46, '#ffcf6a');
    ctx.globalAlpha = 1;
  }

  // the knight in the glass: the real knight, drawn again
  function drawReflection(g) {
    if (!g || !g.player || !g.level) return;
    const p = g.player;
    const src = reflectionSource(g);
    if (!p || !src) return;
    if (p.dead) return;
    const rp = Object.assign({}, p, src, { x: 0, y: 0, dead: false, flash: 0, iframes: 0, ward: 0 });
    rp.t = src.t;
    if (odd.kind === 'attack' && !panel) {
      rp.state = 'attack';
      rp.t = (odd.t % 0.55) / 0.55 * (p.dur || 0.3);
      rp.dur = p.dur || 0.3;
      rp.attackType = p.attackType || 'light';
    }
    if (panel) { rp.state = 'idle'; rp.t = 0; rp.vx = 0; rp.onGround = true; }
    if (odd.kind === 'head' || odd.kind === 'smile' || odd.kind === 'stare' || panel) rp.face = 1;

    const pcx = p.x + p.w / 2;
    let cx = GLASS.x + GLASS.w / 2 + (pcx - MIRROR_X) * 0.3;
    if (odd.kind === 'wrong') cx += wrongShift() * odd.dir;
    cx = Math.max(GLASS.x + 26, Math.min(GLASS.x + GLASS.w - 26, cx));
    const baseY = FEET;
    const S = SCALE;
    lastPose = {
      state: rp.state, face: rp.face, w: rp.w, h: rp.h, scaled: S,
      helmet: (window.__helmets && window.__helmets.equipped) || null,
      weapon: (g.run && g.run.equipped && g.run.equipped.weapon && g.run.equipped.weapon.name) || null
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
    ctx.clip();

    // the glass itself: cold, dark and slightly blue
    const grd = ctx.createLinearGradient(0, GLASS.y, 0, GLASS.y + GLASS.h);
    grd.addColorStop(0, '#1b2b36');
    grd.addColorStop(0.55, '#101c25');
    grd.addColorStop(1, '#0a1219');
    ctx.fillStyle = grd;
    ctx.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);

    // a cold glow behind the figure, so the glass is not just a hole
    ctx.globalAlpha = 0.16 + Math.sin(clock * 1.1) * 0.04;
    rect(GLASS.x + 20, GLASS.y + 26, GLASS.w - 40, GLASS.h - 40, '#7fb8cc');
    ctx.globalAlpha = 1;

    ctx.translate(cx, baseY);
    ctx.scale(-S, S);
    ctx.translate(-(rp.w / 2), -(p.h || 26));
    ctx.globalAlpha = 0.97;
    drawPlayer(g, rp);
    ctx.globalAlpha = 1;

    // the face the real knight did not make
    if (panel || odd.kind === 'head' || odd.kind === 'stare' || odd.kind === 'smile') {
      const lift = Math.sin(clock * 1.6) * 0.3;
      const glow = panel ? 0.95 : 0.55 + Math.sin(clock * 9) * 0.25;
      ctx.globalAlpha = glow;
      rect(4, 3 + lift, 2, 2, '#dff6ff');
      rect(8, 3 + lift, 2, 2, '#dff6ff');
      if (odd.kind === 'smile') {
        ctx.globalAlpha = 0.85;
        rect(4, 6, 5, 1, '#e8dcd0');
        rect(5, 7, 3, 1, '#e8dcd0');
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // the hand on the inside of the glass
    if (rippleOn || panel) {
      const hx = GLASS.x + 96;
      const hy = GLASS.y + 96 + Math.sin(clock * 1.2) * 2;
      ctx.globalAlpha = 0.5;
      rect(hx - 4, hy, 3, 9, '#dfefff');
      rect(hx, hy - 2, 3, 11, '#dfefff');
      rect(hx + 4, hy, 3, 9, '#dfefff');
      ctx.globalAlpha = 1;
    }

    // ripples like water, when the glass is touched
    if (rippleOn) {
      const cxx = GLASS.x + 98, cyy = GLASS.y + 100;
      for (let i = 0; i < 4; i++) {
        const k = (rippleT * 0.55 + i * 0.25) % 1;
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.strokeStyle = '#cfeaff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cxx, cyy, 6 + k * 52, 8 + k * 62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // old cracks in the glass, and the sheen of the surface
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = '#9fc4d8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(GLASS.x + 120, GLASS.y + 18);
    ctx.lineTo(GLASS.x + 96, GLASS.y + 58);
    ctx.lineTo(GLASS.x + 108, GLASS.y + 92);
    ctx.moveTo(GLASS.x + 96, GLASS.y + 58);
    ctx.lineTo(GLASS.x + 62, GLASS.y + 70);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalAlpha = 0.06;
    rect(GLASS.x + 12, GLASS.y, 18, GLASS.h, '#ffffff');
    rect(GLASS.x + 44, GLASS.y, 6, GLASS.h, '#ffffff');
    ctx.globalAlpha = 1;

    // the glass is darker at its edges, so the reflection sits inside it
    const vg = ctx.createRadialGradient(GLASS.x + GLASS.w / 2, GLASS.y + GLASS.h / 2, 20, GLASS.x + GLASS.w / 2, GLASS.y + GLASS.h / 2, GLASS.w * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(GLASS.x, GLASS.y, GLASS.w, GLASS.h);
  }

  function drawFrame() {
    const fx = GLASS.x, fy = GLASS.y, fw = GLASS.w, fh = GLASS.h;
    const ox = 20, oy = 16;
    // the standing base
    rect(MIRROR_X - 98, GROUND - 18, 196, 18, '#1c2830');
    rect(MIRROR_X - 98, GROUND - 18, 196, 3, '#4b6070');
    rect(MIRROR_X - 82, GROUND - 32, 164, 14, '#26343e');
    rect(MIRROR_X - 82, GROUND - 32, 164, 2, '#63798a');
    // the frame: four bars only, so the glass stays open
    rect(fx - ox, fy - oy, fw + ox * 2, oy, '#2b3640');
    rect(fx - ox, fy - oy, fw + ox * 2, 3, '#6d8494');
    rect(fx - ox, fy + fh, fw + ox * 2, oy, '#232e37');
    rect(fx - ox, fy + fh, fw + ox * 2, 2, '#4c6070');
    rect(fx - ox, fy, ox, fh, '#2b3640');
    rect(fx - ox, fy, 3, fh, '#5a7181');
    rect(fx + fw, fy, ox, fh, '#222d36');
    rect(fx + fw + ox - 3, fy, 3, fh, '#141d24');
    // inner bevel that frames the glass
    rect(fx - 6, fy - 5, fw + 12, 4, '#7f97a7');
    rect(fx - 6, fy + fh + 1, fw + 12, 4, '#0c141a');
    rect(fx - 6, fy - 5, 4, fh + 10, '#5f7889');
    rect(fx + fw + 2, fy - 5, 4, fh + 10, '#0a1117');
    // carved columns on the sides
    for (const sx of [fx - ox + 5, fx + fw + ox - 11]) {
      rect(sx, fy + 4, 6, fh - 8, '#37474f');
      for (let i = 0; i < 7; i++) {
        const y = fy + 10 + i * 22;
        rect(sx - 1, y, 8, 3, '#546c7a');
        rect(sx + 1, y + 5, 4, 4, '#1e2b33');
      }
    }
    // the crest over it, with a cracked stone in it
    rect(MIRROR_X - 64, fy - oy - 20, 128, 20, '#2c3842');
    rect(MIRROR_X - 64, fy - oy - 20, 128, 3, '#6d8494');
    rect(MIRROR_X - 18, fy - oy - 32, 36, 12, '#36454f');
    rect(MIRROR_X - 18, fy - oy - 32, 36, 2, '#7a93a3');
    ctx.globalAlpha = 0.40 + Math.sin(clock * 1.6) * 0.16;
    rect(MIRROR_X - 8, fy - oy - 27, 16, 6, '#bfe8ff');
    ctx.globalAlpha = 1;
    rect(MIRROR_X - 2, fy - oy - 29, 1, 9, '#0c141a');
    // damage: a missing corner and a split in the wood
    rect(fx + fw + ox - 28, fy - oy, 28, 24, '#0a1015');
    rect(fx + fw + ox - 28, fy - oy, 28, 2, '#41545f');
    rect(fx + fw + ox - 22, fy - oy + 22, 18, 6, '#0a1015');
    // strange signs cut into the frame
    ctx.globalAlpha = 0.65 + Math.sin(clock * 1.1) * 0.15;
    symbol(fx - 10, fy + 40, 4, '#a8cfdf');
    symbol(fx - 10, fy + 96, 5, '#a8cfdf');
    symbol(fx + fw + 10, fy + 68, 4, '#a8cfdf');
    symbol(MIRROR_X - 30, fy - oy - 8, 3, '#a8cfdf');
    symbol(MIRROR_X + 30, fy - oy - 8, 3, '#a8cfdf');
    ctx.globalAlpha = 1;
  }

  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#070b10');
    grd.addColorStop(0.6, '#101821');
    grd.addColorStop(1, '#06090d');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);

    // the dark stone wall
    for (let y = 40; y < 270; y += 24) {
      for (let x = -20; x < WIDTH + 40; x += 52) {
        const off = ((y / 24) | 0) % 2 ? 26 : 0;
        rect(x + off, y, 48, 20, '#1b242c');
        rect(x + off, y, 48, 1, '#2c3a44');
        rect(x + off, y + 19, 48, 1, '#0d141a');
      }
    }
    // an alcove for the mirror
    rect(MIRROR_X - 130, 56, 260, GROUND - 56, '#111921');
    rect(MIRROR_X - 130, 56, 260, 3, '#2a3a45');
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.25 + Math.sin(clock * 1.3 + i) * 0.1;
      symbol(210 + i * 148, 96 + (i % 2) * 30, 5, '#5c7a8a');
      ctx.globalAlpha = 1;
    }
    // an arch of pale stones over the glass
    for (let i = 0; i < 13; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      const x = MIRROR_X + Math.cos(a) * 118;
      const y = 142 + Math.sin(a) * 96;
      rect(x - 11, y - 6, 22, 12, i % 2 ? '#33434e' : '#27353f');
      rect(x - 11, y - 6, 22, 2, '#506775');
    }
    // chains and charms on the wall
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 190;
      rect(x, 0, 1, 46 + (i % 2) * 20, '#2a3a44');
      rect(x - 3, 46 + (i % 2) * 20, 7, 7, '#7f97a4');
      ctx.globalAlpha = 0.18 + Math.sin(clock * 1.8 + i) * 0.08;
      rect(x - 6, 44 + (i % 2) * 20, 13, 11, '#bfe8ff');
      ctx.globalAlpha = 1;
    }
    // the dusty floor: no footprints at all
    rect(0, GROUND - 6, WIDTH, 8, '#1a232b');
    rect(0, GROUND - 2, WIDTH, 2, '#243039');
    for (let i = 0; i < 26; i++) {
      const x = (i * 97 + 40) % WIDTH;
      ctx.globalAlpha = 0.10 + Math.sin(clock * 0.7 + i) * 0.04;
      rect(x, GROUND - 10 + (i % 3) * 2, 26 + (i % 5) * 8, 1, '#8fa7b4');
      ctx.globalAlpha = 1;
    }
    // candles on the floor around the mirror
    for (const c of candles) candle(c.x, GROUND - 2, c.h);
    // the mirror: the glass and the reflection first, then the frame over it
    drawReflection(g);
    drawFrame();
    // dust in the air
    for (const m of motes) {
      const x = m.x + Math.sin(clock * 0.4 * m.s + m.p) * 18;
      const y = m.y + Math.cos(clock * 0.3 * m.s + m.p) * 12;
      ctx.globalAlpha = 0.22 + 0.22 * Math.sin(clock * 1.6 + m.p);
      rect(x, y, 1, 1, '#dff2ff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawFront(g) {
    const x = MIRROR_X - Math.round(g.cam.x);
    // the cold light of the glass on the floor
    ctx.globalAlpha = 0.10 + Math.sin(clock * 1.8) * 0.03;
    rect(x - 70, GROUND - 8, 140, 8, '#bfe8ff');
    ctx.globalAlpha = 1;
    // now and then the room breathes
    if (rippleOn) {
      ctx.globalAlpha = 0.08 + Math.sin(clock * 6) * 0.03;
      rect(x - 110, 60, 220, 230, '#bfe8ff');
      ctx.globalAlpha = 1;
    }
  }

  // the shard, worn on the chest once it is taken
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead || !shardOwned()) return;
    if (p.iframes > 0 && p.flash <= 0 && Math.floor(g.time * 26) % 2 === 0) return;
    if (p.flash > 0) return;
    const x = Math.round(p.x) + (p.face > 0 ? 0 : p.w);
    ctx.save();
    ctx.translate(x, Math.round(p.y));
    ctx.scale(p.face, 1);
    // a small angular shard at the collar
    rect(5, 11, 3, 4, '#cfeaff');
    rect(6, 12, 1, 2, '#ffffff');
    ctx.globalAlpha = 0.30 + 0.15 * Math.sin((g.time || 0) * 2.4);
    rect(4, 10, 5, 6, '#8fd4ff');
    ctx.globalAlpha = 1;
    // and a faint distortion that comes and goes
    const k = Math.sin((g.time || 0) * 0.9);
    if (k > 0.86) {
      ctx.globalAlpha = 0.18;
      rect(-4, 2, 18, 24, '#9fe8ff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  // ---------------------------------------------------------------- the panel
  function drawPanel() {
    const PW = 520, PH = 168, PX = Math.round((W - PW) / 2), PY = 88;
    rect(0, 0, W, H, 'rgba(3,7,10,0.68)');
    rect(PX, PY, PW, PH, 'rgba(7,15,21,0.97)');
    rect(PX, PY, PW, 1, '#bfe8ff');
    rect(PX, PY + PH - 1, PW, 1, '#bfe8ff');
    rect(PX, PY, 1, PH, '#bfe8ff');
    rect(PX + PW - 1, PY, 1, PH, '#6c97ab');
    text(panel.title, PX + 16, PY + 13, 9, '#bfe8ff');
    text('THE OTHER KNIGHT', PX + PW - 16, PY + 15, 5, '#5c7a8a', 'right');
    const page = panel.pages[panel.page] || '';
    const lines = wrap(page, PW - 40, 8);
    for (let i = 0; i < lines.length && i < 6; i++) {
      text(lines[i], PX + 18, PY + 42 + i * 17, 8, '#e8f6ff');
    }
    if (panel.choice && panel.page === panel.pages.length - 1) {
      text('E / A  TAKE IT', PX + 18, PY + PH - 26, 7, '#ffd76a');
      text('ESC / B  LEAVE IT', PX + PW - 18, PY + PH - 26, 7, '#7f97a4', 'right');
    } else {
      text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#5c7a8a', 'right');
      text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#7f97a4');
    }
  }

  function readPanel(g) {
    const pad = window.__pad && window.__pad.state;
    if (pad) {
      const edge = k => { const v = !!pad[k]; const out = v && !padWas[k]; padWas[k] = v; return out; };
      if (edge('jump')) just.Enter = true;
      if (edge('roll')) just.Escape = true;
      if (edge('up')) just.ArrowUp = true;
      if (edge('down')) just.ArrowDown = true;
    }
    if (lock > 0) return;
    if (just.Escape || just.KeyQ) {
      if (panel && panel.choice) declineShard(g);
      else closeAll(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (just.Enter || just.Space || just.KeyE) {
      pageNext(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'mirror' && panel) {
      clock += dt;
      if (lock > 0) lock = Math.max(0, lock - dt);
      if (rippleOn) rippleT += dt;
      readPanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (g && panel) { panel = null; if (g.mode === 'mirror') g.mode = 'play'; }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (g.mode === 'play' && inRoom()) frame(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (g.mode === 'mirror' && panel) drawPanel();
  };

  // ---------------------------------------------------------------- the hook
  loadVisits();
  window.__mirror = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return inRoom(); },
    get room() { return room ? { mirror: true, seen: true } : null; },
    get met() { return met; },
    get visits() { return visits; },
    get panic() { return false; },
    get tension() { return tension; },
    get oddCount() { return oddCount; },
    get odd() { return { kind: odd.kind, t: odd.t, dur: odd.dur }; },
    get kinds() { return ['delay', 'wrong', 'head', 'attack', 'smile', 'stare']; },
    get secrets() { return SECRETS.slice(); },
    get quips() { return QUIPS.slice(); },
    get dialogue() { return DIALOGUE.slice(); },
    get returning() { return RETURN.slice(); },
    get shard() { return shardOwned(); },
    get shardGiven() { return shardGiven; },
    get quiet() { return quiet; },
    get panel() {
      return panel ? { title: panel.title, page: panel.page, pages: panel.pages.slice(), choice: panel.choice, after: panel.after } : null;
    },
    get promptText() { return prompt(GAME); },
    get reflection() { return reflectionInfo(GAME); },
    get pose() { return lastPose ? Object.assign({}, lastPose) : null; },
    get secret() { return chosenSecret; },
    get history() { return history.length; },
    roll: () => roll(),
    level: (g) => level(g || GAME),
    begin: (g, r) => begin(g || GAME, r || { mirror: true }),
    stop: () => stop(),
    start: () => start(),
    force: () => { force = true; return true; },
    prompt: () => prompt(GAME),
    interact: () => interact(GAME),
    talk: () => talk(GAME),
    next: () => pageNext(GAME),
    closePanel: () => closeAll(GAME),
    behave: (k) => behave(k),
    settle: () => { quiet = true; resetOdd(); return true; },
    read: () => SECRETS[Math.floor(R() * SECRETS.length)],
    accept: () => acceptShard(GAME),
    decline: () => declineShard(GAME),
    give: () => { shardGiven = true; keepShard(); try { window.__journal.record('shattered-reflection'); } catch (e) { /* none */ } return true; },
    frame: (dt) => frame(GAME, dt || 1 / 60),
    drawBg: (g) => drawBg(g || GAME),
    drawFront: (g) => drawFront(g || GAME),
    resetVisits: () => { visits = 0; saveVisits(); return true; },
    allowance: () => true
  };
})();
