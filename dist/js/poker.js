/* Hollow Vigil: THE SKELETON POKER GAME.

   One room in a hundred is not a room at all. The crack in the wall opens on a
   cellar where four skeletons have played the same hand for centuries. They
   deal the knight in for free, five-card draw, best hand takes the pot.

   The room is a secret room and it returns through the secret room door: the
   level, the enemies, the camera and the exact spot are put back untouched.
   The one payout is written on the room itself, so a reload can never pay it
   twice. Nothing here touches the knight's own gold unless he wins. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function') return;

  const CHANCE = 0.01;          // one room in a hundred
  const SEAT_X = 424;           // where the knight sits
  const TALK_X = 424;           // the dealer, just behind the table

  const NAMES = { dealer: 'THE DEALER', accuser: 'THE ACCUSER', quiet: 'THE QUIET ONE', gambler: 'THE GAMBLER' };
  const SEATS = [
    { id: 'dealer', x: 344 },
    { id: 'accuser', x: 404 },
    { id: 'quiet', x: 464 },
    { id: 'gambler', x: 524 }
  ];
  const HAND_NAME = {
    8: 'STRAIGHT FLUSH', 7: 'FOUR OF A KIND', 6: 'FULL HOUSE', 5: 'FLUSH',
    4: 'STRAIGHT', 3: 'THREE OF A KIND', 2: 'TWO PAIR', 1: 'ONE PAIR', 0: 'HIGH CARD'
  };
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_RED = [false, true, true, false];

  const LINES = {
    dealer: [
      'THE HOUSE STAKES THE GOLD. YOU RISK NOTHING.',
      'FIVE CARDS. THROW AWAY WHAT YOU DO NOT LIKE. THEN WE SHOW.',
      'WE HAVE PLAYED THIS HAND SINCE THE PLAGUE. IT IS STILL MY TURN.',
      'SIT. THE CARDS DO NOT BITE. THE OTHERS MIGHT.'
    ],
    accuser: [
      'HE LOOKED AT HIS CARDS. SUSPICIOUS.',
      'I AM WATCHING YOUR SLEEVES. ALL FOUR OF THEM.',
      'NOBODY BREATHES THAT QUIETLY WITHOUT CHEATING.',
      'I HAVE NOT TRUSTED A LIVING THING SINCE 1347.'
    ],
    quiet: [
      '...',
      'MM.',
      '...NICE HAT.',
      '...SUSPICIOUS.'
    ],
    gambler: [
      'I HAVE NEVER LOST. I HAVE ALSO NEVER WON. I AM DUE.',
      'WATCH THE MASTER. LEARN. WEEP.',
      'THE LAST LIVING MAN AT THIS TABLE IS STILL HERE. IN A JAR.',
      'I CAN SMELL A ROYAL FLUSH. IT SMELLS LIKE ME.'
    ]
  };

  const WIN_LINES = [
    ['dealer', 'IMPOSSIBLE. NOBODY BEATS US.'],
    ['gambler', "HE'S CHEATING!"],
    ['accuser', 'I KNEW IT! CHECK HIS BONES!'],
    ['quiet', '...SUSPICIOUS.']
  ];
  const LOSE_LINES = [
    ['accuser', 'CHEATER!'],
    ['gambler', 'NOBODY LOSES THAT BADLY WITHOUT CHEATING.'],
    ['dealer', 'THE POT STAYS WITH THE DEAD. AS ALWAYS.'],
    ['quiet', '...TIDY.']
  ];

  let force = false;            // developer testing: the next room is this one
  let seen = false;             // the journal has a page for this
  let room = null;              // the room record from js/secret.js
  let st = null;                // the table state
  let clock = 0;                // art clock, runs while the room is open
  let bubbles = [];             // { who, text, t }
  let lastBubble = 0;

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#e8bd63' };
  }
  function say(s) { try { sfx(s); } catch (e) { /* no audio */ } }
  function R() { try { return Math.random(); } catch (e) { return 0.5; } }

  // ------------------------------------------------------------- the cards
  function rankOf(c) { return 2 + (c % 13); }
  function suitOf(c) { return (c / 13) | 0; }

  function shuffled() {
    const deck = [];
    for (let i = 0; i < 52; i++) deck.push(i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }

  // a real five-card evaluator: category first, then the cards that break ties
  function evalHand(cards) {
    const rs = cards.map(rankOf).sort((a, b) => b - a);
    const ss = cards.map(suitOf);
    const flush = ss.every(s => s === ss[0]);
    const uniq = [];
    for (const r of rs) if (uniq.indexOf(r) < 0) uniq.push(r);
    let straight = false;
    let top = 0;
    if (uniq.length === 5) {
      if (rs[0] - rs[4] === 4) { straight = true; top = rs[0]; }
      else if (rs[0] === 14 && rs[1] === 5) { straight = true; top = 5; }   // the wheel
    }
    const count = {};
    for (const r of rs) count[r] = (count[r] || 0) + 1;
    const groups = Object.keys(count).map(Number).sort((a, b) => (count[b] - count[a]) || (b - a));
    const shape = groups.map(r => count[r]).join('');
    let cat = 0;
    if (straight && flush) cat = 8;
    else if (shape === '41') cat = 7;
    else if (shape === '32') cat = 6;
    else if (flush) cat = 5;
    else if (straight) cat = 4;
    else if (shape === '311') cat = 3;
    else if (shape === '221') cat = 2;
    else if (shape === '2111') cat = 1;
    const tie = [];
    if (cat === 8 || cat === 4) tie.push(top);
    else for (const r of groups) for (let i = 0; i < count[r]; i++) tie.push(r);
    const royal = cat === 8 && top === 14 && rs[4] === 10;
    return {
      cat: cat,
      name: royal ? 'ROYAL FLUSH' : HAND_NAME[cat],
      tie: tie,
      royal: royal
    };
  }

  function better(a, b) {
    if (a.cat !== b.cat) return a.cat > b.cat;
    for (let i = 0; i < Math.max(a.tie.length, b.tie.length); i++) {
      const x = a.tie[i] || 0, y = b.tie[i] || 0;
      if (x !== y) return x > y;
    }
    return false;
  }

  // which cards a skeleton throws away. Simple, believable, and full of tells.
  function planDiscards(hand, who) {
    const out = [];
    const count = {};
    for (const c of hand) {
      const r = rankOf(c);
      count[r] = (count[r] || 0) + 1;
    }
    const suitCount = [0, 0, 0, 0];
    for (const c of hand) suitCount[suitOf(c)]++;
    const flushSuit = suitCount.findIndex(n => n === 4);
    if (flushSuit >= 0) {
      for (let i = 0; i < 5; i++) if (suitOf(hand[i]) !== flushSuit) out.push(i);
      return out;
    }
    if (who === 'gambler') {
      // he keeps the pair and throws the rest, every time
      for (let i = 0; i < 5; i++) if (count[rankOf(hand[i])] < 2) out.push(i);
      return out.slice(0, 3);
    }
    if (who === 'accuser') {
      for (let i = 0; i < 5; i++) {
        const r = rankOf(hand[i]);
        if (count[r] < 2 && r < 11) out.push(i);
      }
      return out.slice(0, 3);
    }
    if (who === 'quiet') {
      // keeps the best two cards and says nothing about it
      const order = hand.map((c, i) => ({ c, i, r: rankOf(c) })).sort((a, b) => b.r - a.r);
      return order.slice(2).map(o => o.i);
    }
    for (let i = 0; i < 5; i++) if (count[rankOf(hand[i])] < 2) out.push(i);
    return out.slice(0, 3);
  }

  function redraw(hand, discards, deck) {
    discards.sort((a, b) => a - b);
    for (let k = discards.length - 1; k >= 0; k--) {
      hand[discards[k]] = deck.pop();
    }
    return hand;
  }

  // ------------------------------------------------------------- the room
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
    st = null;
    bubbles = [];
    seen = true;
    if (room) room.poker = true;
    lastBubble = 0;
    clock = 0;
    say('level');
    return true;
  }

  function stop() {
    st = null;
    room = null;
    bubbles = [];
  }

  function start() {
    const s = window.__secret;
    if (!s || s.active) return false;
    // enter the room this test just made, not an older door on the level
    if (typeof s.enterKind === 'function') return !!s.enterKind('poker');
    if (!s.addDoor(GAME.player.x - 10)) return false;
    force = true;
    return !!s.enter();
  }

  // ------------------------------------------------------------- the table
  function potSize(g) {
    return 900 + Math.floor((g.levelIndex || 0) * 80) + Math.floor(R() * 401);
  }

  function newTable(g) {
    const deck = shuffled();
    const hand = [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    const hands = {};
    for (const s of SEATS) hands[s.id] = [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    return {
      stage: 'intro', t: 0, lock: 0.3, cursor: 0, marked: {},
      hand: hand, hands: hands, deck: deck, pot: potSize(g),
      result: null, paid: !!(room && room.paid), quip: 0
    };
  }

  function openTable(g) {
    if (!g || g.mode !== 'play' || !room || !room.poker) return false;
    const p = g.player;
    if (!p || Math.abs((p.x + p.w / 2) - TALK_X) > 90) return false;
    if (room.finished && room.paid) {
      banner('THE DEALER', 'ONE HAND FOR THE LIVING. YOU HAD YOURS.', '#e8bd63');
      say('miss');
      return false;
    }
    if (room.finished) {
      banner('THE DEALER', 'THE TABLE IS CLOSED. THE DOOR IS BEHIND YOU.', '#e8bd63');
      say('miss');
      return false;
    }
    st = newTable(g);
    // he takes the chair and faces the table for the whole hand
    p.x = SEAT_X - p.w / 2;
    p.y = g.level.groundY - p.h;
    p.vx = 0; p.vy = 0; p.face = 1; p.state = 'idle';
    p.safeX = p.x; p.safeY = p.y;
    g.mode = 'poker';
    bubble('dealer', LINES.dealer[0], 4.2);
    say('cast');
    return true;
  }

  function closeTable(g, quiet) {
    if (!g) return false;
    if (g.mode === 'poker') g.mode = 'play';
    st = null;
    if (!quiet) say('miss');
    return true;
  }

  function bubble(who, text, t) {
    for (const b of bubbles) if (b.who === who) { b.text = text; b.t = t || 3.4; return; }
    bubbles.push({ who: who, text: text, t: t || 3.4 });
  }

  function quip(g) {
    if (!st || st.stage !== 'discard') return;
    if (st.quip > 0) return;
    st.quip = 7 + R() * 6;
    const who = ['dealer', 'accuser', 'quiet', 'gambler'][Math.floor(R() * 4)];
    const list = LINES[who];
    bubble(who, list[Math.floor(R() * list.length)], 3.2);
  }

  // ------------------------------------------------------------- the game
  function dealNow(g) {
    if (!st) return;
    st.stage = 'discard';
    st.lock = 0.25;
    st.cursor = 0;
    st.marked = {};
    bubble('dealer', 'MARK WHAT YOU THROW. THEN DRAW.', 3.6);
    say('pickup');
  }

  function resolve(g) {
    if (!st) return;
    const order = ['knight'].concat(SEATS.map(s => s.id));
    const hands = { knight: st.hand.slice() };
    for (const s of SEATS) hands[s.id] = st.hands[s.id].slice();
    const rank = {};
    for (const id of order) rank[id] = evalHand(hands[id]);
    let winner = order[0];
    for (const id of order) if (better(rank[id], rank[winner])) winner = id;
    const win = winner === 'knight';
    st.stage = 'reveal';
    st.t = 0;
    st.lock = 0.3;
    st.result = { hands: hands, rank: rank, winner: winner, win: win };
    if (win) {
      const gold = st.pot;
      if (!st.paid) {
        g.run.gold += gold;
        st.paid = true;
        if (room) { room.paid = true; room.won = true; room.gold = gold; }
      }
      if (room) room.finished = true;
      st.goldWon = st.paid ? gold : 0;
      banner('YOU WIN THE POT', '+' + gold + ' GOLD  ·  THE DEAD ARE NOT HAPPY', '#ffd76a');
      try {
        floatText(g, g.player.x + 8, g.player.y - 20, '+' + gold + 'g', '#ffd76a', 9);
        spark(g, g.player.x + 8, g.player.y + 6, 26, '#ffd76a', 170, 0.9);
      } catch (e) { /* no world */ }
      say('bossdie');
      for (let i = 0; i < WIN_LINES.length; i++) bubble(WIN_LINES[i][0], WIN_LINES[i][1], 4 + i * 0.8);
    } else {
      if (room) room.finished = true;
      banner('THE DEAD TAKE THE POT', 'NO GOLD FOR THE LIVING  ·  NONE OF YOURS TAKEN', '#c86a5a');
      say('miss');
      for (let i = 0; i < LOSE_LINES.length; i++) bubble(LOSE_LINES[i][0], LOSE_LINES[i][1], 4 + i * 0.8);
    }
    try { window.__journal && window.__journal.record && window.__journal.record('poker', true); } catch (e) { /* no journal */ }
  }

  // ------------------------------------------------------------- controls
  const PX = 32, PY = 58, PW = 576, PH = 268, CARD_Y = PY + 46;

  function slotRect(i) {
    return { x: PX + 14 + i * 54, y: CARD_Y, w: 46, h: 60 };
  }

  function drawSlotRect() {
    return { x: PX + 14 + 5 * 54, y: CARD_Y, w: 62, h: 60 };
  }

  function tapTable(g) {
    if (typeof TOUCH_UI === 'undefined' || !TOUCH_UI) return false;
    if (typeof mouse === 'undefined' || !mouse.justDown) return false;
    const mx = mouse.x, my = mouse.y;
    const ds = drawSlotRect();
    if (mx >= ds.x && mx <= ds.x + ds.w && my >= ds.y && my <= ds.y + ds.h) {
      press(g);
      return true;
    }
    if (st && st.stage === 'discard') {
      for (let i = 0; i < 5; i++) {
        const r = slotRect(i);
        if (mx < r.x || mx > r.x + r.w || my < r.y || my > r.y + r.h) continue;
        st.cursor = i;
        toggle(i);
        return true;
      }
    }
    return false;
  }

  function toggle(i) {
    if (!st) return;
    if (st.marked[i]) delete st.marked[i];
    else st.marked[i] = true;
    say('swing');
  }

  function press(g) {
    if (!st) return;
    if (st.stage === 'intro') { dealNow(g); return; }
    if (st.stage === 'discard') {
      const marks = Object.keys(st.marked).map(Number);
      redraw(st.hand, marks, st.deck);
      for (const s of SEATS) {
        st.hands[s.id] = redraw(st.hands[s.id], planDiscards(st.hands[s.id], s.id), st.deck);
      }
      resolve(g);
      return;
    }
    if (st.stage === 'reveal' && st.t > 1.1) {
      closeTable(g);
      return;
    }
    if (st.stage === 'result') { closeTable(g); return; }
  }

  // the pad writes its own edges into just, deep inside the frame, after this
  // module has read the keyboard. So read the pad state directly instead.
  const padWas = {};
  function padKeys() {
    const p = window.__pad && window.__pad.state;
    if (!p) return;
    const edge = k => { const v = !!p[k]; const out = v && !padWas[k]; padWas[k] = v; return out; };
    if (edge('jump')) just.Enter = true;
    if (edge('roll')) just.Escape = true;
    if (edge('dpadLeft')) just.ArrowLeft = true;
    if (edge('dpadRight')) just.ArrowRight = true;
  }

  function readKeys(g, dt) {
    padKeys();
    // a short lock after every deal: a held button never skips a decision
    if (st.lock > 0) { st.lock -= dt; return; }
    if (st.stage === 'intro') {
      if (just.Enter || just.KeyE || just.Space) { press(g); }
      else if (just.Escape || just.KeyQ) closeTable(g);
      return;
    }
    if (st.stage === 'discard') {
      if (just.ArrowRight || just.KeyD) {
        st.cursor = (st.cursor + 1) % 6;
        say('swing');
        hold = 0.34;
      } else if (just.ArrowLeft || just.KeyA) {
        st.cursor = (st.cursor + 5) % 6;
        say('swing');
        hold = 0.34;
      } else if (keys.ArrowRight || keys.KeyD) {
        hold -= dt;
        if (hold <= 0) { st.cursor = (st.cursor + 1) % 6; hold = 0.14; }
      } else if (keys.ArrowLeft || keys.KeyA) {
        hold -= dt;
        if (hold <= 0) { st.cursor = (st.cursor + 5) % 6; hold = 0.14; }
      } else hold = 0;
      if (just.Enter || just.KeyE || just.Space) {
        if (st.cursor === 5) press(g);
        else toggle(st.cursor);
      }
      if (just.Escape || just.KeyQ) {
        // standing up mid-hand folds it: no gold, no second hand
        if (room) room.finished = true;
        closeTable(g);
        banner('YOU STAND UP', 'THE SKELETONS KEEP THE CARDS', '#8c929e');
      }
      return;
    }
    if (st.stage === 'reveal') {
      if ((just.Enter || just.KeyE || just.Space || just.Escape) && st.t > 1.1) closeTable(g);
      return;
    }
    if (st.stage === 'result') {
      if (just.Enter || just.KeyE || just.Space || just.Escape) closeTable(g);
      return;
    }
  }

  let hold = 0;

  // ------------------------------------------------------------- the room art
  function withCam(g, fn) {
    const camX = g.cam.x || 0;
    ctx.save();
    ctx.translate(-Math.round(camX), 0);
    fn();
    ctx.restore();
  }

  function coin(x, y, s) {
    const u = s || 3;
    rect(x, y, u * 2, u, '#8a6420');
    rect(x, y, u * 2, 1, '#ffd76a');
    rect(x + 1, y + 1, 1, 1, '#ffe9a8');
  }

  function candle(x, y) {
    rect(x, y, 5, 14, '#e8dcc0');
    rect(x, y, 5, 2, '#c8b898');
    const f = 2 + Math.abs(Math.sin(clock * 7 + x)) * 3;
    rect(x + 1, y - f - 3, 3, f + 3, '#ffb347');
    rect(x + 2, y - f - 2, 1, f + 1, '#fff2c0');
    ctx.globalAlpha = 0.10;
    rect(x - 22, y - 30, 50, 52, '#ffb347');
    ctx.globalAlpha = 1;
  }

  function lantern(x, y) {
    rect(x - 1, y - 30, 2, 12, '#3a2c20');
    rect(x - 6, y - 18, 13, 14, '#2a2018');
    rect(x - 5, y - 17, 11, 12, '#7a5a20');
    ctx.globalAlpha = 0.55 + Math.sin(clock * 2.2 + x) * 0.12;
    rect(x - 3, y - 14, 7, 8, '#ffd76a');
    ctx.globalAlpha = 0.10;
    rect(x - 40, y - 30, 82, 70, '#ffd76a');
    ctx.globalAlpha = 1;
  }

  function skull(x, y, tilt, happy, talk) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    const bone = '#ded6c2', dark = '#1a1712', shade = '#b8ae98';
    // cranium
    rect(-9, -10, 18, 12, bone);
    rect(-7, -13, 14, 4, bone);
    rect(-9, -10, 2, 9, shade);
    // jaw
    rect(-6, 2, 12, 5, bone);
    rect(-5, 2, 10, 1, shade);
    for (let i = 0; i < 4; i++) rect(-4 + i * 3, 3, 1, 4, dark);
    // eyes
    rect(-6, -6, 4, 4, dark);
    rect(2, -6, 4, 4, dark);
    ctx.globalAlpha = 0.8 + Math.sin(clock * 3 + y) * 0.2;
    rect(-5, -5, 2, 2, happy ? '#ffd76a' : '#8fe8ff');
    rect(3, -5, 2, 2, happy ? '#ffd76a' : '#8fe8ff');
    ctx.globalAlpha = 1;
    // nose
    rect(-1, -2, 2, 2, dark);
    if (talk) rect(-4, 5, 8, 2, dark);
    ctx.restore();
  }

  function skeleton(g, seat, pose) {
    const x = seat.x;
    const y = g.level.groundY;
    const bob = Math.sin(clock * 1.7 + seat.x * 0.1) * 1.2;
    const lean = pose.lean || 0;
    // chair back
    rect(x - 15, y - 92, 30, 46, '#3a2a1a');
    rect(x - 15, y - 92, 30, 2, '#5a4028');
    for (let i = 0; i < 3; i++) rect(x - 12, y - 84 + i * 12, 24, 2, '#4a3622');
    // robe
    rect(x - 13, y - 46 + bob, 26, 46, pose.cloth || '#2c2a3a');
    rect(x - 13, y - 46 + bob, 26, 2, '#3c3a52');
    // ribcage
    for (let i = 0; i < 3; i++) rect(x - 7, y - 40 + i * 5 + bob, 14, 2, '#ded6c2');
    // arms
    const swing = Math.sin(clock * 1.3 + seat.x * 0.2) * 2;
    rect(x - 18, y - 38 + bob + lean, 6, 18 + swing, '#ded6c2');
    rect(x + 12, y - 38 + bob - lean, 6, 18 - swing, '#ded6c2');
    // the skull, with each one's own hat and manners
    // high enough that the skull sits above the table top: they lean over it
    const sx = x, sy = y - 72 + bob + lean;
    if (seat.id === 'dealer') {
      skull(sx, sy, 0, false, pose.talk);
      rect(sx - 11, sy - 14, 22, 4, '#1a1a22');
      rect(sx - 7, sy - 18, 14, 5, '#2a2a34');
      rect(sx - 2, sy - 19, 4, 2, '#e8bd63');
    } else if (seat.id === 'accuser') {
      skull(sx, sy, -0.06, false, pose.talk);
      rect(sx - 10, sy - 12, 20, 3, '#3a2a2a');
      // the pointing finger
      rect(x + 18, y - 34 + bob, 10, 2, '#ded6c2');
      rect(x + 27, y - 34 + bob, 2, 4, '#ded6c2');
    } else if (seat.id === 'quiet') {
      skull(sx, sy, 0.08, false, pose.talk);
      rect(sx - 14, sy - 11, 28, 3, '#242028');
      rect(sx - 8, sy - 16, 16, 5, '#2c2830');
      rect(sx - 14, sy - 9, 28, 2, '#242028');
    } else {
      skull(sx, sy, 0.05, true, pose.talk);
      rect(sx - 10, sy - 12, 20, 3, '#6a3a1a');
      rect(sx + 6, sy + 2, 2, 2, '#ffd76a');
      // his own little pile, which he guards with one hand
      for (let i = 0; i < 5; i++) coin(x - 22 + i * 3, y - 48 - (i % 2) * 2, 3);
    }
  }

  function drawTable(g) {
    const y = g.level.groundY;
    const x0 = 300, x1 = 580;
    // legs
    rect(x0 + 24, y - 44, 10, 44, '#3a2614');
    rect(x1 - 34, y - 44, 10, 44, '#3a2614');
    rect(x0 + 24, y - 44, 10, 3, '#4a3218');
    // table rim and felt top
    rect(x0, y - 56, x1 - x0, 14, '#6a4824');
    rect(x0, y - 56, x1 - x0, 3, '#8a6030');
    rect(x0 + 6, y - 65, x1 - x0 - 12, 10, '#2f6a45');
    rect(x0 + 6, y - 65, x1 - x0 - 12, 2, '#3f8a59');
    // coins across the felt
    for (let i = 0; i < 16; i++) {
      const cx = x0 + 24 + ((i * 37) % (x1 - x0 - 48));
      coin(cx, y - 62 - (i % 3), 3);
    }
    // two candles and a small pot
    candle(x0 + 22, y - 70);
    candle(x1 - 30, y - 70);
    rect(432, y - 70, 14, 8, '#4a3a28');
    rect(432, y - 70, 14, 2, '#7a6040');
    // cards dealt to the table, face down
    for (let i = 0; i < 4; i++) {
      rect(352 + i * 4, y - 60 - i, 10, 7, '#e8e0cc');
      rect(353 + i * 4, y - 59 - i, 8, 5, '#8a2f2a');
    }
    // a hand in front of every skeleton, all face down
    for (const s of SEATS) {
      for (let i = 0; i < 5; i++) {
        rect(s.x - 22 + i * 5, y - 64, 4, 6, '#e8e0cc');
        rect(s.x - 21 + i * 5, y - 63, 3, 4, '#8a2f2a');
      }
    }
  }

  function drawRoom(g) {
    withCam(g, () => {
      const y = g.level.groundY;
      // the cellar walls: a beam, a sign, and shelves of old bottles
      rect(280, 40, 330, 10, '#3a2a18');
      rect(280, 40, 330, 2, '#5a4028');
      rect(360, 54, 170, 20, '#2a1e12');
      rect(360, 54, 170, 2, '#5a4028');
      text('THE LAST HAND', 445, 60, 7, '#e8bd63', 'center');
      for (let i = 0; i < 5; i++) {
        rect(300 + i * 16, 84, 9, 16, '#2f5a3a');
        rect(302 + i * 16, 80, 5, 4, '#8a9a6a');
      }
      for (let i = 0; i < 4; i++) rect(560 + i * 14, 84, 8, 16, '#4a3a2a');
      lantern(320, 120);
      lantern(560, 120);
      // empty chairs at the near side
      rect(146, y - 40, 26, 4, '#4a3218');
      rect(148, y - 40, 4, 40, '#3a2614');
      rect(166, y - 40, 4, 40, '#3a2614');
      rect(146, y - 58, 26, 18, '#3a2a1a');
      rect(630, y - 40, 22, 4, '#4a3218');
      rect(632, y - 40, 4, 40, '#3a2614');
      rect(648, y - 40, 4, 40, '#3a2614');
      // a barrel and a crate
      rect(236, y - 30, 22, 30, '#4a3218');
      rect(236, y - 30, 22, 2, '#6a4a24');
      rect(236, y - 18, 22, 2, '#6a4a24');
      rect(596, y - 22, 24, 22, '#3f2e1a');
      rect(596, y - 22, 24, 2, '#5a4226');
      // chairs behind the players, and the players
      for (const s of SEATS) {
        const talk = bubbles.some(b => b.who === s.id && b.t > 0);
        const lean = (s.id === 'accuser') ? 3 : (s.id === 'quiet' ? 2 : 0);
        skeleton(g, s, { talk: talk, lean: lean });
      }
      // the knight's chair stands behind the table, never over the felt
      rect(SEAT_X - 22, y - 34, 44, 4, '#4a3218');
      rect(SEAT_X - 20, y - 34, 4, 34, '#3a2614');
      rect(SEAT_X + 16, y - 34, 4, 34, '#3a2614');
      rect(SEAT_X - 22, y - 70, 44, 38, '#3a2a1a');
      rect(SEAT_X - 22, y - 70, 44, 2, '#5a4028');
      drawTable(g);
    });
  }

  function drawFront(g) {
    withCam(g, () => {
      // speech bubbles over the table
      for (let bi = 0; bi < bubbles.length; bi++) {
        const b = bubbles[bi];
        if (b.t <= 0) continue;
        const seat = SEATS.find(s => s.id === b.who);
        if (!seat) continue;
        const w = Math.max(70, textWidth(b.text, 6) + 12);
        const x = Math.max(8, Math.min(632 - w, seat.x - w / 2));
        // every speaker keeps its own line, so two never print on top of one another
        const y = g.level.groundY - 124 - (bi % 3) * 22;
        rect(x, y, w, 20, 'rgba(9,11,17,0.92)');
        rect(x, y, w, 1, '#e8bd63');
        rect(seat.x - 2, y + 20, 4, 4, '#e8bd63');
        text(b.text, x + w / 2, y + 5, 6, '#ffe6a8', 'center');
      }
      if (st && st.stage !== 'intro') {
        // the knight's cards lie on the table in front of him
        const y = g.level.groundY - 50;
        for (let i = 0; i < 5; i++) {
          rect(SEAT_X - 44 + i * 12, y - i, 10, 7, '#e8e0cc');
          rect(SEAT_X - 43 + i * 12, y - i + 1, 8, 5, st.marked[i] ? '#c04a32' : '#2a3a5a');
        }
      }
      // the OUT door is drawn by the secret room itself
    });
  }

  // ------------------------------------------------------------- the table screen
  function suitArt(suit, x, y, big) {
    const u = big ? 2 : 1;
    const red = SUIT_RED[suit];
    const c = red ? '#c0392b' : '#1a1a22';
    const p = (a, b, w, h) => rect(x + a * u, y + b * u, w * u, h * u, c);
    if (suit === 0) {              // spade
      p(3, 0, 2, 2); p(1, 2, 6, 2); p(2, 4, 4, 2); p(0, 3, 2, 3); p(6, 3, 2, 3); p(3, 6, 2, 2);
    } else if (suit === 1) {       // heart
      p(1, 0, 2, 2); p(5, 0, 2, 2); p(0, 2, 8, 2); p(1, 4, 6, 2); p(3, 6, 2, 2);
    } else if (suit === 2) {       // diamond
      p(3, 0, 2, 2); p(2, 2, 4, 2); p(1, 4, 6, 2); p(2, 6, 4, 2); p(3, 8, 2, 2);
    } else {                       // club
      p(3, 0, 2, 3); p(1, 2, 2, 2); p(5, 2, 2, 2); p(2, 4, 4, 2); p(3, 6, 2, 3);
    }
  }

  function drawCard(x, y, w, h, id, opts) {
    const o = opts || {};
    if (o.back) {
      rect(x, y, w, h, '#e8e0cc');
      rect(x + 2, y + 2, w - 4, h - 4, '#8a2f2a');
      for (let i = 0; i < 3; i++) rect(x + 6 + i * 8, y + 10 + i * 6, w - 12 - i * 8, 1, '#c04a3a');
      rect(x, y, w, 1, '#ffffff');
      return;
    }
    const r = rankOf(id), s = suitOf(id);
    if (w < 22) {
      // the small cards on the table: a rank and a dot is enough
      rect(x, y, w, h, '#f2ead6');
      rect(x, y, w, 1, '#ffffff');
      text(RANKS[r - 2], x + w / 2, y + 2, 5, SUIT_RED[s] ? '#c0392b' : '#1a1a22', 'center');
      rect(x + w / 2 - 2, y + h - 6, 4, 4, SUIT_RED[s] ? '#c0392b' : '#1a1a22');
      return;
    }
    rect(x, y, w, h, '#f2ead6');
    rect(x, y, w, 1, '#ffffff');
    rect(x, y + h - 3, w, 3, '#d8d0b8');
    text(RANKS[r - 2], x + 4, y + 3, 9, '#1a1a22');
    suitArt(s, x + 4, y + 16, true);
    if (w > 40) {
      text(RANKS[r - 2], x + w - 4, y + h - 14, 9, '#1a1a22', 'right');
      suitArt(s, x + w - 14, y + h - 26, true);
    }
    if (o.marked) {
      ctx.globalAlpha = 0.55;
      rect(x, y, w, h, '#c04a32');
      ctx.globalAlpha = 1;
      rect(x + 4, y + h - 12, w - 8, 9, 'rgba(9,11,17,0.85)');
      text('THROW', x + w / 2, y + h - 10, 5, '#ffd0c0', 'center');
    }
    if (o.box) {
      rect(x - 2, y - 2, w + 4, 2, o.box);
      rect(x - 2, y + h, w + 4, 2, o.box);
      rect(x - 2, y - 2, 2, h + 4, o.box);
      rect(x + w, y - 2, 2, h + 4, o.box);
    }
  }

  function drawTableScreen(g) {
    if (!st) return;
    rect(0, 0, W, H, 'rgba(4,6,10,0.55)');
    rect(PX, PY, PW, PH, 'rgba(10,13,20,0.97)');
    rect(PX, PY, PW, 1, '#e8bd63');
    rect(PX, PY + PH - 1, PW, 1, '#e8bd63');
    rect(PX, PY, 1, PH, '#e8bd63');
    rect(PX + PW - 1, PY, 1, PH, '#e8bd63');
    text('THE SKELETON POKER GAME', PX + 14, PY + 10, 9, '#e8bd63');
    text('POT ' + st.pot + ' GOLD', PX + PW - 14, PY + 11, 8, '#ffd76a', 'right');

    if (st.stage === 'intro') {
      const lines = [
        'FIVE CARD DRAW. BOTH OF US GET FIVE CARDS.',
        'MARK THE CARDS YOU DO NOT WANT, THEN DRAW.',
        'BEST HAND TAKES THE POT. TIES GO TO THE LIVING.',
        'THE HOUSE STAKES THE GOLD. YOU RISK NOTHING.',
        'THE DEALER SPEAKS: "WELL, LOOK WHAT CRAWLED OUT OF THE GRAVE."',
        'KNIGHT: "I AM NOT DEAD."   DEALER: "NEITHER ARE WE. SIT DOWN."'
      ];
      for (let i = 0; i < lines.length; i++) {
        text(lines[i], PX + 16, PY + 36 + i * 14, 7, i < 4 ? '#c8d0dc' : '#9aa3b2');
      }
      rect(PX + 14, PY + PH - 52, PW - 28, 24, 'rgba(232,189,99,0.14)');
      rect(PX + 14, PY + PH - 52, 3, 24, '#e8bd63');
      text('E / A   DEAL THE CARDS', PX + PW / 2, PY + PH - 44, 8, '#ffe6a8', 'center');
      text('ESC / B  LEAVE THE TABLE', PX + PW / 2, PY + PH - 18, 6, '#8f9aae', 'center');
      return;
    }

    // the knight's five cards
    const names = ['YOU', 'THE DEALER', 'THE ACCUSER', 'THE QUIET ONE', 'THE GAMBLER'];
    for (let i = 0; i < 5; i++) {
      const r = slotRect(i);
      const marked = !!st.marked[i];
      const hot = st.cursor === i && st.stage === 'discard';
      drawCard(r.x, r.y, r.w, r.h, st.hand[i], {
        marked: marked, box: hot ? '#ffd76a' : null
      });
      if (!hot && st.stage === 'discard') {
        rect(r.x - 1, r.y - 1, r.w + 2, 1, '#2a3140');
      }
    }

    // the draw / confirm slot
    const ds = drawSlotRect();
    const hotDraw = st.cursor === 5 && st.stage === 'discard';
    const canDraw = st.stage === 'discard';
    rect(ds.x, ds.y, ds.w, ds.h, canDraw ? (hotDraw ? '#e8bd63' : '#3a3020') : '#22262e');
    rect(ds.x, ds.y, ds.w, 1, '#6a5430');
    text('DRAW', ds.x + ds.w / 2, ds.y + 12, 7, canDraw ? (hotDraw ? '#10141c' : '#ffe6a8') : '#5f6879', 'center');
    text('THROW ' + Object.keys(st.marked).length, ds.x + ds.w / 2, ds.y + 30, 6,
      canDraw ? (hotDraw ? '#10141c' : '#c8a45a') : '#5f6879', 'center');
    if (hotDraw) {
      rect(ds.x - 2, ds.y - 2, ds.w + 4, 2, '#ffd76a');
      rect(ds.x - 2, ds.y + ds.h, ds.w + 4, 2, '#ffd76a');
    }

    // the other players
    const lx = PX + 14, ly = PY + 130;
    text('THE TABLE', lx, ly, 7, '#8f9aae');
    for (let i = 0; i < names.length; i++) {
      const y = ly + 12 + (i - 1) * 20;   // i = 0 is the knight, who sits above

      const id = ['knight', 'dealer', 'accuser', 'quiet', 'gambler'][i];
      if (id === 'knight') continue;
      const hand = st.hands[id];
      const rev = st.stage === 'reveal';
      const res = st.result && st.result.rank[id];
      const win = st.result && st.result.winner === id;
      text(NAMES[id], lx, y, 6, win ? '#ffd76a' : '#c8d0dc');
      if (rev && res) {
        for (let k = 0; k < 5; k++) drawCard(lx + 84 + k * 15, y - 4, 13, 18, hand[k], {});
        text(res.name, PX + PW - 16, y, 6, win ? '#ffd76a' : '#8f9aae', 'right');
      } else {
        for (let k = 0; k < 5; k++) drawCard(lx + 84 + k * 15, y - 4, 13, 18, 0, { back: true });
        text('?', PX + PW - 16, y, 6, '#5f6879', 'right');
      }
    }

    // the knight's result and the foot
    if (st.stage === 'reveal' || st.stage === 'result') {
      const rk = st.result.rank.knight;
      const win = st.result.win;
      text('YOUR HAND: ' + rk.name, lx, ly + 12 + 4 * 20 + 6, 7, win ? '#7fd2a0' : '#e8bd63');
      text(win ? 'YOU TAKE THE POT' : 'THE DEAD TAKE IT', PX + PW - 16, ly + 12 + 4 * 20 + 6, 7,
        win ? '#ffd76a' : '#c86a5a', 'right');
    }
    const foot = st.stage === 'reveal'
      ? (st.result.win ? 'E / A  STAND UP AND COUNT YOUR GOLD' : 'E / A  STAND UP')
      : 'ARROWS MOVE   ·   E / A  MARK   ·   DRAW SLOT CONFIRMS   ·   ESC / B  LEAVE';
    text(foot, PX + PW / 2, PY + PH - 11, 6, '#c3cad8', 'center');
  }

  // ------------------------------------------------------------- the room loop
  function frame(g, dt) {
    if (!room || !room.poker) return;
    clock += dt;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      bubbles[i].t -= dt;
      if (bubbles[i].t <= 0) bubbles.splice(i, 1);
    }
    // the skeletons talk among themselves, slowly, while the knight thinks
    if (g.mode === 'poker' && st) {
      st.quip -= dt;
      if (st.stage === 'discard') quip(g);
      if (st.stage === 'reveal' && st.t > 1.1) st.stage = 'result';
    }
    lastBubble -= dt;
    if (!st && lastBubble <= 0) {
      lastBubble = 9 + R() * 6;
      const who = ['dealer', 'accuser', 'quiet', 'gambler'][Math.floor(R() * 4)];
      const list = LINES[who];
      bubble(who, list[Math.floor(R() * list.length)], 3.4);
    }
  }

  function prompt(g) {
    if (!room || !room.poker || !g.player) return '';
    const p = g.player;
    if (p.x + p.w / 2 < 120) return 'E  ·  LEAVE';
    if (Math.abs((p.x + p.w / 2) - TALK_X) < 90) {
      if (room.paid) return 'E  ·  THE DEALER WON\'T DEAL AGAIN';
      if (room.finished) return 'E  ·  THE TABLE IS CLOSED';
      return 'E  ·  SIT AT THE TABLE  ·  ONE HAND';
    }
    return 'WALK TO THE TABLE  ·  E TO SIT';
  }

  function interact(g) {
    if (!room || !room.poker) return false;
    return openTable(g);
  }

  // ------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'poker' && st) {
      st.t += dt;
      if (st.lock > 0) st.lock -= dt;
      else if (!(typeof TOUCH_UI !== 'undefined' && TOUCH_UI && tapTable(g))) readKeys(g, dt);
      if (g.mode === 'poker') {
        if (st && st.quip > 0) st.quip -= dt;
        clock += dt;
        bubbleTick(dt);
        baseUpdate(dt);
        return;
      }
      endFrameInput();
      return;
    }
    baseUpdate(dt);
    if (g && room && g.mode === 'play' && inRoom()) frame(g, dt);
  };

  function bubbleTick(dt) {
    for (let i = bubbles.length - 1; i >= 0; i--) {
      bubbles[i].t -= dt;
      if (bubbles[i].t <= 0) bubbles.splice(i, 1);
    }
  }

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g || !g.player) return;
    if (g.mode === 'poker' && st) drawTableScreen(g);
  };

  window.__poker = {
    get chance() { return CHANCE; },
    get seen() { return seen; },
    get active() { return !!(st && GAME && GAME.mode === 'poker'); },
    get room() { return room ? { paid: !!room.paid, won: !!room.won, finished: !!room.finished, gold: room.gold || 0 } : null; },
    get stage() { return st ? st.stage : null; },
    get hand() { return st ? st.hand.slice() : []; },
    get pot() { return st ? st.pot : 0; },
    get winner() { return st && st.result ? st.result.winner : null; },
    get cursor() { return st ? st.cursor : -1; },
    get lock() { return st ? st.lock : -1; },
    get discardCount() { return st ? Object.keys(st.marked).length : 0; },
    get shown() { return !!(st && st.result && (st.stage === 'reveal' || st.stage === 'result')); },
    get goldWon() { return st ? (st.goldWon || 0) : 0; },
    roll: roll,
    begin: begin,
    stop: stop,
    start: start,
    force: () => { force = true; return true; },
    prompt: prompt,
    interact: interact,
    drawBack: null,          // set below: the room calls these
    open: () => openTable(GAME),
    close: () => closeTable(GAME),
    deal: () => (st ? dealNow(GAME) : false),
    eval: cards => evalHand(cards.slice()),
    better: (a, b) => better(a, b),
    // developer testing: seat a chosen hand, then draw and see the result
    setHand: ids => {
      if (!st) return false;
      if (!Array.isArray(ids) || ids.length !== 5) return false;
      st.hand = ids.slice();
      return true;
    },
    setSkeleton: (who, ids) => {
      if (!st || !st.hands[who] || !Array.isArray(ids) || ids.length !== 5) return false;
      st.hands[who] = ids.slice();
      return true;
    },
    // developer testing: resolve the hands exactly as they are, no discards
    show: () => {
      if (!st) return false;
      if (st.stage === 'intro') dealNow(GAME);
      st.stage = 'discard';
      resolve(GAME);
      return true;
    },
    drawAndShow: () => {
      if (!st) return false;
      if (st.stage === 'intro') dealNow(GAME);
      st.stage = 'discard';
      st.marked = {};
      for (const s of SEATS) st.hands[s.id] = redraw(st.hands[s.id], planDiscards(st.hands[s.id], s.id), st.deck);
      resolve(GAME);
      return true;
    },
    leaveTable: () => closeTable(GAME),
    leaveRoom: () => (window.__secret ? window.__secret.leave() : false),
    get lines() { return LINES; },
    get seats() { return SEATS.map(s => ({ id: s.id, x: s.x })); }
  };

  // the room hooks the secret room calls
  window.__poker.drawRoom = drawRoom;
  window.__poker.drawFront = drawFront;
  window.__poker.frame = frame;
  window.__poker.drawBack = drawRoom;
})();
