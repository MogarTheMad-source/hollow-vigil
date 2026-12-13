/* Hollow Vigil: THE DEVELOPER'S ROOM.

   One room in a thousand is not a room at all. The crack in the wall opens on
   the back stage of the world: platforms that lead nowhere, a knight hanging
   upside down, a creature that was never finished loading, a fish with
   opinions, and notes from whoever is building all of this.

   Nothing here fights, pays or gates progress. The room is a secret room and
   it leaves through the secret room door: the level, the enemies, the camera
   and the exact spot come back untouched. The strange look is drawn by this
   file on purpose. No real asset is missing. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.001;        // one room in a thousand
  const GRAV_TIME = 6;         // seconds the red button keeps gravity broken

  // where the furniture stands. The room is 760 wide and the floor is at 300.
  const BUTTON_X = 212;
  const FLOAT_X = 352;
  const FLOAT_Y = 112;
  const DESK_X = 470;
  const FISH_X = 566;
  const DRAGON_X = 640;
  const DOOR_X = 700;

  const FISH_LINES = [
    'KNIGHT: "...You."',
    'FISH: "Indeed."',
    'KNIGHT: "I knew I would find you again."',
    'FISH: "Life has many doors."',
    'KNIGHT: "Please stop saying that."',
    'FISH: "The doors are many."',
    'KNIGHT: "I am leaving."'
  ];

  const NOTES = [
    'Current priorities: More bosses. More events. More problems.',
    'Why does the fish keep appearing?',
    'TODO: finish this creature. TODO: finish that creature. TODO: finish everything.',
    'The Knight was never meant to see this. Delete the debug door before ship. — D.',
    'Someone should probably clean this room.'
  ];

  // fixed in the air on purpose, so they are found by walking, not thrown at
  // the screen. A few of them flicker like an old cathode tube.
  // five rows, two or three fragments each: no two ever print on top of one another
  const MESSAGES = [
    { x: 300, y: 152, s: 6, t: 'YOU WERE NOT SUPPOSED TO FIND THIS.', flick: false },
    { x: 600, y: 152, s: 6, t: 'ERROR: REALITY NOT FOUND.', flick: false },
    { x: 206, y: 178, s: 6, t: 'TODO: FINISH THIS CREATURE.', flick: false },
    { x: 420, y: 178, s: 5, t: 'PLEASE DO NOT TOUCH THE FLOATING CUBE.', flick: false },
    { x: 146, y: 204, s: 6, t: 'THE KNIGHT WAS NEVER MEANT TO SEE THIS.', flick: true },
    { x: 420, y: 204, s: 5, t: '400 EVENTS? SERIOUSLY?', flick: false },
    { x: 600, y: 204, s: 6, t: 'WHY IS THIS ROOM ACCESSIBLE?', flick: true },
    { x: 150, y: 220, s: 6, t: 'THIS FEATURE IS STILL BEING WORKED ON.', flick: true },
    { x: 400, y: 230, s: 5, t: 'SOMEONE SHOULD PROBABLY CLEAN THIS ROOM.', flick: false },
    { x: 590, y: 230, s: 6, t: 'WHO PUT A FISH IN HERE?', flick: true }
  ];

  const REACTIONS = [
    "I DON'T THINK I'M SUPPOSED TO BE HERE.",
    'WHAT IN THE ACTUAL HELL IS THIS PLACE?',
    'IS THAT A FLOATING SWORD?',
    'WHO DESIGNED THIS?',
    "I'M BEGINNING TO QUESTION REALITY.",
    'I RECOGNIZE THAT FISH.',
    "I'M NOT TOUCHING THAT.",
    "ACTUALLY, I'M ABSOLUTELY TOUCHING THAT."
  ];

  let force = false;           // developer testing: the next room is this one
  let seen = false;            // the journal has a page for this
  let room = null;             // the room record from js/secret.js
  let clock = 0;               // art clock, runs while the room is open
  let bubbles = [];            // { who, text, t }
  let panel = null;            // { title, pages, page } while reading
  let lock = 0;                // short guard after every panel key
  let grav = 0;                // seconds of broken gravity left
  let parts = [];              // harmless floating bits
  let breathT = 0;             // the dragon's next puff
  let quipT = 0;               // the knight's next remark
  let chatT = 0;               // the next unfinished creature remark
  let cube = { x: 396, y: 150, t: 0, gone: false };
  let ph = { x: 300, dir: 1 };  // The Placeholder
  let mt = { x: 380, dir: 1, blink: 0, gone: 0 };  // The Missing Texture
  const CUBE_SPOTS = [[156, 168], [404, 128], [520, 176], [686, 210]];

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#8fe8ff' };
  }

  // ---------------------------------------------------------------- the roll
  function roll() {
    if (force) { force = false; return true; }
    return R() < ngChance(CHANCE);
  }

  function inRoom() {
    const s = window.__secret;
    return !!(s && s.active);
  }

  function begin(g, r) {
    room = r || null;
    bubbles = [];
    panel = null;
    parts = [];
    grav = 0;
    clock = 0;
    lock = 0;
    breathT = 1.4;
    quipT = 1.1;
    chatT = 5;
    cube = { x: 396, y: 150, t: 0, gone: false };
    ph = { x: 300, dir: 1 };
    mt = { x: 380, dir: 1, blink: 0, gone: 0 };
    if (room) room.dev = true;
    seen = true;
    // the room has no stone: it is not built yet. Recolour this level only;
    // the room is thrown away on the way out, so nothing else is touched.
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#232a44';
      def.stoneDark = '#151a2c';
      def.top = '#3f4c78';
      def.far = '#0e1220';
      def.mid = '#141a2c';
    }
    try { window.__journal && window.__journal.record && window.__journal.record('devroom', true); } catch (e) { /* no journal */ }
    say('level');
    return true;
  }

  function stop() {
    room = null;
    panel = null;
    bubbles = [];
    parts = [];
    grav = 0;
    lock = 0;
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ---------------------------------------------------------------- bubbles
  function bubble(who, text, t) {
    for (const b of bubbles) if (b.who === who) { b.text = text; b.t = t || 3.4; return; }
    bubbles.push({ who: who, text: text, t: t || 3.4 });
  }

  function bubblePos(g) {
    const gy = g.level.groundY;
    const p = g.player;
    const px = p ? p.x + p.w / 2 : 200;
    return {
      knight: { x: px, y: p ? p.y - 22 : gy - 60 },
      fish: { x: FISH_X, y: gy - 58 },
      placeholder: { x: ph.x, y: gy - 56 },
      missing: { x: mt.x, y: gy - 52 },
      dragon: { x: DRAGON_X, y: gy - 62 },
      floating: { x: FLOAT_X, y: FLOAT_Y - 34 },
      cube: { x: cube.x, y: cube.y - 22 }
    };
  }

  // ---------------------------------------------------------------- panels
  function openPanel(g, title, pages) {
    panel = { title: title, pages: pages.slice(), page: 0 };
    lock = 0.22;
    if (g) g.mode = 'devroom';
    say('pickup');
    return true;
  }

  function closePanel(g) {
    panel = null;
    if (g && g.mode === 'devroom') g.mode = 'play';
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
    } else closePanel(g);
    return true;
  }

  // ---------------------------------------------------------------- objects
  function lift(phase) {
    if (grav <= 0) return 0;
    const p = 1 - grav / GRAV_TIME;
    return Math.sin(Math.PI * p) * (20 + (phase % 4) * 6);
  }

  function puff(x, y, n, colors) {
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x, y: y,
        vx: (R() - 0.5) * 46,
        vy: -12 - R() * 34,
        t: 1.1 + R() * 0.9,
        life: 2,
        c: colors[(i % colors.length)],
        s: 1 + (i % 2)
      });
    }
  }

  function pressButton(g) {
    if (grav > 0) {
      banner('THE BUTTON', 'IT IS ALREADY PRESSED. GRAVITY IS STILL PROTESTING.', '#ff5a4a');
      say('miss');
      return true;
    }
    grav = GRAV_TIME;
    if (room) room.pressed = (room.pressed || 0) + 1;
    banner('DO NOT PRESS', 'GRAVITY: TEMPORARILY A SUGGESTION', '#ff5a4a');
    bubble('knight', REACTIONS[7], 3.8);
    puff(BUTTON_X, g.level.groundY - 30, 16, ['#ff5a4a', '#ffd76a', '#8fe8ff']);
    say('bossdie');
    return true;
  }

  function touchCube(g) {
    if (cube.gone) return false;
    cube.gone = true;
    cube.t = 1.1;
    puff(cube.x, cube.y, 12, ['#8fe8ff', '#d8faff', '#ff8af5']);
    bubble('knight', 'IT WAS RIGHT THERE.', 2.8);
    say('miss');
    return true;
  }

  function act(g, id) {
    if (!g || !room || !room.dev) return false;
    if (panel) return false;
    if (id === 'fish') {
      room.fishMet = true;
      openPanel(g, 'THE FISH', FISH_LINES);
      return true;
    }
    if (id === 'desk') {
      room.deskRead = true;
      openPanel(g, "THE DEVELOPER'S DESK", NOTES);
      return true;
    }
    if (id === 'button') return pressButton(g);
    if (id === 'door') {
      room.doorTried = true;
      banner('DESTINATION NOT IMPLEMENTED', 'THE DOOR HAS NO OTHER SIDE', '#8fe8ff');
      bubble('knight', 'FIGURES.', 3);
      say('miss');
      return true;
    }
    if (id === 'cube') return touchCube(g);
    if (id === 'placeholder') {
      bubble('placeholder', 'CREATURE NOT FOUND.', 3.4);
      bubble('knight', "I'M NOT TOUCHING THAT.", 3.4);
      say('swing');
      return true;
    }
    if (id === 'dragon') {
      puff(DRAGON_X + 22, g.level.groundY - 34, 10, ['#ff8af5', '#8fffc8', '#ffd76a']);
      bubble('dragon', '...HRRK.', 2.8);
      say('swing');
      return true;
    }
    if (id === 'missing') {
      mt.blink = 0.5;
      mt.gone = 0.5;
      bubble('missing', 'ERROR: TEXTURE NOT FOUND.', 3);
      say('miss');
      return true;
    }
    if (id === 'floating') {
      bubble('floating', "I'M FINE. I'M FINE. I'M FINE.", 3.2);
      bubble('knight', 'IS THAT A FLOATING... ME?', 3.2);
      say('swing');
      return true;
    }
    return false;
  }

  function targets() {
    return [
      { id: 'button', x: BUTTON_X, r: 34 },
      { id: 'floating', x: FLOAT_X, r: 50 },
      { id: 'desk', x: DESK_X, r: 48 },
      { id: 'fish', x: FISH_X, r: 38 },
      { id: 'dragon', x: DRAGON_X, r: 48 },
      { id: 'door', x: DOOR_X + 22, r: 40 },
      { id: 'cube', x: cube.x, r: 30 },
      { id: 'placeholder', x: ph.x, r: 28 },
      { id: 'missing', x: mt.x, r: 28 }
    ];
  }

  function nearest(g) {
    if (!g.player) return null;
    const px = g.player.x + g.player.w / 2;
    let best = null, bestD = 1e9;
    for (const t of targets()) {
      const d = Math.abs(t.x - px);
      if (d <= t.r && d < bestD) { best = t; bestD = d; }
    }
    return best;
  }

  const LABEL = {
    button: 'PRESS THE BIG RED BUTTON',
    floating: 'LOOK UP AT THE FLOATING KNIGHT',
    desk: "READ THE DEVELOPER'S NOTES",
    fish: 'TALK TO THE FISH',
    dragon: 'LOOK AT THE UNFINISHED DRAGON',
    door: 'TRY THE UNFINISHED DOOR',
    cube: 'TOUCH THE SUSPICIOUS CUBE',
    placeholder: 'INSPECT THE PLACEHOLDER',
    missing: 'LOOK AT THE MISSING TEXTURE'
  };

  function prompt(g) {
    if (!room || !room.dev || !g.player) return '';
    const px = g.player.x + g.player.w / 2;
    if (px < 120) return 'E  ·  LEAVE';
    const t = nearest(g);
    if (t) return 'E  ·  ' + LABEL[t.id];
    return 'E  ·  INSPECT WHAT IS CLOSE  ·  THE DOOR IS BEHIND YOU';
  }

  function interact(g) {
    if (!room || !room.dev) return false;
    if (panel) return false;
    const t = nearest(g);
    if (!t) return false;
    return act(g, t.id);
  }

  // ---------------------------------------------------------------- art bits
  function withCam(g, fn) {
    const camX = g.cam.x || 0;
    ctx.save();
    ctx.translate(-Math.round(camX), 0);
    fn();
    ctx.restore();
  }

  function sword(x, y, tint, ang) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang || 0);
    rect(-1, -15, 2, 19, '#c8d2e2');
    rect(-1, -15, 1, 19, '#eef4ff');
    rect(-5, 4, 10, 2, tint || '#e8bd63');
    rect(-1, 6, 2, 6, '#5a4632');
    rect(-2, 11, 4, 2, '#8a6a3a');
    ctx.restore();
  }

  function helmet(x, y) {
    rect(x - 8, y - 6, 16, 12, '#b8c2d8');
    rect(x - 8, y - 6, 16, 2, '#d8e0f0');
    rect(x - 6, y - 2, 12, 3, '#1a1c22');
    rect(x - 8, y + 5, 16, 2, '#8a94ac');
    ctx.globalAlpha = 0.25;
    rect(x - 3, y + 8, 6, 4, '#8fe8ff');
    ctx.globalAlpha = 1;
  }

  function shield(x, y) {
    rect(x - 9, y - 8, 18, 12, '#3f4c78');
    rect(x - 7, y + 4, 14, 4, '#3f4c78');
    rect(x - 5, y + 8, 10, 3, '#3f4c78');
    rect(x - 9, y - 8, 18, 2, '#5a6a9a');
    rect(x - 1, y - 6, 2, 12, '#8fe8ff');
    rect(x - 5, y - 2, 10, 2, '#8fe8ff');
  }

  // two things that have no business being in the room, which is the point
  function duck(x, y) {
    const b = Math.sin(clock * 2.2 + x) * 1.5 - lift(2);
    rect(x - 5, y - 6 + b, 10, 6, '#ffd76a');
    rect(x - 5, y - 9 + b, 6, 4, '#ffe9a8');
    rect(x + 4, y - 7 + b, 3, 2, '#ff9a3a');
    rect(x + 2, y - 8 + b, 1, 1, '#1a1a22');
  }

  function officeChair(x, y) {
    const b = Math.sin(clock * 0.9) * 3 - lift(1);
    rect(x - 9, y - 12 + b, 18, 8, '#3a3f52');
    rect(x - 9, y - 12 + b, 18, 2, '#5a6280');
    rect(x - 2, y - 4 + b, 4, 8, '#2a2f40');
    rect(x - 8, y + 4 + b, 16, 2, '#23283a');
    rect(x - 8, y - 26 + b, 4, 14, '#3a3f52');
    rect(x - 8, y - 26 + b, 9, 3, '#4a5170');
    for (let i = 0; i < 3; i++) rect(x - 8 + i * 6, y + 6 + b, 2, 2, '#5a6280');
  }

  function glowy(x, y, c) {
    const a = 0.45 + Math.sin(clock * 2.4 + x * 0.1) * 0.25;
    ctx.globalAlpha = a;
    rect(x - 5, y - 5, 10, 10, c);
    rect(x - 3, y - 3, 6, 6, '#ffffff');
    ctx.globalAlpha = a * 0.3;
    rect(x - 12, y - 12, 24, 24, c);
    ctx.globalAlpha = 1;
  }

  function platform(x, y, w) {
    rect(x, y, w, 4, '#232a44');
    rect(x, y, w, 1, '#3f4c78');
    for (let i = 4; i < w; i += 10) rect(x + i, y + 4, 4, 1, 'rgba(140,180,240,0.18)');
  }

  function drawWireTree(x, gy) {
    for (let i = 0; i < 8; i++) rect(x - 1, gy - 6 - i * 7, 3, 4, '#3f4c78');
    rect(x - 18, gy - 66, 36, 1, '#3f4c78');
    rect(x - 14, gy - 74, 28, 1, '#3f4c78');
    rect(x - 18, gy - 66, 1, 10, '#3f4c78');
    rect(x + 17, gy - 66, 1, 10, '#3f4c78');
    rect(x - 14, gy - 74, 1, 8, '#3f4c78');
    rect(x + 13, gy - 74, 1, 8, '#3f4c78');
    text('TREE_03  ·  40%', x, gy - 86, 4, '#4a5a78', 'center');
  }

  function drawButton(g) {
    const gy = g.level.groundY;
    const x = BUTTON_X;
    rect(x - 18, gy - 14, 36, 14, '#232a44');
    rect(x - 18, gy - 14, 36, 2, '#3f4c78');
    const down = grav > 0 ? 2 : 0;
    rect(x - 11, gy - 22 + down, 22, 9, '#8a1f18');
    rect(x - 11, gy - 24 + down, 22, 3, '#ff4a3a');
    rect(x - 8, gy - 26 + down, 16, 2, '#ff8a6a');
    ctx.globalAlpha = 0.12 + (grav > 0 ? 0.18 : 0) + Math.sin(clock * 3) * 0.04;
    rect(x - 22, gy - 34, 44, 22, '#ff3d2a');
    ctx.globalAlpha = 1;
    // the warning, on its own stick
    rect(x - 1, gy - 44, 2, 6, '#4a3a2a');
    rect(x - 26, gy - 64, 52, 20, '#e8e0cc');
    rect(x - 26, gy - 64, 52, 1, '#ffffff');
    text('DO NOT', x, gy - 62, 6, '#8a1f18', 'center');
    text('PRESS', x, gy - 54, 6, '#8a1f18', 'center');
    if (grav > 0) text('...TOO LATE.', x, gy - 38, 4, '#ff9a8a', 'center');
  }

  function drawDesk(g) {
    const gy = g.level.groundY;
    const x = DESK_X;
    rect(x - 30, gy - 26, 60, 5, '#4a3a2a');
    rect(x - 30, gy - 26, 60, 1, '#6a5436');
    rect(x - 27, gy - 21, 4, 21, '#33261a');
    rect(x + 23, gy - 21, 4, 21, '#33261a');
    rect(x - 12, gy - 20, 24, 8, '#3f2e1e');
    rect(x - 2, gy - 17, 4, 2, '#8a6a3a');
    // papers and an open journal
    rect(x - 26, gy - 28, 14, 3, '#d8d0b8');
    rect(x - 22, gy - 31, 10, 3, '#c8c0a8');
    rect(x + 14, gy - 30, 18, 5, '#6a2a2a');
    rect(x + 15, gy - 31, 16, 4, '#e8e0cc');
    // a paperweight: an unfinished cube on a stand
    rect(x + 1, gy - 34, 8, 7, '#2a3350');
    rect(x + 2, gy - 36, 6, 5, 'rgba(140,220,240,0.35)');
    rect(x + 1, gy - 27, 8, 2, '#5a6a84');
    // a sticky note and two dead paper balls
    rect(x - 38, gy - 48, 14, 14, '#e8d76a');
    rect(x - 38, gy - 48, 14, 1, '#fff2a8');
    text('TODO', x - 31, gy - 44, 4, '#3a3220', 'center');
    rect(x - 44, gy - 4, 5, 4, '#c8c0a8');
    rect(x + 34, gy - 3, 4, 3, '#c8c0a8');
    text('DESK.PREFAB', x, gy - 56, 4, '#4a5a78', 'center');
  }

  function drawFish(g) {
    const gy = g.level.groundY;
    const px = FISH_X;
    // a plinth with a brass plate: ridiculous enough
    rect(px - 16, gy - 16, 32, 16, '#232a44');
    rect(px - 16, gy - 16, 32, 2, '#3f4c78');
    rect(px - 12, gy - 12, 24, 8, '#151a2c');
    text('FISH', px, gy - 11, 5, '#8fa6c8', 'center');
    // the bowl, floating a little when the button is pressed
    const by = gy - 32 - lift(3);
    rect(px - 13, by - 8, 26, 20, 'rgba(140,220,240,0.13)');
    rect(px - 13, by - 8, 26, 1, 'rgba(200,240,255,0.45)');
    rect(px - 13, by + 10, 26, 1, 'rgba(140,220,240,0.25)');
    rect(px - 13, by, 26, 1, 'rgba(160,235,255,0.30)');
    // the fish turns to watch the knight
    const face = (g.player && (g.player.x + g.player.w / 2) > px) ? 1 : -1;
    const fx = px, fy = by + 3 + Math.sin(clock * 3) * 1;
    const wig = Math.sin(clock * 7) * 1;
    rect(fx - face * 9, fy - 2 + wig, 4, 5, '#7fd8f0');
    rect(fx - face * 12, fy - 1 + wig, 3, 3, '#7fd8f0');
    rect(fx - 6, fy - 3, 12, 6, '#a8ecff');
    rect(fx - 6, fy - 3, 12, 1, '#e0f9ff');
    rect(fx - 1, fy - 5, 3, 2, '#8fdff4');
    const ex = fx + face * 3;
    const blink = (clock % 5.2) < 0.16;
    if (blink) rect(ex - 1, fy - 1, 3, 1, '#0a1018');
    else {
      rect(ex, fy - 2, 2, 2, '#0a1018');
      rect(ex, fy - 2, 1, 1, '#d8faff');
    }
    // one bubble going up, forever
    const bt = (clock * 7) % 12;
    rect(px + 8, by + 6 - bt, 2, 2, 'rgba(200,240,255,0.5)');
  }

  function drawDoor(g) {
    const gy = g.level.groundY;
    const x = DOOR_X, w = 44, h = 66, y = gy - h - lift(1) * 0.4;
    for (let i = 0; i < h; i += 8) { rect(x, y + i, 2, 4, '#6fa8d8'); rect(x + w - 2, y + i, 2, 4, '#6fa8d8'); }
    for (let i = 0; i < w; i += 8) { rect(x + i, y, 4, 2, '#6fa8d8'); rect(x + i, y + h - 2, 4, 2, '#6fa8d8'); }
    rect(x + 4, y + 4, w - 8, h - 8, 'rgba(6,8,16,0.82)');
    rect(x + w - 12, y + 30, 3, 3, '#e8bd63');
    // left aligned: the room ends just past this door, so centred would clip
    text('DESTINATION NOT IMPLEMENTED', x - 62, y - 14, 5, '#c86a5a');
    text('DOOR_02.PREFAB', x - 30, y - 5, 4, '#4a5a78');
  }

  function drawPlaceholder(g) {
    const gy = g.level.groundY;
    const x = Math.round(ph.x);
    const bob = Math.sin(clock * 2.4) * 1;
    // one arm is there. the other is still a wireframe.
    rect(x - 12, gy - 28 + bob, 4, 16, '#9aa0aa');
    rect(x + 9, gy - 28 + bob, 1, 16, '#5a6070');
    rect(x + 9, gy - 20 + bob, 4, 1, '#5a6070');
    rect(x - 8, gy - 30 + bob, 16, 30, '#9aa0aa');
    rect(x - 8, gy - 30 + bob, 16, 1, '#c0c6d0');
    rect(x - 7, gy - 42 + bob, 14, 13, '#b8bec8');
    rect(x - 3, gy - 38 + bob, 2, 2, '#2a2e36');
    rect(x + 2, gy - 38 + bob, 2, 2, '#2a2e36');
    rect(x - 8, gy - 4, 6, 4, '#7f8590');
    rect(x + 2, gy - 4, 6, 4, '#7f8590');
    text('?', x, gy - 52 + bob, 6, '#cfd6e1', 'center');
  }

  function drawMissing(g) {
    if (mt.gone > 0) return;
    const gy = g.level.groundY;
    const x = Math.round(mt.x);
    const bob = Math.sin(clock * 5) * 1;
    ctx.globalAlpha = 0.72 + Math.sin(clock * 9) * 0.18;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 5; j++) {
        if ((i + j) % 2) continue;
        rect(x - 10 + i * 5, gy - 30 + bob + j * 6, 5, 6, '#ff3df0');
      }
    }
    ctx.globalAlpha = 1;
    rect(x - 10, gy - 30 + bob, 20, 30, 'rgba(0,0,0,0)');
    rect(x - 2, gy - 40 + bob, 1, 10, '#5a6070');
    rect(x + 2, gy - 40 + bob, 1, 10, '#5a6070');
    text('MISSING', x, gy - 52 + bob, 4, '#ff8af5', 'center');
  }

  function drawDragon(g) {
    const gy = g.level.groundY;
    const x = DRAGON_X;
    platform(x - 28, gy - 8, 56);
    const bob = Math.sin(clock * 1.6) * 1.5 - lift(2);
    const y = gy - 8 + bob;
    // body, head: green and purple. one wing is finished, the other is ticks.
    rect(x - 16, y - 22, 30, 18, '#3f7a4a');
    rect(x - 16, y - 22, 30, 2, '#5aa064');
    rect(x - 14, y - 18, 8, 3, '#2f5a3a');
    rect(x + 10, y - 30, 14, 12, '#7a4aa0');
    rect(x + 20, y - 27, 6, 4, '#7a4aa0');
    rect(x + 13, y - 27, 2, 2, '#ffe45a');
    rect(x + 19, y - 22, 5, 1, '#3a1e50');
    rect(x - 14, y - 34, 12, 12, '#5aa064');
    rect(x - 34, y - 32, 1, 14, '#5a6070');
    rect(x - 34, y - 32, 12, 1, '#5a6070');
    rect(x - 22, y - 24, 1, 10, '#5a6070');
    rect(x - 10, y - 4, 4, 4, '#3f7a4a');
    rect(x + 2, y - 4, 4, 4, '#3f7a4a');
    text('ANIMATION: 34%', x, y + 3, 4, '#6f7f9f', 'center');
  }

  function drawFloatingKnight(g) {
    const x = FLOAT_X;
    const y = FLOAT_Y - lift(1) + Math.sin(clock * 1.1) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI + Math.sin(clock * 0.45) * 0.28);
    rect(-9, -18, 18, 22, '#9aa4bc');
    rect(-9, -18, 18, 2, '#c8d2e2');
    rect(-10, -28, 20, 11, '#b8c2d8');
    rect(-6, -26, 12, 3, '#1a1c22');
    rect(-6, 4, 7, 8, '#8a94ac');
    rect(1, 4, 7, 8, '#8a94ac');
    rect(10, -12, 3, 16, '#c8d2e2');
    rect(-13, -12, 3, 10, '#8a94ac');
    ctx.restore();
    for (let i = 0; i < 7; i++) rect(x - 1, y - 44 - i * 7, 2, 3, 'rgba(140,180,240,0.22)');
    text('KNIGHT_CLONE_07', x, y - 54, 4, '#4a5a78', 'center');
  }

  function drawCube(g) {
    if (cube.gone) return;
    const x = Math.round(cube.x);
    const y = Math.round(cube.y - lift(0));
    const a = 0.6 + Math.sin(clock * 2.2) * 0.2;
    ctx.globalAlpha = a;
    rect(x - 9, y - 9, 18, 18, 'rgba(120,230,255,0.22)');
    rect(x - 9, y - 9, 18, 1, '#8fe8ff');
    rect(x - 9, y + 8, 18, 1, '#8fe8ff');
    rect(x - 9, y - 9, 1, 18, '#8fe8ff');
    rect(x + 8, y - 9, 1, 18, '#8fe8ff');
    rect(x - 3, y - 3, 6, 6, 'rgba(210,250,255,0.5)');
    ctx.globalAlpha = 1;
    text('?', x, y - 4, 6, '#d8faff', 'center');
  }

  // a fragment is only readable when the knight is near it: the room is full of
  // writing, but it never covers the screen all at once
  function drawMessages(g) {
    const px = (g && g.player) ? g.player.x + g.player.w / 2 : 0;
    const seen = [];
    for (const m of MESSAGES) {
      const d = Math.abs(m.x + 30 - px);
      const near = Math.max(0, Math.min(1, (150 - d) / 60));
      if (near > 0.02) seen.push({ m: m, d: d, near: near });
    }
    // three at most: the room is full of writing, the screen is not
    seen.sort((a, b) => a.d - b.d);
    for (let i = 0; i < seen.length && i < 3; i++) {
      const m = seen[i].m;
      const flick = m.flick ? 0.55 + Math.abs(Math.sin(clock * 1.7 + m.x * 0.03)) * 0.45 : 1;
      ctx.globalAlpha = seen[i].near * flick * 0.9;
      text(m.t, m.x, m.y, m.s, '#7f9ac8');
      ctx.globalAlpha = 1;
    }
  }

  function drawParticles() {
    for (const p of parts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t / p.life));
      rect(p.x, p.y, p.s, p.s, p.c);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- layers
  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#080a12');
    grd.addColorStop(0.55, '#101426');
    grd.addColorStop(1, '#05060b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    withCam(g, () => {
      const gy = g.level.groundY;
      // the grid behind everything: the room is a plan, not a place
      for (let x = 0; x <= 780; x += 42) rect(x, 0, 1, H, 'rgba(110,150,220,0.05)');
      for (let y = 8; y <= H; y += 42) rect(0, y, 780, 1, 'rgba(110,150,220,0.04)');

      // a patch of world that never got a texture: magenta and black, on purpose
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 4; j++) {
          if ((i + j) % 2) continue;
          rect(118 + i * 12, 100 + j * 12, 12, 12, '#ff3df0');
        }
      }
      text('MISSING TEXTURE', 154, 152, 4, '#ff8af5', 'center');

      // scenery that was stopped halfway through
      drawWireTree(86, gy);
      rect(300, 26, 90, 1, '#3f4c78');
      rect(300, 26, 1, 26, '#3f4c78');
      rect(390, 26, 1, 26, '#3f4c78');
      text('ROOM_04  ·  HALF BUILT', 345, 76, 4, '#4a5a78', 'center');
      text('BUILD 0.0.1  ·  DO NOT SHIP', 590, 62, 5, '#4a5a78', 'center');

      // the floor exists. the platforms above it do not lead anywhere.
      rect(0, gy, 760, H - gy, '#161c2e');
      rect(0, gy, 760, 2, '#3f4c78');
      for (let x = 0; x < 760; x += 24) rect(x, gy + 2, 12, 1, 'rgba(140,180,240,0.10)');
      rect(556, gy + 1, 64, 4, '#05060b');       // a hole to nowhere
      text('FLOOR.PREFAB', 588, gy + 12, 4, '#3f4c78', 'center');
      platform(148, 244, 64);
      platform(200, 206, 52);
      platform(252, 168, 44);
      platform(300, 132, 38);
      platform(556, 208, 46);
      platform(596, 166, 38);
      platform(636, 132, 30);
      text('PLATFORM_END', 319, 118, 4, '#4a5a78', 'center');

      drawMessages(g);

      // floating equipment with nobody in it
      const l1 = lift(1), l2 = lift(2), l3 = lift(3);
      sword(238, 92 - l1 + Math.sin(clock * 1.2) * 2, '#e8bd63', -0.35);
      sword(430, 70 - l2 + Math.sin(clock * 1.05 + 1) * 2, '#8fe8ff', 0.28);
      sword(292, 214 - l3 + Math.sin(clock * 1.35 + 2) * 2, '#c8d2e2', 0.12);
      helmet(518, 76 - l1 + Math.sin(clock * 1.1 + 2) * 2);
      shield(672, 190 - l2 + Math.sin(clock * 0.9) * 2);
      glowy(150, 204 - l1, '#8fe8ff');
      glowy(470, 62 - l2, '#ff8af5');
      glowy(722, 104 - l3, '#8fffc8');
      duck(116, 296);
      officeChair(514, 128);

      drawButton(g);
      drawDesk(g);
      drawFish(g);
      drawDoor(g);
      drawPlaceholder(g);
      drawMissing(g);
      drawDragon(g);
      drawFloatingKnight(g);
      drawCube(g);
    });
  }

  function drawFront(g) {
    withCam(g, () => {
      drawParticles();
      const pos = bubblePos(g);
      for (const b of bubbles) {
        if (b.t <= 0) continue;
        const at = pos[b.who];
        if (!at) continue;
        const w = Math.max(56, textWidth(b.text, 6) + 12);
        let x = at.x - w / 2;
        x = Math.max(6, Math.min(634 - w, x));
        const y = at.y - 18;
        rect(x, y, w, 18, 'rgba(8,10,18,0.92)');
        rect(x, y, w, 1, '#8fe8ff');
        rect(x + w / 2 - 2, y + 18, 4, 4, '#8fe8ff');
        text(b.text, x + w / 2, y + 5, 6, '#d8faff', 'center');
      }
    });
  }

  // ---------------------------------------------------------------- the panel
  function wrap(str, max, size) {
    const words = String(str).split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      const width = typeof textWidth === 'function' ? textWidth(test, size) : test.length * 5;
      if (width > max && line) { out.push(line); line = w; }
      else line = test;
    }
    if (line) out.push(line);
    return out;
  }

  function drawPanel() {
    if (!panel) return;
    const PW = 520, PH = 176, PX = Math.round((W - PW) / 2), PY = 84;
    rect(0, 0, W, H, 'rgba(3,4,8,0.62)');
    rect(PX, PY, PW, PH, 'rgba(10,12,18,0.97)');
    for (let x = PX; x < PX + PW; x += 7) { rect(x, PY, 4, 1, '#8fe8ff'); rect(x, PY + PH - 1, 4, 1, '#8fe8ff'); }
    for (let y = PY; y < PY + PH; y += 7) { rect(PX, y, 1, 4, '#8fe8ff'); rect(PX + PW - 1, y, 1, 4, '#8fe8ff'); }
    text(panel.title, PX + 16, PY + 13, 9, '#8fe8ff');
    text('UNFINISHED BUILD', PX + PW - 16, PY + 15, 5, '#4a5a78', 'right');
    const page = panel.pages[panel.page] || '';
    const lines = wrap(page, PW - 44, 9);
    for (let i = 0; i < lines.length; i++) {
      text(lines[i], PX + 18, PY + 44 + i * 18, 9, '#e6ecf6');
    }
    text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#5f7fa8', 'right');
    text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#8fa6c8');
  }

  // ---------------------------------------------------------------- the loop
  function frame(g, dt) {
    if (!room || !room.dev) return;
    clock += dt;
    if (lock > 0) lock -= dt;
    if (grav > 0) grav = Math.max(0, grav - dt);

    for (let i = bubbles.length - 1; i >= 0; i--) {
      bubbles[i].t -= dt;
      if (bubbles[i].t <= 0) bubbles.splice(i, 1);
    }

    // the two walkers pace their own small stretch of floor
    ph.x += ph.dir * 16 * dt;
    if (ph.x > 430) { ph.x = 430; ph.dir = -1; }
    if (ph.x < 250) { ph.x = 250; ph.dir = 1; }

    if (mt.gone > 0) {
      mt.gone -= dt;
      if (mt.gone <= 0) {
        mt.x = 320 + R() * 104;
        mt.dir = R() < 0.5 ? -1 : 1;
      }
    } else {
      mt.x += mt.dir * 24 * dt;
      if (mt.x > 430) { mt.x = 430; mt.dir = -1; }
      if (mt.x < 316) { mt.x = 316; mt.dir = 1; }
      mt.blink -= dt;
      if (mt.blink <= 0) {
        mt.blink = 3.4 + R() * 2.6;
        mt.gone = 0.32;
      }
    }

    // the cube watches, follows, and hates being touched
    if (cube.gone) {
      cube.t -= dt;
      if (cube.t <= 0) {
        cube.gone = false;
        const s = CUBE_SPOTS[Math.floor(R() * CUBE_SPOTS.length) % CUBE_SPOTS.length];
        cube.x = s[0];
        cube.y = s[1];
        puff(cube.x, cube.y, 8, ['#8fe8ff', '#d8faff']);
      }
    } else if (g.player) {
      const px = g.player.x + g.player.w / 2;
      const dx = px - cube.x;
      const dy = (g.player.y + 2) - cube.y;
      const d = Math.abs(dx);
      if (d < 160) {
        cube.x += (dx > 0 ? 1 : -1) * 30 * dt * Math.min(1, d / 60);
        cube.y += (dy > 0 ? 1 : -1) * 46 * dt;
        cube.x = Math.max(60, Math.min(730, cube.x));
        cube.y = Math.max(96, Math.min(252, cube.y));
      } else {
        cube.y = 150 + Math.sin(clock * 0.9) * 5;
      }
      if (d < 20 && Math.abs((g.player.y + 2) - cube.y) < 30) touchCube(g);
    }

    // the dragon breathes harmless colours
    breathT -= dt;
    if (breathT <= 0) {
      breathT = 2.2 + R() * 1.6;
      puff(DRAGON_X + 22, g.level.groundY - 34, 7, ['#ff8af5', '#8fffc8', '#ffd76a', '#8fe8ff']);
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (grav > 0 ? -22 : 18) * dt;
      if (p.t <= 0) parts.splice(i, 1);
    }

    // the unfinished ones talk to nobody in particular
    chatT -= dt;
    if (chatT <= 0) {
      chatT = 13 + R() * 9;
      const who = ['placeholder', 'floating', 'missing', 'dragon'][Math.floor(R() * 4)];
      const line = {
        placeholder: 'CREATURE NOT FOUND.',
        floating: "I AM FINE. I AM FINE.",
        missing: 'ERROR: TEXTURE NOT FOUND.',
        dragon: '...HRRK.'
      }[who];
      bubble(who, line, 3.2);
    }

    // the knight keeps talking to himself
    quipT -= dt;
    if (quipT <= 0) {
      quipT = 14 + R() * 9;
      const line = REACTIONS[Math.floor(R() * REACTIONS.length)];
      bubble('knight', line, 3.4);
    }
  }

  // ---------------------------------------------------------------- controls
  const padWas = {};
  function padKeys() {
    const p = window.__pad && window.__pad.state;
    if (!p) return;
    const edge = k => { const v = !!p[k]; const out = v && !padWas[k]; padWas[k] = v; return out; };
    if (edge('jump')) just.Enter = true;
    if (edge('roll')) just.Escape = true;
  }

  function readPanel(g) {
    padKeys();
    if (lock > 0) return;
    if (just.Escape || just.KeyQ) {
      closePanel(g);
      endFrameInput();
      return;
    }
    if (just.Enter || just.Space || just.KeyE) {
      pageNext(g);
      endFrameInput();
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'devroom' && panel) {
      clock += dt;
      if (lock > 0) lock -= dt;
      readPanel(g);
      // a key pressed during the short guard is dropped, not saved up
      endFrameInput();
      return;
    }
    if (g && panel) { panel = null; if (g.mode === 'devroom') g.mode = 'play'; }
    baseUpdate(dt);
    if (g && room && room.dev && g.mode === 'play' && inRoom()) frame(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    if (panel && GAME && GAME.mode === 'devroom') drawPanel();
  };

  // ---------------------------------------------------------------- the hooks
  window.__devroom = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return !!(room && room.dev && inRoom()); },
    get room() {
      return room ? {
        fishMet: !!room.fishMet, deskRead: !!room.deskRead,
        doorTried: !!room.doorTried, pressed: room.pressed || 0
      } : null;
    },
    get panel() {
      return panel ? { title: panel.title, page: panel.page, pages: panel.pages.slice() } : null;
    },
    get gravity() { return grav; },
    get cube() { return { x: cube.x, y: cube.y, gone: cube.gone }; },
    get creatures() { return { placeholder: ph.x, missing: mt.x, dragon: DRAGON_X, floating: FLOAT_X }; },
    get messages() { return MESSAGES.map(m => m.t); },
    get reactions() { return REACTIONS.slice(); },
    get chatter() { return bubbles.length; },
    get fishLines() { return FISH_LINES.slice(); },
    get notes() { return NOTES.slice(); },
    get promptText() { return GAME && GAME.player ? prompt(GAME) : ''; },
    get bubbles() { return bubbles.map(b => ({ who: b.who, text: b.text })); },
    get parts() { return parts.length; },
    get target() { const t = GAME && GAME.player ? nearest(GAME) : null; return t ? t.id : null; },
    roll: roll,
    begin: begin,
    stop: stop,
    start: start,
    force: () => { force = true; return true; },
    prompt: prompt,
    interact: interact,
    inspect: id => act(GAME, id),
    press: () => act(GAME, 'button'),
    closePanel: () => closePanel(GAME),
    next: () => pageNext(GAME),
    drawBg: drawBg,
    drawFront: drawFront,
    frame: frame
  };
})();
