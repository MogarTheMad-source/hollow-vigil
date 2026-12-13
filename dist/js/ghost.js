/* Hollow Vigil: THE LONELY GHOST.

   One hidden room in a hundred is a forgotten chamber with a dying fire and a
   ghost in a chair. Nothing here fights. It only wants someone to talk to.

   The room keeps the same rules as every other room: the roll happens once,
   when the door is made; the exit gives back the level, the enemies, the
   camera and the exact spot the knight stepped in from. The keepsake is a
   permanent relic, given once, and it only lifts the healing of a flask by a
   small margin, so no build is rewritten by it. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.01;             // one room in a hundred
  const WIDTH = 820;
  const GROUND = 300;
  const FIRE_X = 118;
  const CHAIR_X = 400;
  const TABLE_X = 516;
  const WINDOW_X = 664;
  const SEAT_Y = GROUND - 32;
  const GHOST_X = CHAIR_X + 6;
  const KEEP_KEY = 'hv-ghost-v1';  // visits, story progress, keepsake
  const HEAL_MUL = 0.15;           // a small lift, never a build of its own

  const INTRO = [
    { w: 'GHOST', t: 'Oh...' },
    { w: 'GHOST', t: "Someone's come to visit." },
    { w: 'KNIGHT', t: "You're a ghost." },
    { w: 'GHOST', t: "Yes. I suppose that's rather obvious." },
    { w: 'KNIGHT', t: "You've been here long?" },
    { w: 'GHOST', t: 'A little while.' },
    { w: 'KNIGHT', t: 'How long is a little while?' },
    { w: 'GHOST', t: 'Three hundred and forty-seven years, give or take.' },
    { w: 'KNIGHT', t: "Right. That's a while." }
  ];

  const STORY = [
    { w: '', t: 'You sit down on the dusty rug beside the chair. The ghost looks at the fireplace for a long moment before it speaks.' },
    { w: 'GHOST', t: 'I lived here. Before all this. Third floor, the room with the small window.' },
    { w: 'GHOST', t: 'I was a servant. I kept the fires lit and the floors clean. It was a good life. Quiet.' },
    { w: 'GHOST', t: 'There was someone. A guard. He had the night watch on this corridor.' },
    { w: 'GHOST', t: 'We used to talk here, when the house was asleep. He would sit where you are sitting.' },
    { w: 'GHOST', t: 'He was going to come back. He promised. One last ride out, and then we would leave together.' },
    { w: 'GHOST', t: 'I used to hate the silence.' },
    { w: 'GHOST', t: 'Eventually, I got used to it.' },
    { w: 'KNIGHT', t: "Doesn't sound like much of a life." },
    { w: 'GHOST', t: "It wasn't. But I remember the good parts." },
    { w: 'KNIGHT', t: 'What happened to the person you were waiting for?' },
    { w: 'GHOST', t: "I don't know. I suppose that's the hardest part." },
    { w: 'GHOST', t: 'Not knowing whether they forgot you... or whether they simply never made it home.' },
    { w: 'GHOST', t: 'The castle changed. New lords, new names, new wars. The fires went out one by one.' },
    { w: 'GHOST', t: 'And then the people stopped coming. And then the ones who remembered me stopped too.' },
    { w: 'GHOST', t: 'That is the part nobody warns you about. Not the dying. The being forgotten.' },
    { w: 'GHOST', t: '...Listen to me. Three hundred years and I still talk too much.' },
    { w: 'KNIGHT', t: "It's all right. I'm not in a hurry." }
  ];

  const GIFT = [
    { w: 'GHOST', t: "I've held onto this for a very long time." },
    { w: 'GHOST', t: "I don't suppose I need it anymore." },
    { w: 'KNIGHT', t: 'What is it?' },
    { w: 'GHOST', t: 'Something I was going to give someone.' },
    { w: 'GHOST', t: 'Perhaps it can travel farther with you than it ever did with me.' },
    { w: '', t: 'It holds out a small silver locket. The metal is worn smooth, and a faint blue light moves inside it.' },
    { w: '', t: 'TAKE THE FORGOTTEN KEEPSAKE?' }
  ];

  const FINAL = [
    { w: 'GHOST', t: 'Thank you for staying.' },
    { w: 'KNIGHT', t: "I didn't do much." },
    { w: 'GHOST', t: "You listened. That's more than most people ever did." },
    { w: 'KNIGHT', t: 'I hope you find some peace.' },
    { w: 'GHOST', t: 'I think I already have.' },
    { w: '', t: 'The ghost smiles. It fades a little at the edges, and the room feels warmer than it did when you walked in.' }
  ];

  const AGAIN = [
    { w: 'GHOST', t: "Oh. It's you again." },
    { w: 'KNIGHT', t: 'Still here?' },
    { w: 'GHOST', t: 'I suppose old habits are difficult to break.' },
    { w: 'KNIGHT', t: 'Fair enough.' },
    { w: 'GHOST', t: 'Sit as long as you like. The fire is not what it was, but it is still warm.' }
  ];

  const QUIET = [
    [{ w: 'GHOST', t: 'The rain used to come in through that window. I never did fix it.' }],
    [{ w: 'GHOST', t: 'He had a terrible laugh. Loud. It used to wake the whole floor.' }],
    [{ w: 'GHOST', t: 'I do not mind the quiet now. It is only quiet. It is not empty.' }],
    [{ w: 'GHOST', t: 'Thank you for coming back. You did not have to.' }],
    [{ w: 'KNIGHT', t: 'Anything new?' }, { w: 'GHOST', t: 'The dust moved. That is the news.' }]
  ];

  // ---------------------------------------------------------------- state
  let force = false;
  let seen = false;
  let room = null;
  let clock = 0;
  let panel = null;
  let lock = 0;
  let look = -0.55;
  let blink = 0;
  let blinkT = 2.4;
  let crackle = 3;
  let motes = [];
  let padWas = {};
  let storyAt = 0;
  let greeted = false;
  let peaceful = false;
  let profile = { visits: 0, story: 0, gift: 0, storyAt: 0 };

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.8, color: c || '#cfe4ff' };
  }

  function wrap(str, max, size) {
    const words = String(str || '').split(' ');
    const out = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (typeof textWidth === 'function' && textWidth(t, size) > max && line) { out.push(line); line = w; }
      else line = t;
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
    return !!(s && s.active && room && room.ghost);
  }

  // ---------------------------------------------------------------- the keepsake
  function loadProfile() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEEP_KEY) || 'null'); } catch (e) { d = null; }
    profile = {
      visits: (d && Number.isInteger(d.visits)) ? d.visits : 0,
      story: (d && d.story) ? 1 : 0,
      gift: (d && d.gift) ? 1 : 0,
      storyAt: (d && Number.isInteger(d.storyAt)) ? d.storyAt : 0
    };
    return profile;
  }

  function saveProfile() {
    try { localStorage.setItem(KEEP_KEY, JSON.stringify(profile)); } catch (e) { /* private mode */ }
  }

  function keepsakeOwned() {
    return !!profile.gift;
  }

  function carried(g) {
    const run = g && g.run;
    if (!run || !run.inventory) return false;
    for (const it of run.inventory) if (it && it.base === 'keepsake') return it;
    return false;
  }

  function keepsakeItem() {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 7300),
      kind: 'relic', rarity: 4, base: 'keepsake',
      name: 'The Forgotten Keepsake', effect: 'healing', v: HEAL_MUL,
      desc: '+15% healing from flasks', keepsake: true, ghost: true, permanent: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'keepsake', kind: 'relic', name: 'The Forgotten Keepsake', source: 'THE LONELY GHOST',
    desc: '+15% healing from flasks.', make: keepsakeItem
  });

  function ensureKeepsake(g) {
    if (!g || !g.run || !g.run.inventory) return false;
    if (!keepsakeOwned()) return false;
    if (carried(g)) return false;
    g.run.inventory.push(keepsakeItem());
    return true;
  }

  function giveKeepsake(g) {
    if (!g || !g.run || !g.run.inventory) return false;
    const fresh = !keepsakeOwned();
    profile.gift = 1;
    saveProfile();
    const had = !!carried(g);
    if (!had) g.run.inventory.push(keepsakeItem());
    try { window.__journal && window.__journal.record && window.__journal.record('forgotten-keepsake'); } catch (e) { /* no journal */ }
    if (fresh || !had) {
      banner('THE FORGOTTEN KEEPSAKE', 'A SMALL TOKEN  ·  +15% HEALING FROM FLASKS', '#cfe4ff');
      try {
        spark(GAME.player.x + 8, GAME.player.y + 8, 18, '#cfe4ff', 100, 0.8);
        spark(GAME.player.x + 8, GAME.player.y + 8, 8, '#ffffff', 70, 0.5);
      } catch (e) { /* no world */ }
      say('pickup');
    }
    return true;
  }

  // The locket only lifts what a flask gives back. Nothing else changes.
  const baseDrinkFlask = (typeof drinkFlask === 'function') ? drinkFlask : null;
  if (baseDrinkFlask) {
    window.drinkFlask = function (g, p) {
      if (!g || !g.run || !p) return baseDrinkFlask(g, p);
      const before = p.hp;
      const flasks = g.run.flasks;
      const out = baseDrinkFlask(g, p);
      if (!p || p.dead || flasks <= 0 || g.run.flasks === flasks || !carried(g)) return out;
      const healed = p.hp - before;
      if (healed <= 0) return out;
      const extra = Math.max(1, Math.round(healed * HEAL_MUL));
      p.hp = Math.min(p.maxHp, p.hp + extra);
      try { floatText(g, p.x + p.w / 2, p.y - 16, '+' + extra, '#cfe4ff', 7); } catch (e) { /* no text */ }
      return out;
    };
  }

  // ---------------------------------------------------------------- the room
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
        name: 'The Lonely Ghost',
        sky: ['#1a140f', '#241a12'],
        far: '#1b1510', mid: '#241c15',
        stone: '#463a2d', stoneDark: '#241d16', top: '#8c7860',
        accent: '#cfe4ff'
      },
      width: WIDTH, arenaStart: WIDTH + 9999, arenaW: 0, groundY: GROUND,
      plats, grounds: [floor], deco: [],
      spawn: { x: 220, y: GROUND - 40 },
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
    if (room) room.ghost = true;
    seen = true;
    if (g && g.run) g.run.ghostSeen = true;
    panel = null;
    lock = 0;
    clock = 0;
    look = -0.55;
    blink = 0;
    blinkT = 2.4;
    crackle = 2.5;
    motes = [];
    padWas = {};
    greeted = false;
    loadProfile();
    storyAt = profile.storyAt || 0;
    peaceful = !!profile.story && !!profile.gift;
    for (let i = 0; i < 24; i++) {
      motes.push({ x: 460 + R() * 300, y: 60 + R() * 210, p: R() * 6.28, s: 0.25 + R() * 0.6 });
    }
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#463a2d';
      def.stoneDark = '#241d16';
      def.top = '#8c7860';
    }
    say('ember');
    return true;
  }

  function stop() {
    room = null;
    panel = null;
    lock = 0;
    motes = [];
    look = -0.55;
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  function stage() {
    if (!seen) return 'none';
    if (!profile.story) return 'story';
    if (!profile.gift) return 'gift';
    return 'settled';
  }

  function met() {
    return profile.visits > 0;
  }

  // ---------------------------------------------------------------- the talk
  function page(who, body) { return { who: who || '', text: body }; }

  function openPanel(g, title, pages, opts) {
    // pages arrive as { w, t }: speakers on the left, words on the right
    pages = pages.map(function (x) {
      return { who: x.who !== undefined ? x.who : (x.w || ''), text: x.text !== undefined ? x.text : (x.t || '') };
    });
    panel = {
      title: title, pages: pages, page: 0,
      choice: !!(opts && opts.choice),
      then: (opts && opts.then) || '',
      id: (opts && opts.id) || ''
    };
    lock = 0.22;
    padWas = {};
    if (g) g.mode = 'ghost';
    say('pickup');
    return true;
  }

  function closePanel(g) {
    panel = null;
    if (g && g.mode === 'ghost') g.mode = 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
    return true;
  }

  function introPages() {
    if (profile.visits > 0 && !greeted) {
      greeted = true;
      return AGAIN.slice(0, 4).concat(INTRO);
    }
    return INTRO.slice();
  }

  function storyPages() {
    const out = [];
    if (storyAt > 0 && storyAt < STORY.length) {
      out.push(page('', 'The ghost looks up as you sit down again. It picks up the story where it left off.'));
    }
    return out.concat(STORY.slice(storyAt));
  }

  function talk(g) {
    if (!room || !room.ghost || panel) return false;
    const p = g.player;
    if (!met()) {
      // the pages are built before the visit is counted, so a first visit is
      // always a first visit
      const pages = introPages();
      profile.visits++;
      saveProfile();
      openPanel(g, 'THE GHOST', pages, { id: 'intro' });
      banner('THE LONELY GHOST', 'SOMETHING HAS BEEN WAITING HERE A LONG TIME', '#cfe4ff');
      return true;
    }
    if (!profile.story) {
      openPanel(g, 'ITS STORY', storyPages(), { id: 'story' });
      return true;
    }
    if (!profile.gift) {
      openPanel(g, 'THE KEEPSAKE', GIFT.slice(), { id: 'gift', choice: true });
      return true;
    }
    if (!greeted) {
      greeted = true;
      openPanel(g, 'THE GHOST', AGAIN.slice(), { id: 'again' });
      return true;
    }
    const q = QUIET[Math.floor(R() * QUIET.length)];
    openPanel(g, 'THE GHOST', q.map(function (l) { return page(l.w, l.t); }), { id: 'quiet' });
    return true;
  }

  function openFinal(g) {
    openPanel(g, 'THANK YOU FOR STAYING', FINAL.slice(), { id: 'final' });
    return true;
  }

  function pageNext(g) {
    if (!panel) return false;
    if (panel.page < panel.pages.length - 1) {
      panel.page++;
      lock = 0.16;
      if (panel.id === 'story') {
        storyAt = panel.page;
        profile.storyAt = storyAt;
        saveProfile();
      }
      say('swing');
      return true;
    }
    // the last page: this is where the story is counted as heard
    if (panel.id === 'intro') {
      closePanel(g);
      try { window.__journal && window.__journal.record && window.__journal.record('lonelyghost'); } catch (e) { /* none */ }
      banner('THE LONELY GHOST', 'IT WATCHES THE FIRE. IT DOES NOT SEEM TO MIND YOU.', '#cfe4ff');
      say('ember');
      return true;
    }
    if (panel.id === 'story') {
      storyAt = 0;
      profile.storyAt = 0;
      profile.story = 1;
      saveProfile();
      peaceful = false;
      closePanel(g);
      banner('THE LONELY GHOST', 'IT HAS NOT TOLD THIS STORY IN A VERY LONG TIME', '#cfe4ff');
      say('ember');
      return true;
    }
    if (panel.choice) {
      giveKeepsake(g);
      openFinal(g);
      return true;
    }
    if (panel.id === 'final') {
      profile.story = 1;
      profile.gift = profile.gift || 1;
      saveProfile();
      peaceful = true;
      closePanel(g);
      banner('THE LONELY GHOST', 'THE ROOM IS QUIETER NOW. NOT EMPTY. QUIETER.', '#cfe4ff');
      say('ember');
      return true;
    }
    closePanel(g);
    say('miss');
    return true;
  }

  function declineGift(g) {
    closePanel(g);
    banner('THE KEEPSAKE', 'IT GOES BACK INTO THE GHOST\'S HAND', '#cfe4ff');
    say('miss');
    return true;
  }

  function prompt(g) {
    if (!room || !room.ghost || !g.player) return '';
    const cx = g.player.x + g.player.w / 2;
    if (cx < 120) return 'E  ·  LEAVE';
    if (Math.abs(cx - GHOST_X) > 62) return 'THE FIRE IS ALMOST OUT';
    if (!met()) return 'E  ·  APPROACH THE GHOST';
    if (!profile.story) return 'E  ·  SIT AND LISTEN';
    if (!profile.gift) return 'E  ·  THE GHOST HAS SOMETHING FOR YOU';
    return 'E  ·  SPEAK WITH THE GHOST';
  }

  function interact(g) {
    if (!room || !room.ghost || panel || !g.player) return false;
    const cx = g.player.x + g.player.w / 2;
    if (Math.abs(cx - GHOST_X) >= 62) return false;
    return talk(g);
  }

  // ---------------------------------------------------------------- the art
  function dustLayer(front) {
    for (const m of motes) {
      const x = m.x + Math.sin(clock * 0.32 * m.s + m.p) * 22;
      const y = m.y + Math.cos(clock * 0.26 * m.s + m.p) * 14 + (front ? 0 : 4);
      const a = 0.16 + 0.18 * Math.sin(clock * 1.1 + m.p);
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      rect(x, y, front ? 2 : 1, 1, '#ffeccc');
      ctx.globalAlpha = 1;
    }
  }

  function drawWindow() {
    const x = WINDOW_X, y = 58, w = 86, h = 154;
    rect(x - 6, y - 6, w + 12, h + 12, '#2a2219');
    rect(x - 6, y - 6, w + 12, 3, '#5c5140');
    rect(x, y, w, h, '#182532');
    rect(x, y, w, h, 'rgba(120,150,190,0.18)');
    // the moon and a few cold stars
    rect(x + 52, y + 20, 12, 12, '#e8f0f8');
    rect(x + 54, y + 22, 8, 8, '#f8fbff');
    ctx.globalAlpha = 0.7;
    rect(x + 18, y + 30, 1, 1, '#dfeaf6');
    rect(x + 34, y + 54, 1, 1, '#dfeaf6');
    rect(x + 24, y + 88, 1, 1, '#dfeaf6');
    ctx.globalAlpha = 1;
    // lead and mullions, cracked
    rect(x + w / 2 - 1, y, 2, h, '#3a3226');
    rect(x, y + 70, w, 2, '#3a3226');
    rect(x, y + 26, w, 1, '#2e281f');
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#9fb6c8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 16, y + 10);
    ctx.lineTo(x + 30, y + 48);
    ctx.lineTo(x + 22, y + 74);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // the sill
    rect(x - 12, y + h + 4, w + 24, 6, '#4a3d2d');
    rect(x - 12, y + h + 4, w + 24, 2, '#7a6750');
  }

  function drawMoonShafts() {
    ctx.save();
    ctx.globalAlpha = 0.055 + Math.sin(clock * 0.5) * 0.012;
    ctx.fillStyle = '#cfe0f2';
    ctx.beginPath();
    ctx.moveTo(WINDOW_X + 4, 70);
    ctx.lineTo(WINDOW_X + 74, 70);
    ctx.lineTo(WINDOW_X - 120, GROUND);
    ctx.lineTo(WINDOW_X - 230, GROUND);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.035;
    ctx.beginPath();
    ctx.moveTo(WINDOW_X + 20, 74);
    ctx.lineTo(WINDOW_X + 48, 74);
    ctx.lineTo(WINDOW_X - 60, GROUND);
    ctx.lineTo(WINDOW_X - 96, GROUND);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 0.06;
    rect(WINDOW_X - 170, GROUND - 4, 190, 4, '#cfe0f2');
    ctx.globalAlpha = 1;
  }

  function drawPainting(x, y, w, h, pair) {
    rect(x - 4, y - 4, w + 8, h + 8, '#33291d');
    rect(x - 4, y - 4, w + 8, 2, '#6a5a41');
    rect(x, y, w, h, '#1e2730');
    // a faded sky and two dim shapes
    ctx.globalAlpha = 0.30;
    rect(x + 4, y + 4, w - 8, h - 8, '#556a72');
    ctx.globalAlpha = 1;
    ctx.globalAlpha = 0.55;
    rect(x + w * 0.28, y + h * 0.42, w * 0.14, h * 0.44, '#8d9a9e');
    rect(x + w * 0.30, y + h * 0.30, w * 0.10, h * 0.13, '#b3bcbd');
    if (pair) {
      rect(x + w * 0.55, y + h * 0.40, w * 0.16, h * 0.46, '#7d8b91');
      rect(x + w * 0.58, y + h * 0.28, w * 0.10, h * 0.13, '#a8b2b4');
    }
    ctx.globalAlpha = 1;
    // age: a tear in the canvas and a stain
    ctx.globalAlpha = 0.5;
    rect(x + 2, y + h - 8, w - 4, 3, '#2b2418');
    rect(x + w - 12, y + 2, 6, 1, '#0f151a');
    ctx.globalAlpha = 1;
  }

  function drawFire() {
    // the chimney breast, built of the same old stone as the wall
    rect(FIRE_X - 56, 100, 112, GROUND - 100, '#3a3026');
    for (let y = 104; y < GROUND - 8; y += 18) {
      rect(FIRE_X - 56, y, 112, 1, '#2c241b');
      rect(FIRE_X - 54, y + 1, 108, 15, '#443a2d');
      rect(FIRE_X - 54, y + 1, 108, 1, '#504436');
    }
    // the mantle, with two small things left on it long ago
    rect(FIRE_X - 64, 176, 128, 10, '#5a4a37');
    rect(FIRE_X - 64, 176, 128, 2, '#8a7658');
    rect(FIRE_X - 46, 166, 6, 10, '#4a3f30');
    rect(FIRE_X + 34, 168, 4, 8, '#3d4338');
    // the opening: a stone arch, dark inside, with a wide hearth
    rect(FIRE_X - 46, 188, 92, GROUND - 188, '#0d0a08');
    rect(FIRE_X - 46, 186, 92, 4, '#261d15');
    for (let i = 0; i < 7; i++) {
      const x = FIRE_X - 40 + i * 13;
      rect(x, 182, 11, 5, i % 2 ? '#3a2f24' : '#2e251c');
      rect(x, 182, 11, 1, '#4a3d2d');
    }
    rect(FIRE_X - 42, 194, 84, 3, '#1c1510');
    for (let y = 200; y < GROUND - 10; y += 24) rect(FIRE_X - 42, y, 84, 1, '#16110e');
    // the hearth slab and the logs
    rect(FIRE_X - 50, GROUND - 8, 100, 8, '#3a3128');
    rect(FIRE_X - 50, GROUND - 8, 100, 2, '#5a4c3c');
    rect(FIRE_X - 24, GROUND - 16, 48, 4, '#2a1d14');
    rect(FIRE_X - 20, GROUND - 20, 42, 4, '#33241a');
    rect(FIRE_X - 18, GROUND - 20, 38, 1, '#4a3222');
    // ash and the last of the fire
    rect(FIRE_X - 34, GROUND - 12, 68, 6, '#2e2823');
    ctx.globalAlpha = 0.65 + Math.sin(clock * 2.3) * 0.12;
    rect(FIRE_X - 28, GROUND - 14, 56, 8, '#8a3f18');
    ctx.globalAlpha = 0.80 + Math.sin(clock * 3.1) * 0.12;
    rect(FIRE_X - 16, GROUND - 20, 32, 9, '#c9622a');
    // small flames, not many
    for (let i = 0; i < 4; i++) {
      const f = Math.sin(clock * 6 + i * 1.7);
      const fh = 10 + (f + 1) * 6;
      const fx = FIRE_X - 13 + i * 8;
      ctx.globalAlpha = 0.6 + f * 0.2;
      rect(fx, GROUND - 20 - fh, 4, fh, i % 2 ? '#e8983c' : '#ffc06a');
      rect(fx + 1, GROUND - 18 - fh * 0.65, 2, fh * 0.65, '#fff0c0');
      ctx.globalAlpha = 1;
    }
    // embers drifting up the flue
    for (let i = 0; i < 5; i++) {
      const k = ((clock * 0.22 + i * 0.19) % 1);
      const x = FIRE_X - 10 + Math.sin(clock * 1.8 + i * 2.1) * 14;
      ctx.globalAlpha = (1 - k) * 0.7;
      rect(x, GROUND - 22 - k * 78, 1, 1, '#ffb35c');
      ctx.globalAlpha = 1;
    }
    // the warm light the fire still throws into the room
    const gr = ctx.createRadialGradient(FIRE_X, GROUND - 22, 6, FIRE_X, GROUND - 22, 170);
    gr.addColorStop(0, 'rgba(255,150,60,0.22)');
    gr.addColorStop(0.45, 'rgba(255,130,50,0.09)');
    gr.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(FIRE_X - 180, GROUND - 200, 360, 220);
  }

  function drawChair() {
    ctx.globalAlpha = 1;
    // the high back, behind the ghost
    rect(CHAIR_X - 26, SEAT_Y - 48, 8, 48, '#4a3524');
    rect(CHAIR_X - 26, SEAT_Y - 48, 2, 48, '#6a4c33');
    rect(CHAIR_X - 28, SEAT_Y - 51, 12, 4, '#5c422c');
    rect(CHAIR_X - 28, SEAT_Y - 51, 12, 1, '#7d5b3c');
    rect(CHAIR_X - 24, SEAT_Y - 42, 6, 2, '#3b2a1c');
    rect(CHAIR_X - 24, SEAT_Y - 30, 6, 2, '#3b2a1c');
    // the seat and its legs
    rect(CHAIR_X - 26, SEAT_Y, 48, 6, '#5c422c');
    rect(CHAIR_X - 26, SEAT_Y, 48, 2, '#7d5b3c');
    rect(CHAIR_X - 22, SEAT_Y + 6, 4, GROUND - SEAT_Y - 6, '#3f2d1e');
    rect(CHAIR_X + 16, SEAT_Y + 6, 4, GROUND - SEAT_Y - 6, '#3f2d1e');
    rect(CHAIR_X - 20, SEAT_Y + 20, 14, 2, '#33241a');
    // the near arm of the chair, so the ghost is sitting in something
    rect(CHAIR_X + 14, SEAT_Y - 16, 5, 16, '#4a3524');
    rect(CHAIR_X + 8, SEAT_Y - 17, 16, 3, '#6a4c33');
    rect(CHAIR_X + 8, SEAT_Y - 17, 16, 1, '#7d5b3c');
  }

  function drawGhost() {
    const drift = Math.sin(clock * 0.9) * 0.9;
    const calm = peaceful || (profile.gift && profile.story);
    const alpha = calm ? 0.40 : 0.54;
    const hx = look * 1.6;

    ctx.save();
    // the soft light it carries
    const gr = ctx.createRadialGradient(CHAIR_X, SEAT_Y - 20, 8, CHAIR_X, SEAT_Y - 20, 64);
    gr.addColorStop(0, 'rgba(190,225,250,0.15)');
    gr.addColorStop(0.6, 'rgba(150,190,230,0.05)');
    gr.addColorStop(1, 'rgba(140,180,220,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(CHAIR_X - 76, SEAT_Y - 88, 152, 120);

    ctx.globalAlpha = alpha + Math.sin(clock * 1.2) * 0.035;
    ctx.translate(CHAIR_X, SEAT_Y + drift);

    // the robe: wide at the hem, narrow at the shoulders. It sits on the seat
    // and hangs a little over the front of it.
    rect(-11, -2, 22, 7, '#8fa9bf');
    rect(-10, -11, 20, 10, '#a8c2d6');
    rect(-9, -19, 18, 9, '#b6d0e2');
    rect(-8, -24, 16, 6, '#c3dcec');
    rect(-8, -24, 16, 2, '#e2f1fb');
    // folds in the cloth, so it is not one pale slab
    ctx.globalAlpha = alpha * 0.35;
    rect(-7, -10, 1, 8, '#8fa9bf');
    rect(3, -17, 1, 8, '#8fa9bf');
    rect(-4, -19, 1, 9, '#a8c2d6');
    ctx.globalAlpha = alpha + Math.sin(clock * 1.2) * 0.035;
    // a pale trim down the front
    rect(-1, -23, 3, 21, '#e2f1fb');
    rect(0, -23, 1, 21, '#ffffff');
    // the arms, held in the lap
    rect(-12, -20, 4, 12, '#a8c2d6');
    rect(8, -20, 4, 12, '#9db8cc');
    rect(-11, -9, 5, 4, '#e2f1fb');
    rect(7, -9, 5, 4, '#e2f1fb');
    rect(-9, -7, 1, 2, '#c3dcec');
    rect(8, -7, 1, 2, '#c3dcec');
    // neck and head
    rect(-2, -27, 4, 4, '#c3dcec');
    ctx.save();
    ctx.translate(hx, 0);
    rect(-6, -38, 12, 12, '#dcecf7');
    rect(-5, -37, 10, 10, '#e8f4fd');
    // the faded face
    ctx.globalAlpha = alpha * 1.1;
    rect(-4, -35, 2, 2, '#3a4a58');
    rect(2, -35, 2, 2, '#3a4a58');
    if (blink > 0) {
      ctx.globalAlpha = alpha;
      rect(-4, -34, 3, 1, '#8fa9bf');
      rect(2, -34, 3, 1, '#8fa9bf');
    }
    ctx.globalAlpha = alpha * 0.55;
    rect(-4, -37, 3, 1, '#cfdfea');
    rect(2, -37, 3, 1, '#cfdfea');
    // the mouth: a line, or a small smile at the end
    ctx.globalAlpha = alpha * 0.85;
    if (calm) {
      rect(-2, -31, 1, 1, '#7a8fa1');
      rect(-1, -30, 2, 1, '#7a8fa1');
      rect(1, -31, 1, 1, '#7a8fa1');
    } else {
      rect(-1, -31, 3, 1, '#7a8fa1');
    }
    ctx.globalAlpha = alpha;
    // wispy hair, always drifting a little
    rect(-7, -40, 14, 3, '#cfdfea');
    rect(-8, -39, 2, 7, '#c3d6e4');
    rect(6, -39, 2, 6, '#c3d6e4');
    rect(-4, -41, 7, 2, '#e2f1fb');
    ctx.restore();

    // where the robe meets the chair, it is almost not there
    ctx.globalAlpha = alpha * 0.4;
    rect(-12, 5, 24, 3, '#a8c2d6');
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawTable() {
    // the small table
    rect(TABLE_X - 26, GROUND - 40, 52, 5, '#5c422c');
    rect(TABLE_X - 26, GROUND - 40, 52, 1, '#7d5b3c');
    rect(TABLE_X - 22, GROUND - 35, 5, 35, '#3f2d1e');
    rect(TABLE_X + 17, GROUND - 35, 5, 35, '#3f2d1e');
    rect(TABLE_X - 14, GROUND - 20, 28, 3, '#33241a');
    // a candle, low and guttering
    rect(TABLE_X + 6, GROUND - 54, 4, 14, '#d8d0c0');
    rect(TABLE_X + 6, GROUND - 54, 1, 14, '#f0eadc');
    rect(TABLE_X + 4, GROUND - 56, 8, 2, '#a89678');
    const f = 3 + Math.sin(clock * 7.4) * 1.4;
    ctx.globalAlpha = 0.95;
    rect(TABLE_X + 7, GROUND - 60 - f, 2, f + 3, '#ffcf6a');
    rect(TABLE_X + 8, GROUND - 59 - f, 1, f, '#fff4cf');
    ctx.globalAlpha = 0.10 + Math.sin(clock * 4) * 0.03;
    rect(TABLE_X - 20, GROUND - 76, 52, 40, '#ffcf6a');
    ctx.globalAlpha = 1;
    // books, and one left open
    rect(TABLE_X - 20, GROUND - 45, 22, 5, '#4a3324');
    rect(TABLE_X - 20, GROUND - 45, 22, 1, '#7a5a3e');
    rect(TABLE_X - 17, GROUND - 49, 16, 4, '#5a3a24');
    rect(TABLE_X - 17, GROUND - 49, 16, 1, '#8a6440');
    // a cup that has not been used in a long time
    rect(TABLE_X - 4, GROUND - 46, 5, 6, '#6a6157');
    rect(TABLE_X - 4, GROUND - 46, 5, 1, '#8a8073');
    // books on the floor against the chair
    rect(CHAIR_X + 26, GROUND - 8, 26, 4, '#4a3324');
    rect(CHAIR_X + 24, GROUND - 12, 24, 4, '#533a28');
    rect(CHAIR_X + 28, GROUND - 11, 24, 1, '#7a5a3e');
    rect(CHAIR_X + 30, GROUND - 4, 18, 3, '#3f2c1e');
  }

  function drawRug() {
    rect(244, GROUND - 4, 226, 11, '#4a3234');
    rect(244, GROUND - 4, 226, 2, '#6a4a46');
    rect(244, GROUND + 5, 226, 2, '#33222a');
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.45;
      rect(252 + i * 24, GROUND - 2, 12, 7, i % 2 ? '#5c3d3c' : '#3e2a2f');
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 0.4;
    rect(286, GROUND - 1, 70, 1, '#7a5a50');
    rect(390, GROUND + 1, 46, 1, '#7a5a50');
    ctx.globalAlpha = 1;
    // the fringe, and a little dust on it
    for (let i = 0; i < 15; i++) rect(246 + i * 15, GROUND + 7, 2, 2, '#5a4038');
  }

  function drawBg(g) {
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#16100c');
    gr.addColorStop(0.55, '#221a13');
    gr.addColorStop(1, '#0f0b08');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);

    // the old stone wall
    for (let y = 30; y < GROUND - 6; y += 26) {
      for (let x = -24; x < WIDTH + 40; x += 56) {
        const off = ((y / 26) | 0) % 2 ? 28 : 0;
        rect(x + off, y, 52, 22, '#2a221a');
        rect(x + off, y, 52, 1, '#3a3025');
        rect(x + off, y + 21, 52, 1, '#191410');
      }
    }
    // boards on the lower wall, dark with age
    rect(0, 232, WIDTH, 2, '#3a2e22');
    rect(0, 234, WIDTH, GROUND - 234, '#2a2117');
    for (let x = 0; x < WIDTH; x += 34) {
      rect(x, 234, 1, GROUND - 234, '#1d1710');
    }

    drawWindow();
    drawMoonShafts();
    drawPainting(552, 92, 44, 56, true);
    drawPainting(742, 104, 36, 46, false);
    // a shelf of forgotten things
    rect(272, 108, 96, 5, '#413424');
    rect(272, 108, 96, 1, '#63513a');
    rect(286, 94, 8, 14, '#3a3f3a');
    rect(300, 98, 12, 10, '#43392c');
    rect(318, 90, 6, 18, '#4a4032');
    rect(330, 100, 16, 8, '#38302a');
    // cobwebs in the top corners
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#cfd8df';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(54, 40);
    ctx.moveTo(0, 26); ctx.lineTo(40, 26);
    ctx.moveTo(22, 0); ctx.lineTo(22, 34);
    ctx.moveTo(WIDTH, 0); ctx.lineTo(WIDTH - 60, 44);
    ctx.moveTo(WIDTH, 30); ctx.lineTo(WIDTH - 46, 30);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // the dusty floor, with no footprints but the ones just made
    rect(0, GROUND - 4, WIDTH, 6, '#2b2118');
    rect(0, GROUND - 1, WIDTH, 2, '#3a2d20');
    for (let i = 0; i < 30; i++) {
      const x = (i * 89 + 30) % WIDTH;
      ctx.globalAlpha = 0.10 + Math.sin(clock * 0.6 + i) * 0.03;
      rect(x, GROUND - 9 + (i % 3) * 2, 20 + (i % 4) * 9, 1, '#a89070');
      ctx.globalAlpha = 1;
    }

    drawFire();
    drawRug();
    drawChair();
    drawGhost();
    drawTable();

    ctx.restore();
    dustLayer(false);
  }

  function drawFront() {
    dustLayer(true);
    // the whole room sits in the last of the firelight
    ctx.globalAlpha = 0.05 + Math.sin(clock * 0.7) * 0.012;
    rect(0, 0, W, H, '#ff9a4a');
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the panel
  function speakerColor(who) {
    if (who === 'GHOST') return '#cfe4ff';
    if (who === 'KNIGHT') return '#ffd76a';
    return '#a89880';
  }

  function drawPanel() {
    const PW = 524, PH = 180, PX = Math.round((W - PW) / 2), PY = 84;
    rect(0, 0, W, H, 'rgba(8,5,3,0.66)');
    rect(PX, PY, PW, PH, 'rgba(16,12,9,0.97)');
    rect(PX, PY, PW, 1, '#cfe4ff');
    rect(PX, PY + PH - 1, PW, 1, '#6c5a42');
    rect(PX, PY, 1, PH, '#8fa9bf');
    rect(PX + PW - 1, PY, 1, PH, '#6c5a42');
    text(panel.title, PX + 16, PY + 13, 9, '#cfe4ff');
    text('THE LONELY GHOST', PX + PW - 16, PY + 15, 5, '#7a6b56', 'right');
    const pg = panel.pages[panel.page] || { who: '', text: '' };
    const lines = wrap(pg.text, PW - 40, 8);
    const top = PY + 40;
    if (pg.who) text(pg.who + ':', PX + 18, top, 7, speakerColor(pg.who));
    for (let i = 0; i < lines.length && i < 7; i++) {
      text(lines[i], PX + 18, top + (pg.who ? 16 : 0) + i * 16, 8, pg.who ? '#f2ead8' : speakerColor(''));
    }
    if (panel.choice && panel.page === panel.pages.length - 1) {
      text('E / A  TAKE IT', PX + 18, PY + PH - 26, 7, '#ffd76a');
      text('ESC / B  LEAVE IT', PX + PW - 18, PY + PH - 26, 7, '#8a7a63', 'right');
    } else {
      text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#7a6b56', 'right');
      text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#8a7a63');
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
      if (panel && panel.id === 'story') {
        // leaving early keeps the place: the next visit starts on the next line
        storyAt = Math.min(panel.page + 1, STORY.length - 1);
        profile.storyAt = storyAt;
        saveProfile();
      }
      if (panel && panel.choice) declineGift(g);
      else closePanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (just.Enter || just.Space || just.KeyE) {
      pageNext(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
    }
  }

  // ---------------------------------------------------------------- the frame
  function frame(g, dt) {
    if (!inRoom()) return;
    clock += dt;
    if (panel) return;
    const p = g.player;
    if (!p) return;
    const kx = p.x + p.w / 2;
    const near = Math.abs(kx - GHOST_X) < 240;
    const want = near ? Math.max(-1, Math.min(1, (kx - GHOST_X) / 110)) : -0.55;
    look += (want - look) * Math.min(1, dt * (near ? 2.4 : 0.5));
    blinkT -= dt;
    if (blinkT <= 0) { blink = 0.14; blinkT = 2.6 + R() * 3.4; }
    if (blink > 0) blink = Math.max(0, blink - dt);
    crackle -= dt;
    if (crackle <= 0) {
      crackle = 7 + R() * 7;
      say(R() < 0.5 ? 'ember' : 'miss');
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'ghost' && panel) {
      clock += dt;
      if (lock > 0) lock = Math.max(0, lock - dt);
      if (blink > 0) blink = Math.max(0, blink - dt);
      readPanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (g && panel) { panel = null; if (g.mode === 'ghost') g.mode = 'play'; }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (g.mode === 'play' && inRoom()) frame(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (g.mode === 'ghost' && panel) drawPanel();
  };

  // a keepsake is permanent: every new run of the slot starts with it
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    baseStartNewGame();
    ensureKeepsake(GAME);
  };

  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    baseLoadLevel(i, fresh);
    ensureKeepsake(GAME);
  };

  // ---------------------------------------------------------------- the hook
  loadProfile();
  window.__ghost = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return inRoom(); },
    get room() { return room ? { ghost: true, seen: true } : null; },
    get met() { return met(); },
    get stage() { return stage(); },
    get storyHeard() { return !!profile.story; },
    get storyAt() { return storyAt; },
    get visits() { return profile.visits; },
    get peaceful() { return peaceful || (!!profile.story && !!profile.gift); },
    get look() { return look; },
    get fire() { return FIRE_X; },
    get chair() { return CHAIR_X; },
    get keepsake() { return keepsakeOwned(); },
    get carried() { return !!carried(GAME); },
    get healMul() { return HEAL_MUL; },
    get dialogue() { return INTRO.map(function (l) { return l.w + ': "' + l.t + '"'; }); },
    get story() { return STORY.map(function (l) { return l.w + ': "' + l.t + '"'; }); },
    get giftPages() { return GIFT.map(function (l) { return l.t; }); },
    get finalPages() { return FINAL.map(function (l) { return l.t; }); },
    get againPages() { return AGAIN.map(function (l) { return l.t; }); },
    get panel() {
      return panel ? {
        title: panel.title, id: panel.id, page: panel.page, choice: panel.choice,
        pages: panel.pages.map(function (p) { return (p.who ? p.who + ': ' : '') + p.text; })
      } : null;
    },
    get promptText() { return prompt(GAME); },
    get item() { return carried(GAME) || null; },
    roll: () => roll(),
    level: (g) => level(g || GAME),
    begin: (g, r) => begin(g || GAME, r || { ghost: true }),
    stop: () => stop(),
    start: () => start(),
    force: () => { force = true; return true; },
    prompt: () => prompt(GAME),
    interact: () => interact(GAME),
    talk: () => talk(GAME),
    next: () => pageNext(GAME),
    closePanel: () => closePanel(GAME),
    give: () => giveKeepsake(GAME),
    ensure: () => ensureKeepsake(GAME),
    reset: () => { profile = { visits: 0, story: 0, gift: 0, storyAt: 0 }; saveProfile(); storyAt = 0; peaceful = false; return true; },
    frame: (dt) => frame(GAME, dt || 1 / 60),
    drawBg: (g) => drawBg(g || GAME),
    drawFront: () => drawFront(),
    drawGhost: () => { if (GAME) { drawGhost(); } return true; }
  };
})();
