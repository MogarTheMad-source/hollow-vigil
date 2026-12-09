/* Hollow Vigil: two-player co-op.
   Two people type the same password and play the same run together.
   The host runs the world. The guest sends input and draws what the host sends.
   Works on any browser: computer, phone or tablet. */
(function () {
  'use strict';
  if (typeof GAME === 'undefined' || typeof document === 'undefined') return;

  const ROOM = 'hvg-';
  const STATE_HZ = 20;
  const INPUT_HZ = 20;

  let role = null;          // 'host' or 'guest'
  let peer = null;
  let conn = null;
  let p2 = null;            // host: the guest's knight
  let other = null;         // guest: the host's knight
  let remote = false;       // guest: the world comes from the host
  let guestIn = { l: 0, r: 0, j: 0, jh: 0, li: 0, he: 0, ro: 0, ca: 0, fl: 0, in: 0 };
  let sendT = 0, inputT = 0, respawnT = 0;
  let statusEl = null, passEl = null, panel = null;
  let seq = 1, lastInN = -1;
  // a quick tap must not fall between two input packets
  const pending = { j: 0, li: 0, he: 0, ro: 0, ca: 0, fl: 0, in: 0 };

  function say(s) {
    try { sfx(s); } catch (e) { /* no audio */ }
  }

  function banner(t, sub, c) {
    GAME.banner = { text: t, sub: sub || '', t: 3, color: c || '#a8ecff' };
  }

  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function roomId(pass) { return ROOM + hash('hollow-vigil:' + pass.trim().toLowerCase()); }

  // ---------------------------------------------------------------- the panel
  function buildUI() {
    const frame = document.getElementById('frame');
    if (!frame) return;

    const style = document.createElement('style');
    style.textContent =
      '#coop-btn{position:absolute;z-index:20;top:10px;right:10px;height:30px;padding:0 12px;' +
      'font:bold 11px "Courier New",monospace;letter-spacing:1px;color:#a8ecff;' +
      'background:rgba(10,26,40,0.82);border:1px solid rgba(168,236,255,0.5);border-radius:9px;' +
      'display:none;cursor:pointer;touch-action:manipulation}' +
      'body[data-mode="title"] #coop-btn{display:block}' +
      '#coop-btn:active{transform:scale(0.96)}' +
      '#coop-panel{position:absolute;inset:0;z-index:30;display:none;align-items:center;' +
      'justify-content:center;background:rgba(4,6,10,0.88)}' +
      '#coop-panel.show{display:flex}' +
      '#coop-box{width:min(430px,88%);padding:18px;background:#0b0f16;border:1px solid #2a3446;' +
      'border-radius:12px;font:bold 12px "Courier New",monospace;color:#c3cad8}' +
      '#coop-box h2{margin:0 0 6px;font-size:18px;color:#a8ecff;letter-spacing:2px}' +
      '#coop-box p{margin:0 0 12px;font-size:11px;line-height:1.5;color:#8b93a6}' +
      '#coop-pass{width:100%;box-sizing:border-box;padding:10px;margin-bottom:10px;' +
      'font:bold 14px "Courier New",monospace;color:#e8edf7;background:#060a10;' +
      'border:1px solid #2a3446;border-radius:8px;letter-spacing:2px}' +
      '#coop-row{display:flex;gap:8px}' +
      '#coop-row button{flex:1;padding:10px 0;font:bold 12px "Courier New",monospace;' +
      'letter-spacing:1px;border-radius:8px;cursor:pointer;touch-action:manipulation}' +
      '#coop-host{color:#0a1a12;background:#7fd2a0;border:1px solid #7fd2a0}' +
      '#coop-join{color:#0a1620;background:#a8ecff;border:1px solid #a8ecff}' +
      '#coop-close{color:#c3cad8;background:#151b26;border:1px solid #2a3446}' +
      '#coop-status{margin-top:12px;min-height:16px;font-size:11px;color:#e8bd63;line-height:1.4}';
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'coop-btn';
    btn.type = 'button';
    btn.textContent = 'CO-OP';
    btn.setAttribute('aria-label', 'Play with a friend');
    frame.appendChild(btn);

    panel = document.createElement('div');
    panel.id = 'coop-panel';
    panel.innerHTML =
      '<div id="coop-box">' +
      '<h2>CO-OP</h2>' +
      '<p>Two players, one password. Type the same password on both devices, then one of you hosts and the other joins.</p>' +
      '<input id="coop-pass" type="text" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="password" />' +
      '<div id="coop-row">' +
      '<button id="coop-host" type="button">HOST</button>' +
      '<button id="coop-join" type="button">JOIN</button>' +
      '<button id="coop-close" type="button">CLOSE</button>' +
      '</div>' +
      '<div id="coop-status"></div>' +
      '</div>';
    frame.appendChild(panel);

    passEl = document.getElementById('coop-pass');
    statusEl = document.getElementById('coop-status');

    btn.addEventListener('click', () => { panel.classList.add('show'); setStatus(''); passEl.focus(); });
    document.getElementById('coop-close').addEventListener('click', closePanel);
    document.getElementById('coop-host').addEventListener('click', startHost);
    document.getElementById('coop-join').addEventListener('click', startJoin);
    // typing must not reach the game keys
    passEl.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') startJoin();
    });
  }

  function setStatus(s) { if (statusEl) statusEl.textContent = s; }
  function closePanel() { if (panel) panel.classList.remove('show'); }

  // ---------------------------------------------------------------- host
  function startHost() {
    const pass = passEl ? passEl.value.trim() : '';
    if (pass.length < 3) { setStatus('USE AT LEAST 3 LETTERS'); return; }
    if (!window.Peer) { setStatus('NO NETWORK: CHECK YOUR INTERNET'); return; }
    closePanel();
    startNewGame();
    role = 'host';
    setStatus('OPENING ROOM…');
    peer = new window.Peer(roomId(pass), { debug: 0 });
    peer.on('open', () => setStatus('ROOM OPEN · WAITING FOR PLAYER 2'));
    peer.on('error', e => setStatus('ROOM ERROR: ' + (e && e.type ? e.type : 'unknown')));
    peer.on('connection', c => {
      if (conn) { try { c.close(); } catch (e) { /* ignore */ } return; }
      conn = c;
      c.on('open', () => {
        p2 = createPlayer(GAME);
        p2.x = GAME.player.x + 26;
        p2.y = GAME.player.y;
        p2.hp = p2.maxHp;
        c.send({ t: 'hello', lv: GAME.levelIndex });
        banner('PLAYER 2 JOINED', 'FIGHT TOGETHER', '#a8ecff');
        say('level');
      });
      c.on('data', d => { if (d && d.t === 'in') guestIn = d; });
      c.on('close', () => {
        conn = null;
        p2 = null;
        banner('PLAYER 2 LEFT', 'THE ROOM IS STILL OPEN', '#9aa3b2');
      });
    });
  }

  function applyGuestInput() {
    const i = guestIn;
    keys.KeyA = !!i.l;
    keys.KeyD = !!i.r;
    keys.Space = !!i.jh;
    // one press per packet, or a tap would fire three times
    if (i.n === lastInN) return;
    lastInN = i.n;
    just.Space = !!i.j;
    just.KeyJ = !!i.li;
    just.KeyK = !!i.he;
    just.ShiftLeft = !!i.ro;
    just.KeyF = !!i.ca;
    just.KeyQ = !!i.fl;
    just.KeyE = !!i.in;
  }

  function saveKeys() {
    return {
      k: { KeyA: keys.KeyA, KeyD: keys.KeyD, Space: keys.Space },
      j: { Space: just.Space, KeyJ: just.KeyJ, KeyK: just.KeyK, ShiftLeft: just.ShiftLeft, KeyF: just.KeyF, KeyQ: just.KeyQ, KeyE: just.KeyE }
    };
  }
  function restoreKeys(s) {
    for (const k in s.k) keys[k] = s.k[k];
    for (const k in s.j) just[k] = s.j[k];
  }

  function hostTick(g, dt) {
    if (!p2) return;
    if (p2.dead) {
      respawnT -= dt;
      if (respawnT <= 0) respawnP2(g);
    } else {
      const saved = saveKeys();
      applyGuestInput();
      const real = g.player;
      g.player = p2;
      updatePlayer(g, dt);
      g.player = real;
      restoreKeys(saved);
      if (p2.hp <= 0) {
        p2.dead = true;
        respawnT = 4;
        banner('PLAYER 2 FELL', 'BACK IN 4 SECONDS', '#ff9a6a');
        say('die');
      }
    }
    sendT += dt;
    if (sendT >= 1 / STATE_HZ) { sendT = 0; sendState(g); }
  }

  function respawnP2(g) {
    p2.dead = false;
    p2.hp = p2.maxHp;
    p2.mp = p2.maxMp;
    p2.stam = p2.maxStam;
    p2.x = g.player.x + 24;
    p2.y = g.player.y - 4;
    p2.vx = 0;
    p2.vy = 0;
    p2.state = 'idle';
    p2.t = 0;
    p2.iframes = 1.2;
    banner('PLAYER 2 RISES', '', '#a8ecff');
  }

  function packPlayer(p) {
    if (!p) return null;
    return {
      x: Math.round(p.x), y: Math.round(p.y), f: p.face, s: p.state,
      a: +(p.anim || 0).toFixed(2), hp: Math.round(p.hp), mh: p.maxHp,
      mp: Math.round(p.mp), mm: p.maxMp, st: Math.round(p.stam), ms: p.maxStam,
      fl: p.flash > 0 ? 1 : 0, d: p.dead ? 1 : 0, sp: p.spell
    };
  }

  function sendState(g) {
    if (!conn || !conn.open) return;
    const en = [];
    for (const e of g.enemies) {
      if (e.dead) continue;
      en.push({
        t: e.type, x: Math.round(e.x), y: Math.round(e.y), w: e.w, h: e.h,
        f: e.face, s: e.state, hp: Math.round(e.hp), mh: e.maxHp,
        hu: e.hurt > 0 ? 1 : 0, a: +(e.anim || 0).toFixed(2),
        z: e.zombie ? 1 : 0, r: e.raptor ? 1 : 0, x2: e.trex ? 1 : 0, hn: e.hunter ? 1 : 0
      });
    }
    const pr = [];
    for (const p of g.projectiles) {
      if (p.dead) continue;
      pr.push({ x: Math.round(p.x), y: Math.round(p.y), r: p.r, c: p.color, vx: Math.round(p.vx), vy: Math.round(p.vy), k: p.kind });
      if (pr.length >= 40) break;
    }
    const b = g.boss && !g.boss.dead ? {
      x: Math.round(g.boss.x), y: Math.round(g.boss.y), s: g.boss.state,
      hp: Math.round(g.boss.hp), mh: g.boss.maxHp, f: g.boss.face,
      a: +(g.boss.anim || 0).toFixed(2), e: g.boss.enraged ? 1 : 0
    } : null;
    conn.send({
      t: 'state', lv: g.levelIndex, cam: Math.round(g.cam.x),
      p1: packPlayer(g.player), p2: packPlayer(p2), en: en, pr: pr, b: b,
      gate: g.level.gateOpen ? 1 : 0,
      bn: g.banner ? { text: g.banner.text, sub: g.banner.sub, t: +g.banner.t.toFixed(2), color: g.banner.color } : null,
      ch: g.level.chests.map(c => (c.opened ? 1 : 0)),
      em: g.level.ember.used ? 1 : 0,
      mode: g.mode
    });
  }

  // ---------------------------------------------------------------- guest
  function startJoin() {
    const pass = passEl ? passEl.value.trim() : '';
    if (pass.length < 3) { setStatus('USE AT LEAST 3 LETTERS'); return; }
    if (!window.Peer) { setStatus('NO NETWORK: CHECK YOUR INTERNET'); return; }
    closePanel();
    role = 'guest';
    setStatus('LOOKING FOR THE ROOM…');
    peer = new window.Peer({ debug: 0 });
    peer.on('open', () => {
      conn = peer.connect(roomId(pass), { reliable: true });
      conn.on('open', () => setStatus('CONNECTED'));
      conn.on('data', onGuestData);
      conn.on('close', () => { remote = false; banner('THE HOST LEFT', 'THE ROOM IS CLOSED', '#9aa3b2'); });
    });
    peer.on('error', e => setStatus('CANNOT JOIN: ' + (e && e.type ? e.type : 'unknown')));
  }

  function onGuestData(d) {
    if (!d) return;
    if (d.t === 'hello') {
      startNewGame();
      if (d.lv !== GAME.levelIndex) loadLevel(d.lv, false);
      GAME.mode = 'play';
      remote = true;
      banner('YOU JOINED', 'FIGHT WITH YOUR FRIEND', '#a8ecff');
      say('level');
    } else if (d.t === 'state') {
      applyState(d);
    }
  }

  function applyPlayer(p, s) {
    p.x = s.x;
    p.y = s.y;
    p.face = s.f;
    p.state = s.s;
    p.anim = s.a;
    p.hp = s.hp;
    p.maxHp = s.mh;
    p.mp = s.mp;
    p.maxMp = s.mm;
    p.stam = s.st;
    p.maxStam = s.ms;
    p.flash = s.fl ? 0.1 : 0;
    p.dead = !!s.d;
    p.spell = s.sp;
  }

  function applyState(s) {
    const g = GAME;
    if (!g.run) return;
    if (s.lv !== g.levelIndex) loadLevel(s.lv, false);
    g.mode = s.mode === 'dead' ? 'dead' : 'play';
    g.banner = s.bn ? { text: s.bn.text, sub: s.bn.sub, t: s.bn.t, color: s.bn.color } : null;
    g.level.gateOpen = !!s.gate;
    if (s.ch) for (let i = 0; i < g.level.chests.length; i++) g.level.chests[i].opened = !!s.ch[i];
    g.level.ember.used = !!s.em;

    if (!other) other = createPlayer(g);
    if (s.p1) applyPlayer(other, s.p1);
    if (s.p2) applyPlayer(g.player, s.p2);

    g.enemies = (s.en || []).map(d => {
      const e = createEnemy(d.t, d.x, d.y, g.levelIndex);
      e.x = d.x;
      e.y = d.y;
      e.w = d.w;
      e.h = d.h;
      e.face = d.f;
      e.state = d.s;
      e.hp = d.hp;
      e.maxHp = d.mh;
      e.hurt = d.hu ? 0.1 : 0;
      e.anim = d.a || 0;
      if (d.z) e.zombie = 1;
      if (d.r) e.raptor = 1;
      if (d.x2) e.trex = 1;
      if (d.hn) e.hunter = 1;
      return e;
    });

    if (s.b) {
      if (!g.boss) g.boss = createBoss(g.level.boss, g.levelIndex);
      const b = g.boss;
      b.x = s.b.x;
      b.y = s.b.y;
      b.state = s.b.s;
      b.hp = s.b.hp;
      b.maxHp = s.b.mh;
      b.face = s.b.f;
      b.anim = s.b.a;
      b.enraged = !!s.b.e;
      b.dead = false;
    } else {
      g.boss = null;
    }

    g.projectiles = (s.pr || []).map(p => ({
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r, color: p.c,
      kind: p.k, team: 'enemy', life: 1, dead: false
    }));

    // the guest's camera follows the guest's own knight
    const target = clamp(g.player.x + g.player.w / 2 - W * 0.45, 0, Math.max(0, g.level.width - W));
    g.cam.x = lerp(g.cam.x, target, 0.25);
  }

  function collectPresses() {
    if (K.jump()) pending.j = 1;
    if (K.light()) pending.li = 1;
    if (K.heavy()) pending.he = 1;
    if (K.roll()) pending.ro = 1;
    if (K.cast()) pending.ca = 1;
    if (K.flask()) pending.fl = 1;
    if (K.interact()) pending.in = 1;
  }

  function sendInput() {
    if (!conn || !conn.open) return;
    conn.send({
      t: 'in', n: seq++,
      l: K.left() ? 1 : 0, r: K.right() ? 1 : 0, jh: K.jumpHeld() ? 1 : 0,
      j: pending.j, li: pending.li, he: pending.he, ro: pending.ro,
      ca: pending.ca, fl: pending.fl, in: pending.in
    });
    pending.j = pending.li = pending.he = pending.ro = 0;
    pending.ca = pending.fl = pending.in = 0;
  }

  // ---------------------------------------------------------------- hooks
  const baseUpdate = update;
  update = function (dt) {
    const g = GAME;
    if (role === 'guest' && remote) {
      g.time += dt;
      if (g.banner) { g.banner.t -= dt; if (g.banner.t <= 0) g.banner = null; }
      collectPresses();
      inputT += dt;
      if (inputT >= 1 / INPUT_HZ) { inputT = 0; sendInput(); }
      endFrameInput();
      const bodyEl = document.body;
      if (bodyEl && bodyEl.dataset && bodyEl.dataset.mode !== g.mode) bodyEl.dataset.mode = g.mode;
      return;
    }
    baseUpdate(dt);
    if (role === 'host' && conn && conn.open && p2 && g.mode === 'play') hostTick(g, dt);
  };

  // enemies and bosses pick the nearest knight
  const baseUpdateEnemy = updateEnemy;
  updateEnemy = function (g, e, dt) {
    if (role !== 'host' || !p2 || p2.dead) { baseUpdateEnemy(g, e, dt); return; }
    const real = g.player;
    const d1 = Math.abs(real.x - e.x);
    const d2 = Math.abs(p2.x - e.x);
    g.player = d2 < d1 ? p2 : real;
    baseUpdateEnemy(g, e, dt);
    g.player = real;
  };

  const baseUpdateBoss = updateBoss;
  updateBoss = function (g, b, dt) {
    if (role !== 'host' || !p2 || p2.dead) { baseUpdateBoss(g, b, dt); return; }
    const real = g.player;
    const d1 = Math.abs(real.x - b.x);
    const d2 = Math.abs(p2.x - b.x);
    g.player = d2 < d1 ? p2 : real;
    baseUpdateBoss(g, b, dt);
    g.player = real;
  };

  // draw the other knight, with a name tag and a small health bar
  function drawKnight(g, p, tag, color) {
    if (!p || p.dead) return;
    const accent = g.level.def.accent;
    g.level.def.accent = color;
    ctx.save();
    ctx.translate(Math.round(-g.cam.x), 0);
    drawPlayer(g, p);
    ctx.restore();
    g.level.def.accent = accent;

    const sx = p.x + p.w / 2 - g.cam.x;
    if (sx < -40 || sx > W + 40) return;
    text(tag, sx, p.y - 14, 7, color, 'center');
    const bw = 26;
    rect(sx - bw / 2, p.y - 8, bw, 3, 'rgba(0,0,0,0.6)');
    rect(sx - bw / 2, p.y - 8, bw * clamp(p.hp / p.maxHp, 0, 1), 3, '#7fd2a0');
  }

  const baseDrawWorld = drawWorld;
  drawWorld = function (g) {
    baseDrawWorld(g);
    if (g.mode !== 'play') return;
    if (role === 'host' && p2) drawKnight(g, p2, 'P2', '#a8ecff');
    if (role === 'guest' && other) drawKnight(g, other, 'P1', '#e8bd63');
  };

  buildUI();

  window.__coop = {
    get role() { return role; },
    get connected() { return !!(conn && conn.open); },
    get p2() { return p2; },
    get remote() { return remote; },
    get room() { return passEl ? roomId(passEl.value) : null; },
    host: startHost,
    join: startJoin,
    leave: () => { try { if (conn) conn.close(); } catch (e) { /* ignore */ } conn = null; p2 = null; remote = false; role = null; }
  };
})();
