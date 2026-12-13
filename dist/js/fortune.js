/* Hollow Vigil: THE FORTUNE TELLER.

   One hidden room in a hundred is a small round chamber under the world: a
   table, a crystal ball, candles that never go out, and a hooded figure who
   says she has seen what comes next.

   She reads three things: the past, the present and the future. The future is
   always about something the knight has not found yet, chosen from the real
   content of this game and read from the journal, so she never promises an
   event and never invents one. The past is about something he has already
   done. The present is about the run he is in.

   She may give him a small pendant, the Seer's Token. It does nothing. That is
   the point.

   The room is a secret room and it leaves through the secret room door: the
   level, the enemies, the camera and the exact spot come back untouched. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.01;             // one room in a hundred
  const WIDTH = 760;
  const GROUND = 300;
  const SEER_X = 436;
  const TABLE_X0 = 398, TABLE_X1 = 474;
  const VISIT_KEY = 'hv-seer-v1';       // how often the knight has sat here
  const TOKEN_KEY = 'hv-seer-token-v1'; // the small pendant, once

  const INTRO = [
    'THE FORTUNE TELLER: "Come closer, traveler."',
    'KNIGHT: "Do I know you?"',
    'THE FORTUNE TELLER: "Not yet."',
    'KNIGHT: "That\'s reassuring."',
    'THE FORTUNE TELLER: "I have seen what lies ahead."',
    'KNIGHT: "Then tell me where the nearest exit is."',
    'THE FORTUNE TELLER: "You are not ready for what you seek."',
    'KNIGHT: "I get that a lot."'
  ];

  const RARE = [
    [
      'THE FORTUNE TELLER: "You have been here before."',
      'KNIGHT: "No, I haven\'t."',
      'THE FORTUNE TELLER: "Not in this life."'
    ],
    [
      'THE FORTUNE TELLER: "Someone is watching you."',
      'KNIGHT: "Who?"',
      'THE FORTUNE TELLER: "The one who decides what happens next."',
      'KNIGHT: "I\'m starting to dislike this room."'
    ]
  ];

  const RECOGNISE = [
    'THE FORTUNE TELLER: "Ah. The traveler returns."',
    'THE FORTUNE TELLER: "You survived what I saw."',
    'THE FORTUNE TELLER: "Your path has changed."',
    'THE FORTUNE TELLER: "I told you the door was waiting."'
  ];

  // ---------------------------------------------------------------- the cards
  // Every card names something that is really in this game. `seen` asks the
  // journal (and the helmet store) whether the knight has already found it.
  function J(id) {
    try { return !!(window.__journal && window.__journal.has && window.__journal.has(id)); } catch (e) { return false; }
  }
  function HELM(id) {
    const h = window.__helmets;
    return !!(h && h.owned && h.owned.indexOf(id) >= 0);
  }

  const CARDS = [
    {
      id: 'valhalla', seen: () => J('valhallahall') || J('valhalla'),
      future: 'Your final breath may not be your last. The halls of the fallen wait for those who prove worthy.',
      past: 'You have stood in the hall of the slain. They were loud, and they were already dead.'
    },
    {
      id: 'hell', seen: () => J('hellplace') || J('hell'),
      future: 'Below the world, something waits with an open gate. It has been expecting you.',
      past: 'You walked the corridors below and came back. Most do not.'
    },
    {
      id: 'heaven', seen: () => J('heaven'),
      future: 'Not every death leads to darkness. Look above the clouds when your journey ends.',
      past: 'You have been above the clouds. The light there asked you questions.'
    },
    {
      id: 'kraken', seen: () => J('kraken-boss'),
      future: 'The sea will call your name. Do not mistake the silence beneath the waves for peace.',
      past: 'You have met the thing under the water. It was larger than the story.'
    },
    {
      id: 'giant', seen: () => J('giant-boss'),
      future: 'You will mistake a mountain for stone. Be careful what you awaken.',
      past: 'You woke a mountain. It is awake because of you.'
    },
    {
      id: 'fish', seen: () => J('fish'),
      future: 'A stranger will offer you a choice. He will speak of doors. Listen carefully.',
      past: 'A fish spoke to you and you listened. That was the right thing to do.'
    },
    {
      id: 'devroom', seen: () => J('devroom'),
      future: 'One day you will find a door that leads somewhere it should not. Reality is not as finished as you believe.',
      past: 'You have seen the back of the world. It is held together with string.'
    },
    {
      id: 'aquarium', seen: () => J('aquarium'),
      future: 'Something small swims beneath the earth. It is looking for someone to follow.',
      past: 'You found the water under the stone. Something there decided to keep you.'
    },
    {
      id: 'disco', seen: () => J('disco'),
      future: 'When the dead begin to dance, do not interrupt the music.',
      past: 'You danced with the dead. They were better at it than you.'
    },
    {
      id: 'poker', seen: () => J('poker'),
      future: 'Four of the dead will ask you to sit at their table. They cheat. They are also very polite.',
      past: 'You played cards with skeletons. You did not win, and they let you leave.'
    },
    {
      id: 'concert', seen: () => J('lastshow'),
      future: 'The last show on earth is still playing somewhere under it.',
      past: 'You heard the last band on earth. They were louder than the end of the world.'
    },
    {
      id: 'hoard', seen: () => J('hoardplace') || J('hoard'),
      future: 'A chest will open back. Do not reach into it twice.',
      past: 'A chest opened back at you. You are still carrying what came out.'
    },
    {
      id: 'sea', seen: () => J('seaplace') || J('sea'),
      future: 'The drowned kingdom keeps its crown under the water. It does not give it away.',
      past: 'You have been under the sea. The crown there is heavier than it looks.'
    },
    {
      id: 'routeone', seen: () => J('routeone'),
      future: 'A small machine will show you a world of grass and badges. It fits in your hands.',
      past: 'You held a small world in your hands and it held you back.'
    },
    {
      id: 'wasteland', seen: () => J('wasteland'),
      future: 'The road ends in dust, and a king made of it.',
      past: 'You have walked the dust road. The king there remembers you.'
    },
    {
      id: 'clover', seen: () => J('clover-rainbow'),
      future: 'Follow the rainbow. Bring a weapon. Bring two.',
      past: 'You followed the rainbow. Something small and green tried to rob you.'
    },
    {
      id: 'bride', seen: () => J('bride-meet'),
      future: 'A bride will ask you for five names. Do not give her yours.',
      past: 'You met the bride. She has a list, and it is not short.'
    },
    {
      id: 'mimic', seen: () => J('mimic-king'),
      future: 'A chest with teeth will call you father.',
      past: 'You have already been bitten by a chest. You went back for more.'
    },
    {
      id: 'silver', seen: () => J('t1000'),
      future: 'Something metal walks through your arrows and does not care.',
      past: 'You met the silver man. He did not stop, so you had to.'
    },
    {
      id: 'godzilla', seen: () => J('godzilla'),
      future: 'The king of monsters sleeps under a city that is not yours.',
      past: 'You have seen the king of monsters. He was not impressed.'
    },
    {
      id: 'odin', seen: () => J('odin'),
      future: 'The all-father will want a word. He always does.',
      past: 'You spoke with the all-father. He was measuring you the whole time.'
    },
    {
      id: 'thor', seen: () => J('thor'),
      future: 'A hammer will fall near you. It is not a gift.',
      past: 'A hammer fell near you and you are still standing. Good.'
    },
    {
      id: 'blackbeard', seen: () => J('blackbeard'),
      future: 'A dead captain will take your ship. You do not have a ship. He will take it anyway.',
      past: 'You have met a dead captain. He is still looking for his ship.'
    },
    {
      id: 'queen', seen: () => J('queen'),
      future: 'A light will take you up. What comes back down is not you.',
      past: 'A light took you up. You came back. That is not usual.'
    },
    {
      id: 'keeper', seen: () => J('keeper'),
      future: 'A keeper knows your name before you give it. Pay him and do not ask.',
      past: 'A keeper knew your name. You paid him. You did not ask.'
    },
    {
      id: 'firstdeath', seen: () => J('firstdeath'),
      future: 'You will die. It will not be the last time.',
      past: 'You have died once already. It gets easier, and that is the worrying part.'
    },
    {
      id: 'thorns', seen: () => HELM('thorns'),
      future: 'Thirteen kings stand between you and a crown of thorns.',
      past: 'You took the crown of thorns. Thirteen kings paid for it.'
    },
    {
      id: 'discocrown', seen: () => HELM('disco'),
      future: 'A king of the dead will give you a crown of mirrors.',
      past: 'You wear a crown of mirrors. It does nothing, and you like it.'
    },
    {
      id: 'finnegan', seen: () => J('finnegan'),
      future: 'A fish will follow you home. It talks. Do not ask it why.',
      past: 'A fish follows you now. It has opinions.'
    },
    {
      id: 'dragonfriend', seen: () => J('dragonfriend'),
      future: 'A dragon will decide you are worth keeping.',
      past: 'A dragon decided you were worth keeping. Try to deserve it.'
    }
  ];

  const PRESENT = [
    { id: 'hurt', when: g => g.player && g.player.hp < g.player.maxHp * 0.4,
      text: 'You are closer to the end than you think. Drink something.' },
    { id: 'flasks', when: g => g.run && g.run.flasks >= 3,
      text: 'You carry three flasks and no patience. Both will run out.' },
    { id: 'gold', when: g => g.run && g.run.gold >= 200,
      text: 'You carry gold like a man who has not decided what to spend it on.' },
    { id: 'deep', when: g => g.levelIndex >= 8,
      text: 'You are deep in it now. The throne is not far, and it is not empty.' },
    { id: 'pal', when: g => g.run && g.run.pal,
      text: 'Something walks behind you that was not there at the start. Keep it alive.' },
    { id: 'early', when: g => g.levelIndex <= 2,
      text: 'You are still near the beginning. That is the only place the dark is polite.' },
    { id: 'always', when: () => true,
      text: 'You are standing in a room that should not exist. You do that often.' },
    { id: 'always2', when: () => true,
      text: 'You have killed more than you have saved. You have not counted. I have.' }
  ];

  const BROAD = [
    'The door you need is not the door you are looking for.',
    'You will be offered a choice that is not a choice. Take the smaller one.',
    'Something you buried will come back with better manners and worse intentions.',
    'The next room will be quiet. Do not trust the quiet.',
    'You will meet someone who knows your name. They will be lying, or they will not.',
    'A thing with too many eyes will look at you and see nothing worth eating.',
    'You will win, and it will cost more than the last time.',
    'The dead are not finished with you. Neither are the living.'
  ];

  // ---------------------------------------------------------------- the room
  let force = false;
  let seen = false;
  let room = null;
  let clock = 0;
  let panel = null;          // { title, pages, page, choice, after }
  let menu = null;           // { options: [], sel }
  let lock = 0;
  let met = false;
  let firstEver = true;
  let visits = 0;
  let lastKind = '';
  let lastCard = null;
  let lastText = '';
  let tokenGiven = false;
  let tokenOffered = false;
  let orbs = [];
  let motes = [];
  let padWas = {};

  function R() { try { return Math.random(); } catch (e) { return 0.5; } }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#c9a0ff' };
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
    return !!(s && s.active && room && room.seer);
  }

  function tokenOwned() {
    try { return localStorage.getItem(TOKEN_KEY) === '1'; } catch (e) { return false; }
  }

  function keepToken() {
    try { localStorage.setItem(TOKEN_KEY, '1'); } catch (e) { /* private mode */ }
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
        name: 'The Fortune Teller',
        sky: ['#0c0812', '#171020'],
        far: '#150e1e', mid: '#1d1428',
        stone: '#2a2036', stoneDark: '#171020', top: '#5a4a72',
        accent: '#c9a0ff'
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
    if (room) room.seer = true;
    seen = true;
    if (g && g.run) g.run.seerSeen = true;
    panel = null;
    menu = null;
    lock = 0;
    clock = 0;
    met = false;
    loadVisits();
    firstEver = visits === 0;
    lastKind = '';
    lastCard = null;
    lastText = '';
    tokenGiven = tokenOwned();
    tokenOffered = false;
    orbs = [];
    motes = [];
    for (let i = 0; i < 7; i++) {
      orbs.push({ x: 120 + R() * 520, y: 90 + R() * 120, p: R() * 6.28, s: 0.4 + R() * 0.6 });
    }
    for (let i = 0; i < 16; i++) {
      motes.push({ x: R() * WIDTH, y: 120 + R() * 160, p: R() * 6.28, s: 0.3 + R() * 0.7 });
    }
    const def = g && g.level && g.level.def;
    if (def) {
      def.stone = '#2a2036';
      def.stoneDark = '#171020';
      def.top = '#5a4a72';
    }
    try { window.__journal && window.__journal.record && window.__journal.record('seer', true); } catch (e) { /* no journal */ }
    say('ember');
    return true;
  }

  function stop() {
    room = null;
    panel = null;
    menu = null;
    lock = 0;
    orbs = [];
    motes = [];
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ---------------------------------------------------------------- the cards
  function unseenCards() {
    const out = [];
    for (const c of CARDS) {
      let got = false;
      try { got = !!c.seen(); } catch (e) { got = false; }
      if (!got) out.push(c);
    }
    return out;
  }

  function seenCards() {
    const out = [];
    for (const c of CARDS) {
      let got = false;
      try { got = !!c.seen(); } catch (e) { got = false; }
      if (got) out.push(c);
    }
    return out;
  }

  function pick(list, avoid) {
    if (!list.length) return null;
    const pool = list.filter(c => c !== avoid);
    const use = pool.length ? pool : list;
    return use[Math.floor(R() * use.length)];
  }

  function reading(kind) {
    if (kind === 'future') {
      const card = pick(unseenCards(), lastCard);
      if (card) {
        lastCard = card;
        lastKind = 'future';
        lastText = card.future;
        return { kind: 'future', id: card.id, text: card.future };
      }
      const broad = BROAD[Math.floor(R() * BROAD.length)];
      lastKind = 'future';
      lastText = broad;
      return { kind: 'future', id: 'broad', text: broad };
    }
    if (kind === 'past') {
      const card = pick(seenCards(), lastCard);
      if (card) {
        lastCard = card;
        lastKind = 'past';
        lastText = card.past;
        return { kind: 'past', id: card.id, text: card.past };
      }
      const t = 'You have not done anything worth remembering. Yet.';
      lastKind = 'past';
      lastText = t;
      return { kind: 'past', id: 'empty', text: t };
    }
    // present: the run the knight is in now
    const g = GAME;
    const fits = PRESENT.filter(p => { try { return !!p.when(g); } catch (e) { return false; } });
    const p = fits[Math.floor(R() * fits.length)] || PRESENT[PRESENT.length - 1];
    lastKind = 'present';
    lastText = p.text;
    return { kind: 'present', id: p.id, text: p.text };
  }

  // ---------------------------------------------------------------- the panel
  function openPages(g, title, pages, after, choice) {
    panel = { title: title, pages: pages.slice(), page: 0, after: after || 'close', choice: !!choice };
    menu = null;
    padWas = {};
    lock = 0.24;
    if (g) g.mode = 'fortune';
    say('pickup');
    return true;
  }

  function closeAll(g) {
    panel = null;
    menu = null;
    if (g && g.mode === 'fortune') g.mode = 'play';
    try { endFrameInput(); } catch (e) { /* no input */ }
    return true;
  }

  function openMenu(g) {
    const opts = [
      { id: 'past', label: 'THE PAST' },
      { id: 'present', label: 'THE PRESENT' },
      { id: 'future', label: 'THE FUTURE' }
    ];
    if (!tokenGiven) opts.push({ id: 'token', label: 'THE SMALL PENDANT' });
    opts.push({ id: 'leave', label: 'LEAVE THE TABLE' });
    menu = { options: opts, sel: 0 };
    panel = null;
    padWas = {};
    lock = 0.2;
    if (g) g.mode = 'fortune';
    say('swing');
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
    if (panel.choice) return acceptToken(g);
    if (panel.after === 'menu') { openMenu(g); return true; }
    closeAll(g);
    say('miss');
    return true;
  }

  function menuMove(dir) {
    if (!menu) return false;
    menu.sel = (menu.sel + dir + menu.options.length) % menu.options.length;
    say('swing');
    return true;
  }

  function menuPick(g) {
    if (!menu) return false;
    const opt = menu.options[menu.sel];
    if (!opt) return false;
    if (opt.id === 'leave') {
      closeAll(g);
      banner('THE FORTUNE TELLER', 'SHE IS STILL WATCHING WHEN YOU GO', '#c9a0ff');
      say('miss');
      return true;
    }
    if (opt.id === 'token') {
      tokenOffered = true;
      openPages(g, 'THE SMALL PENDANT', [
        'She sets a small pendant on the cloth. It is a closed eye, and it is warm.',
        'THE FORTUNE TELLER: "It does nothing. That is what makes it valuable."',
        'TAKE THE SEER\'S TOKEN?'
      ], 'menu', true);
      return true;
    }
    const r = reading(opt.id);
    const title = opt.id === 'past' ? 'THE PAST' : opt.id === 'present' ? 'THE PRESENT' : 'THE FUTURE';
    openPages(g, title, ['THE FORTUNE TELLER: "' + r.text + '"'], 'menu', false);
    return true;
  }

  function acceptToken(g) {
    if (tokenGiven) { closeAll(g); return true; }
    tokenGiven = true;
    keepToken();
    closeAll(g);
    banner("THE SEER'S TOKEN", 'A SMALL CLOSED EYE  ·  IT DOES NOTHING AT ALL', '#c9a0ff');
    say('bossdie');
    try {
      spark(GAME.player.x + 8, GAME.player.y + 8, 22, '#c9a0ff', 130, 0.9);
      spark(GAME.player.x + 8, GAME.player.y + 8, 12, '#ffffff', 90, 0.5);
    } catch (e) { /* no world */ }
    return true;
  }

  function declineToken(g) {
    tokenOffered = true;
    openMenu(g);
    banner('THE FORTUNE TELLER', 'SHE PUTS THE PENDANT AWAY WITHOUT A WORD', '#c9a0ff');
    say('miss');
    return true;
  }

  // ---------------------------------------------------------------- the talk
  function talk(g) {
    if (!room || !room.seer) return false;
    if (!met) {
      met = true;
      const first = firstEver;
      visits++;
      saveVisits();
      if (first) {
        openPages(g, 'THE TABLE', INTRO, 'menu', false);
        return true;
      }
      // a returning traveler is known before he sits down
      if (R() < 0.06) {
        openPages(g, 'THE TABLE', RARE[Math.floor(R() * RARE.length)], 'menu', false);
        return true;
      }
      openPages(g, 'THE TABLE', [RECOGNISE[Math.floor(R() * RECOGNISE.length)]], 'menu', false);
      return true;
    }
    // a rare moment, and a word for a returning traveler
    if (R() < 0.06) {
      const lines = RARE[Math.floor(R() * RARE.length)];
      openPages(g, 'THE TABLE', lines, 'menu', false);
      return true;
    }
    if (visits > 1 && R() < 0.5) {
      openPages(g, 'THE TABLE', [RECOGNISE[Math.floor(R() * RECOGNISE.length)]], 'menu', false);
      return true;
    }
    openMenu(g);
    return true;
  }

  function prompt(g) {
    if (!room || !room.seer || !g.player) return '';
    const cx = g.player.x + g.player.w / 2;
    if (cx < 120) return 'E  ·  LEAVE';
    if (Math.abs(cx - SEER_X) < 44) return 'E  ·  SIT AT THE TABLE';
    return 'THE CANDLES ARE STILL BURNING';
  }

  function interact(g) {
    if (!room || !room.seer || panel || menu) return false;
    const cx = g.player.x + g.player.w / 2;
    if (Math.abs(cx - SEER_X) >= 44) return false;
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
    rect(x - 1, y - h, 3, h, '#d8cbb0');
    rect(x - 1, y - h, 1, h, '#f0e6d0');
    ctx.globalAlpha = 0.9;
    rect(x - 1, y - h - f - 2, 3, f + 2, '#ffcf6a');
    rect(x, y - h - f - 1, 1, f, '#fff2c0');
    ctx.globalAlpha = 0.10 + Math.sin(clock * 5 + x) * 0.03;
    rect(x - 22, y - h - 30, 46, 40, '#ffcf6a');
    ctx.globalAlpha = 1;
  }

  function drawBg(g) {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0e0a16');
    grd.addColorStop(0.6, '#1a1226');
    grd.addColorStop(1, '#0a0710');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(-Math.round(g.cam.x || 0), 0);

    // the wall behind, with carved signs
    for (let y = 40; y < 250; y += 26) {
      for (let x = -20; x < WIDTH + 40; x += 54) {
        const off = ((y / 26) | 0) % 2 ? 27 : 0;
        rect(x + off, y, 50, 22, '#241a30');
        rect(x + off, y, 50, 1, '#382a48');
        rect(x + off, y + 21, 50, 1, '#150e1e');
      }
    }
    // the round chamber: a ring of stones behind the table
    const cx = 380, cy = 196, rr = 152;
    ctx.globalAlpha = 0.8;
    rect(cx - rr + 16, cy - rr * 0.78 + 12, rr * 2 - 32, rr * 1.56 - 24, '#0c0714');
    ctx.globalAlpha = 1;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 0.78;
      rect(x - 13, y - 9, 26, 18, i % 2 ? '#3a2c4e' : '#2c2038');
      rect(x - 13, y - 9, 26, 2, '#5a4a72');
      rect(x - 13, y + 8, 26, 1, '#0e0914');
      rect(x - 13, y - 9, 1, 18, '#241a30');
    }
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 78;
      ctx.globalAlpha = 0.35 + Math.sin(clock * 1.4 + i) * 0.12;
      symbol(x, 120 + (i % 3) * 26, 6, '#7a5aa0');
      ctx.globalAlpha = 1;
    }
    // the curtain behind her
    for (let i = 0; i < 5; i++) {
      rect(500 + i * 12, 96, 11, GROUND - 96, i % 2 ? '#3a1428' : '#4a1a32');
      rect(500 + i * 12, 96, 11, 3, '#5a2440');
    }
    rect(494, 92, 66, 6, '#2a1020');
    // hanging charms
    for (let i = 0; i < 6; i++) {
      const x = 150 + i * 96;
      rect(x, 0, 1, 40 + (i % 3) * 14, '#3a2c4a');
      rect(x - 3, 40 + (i % 3) * 14, 7, 7, i % 2 ? '#c9a0ff' : '#8fe8ff');
      ctx.globalAlpha = 0.25 + Math.sin(clock * 2 + i) * 0.1;
      rect(x - 6, 38 + (i % 3) * 14, 13, 11, '#c9a0ff');
      ctx.globalAlpha = 1;
    }
    // a shelf of old books
    rect(620, 176, 90, 5, '#2a2036');
    for (let i = 0; i < 7; i++) {
      rect(624 + i * 12, 158, 9, 18, i % 2 ? '#4a2a3a' : '#2a3a4a');
      rect(624 + i * 12, 158, 9, 2, '#6a5a7a');
    }
    // the rug
    rect(300, GROUND - 4, 260, 4, '#3a1a3a');
    rect(310, GROUND - 6, 240, 2, '#5a2a5a');
    // the table
    rect(TABLE_X0, GROUND - 30, TABLE_X1 - TABLE_X0, 30, '#2a1a24');
    rect(TABLE_X0 - 4, GROUND - 34, TABLE_X1 - TABLE_X0 + 8, 6, '#4a2a3a');
    rect(TABLE_X0 - 4, GROUND - 34, TABLE_X1 - TABLE_X0 + 8, 1, '#6a3a52');
    // things on the table
    rect(TABLE_X0 + 8, GROUND - 44, 6, 10, '#3a4a5a');
    rect(TABLE_X0 + 9, GROUND - 47, 4, 4, '#8fe8ff');
    rect(TABLE_X0 + 20, GROUND - 40, 10, 6, '#5a4a2a');
    rect(TABLE_X0 + 22, GROUND - 42, 6, 2, '#c9a0ff');
    rect(TABLE_X0 + 56, GROUND - 42, 8, 8, '#2a2a3a');
    rect(TABLE_X0 + 58, GROUND - 40, 4, 4, '#ffd76a');
    rect(TABLE_X0 + 66, GROUND - 38, 3, 4, '#d8cbb0');
    // the crystal ball on its stand
    const bx = SEER_X, by = GROUND - 44;
    rect(bx - 7, by + 8, 14, 4, '#3a2c4a');
    rect(bx - 4, by + 6, 8, 3, '#4a3a5a');
    const pulse = 0.5 + 0.5 * Math.sin(clock * 2.2);
    ctx.globalAlpha = 0.16 + pulse * 0.14;
    rect(bx - 26, by - 26, 52, 52, '#8fe8ff');
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#123040';
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f7f9f';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5 + pulse * 0.4;
    ctx.fillStyle = '#bff4ff';
    ctx.beginPath();
    ctx.arc(bx - 3, by - 3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // candles around the table
    candle(360, GROUND - 2, 22);
    candle(392, GROUND - 2, 14);
    candle(486, GROUND - 2, 18);
    candle(520, GROUND - 2, 26);
    // floating lights
    for (const o of orbs) {
      const x = o.x + Math.sin(clock * 0.6 * o.s + o.p) * 14;
      const y = o.y + Math.cos(clock * 0.5 * o.s + o.p) * 10;
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(clock * 2 + o.p);
      rect(x - 6, y - 6, 12, 12, '#c9a0ff');
      ctx.globalAlpha = 0.9;
      rect(x - 1, y - 1, 3, 3, '#f0e0ff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function seer(g) {
    const x = SEER_X;
    const y = GROUND;
    const bob = Math.sin(clock * 1.6) * 1.5;
    // the chair
    rect(x - 14, y - 26, 28, 4, '#2a1a24');
    rect(x - 12, y - 24, 3, 24, '#2a1a24');
    rect(x + 9, y - 24, 3, 24, '#2a1a24');
    rect(x - 14, y - 44, 3, 20, '#2a1a24');
    // the robe
    rect(x - 13, y - 34 + bob, 26, 34, '#2a1a3a');
    rect(x - 13, y - 34 + bob, 26, 2, '#4a2a5a');
    rect(x - 9, y - 30 + bob, 18, 26, '#3a2450');
    // the hood and the veil
    rect(x - 10, y - 50 + bob, 20, 18, '#2a1a3a');
    rect(x - 10, y - 50 + bob, 20, 2, '#4a2a5a');
    rect(x - 7, y - 44 + bob, 14, 10, '#0a0610');
    rect(x - 5, y - 42 + bob, 3, 2, '#c9a0ff');
    rect(x + 2, y - 42 + bob, 3, 2, '#c9a0ff');
    rect(x - 8, y - 36 + bob, 16, 3, '#5a3a72');
    // the hands over the ball
    const hx = x, hy = y - 46 + bob;
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(clock * 3);
    rect(hx - 16, hy - 8, 10, 10, '#c9a0ff');
    rect(hx + 6, hy - 8, 10, 10, '#c9a0ff');
    ctx.globalAlpha = 1;
    rect(hx - 14, hy - 4, 7, 4, '#d8cbb0');
    rect(hx + 7, hy - 4, 7, 4, '#d8cbb0');
    // a slow shimmer around her
    ctx.globalAlpha = 0.10 + 0.05 * Math.sin(clock * 1.2);
    rect(x - 26, y - 62, 52, 62, '#c9a0ff');
    ctx.globalAlpha = 1;
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!inRoom() || !g || !g.player) return;
    if (g.mode !== 'play' && g.mode !== 'fortune') return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    seer(g);
    // dust and motes
    for (const m of motes) {
      const x = m.x + Math.sin(clock * 0.4 * m.s + m.p) * 20;
      const y = m.y + Math.cos(clock * 0.3 * m.s + m.p) * 14;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(clock * 1.6 + m.p);
      rect(x, y, 1, 1, '#e0d0ff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  function drawFront(g) {
    // the ball's light on the floor
    const x = SEER_X - Math.round(g.cam.x);
    ctx.globalAlpha = 0.10 + 0.05 * Math.sin(clock * 2.2);
    rect(x - 60, GROUND - 8, 120, 8, '#8fe8ff');
    ctx.globalAlpha = 1;
  }

  // the pendant, worn on the chest once it is given
  const baseDrawPlayer = drawPlayer;
  drawPlayer = function (g, p) {
    baseDrawPlayer(g, p);
    if (!p || p.dead || !tokenOwned()) return;
    if (p.iframes > 0 && p.flash <= 0 && Math.floor(g.time * 26) % 2 === 0) return;
    if (p.flash > 0) return;
    const x = Math.round(p.x) + (p.face > 0 ? 0 : p.w);
    ctx.save();
    ctx.translate(x, Math.round(p.y));
    ctx.scale(p.face, 1);
    rect(5, 12, 3, 3, '#c9a0ff');
    rect(6, 13, 1, 1, '#ffffff');
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin((g.time || 0) * 3);
    rect(3, 10, 7, 7, '#c9a0ff');
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  // ---------------------------------------------------------------- the panel
  function drawPanel() {
    if (panel) {
      const PW = 520, PH = 168, PX = Math.round((W - PW) / 2), PY = 88;
      rect(0, 0, W, H, 'rgba(6,3,10,0.66)');
      rect(PX, PY, PW, PH, 'rgba(16,8,24,0.97)');
      rect(PX, PY, PW, 1, '#c9a0ff');
      rect(PX, PY + PH - 1, PW, 1, '#c9a0ff');
      rect(PX, PY, 1, PH, '#c9a0ff');
      rect(PX + PW - 1, PY, 1, PH, '#7a5aa0');
      text(panel.title, PX + 16, PY + 13, 9, '#c9a0ff');
      text('THE FORTUNE TELLER', PX + PW - 16, PY + 15, 5, '#5a4a72', 'right');
      const page = panel.pages[panel.page] || '';
      const lines = wrap(page, PW - 40, 8);
      for (let i = 0; i < lines.length && i < 6; i++) {
        text(lines[i], PX + 18, PY + 42 + i * 17, 8, '#efe4ff');
      }
      if (panel.choice && panel.page === panel.pages.length - 1) {
        text('E / A  TAKE IT', PX + 18, PY + PH - 26, 7, '#ffd76a');
        text('ESC / B  LEAVE IT', PX + PW - 18, PY + PH - 26, 7, '#8a7aa0', 'right');
      } else {
        text((panel.page + 1) + ' / ' + panel.pages.length, PX + PW - 16, PY + PH - 26, 7, '#5a4a72', 'right');
        text('E / A  NEXT    ·    ESC / B  CLOSE', PX + 16, PY + PH - 26, 6, '#8a7aa0');
      }
      return;
    }
    if (menu) {
      const PW = 300, PH = 40 + menu.options.length * 22, PX = Math.round((W - PW) / 2), PY = 96;
      rect(0, 0, W, H, 'rgba(6,3,10,0.55)');
      rect(PX, PY, PW, PH, 'rgba(16,8,24,0.97)');
      rect(PX, PY, PW, 1, '#c9a0ff');
      rect(PX, PY + PH - 1, PW, 1, '#c9a0ff');
      text('WHAT DO YOU WANT TO SEE?', PX + 14, PY + 12, 7, '#c9a0ff');
      for (let i = 0; i < menu.options.length; i++) {
        const on = i === menu.sel;
        const y = PY + 32 + i * 22;
        if (on) rect(PX + 8, y - 4, PW - 16, 18, 'rgba(201,160,255,0.16)');
        text((on ? '> ' : '  ') + menu.options[i].label, PX + 14, y, 8, on ? '#f0e0ff' : '#8a7aa0');
      }
      text('UP / DOWN  ·  E  CHOOSE  ·  ESC  LEAVE', PX + 14, PY + PH - 12, 6, '#6a5a82');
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
    if (menu) {
      if (just.ArrowUp) { menuMove(-1); try { endFrameInput(); } catch (e) { /* no input */ } return; }
      if (just.ArrowDown) { menuMove(1); try { endFrameInput(); } catch (e) { /* no input */ } return; }
      if (just.Escape || just.KeyQ) {
        closeAll(g);
        banner('THE FORTUNE TELLER', 'SHE IS STILL WATCHING WHEN YOU GO', '#c9a0ff');
        try { endFrameInput(); } catch (e) { /* no input */ }
        return;
      }
      if (just.Enter || just.Space || just.KeyE) {
        menuPick(g);
        try { endFrameInput(); } catch (e) { /* no input */ }
      }
      return;
    }
    if (!panel) return;
    if (just.Escape || just.KeyQ) {
      if (panel.choice) declineToken(g);
      else if (panel.after === 'menu') openMenu(g);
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
    if (g && g.mode === 'fortune' && (panel || menu)) {
      clock += dt;
      if (lock > 0) lock = Math.max(0, lock - dt);
      readPanel(g);
      try { endFrameInput(); } catch (e) { /* no input */ }
      return;
    }
    if (g && (panel || menu)) { panel = null; menu = null; if (g.mode === 'fortune') g.mode = 'play'; }
    baseUpdate(dt);
    if (!g || !g.player) return;
    if (g.mode === 'play' && inRoom()) frame(g, dt);
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (g.mode === 'fortune' && (panel || menu)) drawPanel();
  };

  function frame(g, dt) {
    if (!inRoom()) return;
    clock += dt;
    // a quiet chime now and then, so the room is never silent
    if (R() < dt * 0.06) say('ember');
  }

  // ---------------------------------------------------------------- the hook
  loadVisits();
  window.__fortune = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return inRoom(); },
    get room() { return room ? { seer: true, seen: true } : null; },
    get met() { return met; },
    get visits() { return visits; },
    get panel() {
      return panel ? { title: panel.title, page: panel.page, pages: panel.pages.slice(), choice: panel.choice, after: panel.after } : null;
    },
    get menu() { return menu ? { options: menu.options.map(o => o.id), labels: menu.options.map(o => o.label), sel: menu.sel } : null; },
    get last() { return { kind: lastKind, id: lastCard ? lastCard.id : null, text: lastText }; },
    get token() { return tokenOwned(); },
    get tokenGiven() { return tokenGiven; },
    get promptText() { return prompt(GAME); },
    get cards() { return CARDS.map(c => c.id); },
    get unseen() { return unseenCards().map(c => c.id); },
    get seenCards() { return seenCards().map(c => c.id); },
    get rare() { return RARE.map(r => r.slice()); },
    get recognise() { return RECOGNISE.slice(); },
    get intro() { return INTRO.slice(); },
    get present() { return PRESENT.map(p => p.id); },
    roll: () => roll(),
    level: (g) => level(g || GAME),
    begin: (g, r) => begin(g || GAME, r || { seer: true }),
    stop: () => stop(),
    start: () => start(),
    force: () => { force = true; return true; },
    prompt: () => prompt(GAME),
    interact: () => interact(GAME),
    talk: () => talk(GAME),
    next: () => pageNext(GAME),
    closePanel: () => closeAll(GAME),
    menuUp: () => menuMove(-1),
    menuDown: () => menuMove(1),
    menuPick: () => menuPick(GAME),
    select: (i) => { if (!menu) return false; menu.sel = Math.max(0, Math.min(menu.options.length - 1, i | 0)); return true; },
    read: (kind) => reading(kind),
    accept: () => acceptToken(GAME),
    decline: () => declineToken(GAME),
    giveToken: () => { tokenGiven = true; keepToken(); return true; },
    resetVisits: () => { visits = 0; saveVisits(); return true; },
    frame: (dt) => frame(GAME, dt || 1 / 60),
    drawBg: (g) => drawBg(g || GAME),
    drawFront: (g) => drawFront(g || GAME),
    allow: () => true
  };
})();
