/* Hollow Vigil: THE STRANGER and THE DIPLOMATIC FISH.
   A 0.1% meeting on the road. A calm man in a hat, one line about doors, and a
   fish. The fish is a key item, not a relic. It stacks to three, and one is
   spent only when a boss accepts the parley. Any living boss can be asked,
   and the normal boss death, rewards and progression run when it works. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof update !== 'function' || typeof render !== 'function') return;
  if (typeof rect !== 'function' || typeof text !== 'function') return;

  const CHANCE = 0.001;              // one level in a thousand
  const FISH_KEY = 'hv-fish-v1';
  const FISH_BASE = 'diplomaticfish';
  const TALK_WINDOW = 7;             // seconds the boss waits for a word

  let stranger = null;               // { x, y, w, h, gone, fade, t }
  let forced = false;                // the dev trigger asks for him
  let talk = null;                   // { kind:'stranger'|'boss', page, boss, level }
  let promptBoss = null;             // the boss who is waiting for an answer
  let promptT = 0;

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3.6, color: c || '#a8ecff' };
  }

  function journalNote(id) {
    try {
      if (window.__journal && window.__journal.record && !window.__journal.disabled) window.__journal.record(id);
    } catch (e) { /* the book is optional */ }
  }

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

  function setBody(mode) {
    try {
      if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.mode = mode;
      }
    } catch (e) { /* no page */ }
  }

  // ---------------------------------------------------------------- the fish
  function readKeep() {
    try {
      const raw = localStorage.getItem(FISH_KEY);
      if (!raw) return 0;
      if (raw === '1') return 1;
      const n = parseInt(raw, 10);
      return Number.isFinite(n) ? clamp(n, 0, 3) : 0;
    } catch (e) { return 0; }
  }

  function owned() { return readKeep() > 0; }

  function keep(n) {
    try {
      const v = clamp(parseInt(n, 10) || 0, 0, 3);
      if (v > 0) localStorage.setItem(FISH_KEY, String(v));
      else localStorage.removeItem(FISH_KEY);
    } catch (e) { /* private mode */ }
  }

  function fishCount(run) {
    let n = 0;
    const list = (run && run.inventory) || [];
    for (const it of list) if (it && it.base === FISH_BASE) n += (typeof itemCount === 'function' ? itemCount(it) : (it.n || 1));
    return n;
  }

  function fishItem(n) {
    return {
      uid: (typeof ITEM_UID === 'number' ? ITEM_UID++ : 7000),
      kind: 'key', rarity: 4, base: FISH_BASE, n: clamp(n || 1, 1, 3), maxStack: 3,
      name: 'The Diplomatic Fish', shortName: 'DIPLOMATIC FISH', usable: true, consumed: true,
      use: 'boss-parley', useWhere: 'boss',
      desc: 'A calm fish. One can end any boss fight with words.',
      keepsake: true, permanent: true
    };
  }
  if (window.__itemDefs) window.__itemDefs.register({
    id: 'diplomaticfish', kind: 'key', name: 'The Diplomatic Fish', shortName: 'DIPLOMATIC FISH', source: 'THE DIPLOMATIC FISH',
    desc: 'A calm fish. One can end any boss fight with words.',
    maxStack: 3, usable: true, consumed: true, use: 'boss-parley', useWhere: 'boss',
    make: fishItem
  });

  function carried(g) {
    const run = g && g.run;
    if (!run || !run.inventory) return null;
    for (const it of run.inventory) if (it && it.base === FISH_BASE) return it;
    return null;
  }

  // Kept for older callers. A key item is never worn.
  function wearing() { return false; }

  // One event gift is one fish, up to three. At three the event gives nothing.
  function giveFish(g, quiet) {
    if (!g || !g.run) return false;
    const have = fishCount(g.run);
    if (have >= 3) return false;
    const it = carried(g);
    if (it) it.n = Math.min(3, (typeof itemCount === 'function' ? itemCount(it) : (it.n || 1)) + 1);
    else g.run.inventory.push(fishItem(1));
    keep(fishCount(g.run));
    journalNote('fish');
    if (!quiet) {
      banner('THE DIPLOMATIC FISH', 'A KEY ITEM  ·  IT LETS YOU TALK', '#a8ecff');
      try { spark(g, g.player.x + 6, g.player.y + 8, 22, '#a8ecff', 120, 0.8); } catch (e) { /* ignore */ }
    }
    say('pickup');
    return true;
  }

  // A new run restores the fish the character already owns. It never adds a
  // fish that was not earned, and it never overwrites a larger live stack.
  function ensureFish(g) {
    if (!g || !g.run || !g.run.inventory) return false;
    const live = fishCount(g.run);
    const saved = readKeep();
    if (live > 0) {
      if (saved < live) keep(live);
      return false;
    }
    if (saved <= 0) return false;
    g.run.inventory.push(fishItem(saved));
    return true;
  }

  // ---------------------------------------------------------------- placement
  function mainLevel(g) {
    const i = g ? g.levelIndex : -1;
    if (typeof LEVELS === 'undefined' || !LEVELS[i]) return false;
    if (!g.level || !g.level.def) return false;
    return g.level.def.name === LEVELS[i].name;
  }

  function groundSpot(g) {
    const lv = g.level;
    const segs = (lv.grounds || []).filter(s => s.w > 70 &&
      s.y === lv.groundY &&
      s.x + s.w > lv.spawn.x + 160 &&
      s.x < lv.arenaStart - 80);
    if (!segs.length) return { x: Math.max(lv.spawn.x + 260, 120), y: lv.groundY };
    const s = segs[Math.floor(Math.random() * segs.length)];
    const x = s.x + 40 + Math.random() * Math.max(20, s.w - 90);
    return { x: Math.round(x), y: s.y };
  }

  function place(g) {
    const spot = groundSpot(g);
    stranger = { x: spot.x, y: spot.y, w: 16, h: 34, gone: 0, fade: 1, t: 0 };
    if (g.run) g.run.strangerMet = true;
    return stranger;
  }

  // ---------------------------------------------------------------- talk lines
  // the knight answers under the name their player gave them
  function knightName() {
    const nm = (typeof window !== 'undefined') ? window.__name : null;
    const s = (nm && nm.text) ? String(nm.text) : 'THE KNIGHT';
    return s.toUpperCase();
  }

  function strangerPages() {
    return [
      { who: 'THE STRANGER', text: 'Life has many doors, Ed-boy.' },
      { who: knightName(), text: "...It's a fish." },
      { who: 'THE STRANGER', text: 'Indeed.' }
    ];
  }

  // each campaign boss has its own answer to a fish
  const BOSS_LINES = {
    0: ['You brought a fish to a gate.', '...It is a very calm fish. Go on, then.'],
    1: ['The dead do not eat fish.', 'But they do respect a good argument. Pass, and take your wet friend.'],
    2: ['I AM A FURNACE. I DO NOT NEGOTIATE.', '...NO ONE HAS EVER ASKED. GO.'],
    3: ['Cold. So cold.', 'The fish is also cold. We understand each other. Take the far door.'],
    4: ['It smells of river.', 'I will not eat it. I will eat the next knight. Go.'],
    5: ['A fish. In my drowned hall.', 'The sea sends its regards. Walk on, and do not look at the pews.'],
    6: ['Parley? With a fish?', 'Very well. It outranks you. The gate is yours, knight.'],
    7: ['I deal in bones, not seafood.', 'But I never refuse a trade. Your road is free.'],
    8: ['The storm does not parley.', '...The fish is unimpressed. So am I. Pass.'],
    9: ['IT WILL FRY.', '...I HAVE BEEN TOLD THAT IS RUDE. GO, BEFORE THE ROCK RECONSIDERS.'],
    10: ['A duel, then?', 'A fish is a fine second. We will call it a draw and I will step aside.'],
    11: ['You bring a small wet thing to a throne of glass.', 'It reflects nicely. Go in peace. Try not to break anything.'],
    12: ['The throne is cold, knight.', '...Life has many doors. Take the one behind me.']
  };

  function bossPages(g, b) {
    const lv = g.levelIndex;
    const pair = BOSS_LINES[lv] || ['You wish to speak?', 'Then speak. And take the fish with you when you go.'];
    return [
      { who: knightName(), text: 'I have a fish. I would like to talk.' },
      { who: b.name.toUpperCase(), text: pair[0] },
      { who: b.name.toUpperCase(), text: pair[1] }
    ];
  }

  // ---------------------------------------------------------------- talk flow
  function openTalk(kind, g, b) {
    if (talk) return false;
    // the camera stops with the talk, so put it where the talk is
    const p = g.player;
    if (p && g.level) g.cam.x = clamp(p.x + p.w / 2 - W * 0.45, 0, Math.max(0, g.level.width - W));
    talk = { kind, page: 0, boss: b || null, level: g.levelIndex, given: false };
    GAME.mode = 'talk';
    setBody('talk');
    say('cast');
    return true;
  }

  function closeTalk() {
    const g = GAME;
    const t = talk;
    talk = null;
    GAME.mode = g.level ? 'play' : 'title';
    setBody(GAME.mode);
    if (!t) return;
    if (t.kind === 'stranger' && stranger) {
      stranger.gone = 0.0001;
      banner('THE STRANGER IS GONE', 'THERE IS NO DOOR WHERE HE STOOD', '#a8ecff');
      say('miss');
    }
  }

  function nextPage() {
    const g = GAME;
    if (!talk) return false;
    talk.page++;
    say('swing');
    if (talk.kind === 'stranger') {
      const pages = strangerPages();
      if (talk.page === 1 && !talk.given) {
        talk.given = true;
        giveFish(g);
      }
      if (talk.page >= pages.length) { closeTalk(); return; }
      return true;
    }
    // The old boss-talk path is retired: a key item is used from the pack.
    closeTalk();
    return true;
  }

  // One fish, one living boss. The ordinary boss death runs, so rewards and
  // progression are the same as a kill. The fish is spent only after it works.
  function parleyBoss(g, it, run, who) {
    if (!g || !run || !it) return false;
    const b = (g.boss && !g.boss.dead) ? g.boss : null;
    if (!b || typeof bossDie !== 'function') return false;
    const have = (typeof itemCount === 'function' ? itemCount(it) : (it.n || 1));
    if (have < 1) return false;
    bossDie(g, b);
    // A staged boss can have a normal death that leaves it standing (the Hoard
    // dragon throws the knight out instead). Its own fish hook finishes that
    // encounter, so the fish still resolves it.
    if (!b.dead && typeof b.fishResolve === 'function') {
      try { b.fishResolve(g, b); } catch (e) { /* keep the boss safe */ }
    }
    if (!b.dead) return false;
    if (typeof consumeKeyItem !== 'function' || !consumeKeyItem(run, it, 1)) return false;
    if (!who || who === 1 || run === GAME.run) keep(fishCount(run));
    banner('THE BOSS STEPS ASIDE', 'ONE FISH SPENT  ·  THE WAY IS OPEN.', '#a8ecff');
    say('ember');
    journalNote('fish');
    return true;
  }

  if (typeof registerKeyItemUse === 'function') {
    registerKeyItemUse('diplomaticfish', {
      can: g => !!(g && g.boss && !g.boss.dead && !g.boss.exiting &&
        !g.boss.leaving && g.mode !== 'dead' && g.mode !== 'win'),
      use: parleyBoss
    });
  }

  // ---------------------------------------------------------------- hooks
  const baseLoadLevel = loadLevel;
  loadLevel = function (i, fresh) {
    stranger = null;
    talk = null;
    promptBoss = null;
    promptT = 0;
    baseLoadLevel(i, fresh);
    const g = GAME;
    if (!g || !g.run || !g.level || g.mode !== 'play') return;
    if (window.__fish && window.__fish.disabled) return;
    if (!mainLevel(g)) return;

    // the fish is a permanent find: a new run restores the earned count
    ensureFish(g);
    if (fishCount(g.run) >= 3) return;   // no fourth fish, so no offer

    // Below three the meeting can happen again: that is the only source of
    // another fish. `strangerMet` stays as a record of the first meeting.
    if (forced) { forced = false; place(g); return; }
    if (Math.random() < ngChance(CHANCE)) place(g);
  };

  // a boss talked past does not come back: the road is already open
  const baseCheckBossTrigger = checkBossTrigger;
  checkBossTrigger = function (g) {
    if (g && g.run && g.run.peace && g.run.peace.indexOf(g.levelIndex) >= 0) return;
    baseCheckBossTrigger(g);
  };

  // a boss who has been asked to wait does no harm while he waits
  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (b && b.fishHold > 0) {
      b.fishHold -= dt;
      b.vx = 0;
      if (b.fishHold <= 0) {
        b.fishHold = 0;
        if (promptBoss === b) { promptBoss = null; promptT = 0; }
      }
      return;
    }
    baseUpdateBoss(g, b, dt);
  };

  function startBossTalk(g) {
    const b = promptBoss || g.boss;
    if (!b || !wearing(g)) return false;
    if (!openTalk('boss', g, b)) return false;
    b.fishHold = 0;
    promptBoss = null;
    promptT = 0;
    return true;
  }

  function updateTalk() {
    if (just.Escape) { closeTalk(); return; }
    if (just.Enter || just.Space || just.KeyE || (mouse && mouse.justDown)) nextPage();
  }

  function prePlay(g) {
    // the offer on the screen: T, or a tap on the sign
    if (promptBoss && promptT > 0) {
      promptT -= (1 / 60);
      if (promptT <= 0) { promptBoss = null; promptT = 0; }
      const tapHit = mouse && mouse.justDown && promptRect().y !== null &&
        mouse.x >= promptRect().x && mouse.x <= promptRect().x + promptRect().w &&
        mouse.y >= promptRect().y && mouse.y <= promptRect().y + promptRect().h;
      if ((just.KeyT || tapHit) && startBossTalk(g)) return;
    }
  }

  function postPlay(g) {
    if (!g.player || g.player.dead) return;
    const p = g.player;

    // the stranger waits. the knight walks up to him and he speaks.
    if (stranger && !stranger.gone) {
      if (Math.abs((p.x + p.w / 2) - (stranger.x + 8)) < 44 && Math.abs(p.y - stranger.y) < 64) {
        openTalk('stranger', g, null);
        return;
      }
    }

    // a campaign boss, a fish, and one chance to say something
    const b = g.boss;
    if (b && !b.dead && !b.fishAsked) {
      b.fishAsked = true;
      // No automatic prompt: open KEY ITEMS and use a fish on purpose.
    }

    // he fades once the talk is done
    if (stranger && stranger.gone) {
      stranger.fade -= 1 / 60;
      if (stranger.fade <= 0) stranger = null;
    }
  }

  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (g && g.mode === 'talk') {
      updateTalk();
      endFrameInput();
      return;
    }
    if (g && g.mode === 'play') prePlay(g);
    baseUpdate(dt);
    if (g && g.mode === 'play') postPlay(g);
  };

  // ---------------------------------------------------------------- art
  function drawStranger(s, g, sx) {
    const t = g.time;
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    const alive = s.gone ? Math.max(0, s.fade) : 1;
    ctx.globalAlpha = alive;
    // a soft cold light around him
    try { hvGlow(x + 8, y - 18, 34, '#8fd8e8', 0.13 * alive); } catch (e) { /* ignore */ }
    try { hvShadowBlob(x + 8, y, 10, 2.6, 0.35); } catch (e) { /* ignore */ }

    const bob = Math.sin(t * 1.1 + s.x) * 0.5;
    const by = y - 34 + bob;
    // thin legs
    rect(x + 5, by + 26, 2, 8, '#20242e');
    rect(x + 9, by + 26, 2, 8, '#20242e');
    rect(x + 3, by + 32, 5, 2, '#14161c');
    rect(x + 8, by + 32, 5, 2, '#14161c');
    // long grey coat
    rect(x + 3, by + 12, 10, 17, '#3a4050');
    rect(x + 3, by + 12, 10, 1, '#4a5266');
    rect(x + 7, by + 13, 1, 15, '#2a2f3c');
    rect(x + 6, by + 20, 4, 2, '#8a96a8');
    // arms, one holding the briefcase, one holding a fish
    rect(x + 1, by + 14, 3, 10, '#343a48');
    rect(x + 12, by + 14, 3, 9, '#343a48');
    rect(x, by + 22, 6, 7, '#5a3a22');
    rect(x + 1, by + 23, 4, 1, '#6b4a2f');
    rect(x + 14, by + 21, 4, 3, '#8fd8e8');
    rect(x + 17, by + 20, 2, 2, '#8fd8e8');
    // pale face, small dark glasses, a fedora
    rect(x + 4, by + 4, 8, 8, '#d9c9b6');
    rect(x + 5, by + 6, 6, 2, '#12161c');
    rect(x + 6, by + 6, 1, 1, '#8fe8ff');
    rect(x + 9, by + 6, 1, 1, '#8fe8ff');
    rect(x + 5, by + 10, 5, 1, '#8a7462');
    rect(x + 1, by + 3, 14, 2, '#2a2f3a');
    rect(x + 4, by - 1, 8, 4, '#333a48');
    rect(x + 4, by - 1, 8, 1, '#454e60');
    ctx.globalAlpha = 1;

    // a calm invitation when the knight is close
    if (!s.gone) {
      const near = g.player && Math.abs((g.player.x + g.player.w / 2) - (s.x + 8)) < 120;
      if (near) text('...', x + 8, by - 14, 7, '#8fd8e8', 'center');
    }
  }

  function promptRect() {
    const w = 268;
    return { x: Math.round(W / 2 - w / 2), y: 250, w, h: 42 };
  }

  function drawPrompt(g) {
    if (!promptBoss || promptT <= 0) return;
    const r = promptRect();
    rect(r.x, r.y, r.w, r.h, 'rgba(6,10,14,0.9)');
    rect(r.x, r.y, r.w, 1, 'rgba(168,236,255,0.75)');
    rect(r.x, r.y + r.h - 1, r.w, 1, 'rgba(0,0,0,0.8)');
    text('THE BOSS WAITS', r.x + 10, r.y + 6, 6, '#7fb0c0');
    text(promptBoss.name.toUpperCase(), r.x + r.w - 10, r.y + 4, 8, '#cfe9f2', 'right');
    const key = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'TAP' : 'T';
    text(key + '  ·  TALK', r.x + 10, r.y + 20, 10, '#a8ecff');
    text('OR FIGHT', r.x + r.w - 10, r.y + 22, 6, '#8b93a6', 'right');
    rect(r.x + 8, r.y + r.h - 6, (r.w - 16) * clamp(promptT / TALK_WINDOW, 0, 1), 2, '#a8ecff');
  }

  function drawTalk(g) {
    if (!talk) return;
    const pages = talk.kind === 'stranger' ? strangerPages() : bossPages(g, talk.boss);
    const page = pages[Math.min(talk.page, pages.length - 1)];
    const bx = 60, bw = W - 120, by = 18, bh = 84;

    rect(0, 0, W, H, 'rgba(2,3,6,0.35)');
    rect(bx, by, bw, bh, 'rgba(7,9,13,0.96)');
    rect(bx, by, bw, 1, talk.kind === 'stranger' ? 'rgba(168,236,255,0.7)' : 'rgba(232,189,99,0.6)');
    rect(bx, by + bh - 1, bw, 1, 'rgba(0,0,0,0.9)');
    rect(bx, by, 1, bh, 'rgba(168,236,255,0.25)');
    rect(bx + bw - 1, by, 1, bh, 'rgba(168,236,255,0.25)');

    // who is talking
    text(page.who, bx + 16, by + 10, 8, talk.kind === 'stranger' ? '#a8ecff' : '#ffd76a');
    rect(bx + 14, by + 24, bw - 28, 1, 'rgba(120,140,160,0.22)');

    // a small face by the name
    if (talk.kind === 'stranger') {
      rect(bx + bw - 30, by + 6, 14, 2, '#2a2f3a');
      rect(bx + bw - 27, by + 8, 8, 6, '#d9c9b6');
      rect(bx + bw - 26, by + 10, 6, 2, '#12161c');
    }

    // the words
    const lines = wrap(page.text, bw - 40, 9);
    for (let i = 0; i < lines.length; i++) text(lines[i], bx + 18, by + 32 + i * 13, 9, '#e8edf7');

    // the hand-over is shown, not told twice
    if (talk.kind === 'stranger' && talk.given) {
      text('RECEIVED  ·  THE DIPLOMATIC FISH', bx + bw - 16, by + 32, 7, '#a8ecff', 'right');
      rect(bx + bw - 34, by + 46, 10, 4, '#8fd8e8');
      rect(bx + bw - 25, by + 45, 4, 4, '#8fd8e8');
    }

    // page marks and the hint
    for (let i = 0; i < pages.length; i++) {
      rect(bx + bw - 22 - (pages.length - i) * 6, by + bh - 12, 4, 4, i === talk.page ? '#a8ecff' : 'rgba(255,255,255,0.16)');
    }
    const hint = (typeof TOUCH_UI !== 'undefined' && TOUCH_UI) ? 'TAP  ·  NEXT' : 'ENTER  ·  NEXT';
    if (Math.floor(g ? g.time * 2 : 0) % 2 === 0) {
      text(hint, bx + bw - 54, by + bh - 16, 6, '#5f6879', 'right');
    }
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (!g || !g.level || !stranger) return;
    if (g.mode !== 'play' && g.mode !== 'build' && g.mode !== 'talk' && g.mode !== 'paused') return;
    const sx = Math.round(stranger.x - g.cam.x);
    if (sx < -60 || sx > W + 60) return;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    drawStranger(stranger, g, sx);
    ctx.restore();
  };

  const baseRender = render;
  render = function () {
    baseRender();
    const g = GAME;
    if (!g) return;
    if (g.mode === 'talk') { drawTalk(g); return; }
    if (g.mode === 'play' && g.level) drawPrompt(g);
    if (g.mode === 'build' && wearing(g)) {
      text('R  ·  PUT THE FISH AWAY', W - 46, 48, 6, '#a8ecff', 'right');
    }
  };

  // the armaments screen can put the fish away, and the pause screen keeps it
  const baseUpdateBuild = updateBuild;
  updateBuild = function (g) {
    baseUpdateBuild(g);
    if (g && g.run && wearing(g) && just.KeyR) {
      setEquippedRelics(g.run, relicList(g.run).filter(it => !it || it.base !== FISH_BASE));
      try { refreshStats(); } catch (e) { /* ignore */ }
      GAME.banner = { text: 'THE FISH IS STOWED', sub: 'Peaceful passage is off. Bosses fight again.', t: 2.6, color: '#a8ecff' };
      say('miss');
    }
  };



  // a new run of a slot that owns the fish starts with it
  const baseStartNewGame = startNewGame;
  startNewGame = function () {
    baseStartNewGame();
    ensureFish(GAME);
  };

  // the dev trigger: force the meeting without touching the roll
  function force(g) {
    const game = g || GAME;
    if (!game || !game.level || !game.player) return false;
    stranger = null;
    if (game.run) game.run.strangerMet = false;
    if (!mainLevel(game)) return false;
    place(game);
    return !!stranger;
  }

  // ---------------------------------------------------------------- api
  window.__fish = {
    chance: CHANCE,
    disabled: false,
    owned,
    wearing: () => false,
    carried: () => !!carried(GAME),
    count: () => fishCount(GAME.run),
    max: 3,
    give: () => giveFish(GAME, false),
    use: () => {
      const it = carried(GAME);
      if (!it) return false;
      const res = useKeyItem(GAME, it, GAME.run, 1);
      return !!(res && res.ok);
    },
    item: fishItem,
    get stranger() { return stranger ? { x: stranger.x, y: stranger.y, gone: !!stranger.gone } : null; },
    get talking() { return talk ? { kind: talk.kind, page: talk.page } : null; },
    get page() {
      if (!talk) return null;
      const pages = talk.kind === 'stranger' ? strangerPages() : bossPages(GAME, talk.boss);
      const p = pages[Math.min(talk.page, pages.length - 1)];
      return { who: p.who, text: p.text, total: pages.length, given: !!talk.given };
    },
    get prompt() { return promptBoss ? { name: promptBoss.name, t: promptT } : null; },
    get peace() { return (GAME.run && GAME.run.peace) ? GAME.run.peace.slice() : []; },
    // dev menu entry (auto-registered): the meeting, on demand
    enter: () => force(GAME),
    start: () => force(GAME),
    leave: () => { stranger = null; },
    get active() { return !!stranger; },
    summon: force,
    talk: () => startBossTalk(GAME),
    next: () => nextPage(),
    close: () => closeTalk(),
    _lines: BOSS_LINES
  };
})();
